from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
import numpy as np

from api.main import FichaFraude, app
from historial import base
from historial.cargar import leer
from historial.decision import UMBRAL_BLOQUEO, decidir
from tests.test_bandeja_y_explicacion import columnas

PERFIL = leer("clientes.csv")[0]
ID, LIMITE = PERFIL["customer_id"], PERFIL["credit_limit"]


class ModeloPorPais:
    """El país decide el score, para poder pedir cada desenlace."""

    def predict_proba(self, X):
        p = X["merchant_country"].map({"China": 0.9, "Japan": 0.1}).fillna(0.001).to_numpy(dtype=float)
        return np.column_stack([1 - p, p])


class PruebasDecision(unittest.TestCase):
    def test_zonas_y_limite(self):
        for score, monto, esperado in (
            (0.019, 10, ("aprobada", "F-1")), (0.02, 10, ("en_revision", "F-1")),
            (UMBRAL_BLOQUEO, 10, ("bloqueada", "F-1")), (0.019, 101, ("rechazada", "F-5")),
            (0.1, 101, ("rechazada", "F-5")), (0.9, 101, ("bloqueada", "F-1")), (0.0, 100, ("aprobada", "F-1")),
        ):
            self.assertEqual(decidir(score, 0.02, monto, 100), esperado, (score, monto))


@unittest.skipUnless(os.environ.get("DATABASE_URL"), "Necesita PostgreSQL en DATABASE_URL")
class PruebasAutorizacion(unittest.TestCase):
    def setUp(self):
        ficha = FichaFraude(dominio="fraude", modelo="E32", version="prueba", umbral=0.02, columnas=columnas())
        self.enterContext(patch("api.main.cargar_fraude", return_value=(ficha, ModeloPorPais())))
        self.api = self.enterContext(TestClient(app))
        with base.sesion() as con:
            base.cargar(con, [PERFIL], [])
            base.borrar_simuladas(con, ID)
        self.addCleanup(self.api.delete, f"/clientes/{ID}/simuladas")

    def comprar(self, monto=10, pais="USA", minuto=0, **mas):
        # En 2027, cuando ya no hay compras del dataset en el mes.
        cuerpo = {"cliente": ID, "monto": monto, "giro": "Online Retail", "pais": pais, "canal": "Online",
                  "fecha_hora": datetime(2027, 2, 1, 9, minuto).isoformat(), **mas}
        return self.api.post("/compras", json=cuerpo)

    def veredicto(self, folio, fraude):
        return self.api.post(f"/compras/{folio}/veredicto", json={"fraude": fraude})

    def test_lo_aprobado_y_lo_que_esta_en_revision_gastan_el_limite(self):
        una = self.comprar(LIMITE * 0.5).json()
        otra = self.comprar(LIMITE * 0.4, pais="Japan", minuto=1).json()
        tercera = self.comprar(LIMITE * 0.2, minuto=2).json()
        self.assertEqual([c["estado"] for c in (una, otra, tercera)], ["aprobada", "en_revision", "rechazada"])
        self.assertAlmostEqual(tercera["disponible"], LIMITE * 0.1, places=2)
        self.assertEqual(tercera["regla"], "F-5")
        # Al confirmar el fraude se libera su dinero.
        self.assertEqual(self.veredicto(otra["id"], True).json()["estado"], "fraude")
        self.assertEqual(self.comprar(LIMITE * 0.2, minuto=3).json()["estado"], "aprobada")

    def test_el_limite_se_renueva_cada_mes(self):
        self.comprar(LIMITE)
        self.assertEqual(self.comprar(LIMITE, fecha_hora="2027-02-28T23:00:00").json()["estado"], "rechazada")
        self.assertEqual(self.comprar(LIMITE, fecha_hora="2027-03-01T00:00:00").json()["estado"], "aprobada")

    def test_compras_a_la_vez_no_rebasan_el_limite(self):
        with ThreadPoolExecutor(8) as hilos:
            r = list(hilos.map(lambda i: self.comprar(LIMITE * 0.3).json()["estado"], range(8)))
        self.assertEqual((r.count("aprobada"), r.count("rechazada")), (3, 5))

    def test_reenviar_no_cobra_dos_veces(self):
        with ThreadPoolExecutor(6) as hilos:
            r = [x.json() for x in hilos.map(lambda i: self.comprar(referencia="T1-001"), range(6))]
        self.assertEqual(len({x["id"] for x in r}), 1)
        self.assertEqual(sum(x["repetida"] for x in r), 5)
        self.assertEqual(len({str({k: v for k, v in x.items() if k != "repetida"}) for x in r}), 1)
        self.assertEqual(self.comprar(monto=99, referencia="T1-001").status_code, 409)
        self.assertEqual(len(self.api.get(f"/compras/{r[0]['id']}").json()["decisiones"]), 1)

    def test_el_analista_resuelve_y_queda_en_la_bitacora(self):
        folio = self.comprar(pais="China").json()["id"]
        self.assertIn(folio, [c["id"] for c in self.api.get("/casos").json()])
        self.api.get(f"/transacciones/{folio}/explicacion")
        e = self.veredicto(folio, False).json()
        self.assertEqual((e["estado"], e["es_fraude"]), ("aprobada", False))
        sistema, analista = e["decisiones"]
        self.assertEqual((sistema["quien"], sistema["estado"]), ("sistema", "bloqueada"))
        self.assertEqual((sistema["datos"]["version"], sistema["datos"]["score"]), ("prueba", 0.9))
        self.assertGreater(sistema["datos"]["ms"], 0)
        self.assertEqual((analista["quien"], analista["datos"]["vio_las_razones"]), ("analista", True))
        self.assertNotIn(folio, [c["id"] for c in self.api.get("/casos").json()])
        self.assertEqual(self.veredicto(folio, True).status_code, 409)

    def test_liberar_un_bloqueo_vuelve_a_revisar_el_limite(self):
        folio = self.comprar(LIMITE * 0.6, pais="China").json()["id"]
        self.assertEqual(self.comprar(LIMITE * 0.6, minuto=1).json()["estado"], "aprobada")
        e = self.veredicto(folio, False).json()
        self.assertEqual((e["estado"], e["es_fraude"]), ("rechazada", False))

    def test_dos_analistas_a_la_vez_solo_uno_decide(self):
        folio = self.comprar(pais="Japan").json()["id"]
        with ThreadPoolExecutor(2) as hilos:
            r = sorted(x.status_code for x in hilos.map(lambda f: self.veredicto(folio, f), (True, False)))
        self.assertEqual(r, [200, 409])

    def test_lo_que_no_se_aprobo_solo_o_no_existe(self):
        self.assertEqual(self.veredicto(self.comprar().json()["id"], True).status_code, 409)
        self.assertEqual(self.veredicto("TXN-90999999", True).status_code, 404)
        self.assertEqual(self.veredicto("TXN-00099804", True).status_code, 404)

    def test_si_el_modelo_falla_no_se_guarda_nada(self):
        cliente = TestClient(app, raise_server_exceptions=False)
        with patch.object(ModeloPorPais, "predict_proba", side_effect=RuntimeError):
            r = cliente.post("/compras", json={
                "cliente": ID, "monto": 5, "giro": "Online Retail", "pais": "USA", "canal": "Online",
                "fecha_hora": "2027-02-01T09:00:00", "referencia": "T1-002"})
        self.assertEqual(r.status_code, 500)
        self.assertFalse(self.comprar(5, referencia="T1-002").json()["repetida"])


if __name__ == "__main__":
    unittest.main()

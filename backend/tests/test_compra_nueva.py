from datetime import datetime, timedelta
import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from api.main import FichaFraude, app
from historial import base
from historial.cargar import leer
from historial.variables import DIAS_SIN_COMPRAS, KM_DESDE_CASA, KM_ENTRE_COMPRAS, ORIGEN, CompraPrevia, calcular
from schemas import CompraNueva, TransaccionFraude
from tests.test_bandeja_y_explicacion import ModeloConocido, columnas

AHORA = datetime(2026, 12, 31, 20, 0)
CLIENTES = leer("clientes.csv")
PERFIL = CLIENTES[0]


def compra(**cambios) -> CompraNueva:
    return CompraNueva(**{
        "cliente": PERFIL["customer_id"], "monto": 50, "giro": "Gas Station", "pais": "USA",
        "canal": "In-store", "fecha_hora": AHORA, **cambios,
    })


def hace(monto=10.0, pais="USA", rechazada=False, **tiempo) -> CompraPrevia:
    return CompraPrevia(AHORA - timedelta(**tiempo), monto, pais, rechazada)


class PruebasCalculo(unittest.TestCase):
    def test_cada_variable_tiene_origen(self):
        self.assertEqual(ORIGEN.keys(), TransaccionFraude.model_fields.keys())

    def test_cuenta_cada_ventana(self):
        t = calcular(compra(), PERFIL, [
            hace(5, minutes=10), hace(7, hours=1), hace(20, hours=1, seconds=1), hace(100, days=3), hace(1, days=8),
        ])
        self.assertEqual((t.transactions_last_1h, t.transactions_last_24h, t.transactions_last_7d), (2, 3, 4))
        self.assertEqual((t.amount_last_1h, t.amount_last_24h), (12, 32))
        self.assertEqual(t.days_since_last_transaction, 0.0)

    def test_un_rechazo_cuenta_como_intento_y_como_rechazo(self):
        t = calcular(compra(), PERFIL, [hace(rechazada=True, minutes=5), hace(rechazada=True, days=31), hace(days=2)])
        self.assertEqual((t.num_declined_last_30d, t.transactions_last_1h), (1, 1))

    def test_cliente_sin_compras(self):
        t = calcular(compra(), PERFIL, [])
        self.assertEqual((t.transactions_last_7d, t.days_since_last_transaction), (0, DIAS_SIN_COMPRAS))
        self.assertEqual((t.distance_from_home_km, t.distance_from_last_tx_km), (KM_DESDE_CASA, KM_ENTRE_COMPRAS))

    def test_salto_de_pais_solo_si_fue_hace_poco(self):
        nueva = compra(pais="Japan")
        self.assertGreater(calcular(nueva, PERFIL, [hace(hours=2)]).distance_from_last_tx_km, 5000)
        self.assertEqual(calcular(nueva, PERFIL, [hace(days=2)]).distance_from_last_tx_km, KM_ENTRE_COMPRAS)

    def test_el_canal_decide_el_dispositivo(self):
        cajero = calcular(compra(canal="ATM"), PERFIL, [])
        self.assertEqual((cajero.card_present, cajero.used_pin, cajero.browser), (0, 1, "N/A"))
        linea = calcular(compra(canal="Online", chip=True, nip=True, navegador="Safari"), PERFIL, [])
        self.assertEqual((linea.used_chip, linea.used_pin, linea.browser), (0, 0, "Safari"))

    def test_rehace_las_compras_del_dia_salvo_historial_y_estimadas(self):
        """Lo mismo que scripts/comparar_historial.py, con el día que vive en el repo."""
        perfiles = {c["customer_id"]: c for c in CLIENTES}
        dia = leer("dia_2026-12-31.csv")
        self.assertEqual(len(dia), 267)
        for f in dia:
            en_linea = f["transaction_channel"] == "Online"
            t = calcular(compra(
                monto=f["transaction_amount"], giro=f["merchant_category"], pais=f["merchant_country"],
                canal=f["transaction_channel"], fecha_hora=f["transaction_datetime"], chip=f["used_chip"],
                nip=f["used_pin"],
                **({"dispositivo": f["device_type"], "navegador": f["browser"]} if en_linea else {}),
            ), perfiles[f["customer_id"]], []).model_dump()
            for variable, valor in t.items():
                if ORIGEN[variable] in ("historial", "estimada"):
                    continue
                if isinstance(valor, float):
                    self.assertAlmostEqual(valor, f[variable], delta=0.0021, msg=variable)
                else:
                    self.assertEqual(valor, f[variable], variable)


class ConApi(unittest.TestCase):
    def setUp(self):
        ficha = FichaFraude(dominio="fraude", modelo="E32", version="prueba", umbral=0.05, columnas=columnas())
        self.enterContext(patch("api.main.cargar_fraude", return_value=(ficha, ModeloConocido())))
        self.api = self.enterContext(TestClient(app))

    def comprar(self, **cambios):
        return self.api.post("/compras", json=compra(**cambios).model_dump(mode="json"))


class PruebasSinBase(ConApi):
    def test_sin_base_avisa_y_la_bandeja_sigue(self):
        self.enterContext(patch.dict(os.environ))
        os.environ.pop("DATABASE_URL", None)
        self.assertEqual(self.api.get("/clientes").status_code, 503)
        self.assertEqual(self.comprar().status_code, 503)
        self.assertEqual(self.api.get("/alertas").status_code, 200)


@unittest.skipUnless(os.environ.get("DATABASE_URL"), "Necesita PostgreSQL en DATABASE_URL")
class PruebasConBase(ConApi):
    def setUp(self):
        super().setUp()
        self.id = PERFIL["customer_id"]
        with base.sesion() as con:
            base.cargar(con, [PERFIL], [c for c in leer("historial.csv") if c["customer_id"] == self.id])
            base.borrar_simuladas(con, self.id)
        self.addCleanup(self.api.delete, f"/clientes/{self.id}/simuladas")

    def cliente(self):
        return next(c for c in self.api.get("/clientes").json() if c["id"] == self.id)

    def valores(self, r):
        return {v["variable"]: v["valor"] for v in r.json()["variables"]}

    def test_la_segunda_compra_ve_a_la_primera(self):
        # En 2027, después de todo el historial del dataset.
        ayer, hoy = datetime(2027, 2, 1, 9), datetime(2027, 2, 1, 9, 5)
        una, otra = self.comprar(fecha_hora=ayer, monto=80), self.comprar(fecha_hora=hoy)
        self.assertEqual(self.valores(una)["transactions_last_1h"], 0)
        self.assertEqual(self.valores(otra)["transactions_last_1h"], 1)
        self.assertEqual(self.valores(otra)["amount_last_1h"], 80)
        self.assertEqual(self.cliente()["simuladas"], 2)

    def test_no_ve_compras_posteriores(self):
        self.comprar(fecha_hora=datetime(2027, 2, 1, 9, 5))
        antes = self.comprar(fecha_hora=datetime(2027, 2, 1, 9))
        self.assertEqual(self.valores(antes)["transactions_last_1h"], 0)

    def test_explica_un_dia_de_la_semana_que_no_hubo_en_la_bandeja(self):
        r = self.comprar(fecha_hora=datetime(2027, 2, 1, 9), pais="China", canal="Online", navegador="Safari").json()
        self.assertIn({"variable": "transaction_day_of_week", "valor": "Monday", "origen": "calculada"}, r["variables"])
        e = self.api.get(f"/transacciones/{r['id']}/explicacion").json()
        self.assertTrue(r["alerta"])
        self.assertAlmostEqual(e["score"], r["score"])
        self.assertEqual(e["factores"][0]["variable"], "high_risk_country")

    def test_borrar_no_toca_el_historial(self):
        antes = self.cliente()["compras"]
        self.comprar()
        self.assertEqual(self.api.delete(f"/clientes/{self.id}/simuladas").json(), {"borradas": 1})
        self.assertEqual(self.cliente()["compras"], antes)

    def test_rechaza_lo_que_el_modelo_no_conoce(self):
        cuerpo = compra().model_dump(mode="json")
        for cambio in ({"pais": "Narnia"}, {"monto": 0}, {"giro": "Joyería"}, {"fecha_hora": "2026-12-31T20:00:00Z"}):
            self.assertEqual(self.api.post("/compras", json=cuerpo | cambio).status_code, 422, cambio)
        self.assertEqual(self.comprar(cliente="CUS-0").status_code, 404)
        self.assertEqual(self.api.get("/transacciones/TXN-90999999/explicacion").status_code, 404)


if __name__ == "__main__":
    unittest.main()

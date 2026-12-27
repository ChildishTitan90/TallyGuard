import json
import logging
import unittest
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
import pandas as pd

from agente.contrato import EvaluacionFraude
from agente.grafo import conversar, crear_agente
from agente.redactor import Borrador, Decision
from agente.variables import describir
from api.main import app
from rag.base import SinBase
from rag.buscar import ReglaEncontrada
from rag.reglamento import leer_reglas
from schemas import TransaccionFraude


REGLAS = {
    r.regla_id: ReglaEncontrada(regla_id=r.regla_id, titulo=r.titulo, version=r.version, cuerpo=r.cuerpo, texto=r.texto)
    for r in leer_reglas()
}
BLOQUEO = "¿Quién puede volver definitivo un bloqueo?"


def borrador(respuesta="Solo un analista (F-3).", citas=("F-3",), hay=True):
    return Borrador(hay_respuesta=hay, respuesta=respuesta, citas=list(citas))


class PruebasAgente(unittest.TestCase):
    def setUp(self):
        logging.disable(logging.CRITICAL)
        self.addCleanup(logging.disable, logging.NOTSET)
        self.buscar = self.enterContext(patch("agente.grafo.buscar", return_value=[REGLAS["F-3"], REGLAS["F-1"]]))
        self.enterContext(patch("agente.grafo.por_id", side_effect=lambda ids: [REGLAS[i] for i in ids]))
        self.redactor = Mock(nombre="modelo-falso")
        self.redactor.decidir.return_value = Decision(tema="reglamento", consulta="bloqueo definitivo")

    def preguntar(self, pregunta, redactor=None, evaluar=None):
        eventos = list(conversar(crear_agente(redactor, evaluar), pregunta))
        self.pasos = [e for e in eventos if e["tipo"] == "paso"]
        return eventos[-1]

    def citas(self, final):
        return [c["regla_id"] for c in final["citas"]]

    def test_sin_modelo_de_lenguaje_muestra_la_regla_textual(self):
        final = self.preguntar(BLOQUEO)
        self.assertIn(REGLAS["F-3"].cuerpo, final["respuesta"])
        self.assertEqual((self.citas(final), final["desenlace"], final["redactor"]), (["F-3"], "respondida", None))
        self.assertEqual([p["estado"] for p in self.pasos], ["inicio", "fin"] * 3)

    def test_el_texto_de_la_regla_dice_que_el_umbral_sigue_pendiente(self):
        self.buscar.return_value = [REGLAS["F-1"]]
        final = self.preguntar("¿Cuál es el umbral de bloqueo?")
        self.assertIn("umbral_bloqueo (Score desde el que se bloquea): pendiente", final["respuesta"])

    def test_corrige_una_cita_inventada(self):
        self.redactor.redactar.side_effect = [borrador("Lo dice C-9.", ["C-9"]), borrador()]
        final = self.preguntar(BLOQUEO, self.redactor)
        self.assertEqual((final["respuesta"], final["redactor"]), ("Solo un analista (F-3).", "modelo-falso"))
        self.assertIn("C-9", self.redactor.redactar.call_args.args[2])

    def test_si_insiste_en_inventar_muestra_la_regla_textual(self):
        self.redactor.redactar.return_value = borrador("El bloqueo dura 48 horas (F-3).")
        final = self.preguntar(BLOQUEO, self.redactor)
        self.assertNotIn("48", final["respuesta"])
        self.assertIsNone(final["redactor"])
        self.assertEqual(self.redactor.redactar.call_count, 2)

    def test_si_el_modelo_de_lenguaje_falla_lo_dice_y_sigue(self):
        self.redactor.decidir.side_effect = TimeoutError
        self.redactor.redactar.side_effect = TimeoutError
        final = self.preguntar(BLOQUEO, self.redactor)
        self.assertEqual(final["desenlace"], "respondida")
        self.assertIn("El modelo de lenguaje no respondió", [p["texto"] for p in self.pasos])

    def test_reformula_dos_veces_y_luego_dice_que_no_sabe(self):
        self.buscar.return_value = []
        self.redactor.reformular.side_effect = ["otra", "otra más", "y otra"]
        final = self.preguntar(BLOQUEO, self.redactor)
        self.assertEqual((final["desenlace"], self.citas(final)), ("no_se", ["A-2"]))
        self.assertEqual(self.buscar.call_count, 3)

    def test_si_la_evidencia_no_alcanza_busca_de_otra_forma(self):
        self.redactor.reformular.side_effect = ["otra", "otra más"]
        self.redactor.redactar.side_effect = [borrador("", [], hay=False), borrador()]
        self.assertEqual(self.preguntar(BLOQUEO, self.redactor)["desenlace"], "respondida")
        self.assertEqual(self.buscar.call_count, 2)

    def test_no_contesta_si_la_evidencia_nunca_alcanza(self):
        self.redactor.reformular.side_effect = ["otra", "otra más"]
        self.redactor.redactar.return_value = borrador("", [], hay=False)
        self.assertEqual(self.preguntar(BLOQUEO, self.redactor)["desenlace"], "no_se")
        self.assertEqual(self.buscar.call_count, 3)

    def test_la_busqueda_conserva_las_palabras_del_analista(self):
        self.redactor.redactar.return_value = borrador()
        self.preguntar(BLOQUEO, self.redactor)
        consulta = self.buscar.call_args.args[0]
        self.assertIn(BLOQUEO, consulta)
        self.assertIn("bloqueo definitivo", consulta)

    def test_fuera_de_tema_y_falta_de_folio(self):
        self.assertEqual(self.citas(self.preguntar("¿Me recomiendas una acción de la bolsa?")), ["A-5"])
        self.assertEqual(self.citas(self.preguntar("Revisa esta compra")), ["A-3"])

    def test_credito_no_inventa_cifras(self):
        final = self.preguntar("¿Puedo prestar $180,000 en la solicitud S-2041?", self.redactor)
        self.assertEqual((final["desenlace"], self.citas(final), final["agente"]), ("revision_humana", ["A-4"], "tally"))
        self.redactor.decidir.assert_not_called()

    def test_fraude_repite_lo_que_devolvio_la_herramienta(self):
        evaluar = Mock(return_value=EvaluacionFraude(
            folio="TXN-00000001", modelo="E32", score=0.187, umbral=0.02, alerta=True))
        final = self.preguntar("¿Por qué se marcó txn-00000001?", evaluar=evaluar)
        evaluar.assert_called_once_with("TXN-00000001")
        self.assertIn("0.187", final["respuesta"])
        self.assertEqual(self.citas(final), ["F-1", "F-4"])

    def test_fraude_folio_desconocido_o_modelo_caido(self):
        self.assertEqual(self.preguntar("TXN-00000001", evaluar=Mock(return_value=None))["desenlace"], "falta_dato")
        final = self.preguntar("TXN-00000001", evaluar=Mock(side_effect=RuntimeError))
        self.assertEqual((final["desenlace"], self.citas(final)), ("revision_humana", ["A-4"]))


class PruebasRutas(unittest.TestCase):
    def setUp(self):
        logging.disable(logging.CRITICAL)
        self.addCleanup(logging.disable, logging.NOTSET)
        self.enterContext(patch("api.main.cargar_fraude", return_value=(Mock(), Mock())))
        self.enterContext(patch("api.main.preparar_dia"))
        self.enterContext(patch("api.agente.crear_redactor", return_value=None))
        self.cliente = self.enterContext(TestClient(app))

    def test_manda_eventos_y_avisa_si_no_hay_reglamento(self):
        with patch("agente.grafo.buscar", side_effect=SinBase("prueba")):
            r = self.cliente.post("/agente/preguntar", json={"pregunta": BLOQUEO})
        self.assertTrue(r.headers["content-type"].startswith("text/event-stream"))
        eventos = [json.loads(x.removeprefix("data: ")) for x in r.text.strip().split("\n\n")]
        self.assertEqual((eventos[0]["tipo"], eventos[-1]["tipo"]), ("paso", "error"))

    def test_usa_la_explicacion_real_de_una_compra(self):
        app.state.scores = pd.Series([0.261], ["TXN-00099998"])
        app.state.compras = pd.DataFrame({"high_risk_country": [1], "distance_from_home_km": [2310.5]}, ["TXN-00099998"])
        app.state.ficha_fraude = Mock(modelo="E32", version="prueba", umbral=0.02)
        app.state.explicador = Mock()
        app.state.explicador.explicar.return_value = 0.01, {"high_risk_country": 2.0, "distance_from_home_km": -1.0}
        with patch("agente.grafo.por_id", side_effect=lambda ids: [REGLAS[i] for i in ids]):
            finales = [
                json.loads(self.cliente.post("/agente/preguntar", json={"pregunta": folio}).text.strip().split("data: ")[-1])
                for folio in ("TXN-00099998", "TXN-00000000")
            ]
        self.assertIn("país de alto riesgo (sí).", finales[0]["respuesta"])
        self.assertNotIn("distancia", finales[0]["respuesta"])
        self.assertEqual(finales[0]["folio"], "TXN-00099998")
        self.assertEqual(finales[1]["desenlace"], "falta_dato")

    def test_hay_nombre_para_cada_variable_del_modelo(self):
        for nombre, campo in TransaccionFraude.model_fields.items():
            self.assertTrue(describir(nombre, "x" if campo.annotation is str else 1)[0])

    def test_rechaza_preguntas_vacias_o_enormes(self):
        for pregunta in ("", "a" * 501):
            self.assertEqual(self.cliente.post("/agente/preguntar", json={"pregunta": pregunta}).status_code, 422)


if __name__ == "__main__":
    unittest.main()

import os
import unittest

from agente import reglas_fijas
from agente.contrato import EvaluacionFraude, Factor
from agente.redactor import Borrador
from rag import vectores
from rag.buscar import buscar, fusionar, por_id
from rag.indexar import indexar
from rag.reglamento import leer_reglas, leer_valor


class PruebasReglamento(unittest.TestCase):
    def test_hay_un_pedazo_por_regla_con_su_contexto(self):
        reglas = {r.regla_id: r for r in leer_reglas()}
        self.assertEqual(len(reglas), 18)
        self.assertTrue(reglas["C-2"].texto.startswith("[Políticas v0 · 1. Reglas de crédito · C-2 · PD máxima]"))
        self.assertIn("umbral_bloqueo (Score desde el que se bloquea): 0.325", reglas["F-1"].texto)
        self.assertIn("pd_maxima (PD más alta que se acepta): pendiente", reglas["C-2"].texto)
        self.assertFalse(any("---" in r.cuerpo.splitlines()[-1] for r in reglas.values()))

    def test_no_se_decide_con_un_parametro_pendiente(self):
        self.assertEqual(leer_valor("umbral_bloqueo"), 0.325)
        with self.assertRaises(ValueError):
            leer_valor("pd_maxima")

    def test_rrf_premia_a_la_regla_que_sale_en_las_dos_listas(self):
        self.assertEqual(fusionar([["C-1", "C-4"], ["F-1", "C-4"]])[0], "C-4")


class PruebasVerificador(unittest.TestCase):
    def revisar(self, respuesta, citas):
        borrador = Borrador(hay_respuesta=True, respuesta=respuesta, citas=citas)
        return reglas_fijas.problemas(borrador, {"F-1", "F-3"}, "El umbral es 0.020 según F-1.")

    def test_acepta_citas_y_numeros_de_la_evidencia(self):
        self.assertIsNone(self.revisar("El umbral es 0.020 (F-1).", ["F-1"]))

    def test_descarta_lo_que_no_esta_en_la_evidencia(self):
        self.assertIn("C-9", self.revisar("Lo dice C-9.", ["C-9"]))
        self.assertIn("F-3", self.revisar("Lo dice F-3.", ["F-1"]))
        self.assertIn("0.30", self.revisar("El umbral es 0.30.", ["F-1"]))
        self.assertIn("no cita", self.revisar("El umbral es 0.020.", []))

    def test_la_explicacion_de_fraude_avisa_si_faltan_los_factores(self):
        e = EvaluacionFraude(folio="TXN-00000001", modelo="E32", score=0.187, umbral=0.02, alerta=True)
        self.assertIn("no está disponible", reglas_fijas.explicar_fraude(e).respuesta)
        e.factores = [Factor(nombre="monto contra su promedio", valor="10.5 veces")]
        self.assertIn("10.5 veces", reglas_fijas.explicar_fraude(e).respuesta)


@unittest.skipUnless(os.environ.get("DATABASE_URL"), "Necesita PostgreSQL con pgvector")
class PruebasBusqueda(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        indexar()

    def test_indexar_dos_veces_no_duplica(self):
        self.assertEqual(indexar(), 18)
        ids = [r.regla_id for r in leer_reglas()]
        self.assertEqual([r.regla_id for r in por_id(ids)], ids)

    def test_busca_sin_acentos_y_por_id(self):
        self.assertEqual(buscar("perdida esperada")[0].regla_id, "C-1")
        self.assertEqual(buscar("¿Qué dice la c-4?")[0].regla_id, "C-4")

    @unittest.skipIf(vectores.activos(), "Con vectores el resultado depende del umbral de parecido")
    def test_no_devuelve_reglas_que_no_tienen_que_ver(self):
        self.assertEqual(buscar("¿Cuál es la tasa de interés de una tarjeta?"), [])


if __name__ == "__main__":
    unittest.main()

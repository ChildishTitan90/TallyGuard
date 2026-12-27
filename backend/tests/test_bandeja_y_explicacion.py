import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
import numpy as np
import pandas as pd

from api.casos import cargar_dia
from api.explicacion import Explicador, log_momios
from api.main import FichaFraude, app
from schemas import TransaccionFraude


class ModeloConocido:
    """Suma pesos fijos en log-momios. Su explicación correcta se puede calcular a mano."""

    def predict_proba(self, X):
        z = -4 + 2.0 * X["high_risk_country"] + 0.5 * X["num_declined_last_30d"] + 1.5 * (X["browser"] == "Safari")
        p = 1 / (1 + np.exp(-z.to_numpy(dtype=float)))
        return np.column_stack([1 - p, p])


def columnas():
    return {
        nombre: "str" if campo.annotation is str else "float64" if campo.annotation is float else "int64"
        for nombre, campo in TransaccionFraude.model_fields.items()
    }


class PruebasExplicador(unittest.TestCase):
    def setUp(self):
        _, self.dia = cargar_dia(columnas())
        self.modelo = ModeloConocido()
        self.explicador = Explicador(self.modelo, self.dia)

    def test_coincide_con_la_respuesta_calculada_a_mano(self):
        fila = self.dia[self.dia["browser"].eq("Safari")].iloc[[0]]
        _, efectos = self.explicador.explicar("x", fila)
        esperado = {
            "high_risk_country": 2.0 * (fila["high_risk_country"].iloc[0] - self.dia["high_risk_country"].mean()),
            "num_declined_last_30d": 0.5 * (fila["num_declined_last_30d"].iloc[0] - self.dia["num_declined_last_30d"].mean()),
            "browser": 1.5 * (1 - self.dia["browser"].eq("Safari").mean()),
        }
        for variable, efecto in efectos.items():
            self.assertAlmostEqual(efecto, esperado.get(variable, 0), places=6, msg=variable)

    def test_las_razones_suman_el_score(self):
        fila = self.dia.iloc[[5]]
        base, efectos = self.explicador.explicar("x", fila)
        score = self.modelo.predict_proba(fila)[0, 1]
        self.assertAlmostEqual(log_momios(base) + sum(efectos.values()), log_momios(score), places=6)


class PruebasRutas(unittest.TestCase):
    def setUp(self):
        ficha = FichaFraude(dominio="fraude", modelo="E32", version="prueba", umbral=0.05, columnas=columnas())
        self.enterContext(patch("api.main.cargar_fraude", return_value=(ficha, ModeloConocido())))
        self.cliente = self.enterContext(TestClient(app))

    def test_la_bandeja_solo_trae_alertas_ordenadas_y_sin_etiquetas(self):
        bandeja = self.cliente.get("/alertas").json()
        scores = [a["score"] for a in bandeja["alertas"]]
        self.assertTrue(scores and min(scores) >= 0.05)
        self.assertEqual(scores, sorted(scores, reverse=True))
        self.assertLess(len(scores), bandeja["compras_revisadas"])
        self.assertEqual(bandeja["fecha"], "2026-12-31")
        self.assertNotIn("is_fraud", str(bandeja))

    def test_la_explicacion_coincide_con_la_bandeja_y_con_predecir(self):
        alerta = self.cliente.get("/alertas").json()["alertas"][0]
        r = self.cliente.get(f"/transacciones/{alerta['id']}/explicacion").json()
        directo = self.cliente.post("/predecir", json=alerta["datos"]).json()
        self.assertEqual(r["score"], alerta["score"])
        self.assertAlmostEqual(directo["score"], alerta["score"])
        self.assertEqual(len(r["factores"]), 35)
        efectos = [abs(f["efecto"]) for f in r["factores"]]
        self.assertEqual(efectos, sorted(efectos, reverse=True))

    def test_folio_desconocido(self):
        self.assertEqual(self.cliente.get("/transacciones/T-1/explicacion").status_code, 404)


class PruebasDia(unittest.TestCase):
    def test_el_archivo_no_trae_las_respuestas(self):
        from api.casos import DIA
        encabezado = pd.read_csv(DIA, nrows=0).columns
        self.assertFalse({"is_fraud", "fraud_type", "fraud_amount_lost"} & set(encabezado))

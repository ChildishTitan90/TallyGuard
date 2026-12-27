import json
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
import numpy as np

from api.main import FichaFraude, app


EJEMPLO = Path(__file__).resolve().parents[1] / "examples" / "transaccion_fraude.json"


class PruebasFraudeAPI(unittest.TestCase):
    def setUp(self):
        self.entrada = json.loads(EJEMPLO.read_text(encoding="utf-8"))
        tipos = {str: "str", int: "int64", float: "float64"}
        self.ficha = FichaFraude(
            dominio="fraude",
            modelo="E32",
            version="modelo-v1",
            umbral=0.020,
            columnas={nombre: tipos[type(valor)] for nombre, valor in reversed(list(self.entrada.items()))},
        )
        self.modelo = Mock()
        self.modelo.predict_proba.side_effect = lambda X: np.tile([0.98, 0.02], (len(X), 1))
        self.cargar = self.enterContext(patch("api.main.cargar_fraude", return_value=(self.ficha, self.modelo)))
        self.cliente = self.enterContext(TestClient(app))
        self.modelo.reset_mock()  # Olvida las llamadas del arranque.

    def test_prediccion_usa_el_orden_y_umbral_de_la_ficha(self):
        r = self.cliente.post("/predecir", json=self.entrada)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json(), {
            "modelo": "E32", "version": "modelo-v1", "score": 0.02,
            "umbral": 0.02, "alerta": True,
        })
        fila = self.modelo.predict_proba.call_args.args[0]
        self.assertEqual(fila.columns.tolist(), list(self.ficha.columnas))
        self.assertEqual(str(fila["transaction_hour"].dtype), "int64")
        self.assertEqual(self.cliente.get("/health").status_code, 200)
        self.cargar.assert_called_once()

    def test_rechaza_peticion_incompleta_antes_de_predecir(self):
        self.entrada.pop("transaction_amount")
        r = self.cliente.post("/predecir", json=self.entrada)
        self.assertEqual(r.status_code, 422)
        self.modelo.predict_proba.assert_not_called()

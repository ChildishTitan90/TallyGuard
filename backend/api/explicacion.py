"""Explica el score de E32 con SHAP. Las decisiones están en docs/explicacion-fraude.md.

E32 junta ocho modelos. Aquí se tratan como una sola caja: SHAP cambia los datos de la compra
y mira cómo cambia el score final. Así las razones hablan del score que ve el analista,
no del de una de las piezas.
"""

from threading import Lock

import numpy as np
import pandas as pd
import shap

# Con 3 vueltas las razones ya no cambian al repetir el cálculo (docs/explicacion-fraude.md).
VUELTAS = 3
SEMILLA = 42


def log_momios(p):
    p = np.clip(p, 1e-6, 1 - 1e-6)
    return np.log(p / (1 - p))


def a_probabilidad(x: float) -> float:
    return float(1 / (1 + np.exp(-x)))


class Explicador:
    """Compara una compra con todas las compras de `fondo`."""

    def __init__(self, modelo, fondo: pd.DataFrame):
        self.modelo = modelo
        self.tipos = fondo.dtypes
        # SHAP trabaja con números, así que cada texto viaja como la posición en esta lista.
        self.textos = {c: sorted(fondo[c].unique()) for c in fondo.select_dtypes(exclude="number")}
        self.shap = shap.explainers.Permutation(
            self._score,
            shap.maskers.Independent(self._a_numeros(fondo), max_samples=len(fondo)),
            seed=SEMILLA,
        )
        self.guardadas: dict[str, tuple[float, dict[str, float]]] = {}
        self.turno = Lock()  # El explicador de SHAP guarda estado: se usa de uno en uno.

    def _a_numeros(self, X: pd.DataFrame) -> pd.DataFrame:
        numeros = X.copy()
        for columna, textos in self.textos.items():
            numeros[columna] = X[columna].map({t: i for i, t in enumerate(textos)})
        return numeros.astype(float)

    def _score(self, numeros) -> np.ndarray:
        X = pd.DataFrame(np.asarray(numeros), columns=self.tipos.index)
        for columna, textos in self.textos.items():
            X[columna] = np.array(textos, dtype=object)[X[columna].astype(int)]
        return log_momios(self.modelo.predict_proba(X.astype(self.tipos))[:, 1])

    def explicar(self, folio: str, fila: pd.DataFrame) -> tuple[float, dict[str, float]]:
        """Devuelve el score base y cuánto mueve cada variable. Todo suma el score, en log-momios."""
        with self.turno:
            if folio not in self.guardadas:
                # Una compra nueva puede traer un texto que no hubo ese día, como otro día de la semana.
                for columna, textos in self.textos.items():
                    if (valor := fila[columna].iloc[0]) not in textos:
                        textos.append(valor)
                r = self.shap(
                    self._a_numeros(fila), max_evals=VUELTAS * (2 * fila.shape[1] + 1), silent=True
                )
                efectos = dict(zip(fila.columns, map(float, r.values[0])))
                self.guardadas[folio] = a_probabilidad(float(np.ravel(r.base_values)[0])), efectos
            return self.guardadas[folio]

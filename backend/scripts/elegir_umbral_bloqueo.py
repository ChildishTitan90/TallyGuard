"""Busca el umbral de bloqueo con menor costo (regla F-2). El resultado está en docs/autorizacion.md.

Uso desde backend/, con un CSV de predicciones de meses que el modelo no vio al entrenar (nunca nov-dic):

    uv run --locked python scripts/elegir_umbral_bloqueo.py predicciones.csv

Columnas: score, is_fraud y fraud_amount_lost, en dólares.
"""

import sys

import numpy as np
import pandas as pd

UMBRAL_REVISION = 0.020
PESOS_POR_DOLAR = 19.92
# Sueldo mensual de 21,000 MXN con prestaciones, 160 horas al mes y 8.5 minutos por alerta.
COSTO_ALERTA = 21_000 * 1.35 / 160 / 60 * 8.5
UMBRALES = np.round(np.arange(0.03, 0.9, 0.005), 3)


def costo(datos: pd.DataFrame, umbral: float, se_escapan: float, cliente_detenido: float) -> float:
    """`se_escapan`: parte de los fraudes en revisión que el analista deja pasar."""
    fraude = datos["is_fraud"].eq(1)
    perdida = datos["fraud_amount_lost"].where(fraude, 0) * PESOS_POR_DOLAR
    aprobada, bloqueada = datos["score"] < UMBRAL_REVISION, datos["score"] >= umbral
    revisada = ~aprobada & ~bloqueada
    return (
        perdida[aprobada].sum() + se_escapan * perdida[revisada].sum()
        + COSTO_ALERTA * (~aprobada).sum() + cliente_detenido * (bloqueada & ~fraude).sum()
    )


def main(ruta: str) -> None:
    datos = pd.read_csv(ruta)
    for se_escapan in (0.1, 0.2, 0.3):
        for cliente_detenido in (50, 100, 200, 400):
            costos = [costo(datos, u, se_escapan, cliente_detenido) for u in UMBRALES]
            sin_bloqueo = costo(datos, np.inf, se_escapan, cliente_detenido)
            print(f"se escapan {se_escapan:.0%}, cliente detenido {cliente_detenido:>3} MXN: "
                  f"umbral {UMBRALES[np.argmin(costos)]:.3f}, ahorro {1 - min(costos) / sin_bloqueo:.1%}")


if __name__ == "__main__":
    main(sys.argv[1])

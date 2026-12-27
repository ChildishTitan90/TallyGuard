"""Saca un día del dataset de fraude para que la API lo muestre como bandeja de alertas.

Uso desde backend/, con el CSV completo de tallyguard-models:

    uv run --locked python scripts/extraer_dia.py ruta/credit_card_fraud_detection_2026.csv 2026-12-31

Guarda solo lo que se sabe al momento de la compra. Las columnas que dicen si fue fraude no se copian.
"""

from pathlib import Path
import sys

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from api.casos import CARPETA, FOLIO
from schemas import TransaccionFraude


def extraer(ruta: str, dia: str) -> Path:
    datos = pd.read_csv(ruta, keep_default_na=False, na_values=[""])
    fecha = pd.to_datetime(datos["transaction_datetime"], format="%Y-%m-%d %H:%M:%S")
    # Igual que en el entrenamiento: estas dos columnas se recalculan desde la fecha.
    datos["transaction_day_of_week"] = fecha.dt.day_name()
    datos["is_weekend"] = fecha.dt.day_of_week.ge(5).astype(int)
    datos = datos[fecha.dt.strftime("%Y-%m-%d").eq(dia)].sort_values(["transaction_datetime", FOLIO])
    if datos.empty:
        sys.exit(f"No hay compras del {dia}")
    columnas = [FOLIO, "customer_id", "merchant_id", "transaction_datetime", *TransaccionFraude.model_fields]
    destino = CARPETA / f"dia_{dia}.csv"
    datos[columnas].to_csv(destino, index=False, lineterminator="\n")
    return destino


if __name__ == "__main__":
    print(extraer(*sys.argv[1:3]))

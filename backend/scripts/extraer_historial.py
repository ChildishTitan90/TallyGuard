"""Saca del dataset el perfil y las compras del año de los clientes que aparecen en la bandeja.

Uso desde backend/, con el CSV completo de tallyguard-models:

    uv run --locked python scripts/extraer_historial.py ruta/credit_card_fraud_detection_2026.csv

Igual que en extraer_dia.py, las columnas que dicen si fue fraude no se copian.
"""

from pathlib import Path
import sys

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from api.casos import CARPETA, DIA, FOLIO
from historial.variables import PERFIL

COMPRA = [FOLIO, "customer_id", "transaction_datetime", "transaction_amount", "merchant_category", "merchant_country"]


def extraer(ruta: str) -> None:
    datos = pd.read_csv(ruta, keep_default_na=False, na_values=[""])
    del_dia = pd.read_csv(DIA, usecols=["customer_id"])["customer_id"]
    datos = datos[datos["customer_id"].isin(del_dia)].sort_values(["transaction_datetime", FOLIO])
    perfiles = datos[["customer_id", *PERFIL]].drop_duplicates().sort_values("customer_id")
    if not perfiles["customer_id"].is_unique:
        sys.exit("El perfil de algún cliente cambia durante el año")
    perfiles.to_csv(CARPETA / "clientes.csv", index=False, lineterminator="\n")
    datos[COMPRA].to_csv(CARPETA / "historial.csv", index=False, lineterminator="\n")
    print(f"{len(perfiles)} clientes y {len(datos):,} compras")


if __name__ == "__main__":
    extraer(sys.argv[1])

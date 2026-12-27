"""Compras de un día del dataset, para consultarlas por folio."""

from pathlib import Path

import pandas as pd

CARPETA = Path(__file__).resolve().parents[1] / "casos"
DIA = CARPETA / "dia_2026-12-31.csv"
FOLIO = "transaction_id"


def cargar_dia(columnas: dict[str, str], ruta: Path = DIA) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Devuelve (datos de identificación, variables del modelo). Las dos tablas usan el folio como índice."""
    dia = pd.read_csv(ruta, keep_default_na=False, na_values=[""], index_col=FOLIO)
    if not dia.index.is_unique or dia.isna().any().any():
        raise ValueError(f"{ruta.name} tiene folios repetidos o datos vacíos")
    return dia[["customer_id", "merchant_id", "transaction_datetime"]], dia[list(columnas)].astype(columnas)

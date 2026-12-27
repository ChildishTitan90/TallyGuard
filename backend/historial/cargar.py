"""Guarda en PostgreSQL los clientes de la bandeja y sus compras de 2026.

    uv run --locked python -m historial.cargar
"""

import pandas as pd

from api.casos import CARPETA
from historial.base import cargar, sesion


def leer(nombre: str) -> list[dict]:
    return pd.read_csv(CARPETA / nombre, keep_default_na=False).to_dict("records")


if __name__ == "__main__":
    clientes, compras = leer("clientes.csv"), leer("historial.csv")
    with sesion() as con:
        cargar(con, clientes, compras)
    print(f"{len(clientes)} clientes y {len(compras):,} compras listas")

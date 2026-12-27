"""Lanza los ataques de la página contra E32 y cuenta cuántos detiene. No usa la base de datos.

    uv run --locked python scripts/probar_ataques.py

Los ataques son los mismos de public/js/vivo.js. Son inventados: no miden el desempeño de E32.
"""

from collections import Counter, defaultdict
from datetime import datetime, timedelta
from pathlib import Path
import random
import sys

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from api.main import cargar_fraude
from historial.cargar import leer
from historial.decision import decidir
from historial.variables import CompraPrevia, calcular
from schemas import CompraNueva

CUANTOS = 200
EN_LINEA = dict(canal="Online", pais="USA")
DIARIAS = (
    ("Grocery & Supermarket", 30, "In-store"), ("Restaurant & Dining", 31, "In-store"), ("Gas Station", 23, "In-store"),
    ("Healthcare & Pharmacy", 84, "In-store"), ("Clothing & Apparel", 45, "In-store"), ("Online Retail", 56, "Online"),
    ("Entertainment & Streaming", 17, "Mobile App"),
)


def normal(_: dict) -> list[dict]:
    giro, monto, canal = random.choice(DIARIAS)
    en_tienda = canal == "In-store"
    return [dict(giro=giro, pais="USA", canal=canal, monto=monto * random.uniform(0.5, 2),
                 **(dict(chip=True, nip=True) if en_tienda else {}))]


def prueba(c: dict) -> list[dict]:
    chicas = [dict(EN_LINEA, giro="Online Retail", monto=random.uniform(1, 3)) for _ in range(8)]
    grande = max(400, c["avg_transaction_amount_30d"] * 8)
    return [*chicas, dict(EN_LINEA, giro="Electronics & Technology", monto=grande)]


def viaje(c: dict) -> list[dict]:
    casa = dict(giro="Restaurant & Dining", pais="USA", canal="In-store", chip=True, nip=True, monto=30, normal=True)
    lejos = dict(giro="Electronics & Technology", pais="Nigeria", canal="In-store")
    return [casa, *(dict(lejos, monto=c["avg_transaction_amount_30d"] * n) for n in (3, 5))]


def vaciado(c: dict) -> list[dict]:
    return [dict(EN_LINEA, giro="Electronics & Technology", monto=c["credit_limit"] * 0.25) for _ in range(6)]


def main() -> None:
    random.seed(1)
    ficha, modelo = cargar_fraude(Path("artifacts/modelo-v1"))
    clientes = leer("clientes.csv")
    historial = defaultdict(list)
    for h in leer("historial.csv"):
        historial[h["customer_id"]].append(CompraPrevia(
            datetime.fromisoformat(h["transaction_datetime"]), h["transaction_amount"], h["merchant_country"]))

    for ataque in (normal, prueba, viaje, vaciado):
        elegidos = clientes if ataque is normal else random.sample(
            [c for c in clientes if c["credit_limit"] >= 2000], CUANTOS)
        compras = [ataque(c) for c in elegidos]
        previas = [list(historial[c["customer_id"]]) for c in elegidos]
        queda = [c["credit_limit"] for c in elegidos]
        vistos = set()
        print(f"\n{ataque.__name__}")
        # Todos los clientes avanzan juntos, una compra por minuto: así el modelo califica por lotes.
        for paso in range(len(compras[0])):
            fecha = datetime(2027, 1, 1, 9, 30) + timedelta(minutes=paso)
            es_normal = compras[0][paso].pop("normal", False)
            for x in compras[1:]:
                x[paso].pop("normal", None)
            nuevas = [CompraNueva(cliente=c["customer_id"], fecha_hora=fecha, **x[paso]) for c, x in zip(elegidos, compras)]
            filas = [calcular(n, c, p).model_dump() for n, c, p in zip(nuevas, elegidos, previas)]
            scores = modelo.predict_proba(pd.DataFrame(filas, columns=list(ficha.columnas)).astype(ficha.columnas))[:, 1]
            estados = []
            for i, (n, score) in enumerate(zip(nuevas, scores)):
                estado, _ = decidir(float(score), ficha.umbral, n.monto, queda[i])
                estados.append(estado)
                if estado in ("aprobada", "en_revision"):
                    queda[i] -= n.monto
                if estado in ("en_revision", "bloqueada") and not es_normal:
                    vistos.add(i)
                previas[i].append(CompraPrevia(fecha, n.monto, n.pais, estado in ("bloqueada", "rechazada")))
            print(f"  compra {paso + 1}: {dict(Counter(estados))}")
        print(f"  con al menos una en revisión o bloqueada: {len(vistos)} de {len(elegidos)}")


if __name__ == "__main__":
    main()

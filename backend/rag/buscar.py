"""Busca reglas por palabras exactas y por significado, y junta las dos listas con RRF."""

import os
import re
from typing import Literal

from pgvector import Vector
from pydantic import BaseModel

from rag import vectores
from rag.base import conectar
from rag.reglamento import VERSION


Modo = Literal["palabras", "vectores", "hibrida"]
K_RRF = 60
CANDIDATOS = 10
# Por debajo de este parecido, una regla no cuenta como resultado. Sale del examen de 15 preguntas (reports/eval_rag.md).
SIMILITUD_MINIMA = float(os.environ.get("TALLYGUARD_SIMILITUD_MINIMA", "0.38"))


class ReglaEncontrada(BaseModel):
    regla_id: str
    titulo: str
    version: str
    cuerpo: str
    texto: str


COLUMNAS = "regla_id, titulo, version, cuerpo, texto"

# plainto_tsquery une las palabras con Y; se cambia a O para que baste con algunas.
POR_PALABRAS = f"""
WITH consulta AS (
    SELECT replace(plainto_tsquery('reglamento', %(pregunta)s)::text, '&', '|')::tsquery AS q
)
SELECT {COLUMNAS} FROM politicas_chunks, consulta
WHERE version = %(version)s AND tsv @@ q
ORDER BY ts_rank(tsv, q) DESC, regla_id LIMIT %(limite)s
"""

POR_SIGNIFICADO = f"""
SELECT {COLUMNAS} FROM politicas_chunks
WHERE version = %(version)s AND 1 - (embedding <=> %(vector)s) >= %(minimo)s
ORDER BY embedding <=> %(vector)s LIMIT %(limite)s
"""


def modo_por_defecto() -> Modo:
    return "hibrida" if vectores.activos() else "palabras"


def fusionar(listas: list[list[str]], k: int = K_RRF) -> list[str]:
    """RRF: solo importa el lugar de cada regla en cada lista, no su puntaje."""
    puntos: dict[str, float] = {}
    for lista in listas:
        for lugar, regla_id in enumerate(lista, start=1):
            puntos[regla_id] = puntos.get(regla_id, 0) + 1 / (k + lugar)
    return sorted(puntos, key=lambda regla_id: (-puntos[regla_id], regla_id))


def buscar(pregunta: str, limite: int = 3, modo: Modo | None = None) -> list[ReglaEncontrada]:
    modo = modo or modo_por_defecto()
    datos = {"pregunta": pregunta, "version": VERSION, "limite": CANDIDATOS}
    listas = []
    with conectar() as con:
        if modo != "vectores":
            listas.append(con.execute(POR_PALABRAS, datos).fetchall())
        if modo != "palabras":
            datos |= {"vector": Vector(vectores.convertir([pregunta])[0]), "minimo": SIMILITUD_MINIMA}
            listas.append(con.execute(POR_SIGNIFICADO, datos).fetchall())
    filas = {f["regla_id"]: f for lista in listas for f in lista}
    orden = fusionar([[f["regla_id"] for f in lista] for lista in listas])

    # Si la pregunta nombra una regla ("¿qué dice la C-4?"), esa va primero.
    nombradas = [i.upper() for i in re.findall(r"\b[cfa]-\d+\b", pregunta, re.IGNORECASE)]
    directas = {r.regla_id: r for r in por_id(nombradas)}
    resto = [ReglaEncontrada(**filas[i]) for i in orden if i not in directas]
    return [*directas.values(), *resto][:limite]


def por_id(ids: list[str]) -> list[ReglaEncontrada]:
    """Trae reglas concretas, en el orden pedido. Las que no existen se omiten."""
    if not ids:
        return []
    with conectar() as con:
        filas = con.execute(
            f"SELECT {COLUMNAS} FROM politicas_chunks WHERE version = %s AND regla_id = ANY(%s)", (VERSION, ids)
        ).fetchall()
    filas_por_id = {f["regla_id"]: ReglaEncontrada(**f) for f in filas}
    return [filas_por_id[i] for i in dict.fromkeys(ids) if i in filas_por_id]

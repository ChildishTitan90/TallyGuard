"""Convierte texto en vectores con un modelo multilingüe que corre en CPU."""

from functools import lru_cache
import os

import numpy as np


MODELO = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
DIMENSIONES = 384


def activos() -> bool:
    """Apagados por defecto: con este modelo la API usa cerca de 880 MB y Render gratis da 512.

    Además, en el examen de 15 preguntas no mejoraron a las palabras (reports/eval_rag.md).
    TALLYGUARD_VECTORES=1 los enciende; después hay que volver a correr rag.indexar.
    """
    return os.environ.get("TALLYGUARD_VECTORES") == "1"


@lru_cache(maxsize=1)
def _modelo():
    # Se importa aquí para no gastar memoria cuando los vectores están apagados.
    from fastembed import TextEmbedding

    return TextEmbedding(MODELO, threads=1)


def convertir(textos: list[str]) -> list[np.ndarray]:
    return list(_modelo().embed(textos, batch_size=4))

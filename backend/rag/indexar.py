"""Guarda el reglamento en PostgreSQL. Volver a correrlo actualiza, no duplica (TG-59)."""

from pgvector import Vector

from rag import vectores
from rag.base import conectar
from rag.reglamento import leer_reglas


GUARDAR = """
INSERT INTO politicas_chunks (regla_id, titulo, seccion, version, cuerpo, texto, embedding)
VALUES (%s, %s, %s, %s, %s, %s, %s)
ON CONFLICT (regla_id, version) DO UPDATE SET
    titulo = EXCLUDED.titulo, seccion = EXCLUDED.seccion, cuerpo = EXCLUDED.cuerpo,
    texto = EXCLUDED.texto, embedding = EXCLUDED.embedding
"""


def indexar() -> int:
    reglas = leer_reglas()
    if vectores.activos():
        embeddings = [Vector(v) for v in vectores.convertir([r.texto for r in reglas])]
    else:
        embeddings = [None] * len(reglas)

    # Todo va en una transacción: si algo falla, se queda el índice anterior.
    with conectar(crear=True) as con:
        for r, embedding in zip(reglas, embeddings, strict=True):
            con.execute(GUARDAR, (r.regla_id, r.titulo, r.seccion, r.version, r.cuerpo, r.texto, embedding))
        con.execute(
            "DELETE FROM politicas_chunks WHERE version = %s AND regla_id <> ALL(%s)",
            (reglas[0].version, [r.regla_id for r in reglas]),
        )
    return len(reglas)


if __name__ == "__main__":
    modo = "palabras y significado" if vectores.activos() else "solo palabras"
    print(f"Reglas indexadas: {indexar()} ({modo})")

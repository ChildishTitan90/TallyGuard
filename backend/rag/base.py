"""Conexión y tabla del reglamento en PostgreSQL."""

import os

from pgvector.psycopg import register_vector
import psycopg
from psycopg.rows import dict_row

from rag.vectores import DIMENSIONES


class SinBase(RuntimeError):
    """No hay base de datos configurada o no responde."""


# La configuración 'reglamento' busca en español sin fijarse en los acentos.
ESQUEMA = f"""
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS unaccent;
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_ts_config WHERE cfgname = 'reglamento') THEN
        CREATE TEXT SEARCH CONFIGURATION reglamento (COPY = spanish);
        ALTER TEXT SEARCH CONFIGURATION reglamento
            ALTER MAPPING FOR hword, hword_part, word WITH unaccent, spanish_stem;
    END IF;
END $$;
CREATE TABLE IF NOT EXISTS politicas_chunks (
    id         serial PRIMARY KEY,
    regla_id   text NOT NULL,
    titulo     text NOT NULL,
    seccion    text NOT NULL,
    version    text NOT NULL,
    cuerpo     text NOT NULL,
    texto      text NOT NULL,
    embedding  vector({DIMENSIONES}),
    tsv        tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('reglamento'::regconfig, titulo), 'A') ||
        setweight(to_tsvector('reglamento'::regconfig, texto), 'B')
    ) STORED,
    UNIQUE (regla_id, version)
);
CREATE INDEX IF NOT EXISTS politicas_chunks_tsv ON politicas_chunks USING gin (tsv);
"""


def abrir() -> psycopg.Connection:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SinBase("Falta DATABASE_URL con la dirección de PostgreSQL.")
    try:
        return psycopg.connect(url, connect_timeout=5, row_factory=dict_row)
    except psycopg.OperationalError as error:
        raise SinBase("PostgreSQL no responde.") from error


def conectar(crear: bool = False) -> psycopg.Connection:
    con = abrir()
    try:
        if crear:
            con.execute(ESQUEMA)
        register_vector(con)
    except psycopg.Error as error:
        con.close()
        raise SinBase("Falta crear el índice. Corre: python -m rag.indexar") from error
    return con

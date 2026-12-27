"""Clientes y compras en PostgreSQL."""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timedelta

import psycopg
from psycopg.types.json import Jsonb

from historial.variables import PERFIL, CompraPrevia
from rag.base import SinBase, abrir
from schemas import CompraNueva

# Los folios del dataset llegan a TXN-00100000. Las compras nuevas empiezan en TXN-90000001.
PREFIJO_NUEVAS = "TXN-9"
ESQUEMA = """
CREATE SEQUENCE IF NOT EXISTS folio_simulado START 90000001;
CREATE TABLE IF NOT EXISTS clientes (
    id     text PRIMARY KEY,
    perfil jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS compras (
    folio      text PRIMARY KEY,
    cliente_id text NOT NULL REFERENCES clientes,
    fecha      timestamp NOT NULL,
    monto      double precision NOT NULL,
    giro       text NOT NULL,
    pais       text NOT NULL,
    -- Solo en compras simuladas: qué vio el modelo y qué contestó en ese momento.
    variables  jsonb,
    score      double precision,
    modelo     text
);
CREATE INDEX IF NOT EXISTS compras_cliente_fecha ON compras (cliente_id, fecha);
-- Supabase publica las tablas por internet si no tienen esto. La API entra como dueña y no le afecta.
ALTER TABLE clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE compras ENABLE ROW LEVEL SECURITY;
"""


@contextmanager
def sesion() -> Iterator[psycopg.Connection]:
    """Guarda todo al terminar bien; si algo falla, no guarda nada."""
    try:
        with abrir() as con:
            yield con
    except (psycopg.errors.UndefinedTable, psycopg.errors.UndefinedObject) as error:
        raise SinBase("Faltan los clientes. Corre: python -m historial.cargar") from error
    except psycopg.OperationalError as error:
        raise SinBase("PostgreSQL no responde.") from error


def listar(con: psycopg.Connection) -> list[dict]:
    return con.execute("""
        SELECT c.id, c.perfil->>'customer_state' AS estado,
               (c.perfil->>'avg_transaction_amount_30d')::float AS compra_promedio,
               (c.perfil->>'credit_limit')::float AS limite,
               count(*) AS compras, max(p.fecha) AS ultima_compra, count(p.score) AS simuladas
        FROM clientes c JOIN compras p ON p.cliente_id = c.id
        GROUP BY c.id ORDER BY count(*) DESC, c.id
    """).fetchall()


def perfil(con: psycopg.Connection, cliente: str) -> dict | None:
    """Aparta al cliente hasta terminar: dos compras suyas a la vez se califican una después de la otra."""
    fila = con.execute("SELECT perfil FROM clientes WHERE id = %s FOR UPDATE", (cliente,)).fetchone()
    return fila and fila["perfil"]


def previas(con: psycopg.Connection, cliente: str, antes_de: datetime) -> list[CompraPrevia]:
    """Lo que hace falta para las ventanas de 7 días, más la última compra aunque sea más vieja."""
    filas = con.execute("""
        (SELECT fecha, monto, pais FROM compras
         WHERE cliente_id = %(c)s AND fecha < %(t)s AND fecha >= %(t)s - %(v)s)
        UNION ALL
        (SELECT fecha, monto, pais FROM compras
         WHERE cliente_id = %(c)s AND fecha < %(t)s - %(v)s ORDER BY fecha DESC LIMIT 1)
    """, {"c": cliente, "t": antes_de, "v": timedelta(days=7)}).fetchall()
    return [CompraPrevia(**f) for f in filas]


def guardar(con: psycopg.Connection, compra: CompraNueva, variables: dict, score: float, modelo: str) -> str:
    return con.execute("""
        INSERT INTO compras (folio, cliente_id, fecha, monto, giro, pais, variables, score, modelo)
        VALUES ('TXN-' || nextval('folio_simulado'), %s, %s, %s, %s, %s, %s, %s, %s) RETURNING folio
    """, (compra.cliente, compra.fecha_hora, compra.monto, compra.giro, compra.pais, Jsonb(variables), score, modelo),
    ).fetchone()["folio"]


def variables_de(con: psycopg.Connection, folio: str) -> dict | None:
    fila = con.execute("SELECT variables FROM compras WHERE folio = %s AND score IS NOT NULL", (folio,)).fetchone()
    return fila and fila["variables"]


def borrar_simuladas(con: psycopg.Connection, cliente: str) -> int:
    return con.execute("DELETE FROM compras WHERE cliente_id = %s AND score IS NOT NULL", (cliente,)).rowcount


def cargar(con: psycopg.Connection, clientes: list[dict], compras: list[dict]) -> None:
    """Crea las tablas y agrega lo que falte. Repetirlo no duplica nada ni borra simulaciones."""
    con.execute(ESQUEMA)
    with con.cursor() as cur:
        cur.executemany(
            "INSERT INTO clientes VALUES (%s, %s) ON CONFLICT (id) DO UPDATE SET perfil = EXCLUDED.perfil",
            [(c["customer_id"], Jsonb({v: c[v] for v in PERFIL})) for c in clientes],
        )
        cur.executemany(
            """INSERT INTO compras (folio, cliente_id, fecha, monto, giro, pais)
               VALUES (%(transaction_id)s, %(customer_id)s, %(transaction_datetime)s, %(transaction_amount)s,
                       %(merchant_category)s, %(merchant_country)s) ON CONFLICT DO NOTHING""",
            compras,
        )

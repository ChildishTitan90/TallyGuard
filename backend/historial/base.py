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
-- También solo en simuladas. `estado` vacío quiere decir que la compra viene del dataset y se cobró.
ALTER TABLE compras
    ADD COLUMN IF NOT EXISTS estado     text CHECK (estado IN ('aprobada', 'en_revision', 'bloqueada', 'rechazada', 'fraude')),
    ADD COLUMN IF NOT EXISTS referencia text,
    ADD COLUMN IF NOT EXISTS solicitud  jsonb,
    ADD COLUMN IF NOT EXISTS razones    jsonb,
    ADD COLUMN IF NOT EXISTS es_fraude  boolean;
CREATE INDEX IF NOT EXISTS compras_cliente_fecha ON compras (cliente_id, fecha);
-- La base impide cobrar dos veces la misma referencia, aunque el código fallara.
CREATE UNIQUE INDEX IF NOT EXISTS compras_referencia ON compras (cliente_id, referencia);
-- Bitácora: el código solo agrega renglones aquí, nunca los cambia.
CREATE TABLE IF NOT EXISTS decisiones (
    id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    folio    text NOT NULL REFERENCES compras ON DELETE CASCADE,
    momento  timestamptz NOT NULL DEFAULT now(),
    quien    text NOT NULL CHECK (quien IN ('sistema', 'analista')),
    estado   text NOT NULL,
    regla    text NOT NULL,
    datos    jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS decisiones_folio ON decisiones (folio, id);
-- Supabase publica las tablas por internet si no tienen esto. La API entra como dueña y no le afecta.
ALTER TABLE clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE compras ENABLE ROW LEVEL SECURITY;
ALTER TABLE decisiones ENABLE ROW LEVEL SECURITY;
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
               count(*) AS compras, max(p.fecha) AS ultima_compra, count(p.estado) AS simuladas
        FROM clientes c JOIN compras p ON p.cliente_id = c.id
        GROUP BY c.id ORDER BY count(*) DESC, c.id
    """).fetchall()


def perfil(con: psycopg.Connection, cliente: str) -> dict | None:
    """Aparta al cliente hasta terminar: dos compras suyas a la vez se califican una después de la otra."""
    fila = con.execute("SELECT perfil FROM clientes WHERE id = %s FOR UPDATE", (cliente,)).fetchone()
    return fila and fila["perfil"]


def previas(con: psycopg.Connection, cliente: str, antes_de: datetime) -> list[CompraPrevia]:
    """Lo que hace falta para las ventanas de hasta 30 días, más la última compra aunque sea más vieja."""
    filas = con.execute("""
        (SELECT fecha, monto, pais, coalesce(estado IN ('bloqueada', 'rechazada', 'fraude'), false) AS rechazada
         FROM compras WHERE cliente_id = %(c)s AND fecha < %(t)s AND fecha >= %(t)s - %(v)s)
        UNION ALL
        (SELECT fecha, monto, pais, false FROM compras
         WHERE cliente_id = %(c)s AND fecha < %(t)s - %(v)s ORDER BY fecha DESC LIMIT 1)
    """, {"c": cliente, "t": antes_de, "v": timedelta(days=30)}).fetchall()
    return [CompraPrevia(**f) for f in filas]


def disponible(con: psycopg.Connection, cliente: str, fecha: datetime, sin: str = "") -> float:
    """Límite menos lo cobrado o apartado en el mes. Supone que la tarjeta se paga completa cada mes."""
    return con.execute("""
        SELECT (c.perfil->>'credit_limit')::float - coalesce(sum(p.monto), 0) AS queda
        FROM clientes c LEFT JOIN compras p ON p.cliente_id = c.id AND p.folio <> %(sin)s
            AND p.fecha >= date_trunc('month', %(t)s::timestamp)
            AND p.fecha < date_trunc('month', %(t)s::timestamp) + interval '1 month'
            AND coalesce(p.estado, 'aprobada') IN ('aprobada', 'en_revision')
        WHERE c.id = %(c)s GROUP BY c.id
    """, {"c": cliente, "t": fecha, "sin": sin}).fetchone()["queda"]


def repetida(con: psycopg.Connection, compra: CompraNueva) -> dict | None:
    """La compra que ya se guardó con la misma referencia, si existe."""
    return con.execute(
        "SELECT * FROM compras WHERE cliente_id = %s AND referencia = %s", (compra.cliente, compra.referencia)
    ).fetchone()


def guardar(con: psycopg.Connection, compra: CompraNueva, variables: dict, score: float, modelo: str, estado: str) -> str:
    return con.execute("""
        INSERT INTO compras (folio, cliente_id, fecha, monto, giro, pais, variables, score, modelo, estado,
                             referencia, solicitud)
        VALUES ('TXN-' || nextval('folio_simulado'), %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING folio
    """, (compra.cliente, compra.fecha_hora, compra.monto, compra.giro, compra.pais, Jsonb(variables), score, modelo,
          estado, compra.referencia, Jsonb(compra.model_dump(mode="json"))),
    ).fetchone()["folio"]


def anotar(con: psycopg.Connection, folio: str, quien: str, estado: str, regla: str, datos: dict) -> None:
    con.execute("INSERT INTO decisiones (folio, quien, estado, regla, datos) VALUES (%s, %s, %s, %s, %s)",
                (folio, quien, estado, regla, Jsonb(datos)))


def bitacora(con: psycopg.Connection, folio: str) -> list[dict]:
    return con.execute(
        "SELECT momento, quien, estado, regla, datos FROM decisiones WHERE folio = %s ORDER BY id", (folio,)
    ).fetchall()


def simulada(con: psycopg.Connection, folio: str, apartar: bool = False) -> dict | None:
    fila = con.execute("SELECT * FROM compras WHERE folio = %s AND estado IS NOT NULL", (folio,)).fetchone()
    if fila and apartar:
        # Mismo orden que al comprar: primero se aparta al cliente y después se lee la compra.
        perfil(con, fila["cliente_id"])
        return simulada(con, folio)
    return fila


def casos(con: psycopg.Connection) -> list[dict]:
    """Lo que espera a un analista: primero los bloqueos, después el score más alto."""
    return con.execute("""
        SELECT * FROM compras WHERE estado IN ('en_revision', 'bloqueada')
        ORDER BY estado, score DESC, folio LIMIT 200
    """).fetchall()


def resolver(con: psycopg.Connection, folio: str, estado: str, es_fraude: bool) -> None:
    con.execute("UPDATE compras SET estado = %s, es_fraude = %s WHERE folio = %s", (estado, es_fraude, folio))


def guardar_razones(con: psycopg.Connection, folio: str, razones: dict) -> None:
    con.execute("UPDATE compras SET razones = %s WHERE folio = %s", (Jsonb(razones), folio))


def resumen(con: psycopg.Connection) -> dict:
    return con.execute("""
        SELECT count(*) AS compras,
               count(*) FILTER (WHERE estado = 'aprobada') AS aprobadas,
               count(*) FILTER (WHERE estado = 'en_revision') AS en_revision,
               count(*) FILTER (WHERE estado = 'bloqueada') AS bloqueadas,
               count(*) FILTER (WHERE estado = 'rechazada') AS rechazadas,
               count(*) FILTER (WHERE es_fraude) AS fraudes_confirmados,
               count(*) FILTER (WHERE NOT es_fraude) AS falsas_alarmas,
               (SELECT percentile_cont(0.95) WITHIN GROUP (ORDER BY (datos->>'ms')::float)
                FROM decisiones WHERE quien = 'sistema') AS ms_p95
        FROM compras WHERE estado IS NOT NULL
    """).fetchone()


def borrar_simuladas(con: psycopg.Connection, cliente: str | None = None) -> int:
    return con.execute(
        "DELETE FROM compras WHERE estado IS NOT NULL AND (%(c)s::text IS NULL OR cliente_id = %(c)s)", {"c": cliente}
    ).rowcount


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

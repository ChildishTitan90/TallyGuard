"""Autoriza compras nuevas como lo haría un banco. El diseño está en docs/autorizacion.md."""

from collections.abc import Callable
from time import perf_counter

from fastapi import APIRouter, HTTPException, Request

from historial import base
from historial.decision import UMBRAL_BLOQUEO, decidir
from historial.variables import ORIGEN, calcular
from schemas import (
    Caso, Cliente, CompraCalificada, CompraNueva, Expediente, Resumen, ResultadoFraude, TransaccionFraude, Variable,
    Veredicto,
)


def _caso(fila: dict) -> dict:
    return dict(
        id=fila["folio"], cliente=fila["cliente_id"], fecha_hora=fila["fecha"], monto=fila["monto"], giro=fila["giro"],
        pais=fila["pais"], canal=fila["solicitud"]["canal"], score=fila["score"], estado=fila["estado"],
        es_fraude=fila["es_fraude"],
    )


def crear_rutas(calificar: Callable[[TransaccionFraude, Request], ResultadoFraude]) -> APIRouter:
    """Recibe la función de /predecir, para que una compra simulada use el mismo modelo y umbral."""
    rutas = APIRouter(tags=["compras nuevas"])

    @rutas.get("/clientes")
    def clientes() -> list[Cliente]:
        with base.sesion() as con:
            return base.listar(con)

    @rutas.post("/compras")
    def comprar(compra: CompraNueva, request: Request) -> CompraCalificada:
        inicio = perf_counter()
        with base.sesion() as con:
            # Aparta al cliente: lo que sigue ocurre de una compra en una, sin que dos usen el mismo límite.
            perfil = base.perfil(con, compra.cliente)
            if perfil is None:
                raise HTTPException(404, f"No existe el cliente {compra.cliente}.")
            if compra.referencia and (anterior := base.repetida(con, compra)):
                return _repetir(con, compra, anterior)
            transaccion = calcular(compra, perfil, base.previas(con, compra.cliente, compra.fecha_hora))
            resultado = calificar(transaccion, request)
            disponible = base.disponible(con, compra.cliente, compra.fecha_hora)
            estado, regla = decidir(resultado.score, resultado.umbral, compra.monto, disponible)
            variables = transaccion.model_dump()
            modelo = f"{resultado.modelo} {resultado.version}"
            folio = base.guardar(con, compra, variables, resultado.score, modelo, estado)
            respuesta = dict(
                **resultado.model_dump(), umbral_bloqueo=UMBRAL_BLOQUEO, estado=estado, regla=regla,
                disponible=round(disponible, 2),
            )
            # Los milisegundos no incluyen confirmar la escritura en la base.
            base.anotar(con, folio, "sistema", estado, regla, {
                **respuesta, "ms": round((perf_counter() - inicio) * 1000, 1),
            })
        return _respuesta(folio, compra, respuesta, variables)

    def _respuesta(folio: str, compra: CompraNueva, datos: dict, variables: dict, repetida=False) -> CompraCalificada:
        return CompraCalificada(
            **datos, id=folio, fecha_hora=compra.fecha_hora, repetida=repetida,
            variables=[Variable(variable=v, valor=variables[v], origen=o) for v, o in ORIGEN.items()],
        )

    def _repetir(con, compra: CompraNueva, fila: dict) -> CompraCalificada:
        """Contesta lo mismo que la primera vez, sin cobrar de nuevo."""
        if fila["solicitud"] != compra.model_dump(mode="json"):
            raise HTTPException(409, f"La referencia {compra.referencia} ya se usó con otra compra.")
        primera = {k: v for k, v in base.bitacora(con, fila["folio"])[0]["datos"].items() if k != "ms"}
        return _respuesta(fila["folio"], compra, primera, fila["variables"], repetida=True)

    @rutas.get("/casos")
    def casos() -> list[Caso]:
        """Compras en revisión o bloqueadas que esperan a un analista."""
        with base.sesion() as con:
            return [Caso(**_caso(f)) for f in base.casos(con)]

    @rutas.get("/compras/{folio}")
    def expediente(folio: str) -> Expediente:
        with base.sesion() as con:
            fila = base.simulada(con, folio)
            if fila is None:
                raise HTTPException(404, f"No existe la compra {folio}.")
            return Expediente(**_caso(fila), decisiones=base.bitacora(con, folio))

    @rutas.post("/compras/{folio}/veredicto")
    def veredicto(folio: str, cuerpo: Veredicto) -> Expediente:
        """El analista confirma si fue fraude (F-3). Su respuesta queda guardada como etiqueta."""
        with base.sesion() as con:
            fila = base.simulada(con, folio, apartar=True)
            if fila is None:
                raise HTTPException(404, f"No existe la compra {folio}.")
            if fila["estado"] not in ("en_revision", "bloqueada"):
                raise HTTPException(409, f"La compra {folio} ya está resuelta.")
            estado, regla = "fraude", "F-3"
            if not cuerpo.fraude:
                # Mientras estaba bloqueada no apartó dinero, así que el límite pudo gastarse en otra compra.
                alcanza = fila["monto"] <= base.disponible(con, fila["cliente_id"], fila["fecha"], sin=folio)
                estado, regla = ("aprobada", "F-3") if alcanza else ("rechazada", "F-5")
            base.resolver(con, folio, estado, cuerpo.fraude)
            base.anotar(con, folio, "analista", estado, regla, {
                "fraude": cuerpo.fraude, "vio_las_razones": fila["razones"] is not None,
            })
            return Expediente(
                **_caso(base.simulada(con, folio)), decisiones=base.bitacora(con, folio)
            )

    @rutas.get("/operacion")
    def operacion() -> Resumen:
        with base.sesion() as con:
            return Resumen(**base.resumen(con))

    @rutas.delete("/simuladas")
    def borrar_todas() -> dict[str, int]:
        """Reinicia la demo: borra las compras simuladas y su bitácora. El historial del dataset no se toca."""
        with base.sesion() as con:
            return {"borradas": base.borrar_simuladas(con)}

    @rutas.delete("/clientes/{cliente}/simuladas")
    def empezar_de_nuevo(cliente: str) -> dict[str, int]:
        with base.sesion() as con:
            return {"borradas": base.borrar_simuladas(con, cliente)}

    return rutas

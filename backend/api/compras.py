"""Califica compras nuevas que llegan con pocos datos. El diseño está en docs/compra-nueva.md."""

from collections.abc import Callable

from fastapi import APIRouter, HTTPException, Request

from historial import base
from historial.variables import ORIGEN, calcular
from schemas import Cliente, CompraCalificada, CompraNueva, ResultadoFraude, TransaccionFraude, Variable


def crear_rutas(calificar: Callable[[TransaccionFraude, Request], ResultadoFraude]) -> APIRouter:
    """Recibe la función de /predecir, para que una compra simulada use el mismo modelo y umbral."""
    rutas = APIRouter(tags=["compras nuevas"])

    @rutas.get("/clientes")
    def clientes() -> list[Cliente]:
        with base.sesion() as con:
            return base.listar(con)

    @rutas.post("/compras")
    def comprar(compra: CompraNueva, request: Request) -> CompraCalificada:
        with base.sesion() as con:
            perfil = base.perfil(con, compra.cliente)
            if perfil is None:
                raise HTTPException(404, f"No existe el cliente {compra.cliente}.")
            transaccion = calcular(compra, perfil, base.previas(con, compra.cliente, compra.fecha_hora))
            resultado = calificar(transaccion, request)
            variables = transaccion.model_dump()
            folio = base.guardar(
                con, compra, variables, resultado.score, f"{resultado.modelo} {resultado.version}"
            )
        return CompraCalificada(
            **resultado.model_dump(), id=folio, fecha_hora=compra.fecha_hora,
            variables=[Variable(variable=v, valor=x, origen=ORIGEN[v]) for v, x in variables.items()],
        )

    @rutas.delete("/clientes/{cliente}/simuladas")
    def empezar_de_nuevo(cliente: str) -> dict[str, int]:
        """Borra solo las compras simuladas. El historial del dataset no se toca."""
        with base.sesion() as con:
            return {"borradas": base.borrar_simuladas(con, cliente)}

    return rutas

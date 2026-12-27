"""Rutas del agente. Los pasos llegan en vivo como eventos (Server-Sent Events)."""

from collections.abc import Callable
import json
import os

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from agente.contrato import EvaluacionFraude, Factor, Pregunta
from agente.grafo import conversar, crear_agente
from agente.redactor import crear_redactor
from agente.variables import describir
from schemas import ExplicacionFraude


def crear_rutas(explicacion: Callable[[str, Request], ExplicacionFraude]) -> APIRouter:
    """Recibe la función que explica una compra, para usar el mismo score que la vista Fraude."""
    rutas = APIRouter(prefix="/agente", tags=["agente"])

    def evaluar(folio: str, request: Request) -> EvaluacionFraude | None:
        try:
            e = explicacion(folio, request)
        except HTTPException as error:
            if error.status_code == 404:
                return None
            raise
        # Se citan las variables que subieron el score, que ya vienen ordenadas por peso.
        subieron = [describir(f.variable, f.valor) for f in e.factores if f.efecto > 0]
        return EvaluacionFraude(
            folio=e.id, modelo=e.modelo, score=e.score, umbral=e.umbral, alerta=e.alerta,
            factores=[Factor(nombre=nombre, valor=valor) for nombre, valor in subieron],
        )

    @rutas.get("/estado")
    def estado() -> dict[str, bool | str | None]:
        """Le dice a la página si puede usar el agente real."""
        redactor = crear_redactor()
        return {
            "reglamento": bool(os.environ.get("DATABASE_URL")),
            "redactor": redactor.nombre if redactor else None,
        }

    @rutas.post("/preguntar")
    def preguntar(cuerpo: Pregunta, request: Request) -> StreamingResponse:
        agente = crear_agente(crear_redactor(), lambda folio: evaluar(folio, request))
        eventos = (
            f"data: {json.dumps(evento, ensure_ascii=False)}\n\n"
            for evento in conversar(agente, cuerpo.pregunta)
        )
        # no-transform evita que un intermediario junte los eventos antes de entregarlos.
        return StreamingResponse(
            eventos, media_type="text/event-stream", headers={"Cache-Control": "no-cache, no-transform"}
        )

    return rutas

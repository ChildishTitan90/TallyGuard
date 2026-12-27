"""Rutas del agente. Los pasos llegan en vivo como eventos (Server-Sent Events)."""

import json
import os

from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from agente.contrato import EvaluarFolio, Pregunta
from agente.grafo import conversar, crear_agente
from agente.redactor import crear_redactor


def crear_rutas(evaluar_folio: EvaluarFolio | None = None) -> APIRouter:
    rutas = APIRouter(prefix="/agente", tags=["agente"])

    @rutas.get("/estado")
    def estado() -> dict[str, bool | str | None]:
        """Le dice a la página si puede usar el agente real."""
        redactor = crear_redactor()
        return {
            "reglamento": bool(os.environ.get("DATABASE_URL")),
            "redactor": redactor.nombre if redactor else None,
            "transacciones": evaluar_folio is not None,
        }

    @rutas.post("/preguntar")
    def preguntar(cuerpo: Pregunta) -> StreamingResponse:
        agente = crear_agente(crear_redactor(), evaluar_folio)
        eventos = (
            f"data: {json.dumps(evento, ensure_ascii=False)}\n\n"
            for evento in conversar(agente, cuerpo.pregunta)
        )
        # no-transform evita que un intermediario junte los eventos antes de entregarlos.
        return StreamingResponse(
            eventos, media_type="text/event-stream", headers={"Cache-Control": "no-cache, no-transform"}
        )

    return rutas

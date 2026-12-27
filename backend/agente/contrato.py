"""Lo que entra y sale del agente."""

from collections.abc import Callable
from typing import Literal

from pydantic import BaseModel, Field


class Pregunta(BaseModel):
    pregunta: str = Field(min_length=1, max_length=500)


class Cita(BaseModel):
    regla_id: str
    version: str


class Factor(BaseModel):
    nombre: str
    valor: str


class EvaluacionFraude(BaseModel):
    """Lo que devuelve evaluar_riesgo_fraude() para un folio."""

    folio: str
    modelo: str
    score: float
    umbral: float
    alerta: bool
    factores: list[Factor] = []


# Recibe un folio. Devuelve None si el folio no existe y lanza un error si no pudo evaluar.
EvaluarFolio = Callable[[str], EvaluacionFraude | None]

Desenlace = Literal["respondida", "no_se", "falta_dato", "fuera_de_tema", "revision_humana"]


class Respuesta(BaseModel):
    respuesta: str
    citas: list[Cita]
    desenlace: Desenlace
    agente: Literal["guard", "tally"] | None = None
    relacionadas: list[Cita] = []
    folio: str | None = Field(default=None, description="Alerta que se puede abrir en la vista Fraude.")
    redactor: str | None = Field(default=None, description="Modelo que redactó. Vacío si es texto del reglamento.")

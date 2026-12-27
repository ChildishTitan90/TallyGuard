"""API de inferencia de fraude para TG-48."""

from contextlib import asynccontextmanager
import os
from pathlib import Path
import sys
from typing import Literal

from fastapi import FastAPI, Request
import joblib
import pandas as pd
from pydantic import BaseModel

from api.agente import crear_rutas
from schemas import ResultadoFraude, Score, TransaccionFraude


PAQUETE_LOCAL = Path(__file__).resolve().parents[1] / "artifacts" / "modelo-v1"


class FichaFraude(BaseModel):
    dominio: Literal["fraude"]
    modelo: Literal["E32"]
    version: str
    umbral: Score
    columnas: dict[str, Literal["float64", "int64", "str"]]


def cargar_fraude(carpeta: Path):
    ficha_path = carpeta / "model_card.json"
    modelo_path = carpeta / "fraud_clf.joblib"
    if not ficha_path.is_file() or not modelo_path.is_file():
        raise FileNotFoundError(
            f"Configura TALLYGUARD_FRAUD_BUNDLE con el paquete E32 extraído. Ruta: {carpeta}"
        )

    ficha = FichaFraude.model_validate_json(ficha_path.read_text(encoding="utf-8"))
    if ficha.columnas.keys() != TransaccionFraude.model_fields.keys():
        raise ValueError("Las columnas de la ficha E32 no coinciden con el contrato de fraude.")

    # El Joblib de confianza referencia módulos src.* incluidos en el paquete.
    for nombre in ("ensambles_fraude.py", "boosting_fraude.py"):
        if not (carpeta / "src" / nombre).is_file():
            raise FileNotFoundError(f"Falta src/{nombre} en el paquete E32 de {carpeta}")
    sys.path.insert(0, str(carpeta))
    try:
        modelo = joblib.load(modelo_path)
    finally:
        sys.path.remove(str(carpeta))
    return ficha, modelo


@asynccontextmanager
async def lifespan(app: FastAPI):
    carpeta = Path(os.environ.get("TALLYGUARD_FRAUD_BUNDLE", str(PAQUETE_LOCAL))).resolve()
    app.state.ficha_fraude, app.state.modelo_fraude = cargar_fraude(carpeta)
    yield


app = FastAPI(title="TallyGuard", lifespan=lifespan)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/predecir", response_model=ResultadoFraude)
def predecir(transaccion: TransaccionFraude, request: Request) -> ResultadoFraude:
    ficha = request.app.state.ficha_fraude
    modelo = request.app.state.modelo_fraude
    fila = pd.DataFrame([transaccion.model_dump()], columns=list(ficha.columnas))
    fila = fila.astype(ficha.columnas)
    score = float(modelo.predict_proba(fila)[0, 1])
    return ResultadoFraude(
        modelo=ficha.modelo,
        version=ficha.version,
        score=score,
        umbral=ficha.umbral,
        alerta=score >= ficha.umbral,
    )


app.include_router(crear_rutas())

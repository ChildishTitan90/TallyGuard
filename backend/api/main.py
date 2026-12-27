"""API de fraude: score de E32 (TG-48), bandeja de un día y razones con SHAP."""

from contextlib import asynccontextmanager
import os
from pathlib import Path
import sys
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
import joblib
import pandas as pd
from pydantic import BaseModel

from api import agente, compras
from api.casos import cargar_dia
from api.explicacion import Explicador
from historial import base
from rag.base import SinBase
from schemas import (
    BandejaFraude, CompraAlerta, ExplicacionFraude, Factor, ResultadoFraude, Score, TransaccionFraude,
)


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


def preparar_dia(app: FastAPI) -> None:
    """Calcula una sola vez el score de cada compra del día y deja listo el explicador."""
    ficha, modelo = app.state.ficha_fraude, app.state.modelo_fraude
    app.state.identificacion, app.state.compras = cargar_dia(ficha.columnas)
    app.state.scores = pd.Series(modelo.predict_proba(app.state.compras)[:, 1], app.state.compras.index)
    app.state.explicador = Explicador(modelo, app.state.compras)


@asynccontextmanager
async def lifespan(app: FastAPI):
    carpeta = Path(os.environ.get("TALLYGUARD_FRAUD_BUNDLE", str(PAQUETE_LOCAL))).resolve()
    app.state.ficha_fraude, app.state.modelo_fraude = cargar_fraude(carpeta)
    preparar_dia(app)
    yield


app = FastAPI(title="TallyGuard", lifespan=lifespan)


@app.exception_handler(SinBase)
def sin_base(_: Request, error: SinBase) -> JSONResponse:
    return JSONResponse({"detail": str(error)}, status_code=503)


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


@app.get("/alertas", response_model=BandejaFraude)
def alertas(request: Request) -> BandejaFraude:
    """Compras del día que llegan al umbral, de mayor a menor score."""
    estado = request.app.state
    ficha, scores = estado.ficha_fraude, estado.scores
    elegidas = scores[scores >= ficha.umbral].sort_values(ascending=False, kind="stable")
    quien = estado.identificacion
    return BandejaFraude(
        modelo=ficha.modelo,
        version=ficha.version,
        umbral=ficha.umbral,
        fecha=quien["transaction_datetime"].iloc[0][:10],
        compras_revisadas=len(scores),
        alertas=[
            CompraAlerta(
                id=folio,
                cliente=quien.at[folio, "customer_id"],
                comercio=quien.at[folio, "merchant_id"],
                fecha_hora=quien.at[folio, "transaction_datetime"],
                score=score,
                datos=TransaccionFraude(**estado.compras.loc[[folio]].to_dict("records")[0]),
            )
            for folio, score in elegidas.items()
        ],
    )


@app.get("/transacciones/{folio}/explicacion", response_model=ExplicacionFraude)
def explicacion(folio: str, request: Request) -> ExplicacionFraude:
    """Score de una compra y cuánto lo movió cada variable."""
    estado = request.app.state
    if folio in estado.scores.index:
        return explicar(folio, estado.compras.loc[[folio]], float(estado.scores[folio]), estado)
    fila = None
    if folio.startswith(base.PREFIJO_NUEVAS):
        with base.sesion() as con:
            fila = base.simulada(con, folio)
    if fila is None:
        raise HTTPException(404, f"No existe la compra {folio}.")
    if fila["razones"]:
        return ExplicacionFraude(**fila["razones"])
    columnas = estado.ficha_fraude.columnas
    compra = pd.DataFrame([fila["variables"]], columns=list(columnas)).astype(columnas)
    e = explicar(folio, compra, float(estado.modelo_fraude.predict_proba(compra)[0, 1]), estado)
    # Se guardan las que vio el analista: después se puede saber con qué razones decidió.
    with base.sesion() as con:
        base.guardar_razones(con, folio, e.model_dump(mode="json"))
    return e


def explicar(folio: str, fila: pd.DataFrame, score: float, estado) -> ExplicacionFraude:
    ficha = estado.ficha_fraude
    score_base, efectos = estado.explicador.explicar(folio, fila)
    valores = fila.to_dict("records")[0]
    return ExplicacionFraude(
        id=folio,
        modelo=ficha.modelo,
        version=ficha.version,
        score=score,
        umbral=ficha.umbral,
        alerta=score >= ficha.umbral,
        score_base=score_base,
        factores=[
            Factor(variable=v, valor=valores[v], efecto=e)
            for v, e in sorted(efectos.items(), key=lambda par: -abs(par[1]))
        ],
    )


app.include_router(agente.crear_rutas(explicacion))
app.include_router(compras.crear_rutas(predecir))

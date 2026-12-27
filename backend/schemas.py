"""Propuesta para TG-47. El cuerpo de la petición es el vector de entrada de E32."""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

Indicador = Annotated[int, Field(ge=0, le=1)]
Score = Annotated[float, Field(ge=0, le=1)]


class TransaccionFraude(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)

    transaction_amount: float
    merchant_category: str
    merchant_country: str
    transaction_hour: Annotated[int, Field(ge=0, le=23)]
    transaction_day_of_week: str
    card_present: Indicador
    customer_age: int
    customer_gender: str
    customer_state: str
    account_age_days: int
    credit_limit: float
    credit_score: int
    num_cards_held: int
    transactions_last_1h: int
    transactions_last_24h: int
    transactions_last_7d: int
    amount_last_1h: float
    amount_last_24h: float
    days_since_last_transaction: float
    distance_from_home_km: float
    distance_from_last_tx_km: float
    international_transaction: Indicador
    high_risk_country: Indicador
    amount_vs_avg_ratio: float
    used_chip: Indicador
    used_pin: Indicador
    transaction_channel: str
    device_type: str
    browser: str
    is_weekend: Indicador
    avg_transaction_amount_30d: float
    std_transaction_amount_30d: float
    num_declined_last_30d: int
    num_chargebacks_ever: int
    email_domain: str


class ResultadoFraude(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)

    modelo: str
    version: str
    score: Score
    umbral: Score
    alerta: bool


class CompraAlerta(BaseModel):
    id: str
    cliente: str
    comercio: str
    fecha_hora: str
    score: Score
    datos: TransaccionFraude


class BandejaFraude(BaseModel):
    modelo: str
    version: str
    umbral: Score
    fecha: str
    compras_revisadas: int
    alertas: list[CompraAlerta]


class Factor(BaseModel):
    variable: str
    valor: float | int | str
    # En log-momios: positivo sube el score y negativo lo baja.
    efecto: float


class ExplicacionFraude(ResultadoFraude):
    id: str
    # Score de partida: el promedio (en log-momios) de las compras del mismo día.
    score_base: Score
    # Las 35 variables, de la que más movió el score a la que menos.
    factores: list[Factor]

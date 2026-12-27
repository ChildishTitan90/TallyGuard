"""Propuesta para TG-47. El cuerpo de la petición es el vector de entrada de E32."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, NaiveDatetime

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


class CompraNueva(BaseModel):
    """Lo que manda una terminal o una tienda en línea. Lo demás se calcula con el perfil y el historial."""

    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    cliente: str
    monto: Annotated[float, Field(gt=0, le=20_000)]
    giro: Literal[
        "Auto & Transportation", "Clothing & Apparel", "Education", "Electronics & Technology",
        "Entertainment & Streaming", "Financial Services", "Gas Station", "Grocery & Supermarket",
        "Healthcare & Pharmacy", "Home Improvement", "Hotel & Lodging", "Online Retail", "Restaurant & Dining",
        "Travel & Airlines", "Utilities & Telecom",
    ]
    pais: Literal[
        "Australia", "Brazil", "Canada", "China", "France", "Germany", "India", "Italy", "Japan", "Mexico",
        "Netherlands", "Nigeria", "Romania", "Russia", "South Africa", "South Korea", "Spain", "UAE", "UK", "USA",
    ]
    canal: Literal["ATM", "In-store", "Mobile App", "Online"]
    # Solo importan en tienda.
    chip: bool = True
    nip: bool = False
    # Solo importan en línea.
    dispositivo: Literal["Desktop", "Mobile"] = "Mobile"
    navegador: Literal["Chrome", "Edge", "Firefox", "Other", "Safari"] = "Chrome"
    # Sin zona horaria, como las fechas del dataset.
    fecha_hora: NaiveDatetime
    # La pone la terminal. Si reenvía la compra con la misma referencia, no se cobra otra vez.
    referencia: Annotated[str, Field(min_length=1, max_length=64)] | None = None


class Cliente(BaseModel):
    id: str
    estado: str
    compra_promedio: float
    limite: float
    compras: int
    ultima_compra: datetime
    simuladas: int


class Variable(BaseModel):
    variable: str
    valor: float | int | str
    origen: Literal["compra", "perfil", "historial", "calculada", "estimada"]


Estado = Literal["aprobada", "en_revision", "bloqueada", "rechazada", "fraude"]


class CompraCalificada(ResultadoFraude):
    id: str
    fecha_hora: datetime
    umbral_bloqueo: Score
    estado: Estado
    # Regla del reglamento que decidió.
    regla: str
    disponible: float
    repetida: bool = False
    variables: list[Variable]


class Caso(BaseModel):
    id: str
    cliente: str
    fecha_hora: datetime
    monto: float
    giro: str
    pais: str
    canal: str
    score: Score
    estado: Estado
    es_fraude: bool | None


class Decision(BaseModel):
    momento: datetime
    quien: Literal["sistema", "analista"]
    estado: Estado
    regla: str
    datos: dict


class Expediente(Caso):
    decisiones: list[Decision]


class Veredicto(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fraude: bool


class Resumen(BaseModel):
    compras: int
    aprobadas: int
    en_revision: int
    bloqueadas: int
    rechazadas: int
    fraudes_confirmados: int
    falsas_alarmas: int
    ms_p95: float | None

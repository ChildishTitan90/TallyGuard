"""Convierte una compra con pocos datos en las 35 variables que pide E32.

`calcular` es una función pura: la usan la API y scripts/comparar_historial.py. Así lo que se compara contra
el dataset es lo mismo que se usa al calificar.
"""

from datetime import datetime, timedelta
from typing import Literal, NamedTuple

from historial.geografia import ALTO_RIESGO, PAIS_CLIENTES, km, punto
from schemas import CompraNueva, TransaccionFraude

PERFIL = (
    "customer_age", "customer_gender", "customer_state", "account_age_days", "credit_limit", "credit_score",
    "num_cards_held", "avg_transaction_amount_30d", "std_transaction_amount_30d", "num_chargebacks_ever", "email_domain",
)
HISTORIAL = (
    "transactions_last_1h", "transactions_last_24h", "transactions_last_7d", "amount_last_1h", "amount_last_24h",
    "days_since_last_transaction", "num_declined_last_30d",
)
ESTIMADAS = ("distance_from_home_km", "distance_from_last_tx_km")
CALCULADAS = (
    "transaction_hour", "transaction_day_of_week", "is_weekend", "international_transaction", "high_risk_country",
    "amount_vs_avg_ratio",
)
Origen = Literal["compra", "perfil", "historial", "calculada", "estimada"]
ORIGEN: dict[str, Origen] = {v: "compra" for v in TransaccionFraude.model_fields} | {
    v: origen
    for origen, variables in (
        ("perfil", PERFIL), ("historial", HISTORIAL), ("calculada", CALCULADAS), ("estimada", ESTIMADAS)
    )
    for v in variables
}

DIAS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
# Medianas del dataset, de enero a agosto, para compras sin un viaje de por medio.
KM_DESDE_CASA = 17.0
KM_ENTRE_COMPRAS = 13.3
# Cambiar de país solo cuenta como salto si pasó menos de un día: con más tiempo, el cliente pudo viajar.
VIAJE = timedelta(days=1)
# Para un cliente sin compras previas. El dataset llega a 47 días.
DIAS_SIN_COMPRAS = 30.0


class CompraPrevia(NamedTuple):
    fecha: datetime
    monto: float
    pais: str
    rechazada: bool = False


def aparato(compra: CompraNueva) -> dict[str, int | str]:
    """El canal decide el dispositivo. Los valores son los que usa el dataset para cada canal."""
    if compra.canal == "ATM":
        # El dataset marca los cajeros como tarjeta no presente, sin chip y con NIP.
        return dict(card_present=0, used_chip=0, used_pin=1, device_type="ATM", browser="N/A")
    if compra.canal == "In-store":
        return dict(card_present=1, used_chip=int(compra.chip), used_pin=int(compra.nip),
                    device_type="POS Terminal", browser="N/A")
    if compra.canal == "Mobile App":
        return dict(card_present=0, used_chip=0, used_pin=0, device_type="Mobile", browser="App")
    return dict(card_present=0, used_chip=0, used_pin=0, device_type=compra.dispositivo, browser=compra.navegador)


def calcular(compra: CompraNueva, perfil: dict, previas: list[CompraPrevia]) -> TransaccionFraude:
    """`previas` son los intentos de compra anteriores a este, también los rechazados: una ráfaga de intentos
    es señal de fraude aunque el banco los detenga. La compra nueva no se cuenta a sí misma."""
    fecha = compra.fecha_hora

    def desde(**ventana) -> list[float]:
        return [p.monto for p in previas if fecha - p.fecha <= timedelta(**ventana)]

    hora, dia, semana = desde(hours=1), desde(days=1), desde(days=7)
    ultima = max(previas, key=lambda p: p.fecha, default=None)
    estado = perfil["customer_state"]
    fuera = compra.pais != PAIS_CLIENTES
    aqui = punto(compra.pais, estado)
    casa = km(punto(PAIS_CLIENTES, estado), aqui) if fuera else KM_DESDE_CASA
    viajo = ultima and ultima.pais != compra.pais and fecha - ultima.fecha <= VIAJE
    viaje = km(punto(ultima.pais, estado), aqui) if viajo else KM_ENTRE_COMPRAS
    promedio = perfil["avg_transaction_amount_30d"]
    return TransaccionFraude(
        **{v: perfil[v] for v in PERFIL},
        **aparato(compra),
        transaction_amount=compra.monto,
        merchant_category=compra.giro,
        merchant_country=compra.pais,
        transaction_channel=compra.canal,
        transaction_hour=fecha.hour,
        transaction_day_of_week=DIAS[fecha.weekday()],
        is_weekend=int(fecha.weekday() >= 5),
        international_transaction=int(fuera),
        high_risk_country=int(compra.pais in ALTO_RIESGO),
        amount_vs_avg_ratio=round(compra.monto / promedio, 3),
        transactions_last_1h=len(hora),
        transactions_last_24h=len(dia),
        transactions_last_7d=len(semana),
        amount_last_1h=round(sum(hora), 2),
        amount_last_24h=round(sum(dia), 2),
        days_since_last_transaction=(
            round((fecha - ultima.fecha) / timedelta(days=1), 1) if ultima else DIAS_SIN_COMPRAS
        ),
        distance_from_home_km=casa,
        distance_from_last_tx_km=viaje,
        num_declined_last_30d=sum(p.rechazada and fecha - p.fecha <= timedelta(days=30) for p in previas),
    )

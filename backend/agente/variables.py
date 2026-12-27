"""Cómo se llaman en español las 35 variables del modelo de fraude. La página usa los mismos nombres."""

SI_NO = {
    "card_present": "tarjeta presente", "international_transaction": "compra internacional",
    "high_risk_country": "país de alto riesgo", "used_chip": "uso del chip", "used_pin": "uso del NIP",
    "is_weekend": "fin de semana",
}
DINERO = {
    "transaction_amount": "monto", "credit_limit": "límite de crédito", "amount_last_1h": "gasto en la última hora",
    "amount_last_24h": "gasto en 24 horas", "avg_transaction_amount_30d": "compra promedio en 30 días",
    "std_transaction_amount_30d": "variación de sus compras en 30 días",
}
CON_UNIDAD = {
    "transaction_hour": ("hora de la compra", "h"), "customer_age": ("edad del cliente", "años"),
    "account_age_days": ("antigüedad de la cuenta", "días"),
    "days_since_last_transaction": ("tiempo desde la compra anterior", "días"),
    "distance_from_home_km": ("distancia desde casa", "km"),
    "distance_from_last_tx_km": ("distancia de la compra anterior", "km"),
    "amount_vs_avg_ratio": ("monto contra su promedio", "veces"),
}
SIN_UNIDAD = {
    "merchant_category": "giro del comercio", "merchant_country": "país del comercio",
    "transaction_day_of_week": "día de la semana", "customer_gender": "género del cliente",
    "customer_state": "estado del cliente", "credit_score": "puntaje de crédito",
    "num_cards_held": "tarjetas del cliente", "transactions_last_1h": "compras en la última hora",
    "transactions_last_24h": "compras en 24 horas", "transactions_last_7d": "compras en 7 días",
    "transaction_channel": "canal", "device_type": "dispositivo", "browser": "navegador",
    "num_declined_last_30d": "rechazos en 30 días", "num_chargebacks_ever": "contracargos previos",
    "email_domain": "correo del cliente",
}


def describir(variable: str, valor: str | int | float) -> tuple[str, str]:
    """Nombre y valor como los leería un analista: ('distancia desde casa', '2,310.5 km')."""
    if variable in SI_NO:
        return SI_NO[variable], "sí" if valor else "no"
    if variable in DINERO:
        return DINERO[variable], f"US${valor:,.2f}"
    nombre, unidad = CON_UNIDAD.get(variable) or (SIN_UNIDAD[variable], "")
    texto = valor if isinstance(valor, str) else f"{valor:,.1f}".removesuffix(".0")
    return nombre, f"{texto} {unidad}".strip()

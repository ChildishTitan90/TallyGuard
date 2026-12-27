"""Qué se hace con una compra según su score y el límite de la tarjeta (reglas F-1 y F-5)."""

from rag.reglamento import leer_valor

# El costo de cada opción y cómo se eligió este número están en docs/autorizacion.md.
UMBRAL_BLOQUEO = leer_valor("umbral_bloqueo")


def decidir(score: float, umbral: float, monto: float, disponible: float) -> tuple[str, str]:
    """Devuelve (estado, regla). El fraude se revisa primero: un ataque se detiene aunque no quede límite."""
    if score >= UMBRAL_BLOQUEO:
        return "bloqueada", "F-1"
    if monto > disponible:
        return "rechazada", "F-5"
    return ("en_revision" if score >= umbral else "aprobada"), "F-1"

"""Lo que el agente decide sin modelo de lenguaje, y la revisión que siempre se aplica."""

import re

from agente.contrato import EvaluacionFraude
from agente.redactor import Borrador, Decision
from historial.decision import UMBRAL_BLOQUEO


FOLIO_FRAUDE = re.compile(r"\b(?:TXN-\d{8}|T-\d{5})\b", re.IGNORECASE)
FOLIO_CREDITO = re.compile(r"\bS-\d{4}\b", re.IGNORECASE)
REGLA = re.compile(r"\b[CFA]-\d+\b", re.IGNORECASE)
NUMERO = re.compile(r"\d+(?:[.,]\d+)*")

# "esta compra", "la solicitud del cliente": habla de un caso, pero no dice cuál.
CASO_FRAUDE = re.compile(r"\b(?:est[ae]|mi|la) (?:compra|transacci[oó]n|alerta|cargo)\b", re.IGNORECASE)
CASO_CREDITO = re.compile(r"\b(?:est[ae]|mi|la) (?:solicitud|pr[eé]stamo|cr[eé]dito)\b", re.IGNORECASE)
PREGUNTA_GENERAL = re.compile(r"\b(?:regla|pol[ií]tica|reglamento|qu[eé] pasa|cu[aá]ndo|qui[eé]n|qu[eé] es|c[oó]mo|si)\b", re.IGNORECASE)
DOMINIO = re.compile(
    r"fraud|bloque|transac|compra|alerta|score|umbral|tarjeta|cr[eé]dit|pr[eé]st|monto|solicitud|impago|p[eé]rdida"
    r"|contraoferta|rechaz|regla|pol[ií]tica|agente|herramienta|cita|revisi[oó]n|analista|modelo"
    r"|\b(?:PD|LGD|SHAP)\b|\b[cfa]-\d",
    re.IGNORECASE,
)

# Cómo lo dice la gente y cómo lo dice el reglamento.
SINONIMOS = [
    (r"cu[aá]nto.*prest|m[aá]ximo.*prest|prest.*m[aá]ximo", "monto seguro"),
    (r"otra oferta|menos dinero|ofrecer menos|supera|demasiado", "contraoferta monto pedido no cumple"),
    (r"congel|deten|parar|retener|para siempre", "bloqueo temporal analista"),
    (r"por qu[eé].*(alerta|sospech|marc)|explic|motivo", "alerta explica factores score"),
    (r"invent|de memoria|alucin", "agente no calcula herramienta"),
    (r"no pag|incumpl|moros", "PD pérdida esperada préstamo"),
    (r"no (?:sirve|funciona|responde)|se cae|ca[ií]d", "herramienta falla no responde"),
]


def decidir(pregunta: str) -> Decision:
    general = PREGUNTA_GENERAL.search(pregunta)
    if CASO_FRAUDE.search(pregunta) and not general:
        tema = "fraude"
    elif CASO_CREDITO.search(pregunta) and not general:
        tema = "credito"
    else:
        tema = "reglamento" if DOMINIO.search(pregunta) else "fuera"
    # Sin modelo de lenguaje no se puede reformular después, así que los sinónimos van desde el principio.
    sinonimos = [palabras for patron, palabras in SINONIMOS if re.search(patron, pregunta, re.IGNORECASE)]
    return Decision(tema=tema, consulta=" ".join([pregunta, *sinonimos]))


def explicar_fraude(e: EvaluacionFraude) -> Borrador:
    """Aplica F-1: el umbral de revisión viene de la ficha del modelo y el de bloqueo, del reglamento."""
    if not e.alerta:
        texto = (f"El modelo {e.modelo} le dio a {e.folio} un score de {e.score:.3f}, menor que el umbral de "
                 f"revisión ({e.umbral:.3f}). La transacción sigue normal.")
        return Borrador(hay_respuesta=True, respuesta=texto, citas=["F-1"])
    bloqueo = e.score >= UMBRAL_BLOQUEO
    if bloqueo:
        texto = (f"El modelo {e.modelo} le dio a {e.folio} un score de {e.score:.3f}, que alcanza el umbral de "
                 f"bloqueo ({UMBRAL_BLOQUEO:.3f}). El bloqueo es temporal y solo un analista puede volverlo definitivo. ")
    else:
        texto = (f"El modelo {e.modelo} le dio a {e.folio} un score de {e.score:.3f}, que alcanza el umbral de "
                 f"revisión ({e.umbral:.3f}). La debe ver un analista antes de seguir. ")
    if e.factores:
        texto += "Lo que más subió el score fue: " + ", ".join(f"{f.nombre} ({f.valor})" for f in e.factores[:3]) + "."
    else:
        texto += "La explicación de los factores no está disponible."
    return Borrador(hay_respuesta=True, respuesta=texto, citas=["F-1", *(["F-3"] if bloqueo else []), "F-4"])


def problemas(borrador: Borrador, permitidas: set[str], evidencia: str) -> str | None:
    """Revisa citas (A-2) y números (A-1). Devuelve qué está mal, o None si todo está bien."""
    citas = {c.upper() for c in borrador.citas}
    en_texto = {r.upper() for r in REGLA.findall(borrador.respuesta)}
    if not citas:
        return "La respuesta no cita ninguna regla."
    if ajenas := (citas | en_texto) - permitidas:
        return f"Cita reglas que no están en la evidencia: {', '.join(sorted(ajenas))}."
    if sueltas := en_texto - citas:
        return f"Menciona reglas que faltan en las citas: {', '.join(sorted(sueltas))}."
    numeros = set(NUMERO.findall(REGLA.sub("", borrador.respuesta)))
    if inventados := numeros - set(NUMERO.findall(REGLA.sub("", evidencia))):
        return f"Usa números que no están en la evidencia: {', '.join(sorted(inventados))}."
    return None

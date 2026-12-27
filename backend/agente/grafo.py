"""El agente de TallyGuard en LangGraph (TG-60). El diseño está en docs/rag.md.

decidir -> herramienta o búsqueda -> redactar -> verificar -> respuesta con citas
"""

from collections.abc import Callable, Iterator
import logging
from typing import Literal, TypedDict

from langgraph.config import get_stream_writer
from langgraph.graph import END, START, StateGraph

from agente import reglas_fijas
from agente.contrato import Cita, EvaluacionFraude, EvaluarFolio, Respuesta
from agente.redactor import Borrador, Redactor
from rag.base import SinBase
from rag.buscar import Modo, ReglaEncontrada, buscar, por_id


log = logging.getLogger(__name__)
MAX_REFORMULACIONES = 2
MAX_REDACCIONES = 2
# Sin modelo de lenguaje se muestra la primera regla. Con él conviene darle más para que elija.
REGLAS_SIN_LLM, REGLAS_CON_LLM = 3, 6


class Estado(TypedDict, total=False):
    pregunta: str
    tema: str
    folio: str | None
    consulta: str
    reformulaciones: int
    reglas: list[ReglaEncontrada]
    evaluacion: EvaluacionFraude | None
    # Lo que se puede decir sin modelo de lenguaje; también es el respaldo si la redacción falla.
    base: Borrador
    borrador: Borrador
    redactor: str | None
    redacciones: int
    correccion: str
    respuesta: Respuesta


class Paso:
    """Avisa a la página que un paso empezó y cómo terminó."""

    def __init__(self, texto: str, detalle: str = ""):
        self.texto, self.detalle = texto, detalle

    def __enter__(self):
        self._avisa = get_stream_writer()
        self._manda("inicio")
        self.estado = "fin"
        return self

    def falla(self, texto: str, detalle: str = ""):
        self.estado, self.texto, self.detalle = "fallo", texto, detalle

    def _manda(self, estado: str):
        self._avisa({"tipo": "paso", "estado": estado, "texto": self.texto, "detalle": self.detalle})

    def __exit__(self, tipo, *_):
        if tipo is None:
            self._manda(self.estado)


def _citas(reglas: list[ReglaEncontrada]) -> list[Cita]:
    return [Cita(regla_id=r.regla_id, version=r.version) for r in reglas]


def _quien(estado: Estado) -> Literal["guard", "tally"] | None:
    if estado.get("tema") == "fraude":
        return "guard"
    if estado.get("tema") == "credito":
        return "tally"
    letra = estado["reglas"][0].regla_id[0] if estado.get("reglas") else ""
    return {"F": "guard", "C": "tally"}.get(letra)


def _conducta(estado: Estado, regla_id: str, texto: str, desenlace: str) -> dict:
    """Respuestas fijas que siguen una regla del agente (A-3, A-4, A-5)."""
    return {"respuesta": Respuesta(
        respuesta=texto, citas=_citas(por_id([regla_id])), desenlace=desenlace, agente=_quien(estado)
    )}


def _evidencia(estado: Estado) -> str:
    partes = [r.texto for r in estado["reglas"]]
    if estado.get("evaluacion"):
        partes.append("[Resultado de evaluar_riesgo_fraude()]\n" + estado["base"].respuesta)
    return "\n\n".join(partes)


def crear_agente(
    redactor: Redactor | None = None, evaluar_folio: EvaluarFolio | None = None, modo: Modo | None = None
):
    def con_redactor(llamada: Callable, respaldo: Callable):
        """Usa el modelo de lenguaje y, si falla, avisa y sigue con las reglas fijas."""
        if redactor is None:
            return respaldo(), False
        try:
            return llamada(redactor), True
        except Exception:
            log.exception("El modelo de lenguaje falló")
            with Paso("Llamó al modelo de lenguaje") as paso:
                paso.falla("El modelo de lenguaje no respondió", "Sigo con reglas fijas")
            return respaldo(), False

    def decidir(estado: Estado) -> dict:
        pregunta = estado["pregunta"]
        inicio = {"reformulaciones": 0, "redacciones": 0, "correccion": "", "redactor": None}
        with Paso("Revisó el tema de la pregunta") as paso:
            # Un folio escrito manda: no hace falta que el modelo de lenguaje lo interprete.
            for tema, patron in (("fraude", reglas_fijas.FOLIO_FRAUDE), ("credito", reglas_fijas.FOLIO_CREDITO)):
                if folio := patron.search(pregunta):
                    paso.detalle = folio[0].upper()
                    return inicio | {"tema": tema, "folio": folio[0].upper(), "consulta": pregunta}
            decision, _ = con_redactor(
                lambda r: r.decidir(pregunta), lambda: reglas_fijas.decidir(pregunta)
            )
            if decision.tema == "fuera":
                paso.falla("Revisó el tema de la pregunta", "Fuera de alcance")
        # La consulta del modelo de lenguaje se suma a las palabras del analista; no las reemplaza.
        fija = reglas_fijas.decidir(pregunta).consulta
        consulta = fija if decision.consulta in ("", fija) else f"{fija} {decision.consulta}"
        return inicio | {"tema": decision.tema, "folio": None, "consulta": consulta}

    def fuera_de_tema(estado: Estado) -> dict:
        return _conducta(estado, "A-5", (
            "Eso queda fuera de lo que atiendo. Puedo ayudarte con alertas de fraude, solicitudes de "
            "crédito y el reglamento."
        ), "fuera_de_tema")

    def falta_dato(estado: Estado) -> dict:
        ejemplo = "TXN-00000000" if estado["tema"] == "fraude" else "S-0000"
        cosa = "la transacción" if estado["tema"] == "fraude" else "la solicitud"
        with Paso("Revisó los datos de la pregunta") as paso:
            paso.falla("Revisó los datos de la pregunta", "Falta el folio")
        return _conducta(
            estado, "A-3", f"Necesito el folio de {cosa} para revisarla. Tiene esta forma: {ejemplo}.", "falta_dato"
        )

    def evaluar_fraude(estado: Estado) -> dict:
        folio = estado["folio"]
        evaluacion, motivo = None, ""
        with Paso("Llamó al modelo de fraude", "evaluar_riesgo_fraude()") as paso:
            if evaluar_folio is None:
                motivo = "La consulta de transacciones todavía no está conectada"
                paso.falla("El modelo de fraude no respondió", "Sin conexión")
            else:
                try:
                    evaluacion = evaluar_folio(folio)
                except Exception:
                    log.exception("evaluar_riesgo_fraude() falló con %s", folio)
                    motivo = "El modelo de fraude no respondió"
                    paso.falla(motivo, "evaluar_riesgo_fraude()")
                else:
                    if evaluacion is None:
                        paso.falla("Buscó el folio", folio)
        if motivo:
            return _conducta(estado, "A-4", (
                f"{motivo}, así que no pude decidir sobre {folio}. El caso debe pasar a revisión humana."
            ), "revision_humana")
        if evaluacion is None:
            return _conducta(estado, "A-3", f"No encuentro el folio {folio}. Revísalo y vuelve a escribirlo.", "falta_dato")
        base = reglas_fijas.explicar_fraude(evaluacion)
        with Paso("Buscó en el reglamento", "consultar_politica_bancaria()"):
            reglas = por_id(base.citas)
        return {"evaluacion": evaluacion, "base": base, "reglas": reglas}

    def evaluar_credito(estado: Estado) -> dict:
        # El modelo de crédito todavía no se publica. Aquí irá evaluar_solicitud_credito().
        with Paso("Llamó al modelo de crédito", "evaluar_solicitud_credito()") as paso:
            paso.falla("El modelo de crédito no está disponible", "Todavía no se publica")
        return _conducta(estado, "A-4", (
            f"El modelo de crédito todavía no está publicado, así que no pude decidir sobre {estado['folio']}. "
            "El caso debe pasar a revisión humana."
        ), "revision_humana")

    def buscar_reglas(estado: Estado) -> dict:
        with Paso("Buscó en el reglamento", "consultar_politica_bancaria()") as paso:
            reglas = buscar(estado["consulta"], REGLAS_CON_LLM if redactor else REGLAS_SIN_LLM, modo)
            if not reglas:
                paso.falla("Buscó en el reglamento", "Sin resultados")
        if not reglas:
            return {"reglas": []}
        principal = reglas[0]
        # El texto que se busca empieza con la línea de contexto; aquí basta la regla con sus parámetros.
        regla = principal.texto.partition("\n")[2].replace("\nParámetros de esta regla:\n", "\n\nParámetros:\n\n")
        return {"reglas": reglas, "base": Borrador(
            hay_respuesta=True, citas=[principal.regla_id],
            respuesta=f"Esto dice la regla {principal.regla_id}, {principal.titulo}:\n\n{regla}",
        )}

    def reformular(estado: Estado) -> dict:
        with Paso("Buscó con otras palabras") as paso:
            nueva, _ = con_redactor(
                lambda r: r.reformular(estado["pregunta"], estado["consulta"]),
                lambda: None,
            )
            if not nueva or nueva == estado["consulta"]:
                paso.falla("Buscó con otras palabras", "No hay otra forma de buscarlo")
                return {"reformulaciones": MAX_REFORMULACIONES + 1}
            paso.detalle = nueva
        return {"consulta": nueva, "reformulaciones": estado["reformulaciones"] + 1, "redacciones": 0}

    def no_se(estado: Estado) -> dict:
        return _conducta(estado, "A-2", (
            "No encontré una regla que responda eso en políticas v0, y no contesto sin una regla que lo respalde."
        ), "no_se")

    def redactar(estado: Estado) -> dict:
        intentos = estado["redacciones"] + 1
        if redactor is None or intentos > MAX_REDACCIONES:
            return {"borrador": estado["base"], "redactor": None, "redacciones": intentos}
        with Paso("Redactó la respuesta", redactor.nombre):
            borrador, uso_llm = con_redactor(
                lambda r: r.redactar(estado["pregunta"], _evidencia(estado), estado["correccion"]),
                lambda: estado["base"],
            )
        return {"borrador": borrador, "redactor": redactor.nombre if uso_llm else None, "redacciones": intentos}

    def verificar(estado: Estado) -> dict:
        borrador, encontradas = estado["borrador"], estado["reglas"]
        evaluacion = estado.get("evaluacion")
        if not borrador.hay_respuesta:
            return {"correccion": ""}
        with Paso("Verificó las citas") as paso:
            error = None
            # La base copia el reglamento o repite a la herramienta, así que no hay nada que contrastar.
            if estado["redactor"]:
                error = reglas_fijas.problemas(borrador, {r.regla_id for r in encontradas}, _evidencia(estado))
            if error:
                log.warning("Respuesta descartada: %s", error)
                paso.falla("Descartó la respuesta", error)
                return {"correccion": f"Tu respuesta anterior se descartó. {error} Corrígela."}
            citadas = {c.upper() for c in borrador.citas}
            citas = [r for r in encontradas if r.regla_id in citadas]
            paso.detalle = ", ".join(r.regla_id for r in citas)
        return {"correccion": "", "respuesta": Respuesta(
            respuesta=borrador.respuesta, citas=_citas(citas), desenlace="respondida", agente=_quien(estado),
            relacionadas=_citas([r for r in encontradas if r not in citas][:2]), redactor=estado["redactor"],
            folio=evaluacion.folio if evaluacion and evaluacion.alerta else None,
        )}

    def tras_decidir(estado: Estado) -> str:
        if estado["tema"] == "fuera":
            return "fuera_de_tema"
        if estado["tema"] == "reglamento":
            return "buscar_reglas"
        if not estado["folio"]:
            return "falta_dato"
        return "evaluar_fraude" if estado["tema"] == "fraude" else "evaluar_credito"

    def tras_buscar(estado: Estado) -> str:
        if estado["reglas"]:
            return "redactar"
        return "reformular" if estado["reformulaciones"] < MAX_REFORMULACIONES else "no_se"

    def tras_verificar(estado: Estado) -> str:
        if estado.get("respuesta"):
            return END
        if estado["correccion"]:
            return "redactar"
        # Las reglas encontradas no contestan: se busca de otra forma antes de rendirse.
        return "reformular" if estado["reformulaciones"] < MAX_REFORMULACIONES else "no_se"

    g = StateGraph(Estado)
    for nodo in (decidir, fuera_de_tema, falta_dato, evaluar_fraude, evaluar_credito, buscar_reglas,
                 reformular, no_se, redactar, verificar):
        g.add_node(nodo.__name__, nodo)
    g.add_edge(START, "decidir")
    g.add_conditional_edges("decidir", tras_decidir, [
        "fuera_de_tema", "falta_dato", "evaluar_fraude", "evaluar_credito", "buscar_reglas"])
    g.add_conditional_edges("evaluar_fraude", lambda e: END if e.get("respuesta") else "redactar", ["redactar", END])
    g.add_conditional_edges("buscar_reglas", tras_buscar, ["redactar", "reformular", "no_se"])
    g.add_conditional_edges(
        "reformular", lambda e: "no_se" if e["reformulaciones"] > MAX_REFORMULACIONES else "buscar_reglas",
        ["buscar_reglas", "no_se"])
    g.add_edge("redactar", "verificar")
    g.add_conditional_edges("verificar", tras_verificar, ["redactar", "reformular", "no_se", END])
    for final in ("fuera_de_tema", "falta_dato", "evaluar_credito", "no_se"):
        g.add_edge(final, END)
    return g.compile()


def conversar(agente, pregunta: str) -> Iterator[dict]:
    """Manda los pasos mientras ocurren y termina con la respuesta o con un error."""
    try:
        for parte in agente.stream({"pregunta": pregunta}, stream_mode=["custom", "updates"], version="v2"):
            if parte["type"] == "custom":
                yield parte["data"]
                continue
            for cambio in parte["data"].values():
                if cambio and cambio.get("respuesta"):
                    yield {"tipo": "respuesta", **cambio["respuesta"].model_dump()}
    except SinBase as error:
        log.error("Sin reglamento: %s", error)
        yield {"tipo": "error", "detalle": "El reglamento no está disponible, así que no puedo responder con citas."}
    except Exception:
        log.exception("El agente falló")
        yield {"tipo": "error", "detalle": "El agente falló y no pudo responder."}

"""Corre el examen del agente y escribe reports/eval_rag.md.

    uv run --locked python -m eval.evaluar

Con TALLYGUARD_VECTORES=1 (al indexar y al evaluar) también compara la búsqueda por significado.
Con GOOGLE_API_KEY también examina al agente con el modelo de lenguaje.
"""

from datetime import date
from pathlib import Path
import time

import yaml

from agente.grafo import conversar, crear_agente
from agente.redactor import Redactor, crear_redactor
from rag import vectores
from rag.buscar import buscar


PREGUNTAS = Path(__file__).with_name("preguntas_agente.yaml")
REPORTE = Path(__file__).resolve().parents[2] / "reports" / "eval_rag.md"
# Gemini gratis acepta 15 llamadas por minuto y una pregunta usa de 1 a 3.
PAUSA = 9
NOMBRES = {"palabras": "Solo palabras", "vectores": "Solo vectores", "hibrida": "Búsqueda híbrida"}


def lugar(encontradas: list[str], esperadas: list[str]) -> int | None:
    """Lugar (desde 1) de la primera regla correcta."""
    return next((i for i, regla in enumerate(encontradas, start=1) if regla in esperadas), None)


def medir_busqueda(preguntas: list[dict], modo: str) -> dict:
    # Solo cuentan las preguntas que se contestan con el reglamento.
    con_regla = [p for p in preguntas if p["desenlace"] == "respondida"]
    lugares = [
        lugar([r.regla_id for r in buscar(p["pregunta"], modo=modo)], p["reglas_esperadas"]) for p in con_regla
    ]
    return {
        "total": len(con_regla),
        "aciertos": sum(1 for n in lugares if n),
        "primeras": sum(1 for n in lugares if n == 1),
        "mrr": sum(1 / n for n in lugares if n) / len(con_regla),
    }


def medir_agente(preguntas: list[dict], modo: str, redactor: Redactor | None = None) -> list[dict]:
    agente = crear_agente(redactor, modo=modo)
    filas = []
    for p in preguntas:
        if redactor:
            time.sleep(PAUSA)
        final = list(conversar(agente, p["pregunta"]))[-1]
        if final["tipo"] == "error":
            raise RuntimeError(f"{p['id']}: {final['detalle']}")
        citas = [c["regla_id"] for c in final["citas"]]
        bien = final["desenlace"] == p["desenlace"] and (
            not p["reglas_esperadas"] or lugar(citas, p["reglas_esperadas"]) is not None
        )
        filas.append({"id": p["id"], "pregunta": p["pregunta"], "desenlace": final["desenlace"],
                      "citas": citas, "bien": bien, "respuesta": final["respuesta"]})
    return filas


def tabla(filas: list[dict]) -> list[str]:
    return [
        "| | Pregunta | Terminó en | Citó | Resultado |", "|---|---|---|---|:-:|",
        *[f"| {f['id']} | {f['pregunta']} | {f['desenlace']} | {', '.join(f['citas'])} | {'bien' if f['bien'] else 'mal'} |"
          for f in filas],
    ]


def escribir(busquedas: dict[str, dict], agentes: dict[str, list[dict]], con_llm: list[dict], modelo: str) -> str:
    def fila(nombre: str, filas: list[dict]) -> str:
        return f"| {nombre} | {sum(f['bien'] for f in filas)}/{len(filas)} |"

    lineas = [
        "# Evaluación de la búsqueda y del agente", "",
        f"Generado por `backend/eval/evaluar.py` el {date.today():%Y-%m-%d}. No editar a mano.", "",
        "## Búsqueda en el reglamento", "",
        "| Configuración | Regla correcta en las 3 primeras | Regla correcta en primer lugar | MRR |",
        "|---|:-:|:-:|:-:|",
        *[f"| {NOMBRES[modo]} | {m['aciertos']}/{m['total']} | {m['primeras']}/{m['total']} | {m['mrr']:.2f} |"
          for modo, m in busquedas.items()],
        "", "## Agente completo", "",
        "Acertar es terminar como se esperaba y citar al menos una regla correcta. El agente se ajustó viendo estas",
        "mismas preguntas, así que el resultado es optimista: falta medirlo con preguntas nuevas (TG-66).", "",
        "| Configuración | Aciertos |", "|---|:-:|",
        *[fila(f"Sin modelo de lenguaje, {NOMBRES[modo].lower()}", filas) for modo, filas in agentes.items()],
    ]
    if con_llm:
        lineas.append(fila(f"Con {modelo}, solo palabras", con_llm))
    lineas += ["", "### Sin modelo de lenguaje, solo palabras", "", *tabla(agentes["palabras"])]
    if con_llm:
        lineas += [
            "", f"### Con {modelo}, solo palabras", "", *tabla(con_llm),
            "", "### Respuestas para revisar la fidelidad", "",
            "Una persona debe revisar que cada respuesta diga solo lo que dice la regla. El código no lo comprueba.", "",
            *[f"- **{f['id']}** {f['respuesta']}" for f in con_llm],
        ]
    return "\n".join([*lineas, ""])


def main():
    preguntas = yaml.safe_load(PREGUNTAS.read_text(encoding="utf-8"))
    modos = list(NOMBRES) if vectores.activos() else ["palabras"]
    redactor = crear_redactor()
    texto = escribir(
        {m: medir_busqueda(preguntas, m) for m in modos},
        {m: medir_agente(preguntas, m) for m in modos},
        medir_agente(preguntas, "palabras", redactor) if redactor else [],
        redactor.nombre if redactor else "",
    )
    REPORTE.parent.mkdir(exist_ok=True)
    REPORTE.write_text(texto, encoding="utf-8")
    print(texto)


if __name__ == "__main__":
    main()

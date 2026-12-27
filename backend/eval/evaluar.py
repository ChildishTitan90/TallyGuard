"""Corre el examen del agente y escribe reports/eval_rag.md.

    uv run --locked python -m eval.evaluar

Con TALLYGUARD_VECTORES=1 (al indexar y al evaluar) también compara la búsqueda por significado.
"""

from datetime import date
from pathlib import Path

import yaml

from agente.grafo import conversar, crear_agente
from agente.redactor import crear_redactor
from rag import vectores
from rag.buscar import buscar


PREGUNTAS = Path(__file__).with_name("preguntas_agente.yaml")
REPORTE = Path(__file__).resolve().parents[2] / "reports" / "eval_rag.md"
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


def medir_agente(preguntas: list[dict], modo: str) -> list[dict]:
    agente = crear_agente(crear_redactor(), modo=modo)
    filas = []
    for p in preguntas:
        final = list(conversar(agente, p["pregunta"]))[-1]
        if final["tipo"] == "error":
            raise RuntimeError(f"{p['id']}: {final['detalle']}")
        citas = [c["regla_id"] for c in final["citas"]]
        bien = final["desenlace"] == p["desenlace"] and (
            not p["reglas_esperadas"] or lugar(citas, p["reglas_esperadas"]) is not None
        )
        filas.append({"id": p["id"], "pregunta": p["pregunta"], "desenlace": final["desenlace"],
                      "citas": citas, "bien": bien, "redactor": final["redactor"]})
    return filas


def escribir(busquedas: dict[str, dict], agentes: dict[str, list[dict]]) -> str:
    agente = agentes["palabras"]
    redactores = sorted({f["redactor"] for f in agente if f["redactor"]})
    lineas = [
        "# Evaluación de la búsqueda y del agente", "",
        f"Generado por `backend/eval/evaluar.py` el {date.today():%Y-%m-%d}. No editar a mano.", "",
        "## Búsqueda en el reglamento", "",
        "| Configuración | Regla correcta en las 3 primeras | Regla correcta en primer lugar | MRR |",
        "|---|:-:|:-:|:-:|",
    ]
    for modo, m in busquedas.items():
        lineas.append(f"| {NOMBRES[modo]} | {m['aciertos']}/{m['total']} | {m['primeras']}/{m['total']} | {m['mrr']:.2f} |")
    lineas += [
        "", "## Agente completo", "",
        f"Modelo de lenguaje: {', '.join(redactores) or 'ninguno (reglas fijas y texto del reglamento)'}.", "",
        "Acertar es terminar como se esperaba y citar una regla correcta.", "",
        "| Configuración | Aciertos |", "|---|:-:|",
        *[f"| {NOMBRES[modo]} | {sum(f['bien'] for f in filas)}/{len(filas)} |" for modo, filas in agentes.items()],
        "", "### Detalle con solo palabras (lo que usa la API)", "",
        "| | Pregunta | Terminó en | Citó | Resultado |", "|---|---|---|---|:-:|",
    ]
    for f in agente:
        lineas.append(f"| {f['id']} | {f['pregunta']} | {f['desenlace']} | {', '.join(f['citas'])} | {'bien' if f['bien'] else 'mal'} |")
    lineas += [
        "", "La fidelidad de cada respuesta (que diga solo lo que dice la regla) todavía la revisa una persona.", "",
    ]
    return "\n".join(lineas)


def main():
    preguntas = yaml.safe_load(PREGUNTAS.read_text(encoding="utf-8"))
    modos = list(NOMBRES) if vectores.activos() else ["palabras"]
    texto = escribir(
        {m: medir_busqueda(preguntas, m) for m in modos}, {m: medir_agente(preguntas, m) for m in modos}
    )
    REPORTE.parent.mkdir(exist_ok=True)
    REPORTE.write_text(texto, encoding="utf-8")
    print(texto)


if __name__ == "__main__":
    main()

"""Corta el reglamento en un pedazo (chunk) por regla y lee la tabla de parámetros."""

from dataclasses import dataclass
from pathlib import Path
import re


POLITICAS = Path(__file__).resolve().parents[1] / "politicas" / "politicas_v0.md"
VERSION = "v0"


@dataclass(frozen=True)
class Regla:
    regla_id: str
    titulo: str
    seccion: str
    cuerpo: str
    parametros: tuple[str, ...] = ()
    version: str = VERSION

    @property
    def texto(self) -> str:
        """Lo que se guarda y se busca: línea de contexto, regla y sus parámetros."""
        contexto = f"[Políticas {self.version} · {self.seccion} · {self.regla_id} · {self.titulo}]"
        partes = [contexto, self.cuerpo]
        if self.parametros:
            partes.append("Parámetros de esta regla:\n" + "\n".join(self.parametros))
        return "\n".join(partes)


def leer_parametros(documento: str) -> dict[str, list[str]]:
    """Devuelve, por regla, líneas como '- umbral_bloqueo (...): pendiente. Lo fija: ...'."""
    parametros: dict[str, list[str]] = {}
    fila = r"^\| `(\w+)` \| ([CFA]-\d+) \| (.+?) \| (.+?) \| (.+?) \| (.+?) \|$"
    for nombre, regla_id, que_es, valor, quien, _ in re.findall(fila, documento, re.MULTILINE):
        linea = f"- {nombre} ({que_es}): {valor}. Lo fija: {quien}."
        parametros.setdefault(regla_id, []).append(linea)
    return parametros


def leer_valor(parametro: str, ruta: Path = POLITICAS) -> float:
    """El número de la tabla de parámetros. Falla si sigue pendiente, para no decidir con un valor inventado."""
    fila = re.search(rf"^\| `{parametro}` \|[^|]+\|[^|]+\| ([^|]+) \|", ruta.read_text(encoding="utf-8"), re.MULTILINE)
    if not fila or not re.fullmatch(r"\d+(\.\d+)?", fila[1].strip()):
        raise ValueError(f"El parámetro {parametro} no tiene un número en {ruta.name}")
    return float(fila[1])


def leer_reglas(ruta: Path = POLITICAS) -> list[Regla]:
    documento = ruta.read_text(encoding="utf-8")
    parametros = leer_parametros(documento)
    reglas = []
    for seccion in re.split(r"^## ", documento, flags=re.MULTILINE)[1:]:
        nombre = seccion.splitlines()[0].strip()
        for parte in re.split(r"^### ", seccion, flags=re.MULTILINE)[1:]:
            encabezado, _, cuerpo = parte.partition("\n")
            coincide = re.fullmatch(r"([CFA]-\d+) · (.+)", encabezado.strip())
            if not coincide:
                raise ValueError(f"Encabezado de regla con otro formato: '{encabezado}'")
            regla_id, titulo = coincide.groups()
            cuerpo = re.sub(r"\n---\s*$", "", cuerpo.strip()).strip()
            reglas.append(Regla(regla_id, titulo, nombre, cuerpo, tuple(parametros.get(regla_id, ()))))
    ids = [r.regla_id for r in reglas]
    if not ids or len(ids) != len(set(ids)):
        raise ValueError(f"El reglamento está vacío o repite reglas: {ids}")
    return reglas

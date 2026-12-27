"""Descarga el paquete del modelo de fraude y comprueba que sea el correcto.

Uso desde backend/:

    uv run --locked python scripts/descargar_modelo.py

Lee dos variables de entorno:
- TALLYGUARD_MODELO_URL: enlace al ZIP publicado en Releases de tallyguard-models.
- TALLYGUARD_MODELO_SHA256: huella del ZIP. Si no coincide, no se instala nada.

Sin TALLYGUARD_MODELO_URL usa el paquete que ya esté en la carpeta.
"""

import hashlib
import io
import os
from pathlib import Path
import shutil
import sys
import tempfile
from urllib.request import urlopen
import zipfile

CARPETA = Path(__file__).resolve().parents[1] / "artifacts" / "modelo-v1"
HUELLA = ".sha256"


def descargar(url: str) -> bytes:
    if not url.startswith("https://"):
        raise ValueError("TALLYGUARD_MODELO_URL debe empezar con https://")
    with urlopen(url, timeout=60) as respuesta:
        return respuesta.read()


def instalar(contenido: bytes, sha256: str, carpeta: Path) -> None:
    obtenido = hashlib.sha256(contenido).hexdigest()
    if obtenido != sha256.lower():
        raise ValueError(f"El ZIP no es el esperado. SHA-256 esperado: {sha256}. Obtenido: {obtenido}")

    with tempfile.TemporaryDirectory() as temporal:
        with zipfile.ZipFile(io.BytesIO(contenido)) as paquete:
            paquete.extractall(temporal)
        # El ZIP puede traer los archivos sueltos o dentro de una carpeta.
        fichas = list(Path(temporal).rglob("model_card.json"))
        if len(fichas) != 1:
            raise ValueError(f"El ZIP debe traer un solo model_card.json y trae {len(fichas)}")
        shutil.rmtree(carpeta, ignore_errors=True)
        shutil.copytree(fichas[0].parent, carpeta)
    (carpeta / HUELLA).write_text(obtenido, encoding="utf-8")


def preparar(carpeta: Path, url: str, sha256: str) -> str:
    if not url:
        if (carpeta / "model_card.json").is_file():
            return f"Se usa el modelo que ya está en {carpeta}"
        raise ValueError(
            f"Falta el modelo. Extrae el ZIP en {carpeta} o define "
            "TALLYGUARD_MODELO_URL y TALLYGUARD_MODELO_SHA256."
        )
    if not sha256:
        raise ValueError("Falta TALLYGUARD_MODELO_SHA256 para comprobar el ZIP.")
    huella = carpeta / HUELLA
    if huella.is_file() and huella.read_text(encoding="utf-8") == sha256.lower():
        return "El modelo ya estaba descargado"
    instalar(descargar(url), sha256, carpeta)
    return f"Modelo descargado y comprobado en {carpeta}"


if __name__ == "__main__":
    try:
        print(preparar(
            Path(os.environ.get("TALLYGUARD_FRAUD_BUNDLE") or CARPETA),
            os.environ.get("TALLYGUARD_MODELO_URL", "").strip(),
            os.environ.get("TALLYGUARD_MODELO_SHA256", "").strip(),
        ))
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        sys.exit(f"No se pudo preparar el modelo: {error}")

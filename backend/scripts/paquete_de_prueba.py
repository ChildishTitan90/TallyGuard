"""Crea un modelo falso con la misma forma que E32, para probar el contenedor sin el modelo real.

Siempre responde lo mismo, así que no sirve para decidir nada. Uso desde backend/:

    uv run --locked python scripts/paquete_de_prueba.py artifacts/modelo-v1
"""

import json
from pathlib import Path
import sys

import joblib
import pandas as pd
from sklearn.dummy import DummyClassifier

EJEMPLO = Path(__file__).resolve().parents[1] / "examples" / "transaccion_fraude.json"
TIPOS = {float: "float64", int: "int64", str: "str"}


def crear(carpeta: Path) -> None:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from schemas import TransaccionFraude

    if (carpeta / "model_card.json").exists():
        sys.exit(f"Ya hay un modelo en {carpeta}. No se reemplaza.")
    fila = TransaccionFraude(**json.loads(EJEMPLO.read_text(encoding="utf-8"))).model_dump()
    (carpeta / "src").mkdir(parents=True)
    for nombre in ("ensambles_fraude.py", "boosting_fraude.py"):
        (carpeta / "src" / nombre).touch()
    modelo = DummyClassifier(strategy="prior").fit(pd.DataFrame([fila] * 4), [0, 0, 0, 1])
    joblib.dump(modelo, carpeta / "fraud_clf.joblib")
    ficha = {
        "dominio": "fraude", "modelo": "E32", "version": "prueba", "umbral": 0.02,
        "columnas": {nombre: TIPOS[type(valor)] for nombre, valor in fila.items()},
    }
    (carpeta / "model_card.json").write_text(json.dumps(ficha, indent=2), encoding="utf-8")


if __name__ == "__main__":
    crear(Path(sys.argv[1]))

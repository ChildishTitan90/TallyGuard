"""Compara las variables que calcula la app contra las que trae el dataset, y mide el efecto en E32.

Uso desde backend/, con el CSV completo de tallyguard-models:

    uv run --locked python scripts/comparar_historial.py ruta/credit_card_fraud_detection_2026.csv [modelo.joblib carpeta_src]

Sin modelo solo compara valores. Con modelo mide septiembre y octubre: tiene que ser un E32 entrenado con
enero a agosto, porque el de la app ya vio esos meses. `carpeta_src` es la raíz de tallyguard-models.
"""

from pathlib import Path
import sys

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, roc_auc_score

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from historial.variables import ESTIMADAS, HISTORIAL, ORIGEN, PERFIL, CompraPrevia, calcular
from schemas import CompraNueva, TransaccionFraude

VARIABLES = list(TransaccionFraude.model_fields)
UMBRAL = 0.020


def leer(ruta: str) -> pd.DataFrame:
    """Misma preparación que el entrenamiento: día de la semana y fin de semana salen de la fecha."""
    datos = pd.read_csv(ruta, keep_default_na=False, na_values=[""])
    fecha = pd.to_datetime(datos["transaction_datetime"], format="%Y-%m-%d %H:%M:%S")
    datos["transaction_datetime"] = fecha
    datos["transaction_day_of_week"] = fecha.dt.day_name()
    datos["is_weekend"] = fecha.dt.day_of_week.ge(5).astype(int)
    return datos.sort_values(["transaction_datetime", "transaction_id"]).reset_index(drop=True)


def recalcular(datos: pd.DataFrame) -> pd.DataFrame:
    """Rehace cada compra como si acabara de llegar: solo con sus datos básicos, el perfil y lo anterior."""
    previas: dict[str, list[CompraPrevia]] = {}
    filas = []
    for f in datos.to_dict("records"):
        fecha = f["transaction_datetime"].to_pydatetime()
        en_linea = f["transaction_channel"] == "Online"
        compra = CompraNueva(
            cliente=f["customer_id"], monto=f["transaction_amount"], giro=f["merchant_category"],
            pais=f["merchant_country"], canal=f["transaction_channel"], fecha_hora=fecha,
            chip=f["used_chip"], nip=f["used_pin"],
            **({"dispositivo": f["device_type"], "navegador": f["browser"]} if en_linea else {}),
        )
        antes = previas.setdefault(f["customer_id"], [])
        filas.append(calcular(compra, {v: f[v] for v in PERFIL}, antes).model_dump())
        antes.append(CompraPrevia(fecha, compra.monto, compra.pais))
    return pd.DataFrame(filas, columns=VARIABLES)


def comparar(datos: pd.DataFrame, nuevas: pd.DataFrame) -> pd.DataFrame:
    filas = []
    for v in VARIABLES:
        a, b = datos[v], nuevas[v]
        if a.dtype.kind in "if":
            # El dataset redondea sus razones; se acepta el error de ese redondeo.
            igual = np.isclose(a, b, rtol=0.005, atol=0.002)
            medias = (a.mean(), b.mean())
        else:
            igual, medias = a.eq(b).to_numpy(), ("", "")
        filas.append((v, ORIGEN[v], igual.mean(), *medias))
    return pd.DataFrame(filas, columns=["variable", "origen", "coincide", "media dataset", "media calculada"])


def medir(modelo, X: pd.DataFrame, y: pd.Series, columnas) -> str:
    s = modelo.predict_proba(X[list(columnas)].astype(columnas))[:, 1]
    alerta = s >= UMBRAL
    return (f"AP {average_precision_score(y, s):.3f}  ROC-AUC {roc_auc_score(y, s):.3f}  "
            f"alertas {alerta.sum():,}  fraudes {y[alerta].sum()} de {y.sum()}")


def main(ruta: str, modelo: str | None = None, raiz: str | None = None) -> None:
    datos = leer(ruta)
    nuevas = recalcular(datos)
    tabla = comparar(datos, nuevas)
    print(tabla.to_string(index=False, formatters={"coincide": "{:.1%}".format}))
    print(f"\nCoinciden siempre: {tabla['coincide'].eq(1).sum()} de {len(tabla)}")
    if not modelo:
        return
    import joblib

    sys.path.insert(0, raiz or ".")
    e32 = joblib.load(modelo)
    cuando = datos["transaction_datetime"].between("2026-09-01", "2026-10-31 23:59:59")
    X, N, y = datos.loc[cuando, VARIABLES], nuevas.loc[cuando], datos.loc[cuando, "is_fraud"]
    columnas = X.dtypes.to_dict()
    print("\nE32 en septiembre y octubre")
    casos = {
        "Datos del dataset": [], "Historial calculado": HISTORIAL, "Distancias y rechazos estimados": ESTIMADAS,
        "Todo calculado, como en la app": [*HISTORIAL, *ESTIMADAS],
    }
    for nombre, cambian in casos.items():
        print(f"  {nombre:34}{medir(e32, X.assign(**{v: N[v] for v in cambian}), y, columnas)}")


if __name__ == "__main__":
    main(*sys.argv[1:4])

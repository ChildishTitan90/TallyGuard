# backend de TallyGuard
Aquí vive el Python de la app. La API de fraude sirve E32 con FastAPI. Las políticas están en `politicas/`.

## Arrancar la API de fraude

Usa Python 3.12 y [uv](https://docs.astral.sh/uv/). Desde `backend/`, extrae el ZIP de confianza de E32 en `artifacts/modelo-v1/`. La carpeta debe contener `model_card.json`, `fraud_clf.joblib` y `src/`. Si ya tienes la carpeta extraída en otro lugar, define `TALLYGUARD_FRAUD_BUNDLE` con esa ruta antes de arrancar. `artifacts/` está fuera de Git.

```powershell
uv sync --locked
uv run --locked main.py
```

Abre [Swagger](http://127.0.0.1:8000/docs) o prueba desde otra terminal en `backend/`.

```powershell
$transaccion = Get-Content -Raw examples/transaccion_fraude.json
Invoke-RestMethod http://127.0.0.1:8000/predecir -Method Post -ContentType application/json -Body $transaccion
```

`POST /predecir` recibe los 35 campos definidos en `schemas.py` y devuelve `modelo`, `version`, `score`, `umbral` y `alerta`. `GET /health` comprueba que la API responde. La API carga el modelo al arrancar y compara cada score con el umbral de la ficha. La primera versión recibe las variables ya calculadas. La búsqueda por ID se puede conectar después.

## Bandeja de alertas y razones

- `GET /alertas` devuelve las compras del 31 de diciembre de 2026 que llegan al umbral, de mayor a menor score.
- `GET /transacciones/{folio}/explicacion` devuelve el score de una compra de ese día y cuánto lo movió cada una de las 35 variables (SHAP). La primera vez tarda cerca de 2 segundos; después se contesta de memoria. Un folio desconocido responde 404.

```powershell
Invoke-RestMethod http://127.0.0.1:8000/transacciones/TXN-00099804/explicacion
```

Las compras están en `casos/`, sin las columnas que dicen si fueron fraude. Para usar otro día está `scripts/extraer_dia.py`. El porqué de cada decisión está en [`docs/explicacion-fraude.md`](../docs/explicacion-fraude.md).

## Pruebas

```powershell
uv run --locked python -m unittest discover -s tests
```

## Contenedor y descarga del modelo

`scripts/descargar_modelo.py` baja el ZIP de `TALLYGUARD_MODELO_URL`, comprueba `TALLYGUARD_MODELO_SHA256` y lo instala. El contenedor lo corre al arrancar. `scripts/paquete_de_prueba.py` crea un modelo falso para probar el contenedor. Los pasos para correrlo y publicarlo están en [`docs/despliegue.md`](../docs/despliegue.md).

# backend de TallyGuard
Aquí vive el Python de la app. La API de fraude sirve E32 con FastAPI. El agente está en `agente/`, el buscador en `rag/`, el examen en `eval/` y las políticas en `politicas/`.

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

## Compras nuevas con pocos datos

`POST /compras` recibe lo que manda una terminal y completa las 35 variables con el perfil y el historial del cliente. Necesita PostgreSQL.

```powershell
uv run --locked python -m historial.cargar   # guarda 263 clientes y sus compras de 2026
```

- `GET /clientes` lista los clientes.
- `POST /compras` recibe `cliente`, `monto`, `giro`, `pais`, `canal` y `fecha_hora`, y según el canal `chip` y `nip`, o `dispositivo` y `navegador`. Devuelve la decisión, el score y de dónde salió cada variable, y guarda la compra. Con `referencia`, reenviarla no la cobra dos veces.
- `GET /casos` lista lo que espera a un analista y `POST /compras/{folio}/veredicto` recibe `{"fraude": true}` o `false`.
- `GET /compras/{folio}` devuelve la compra con su bitácora y `GET /operacion`, los totales.
- `DELETE /simuladas` reinicia la demo. `DELETE /clientes/{cliente}/simuladas` borra las compras simuladas de ese cliente.
- El folio nuevo (`TXN-9...`) sirve en `/transacciones/{folio}/explicacion` y en el agente.

Nueve variables no coinciden con el dataset y eso baja el desempeño de E32. Las razones y la medición están en [`docs/compra-nueva.md`](../docs/compra-nueva.md). Cómo se decide cada compra está en [`docs/autorizacion.md`](../docs/autorizacion.md).

## El agente

Contesta preguntas sobre el reglamento con citas y avisa cada paso en vivo. Necesita PostgreSQL con pgvector;
el del repo se enciende con `docker compose up -d base`.

```powershell
$env:DATABASE_URL = "postgresql://tallyguard:local@localhost:5432/tallyguard"
uv run --locked python -m rag.indexar      # guarda el reglamento; repítelo si cambia
uv run --locked main.py
```

| Variable | Para qué sirve |
|---|---|
| `DATABASE_URL` | Dirección de PostgreSQL. Sin ella el agente avisa que no puede responder y fraude sigue igual. |
| `GOOGLE_API_KEY` | Opcional. Clave de Gemini para que un modelo de lenguaje redacte. Sin ella se muestra la regla textual. |
| `TALLYGUARD_LLM` | Opcional. Modelo de Gemini; por defecto `gemini-3.5-flash-lite`. |
| `TALLYGUARD_VECTORES` | `1` enciende la búsqueda por significado. Vuelve a indexar después. Usa cerca de 880 MB. |

- `POST /agente/preguntar` recibe `{"pregunta": "..."}` y manda eventos: varios `paso` y al final `respuesta` o `error`.
- `GET /agente/estado` dice qué piezas están conectadas.
- `uv run --locked python -m eval.evaluar` corre el examen y escribe `reports/eval_rag.md`.

El diseño y sus razones están en [`docs/rag.md`](../docs/rag.md).

## Pruebas

Las pruebas de búsqueda se saltan si no hay `DATABASE_URL`.

```powershell
uv run --locked python -m unittest discover -s tests
```

## Contenedor y descarga del modelo

`scripts/descargar_modelo.py` baja el ZIP de `TALLYGUARD_MODELO_URL`, comprueba `TALLYGUARD_MODELO_SHA256` y lo instala. El contenedor lo corre al arrancar. `scripts/paquete_de_prueba.py` crea un modelo falso para probar el contenedor. Los pasos para correrlo y publicarlo están en [`docs/despliegue.md`](../docs/despliegue.md).

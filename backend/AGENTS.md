# AGENTS.md

## Alcance

Estas instrucciones aplican a `backend/` y complementan el [AGENTS.md de la raíz](../AGENTS.md). Aquí vive la API FastAPI de TallyGuard. El entrenamiento, la evaluación y la exportación de modelos se hacen en `tallyguard-models`.

## Paquete local de fraude

- Usa el paquete **Modelo de fraude E32 · v1** compartido por el equipo y comprueba el SHA-256 del ZIP antes de extraerlo. Coloca `model_card.json`, `fraud_clf.joblib` y `src/` en `backend/artifacts/modelo-v1/`. Para usar un paquete extraído en otra carpeta, configura `TALLYGUARD_FRAUD_BUNDLE` antes de iniciar la API.
- Mantén `artifacts/` fuera de Git. Comparte el ZIP y su SHA-256 por el canal privado del equipo. Carga únicamente paquetes de confianza, porque Joblib deserializa código Python.
- La ficha identifica `dominio: fraude`, `modelo: E32` y la versión técnica `modelo-v1`. Mantén juntos el modelo, su ficha y los módulos del paquete. Usa Python 3.12 y las versiones de inferencia fijadas en `uv.lock`.

## Contrato de la API

- [`api/main.py`](api/main.py) carga E32 al arrancar. `POST /predecir` recibe las 35 variables ya calculadas y devuelve `modelo`, `version`, `score`, `umbral` y `alerta`. `GET /health` comprueba que la API responde.
- `GET /alertas` y `GET /transacciones/{folio}/explicacion` sirven un día del dataset (`casos/`). No agregues a esos archivos `is_fraud`, `fraud_type` ni `fraud_amount_lost`. Los efectos SHAP están en log-momios y suman el score junto con `score_base`.
- Mantén la validación en [`schemas.py`](schemas.py). Construye la fila en el orden y con los tipos de la ficha. Usa el score de la clase positiva y la regla `score >= umbral`, con el umbral de la ficha.
- Antes de cambiar los campos del endpoint, coordina el cambio con quienes mantienen el contrato de TG-47 y consumen la API. La búsqueda por folio cubre solo el día cargado. Cuando se amplíe, recupera las variables requeridas antes de llamar al modelo. Mantén separados los contratos de fraude y crédito.

## Agente y reglamento

- `agente/grafo.py` define el ciclo y `agente/reglas_fijas.py` revisa citas y números. Toda respuesta redactada por el modelo de lenguaje pasa por esa revisión antes de salir.
- El agente no calcula ni inventa: repite lo que devuelve una herramienta. Crédito responde "revisión humana" hasta que exista su modelo.
- Si cambias `politicas/politicas_v0.md`, corre `python -m rag.indexar` y el examen (`python -m eval.evaluar`).

## Verificación

Desde `backend/`, instala las dependencias fijadas y ejecuta las pruebas. Las pruebas del contrato usan un modelo simulado y se pueden correr sin el paquete E32.

```powershell
uv sync --locked
uv run --locked python -m unittest discover -s tests
```

Para verificar la integración real, arranca con `uv run --locked main.py`, envía [la transacción ficticia](examples/transaccion_fraude.json) a `POST /predecir` y compara la respuesta con `respuesta_ejemplo.json` del paquete. Consulta el [README del backend](README.md) para el comando completo.

FROM python:3.12-slim

# LightGBM necesita libgomp1.
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:0.11.32 /uv /usr/local/bin/uv

WORKDIR /app
ENV UV_LINK_MODE=copy PYTHONUNBUFFERED=1 PATH="/app/.venv/bin:$PATH"

# Primero las dependencias: si solo cambia el código, no se vuelven a instalar.
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project --no-cache

COPY . .
RUN useradd --create-home app && mkdir -p artifacts && chown app artifacts
USER app

EXPOSE 8000
# El modelo no va dentro de la imagen: se descarga y se comprueba al arrancar.
# Si hay base de datos, también se actualizan el índice del reglamento y los clientes de la demo.
# Si eso falla, la bandeja de fraude sigue funcionando.
CMD ["sh", "-c", "python scripts/descargar_modelo.py || exit 1; if [ -n \"$DATABASE_URL\" ]; then python -m rag.indexar || echo 'No se pudo indexar el reglamento'; python -m historial.cargar || echo 'No se pudieron cargar los clientes'; fi; exec uvicorn api.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

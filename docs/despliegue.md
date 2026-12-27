# Cómo trabajar en la página y publicarla

La página y la API viven en este repo. El modelo se entrena en
[`tallyguard-models`](https://github.com/ChildishTitan90/tallyguard-models).

```mermaid
flowchart LR
    N[Navegador] --> V[Vercel<br/>página Next.js]
    V -->|/api/...| R[Render<br/>API en un contenedor]
    REL[[Release del modelo<br/>tallyguard-models]] -->|se descarga y se comprueba al arrancar| R
```

El navegador solo habla con la página. La página le pasa a la API lo que llega a `/api/...`.

## Qué hay en cada carpeta

| Carpeta | Qué es |
|---|---|
| `public/` | La página: `index.html`, estilos, `js/` y los clips de Guard y Tally. |
| `edificio-3d/` | El edificio de la portada. Al construir la página se genera `public/js/edificio.js`, que no se edita a mano. |
| `src/app/` | Next.js. Tiene el puente hacia la API; las vistas nuevas en React van aquí. |
| `backend/` | La API de Python. |

## Verla en tu computadora

**Con Docker** (un programa que corre todo en cajas ya preparadas). Es la forma más corta:

1. Instala [Docker Desktop](https://www.docker.com/products/docker-desktop/) y ábrelo.
2. Extrae el ZIP del modelo E32 en `backend/artifacts/modelo-v1/`.
3. En la carpeta del repo, corre `docker compose up --build`.
4. Abre <http://localhost:3000>.

Sin el modelo la página abre igual, pero la API se apaga.

**Sin Docker**, en dos terminales. Los cambios de `src/` se ven al guardar; los de `public/`, al recargar:

```bash
# Terminal 1: la página
npm ci
npm run dev

# Terminal 2: la API
cd backend
uv sync --locked
uv run --locked main.py
```

## Hacer un cambio

1. Actualiza tu copia y crea una rama: `git switch main`, `git pull`, `git switch -c feat/TG-00-mi-cambio`.
2. Haz el cambio, súbelo y abre un pull request.
3. GitHub revisa el código, corre las pruebas y enciende la página con la API usando un modelo falso.
   Vercel deja en el pull request un enlace para ver tu cambio.
4. Si todo sale en verde y tu compañero lo aprueba, únelo a `main`. La página y la API se publican solas.

## Conectar los servicios (una sola vez)

Lo hace el dueño del repo, porque los planes gratis conectan los repos de la propia cuenta de GitHub.

### 1. Publicar el modelo

1. En `tallyguard-models`, entra a **Releases** y luego a **Draft a new release**.
2. Usa la etiqueta `modelo-v1`, adjunta el ZIP de E32 y publica. **El archivo queda público.**
3. Copia el enlace del ZIP y su SHA-256 (la huella que comprueba que el archivo no cambió).
   En Windows: `Get-FileHash modelo.zip`.

### 2. API en Render

1. Entra a [Render](https://dashboard.render.com/) con GitHub y dale acceso a este repo.
2. Elige **New > Blueprint** y selecciona el repo. Render lee [`render.yaml`](../render.yaml).
3. Pega el enlace en `TALLYGUARD_MODELO_URL` y la huella en `TALLYGUARD_MODELO_SHA256`.
4. Opcional, para el agente: `DATABASE_URL` (PostgreSQL con pgvector, por ejemplo Supabase) y `GOOGLE_API_KEY`.
5. Al terminar, abre la dirección que te da Render con `/health` al final. Debe decir `{"status":"ok"}`.

### 3. Página en Vercel

1. Entra a [Vercel](https://vercel.com/new) con GitHub e importa este repo. Reconoce Next.js solo.
2. Antes de publicar, agrega la variable `API_URL` con la dirección de Render, sin `/` al final.
3. Publica y abre la dirección que te da Vercel con `/api/health` al final. Debe decir lo mismo.

### 4. Proteger `main`

En **Settings > Rules** de GitHub, pide un pull request y que pasen `Página`, `API` y `Todo junto`
antes de unir algo a `main`.

## Qué esperar del plan gratis

- La API se duerme tras 15 minutos sin uso y tarda cerca de un minuto en despertar. Ábrela antes de presentar.
- Render da 512 MB de memoria. La API con E32 usó unos 240 MB en una prueba local.
- El plan gratis de Gemini puede usar lo que se le envía para mejorar sus productos.
- La API es pública y no pide contraseña. No le envíes datos reales de clientes.

## Cambiar de modelo

Publica otro release, cambia las dos variables en Render y vuelve a publicar la API. Si la huella no
coincide, la API nueva no arranca y Render deja funcionando la anterior.

# Demo animada del agente (maqueta)

Animación de 38 segundos que muestra cómo **queremos** que trabaje el agente de TallyGuard. Es una
maqueta: no hay cifras reales y los valores aparecen como espacios que llenará cada herramienta.

Está hecha con [HyperFrames](https://hyperframes.heygen.com) (HTML + GSAP que se renderiza a video,
cuadro por cuadro). El resultado ya está en `docs/assets/demo-agente.mp4` y `docs/assets/demo-agente.gif`.

| Archivo | Qué tiene |
|---|---|
| `index.html` | La composición principal (38 s, 1920×1080). |
| `compositions/demo.html` | Toda la escena: chat, grafo del agente, herramientas, búsqueda en el reglamento y respuesta. Los tiempos están en el `<script>` del final. |

## Cómo cambiarla y volver a generarla

Necesitas Node.js y FFmpeg (`winget install --id Gyan.FFmpeg -e`).

```bash
cd demo/agente
npm run dev       # vista previa en el navegador
npm run check     # revisa errores de tiempos, contraste y texto encimado
npm run render    # genera el MP4 en renders/
```

El GIF del README sale del MP4 con FFmpeg:

```bash
ffmpeg -i renders/demo-agente.mp4 -vf "fps=12,scale=1100:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" ../../docs/assets/demo-agente.gif
```

> En Windows, si el render falla con "Chrome exited while opening a render page", usa el Chrome
> instalado: `set PRODUCER_HEADLESS_SHELL_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe`.

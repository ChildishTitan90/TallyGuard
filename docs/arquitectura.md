# Arquitectura de la app TallyGuard

> [!NOTE]
> **Diseño objetivo.** Estos diagramas muestran cómo **queremos** que funcione la app. Varias
> piezas todavía no existen. El estado de cada una está en la [tabla del final](#estado-de-cada-pieza).

Este repo tiene la **página web** (Next.js, en `src/app/`) y el **backend** (Python, en `backend/`).
Los modelos **no** se entrenan aquí: se entrenan en
[`tallyguard-models`](https://github.com/ChildishTitan90/tallyguard-models) y llegan como release.

## 1. Piezas y cómo se conectan

```mermaid
flowchart LR
    U([Analista]) --> WEB[Página web<br/>Next.js · src/app]
    WEB -->|HTTP JSON| API[API<br/>FastAPI · backend/api]
    API --> AG{{Agente<br/>LangGraph · backend/agente}}

    AG -->|evaluar_riesgo_fraude| MF[Modelo de fraude]
    AG -->|evaluar_solicitud_credito| MPD[Modelo PD]
    AG -->|simular_contraoferta_credito| MS[Monto seguro<br/>PD × LGD × monto]
    AG -->|consultar_politica_bancaria| RAG[(PostgreSQL + pgvector<br/>búsqueda híbrida · backend/rag)]

    POL[backend/politicas<br/>politicas_v0.md] -->|se indexa| RAG
    POL -->|umbrales| MS
    MPD --> MS

    REL[[Release modelo-vX<br/>de tallyguard-models]] -->|descargar_modelo.py| MF
    REL --> MPD
```

- **La web** solo muestra y envía. No decide nada.
- **La API** recibe el JSON del contrato (`docs/contrato_api.md`) y llama al agente.
- **El agente** elige qué herramienta usar. **No calcula**: repite lo que la herramienta devuelve.
- **Los modelos** llegan del release `modelo-vX`. Cambiar de modelo es cambiar el tag.
- **Las políticas** son el reglamento del banco ficticio. El RAG las busca (por palabras exactas y
  por significado) y el agente las cita. Detalle en [`docs/rag.md`](rag.md).

## 2. Qué pasa cuando alguien pregunta

```mermaid
sequenceDiagram
    actor A as Analista
    participant W as Web (Next.js)
    participant API as API (FastAPI)
    participant AG as Agente (LangGraph)
    participant H as Herramientas
    participant R as RAG (híbrido + reranker)

    A->>W: Escribe la pregunta
    W->>API: POST con la solicitud
    API->>AG: Pasa la solicitud
    AG->>H: Llama al modelo o a la fórmula
    H-->>AG: Devuelve valores tipados
    AG->>R: Busca la regla que aplica
    R-->>AG: 3 reglas con ID y versión
    alt No hay regla útil
        AG->>R: Reformula la pregunta y busca otra vez (máx. 2)
        R-->>AG: Nuevas reglas
    end
    AG->>AG: Verifica que la cita esté en los resultados
    AG-->>API: Decisión + valores + regla citada
    API-->>W: JSON de respuesta
    W-->>A: Muestra la respuesta
```

## 3. Cómo se decide un crédito

Las reglas (`C-1`, `C-2`...) están en [`backend/politicas/politicas_v0.md`](../backend/politicas/politicas_v0.md).

```mermaid
flowchart TD
    S[Solicitud con monto M] --> R{¿Datos dentro del rango<br/>visto al entrenar? · C-6}
    R -- No --> HUM[Revisión humana]
    R -- Sí --> PD[Modelo PD da PD del cliente]
    PD --> EL[Pérdida esperada · C-1<br/>PD × LGD × M]
    EL --> OK{¿Cumple PD máxima C-2<br/>y pérdida máxima C-3?}
    OK -- Sí --> AP[Aprobar M]
    OK -- No --> MS[Buscar monto seguro · C-4]
    MS --> HAY{¿Algún monto cumple?}
    HAY -- Sí --> CO[Contraoferta · C-5]
    HAY -- No --> RE[Rechazo explicando la regla]
```

## 4. Cómo se decide una transacción

```mermaid
flowchart TD
    T[Transacción] --> M[Modelo de fraude da score s]
    M --> Z{¿En qué zona cae s? · F-1}
    Z -- menor que umbral_revision --> LIM{¿Alcanza el límite? · F-5}
    LIM -- Sí --> OK[Aprobar]
    LIM -- No --> NO[Rechazar]
    Z -- entre los dos umbrales --> REV[Revisión de un analista]
    Z -- mayor o igual que umbral_bloqueo --> BL[Bloqueo temporal · F-3]
    REV --> EX[Mostrar factores SHAP · F-4]
    BL --> EX
```

## 5. Cómo busca en el reglamento

Resumen del buscador. Cada paso, con su porqué y su tarea de Jira, está en [`docs/rag.md`](rag.md).

```mermaid
flowchart LR
    Q[Pregunta] --> KW[Palabras exactas<br/>texto completo · tsvector]
    Q --> VEC[Significado<br/>pgvector]
    KW --> RRF[Fusión RRF]
    VEC --> RRF
    RRF -->|10 candidatos| RR[Reranker<br/>bge-reranker-v2-m3]
    RR -->|top-3| AG{{Agente redacta}}
    AG --> VER{¿La cita está en<br/>los resultados?}
    VER -- Sí --> OUT[Respuesta + cita<br/>C-5 · políticas v0]
    VER -- No --> AG
    RR -. sin regla útil .-> REF[Reformular] -.-> Q
```

## 6. Dónde vive cada cosa al desplegar

La guía paso a paso está en [`docs/despliegue.md`](despliegue.md). Supabase sigue planeado.

```mermaid
flowchart LR
    V[Vercel<br/>página web] --> RD[Render<br/>backend FastAPI]
    RD --> SB[(Supabase<br/>PostgreSQL + pgvector)]
    GH[[GitHub Releases<br/>modelo-vX]] --> RD
```

## Estado de cada pieza

| Pieza | Carpeta | Estado |
|---|---|:---:|
| Página web | `public/`, `edificio-3d/`, `src/app/` | Prototipo en el repo. Fraude, Turno y Agente usan datos reales del proyecto; Crédito, casos de ejemplo |
| Políticas v0 | `backend/politicas/` | Borrador (TG-58) |
| Contrato de la API | `docs/contrato_api.md` | Planeado |
| API | `backend/api/` | Fraude (E32), bandeja de un día y razones con SHAP hechos; crédito planeado |
| Explicación de fraude | `backend/api/explicacion.py`, [`docs/explicacion-fraude.md`](explicacion-fraude.md) | Hecho |
| Compras nuevas con pocos datos | `backend/historial/`, [`docs/compra-nueva.md`](compra-nueva.md) | Hecho; 9 de las 35 variables no coinciden con el dataset |
| Autorización de compras | `backend/api/compras.py`, [`docs/autorizacion.md`](autorizacion.md) | Hecho, simulado: límite, revisión del analista, bitácora y compras en vivo. Faltan reglas de velocidad |
| Agente | `backend/agente/` | Reglamento y fraude hechos; falta el modelo de crédito (TG-60) |
| RAG: chunks con contexto | `backend/rag/indexar.py` | Hecho (TG-59) |
| RAG: búsqueda híbrida | `backend/rag/buscar.py` | Hecha; la API usa solo palabras (TG-33) |
| RAG: reranker | `backend/rag/reranker.py` | Planeado (TG-67) |
| RAG agéntico y citas obligatorias | `backend/agente/` | Hecho; falta probarlo con un LLM real (TG-60, TG-68) |
| Evaluación del RAG | `backend/eval/`, `reports/eval_rag.md` | 15 preguntas y script hechos; faltan 10 preguntas (TG-66) y la fidelidad (TG-69) |
| Descarga del modelo | `backend/scripts/descargar_modelo.py` | Hecho; falta publicar el release |
| CI y contenedores | `.github/workflows/ci.yml`, `Dockerfile`, `backend/Dockerfile`, `compose.yaml` | Hecho |
| Despliegue | Vercel, Render (`render.yaml`), Supabase | Preparado; falta conectar las cuentas |

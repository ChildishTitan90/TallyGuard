# Cómo busca TallyGuard en el reglamento (RAG)

> [!NOTE]
> **Qué ya funciona.** Los chunks (1), la búsqueda híbrida (2), el ciclo del agente (4), las citas
> obligatorias (5) y las primeras 15 preguntas del examen (6). El reranker (3) sigue planeado.
> Las razones de cada decisión, con sus alternativas, están en
> [Decisiones de arquitectura](#decisiones-de-arquitectura).

**RAG** (*Retrieval-Augmented Generation*, generar con ayuda de una búsqueda) quiere decir que,
antes de responder, el agente busca en el reglamento del banco
([`politicas_v0.md`](../backend/politicas/politicas_v0.md)) y responde **solo** con lo que encontró.

<div align="center">
<img src="assets/rag-pipeline.svg" alt="Animación del diseño objetivo: la pregunta se busca por palabras exactas y por significado al mismo tiempo, las dos listas se juntan, un reranker deja las 3 mejores reglas, el agente responde citando la regla y un verificador revisa la cita" width="100%"/>
</div>

## Por qué no usamos GraphRAG

GraphRAG arma un grafo de relaciones entre personas, empresas o eventos. Sirve cuando hay miles de
documentos conectados. Nuestro reglamento es **un solo documento** con 16 reglas, así que el
grafo costaría semanas y casi no mejoraría las respuestas. En su lugar usamos seis mejoras que
caben en el stack que ya tenemos (PostgreSQL + pgvector + LangGraph).

## Las seis mejoras

| # | Mejora | En una frase | Tarea | Sprint |
|:-:|---|---|---|:-:|
| 1 | Chunks con contexto | Cada pedazo del reglamento lleva el nombre de su sección y su ID. | TG-59 | S02 |
| 2 | Búsqueda híbrida | Buscar por palabras exactas y por significado, y juntar las dos listas. | TG-33 | S04 |
| 3 | Reranker | Un segundo modelo reordena los resultados y deja los 3 mejores. | TG-67 | S05 |
| 4 | RAG agéntico | El agente decide si busca, reformula si no encontró y revisa su cita. | TG-68 | S06 |
| 5 | Citas obligatorias | Toda respuesta trae el ID de la regla y la versión, o no sale. | TG-60, TG-44 | S03, S07 |
| 6 | Evaluación del RAG | Un examen de 25 preguntas mide si encuentra la regla y si no inventa. | TG-61, TG-66, TG-69 | S03, S06 |

### 1. Chunks con contexto

Un **chunk** es un pedazo de texto que se guarda en la base de datos. Si cortamos el reglamento sin
cuidado, un pedazo como *"Un préstamo solo se aprueba si PD ≤ pd_maxima"* pierde de qué trata.

**Regla:** un chunk por regla (`C-1`, `C-2`, `F-1`...), y a cada uno se le pega arriba una línea de
contexto antes de guardarlo:

```text
[Políticas v0 · 1. Reglas de crédito · C-2 · PD máxima]
Un préstamo solo se aprueba si PD(cliente, M) ≤ pd_maxima.
```

Cada fila guarda también `regla_id`, `seccion` y `version`, para poder citarla después.

### 2. Búsqueda híbrida

Hay dos formas de buscar, y cada una falla donde la otra acierta:

| Forma | Bueno para | Malo para |
|---|---|---|
| **Palabras exactas** (búsqueda de texto completo de PostgreSQL, parecida a BM25) | Siglas y códigos: "LGD", "C-4", "umbral_bloqueo" | Sinónimos: "¿cuánto le puedo prestar?" no dice "monto seguro" |
| **Significado** (vectores con pgvector) | Preguntas con otras palabras | Siglas y números exactos |

Hacemos las dos búsquedas en la **misma tabla** de PostgreSQL y juntamos los resultados con
**RRF** (*Reciprocal Rank Fusion*, fusión por posición). RRF no mira los puntajes, que están en
escalas distintas; solo mira en qué lugar quedó cada regla en cada lista:

```text
puntaje_RRF(regla) = 1 / (k + lugar_en_palabras) + 1 / (k + lugar_en_significado)      con k = 60
```

Versión resumida de la tabla. La completa, con búsqueda sin acentos, está en `backend/rag/base.py`:

```sql
CREATE TABLE politicas_chunks (
    id         serial PRIMARY KEY,
    regla_id   text NOT NULL,            -- 'C-4'
    seccion    text NOT NULL,            -- '1. Reglas de crédito'
    version    text NOT NULL,            -- 'v0'
    texto      text NOT NULL,            -- chunk con su línea de contexto
    embedding  vector(384),              -- búsqueda por significado (pgvector)
    tsv        tsvector GENERATED ALWAYS AS (to_tsvector('spanish', texto)) STORED,  -- palabras exactas
    UNIQUE (regla_id, version)           -- volver a indexar no duplica chunks
);
CREATE INDEX ON politicas_chunks USING gin (tsv);
```

> [!TIP]
> `k = 60` es el valor que usa casi toda la literatura. Solo se cambia si la evaluación (mejora 6)
> muestra que otro valor funciona mejor.

### 3. Reranker

La búsqueda híbrida trae, por ejemplo, 10 candidatos. Un **reranker** es un modelo que lee la
pregunta y cada candidato **juntos** y les da un puntaje más fino. Nos quedamos con los 3 mejores.

- Modelo inicial: `BAAI/bge-reranker-v2-m3` (multilingüe, entiende español, corre en CPU).
- Es una pieza opcional: si la evaluación muestra que no mejora, se apaga con una variable.

### 4. RAG agéntico con LangGraph

En vez de buscar siempre igual, el agente sigue un pequeño ciclo:

```mermaid
stateDiagram-v2
    [*] --> Decidir
    Decidir --> Responder_sin_buscar: saludo o fuera de tema (A-5)
    Decidir --> Buscar: pregunta de reglas
    Buscar --> Revisar_resultados
    Revisar_resultados --> Reformular: no hay regla relevante
    Reformular --> Buscar: máximo 2 intentos
    Reformular --> No_se: se acabaron los intentos
    Revisar_resultados --> Redactar: hay regla relevante
    Redactar --> Verificar_cita
    Verificar_cita --> Redactar: la cita no existe o no apoya la respuesta
    Verificar_cita --> [*]: cita válida
    No_se --> [*]
    Responder_sin_buscar --> [*]
```

- **Decidir:** no todas las preguntas necesitan buscar.
- **Reformular:** si no encontró nada útil, reescribe la pregunta (por ejemplo, cambia "cuánto le
  presto" por "monto seguro") y vuelve a buscar. Máximo 2 intentos para no quedarse en un ciclo.
- **Verificar cita:** revisa que el ID citado exista en los resultados de la búsqueda. Si no, la
  respuesta no sale.
- **No sé:** si después de reformular no hay regla, lo dice (reglas A-3 y A-4).

### 5. Citas obligatorias

Toda respuesta que hable de una regla trae un campo `citas` con el ID y la versión. Formato:

```json
{
  "respuesta": "Se ofrece el monto seguro en lugar del monto pedido.",
  "citas": [{"regla_id": "C-5", "version": "v0"}]
}
```

- Una respuesta sin `citas` no se muestra: se cambia por "no encontré una regla que lo respalde".
- La web muestra la cita como etiqueta, por ejemplo **C-5 · políticas v0**.
- Así se cumple la regla A-2 del reglamento.

### 6. Evaluación del RAG

Un examen de **25 preguntas** (`backend/eval/preguntas_agente.yaml`): 15 las escribe Oscar (TG-61)
y 10 Gustavo (TG-66). Cada pregunta dice qué reglas deberían salir:

```yaml
- id: q01
  pregunta: "¿Qué pasa si el monto pedido supera la pérdida máxima?"
  reglas_esperadas: ["C-3", "C-5"]
  respuesta_esperada: "Se ofrece el monto seguro (contraoferta)."
- id: q14
  pregunta: "¿Cuál es la tasa de interés de una tarjeta?"
  reglas_esperadas: []          # no está en el reglamento: debe decir "no sé"
```

Lo que se mide:

| Métrica | Qué pregunta responde | Cómo se calcula |
|---|---|---|
| **Aciertos en top-3** (*recall@3*) | ¿La regla correcta salió entre las 3 primeras? | Preguntas con al menos una regla esperada en el top-3 ÷ preguntas con regla |
| **MRR** | ¿Qué tan arriba salió la regla correcta? | Promedio de 1 ÷ lugar de la primera regla correcta |
| **Fidelidad** | ¿La respuesta dice solo lo que dice la regla citada? | Un juez (LLM o persona) revisa cada respuesta: sí o no |
| **"No sé" correcto** | ¿Dice "no sé" cuando la respuesta no está? | Preguntas sin regla con "no sé" ÷ preguntas sin regla |
| **Cita válida** | ¿Toda respuesta trae una cita que existe? | Respuestas con cita válida ÷ respuestas |

El script (TG-69) corre el examen con **tres configuraciones** y guarda la tabla en
`reports/eval_rag.md`:

1. Solo vectores.
2. Búsqueda híbrida.
3. Búsqueda híbrida + reranker.

Así se demuestra con números qué mejora aportó cada pieza. Las cifras se llenan solo cuando salgan
del script.

## Decisiones de arquitectura

### El agente funciona sin modelo de lenguaje

- **Qué se decidió:** decidir, buscar, verificar y citar no dependen del LLM. Con una clave de Gemini, el
  LLM entiende mejor la pregunta y redacta. Sin ella, o si falla, se muestra el texto de la regla.
- **Alternativa:** que el LLM haga todo. Es menos código, pero sin internet o sin cuota no hay demo.
- **Qué cuesta:** mantener dos caminos y probar los dos.

### Un verificador en código, no otro LLM

- **Qué se decidió:** antes de mostrar una respuesta redactada, el código revisa que cada regla citada haya
  salido en la búsqueda y que cada número esté en la evidencia. Si falla dos veces, se muestra la regla.
- **Alternativa:** pedirle a otro LLM que revise. Entiende matices, pero también se equivoca, cuesta y tarda.
- **Límite:** detecta citas y números inventados. No detecta una frase mal interpretada; eso lo mide la
  fidelidad (mejora 6), que todavía revisa una persona.

### La respuesta aparece ya verificada

- **Qué se decidió:** los pasos llegan en vivo (Server-Sent Events) y el texto llega completo al final.
- **Alternativa:** mostrar palabra por palabra lo que escribe el LLM. Se vería más rápido, pero el analista
  alcanzaría a leer una cita que después se descarta.

### Los vectores están construidos y apagados

- **Qué se midió** ([`reports/eval_rag.md`](../reports/eval_rag.md)): sin LLM, el agente acertó 12 de 15 con
  solo palabras y 10 de 15 con búsqueda híbrida. Con los vectores encendidos la API usó cerca de 880 MB en
  una prueba local; Render gratis da 512 MB.
- **Qué se decidió:** la API usa solo palabras. `TALLYGUARD_VECTORES=1` enciende la búsqueda híbrida.
- **Por qué no quitarlos:** 15 preguntas son pocas, el modelo es pequeño, y con más documentos o con
  preguntas escritas de otra forma el resultado puede cambiar. Falta comparar con vectores de una API.
- **Cuidado:** el parecido mínimo (0.38) y los sinónimos se ajustaron con preguntas parecidas a las del
  examen. Las 10 preguntas de TG-66 deben escribirse sin ver esos ajustes, para medir de verdad.

### LangGraph en lugar de una cadena de `if`

- **Qué se decidió:** cada paso es un nodo y las flechas dicen a dónde seguir (`backend/agente/grafo.py`).
- **Alternativa:** una función con condiciones. Para tres pasos alcanza; aquí hay ciclos con límite
  (reformular y volver a redactar) y pasos que se transmiten en vivo, que LangGraph ya resuelve.

### El modelo de lenguaje también ordena los resultados

- **Qué se midió:** en la primera prueba con Gemini el agente falló preguntas que sin él contestaba bien. El
  modelo cambiaba la pregunta por una búsqueda corta y se perdían las palabras del analista.
- **Qué se decidió:** la búsqueda usa las palabras del analista más las del modelo. El modelo recibe 6 reglas,
  elige cuáles contestan y, si ninguna sirve, busca de otra forma (máximo 2 veces). Con eso acertó 15 de 15.
- **Qué cuesta:** de una a tres llamadas por pregunta en el caso normal. Gemini gratis aceptó 15 por minuto;
  al pasarse, el agente avisa y sigue sin modelo de lenguaje.
- **Cuidado:** se ajustó viendo esas mismas 15 preguntas. Las de TG-66 dirán si de verdad mejoró.

## Referencias

- Búsqueda híbrida con RRF en PostgreSQL: [Supabase](https://supabase.com/docs/guides/ai/hybrid-search),
  [Neon](https://neon.com/guides/hybrid-search-postgres-bm25-vector-rrf).
- Reranker: [BAAI/bge-reranker-v2-m3](https://huggingface.co/BAAI/bge-reranker-v2-m3).

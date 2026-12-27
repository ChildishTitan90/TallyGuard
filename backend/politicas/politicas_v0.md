# Políticas de riesgo de TallyGuard · versión 0

> [!IMPORTANT]
> **Banco ficticio, uso académico.** Este documento es el reglamento inventado que usa el agente
> de TallyGuard. No es una política bancaria real. Los valores de crédito todavía **no están
> fijados**: cada uno dice quién lo fija y cuándo. No escribas números aquí sin una fuente.

| Campo | Valor |
|---|---|
| Documento | `politicas_v0.md` |
| Versión | v0 (borrador) |
| Tarea de Jira | TG-58 |
| Lo usa | El RAG (`backend/rag/`) y el agente (`backend/agente/`) |
| Estado | Borrador para revisión del equipo |

## Cómo leer este documento

- Cada regla tiene un **ID** (`C-1`, `F-2`, `A-3`...). El agente cita el ID y la versión
  cuando responde, por ejemplo: *"según la regla C-4 de políticas v0"*.
- Cada regla va en su propio encabezado `### ID · título`, debajo de su sección. **No cambies este
  formato**: el RAG corta el documento justo ahí, un pedazo por regla (ver
  [cómo se usa en el código](#cómo-se-usa-en-el-código)).
- Los **parámetros** (umbrales) están en la [tabla del final](#parámetros). El código los lee de
  ahí, nunca los escribe a mano.
- Si una regla cambia, se sube la versión (v0 → v1) y se anota en el [historial](#historial).

## Palabras clave

| Palabra | Qué significa |
|---|---|
| **PD** | Probabilidad de que un cliente no pague su préstamo. Sale del modelo de crédito. |
| **LGD** | Parte del dinero que se pierde si el cliente no paga (de 0 a 1). |
| **EL** | Pérdida esperada: cuánto dinero se espera perder con un préstamo. |
| **Monto seguro** | El préstamo más grande que cumple todas las reglas de crédito. |
| **Score de fraude** | Probabilidad de que una transacción sea fraude. Sale del modelo de fraude. |
| **Umbral** | Valor límite que separa una decisión de otra (aprobar, revisar, bloquear). |

---

## 1. Reglas de crédito

### C-1 · Pérdida esperada

La pérdida esperada de un préstamo por un monto `M` se calcula así:

```text
EL(M) = PD(cliente, M) × LGD × M
```

- `PD` viene del modelo de crédito publicado en el release `modelo-vX`.
- `LGD` viene de la regla C-7.
- El cálculo lo hace la herramienta `simular_contraoferta_credito()`. **El LLM no lo calcula.**

### C-2 · PD máxima

Un préstamo solo se aprueba si `PD(cliente, M) ≤ pd_maxima`.

### C-3 · Pérdida máxima por peso prestado

Un préstamo solo se aprueba si `EL(M) / M ≤ perdida_max_relativa`.

### C-4 · Monto seguro

El monto seguro es el **mayor** monto `M` que cumple C-2 y C-3 al mismo tiempo.

- Se buscan montos desde `monto_minimo` hasta el monto pedido, en pasos de `paso_busqueda`.
- Solo se buscan montos dentro del rango que el modelo vio al entrenar (ver C-6).

### C-5 · Contraoferta

Si el monto pedido no cumple C-2 o C-3:

1. Se ofrece el monto seguro de C-4, con su PD y su pérdida esperada.
2. Si ningún monto cumple, la respuesta es **rechazo** y se explica qué regla falló.

### C-6 · Fuera de rango, a revisión humana

Si el monto pedido o los datos del cliente están fuera del rango visto al entrenar el modelo, el
sistema no decide solo: manda el caso a **revisión humana** y dice por qué.

*Motivo:* Lending Club solo publica préstamos aprobados (sesgo de rechazo). Fuera de ese rango
la PD puede ser poco confiable.

### C-7 · LGD

La LGD es **un solo valor** para todos los clientes (no es un modelo por persona).

- Se estima con las recuperaciones de los préstamos `Charged Off` de Lending Club, o se fija como
  supuesto.
- Cualquiera de las dos, se escribe en la tabla de parámetros con su fuente.

---

## 2. Reglas de fraude

### F-1 · Tres zonas de decisión

Con el score de fraude `s` de una transacción:

| Zona | Condición | Qué pasa |
|---|---|---|
| Aprobar | `s < umbral_revision` | La transacción sigue normal. |
| Revisar | `umbral_revision ≤ s < umbral_bloqueo` | Un analista la revisa antes de seguir. |
| Bloquear | `s ≥ umbral_bloqueo` | Se detiene y se pide verificar al cliente. |

### F-2 · El umbral se elige por costo, no en 0.5

Los umbrales de F-1 se eligen buscando el menor costo total:

```text
costo = costo_fraude_perdido × (fraudes no detectados) + costo_cliente_bloqueado × (clientes legítimos bloqueados)
```

- Se calcula con la partición de validación temporal, nunca con la de prueba.
- Los dos costos son supuestos de negocio y se escriben en la tabla de parámetros.

### F-3 · Nada se bloquea para siempre sin una persona

Un bloqueo de F-1 es temporal. Solo un analista puede volverlo definitivo.

### F-4 · Cada alerta se explica

Toda transacción en zona *Revisar* o *Bloquear* muestra los factores que más movieron el score
(SHAP). Si la explicación no está disponible, se dice en la respuesta.

### F-5 · Límite de crédito disponible

Una compra se rechaza si su monto es mayor que lo que le queda disponible al cliente:

```text
disponible = límite de crédito − compras aprobadas o en revisión del mes
```

- Lo que está en revisión aparta su dinero hasta que se resuelve.
- Se supone que el cliente paga todo cada mes.
- Si además el score llega a `umbral_bloqueo`, gana el bloqueo de F-1.

### F-6 · Una compra se cobra una sola vez

Cada compra trae la referencia de la terminal. Si llega otra vez con la misma referencia, se repite la
primera respuesta y no se cobra de nuevo. Si la referencia ya se usó con otros datos, se rechaza el envío.

---

## 3. Reglas del agente (anti-invención)

### A-1 · El agente no calcula

Toda probabilidad, monto o pérdida sale de una herramienta (modelo o fórmula). El agente solo
repite el valor que la herramienta devolvió.

### A-2 · Siempre cita

Cada decisión incluye el ID de la regla y la versión del documento. Ejemplo:
*"Contraoferta según C-5, políticas v0"*.

### A-3 · Si falta un dato, pregunta

Si la solicitud no trae un dato que la herramienta necesita, el agente lo pide. No lo supone.

### A-4 · Si algo falla, lo dice

Si una herramienta falla o no responde, el agente dice que no pudo decidir y manda el caso a
revisión humana. No da una respuesta "de memoria".

### A-5 · Fuera de tema

Si la pregunta no es de fraude ni de crédito, el agente responde que no está dentro de su alcance.

---

## Parámetros

Los de fraude ya tienen valor; los de crédito están **pendientes**. Se llenan solo con una fuente (corrida de MLflow, script o
acuerdo del equipo anotado en Jira).

| Parámetro | Regla | Qué es | Valor | Quién lo fija | Cuándo |
|---|---|---|:---:|---|---|
| `pd_maxima` | C-2 | PD más alta que se acepta | pendiente | Equipo, con la calibración del modelo PD | Antes de `modelo-v1` (30 dic) |
| `perdida_max_relativa` | C-3 | Pérdida esperada máxima por peso prestado | pendiente | Equipo (supuesto de negocio) | Antes de `modelo-v1` |
| `monto_minimo` | C-4 | Monto más bajo que se ofrece | pendiente | Equipo, con el rango de Lending Club | Con la muestra de crédito |
| `paso_busqueda` | C-4 | Tamaño del paso al buscar el monto seguro | pendiente | Quien programa `monto_seguro` | Con la muestra de crédito |
| `lgd` | C-7 | Pérdida dado el impago | pendiente | Equipo, con recuperaciones de Lending Club o supuesto | Antes de `modelo-v1` |
| `umbral_revision` | F-1 | Score desde el que se revisa | 0.020 | Elegido por costo (F-2) | Notebook `TG54_revision_umbrales` |
| `umbral_bloqueo` | F-1 | Score desde el que se bloquea | 0.325 | Elegido por costo (F-2) | [`docs/autorizacion.md`](../../docs/autorizacion.md) |
| `costo_fraude_perdido` | F-2 | Costo de no detectar un fraude | lo que se perdió en cada caso, unos 2,600 MXN | Equipo (supuesto de negocio) | Dato del dataset, a 19.92 MXN por dólar |
| `costo_cliente_bloqueado` | F-2 | Costo de bloquear a un cliente legítimo | 200 MXN | Equipo (supuesto de negocio) | Supuesto por confirmar |

## Cómo se usa en el código

```mermaid
flowchart LR
    DOC[politicas_v0.md] -->|un pedazo por regla<br/>con línea de contexto| IDX[(PostgreSQL<br/>vectores + palabras exactas)]
    DOC -->|tabla de parámetros| PAR[parámetros]
    IDX -->|búsqueda híbrida + reranker| AG{{Agente}}
    PAR --> MS[monto_seguro]
    PAR --> UF[umbral de fraude]
    MS --> AG
    UF --> AG
    AG -->|verifica la cita| R[Respuesta con ID de regla y versión]
```

1. `backend/rag/` divide este archivo en un pedazo (chunk) por regla y le pega arriba una línea de
   contexto, por ejemplo `[Políticas v0 · 1. Reglas de crédito · C-2 · PD máxima]`. Lo guarda en
   PostgreSQL con su `regla_id`, `seccion` y `version`.
2. El buscador combina palabras exactas (sirve para "LGD" o "C-4") con significado (sirve para
   "¿cuánto le puedo prestar?") y un reranker deja las 3 reglas más útiles.
3. Las herramientas de monto seguro y de fraude leen la tabla de parámetros.
4. El agente cita la regla en el campo `citas`. Si la regla citada no salió en la búsqueda, la
   respuesta no se muestra (regla A-2).

El diseño completo está en [`docs/rag.md`](../../docs/rag.md).

## Historial

| Versión | Fecha | Cambio |
|---|---|---|
| v0 | 10 dic 2026 | Primer borrador: reglas de crédito, fraude y agente. Umbrales pendientes. |
| v0 | 10 dic 2026 | Sin cambios en las reglas. Se documenta cómo se corta y se busca (chunks con contexto, búsqueda híbrida, cita verificada). |
| v0 | 27 dic 2026 | Se agregan F-5 (límite) y F-6 (cobro único). Los parámetros de fraude ya tienen valor. |

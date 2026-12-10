# Planteamiento de TallyGuard

Documento corto para que los cuatro tengamos claro qué vamos a construir, quién hace qué y cuándo.
Si algo cambia, se actualiza aquí con un PR.

## 1. El problema

En un banco, fraude y crédito se revisan por separado. Un analista que ve una compra sospechosa y
luego una solicitud de préstamo del mismo cliente tiene que saltar entre sistemas y reglas distintas.
Además, muchas decisiones no se explican: no queda claro por qué se bloqueó una compra o por qué se
negó un crédito.

## 2. Qué hace TallyGuard

Un asistente (copiloto) para el analista del banco que:

1. **Revisa transacciones**: dice qué tan probable es que una compra sea fraude.
2. **Evalúa créditos**: calcula la probabilidad de que el cliente no pague y propone un **monto seguro**
   (pérdida esperada = probabilidad de impago x pérdida si no paga x monto).
3. **Explica y cita**: muestra qué datos movieron la decisión (SHAP) y qué regla del reglamento del
   banco la respalda (RAG, buscar en el reglamento).

Regla principal: **el asistente no inventa números.** Todo número sale de un modelo o de una fórmula.

## 3. Qué NO hace (para no crecer de más)

- No es un banco real ni usa datos reales de clientes. Usamos datos públicos (IEEE-CIS para fraude y
  Lending Club para crédito) y un reglamento inventado.
- No aprueba nada solo: recomienda y el analista decide.

## 4. Piezas y repos

| Pieza | Dónde vive |
|---|---|
| Modelos de fraude y crédito, experimentos (MLflow) | repo `tallyguard-models` |
| API (FastAPI), asistente (LangGraph), reglamento y búsqueda (pgvector) | carpeta `backend/` del repo `TallyGuard` |
| Página web (panel) | repo `TallyGuard` (Next.js, carpeta `src/app/`) |

El dibujo completo está en [`docs/arquitectura.md`](arquitectura.md).

## 5. Quién hace qué

| Persona | Rol | Se encarga de |
|---|---|---|
| Víctor | Datos y modelos | Preparar los datos y entrenar los modelos de fraude y crédito |
| Oscar | Asistente de IA | Reglamento, búsqueda en el reglamento y el asistente que llama a las herramientas |
| Fernando | Backend y MLOps | API, pruebas automáticas (CI), MLflow y despliegue |
| Gustavo | Evaluación y calidad | Medir los modelos y el asistente, y revisar que todo funcione |

Todos aportan tareas en cada sprint. El encargado del sprint revisa que se cierre a tiempo.

## 6. Fechas de los sprints

| Sprint | Fechas | Encargado |
|---|---|---|
| S01 | 3 a 5 dic | Gustavo |
| S02 | 6 a 13 dic | Gustavo |
| S03 | 14 a 20 dic | Víctor |
| S04 | 21 a 30 dic | Gustavo |
| S05 | 31 dic a 6 ene | Fernando |
| S06 | 7 a 11 ene | Oscar |
| S07 | 12 a 16 ene | Víctor |
| S08 | 17 a 20 ene | Fernando |
| S09 | 21 a 23 ene | Oscar |
| S10 | 24 a 25 ene | Gustavo |

**Entrega final: 26 de enero de 2027.**

## 7. Cómo trabajamos

- Cada tarea está en Jira (proyecto TG) con su rama sugerida.
- Ramas: `tipo/TG-XX-descripcion` (por ejemplo `docs/TG-9-planteamiento`).
- Commits: `TG-XX: qué hiciste`.
- PR con título `TG-XX ...`; otro compañero lo revisa antes de unirlo a `main`.
- Al terminar cada sprint se pone el tag `sprint-NN` en los repos como evidencia.

## 8. Aprobación

Este documento queda aprobado cuando los cuatro aprueban el PR.

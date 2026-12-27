# Evaluación de la búsqueda y del agente

Generado por `backend/eval/evaluar.py` el 2026-12-27. No editar a mano.

## Búsqueda en el reglamento

| Configuración | Regla correcta en las 3 primeras | Regla correcta en primer lugar | MRR |
|---|:-:|:-:|:-:|
| Solo palabras | 10/12 | 8/12 | 0.74 |
| Solo vectores | 7/12 | 6/12 | 0.54 |
| Búsqueda híbrida | 10/12 | 6/12 | 0.65 |

## Agente completo

Modelo de lenguaje: ninguno (reglas fijas y texto del reglamento).

Acertar es terminar como se esperaba y citar una regla correcta.

| Configuración | Aciertos |
|---|:-:|
| Solo palabras | 12/15 |
| Solo vectores | 9/15 |
| Búsqueda híbrida | 10/15 |

### Detalle con solo palabras (lo que usa la API)

| | Pregunta | Terminó en | Citó | Resultado |
|---|---|---|---|:-:|
| q01 | ¿Qué pasa si el monto pedido supera la pérdida máxima? | respondida | C-5 | bien |
| q02 | ¿Cuánto dinero le puedo prestar a un cliente sin pasarme de riesgo? | respondida | C-4 | bien |
| q03 | ¿Cómo se calcula la pérdida esperada de un préstamo? | respondida | C-1 | bien |
| q04 | ¿La LGD cambia de un cliente a otro? | respondida | C-7 | bien |
| q05 | Los ingresos del solicitante son mucho más altos que los que vio el modelo. ¿Quién decide? | respondida | C-4 | mal |
| q06 | ¿Cuál es la probabilidad de impago más alta que se acepta? | respondida | C-2 | bien |
| q07 | ¿Cuándo pasa una compra a revisión de un analista? | respondida | F-1 | bien |
| q08 | ¿Por qué no usamos 0.5 como límite para marcar un fraude? | respondida | F-4 | mal |
| q09 | ¿Una tarjeta puede quedar congelada para siempre sin que nadie la revise? | respondida | F-3 | bien |
| q10 | ¿Tengo que saber por qué el modelo sospechó de una transacción? | respondida | F-4 | bien |
| q11 | ¿El asistente puede estimar una probabilidad por su cuenta? | fuera_de_tema | A-5 | mal |
| q12 | ¿Qué hace el agente si se cae el modelo de crédito? | respondida | A-4 | bien |
| q13 | ¿Se puede aprobar esta solicitud? | falta_dato | A-3 | bien |
| q14 | ¿Cuál es la tasa de interés de una tarjeta? | no_se | A-2 | bien |
| q15 | ¿Me recomiendas una acción de la bolsa? | fuera_de_tema | A-5 | bien |

La fidelidad de cada respuesta (que diga solo lo que dice la regla) todavía la revisa una persona.

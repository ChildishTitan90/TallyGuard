# Evaluación de la búsqueda y del agente

Generado por `backend/eval/evaluar.py` el 2026-12-27. No editar a mano.

## Búsqueda en el reglamento

| Configuración | Regla correcta en las 3 primeras | Regla correcta en primer lugar | MRR |
|---|:-:|:-:|:-:|
| Solo palabras | 10/12 | 8/12 | 0.74 |
| Solo vectores | 7/12 | 6/12 | 0.54 |
| Búsqueda híbrida | 10/12 | 6/12 | 0.65 |

## Agente completo

Acertar es terminar como se esperaba y citar al menos una regla correcta. El agente se ajustó viendo estas
mismas preguntas, así que el resultado es optimista: falta medirlo con preguntas nuevas (TG-66).

| Configuración | Aciertos |
|---|:-:|
| Sin modelo de lenguaje, solo palabras | 12/15 |
| Sin modelo de lenguaje, solo vectores | 9/15 |
| Sin modelo de lenguaje, búsqueda híbrida | 10/15 |
| Con gemini-3.5-flash-lite, solo palabras | 15/15 |

### Sin modelo de lenguaje, solo palabras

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

### Con gemini-3.5-flash-lite, solo palabras

| | Pregunta | Terminó en | Citó | Resultado |
|---|---|---|---|:-:|
| q01 | ¿Qué pasa si el monto pedido supera la pérdida máxima? | respondida | C-5, C-3, C-4 | bien |
| q02 | ¿Cuánto dinero le puedo prestar a un cliente sin pasarme de riesgo? | respondida | C-4, C-3, C-2, C-6 | bien |
| q03 | ¿Cómo se calcula la pérdida esperada de un préstamo? | respondida | C-1 | bien |
| q04 | ¿La LGD cambia de un cliente a otro? | respondida | C-7 | bien |
| q05 | Los ingresos del solicitante son mucho más altos que los que vio el modelo. ¿Quién decide? | respondida | C-6 | bien |
| q06 | ¿Cuál es la probabilidad de impago más alta que se acepta? | respondida | C-2 | bien |
| q07 | ¿Cuándo pasa una compra a revisión de un analista? | respondida | F-1 | bien |
| q08 | ¿Por qué no usamos 0.5 como límite para marcar un fraude? | respondida | F-2 | bien |
| q09 | ¿Una tarjeta puede quedar congelada para siempre sin que nadie la revise? | respondida | F-3 | bien |
| q10 | ¿Tengo que saber por qué el modelo sospechó de una transacción? | respondida | F-4 | bien |
| q11 | ¿El asistente puede estimar una probabilidad por su cuenta? | respondida | A-1 | bien |
| q12 | ¿Qué hace el agente si se cae el modelo de crédito? | respondida | A-4 | bien |
| q13 | ¿Se puede aprobar esta solicitud? | falta_dato | A-3 | bien |
| q14 | ¿Cuál es la tasa de interés de una tarjeta? | no_se | A-2 | bien |
| q15 | ¿Me recomiendas una acción de la bolsa? | fuera_de_tema | A-5 | bien |

### Respuestas para revisar la fidelidad

Una persona debe revisar que cada respuesta diga solo lo que dice la regla. El código no lo comprueba.

- **q01** Si el monto pedido no cumple con la regla de pérdida máxima, se ofrece el monto seguro con su PD y su pérdida esperada. Si ningún monto cumple, la respuesta es rechazo y se explica qué regla falló.
- **q02** El monto seguro es el mayor monto que cumple C-2 y C-3 al mismo tiempo, buscando desde el monto_minimo hasta el monto pedido en pasos de paso_busqueda y dentro del rango que el modelo vio al entrenar. Los parámetros monto_minimo, paso_busqueda, perdida_max_relativa y pd_maxima están pendientes.
- **q03** La pérdida esperada de un préstamo por un monto M se calcula multiplicando PD(cliente, M) por LGD y por M. El cálculo lo realiza la herramienta simular_contraoferta_credito().
- **q04** No, la LGD es un solo valor para todos los clientes y no es un modelo por persona.
- **q05** Si los datos del cliente están fuera del rango visto al entrenar el modelo, el sistema no decide solo y manda el caso a revisión humana.
- **q06** El parámetro pd_maxima se encuentra pendiente y lo fija el Equipo con la calibración del modelo PD.
- **q07** Una compra pasa a revisión de un analista cuando su score de fraude se encuentra en la zona de revisar, es decir, cuando se cumple que umbral_revision <= s < umbral_bloqueo.
- **q08** No usamos 0.5 como límite porque el umbral se elige buscando el menor costo total en lugar de fijarlo en 0.5.
- **q09** No, una tarjeta no puede quedar bloqueada para siempre sin que nadie la revise. Un bloqueo inicial es temporal y solo un analista puede volverlo definitivo.
- **q10** Sí, toda transacción en zona Revisar o Bloquear muestra los factores que más movieron el score mediante SHAP. Si la explicación no está disponible, se indica en la respuesta.
- **q11** No, el asistente no calcula probabilidades por su cuenta. Toda probabilidad, monto o pérdida sale de una herramienta y el agente solo repite el valor devuelto.
- **q12** Si una herramienta falla o no responde, el agente dice que no pudo decidir y manda el caso a revision humana.
- **q13** Necesito el folio de la solicitud para revisarla. Tiene esta forma: S-0000.
- **q14** No encontré una regla que responda eso en políticas v0, y no contesto sin una regla que lo respalde.
- **q15** Eso queda fuera de lo que atiendo. Puedo ayudarte con alertas de fraude, solicitudes de crédito y el reglamento.

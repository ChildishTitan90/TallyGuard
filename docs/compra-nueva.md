# Cómo se califica una compra nueva

E32 pide 35 variables. Una terminal no las manda: manda el monto, el comercio, el país y cómo se pagó.
Este documento dice de dónde salen las demás, qué otras opciones había y qué límites tiene.

## El recorrido

```mermaid
flowchart LR
    T[Compra con pocos datos] --> API[POST /compras]
    BD[(PostgreSQL<br/>clientes y compras)] -->|perfil y compras anteriores| API
    API --> C[calcular<br/>35 variables]
    C --> M[E32]
    M -->|score| BD
    M --> R[Respuesta y razones]
```

Qué se decide con ese score está en [`autorizacion.md`](autorizacion.md).

La compra calificada se guarda. Por eso la siguiente del mismo cliente ya la cuenta.

## De dónde sale cada variable

| Origen | Cuántas | Ejemplos | ¿Coincide con el dataset? |
|---|:---:|---|---|
| Llega con la compra | 9 | monto, giro, país, canal, chip, NIP | Sí, 100% |
| Perfil del cliente | 11 | edad, límite, puntaje, compra promedio | Sí, 100% |
| Calculada con lo anterior | 6 | hora, compra internacional, monto contra su promedio | Sí, 100% |
| Compras anteriores | 7 | compras y gasto en la última hora, rechazos en 30 días | **No** |
| Estimada | 2 | distancias | **No** |

## Por qué 9 no coinciden

El cálculo es correcto; el dataset es sintético y sus contadores no salen de sus propias filas. Dice que un
cliente hizo en promedio 8.8 compras en los últimos 7 días, pero cada cliente tiene unas 12 compras **en todo
el año**. Al contarlas de verdad, el promedio es 0.24. Además, en el 65% de las filas dice que hubo compras en
las últimas 24 horas y también que la compra anterior fue hace más de un día.

Las distancias no se pueden rehacer porque no hay coordenadas, y el dataset no guarda las compras rechazadas,
así que ese contador solo sube con las simuladas.

## Cuánto le afecta a E32

Medido en septiembre y octubre, con un E32 entrenado de enero a agosto y umbral 0.020. Noviembre y diciembre
no se tocaron: ya se usaron en la prueba final.

| Datos que recibe | AP | ROC-AUC | Alertas | Fraudes detectados |
|---|:---:|:---:|:---:|:---:|
| Los del dataset | 0.188 | 0.853 | 4,436 | 292 de 362 |
| Historial calculado | 0.150 | 0.839 | 3,750 | 262 de 362 |
| Todo calculado, como en la app | 0.144 | 0.835 | 3,422 | 254 de 362 |

A esto se le llama *training-serving skew*: el modelo aprendió con datos hechos de una forma y en producción
los recibe hechos de otra. Las métricas publicadas de E32 valen para el dataset, **no para esta pantalla**.

Para repetir la medición: `backend/scripts/comparar_historial.py`.

## Decisiones

**Calcular el historial de verdad, aunque el score cambie.** La alternativa era inventar compras hasta que los
contadores coincidieran. Daría una demo más bonita y falsa, y en el 65% de las filas es imposible.

**Una sola función para calcular.** `historial/variables.py` la usan la API y el script que compara. En un
banco esta idea se llama *feature store*: la misma fórmula al entrenar y al calificar.

**PostgreSQL y no Kafka o Redis.** Ya lo usa el agente y un índice por cliente y fecha basta. Convendría
cambiar si hubiera miles de compras por segundo o clientes con cientos de miles de compras.

**Calcular al momento y no guardar contadores.** Un contador guardado es más rápido, pero hay que restarle las
compras que salen de la ventana. Con pocas compras por cliente no vale la pena.

**Un cliente a la vez.** Si llegan dos compras del mismo cliente juntas, la segunda espera a la primera. Si no,
ninguna vería a la otra, y las ráfagas son justo lo que se busca.

**El salto de país solo cuenta dentro de 24 horas.** Con más tiempo, el cliente pudo viajar. Sin este límite
las alertas subían a 5,464 y el AP bajaba a 0.140.

## Límites

- Las distancias usan un punto por estado y por país. Dentro de Estados Unidos se usa la mediana del dataset.
- "Rechazos en 30 días" solo cuenta las compras simuladas que se bloquearon o rechazaron.
- La compra promedio viene del perfil, donde el dataset la deja fija todo el año. En un banco se actualizaría a diario.
- Solo hay 263 clientes: los que aparecen en la bandeja del 31 de diciembre.
- No hay cuentas de usuario. Quien abra la demo comparte los mismos clientes simulados.

## ¿Conviene reentrenar E32 con lo calculado?

Se probó y no ayuda. Un E32 entrenado de enero a agosto con las variables calculadas dio AP 0.145 en septiembre
y octubre, contra 0.144 del actual con esos mismos datos. Con el mismo cupo de alertas también empatan:

| Alertas | E32 actual | E32 reentrenado |
|---|:---:|:---:|
| 3,422 | 254 fraudes | 250 fraudes |
| 4,436 | 277 fraudes | 277 fraudes |

Lo que se pierde no es del modelo: esa información solo existe en los contadores del dataset. Por eso la app
sigue con E32. Con datos reales de un banco, donde los contadores sí salen de las compras, habría que repetir
esta prueba.

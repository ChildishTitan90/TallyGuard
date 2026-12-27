# Cómo se autoriza una compra

Cada compra simulada recibe una respuesta al momento, como en un banco. No hay dinero ni clientes reales.
Lo realista es el **proceso**. El modelo es el mismo E32, con los límites que cuenta [`compra-nueva.md`](compra-nueva.md).

## El recorrido

```mermaid
flowchart TD
    T[Terminal manda la compra<br/>con su referencia] --> R{¿Esa referencia<br/>ya llegó? · F-6}
    R -- Sí --> M[Misma respuesta,<br/>sin cobrar otra vez]
    R -- No --> S[E32 da el score]
    S --> B{¿Score desde 0.325? · F-1}
    B -- Sí --> BL[Bloqueada]
    B -- No --> L{¿Alcanza el límite? · F-5}
    L -- No --> RE[Rechazada]
    L -- Sí --> V{¿Score desde 0.020? · F-1}
    V -- No --> A[Aprobada]
    V -- Sí --> EN[En revisión]
    BL --> AN([Analista · F-3])
    EN --> AN
    AN -- Es fraude --> FR[Fraude confirmado]
    AN -- Es legítima --> A
```

| Estado | ¿Gasta el límite? | ¿Quién sigue? |
|---|:---:|---|
| Aprobada | Sí | Nadie |
| En revisión | Sí, lo aparta | Analista |
| Bloqueada | No | Analista |
| Rechazada | No | Nadie |
| Fraude | No | Nadie. Queda guardado `es_fraude` para entrenar después |

Si el analista libera una compra bloqueada, se vuelve a revisar el límite: pudo gastarse mientras tanto.

## Por qué se bloquea desde 0.325

Se comparó cuánto cuesta cada opción:

- **Aprobar un fraude:** lo que se perdió en ese caso, unos 2,600 MXN.
- **Revisar:** 25.10 MXN del tiempo del analista, más los fraudes que se le escapan.
- **Bloquear:** los mismos 25.10 MXN, más la molestia de cada cliente legítimo detenido.

Se probaron umbrales de 0.03 a 0.895 con las predicciones de mayo a agosto, hechas por modelos que no habían
visto esos meses (33,303 compras, 679 fraudes). El más barato fue 0.325. Después se midió en septiembre y octubre.
Noviembre y diciembre no se usaron.

| Septiembre y octubre | Bloqueadas | Eran fraude | Costo |
|---|:---:|:---:|:---:|
| Bloquear desde 0.325 | 54 | 23 | 428,128 MXN |
| Bloquear desde 0.30 (el ejemplo anterior) | 73 | 31 | 425,490 MXN |
| No bloquear nada | 0 | 0 | 430,876 MXN |

En esos dos meses 0.30 salió 0.6% más barato. No se cambió: elegir con los datos que sirven para comprobar
sería hacer trampa.

Con las variables que calcula la app, en esos dos meses bloquea 18 compras y 8 son fraude.

> [!WARNING]
> Dos números son **supuestos sin fuente**: el analista deja pasar 20% de los fraudes y detener a un cliente
> legítimo cuesta 200 MXN. El umbral depende mucho de ellos.

| Fraudes que se le escapan al analista | Costo por cliente detenido | Umbral más barato |
|:---:|:---:|:---:|
| 20% | 100 MXN | 0.12 |
| **20%** | **200 MXN** | **0.325** |
| 20% | 400 MXN | 0.38 |
| 10% | 400 MXN | 0.56 |
| 30% | 50 MXN | 0.035 |

El ahorro contra no bloquear nada es chico, 2.4% en mayo a agosto. El umbral que sí mueve el costo es el de
revisión. Para repetir el cálculo: `backend/scripts/elegir_umbral_bloqueo.py`.

## Qué ataques detiene

Se lanzaron 200 ataques de cada tipo contra clientes distintos con `backend/scripts/probar_ataques.py`:

| Ataque | Con al menos una compra en revisión o bloqueada |
|---|:---:|
| Dos países en minutos | 199 de 200 |
| Vaciar la tarjeta | 94 de 200 |
| Probar una tarjeta robada | 82 de 200 |
| Compras normales, para comparar | 0 de 263 |

- **El país de alto riesgo casi siempre se detecta.** Pesa mucho en el modelo, y por eso también hay que vigilar
  que no discrimine por origen.
- **Las ráfagas se escapan en más de la mitad de los casos.** E32 aprendió con contadores que no salen de las
  compras del dataset, así que casi no reacciona cuando el cliente compra varias veces seguidas.
- **Al vaciar la tarjeta, el límite detiene la quinta y la sexta compra** en los 200 casos. El modelo solo no bastaba.

Estos ataques los inventó el equipo. Sirven para probar el proceso, no son una medida de E32.

Los bancos suman reglas de velocidad al modelo, por ejemplo "más de 5 compras en 10 minutos pasa a revisión".
Aquí sería el siguiente paso. No se agregó porque el número tendría que elegirse sin datos: el dataset casi no
tiene ráfagas de verdad.

## Decisiones

**Decidir dentro de una sola transacción de PostgreSQL.** Se aparta al cliente, se califica, se revisa el límite y
se guarda. Si llegan dos compras juntas del mismo cliente, la segunda espera. La alternativa es una cola como
Kafka; convendría con miles de compras por segundo.

**La referencia evita cobrar dos veces.** Si se corta la conexión, la terminal no sabe si se cobró. Con la misma
referencia puede reenviar sin riesgo. La base también lo impide con un índice único, aunque el código fallara.

**Primero el bloqueo y después el límite.** Así un ataque llega al analista aunque la tarjeta ya no tenga dinero.

**Una bitácora que solo crece.** Cada decisión guarda quién decidió, la versión del modelo, los umbrales, el
límite disponible y los milisegundos. Si cambia el modelo, se sabe qué decidió el anterior.

**Las razones se guardan al abrir el caso.** SHAP tarda más que la decisión y la terminal no puede esperar. Lo que
vio el analista queda guardado, junto con si decidió con esas razones a la vista.

**Si el modelo falla, no se guarda ni se cobra nada.** La terminal recibe un error y puede reenviar. Un banco
tendría además reglas sencillas de respaldo.

## Límites

- El límite se renueva cada mes: se supone que el cliente paga todo. No hay pagos ni devoluciones.
- No hay cuentas. Quien abra la demo comparte las compras, y "Reiniciar la demo" borra también la bitácora.
- Las respuestas del analista se guardan, pero todavía no entrenan a nadie.
- Las compras salen de una sola página, una por una. No es una prueba de carga.
- Cada petición abre su propia conexión a la base. Con más tráfico haría falta un grupo de conexiones.

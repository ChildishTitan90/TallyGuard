# Cómo explica Guard una alerta de fraude

La regla F-4 pide que cada alerta muestre qué datos movieron el score. Este documento dice cómo se
hace, qué otras opciones había y qué límites tiene.

## El problema

E32 no es un modelo: son ocho modelos y una regresión logística que junta sus respuestas. SHAP tiene
una versión muy rápida para árboles (TreeSHAP), pero explica **un** modelo de árboles, no la mezcla.

## La decisión

SHAP trata a E32 completo como una sola caja. Cambia los datos de la compra por los de otras compras
del mismo día y mide cuánto se mueve el score final. El código está en
[`backend/api/explicacion.py`](../backend/api/explicacion.py).

| Opción | A favor | En contra |
|---|---|---|
| **Explicar el conjunto completo** (elegida) | Explica el score que ve el analista. Las razones suman exactamente ese score. | Tarda cerca de 2 segundos por alerta. |
| Explicar solo E22, el que más pesa | Casi instantáneo. | Cuenta la historia de una pieza. CatBoost también pesa mucho (0.70 contra 0.85 de E22 en la mezcla) y quedaría fuera. |
| Explicar cada modelo y sumar | Rápido. | La suma es aproximada, porque la mezcla no es lineal en las probabilidades. Más código que mantener. |

Para que los 2 segundos no estorben, las razones se piden al abrir la alerta y se guardan en memoria.

## Cómo se lee

- **Punto de partida:** una compra típica de ese día tiene score 0.007.
- **Momios:** son la probabilidad de que sí entre la probabilidad de que no. Un score de 0.20 son
  momios de 1 a 4.
- **Cada razón multiplica o divide los momios.** "País de alto riesgo ×4.3" quiere decir que ese dato
  los multiplicó por 4.3. Si multiplicas el punto de partida por todas las razones, llegas al score.

SHAP suma en *log-momios*, y sumar logaritmos es lo mismo que multiplicar. La página muestra la
multiplicación porque es más fácil de leer.

## Qué se comprobó

- Con un modelo de prueba cuya explicación se puede calcular a mano, el resultado coincide
  (`backend/tests/test_bandeja_y_explicacion.py`).
- En 8 alertas de E32 se comparó el cálculo de la app (3 vueltas) con uno de 20 vueltas y otra
  semilla: la razón principal fue la misma en las 8 y ninguna razón cambió más de 0.003 log-momios.
- La API usó 321 MB en su punto más alto. Render gratis da 512 MB.

## Por qué la bandeja es un día completo

La bandeja muestra las 267 compras del último día del dataset, el 31 de diciembre de 2026, y las 60 que
E32 marca. No se eligieron casos vistosos. Las columnas que dicen si fue fraude no están en el archivo.

**Límite importante:** el modelo de la app se entrenó con todo 2026, y ese día está incluido. La bandeja
muestra cómo trabaja el sistema, no qué tan bien acierta. Las cifras de acierto salen de la prueba
final, donde el modelo se entrenó hasta octubre y se midió con noviembre y diciembre: detectó 283 de 352
fraudes, y 6.5% de las alertas eran fraude.

## Límites

- **SHAP explica al modelo, no a la realidad.** Dice qué dato movió el score, no qué causó el fraude.
- **Variables parecidas se reparten el crédito.** "Compra internacional" y "distancia desde casa" suelen
  ir juntas. SHAP las mueve por separado y prueba combinaciones que casi no existen.
- **El país pesa mucho.** En las alertas con score más alto, "país de alto riesgo" suele ser la primera razón. En un
  banco real habría que revisar que esa variable no discrimine a clientes por su origen.
- **El umbral de bloqueo (0.325) depende de dos supuestos.** Se eligió por costo (F-2) sin tocar noviembre ni
  diciembre. Los supuestos están en [`autorizacion.md`](autorizacion.md).
- La página multiplica momios y no probabilidades: ×4.3 no significa "4.3 veces más probable".

// Generado a partir de los repos. No editar a mano.
// Fuente: TallyGuard/backend/politicas/politicas_v0.md
export const REGLAS = [
 {
  "id": "C-1",
  "titulo": "Pérdida esperada",
  "cuerpo": "La pérdida esperada de un préstamo por un monto `M` se calcula así:\n\n```text\nEL(M) = PD(cliente, M) × LGD × M\n```\n\n- `PD` viene del modelo de crédito publicado en el release `modelo-vX`.\n- `LGD` viene de la regla C-7.\n- El cálculo lo hace la herramienta `simular_contraoferta_credito()`. **El LLM no lo calcula.**"
 },
 {
  "id": "C-2",
  "titulo": "PD máxima",
  "cuerpo": "Un préstamo solo se aprueba si `PD(cliente, M) ≤ pd_maxima`."
 },
 {
  "id": "C-3",
  "titulo": "Pérdida máxima por peso prestado",
  "cuerpo": "Un préstamo solo se aprueba si `EL(M) / M ≤ perdida_max_relativa`."
 },
 {
  "id": "C-4",
  "titulo": "Monto seguro",
  "cuerpo": "El monto seguro es el **mayor** monto `M` que cumple C-2 y C-3 al mismo tiempo.\n\n- Se buscan montos desde `monto_minimo` hasta el monto pedido, en pasos de `paso_busqueda`.\n- Solo se buscan montos dentro del rango que el modelo vio al entrenar (ver C-6)."
 },
 {
  "id": "C-5",
  "titulo": "Contraoferta",
  "cuerpo": "Si el monto pedido no cumple C-2 o C-3:\n\n1. Se ofrece el monto seguro de C-4, con su PD y su pérdida esperada.\n2. Si ningún monto cumple, la respuesta es **rechazo** y se explica qué regla falló."
 },
 {
  "id": "C-6",
  "titulo": "Fuera de rango, a revisión humana",
  "cuerpo": "Si el monto pedido o los datos del cliente están fuera del rango visto al entrenar el modelo, el\nsistema no decide solo: manda el caso a **revisión humana** y dice por qué.\n\n*Motivo:* Lending Club solo publica préstamos aprobados (sesgo de rechazo). Fuera de ese rango\nla PD puede ser poco confiable."
 },
 {
  "id": "C-7",
  "titulo": "LGD",
  "cuerpo": "La LGD es **un solo valor** para todos los clientes (no es un modelo por persona).\n\n- Se estima con las recuperaciones de los préstamos `Charged Off` de Lending Club, o se fija como\n  supuesto.\n- Cualquiera de las dos, se escribe en la tabla de parámetros con su fuente."
 },
 {
  "id": "F-1",
  "titulo": "Tres zonas de decisión",
  "cuerpo": "Con el score de fraude `s` de una transacción:\n\n| Zona | Condición | Qué pasa |\n|---|---|---|\n| Aprobar | `s < umbral_revision` | La transacción sigue normal. |\n| Revisar | `umbral_revision ≤ s < umbral_bloqueo` | Un analista la revisa antes de seguir. |\n| Bloquear | `s ≥ umbral_bloqueo` | Se detiene y se pide verificar al cliente. |"
 },
 {
  "id": "F-2",
  "titulo": "El umbral se elige por costo, no en 0.5",
  "cuerpo": "Los umbrales de F-1 se eligen buscando el menor costo total:\n\n```text\ncosto = costo_fraude_perdido × (fraudes no detectados) + costo_cliente_bloqueado × (clientes legítimos bloqueados)\n```\n\n- Se calcula con la partición de validación temporal, nunca con la de prueba.\n- Los dos costos son supuestos de negocio y se escriben en la tabla de parámetros."
 },
 {
  "id": "F-3",
  "titulo": "Nada se bloquea para siempre sin una persona",
  "cuerpo": "Un bloqueo de F-1 es temporal. Solo un analista puede volverlo definitivo."
 },
 {
  "id": "F-4",
  "titulo": "Cada alerta se explica",
  "cuerpo": "Toda transacción en zona *Revisar* o *Bloquear* muestra los factores que más movieron el score\n(SHAP). Si la explicación no está disponible, se dice en la respuesta."
 },
 {
  "id": "F-5",
  "titulo": "Límite de crédito disponible",
  "cuerpo": "Una compra se rechaza si su monto es mayor que lo que le queda disponible al cliente:\n\n```text\ndisponible = límite de crédito − compras aprobadas o en revisión del mes\n```\n\n- Lo que está en revisión aparta su dinero hasta que se resuelve.\n- Se supone que el cliente paga todo cada mes.\n- Si además el score llega a `umbral_bloqueo`, gana el bloqueo de F-1."
 },
 {
  "id": "F-6",
  "titulo": "Una compra se cobra una sola vez",
  "cuerpo": "Cada compra trae la referencia de la terminal. Si llega otra vez con la misma referencia, se repite la\nprimera respuesta y no se cobra de nuevo. Si la referencia ya se usó con otros datos, se rechaza el envío."
 },
 {
  "id": "A-1",
  "titulo": "El agente no calcula",
  "cuerpo": "Toda probabilidad, monto o pérdida sale de una herramienta (modelo o fórmula). El agente solo\nrepite el valor que la herramienta devolvió."
 },
 {
  "id": "A-2",
  "titulo": "Siempre cita",
  "cuerpo": "Cada decisión incluye el ID de la regla y la versión del documento. Ejemplo:\n*\"Contraoferta según C-5, políticas v0\"*."
 },
 {
  "id": "A-3",
  "titulo": "Si falta un dato, pregunta",
  "cuerpo": "Si la solicitud no trae un dato que la herramienta necesita, el agente lo pide. No lo supone."
 },
 {
  "id": "A-4",
  "titulo": "Si algo falla, lo dice",
  "cuerpo": "Si una herramienta falla o no responde, el agente dice que no pudo decidir y manda el caso a\nrevisión humana. No da una respuesta \"de memoria\"."
 },
 {
  "id": "A-5",
  "titulo": "Fuera de tema",
  "cuerpo": "Si la pregunta no es de fraude ni de crédito, el agente responde que no está dentro de su alcance."
 }
];
export const PARAMETROS = [
 {
  "nombre": "pd_maxima",
  "regla": "C-2",
  "que": "PD más alta que se acepta",
  "quien": "Equipo, con la calibración del modelo PD",
  "cuando": "Antes de `modelo-v1` (30 dic)"
 },
 {
  "nombre": "perdida_max_relativa",
  "regla": "C-3",
  "que": "Pérdida esperada máxima por peso prestado",
  "quien": "Equipo (supuesto de negocio)",
  "cuando": "Antes de `modelo-v1`"
 },
 {
  "nombre": "monto_minimo",
  "regla": "C-4",
  "que": "Monto más bajo que se ofrece",
  "quien": "Equipo, con el rango de Lending Club",
  "cuando": "Con la muestra de crédito"
 },
 {
  "nombre": "paso_busqueda",
  "regla": "C-4",
  "que": "Tamaño del paso al buscar el monto seguro",
  "quien": "Quien programa `monto_seguro`",
  "cuando": "Con la muestra de crédito"
 },
 {
  "nombre": "lgd",
  "regla": "C-7",
  "que": "Pérdida dado el impago",
  "quien": "Equipo, con recuperaciones de Lending Club o supuesto",
  "cuando": "Antes de `modelo-v1`"
 },
 {
  "nombre": "umbral_revision",
  "regla": "F-1",
  "que": "Score desde el que se revisa",
  "valor": "0.020",
  "quien": "Elegido por costo (F-2)",
  "cuando": "Notebook `TG54_revision_umbrales`"
 },
 {
  "nombre": "umbral_bloqueo",
  "regla": "F-1",
  "que": "Score desde el que se bloquea",
  "valor": "0.325",
  "quien": "Elegido por costo (F-2)",
  "cuando": "`docs/autorizacion.md`"
 },
 {
  "nombre": "costo_fraude_perdido",
  "regla": "F-2",
  "que": "Costo de no detectar un fraude",
  "valor": "lo que se perdió en cada caso, unos 2,600 MXN",
  "quien": "Equipo (supuesto de negocio)",
  "cuando": "Dato del dataset, a 19.92 MXN por dólar"
 },
 {
  "nombre": "costo_cliente_bloqueado",
  "regla": "F-2",
  "que": "Costo de bloquear a un cliente legítimo",
  "valor": "200 MXN",
  "quien": "Equipo (supuesto de negocio)",
  "cuando": "Supuesto por confirmar"
 }
];
// Fuente: tallyguard-models/reports/resultados_experimentos.csv [id, modelo, AP, ROC-AUC, fraudes detectados con 1,654 alertas]
export const EXPERIMENTOS = [
["E01", "Regresión logística", 0.1515, 0.8319, 179],
["E02", "Regresión logística", 0.1561, 0.8283, 178],
["E03", "Regresión logística", 0.1561, 0.8283, 178],
["E04", "Regresión logística", 0.1617, 0.8345, 183],
["E05", "Random Forest", 0.1599, 0.8366, 181],
["E06", "Random Forest", 0.1674, 0.8413, 187],
["E07", "Random Forest", 0.1367, 0.8233, 172],
["E08", "Random Forest", 0.1712, 0.8415, 182],
["E09", "LightGBM", 0.1714, 0.8484, 187],
["E10", "Árbol de decisión", 0.1145, 0.8049, 170],
["E11", "Árbol de decisión", 0.1188, 0.8048, 169],
["E12", "Árbol de decisión", 0.1157, 0.8119, 164],
["E13", "Árbol de decisión", 0.1167, 0.8114, 163],
["E14", "LightGBM", 0.1643, 0.8464, 187],
["E15", "LightGBM", 0.1742, 0.8475, 191],
["E16", "Random Forest", 0.1622, 0.8395, 181],
["E17", "Random Forest", 0.1609, 0.8356, 178],
["E18", "LightGBM", 0.1716, 0.8476, 187],
["E19", "MLP", 0.1491, 0.8241, 167],
["E20", "Regresión logística", 0.1504, 0.8316, 179],
["E21", "SVM lineal", 0.1423, 0.8293, 178],
["E22", "LightGBM", 0.1897, 0.8535, 197],
["E23", "Soft voting", 0.1906, 0.8523, 198],
["E24", "Stacking", 0.1909, 0.8529, 198],
["E25", "Stacking por tipo", 0.1902, 0.8531, 202],
["E26", "Cascada", 0.1897, 0.847, 202],
["E27", "Stacking Elastic Net", 0.1883, 0.8535, 201],
["E28", "Stacking no negativo", 0.1903, 0.8528, 198],
["E29", "Stacking multiclase", 0.1897, 0.8528, 198],
["E30", "Stacking con desacuerdo", 0.1888, 0.853, 201],
["E31", "Stacking temporal ponderado", 0.1896, 0.8531, 201],
["E32", "Stacking con CatBoost", 0.1881, 0.8531, 204],
["E33", "Stacking con historial", 0.1903, 0.8537, 199],
["E34", "Stacking con XGBoost", 0.1894, 0.8531, 199],
["E35", "Stacking CatBoost · E22", 0.1869, 0.8534, 203],
["E36", "Stacking CatBoost · importancia", 0.1906, 0.853, 200],
["E37", "Stacking CatBoost · backward", 0.1866, 0.8526, 202]];

// Datos de EJEMPLO para el prototipo. Cuando exista la API, este archivo se sustituye por llamadas a ella.
export const mxn = (n, d = 0) => '$' + Number(n).toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (n, d = 1) => (n * 100).toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%';

// 0.020 viene de notebooks/TG54_revision_umbrales.ipynb. 0.325 se eligió por costo, ver docs/autorizacion.md.
export const UMBRAL = { revision: .020, bloqueo: .325 };
export const zona = s => s >= UMBRAL.bloqueo ? 'bloquear' : s >= UMBRAL.revision ? 'revisar' : 'aprobar';

const f = (n, v, e) => ({ n, v, e });
export const ALERTAS = [
  { id: 'T-88214', hora: '09:42', comercio: 'Electrónica Norte', giro: 'Electrónica', monto: 18450, score: .412, canal: 'En línea', cliente: 'C-10392', tipo: 'Tarjeta no presente', ciudad: 'Tijuana', prom: 1320, dist: 2310, h24: 7,
    fac: [f('Monto contra su promedio', '14 veces', 1.9), f('Distancia desde casa', '2,310 km', 1.1), f('Compras en la última hora', '4', .8), f('Rechazos en 30 días', '3', .5), f('Antigüedad de la cuenta', '6 años', -.6)] },
  { id: 'T-88209', hora: '09:37', comercio: 'Boletera Central', giro: 'Entretenimiento', monto: 9860, score: .187, canal: 'En línea', cliente: 'C-20817', tipo: 'Tarjeta no presente', ciudad: 'Ciudad de México', prom: 940, dist: 402, h24: 5,
    fac: [f('Monto contra su promedio', '10.5 veces', 1.6), f('Compras en 24 horas', '5', .7), f('Navegador poco usual', 'sí', .4), f('Puntaje de crédito', '712', -.4), f('Contracargos previos', '0', -.3)] },
  { id: 'T-88203', hora: '09:31', comercio: 'Joyería Alameda', giro: 'Joyería', monto: 32900, score: .356, canal: 'Terminal', cliente: 'C-11540', tipo: 'Posible toma de cuenta', ciudad: 'Guadalajara', prom: 2750, dist: 545, h24: 3,
    fac: [f('Monto contra su promedio', '12 veces', 1.8), f('Pago sin NIP', 'sí', .9), f('Distancia de la compra anterior', '538 km', .8), f('Uso del chip', 'sí', -.5), f('Antigüedad de la cuenta', '4 años', -.3)] },
  { id: 'T-88196', hora: '09:24', comercio: 'Farmacia del Puerto', giro: 'Salud', monto: 1240, score: .031, canal: 'Terminal', cliente: 'C-30021', tipo: 'Tarjeta presente', ciudad: 'Veracruz', prom: 610, dist: 4, h24: 2,
    fac: [f('Rechazos en 30 días', '2', .5), f('Monto contra su promedio', '2 veces', .3), f('Distancia desde casa', '4 km', -.8), f('Uso de chip y NIP', 'sí', -.7)] },
  { id: 'T-88190', hora: '09:18', comercio: 'Viajes Horizonte', giro: 'Viajes', monto: 14700, score: .094, canal: 'Aplicación', cliente: 'C-18874', tipo: 'Tarjeta no presente', ciudad: 'Cancún', prom: 3100, dist: 0, h24: 1,
    fac: [f('Monto contra su promedio', '4.7 veces', 1.1), f('Operación internacional', 'sí', .7), f('Compras en 24 horas', '1', -.4), f('Antigüedad de la cuenta', '9 años', -.6)] },
  { id: 'T-88187', hora: '09:11', comercio: 'Recargas Express', giro: 'Servicios', monto: 500, score: .068, canal: 'En línea', cliente: 'C-27760', tipo: 'Tarjeta no presente', ciudad: 'Puebla', prom: 420, dist: 12, h24: 11,
    fac: [f('Compras en 24 horas', '11', 1.4), f('Compras en la última hora', '6', .9), f('Monto contra su promedio', '1.2 veces', -.5), f('Distancia desde casa', '12 km', -.4)] },
  { id: 'T-88179', hora: '08:58', comercio: 'Supermercado La Villa', giro: 'Abarrotes', monto: 3380, score: .024, canal: 'Terminal', cliente: 'C-15508', tipo: 'Tarjeta presente', ciudad: 'Xalapa', prom: 1490, dist: 96, h24: 2,
    fac: [f('Distancia desde casa', '96 km', .5), f('Monto contra su promedio', '2.3 veces', .4), f('Uso de chip y NIP', 'sí', -.8), f('Contracargos previos', '0', -.3)] },
  { id: 'T-88171', hora: '08:46', comercio: 'Mundo Gamer', giro: 'Electrónica', monto: 7999, score: .142, canal: 'En línea', cliente: 'C-22913', tipo: 'Posible identidad sintética', ciudad: 'Monterrey', prom: 1100, dist: 31, h24: 3,
    fac: [f('Antigüedad de la cuenta', '19 días', 1.5), f('Monto contra su promedio', '7.3 veces', 1.2), f('Correo de dominio poco común', 'sí', .5), f('Distancia desde casa', '31 km', -.3)] },
];
const l = (id, quien, monto, plazo, ingreso, puntaje, destino, a) => ({ id, quien, monto, plazo, ingreso, puntaje, destino, a });
export const SOLICITUDES = [
  l('S-2041', 'Cliente C-10877', 180000, 24, 32000, 655, 'Consolidar deudas', -2.2),
  l('S-2039', 'Cliente C-19420', 60000, 18, 41000, 742, 'Mejoras en casa', -3.35),
  l('S-2036', 'Cliente C-30518', 90000, 36, 14500, 548, 'Negocio propio', -1.12),
  l('S-2032', 'Cliente C-12266', 900000, 48, 58000, 701, 'Compra de equipo', -2.9),
];
// Parámetros de ejemplo: en políticas v0 siguen pendientes.
export const CREDITO = { lgd: .60, pdMax: .20, perdidaMax: .10, min: 10000, max: 400000, paso: 5000 };
// Curva de ejemplo que hace las veces del modelo PD.
export const pd = (s, m = s.monto, plazo = s.plazo) => 1 / (1 + Math.exp(-(s.a + 1.9 * m / (s.ingreso * 12) + .016 * (plazo - 24))));
export function evaluar(s, monto = s.monto, plazo = s.plazo) {
  const C = CREDITO, p = pd(s, monto, plazo), rel = p * C.lgd, ok = m => pd(s, m, plazo) <= C.pdMax && pd(s, m, plazo) * C.lgd <= C.perdidaMax;
  if (monto > C.max || monto < C.min) return { r: 'humana', p, rel, el: rel * monto, seguro: null };
  let seguro = null; for (let m = C.min; m <= C.max; m += C.paso) if (ok(m)) seguro = m;
  if (ok(monto)) return { r: 'aprobar', p, rel, el: rel * monto, seguro };
  const s2 = seguro === null ? null : Math.min(seguro, monto);
  return { r: s2 ? 'contra' : 'rechazo', p, rel, el: rel * monto, seguro: s2 };
}
export const POR_HORA = [['06', 1], ['07', 3], ['08', 5], ['09', 8]];

// Resultados REALES de la prueba final (nov-dic 2026), notebooks/TG54_prueba_final.ipynb
export const PRUEBA = { fraudes: 352, detectados: 283, alertasDia: 71, ap: .182, roc: .863, precision: .0652, filas: 16707,
  costos: [['Sin modelo', 1082000, '1.08 millones'], ['Umbral 0.0597', 390883, '391 mil'], ['Umbral 0.020', 218998, '219 mil']] };

// Bandeja de fraude: pide a la API las alertas de E32 y las razones de cada una.
// Si la API no responde se dice; los casos de ejemplo solo salen cuando la persona los pide.
import { ALERTAS, POR_HORA, UMBRAL, mxn } from './datos.js';

export const usd = n => 'US$' + Number(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = n => Number(n).toLocaleString('es-MX', { maximumFractionDigits: 1 });
export const GIRO = { 'Gas Station': 'Gasolinera', 'Restaurant & Dining': 'Restaurante', 'Home Improvement': 'Mejoras para el hogar', 'Hotel & Lodging': 'Hotel', 'Travel & Airlines': 'Viajes y aerolíneas', 'Grocery & Supermarket': 'Supermercado', 'Online Retail': 'Tienda en línea', 'Entertainment & Streaming': 'Entretenimiento', 'Clothing & Apparel': 'Ropa', Education: 'Educación', 'Financial Services': 'Servicios financieros', 'Electronics & Technology': 'Electrónica', 'Healthcare & Pharmacy': 'Salud y farmacia', 'Auto & Transportation': 'Autos y transporte', 'Utilities & Telecom': 'Luz, agua y telefonía' };
export const PAIS = { UAE: 'Emiratos Árabes Unidos', USA: 'Estados Unidos', Netherlands: 'Países Bajos', UK: 'Reino Unido', Italy: 'Italia', 'South Africa': 'Sudáfrica', France: 'Francia', Spain: 'España', Germany: 'Alemania', Romania: 'Rumania', Brazil: 'Brasil', Russia: 'Rusia', Canada: 'Canadá', Mexico: 'México', Japan: 'Japón', 'South Korea': 'Corea del Sur' };
export const CANAL = { 'In-store': 'En tienda', Online: 'En línea', 'Mobile App': 'Aplicación', ATM: 'Cajero' };
const APARATO = { ATM: 'Cajero', Mobile: 'Celular', 'POS Terminal': 'Terminal', Desktop: 'Computadora' };
const DIA = { Monday: 'lunes', Tuesday: 'martes', Wednesday: 'miércoles', Thursday: 'jueves', Friday: 'viernes', Saturday: 'sábado', Sunday: 'domingo' };
const de = t => v => t[v] ?? v, siNo = v => v ? 'sí' : 'no', km = v => `${num(v)} km`, dias = v => `${num(v)} ${v === 1 ? 'día' : 'días'}`, igual = v => String(v);
// Cada variable del modelo: cómo se llama en la página y cómo se escribe su valor.
export const VARIABLE = {
  transaction_amount: ['Monto', usd], merchant_category: ['Giro del comercio', de(GIRO)], merchant_country: ['País del comercio', de(PAIS)],
  transaction_hour: ['Hora de la compra', v => `${v}:00`], transaction_day_of_week: ['Día de la semana', de(DIA)], card_present: ['Tarjeta presente', siNo],
  customer_age: ['Edad del cliente', v => `${v} años`], customer_gender: ['Género del cliente', de({ Male: 'hombre', Female: 'mujer', Other: 'otro' })], customer_state: ['Estado del cliente', igual],
  account_age_days: ['Antigüedad de la cuenta', dias], credit_limit: ['Límite de crédito', usd], credit_score: ['Puntaje de crédito', igual], num_cards_held: ['Tarjetas del cliente', num],
  transactions_last_1h: ['Compras en la última hora', num], transactions_last_24h: ['Compras en 24 horas', num], transactions_last_7d: ['Compras en 7 días', num],
  amount_last_1h: ['Gasto en la última hora', usd], amount_last_24h: ['Gasto en 24 horas', usd], days_since_last_transaction: ['Tiempo desde la compra anterior', dias],
  distance_from_home_km: ['Distancia desde casa', km], distance_from_last_tx_km: ['Distancia de la compra anterior', km],
  international_transaction: ['Compra internacional', siNo], high_risk_country: ['País de alto riesgo', siNo], amount_vs_avg_ratio: ['Monto contra su promedio', v => `${num(v)} veces`],
  used_chip: ['Uso del chip', siNo], used_pin: ['Uso del NIP', siNo], transaction_channel: ['Canal', de(CANAL)], device_type: ['Dispositivo', de(APARATO)],
  browser: ['Navegador', de({ 'N/A': 'no aplica', App: 'aplicación', Other: 'otro' })], is_weekend: ['Fin de semana', siNo],
  avg_transaction_amount_30d: ['Compra promedio en 30 días', usd], std_transaction_amount_30d: ['Variación de sus compras en 30 días', usd],
  num_declined_last_30d: ['Rechazos en 30 días', num], num_chargebacks_ever: ['Contracargos previos', num], email_domain: ['Correo del cliente', de({ corporate: 'corporativo', other: 'otro' })],
};

export const bandeja = { modo: 'real', estado: 'cargando', dia: null, reales: [] };
const EJEMPLO = ALERTAS.map(a => ({ ...a, lugar: a.ciudad, dinero: mxn(a.monto), detalles: [['Cliente', a.cliente], ['Tipo probable', a.tipo], ['Canal', a.canal], ['Ciudad', a.ciudad], ['Compra promedio', mxn(a.prom)], ['Compras en 24 h', a.h24]] }));
export const alertas = () => bandeja.modo === 'ejemplo' ? EJEMPLO : bandeja.reales;
export const suma = l => (bandeja.modo === 'ejemplo' ? mxn : usd)(l.reduce((s, a) => s + a.monto, 0));
export const lista = () => bandeja.modo === 'ejemplo' || bandeja.estado === 'lista';
export const fechaLarga = () => new Date(`${bandeja.dia.fecha}T12:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
// Alertas en bloques de cuatro horas.
export const porHora = () => bandeja.modo === 'ejemplo' ? POR_HORA : [0, 4, 8, 12, 16, 20].map(h => [String(h).padStart(2, '0'), bandeja.reales.filter(a => Math.floor(+a.hora.slice(0, 2) / 4) * 4 === h).length]);

export const pide = async (ruta, opciones) => {
  const r = await fetch(`/api/${ruta}`, opciones);
  if (!r.ok) throw new Error(`La API respondió ${r.status} en ${ruta}`);
  return r.json();
};
const deApi = ({ id, cliente, comercio, fecha_hora, score, datos: d }) => ({
  id, cliente, score, hora: fecha_hora.slice(11, 16), monto: d.transaction_amount, dinero: usd(d.transaction_amount), comercio: de(GIRO)(d.merchant_category), lugar: de(PAIS)(d.merchant_country),
  detalles: [['Cliente', cliente], ['Comercio', comercio], ['País', de(PAIS)(d.merchant_country)], ['Canal', de(CANAL)(d.transaction_channel)], ['Compra promedio', usd(d.avg_transaction_amount_30d)], ['Compras en 24 h', d.transactions_last_24h]],
});
const avisa = () => dispatchEvent(new Event('bandeja'));
export function usar(modo) { if (bandeja.modo !== modo) { bandeja.modo = modo; avisa(); } }

let carga;
/** Trae la bandeja una sola vez. No lanza errores: el resultado queda en bandeja.estado. */
export function cargar() {
  return carga ??= pide('alertas').then(b => {
    UMBRAL.revision = b.umbral; bandeja.reales = b.alertas.map(deApi); bandeja.dia = b; bandeja.estado = 'lista';
  }).catch(e => { console.error(e); bandeja.estado = 'falla'; carga = null; }).then(avisa);
}
export function reintentar() { bandeja.estado = 'cargando'; return cargar(); }

const razones = new Map();
export const yaExplicada = id => razones.get(id)?.lista;
/** Razones de una alerta: las que más pesan y, al final, la suma de las demás. Así todo suma el score. */
export function explicar(id, cuantas = 6) {
  if (!razones.has(id)) {
    const p = pide(`transacciones/${encodeURIComponent(id)}/explicacion`).then(r => {
      const resto = r.factores.slice(cuantas), fac = r.factores.slice(0, cuantas).map(f => ({ n: VARIABLE[f.variable][0], v: VARIABLE[f.variable][1](f.valor), e: f.efecto }));
      fac.push({ n: `Las otras ${resto.length} variables`, v: 'juntas', e: resto.reduce((s, f) => s + f.efecto, 0) });
      return p.lista = { base: r.score_base, fac };
    });
    razones.set(id, p); p.catch(() => razones.delete(id));
  }
  return razones.get(id);
}

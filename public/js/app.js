import { $, logo, abrirRegla } from './ui.js';
import * as V from './vistas.js';
import { quieto } from './mov.js';
import { agente } from './agente.js';
import { simular } from './simular.js';
import { vivo } from './vivo.js';
import { bandeja } from './alertas.js';
const NAV = [['turno', 'Turno'], ['fraude', 'Fraude'], ['credito', 'Crédito'], ['agente', 'Agente'], ['reglamento', 'Reglamento'], ['modelos', 'Modelos']];
const SUELTAS = { simular: [simular, 'Simular una compra'], vivo: [vivo, 'Compras en vivo'] }; // Se abren desde Fraude.
let antes;
// Qué es real y qué es de ejemplo en la vista abierta.
function origen(k) {
  const e = $('#origen'); if (!e) return; const real = bandeja.modo === 'real' && bandeja.estado === 'lista';
  e.textContent = SUELTAS[k] ? 'Modelo real, datos sintéticos' : k === 'fraude' && bandeja.modo === 'real' ? (real ? 'Modelo real, datos sintéticos' : bandeja.estado === 'falla' ? 'Modelo sin respuesta' : 'Conectando') : k === 'turno' && real ? 'Crédito de ejemplo' : 'Casos de ejemplo';
}
addEventListener('bandeja', () => origen(antes));
function ruta() {
  const h = location.hash.slice(1), k = ['inicio', 'acceso', ...Object.keys(SUELTAS), ...NAV.map(n => n[0])].includes(h) ? h : 'inicio', suelta = k === 'inicio' || k === 'acceso';
  $('#barra').innerHTML = suelta ? '' : `<header class="barra"><div><a class="marca" href="#inicio">${logo()}</a><nav class="nav" aria-label="Principal">${NAV.map(([a, t]) => `<a href="#${a}"${a === (SUELTAS[k] ? 'fraude' : k) ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>${k === 'modelos' ? '<span class="ejemplo" style="background:var(--menta-s);color:var(--tinta)">Resultados reales</span>' : k === 'reglamento' ? '' : '<span class="ejemplo" id="origen"></span>'}</div></header>`;
  origen(k);
  const viejo = $('#vista'), v = viejo.cloneNode(false); viejo.replaceWith(v);
  if (k === 'agente') agente(v); else if (SUELTAS[k]) SUELTAS[k][0](v); else V[k](v); document.body.classList.toggle('suelta', suelta);
  document.title = suelta ? 'TallyGuard' : `${SUELTAS[k] ? SUELTAS[k][1] : NAV.find(n => n[0] === k)[1]} | TallyGuard`;
  $('.nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  if (antes) { scrollTo(0, 0); v.focus({ preventScroll: true }); } antes = k;
}
// Al entrar al turno se abre la puerta de la bóveda; entre las demás vistas hay un fundido corto.
addEventListener('mov', () => { if (antes !== 'inicio') ruta(); });
addEventListener('hashchange', () => {
  if (quieto.matches) return ruta();
  if (antes === 'acceso' && location.hash === '#turno') {
    const d = document.createElement('div'); d.className = 'boveda'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML = `<div></div><div></div><span>${logo(true)}</span>`;
    document.body.append(d); setTimeout(ruta, 620); setTimeout(() => d.classList.add('abre'), 1000); setTimeout(() => d.remove(), 2000); return;
  }
  document.startViewTransition ? document.startViewTransition(ruta) : ruta();
});
$('#saltar').onclick = () => $('#vista').focus();
// En captura: la vista de destino ya sabe qué caso abrir cuando cambia el hash.
document.addEventListener('click', e => {
  const a = e.target.closest('[data-abre]'); if (a) (a.dataset.abre[0] === 'T' ? V.verAlerta : V.verSolicitud)(a.dataset.abre);
  const r = e.target.closest('[data-regla]'); if (r) abrirRegla(r.dataset.regla);
  if (e.target.id === 'cajon' || e.target.closest('[data-cerrar]')) $('#cajon').close();
}, true);
ruta();

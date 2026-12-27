import { $, $$, esc, ico, cara } from './ui.js';
import { EXPERIMENTOS } from './reales.js';
import { quieto } from './mov.js';

/* Todas las cifras salen de tallyguard-models: README, notebooks TG54 y 03_experimentos_credito, y src/modelo_final_fraude.py. */
const puntos = (total, marcados, col, filas) => { let s = ''; const cols = Math.ceil(total / filas); for (let i = 0; i < total; i++) { const x = i % cols, y = i / cols | 0, m = marcados(i); s += `<rect x="${x * 10 + 1.5}" y="${y * 10 + 1.5}" width="7" height="7" rx="2"${m ? ` class="m" style="--i:${m}"` : ''}/>`; } return `<svg class="pts" style="--c:${col}" viewBox="0 0 ${cols * 10} ${filas * 10}" aria-hidden="true">${s}</svg>`; };
// Marca n puntos repartidos sin patrón, siempre los mismos
const reparte = (n, total) => { const l = [...Array(total).keys()]; let a = 7; for (let i = total - 1; i > 0; i--) { a = a * 48271 % 2147483647; const k = a % (i + 1); [l[i], l[k]] = [l[k], l[i]]; } const o = new Map(l.slice(0, n).map((k, i) => [k, i + 1])); return i => o.get(i); };
const cifra = (n, t) => `<div><b class="num">${n}</b><span>${t}</span></div>`;
const fichas = (l, c) => l.map((t, i) => `<li class="${c}" style="--i:${i}">${t}</li>`).join('');
const BASES = [
  ['LightGBM compacto', 'E22', .943, 'Muchos árboles pequeños que se corrigen entre sí. Usa solo 22 variables y promedia 10 entrenamientos. Es la voz que más pesa.'],
  ['CatBoost', 'E32', .496, 'Otra forma de sumar árboles, buena con categorías como comercio o país. Fue la pieza que convirtió a E32 en el mejor.'],
  ['Regresión logística', 'E04', .203, 'Una suma ponderada de señales. Es la más sencilla de explicar y equilibra a los árboles.'],
  ['Random Forest', 'E08', -.024, 'Un bosque de árboles que votan. Aquí casi no mueve el resultado.'],
  ['Tarjeta ausente', 'Especialista', -.102, 'LightGBM que solo aprende compras sin tarjeta física.'],
  ['Toma de cuenta', 'Especialista', -.001, 'LightGBM que solo aprende robos de cuenta.'],
  ['Identidad sintética', 'Especialista', -.063, 'LightGBM que solo aprende identidades inventadas.'],
  ['Tarjeta presente', 'Especialista', -.095, 'LightGBM que solo aprende fraudes con la tarjeta física.'],
];
const CRED = [['C05', 'LightGBM', .4638], ['C06', 'CatBoost', .4616], ['C08', 'Votación', .4502], ['C04', 'Random Forest', .4426], ['C03', 'Árbol', .3946], ['C07', 'Logística con variables nuevas', .3559], ['C01', 'Logística', .3354], ['C02', 'Logística con selección', .3351]];
const CANDADO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const partes = l => `<div class="part">${l.map(([w, c, t, n, k], i) => `<div class="${c}" style="flex:${w};--i:${i}"><b>${t}</b><span>${n}</span>${k ? CANDADO : ''}</div>`).join('')}</div>`;

const MODELOS = {
  fraude: { quien: 'guard', nombre: 'Modelo de fraude', sub: 'E32, ocho modelos en uno', est: 'Terminado y probado', pasos: [
    ['Juntar los datos', 'Partimos de 100,000 transacciones de 2026. Solo 21 de cada mil son fraude, así que acertar por costumbre no sirve.', () => `${puntos(1000, reparte(21, 1000), '#c8432b', 20)}<div class="cifras">${cifra('100,000', 'transacciones sintéticas')}${cifra('35', 'variables por transacción')}${cifra('2.1%', 'son fraude')}</div><p class="nota-p">Cada cuadro son 100 transacciones.</p>`],
    ['Quitar las trampas', 'Tres columnas ya traían la respuesta y otras solo identificaban a la persona. Si el modelo las viera, haría trampa.', () => `<ul class="col">${fichas(['Monto', 'Hora', 'Tipo de comercio', 'País', 'Dispositivo', 'Historial del cliente'], 'ok')}${fichas(['is_fraud', 'fraud_type', 'fraud_amount_lost', 'transaction_id'], 'no')}</ul><p class="nota-p">Las tachadas se usan para calificar al modelo, nunca para entrenarlo.</p>`],
    ['Separar por fechas', 'El modelo aprende del pasado y se califica con meses que no ha visto, como pasaría en un banco.', () => partes([[8, 'a', 'Enero a agosto', 'Aprende'], [2, 'b', 'Sep y oct', 'Se compara'], [2, 'c', 'Nov y dic', 'Guardado', 1]]) + '<p class="nota-p">Noviembre y diciembre se abrieron una sola vez, al final.</p>'],
    ['Probar 37 experimentos', 'Todos tuvieron el mismo cupo de 1,654 alertas. Gana quien encuentra más fraudes con ese cupo.', () => `<div class="carrera">${EXPERIMENTOS.map(([id, n, , , d], i) => `<i class="${id === 'E32' ? 'g' : ''}" style="--x:${i / 36};--y:${(d - 160) / 48};--i:${i}" title="${id}, ${esc(n)}: ${d}"></i>`).join('')}<span style="--y:0">160</span><span style="--y:.4167">180</span><span style="--y:.8333">200</span><em style="--x:${31 / 36};--y:${44 / 48}">E32 encontró 204</em></div><p class="nota-p">Fraudes encontrados de 362, en septiembre y octubre. Los primeros lugares quedaron casi empatados.</p>`],
    ['Unir ocho modelos', 'E32 le pregunta a ocho modelos y una regresión logística final decide cuánto creerle a cada uno. Toca uno para conocerlo.', () => `<div class="red"><div class="bases">${BASES.map(([n, id, w], i) => `<button data-b="${i}" aria-pressed="${!i}" style="--w:${Math.max(.03, Math.abs(w))};--i:${i}"><b>${n}</b><span>${id}</span><i></i></button>`).join('')}</div><div class="fin"><b>Regresión logística final</b><span>Un solo score de 0 a 1</span></div></div><p class="nota-p" data-info></p>`],
    ['Elegir desde dónde avisar', 'Revisar una alerta cuesta unos 25 pesos. Un fraude que se escapa cuesta unos 2,700. Por eso conviene avisar de más, desde un score de 0.020.', () => `<div class="cupo" role="group" aria-label="Alertas por día"><button data-u="0" aria-pressed="true">71 alertas al día</button><button data-u="1" aria-pressed="false">22 alertas al día</button></div><div data-um></div>`],
    ['Hacer el examen final', 'Una sola prueba con noviembre y diciembre: 16,707 transacciones que ninguno había visto.', () => `<div class="exam">${puntos(352, i => i < 283 ? i + 1 : 0, '#1d7a57', 11)}<div class="cifras">${cifra('283 de 352', 'fraudes encontrados')}${cifra('6.5%', 'de las alertas eran fraude')}</div><div class="pesos"><div><span>Sin modelo</span><i style="--w:1"></i><b class="num">$1.08 millones</b></div><div><span>Con E32</span><i style="--w:.203"></i><b class="num">$219 mil</b></div></div></div><p class="nota-p">Costo de los dos meses, con datos sintéticos y costos supuestos. Una persona revisa cada alerta.</p>`],
    ['Conectarlo a la página', 'La API ya está programada: recibe 35 datos de una compra y responde con el score de E32 y si hay que avisar. Falta publicarla para que la demo la use.', () => `<ol class="falta">${[['ok', 'Programar la API'], ['ok', 'Pruebas automáticas del repo de modelos'], ['', 'Publicar el archivo del modelo'], ['', 'Subir la API a internet'], ['', 'Usarla en la demo']].map(([k, t], i) => `<li class="${k}" style="--i:${i}">${k ? ico('ok') : '<i></i>'}${t}<span>${k ? 'Hecho' : 'Pendiente'}</span></li>`).join('')}</ol>`],
  ] },
  credito: { quien: 'tally', nombre: 'Modelo de crédito', sub: 'Ocho modelos a prueba', est: 'En experimentación', pasos: [
    ['Juntar los datos', 'Usamos 148,670 solicitudes de préstamo. Casi una de cada cuatro terminó en impago.', () => `${puntos(1000, reparte(246, 1000), '#d18a1f', 20)}<div class="cifras">${cifra('148,670', 'solicitudes')}${cifra('24.6%', 'acabaron en impago')}</div><p class="nota-p">Cada cuadro son unas 149 solicitudes.</p>`],
    ['Quitar las trampas', 'Cuando faltaba la tasa de interés, el préstamo siempre había acabado en impago. Ese hueco delataba la respuesta, así que la columna salió.', () => `<ul class="col">${fichas(['Monto', 'Plazo', 'Ingreso', 'Puntaje de crédito', 'Límite del préstamo', 'Tipo de préstamo', 'Para qué es', 'Línea abierta', 'Uso de la vivienda', 'Unidades'], 'ok')}${fichas(['Tasa de interés', 'Diferencial de tasa', 'Cargos iniciales'], 'no')}</ul><p class="nota-p">Quedaron 10 variables que sí se conocen antes de prestar.</p>`],
    ['Separar una prueba', 'Una quinta parte de las solicitudes está guardada. Nadie la ha usado todavía.', () => partes([[6, 'a', '60%', 'Aprende'], [2, 'b', '20%', 'Se compara'], [2, 'c', '20%', 'Guardado', 1]]) + '<p class="nota-p">Las tres partes conservan la misma proporción de impagos.</p>'],
    ['Comparar ocho modelos', 'LightGBM y CatBoost van al frente. AP mide qué tan arriba de la lista quedan los préstamos que sí fallan.', () => `<div class="barras">${CRED.map(([id, n, a], i) => `<div style="--i:${i}"><span>${id} ${n}</span><i style="--w:${a / .5}" class="${i < 2 ? 'g' : ''}"></i><b class="num">${a.toFixed(3)}</b></div>`).join('')}</div><p class="nota-p">Resultados de validación. Al revisar las 2,973 solicitudes con más riesgo, LightGBM encontró 1,673 impagos. Ordenar al azar daría un AP de 0.246.</p>`],
    ['Lo que falta', 'Este modelo no está terminado. Por eso los montos de Tally en la demo son de ejemplo.', () => `<ol class="falta">${[['ok', 'Comparar ocho candidatos'], ['', 'Elegir el modelo final'], ['', 'Abrir la prueba guardada una sola vez'], ['', 'Fijar cuánto se pierde en un impago'], ['', 'Calcular el monto seguro']].map(([k, t], i) => `<li class="${k}" style="--i:${i}">${k ? ico('ok') : '<i></i>'}${t}<span>${k ? 'Hecho' : 'Pendiente'}</span></li>`).join('')}</ol>`],
  ] },
};
const TARJETA = (k, m) => `<button class="mdl ${k}" data-m="${k}"><span class="est-m">${m.est}</span><b>${m.nombre}</b><span>${m.sub}</span><em>Ver cómo se hizo ${ico('ir')}</em></button>`;

export const maletin = () => `<section class="mal" aria-label="Los modelos de TallyGuard"><div class="mal-f"><img src="clips/maletin-fin.webp" width="1920" height="1080" alt="Guard y Tally detrás de una mesa de mármol con un maletín abierto entre los dos"></div>
  <header class="mal-h"><h1>Lo que llevan en el maletín</h1><p>Toca un modelo y mira cómo lo construimos, paso a paso.</p></header>
  <div class="mdls">${Object.entries(MODELOS).map(([k, m]) => TARJETA(k, m)).join('')}</div>
  <button class="btn otra" hidden>Repetir la entrada</button><a class="btn baja" href="#modelos" data-baja>Ver los resultados</a>
  <div class="proc" hidden></div></section>`;

export function abreMaletin(v) {
  const s = $('.mal', v), f = $('.mal-f', s), P = $('.proc', s), otra = $('.otra', s); let paso = 0, cual = '', reloj = 0, auto = false, foco;
  /* ---- entrada: el video corre una vez y al final salen los modelos ---- */
  const REPITE = 104 / 24, SALEN = 3.85; let m = null, visible = true;   // segundos: donde empieza el saludo que se repite y cuando salen los modelos
  const sale = () => { s.classList.add('listo'); otra.hidden = quieto.matches; };
  const ritmo = () => { if (m) visible && !document.hidden && !s.classList.contains('dentro') ? m.play().catch(() => {}) : m.pause(); };
  function entra() {
    s.classList.remove('listo'); m?.remove(); m = null; if (quieto.matches) return sale();
    const chico = matchMedia('(max-width:820px)').matches, el = m = document.createElement('video'), falla = () => { if (m === el) m = null; el.remove(); sale(); };
    Object.assign(el, { muted: true, playsInline: true, preload: 'auto', poster: 'clips/maletin-ini.webp' });
    for (const [a, t] of chico ? [['-m.mp4', 'video/mp4']] : [['.webm', 'video/webm'], ['.mp4', 'video/mp4']]) { const o = document.createElement('source'); o.src = `clips/maletin${a}`; o.type = t; el.append(o); o.onerror = a.endsWith('mp4') ? falla : null; }
    el.ontimeupdate = () => { if (el.currentTime > SALEN) sale(); }; el.onended = () => { el.currentTime = REPITE; ritmo(); }; f.append(el); ritmo();
  }
  const ve = new IntersectionObserver(([e]) => { if (!s.isConnected) return ve.disconnect(); visible = e.isIntersecting; ritmo(); }, { threshold: .15 }); ve.observe(s);
  const oculta = () => { if (!s.isConnected) return document.removeEventListener('visibilitychange', oculta); ritmo(); }; document.addEventListener('visibilitychange', oculta);
  otra.onclick = entra; $('[data-baja]', s).onclick = e => { e.preventDefault(); s.nextElementSibling.scrollIntoView({ behavior: quieto.matches ? 'auto' : 'smooth' }); };
  /* ---- pasos de un modelo ---- */
  const para = () => { clearTimeout(reloj); auto = false; P.classList.remove('auto'); const b = $('[data-auto]', P); if (b) b.textContent = 'Reproducir'; };
  const sigue = () => { clearTimeout(reloj); if (auto) reloj = setTimeout(() => { if (!P.isConnected) return; const N = MODELOS[cual].pasos.length; if (paso < N - 1) { pinta(paso + 1); sigue(); } else para(); }, 7500); };
  const umbral = i => { const [n, t] = [[283, 'Avisa desde 0.020. Es lo que menos cuesta en total.'], [179, 'Avisa desde 0.0597. Sirve si el equipo solo puede ver unas 22 al día, pero se escapan 104 fraudes más.']][i]; $('[data-um]', P).innerHTML = `${puntos(352, k => k < n ? k + 1 : 0, '#1d7a57', 11)}<div class="cifras">${cifra(`${n} de 352`, 'fraudes encontrados')}</div><p class="nota-p">${t}</p>`; $$('[data-u]', P).forEach((b, k) => b.setAttribute('aria-pressed', k === i)); };
  const base = i => { const [n, , w, t] = BASES[i]; $('[data-info]', P).innerHTML = `<b>${n}, peso ${w.toFixed(3)}.</b> ${t}`; $$('[data-b]', P).forEach((b, k) => b.setAttribute('aria-pressed', k === i)); };
  function pinta(i) {
    const m = MODELOS[cual], [t, d, g] = m.pasos[i]; paso = i; $$('.guia button', P).forEach((b, k) => { b.setAttribute('aria-current', k === i ? 'step' : 'false'); b.classList.toggle('ya', k < i); }); P.style.setProperty('--av', i / (m.pasos.length - 1));
    const c = $('.hoja-p', P); c.innerHTML = `<div class="dice">${cara(m.quien, 56)}<div><h3>${i + 1}. ${t}</h3><p>${d}</p></div></div><div class="viz">${g()}</div>`; c.scrollTop = 0;
    if ($('[data-info]', c)) base(0); if ($('[data-um]', c)) umbral(0); $('[data-atras]', P).disabled = !i; $('[data-sig]', P).textContent = i < m.pasos.length - 1 ? 'Siguiente' : 'Terminar'; const g0 = $('.guia', P), b0 = $(`.guia li:nth-child(${i + 1})`, P); g0.scrollTo({ left: b0.offsetLeft - 20, behavior: quieto.matches ? 'auto' : 'smooth' });
  }
  function abre(k, b) {
    cual = k; foco = b; const m = MODELOS[k]; P.innerHTML = `<div class="proc-c" role="dialog" aria-label="${m.nombre}, cómo se hizo"><header><div><h2 tabindex="-1">${m.nombre}</h2><p>${m.sub}</p></div><span class="est-m">${m.est}</span><button class="btn" data-fuera>Cerrar</button></header><ol class="guia">${m.pasos.map(([t], i) => `<li><button data-p="${i}"><i>${i + 1}</i>${t}</button></li>`).join('')}</ol><div class="hoja-p" aria-live="polite"></div><footer><button class="btn" data-auto></button><span></span><button class="btn" data-atras>Atrás</button><button class="btn pri" data-sig>Siguiente</button></footer></div>`;
    P.hidden = false; P.classList.toggle('de-credito', k === 'credito'); s.classList.add('dentro'); ritmo(); $$('.mdls,header.mal-h,.otra,.baja', s).forEach(x => x.inert = true); pinta(0); auto = !quieto.matches; P.classList.toggle('auto', auto); $('[data-auto]', P).textContent = auto ? 'Pausar' : 'Reproducir'; sigue(); $('h2', P).focus({ preventScroll: true });
  }
  const cierra = () => { para(); P.hidden = true; P.innerHTML = ''; s.classList.remove('dentro'); ritmo(); $$('[inert]', s).forEach(x => x.inert = false); foco?.focus({ preventScroll: true }); };
  s.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const D = b.dataset; if (D.m) { s.scrollIntoView({ block: 'start' }); return abre(D.m, b); } if ('fuera' in D) return cierra();
    if ('auto' in D) { if (auto) return para(); auto = true; P.classList.add('auto'); b.textContent = 'Pausar'; if (paso === MODELOS[cual].pasos.length - 1) pinta(0); return sigue(); }
    if (D.p || 'sig' in D || 'atras' in D || D.b || D.u) para(); if (D.p) pinta(+D.p); else if ('sig' in D) paso < MODELOS[cual].pasos.length - 1 ? pinta(paso + 1) : cierra(); else if ('atras' in D) pinta(paso - 1); else if (D.b) base(+D.b); else if (D.u) umbral(+D.u); });
  s.addEventListener('keydown', e => { if (P.hidden) return; if (e.key === 'Escape') cierra(); else if (e.key === 'ArrowRight' && paso < MODELOS[cual].pasos.length - 1) { para(); pinta(paso + 1); } else if (e.key === 'ArrowLeft' && paso) { para(); pinta(paso - 1); } });
  entra();
}

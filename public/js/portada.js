import { $, $$, esc, ico, logo, cita } from './ui.js';
import { ALERTAS, SOLICITUDES, CREDITO, UMBRAL, evaluar, mxn } from './datos.js';
import { cuerpo, anima } from './cuerpo.js';
import { quieto, mueve } from './mov.js';

const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), tramo = (p, a, b) => lim((p - a) / (b - a));
const A = ALERTAS[0], S = SOLICITUDES[0], OFERTA = evaluar(S, S.monto).seguro;
const SOL = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2M12 19.2v2M2.800 12h2M19.200 12h2M5.500 5.500l1.400 1.400M17.100 17.100l1.400 1.400M5.500 18.500l1.400-1.400M17.100 6.900l1.400-1.400"/></svg>', LUNA = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.200A8.300 8.300 0 0 1 9.800 4a8.300 8.300 0 1 0 10.200 10.200z"/></svg>';
const PAUSA = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 5.500v13M15.500 5.500v13"/></svg>', SIGUE = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.200v13.600L18.800 12z"/></svg>';
// Pisos del recorrido: [botón, nombre en el corte, altura en metros]. El orden es el de las estaciones de edificio.js.
const PISOS = [['Calle'], ['Edificio'], ['PB', 'Recepción', 3.6], ['4', 'Fraude', 25.6], ['5', 'Reglamento', 30.8], ['6', 'Decisión', 36], ['9', 'Crédito', 51.6], ['Salida']];
const linea = (t, i) => `<span class="lin" style="--i:${i}">${t}</span>`;
const PASOS = () => [
  ['', `<h1>Un agente para fraude y&nbsp;crédito que cita sus reglas</h1><p>TallyGuard consulta los modelos y el reglamento antes de responder. Cada cifra se puede revisar.</p><p class="acc"><a class="btn pri" href="#turno">Ver la demo ${ico('ir')}</a><a class="btn" href="#agente">Preguntarle al agente</a></p>`],
  ['', '<h2>Cada piso hace una parte del trabajo</h2><p>Toca un piso para ir directo, o sigue bajando para acompañar una compra.</p>'],
  ['guard-espera', '<h2>Guard revisa compras. Tally calcula préstamos.</h2><p>Los dos trabajan con el mismo reglamento y ninguno decide solo.</p>'],
  ['guard-modelo', `<h2>Guard revisa una compra de ${mxn(A.monto)}</h2><p>El cliente gasta ${mxn(A.prom)} en promedio y la tienda está a ${esc(A.fac[1].v)} de su casa.</p><div class="llama">${linea('Guard llama al modelo', 0)}${linea('<code>evaluar_riesgo_fraude()</code>', 1)}${linea(`<b class="num">${A.score.toFixed(3)}</b> score de fraude`, 2)}</div><div class="regla-s" style="--s:${A.score * 100}%;--u:${UMBRAL.bloqueo * 100}%"><i></i><em>Bloqueo desde ${UMBRAL.bloqueo.toFixed(2)}</em></div>`],
  ['guard-leer', `<h2>Busca la regla antes de responder</h2><p>El score pasa el límite de ejemplo. Guard abre el reglamento y anota qué reglas aplican.</p><div class="llama">${linea('Guard consulta el reglamento', 0)}${linea('<code>consultar_politica_bancaria()</code>', 1)}${linea(['F-1', 'F-3', 'F-4'].map(cita).join(''), 2)}</div>`],
  ['guard-escribir', `<h2>La compra se detiene y decide una persona</h2><p>El bloqueo es temporal. Solo un analista puede volverlo definitivo.</p><p class="acc"><a class="btn pri" href="#fraude" data-abre="${A.id}">Abrir este caso ${ico('ir')}</a></p>`],
  ['tally-calcular', `<h2>Tally busca el monto que sí se puede prestar</h2><p>Piden ${mxn(S.monto)} y no cumple. Tally baja de ${mxn(CREDITO.paso)} en ${mxn(CREDITO.paso)} hasta que el reglamento lo permite.</p><div class="llama">${linea('Tally prueba montos', 0)}${linea('<code>simular_contraoferta_credito()</code>', 1)}${linea(`<b class="num">${mxn(OFERTA)}</b> sí cumple`, 2)}</div><p class="acc"><a class="btn pri" href="#credito" data-abre="${S.id}">Abrir esta solicitud ${ico('ir')}</a></p>`],
  ['', `<h2>Ahora úsalo tú</h2><p>La demo trae casos de ejemplo de fraude y de crédito.</p><p class="acc"><a class="btn pri" href="#turno">Entrar a la demo ${ico('ir')}</a><a class="btn" href="#modelos">Ver los modelos</a></p>`],
];

export function inicio(v) {
  const N = PISOS.length - 1, reloj = new Date();
  v.innerHTML = `<header class="port-nav"><a class="marca" href="#inicio">${logo()}</a><nav aria-label="Principal"><a href="#fraude">Fraude</a><a href="#credito">Crédito</a><a href="#agente">Agente</a><a href="#reglamento">Reglamento</a><a href="#modelos">Modelos</a><details class="menu"><summary class="btn">Menú</summary><div><a href="#fraude">Fraude</a><a href="#credito">Crédito</a><a href="#agente">Agente</a><a href="#reglamento">Reglamento</a><a href="#modelos">Modelos</a></div></details><a class="btn" href="#acceso">Entrar</a></nav></header>
  <section class="tour" aria-label="Recorrido por el edificio de TallyGuard"><div class="fijo"><div class="abre" role="progressbar" aria-label="Abriendo el edificio" aria-valuemin="0" aria-valuemax="100"><div>${logo()}<i><b></b></i><p>Abriendo el edificio</p></div></div><canvas class="obra" role="img" aria-label="Edificio de TallyGuard sobre Paseo de la Reforma, en la Ciudad de México, con el Ángel de la Independencia y los volcanes al fondo"></canvas>
      <div class="textos">${PASOS().map(([k, h], i) => `<article data-i="${i}">${k ? `<img class="foto" src="clips/${k}.webp" width="720" height="720" alt="" loading="lazy">` : ''}${h}</article>`).join('')}</div>
      <div class="rotulos">${PISOS.map(([b, t, y], i) => t ? `<button data-ir="${i}" data-y="${y}"><b>${b}</b>${t}</button>` : '').join('')}</div>
      <div class="mandos"><div class="elev" role="group" aria-label="Ir a un piso">${PISOS.map(([b, t], i) => `<button data-ir="${i}" aria-label="${t ? (b === 'PB' ? 'Planta baja' : 'Piso ' + b) + ', ' + t : b}">${b}</button>`).join('')}</div><button class="hora"></button><button class="mueve"></button><a class="salta" href="#producto-p">Saltar<span> recorrido</span></a></div>
      <p class="aviso-m" hidden>Tu equipo tiene apagadas las animaciones. <button>Encenderlas aquí</button></p></div></section>${cuerpo()}`;

  /* ---- recorrido: el scroll lleva la cámara de una estación a otra ---- */
  const tour = $('.tour', v), lona = $('.obra', v), arts = $$('.textos article', v), rot = $$('.rotulos button', v), elev = $$('.elev button', v), nav = $('.port-nav', v), niveles = $$('.nivel', v), bH = $('.hora', v), bM = $('.mueve', v), avisoM = $('.aviso-m', v);
  let obra, abajo = 1e4, ultimo = 0, cual = -1, piso = -1, manual = null, noche = false, fuera = false; const afin = new AbortController(), o = { signal: afin.signal };
  const deReloj = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; }, esNoche = h => h < 6 || h > 18.6;
  const pintaHora = () => { const h = manual ?? deReloj(); noche = esNoche(h); if (!tour.classList.contains('sin3d')) tour.classList.toggle('osc', noche); tour.dataset.cielo = noche ? 'noche' : h < 7.4 || h > 17.1 ? 'tarde' : 'dia'; bH.innerHTML = (noche ? SOL : LUNA) + `<span>${noche ? 'Ver de día' : 'Ver de noche'}</span>`; obra?.hora(h); pintaMenu(ultimo); };
  // Cada estación descansa un tramo del scroll para que dé tiempo de leer.
  // El menú no lleva fondo en el recorrido: letras claras sobre el cielo de noche, oscuras de día y dentro de los cuartos.
  // Debajo del recorrido toma el color del muro que tiene detrás.
  const pintaMenu = s => { const a = abajo < 46 && niveles.findLast(x => x.getBoundingClientRect().top < 46); if (a) { nav.style.setProperty('--velo', a.dataset.muro); nav.classList.add('velo'); nav.classList.toggle('osc', 'osc' in a.dataset); return; } nav.style.removeProperty('--velo'); const n = noche && !tour.classList.contains('sin3d'); nav.classList.toggle('osc', n && (s < 1.72 || s > 6.45)); nav.classList.toggle('velo', s > 1.1 && s < 6.9 && Math.min(Math.abs(s - Math.round(s)), 1) > .04); };
  const paso = () => { const r = tour.getBoundingClientRect(), x = lim(-r.top / Math.max(1, r.height - innerHeight)) * N, i = Math.min(N - 1, Math.floor(x)); return i + tramo(x - i, .24, .78); };
  const enciende = (i, p = i) => { if (p !== piso) { piso = p; elev.forEach((b, n) => b.setAttribute('aria-current', n === p)); } if (i === cual) return; cual = i; arts.forEach((a, n) => { a.classList.toggle('on', n === i); a.inert = n !== i; }); };
  function mide() {
    if (!v.isConnected) return tira(); const r = tour.getBoundingClientRect(); abajo = r.bottom; let s = paso(); if (quieto.matches) s = Math.round(s);
    fuera = r.bottom < 80; nav.classList.toggle('solida', r.bottom >= 46 && tour.classList.contains('sin3d') && scrollY > 20); if (!obra) ultimo = s; if (!obra || r.bottom < 90) pintaMenu(ultimo); obra?.ve(s); obra?.corre(!document.hidden && r.bottom > 0); if (!obra) enciende(Math.round(s));
  }
  function alCuadro(s, proyecta) {
    ultimo = s; pintaMenu(s);
    const i = Math.round(s), cerca = i > 1 && i < N ? .06 : .3;   // dentro del edificio el texto espera a que la cámara llegue al cuarto
    enciende(Math.abs(s - i) < cerca ? i : -1, i); const ver = s > .72 && s < 1.32; tour.classList.toggle('corte', ver);
    if (ver) for (const b of rot) { const [x, y] = proyecta(-10.4, +b.dataset.y, 7); b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-100%,-50%)`; }
  }
  const ir = i => { const r = tour.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + (r.height - innerHeight) * i / N, behavior: quieto.matches ? 'auto' : 'smooth' }); };
  tour.addEventListener('click', e => { const b = e.target.closest('[data-ir]'); if (b) ir(+b.dataset.ir); });
  $('.salta', v).onclick = e => { e.preventDefault(); $('#producto-p', v).scrollIntoView({ behavior: 'auto' }); $('#producto-p', v).focus({ preventScroll: true }); };
  bH.onclick = () => { manual = noche ? 12 : 21; pintaHora(); };
  const menu = $('.menu', v); document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; }, o); menu.onkeydown = e => { if (e.key === 'Escape') { menu.open = false; $('summary', menu).focus(); } };
  const pintaMov = () => { const q = quieto.matches; bM.innerHTML = q ? SIGUE : PAUSA; bM.setAttribute('aria-label', q ? 'Encender animaciones' : 'Detener animaciones'); bM.title = bM.getAttribute('aria-label'); avisoM.hidden = !(q && !quieto.elegido); obra?.quieto(q); };
  bM.onclick = () => mueve(quieto.matches); $('button', avisoM).onclick = () => mueve(true);
  const alMov = () => { pintaMov(); mide(); };
  const alTam = () => { obra?.tam(); mide(); }, alRaton = e => { if (e.pointerType === 'mouse') obra?.raton((e.clientX / innerWidth - .5) * 2, (e.clientY / innerHeight - .5) * 2); };
  const cada = setInterval(() => { if (manual === null) pintaHora(); }, 60000);
  function tira() { clearInterval(cada); afin.abort(); obra?.tira(); obra = null; }
  addEventListener('scroll', mide, { passive: true, ...o }); addEventListener('resize', alTam, o); addEventListener('mov', alMov, o); addEventListener('hashchange', () => setTimeout(() => { if (!v.isConnected) tira(); }, 900), o); document.addEventListener('visibilitychange', mide, o); tour.addEventListener('pointermove', alRaton, { passive: true });
  // Pantalla de carga: el avance es real. Se quita cuando todo el edificio está listo, para que nada se cargue a medio recorrido. Solo si la red falla o es muy lenta, a los 30 s se quita sola.
  const abre = $('.abre', v), cierra = () => { if (!abre.isConnected || abre.classList.contains('fin')) return; clearTimeout(t2); abre.classList.add('fin'); tour.classList.remove('cargando'); setTimeout(() => abre.remove(), 700); };
  const avance = p => { abre.style.setProperty('--p', p); abre.setAttribute('aria-valuenow', Math.round(p * 100)); }, t2 = setTimeout(cierra, 30000);
  tour.classList.add('cargando'); o.signal.addEventListener('abort', () => clearTimeout(t2)); if (tour.getBoundingClientRect().bottom < 0) cierra();
  // Mayús + F: medidor de cuadros por segundo, para revisar el rendimiento en cualquier equipo
  addEventListener('keydown', e => { if (e.key !== 'F' || !e.shiftKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const ya = $('.fps'); if (ya) return ya.remove(); const d = document.createElement('output'); d.className = 'fps'; document.body.append(d); let n = 0, t0 = performance.now(); const f = t => { if (!d.isConnected) return; n++; if (t - t0 > 500) { d.textContent = `${Math.round(n * 1000 / (t - t0))} cuadros/s · nitidez ${obra?.datos().dpr ?? '-'}`; n = 0; t0 = t; } requestAnimationFrame(f); }; requestAnimationFrame(f); }, o);
  const sin3d = () => { cierra(); obra = null; tour.classList.add('sin3d'); tour.classList.remove('osc'); nav.classList.remove('osc'); arts.forEach(a => { a.inert = false; a.classList.add('on'); }); };
  pintaHora(); pintaMov(); mide();
  // La escena se pide después del texto: la portada se lee aunque el 3D tarde.
  (async () => { try { const m = await import('./edificio.js'); await document.fonts?.load('700 20px "Mona Sans"'); if (!v.isConnected) return; obra = m.crear(lona, { hora: manual ?? deReloj(), alCuadro, alMalo: sin3d, alAvance: avance }); obra.quieto(quieto.matches); const lista = obra.lista; await Promise.race([lista, new Promise(si => setTimeout(si, 30000))]); if (!v.isConnected) return; obra.salta(quieto.matches ? Math.round(paso()) : paso()); mide(); requestAnimationFrame(() => requestAnimationFrame(() => { tour.classList.add('lista'); cierra(); })); window.__obra = obra; } catch (e) { console.info('Sin 3D:', e.message); sin3d(); } })();

  anima(v, o);
}

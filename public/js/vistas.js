import { maletin, abreMaletin } from './maletin.js';
import { $, $$, esc, ico, logo, est, cita, cara, mascota, md, aviso, grafica, anillo, escena } from './ui.js';
import { REGLAS, PARAMETROS, EXPERIMENTOS } from './reales.js';
import { SOLICITUDES, CREDITO, UMBRAL, PRUEBA, zona, evaluar, pd, mxn, pct } from './datos.js';
import { bandeja, alertas, suma, lista as hayLista, fechaLarga, porHora, usar, cargar, reintentar, explicar, yaExplicada } from './alertas.js';

// Decisiones tomadas en esta visita: id -> texto
export const hecho = { fraude: {}, credito: {} };
const pendientesF = () => alertas().filter(a => !hecho.fraude[a.id]);
const pendientesC = () => SOLICITUDES.filter(s => !hecho.credito[s.id]);

export { inicio } from './portada.js';

/* ---------- acceso ---------- */
export function acceso(v) {
  v.innerHTML = `<div class="acceso"><section><a class="marca" href="#inicio">${logo()}</a><h1 style="margin-top:48px;font-size:36px">Entra a tu turno</h1><p class="sec" style="margin-top:10px;max-width:44ch">En este prototipo no hay cuentas. El botón abre la demo con datos de ejemplo.</p>
  <form><label class="campo-t">Correo<input type="email" id="correo" value="analista@tallyguard.example" readonly></label><label class="campo-t">Puesto<select id="puesto"><option>Analista de riesgo</option><option>Supervisión</option></select></label><button class="btn pri">Entrar a la demo ${ico('ir')}</button></form></section>
  <img class="par" src="clips/duo.webp" width="2240" height="1260" alt="Guard y Tally en la oficina de TallyGuard"></div>`;
  $('form', v).onsubmit = e => { e.preventDefault(); location.hash = 'turno'; };
}

/* ---------- turno ---------- */
export function turno(v) {
  const lee = hayLista(), falla = !lee && bandeja.estado === 'falla', F = pendientesF(), C = pendientesC(), horas = porHora(), max = Math.max(1, ...horas.map(x => x[1]));
  if (!lee && !falla) cargar().then(() => { if (v.isConnected && location.hash === '#turno') turno(v); });
  const deFraude = lee ? `<b class="num">${F.length}</b>${F.length === 1 ? 'alerta' : 'alertas'} de fraude` : falla ? 'El modelo de fraude no responde' : 'Leyendo las alertas';
  const cola = [...F.map(a => ({ h: `#fraude`, id: a.id, s: a.score, q: 'guard', t: `${a.comercio}, ${a.dinero}`, d: `Score ${a.score.toFixed(3)}, ${a.hora}`, e: zona(a.score), p: { bloquear: 3e6, revisar: 1e6 }[zona(a.score)] + a.score * 1e5 })),
    ...C.map(s => { const r = evaluar(s); return { h: '#credito', id: s.id, q: 'tally', t: `Solicitud ${s.id}, ${mxn(s.monto)}`, d: s.destino, e: r.r, p: (r.r === 'humana' ? 2e6 : 0) + s.monto }; })].sort((a, b) => b.p - a.p).slice(0, 7);
  v.innerHTML = `<div class="app"><div class="cab"><div><h1>${F.length + C.length ? `${F.length + C.length} casos esperan tu decisión` : 'No queda nada por decidir'}</h1><p>${bandeja.modo === 'real' && lee ? `Operaciones del ${fechaLarga()}` : 'Martes 22 de diciembre, turno de la mañana'}</p></div></div>
  <div class="turno"><div><div class="duo"><a href="#fraude" class="cuarto">${escena('guard', falla ? 'falla' : 'modelo')}<strong>${deFraude}</strong><span class="ir">Abrir bandeja ${ico('ir')}</span></a><a href="#credito" class="cuarto">${escena('tally', 'modelo')}<strong><b class="num">${C.length}</b>${C.length === 1 ? 'solicitud' : 'solicitudes'} de crédito</strong><span class="ir">Abrir solicitudes ${ico('ir')}</span></a></div>
    <h2>Empieza por aquí</h2><p class="sec" style="margin:4px 0 14px">Primero los bloqueos y lo que solo puede decidir una persona.</p><div class="lista-t">${cola.map(c => `<a class="fila" href="${c.h}" data-abre="${c.id}"><span class="s-${c.e}">${anillo(c.s ?? c.id, 44)}</span><span><b>${esc(c.t)}</b><span class="sec num">${esc(c.d)}</span></span>${est(c.e)}</a>`).join('') || '<p class="vacio"><b>Turno al día</b>Las alertas nuevas aparecerán aquí.</p>'}</div></div>
  <div class="lado">${lee ? `<section><h2>Alertas por hora</h2><div class="horas" role="img" aria-label="${horas.map(x => `desde las ${x[0]}:00: ${x[1]}`).join(', ')}">${horas.map(([h, n]) => `<div><b class="num">${n}</b><i style="height:${n / max * 100}px"></i><span class="sec">${h}:00</span></div>`).join('')}</div></section>` : ''}
    <section><h2>Capacidad del día</h2><dl class="kv"><dt>Alertas esperadas</dt><dd>71</dd><dt>Revisiones por analista</dt><dd>56</dd><dt>Analistas necesarios</dt><dd>1.3</dd></dl><p class="chico sec" style="margin-top:12px">Con el umbral 0.020 y 8.5 minutos por alerta, según la revisión de umbrales del equipo.</p></section>
    <section><h2>Servicios</h2><dl class="kv"><dt>Modelo de fraude E32</dt><dd>${falla ? 'Sin respuesta' : bandeja.dia ? 'En línea' : bandeja.modo === 'ejemplo' ? 'Con ejemplos' : 'Conectando'}</dd><dt>Modelo de crédito</dt><dd>En desarrollo</dd><dt>Reglamento</dt><dd>Versión 0</dd></dl></section></div></div></div>`;
}

/* ---------- fraude ---------- */
const pos = s => (Math.log10(Math.min(1, Math.max(.002, s))) + 2.7) / 2.7 * 100;
export function escala(s) {
  const a = pos(UMBRAL.revision), b = pos(UMBRAL.bloqueo), x = pos(s);
  return `<div class="escala" role="img" aria-label="Score ${s.toFixed(3)}. Se revisa desde ${UMBRAL.revision.toFixed(3)} y se bloquea desde ${UMBRAL.bloqueo.toFixed(3)}."><div class="z" style="left:0;width:${a}%">Aprobar</div><div class="z" style="left:${a}%;width:${b - a}%">Revisar</div><div class="z" style="left:${b}%;width:${100 - b}%">Bloquear</div><span class="u num" style="left:${a}%">${UMBRAL.revision.toFixed(3)}</span><span class="u num" style="left:${b}%">${UMBRAL.bloqueo.toFixed(3)}</span><span class="s num" style="left:${Math.min(93, Math.max(7, x))}%">${s.toFixed(3)}</span></div>`;
}
const veces = e => `${e < 0 ? '÷' : '×'}${Math.exp(Math.abs(e)).toFixed(1)}`;
export const factores = (l, mide) => { const m = Math.max(...l.map(x => Math.abs(x.e)), 1.4); return `<div class="fac">${l.map(x => `<div>${esc(x.n)}<br><span class="sec num">${esc(x.v)}${mide ? `, <b>${veces(x.e)}</b>` : ''}</span></div><div class="b" role="img" aria-label="${x.e > 0 ? 'Sube' : 'Baja'} el score"><i class="${x.e < 0 ? 'n' : ''}" style="width:${x.e < 0 ? Math.abs(x.e) / m * 58 : x.e / m * 68}%"></i></div>`).join('')}</div>`; };
const F = { sel: null, tab: 'todas', q: '', abierto: false };
// Los folios T-00000 son del guion de ejemplo; los TXN-00000000 son del dataset.
export const verAlerta = id => { usar(id.startsWith('TXN-') ? 'real' : 'ejemplo'); F.sel = id; F.tab = 'todas'; F.q = ''; F.abierto = true; };
const minus = t => t[0].toLowerCase() + t.slice(1);
export function fraude(v) {
  if (!hayLista()) {
    const falla = bandeja.estado === 'falla';
    v.innerHTML = `<div class="app"><div class="cab"><div><h1>Fraude</h1></div></div><div class="firma cuarto" aria-live="polite">${escena('guard', falla ? 'falla' : 'modelo')}<div><h3>Guard</h3><p>${falla ? 'El modelo de fraude no respondió, así que no tengo alertas que mostrarte. No voy a inventar un score.' : 'Estoy pasando las compras del día por el modelo de fraude.'}</p>${falla ? `<div class="cits">${cita('A-4')}</div><div class="acc" style="margin-top:16px"><button class="btn pri" data-otra>Intentar de nuevo</button><button class="btn" data-ejemplo>Ver casos de ejemplo</button></div>` : ''}</div></div></div>`;
    v.onclick = e => { if (e.target.closest('[data-ejemplo]')) { usar('ejemplo'); fraude(v); } else if (e.target.closest('[data-otra]')) { reintentar(); fraude(v); } };
    if (!falla) cargar().then(() => { if (v.isConnected && location.hash === '#fraude') fraude(v); });
    return;
  }
  const real = bandeja.modo === 'real';
  v.innerHTML = `<div class="app"><div class="cab"><div><h1>Fraude</h1><p id="f-res"></p></div><div class="acc"><a class="btn" href="#simular">Simular una compra</a><a class="btn pri" href="#vivo">Compras en vivo</a></div></div><div class="md"><div class="izq"><div class="herr"><input type="search" id="f-q" placeholder="Comercio, cliente o folio" aria-label="Buscar alertas"><div class="tabs" role="group" aria-label="Filtrar">${[['todas', 'Por decidir'], ['bloquear', 'Bloqueadas'], ['hechas', 'Resueltas']].map(([k, t]) => `<button data-tab="${k}">${t}</button>`).join('')}</div></div><ul class="bandeja" id="f-l"></ul><p class="chico sec" style="margin-top:10px">Teclas J y K para moverte por la lista.</p>${real ? `<p class="chico sec" style="margin-top:10px">Son las compras del ${fechaLarga()} en un dataset sintético, en dólares. El modelo final también aprendió de ese día: esta bandeja muestra cómo trabaja, no mide qué tan bien acierta.</p>` : '<button class="btn" data-real style="margin-top:14px">Ver las alertas del modelo</button>'}</div><section class="der-p" id="f-d"></section></div></div>`;
  const visibles = () => alertas().filter(a => (F.tab === 'hechas' ? hecho.fraude[a.id] : !hecho.fraude[a.id]) && (F.tab !== 'bloquear' || zona(a.score) === 'bloquear') && (a.comercio + a.lugar + a.cliente + a.id).toLowerCase().includes(F.q.toLowerCase())).sort((a, b) => b.score - a.score);
  const lista = () => {
    const L = visibles(); if (!L.some(a => a.id === F.sel)) F.sel = L[0]?.id;
    const n = pendientesF(), caja = $('#f-l'), alto = caja.scrollTop; $('#f-res').textContent = `${real ? `${bandeja.dia.compras_revisadas} compras revisadas, ${alertas().length} alertas. ` : ''}${n.length ? `${n.length} por decidir. Suman ${suma(n)}.` : 'Todas las alertas tienen decisión.'}`;
    $$('[data-tab]', v).forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === F.tab));
    caja.innerHTML = L.map(a => `<li><button data-id="${a.id}" aria-current="${a.id === F.sel}"><i class="s-${zona(a.score)}">${anillo(a.score, 42)}</i><b>${esc(a.comercio)}</b><span class="m num">${a.dinero}</span><span class="d num">${a.hora}, ${esc(a.lugar)}</span><span class="d num">${hecho.fraude[a.id] || 'Score ' + a.score.toFixed(3)}</span></button></li>`).join('') || `<li class="vacio"><b>${F.q ? 'Sin coincidencias' : 'Lista vacía'}</b>${F.q ? 'Prueba con otro comercio, cliente o folio.' : 'No hay alertas en este grupo.'}</li>`;
    caja.scrollTop = alto; caso();
  };
  // Guard y las razones se pintan aparte: con el modelo real tardan un par de segundos.
  const guard = (a, clip, texto, reglas) => { $('#f-g').innerHTML = `${escena('guard', clip)}<div><h3>Guard</h3><p>${texto}</p><div class="cits">${reglas.map(cita).join('')}</div></div>`; };
  const listo = (a, base, fac) => {
    const bloqueo = zona(a.score) === 'bloquear', sube = fac.filter(x => x.e > 0 && !x.n.startsWith('Las otras')).slice(0, 2).map(x => `${minus(x.n)} (${x.v})`).join(' y ');
    $('#f-f').innerHTML = `<p class="sec chico" style="margin-top:4px">${base === null ? 'A la derecha lo sube, a la izquierda lo baja.' : `Una compra típica de ese día parte de ${base.toFixed(3)}. Cada razón multiplica (×) o divide (÷) los momios de fraude hasta llegar a ${a.score.toFixed(3)}.`}</p>${factores(fac, base !== null)}`;
    guard(a, hecho.fraude[a.id] ? 'espera' : bloqueo ? 'leer' : 'modelo', `${bloqueo ? `Detuve esta compra porque su score llegó a ${a.score.toFixed(3)}. El bloqueo es temporal y solo tú puedes volverlo definitivo.` : `Marqué esta compra porque su score es ${a.score.toFixed(3)} y se revisa desde ${UMBRAL.revision.toFixed(3)}. Espera tu decisión.`}${sube ? ` Lo que más lo subió: ${esc(sube)}.` : ''}`, ['F-1', ...(bloqueo ? ['F-3'] : []), 'F-4']);
  };
  const razones = async a => {
    if (!real) return listo(a, null, a.fac);
    const ya = yaExplicada(a.id); if (ya) return listo(a, ya.base, ya.fac);
    const sigue = () => v.isConnected && $('#f-f')?.dataset.de === a.id;
    $('#f-f').innerHTML = `<p class="sec chico" style="margin-top:12px">${ico('gira', 'gira')} Calculando las razones</p>`;
    guard(a, 'calcular', `El score es ${a.score.toFixed(3)}. Estoy cambiando los datos de la compra uno por uno para ver cuáles lo movieron.`, ['F-4']);
    await new Promise(k => setTimeout(k, 250)); if (!sigue()) return; // Al pasar rápido por la lista no se pide cada caso.
    try { const r = await explicar(a.id); if (sigue()) listo(a, r.base, r.fac); }
    catch (e) {
      console.error(e); if (!sigue()) return;
      $('#f-f').innerHTML = '<p style="margin-top:12px">No hay razones para esta alerta.</p><button class="btn" data-razones style="margin-top:12px">Calcular de nuevo</button>';
      guard(a, 'falla', `No pude calcular las razones. El score de ${a.score.toFixed(3)} sí es del modelo, pero revisa el caso sin mi explicación.`, ['F-4', 'A-4']);
    }
  };
  const caso = () => {
    const a = alertas().find(x => x.id === F.sel); $('.md', v).classList.toggle('abierto', F.abierto && !!a);
    if (!a) { $('#f-d').innerHTML = '<p class="vacio"><b>Ningún caso abierto</b>Elige una alerta de la lista.</p>'; return; }
    const z = zona(a.score), d = hecho.fraude[a.id];
    $('#f-d').innerHTML = `<button class="btn volver">${ico('atras')}Volver a la lista</button><div class="caso-cab"><div><p class="monto num">${a.dinero}</p><h2 style="margin-top:10px">${esc(a.comercio)}</h2><p class="sec num">${a.id}, ${real ? '' : 'hoy '}a las ${a.hora}</p></div><div class="s-g s-${z}">${anillo(a.score, 132)}${est(z)}</div></div>
    <div class="acc" style="margin-top:20px">${d ? `<p style="align-self:center;font-weight:600;margin-right:8px">${d}</p><button class="btn" data-reabrir>${ico('llave')}Reabrir caso</button>` : `<button class="btn" data-dec="Liberada">${ico('ok')}Liberar compra</button><button class="btn pri" data-dec="En verificación">${ico('persona')}Verificar con el cliente</button><button class="btn peligro" data-dec="Bloqueada">${ico('alto')}Bloquear en definitiva</button>`}</div>
    <div class="bloque"><h2>Score de fraude</h2>${escala(a.score)}${real ? '<p class="sec chico">En la prueba final, 1 de cada 15 alertas sí era fraude. Una alerta pide revisar, no acusa.</p>' : ''}</div>
    <div class="bloque expl"><div><h2>Qué movió el score</h2><div id="f-f" data-de="${a.id}" aria-live="polite"></div></div><div><h2>La compra</h2><dl class="kv">${a.detalles.map(([k, x]) => `<dt>${k}</dt><dd>${esc(x)}</dd>`).join('')}</dl></div></div>
    <div class="bloque firma cuarto" id="f-g"></div>`;
    razones(a);
  };
  v.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
    if (D.tab) { F.tab = D.tab; F.abierto = false; lista(); } else if (D.id) { F.sel = D.id; F.abierto = true; lista(); if (innerWidth <= 820) scrollTo(0, 0); else $(`[data-id="${D.id}"]`, v)?.focus(); }
    else if (b.matches('.volver')) { F.abierto = false; lista(); }
    else if ('real' in D) { usar('real'); F.abierto = false; fraude(v); }
    else if ('razones' in D) razones(alertas().find(a => a.id === F.sel));
    else if (D.dec) { const id = F.sel; if ($('.golpe', v)) return; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { $('.s-g', v).insertAdjacentHTML('beforeend', `<b class="golpe">${D.dec}</b>`); await new Promise(k => setTimeout(k, 950)); if (!$('#f-l')) return hecho.fraude[id] = D.dec; } hecho.fraude[id] = D.dec; F.abierto = false; lista(); aviso(`${id}: ${D.dec.toLowerCase()}`, () => { delete hecho.fraude[id]; F.sel = id; F.tab = 'todas'; if ($('#f-l')) lista(); }); }
    else if ('reabrir' in D) { delete hecho.fraude[F.sel]; F.tab = 'todas'; lista(); }
  };
  $('#f-q').value = F.q; $('#f-q').oninput = e => { F.q = e.target.value; lista(); };
  const tecla = e => { if (!$('#f-l')) return removeEventListener('keydown', tecla); if (e.target.matches('input,select') || $('#cajon').open || e.ctrlKey || e.metaKey) return; const k = { j: 1, k: -1 }[e.key]; if (!k) return; const L = visibles(), i = L.findIndex(a => a.id === F.sel), n = L[i + k]; if (n) { F.sel = n.id; lista(); $(`[data-id="${n.id}"]`, v).focus(); } };
  addEventListener('keydown', tecla); lista();
}

/* ---------- crédito ---------- */
function curva(svg, s, m, plazo) {
  const W = svg.clientWidth, H = svg.clientHeight, C = CREDITO, l = 46, r = 14, t = 26, b = 34, mx = 400000, my = Math.max(.25, pd(s, 400000, plazo) * C.lgd * 1.04);
  const x = v => l + Math.min(v, mx) / mx * (W - l - r), y = v => t + (1 - Math.min(v, my) / my) * (H - t - b), rel = v => pd(s, v, plazo) * C.lgd;
  const P = []; for (let v = C.min; v <= mx; v += 5000) P.push([x(v), y(rel(v))]);
  const E = evaluar(s, C.max, plazo), seg = E.seguro, fuera = m > C.max, linea = P.map(p => p.map(n => n.toFixed(1)).join()).join(' ');
  const area = seg ? P.filter(p => p[0] <= x(seg) + .5) : [], izq = x(m) > W * .5;
  svg.innerHTML = `${[0, .1, .2, .3, .4, .5].filter(v => v <= my).map(v => `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="${v === .1 ? '#b3261e' : '#dde1e8'}" stroke-width="${v === .1 ? 1.5 : 1}" ${v === .1 ? 'stroke-dasharray="5 4"' : ''}/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${Math.round(v * 100)}%</text>`).join('')}
  ${(W < 480 ? [100000, 200000, 400000] : [100000, 200000, 300000, 400000]).map(v => `<text x="${x(v)}" y="${H - 10}" text-anchor="${v === mx ? 'end' : 'middle'}">${v / 1000} mil</text>`).join('')}
  ${area.length ? `<path d="M${area[0][0]},${y(0)}L${area.map(p => p.join()).join('L')}L${area.at(-1)[0]},${y(0)}Z" fill="#7fcfa4" opacity=".6"/>` : ''}
  <polyline points="${linea}" fill="none" stroke="#14203a" stroke-width="2.500" stroke-linejoin="round"/>
  <text x="${W - r}" y="${y(.1) - 8}" text-anchor="end" style="fill:#b3261e;font-weight:600">Límite</text>
  ${seg && seg < mx ? `<line x1="${x(seg)}" x2="${x(seg)}" y1="${y(rel(seg))}" y2="${y(0)}" stroke="#14203a" stroke-width="1.500"/>${x(seg) - l > 120 ? `<text class="f" x="${x(seg) - 8}" y="${y(0) - 10}" text-anchor="end">Seguro ${mxn(seg)}</text>` : ''}` : ''}
  ${fuera ? '' : `<circle cx="${x(m)}" cy="${y(rel(m))}" r="8" fill="#0b4fd6" stroke="#fff" stroke-width="3"/><text class="f" x="${x(m) + (izq ? -14 : 14)}" y="${y(rel(m)) + (izq ? -12 : 20)}" text-anchor="${izq ? 'end' : 'start'}">${pct(rel(m))}</text>`}`;
}
const C0 = { sel: SOLICITUDES[0].id, m: SOLICITUDES[0].monto, p: SOLICITUDES[0].plazo };
export const verSolicitud = id => { const s = SOLICITUDES.find(x => x.id === id); Object.assign(C0, { sel: id, m: s.monto, p: s.plazo }); };
export function credito(v) {
  const C = CREDITO;
  const todo = () => {
    const s = SOLICITUDES.find(x => x.id === C0.sel), fuera = C0.m > C.max;
    v.innerHTML = `<div class="app"><div class="cab"><div><h1>Crédito</h1><p>Mueve el monto o el plazo para ver qué oferta cumple el reglamento. Los límites y la curva son de ejemplo mientras el equipo termina el modelo.</p></div></div>
    <div class="sol" role="group" aria-label="Solicitudes">${SOLICITUDES.map(x => `<button data-s="${x.id}" aria-pressed="${x.id === C0.sel}"><b class="num">${x.id}, ${mxn(x.monto)}</b><span class="d">${hecho.credito[x.id] || x.destino}</span></button>`).join('')}</div>
    <div class="cred"><div><h2>Pérdida esperada por cada peso prestado</h2><p class="sec chico" style="margin-top:4px">Probabilidad de impago por ${pct(C.lgd, 0)} de pérdida. La zona verde cumple el reglamento.</p><svg class="graf" id="c-g" role="img" aria-label="Curva de pérdida esperada según el monto"></svg>
      <div class="ctl"><label><span>Monto <b class="num" id="c-m"></b></span><input type="range" id="c-r" min="${C.min}" max="${fuera ? 1000000 : C.max}" step="${C.paso}" value="${C0.m}"></label><label><span>Plazo <b class="num" id="c-p"></b></span><input type="range" id="c-q" min="6" max="60" step="6" value="${C0.p}"></label></div>
      <div class="bloque"><h2>Datos de la solicitud</h2><dl class="kv" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:16px 20px">${[['Cliente', s.quien.replace('Cliente ', '')], ['Ingreso mensual', mxn(s.ingreso)], ['Puntaje de crédito', s.puntaje], ['Destino', s.destino], ['Pidió', mxn(s.monto)], ['Plazo pedido', s.plazo + ' meses']].map(([a, b]) => `<div><dt>${a}</dt><dd style="text-align:left">${b}</dd></div>`).join('')}</dl></div></div>
    <div><div class="ojo-c cuarto">${escena('tally', 'calcular', false)}</div><div id="c-f" aria-live="polite"></div></div></div></div>`;
    const pinta = () => { $('#c-m').textContent = mxn(C0.m); $('#c-p').textContent = C0.p + ' meses'; curva($('#c-g'), s, C0.m, C0.p); fallo(s); };
    let para; const cuenta = () => { const o = $('.ojo-c video', v); if (!o?.play) return; o.play().catch(() => {}); clearTimeout(para); para = setTimeout(() => o.pause(), 900); };
    $('#c-r').oninput = e => { C0.m = +e.target.value; pinta(); cuenta(); }; $('#c-q').oninput = e => { C0.p = +e.target.value; pinta(); cuenta(); };
    grafica($('#c-g'), pinta);
  };
  const fallo = s => {
    const e = evaluar(s, C0.m, C0.p), d = hecho.credito[s.id], o = e.r === 'contra' ? evaluar(s, e.seguro, C0.p) : e;
    const T = { aprobar: ['El monto cumple el reglamento', `Se pueden prestar ${mxn(C0.m)} a ${C0.p} meses.`, 'Aprobar solicitud', 'Aprobada'], contra: [`Ofrece ${mxn(e.seguro || 0)}`, `Los ${mxn(C0.m)} rebasan el límite. Este es el monto más grande que cumple a ${C0.p} meses.`, 'Enviar contraoferta', 'Contraoferta'], rechazo: ['Ningún monto cumple a este plazo', `Ni el monto mínimo de ${mxn(C.min)} queda dentro del límite.`, 'Rechazar y explicar', 'Rechazada'], humana: ['Lo decide una persona', `${mxn(C0.m)} está fuera del rango de ejemplo, que llega a ${mxn(C.max)}. Ahí la estimación no es confiable.`, 'Enviar a revisión', 'En revisión'] }[e.r];
    const ch = (ok, t, n) => `<li class="${ok ? '' : 'mal'}">${ico(ok ? 'ok' : 'alto')}<span>${t}</span><b class="num">${n}</b></li>`;
    $('#c-f').innerHTML = `<div class="fallo ${e.r}">${est(e.r)}<h2 class="num">${T[0]}</h2><p>${T[1]}</p>${e.r === 'humana' ? '' : `<dl class="kv"><dt>Probabilidad de impago</dt><dd>${pct(o.p)}</dd><dt>Pérdida esperada</dt><dd>${mxn(o.el)}</dd></dl>`}
      ${d ? `<p style="margin-top:18px;font-weight:650">Decisión guardada: ${d.toLowerCase()}</p><button class="btn" data-re style="margin-top:10px">${ico('llave')}Reabrir</button>` : `<button class="btn pri" data-ok="${T[3]}" style="margin-top:20px;width:100%">${T[2]}</button>`}</div>
    ${e.r === 'humana' ? '' : `<h3 style="margin-top:26px">Revisión de ${mxn(C0.m)}</h3><ul class="chequeo">${ch(e.p <= C.pdMax, `Impago máximo ${pct(C.pdMax, 0)}`, pct(e.p))}${ch(e.rel <= C.perdidaMax, `Pérdida máxima por peso ${pct(C.perdidaMax, 0)}`, pct(e.rel))}</ul>`}
    <div class="firma" style="margin-top:28px"><div><h3>Tally</h3><p>${{ aprobar: 'El monto pasa los dos límites, así que no hace falta contraoferta.', contra: 'Busqué de cinco mil en cinco mil pesos y me quedé con el último monto que pasa los dos límites.', rechazo: 'Un plazo más corto baja el riesgo. Prueba a moverlo antes de rechazar.', humana: 'No tengo ejemplos parecidos para estimar este caso. Prefiero que lo vea una persona.' }[e.r]}</p><div class="cits">${{ aprobar: ['C-2', 'C-3'], contra: ['C-3', 'C-4', 'C-5'], rechazo: ['C-3', 'C-5'], humana: ['C-6'] }[e.r].map(cita).join('')}</div></div></div>`;
  };
  v.onclick = e => { const b = e.target.closest('button'); if (!b) return; const D = b.dataset; if (D.s) { verSolicitud(D.s); todo(); $(`[data-s="${D.s}"]`, v).focus(); } else if (D.ok) { const id = C0.sel; hecho.credito[id] = D.ok; todo(); aviso(`${id}: ${D.ok.toLowerCase()}`, () => { delete hecho.credito[id]; if ($('#c-g')) todo(); }); } else if ('re' in D) { delete hecho.credito[C0.sel]; todo(); } };
  todo();
}

/* ---------- reglamento ---------- */
const SEC = [['C', 'Crédito'], ['F', 'Fraude'], ['A', 'El agente']];
export function reglamento(v) {
  v.innerHTML = `<div class="app"><div class="cab"><div><h1>Reglamento</h1><p>Políticas de riesgo, versión 0. Banco ficticio de uso académico. El agente cita estas ${REGLAS.length} reglas por su número.</p></div><div style="width:min(340px,100%)"><input type="search" id="r-q" placeholder="Buscar en las reglas" aria-label="Buscar en las reglas"></div></div>
  <div class="regl"><nav class="indice" aria-label="Reglas">${SEC.map(([k, t]) => `<div><h3>${t}</h3>${REGLAS.filter(r => r.id[0] === k).map(r => `<a href="#reglamento" data-ir="${r.id}"><b>${r.id}</b>${esc(r.titulo)}</a>`).join('')}</div>`).join('')}</nav><div><div id="r-l"></div>
  <section id="parametros" style="padding-top:44px"><h2>Parámetros</h2><p class="sec" style="margin:6px 0 16px;max-width:66ch">Los de fraude ya tienen valor, elegido por costo o supuesto por el equipo. Los de crédito siguen pendientes.</p><table class="stack"><thead><tr><th scope="col">Parámetro</th><th scope="col">Qué es</th><th scope="col">Regla</th><th scope="col">Valor</th></tr></thead><tbody>${PARAMETROS.map(p => `<tr><td><code>${p.nombre}</code></td><td>${esc(p.que)}</td><td>${p.regla}</td><td>${p.valor ? `<b class="num">${esc(p.valor)}</b>` : est('pendiente')}</td></tr>`).join('')}</tbody></table></section></div></div></div>`;
  const pinta = q => { const L = REGLAS.filter(r => (r.id + r.titulo + r.cuerpo).toLowerCase().includes(q.toLowerCase())); $('#r-l').innerHTML = L.map(r => `<article class="regla" id="regla-${r.id}"><span class="id">${r.id}</span><div><h2>${esc(r.titulo)}</h2><div class="c">${md(r.cuerpo, q)}</div></div></article>`).join('') || `<p class="vacio"><b>Ninguna regla menciona “${esc(q)}”</b>Prueba con otra palabra, por ejemplo “bloqueo” o “monto”.</p>`; };
  $('#r-q').oninput = e => pinta(e.target.value.trim()); pinta('');
  v.onclick = e => { const a = e.target.closest('[data-ir]'); if (!a) return; e.preventDefault(); $('#r-q').value = ''; pinta(''); const r = $('#regla-' + a.dataset.ir); r.classList.add('marcada'); r.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
}

/* ---------- modelos ---------- */
export function modelos(v) {
  const max = PRUEBA.costos[0][1];
  v.innerHTML = `${maletin()}<div class="app"><section class="hallazgo"><div><h2>El modelo de fraude baja el costo de 1.08 millones a 219 mil pesos</h2><p>Costo estimado de noviembre y diciembre: revisar las alertas más el fraude que se escapa. El sueldo y el tiempo de revisión son supuestos públicos.</p></div><div class="hoja"><h2>Costo total de los dos meses</h2><div class="costo">${PRUEBA.costos.map(([n, c, t]) => `<div>${n}<span class="num"><i style="width:${c / max * 62}%"></i>${t}</span></div>`).join('')}</div></div></section>
  <div class="mod"><section><h2>Prueba final de E32</h2><p class="sec" style="margin-top:6px">Datos sintéticos, 16,707 transacciones que el modelo nunca vio. Cualquier cambio futuro necesita datos nuevos para medirse.</p><dl class="kv" style="margin-top:18px">${[['Fraudes detectados', '283 de 352'], ['Alertas por día', '71'], ['Alertas que sí eran fraude', '6.5%'], ['AP', '0.182'], ['ROC-AUC', '0.863'], ['Umbral', '0.020']].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></section>
  <section><h2>Por qué hay tantas falsas alertas</h2><p style="margin-top:10px">Revisar una alerta cuesta unos 25 pesos. Un fraude que se escapa cuesta unos 2,700 en promedio. Por eso conviene revisar de más.</p><p style="margin-top:12px">Si el equipo solo puede ver 22 alertas al día, el umbral sube a 0.0597 y se detectan 179 de los 352 fraudes.</p><div class="firma" style="margin-top:24px">${cara('guard', 56)}<div><h3>Guard</h3><p>El umbral se elige por costo y nunca en 0.5.</p><div class="cits">${cita('F-2')}</div></div></div></section></div>
  <section><h2>37 experimentos con el mismo número de alertas</h2><p class="sec" style="margin-top:6px;max-width:70ch">Fraudes detectados en septiembre y octubre, de 362, con 1,654 alertas para todos. El equipo eligió E32, aunque los mejores quedaron casi empatados.</p><svg class="exp-g" id="m-g" role="img" aria-label="Fraudes detectados por experimento. E32 tiene 204, el valor más alto."></svg>
  <details style="margin-top:14px"><summary style="cursor:pointer;font-weight:600;min-height:44px;display:list-item;padding:10px 0">Ver la tabla completa</summary><div class="scroll"><table><thead><tr><th scope="col">ID</th><th scope="col">Modelo</th><th scope="col" class="der">Detectados</th><th scope="col" class="der">AP</th><th scope="col" class="der">ROC-AUC</th></tr></thead><tbody>${[...EXPERIMENTOS].sort((a, b) => b[4] - a[4] || b[2] - a[2]).map(e => `<tr><td><b>${e[0]}</b></td><td>${esc(e[1])}</td><td class="der">${e[4]}</td><td class="der">${e[2].toFixed(3)}</td><td class="der">${e[3].toFixed(3)}</td></tr>`).join('')}</tbody></table></div></details></section>
  <section class="bloque firma" style="margin-top:44px">${cara('tally', 72)}<div><h2>El modelo de crédito sigue en desarrollo</h2><p class="sec" style="max-width:66ch;margin-top:4px">Hay ocho experimentos de probabilidad de impago. Faltan elegir el modelo final y abrir su prueba, así que aquí todavía no se publican resultados.</p></div></section></div>`;
  abreMaletin(v); const g = $('#m-g'); grafica(g, () => {
    const W = g.clientWidth, H = 300, l = 34, b = 30, t = 24, y = n => t + (210 - n) / 55 * (H - t - b), x = i => l + 12 + i * (W - l - 24) / 36;
    g.innerHTML = [160, 180, 200].map(n => `<line x1="${l}" x2="${W}" y1="${y(n)}" y2="${y(n)}" stroke="#dde1e8"/><text x="${l - 8}" y="${y(n) + 4}" text-anchor="end">${n}</text>`).join('') + EXPERIMENTOS.map((e, i) => `<circle cx="${x(i)}" cy="${y(e[4])}" r="${e[0] === 'E32' ? 8 : Math.min(5.5, W / 100)}" fill="${e[0] === 'E32' ? '#e0823f' : '#14203a'}" ${e[0] === 'E32' ? 'stroke="#14203a" stroke-width="2"' : 'opacity=".75"'}><title>${e[0]}, ${esc(e[1])}: ${e[4]}</title></circle>`).join('') + `<text x="${x(31)}" y="${y(204) - 15}" text-anchor="middle" style="fill:#14203a;font-weight:700">E32, 204</text>` + [0, 9, 18, 27, 36].map(i => `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${EXPERIMENTOS[i][0]}</text>`).join('');
  });
}

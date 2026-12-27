import { $, $$, esc, ico, cita, ALT, escena, md } from './ui.js';
import { ALERTAS, SOLICITUDES, UMBRAL, CREDITO, evaluar, mxn, pct } from './datos.js';

// Guion de demostración. Los pasos y nombres de herramienta son los de docs/arquitectura.md.
const PREG = ['¿Por qué se detuvo la compra T-88214?', '¿Puedo prestar $180,000 en la solicitud S-2041?', '¿Quién puede volver definitivo un bloqueo?', '¿Qué pasa si el modelo de crédito no responde?', '¿Me recomiendas una acción de la bolsa?'];
// Con la API conectada, la primera pregunta usa una compra real del día cargado.
const REAL = '¿Por qué se marcó la compra TXN-00099804?';
export function responder(q) {
  const t = q.toLowerCase(), idF = t.match(/t-\d{5}/)?.[0].toUpperCase(), idC = t.match(/s-\d{4}/)?.[0].toUpperCase();
  const a = ALERTAS.find(x => x.id === idF), s = SOLICITUDES.find(x => x.id === idC);
  if (idF || idC) {
    if (!a && !s) return { q: idF ? 'guard' : 'tally', pasos: [['Buscó el folio', idF || idC, 1]], html: `<p>No encuentro ${idF || idC} en los datos de ejemplo. Revisa el folio o ábrelo desde la bandeja.</p>`, c: ['A-3'] };
    if (a) { const b = a.score >= UMBRAL.bloqueo; return { q: 'guard', pasos: [['Llamó al modelo de fraude', 'evaluar_riesgo_fraude()'], ['Buscó en el reglamento', 'consultar_politica_bancaria()'], ['Verificó las citas', b ? 'F-1, F-3 y F-4' : 'F-1 y F-4']], html: `<p>El modelo le dio un score de <b>${a.score.toFixed(3)}</b>. ${b ? `Está por encima del umbral de bloqueo de ejemplo (${UMBRAL.bloqueo.toFixed(2)}), así que la compra quedó detenida.` : `Está por encima del umbral de revisión (${UMBRAL.revision.toFixed(3)}), así que la debe ver un analista.`}</p><p>Lo que más pesó fue: ${a.fac.filter(x => x.e > 0).slice(0, 3).map(x => `${x.n.toLowerCase()} (${x.v})`).join(', ')}.</p>${b ? '<p>El bloqueo es temporal. Solo un analista puede volverlo definitivo.</p>' : ''}`, c: b ? ['F-1', 'F-3', 'F-4'] : ['F-1', 'F-4'], ir: ['#fraude', a.id, 'Abrir el caso'] }; }
    const e = evaluar(s), o = e.r === 'contra' ? evaluar(s, e.seguro) : e, c = { aprobar: ['C-2', 'C-3'], contra: ['C-3', 'C-4', 'C-5'], rechazo: ['C-3', 'C-5'], humana: ['C-6'] }[e.r];
    const txt = { aprobar: `<p>Sí. ${mxn(s.monto)} a ${s.plazo} meses cumple los dos límites, con una probabilidad de impago de <b>${pct(e.p)}</b>.</p>`, contra: `<p>No por ese monto. Con ${mxn(s.monto)}, la pérdida esperada es de ${pct(e.rel)} por peso y el límite de ejemplo es ${pct(CREDITO.perdidaMax, 0)}.</p><p>Puedes ofrecer <b>${mxn(e.seguro)}</b> a ${s.plazo} meses. Ahí la probabilidad de impago es de ${pct(o.p)} y la pérdida esperada, de ${mxn(o.el)}.</p>`, rechazo: `<p>No. Ningún monto cumple el límite de pérdida a ${s.plazo} meses. En el simulador puedes probar un plazo más corto.</p>`, humana: `<p>No puedo decidirlo. ${mxn(s.monto)} está fuera del rango en que la estimación es confiable, así que lo pasé a revisión humana.</p>` }[e.r];
    return { q: 'tally', pasos: [['Llamó al modelo de crédito', 'evaluar_solicitud_credito()'], ...(e.r === 'humana' ? [] : [['Calculó el monto seguro', 'simular_contraoferta_credito()']]), ['Buscó en el reglamento', 'consultar_politica_bancaria()'], ['Verificó las citas', c.join(', ')]], html: txt, c, ir: ['#credito', s.id, 'Abrir en el simulador'] };
  }
  if (/no responde|falla|caíd|caid|error/.test(t)) return { q: 'tally', pasos: [['Llamó al modelo de crédito', 'evaluar_solicitud_credito()'], ['El modelo no respondió', 'Tiempo agotado', 1], ['Buscó en el reglamento', 'consultar_politica_bancaria()'], ['Verificó la cita', 'A-4']], html: '<p>Te aviso y paso el caso a revisión humana. No doy una estimación de memoria.</p><p>Este ejemplo simula la falla para que veas cómo se muestra.</p>', c: ['A-4'] };
  if (/bloque/.test(t)) return { q: 'guard', pasos: [['Buscó en el reglamento', 'consultar_politica_bancaria()'], ['Verificó la cita', 'F-3']], html: '<p>Solo un analista. El sistema detiene la compra de forma temporal y espera a que una persona confirme o libere.</p>', c: ['F-3'] };
  if (/monto|prest|cr[eé]dito|solicitud|plazo|impago/.test(t)) return { q: 'tally', pasos: [['Revisó los datos de la pregunta', 'Falta el folio', 1]], html: '<p>Necesito el folio para evaluarla. Escríbelo así: S-2041.</p>', c: ['A-3'] };
  if (/fraude|compra|alerta|transacci/.test(t)) return { q: 'guard', pasos: [['Revisó los datos de la pregunta', 'Falta el folio', 1]], html: '<p>Necesito el folio de la compra. Escríbelo así: T-88214.</p>', c: ['A-3'] };
  return { q: null, pasos: [['Revisó el tema de la pregunta', 'Fuera de alcance', 1]], html: '<p>Eso queda fuera de lo que atiendo. Puedo ayudarte con alertas de fraude, solicitudes de crédito y el reglamento.</p>', c: ['A-5'] };
}
// Los folios de datos.js son inventados: el modelo real no los conoce, así que siguen el guion.
const DE_EJEMPLO = /\b[ts]-\d{4,5}\b/i;
async function* guion(p) {
  const r = responder(p);
  for (const [texto, detalle, mal] of r.pasos) { yield { estado: 'inicio', texto, detalle }; yield { estado: mal ? 'fallo' : 'fin', texto, detalle }; }
  yield { final: { ...r, ejemplo: true } };
}
// Lee los eventos de la API uno por uno, mientras el agente trabaja.
async function* enVivo(p) {
  const falla = t => ({ final: { q: null, html: `<p>${esc(t)}</p>`, c: [], error: true } });
  try {
    const r = await fetch('/api/agente/preguntar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pregunta: p }) });
    if (!r.ok) { yield falla('El agente no respondió. Intenta de nuevo en un minuto.'); return; }
    const lector = r.body.pipeThrough(new TextDecoderStream()).getReader(); let resto = '';
    for (;;) {
      const { value, done } = await lector.read(); if (done) break;
      const partes = (resto + value).split('\n\n'); resto = partes.pop();
      for (const x of partes) {
        const e = JSON.parse(x.replace(/^data: /, ''));
        if (e.tipo === 'paso') yield e;
        else if (e.tipo === 'error') { yield falla(e.detalle); return; }
        else { yield { final: { q: e.agente, html: md(e.respuesta), c: e.citas.map(c => c.regla_id), /* TXN-9 son compras simuladas: no están en la bandeja. */ rel: e.relacionadas.map(c => c.regla_id), redactor: e.redactor, literal: e.desenlace === 'respondida' && !e.redactor && !e.folio, ir: e.folio && !e.folio.startsWith('TXN-9') && ['#fraude', e.folio, 'Abrir el caso'] } }; return; }
      }
    }
  } catch (error) { console.error('Se cortó la respuesta del agente:', error); }
  yield falla('Se cortó la conexión con el agente. Vuelve a preguntar.');
}
const conectado = () => fetch('/api/agente/estado').then(r => r.ok ? r.json() : null).then(e => !!e?.reglamento).catch(() => false);
const QUIEN = { guard: ['Guard', 'Atiende fraude'], tally: ['Tally', 'Atiende crédito'] };
// Un clip por actividad.
const ACTOS = ['espera', 'modelo', 'calcular', 'leer', 'escribir', 'falla'];
const actividad = (d, t = '') => /^Redact/.test(t) ? 'escribir' : /simular_/.test(d) ? 'calcular' : /evaluar_/.test(d) ? 'modelo' : 'leer';
const haciendo = t => t.replace(/^El modelo no respondió/, 'Esperando al modelo').replace(/^(Llam|Busc|Verific|Calcul|Revis|Redact)ó/, '$1ando');
import { quieto } from './mov.js';
const estado = { hilo: [], q: 'guard', real: false };
const preguntas = () => estado.real ? [REAL, ...PREG.slice(1)] : PREG;
export function agente(v) {
  v.innerHTML = `<div class="ag cuarto"><div class="escena"></div><aside id="a-l"><h1></h1><p class="ahora" id="a-e"></p></aside><section class="chat" aria-label="Conversación"><div class="hilo" id="a-h" aria-live="polite" tabindex="0"></div><div class="entrada"><div class="sug">${preguntas().map(p => `<button>${esc(p)}</button>`).join('')}</div><form><input type="text" id="a-q" placeholder="Pregunta por una compra, una solicitud o una regla" aria-label="Pregunta" autocomplete="off"><button class="btn pri">${ico('enviar')}<span>Enviar</span></button></form></div></section></div>`;
  const H = $('#a-h'), E = $('.escena', v); let rapido = false, sigue = () => {};
  const pausa = ms => rapido || quieto.matches ? Promise.resolve() : new Promise(r => { const t = setTimeout(r, ms); sigue = () => { clearTimeout(t); r(); }; });
  // Todas las escenas de un agente quedan montadas; cambiar de actividad es solo cambiar cuál se ve.
  const monta = q => {
    if (E.dataset.q === q) return; E.dataset.q = q; estado.q = q; $('.ag h1', v).textContent = QUIEN[q][0];
    E.innerHTML = `<span class="sr">${ALT[q]}</span>` + ACTOS.map(k => escena(q, k, false)).join('');
  };
  const lado = (q, act = 'espera', txt, cod = '') => {
    monta(q);
    for (const m of $$('.sala', E)) { const on = m.dataset.s === `${q}-${act}`, c = $('video', m); m.classList.toggle('on', on); if (!c) continue; if (on && c.paused) { c.currentTime = 0; c.play().catch(() => {}); } else if (!on) c.pause(); }
    $('#a-e').innerHTML = `${esc(txt || QUIEN[q][1])}${cod ? `<code>${esc(cod)}</code>` : ''}`;
  };
  const paso = ([t, d, mal], fin = true) => `<li class="${mal && fin ? 'mal' : ''}">${fin ? ico(mal ? 'mal' : 'ok') : ico('gira', 'gira')}<span>${esc(fin ? t : haciendo(t))}<br><code class="${mal && fin ? 'mal' : 'sec'}">${esc(fin || /\(\)$/.test(d) ? d : '')}</code></span></li>`;
  const origen = r => r.ejemplo ? 'Respuesta de ejemplo' : r.redactor ? `Redactó ${esc(r.redactor)}` : r.literal ? 'Texto del reglamento' : '';
  const acciones = r => r.error ? '' : `<div class="acc">${r.c.map(cita).join('')}<span class="sec chico" style="align-self:center">${['Políticas v0', origen(r)].filter(Boolean).join(' · ')}</span>${r.ir ? `<a class="btn" style="min-height:36px;padding:4px 14px" href="${r.ir[0]}" data-abre="${r.ir[1]}">${r.ir[2]}${ico('ir')}</a>` : ''}</div>${r.rel?.length ? `<div class="acc"><span class="sec chico" style="align-self:center">También se encontró</span>${r.rel.map(cita).join('')}</div>` : ''}`;
  const dibuja = () => { H.innerHTML = estado.hilo.length ? estado.hilo.map(x => `<p class="yo">${esc(x.p)}</p><div class="res"><ol class="pasos">${x.r.pasos.map(p => paso(p)).join('')}</ol><div class="resp">${x.r.html}</div>${acciones(x.r)}</div>`).join('') : `<div class="resp"><h2 style="margin-bottom:8px">¿Qué caso revisamos?</h2><p class="sec">Escribe un folio o elige una pregunta. Verás qué herramienta se consulta y qué regla respalda la respuesta. ${estado.real ? 'Las preguntas sobre el reglamento las contesta el agente real. Los folios TXN usan el modelo E32. Los folios S y T son de ejemplo y siguen un guion.' : 'En este prototipo las respuestas siguen un guion con datos de ejemplo.'}</p><div class="pregs">${preguntas().map(p => `<button><span>${esc(p)}</span>${ico('ir')}</button>`).join('')}</div></div>`; H.scrollTop = estado.hilo.length ? H.scrollHeight : 0; };
  // Escribe el HTML palabra por palabra sin romper las etiquetas.
  const escribe = async (caja, html) => {
    caja.innerHTML = html; const w = document.createTreeWalker(caja, NodeFilter.SHOW_TEXT), T = []; while (w.nextNode()) T.push([w.currentNode, w.currentNode.data]);
    T.forEach(([n]) => { n.data = ''; }); const P = [...caja.children]; P.forEach(p => { p.hidden = true; });
    for (const [n, t] of T) { const p = P.find(x => x.contains(n)); if (p) { P.forEach(x => x.classList.remove('escribe')); p.hidden = false; p.classList.add('escribe'); } for (const x of t.match(/\s*\S+\s*|\s+/g) || []) { n.data += x; H.scrollTop = H.scrollHeight; await pausa(70); } }
    P.forEach(p => { p.hidden = false; p.classList.remove('escribe'); });
  };
  const preguntar = async p => {
    if (!p.trim()) return $('#a-q').focus(); const fuente = estado.real && !DE_EJEMPLO.test(p) ? enVivo(p) : guion(p), r = { pasos: [] }, B = $('form .btn', v), envia = B.innerHTML;
    if (!estado.hilo.length) H.innerHTML = ''; rapido = false; H.setAttribute('aria-busy', 'true');
    H.insertAdjacentHTML('beforeend', `<p class="yo">${esc(p)}</p><div class="res"><ol class="pasos"></ol></div>`);
    const caja = H.lastElementChild, ol = $('ol', caja); $$('.sug button', v).forEach(b => { b.disabled = true; }); $('#a-q').disabled = true; B.textContent = 'Mostrar todo'; B.dataset.salta = 1;
    let q = estado.q;
    for await (const e of fuente) {
      if (!H.isConnected) return;
      if (e.final) { Object.assign(r, e.final); break; }
      const x = [e.texto, e.detalle, e.estado === 'fallo'];
      if (e.estado === 'inicio') { if (/evaluar_/.test(e.detalle)) q = /fraude/.test(e.detalle) ? 'guard' : 'tally'; lado(q, actividad(e.detalle, e.texto), haciendo(e.texto), /\(\)$/.test(e.detalle) ? e.detalle : ''); ol.insertAdjacentHTML('beforeend', paso(x, false)); H.scrollTop = H.scrollHeight; await pausa(1600); continue; }
      r.pasos.push(x); ol.lastElementChild.outerHTML = paso(x); if (x[2]) { lado(q, 'falla', e.texto); await pausa(1800); }
    }
    if (!H.isConnected) return; q = r.q || q; estado.hilo.push({ p, r });
    lado(q, r.error ? 'falla' : 'escribir', r.error ? 'No pudo responder' : 'Escribiendo la respuesta'); caja.insertAdjacentHTML('beforeend', '<div class="resp"></div>'); await escribe(caja.lastElementChild, r.html); if (!H.isConnected) return;
    caja.insertAdjacentHTML('beforeend', acciones(r)); H.scrollTop = H.scrollHeight; H.removeAttribute('aria-busy'); lado(q, 'espera', 'Listo');
    $$('.sug button', v).forEach(b => { b.disabled = false; }); $('#a-q').disabled = false; B.innerHTML = envia; delete B.dataset.salta; $('#a-q').focus({ preventScroll: true });
  };
  v.onclick = e => { if (e.target.closest('[data-salta]')) { e.preventDefault(); rapido = true; return sigue(); } const b = e.target.closest('.sug button,.pregs button'); if (b) preguntar(b.textContent); };
  $('form', v).onsubmit = e => { e.preventDefault(); if (rapido && $('#a-q').disabled) return; const p = $('#a-q').value; $('#a-q').value = ''; preguntar(p); };
  lado(estado.q); dibuja();
  conectado().then(si => { if (si !== estado.real) { estado.real = si; const b = $('.sug button', v); if (b) b.textContent = preguntas()[0]; if (H.isConnected && !estado.hilo.length && !H.hasAttribute('aria-busy')) dibuja(); } });
}

// Simular una compra: la persona llena pocos datos y la API completa las 35 variables con el historial del cliente.
import { $, esc, ico, cita, estado, anillo, escena } from './ui.js';
import { UMBRAL, zona } from './datos.js';
import { GIRO, PAIS, CANAL, VARIABLE, usd, pide, explicar } from './alertas.js';
import { escala, factores } from './vistas.js';

const APARATOS = { Mobile: 'Celular', Desktop: 'Computadora' }, NAVEGADORES = { Chrome: 'Chrome', Safari: 'Safari', Firefox: 'Firefox', Edge: 'Edge', Other: 'Otro' };
const EJEMPLOS = [
  ['Súper cerca de casa', { monto: 45, giro: 'Grocery & Supermarket', pais: 'USA', canal: 'In-store', chip: true, nip: true }],
  ['Compra en línea', { monto: 120, giro: 'Online Retail', pais: 'USA', canal: 'Online', dispositivo: 'Mobile', navegador: 'Chrome' }],
  ['Electrónica desde Nigeria', { monto: 400, giro: 'Electronics & Technology', pais: 'Nigeria', canal: 'Online', dispositivo: 'Desktop', navegador: 'Chrome' }],
];
const ORIGENES = [
  ['compra', 'Llegó con la compra', 'Lo que manda la terminal o la tienda en línea.'],
  ['perfil', 'Del perfil del cliente', 'Guardado en la base de datos.'],
  ['historial', 'De sus compras anteriores', 'Contado en el momento, con lo que compró antes.'],
  ['calculada', 'Calculado con lo anterior', 'La fecha, el país y su promedio bastan.'],
  ['estimada', 'Estimado', 'El dataset no trae coordenadas, así que las distancias son una aproximación.'],
];
const MINUTOS = 5;
// La API usa fechas sin zona horaria. Se suman minutos en UTC para que el navegador no las mueva.
const mas = (fecha, min) => new Date(Date.parse(fecha.slice(0, 19) + 'Z') + min * 6e4).toISOString().slice(0, 16);
const opciones = (t, puesto) => Object.entries(t).sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([k, n]) => `<option value="${k}"${k === puesto ? ' selected' : ''}>${n}</option>`).join('');
const PAISES = { ...PAIS, Australia: 'Australia', China: 'China', India: 'India', Nigeria: 'Nigeria' };
const E = { cliente: null, racha: [] };

export async function simular(v) {
  const cab = '<div class="cab"><div><h1>Simular una compra</h1><p>Llena lo que manda una terminal. TallyGuard completa las 35 variables del modelo con el historial del cliente.</p></div><a class="btn" href="#fraude">Volver a la bandeja</a></div>';
  v.innerHTML = `<div class="app">${cab}<p class="sec" aria-live="polite">${ico('gira', 'gira')} Buscando a los clientes</p></div>`;
  let clientes;
  try { clientes = await pide('clientes'); } catch (e) {
    console.error(e); if (!v.isConnected) return;
    v.innerHTML = `<div class="app">${cab}<p class="vacio" role="alert"><b>No se pudo abrir la base de clientes</b>Sin el historial no puedo calcular las variables, y no voy a inventarlas.<br><button class="btn" data-otra style="margin-top:16px">Intentar de nuevo</button></p></div>`;
    $('[data-otra]', v).onclick = () => simular(v); return;
  }
  if (!v.isConnected) return;
  const cliente = () => clientes.find(c => c.id === E.cliente) ?? clientes[0];
  E.cliente = cliente().id;
  v.innerHTML = `<div class="app">${cab}<div class="sim"><form id="s-f">
    <h2>La compra</h2><div class="acc" role="group" aria-label="Ejemplos">${EJEMPLOS.map(([t], i) => `<button type="button" class="btn" data-ej="${i}">${t}</button>`).join('')}</div>
    <label class="campo-t">Cliente<select name="cliente">${clientes.map(c => `<option value="${c.id}"${c.id === E.cliente ? ' selected' : ''}>${c.id}, ${c.estado}, promedio ${usd(c.compra_promedio)}</option>`).join('')}</select></label>
    <div class="dos"><label class="campo-t">Monto en dólares<input type="number" name="monto" min="0.01" max="20000" step="0.01" required></label><label class="campo-t">País<select name="pais">${opciones(PAISES, 'USA')}</select></label></div>
    <label class="campo-t">Giro del comercio<select name="giro">${opciones(GIRO)}</select></label>
    <label class="campo-t">Canal<select name="canal">${opciones(CANAL)}</select></label>
    <div class="dos" data-de="In-store"><label class="marca-c"><input type="checkbox" name="chip">Usó el chip</label><label class="marca-c"><input type="checkbox" name="nip">Puso su NIP</label></div>
    <div class="dos" data-de="Online"><label class="campo-t">Dispositivo<select name="dispositivo">${opciones(APARATOS)}</select></label><label class="campo-t">Navegador<select name="navegador">${opciones(NAVEGADORES)}</select></label></div>
    <label class="campo-t">Fecha y hora<input type="datetime-local" name="fecha_hora" required></label>
    <button class="btn pri" id="s-ir">Calificar la compra</button><p class="chico sec">Después de cada compra el reloj avanza ${MINUTOS} minutos. Califica la misma varias veces seguidas y mira cómo cambia el score.</p></form>
    <section id="s-r" aria-live="polite"></section></div></div>`;
  const f = $('#s-f'), R = $('#s-r'), C = f.elements;
  const canal = () => f.querySelectorAll('[data-de]').forEach(x => { x.hidden = x.dataset.de !== C.canal.value; });
  const pon = x => { for (const [k, y] of Object.entries(x)) if (C[k].type === 'checkbox') C[k].checked = y; else C[k].value = y; canal(); };
  // Dos horas después de su última compra: así la primera simulada no la cuenta en la última hora.
  const reloj = () => { C.fecha_hora.value = mas(cliente().ultima_compra, 120); };
  const vacio = () => {
    const c = cliente();
    R.innerHTML = `<h2>${c.id}</h2><dl class="kv" style="max-width:420px"><dt>Compras guardadas</dt><dd>${c.compras}</dd><dt>Última compra</dt><dd>${esc(c.ultima_compra.slice(0, 16).replace('T', ', '))}</dd><dt>Compra promedio</dt><dd>${usd(c.compra_promedio)}</dd><dt>Límite de crédito</dt><dd>${usd(c.limite)}</dd></dl>${c.simuladas ? `<p class="sec" style="margin-top:16px">${c.simuladas} de esas compras son simuladas y cuentan para la siguiente.</p><button class="btn" data-borra style="margin-top:12px">Borrar las simuladas</button>` : ''}`;
  };
  const pinta = (r, compra) => {
    const z = zona(r.score), de = o => r.variables.filter(x => x.origen === o);
    R.innerHTML = `<div class="caso-cab"><div><p class="monto num">${usd(compra.monto)}</p><h2 style="margin-top:10px">${esc(GIRO[compra.giro])}, ${esc(PAISES[compra.pais])}</h2><p class="sec num">${r.id}, a las ${r.fecha_hora.slice(11, 16)}</p></div><div class="s-g s-${z}">${anillo(r.score, 132)}${estado(r.estado)}</div></div>
    <p class="sec num" style="margin-top:12px">Le quedaban ${usd(r.disponible)} de límite este mes.${r.estado === 'rechazada' ? ' No le alcanza, así que se rechaza aunque el score sea bajo.' : ''} ${cita(r.regla)}</p>
    <div class="bloque"><h2>Score de fraude</h2>${escala(r.score)}</div>
    ${E.racha.length > 1 ? `<div class="bloque"><h2>Compras de esta prueba</h2><ol class="racha" reversed>${E.racha.map(x => `<li><span class="num">${x.hora}</span><span>${esc(x.que)}</span><b class="num">${x.score.toFixed(4)}</b>${estado(x.estado)}</li>`).join('')}</ol><button class="btn" data-borra style="margin-top:14px">Borrar y empezar de nuevo</button></div>` : ''}
    <div class="bloque"><h2>Qué movió el score</h2><div id="s-z"><p class="sec chico" style="margin-top:12px">${ico('gira', 'gira')} Calculando las razones</p></div></div>
    <div class="bloque firma cuarto" id="s-g">${escena('guard', 'calcular')}<div><h3>Guard</h3><p>Estoy cambiando los datos de la compra uno por uno para ver cuáles movieron el score.</p></div></div>
    <div class="bloque"><h2>De dónde salió cada dato</h2><p class="sec" style="margin-top:6px">Con la compra llegaron ${de('compra').length} de las 35 variables. TallyGuard completó las otras ${35 - de('compra').length}.</p><div class="orig">${ORIGENES.map(([o, t, d]) => `<section><h3>${t}</h3><p class="chico sec">${d}</p><dl class="kv">${de(o).map(x => `<dt>${VARIABLE[x.variable][0]}</dt><dd>${esc(VARIABLE[x.variable][1](x.valor))}</dd>`).join('')}</dl></section>`).join('')}</div></div>`;
  };
  const guard = (id, clip, texto, citas) => { const g = $('#s-g'); if (R.dataset.id === id && g) g.innerHTML = `${escena('guard', clip)}<div><h3>Guard</h3><p>${texto}</p><div class="cits">${citas.map(cita).join('')}</div></div>`; };
  const razones = async r => {
    const s = r.score.toFixed(3), z = zona(r.score);
    try {
      const { base, fac } = await explicar(r.id); if (!v.isConnected || R.dataset.id !== r.id) return;
      $('#s-z').innerHTML = `<p class="sec chico" style="margin-top:4px">Una compra típica del 31 de diciembre parte de ${base.toFixed(3)}. Cada razón multiplica (×) o divide (÷) los momios de fraude.</p>${factores(fac, true)}`;
      const sube = fac.find(x => x.e > 0 && !x.n.startsWith('Las otras')), porque = sube ? ` Lo que más lo subió: ${esc(sube.n[0].toLowerCase() + sube.n.slice(1))} (${esc(sube.v)}).` : '';
      if (r.estado === 'rechazada') guard(r.id, 'espera', `El score es ${s}, pero el monto rebasa lo que le queda de límite. No se cobró.`, ['F-5']);
      else if (z === 'aprobar') guard(r.id, 'espera', `La dejo pasar. Su score es ${s} y se revisa desde ${UMBRAL.revision.toFixed(3)}.`, ['F-1']);
      else guard(r.id, z === 'bloquear' ? 'leer' : 'modelo', `${z === 'bloquear' ? `La detuve de forma temporal: su score llegó a ${s}.` : `La mandé a revisión: su score es ${s}.`}${porque}`, ['F-1', 'F-4']);
    } catch (e) {
      console.error(e); if (!v.isConnected || R.dataset.id !== r.id) return;
      $('#s-z').innerHTML = '<p style="margin-top:12px">No hay razones para esta compra.</p>';
      guard(r.id, 'falla', `No pude calcular las razones. El score de ${s} sí es del modelo.`, ['F-4', 'A-4']);
    }
  };
  const recarga = async () => { clientes = await pide('clientes'); };
  f.onsubmit = async e => {
    e.preventDefault(); const b = $('#s-ir'), en = C.canal.value;
    const compra = { cliente: C.cliente.value, monto: +C.monto.value, giro: C.giro.value, pais: C.pais.value, canal: en, fecha_hora: C.fecha_hora.value, ...(en === 'In-store' ? { chip: C.chip.checked, nip: C.nip.checked } : en === 'Online' ? { dispositivo: C.dispositivo.value, navegador: C.navegador.value } : {}) };
    b.disabled = true;
    try {
      const r = await pide('compras', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(compra) }); if (!v.isConnected) return;
      UMBRAL.revision = r.umbral; UMBRAL.bloqueo = r.umbral_bloqueo; R.dataset.id = r.id;
      E.racha.unshift({ hora: r.fecha_hora.slice(11, 16), que: `${usd(compra.monto)}, ${GIRO[compra.giro]}, ${PAISES[compra.pais]}`, score: r.score, estado: r.estado });
      C.fecha_hora.value = mas(compra.fecha_hora, MINUTOS); pinta(r, compra); razones(r);
      if (innerWidth <= 1000) R.scrollIntoView();
    } catch (error) { console.error(error); if (v.isConnected) R.innerHTML = '<p class="vacio" role="alert"><b>La compra no se calificó</b>El modelo o la base de datos no respondió. No hay score que mostrar. Intenta de nuevo.</p>'; }
    finally { b.disabled = false; }
  };
  C.canal.onchange = canal;
  C.cliente.onchange = async () => { E.cliente = C.cliente.value; E.racha = []; R.dataset.id = ''; try { await recarga(); } catch (e) { console.error(e); } if (v.isConnected) { reloj(); vacio(); } };
  v.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ej) pon(EJEMPLOS[b.dataset.ej][1]);
    else if ('borra' in b.dataset) {
      b.disabled = true;
      try { await pide(`clientes/${E.cliente}/simuladas`, { method: 'DELETE' }); await recarga(); if (!v.isConnected) return; E.racha = []; R.dataset.id = ''; reloj(); vacio(); }
      catch (error) { console.error(error); b.disabled = false; b.textContent = 'No se borraron. Intentar de nuevo'; }
    }
  };
  E.racha = []; pon(EJEMPLOS[1][1]); reloj(); vacio();
}

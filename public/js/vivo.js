// Compras en vivo: la página hace de terminales y la API decide cada compra, como en un banco.
// Qué compra es un ataque solo lo sabe esta página. La API nunca lo recibe.
import { $, $$, esc, ico, cita, estado, anillo, aviso } from './ui.js';
import { UMBRAL, zona } from './datos.js';
import { GIRO, PAIS, CANAL, usd, pide, explicar, yaExplicada } from './alertas.js';
import { escala, factores } from './vistas.js';

const PAUSA = 1500, VISIBLES = 80;
const azar = (a, b) => a + Math.random() * (b - a), uno = l => l[Math.floor(Math.random() * l.length)], centavos = n => Math.max(1, Math.round(n * 100) / 100);
// Compras de todos los días. Los montos típicos son las medianas del historial de los clientes, en dólares.
const DIARIAS = [['Grocery & Supermarket', 30, 'In-store'], ['Restaurant & Dining', 31, 'In-store'], ['Gas Station', 23, 'In-store'], ['Healthcare & Pharmacy', 84, 'In-store'], ['Clothing & Apparel', 45, 'In-store'], ['Online Retail', 56, 'Online'], ['Entertainment & Streaming', 17, 'Mobile App']];
const enLinea = { canal: 'Online', dispositivo: 'Desktop', navegador: 'Chrome' };
const ATAQUES = {
  prueba: { t: 'Probar una tarjeta robada', d: 'Ocho compras de uno a tres dólares para ver si la tarjeta sirve, y después una grande.', compras: c => [...Array.from({ length: 8 }, () => ({ ...enLinea, giro: 'Online Retail', pais: 'USA', monto: centavos(azar(1, 3)) })), { ...enLinea, giro: 'Electronics & Technology', pais: 'USA', monto: centavos(Math.max(400, c.compra_promedio * 8)) }] },
  viaje: { t: 'Dos países en minutos', d: 'La tarjeta aparece en Nigeria minutos después de una compra normal en Estados Unidos.', compras: c => [{ giro: 'Restaurant & Dining', pais: 'USA', canal: 'In-store', chip: true, nip: true, monto: centavos(azar(20, 50)), normal: true }, ...[3, 5].map(n => ({ giro: 'Electronics & Technology', pais: 'Nigeria', canal: 'In-store', monto: centavos(c.compra_promedio * n) }))] },
  vaciado: { t: 'Vaciar la tarjeta', d: 'Seis compras grandes en línea, cada una por la cuarta parte del límite.', compras: c => Array.from({ length: 6 }, () => ({ ...enLinea, giro: 'Electronics & Technology', pais: 'USA', monto: centavos(c.limite * .25) })) },
};
// Todo lo de esta visita. Sobrevive al cambiar de vista; la compra enviada queda en la base de datos.
const E = { corre: false, turno: 0, reloj: 0, cola: [], filas: [], verdad: new Map(), casos: [], total: null, tab: 'casos', sel: null, abierto: false, ultima: null };
const enviar = (ruta, cuerpo) => pide(ruta, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) });
const hora = f => f.slice(11, 16);
const DETENIDA = ['en_revision', 'bloqueada', 'rechazada', 'fraude'];

export async function vivo(v) {
  const cab = '<div class="cab"><div><h1>Compras en vivo</h1><p>Esta página hace de terminales. Cada compra llega a la API, que la aprueba, la manda a revisión, la bloquea o la rechaza por límite. No hay dinero ni clientes reales.</p></div><a class="btn" href="#fraude">Volver a la bandeja</a></div>';
  v.innerHTML = `<div class="app">${cab}<p class="sec" aria-live="polite">${ico('gira', 'gira')} Conectando con el banco</p></div>`;
  const recarga = async () => { [E.total, E.casos] = await Promise.all([pide('operacion'), pide('casos')]); };
  let clientes;
  try { [clientes] = await Promise.all([pide('clientes'), recarga()]); } catch (e) {
    console.error(e); if (!v.isConnected) return;
    v.innerHTML = `<div class="app">${cab}<p class="vacio" role="alert"><b>No se pudo abrir la base de clientes</b>Sin ella no se puede autorizar ninguna compra.<br><button class="btn" data-otra style="margin-top:16px">Intentar de nuevo</button></p></div>`;
    $('[data-otra]', v).onclick = () => vivo(v); return;
  }
  if (!v.isConnected) return;
  // El reloj simulado sigue después de la última compra guardada; si no hay simuladas, abre a las 9 del día siguiente.
  // Las fechas no llevan zona horaria.
  const reloj = () => {
    const ultima = Math.max(...clientes.map(c => Date.parse(c.ultima_compra.slice(0, 19) + 'Z'))), dia = 864e5;
    E.reloj = clientes.some(c => c.simuladas) ? ultima : (Math.floor(ultima / dia) + 1) * dia + 9 * 36e5;
  };
  reloj();
  v.innerHTML = `<div class="app">${cab}
    <div class="acc" id="v-ctl"><button class="btn pri" data-corre></button><button class="btn" data-reenvia>Reenviar la última</button><button class="btn" data-borra>Reiniciar la demo</button></div>
    <div class="ataques" role="group" aria-label="Lanzar un ataque">${Object.entries(ATAQUES).map(([k, a]) => `<div><h3>${a.t}</h3><p class="chico sec">${a.d}</p><button class="btn" data-ataque="${k}">Lanzar</button></div>`).join('')}</div>
    <div id="v-n"></div>
    <div class="md" style="margin-top:28px"><div class="izq"><div class="herr"><div class="tabs" role="group" aria-label="Filtrar"><button data-tab="casos"></button><button data-tab="todas">Últimas compras</button></div></div><ul class="bandeja" id="v-l"></ul></div><section class="der-p" id="v-d"></section></div></div>`;

  const numeros = () => {
    const t = E.total, A = [...E.verdad.values()], mal = A.filter(x => x.ataque), parado = mal.filter(x => DETENIDA.includes(x.estado)).length;
    $('#v-n').innerHTML = `<div class="cifras">${[[t.compras, 'compras'], [t.aprobadas, 'aprobadas'], [t.en_revision, 'en revisión'], [t.bloqueadas, 'bloqueadas'], [t.rechazadas, 'rechazadas por límite'], [t.fraudes_confirmados, 'fraudes confirmados'], [t.falsas_alarmas, 'falsas alarmas'], ...(t.ms_p95 === null ? [] : [[`${Math.round(t.ms_p95)} ms`, '95 de cada 100 tardan menos']])].map(([n, x]) => `<div><b class="num">${n}</b><span>${x}</span></div>`).join('')}</div>
    ${mal.length ? `<p class="nota-p">De las ${mal.length} compras de ataque de esta visita, ${parado} no pasaron directo y <b>${mal.length - parado} se aprobaron solas</b>. De las ${A.length - mal.length} normales, ${A.filter(x => !x.ataque && DETENIDA.includes(x.estado)).length} se detuvieron. Los ataques son inventados por esta página: sirven para ver el proceso, no para medir al modelo.</p>` : ''}`;
    const b = $('[data-corre]', v); b.innerHTML = E.corre ? 'Pausar' : `${ico('ir')}Empezar`; b.setAttribute('aria-pressed', E.corre);
    $('[data-reenvia]', v).disabled = !E.ultima;
    $('[data-tab=casos]', v).textContent = `Por resolver (${E.casos.length === 200 ? '200 o más' : E.casos.length})`;
  };
  const lista = () => {
    $$('[data-tab]', v).forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === E.tab));
    const caja = $('#v-l'), alto = caja.scrollTop, foco = document.activeElement?.closest('#v-l [data-id]')?.dataset.id, L = E.tab === 'casos' ? E.casos : E.filas;
    caja.innerHTML = L.map(c => `<li><button data-id="${c.id}" aria-current="${c.id === E.sel}"><i class="s-${zona(c.score)}">${anillo(c.score, 42)}</i><b>${esc(GIRO[c.giro])}</b><span class="m num">${usd(c.monto)}</span><span class="d num">${hora(c.fecha_hora)}, ${esc(PAIS[c.pais] ?? c.pais)}</span><span class="d">${estado(c.estado)}</span></button></li>`).join('')
      || `<li class="vacio">${E.tab === 'casos' ? '<b>Nada por resolver</b>Aquí llegan las compras en revisión y las bloqueadas.' : '<b>Todavía no hay compras</b>Empieza la demo o lanza un ataque.'}</li>`;
    caja.scrollTop = alto; if (foco) $(`[data-id="${foco}"]`, caja)?.focus({ preventScroll: true });
  };
  const pinta = () => { numeros(); lista(); };

  /* ---------- el caso abierto ---------- */
  const QUE = {
    aprobada: 'Se cobró a la tarjeta.', en_revision: 'Aparta su dinero hasta que decidas.', bloqueada: 'Está detenida de forma temporal. No aparta dinero.', rechazada: 'No le alcanzaba el límite del mes.', fraude: 'Un analista confirmó que era fraude. No se cobró.',
  };
  const paso = d => {
    const x = d.datos;
    return `<li><b>${d.quien === 'sistema' ? 'TallyGuard' : 'Analista'}</b> ${estado(d.estado)} ${cita(d.regla)}<p class="chico sec num">${d.quien === 'sistema' ? `${esc(x.modelo)} ${esc(x.version)}, score ${x.score.toFixed(4)}, se revisa desde ${x.umbral.toFixed(3)} y se bloquea desde ${x.umbral_bloqueo.toFixed(3)}. Tenía ${usd(x.disponible)} disponibles. Tardó ${Math.round(x.ms)} ms.` : `Dijo que ${x.fraude ? 'sí era fraude' : 'era una compra legítima'}${x.vio_las_razones ? ', con las razones a la vista' : ', sin ver las razones'}.${d.estado === 'rechazada' ? ' El límite ya se había usado en otra compra, así que no se pudo cobrar.' : ''}`}</p></li>`;
  };
  const caso = async () => {
    const id = E.sel, D = $('#v-d'); $('.md', v).classList.toggle('abierto', E.abierto && !!id);
    if (!id) { D.innerHTML = '<p class="vacio"><b>Ninguna compra abierta</b>Elige una de la lista para ver qué se decidió y por qué.</p>'; return; }
    const sigue = () => v.isConnected && E.sel === id;
    let c; try { c = await pide(`compras/${id}`); } catch (e) { console.error(e); if (sigue()) D.innerHTML = '<button class="btn volver">Volver a la lista</button><p class="vacio" role="alert"><b>No se pudo abrir la compra</b>Quizá alguien reinició la demo.</p>'; return; }
    if (!sigue()) return;
    const abierta = ['en_revision', 'bloqueada'].includes(c.estado), real = E.verdad.get(id);
    D.innerHTML = `<button class="btn volver">${ico('atras')}Volver a la lista</button><div class="caso-cab"><div><p class="monto num">${usd(c.monto)}</p><h2 style="margin-top:10px">${esc(GIRO[c.giro])}, ${esc(PAIS[c.pais] ?? c.pais)}</h2><p class="sec num">${c.id}, ${c.cliente}, a las ${hora(c.fecha_hora)}. ${CANAL[c.canal]}.</p></div><div class="s-g s-${zona(c.score)}">${anillo(c.score, 132)}${estado(c.estado)}</div></div>
    <p style="margin-top:16px">${QUE[c.estado]}</p>
    ${abierta ? `<div class="acc" style="margin-top:16px"><button class="btn" data-fraude="0">${ico('ok')}Es legítima</button><button class="btn peligro" data-fraude="1">${ico('alto')}Confirmar fraude</button></div>` : real && c.es_fraude !== null ? `<p class="nota-p">En la simulación, esta compra ${real.ataque ? 'sí era parte de un ataque' : 'era normal'}.</p>` : ''}
    <div class="bloque"><h2>Score de fraude</h2>${escala(c.score)}</div>
    <div class="bloque"><h2>Qué movió el score</h2><div id="v-f" aria-live="polite"><p class="sec chico" style="margin-top:12px">${ico('gira', 'gira')} Calculando las razones</p></div></div>
    <div class="bloque"><h2>Bitácora</h2><p class="sec chico" style="margin-top:4px">Cada decisión queda anotada con el modelo, los límites y el tiempo que tardó.</p><ol class="bita">${c.decisiones.map(paso).join('')}</ol></div>`;
    const ya = yaExplicada(id), muestra = ({ base, fac }) => { $('#v-f').innerHTML = `<p class="sec chico" style="margin-top:4px">Una compra típica parte de ${base.toFixed(3)}. Cada razón multiplica (×) o divide (÷) los momios de fraude.</p>${factores(fac, true)}`; };
    if (ya) return muestra(ya);
    try { const r = await explicar(id); if (sigue() && $('#v-f')) muestra(r); }
    catch (e) { console.error(e); if (sigue() && $('#v-f')) $('#v-f').innerHTML = '<p style="margin-top:12px">No hay razones para esta compra. El score sí es del modelo.</p>'; }
  };

  /* ---------- las terminales ---------- */
  const normal = () => {
    const c = uno(clientes), [giro, monto, canal] = uno(DIARIAS);
    return { cliente: c.id, giro, canal, pais: 'USA', monto: centavos(monto * Math.exp(azar(-.8, .8))), ...(canal === 'In-store' ? { chip: true, nip: true } : canal === 'Online' ? { dispositivo: uno(['Mobile', 'Desktop']), navegador: uno(['Chrome', 'Safari']) } : {}) };
  };
  const cobrar = async ({ normal: _, ataque, ...datos }) => {
    E.reloj += azar(40, 80) * 1000;
    const compra = { ...datos, fecha_hora: new Date(E.reloj).toISOString().slice(0, 19), referencia: crypto.randomUUID() };
    let r; try { r = await enviar('compras', compra); } catch (e) {
      // Si se cortó la conexión no se sabe si se cobró. Con la misma referencia, reenviar es seguro.
      console.error(e); await new Promise(k => setTimeout(k, 1000)); r = await enviar('compras', compra);
    }
    UMBRAL.revision = r.umbral; UMBRAL.bloqueo = r.umbral_bloqueo; E.ultima = compra;
    const fila = { ...compra, id: r.id, score: r.score, estado: r.estado };
    E.filas.unshift(fila); E.filas.length = Math.min(E.filas.length, VISIBLES); E.verdad.set(r.id, { ataque, estado: r.estado });
    if (['en_revision', 'bloqueada'].includes(r.estado)) E.casos = [...E.casos, fila].sort((a, b) => a.estado.localeCompare(b.estado) || b.score - a.score);
    E.total = await pide('operacion');
  };
  // Un solo ciclo a la vez: el turno cambia al volver a entrar a la vista y el ciclo viejo se detiene.
  const turno = ++E.turno; let anda = false;
  const ciclo = async () => {
    if (anda) return; anda = true;
    while (v.isConnected && turno === E.turno && (E.corre || E.cola.length)) {
      const ataque = E.cola.length > 0, x = ataque ? E.cola.shift() : normal();
      try { await cobrar({ ...x, ataque: ataque && !x.normal }); } catch (e) {
        console.error(e); E.corre = false; E.cola = [];
        if (v.isConnected) { pinta(); aviso('La API no contestó. Las compras se detuvieron.'); } break;
      }
      if (!v.isConnected) break;
      pinta(); await new Promise(k => setTimeout(k, ataque ? 700 : PAUSA));
    }
    anda = false; if (!v.isConnected) E.corre = false;
  };

  v.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
    if ('corre' in D) { E.corre = !E.corre; if (E.corre) E.tab = E.casos.length ? E.tab : 'todas'; pinta(); ciclo(); }
    else if (D.ataque) {
      // Un cliente con límite suficiente para que el ataque se note.
      const c = uno(clientes.filter(x => x.limite >= 2000)); E.cola.push(...ATAQUES[D.ataque].compras(c).map(x => ({ cliente: c.id, ...x })));
      E.tab = 'todas'; pinta(); aviso(`Ataque en camino contra ${c.id}`); ciclo();
    }
    else if (D.tab) { E.tab = D.tab; E.abierto = false; $('.md', v).classList.remove('abierto'); lista(); }
    else if (D.id) { E.sel = D.id; E.abierto = true; lista(); caso(); if (innerWidth <= 820) $('.md', v).scrollIntoView(); }
    else if (b.matches('.volver')) { E.abierto = false; $('.md', v).classList.remove('abierto'); }
    else if (D.fraude) {
      const id = E.sel; $$('[data-fraude]', v).forEach(x => { x.disabled = true; });
      try {
        const c = await enviar(`compras/${id}/veredicto`, { fraude: D.fraude === '1' }), f = E.filas.find(x => x.id === id); if (f) f.estado = c.estado;
        // La cuenta de ataques detenidos usa la primera decisión, no la del analista.
        aviso(c.estado === 'rechazada' ? `${id}: legítima, pero ya no alcanza el límite` : `${id}: ${D.fraude === '1' ? 'fraude confirmado' : 'aprobada'}`);
      } catch (error) { console.error(error); aviso('No se guardó. Puede que otra persona ya la haya resuelto.'); }
      try { await recarga(); } catch (error) { console.error(error); }
      if (v.isConnected) { pinta(); if (E.sel === id) caso(); }
    }
    else if ('reenvia' in D) {
      b.disabled = true;
      try { const r = await enviar('compras', E.ultima); aviso(r.repetida ? `Es la misma compra (${r.id}). No se cobró otra vez.` : `Se cobró como nueva: ${r.id}`); }
      catch (error) { console.error(error); aviso('La API no contestó.'); }
      b.disabled = !E.ultima;
    }
    else if ('borra' in D) {
      if (!D.seguro) { D.seguro = 1; b.textContent = 'Sí, borrar todas las simuladas'; setTimeout(() => { delete D.seguro; b.textContent = 'Reiniciar la demo'; }, 5000); return; }
      E.corre = false; E.cola = []; b.disabled = true;
      try { await pide('simuladas', { method: 'DELETE' }); [clientes] = await Promise.all([pide('clientes'), recarga()]); Object.assign(E, { filas: [], verdad: new Map(), sel: null, abierto: false, ultima: null }); reloj(); }
      catch (error) { console.error(error); aviso('No se borraron. Intenta de nuevo.'); }
      b.disabled = false; if (v.isConnected) { pinta(); caso(); }
    }
  };
  pinta(); caso();
}

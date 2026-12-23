// Movimiento: sigue al sistema, pero la persona manda. Se guarda su elección.
const sis = matchMedia('(prefers-reduced-motion: reduce)'); let pref = null;
try { pref = localStorage.getItem('tg-mov'); } catch { /* sin almacenamiento: dura lo que la visita */ }
export const quieto = { get matches() { return pref ? pref === '0' : sis.matches; }, get sistema() { return sis.matches; }, get elegido() { return !!pref; } };
const marca = () => document.documentElement.classList.toggle('quieto', quieto.matches);
export function mueve(si) { pref = si ? '1' : '0'; try { localStorage.setItem('tg-mov', pref); } catch { /* igual */ } marca(); dispatchEvent(new Event('mov')); }
sis.addEventListener('change', () => { if (!pref) { marca(); dispatchEvent(new Event('mov')); } }); marca();

// Edificio de TallyGuard en la CDMX. El exterior son fotos proyectadas sobre un modelo 3D sencillo; por dentro, un cuarto dibujado por piso.
// Un solo escenario: la cámara va de estación en estación con el scroll.
import {
  DoubleSide,
  WebGLRenderer, Scene, PerspectiveCamera, Color, Vector3, Vector4, Matrix4, Quaternion, Euler, BufferGeometry, BufferAttribute, InstancedBufferAttribute, Mesh, InstancedMesh,
  MeshBasicMaterial, ShaderMaterial, BoxGeometry, PlaneGeometry, CylinderGeometry, CanvasTexture, LinearFilter, TextureLoader, SRGBColorSpace, MirroredRepeatWrapping, LinearMipmapLinearFilter, NoToneMapping, Texture, Group,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const PISO = 5.2, LOBBY = 7.4, PISOS = 12, ANCHO = 20, FONDO = 14;
const FRENTE = FONDO / 2, ALTO = LOBBY + PISOS * PISO;
export const base = n => n === 0 ? 0 : LOBBY + (n - 1) * PISO;      // altura del suelo del piso n
const ZC = 5, X0 = -ANCHO / 2 + .25, X1 = ANCHO / 2 - .25, XE = X0 + 2.48;   // plano de los cuartos, muros laterales y fin del elevador
const PROP = 3120 / 1328, cuarto = n => { const h = (n ? PISO : LOBBY) - .43; return { y: base(n) + (n ? .33 : .01), h, w: h * PROP, x0: X1 - h * PROP }; };
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), tramo = (p, a, b) => lim((p - a) / (b - a)), suave = t => t * t * (3 - 2 * t), mez = (a, b, t) => a + (b - a) * t;

/* ---------- mallas unidas: todo lo que no se mueve cabe en pocas llamadas de dibujo ---------- */
const _v = new Vector3(), _n = new Vector3(), _c = new Color();
class Masa {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
  // tinte(posición, normal) devuelve el sombreado horneado de ese vértice
  pon(g, m, color, tinte = () => 1, uv) {
    const P = g.attributes.position, N = g.attributes.normal, b = this.p.length / 3, r = _c.set(color).r, gg = _c.g, bb = _c.b;
    for (let k = 0; k < P.count; k++) {
      _v.fromBufferAttribute(P, k).applyMatrix4(m); _n.fromBufferAttribute(N, k).transformDirection(m); const s = tinte(_v, _n);
      this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(r * s, gg * s, bb * s);
      uv ? this.u.push(...uv(_v, _n)) : this.u.push(0, 0);
    }
    if (g.index) for (const k of g.index.array) this.i.push(b + k); else for (let k = 0; k < P.count; k++) this.i.push(b + k);
    return this;
  }
  caja(x, y, z, w, h, d, color, tinte, uv) { return this.pon(CUBO, _m.makeScale(w, h, d).setPosition(x, y + h / 2, z), color, tinte, uv); }
  suave(x, y, z, w, h, d, r, color, tinte = LUZ) { return this.pon(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), _m.makeTranslation(x, y + h / 2, z), color, tinte); }
  cierra(mat) {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.u), 2));
    g.setIndex(this.i); const m = new Mesh(g, mat); m.matrixAutoUpdate = false; return m;
  }
}
const _m = new Matrix4(), CUBO = new BoxGeometry(1, 1, 1);
const LUZ = (p, n) => .8 + .2 * Math.max(0, n.y) + .13 * Math.max(0, n.z) - .1 * Math.max(0, -n.y) + .03 * n.x;   // luz de interior horneada
const mat4 = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(sx, sy, sz));
const lienzo = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t; };

/* ---------- las tres fotos ---------- */
// piedra: color de las caras que la foto no alcanza a ver; fondo: cielo de arriba
const FOTOS = { dia: ['#bdb6aa', '#6f9fd6'], tarde: ['#8d7a74', '#7f9fd0'], noche: ['#4a4650', '#0b1c3f'] };
export const foto = h => h < 6 || h > 18.6 ? 'noche' : h < 7.4 || h > 17.1 ? 'tarde' : 'dia';
export const esNoche = h => foto(h) === 'noche';
// Cámara desde la que se tomó la foto (la misma de placa.mjs y foto/cam0.py)
const G = Math.PI / 180, FOTO = { t: [0, 36, 0], alto: 104, az: -24, el: -4, cx: .33, cy: -.02, as: 1680 / 720 }, RECORTE = new Vector4(1782 / 3120, 1 - 1218 / 1328, 634 / 3120, 1128 / 1328), ANGEL = [1124, 1400, 660, 1262];
// Franja de la foto donde va el video del tráfico: izquierda, ancho y alto (de 0 a 1, desde abajo). Sale de trafico.py
const AVENIDA = ['.230769', '.615385', '.361446'], TRAFICO = ['dia', 'noche'];
function camaraFoto() {
  const c = new PerspectiveCamera(28, FOTO.as, 1, 900), d = FOTO.alto / 2 / Math.tan(14 * G), [x, y, z] = FOTO.t; c.position.set(x + d * Math.sin(FOTO.az * G) * Math.cos(FOTO.el * G), y + d * Math.sin(FOTO.el * G), z + d * Math.cos(FOTO.az * G) * Math.cos(FOTO.el * G));
  c.lookAt(x, y, z); c.setViewOffset(1680, 720, -FOTO.cx * 840, FOTO.cy * 360, 1680, 720); c.updateMatrixWorld(); return c;
}

/* ---------- estaciones de cámara ---------- */
// t: punto que se mira; alto y ancho: metros que deben caber; az, el: giro y elevación en grados; cx, cy: dónde queda el punto en la pantalla (0 = centro)
const oficina = n => ({ t: [4.62, base(n) + 2.76, ZC], alto: 5.3, ancho: 9.5, az: 0, el: 0, cx: 0, cy: -.03, m: { t: [6.35, base(n) + 2.76, ZC], alto: 5.2, ancho: 4.7, cx: 0, cy: .41 } });
export const ESTACIONES = [
  { t: [0, ALTO * .5, 0], alto: 97, ancho: 150, az: -24, el: -4, cx: .53, cy: -.05, m: { alto: 150, ancho: 60, cx: .06, cy: -.37 } },
  { t: [0, ALTO * .5, 0], alto: 97, ancho: 120, az: -16, el: -3, cx: .38, cy: -.06, m: { alto: 122, ancho: 50, cx: .2, cy: -.28 } },
  { t: [1.75, 3.5, ZC], alto: 7.7, ancho: 14.9, az: 0, el: 0, cx: 0, cy: -.03, m: { t: [4.7, 3.4, ZC], alto: 6, ancho: 8.6, cx: 0, cy: .4 } },
  oficina(4), oficina(5), oficina(6), oficina(9),
  { t: [0, ALTO * .5, 0], alto: 99, ancho: 155, az: -27, el: -4, cx: .53, cy: -.05, m: { alto: 150, ancho: 60, cx: .06, cy: -.37 } },
];
// Cada clip y su lugar dentro del encuadre de su cuarto (izquierda, arriba y ancho en %). Los números salen de obra/mezcla.py.
export const CLIPS = [['guard', 'espera', 0, [47.431, 27.179, 20.683]], ['tally', 'espera', 0, [68.887, 22.445, 23.985]], ['guard', 'modelo', 4, [57.542, 8.659, 26.95]], ['guard', 'leer', 5, [57.853, 9.155, 26.545]], ['guard', 'escribir', 6, [57.536, 9.206, 26.351]], ['tally', 'calcular', 9, [55.906, 9.911, 29.63]]];
// Todos los pisos son modelos 3D con la luz ya calculada (obra/pisos.py). El segundo dato los voltea para que dos pisos iguales no se lean como copia.
const CUARTOS = { 0: 'recepcion', 4: 'fraude', 5: 'reglamento', 6: 'decision', 9: 'credito' };
const OTROS = { 1: ['boveda'], 2: ['mesa'], 3: ['monitoreo'], 7: ['consejo'], 8: ['mesa', 1], 10: ['monitoreo', 1], 11: ['consejo', 1], 12: ['mesa'] };

// Foto de cada piso: punto del ojo y rectángulo que cubre en el plano z = 5 (los mismos números que obra/cam_foto.py)
const OJO = n => n === 'recepcion' ? [11.6, 3.4, 20.5, 3.35] : Object.values(CUARTOS).includes(n) ? [12.6, 2.4, 15.5, 2.3] : [8.51, 2.4, 21, 2.3], FOTO_AN = 18.3, FOTO_AL = 18.3 * 1328 / 3120;

export function crear(lona, { hora, alCuadro, alMalo, alAvance }) {
  const movil = matchMedia('(max-width:820px)').matches, dprMax = Math.min(devicePixelRatio || 1, movil ? 2 : 1.75);
  const r = new WebGLRenderer({ canvas: lona, antialias: !(movil && dprMax >= 2), powerPreference: 'high-performance', stencil: false });   // con pantalla de celular densa, el suavizado extra no se nota y sí cuesta
  r.toneMapping = NoToneMapping; const esc = new Scene(), cam = new PerspectiveCamera(28, 1, 1, 1600); esc.background = new Color(FOTOS[foto(hora)][1]);

  /* ---- fotos proyectadas: cada punto del modelo toma el color que tenía en la foto, así la cámara se puede mover ---- */
  const c0 = camaraFoto(), vacia = new CanvasTexture(document.createElement('canvas')), par = () => ({ a: { value: vacia }, b: { value: vacia } }), tex = { ciudad: par(), torre: par(), angel: par() };
  const u = { k: { value: 0 }, t: { value: 0 }, PV: { value: new Matrix4().multiplyMatrices(c0.projectionMatrix, c0.matrixWorldInverse) }, E: { value: c0.position }, R: { value: RECORTE }, pa: { value: new Color() }, pb: { value: new Color() }, pd: { value: new Color(FOTOS.dia[0]) }, luz: { value: 0 } };
  const calle = { v: { value: vacia }, kv: { value: 0 } };
  const SAL = '\n#include <colorspace_fragment>\n}';
  // Torre: foto donde la cámara original la veía de frente; piedra lisa en las demás caras y al acercarse mucho
  const deTorre = (op, inst) => new ShaderMaterial({ transparent: !!op, uniforms: { ...u, ...tex.torre, op: op || { value: 1 } }, vertexShader: `${inst ? 'attribute vec3 centro;' : ''}uniform mat4 PV;uniform vec3 E;varying vec4 q;varying vec3 n;varying float v,d;void main(){${inst ? 'vec3 o=centro+position;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);' : 'vec3 o=position;vec4 w=modelMatrix*vec4(position,1.);'}q=PV*vec4(o,1.);n=normal;v=dot(normal,normalize(E-o));vec4 p=viewMatrix*w;d=-p.z;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform sampler2D a,b;uniform float k,op;uniform vec4 R;uniform vec3 pa,pb,pd;uniform float luz;varying vec4 q;varying vec3 n;varying float v,d;void main(){vec2 s=((q.xy/q.w*.5+.5)-R.xy)/R.zw;vec3 c=mix(texture2D(a,s).rgb,texture2D(b,s).rgb,k),p=mix(mix(pa,pb,k),pd,luz)*(.62+.3*max(n.z,0.)+.2*max(n.y,0.));${inst ? '' : 'c=mix(c,p,1.-smoothstep(22.,60.,d));'}gl_FragColor=vec4(mix(p,c,smoothstep(.03,.12,v)),op);${SAL}` });
  // Ciudad: un telón detrás de la torre que se acerca un poco abajo, donde está la avenida
  const lejos = y => 228 - 26 * suave(lim((.38 - y) / .4));   // distancia del telón según la altura en la foto
  const telon = (() => {
    const NX = 72, NY = 60, p = [], uv = [], ix = [], A = new Vector3(), dir = new Vector3(), eje = c0.getWorldDirection(new Vector3());
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const x = mez(-.5, 1.5, i / NX), y = j < 24 ? mez(-.12, .4, j / 24) : mez(.4, 2.1, (j - 24) / (NY - 24)); A.set(x * 2 - 1, y * 2 - 1, .5).unproject(c0); dir.copy(A).sub(c0.position).normalize(); const l = lejos(y) / dir.dot(eje); A.copy(c0.position).addScaledVector(dir, l); p.push(A.x, A.y, A.z); uv.push(x, y); if (i && j) { const c = j * (NX + 1) + i; ix.push(c - NX - 2, c - NX - 1, c, c - NX - 2, c, c - 1); } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(ix);
    // Las copas se mecen apenas: solo se mueve lo que es verde o morado y está abajo
    const m = new Mesh(g, new ShaderMaterial({ depthWrite: false, uniforms: { ...u, ...tex.ciudad, ...calle }, vertexShader: 'varying vec2 s;void main(){s=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform sampler2D a,b,v;uniform float k,t,kv;varying vec2 s;vec3 f(vec2 x){return mix(texture2D(a,x).rgb,texture2D(b,x).rgb,k);}float hoja(vec3 c){float m=max(c.r,max(c.g,c.b))+.004;return smoothstep(.0,.16,max(c.g-c.b*1.25,min(c.r,c.b)*.96-c.g)/m);}void main(){vec3 c=f(s);if(s.y<.2){vec2 x=s+vec2(sin(t*1.5+s.x*150.+s.y*40.)+.5*sin(t*2.7+s.x*320.),.6*sin(t*1.9+s.x*210.))*.00042*smoothstep(.2,.12,s.y);vec3 e=f(x);c=mix(c,e,hoja(c)*hoja(e));}if(kv>0.){vec2 z=(s-vec2(${AVENIDA[0]},0.))/vec2(${AVENIDA[1]},${AVENIDA[2]});float m=kv*smoothstep(0.,.03,z.x)*smoothstep(1.,.97,z.x)*smoothstep(1.,.86,z.y);if(m>0.){vec3 y=texture2D(v,z).rgb;y=mix(y/12.92,pow((y+.055)/1.055,vec3(2.4)),step(.04045,y));vec3 j=abs(sqrt(y)-sqrt(c));c=mix(c,y,m*smoothstep(.03,.1,max(j.r,max(j.g,j.b))));}}float h=smoothstep(.955,.995,s.y);if(h>0.){vec2 x=vec2(s.x,.985);vec3 e=mix(textureLod(a,x,6.).rgb,textureLod(b,x,6.).rgb,k);c=mix(c,e*mix(1.,.72,smoothstep(1.,1.8,s.y)),h);}gl_FragColor=vec4(c,1.);${SAL}` }));
    m.renderOrder = 10; m.frustumCulled = false; esc.add(m); return m;   /* se pinta después de lo sólido: lo que tapa el edificio no se calcula */
  })();
  // El Ángel va aparte, a la misma distancia que el pedazo de glorieta donde se apoya: la base no se despega del suelo al girar
  { const [x0, x1, y0, y1] = ANGEL, eje = c0.getWorldDirection(new Vector3()), z = lejos(1 - 1235 / 1328), p = [], e = (x, y) => { const A = new Vector3(x / 1560 - 1, 1 - y / 664, .5).unproject(c0).sub(c0.position); A.multiplyScalar(z / A.dot(eje)).add(c0.position); p.push(A.x, A.y, A.z); }; e(x0, y1); e(x1, y1); e(x1, y0); e(x0, y0);
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...u, ...tex.angel }, vertexShader: 'varying vec2 s;void main(){s=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform sampler2D a,b;uniform float k;varying vec2 s;void main(){gl_FragColor=mix(texture2D(a,s),texture2D(b,s),k);${SAL}` })); m.renderOrder = -9; m.frustumCulled = false; esc.add(m); }
  const dentro = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });

  /* ---- la torre ---- */
  const marco = new Masa(), BL = '#ffffff';
  for (const s of [-1, 1]) marco.caja(s * (ANCHO / 2 - .1), LOBBY, 0, .12, PISOS * PISO, FONDO - .3, BL).caja(s * (ANCHO / 2 - .1), .2, 0, .1, LOBBY - .3, FONDO - 1.6, BL); marco.caja(0, 0, -FRENTE + .1, ANCHO, ALTO, .12, BL);
  for (let n = 1; n <= PISOS; n++) marco.caja(0, base(n) - .1, 0, ANCHO + .5, .42, FONDO + .5, BL);
  for (const s of [-1, 1]) { for (let i = 0; i <= 7; i++) marco.caja(s * (ANCHO / 2 + .12), LOBBY, -FRENTE + i * 2, .5, PISOS * PISO, .16, BL); for (const z of [-FRENTE + .4, FRENTE - .4]) marco.caja(s * (ANCHO / 2 - .4), 0, z, .8, LOBBY, .8, BL); }
  marco.caja(0, ALTO - .1, 0, ANCHO + .9, .7, FONDO + .9, BL).caja(0, ALTO + .6, 0, 17, 5.2, 9, BL).caja(0, ALTO + 5.8, 0, 17.6, .35, 9.6, BL);
  for (const s of [-1, 1]) marco.caja(s * (ANCHO / 2 + .2), ALTO + .6, 0, .3, 1.1, FONDO + .6, BL); for (const z of [-1, 1]) marco.caja(0, ALTO + .6, z * (FRENTE + .2), ANCHO + .6, 1.1, .3, BL);
  const mMarco = deTorre(); esc.add(marco.cierra(mMarco));
  const antena = new Mesh(new CylinderGeometry(.05, .14, 5, 6), new MeshBasicMaterial({ color: '#7d828c' })); antena.position.set(-.4, ALTO + 8, -2); esc.add(antena);
  // Marquesina de cobre: se desvanece al entrar
  const uMar = { value: 1 }, marq = new Mesh(new BoxGeometry(20.4, .8, 3.6), deTorre(uMar)); marq.geometry.translate(0, 6.15, 8.8); esc.add(marq);

  // Banqueta: solo hace falta de cerca, donde la foto ya no alcanza
  const mBan = new MeshBasicMaterial({ transparent: true, opacity: 0 }), ban = new Mesh(new BoxGeometry(70, .3, 26), mBan); ban.position.set(0, -.16, FRENTE + 12.8); esc.add(ban);

  // Frente que se abre como cortina
  const COLS = 10, NP = COLS * PISOS, conCentros = (g, l) => { g.setAttribute('centro', new InstancedBufferAttribute(new Float32Array(l.flat()), 3)); return g; }, cF = [], cA = [], cL = [];
  for (let n = 1; n <= PISOS; n++) for (let c = 0; c <= COLS; c++) { const y = base(n) + PISO / 2 + .1; cA.push([-ANCHO / 2 + c * 2, y, FRENTE + .12]); if (c < COLS) cF.push([-ANCHO / 2 + c * 2 + 1, y, FRENTE - .1]); } for (let c = 0; c < 6; c++) cL.push([-8.5 + c * 3.4, LOBBY / 2, FRENTE + .1]);
  const mPan = deTorre(null, true), frente = new InstancedMesh(conCentros(new BoxGeometry(1.9, PISO - .42, .12), cF), mPan, NP), aletas = new InstancedMesh(conCentros(new BoxGeometry(.16, PISO, .5), cA), mPan, NP + PISOS), gl = new InstancedMesh(conCentros(new BoxGeometry(3.4, LOBBY, .1), cL), mPan, 6);
  for (const o of [frente, aletas, gl]) o.frustumCulled = false; esc.add(frente, aletas, gl);
  let abierto = -1;
  function abre(a) {
    if (Math.abs(a - abierto) < .0004) return; abierto = a; uMar.value = 1 - suave(tramo(a, .45, .8)); marq.visible = uMar.value > .01; let k = 0, j = 0;
    for (let n = 1; n <= PISOS; n++) { const t = suave(tramo(a, (PISOS - n) / PISOS * .55, (PISOS - n) / PISOS * .55 + .45));
      for (let c = 0; c <= COLS; c++) { const s = c < COLS / 2 ? -1 : 1, x0 = -ANCHO / 2 + c * 2, y = base(n) + PISO / 2 + .1, borde = s * (ANCHO / 2 + .05), kx = 1 - t;
        aletas.setMatrixAt(j++, _m.makeTranslation(mez(x0, borde + s * .06 * (COLS - Math.abs(c - 5)) * .5, t), y, FRENTE + .12 + t * .25));
        if (c < COLS) { const sx = c < COLS / 2 ? -1 : 1; frente.setMatrixAt(k++, _m.makeScale(Math.max(kx, .0001), t > .995 ? .0001 : 1, 1).setPosition(mez(x0 + 1, sx * ANCHO / 2, t), y, FRENTE - .1)); } } }
    const t = suave(tramo(a, .5, 1)); for (let c = 0; c < 6; c++) { const s = c < 3 ? -1 : 1; gl.setMatrixAt(c, _m.makeScale(Math.max(1 - t, .0001), 1, 1).setPosition(mez(-8.5 + c * 3.4, s * (ANCHO / 2 + .1), t), LOBBY / 2, FRENTE + .1)); } gl.visible = t < .995;
    frente.instanceMatrix.needsUpdate = aletas.instanceMatrix.needsUpdate = gl.instanceMatrix.needsUpdate = true;
  }

  /* ---- interiores: luz horneada en los vértices, sin costo por cuadro ---- */
  const d = new Masa(), ZF = -2.4, dentroG = new Group(); dentroG.visible = false; esc.add(dentroG);   // con el frente cerrado, nada de adentro se dibuja
  const MURO = '#eeebe4';
  const piso = (y, col, z0 = ZF) => { const g = new PlaneGeometry(X1 - X0, FRENTE - z0, 16, 10); d.pon(g, mat4(0, y, (FRENTE + z0) / 2, 1, 1, 1, 0, -Math.PI / 2), col, p => .8 + .2 * lim((p.z - z0) / 6) ); };
  const techo = (y, z0 = ZF, focos = true) => { d.pon(new PlaneGeometry(X1 - X0, FRENTE - z0), mat4(0, y, (FRENTE + z0) / 2, 1, 1, 1, 0, Math.PI / 2), '#f1eee8', () => .93); if (focos) for (let x = -6; x <= 8; x += 3.5) d.caja(x, y - .05, 1, 1.9, .04, .16, '#ffffff', () => 1.1); };
  for (let n = 0; n <= PISOS; n++) {
    const y = base(n) + .33 * (n > 0), hh = (n ? PISO : LOBBY) - .43, top = base(n) + (n ? PISO : LOBBY) - .11;
    piso(y + .005, '#bfc1c5'); techo(top + .06, ZF, false);
    for (const s of [-1, 1]) d.pon(new PlaneGeometry(FRENTE - ZF, hh), mat4(s * X1, y + hh / 2, (FRENTE + ZF) / 2, 1, 1, 1, -s * Math.PI / 2), MURO, p => .8 + .13 * lim((p.z - ZF) / 7));
    // cubo del elevador
    d.caja(X0 + 1.2, y, ZF, 2.4, hh, .1, '#33426e', () => .95); d.caja(X0 + 2.4, y, (ZF + ZC + .2) / 2, .16, hh, ZC + .2 - ZF, '#f6f3ed', LUZ);
  }
  // Guard y Tally: un recorte con transparencia (escritorio, silla y sombra) parado dentro del cuarto 3D. El video trae el color arriba y la silueta abajo, y solo cambia la parte donde está el agente.
  const cl = [], frentes = [];
  for (const n in CUARTOS) { const c = cuarto(+n), suyos = CLIPS.filter(x => x[2] === +n), un = { f: { value: vacia } };
    suyos.forEach(([q, k, , [x, y, w]], i) => { un['v' + i] = { value: vacia }; un['k' + i] = { value: 0 }; un['r' + i] = { value: new Vector4(x / 100, y / 100, w / 100, w / 100 * PROP) }; cl.push({ q, k, n: +n, v: un['v' + i], on: un['k' + i], video: null }); });
    const m = new Mesh(new PlaneGeometry(c.w, c.h), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: un, vertexShader: 'varying vec2 s;void main(){s=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D f;${suyos.map((_, i) => `uniform sampler2D v${i};uniform float k${i};uniform vec4 r${i};`).join('')}varying vec2 s;vec4 pon(vec4 c,sampler2D v,float k,vec4 r){vec2 z=(vec2(s.x,1.-s.y)-r.xy)/r.zw,o=min(z,1.-z);float m=k*smoothstep(.006,.024,min(o.x,o.y));if(m<=0.)return c;float a=clamp((texture2D(v,vec2(z.x,.5-z.y*.5)).g-.02)/.96,0.,1.);return mix(c,vec4(texture2D(v,vec2(z.x,1.-z.y*.5)).rgb,a),m);}void main(){vec4 c=texture2D(f,s);${suyos.map((_, i) => `c=pon(c,v${i},k${i},r${i});`).join('')}if(c.a<.004)discard;gl_FragColor=c;}` }));
    m.position.set(c.x0 + c.w / 2, c.y + c.h / 2, ZC); m.renderOrder = 2; m.visible = false; dentroG.add(m); frentes.push([CUARTOS[n], m]); }
  // Pantallas de los pisos: ocho tableros en un solo lienzo; las gráficas avanzan solo cuando se ven
  const TAB = 8, tableros = lienzo(1024, 320, () => {}), cT = tableros.image.getContext('2d'); tableros.generateMipmaps = true;
  function pintaTableros(t) { const c = cT, on = (k, i) => .5 + .5 * Math.sin(i * 1.7 + k * 2.3 + t * .35) * Math.cos(i * .63 + k + t * .21);
    for (let k = 0; k < TAB; k++) { c.save(); c.translate(k % 4 * 256, (k >> 2) * 160); c.beginPath(); c.rect(0, 0, 256, 160); c.clip(); c.fillStyle = '#13244c'; c.fillRect(0, 0, 256, 160); c.fillStyle = '#7f9bd6'; c.fillRect(16, 14, 70, 6); c.fillStyle = '#3f5b97'; c.fillRect(16, 25, 44, 4); c.lineWidth = 3; c.lineJoin = 'round';
      if (k === 0 || k === 3) { c.strokeStyle = '#27407a'; c.lineWidth = 1.5; for (let y = 50; y < 150; y += 24) { c.beginPath(); c.moveTo(16, y); c.lineTo(240, y); c.stroke(); } c.beginPath(); for (let i = 0; i <= 14; i++) c.lineTo(16 + i * 16, 138 - i * 4.6 - 26 * on(k, i)); c.strokeStyle = k ? '#7fe0b0' : '#7fb4ff'; c.lineWidth = 4; c.stroke(); c.lineTo(240, 150); c.lineTo(16, 150); c.globalAlpha = .18; c.fillStyle = c.strokeStyle; c.fill(); }
      else if (k === 1 || k === 4) for (let i = 0; i < 11; i++) { const h = 20 + 74 * on(k, i); c.fillStyle = i === 8 ? '#f0b25a' : '#5f95ec'; c.fillRect(18 + i * 20.500, 148 - h, 13, h); }
      else if (k === 2 || k === 5) { const p = Array.from({ length: 9 }, (_, i) => [34 + (i * 83 + k * 31) % 190, 52 + (i * 47 + k * 13) % 88]); c.strokeStyle = '#4a72c0'; c.lineWidth = 2; for (let i = 1; i < 9; i++) for (const j of [i - 1, i >> 1]) { c.beginPath(); c.moveTo(...p[i]); c.lineTo(...p[j]); c.stroke(); } p.forEach(([x, y], i) => { const m = i === 5; c.fillStyle = m ? '#ff6a50' : '#a9ccff'; c.beginPath(); c.arc(x, y, m ? 7 + 2 * Math.sin(t * 3) : 5, 0, 7); c.fill(); }); }
      else if (k === 6) { for (let y = 0; y < 13; y++) for (let x = 0; x < 28; x++) if (Math.sin(x * .55 + 1) * Math.cos(y * .5 - x * .13) + .35 * Math.sin(y * 1.1 + x * .31) > .12) { c.fillStyle = '#6fa0ee'; c.fillRect(18 + x * 8, 42 + y * 8.500, 4.500, 4.500); } c.fillStyle = '#f0b25a'; for (const [x, y] of [[70, 84], [150, 70], [196, 110]]) { c.globalAlpha = .55 + .45 * Math.sin(t * 2 + x); c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); } }
      else for (let i = 0; i < 7; i++) { c.fillStyle = i === 2 ? '#f0b25a' : '#5f95ec'; c.globalAlpha = .9; c.fillRect(16, 44 + i * 15, 8, 8); c.fillStyle = '#8fb0e6'; c.fillRect(34, 45 + i * 15, 60 + 70 * on(1, i), 5); c.fillStyle = '#4a69a8'; c.fillRect(196, 45 + i * 15, 42, 5); }
      c.restore(); } tableros.needsUpdate = true; }
  pintaTableros(0); const mTab = new MeshBasicMaterial({ map: tableros, side: DoubleSide, toneMapped: false }), mVid = new MeshBasicMaterial({ color: '#dcecff', transparent: true, opacity: .13, depthWrite: false, side: DoubleSide, toneMapped: false });
  const laminas = l => { const p = [], uv = [], ix = []; l.forEach(([P, k], i) => { P.forEach((q, j) => { p.push(...q); const u = j === 1 || j === 2, w = j > 1; uv.push((k % 4 + (u ? .996 : .004)) / 4, 1 - ((k >> 2) + (w ? .006 : .994)) / 2); }); const b = i * 4; ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }); const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(ix); return g; };
  const modelos = {}; for (const n in CUARTOS) modelos[CUARTOS[n]] = [[+n, 0]]; for (const n in OTROS) (modelos[OTROS[n][0]] ||= []).push([+n, OTROS[n][1]]);
  async function modelo(nombre) {
    const b = Uint8Array.from(atob((await (await fetch(`clips/nivel-${nombre}.json`)).json()).b), x => x.charCodeAt(0)).buffer, n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + n;
    const g = new BufferGeometry(); g.setIndex(new BufferAttribute(new Uint32Array(b, o, h.i), 1)); o += h.i * 4; const mm = new Int16Array(b, o, h.v * 3), pos = new Float32Array(mm.length); for (let i = 0; i < pos.length; i++) pos[i] = mm[i] / 1000; o += h.v * 6 + (-(h.v * 6) & 3);
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('uv', new BufferAttribute(new Uint16Array(b, o, h.v * 2), 2, true));
    const grande = !movil && Object.values(CUARTOS).includes(nombre), [f, l] = await Promise.all([imagen(`foto-${nombre}${grande ? '' : '-m'}`), imagen(`nivel-${nombre}${movil ? '-m' : ''}`)]); if (fin) return f.dispose(), l.dispose(); f.anisotropy = 8;
    const [ex, ey, ez, cy] = OJO(nombre), m = deCuarto(f, l, new Vector3(ex, ey, ez), new Vector4(8.51 - FOTO_AN / 2, cy - FOTO_AL / 2, FOTO_AN, FOTO_AL)), gp = laminas(h.pan), gv = laminas(h.vid.map(P => [P, 0])), nuevos = [];
    for (const [piso, voltea] of modelos[nombre]) { const G = new Group(); G.add(new Mesh(g, m), new Mesh(gp, mTab)); if (h.vid.length) G.add(new Mesh(gv, mVid)); G.position.set(voltea ? X1 - .01 : XE + .01, base(piso) + (piso ? .345 : .02), 0); G.scale.x = voltea ? -.9988 : .9988; if (piso) G.scale.y = .9945;   // el techo claro queda justo debajo de la losa
      nuevos.push(G); }
    await sube(f, l); if (fin) return; dentroG.add(...nuevos); sucio = true;
  }
  // El piso toma el color de su foto. Donde la foto no alcanza a ver (detrás de una silla, por ejemplo) usa la luz calculada, que guarda en su transparencia qué puntos sí se ven.
  const deCuarto = (f, l, E, Q) => new ShaderMaterial({ side: DoubleSide, uniforms: { f: { value: f }, l: { value: l }, E: { value: E }, Q: { value: Q } }, vertexShader: 'uniform vec3 E;varying vec2 s;varying vec3 h;void main(){s=uv;float w=E.z-position.z;h=vec3(E.xy*w+(position.xy-E.xy)*(E.z-5.),w);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D f,l;uniform vec4 Q;varying vec2 s;varying vec3 h;void main(){vec4 c=texture2D(l,s);vec2 z=(h.xy/h.z-Q.xy)/Q.zw;vec3 p=texture2D(f,z).rgb;vec2 o=min(z,1.-z);gl_FragColor=vec4(mix(c.rgb,p,smoothstep(.62,.88,c.a)*step(0.,min(o.x,o.y))),1.);${SAL}` });
  dentroG.add(d.cierra(dentro));
  /* ---- la compra: una tarjeta que entra por la puerta y sube al piso de Guard ---- */
  const cara = lienzo(512, 324, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#1a5cf0'); g.addColorStop(1, '#0a3fb4'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#e9b765'; c.beginPath(); c.roundRect(44, 104, 78, 58, 10); c.fill(); c.fillStyle = '#ffffff'; c.font = '600 50px "Mona Sans",sans-serif'; c.fillText('$18,450', 42, 272); c.globalAlpha = .85; c.font = '500 28px "Mona Sans",sans-serif'; c.fillText('T-88214', 350, 62); });
  const tarj = new Group(); tarj.add(new Mesh(new RoundedBoxGeometry(1.62, 1.03, .05, 3, .025), new MeshBasicMaterial({ color: '#0a3a9c', toneMapped: false }))); { const f = new Mesh(new PlaneGeometry(1.58, .99), new MeshBasicMaterial({ map: cara, toneMapped: false })); f.position.z = .03; tarj.add(f); } dentroG.add(tarj);
  const cabina = new Mesh(new RoundedBoxGeometry(2, 3.4, 2.2, 3, .1), new MeshBasicMaterial({ color: '#dfe5ea', toneMapped: false })); { const l = new Masa(); l.caja(0, -1.6, 1.11, .035, 3.2, .02, '#7f8ca3', () => 1).caja(0, 1.4, 1.11, .9, .14, .02, '#c9a25a', () => 1); for (const q of [-1, 1]) l.caja(q * .93, -1.7, 1.08, .14, 3.4, .1, '#33426e', () => 1); l.caja(0, 1.6, 1.08, 2, .12, .1, '#33426e', () => 1); cabina.add(l.cierra(dentro)); } dentroG.add(cabina);

  /* ---- clips de los agentes ---- */
  const carga = new TextureLoader(); let sucio = true;
  // Las imágenes se abren fuera del hilo principal y se suben a la tarjeta de video de una en una, entre cuadro y cuadro: así ninguna traba el scroll.
  async function imagen(nombre) {
    let t; try { const b = await (await fetch(`clips/${nombre}.webp`)).blob(), i = await createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); t = new Texture(i); t.flipY = false; t.needsUpdate = true; } catch { t = await carga.loadAsync(`clips/${nombre}.webp`); }
    t.colorSpace = SRGBColorSpace; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = 4; return t;
  }
  const respira = () => new Promise(si => document.hidden ? setTimeout(si, 30) : requestAnimationFrame(() => setTimeout(si)));
  let fila = Promise.resolve(); const sube = (...ts) => fila = fila.then(async () => { for (const t of ts) { if (fin) return; await respira(); r.initTexture(t); t.image?.close?.(); } });
  async function delante(nombre) { const m = frentes.find(x => x[0] === nombre)?.[1]; if (!m) return; const t = await imagen(`frente-${nombre}`); if (fin) return t.dispose(); t.colorSpace = ''; t.anisotropy = 8; await sube(t); m.material.uniforms.f.value = t; m.visible = true; sucio = true; }
  const unPiso = n => { return Promise.all([modelo(n), delante(n)]).catch(e => console.info('Piso', n, e.message)); };
  // Textura de video sin la subida automática de Three: aquí se decide en qué cuadro se sube
  const deVideo = v => { v.width = v.videoWidth; v.height = v.videoHeight; const x = new Texture(v); x.minFilter = LinearFilter; x.generateMipmaps = false; x.needsUpdate = true; return x; };
  const escucha = (c, v) => { if (!v.requestVideoFrameCallback) { v.addEventListener('timeupdate', () => { c.nuevo = true; }); return; } const f = () => { c.nuevo = true; if (!fin) v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); };
  let turno = 0; function subeVideo(l) { for (let i = 0; i < l.length; i++) { const c = l[(turno + i) % l.length]; if (c.nuevo && c.anda) { c.nuevo = false; c.tex.needsUpdate = true; turno = (turno + i + 1) % l.length; return true; } } return false; }
  function video(c, si) {
    if (si && !c.video) { const v = document.createElement('video'); Object.assign(v, { crossOrigin: 'anonymous', muted: true, loop: true, playsInline: true, preload: 'auto' }); for (const [e, t] of [['webm', 'video/webm'], ['mp4', 'video/mp4']]) { const s = document.createElement('source'); s.src = `clips/a-${c.q}-${c.k}.${e}`; s.type = t; v.append(s); } c.video = v;
      v.addEventListener('playing', () => { if (c.viva) return; c.viva = true; c.tex = deVideo(v); const ya = () => { r.initTexture(c.tex); c.v.value = c.tex; c.on.value = 1; sucio = true; c.primero?.(); escucha(c, v); }; v.requestVideoFrameCallback ? v.requestVideoFrameCallback(ya) : setTimeout(ya, 120); });   /* se cambia al video hasta que ya hay un cuadro; si no, el agente parpadea */ }
    if (!c.video || c.anda === si) return; c.anda = si; si ? c.video.play().catch(() => { c.anda = false; c.primero?.(); }) : c.video.pause();
  }

  /* ---- hora: se carga solo la foto que toca y se funde con la anterior ---- */
  let look = '', mezcla = 1, turnoFoto = 0;
  async function pide(nombre) { const t = await imagen(nombre); t.wrapS = t.wrapT = MirroredRepeatWrapping; avanza(); return t; }
  async function ponHora(h) {
    const f = foto(h), v = ++turnoFoto; if (f === look) return; const ts = await Promise.all(['ciudad', 'torre', 'angel'].map(n => pide(`${n}-${f}`))); if (fin || v !== turnoFoto) return ts.forEach(t => t.dispose());
    await sube(...ts); if (fin || v !== turnoFoto) return ts.forEach(t => t.dispose()); const primera = !look; ['ciudad', 'torre', 'angel'].forEach((n, i) => { const p = tex[n], vieja = p.a.value; if (mezcla < 1 || !primera) p.a.value = p.b.value; if (vieja !== vacia && vieja !== p.a.value) vieja.dispose(); p.b.value = ts[i]; if (primera) p.a.value = ts[i]; });
    u.pa.value.copy(primera ? _c.set(FOTOS[f][0]) : u.pb.value); u.pb.value.set(FOTOS[f][0]); look = f; mezcla = u.k.value = primera || quieto ? 1 : 0; esc.background.set(FOTOS[f][1]); sucio = true;
  }

  // El sombreador convierte el color del video (Three no lo hace en un ShaderMaterial) y solo lo usa donde difiere de la foto.
  // Tráfico: un solo video, el de la hora actual; se pide con la portada ya visible y se detiene al entrar a los pisos
  let coche = null, kTraf = 0;
  function trafico(si, dt) {
    if (coche && coche.f !== look) { kTraf = Math.max(0, kTraf - dt / .5); calle.kv.value = kTraf; if (!kTraf || !coche.viva) { calle.v.value = vacia; suelta(coche); coche = null; } return; }
    if (si && !coche && TRAFICO.includes(look) && mezcla === 1) { const c = coche = { f: look }, v = c.v = document.createElement('video'); Object.assign(v, { crossOrigin: 'anonymous', muted: true, loop: true, playsInline: true, preload: 'auto' }); for (const [e, t] of [['webm', 'video/webm'], ['mp4', 'video/mp4']]) { const o = document.createElement('source'); o.src = `clips/trafico-${look}.${e}`; o.type = t; v.append(o); }
      v.addEventListener('playing', () => { if (c.viva || fin || coche !== c) return; c.viva = true; c.tex = deVideo(v); r.initTexture(c.tex); calle.v.value = c.tex; escucha(c, v); c.primero?.(); }); }
    if (!coche) return; if (coche.anda !== si) { const c = coche; c.anda = si; si ? c.v.play().catch(() => { c.anda = false; }) : c.v.pause(); }
    if (coche.viva && kTraf < 1) { kTraf = Math.min(1, kTraf + dt / 1.2); calle.kv.value = kTraf; sucio = true; }
  }
  const suelta = c => { c.v.pause(); c.v.replaceChildren(); c.v.load(); c.tex?.dispose(); };

  /* ---- cámara ---- */
  let W = 1, H = 1, nitidez = 1; const TAN = Math.tan(cam.fov / 2 * G);
  // En horizontal, el cuarto llena la pantalla: la orilla derecha queda justo en el muro y lo que sobre de alto se reparte entre las losas de arriba y abajo
  const llena = (n, as) => { const c = cuarto(n), alto = Math.min(Math.max(c.h * .995, c.w * (n ? .85 : .9) / as), (X1 - XE) * .99 / as); return { t: [X1 - (n ? .02 : .2) - alto * as / 2, c.y + c.h / 2, ZC], alto, ancho: 0, az: 0, el: 0, cx: 0, cy: 0 }; };
  const resuelve = (e, i) => { const as = W / H; if (as >= .95 && i > 1 && i < 7) e = llena([0, 4, 5, 6, 9][i - 2], as); const v = as < .95 && e.m ? { ...e, ...e.m } : e, alto = Math.max(v.alto, v.ancho / as); return { t: v.t, d: alto / 2 / TAN, az: v.az, el: v.el, cx: v.cx, cy: v.cy }; };
  let EST = [];
  function tam() { W = lona.clientWidth || 1; H = lona.clientHeight || 1; nitidez = Math.min(dprMax, Math.sqrt(5e6 / (W * H))); r.setPixelRatio(nitidez); r.setSize(W, H, false); cam.aspect = W / H; EST = ESTACIONES.map(resuelve); sucio = true; }
  const mira = new Vector3(); let mx = 0, my = 0;
  function camara(s, tiempo) {
    const i = Math.min(EST.length - 2, Math.floor(s)), a = EST[i], b = EST[i + 1], u = suave(lim(s - i)), dentroA = i >= 2 && i <= 5;
    const saca = dentroA ? 1 + .95 * Math.sin(Math.PI * u) : 1, dd = Math.exp(mez(Math.log(a.d), Math.log(b.d), u)) * saca, ks = Math.abs(a.d - b.d) > 40 ? lim((Math.log(dd) - Math.log(a.d)) / (Math.log(b.d) - Math.log(a.d))) : u;
    const corto = Math.abs(a.d - b.d) > 40 ? (a.d - dd) / (a.d - b.d) : u;   // el punto de mira se acerca al mismo ritmo que la distancia
    mira.set(mez(a.t[0], b.t[0], corto), mez(a.t[1], b.t[1], corto), mez(a.t[2], b.t[2], corto));
    // Dentro de las oficinas la cámara no sigue al mouse: marea
    const ajuste = lim(12 / dd, 0, 1), afuera = 1 - suave(tramo(s, 1.15, 1.6)) * (1 - suave(tramo(s, 6.4, 6.85))), azz = mez(a.az, b.az, u) + mx * afuera * 1.1 + Math.sin(tiempo * .14) * (1 - ajuste) * 1.3 + (dentroA ? Math.sin(Math.PI * u) * (i % 2 ? 4 : -4) : 0), ell = mez(a.el, b.el, u) - my * afuera * .7;
    cam.position.set(mira.x + dd * Math.sin(azz * G) * Math.cos(ell * G), Math.max(1.4, mira.y + dd * Math.sin(ell * G)), mira.z + dd * Math.cos(azz * G) * Math.cos(ell * G));
    cam.near = Math.max(.5, dd * .08); cam.far = 1700 + dd; cam.lookAt(mira); const cx = mez(a.cx, b.cx, ks), cy = mez(a.cy, b.cy, ks); cam.setViewOffset(W, H, -cx * W / 2, cy * H / 2, W, H); cam.updateMatrixWorld();
  }
  // recorrido de la tarjeta: calle, puerta, elevador, piso 4, 5 y 6
  const PX = 6.9, PT = [[1.0, -26, 1.5, 15], [1.55, -5, 1.6, 9.5], [2, -2.6, 1.3, 6], [2.3, X0 + 1.2, 1.9, 3.2], [2.75, X0 + 1.2, base(4) + 2, 3.2], [3, PX, base(4) + 1.24, 5.6], [3.3, X0 + 1.2, base(4) + 1.8, 3.2], [3.7, X0 + 1.2, base(5) + 1.8, 3.2], [4, PX, base(5) + 1.24, 5.6], [4.3, X0 + 1.2, base(5) + 1.8, 3.2], [4.7, X0 + 1.2, base(6) + 1.8, 3.2], [5, PX, base(6) + 1.24, 5.6], [5.5, PX, base(6) + 1.24, 5.6]];
  function lleva(s, t) {
    tarj.visible = s > 1 && s < 5.6; let i = 1; while (i < PT.length - 1 && PT[i][0] < s) i++; const a = PT[i - 1], b = PT[i], u = suave(tramo(s, a[0], b[0])); const e = W / H < .95 && s > 2 ? .56 : .62;
    tarj.position.set(mez(a[1], b[1], u), mez(a[2], b[2], u) + Math.sin(t * 1.6) * .05, mez(a[3], b[3], u)); tarj.rotation.set(.06, Math.sin(t * .7) * .28 + (1 - Math.abs(u * 2 - 1)) * .9, .03); tarj.scale.setScalar(e * mez(1.9, 1, tramo(s, 1.2, 2)));
    let y = 0; for (let k = 1; k < PT.length; k++) if (s >= PT[k][0]) y = PT[k][2]; const cab = s < 2.3 ? 0 : s < 5 ? tarj.position.y - 1.9 : mez(base(6), base(9), suave(tramo(s, 5.1, 5.9))); cabina.position.set(X0 + 1.2, Math.max(0, cab) + 1.95, -.6);
  }
  /* ---- bucle: solo dibuja cuando algo cambió ---- */
  const RIGIDEZ = 13; let meta = 0, s = 0, vel = 0, calido = false, vivo = false, id = 0, antes = 0, t = 0, quieto = false, ultAmb = 0, ultTab = 0, nace = performance.now(), fin = false; const vis = { malos: 0 };
  function cuadro(ahora) {
    if (!vivo) return; id = requestAnimationFrame(cuadro); const bruto = ahora - antes; antes = ahora; const dt = Math.min(.05, bruto / 1000);
    // La posición sigue al scroll como un resorte sin rebote: también la velocidad cambia poco a poco, así cada giro de la rueda no se siente como un golpe.
    const falta = meta - s; if (quieto) s = meta; else if (Math.abs(falta) < .0005 && Math.abs(vel) < .004) { s = meta; vel = 0; } else { const e = Math.exp(-RIGIDEZ * dt), q = (vel - RIGIDEZ * falta) * dt; vel = (vel - RIGIDEZ * q) * e; s = meta + (q - falta) * e; } const mueve = Math.abs(falta) > .0005 || vel !== 0, rapido = Math.abs(vel) > .22;
    if (mezcla < 1) { mezcla = Math.min(1, mezcla + dt / 1.1); u.k.value = suave(mezcla); sucio = true; }
    const fuera = s < 2.35 || s > 6.05; trafico(!quieto && (s < 1.6 || s > 6.4) && ahora - nace > 1200, dt);
    const clipNuevo = !rapido && subeVideo(coche?.viva && (s < 1.6 || s > 6.4) ? [coche] : cl);
    const amb = !quieto && ahora - ultAmb > (fuera ? 30 : 60); if (!(mueve || sucio || clipNuevo || (amb && (fuera || s < 5.6)))) return;
    const dA = Math.min(.1, (ahora - ultAmb) / 1000); ultAmb = ahora; if (!quieto) { t += dA; u.t.value = t; }
    pose(s, quieto ? 0 : t);
    for (const c of cl) { const cerca = c.n === [-9, -9, 0, 4, 5, 6, 9, -9][Math.round(s)]; video(c, !quieto && cerca && s > 1.3 && s < 6.7); }
    if (!quieto && s > .7 && s < 6.6 && Math.abs(s - Math.round(s)) > .04 && Math.abs(vel) < .03 && ahora - ultTab > 400) { ultTab = ahora; pintaTableros(t); }
    sucio = false; r.render(esc, cam); alCuadro?.(s, proyecta);
  }
  const _q = new Vector3(), proyecta = (x, y, z) => { _q.set(x, y, z).project(cam); return [(_q.x + 1) / 2 * W, (1 - _q.y) / 2 * H]; };
  lona.addEventListener('webglcontextlost', e => { e.preventDefault(); vivo = false; alMalo?.(); });
  tam(); abre(0);
  // Todo se prepara detrás de la pantalla de carga: fotos, pisos, videos y una pasada de la cámara por cada estación.
  // Así, al bajar y subir, la tarjeta de video ya tiene todo y no hay nada que abrir a medio camino.
  const NOM = Object.keys(modelos), PARTES = 3 + NOM.length + 2; let hechos = 0; function avanza() { if (hechos < PARTES) alAvance?.(++hechos / PARTES); }
  const espera = (p, ms) => Promise.race([p, new Promise(si => setTimeout(si, ms))]);
  const ceba = c => espera(new Promise(si => { c.primero = si; video(c, true); }), 2500).then(() => { video(c, false); });
  function pose(x, tiempo) { abre(suave(tramo(x, .3, 1)) * (1 - suave(tramo(x, 6.35, 6.95)))); camara(x, tiempo); u.luz.value = suave(tramo(x, 1.5, 1.9)) * (1 - suave(tramo(x, 6.15, 6.5))); mBan.color.copy(u.pa.value).lerp(u.pb.value, u.k.value).lerp(u.pd.value, u.luz.value); mBan.opacity = suave(tramo(x, 1.2, 1.6)) * (1 - suave(tramo(x, 6.2, 6.5))); ban.visible = mBan.opacity > .01; lleva(x, tiempo); dentroG.visible = abierto > .001; }
  const lista = (async () => {
    await Promise.all([ponHora(hora), ...NOM.map(n => unPiso(n).then(avanza))]); if (fin) return;
    if (!quieto) { trafico(true, 0); await Promise.all(cl.map(ceba)); if (fin) return; if (coche && !coche.viva) await espera(new Promise(si => { coche.primero = si; }), 1000); } avanza(); if (fin) return;
    dentroG.visible = true; await r.compileAsync(esc, cam).catch(() => {}); if (fin) return;
    const px = new Uint8Array(4), g = r.getContext(); for (const x of [.6, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.6, 7, 0]) { pose(x, 0); r.render(esc, cam); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); await respira(); if (fin) return; }
    calido = true; sucio = true; avanza();
  })();
  return {
    lista, ve: x => { meta = x; }, salta: x => { meta = s = x; vel = 0; sucio = true; }, tam, hora: h => { ponHora(h).catch(() => {}); }, quieto: q => { quieto = q; sucio = true; if (q) { for (const c of cl) video(c, false); if (coche?.anda) { coche.anda = false; coche.v.pause(); } } }, raton: (x, y) => { if (quieto) return; mx += (x - mx) * .12; my += (y - my) * .12; },
    corre: si => { if (si === vivo || fin) return; vivo = si; if (si) { antes = performance.now(); sucio = true; id = requestAnimationFrame(cuadro); } else { cancelAnimationFrame(id); for (const c of cl) video(c, false); if (coche?.anda) { coche.anda = false; coche.v.pause(); } } },
    tira: () => { fin = true; vivo = false; cancelAnimationFrame(id); if (coche) suelta(coche); for (const c of cl) { c.video?.pause(); if (c.video) { c.video.replaceChildren(); c.video.load(); } c.tex?.dispose(); } esc.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.uniforms?.f?.value.dispose(); m.uniforms?.l?.value.dispose(); m.dispose(); } }); for (const p of Object.values(tex)) { p.a.value.dispose(); p.b.value.dispose(); } r.dispose(); r.forceContextLoss(); },
    datos: () => ({ cuadro: r.info.render.frame, llamadas: r.info.render.calls, triangulos: r.info.render.triangles, dpr: +nitidez.toFixed(2), s, listo: calido }),
  };
}

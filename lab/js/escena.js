// Escena de tanque: agua, aire por encima de la lámina, capas de decorado con paralaje, niebla, rayos
// (enmascarados por la capa `superficie`), cáusticas, mecido, focos y haces, haloclina, temblor por calor y
// partículas. Lee las escenas de kit/tanques/tanque_<id>.json (vienen en catalogo.json → «tanques», con las
// zonas ya resueltas por catalogo.py en `_zonas`) y las piezas de decorado del catálogo. Tiene sus propios
// programas de sombreado; no toca los de las criaturas.
// La versión de referencia en Python es kit/montar_tanque.py (mismas fórmulas). Ver kit/TANQUES.md.
//
// Mundo: alto del tanque = 1 (y = 0 abajo), x en las mismas unidades desde el borde izquierdo.
// Una capa con paralaje p dibuja un elemento de x = X en pantalla en  aspect/2 + (X - camX) * p.

const OUT = "../out/";
export const PARALAJE = { lejano: 0.25, medio: 0.6, suelo: 1.0, decor: 1.0, frente: 1.5, superficie: 1.0 };
// «distancia» de niebla por capa (multiplica agua.niebla); el suelo añade más hacia el fondo (a.G)
const DIST = { lejano: 7.0, medio: 3.2, suelo: 1.0, decor: 1.0, frente: 0.0, superficie: 0.6 };
const MIP = { lejano: 1.2, medio: 0.5, suelo: 0, decor: 0, frente: 3.2, superficie: 0 };
const CAPAS = ["lejano", "medio", "suelo", "decor", "frente", "superficie"];
const TIPOS = { burbujas: 0, motas: 1, polvo: 1, nieve_marina: 2, plancton: 3, destellos: 4, esporas: 5, chispas: 6,
  copos_hielo: 7, hojas: 8, humo: 9, lluvia: 10, insectos: 11, remolino: 12 };
const PART_AIRE = new Set([10, 11]);               // lluvia, insectos: viven por encima de la lámina
const PLANO = new Set([0, 9, 10, 11, 12]);         // una sola pasada, en el plano de juego
const NLUZ = 6;

export function hex(h, def = [0.5, 0.5, 0.5]) {
  if (!h) return def.slice();
  if (Array.isArray(h)) return h.slice(0, 3);
  const s = h.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
}
const mezcla = (a, b, t) => a.map((x, i) => x * (1 - t) + b[i] * t);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** Factor de la niebla de la capa lejana según el alto de la ventana (igual que niebla_lejana_k en Python). */
export const nieblaLejanaK = (altoM) => (altoM <= 3 ? 1 : Math.pow(3 / altoM, 0.7));

// ------------------------------------------------------------------ luz de la escena (kit/COLOR_GENOMA_3.md, fase 4)
// Campo `luz` de la escena: {profundidad_m, tinte, tinte_rgb, intensidad, actinica, perdida_color}. Igual que
// luz_de / canal_luz en kit/montar_tanque.py. Lo reflejado por criaturas y decorado pierde color por canal con la
// profundidad (el agua filtra hacia su tinte: en el mar el rojo se va primero); lo que emite luz, no.
export const INTENSIDAD = { plena: 1, media: 0.9, baja: 0.7, nula: 0.4 };
/** Luz resuelta de una escena, o null si no cambia nada (sin campo `luz`, o sin pérdida de color ni luz actínica). */
export function luzEscena(def) {
  const L = def?.luz;
  if (!L) return null;
  const pc = L.perdida_color;
  const perdida = pc === true ? 1 : typeof pc === "number" ? Math.min(1, Math.max(0, pc)) : 0;
  const act = L.actinica === true ? 1 : Math.min(1, Math.max(0, +L.actinica || 0));
  if (!(perdida > 0) && !(act > 0)) return null;
  const t = Array.isArray(L.tinte_rgb) ? L.tinte_rgb : [0.05, 0.25, 0.55];
  const mx = Math.max(t[0], t[1], t[2], 1e-3);
  const F = t.map((x) => Math.min(1, Math.max(0.10, x / mx)));          // filtro del agua: su tinte con el canal mayor a 1
  const I = 1 - (1 - (INTENSIDAD[L.intensidad] ?? 1)) * perdida;          // intensidad sobre las criaturas
  const prof = +L.profundidad_m || 0, altoM = def.dimensiones?.alto_m || 1;
  /** Transmitancia [r, g, b] a la altura y (mundo: 0 suelo … 1 techo de la ventana) con `extra` metros de agua delante. */
  const canal = (y, extra = 0) => {
    const d = Math.max(0, prof + (0.5 - y) * altoM + extra);
    const g = 1.35 * (1 - Math.exp(-Math.pow(d / 152, 0.714))) * perdida;
    return F.map((f) => Math.pow(f, g));
  };
  return { perdida, act, I, F, prof, altoM, canal,
    /** metros de agua delante de una capa de decorado (niebla de la capa) y de una criatura a profundidad z (0..1) */
    caminoCapa: (dist) => 0.5 * altoM * dist, caminoZ: (z) => 0.5 * altoM * (0.3 + 1.2 * z) };
}

// ------------------------------------------------------------------ variantes, zonas y aire (como montar_tanque.py)
/** Copia de la escena con la variante aplicada (capas nombradas sustituyen la lista; bloques se mezclan). */
export function prepararEscena(def, variante) {
  const e = JSON.parse(JSON.stringify(def));
  const v = variante && e.variantes?.[variante];
  if (!v) return e;
  const mezclar = (a, b) => { for (const [k, x] of Object.entries(b)) { if (x && typeof x === "object" && !Array.isArray(x) && a[k] && typeof a[k] === "object") mezclar(a[k], x); else a[k] = JSON.parse(JSON.stringify(x)); } };
  for (const [k, x] of Object.entries(v)) {
    if (CAPAS.includes(k)) { e.capas = e.capas || {}; e.capas[k] = JSON.parse(JSON.stringify(x)); }
    else if (k === "capas") for (const [c, l] of Object.entries(x)) { e.capas = e.capas || {}; e.capas[c] = JSON.parse(JSON.stringify(l)); }
    else if (x && typeof x === "object" && !Array.isArray(x) && e[k] && typeof e[k] === "object") mezclar(e[k], x);
    else e[k] = JSON.parse(JSON.stringify(x));
  }
  e._variante = variante;
  // las zonas resueltas por catalogo.py valen para la escena base: con otra variante se recalculan las explícitas
  if (v.zonas || v.superficie || v.capas?.superficie) delete e._zonas;
  return e;
}

const LIBRE = /libre|agua|abiert|\baves?\b/i;
const rangos = (l) => (l || []).map((r) => Array.isArray(r) ? { x0: +r[0], x1: +r[1] } : (r && r.x0 != null ? { ...r, x0: Math.min(r.x0, r.x1), x1: Math.max(r.x0, r.x1) } : null)).filter(Boolean);
/** Zonas con el vocabulario único, sin perfiles (si el catálogo no trae `_zonas`; ver resolver_zonas en Python). */
export function zonasBasicas(def) {
  const z = def.zonas || {}, A = def.dimensiones.alto_m, sup = z.superficie_y ?? null, fondo = +(z.fondo_y || 0);
  const R = { fondo_y: fondo, superficie_y: sup, sin_fondo: /^sin/i.test(def.ambiente?.fondo || ""), alto_m: A, ancho_m: def.dimensiones.ancho_m,
    posaderos: [], superficie_libre: [], aberturas: [], vadeo: [], refugios: [] };
  for (const k of ["posaderos", "orilla", "orillas"]) for (const p of rangos(z[k])) R.posaderos.push({ ...p, y: p.y ?? sup ?? fondo, origen: k });
  for (const p of rangos(z.flotantes)) {
    if (LIBRE.test(p.tipo || "")) R.superficie_libre.push({ x0: p.x0, x1: p.x1, origen: "flotantes" });
    else R.posaderos.push({ ...p, y: p.y ?? sup ?? fondo, origen: "flotantes" });
  }
  for (const k of ["superficie_libre", "lamina"]) for (const p of rangos(z[k])) R.superficie_libre.push({ ...p, origen: k });
  for (const k of ["aberturas", "entradas"]) for (const p of rangos(z[k])) R.aberturas.push({ ...p, origen: k });
  for (const p of rangos(z.vadeo)) R.vadeo.push({ ...p, y: p.y ?? fondo, origen: "vadeo" });
  for (const k of ["refugios", "agarres"]) for (const r of z[k] || []) if (r && r.x != null) R.refugios.push({ x: +r.x, y: +(r.y ?? fondo), r: +(r.r ?? 0.05 * A), origen: k });
  if (sup != null && !R.aberturas.length) R.aberturas = R.superficie_libre.map((r) => ({ ...r }));
  R.auto_aire = sup != null && !!(R.posaderos.length || R.superficie_libre.length || R.aberturas.length || R.vadeo.length);
  return R;
}

const PRESETS_AIRE = {
  dia: { cielo: ["#7fa8cf", "#d3e2e8"], luz: 1.05, niebla: 0.06, reflejo: 0.35 },
  noche: { cielo: ["#04070f", "#111b2e"], luz: 0.35, luz_color: "#8fa2c8", niebla: 0.04, reflejo: 0.22 },
  tormenta: { cielo: ["#1a1e25", "#48505b"], luz: 0.6, luz_color: "#c9d0dc", niebla: 0.1, reflejo: 0.25, relampagos: 0.6 },
  niebla: { cielo: ["#a7b2b0", "#d6dcd9"], luz: 0.85, niebla: 0.3, reflejo: 0.3 },
  atardecer: { cielo: ["#40507e", "#f2b27a"], luz: 0.9, luz_color: "#ffcf9a", niebla: 0.08, reflejo: 0.35 },
};
/** Aire por encima de la lámina (campo `aire`); null = modo antiguo. Igual que resolver_aire en Python. */
export function resolverAire(def, Z) {
  let v = def.aire;
  if (v === false || Z.superficie_y == null) return null;
  if (v == null) { if (!Z.auto_aire) return null; v = {}; }
  if (v === true) v = {};
  if (typeof v === "string") v = { tono: v };
  const tono = v.tono || "dia";
  const P = { ...(PRESETS_AIRE[tono] || PRESETS_AIRE.dia), ...v };
  const luzAgua = hex(def.agua?.luz_color, [1, 1, 1]);
  let cielo = P.cielo;
  if (typeof cielo === "string") { const c = hex(cielo); cielo = [c.map((x) => x * 0.8), c.map((x) => clamp01(x * 1.15 + 0.06))]; }
  let arr = hex(cielo[0]), aba = hex(cielo[cielo.length - 1]);
  if (tono === "dia" && !v.cielo) {
    const m = Math.max((arr[0] + arr[1] + arr[2]) / 3, 1e-3);
    arr = arr.map((x, i) => x * 0.8 + luzAgua[i] * 0.2 * x / m);
    aba = aba.map((x, i) => x * 0.85 + luzAgua[i] * 0.15);
  }
  const lc = P.luz_color ? hex(P.luz_color) : luzAgua.map((x) => x * 0.45 + 0.55);
  return { tono, arr: arr.map(clamp01), aba: aba.map(clamp01), luzCol: lc.map((x) => x * (P.luz ?? 1)),
    amb: P.ambiente ? hex(P.ambiente) : aba.map((x, i) => clamp01(x * 0.45 + arr[i] * 0.15)),
    niebla: P.niebla ?? 0.06, reflejo: P.reflejo ?? 0.35, relampagos: P.relampagos ?? 0 };
}

// ------------------------------------------------------------------ sombreadores
const PIEZA_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec2 aUV;
uniform vec4 uTexRect;   // rectángulo de la textura en unidades del modelo: x0, z0 (abajo), x1, z1 (arriba)
uniform vec4 uXf;        // x, y del origen en el mundo; mundo por unidad de modelo; espejo (+1/-1)
uniform vec4 uCam;       // camX, paralaje, aspecto, desplazamiento extra en x (repeticiones)
uniform vec4 uMecer;     // amplitud (rad), frecuencia (Hz), z base, z punta (modelo)
uniform vec3 uTiempo;    // t, fase propia, corriente
uniform float uHaloEsc;  // > 1: pasada del halo (el cuadro crece alrededor de su centro)
out vec2 vUV;
out vec2 vMundo;
out float vSX;
void main() {
  float mx = mix(uTexRect.x, uTexRect.z, aUV.x);
  float mz = mix(uTexRect.y, uTexRect.w, aUV.y);
  if (uMecer.x > 0.0) {
    float w = clamp((mz - uMecer.z) / max(uMecer.w - uMecer.z, 1e-4), 0.0, 1.0);
    float f = 6.2831853 * uMecer.y;
    float th = uMecer.x * (0.35 + uTiempo.z) * w * w *
               (sin(uTiempo.x * f + uTiempo.y) + 0.35 * sin(uTiempo.x * f * 2.3 + uTiempo.y * 1.7));
    mx += (mz - uMecer.z) * sin(th);
  }
  if (uHaloEsc > 1.0) {
    vec2 c = 0.5 * (uTexRect.xy + uTexRect.zw);
    mx = c.x + (mx - c.x) * uHaloEsc;
    mz = c.y + (mz - c.y) * uHaloEsc;
  }
  float wx = uXf.x + uCam.w + mx * uXf.z * uXf.w;
  float wy = uXf.y + mz * uXf.z;
  float sx = uCam.z * 0.5 + (wx - uCam.x) * uCam.y;
  gl_Position = vec4(sx / uCam.z * 2.0 - 1.0, wy * 2.0 - 1.0, 0.0, 1.0);
  vUV = vec2(aUV.x, 1.0 - aUV.y);
  vMundo = vec2(sx + uCam.x * uCam.y, wy);
  vSX = sx;
}`;

const COMUN = /* glsl */ `
uniform vec3 uArr, uAba, uNie;
vec3 aguaEn(float y) { return mix(uAba, uArr, pow(clamp(y, 0.0, 1.0), 1.2)); }
vec3 nieblaEn(float y) { return mix(uNie, aguaEn(y), 0.4); }
float causticas(vec2 p, float t) {
  float x = p.x * 7.0, y = p.y * 4.9;
  float w1 = sin(x * 1.7 + sin(y * 1.3 + t) * 1.5 + t * 0.6);
  float w2 = sin(y * 2.1 - sin(x * 0.9 - t * 0.7) * 1.7 - t * 0.4);
  float w3 = sin((x + y) * 1.3 + sin(x * 0.6 - y * 0.8 + t * 0.5));
  float v = abs(w1 + w2 + w3) / 3.0;
  return pow(clamp(1.0 - v * 2.2, 0.0, 1.0), 3.0);
}
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
// línea de flotación (mundo) en la x de pantalla xr (ya con el desplazamiento de los rayos)
float lineaAgua(float sup, float xr, float t) {
  return sup + (sin(xr * 31.0 + t * 1.3) * 0.5 + sin(xr * 13.0 + 1.0 - t * 0.8) * 0.8) * 0.003;
}
uniform vec3 uCieA, uCieB;     // cielo: arriba, junto a la lámina
vec3 cieloEn(float y, float sup) { return mix(uCieB, uCieA, pow(clamp((y - sup) / max(1.0 - sup, 0.05), 0.0, 1.0), 0.8)); }
`;

const PIEZA_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
in vec2 vMundo;
in float vSX;
uniform sampler2D uN, uA, uK;
uniform vec3 uBase, uSecond, uAcento, uLuz, uLuzCol, uAmb;
uniform vec4 uBrillo;    // color, fuerza
uniform vec4 uBrillo2;   // zona (0 la de siempre, 1 solo acento, 2 toda la pieza), especular, modo (0 pieza, 1 halo), halo
uniform vec4 uNiebla;    // distancia, extra por a.G (suelo), coeficiente de niebla del agua, sesgo de mip
uniform vec4 uAgua;      // cáusticas, atenuación, t, espejo
uniform vec4 uMat;       // translucidez que deja ver el fondo, multiplicador de luz, opacidad, distancia de niebla en el aire
uniform vec4 uAire;      // activo, altura de la lámina, niebla del aire, desplazamiento x de la línea
uniform vec3 uAireLuz, uAireAmb;
uniform vec4 uTemblor;   // x0, x1, y0, y1 en pantalla (mundo)
uniform vec2 uTemblorF;  // fuerza, 1 / alto de la pieza en mundo
uniform float uBajoAgua; // 1: no se dibuja por encima de la lámina
uniform vec3 uCanB, uCanT; // pérdida de color por canal (fase 4): transmitancia en el suelo y en el techo de la ventana
out vec4 outColor;
${COMUN}
void main() {
  float b = uNiebla.w;
  vec2 uv = vUV;
  if (uTemblorF.x > 0.0 && vSX > uTemblor.x && vSX < uTemblor.y && vMundo.y > uTemblor.z && vMundo.y < uTemblor.w) {
    float bx = clamp(min(vSX - uTemblor.x, uTemblor.y - vSX) / max((uTemblor.y - uTemblor.x) * 0.25, 1e-3), 0.0, 1.0)
             * clamp(min(vMundo.y - uTemblor.z, uTemblor.w - vMundo.y) / max((uTemblor.w - uTemblor.z) * 0.2, 1e-3), 0.0, 1.0);
    float t = uAgua.z;
    float d = uTemblorF.x * 0.006 * bx * (sin(vMundo.y * 115.0 - t * 9.0 + vSX * 20.0) * 0.6 + sin(vMundo.y * 290.0 + t * 13.0 - vSX * 45.0) * 0.4);
    uv.x += d * uTemblorF.y;
  }
  if (uBrillo2.z > 0.5) {               // pasada del halo: el alfa muy difuminado, aditivo
    float ah = texture(uN, uv, 4.5).a;
    outColor = vec4(uBrillo.rgb * uBrillo.a * uBrillo2.w * ah * 0.9, 0.0);
    return;
  }
  vec4 tn = texture(uN, uv, b);
  float al = tn.a;
  if (al < 0.004) discard;
  vec4 ta = texture(uA, uv, b);
  vec4 tk = texture(uK, uv, b);
  vec3 n = normalize(tn.rgb * 2.0 - 1.0);
  n.x *= uAgua.w;
  float ao = ta.r, vw = ta.g, acc = tk.r, tr = tk.g, zone = tk.b;
  vec3 col = mix(uBase, uSecond, zone);
  col = mix(col, uAcento, 0.85 * acc);
  float s = lineaAgua(uAire.y, vSX + uAire.w, uAgua.z);
  if (uBajoAgua > 0.5 && uAire.y > 0.0 && vMundo.y > s) discard;
  bool arriba = uAire.x > 0.5 && vMundo.y > s;
  vec3 amb = arriba ? uAireAmb : uAmb;
  vec3 lc = arriba ? uAireLuz : uLuzCol;
  vec3 L = normalize(uLuz);
  float nl = dot(n, L);
  float dif = 0.6 * clamp(nl, 0.0, 1.0) + 0.4 * clamp((nl + 0.4) / 1.4, 0.0, 1.0);
  dif += tr * 0.45 * clamp(-nl + 0.6, 0.0, 1.0);
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float esp = uBrillo2.y;
  float pot = esp <= 1.0 ? 24.0 : 24.0 + 16.0 * min(esp - 1.0, 3.0);
  float sp = pow(clamp(dot(n, H), 0.0, 1.0), pot) * 0.08 * esp * (1.0 - tr);
  float occ = 0.3 + 0.7 * ao;
  vec3 rgb = col * (amb + lc * dif) * occ + sp * lc;
  if (uAgua.x > 0.0 && !arriba) {
    float c = causticas(vMundo, uAgua.z) * uAgua.x * clamp(vMundo.y * 0.6 + 0.4, 0.0, 1.0);
    rgb += c * clamp(n.y * 0.8 + 0.2, 0.0, 1.0) * uLuzCol * col * 1.4 * occ;
  }
  if (!arriba) rgb *= mix(uCanB, uCanT, clamp(vMundo.y, 0.0, 1.0));   // bajo el agua lo reflejado pierde color; lo que emite, no
  float wb = uBrillo2.x < 0.5 ? (0.35 + 0.65 * acc) * (0.5 + 0.5 * tr) : (uBrillo2.x < 1.5 ? acc : 1.0);
  rgb += uBrillo.rgb * uBrillo.a * wb;
  if (arriba) {
    rgb *= uMat.y;
    float ka = 1.0 - exp(-uAire.z * uMat.w);
    rgb = mix(rgb, cieloEn(vMundo.y, uAire.y), ka);
  } else {
    rgb *= (1.0 - uAgua.y * (1.0 - clamp(vMundo.y, 0.0, 1.0))) * uMat.y;
    float d = uNiebla.x + uNiebla.y * vw;
    float k = 1.0 - exp(-uNiebla.z * d);
    rgb = mix(rgb, nieblaEn(vMundo.y), k);
  }
  float a = al * (1.0 - uMat.x * tr) * uMat.z;
  outColor = vec4(clamp(rgb, 0.0, 1.0) * a, a);
}`;

const PLENA_VS = /* glsl */ `#version 300 es
out vec2 vP;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vP = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const AGUA_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
uniform vec4 uRayos;     // intensidad, ángulo (rad), desplazamiento por cámara, altura de la superficie (<0: sin)
uniform vec3 uLuzCol;
uniform vec3 uVista;     // aspecto, t, modo (0 fondo, 1 rayos y velo de delante, 2 haloclina detrás del decorado)
uniform vec4 uAire;      // activo, reflejo, relámpago (0..1), 0
uniform sampler2D uCub;  // cubierta de la lámina por x de mundo (capa superficie): 0 libre, 1 tapada
uniform vec4 uCubX;      // x de mundo del borde izquierdo de la pantalla, ancho del tanque, tan(ángulo), hay perfil
uniform vec4 uHalo;      // haloclina: y, grosor, fuerza, activa
uniform vec3 uHaloCol;
out vec4 outColor;
${COMUN}
float haloclina(float x, float y, float t) {
  float y0 = uHalo.x + uHalo.y * 0.35 * sin(x * 7.0 + t * 0.21) + uHalo.y * 0.15 * sin(x * 23.0 + 1.0 - t * 0.37);
  float d = (y - y0) / max(uHalo.y, 1e-4);
  float band = exp(-d * d * 2.0);
  float vet = 0.75 + 0.25 * sin(x * 60.0 + d * 2.0 + t * 0.5) * sin(x * 17.0 - 1.3 - t * 0.3);
  return band * (0.5 + 0.5 * vet) * uHalo.z;
}
void main() {
  float y = vP.y;
  float x = vP.x * uVista.x + uRayos.z;
  float t = uVista.y;
  float xpl = vP.x * uVista.x + uCubX.x;          // x de mundo del plano de juego
  if (uVista.z > 1.5) {                          // haloclina, detrás del decorado
    float w = uHalo.w > 0.5 ? haloclina(xpl, y, t) : 0.0;
    if (w < 0.002) discard;
    outColor = vec4(uHaloCol * w * 0.7, 0.3 * w);
    return;
  }
  float u = x + (1.0 - y) * tan(uRayos.y);
  float r = pow(sin(u * 9.0 + sin(t * 0.21) * 0.6) * 0.5 + 0.5, 6.0) * 0.6
          + pow(sin(u * 23.0 + 1.3 - t * 0.17) * 0.5 + 0.5, 10.0) * 0.4;
  r *= pow(clamp(y - 0.05, 0.0, 1.0), 1.3) * uRayos.x;
  bool conSup = uRayos.w > 0.0;
  if (conSup) {
    r *= step(y, uRayos.w + 0.005);
    if (uCubX.w > 0.5) {                         // la luz entra solo por donde la superficie no tapa (grietas, aberturas)
      float xs = xpl + (uRayos.w - y) * uCubX.z;
      r *= 1.0 - texture(uCub, vec2(xs / uCubX.y, 0.5)).r;
    }
  }
  if (uVista.z > 0.5) {
    vec3 c1 = uLuzCol * r * 0.10;
    if (uHalo.w > 0.5) c1 += uHaloCol * haloclina(xpl, y, t) * 0.3;
    if (uAire.z > 0.0) c1 += vec3(0.75, 0.8, 0.95) * uAire.z * 0.12;
    outColor = vec4(c1, 0.0);
    return;
  }
  vec3 c = aguaEn(y) + uLuzCol * r * 0.22;
  if (conSup) {
    float s = lineaAgua(uRayos.w, x, t);
    if (uAire.x > 0.5) {
      // cielo de verdad por encima de la lámina; debajo, el cielo reflejado en la cara inferior; la línea, detrás del decorado
      if (y > s) c = cieloEn(y, uRayos.w) + vec3(0.85, 0.9, 1.0) * uAire.z * 0.6;
      else c = mix(c, uCieB, uAire.y * exp(-(s - y) / 0.022));
    } else if (y > s) c = c * 0.55 + (uArr * 1.25 + 0.06) * 0.45;
    c += 0.22 * smoothstep(0.004, 0.0, abs(y - s));
  }
  // viñeta suave
  vec2 q = (vP - 0.5) * 1.6;
  c *= 1.0 - 0.28 * dot(q, q);
  outColor = vec4(c, 1.0);
}`;

const PART_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
uniform vec4 uCamP;      // camX, paralaje, aspecto, alto en px
uniform vec4 uPart;      // tipo, densidad, tamaño, t
uniform vec4 uZona;      // x0, x1 (mundo), y0, y1
uniform vec2 uSube;      // velocidad vertical (+ sube), oscuridad del agua (0..1)
uniform vec4 uPCol;      // color, modo (0 el del tipo, 1 este color, 2 irisado)
uniform vec4 uPExtra;    // burbujas: ondula, abre, deriva, dispersa · remolino: sentido
uniform vec4 uPSup;      // altura de la lámina (<0 sin), aire activo, opacidad (nieve), 0
out vec4 outColor;
${COMUN}
vec3 hsv(float h) { return clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
void main() {
  float asp = uCamP.z;
  vec2 s = vec2(vP.x * asp, vP.y);
  // punto en el espacio propio de la capa
  vec2 p = vec2((s.x - asp * 0.5) / uCamP.y + uCamP.x, s.y);
  if (p.x < uZona.x || p.x > uZona.y || p.y < uZona.z || p.y > uZona.w) { discard; }
  int tipo = int(uPart.x + 0.5);
  float dens = uPart.y, tam = uPart.z, t = uPart.w;
  float sup = uPSup.x;
  bool aire = uPSup.y > 0.5 && sup > 0.0;
  if (aire && tipo != 10 && tipo != 11 && p.y > sup - 0.004) discard;      // agua: no por encima de la lámina
  float px = 1.0 / uCamP.w;
  vec3 acc = vec3(0.0);
  float aa = 0.0;
  if (tipo == 9) {                       // humo: penacho continuo que sube, se ensancha y se apaga
    float f = clamp((p.y - uZona.z) / max(uZona.w - uZona.z, 1e-3), 0.0, 1.0);
    float x0 = 0.5 * (uZona.x + uZona.y) + uPExtra.z * (p.y - uZona.z) + sin(p.y * 9.0 - t * 0.4) * 0.02 * f;
    float w = (0.006 + 0.05 * f) * tam;
    float dx = (p.x - x0) / w;
    float n = vnoise(vec2(p.x * 40.0, (p.y - t * uSube.x) * 40.0)) * 0.6 + vnoise(vec2(p.x * 90.0 + 3.0, (p.y - t * uSube.x) * 90.0)) * 0.4;
    float a = exp(-dx * dx * 1.2) * (0.35 + 0.65 * n) * (1.0 - 0.75 * f) * 0.55 * min(1.0, dens * 2.0);
    if (a < 0.003) discard;
    vec3 c = uPCol.w > 0.5 ? uPCol.rgb : vec3(0.10, 0.09, 0.085);
    outColor = vec4(c * a, a);
    return;
  }
  if (tipo == 12) {                      // remolino: motas y espuma girando en espiral
    vec2 cc = vec2(0.5 * (uZona.x + uZona.y), 0.5 * (uZona.z + uZona.w));
    vec2 rr = vec2(0.5 * (uZona.y - uZona.x), 0.5 * (uZona.w - uZona.z));
    vec2 rel = (p - cc) / rr;
    float rad = length(rel);
    if (rad > 1.05) discard;
    float sent = uPExtra.x < 0.0 ? -1.0 : 1.0;
    float ang = atan(rel.y, rel.x) - sent * t * 0.7 / (rad + 0.25);
    vec2 q = vec2(ang / 6.2832 * 18.0, rad * 9.0);
    vec2 ic = floor(q);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = ic + vec2(i, j);
      c.x = mod(c.x, 18.0);
      float h = hash12(c * 1.7 + 4.0);
      if (h > dens) continue;
      vec2 pos = c + vec2(hash12(c * 3.1), hash12(c * 5.3));
      vec2 d = q - pos; d.x = mod(d.x + 9.0, 18.0) - 9.0;
      float w = exp(-d.x * d.x * 3.0 - d.y * d.y * 60.0) * 0.5;
      acc += vec3(0.88, 0.93, 0.96) * w; aa = max(aa, w);
    }
    if (aa < 0.003) discard;
    outColor = vec4(acc, aa * 0.8);
    return;
  }
  if (tipo == 10) {                      // lluvia: trazos por encima de la lámina y anillos en ella
    if (sup <= 0.0) discard;
    if (aire && p.y > sup + 0.006) {
      vec2 q = vec2(p.x + p.y * 0.12, p.y + t * 1.3);
      vec2 cel = vec2(0.03, 0.09);
      vec2 ic = floor(q / cel);
      for (int i = -1; i <= 1; i++) {
        vec2 c = ic + vec2(float(i), 0.0);
        float h = hash12(c * 1.3 + 7.0);
        if (h > dens) continue;
        vec2 pos = (c + vec2(hash12(c * 2.7), hash12(c * 4.1))) * cel;
        vec2 d = q - pos;
        float w = clamp(1.15 - abs(d.x) / (px * 1.0), 0.0, 1.0) * step(0.0, d.y) * step(d.y, 0.03) * 0.45;
        acc += vec3(0.82, 0.88, 0.95) * w; aa = max(aa, w);
      }
    }
    float ds = p.y - sup;
    if (abs(ds) < 0.03) {
      float cel = 0.04;
      float ic = floor(p.x / cel);
      for (int i = -1; i <= 1; i++) {
        float c = ic + float(i);
        float h = hash12(vec2(c, 3.0));
        if (h > dens) continue;
        float edad = fract(t * (0.5 + 0.4 * h) + h * 7.0);
        float cx = (c + hash12(vec2(c, 9.0 + floor(t * (0.5 + 0.4 * h) + h * 7.0)))) * cel;
        float r = 0.004 + 0.02 * edad;
        float d = length(vec2((p.x - cx) / r, ds / (r * 0.28)));
        float w = clamp(1.0 - abs(d - 1.0) * r / (px * 1.2), 0.0, 1.0) * 0.45 * pow(1.0 - edad, 1.5);
        acc += vec3(0.9, 0.95, 1.0) * w; aa = max(aa, w);
      }
    }
    if (aa < 0.003) discard;
    outColor = vec4(acc, aa);
    return;
  }
  float celda = tipo == 0 ? 0.035 : (tipo == 4 ? 0.09 : (tipo == 8 ? 0.11 : (tipo == 11 ? 0.08 : 0.045)));
  vec2 mov = vec2(0.0);
  if (tipo == 0) mov = vec2(0.0, -t * uSube.x);
  else if (tipo == 2) mov = vec2(-t * 0.004, t * 0.012);
  else if (tipo == 7) mov = vec2(-t * 0.006, t * 0.02);
  else if (tipo == 8) mov = vec2(-t * 0.004, t * 0.011);     // hojas: caen despacio
  else if (tipo == 6) mov = vec2(sin(t * 0.3) * 0.004, -t * 0.03);   // chispas: suben
  else if (tipo == 11) mov = vec2(-t * 0.01, 0.0);
  else mov = vec2(-t * 0.008, t * 0.003);
  vec2 q = p + mov;
  if (tipo == 0) q.x -= uPExtra.z * (p.y - uZona.z);         // burbujas: la columna se inclina con la corriente
  vec2 ic = floor(q / celda);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = ic + vec2(i, j);
    float h = hash12(c * 1.37 + uPart.x * 17.0);
    if (h > dens) continue;
    float h2 = hash12(c * 3.11 + 7.0), h3 = hash12(c * 5.7 + 3.0);
    vec2 pos = (c + vec2(h2, h3)) * celda;
    if (tipo == 0) {
      pos.x = uPExtra.w > 0.5 ? (c.x + 0.1 + 0.8 * h2) * celda : (c.x + 0.5) * celda;
      pos.x += sin(t * 3.0 + h * 40.0) * celda * 0.12 * uPExtra.x;
      pos.x += clamp((h2 - 0.5) * uPExtra.y * (pos.y - uZona.z), -0.4 * celda, 0.4 * celda);
    }
    else if (tipo == 8) pos += vec2(sin(t * (0.35 + 0.3 * h3) + h * 20.0) * 0.22, sin(t * 0.7 + h2 * 9.0) * 0.04) * celda;
    else if (tipo == 11) pos += vec2(sin(t * 3.1 + h * 20.0) + 0.5 * sin(t * 7.3 + h3 * 9.0), cos(t * 2.3 + h2 * 17.0)) * celda * 0.3;
    else pos += vec2(sin(t * 0.7 + h * 20.0), cos(t * 0.5 + h2 * 20.0)) * celda * 0.1;
    vec2 dv = q - pos;
    float d = length(dv);
    float r;
    vec3 col;
    float w = 0.0;
    if (tipo == 0) {          // burbuja: anillo con brillo
      r = max(tam * (0.004 + 0.006 * h2), px * 1.2);
      w = clamp(1.0 - abs(d / r - 0.85) * 3.5, 0.0, 1.0) * 0.8 + clamp(1.0 - length(q - pos + r * 0.35) / (r * 0.3), 0.0, 1.0) + 0.12 * step(d, r);
      col = vec3(0.85, 0.95, 1.0); w *= 0.45;
    } else if (tipo == 2) {   // nieve marina: borrosa
      r = max(tam * (0.0018 + 0.003 * h2), px * 1.0);
      w = exp(-d * d / (r * r) * 1.5) * (0.25 + 0.2 * h3) * uPSup.z;
      col = uPCol.w > 0.5 ? uPCol.rgb : vec3(0.75, 0.78, 0.8);
    } else if (tipo == 7) {   // copo de hielo: estrella de seis puntas que centellea
      r = max(tam * (0.0022 + 0.002 * h2), px * 2.0);
      float rot = h * 3.1416 + t * 0.2 * (h3 - 0.5);
      float lin = 0.0;
      for (int k = 0; k < 3; k++) {
        float a = rot + float(k) * 1.0472;
        vec2 e = vec2(cos(a), sin(a));
        float al = abs(dot(dv, e)), pe = abs(dv.x * e.y - dv.y * e.x);
        lin = max(lin, clamp(1.0 - pe / (px * 0.7), 0.0, 1.0) * step(al, r) * (1.0 - al / r * 0.6));
      }
      float tw = 0.65 + 0.35 * sin(t * (1.5 + h2 * 2.0) + h * 30.0);
      w = max(lin * 0.5, exp(-d * d / (r * r * 0.08)) * 0.7) * tw * (0.6 + 0.4 * h3);
      col = vec3(0.92, 0.97, 1.0);
    } else if (tipo == 4) {   // destellos: parpadeo bioluminiscente (color propio o irisado)
      r = max(tam * 0.006, px * 1.5);
      float on = pow(max(sin(t * (0.5 + h2) * 2.0 + h3 * 60.0), 0.0), 40.0);
      w = (exp(-d * d / (r * r) * 1.2) * 0.6 + exp(-d * d / (r * r) * 12.0)) * on;
      col = mix(vec3(0.15, 0.95, 0.8), vec3(0.3, 0.6, 1.0), h3);
      if (uPCol.w > 1.5) col = mix(hsv(fract(h3 + t * 0.05)), vec3(1.0), 0.15);
      else if (uPCol.w > 0.5) col = uPCol.rgb;
    } else if (tipo == 6) {   // chispas incandescentes: núcleo blanco amarillo, halo naranja, parpadeo
      r = max(tam * 0.0012 * (0.6 + 0.8 * h2), px * 0.8);
      float on = 0.55 + 0.45 * sin(t * (5.0 + 6.0 * h3) + h * 40.0);
      float core = clamp(1.5 - d / r, 0.0, 1.0);
      float glow = exp(-d * d / (r * r * 9.0));
      vec3 ch = uPCol.w > 0.5 ? uPCol.rgb : vec3(1.0, 0.5, 0.12);
      acc += (vec3(1.0, 0.93, 0.65) * core + ch * glow * 0.9) * on * 1.2;
      aa = max(aa, core * 0.6 * on);
      continue;
    } else if (tipo == 11) {  // insecto: cuerpo oscuro y alas que baten
      r = max(tam * 0.0028, px * 1.2);
      float bate = 0.5 + 0.5 * sin(t * 60.0 + h * 10.0);
      float cuerpo = clamp(1.5 - d / (r * 0.6), 0.0, 1.0);
      float alas = exp(-pow(length((dv - vec2(r, r * 0.7)) / vec2(r, r * (0.4 + 0.6 * bate))), 2.0)) + exp(-pow(length((dv - vec2(-r, r * 0.7)) / vec2(r, r * (0.4 + 0.6 * bate))), 2.0));
      col = uPCol.w > 0.5 ? uPCol.rgb : vec3(0.07, 0.06, 0.05);
      acc += col * cuerpo * 0.9 + vec3(0.85, 0.88, 0.9) * alas * 0.3;
      aa = max(aa, max(cuerpo * 0.9, alas * 0.3));
      continue;
    } else if (tipo == 8) {   // hoja que cae: lámina ovada con nervio, gira y da vueltas (se ve de canto)
      float L = tam * (0.010 + 0.008 * h2);
      float ang = h * 6.2832 + sin(t * (0.4 + 0.3 * h3) + h2 * 11.0) * 0.9;
      float vuelta = cos(t * (0.5 + 0.6 * h3) + h * 30.0);
      float W = L * 0.42 * (0.18 + 0.82 * abs(vuelta));
      vec2 lp = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * (q - pos);
      float ux = lp.x / L;
      float ancho = W * max(1.0 - ux * ux, 0.0) * (1.0 - 0.35 * ux);     // ovada: más ancha hacia la base
      float e = max(abs(lp.y) - ancho, abs(lp.x) - L);
      float px1 = max(px, 1e-5);
      w = clamp(0.5 - e / px1, 0.0, 1.0) * 0.9;
      float peciolo = step(-L * 1.25, lp.x) * step(lp.x, -L) * clamp(1.0 - abs(lp.y) / px1, 0.0, 1.0);
      w = max(w, peciolo * 0.8);
      vec3 c1 = mix(vec3(0.42, 0.25, 0.1), vec3(0.62, 0.44, 0.16), h3);
      c1 = mix(c1, vec3(0.24, 0.14, 0.07), step(0.75, h2));
      float nervio = clamp(1.0 - abs(lp.y) / max(W * 0.12, px1 * 0.6), 0.0, 1.0);
      col = c1 * (0.75 + 0.35 * vuelta) * (1.0 - 0.3 * nervio);
    } else {                  // motas, plancton, esporas
      r = max(tam * (tipo == 3 ? 0.0012 : 0.0018) * (0.6 + 0.8 * h2), px * 0.8);
      w = clamp(1.5 - d / r, 0.0, 1.0) * (tipo == 3 ? 0.45 : 0.32);
      col = tipo == 5 ? vec3(0.8, 0.9, 0.6) : vec3(0.9, 0.88, 0.75);
      if (uPCol.w > 0.5) col = uPCol.rgb;
    }
    w = clamp(w, 0.0, 1.0);
    acc += col * w;
    aa = max(aa, w);
  }
  if (aa < 0.002 && dot(acc, acc) < 1e-5) discard;
  // en aguas turbias o profundas las partículas lejanas se apagan un poco
  acc *= 1.0 - 0.4 * uSube.y;
  outColor = vec4(acc, aa);
}`;

// halos de bioluminiscencia: luz que sale de los fotóforos de las criaturas (aditivo, por encima de ellas)
const NHALO = 48;
const HALO_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
uniform vec4 uH[${NHALO}];     // x, y en pantalla (mundo), radio, fuerza
uniform vec3 uHC[${NHALO}];    // color
uniform int uNH;
uniform float uAsp;
out vec4 outColor;
void main() {
  vec2 s = vec2(vP.x * uAsp, vP.y);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < ${NHALO}; i++) {
    if (i >= uNH) break;
    vec4 h = uH[i];
    vec2 d = s - h.xy;
    float q = dot(d, d) / (h.z * h.z);
    if (q > 9.0) continue;
    acc += uHC[i] * h.w * (exp(-q * 1.2) * 0.45 + exp(-q * 9.0) * 0.9);
  }
  outColor = vec4(acc, 0.0);
}`;

// focos y haces de luz (`luces` de la escena): conos aditivos
const LUZ_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
uniform vec4 uLo[${NLUZ}];     // x, y en pantalla (mundo), ángulo (rad), apertura (rad)
uniform vec4 uLp[${NLUZ}];     // alcance, ancho en el origen, fuerza, tipo (0 foco, 1 haz)
uniform vec3 uLc[${NLUZ}];
uniform int uNL;
uniform vec2 uLV;              // aspecto, t
out vec4 outColor;
void main() {
  vec2 s = vec2(vP.x * uLV.x, vP.y);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < ${NLUZ}; i++) {
    if (i >= uNL) break;
    vec4 o = uLo[i], p = uLp[i];
    vec2 dir = vec2(sin(o.z), -cos(o.z));
    vec2 d = s - o.xy;
    float t = dot(d, dir);
    float perp = abs(d.x * dir.y - d.y * dir.x);
    float half_ = p.y * 0.5 + max(t, 0.0) * tan(o.w * 0.5);
    float q = perp / max(half_, 1e-4);
    float cono = pow(clamp((1.0 - q) / 0.45, 0.0, 1.0), 1.5) * step(0.0, t) * exp(-max(t, 0.0) / max(p.x, 1e-3) * 1.6);
    cono *= 0.8 + 0.2 * sin(t * 40.0 + perp * 90.0 + uLV.y * 0.3);
    acc += uLc[i] * cono * p.z;
    if (p.w < 0.5) { float r2 = dot(d, d) / 0.00015; acc += uLc[i] * p.z * 1.2 * (exp(-r2 * 1.2) * 0.45 + exp(-r2 * 9.0) * 0.9); }
  }
  outColor = vec4(acc, 0.0);
}`;

function compilar(g, tipo, src) {
  const s = g.createShader(tipo);
  g.shaderSource(s, src);
  g.compileShader(s);
  if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error("Escena, error de sombreador: " + g.getShaderInfoLog(s));
  return s;
}
function programa(g, vs, fs) {
  const p = g.createProgram();
  g.attachShader(p, compilar(g, g.VERTEX_SHADER, vs));
  g.attachShader(p, compilar(g, g.FRAGMENT_SHADER, fs));
  g.bindAttribLocation(p, 0, "aUV");
  g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error("Escena, error al enlazar: " + g.getProgramInfoLog(p));
  const u = {};
  const n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = g.getActiveUniform(p, i);
    u[info.name.replace(/\[0\]$/, "")] = g.getUniformLocation(p, info.name);
  }
  return { p, u };
}

/** Programas y mallas compartidos por todas las escenas de un mismo contexto. */
function recursos(GLW) {
  if (GLW._escenaRec) return GLW._escenaRec;
  const g = GLW.gl;
  const R = {
    pieza: programa(g, PIEZA_VS, PIEZA_FS),
    agua: programa(g, PLENA_VS, AGUA_FS),
    part: programa(g, PLENA_VS, PART_FS),
    halo: programa(g, PLENA_VS, HALO_FS),
    luz: programa(g, PLENA_VS, LUZ_FS),
    vacio: g.createVertexArray(),
  };
  // tira de 1 x 24 cuadros (vertical) para que el mecido doble la pieza con suavidad
  const NY = 24;
  const v = [], idx = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= 1; i++) v.push(i, j / NY);
  for (let j = 0; j < NY; j++) { const a = j * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  R.quad = g.createVertexArray();
  g.bindVertexArray(R.quad);
  const vb = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, vb);
  g.bufferData(g.ARRAY_BUFFER, new Float32Array(v), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 8, 0);
  const ib = g.createBuffer();
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ib);
  g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), g.STATIC_DRAW);
  g.bindVertexArray(null);
  R.nidx = idx.length;
  GLW._escenaRec = R;
  return R;
}

// ------------------------------------------------------------------ escena
export class Escena {
  /** GLW: el envoltorio GL del Laboratorio (gl.js); def: escena JSON; cat: catálogo; aviso(msg) opcional;
   *  opts: {variante} (campo `variantes` de la escena). */
  constructor(GLW, def0, cat, aviso = () => {}, opts = {}) {
    const def = prepararEscena(def0, opts.variante);
    this.GLW = GLW;
    this.def = def;
    this.def0 = def0;
    this.variante = def._variante || null;
    this.cat = cat;
    const d = def.dimensiones;
    this.altoM = d.alto_m;
    this.ancho = d.ancho_m / d.alto_m;          // ancho en mundo (alto = 1)
    const ag = def.agua || {};
    this.ag = ag;
    this.arr = hex(ag.color_arriba, [0.3, 0.55, 0.6]);
    this.aba = hex(ag.color_abajo, [0.08, 0.2, 0.25]);
    this.nie = hex(ag.color_niebla || ag.color_abajo, this.aba);
    this.luzCol = hex(ag.luz_color, [1, 1, 1]).map((x) => x * (ag.luz ?? 1));
    this.amb = hex(ag.ambiente, [0.23, 0.29, 0.33]);
    // luz de la escena (fase 4 del color): pérdida de color por canal, intensidad y luz actínica; luzBlanca la apaga
    this.luzE = luzEscena(def);
    this.luzBlanca = false;
    const a = ((ag.luz_angulo ?? 15) * Math.PI) / 180;
    this.luz = [Math.sin(a), Math.cos(a) * 0.85, 0.55];
    this.kLejano = nieblaLejanaK(this.altoM);
    // bioluminiscencia de las criaturas (opcional): {fuerza, color, especies: {id: [[u, v, r], ...]}}
    const bio = def.bioluminiscencia || ag.bioluminiscencia || null;
    this.bio = bio && (bio.fuerza ?? 0.5) > 0 ? { fuerza: bio.fuerza ?? 0.5, color: hex(bio.color, [0.35, 0.85, 1.0]), especies: bio.especies || {} } : null;
    // zonas con el vocabulario único (catalogo.py las resuelve con los perfiles del decorado en `_zonas`)
    this.Z = def._zonas || zonasBasicas(def);
    this.aire = resolverAire(def, this.Z);
    const z = def.zonas || {};
    this.supY0 = z.superficie_y != null ? z.superficie_y / this.altoM : -1;
    this.supY = this.supY0;
    this.fondoY = (z.fondo_y ?? 0) / this.altoM;
    this.sinFondo = !!this.Z.sin_fondo;
    // marea: la lámina sube y baja (agua.marea = {amplitud_m, periodo_s}); mareaFase fija (-1..1) o null = con el tiempo
    const mar = ag.marea || null;
    this.marea = mar && this.supY0 > 0 ? { A: (mar.amplitud_m ?? 0) / this.altoM, T: mar.periodo_s ?? 300 } : null;
    this.mareaFase = null;
    this.perfil = this.Z.perfil || null;
    this.luces = (def.luces || []).slice(0, NLUZ);
    const h = ag.haloclina;
    this.haloclina = h ? { y: (h.y ?? this.altoM * 0.4) / this.altoM, g: (h.grosor ?? this.altoM * 0.04) / this.altoM, f: h.fuerza ?? 0.5, col: hex(h.color, [0.62, 0.9, 1.0]) } : null;
    const tm = ag.temblor ? (Array.isArray(ag.temblor) ? ag.temblor[0] : ag.temblor) : null;
    this.temblor = tm ? { zx: tm.zona || [0, 1], zy: tm.alto || [0, 1], f: tm.fuerza ?? 0.5 } : null;
    this.faltan = new Set();
    // elementos por capa, ya resueltos contra el catálogo
    this.capas = {};
    for (const [capa, lista] of Object.entries(def.capas || {})) {
      this.capas[capa] = [];
      lista.forEach((el, i) => {
        const m = cat.piezas[el.pieza];
        if (!m) { this.faltan.add(el.pieza); return; }
        this.capas[capa].push(this._resolver(capa, el, m, i));
      });
    }
    if (this.faltan.size) aviso(`Escena del tanque ${def.id}: faltan ${this.faltan.size} piezas (${[...this.faltan].slice(0, 4).join(", ")}…)`);
    const dec = this.capas.decor || [];
    this.detras = dec.filter((e) => (e.el.z ?? 0) <= 0).sort((p, q) => (p.el.z ?? 0) - (q.el.z ?? 0));
    this.delante = dec.filter((e) => (e.el.z ?? 0) > 0).sort((p, q) => (p.el.z ?? 0) - (q.el.z ?? 0));
    const sup = this.capas.superficie || [];
    this.supDetras = sup.filter((e) => (e.el.z ?? 0) < 0);      // superficie con z < 0: detrás de las criaturas
    this.supDelante = sup.filter((e) => (e.el.z ?? 0) >= 0);
  }

  /** Altura de la lámina (mundo) en el instante t, con la marea. */
  supEn(t) {
    if (this.supY0 <= 0) return -1;
    if (!this.marea) return this.supY0;
    const f = this.mareaFase != null ? this.mareaFase : Math.sin((2 * Math.PI * t) / this.marea.T);
    return this.supY0 + this.marea.A * f;
  }

  _resolver(capa, el, m, i) {
    const urls = ["n", "a", "k"].map((k) => OUT + m.dir + "/" + m.tex[k]);
    const p = { ...(m.paleta || {}), ...(el.paleta || {}) };
    if (el.color) p.base = el.color;
    const base = hex(p.base, [0.55, 0.55, 0.55]);
    const pal = { base, second: hex(p.second, base.map((x) => x * 0.6)), acento: hex(p.acento, base.map((x) => Math.min(1, x * 1.2))) };
    const ppu = m.ppu, [w, h] = m.size, [ox, oy] = m.origin_px;
    const rect = [-ox / ppu, (oy - h) / ppu, (w - ox) / ppu, oy / ppu];
    const mpu = m.m_por_u || (m.alto_m || 0.3) / Math.max(m.bbox[3] - m.bbox[1], 1e-6);
    const k = (mpu / this.altoM) * (el.escala ?? 1);
    const me = el.mecer === false ? null : (el.mecer || m.mecer);
    let mecer = [0, 0, 0, 1];
    if (me) {
      const eje = me.eje || [[0, rect[1]], [0, rect[3]]];
      mecer = [((me.amp ?? 5) * Math.PI) / 180, me.frec ?? 0.25, eje[0][1], eje[1][1]];
    }
    const br = el.brillo;
    const flota = capa === "superficie" && this.marea && el.y != null && Math.abs(el.y / this.altoM - this.supY0) < 0.03;
    return {
      capa, el, m, urls, pal, rect, k, mecer, fase: (i * 1.7 + (el.x || 0) * 3.1) % 6.283,
      x: (el.x ?? 0) / this.altoM, y: (el.y ?? 0) / this.altoM,
      flip: el.espejo ? -1 : 1, rep: !!(el.repetir || m.tile_x), ancho: (rect[2] - rect[0]) * k, alto: (rect[3] - rect[1]) * k,
      brillo: br ? [...hex(br.color, [0.3, 1, 0.9]), br.fuerza ?? 0.4] : [0, 0, 0, 0],
      brillo2: [br?.zona === "acc" ? 1 : br?.zona === "todo" ? 2 : 0, el.especular ?? 1, 0, br?.halo ?? 0],
      deriva: el.deriva || null, flota,
    };
  }

  texturas(it) {
    const t = it.urls.map((u) => this.GLW.texture(u));
    if (t.includes("error")) return "error";
    if (t.includes(null)) return null;
    return t;
  }

  /** Parte de detrás: agua, capas lejana y media, haloclina, suelo, decorado con z <= 0, superficie con z < 0,
   *  focos y partículas de detrás. */
  fondo(v) {
    let pend = 0;
    this._v = v;
    this.supY = this.supEn(v.t);
    this._agua(v, 0);
    for (const it of this.capas.lejano || []) pend += this._pieza(v, it);
    this._particulas(v, "detras");
    for (const it of this.capas.medio || []) pend += this._pieza(v, it);
    if (this.haloclina) this._agua(v, 2);
    for (const it of this.capas.suelo || []) pend += this._pieza(v, it);
    for (const it of this.detras) pend += this._pieza(v, it);
    for (const it of this.supDetras) pend += this._pieza(v, it);
    this._luces(v, 1);
    this._fin();
    return pend;
  }

  /** Parte de delante: decorado con z > 0, superficie, rayos y velos de delante, partículas de delante y primer plano. */
  frente(v) {
    let pend = 0;
    for (const it of this.delante) pend += this._pieza(v, it);
    for (const it of this.supDelante) pend += this._pieza(v, it);
    this._agua(v, 1);
    this._luces(v, 0.3);
    this._particulas(v, "delante");
    for (const it of this.capas.frente || []) pend += this._pieza(v, it);
    this._fin();
    return pend;
  }

  /** Halos de luz en la lista [{x, y (mundo), r, f, col}], con la cámara de la vista. */
  halos(v, lista) {
    if (!lista.length) return;
    const g = this.GLW.gl, R = recursos(this.GLW), P = R.halo;
    g.viewport(0, 0, v.W, v.H);
    g.scissor(0, 0, v.W, v.H);
    g.useProgram(P.p);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE);
    g.bindVertexArray(R.vacio);
    g.uniform1f(P.u.uAsp, v.aspect);
    for (let i0 = 0; i0 < lista.length; i0 += NHALO) {
      const parte = lista.slice(i0, i0 + NHALO);
      const H = new Float32Array(NHALO * 4), C = new Float32Array(NHALO * 3);
      parte.forEach((h, i) => {
        H.set([v.aspect / 2 + (h.x - v.camX), h.y, h.r, h.f], i * 4);
        C.set(h.col || this.bio?.color || [0.35, 0.85, 1.0], i * 3);
      });
      g.uniform4fv(P.u.uH, H);
      g.uniform3fv(P.u.uHC, C);
      g.uniform1i(P.u.uNH, parte.length);
      g.drawArrays(g.TRIANGLES, 0, 3);
    }
    this._fin();
  }

  _fin() {
    const g = this.GLW.gl;
    g.bindVertexArray(null);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }

  _comun(P) {
    const g = this.GLW.gl;
    g.uniform3fv(P.u.uArr, this.arr);
    g.uniform3fv(P.u.uAba, this.aba);
    g.uniform3fv(P.u.uNie, this.nie);
    if (P.u.uCieA) {
      g.uniform3fv(P.u.uCieA, this.aire ? this.aire.arr : this.arr);
      g.uniform3fv(P.u.uCieB, this.aire ? this.aire.aba : this.arr);
    }
  }

  /** Relámpago (0..1) en el instante t: destellos breves e irregulares (aire con `relampagos`). */
  relampago(t) {
    const f = this.aire?.relampagos || 0;
    if (!f) return 0;
    const ciclo = 7.0, k = Math.floor(t / ciclo), u = t - k * ciclo;
    const h = (Math.sin(k * 12.9898) * 43758.5453) % 1;
    const t0 = 1 + Math.abs(h) * 4;
    const d = u - t0;
    if (d < 0 || d > 0.6) return 0;
    return f * (Math.exp(-d * 18) + 0.6 * Math.exp(-Math.abs(d - 0.22) * 30));
  }

  /** Textura (1 fila) con la cubierta de la lámina por x de mundo: los rayos solo entran por lo libre. */
  _texCub() {
    if (this._cub !== undefined) return this._cub;
    const pf = this.perfil?.cubierta;
    const g = this.GLW.gl;
    if (!pf || !pf.length) { this._cub = null; return null; }
    const n = Math.min(pf.length, 8192);
    const data = new Uint8Array(n);
    for (let i = 0; i < n; i++) data[i] = Math.round(clamp01(pf[Math.floor((i * pf.length) / n)]) * 255);
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    g.texImage2D(g.TEXTURE_2D, 0, g.R8, n, 1, 0, g.RED, g.UNSIGNED_BYTE, data);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 4);
    this._cub = t;
    return t;
  }

  _agua(v, modo) {
    const g = this.GLW.gl, R = recursos(this.GLW), P = R.agua;
    g.viewport(0, 0, v.W, v.H);
    g.scissor(0, 0, v.W, v.H);
    g.useProgram(P.p);
    this._comun(P);
    if (modo === 0) g.disable(g.BLEND);
    else if (modo === 1) { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); }
    else { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); }
    const ang = ((this.ag.luz_angulo ?? 15) * Math.PI) / 180;
    g.uniform4f(P.u.uRayos, this.ag.rayos ?? 0, ang, (v.camX - v.aspect / 2) * 0.15, this.supY);
    g.uniform3fv(P.u.uLuzCol, this.luzCol);
    g.uniform3f(P.u.uVista, v.aspect, v.t, modo);
    g.uniform4f(P.u.uAire, this.aire ? 1 : 0, this.aire?.reflejo ?? 0, this.relampago(v.t), 0);
    const cub = this._texCub();
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, cub);
    g.uniform1i(P.u.uCub, 0);
    // el perfil cubre exactamente el ancho del tanque (n muestras de paso_m)
    const anchoPf = cub ? (this.perfil.cubierta.length * this.perfil.paso_m) / this.altoM : this.ancho;
    g.uniform4f(P.u.uCubX, v.camX - v.aspect / 2, anchoPf, Math.tan(ang), cub ? 1 : 0);
    const h = this.haloclina;
    g.uniform4f(P.u.uHalo, h?.y ?? 0, h?.g ?? 0.01, h?.f ?? 0, h ? 1 : 0);
    g.uniform3fv(P.u.uHaloCol, h?.col ?? [0, 0, 0]);
    g.bindVertexArray(R.vacio);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }

  _luces(v, mul) {
    if (!this.luces.length) return;
    const g = this.GLW.gl, R = recursos(this.GLW), P = R.luz;
    g.viewport(0, 0, v.W, v.H);
    g.scissor(0, 0, v.W, v.H);
    g.useProgram(P.p);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE);
    g.bindVertexArray(R.vacio);
    const O = new Float32Array(NLUZ * 4), Pp = new Float32Array(NLUZ * 4), C = new Float32Array(NLUZ * 3);
    this.luces.forEach((L, i) => {
      const haz = L.tipo === "haz";
      const A = this.altoM;
      O.set([v.aspect / 2 + (L.x ?? 0) / A - v.camX, (L.y ?? A * 0.95) / A, ((L.angulo ?? 0) * Math.PI) / 180, (((L.apertura ?? (haz ? 6 : 30))) * Math.PI) / 180], i * 4);
      Pp.set([(L.alcance ?? A * 0.9) / A, (L.ancho ?? A * (haz ? 0.05 : 0.01)) / A, (L.fuerza ?? 0.6) * mul, haz ? 1 : (mul < 1 ? 1 : 0)], i * 4);
      C.set(hex(L.color, [1, 0.96, 0.86]), i * 3);
    });
    g.uniform4fv(P.u.uLo, O);
    g.uniform4fv(P.u.uLp, Pp);
    g.uniform3fv(P.u.uLc, C);
    g.uniform1i(P.u.uNL, this.luces.length);
    g.uniform2f(P.u.uLV, v.aspect, v.t);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }

  _particulas(v, cual) {
    const lista = this.ag.particulas || [];
    if (!lista.length) return;
    const g = this.GLW.gl, R = recursos(this.GLW), P = R.part;
    g.useProgram(P.p);
    this._comun(P);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.bindVertexArray(R.vacio);
    const oscuro = Math.min(1, (this.ag.niebla ?? 0.15) * 2);
    for (const p of lista) {
      const tipo = TIPOS[p.tipo] ?? 1;
      const plano = PLANO.has(tipo);
      if (plano && cual === "detras") continue;          // burbujas, humo, lluvia, insectos, remolino: una sola pasada en el plano de juego
      const burb = tipo === 0;
      const par = plano ? 1.0 : cual === "detras" ? 0.7 : 1.25;
      const dens = (p.densidad ?? 0.3) * (burb ? 0.9 : plano ? 1.0 : cual === "detras" ? 0.55 : 0.12);
      const tam = (cual === "delante" && !plano ? 1.35 : 1.0) * (p.tam ?? 1);
      const zx = p.zona || [0, 1];
      let zy = p.alto || [0, 1];
      if (PART_AIRE.has(tipo) && !p.alto) zy = this.supY > 0 ? (tipo === 10 ? [0, 1] : [this.supY - 0.01, Math.min(1, this.supY + 0.14)]) : [0, 1];
      g.uniform4f(P.u.uCamP, v.camX, par, v.aspect, v.H);
      g.uniform4f(P.u.uPart, tipo, dens, tam, v.t);
      g.uniform4f(P.u.uZona, zx[0] * this.ancho, zx[1] * this.ancho, zy[0], zy[1]);
      g.uniform2f(P.u.uSube, p.sube ?? (tipo === 9 ? 0.03 : 0.1), cual === "detras" ? oscuro : 0);
      const col = p.color ? hex(p.color) : [0, 0, 0];
      g.uniform4f(P.u.uPCol, col[0], col[1], col[2], p.irisado ? 2 : p.color ? 1 : 0);
      g.uniform4f(P.u.uPExtra, tipo === 12 ? (p.sentido ?? 1) : (p.ondula ?? 1), p.abre ?? 0, p.deriva ?? 0, p.dispersa ? 1 : 0);
      g.uniform4f(P.u.uPSup, this.supY, this.aire ? 1 : 0, p.opacidad ?? 1, 0);
      g.drawArrays(g.TRIANGLES, 0, 3);
    }
  }

  _pieza(v, it) {
    const tx = this.texturas(it);
    if (tx === "error") return 0;
    if (!tx) return 1;
    const g = this.GLW.gl, R = recursos(this.GLW), P = R.pieza, u = P.u;
    g.viewport(0, 0, v.W, v.H);
    g.scissor(0, 0, v.W, v.H);
    g.useProgram(P.p);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    this._comun(P);
    for (let i = 0; i < 3; i++) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, tx[i]); }
    g.uniform1i(u.uN, 0); g.uniform1i(u.uA, 1); g.uniform1i(u.uK, 2);
    const capa = it.capa, par = PARALAJE[capa] ?? 1;
    g.uniform4fv(u.uTexRect, it.rect);
    let x = it.x, y = it.y;
    if (it.deriva) {   // deriva lenta (cardúmenes, nieve, casas de larváceo): da la vuelta al tanque
      const vx = (it.deriva.vx ?? 0) / this.altoM, vy = (it.deriva.vy ?? 0) / this.altoM;
      const Lx = this.ancho + 2 * it.ancho, Ly = 1 + 2 * it.alto;
      if (vx) x = ((((x + vx * v.t + it.ancho) % Lx) + Lx) % Lx) - it.ancho;
      if (vy) y = ((((y + vy * v.t + it.alto) % Ly) + Ly) % Ly) - it.alto;
      y += Math.sin(v.t * 0.2 + it.fase) * 0.006;
    }
    if (it.flota) y += this.supY - this.supY0;        // lo que flota sube y baja con la marea
    g.uniform4f(u.uXf, x, y, it.k, it.flip);
    g.uniform4fv(u.uMecer, it.mecer);
    g.uniform3f(u.uTiempo, v.t, it.fase, this.ag.corriente ?? 0.3);
    g.uniform3fv(u.uBase, it.pal.base);
    g.uniform3fv(u.uSecond, it.pal.second);
    g.uniform3fv(u.uAcento, it.pal.acento);
    g.uniform3fv(u.uLuz, this.luz);
    g.uniform3fv(u.uLuzCol, this.luzCol);
    g.uniform3fv(u.uAmb, this.amb);
    g.uniform4fv(u.uBrillo, it.brillo);
    const dl = (DIST[capa] ?? 1) * (capa === "lejano" ? this.kLejano : 1);
    const dist = dl + (it.el.niebla_extra ?? 0) - (capa === "decor" ? 0.6 * (it.el.z ?? 0) : 0);
    g.uniform4f(u.uNiebla, dist, capa === "suelo" ? 2.5 : 0, this.ag.niebla ?? 0.15, MIP[capa] ?? 0);
    g.uniform4f(u.uAgua, capa === "lejano" ? 0 : this.ag.causticas ?? 0, this.ag.atenuacion ?? 0.25, v.t, it.flip);
    const dAire = (DIST[capa] ?? 1) + Math.max(it.el.niebla_extra ?? 0, 0);
    g.uniform4f(u.uMat, it.el.trans_alfa ?? 0.55, (capa === "frente" ? 0.45 : 1) * (it.el.oscurecer_mul ?? 1), it.el.opacidad ?? 1, dAire);
    const ai = this.aire;
    g.uniform4f(u.uAire, ai ? 1 : 0, this.supY, ai?.niebla ?? 0, (v.camX - v.aspect / 2) * 0.15);
    g.uniform3fv(u.uAireLuz, ai ? ai.luzCol : this.luzCol);
    g.uniform3fv(u.uAireAmb, ai ? ai.amb : this.amb);
    const tb = this.temblor;
    if (tb && capa !== "frente") {
      g.uniform4f(u.uTemblor, v.aspect / 2 + tb.zx[0] * this.ancho - v.camX, v.aspect / 2 + tb.zx[1] * this.ancho - v.camX, tb.zy[0], tb.zy[1]);
      g.uniform2f(u.uTemblorF, tb.f, 1 / Math.max(it.ancho, 1e-4));
    } else g.uniform2f(u.uTemblorF, 0, 0);
    g.uniform1f(u.uHaloEsc, 1);
    g.uniform1f(u.uBajoAgua, it.el.bajo_agua ? 1 : 0);
    const lz = this.luzBlanca ? null : this.luzE;
    if (lz && lz.perdida > 0) {
      const ex = lz.caminoCapa(Math.max(0, dist));
      g.uniform3fv(u.uCanB, lz.canal(0, ex)); g.uniform3fv(u.uCanT, lz.canal(1, ex));
    } else { g.uniform3f(u.uCanB, 1, 1, 1); g.uniform3f(u.uCanT, 1, 1, 1); }
    g.bindVertexArray(R.quad);
    // posiciones de dibujo: una, o las repeticiones que cubren la pantalla
    const offs = [0];
    if (it.rep) {
      offs.length = 0;
      const per = it.ancho;
      const sx0 = v.aspect / 2 + (x - v.camX) * par;              // pantalla del origen
      const kmin = Math.floor((-sx0 / par) / per) - 2, kmax = Math.ceil(((v.aspect - sx0) / par) / per) + 1;
      for (let k = kmin; k <= kmax; k++) offs.push(k * per);
    }
    const pasadas = it.brillo2[3] > 0 ? [0, 1] : [0];
    for (const pasada of pasadas) {
      g.uniform4f(u.uBrillo2, it.brillo2[0], it.brillo2[1], pasada, it.brillo2[3]);
      g.uniform1f(u.uHaloEsc, pasada ? 1.35 : 1);
      for (const o of offs) {
        g.uniform4f(u.uCam, v.camX, par, v.aspect, o);
        g.drawElements(g.TRIANGLES, R.nidx, g.UNSIGNED_SHORT, 0);
      }
    }
    return 0;
  }

  dispose() {
    if (this._cub) this.GLW.gl.deleteTexture(this._cub);
    this._cub = undefined;
  }
}

/** Crea la escena de un tanque si el catálogo la trae (si no, null: el Laboratorio usa el fondo provisional). */
export function escenaDe(GLW, cat, id, aviso, opts = {}) {
  const def = cat?.tanques?.[String(id)];
  if (!def) return null;
  try {
    return new Escena(GLW, def, cat, aviso, opts);
  } catch (e) {
    console.error(e);
    aviso?.("No se pudo preparar la escena del tanque " + id + ": " + e.message);
    return null;
  }
}

// Genes visibles del Laboratorio: estado, colores (genes 41–46), acabados, pigmentación,
// ficha de especie (formato kit/especies/_heroes.json) y criatura aleatoria.
import { PATRONES, ZONAS, ALETAS_PATRON } from "./shaders.js";
import { OUT, EXTRA_KEYS, genomaColor, alelo, patIdx, zonaIdx, aletaIdx, ACENTO_USOS, ALETAS_MODOS, VIENTRE_MODOS,
  ACABADOS, PIGMENTOS, pigmentar, acabar, acabadoDe, pigmentoDe, ZONAS_COLOR, ALETAS_SEL, PATRON_EN,
  zonaColorIdx, aletaSelIdx, patronEnIdx, BIOLUM, EFECTOS, EFECTOS_FX, BIO_COLOR, BIO_ROJO, biolumIdx, efectoIdx, efectoFxIdx,
  efectosDe } from "./montaje.js";
export { EXTRA_KEYS, ZONAS, ALETAS_PATRON, ACENTO_USOS, ALETAS_MODOS, VIENTRE_MODOS, ACABADOS, PIGMENTOS, ZONAS_COLOR, ALETAS_SEL, PATRON_EN,
  BIOLUM, EFECTOS, EFECTOS_FX, BIO_COLOR, BIO_ROJO };
export const POS_BOCA = ["superior", "terminal", "inferior"];

// ------------------------------------------------------------------ color
export function hsl2rgb(h, s, l) {
  // igual que colorsys.hls_to_rgb(h/360, l, s)
  h = (((h % 360) + 360) % 360) / 360;
  if (s === 0) return [l, l, l];
  const m2 = l <= 0.5 ? l * (1 + s) : l + s - l * s;
  const m1 = 2 * l - m2;
  const v = (hue) => {
    hue = ((hue % 1) + 1) % 1;
    if (hue < 1 / 6) return m1 + (m2 - m1) * hue * 6;
    if (hue < 0.5) return m2;
    if (hue < 2 / 3) return m1 + (m2 - m1) * (2 / 3 - hue) * 6;
    return m1;
  };
  return [v(h + 1 / 3), v(h), v(h - 1 / 3)];
}
export function rgb2hsl([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l <= 0.5 ? d / (mx + mn) : d / (2 - mx - mn);
  let h;
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}
const mix = (a, b, t) => a.map((x, i) => x * (1 - t) + b[i] * t);
const clamp01 = (c) => c.map((x) => Math.min(1, Math.max(0, x)));
export const toHex = (c) => "#" + c.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, "0")).join("");
export const fromHex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const r3 = (c) => c.map((x) => Math.round(x * 1000) / 1000);

// ------------------------------------------------------------------ estado por defecto
export function defaultGenes() {
  return {
    nombre: "Criatura nueva", id: "criatura_nueva",
    arquetipo: "fusiforme", cabeza: "roma",
    cola: "cola_horquillada", dorsal: "dorsal_simple", anal: "anal_normal", pectoral: "pectoral_normales",
    pelvica: "pelvica_normales", ojo: "ojo_normal", boca: "boca_normal", boca_pos: "terminal",
    alargamiento: 1, altura: 1, cabeza_escala: 1, cola_largo: 1, dorsal_alto: 1, fin_scale: 1, ojo_escala: 1,
    tono: 195, luz: 0.55, sat: 0.35, tono2: 205, luz2: 0.3, sat2: 0.6, belly: 0.45,
    fin: null, iris: [0.85, 0.72, 0.3],
    acabado: "mate", pigmento: "normal",
    patron: "rayas verticales", patron2: "", patron_d: 0.4, patron_c: 0.85, seed: 1,
    // genoma de color ampliado (genes 96–107, kit/COLOR_GENOMA.md); luz2 y sat2 son los genes 96 y 97
    acento: null, acento_uso: "ninguno", aletas_modo: "como el cuerpo", vientre_modo: "claro",
    patron_zona: "todo el cuerpo", patron_ang: null, patron2_zona: "todo el cuerpo", aletas_patron: "liso",
    p2legacy: false,  // true: el segundo patrón viene de «a+b» (codominancia de siempre: un color, el máximo)
    // segunda ampliación (genes 108–115, kit/COLOR_GENOMA_2.md); null = el valor por defecto
    zona_color: "ninguna", zona_tono: null, aleta_color: "ninguna", aleta_tono: null, aletas_patron_en: "todas",
    patron2_d: null, patron2_c: null,
    // efectos por gen (genes 50, 51, 52, 53 y 56; kit/COLOR_GENOMA_3.md, fase 2)
    iridiscencia: 0, biolum: "ninguna", biolum_color: null, fluorescente: false, efecto: "ninguno", efecto_fx: "ninguno",
    cubierta: "escamas_cicloides",
    dorsal_u: null, anal_u: null,
    boca_escala: 1, anal_alto: 1, pectoral_ang: 0, cubierta_escala: 1, extras: null,
    hocico: "", dientes: "", adorno_cabeza: "", adorno_cuerpo: "", barbillon: "", antena: "", aleta_extra: "",
    respiracion: "", adorno_luz: "", adorno_fx: "",
  };
}

/** Colores sin pigmentación ni acabado (lo que guarda la ficha). */
export function coloresCrudos(G) {
  return { base: hsl2rgb(G.tono, G.sat, G.luz), second: hsl2rgb(G.tono2, G.sat2, G.luz2), fin: G.fin ? G.fin.slice() : null, iris: G.iris.slice() };
}
/** Colores efectivos tras la pigmentación (gen 46; montaje.js pigmentar, igual que assemble.pigmentar). */
export function colores(G) {
  let { base, second, fin, iris } = coloresCrudos(G);
  if (G.pigmento && G.pigmento !== "normal") ({ base, second, iris } = pigmentar(G.pigmento, base, second, iris));
  if (G.pigmento !== "normal" && fin) fin = null;
  if (!fin) fin = base.map((x, i) => x * 0.75 + second[i] * 0.25);
  return { base: clamp01(base), second: clamp01(second), fin: clamp01(fin), iris: clamp01(iris) };
}

/** Lo que lee genomaColor (formato de ficha) a partir de los genes del Laboratorio. */
export function genesColorFicha(G) {
  const leg = G.p2legacy && G.patron2;
  return {
    acento: G.acento || null, acento_uso: G.acento_uso, aletas_modo: G.aletas_modo || null, vientre_modo: G.vientre_modo,
    patron: leg ? `${G.patron}+${G.patron2}` : G.patron, patron2: leg ? null : G.patron2 || null,
    patron_zona: G.patron_zona, patron2_zona: G.patron2_zona, patron_ang: G.patron_ang, aletas_patron: G.aletas_patron,
    zona_color: G.zona_color, zona_tono: G.zona_tono, aleta_color: G.aleta_color, aleta_tono: G.aleta_tono,
    aletas_patron_en: G.aletas_patron_en, patron_d: G.patron_d, patron_c: G.patron_c, patron2_d: G.patron2_d, patron2_c: G.patron2_c,
  };
}

/** Aspecto completo para el sombreador: colores + acabado (gen 45) + patrón (47–49) + cubierta (33–34) + genes 96–107. */
export function resolveLook(G, cat) {
  let { base, second, fin, iris } = colores(G);
  const gen = genomaColor(genesColorFicha(G), base, second, G.pigmento === "normal" && G.fin ? G.fin : null,
    { pig: G.pigmento || "normal", acab: G.acabado || "mate" });
  fin = clamp01(gen.fin);
  const L = {
    base, second, fin, iris, belly: G.belly, spec: G.spec ?? 0.35, gloss: 24, trans: 0.5, finSpec: 0.12, finTrans: 0.45,
    specCol: [1, 1, 1], emis: 0, irid: 0, alphaMul: 1, eyeBase: null,
    pat: null, patD: G.patron_d, patC: G.patron_c, seed: G.seed, detail: null,
  };
  // gen 45 (montaje.js acabar, igual que assemble.acabar); «mate» deja el brillo de la ficha
  const a = G.acabado || "mate";
  if (a === "mate") { L.spec = G.spec ?? 0.12; L.gloss = G.spec != null ? 24 : 12; L.finSpec = G.spec != null ? 0.12 : 0.06; }
  else acabar(a, G.pigmento || "normal", L);
  L.base = clamp01(L.base); L.second = clamp01(L.second); L.fin = clamp01(L.fin);
  const pats = [G.patron, G.patron2].filter((p) => p && p !== "liso").map((p) => PATRONES.indexOf(p)).filter((i) => i >= 0);
  if (pats.length) L.pat = [pats[0], pats.length > 1 ? pats[1] : -1];
  L.gen = gen;
  // genes 50, 51, 52, 53 y 56 (montaje.js efectosDe, igual que assemble.efectos_de); null si no lleva ninguno
  gen.fx = efectosDe(G, { pig: G.pigmento || "normal", acab: a, second: L.second, cubierta: G.cubierta });
  L.accent = clamp01(gen.accent);
  const cm = G.cubierta && cat.cubiertas[G.cubierta];
  if (cm) {
    const [nu, nv] = cm.repetir || [20, 8];
    L.detail = { url: OUT + (cm.dir || "cubierta") + "/" + cm.id + "_d.png", nu, nv, str: 0.9 * (cm.fuerza ?? 0.6) };
  }
  return L;
}

// ------------------------------------------------------------------ catálogo de cuerpos de pez
/**
 * Id de un cuerpo de pez: `cuerpo_pez_<arquetipo>[__<cabeza>]`. El arquetipo puede llevar guiones bajos sueltos
 * (`esturion_beluga`, `siluro_cabezon`); la cabeza va tras dos. Solo hace falta cuando la pieza no declara `arquetipo`.
 */
const RE_CUERPO_PEZ = /^cuerpo_pez_((?:[a-z0-9]|_(?!_))+)(?:__(.+))?$/;
export function fishBodies(cat) {
  const out = {};
  for (const [id, m] of Object.entries(cat.piezas)) {
    if (m.plano !== "pez") continue;
    const mm = RE_CUERPO_PEZ.exec(id);
    const arq = m.arquetipo || (mm ? mm[1] : id);
    const cab = m.cabeza || (mm && mm[2] ? mm[2] : "roma");
    (out[arq] ||= {})[cab] = id;
  }
  return out; // {arquetipo: {cabeza: id}}
}

export function bodyId(cat, G) {
  const B = fishBodies(cat);
  const a = B[G.arquetipo] || B.fusiforme || Object.values(B)[0];
  if (!a) return null;
  return a[G.cabeza] || a.roma || Object.values(a)[0];
}

/** Lo que entiende buildFish. */
export function toSpec(cat, G) {
  return {
    cuerpo: bodyId(cat, G), cola: G.cola, dorsal: G.dorsal, anal: G.anal, pectoral: G.pectoral, pelvica: G.pelvica,
    ojo: G.ojo, boca: G.boca, boca_pos: G.boca_pos, alargamiento: G.alargamiento, altura: G.altura,
    cabeza_escala: G.cabeza_escala, cola_largo: G.cola_largo, dorsal_alto: G.dorsal_alto, fin_scale: G.fin_scale,
    ojo_escala: G.ojo_escala, dorsal_u: G.dorsal_u, anal_u: G.anal_u, boca_escala: G.boca_escala, anal_alto: G.anal_alto,
    pectoral_ang: G.pectoral_ang, cubierta_escala: G.cubierta_escala, extras: G.extras || [],
    ...Object.fromEntries(EXTRA_KEYS.map((k) => [k, G[k] || null])),
    ...(G.nado ? { nado: G.nado } : {}),   // gen 64 (tipo de nado), si la ficha lo trae: js/nado.js nadoPez
  };
}

// ------------------------------------------------------------------ librea por sexo (gen 93; kit/COLOR_GENOMA_3.md, fase 3)
// Igual que kit/assemble.py (ficha_sexo, escala_sexo, dimorfismo, montaje_de).
export const SEXOS = ["macho", "hembra"];
export const DIMORFISMOS = ["ninguno", "color", "tamaño", "aletas", "adornos nupciales"];
const SEXO_TAM = ["escala"];
const SEXO_ALETAS = ["cola", "dorsal", "anal", "pectoral", "pelvica", "aleta_extra", "cola_largo", "dorsal_alto", "anal_alto",
  "fin_scale", "dorsal_u", "anal_u", "pectoral_ang"];
const SEXO_ADORNOS = ["adorno_cabeza", "adorno_cuerpo", "adorno_luz", "adorno_fx", "hocico", "dientes", "barbillon", "antena",
  "respiracion", "extras", "piezas", "montaje", "poses", "cuerpo", "boca", "boca_escala", "ojo", "ojo_escala"];
const SEXO_NADA = ["descripcion", "nota", "genes_lab", "genes", "bounds"];
/** ¿La ficha trae dos libreas (`librea_macho` / `librea_hembra`)? */
export const tieneSexos = (f) => !!(f && (f.librea_macho || f.librea_hembra));
/** Sexo de la librea base: `sexo_ficha`, o el que no tiene bloque; con los dos bloques, macho. */
export const sexoBase = (f) => (SEXOS.includes(f?.sexo_ficha) ? f.sexo_ficha : f?.librea_macho && !f?.librea_hembra ? "hembra" : "macho");
/**
 * Ficha de un sexo: FUNDE el bloque `librea_<sexo>` (solo los campos que cambian) sobre la librea base. Único punto de
 * entrada de la fase 3 en el Laboratorio: llamarla antes de fromFicha / resolveLook / montajeDeFicha. Sin bloque para ese
 * sexo (o sin `sexo`) devuelve la ficha tal cual. `colores` y `piezas` se mezclan clave a clave; lo demás se sustituye.
 */
export function fichaSexo(f, sexo = null) {
  const lib = f && sexo ? f["librea_" + sexo] : null;
  if (!lib) return f;
  const o = { ...f, ...lib, sexo };
  for (const k of ["colores", "piezas"]) if (lib[k] && typeof lib[k] === "object" && !Array.isArray(lib[k])) o[k] = { ...(f[k] || {}), ...lib[k] };
  // ficha guardada por el Laboratorio y bloque escrito a mano: los colores del bloque mandan sobre los `genes_lab` de la base
  if (f.genes_lab && !lib.genes_lab) {
    const g = f.genes_lab;
    o.genes_lab = { solo_forma: true, alargamiento: g.alargamiento ?? 1, altura: g.altura ?? 1, cabeza_escala: g.cabeza_escala ?? 1 };
  }
  return o;
}
/** Tamaño de un sexo respecto al mayor de los dos (0..1]. `escala` del bloque es el factor sobre el tamaño de la ficha. */
export function escalaSexo(f, sexo = null) {
  const e = SEXOS.map((s) => +(f?.["librea_" + s]?.escala ?? 1) || 1);
  return (sexo ? e[SEXOS.indexOf(sexo)] ?? 1 : 1) / Math.max(1, ...e);
}
/** Gen 93: alelos que expresa la ficha, deducidos de los campos de sus bloques de sexo → lista (o ["ninguno"]). */
export function dimorfismo(f) {
  const r = new Set();
  for (const s of SEXOS) for (const k of Object.keys(f?.["librea_" + s] || {})) {
    if (SEXO_NADA.includes(k)) continue;
    r.add(SEXO_TAM.includes(k) ? 2 : SEXO_ALETAS.includes(k) ? 3 : SEXO_ADORNOS.includes(k) ? 4 : 1);
  }
  return r.size ? [...r].sort().map((i) => DIMORFISMOS[i]) : ["ninguno"];
}
/**
 * El montaje `mon` con los `colores` de la ficha encima (y `extra`, lo editado en la sesión) y, si la ficha trae `piezas`
 * ({id de pieza: {color, color_zona, escala (factor), id (otra pieza), quitar}}), esos cambios en cada pieza con ese id.
 */
export function montajeDeFicha(mon, f, extra = null) {
  const o = { ...mon, colores: { ...(mon.colores || {}), ...(f?.colores || {}), ...(extra || {}) } };
  const pz = f?.piezas;
  if (pz && typeof pz === "object" && Object.keys(pz).length) {
    o.piezas = mon.piezas.filter((p) => !pz[p.id]?.quitar).map((p) => {
      const c = pz[p.id];
      if (!c) return p;
      const q = { ...p };
      for (const [k, v] of Object.entries(c)) {
        if (k === "escala") {   // factor (o [fx, fz]) sobre la escala que la pieza tiene en el montaje
          const e = Array.isArray(p.escala) ? p.escala : [p.escala ?? 1, p.escala ?? 1], w = Array.isArray(v) ? v : [v, v];
          q.escala = e[0] === e[1] && w[0] === w[1] ? e[0] * w[0] : [e[0] * w[0], e[1] * w[1]];
        }
        else if (k !== "quitar") q[k] = v;
      }
      return q;
    });
  }
  return o;
}

// ------------------------------------------------------------------ fichas
const canonPat = (n) => { if (!n) return ""; const i = patIdx(n); return i >= 0 ? PATRONES[i] : (String(n).trim() === "liso" ? "liso" : ""); };
/** Genes 98–107 de una ficha (o de un bloque «colores») a los genes del Laboratorio, con los nombres canónicos. */
export function leerGenesColor(G, f) {
  G.acento = Array.isArray(f.acento) ? f.acento.slice(0, 3) : null;
  G.acento_uso = ACENTO_USOS[alelo(f.acento_uso, ACENTO_USOS, 0)];
  G.aletas_modo = ALETAS_MODOS[alelo(f.aletas_modo, ALETAS_MODOS, null) ?? (f.fin ? 3 : 0)];
  G.vientre_modo = VIENTRE_MODOS[alelo(f.vientre_modo, VIENTRE_MODOS, 1)];
  G.patron_zona = ZONAS[zonaIdx(f.patron_zona)];
  G.patron2_zona = ZONAS[zonaIdx(f.patron2_zona)];
  G.patron_ang = f.patron_ang == null || f.patron_ang === "" ? null : +f.patron_ang;
  G.aletas_patron = ALETAS_PATRON[aletaIdx(f.aletas_patron)];
  // genes 108–115
  G.zona_color = ZONAS_COLOR[zonaColorIdx(f.zona_color)];
  G.zona_tono = Array.isArray(f.zona_tono) ? f.zona_tono.slice(0, 3) : null;
  G.aleta_color = ALETAS_SEL[aletaSelIdx(f.aleta_color)];
  G.aleta_tono = Array.isArray(f.aleta_tono) ? f.aleta_tono.slice(0, 3) : null;
  G.aletas_patron_en = PATRON_EN[patronEnIdx(f.aletas_patron_en)];
  G.patron2_d = f.patron2_d == null ? null : +f.patron2_d;
  G.patron2_c = f.patron2_c == null ? null : +f.patron2_c;
  // genes 50, 51, 52, 53 y 56
  G.iridiscencia = Math.min(1, Math.max(0, +f.iridiscencia || 0));
  G.biolum = BIOLUM[biolumIdx(f.biolum)];
  G.biolum_color = Array.isArray(f.biolum_color) ? f.biolum_color.slice(0, 3) : null;
  G.fluorescente = Array.isArray(f.fluorescente) ? f.fluorescente.slice(0, 3) : f.fluorescente || false;
  G.efecto = EFECTOS[efectoIdx(f.efecto)];
  G.efecto_fx = EFECTOS_FX[efectoFxIdx(f.efecto_fx)];
  return G;
}
/** Campos de ficha de los genes 98–107 que no tienen el valor por defecto (los que hay que guardar). */
export function escribirGenesColor(G, f = {}) {
  if (G.acento_uso !== "ninguno" || G.acento) f.acento = r3(G.acento || hsl2rgb(rgb2hsl(colores(G).base)[0] + 180, 0.75, 0.5));
  if (G.acento_uso !== "ninguno") f.acento_uso = G.acento_uso;
  if (G.aletas_modo && G.aletas_modo !== "como el cuerpo" && G.aletas_modo !== "propio") f.aletas_modo = G.aletas_modo;
  if (G.vientre_modo && G.vientre_modo !== "claro") f.vientre_modo = G.vientre_modo;
  if (G.patron2 && !G.p2legacy) f.patron2 = G.patron2;
  if (G.patron_zona && G.patron_zona !== "todo el cuerpo") f.patron_zona = G.patron_zona;
  if (G.patron2 && !G.p2legacy && G.patron2_zona && G.patron2_zona !== "todo el cuerpo") f.patron2_zona = G.patron2_zona;
  if (G.patron_ang != null) f.patron_ang = Math.round(G.patron_ang);
  if (G.aletas_patron && G.aletas_patron !== "liso") f.aletas_patron = G.aletas_patron;
  if (G.zona_color && G.zona_color !== "ninguna") { f.zona_color = G.zona_color; if (G.zona_tono) f.zona_tono = r3(G.zona_tono); }
  if (G.aleta_color && G.aleta_color !== "ninguna") { f.aleta_color = G.aleta_color; if (G.aleta_tono) f.aleta_tono = r3(G.aleta_tono); }
  if (G.aletas_patron_en && G.aletas_patron_en !== "todas") f.aletas_patron_en = G.aletas_patron_en;
  if (G.patron2 && G.patron2_d != null) f.patron2_d = Math.round(G.patron2_d * 100) / 100;
  if (G.patron2 && G.patron2_c != null) f.patron2_c = Math.round(G.patron2_c * 100) / 100;
  if (G.acabado && G.acabado !== "mate") f.acabado = G.acabado;
  if (G.pigmento && G.pigmento !== "normal") f.pigmento = G.pigmento;
  // genes 50, 51, 52, 53 y 56: solo si no tienen el valor por defecto
  if (G.iridiscencia > 0) f.iridiscencia = Math.round(G.iridiscencia * 100) / 100;
  if (G.biolum && G.biolum !== "ninguna") { f.biolum = G.biolum; if (G.biolum_color) f.biolum_color = r3(G.biolum_color); }
  if (G.fluorescente) f.fluorescente = Array.isArray(G.fluorescente) ? r3(G.fluorescente) : G.fluorescente;
  if (G.efecto && G.efecto !== "ninguno") f.efecto = G.efecto;
  if (G.efecto_fx && G.efecto_fx !== "ninguno") f.efecto_fx = G.efecto_fx;
  return f;
}

export function fromFicha(cat, f, warn) {
  const G = defaultGenes();
  if (f.genes_lab) Object.assign(G, f.genes_lab);
  const soloForma = !!f.genes_lab?.solo_forma;  // ver fichaSexo: la forma de genes_lab y los colores de la ficha
  delete G.solo_forma;
  G.nombre = f.nombre || f.id || G.nombre;
  G.id = f.id || G.id;
  for (const k of ["cola", "dorsal", "anal", "pectoral", "pelvica", "ojo", "boca"]) if (k in f) G[k] = f[k] || "";
  if (f.boca_pos) G.boca_pos = f.boca_pos;
  for (const k of ["cola_largo", "dorsal_alto", "fin_scale", "ojo_escala", "belly", "seed", "patron_d", "patron_c", "boca_escala",
    "anal_alto", "pectoral_ang", "cubierta_escala"]) if (f[k] != null) G[k] = f[k];
  for (const k of EXTRA_KEYS) G[k] = f[k] || "";
  G.extras = f.extras || null;
  G.dorsal_u = f.dorsal_u || null;
  G.anal_u = f.anal_u || null;
  if (f.nado) G.nado = f.nado;   // gen 64 (tipo de nado): alelo, tal cual
  if (f.cuerpo) {
    const m = cat.piezas[f.cuerpo];
    const mm = RE_CUERPO_PEZ.exec(f.cuerpo);
    const B = fishBodies(cat);
    let arq = m?.arquetipo || (mm && mm[1]);
    let cab = m?.cabeza || (mm && mm[2]) || "roma";
    if (!m) {
      const alt = { disco: "alto", torpedo: "fusiforme", globoso: "oval", alargado: "alargado", serpentiforme: "alargado", deprimido: "robusto" }[arq];
      const use = B[arq] ? arq : (alt && B[alt] ? alt : "fusiforme");
      warn && warn(`La ficha pide ${f.cuerpo}, que aún no está renderizado: uso el arquetipo «${use}»`);
      arq = use;
    }
    if (B[arq] && !B[arq][cab]) { warn && m && warn(`No hay cabeza «${cab}» para «${arq}»`); cab = "roma"; }
    G.arquetipo = arq;
    G.cabeza = cab;
  }
  if (f.genes_lab && !("p2legacy" in f.genes_lab) && G.patron2) G.p2legacy = true;  // ficha guardada antes de los genes 96–107
  if (!f.genes_lab || soloForma) {
    if (f.base) { const [h, s, l] = rgb2hsl(f.base); G.tono = h; G.sat = s; G.luz = l; }
    const sec = f.second || (f.base ? f.base.map((x) => x * 0.5) : null);
    if (sec) { const [h, s, l] = rgb2hsl(sec); G.tono2 = h; G.sat2 = s; G.luz2 = l; }
    if (f.luz2 != null) G.luz2 = +f.luz2;
    if (f.sat2 != null) G.sat2 = +f.sat2;
    G.fin = f.fin || null;
    if (f.iris) G.iris = f.iris;
    if (f.patron) {
      const [a, b] = f.patron.split("+").map((x) => x.trim());
      G.patron = canonPat(a) || "liso"; G.patron2 = canonPat(f.patron2 || b) || "";
      G.p2legacy = !f.patron2 && !!b;
    } else { G.patron = "liso"; G.patron2 = canonPat(f.patron2) || ""; G.p2legacy = false; }
    leerGenesColor(G, f);
    G.cubierta = f.cubierta || "";
    G.acabado = acabadoDe(f.acabado);   // gen 45: la ficha guarda el color sin acabado
    G.spec = f.spec ?? 0.35; // como la referencia: el brillo de la ficha manda (con acabado «mate»)
    G.pigmento = pigmentoDe(f.pigmento);  // gen 46: la ficha guarda el color normal
  }
  return G;
}

export function toFicha(cat, G) {
  const L = resolveLook(G, cat);
  const C = coloresCrudos(G);  // la ficha guarda el color normal y sin acabado (genes 45 y 46 van aparte)
  const mate = !G.acabado || G.acabado === "mate";
  const f = {
    id: (G.id || "criatura").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "criatura",
    nombre: G.nombre,
    cuerpo: bodyId(cat, G),
    cola: G.cola || null, dorsal: G.dorsal || null, anal: G.anal || null, pectoral: G.pectoral || null,
    pelvica: G.pelvica || null, ojo: G.ojo || null, boca: G.boca || null, boca_pos: G.boca_pos,
    base: r3(C.base), second: r3(C.second), ...(G.fin ? { fin: r3(G.fin) } : {}), iris: r3(C.iris),
    patron: (G.p2legacy ? [G.patron, G.patron2] : [G.patron]).filter(Boolean).join("+") || "liso", patron_d: G.patron_d, patron_c: G.patron_c, seed: G.seed,
    cubierta: G.cubierta || null, belly: G.belly, ...(mate ? { spec: Math.round(L.spec * 100) / 100 } : {}),
    ...(mate && L.gloss !== 24 ? { gloss: L.gloss } : {}),
    fin_scale: G.fin_scale, cola_largo: G.cola_largo, dorsal_alto: G.dorsal_alto, ojo_escala: G.ojo_escala,
  };
  for (const k of ["boca_escala", "anal_alto", "pectoral_ang", "cubierta_escala"]) if (G[k] !== defaultGenes()[k]) f[k] = G[k];
  for (const k of EXTRA_KEYS) if (G[k]) f[k] = G[k];
  escribirGenesColor(G, f);
  if (G.extras && G.extras.length) f.extras = G.extras;
  if (G.dorsal_u) f.dorsal_u = G.dorsal_u;
  if (G.anal_u) f.anal_u = G.anal_u;
  // genes del Laboratorio tal cual, para volver a cargar la ficha sin pérdidas
  const genes_lab = {};
  for (const k of ["arquetipo", "cabeza", "alargamiento", "altura", "cabeza_escala", "cola_largo", "dorsal_alto", "fin_scale",
    "ojo_escala", "spec", "tono", "luz", "sat", "tono2", "luz2", "sat2", "belly", "fin", "iris", "acabado", "pigmento", "patron",
    "patron2", "patron_d", "patron_c", "seed", "cubierta", "acento", "acento_uso", "aletas_modo", "vientre_modo", "patron_zona",
    "patron_ang", "patron2_zona", "aletas_patron", "p2legacy", "zona_color", "zona_tono", "aleta_color", "aleta_tono",
    "aletas_patron_en", "patron2_d", "patron2_c", "iridiscencia", "biolum", "biolum_color", "fluorescente", "efecto", "efecto_fx"]) genes_lab[k] = G[k];
  f.genes_lab = genes_lab;
  f.genes = {
    "4 alargamiento": G.alargamiento, "5 altura": G.altura, "6 tamaño de cabeza": G.cabeza_escala, "11 forma de cabeza": G.cabeza,
    "13 posición de la boca": G.boca_pos, "17 tamaño de ojos": G.ojo_escala, "21 largo de cola": G.cola_largo,
    "23 altura de dorsal": G.dorsal_alto, "28 largo de aletas": G.fin_scale, "41 tono base": Math.round(G.tono),
    "42 luminosidad": G.luz, "43 saturación": G.sat, "44 tono secundario": Math.round(G.tono2), "45 acabado": G.acabado,
    "46 pigmentación": G.pigmento, "47 patrón": f.patron, "48 densidad": G.patron_d, "49 contraste": G.patron_c,
    "96 luminosidad secundaria": G.luz2, "97 saturación secundaria": G.sat2,
    "98 tono de acento": Math.round(rgb2hsl(L.accent)[0]), "99 uso del acento": G.acento_uso, "100 color de aletas": G.aletas_modo,
    "101 tono de aletas": Math.round(rgb2hsl(L.fin)[0]), "102 vientre": G.vientre_modo, "103 zona del patrón": G.patron_zona,
    "104 orientación del patrón": G.patron_ang ?? "propia", "105 segundo patrón": G.patron2 || "ninguno",
    "106 zona del segundo patrón": G.patron2_zona, "107 patrón de aletas": G.aletas_patron,
    "108 zona destacada": G.zona_color, "109 tono de la zona": Math.round(rgb2hsl(L.gen.zonaCol)[0]),
    "110 luminosidad de la zona": Math.round(rgb2hsl(L.gen.zonaCol)[2] * 100) / 100, "111 aleta destacada": G.aleta_color,
    "112 tono de la aleta destacada": Math.round(rgb2hsl(L.gen.aletaCol)[0]), "113 patrón de aletas en": G.aletas_patron_en,
    "114 densidad del 2.º patrón": G.patron2_d ?? G.patron_d, "115 contraste del 2.º patrón": G.patron2_c ?? G.patron_c,
    "50 iridiscencia": G.iridiscencia || 0, "51 bioluminiscencia": G.biolum || "ninguna", "52 fluorescencia": G.fluorescente ? "sí" : "no",
    "53 efecto especial": G.efecto || "ninguno", "56 efecto ✦": G.efecto_fx || "ninguno",
    "93 dimorfismo": "ninguno",
  };
  return f;
}

/**
 * Ficha con dos libreas (gen 93) a partir de los genes de cada sexo: Gs = {macho, hembra}. f0 es la ficha de partida (de ella
 * salen el sexo de la librea base, y la `escala` y la `descripcion` de cada bloque). La librea base es la de `sexo_ficha`
 * (macho si la ficha traía los dos bloques) y el otro sexo va en `librea_<sexo>` con solo los campos que cambian, más sus
 * `genes_lab` para volver a abrirla sin pérdidas.
 */
export function toFichaSexos(cat, f0, Gs) {
  const sb = sexoBase(f0), so = sb === "macho" ? "hembra" : "macho";
  const fb = toFicha(cat, Gs[sb]), fo = toFicha(cat, Gs[so]);
  const b0 = f0["librea_" + so] || {}, bb = f0["librea_" + sb] || {};
  const lib = {};
  for (const k of new Set([...Object.keys(fo), ...Object.keys(fb)])) {
    if (k === "id" || k === "nombre" || k === "genes") continue;
    if (JSON.stringify(fo[k] ?? null) !== JSON.stringify(fb[k] ?? null)) lib[k] = fo[k] ?? null;
  }
  const esc = (+b0.escala || 1) / (+bb.escala || 1);
  if (Math.abs(esc - 1) > 1e-6) lib.escala = Math.round(esc * 1000) / 1000;
  if (b0.descripcion) lib.descripcion = b0.descripcion;
  for (const k of ["cientifico", "cm", "tanque", "plano", "nota"]) if (f0[k] != null && fb[k] == null) fb[k] = f0[k];
  fb.sexo_ficha = sb;
  fb["librea_" + so] = lib;
  fb.genes["93 dimorfismo"] = dimorfismo(fb).join(" + ");
  return fb;
}

// ------------------------------------------------------------------ aleatorio
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const chance = (p) => Math.random() < p;

export function randomGenes(cat, lists, opt = {}) {
  const G = defaultGenes();
  const B = fishBodies(cat);
  G.arquetipo = pick(Object.keys(B));
  const cabs = Object.keys(B[G.arquetipo]);
  G.cabeza = chance(0.55) && cabs.includes("roma") ? "roma" : pick(cabs);
  const choose = (cat, pNone = 0, pFant = 0.12, pref = null, pPref = 0) => {
    const l = lists[cat] || [];
    if (!l.length) return "";
    if (chance(pNone)) return "";
    if (pref && chance(pPref) && l.some((m) => m.id === pref)) return pref;
    const normal = l.filter((m) => !m.fantasia), fant = l.filter((m) => m.fantasia);
    return (fant.length && chance(pFant) ? pick(fant) : pick(normal.length ? normal : l)).id;
  };
  G.cola = choose("cola", 0, 0.1);
  G.dorsal = choose("dorsal", 0.05, 0.1, "dorsal_simple", 0.3);
  G.anal = choose("anal", 0.05, 0, "anal_normal", 0.5);
  G.pectoral = choose("pectoral", 0, 0.1, "pectoral_normales", 0.45);
  G.pelvica = choose("pelvica", 0.08, 0, "pelvica_normales", 0.5);
  G.ojo = choose("ojo", 0, 0, "ojo_normal", 0.55);
  G.boca = choose("boca", 0, 0, "boca_normal", 0.5);
  G.boca_pos = pick(["superior", "terminal", "terminal", "terminal", "inferior"]);
  G.alargamiento = rnd(0.85, 1.2); G.altura = rnd(0.85, 1.2); G.cabeza_escala = rnd(0.9, 1.15);
  G.cola_largo = rnd(0.8, 1.3); G.dorsal_alto = rnd(0.8, 1.4); G.fin_scale = rnd(0.85, 1.35); G.ojo_escala = rnd(0.85, 1.3);
  G.tono = rnd(0, 360); G.sat = rnd(0.15, 0.85); G.luz = rnd(0.3, 0.7);
  G.tono2 = chance(0.5) ? (G.tono + rnd(120, 240)) % 360 : (G.tono + rnd(-40, 40) + 360) % 360;
  G.sat2 = rnd(0.4, 1); G.luz2 = chance(0.5) ? rnd(0.1, 0.35) : rnd(0.5, 0.8);
  G.belly = rnd(0.2, 0.6);
  G.acabado = chance(0.5) ? "mate" : pick(ACABADOS);
  G.pigmento = chance(0.85) ? "normal" : pick(PIGMENTOS);
  G.patron = chance(0.1) ? "liso" : pick(PATRONES);
  G.patron2 = chance(0.22) ? pick(PATRONES.filter((p) => p !== G.patron && p !== "liso")) : "";
  G.p2legacy = false;
  G.patron_d = rnd(0.1, 0.9); G.patron_c = rnd(0.6, 1); G.seed = Math.floor(rnd(1, 99));
  // genes 96–107: los alelos dominantes son los más frecuentes
  G.acento_uso = chance(0.65) ? "ninguno" : pick(ACENTO_USOS.slice(1));
  G.acento = G.acento_uso !== "ninguno" ? hsl2rgb(rnd(0, 360), rnd(0.65, 1), rnd(0.42, 0.62)) : null;
  const pond = (pares) => { let r = Math.random() * pares.reduce((a, [, p]) => a + p, 0); for (const [v, p] of pares) { if ((r -= p) <= 0) return v; } return pares[0][0]; };
  G.aletas_modo = pond([["como el cuerpo", 0.55], ["secundario", 0.12], ["acento", G.acento ? 0.08 : 0], ["propio", 0.1], ["transparente", 0.08], ["oscurecido hacia el borde", 0.07]]);
  if (G.aletas_modo === "propio") G.fin = hsl2rgb(rnd(0, 360), rnd(0.4, 0.95), rnd(0.35, 0.65));
  G.vientre_modo = pond([["claro", 0.72], ["igual al cuerpo", 0.1], ["oscuro", 0.06], ["secundario", 0.07], ["acento", G.acento ? 0.05 : 0]]);
  // los alelos que ya tienen sitio propio (máscara, ocelos, bandas sueltas, degradados) van sin zona
  const LOCAL = new Set(["ribete", "bicolor", "tuxedo", "panda", "máscara", "tancho", "ojos falsos", "ombré", "contrasombreado",
    "franja lateral", "banda única", "banda ocular", "ocelo caudal", "mancha humeral", "degradado caudal"]);
  G.patron_zona = LOCAL.has(G.patron) || chance(0.65) ? "todo el cuerpo" : pick(ZONAS.slice(1));
  G.patron2_zona = LOCAL.has(G.patron2) || chance(0.6) ? "todo el cuerpo" : pick(ZONAS.slice(1));
  G.patron_ang = chance(0.75) ? null : Math.round(rnd(0, 90));
  G.aletas_patron = chance(0.6) ? "liso" : pick(ALETAS_PATRON.slice(1));
  // genes 108–115: los alelos dominantes (ninguna, todas, los del patrón 1) son los más frecuentes
  G.zona_color = chance(0.75) ? "ninguna" : pick(ZONAS_COLOR.slice(1));
  if (G.zona_color !== "ninguna") G.zona_tono = chance(0.3) ? hsl2rgb(0, 0, chance(0.5) ? 0.95 : 0.06) : hsl2rgb(rnd(0, 360), rnd(0.5, 1), rnd(0.3, 0.7));
  G.aleta_color = chance(0.75) ? "ninguna" : pond([["caudal", 0.35], ["dorsal", 0.15], ["anal", 0.08], ["pectorales", 0.1], ["pélvicas", 0.1], ["impares", 0.14], ["pares", 0.08]]);
  if (G.aleta_color !== "ninguna") G.aleta_tono = hsl2rgb(rnd(0, 360), rnd(0.5, 1), rnd(0.35, 0.65));
  G.aletas_patron_en = G.aletas_patron === "liso" || chance(0.7) ? "todas"
    : pick(PATRON_EN.slice(G.aleta_color !== "ninguna" ? 1 : 2));
  if (G.patron2 && chance(0.5)) { G.patron2_d = rnd(0.05, 0.95); G.patron2_c = rnd(0.5, 1); }
  // efectos por gen (50, 51, 52, 53 y 56): poco frecuentes; los ✦ solo con la casilla de fantasía (opt.fantasia)
  if (chance(0.14)) G.iridiscencia = Math.round(rnd(0.3, 1) * 100) / 100;
  if (chance(0.07)) { G.biolum = pick(BIOLUM.slice(1)); if (chance(0.5)) G.biolum_color = hsl2rgb(rnd(150, 260), 0.9, 0.6); }
  if (chance(0.06)) G.fluorescente = true;
  if (chance(0.06)) G.efecto = pick(EFECTOS.slice(1));
  if (opt.fantasia && chance(0.3)) G.efecto_fx = pick(EFECTOS_FX.slice(1));
  for (const k of EXTRA_KEYS) {
    const l = (cat.categorias[k] || []).map((id) => cat.piezas[id]).filter((m) => m && !m.fantasia);
    if (l.length && chance(k === "dientes" || k === "barbillon" || k === "aleta_extra" ? 0.18 : 0.07)) G[k] = pick(l).id;
  }
  const cubs = Object.keys(cat.cubiertas);
  G.cubierta = chance(0.08) ? "" : pick(cubs.filter((c) => c.startsWith("escamas")).concat(chance(0.3) ? cubs : []));
  G.iris = hsl2rgb(rnd(20, 60), rnd(0.5, 0.9), rnd(0.4, 0.6));
  if (chance(0.2)) G.iris = hsl2rgb(rnd(0, 360), 0.8, 0.5);
  G.nombre = "Criatura al azar";
  G.id = "aleatoria_" + Math.floor(Math.random() * 1e5);
  return G;
}

// ------------------------------------------------------------------ forma heredable (kit/FORMA_PLANOS.md)
// Genes nuevos al final de la tabla (los últimos usados eran 108–115, de color), copias `alelo:variante`, genoma de
// forma deducido del montaje de la especie y cruce de dos peces. El montaje de un genotipo lo hace js/planos.js.
import { mezclarColores, redE, LIM_K } from "./planos.js";
export { mezclarColores, mezclaColor } from "./planos.js";

/** Genes 116–119, con el formato de la tabla de js/catalogo_genes.js. */
export const GENES_FORMA = [
  { n: 116, nombre: "Variante de cuerpo", tipo: "D", alelos: "los cuerpos del plano (lista de planos/<plano>.json → cuerpos), ordenados por parecido", herencia: "Aleatoria", crom: 1 },
  { n: 117, nombre: "Largo de extremidades", tipo: "C", alelos: "de cortas a muy largas: patas, brazos y tentáculos", herencia: "Intermedia", crom: 3 },
  { n: 118, nombre: "Tamaño de pinzas", tipo: "C", alelos: "de pequeñas a enormes", herencia: "Intermedia", crom: 3 },
  { n: 119, nombre: "Largo de pico u hocico", tipo: "C", alelos: "de corto a muy largo", herencia: "Intermedia", crom: 2 },
];
/** Genes de la Tabla que mandan en alguna ranura de montaje (FORMA_PLANOS.md, sección c). */
export const GENES_DE_FORMA = [4, 5, 6, 8, 9, 11, 12, 14, 15, 16, 17, 18, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 35, 36, 37, 39, 116, 117, 118, 119];

/** Copia de un gen de forma: el alelo del documento más la variante del plano (`"pinzas trituradoras:violinista_pinza_mayor"`). */
export const copiaForma = (alelo, variante) => `${alelo}:${variante}`;
/** `"alelo:variante"` → {alelo, variante}; sin dos puntos, variante null (la copia queda latente en un plano sin variantes). */
export function leerCopia(s) {
  const t = String(s ?? ""), i = t.indexOf(":");
  return i < 0 ? { alelo: t, variante: null } : { alelo: t.slice(0, i), variante: t.slice(i + 1) };
}
/** Nombre legible de una variante (un juego de piezas): «violinista pata 1+2+3+4», «violinista pinza mayor + menor». */
export function nombreVariante(id) {
  const ps = String(id ?? "").split("+").map((x) => x.replace(/^cuerpo_/, "").replace(/_/g, " ").trim()).filter(Boolean);
  if (ps.length < 2) return ps[0] || "";
  const w = ps.map((x) => x.split(" "));
  let n = 0;
  while (n < w[0].length - 1 && w.every((x) => x.length > n + 1 && x[n] === w[0][n])) n++;
  if (!n) return ps.join(" + ");
  const colas = w.map((x) => x.slice(n).join(" "));
  return `${w[0].slice(0, n).join(" ")} ${colas.join(colas.every((c) => c.length <= 2) ? "+" : " + ")}`;
}
const bonito = nombreVariante;
/** Alelo del documento que cumple una variante en ese gen: el de sus piezas (`gen_doc`) o, si no lo declaran, la parte de la tabla. */
function aleloDoc(P, r, aid, n) {
  const A = P.alelos[r]?.[aid], R = P.ranuras[r];
  const d = (A?.gen_doc || []).find((x) => x[0] === n);
  return d ? String(d[1]) : String(R.parte_tabla || r).toLowerCase();
}

/**
 * Genoma de forma de un genotipo (el de una especie de montaje se deduce de su montaje: `K.genotipo(id)` en js/planos.js).
 * P = planos/<familia>.json. Devuelve {n.º de gen: {v, partes}}: `v` es lo que se ve y `partes` una entrada por ranura que
 * ese gen gobierna en la criatura: {ranura, copias: ["alelo:variante", "alelo:variante"]} en los discretos (la especie
 * base se toma como homocigota), {ranura, n} en los que cuentan repeticiones (8, 9, 18) y {ranura, k} en los continuos
 * (1 = lo típico de su alelo). El 116 es el cuerpo; el 4 y el 5, su estirado.
 */
export function genomaForma(P, g) {
  const out = {};
  const pon = (n, parte) => (out[n] ||= { v: "", partes: [] }).partes.push(parte);
  pon(116, { ranura: "cuerpo", copias: [copiaForma("cuerpo", g.cuerpo), copiaForma("cuerpo", g.cuerpo)] });
  const [kx, kz] = g.cuerpo_k || [1, 1];
  pon(4, { ranura: "cuerpo", k: kx }); pon(5, { ranura: "cuerpo", k: kz });
  for (const [r, aid] of Object.entries(g.alelos || {})) {
    const R = P.ranuras[r];
    if (!R || aid == null) continue;
    for (const n of R.genes || []) { const c = copiaForma(aleloDoc(P, r, aid, n), aid); pon(n, { ranura: r, copias: [c, c] }); }
    if (R.gen_n) pon(R.gen_n, { ranura: r, n: g.n?.[r] ?? null });
    for (const n of R.gen_cont || []) pon(n, { ranura: r, k: g.k?.[r] ?? 1 });
  }
  const x = (k) => "×" + (+k).toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const varias = (ps, f) => (ps.length > 1 ? ps.map((p) => `${p.ranura.replace(/_/g, " ")}: ${f(p)}`).join(" · ") : f(ps[0]));
  for (const [n, e] of Object.entries(out)) {
    const ps = e.partes;
    if (ps[0].copias) e.v = varias(ps, (p) => bonito(leerCopia(p.copias[0]).variante));
    else if ("n" in ps[0]) e.v = varias(ps, (p) => (p.n == null ? "un haz (no cuenta)" : +n === 8 ? `${redE(p.n / 2)} ${redE(p.n / 2) === 1 ? "par" : "pares"} (${p.n} patas)`
      : +n === 18 && p.n === 1 && P.simetria !== "espejo_x" ? "2 (uno a la vista)" : String(p.n)));
    else e.v = varias(ps, (p) => x(p.k));
  }
  // lo que el plano tiene como ranura y esta criatura no lleva: alelo «ninguno»
  for (const [r, R] of Object.entries(P.ranuras)) if (!R.fija && (g.alelos?.[r] ?? null) == null)
    for (const n of R.genes || []) out[n] ||= { v: "ninguno", partes: [{ ranura: r, copias: ["ninguno", "ninguno"] }] };
  return out;
}

/** Traducción inversa: del genoma de forma (`genomaForma`) a {cuerpo, alelos, n, k, cuerpo_k}; manda la primera copia. */
export function formaDeGenoma(G) {
  const g = { cuerpo: null, alelos: {}, n: {}, k: {}, cuerpo_k: [1, 1] };
  for (const [n, e] of Object.entries(G)) for (const p of e.partes) {
    if (p.ranura === "cuerpo") {
      if (+n === 116) g.cuerpo = leerCopia(p.copias[0]).variante;
      else if (+n === 4) g.cuerpo_k[0] = p.k; else if (+n === 5) g.cuerpo_k[1] = p.k;
    } else if (p.copias) g.alelos[p.ranura] = p.copias[0] === "ninguno" ? null : leerCopia(p.copias[0]).variante;
    else if ("n" in p) g.n[p.ranura] = p.n;
    else g.k[p.ranura] = p.k;
  }
  return g;
}

// campos de una ficha de pez que son color (los mezcla `mezclarColores` con la herencia de su gen)
const PEZ_COLOR = ["base", "second", "fin", "iris", "belly", "spec", "gloss", "patron", "patron2", "patron_d", "patron_c", "patron2_d", "patron2_c",
  "patron_ang", "seed", "acento", "acento_uso", "aletas_modo", "vientre_modo", "patron_zona", "patron2_zona", "aletas_patron", "zona_color",
  "zona_tono", "aleta_color", "aleta_tono", "aletas_patron_en", "acabado", "pigmento", "cubierta", "iridiscencia", "biolum", "biolum_color",
  "fluorescente", "efecto", "efecto_fx"];
const PEZ_PIEZAS = ["cola", "dorsal", "anal", "pectoral", "pelvica", "ojo", "boca"];
const PEZ_CONT = ["alargamiento", "altura", "cabeza_escala", "cola_largo", "dorsal_alto", "fin_scale", "ojo_escala", "boca_escala", "anal_alto", "cubierta_escala"];
// extras donde «ninguno» domina (genes 12, 15, 30 y 36–40): con un solo progenitor que lo lleve se ve en 1 de cada 4 crías
const PEZ_DOMINA_AUSENTE = new Set(["hocico", "dientes", "adorno_cabeza", "adorno_cuerpo", "antena", "adorno_luz", "adorno_fx"]);

/**
 * Cría de dos peces (genes del Laboratorio; el dibujo sigue siendo resolveLook + buildFish). Piezas y arquetipo: de uno de
 * los dos; continuos: intermedia con una desviación pequeña; color: `mezclarColores`, la misma regla que las crías de
 * montaje (en tanques reales los tonos a más de 60° no se mezclan; en F1, F2 y F3, por el camino corto).
 * rng = azar(semilla) de js/planos.js.
 */
export function cruzarPeces(cat, Ga, Gb, rng, tanque = null) {
  const fa = toFicha(cat, Ga), fb = toFicha(cat, Gb);
  const col = (f) => Object.fromEntries(PEZ_COLOR.filter((k) => f[k] != null).map((k) => [k, f[k]]));
  const f = { id: `cria_${Ga.id}_x_${Gb.id}`, nombre: `Cría de ${Ga.nombre} × ${Gb.nombre}` };
  const src = rng.random() < 0.5 ? Ga : Gb;   // el cuerpo (arquetipo y cabeza) es de uno de los dos, como el gen 116
  f.cuerpo = bodyId(cat, src);
  for (const k of PEZ_PIEZAS) f[k] = rng.choice([Ga[k], Gb[k]]) || null;
  f.boca_pos = rng.choice([Ga.boca_pos, Gb.boca_pos]);
  for (const k of ["dorsal", "anal"]) { const de = f[k] === Ga[k] ? Ga : Gb; if (de[k + "_u"]) f[k + "_u"] = de[k + "_u"]; }
  f.pectoral_ang = (f.pectoral === Ga.pectoral ? Ga : Gb).pectoral_ang || 0;
  for (const k of EXTRA_KEYS) {
    const a = Ga[k] || "", b = Gb[k] || "";
    f[k] = a && b ? rng.choice([a, b]) : rng.random() < (PEZ_DOMINA_AUSENTE.has(k) ? 0.25 : 0.5) ? a || b : "";
  }
  const ex = rng.choice([Ga.extras, Gb.extras]);
  if (ex && ex.length) f.extras = ex;
  const g = { solo_forma: true };
  for (const k of PEZ_CONT) {
    const v = Math.min(LIM_K[1] + 0.15, Math.max(LIM_K[0] - 0.1, ((Ga[k] ?? 1) + (Gb[k] ?? 1)) / 2 + rng.gauss(0, 0.03)));
    (k === "alargamiento" || k === "altura" || k === "cabeza_escala" ? g : f)[k] = Math.round(v * 1000) / 1000;
  }
  Object.assign(f, mezclarColores(col(fa), col(fb), rng, String(tanque ?? "").toUpperCase().startsWith("F")));
  f.genes_lab = g;
  const G = fromFicha(cat, f, null);
  G.nombre = f.nombre; G.id = f.id;
  return G;
}

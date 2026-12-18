// La partida: crearla, cargarla, guardarla, exportarla e importarla, y hacer correr el tiempo.
// Toda la lógica del juego es del núcleo de simulación (app/sim); aquí solo se le da cuerda y se guarda.
import * as S from "../../sim/dist/index.js";
import { almacen } from "./almacen.js";
import { fmtDuracion, usarReloj } from "./ui.js";

export { S };

/** Formato del archivo de guardado: una envoltura con su propia versión alrededor de la partida del núcleo. */
// Envoltura 2: partidas de después de la integración motor ↔ simulación (las 500 especies con genoma; los rasgos
// guardados usan la familia de forma). Las de la envoltura 1 no se continúan: se apartan y se empieza otra.
// Envoltura 3 (segunda pasada): especies base en pareja, capacidad por tamaño de tanque, y la envoltura guarda además
// la genealogía, la crónica (el diario largo) y los ajustes de la app. Las de la envoltura 2 se MIGRAN al abrirlas:
// la partida del núcleo vale tal cual y a cada especie base que estaba sola se le trae pareja (ver `migrar`).
// Envoltura 4 (tercera pasada): la genealogía, el diario largo, la hora del día y las llaves de los tanques viven
// dentro de la partida del núcleo (versión 2); la envoltura solo guarda lo que es de esta app (qué tanque se mira,
// hasta dónde se ha leído el diario, luz de día y noche, sonido). Las de la envoltura 3 se MIGRAN al abrirlas: su
// genealogía y su crónica pasan a la partida (ver `adoptar`).
export const FORMATO = "acuario-partida", ENVOLTURA = 4, ENVOLTURA_MINIMA = 2;
export const TANQUE_INICIAL = S.AJUSTES.progresion.primerTanque || "1";
/** Ajustes de la app que el jugador puede cambiar (hoja «Partida»). Se guardan con la partida. */
export const AJUSTES_APP = { diaNoche: true, sonido: false };
/** Velocidades que ofrece la interfaz (el núcleo admite de 0 a AJUSTES.velocidadMaxima). */
export const VELOCIDADES = [0.25, 0.5, 0.75, 1, 4, 16, 64].filter((v) => v <= S.AJUSTES.velocidadMaxima);

export const E = {
  p: null,            // la partida (datos planos del núcleo)
  banco: null,        // especies base con genoma
  tanque: TANQUE_INICIAL,   // tanque que se está mirando
  velocidadAntes: 1,  // la que había antes de la pausa
  sucia: false,       // hay cambios sin guardar
  guardado: null,     // momento real del último guardado
  error: null,
  aviso: null,        // algo que contar al abrir (una partida migrada, por ejemplo)
  ajustes: { ...AJUSTES_APP },
  diarioLeido: 0,     // momento de juego hasta el que se ha leído el diario (para el aviso de novedades)
  /** Genealogía (la lleva el núcleo dentro de la partida): id -> {n, e, s, p: [id, id], t, q, x?, f?}. */
  get genea() { return E.p?.genealogia || {}; },
  /** El diario largo (también del núcleo): sucesos del más antiguo al más reciente. */
  get cronica() { return E.p?.diario || []; },
};
// el reloj que se enseña («Día N · hh:mm») es el del núcleo: la partida sabe a qué hora del día empezó
usarReloj((t) => (E.p ? S.horaDe(E.p, t) : null));

/** Cambia un ajuste de la app (día y noche, sonido). Las llaves de los tanques son de la partida: `ponerProgresion`. */
export function ponerAjuste(k, v) { E.ajustes[k] = v; E.sucia = true; }
/** Tanques con llave, sí o no, en esta partida (lo guarda y lo impone el núcleo). */
export function ponerProgresion(si) { S.ponerProgresion(E.p, !!si); E.sucia = true; }

/** `planos`: las familias de forma de out/planos (hacen falta para todo lo que no es pez). */
export function preparar(cat, planos = null) {
  E.banco = planos ? S.crearBanco(cat.especies, { planos, montajes: cat.montajes }) : S.crearBanco(cat.especies);
}

export function nueva(semilla = (Math.random() * 0xffffffff) >>> 0) {
  const p = S.nuevaPartida({ semilla, ahora: Date.now() });
  S.abrirTanque(p, TANQUE_INICIAL);
  S.poblarInicial(p, E.banco, TANQUE_INICIAL);
  E.p = p;
  E.tanque = TANQUE_INICIAL;
  E.diarioLeido = 0;
  E.sucia = true;
  return p;
}

// ------------------------------------------------------------------ genealogía y diario largo (los lleva el núcleo)
/** Se conservan por si alguien las llama: la genealogía y el diario largo los mantiene ya el núcleo, al momento. */
export function censar() {}
export function cronicar() {}
/** Hijos conocidos de un individuo (ids), por orden de nacimiento. */
export const hijosDe = (id) => S.hijosDe(E.p, id);

/**
 * Novedades del diario desde la última vez que se abrió: formas nuevas (variantes y formas en prueba) y, aparte, lo
 * que no pasa todos los días (especies nuevas y legendarios). Para el aviso del botón «Diario».
 */
export function novedades() {
  const D = E.p?.diario || [];
  let formas = 0, grandes = 0;
  for (let k = D.length - 1; k >= 0 && D[k].t > E.diarioLeido; k--) {
    const t = D[k].tipo;
    if (t === "especie nueva" || t === "legendario") grandes++;
    else if (t === "variante" || t === "en prueba") formas++;
  }
  return { formas, grandes, total: formas + grandes };
}
export function diarioLeido() { if (E.p && E.diarioLeido !== E.p.reloj.t) { E.diarioLeido = E.p.reloj.t; E.sucia = true; } }

/** Texto de guardado: la envoltura y, dentro, la partida tal como la escribe el núcleo. */
export function texto() {
  E.p.reloj.real = Date.now();
  const cab = { formato: FORMATO, envoltura: ENVOLTURA, guardado: Date.now(),
    vista: { tanque: E.tanque, velocidadAntes: E.velocidadAntes, diarioLeido: E.diarioLeido }, ajustes: E.ajustes };
  return JSON.stringify(cab).slice(0, -1) + ',"partida":' + S.guardar(E.p) + "}";
}

/** Lee un texto de guardado (o una partida suelta del núcleo). Lanza un error con texto para enseñar si no vale. */
export function leer(txt) {
  let o;
  try { o = JSON.parse(txt); } catch { throw new Error("El archivo no es una partida: no se puede leer."); }
  if (o && o.formato === FORMATO) {
    if (o.envoltura > ENVOLTURA) throw new Error("La partida se guardó con una versión más nueva de la app.");
    if (!(o.envoltura >= ENVOLTURA_MINIMA)) throw new Error("La partida es de una versión anterior de la app y no se puede continuar.");
    return { p: S.cargar(o.partida), vista: o.vista || {}, guardado: o.guardado || null, envoltura: o.envoltura,
      ajustes: o.ajustes || null, genealogia: o.genealogia || null, cronica: Array.isArray(o.cronica) ? o.cronica : null };
  }
  throw new Error("El archivo no es una partida del Acuario.");
}

/**
 * Migra una partida de la envoltura 2 (un ejemplar por especie, 20 por tanque): la partida del núcleo vale tal cual;
 * a cada especie base que tiene ejemplares pero ninguna pareja posible de su especie se le trae una, del sexo que
 * falta, mientras quepa. Devuelve cuántas criaturas han llegado.
 */
export function migrar(p) {
  let llegan = 0;
  for (const t of Object.keys(p.tanques)) {
    for (const especie of E.banco.porTanque[t] || []) {
      if (E.banco.sinGenoma.includes(especie)) continue;
      const suyas = S.residentes(p, t).filter((i) => i.entrada === especie);
      if (!suyas.length || suyas.some((i) => S.tieneParejaDeSuEspecie(p, i))) continue;
      const sexo = suyas[0].genoma.sexo === "macho" ? "hembra" : "macho";
      if (S.soltarEspecie(p, E.banco, t, especie, { sexo }).ok) llegan++;
    }
  }
  return llegan;
}

function adoptar({ p, vista, envoltura, ajustes, genealogia, cronica }) {
  let aviso = null;
  if (envoltura != null && envoltura < 4) {
    // envoltura 3: la genealogía y la crónica que guardaba la app pasan a la partida del núcleo (que al migrar de su
    // versión 1 ya ha reconstruido lo que podía con quien vive ahora), y las llaves de los tanques, también
    if (genealogia && typeof genealogia === "object") { p.genealogia = { ...p.genealogia, ...genealogia }; S.censar(p); }
    if (Array.isArray(cronica) && cronica.length > p.diario.length) p.diario = cronica.slice(-S.AJUSTES.diarioMax);
    if (ajustes && typeof ajustes.progresion === "boolean") S.ponerProgresion(p, ajustes.progresion);
  }
  if (envoltura != null && envoltura < 3) {
    const n = migrar(p);
    aviso = "Partida de la versión anterior, puesta al día: los tanques admiten ahora más criaturas" + (n ? ` y ${n === 1 ? "ha llegado pareja para 1 especie que estaba sola" : `han llegado parejas para ${n} especies que estaban solas`}.` : ".");
  }
  E.p = p;
  E.aviso = aviso;
  E.ajustes = { ...AJUSTES_APP };
  for (const k of Object.keys(AJUSTES_APP)) if (ajustes && typeof ajustes[k] === "boolean") E.ajustes[k] = ajustes[k];
  if (envoltura != null && envoltura < 3) S.ponerProgresion(p, Object.keys(p.tanques).length <= 1 && S.AJUSTES.progresion.activa);
  // el diario: si la partida no dice hasta dónde se leyó (o viene de otra versión), se da todo por leído
  E.diarioLeido = typeof vista.diarioLeido === "number" ? Math.min(vista.diarioLeido, p.reloj.t) : p.reloj.t;
  E.tanque = p.tanques[vista.tanque] ? vista.tanque : Object.keys(p.tanques)[0] || TANQUE_INICIAL;
  E.velocidadAntes = vista.velocidadAntes > 0 ? vista.velocidadAntes : 1;
  if (!p.tanques[E.tanque]) { S.abrirTanque(p, E.tanque); S.poblarInicial(p, E.banco, E.tanque); }
}

/** Modo mini: no se escribe nunca (ni la partida ni lo que no se entiende). */
let soloLeer = false;
/** Vuelve a leer lo guardado (modo mini: por si la app grande ha cambiado algo). true si ha cambiado. */
export async function releer() {
  try {
    const txt = await almacen.leer();
    if (!txt) return false;
    const o = leer(txt);
    if (o.guardado && o.guardado === E.guardado) return false;
    adoptar(o); E.guardado = o.guardado; ponerAlDia();
    return true;
  } catch { return false; }
}

/** Al abrir la app: carga lo guardado y lo pone al día, o empieza una partida. Devuelve el resumen de la ausencia. */
export async function iniciar(op = {}) {
  soloLeer = !!op.soloLeer;
  let txt = null;
  try { txt = await almacen.leer(); } catch (e) { E.error = "No se pudo leer la partida guardada: " + e.message; }
  if (txt) {
    try {
      const o = leer(txt);
      adoptar(o);
      if (soloLeer) E.guardado = o.guardado;
      return { nueva: false, ausencia: ponerAlDia() };
    } catch (e) {
      // no se pisa lo que no se entiende: se deja a un lado y se empieza de cero
      E.error = "La partida guardada no se pudo abrir: " + e.message + " Se ha empezado un acuario nuevo.";
      if (!soloLeer) try { localStorage.setItem("acuario.partida.ilegible", txt.slice(0, 4_000_000)); } catch { /* demasiado grande */ }
    }
  }
  nueva();
  return { nueva: true, ausencia: null };
}

/** Calcula de una vez lo ocurrido desde el último avance (app cerrada o ventana oculta) y lo resume. */
export function ponerAlDia() {
  const r = S.ponerAlDia(E.p, Date.now());
  if (r.juego > 0) E.sucia = true;
  return { ...r, lineas: resumir(r.sucesos, r) };
}

/** Avanza con la app abierta: ms reales a la velocidad elegida. Devuelve los sucesos. */
export function avanzar(dtReal) {
  const s = S.avanzar(E.p, dtReal);
  if (s.length || E.p.reloj.velocidad > 0) E.sucia = true;   // el reloj también se guarda
  return s;
}

export function velocidad() { return E.p.reloj.velocidad; }
/**
 * Ritmo del nado y del agua según la velocidad del tiempo: por debajo de 1× todo va a cámara lenta en la misma
 * proporción; por encima se acelera con tope (4× → 2, 16× → 3, 64× → 4) para que los animales se sigan leyendo.
 * En pausa nadan al ritmo de la velocidad que había.
 */
export function ritmoNado(v = E.p.reloj.velocidad) {
  if (!(v > 0)) v = E.velocidadAntes || 1;
  return v <= 1 ? v : 1 + Math.log2(v) / 2;
}
export function ponerVelocidad(v) {
  if (v > 0) E.velocidadAntes = v;
  S.ponerVelocidad(E.p, v);
  E.sucia = true;
}
export function pausar(si = E.p.reloj.velocidad > 0) { ponerVelocidad(si ? 0 : E.velocidadAntes || 1); }

let guardando = null;
/** Guarda ya (si hay algo que guardar o se fuerza). Nunca lanza: apunta el error en E.error. */
export async function guardar(forzar = false) {
  if (soloLeer) return true;
  if (!E.p || (!forzar && !E.sucia)) return true;
  if (guardando) await guardando;
  E.sucia = false;
  guardando = almacen.escribir(texto()).then(() => { E.guardado = Date.now(); E.error = null; return true; },
    (e) => { E.sucia = true; E.error = "No se pudo guardar: " + (e?.message || e); return false; });
  const ok = await guardando;
  guardando = null;
  return ok;
}

export function importar(txt) {
  adoptar(leer(txt));          // si no vale, lanza y la partida actual sigue como estaba
  E.sucia = true;
  return ponerAlDia();
}

const lista = (xs, max = 3) => {
  const u = [...new Set(xs)];
  const v = u.slice(0, max);
  const t = v.length > 1 ? v.slice(0, -1).join(", ") + " y " + v[v.length - 1] : v[0] || "";
  return u.length > max ? v.join(", ") + ` y ${u.length - max} más` : t;
};
const plural = (n, uno, varios) => `${n.toLocaleString("es")} ${n === 1 ? uno : varios}`;
const nombreDe = (s) => s.nombre || E.p.catalogo.entradas[s.entrada]?.nombre || (s.texto.match(/: ([^.(]+)/)?.[1] || "").trim();

/** Resumen breve de una lista de sucesos («mientras no estabas…»). */
export function resumir(sucesos, r = null) {
  const de = (t) => sucesos.filter((s) => s.tipo === t);
  const L = [];
  const cruces = de("cruce"), crias = cruces.reduce((a, s) => a + (s.n || 0), 0);
  if (cruces.length) L.push({ tipo: "cruce", texto: `${plural(cruces.length, "puesta", "puestas")}: ${plural(crias, "cría", "crías")}.` });
  const mig = de("migración");
  if (mig.length) L.push({ tipo: "migración", texto: `${plural(mig.length, "criatura terminó su vida y migró", "criaturas terminaron su vida y migraron")} al océano.` });
  const vars = de("variante");
  if (vars.length) L.push({ tipo: "variante", texto: `${plural(vars.length, "variante nueva", "variantes nuevas")}: ${lista(vars.map(nombreDe))}.` });
  const pru = de("en prueba");
  if (pru.length) L.push({ tipo: "en prueba", texto: `${plural(pru.length, "forma nueva en prueba", "formas nuevas en prueba")}.` });
  for (const s of de("especie nueva")) L.push({ tipo: "especie nueva", texto: s.texto });
  for (const s of de("legendario")) L.push({ tipo: "legendario", texto: s.texto });
  if (r?.recortado) L.push({ tipo: "aviso", texto: `Solo ha corrido el tiempo de ${S.AJUSTES.ausenciaMaximaDias} días: el acuario te esperaba.` });
  return L;
}

export const duracion = fmtDuracion;

// ------------------------------------------------------------------ progresión mínima (provisional; desactivable)
/** Cuántos tanques se pueden abrir: {libre, llaves, faltan, cada, nacimientos}. Ver S.AJUSTES.progresion. */
export const progresion = () => S.progresion(E.p);
/** Abre un tanque y lo puebla con sus parejas. Con las llaves activas hace falta una: lo comprueba el núcleo. */
export function abrirTanque(id) {
  const r = S.abrirTanque(E.p, id);
  if (!r.ok) return r;
  const q = S.poblarInicial(E.p, E.banco, id);
  E.sucia = true;
  return { ok: true, llegan: q.ok ? q.individuos.length : 0 };
}

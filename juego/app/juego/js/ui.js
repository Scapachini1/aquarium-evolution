// Ayudantes de interfaz: crear elementos y dar formato a tiempos y tamaños. Sin dependencias.

export const $ = (s, r = document) => r.querySelector(s);

/** el("div", {class: "x", onclick: f}, hijos…): crea un elemento. Los hijos nulos o falsos se saltan. */
export function el(tag, attrs, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v;
    else if (k === "style" && typeof v === "object") Object.assign(e.style, v);
    else if (v === true) e.setAttribute(k, "");
    else e.setAttribute(k, v);
  }
  for (const h of hijos.flat(Infinity)) if (h != null && h !== false) e.append(h.nodeType ? h : document.createTextNode(String(h)));
  return e;
}

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const HORA = 3600000, DIA = 24 * HORA;

const num = (x, d = 1) => x.toLocaleString("es", { maximumFractionDigits: d, minimumFractionDigits: 0 });

/** Tamaño legible: 3,5 cm · 1,2 m · 0,4 mm. */
export function fmtCm(cm) {
  if (!(cm > 0)) return "—";
  if (cm >= 100) return num(cm / 100, cm >= 1000 ? 0 : 1) + " m";
  if (cm >= 1) return num(cm, cm >= 20 ? 0 : 1) + " cm";
  return num(cm * 10, 1) + " mm";
}

/** Duración en palabras cortas: 40 s · 12 min · 3 h 20 min · 2 días 5 h. */
export function fmtDuracion(ms) {
  ms = Math.max(0, ms);
  const s = Math.round(ms / 1000);
  if (s < 60) return s + " s";
  const m = Math.round(ms / 60000);
  if (m < 60) return m + " min";
  const h = Math.floor(m / 60), mm = m % 60;
  if (h < 24) return h + " h" + (mm ? " " + mm + " min" : "");
  const d = Math.floor(h / 24), hh = h % 24;
  return d + (d === 1 ? " día" : " días") + (hh ? " " + hh + " h" : "");
}

/** Sin partida a mano, una partida empieza a las 8 de la mañana del día 1 (lo mismo que dice el núcleo). */
export const HORA_INICIAL = 8 * HORA;
let relojDelNucleo = null;
/** `js/partida.js` enchufa aquí el reloj del núcleo (`S.horaDe`): la partida sabe a qué hora del día empezó. */
export function usarReloj(f) { relojDelNucleo = f; }
/** Reloj del juego: día (desde 1) y hora del día. `t`: ms de juego desde el inicio de la partida. */
export function relojDe(t) {
  const r0 = relojDelNucleo?.(t);
  if (r0) return r0;
  t += HORA_INICIAL;
  const dia = Math.floor(t / DIA) + 1;
  const r = ((t % DIA) + DIA) % DIA;
  const h = Math.floor(r / HORA), m = Math.floor((r % HORA) / 60000);
  return { dia, h, m, frac: r / DIA, texto: `Día ${dia} · ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}` };
}

export const SEXO_TXT = { macho: "Macho", hembra: "Hembra", hermafrodita: "Hermafrodita", tercero: "Tercer sexo" };
export const SEXO_SIG = { macho: "♂", hembra: "♀", hermafrodita: "⚥", tercero: "⚲" };
export const ETAPA_TXT = { huevo: "Huevo", alevin: "Cría", juvenil: "Joven", adulto: "Adulta" };
export const TIPO_TXT = { especie_base: "Especie base", especie_nueva: "Especie nueva", en_prueba: "En prueba", variante: "Variante" };

export function nombreTanque(id, nombre) {
  const n = String(id);
  const pre = n === "OC" ? "Océano" : n[0] === "F" ? "Fantasía " + n.slice(1) : "Tanque " + n;
  return nombre && n !== "OC" ? `${pre} · ${nombre}` : pre;
}

/** Descarga un texto como archivo. */
export function descargar(nombre, texto, tipo = "application/json") {
  const a = el("a", { href: URL.createObjectURL(new Blob([texto], { type: tipo })), download: nombre });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

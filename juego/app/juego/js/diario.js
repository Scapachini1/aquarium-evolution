// Diario: lo que va pasando en el acuario, contado para leerlo. Sale de la crónica que guarda la app (los sucesos del
// núcleo, hasta 1 200), agrupada por días de juego, con las ráfagas de sucesos iguales recogidas en una línea
// («4 variantes nuevas: …») y cada línea enlazada a su criatura, su puesta o su carta del catálogo.
import J from "./estado.js";
import * as P from "./partida.js";
import { registrarHoja, repintarHoja, cerrarHoja, abrirHoja } from "./paneles.js";
import { abrirFicha } from "./ficha.js";
import { abrirPuesta } from "./cria.js";
import { el, relojDe, nombreTanque } from "./ui.js";

const { E } = P;

/** Clases de suceso, como las entiende quien juega. */
const CLASES = {
  cria: { titulo: "Cría", tipos: ["cruce", "puesta decidida"], color: "menta" },
  catalogo: { titulo: "Formas nuevas", tipos: ["variante", "en prueba", "especie nueva", "legendario"], color: "rosa" },
  idas: { titulo: "Idas y venidas", tipos: ["migración", "llegada", "cambio de sexo", "aviso"], color: "" },
};
const claseDe = (tipo) => Object.keys(CLASES).find((k) => CLASES[k].tipos.includes(tipo)) || "idas";
const PUNTO = { cruce: "menta", "puesta decidida": "menta", variante: "rosa", "en prueba": "rosa", "especie nueva": "ambar", legendario: "ambar", "migración": "hueco", llegada: "hueco", "cambio de sexo": "hueco", aviso: "rojo" };
const hora = (t) => { const r = relojDe(t); return `${String(r.h).padStart(2, "0")}:${String(r.m).padStart(2, "0")}`; };
const plural = (n, uno, varios) => `${n.toLocaleString("es")} ${n === 1 ? uno : varios}`;
const lista = (xs, max = 3) => { const u = [...new Set(xs.filter(Boolean))], v = u.slice(0, max); return v.join(", ") + (u.length > max ? ` y ${u.length - max} más` : ""); };

/** Recoge en una línea los sucesos seguidos del mismo tipo y tanque (variantes de una puesta, migraciones a la vez). */
function agrupar(sucesos) {
  const out = [];
  for (const s of sucesos) {
    const u = out[out.length - 1];
    // variantes y pruebas de una misma puesta (20 min); migraciones seguidas del mismo tanque, aunque pasen horas
    const junta = u && u.tipo === s.tipo && u.tanque === s.tanque && (s.tipo === "migración" ? /migrado/.test(s.texto) && /migrado/.test(u.texto)
      : (s.tipo === "variante" || s.tipo === "en prueba") && Math.abs(u.t - s.t) < 20 * 60000);
    if (junta) { u.varios.push(s); u.t = s.t; }
    else out.push({ ...s, varios: [s] });
  }
  return out;
}

function textoDe(g) {
  const n = g.varios.length;
  if (n === 1) return g.texto;
  const nombres = lista(g.varios.map((s) => s.nombre));
  if (g.tipo === "variante") return `${plural(n, "variante nueva", "variantes nuevas")}${nombres ? ": " + nombres : ""}.`;
  if (g.tipo === "en prueba") return `${plural(n, "forma nueva en prueba", "formas nuevas en prueba")}${nombres ? ": " + nombres : ""}.`;
  if (g.tipo === "migración") {
    const unica = new Set(g.varios.map((s) => s.nombre)).size === 1 && g.varios[0].nombre;
    return (unica ? `${n} ${unica} han terminado su vida y han migrado al océano` : `${n} criaturas han terminado su vida y han migrado al océano${nombres ? ": " + nombres : ""}`) + ` (desde las ${hora(g.varios[0].t)}).`;
  }
  return g.texto;
}

/** A dónde lleva una línea: la ficha de la criatura si sigue en un tanque, su puesta, o su carta del catálogo. */
function enlaceDe(g) {
  const s = g.varios[0];
  if (g.varios.length === 1 && s.individuo && E.p.individuos[s.individuo]) return { texto: "Ver criatura", ir: () => { cerrarHoja(); abrirFicha(s.individuo); } };
  if (s.tipo === "cruce") {
    const pu = Object.values(E.p.puestas).find((p) => p.tanque === s.tanque && p.t === s.t);
    if (pu) return { texto: "Elegir crías", ir: () => { cerrarHoja(); abrirPuesta(pu.id); } };
  }
  if (s.entrada && E.p.catalogo.entradas[s.entrada]) return { texto: "Ver en el catálogo", ir: () => abrirHoja("catalogo", { tanque: E.p.catalogo.entradas[s.entrada].tanque, entrada: s.entrada }) };
  if (s.tipo === "migración" || s.tipo === "puesta decidida") return { texto: "Ver el océano", ir: () => { cerrarHoja(); J.irAOceano(); } };
  return null;
}

function resumenDia(sucesos) {
  const de = (t) => sucesos.filter((s) => s.tipo === t);
  const cruces = de("cruce"), crias = cruces.reduce((a, s) => a + (s.n || 0), 0), quedan = de("puesta decidida").reduce((a, s) => a + (s.n || 0), 0);
  const partes = [];
  if (cruces.length) partes.push(`${plural(cruces.length, "puesta", "puestas")} (${plural(crias, "cría", "crías")}${quedan ? `, ${quedan} se ${quedan === 1 ? "queda" : "quedan"}` : ""})`);
  const nuevas = de("variante").length + de("en prueba").length;
  if (nuevas) partes.push(plural(nuevas, "forma nueva", "formas nuevas"));
  if (de("especie nueva").length) partes.push(plural(de("especie nueva").length, "especie nueva", "especies nuevas"));
  if (de("legendario").length) partes.push(plural(de("legendario").length, "legendario", "legendarios"));
  if (de("migración").length) partes.push(plural(de("migración").length, "migración al océano", "migraciones al océano"));
  return partes.join(" · ");
}

/** Hitos: la historia del acuario en pocas líneas (primeras veces, especies nuevas, legendarios, cifras redondas). */
function hitos(S0) {
  const out = [], visto = new Set(), tanques = new Set();
  const PRIMERA = { cruce: "La primera puesta del acuario", variante: "La primera variante", "en prueba": "La primera forma nueva en prueba", "migración": "La primera criatura que termina su vida y migra al océano", llegada: "La primera visita de fuera", "cambio de sexo": "El primer cambio de sexo" };
  const REDONDAS = [10, 50, 100, 250, 500, 1000, 2500, 5000];
  let crias = 0;
  for (const s of [...S0].sort((a, b) => a.t - b.t)) {
    if (s.tipo === "especie nueva") out.push({ s, titulo: "Especie nueva" + (s.nombre ? ": " + s.nombre : ""), texto: s.texto, punto: "ambar" });
    else if (s.tipo === "legendario") out.push({ s, titulo: "Legendario" + (s.nombre ? ": " + s.nombre : ""), texto: s.texto, punto: "ambar" });
    else if (PRIMERA[s.tipo] && !visto.has(s.tipo)) out.push({ s, titulo: PRIMERA[s.tipo] + (s.nombre && s.tipo !== "cruce" ? ": " + s.nombre : ""), texto: s.texto, punto: PUNTO[s.tipo] });
    visto.add(s.tipo);
    if (s.tipo === "cruce") {
      if (s.tanque && !tanques.has(s.tanque) && tanques.size) out.push({ s, titulo: "La vida arranca en " + nombreTanque(s.tanque), texto: s.texto, punto: "menta" });
      if (s.tanque) tanques.add(s.tanque);
      const antes = crias; crias += s.n || 0;
      for (const n of REDONDAS) if (antes < n && crias >= n) out.push({ s, titulo: `${n.toLocaleString("es")} crías nacidas`, texto: "", punto: "menta" });
    }
  }
  return out.reverse();
}
function pintarHitos(cuerpo, S0) {
  const H = hitos(S0);
  if (!H.length) { cuerpo.append(el("p", { class: "vacio" }, "Aún no hay hitos. El primero será la primera puesta.")); return; }
  cuerpo.append(el("p", { class: "nota" }, "Lo más señalado desde que empezó el acuario: las primeras veces, cada especie nueva y cada legendario."),
    el("ol", { class: "sucesos" }, H.map((x) => {
      const en = enlaceDe({ ...x.s, varios: [x.s] });
      return el("li", { class: "suceso" }, el("time", {}, `Día ${relojDe(x.s.t).dia} · ${hora(x.s.t)}`), el("i", { class: "punto " + (x.punto || "hueco") }),
        el("span", { class: "que" }, el("b", {}, x.titulo), x.texto ? " " + x.texto : ""), x.s.tanque ? el("span", { class: "donde" }, nombreTanque(x.s.tanque)) : null,
        en ? el("button", { class: "enlace", onclick: en.ir }, en.texto) : null);
    })));
}

registrarHoja("diario", (cuerpo, h) => {
  const D = h.datos;
  D.clase ??= "todo"; D.solo ??= false;
  // lo que ha llegado desde la última vez que se abrió el diario va marcado; al abrirlo queda leído
  D.desde ??= E.diarioLeido > 0 ? E.diarioLeido : Infinity;   // la primera vez todo es nuevo: no se marca nada
  P.diarioLeido();
  let S0 = E.cronica;
  if (D.solo) S0 = S0.filter((s) => !s.tanque || s.tanque === E.tanque);
  const cuenta = Object.fromEntries(Object.keys(CLASES).map((k) => [k, S0.filter((s) => claseDe(s.tipo) === k).length]));
  const sucesos = D.clase === "todo" ? S0 : D.clase === "hitos" ? [] : S0.filter((s) => claseDe(s.tipo) === D.clase);
  const diaDe = (t) => relojDe(t).dia - 1;
  const hoy = diaDe(E.p.reloj.t);
  const dias = new Map();
  for (const s of sucesos) { const d = diaDe(s.t); if (!dias.has(d)) dias.set(d, []); dias.get(d).push(s); }
  const orden = [...dias.keys()].sort((a, b) => b - a);
  if (D.clase === "hitos") pintarHitos(cuerpo, S0);
  else if (!orden.length) cuerpo.append(el("p", { class: "vacio" }, S0.length ? "Nada de esta clase todavía." : "Aún no ha pasado nada que contar. El primer cruce llegará solo."));
  for (const d of orden.slice(0, D.dias || 12)) {
    const delDia = dias.get(d), grupos = agrupar(delDia).reverse();
    cuerpo.append(el("section", { class: "dia" },
      el("header", {}, el("h3", { class: "dia-n" }, d === hoy ? "Hoy" : d === hoy - 1 ? "Ayer" : `Día ${d + 1}`), d === hoy || d === hoy - 1 ? el("span", { class: "dia-f" }, `día ${d + 1}`) : null,
        el("span", { class: "dia-r" }, resumenDia(delDia))),
      el("ol", { class: "sucesos" }, grupos.map((g) => {
        const en = enlaceDe(g);
        return el("li", { class: "suceso " + g.tipo.replace(/\s+/g, "-") + (g.t > D.desde ? " nueva" : ""), title: g.t > D.desde ? "Desde la última vez que abriste el diario" : null },
          el("time", {}, hora(g.t)),
          el("i", { class: "punto " + (PUNTO[g.tipo] || "hueco") }),
          el("span", { class: "que" }, textoDe(g)),
          g.tanque && !D.solo ? el("span", { class: "donde" }, nombreTanque(g.tanque)) : null,
          en ? el("button", { class: "enlace", onclick: en.ir }, en.texto) : null);
      }))));
  }
  if (orden.length > (D.dias || 12)) cuerpo.append(el("button", { class: "boton suave", onclick: () => { D.dias = (D.dias || 12) + 12; repintarHoja(); } }, "Ver días anteriores"));
  const pest = (id, t, n) => el("button", { class: D.clase === id ? "activa" : "", onclick: () => { D.clase = id; repintarHoja(); h.cuerpo.scrollTop = 0; } }, t, n != null ? el("small", {}, String(n)) : null);
  const solo = el("input", { type: "checkbox", checked: D.solo });
  solo.addEventListener("change", () => { D.solo = solo.checked; repintarHoja(); });
  return { titulo: "Diario", clase: "media diario",
    cabecera: [el("div", { class: "pestanas" }, pest("todo", "Todo"), pest("hitos", "Hitos"), ...Object.entries(CLASES).map(([k, c]) => pest(k, c.titulo, cuenta[k]))),
      Object.keys(E.p.tanques).length > 1 ? el("label", { class: "casilla" }, solo, "Solo " + nombreTanque(E.tanque)) : null] };
});

// Intercambio de genomas: una criatura sale como un código de texto y entra en otro acuario como una cría recién
// llegada. Sin servidores: el código lleva el genoma entero (comprimido) y nada más.
import J, { aviso, contar } from "./estado.js";
import * as P from "./partida.js";
import { nacer } from "../../sim/dist/nacimiento.js";
import * as M from "../../motor/dist/index.js";
import { el, nombreTanque } from "./ui.js";

const { S, E } = P;
const MARCA = "AQEV1:";
const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const deB64 = (t) => { const s = atob(t.replace(/-/g, "+").replace(/_/g, "/")); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const pasar = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new T("deflate-raw"))).arrayBuffer());

/** Código de una criatura que vive en un tanque. */
export async function codigoDe(id) {
  const i = E.p.individuos[id];
  if (!i) throw new Error("Esa criatura ya no está.");
  const nombre = i.nombre || E.p.catalogo.entradas[i.entrada]?.nombre || "";
  const datos = new TextEncoder().encode(JSON.stringify({ v: 1, nombre, tanque: i.tanque ?? E.tanque, linaje: i.linajeEspecies || [], genoma: i.genoma }));
  return MARCA + b64(await pasar(datos, CompressionStream));
}
/** Lee un código: {nombre, tanque, genoma} o lanza un error que se puede enseñar. */
export async function leerCodigo(txt) {
  const t = String(txt || "").replace(/\s+/g, "");
  if (!t.startsWith(MARCA)) throw new Error("Eso no es un código de criatura (empiezan por " + MARCA + ").");
  let o;
  try { o = JSON.parse(new TextDecoder().decode(await pasar(deB64(t.slice(MARCA.length)), DecompressionStream))); } catch { throw new Error("El código está incompleto o dañado."); }
  if (!o || o.v !== 1 || !o.genoma || typeof o.genoma !== "object") throw new Error("El código es de otra versión.");
  return o;
}
/** Mete en el tanque que se mira la criatura de un código, como cría recién llegada. */
export async function traer(txt) { return traerDatos(await leerCodigo(txt)); }
/** Recoge la criatura que el Laboratorio haya dejado para la partida («Llevar a mi acuario»). */
export async function recogerDelLaboratorio() {
  let d; try { d = JSON.parse(localStorage.getItem("acuario-llegada") || "null"); } catch { d = null; }
  if (!d || !d.ficha || !E.p) return;
  localStorage.removeItem("acuario-llegada");
  try {
    const f = { ...d.ficha, tanque: E.tanque };
    const g = M.fichaAGenoma(f, {});
    await traerDatos({ nombre: f.nombre || "Criatura del Laboratorio", genoma: g, linaje: [f.id, ...(f.progenitores || [])], lab: true });
  } catch (e) { aviso("La criatura del Laboratorio no ha entrado: " + e.message, "mal"); }
}
async function traerDatos(o) {
  const tq = E.tanque;
  if (S.libres(E.p, tq) <= 0) throw new Error("El tanque está lleno.");
  const g = JSON.parse(JSON.stringify(o.genoma));
  const vive = S.puedeVivir(g, tq);
  if (!vive.ok) throw new Error(`No puede vivir en ${nombreTanque(tq)}. ${(vive.motivos || []).join(" ")}`);
  const copia = JSON.stringify(E.p);                      // si el núcleo no la admite, la partida queda como estaba
  try {
    // llega sin padres aquí: su linaje son las especies de origen que este catálogo ya conoce
    const C = E.p.catalogo.entradas, linaje = [...new Set([...(o.linaje || []), g.origen?.especie])].filter((x) => x && C[x]);
    // lo creado en el Laboratorio no tiene origen: se apunta a una especie base del tanque, y el catálogo dirá lo que es
    if (!linaje.length && o.lab) { const b0 = Object.values(C).find((x) => x.tipo === "especie_base" && x.tanque === tq) || Object.values(C).find((x) => x.tipo === "especie_base"); if (b0) linaje.push(b0.id); }
    if (!linaje.length) throw new Error("su especie de origen aún no está en tu catálogo (abre antes su tanque)");
    const origen = { id: null, entrada: linaje[0], especie: linaje[0], linajeEspecies: linaje, rasgos: C[linaje[0]].rasgos || {}, estables: 0, genoma: g, d: S.fenotipoEn(g, tq), tanque: tq, arbol: [null, null], padres: [null, null] };
    const ind = nacer(E.p, tq, g, null, [origen], undefined, [], undefined);
    if (!ind) throw new Error("El acuario no la ha admitido.");
    E.sucia = true; J.sincronizar = true;
    contar(`Ha llegado ${o.nombre || "una criatura"} de otro acuario. Entra como cría.`);
    return ind;
  } catch (e) { Object.assign(E.p, JSON.parse(copia)); throw new Error("No se ha podido traer: " + e.message); }
}

/** Ventana sencilla con un texto para copiar o pegar. */
function ventana(titulo, nota, valor, boton, alAceptar) {
  const area = el("textarea", { style: { width: "100%", height: "130px", boxSizing: "border-box", background: "#06141a", color: "#cfe7e8", border: "1px solid #2a525b", borderRadius: "8px", padding: "8px", font: "12px/1.35 ui-monospace, Menlo, monospace", resize: "vertical" }, spellcheck: false });
  area.value = valor || "";
  const msg = el("p", { class: "nota" }, nota);
  const cerrar = () => fondo.remove();
  const fondo = el("div", { style: { position: "fixed", inset: 0, zIndex: 90, background: "rgba(2,10,14,.62)", display: "grid", placeItems: "center" }, onclick: (e) => { if (e.target === fondo) cerrar(); } },
    el("div", { style: { width: "min(520px, 92vw)", background: "#0b2027", border: "1px solid #2a525b", borderRadius: "14px", padding: "16px 18px", boxShadow: "0 18px 60px rgba(0,0,0,.5)" } },
      el("h3", { style: { margin: "0 0 6px" } }, titulo), msg, area,
      el("div", { class: "fila", style: { marginTop: "10px", justifyContent: "flex-end", gap: "8px", display: "flex" } },
        el("button", { class: "boton suave", onclick: cerrar }, "Cerrar"),
        el("button", { class: "boton primario", onclick: async () => { try { const r = await alAceptar(area.value, area); if (r === true) cerrar(); else if (r) msg.textContent = r; } catch (e) { msg.textContent = e.message; } } }, boton))));
  document.body.append(fondo);
  area.focus(); if (valor) area.select();
}
export async function ventanaExportar(id) {
  let c; try { c = await codigoDe(id); } catch (e) { aviso(e.message, "mal"); return; }
  ventana("Genoma de la criatura", "Este código es la criatura entera. Quien lo pegue en su acuario (Tanques → «Traer criatura») la recibe como cría.", c, "Copiar",
    async (v, area) => { try { await navigator.clipboard.writeText(v); return "Copiado."; } catch { area.select(); return "Selecciónalo y cópialo a mano (este navegador no deja copiar solo)."; } });
}
export function ventanaTraer() {
  ventana("Traer una criatura", `Pega aquí el código de una criatura. Entrará en ${nombreTanque(E.tanque)} como cría, si puede vivir en él.`, "", "Traer", async (v) => { await traer(v); return true; });
}

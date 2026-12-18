// Lo que aparece al pedirlo: hojas grandes (diario, partida, tanques, océano…), el panel lateral y los diálogos.
import J, { aviso, contar } from "./estado.js";
import * as P from "./partida.js";
import { almacen } from "./almacen.js";
import { $, el, relojDe, nombreTanque, fmtDuracion, descargar } from "./ui.js";

const { S, E } = P;

// ------------------------------------------------------------------ hoja
const HOJAS = {};          // nombre -> (cuerpo, ctx) => {titulo, nota?, clase?, alCerrar?}
let abierta = null;
export function registrarHoja(nombre, f) { HOJAS[nombre] = f; }

export function cerrarHoja() {
  if (!abierta) return;
  abierta.alCerrar?.();
  if (abierta.oyente) J.oyentes.delete(abierta.oyente);
  abierta = null;
  $("#hoja").hidden = true;
  $("#hoja").replaceChildren();
  document.body.classList.remove("con-hoja");
  if (J.tq) J.tq.entrada = true;
}

/** Abre una hoja. Si ya hay otra, la sustituye. `datos` llega a la función que la pinta. */
export function abrirHoja(nombre, datos = {}) {
  cerrarHoja();
  const f = HOJAS[nombre];
  if (!f) return;
  const cab = el("div", { class: "hoja-cab" }), cuerpo = el("div", { class: "hoja-cuerpo" });
  const hoja = el("div", { class: "hoja", role: "dialog", "aria-modal": "true" }, cab, cuerpo,
    el("button", { class: "cerrar", title: "Cerrar (Esc)", "aria-label": "Cerrar", onclick: cerrarHoja }, "×"));
  abierta = { nombre, datos, hoja, cab, cuerpo };
  const pintar = () => {
    const foco = document.activeElement;
    const r = f(cuerpo, abierta) || {};
    hoja.className = "hoja " + (r.clase || "");
    cab.replaceChildren(...[el("h2", {}, r.titulo || ""), r.nota ? el("span", { class: "nota" }, r.nota) : null, ...(r.cabecera || [])].filter(Boolean));
    if (foco && foco !== document.activeElement && cab.contains(foco)) foco.focus({ preventScroll: true });   // el buscador no pierde el cursor al repintar
    abierta.alCerrar = r.alCerrar;
  };
  abierta.pintar = pintar;
  pintar();
  $("#hoja").replaceChildren(hoja);
  $("#hoja").hidden = false;
  document.body.classList.add("con-hoja");
  if (J.tq) J.tq.entrada = false;   // la rueda ya no mueve el tanque
  hoja.querySelector(".cerrar").focus({ preventScroll: true });
}
export const hojaAbierta = () => abierta;
export function repintarHoja() { if (abierta) { const y = abierta.cuerpo.scrollTop; abierta.cuerpo.replaceChildren(); abierta.pintar(); abierta.cuerpo.scrollTop = y; } }

// ------------------------------------------------------------------ panel lateral (ficha de criatura, puesta)
export function abrirPanel(nodo, { alCerrar = null, clase = "" } = {}) {
  const y = J.panel && $("#panel").className === clase ? $("#panel").scrollTop : 0;
  cerrarPanel();
  const p = $("#panel");
  p.className = clase;
  p.replaceChildren(el("button", { class: "cerrar", title: "Cerrar (Esc)", "aria-label": "Cerrar", onclick: () => cerrarPanel() }, "×"), nodo);
  p.hidden = false;
  J.panel = { alCerrar };
  document.body.classList.add("con-panel");
  document.body.classList.remove("reposo");
  p.scrollTop = 0;
  return y;
}
export function cerrarPanel() {
  if (!J.panel) return;
  const f = J.panel.alCerrar;
  J.panel = null;
  $("#panel").hidden = true;
  $("#panel").replaceChildren();
  document.body.classList.remove("con-panel");
  f?.();
}

// ------------------------------------------------------------------ diálogos
let cierraDialogo = null;
/** Pregunta con botones. Devuelve una promesa con el valor del botón pulsado (null si se cierra con Esc). */
export function dialogo({ titulo, texto = [], lista = [], botones = [{ texto: "Vale", valor: true, clase: "primario" }], suave = false }) {
  cierraDialogo?.(null);
  return new Promise((ok) => {
    const c = $("#dialogo");
    const fin = (v) => { cierraDialogo = null; c.hidden = true; c.replaceChildren(); ok(v); };
    cierraDialogo = fin;
    c.className = suave ? "suave" : "";
    c.replaceChildren(el("div", { class: "dialogo", role: "dialog", "aria-modal": suave ? null : "true" },
      el("h2", {}, titulo),
      [].concat(texto).map((t) => el("p", {}, t)),
      lista.length ? el("ul", {}, lista.map((l) => el("li", { class: l.clase || "" }, l.texto || l))) : null,
      el("div", { class: "fila" }, botones.map((b) => el("button", { class: "boton " + (b.clase || ""), onclick: () => fin(b.valor) }, b.texto)))));
    c.hidden = false;
    c.querySelector(".fila .boton:last-child")?.focus({ preventScroll: true });
  });
}
export const dialogoAbierto = () => !!cierraDialogo;
export const cerrarDialogo = () => cierraDialogo?.(null);

const CLASE_LINEA = { "especie nueva": "ambar", legendario: "ambar", variante: "rosa", "en prueba": "rosa" };
/**
 * «Mientras no estabas…»: resumen breve de lo ocurrido con la app cerrada y, debajo, lo que se puede hacer ahora
 * (una puesta que espera a que elijas, una llave sin gastar). Quien abre cinco minutos al día empieza por aquí.
 */
export function ensenarAusencia(a) {
  if (!a || a.real < 60000) return;
  const lineas = a.lineas.map((l) => ({ texto: l.texto, clase: CLASE_LINEA[l.tipo] || "" }));
  const pus = Object.values(E.p.puestas).sort((x, y) => x.decide - y.decide), pr = P.progresion();
  const ahora = [], botones = [];
  if (pus.length) {
    const pu = pus[0], falta = fmtDuracion(Math.max(0, pu.decide - E.p.reloj.t));
    ahora.push({ clase: "hacer", texto: (pus.length === 1 ? `Hay una puesta de ${pu.total} sin decidir` : `Hay ${pus.length} puestas sin decidir`) + `: puedes elegir qué crías se quedan (si no, se decide sola en ${falta}).` });
    botones.push({ texto: "Elegir crías", valor: "puesta", clase: "suave" });
  }
  if (!pr.libre && pr.llaves > 0) {
    ahora.push({ clase: "hacer", texto: pr.llaves === 1 ? "Tienes una llave: puedes abrir otro tanque." : `Tienes ${pr.llaves} llaves: puedes abrir otros tantos tanques.` });
    if (botones.length < 1) botones.push({ texto: "Abrir otro tanque", valor: "tanques", clase: "suave" });
  }
  if (lineas.length) botones.unshift({ texto: "Ver el diario", valor: "diario", clase: "suave" });
  botones.push({ texto: "Seguir mirando", valor: true, clase: "primario" });
  dialogo({
    titulo: "Mientras no estabas…", suave: true,
    texto: [`Han pasado ${fmtDuracion(a.real)}.` + (lineas.length ? "" : " Todo sigue tranquilo en el acuario.")],
    lista: [...lineas, ...ahora], botones,
  }).then((v) => {
    if (v === "diario") abrirHoja("diario");
    else if (v === "tanques") abrirHoja("tanques");
    else if (v === "puesta") J.abrirPuesta?.(pus[0].id);
  });
}

// ------------------------------------------------------------------ partida
function haceCuanto(ms) { return ms == null ? "todavía no" : "hace " + fmtDuracion(Date.now() - ms); }

/** Después de cambiar de partida (nueva o importada): tanque, retratos y guardado. */
export async function partidaCambiada() {
  J.alCambiarPartida?.();
  J.abrirTanque(E.tanque);
  if (E.aviso) { aviso(E.aviso, "bien"); E.aviso = null; }   // p. ej. una partida de la versión anterior, migrada
  await P.guardar(true);
}

async function partidaNueva() {
  const v = await dialogo({
    titulo: "¿Empezar un acuario nuevo?",
    texto: ["Este acuario se borra: sus criaturas, su catálogo y su océano.", "Si quieres conservarlo, expórtalo antes a un archivo."],
    botones: [{ texto: "Cancelar", valor: false, clase: "suave" }, { texto: "Exportar antes", valor: "exportar" }, { texto: "Empezar de nuevo", valor: true, clase: "peligro" }],
  });
  if (v === "exportar") { exportar(); return; }
  if (!v) return;
  P.nueva();
  await partidaCambiada();
  cerrarHoja();
  contar("Un acuario nuevo. Tómate tu tiempo.");
}

function exportar() {
  const f = new Date(), dd = (n) => String(n).padStart(2, "0");
  descargar(`acuario-${f.getFullYear()}-${dd(f.getMonth() + 1)}-${dd(f.getDate())}.json`, P.texto());
  aviso("Partida exportada a un archivo.", "bien");
}

function importar() {
  const i = el("input", { type: "file", accept: ".json,application/json", hidden: true });
  i.addEventListener("change", async () => {
    const f = i.files?.[0];
    if (!f) return;
    let txt;
    try { txt = await f.text(); P.leer(txt); } catch (e) { aviso(e.message || "No se pudo leer el archivo.", "mal"); return; }
    const v = await dialogo({
      titulo: "¿Abrir esta partida?", texto: [`«${f.name}» sustituye al acuario que tienes ahora.`],
      botones: [{ texto: "Cancelar", valor: false, clase: "suave" }, { texto: "Abrir partida", valor: true, clase: "primario" }],
    });
    if (!v) return;
    try {
      const a = P.importar(txt);
      await partidaCambiada();
      cerrarHoja();
      aviso("Partida importada.", "bien");
      ensenarAusencia(a);
    } catch (e) { aviso(e.message || "No se pudo abrir la partida.", "mal"); }
  });
  document.body.append(i);
  i.click();
  setTimeout(() => i.remove(), 60000);
}

registrarHoja("partida", (cuerpo, h) => {
  const r = relojDe(E.p.reloj.t);
  const donde = almacen.donde === "archivo" ? "en un archivo de la carpeta de datos de la app" : "en este navegador";
  const guardado = el("p", {}, `Se guarda solo, ${donde}. Último guardado: ${haceCuanto(E.guardado)}.`);
  const ajuste = (titulo, texto, boton) => el("div", { class: "ajuste" }, el("h3", {}, titulo), typeof texto === "string" ? el("p", {}, texto) : texto, boton);
  const casilla = (texto, valor, f) => {
    const c = el("input", { type: "checkbox", checked: !!valor, "aria-label": texto }), t = el("span", {}, valor ? "Activado" : "Desactivado");
    c.addEventListener("change", () => { f(c.checked); t.textContent = c.checked ? "Activado" : "Desactivado"; });
    return el("label", { class: "casilla interruptor" }, c, t);
  };
  const tecla = (k, que) => el("span", { class: "tecla" }, el("kbd", {}, k), que);
  cuerpo.append(
    // primero lo que se toca más a menudo (cómo se ve y se oye el acuario); después, las llaves y el guardado
    el("h4", { class: "eti grupo" }, "Ambiente"),
    ajuste("Día y noche", "La luz del acuario sigue al reloj del juego: amanece hacia las 6 y anochece hacia las 20. No cambia nada más.",
      casilla("Luz de día y de noche", E.ajustes.diaNoche, (v) => { P.ponerAjuste("diaNoche", v); J.sincronizar = true; })),
    ajuste("Sonido ambiente", "Un rumor de agua muy bajo y alguna burbuja. Viene desactivado; de noche suena menos.",
      casilla("Sonido ambiente", E.ajustes.sonido, (v) => { J.alternarSonido?.(v); })),
    el("h4", { class: "eti grupo" }, "Cómo se juega"),
    ajuste("Tanques con llave", `Empiezas con un tanque y ganas una llave para abrir otro cada ${S.AJUSTES.progresion.nacimientosPorTanque} nacimientos. Sin llaves, cualquier tanque se abre sin más. No se pierde nada al cambiarlo.`,
      casilla("Abrir tanques con llaves", E.p.progresion?.activa, (v) => { P.ponerProgresion(v); J.sincronizar = true; })),
    el("h4", { class: "eti grupo" }, "Guardado"),
    ajuste("Guardado automático", guardado, el("button", { class: "boton", onclick: async () => {
      const ok = await P.guardar(true);
      aviso(ok ? "Partida guardada." : E.error, ok ? "bien" : "mal");
      guardado.textContent = `Se guarda solo, ${donde}. Último guardado: ${haceCuanto(E.guardado)}.`;
    } }, "Guardar ahora")),
    ajuste("Exportar", "Descarga la partida entera en un archivo, para guardarla o llevarla a otro equipo.", el("button", { class: "boton", onclick: exportar }, "Exportar partida")),
    ajuste("Importar", "Abre una partida exportada. Sustituye a la actual.", el("button", { class: "boton", onclick: importar }, "Importar partida…")),
    ajuste("Partida nueva", "Borra este acuario y empieza otro desde el principio.", el("button", { class: "boton peligro", onclick: partidaNueva }, "Partida nueva…")),
    el("h4", { class: "eti grupo" }, "Teclas"),
    el("p", { class: "teclas" }, tecla("Espacio", "pausa"), tecla("1–7", "velocidad"), tecla("C", "catálogo"), tecla("O", "océano"), tecla("D", "diario"), tecla("T", "tanques"),
      tecla("P", "partida"), tecla("M", "sonido"), tecla("← →", "recorrer el tanque"), tecla("Esc", "cerrar")),
    el("p", { class: "nota", style: { marginTop: "14px" } },
      `Este acuario va por el día ${r.dia}. Semilla ${E.p.semilla} · formato de partida ${P.ENVOLTURA}.${E.p.version}.`));
  return { titulo: "Partida", clase: "estrecha" };
});

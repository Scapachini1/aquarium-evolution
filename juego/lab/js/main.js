// Laboratorio: interfaz, vistas (Criatura, Galería, Piezas, Tanque) y bucle de dibujo.
import { GL } from "./gl.js";
import { buildFish, buildMontaje, buildPiece, genomaColor, alelo, zonaIdx, aletaIdx } from "./montaje.js";
import * as GN from "./genes.js";
import { PATRONES } from "./shaders.js";
import { Tanque, nombreTanque, ZONA_TXT } from "./tanque.js";
import { Catalogo } from "./catalogo.js";
import { Cruce } from "./cruce.js";
import { TIPOS, TIPOS_ORDEN, AJUSTE, ondaLateral, nadoPez } from "./nado.js";

const $ = (s) => document.querySelector(s);
const TAU = Math.PI * 2;
const FREQ = 1.1; // ciclos de nado por segundo a velocidad 1

// ------------------------------------------------------------------ avisos discretos
const recientes = new Map();
function aviso(msg, tipo = "") {
  const now = performance.now();
  if (recientes.has(msg) && now - recientes.get(msg) < 15000) return;
  recientes.set(msg, now);
  console.warn("[lab]", msg);
  const d = document.createElement("div");
  d.className = "aviso " + tipo;
  d.textContent = msg;
  const box = $("#avisos");
  box.appendChild(d);
  while (box.children.length > 5) box.firstChild.remove();
  setTimeout(() => { d.style.opacity = "0"; setTimeout(() => d.remove(), 700); }, tipo === "info" ? 3500 : 7000);
}

// ------------------------------------------------------------------ DOM mínimo
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}

// ------------------------------------------------------------------ estado
const st = {
  vista: "criatura",
  G: GN.defaultGenes(),
  scene: null,
  phase: 0, t: 0, speed: 1, paused: false,
  light: [-0.35, 0.6],
  zoom: 1, cam: null,
  raw: 0,
  detalle: null,        // {scene, kind}
  piezasCat: "cola",
  filtro: "",
  celdas: new Map(),    // clave -> escena
  abiertos: new Set(["Acciones", "Sexo", "Cuerpo", "Cabeza", "Aletas", "Color", "Patrón", "Efectos", "Cubierta", "Colores de la especie"]),
  // efectos por gen (fase 2 de COLOR_GENOMA_3): luz de prueba de las vistas Criatura y Galería, y casilla de fantasía
  amb: { actinica: 0, tinte: 0.7, lente: 0, luz: 1 }, fantasia: false,
  tq: null,             // vista Tanque
  editados: new Map(),  // id de especie -> colores editados en la Galería (se aplican también en el Tanque)
  fichaMontaje: null,   // especie con montaje abierta en la Galería: {e, id, key}
  sexos: null,          // vista Criatura, ficha con dos libreas (gen 93): {ficha, sexo, G: {macho, hembra}}
};
let cat = null, gl = null, listas = {};
let catV = null;  // vista Catálogo (js/catalogo.js)
let cruceV = null;  // vista Cruce (js/cruce.js)

// Prueba de nado (kit/NADO.md): eje de la onda y tipo de nado (gen 64) de la criatura abierta. No se guarda en la ficha.
const ondaPrueba = { eje: "auto", tipo: "auto" };
st.abiertos.add("Nado");
/** Aplica la prueba a una escena: «auto» deja lo que decidió js/nado.js al montarla (escena.ondaAuto). */
function ondaDePrueba(s, montaje = false) {
  if (!s) return;
  if (!("ondaAuto" in s)) { s.ondaAuto = s.onda || null; s.movAuto = s.mov || null; }
  const a = s.ondaAuto, p = ondaPrueba;
  s.mov = p.eje === "auto" ? s.movAuto : null;  // «vertical (como antes)» quita también el movimiento propio (aleteo, remo…)
  if (p.eje === "vertical") s.onda = null;
  else if (p.eje === "lateral" || (a && p.tipo !== "auto")) {
    const tipo = p.tipo !== "auto" ? p.tipo : a?.tipo || "comun";
    s.onda = { ...ondaLateral(tipo, s.wave, { y0: a?.y0 ?? (montaje ? (s.bounds[1] + s.bounds[3]) / 2 : 0), montaje }), nado: a?.nado };
  } else s.onda = a && { ...ondaLateral(a.tipo, s.wave, { y0: a.y0, montaje }), nado: a.nado };
}

function lightVec() {
  let [x, y] = st.light;
  const r = Math.hypot(x, y);
  if (r > 0.97) { x *= 0.97 / r; y *= 0.97 / r; }
  const z = Math.sqrt(Math.max(0.0009, 1 - x * x - y * y));
  return [x, y, z];
}

// ------------------------------------------------------------------ listas de alelos
function buildListas() {
  const P = cat.piezas;
  const byCat = (c, f = () => true) => (cat.categorias[c] || []).map((id) => P[id]).filter(Boolean).filter(f)
    .sort((a, b) => (a.fantasia - b.fantasia) || String(a.alelo || a.id).localeCompare(String(b.alelo || b.id), "es"));
  listas = {
    cola: byCat("cola"),
    dorsal: byCat("dorsal"),
    anal: byCat("anal"),
    pectoral: byCat("pectoral"),
    pelvica: byCat("pelvica"),
    ojo: byCat("ojo", (m) => (m.encaje?.slot || "ojo") === "ojo"),
    boca: byCat("boca"),
  };
}
function etiquetas(lista) {
  const cuenta = {};
  for (const m of lista) cuenta[m.alelo || m.id] = (cuenta[m.alelo || m.id] || 0) + 1;
  return lista.map((m) => {
    let t = m.alelo || m.id;
    if (cuenta[t] > 1) {
      const suf = m.id.replace(/^[a-z]+_/, "").replace(new RegExp("^" + String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\W+/g, "_") + "_?"), "");
      if (suf) t += " · " + suf.replace(/_/g, " ");
    }
    if (m.fantasia) t += " ✦";
    return { value: m.id, label: t };
  });
}

// ------------------------------------------------------------------ controles
function campo(label, tag, control) {
  return el("label", { class: "campo" }, el("span", { title: label }, label, tag ? el("em", {}, tag) : null), control);
}
function selector(key, opciones, { none = null, onchange } = {}) {
  const s = el("select");
  if (none) s.append(el("option", { value: "" }, none));
  const cur = st.G[key] && typeof st.G[key] === "object" ? st.G[key].id : st.G[key];
  let found = !cur;
  for (const o of opciones) {
    if (o.group) {
      const g = el("optgroup", { label: o.group });
      for (const x of o.items) { g.append(el("option", { value: x.value }, x.label)); if (x.value === cur) found = true; }
      s.append(g);
    } else {
      s.append(el("option", { value: o.value }, o.label));
      if (o.value === cur) found = true;
    }
  }
  if (!found) s.append(el("option", { value: cur, disabled: true }, "(falta) " + cur));
  s.value = cur || "";
  s.addEventListener("change", () => { st.G[key] = s.value; onchange ? onchange(s.value) : rebuild(); });
  return s;
}
function deslizador(key, min, max, step, { fmt = (v) => v.toFixed(2), cls = "", onchange } = {}) {
  const i = el("input", { type: "range", min, max, step, class: cls });
  i.value = st.G[key];
  const o = el("output", {}, fmt(+st.G[key]));
  i.addEventListener("input", () => { st.G[key] = +i.value; o.textContent = fmt(+i.value); onchange ? onchange() : rebuild(); });
  return el("div", { class: "deslizador" }, i, o);
}
function grupo(titulo, nota, ...kids) {
  const d = el("details", { class: "grupo", open: st.abiertos.has(titulo) }, el("summary", {}, titulo, nota ? el("small", {}, nota) : null), ...kids);
  d.addEventListener("toggle", () => (d.open ? st.abiertos.add(titulo) : st.abiertos.delete(titulo)));
  return d;
}

const colorChanged = () => { st.G.fin = null; rebuild(); };

const ACCESORIOS = [
  ["hocico", "Hocico", "g12", "normal"], ["dientes", "Dientes", "g15", "ninguno"], ["respiracion", "Respiración", "g19", "branquias (del cuerpo)"],
  ["barbillon", "Barbillones", "g31", "ninguno"], ["antena", "Antenas", "g30", "ninguna"], ["aleta_extra", "Aletas extra", "g27", "ninguna"],
  ["adorno_cabeza", "Adorno de cabeza", "g36", "ninguno"], ["adorno_cuerpo", "Adorno de cuerpo", "g37", "ninguno"],
  ["adorno_luz", "Adorno luminoso", "g38", "ninguno"], ["adorno_fx", "Adorno ✦", "g40", "ninguno"],
];
const byCatAll = (c) => (cat.categorias[c] || []).map((id) => cat.piezas[id]).filter(Boolean)
  .sort((a, b) => (a.fantasia - b.fantasia) || String(a.alelo || a.id).localeCompare(String(b.alelo || b.id), "es"));

// ------------------------------------------------------------------ buscador de especies
function especiesBox() {
  const box = el("div", { class: "especies", hidden: !st.especiesAbierto });
  const q = el("input", { class: "buscar", placeholder: `Buscar entre ${cat.especies.length} especies…`, value: st.especiesQ || "" });
  const ul = el("div", { class: "lista especies-lista" });
  const pinta = () => {
    const f = (st.especiesQ || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    ul.replaceChildren();
    let tq = null, n = 0;
    const lista = cat.especies.map((e, i) => ({ e, i }))
      .filter(({ e }) => !f || `${e.nombre} ${e.cientifico || ""} ${e.id} ${e.plano || ""}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(f))
      .sort((a, b) => String(a.e.tanque ?? "zzz").localeCompare(String(b.e.tanque ?? "zzz"), "es", { numeric: true }));
    for (const { e, i } of lista) {
      if (n++ > 400) break;
      const t = e.tanque ?? "—";
      if (t !== tq) { tq = t; ul.append(el("h3", { class: "cab" }, e.tanque ? (String(t).startsWith("F") ? "Fantasía " + t.slice(1) : "Tanque " + t) : "Sin tanque")); }
      const pez = !!e.cuerpo && !e.montaje;  // si la ficha trae montaje, manda el montaje (igual que montar_pez.py)
      const ok = pez ? true : !!(e.montaje && cat.montajes[e.montaje]);
      ul.append(el("button", { class: ok ? "" : "apagada", title: (e.cientifico || "") + (e.nota ? "\n" + e.nota : ""),
        onclick: () => (pez ? cargarEspecie(i) : abrirEspecieMontaje(e)) },
        el("span", {}, e.nombre || e.id, e.cientifico ? el("i", {}, " " + e.cientifico) : null),
        el("small", {}, pez ? "pez" : (ok ? "galería" : "sin montaje"))));
    }
  };
  q.addEventListener("input", () => { st.especiesQ = q.value; pinta(); });
  box.append(q, ul);
  pinta();
  return box;
}

function abrirEspecieMontaje(e0, sexo = null) {
  // librea por sexo (gen 93): la ficha del sexo pedido (o el de la librea base) ya fundida; `_ed` separa lo que se edite en ella
  const sx = GN.tieneSexos(e0) ? (GN.SEXOS.includes(sexo) ? sexo : GN.sexoBase(e0)) : null;
  let e = sx ? GN.fichaSexo(e0, sx) : e0;
  if (e !== e0) e = { ...e, _ed: e0.id + "@" + sx };
  if (!e.montaje || !cat.montajes[e.montaje]) { aviso(`«${e.nombre}» aún no tiene montaje${e.montaje_ideal ? ": " + e.montaje_ideal : ""}`, "info"); return; }
  const mismo = st.vista === "galeria" && st.fichaMontaje?.e0 === e0;   // cambio de sexo: sin recargar la vista
  if (!mismo) setVista("galeria");
  const pose = mismo && e.poses && Object.values(e.poses).includes(st.fichaMontaje.id) ? st.fichaMontaje.id : e.montaje;
  abrirMontaje(pose, e, sx ? { e0, sexo: sx } : null);
}

function panelCriatura() {
  const G = st.G;
  const box = $("#panel-contenido");
  box.replaceChildren();
  // lleva la criatura del editor a la partida del juego (misma página web o app): el juego la recoge al volver a él
  box.append(el("button", { class: "boton ancho", title: "Mete esta criatura, como cría, en el tanque que tengas abierto en el juego", onclick: () => {
    try { localStorage.setItem("acuario-llegada", JSON.stringify({ t: Date.now(), ficha: GN.toFicha(cat, st.G) })); aviso("Enviada. Vuelve al acuario: llegará como cría al tanque que estés viendo.", "info"); }
    catch (e) { aviso("No se ha podido enviar: " + e.message); } } }, "Llevar a mi acuario"));
  const B = GN.fishBodies(cat);
  const arqs = Object.keys(B).sort();
  const cabezas = Object.keys(B[G.arquetipo] || {}).sort((a, b) => (a !== "roma") - (b !== "roma") || a.localeCompare(b, "es"));
  const especies = el("button", { class: "boton ancho" + (st.especiesAbierto ? " on" : ""), title: "Cargar una ficha de especie (kit/especies)",
    onclick: () => { st.especiesAbierto = !st.especiesAbierto; panelCriatura(); } }, `Especies (${cat.especies.length}) ${st.especiesAbierto ? "▴" : "▾"}`);
  const archivo = el("input", { type: "file", accept: ".json,application/json", hidden: true });
  archivo.addEventListener("change", async () => {
    const f = archivo.files[0];
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      const ficha = Array.isArray(d) ? d[0] : d;
      cargarFichaPez(ficha);
      aviso(`Ficha «${st.G.nombre}» cargada`, "info");
    } catch (e) { aviso("No se pudo leer la ficha: " + e.message); }
  });
  const nombre = el("input", { value: G.nombre, placeholder: "Nombre de la criatura", "aria-label": "Nombre" });
  nombre.addEventListener("input", () => { G.nombre = nombre.value; G.id = nombre.value; });

  box.append(
    el("div", { class: "acciones" },
      el("button", { class: "boton primario", onclick: aleatorio, title: "Criatura al azar" }, "Aleatorio"),
      el("label", { class: "casilla", title: "Aleatorio puede sacar también efectos ✦ (gen 56, solo fantasía)" },
        casilla(() => st.fantasia, (v) => { st.fantasia = v; }), " ✦ fantasía"),
      el("button", { class: "boton", onclick: guardarFicha, title: "Descarga la ficha en el formato de kit/especies" }, "Guardar ficha"),
      especies,
      el("button", { class: "boton ancho", onclick: () => archivo.click(), title: "Abrir una ficha guardada" }, "Abrir ficha…"),
      archivo),
    especiesBox(),
    el("div", { class: "nombre" }, nombre),
    panelSexo(),
    grupo("Cuerpo", "cromosoma 1",
      campo("Arquetipo", "g4·5", selector("arquetipo", arqs.map((a) => ({ value: a, label: a })), {
        onchange: () => {
          if (!B[st.G.arquetipo][st.G.cabeza]) { aviso(`«${st.G.arquetipo}» no tiene cabeza «${st.G.cabeza}»: uso roma`, "info"); st.G.cabeza = "roma"; }
          panelCriatura(); rebuild(true);
        },
      })),
      campo("Alargamiento", "g4", deslizador("alargamiento", 0.7, 1.45, 0.01)),
      campo("Altura", "g5", deslizador("altura", 0.7, 1.45, 0.01)),
      campo("Forma de cabeza", "g11", selector("cabeza", cabezas.map((c) => ({ value: c, label: c })))),
      campo("Tamaño de cabeza", "g6", deslizador("cabeza_escala", 0.75, 1.4, 0.01))),
    grupo("Cabeza", "cromosoma 2",
      campo("Ojo", "g16", selector("ojo", etiquetas(listas.ojo), { none: "(sin ojo)" })),
      campo("Tamaño de ojos", "g17", deslizador("ojo_escala", 0.5, 2, 0.01)),
      campo("Boca", "g14", selector("boca", etiquetas(listas.boca), { none: "(sin boca)" })),
      campo("Posición de boca", "g13", selector("boca_pos", GN.POS_BOCA.map((p) => ({ value: p, label: p }))))),
    grupo("Aletas", "cromosoma 3",
      campo("Cola", "g20", selector("cola", etiquetas(listas.cola), { none: "sin cola" })),
      campo("Largo de cola", "g21", deslizador("cola_largo", 0.5, 1.8, 0.01)),
      campo("Dorsal", "g22", selector("dorsal", etiquetas(listas.dorsal), { none: "ausente" })),
      campo("Altura de dorsal", "g23", deslizador("dorsal_alto", 0.4, 2, 0.01)),
      campo("Anal", "g26", selector("anal", etiquetas(listas.anal), { none: "(sin anal)" })),
      campo("Pectorales", "g24", selector("pectoral", etiquetas(listas.pectoral), { none: "(sin pectorales)" })),
      campo("Pélvicas", "g25", selector("pelvica", etiquetas(listas.pelvica), { none: "ausentes" })),
      campo("Largo de aletas", "g28", deslizador("fin_scale", 0.5, 2, 0.01))),
    grupo("Accesorios", "cromosomas 2–4",
      ...ACCESORIOS.map(([k, label, tag, none]) => campo(label, tag, selector(k, etiquetas(byCatAll(k)), { none })))),
    grupo("Color", "cromosoma 5",
      el("div", { class: "muestras", id: "muestras" }),
      campo("Tono base", "g41", deslizador("tono", 0, 360, 1, { fmt: (v) => Math.round(v) + "°", cls: "tono", onchange: colorChanged })),
      campo("Luminosidad", "g42", deslizador("luz", 0.04, 0.96, 0.01, { onchange: colorChanged })),
      campo("Saturación", "g43", deslizador("sat", 0, 1, 0.01, { onchange: colorChanged })),
      campo("Tono secundario", "g44", deslizador("tono2", 0, 360, 1, { fmt: (v) => Math.round(v) + "°", cls: "tono", onchange: colorChanged })),
      campo("Luz secundaria", "g96", deslizador("luz2", 0.02, 0.98, 0.01, { onchange: colorChanged })),
      campo("Satur. secundaria", "g97", deslizador("sat2", 0, 1, 0.01, { onchange: colorChanged })),
      campo("Tono de acento", "g98", tonoRGB(() => GN.resolveLook(st.G, cat).accent, (c) => { st.G.acento = c; })),
      campo("Color de acento", "g98", colorInput("acento", () => GN.resolveLook(st.G, cat).accent)),
      campo("Uso del acento", "g99", selector("acento_uso", opciones(GN.ACENTO_USOS))),
      campo("Aletas", "g100", selector("aletas_modo", opciones(GN.ALETAS_MODOS))),
      campo("Tono de aletas", "g101", tonoRGB(() => GN.resolveLook(st.G, cat).fin, (c) => { st.G.fin = c; st.G.aletas_modo = "propio"; }, true)),
      campo("Color de aletas", "g100·101", colorInput("fin", null, () => { st.G.aletas_modo = "propio"; })),
      campo("Vientre", "g102", selector("vientre_modo", opciones(GN.VIENTRE_MODOS))),
      campo("Intensidad vientre", "g102", deslizador("belly", 0, 0.9, 0.01)),
      campo("Zona destacada", "g108", selector("zona_color", opciones(GN.ZONAS_COLOR))),
      campo("Tono de la zona", "g109", tonoRGB(() => GN.resolveLook(st.G, cat).gen.zonaCol, (c) => { st.G.zona_tono = c; })),
      campo("Color de la zona", "g109·110", colorInput("zona_tono", () => GN.resolveLook(st.G, cat).gen.zonaCol)),
      campo("Aleta destacada", "g111", selector("aleta_color", opciones(GN.ALETAS_SEL))),
      campo("Tono aleta destacada", "g112", tonoRGB(() => GN.resolveLook(st.G, cat).gen.aletaCol, (c) => { st.G.aleta_tono = c; })),
      campo("Color aleta destacada", "g112", colorInput("aleta_tono", () => GN.resolveLook(st.G, cat).gen.aletaCol)),
      campo("Acabado", "g45", selector("acabado", GN.ACABADOS.map((a) => ({ value: a, label: a })), { onchange: () => { delete st.G.spec; rebuild(); } })),
      campo("Pigmentación", "g46", selector("pigmento", GN.PIGMENTOS.map((a) => ({ value: a, label: a })))),
      campo("Iris", null, colorInput("iris"))),
    grupo("Patrón", "cromosoma 6",
      campo("Patrón", "g47", selector("patron", PATRONES.map((p) => ({ value: p, label: p })))),
      campo("Zona del patrón", "g103", selector("patron_zona", opciones(GN.ZONAS))),
      campo("Orientación", "g104", deslizadorAng()),
      campo("Segundo patrón", "g105", selector("patron2", PATRONES.filter((p) => p !== "liso").map((p) => ({ value: p, label: p })), { none: "(ninguno)",
        onchange: () => { st.G.p2legacy = false; rebuild(); } })),
      campo("Zona del 2.º patrón", "g106", selector("patron2_zona", opciones(GN.ZONAS), { onchange: () => { st.G.p2legacy = false; rebuild(); } })),
      st.G.p2legacy && st.G.patron2 ? el("p", { class: "nota" }, "El 2.º patrón viene de «a+b»: codominancia de siempre (mismo color). Si lo cambias pasa a ser el gen 105.") : null,
      campo("Patrón de aletas", "g107", selector("aletas_patron", opciones(GN.ALETAS_PATRON))),
      campo("Patrón de aletas en", "g113", selector("aletas_patron_en", opciones(GN.PATRON_EN))),
      campo("Densidad", "g48", deslizador("patron_d", 0, 1, 0.01)),
      campo("Contraste", "g49", deslizador("patron_c", 0, 1, 0.01)),
      campo("Densidad 2.º patrón", "g114", deslizadorP2("patron2_d", "patron_d")),
      campo("Contraste 2.º patrón", "g115", deslizadorP2("patron2_c", "patron_c")),
      campo("Semilla", null, deslizador("seed", 1, 99, 1, { fmt: (v) => String(Math.round(v)) }))),
    grupo("Efectos", "genes 50–56",
      campo("Iridiscencia", "g50", deslizador("iridiscencia", 0, 1, 0.01)),
      campo("Bioluminiscencia", "g51", selector("biolum", opciones(GN.BIOLUM), { onchange: () => { panelCriatura(); rebuild(); } })),
      campo("Color de la luz", "g51", colorInput("biolum_color", () => (st.G.biolum === "luz roja" ? GN.BIO_ROJO : GN.BIO_COLOR))),
      campo("Fluorescencia", "g52", casilla(() => !!st.G.fluorescente, (v) => { st.G.fluorescente = v; rebuild(); })),
      campo("Efecto especial", "g53", selector("efecto", opciones(GN.EFECTOS))),
      campo("Efecto ✦", "g56", selector("efecto_fx", opciones(GN.EFECTOS_FX))),
      el("p", { class: "nota" }, "Luz de prueba (no se guarda en la ficha): la actínica enseña la fluorescencia, la lente el polarizado y a oscuras se ve lo que emite luz."),
      campo("Luz actínica", "prueba", casilla(() => st.amb.actinica > 0, (v) => { st.amb.actinica = v ? 1 : 0; })),
      campo("Lente polarizada", "prueba", casilla(() => st.amb.lente > 0, (v) => { st.amb.lente = v ? 1 : 0; })),
      campo("A oscuras", "prueba", casilla(() => st.amb.luz < 1, (v) => { st.amb.luz = v ? 0.12 : 1; }))),
    grupo("Nado", "gen 64 · prueba",
      campo("Onda del cuerpo", "prueba", selectorOnda("eje", [["auto", "según la especie"], ["lateral", "lateral (de lado a lado)"], ["vertical", "vertical (como antes)"]])),
      campo("Tipo de nado", "g64", selectorOnda("tipo", [["auto", "según el cuerpo: " + TIPOS[nadoPez(GN.toSpec(cat, st.G)).tipo].nombre],
        ...TIPOS_ORDEN.map((t) => [t, TIPOS[t].nombre + " · " + TIPOS[t].gen64])])),
      el("p", { class: "nota" }, "Un pez bate la cola de lado a lado: de perfil se ve como un acortamiento hacia la cola y la luz barriendo el flanco. «Vertical» es el nado de antes (el de un delfín). No se guarda en la ficha.")),
    grupo("Cubierta", "cromosoma 4",
      campo("Escamas / piel", "g33·34", selector("cubierta", [
        { group: "Escamas", items: Object.values(cat.cubiertas).filter((c) => c.gen === 33).map((c) => ({ value: c.id, label: (c.alelo || c.id).replace(/_/g, " ") })) },
        { group: "Piel", items: Object.values(cat.cubiertas).filter((c) => c.gen !== 33).map((c) => ({ value: c.id, label: (c.alelo || c.id).replace(/_/g, " ") })) },
      ], { none: "sin escamas (lisa)" })),
      el("p", { class: "nota" }, "Las piezas nuevas que aparezcan en catalogo.json salen solas en estas listas.")),
  );
  muestras();
}

/** Selector de la prueba de nado (no toca los genes). */
function selectorOnda(k, opciones) {
  const s = el("select", {}, ...opciones.map(([v, t]) => el("option", { value: v }, t)));
  s.value = ondaPrueba[k];
  s.addEventListener("change", () => { ondaPrueba[k] = s.value; ondaDePrueba(st.scene); ondaDePrueba(st.detalle?.scene, true); });
  return s;
}
/** Casilla de verificación: leer() da el estado y poner(v) lo cambia. */
function casilla(leer, poner) {
  const i = el("input", { type: "checkbox" });
  i.checked = !!leer();
  i.addEventListener("change", () => poner(i.checked));
  return i;
}
function colorInput(key, actual = null, alCambiar = null) {
  const c = GN.colores(st.G);
  const i = el("input", { type: "color", value: GN.toHex(st.G[key] || (actual ? actual() : c[key])) });
  i.addEventListener("input", () => { st.G[key] = GN.fromHex(i.value); alCambiar && alCambiar(); rebuild(); });
  return i;
}
const opciones = (lista) => lista.map((v) => ({ value: v, label: v }));
/** Deslizador de tono para un color RGB del genoma (acento, aletas): cambia solo el tono. */
function tonoRGB(actual, poner, repinta = false) {
  const [h0] = GN.rgb2hsl(actual());
  const i = el("input", { type: "range", min: 0, max: 360, step: 1, class: "tono" });
  i.value = Math.round(h0);
  const o = el("output", {}, Math.round(h0) + "°");
  i.addEventListener("input", () => {
    const [, s, l] = GN.rgb2hsl(actual());
    poner(GN.hsl2rgb(+i.value, Math.max(s, 0.25), Math.min(Math.max(l, 0.2), 0.8)));
    o.textContent = Math.round(+i.value) + "°";
    rebuild();
  });
  if (repinta) i.addEventListener("change", () => panelCriatura());
  return el("div", { class: "deslizador" }, i, o);
}
/** Genes 114 y 115: densidad / contraste del 2.º patrón; mientras no se toca, sigue al del primero. */
function deslizadorP2(key, de) {
  const i = el("input", { type: "range", min: 0, max: 1, step: 0.01 });
  i.value = st.G[key] ?? st.G[de];
  const o = el("output", {}, st.G[key] == null ? "= 1.º" : (+i.value).toFixed(2));
  i.addEventListener("input", () => { st.G[key] = +i.value; o.textContent = (+i.value).toFixed(2); rebuild(); });
  return el("div", { class: "deslizador" }, i, o);
}
/** Gen 104: orientación del patrón; a la izquierda del todo, «propia» (la del alelo). */
function deslizadorAng() {
  const i = el("input", { type: "range", min: -10, max: 90, step: 1 });
  const v = st.G.patron_ang;
  i.value = v == null ? -10 : v;
  const fmt = (x) => (x < 0 ? "propia" : Math.round(x) + "°");
  const o = el("output", {}, fmt(+i.value));
  i.addEventListener("input", () => { st.G.patron_ang = +i.value < 0 ? null : +i.value; o.textContent = fmt(+i.value); rebuild(); });
  return el("div", { class: "deslizador" }, i, o);
}

function muestras() {
  const m = $("#muestras");
  if (!m) return;
  const L = GN.resolveLook(st.G, cat);
  m.replaceChildren(...[["base", L.base], ["secundario", L.second], ["acento", L.accent], ["aletas", L.fin], ["iris", L.iris]].map(([n, c]) =>
    el("div", { style: `background:${GN.toHex(c)}` }, el("span", {}, n))));
}

// ------------------------------------------------------------------ criatura
function rebuild(snap = false) {
  if (!cat) return;
  const spec = GN.toSpec(cat, st.G);
  if (!spec.cuerpo) { aviso("No hay ningún cuerpo de pez en el catálogo"); return; }
  const look = GN.resolveLook(st.G, cat);
  const old = st.scene;
  st.scene = buildFish(gl, cat, spec, look);
  ondaDePrueba(st.scene);  // prueba de nado del panel (eje y tipo)
  if (old) old.dispose();
  st.scene.warnings.forEach((w) => aviso(w));
  if (snap) st.cam = null;
  muestras();
}

function cargarEspecie(i) {
  const f = cat.especies[i];
  if (!f) return;
  cargarFichaPez(f);
}

// ------------------------------------------------------------------ librea por sexo (gen 93; kit/COLOR_GENOMA_3.md, fase 3)
/** Abre en Criatura una ficha de pez. Si trae dos libreas (`librea_macho` / `librea_hembra`), con su conmutador de sexo. */
function cargarFichaPez(f, sexo = null) {
  st.sexos = GN.tieneSexos(f) ? { ficha: f, sexo: GN.SEXOS.includes(sexo) ? sexo : GN.sexoBase(f), G: {} } : null;
  st.G = GN.fromFicha(cat, st.sexos ? GN.fichaSexo(f, st.sexos.sexo) : f, aviso);
  if (st.sexos) st.sexos.G[st.sexos.sexo] = st.G;
  st.zoom = 1;
  panelCriatura();
  rebuild(true);
}
/** Cambia de sexo la criatura abierta. Cada sexo conserva sus genes (y lo que se haya tocado en ellos) mientras siga abierta. */
function ponerSexo(s) {
  const X = st.sexos;
  if (!X || X.sexo === s || !GN.SEXOS.includes(s)) return;
  X.G[X.sexo] = st.G;
  X.sexo = s;
  st.G = X.G[s] || (X.G[s] = GN.fromFicha(cat, GN.fichaSexo(X.ficha, s), aviso));
  panelCriatura();
  rebuild();
}
/** Tamaño del sexo abierto respecto al mayor de los dos (1 si la criatura no tiene dos libreas). */
const escalaSexoActual = () => (st.vista === "criatura" ? (st.sexos ? GN.escalaSexo(st.sexos.ficha, st.sexos.sexo) : 1)
  : st.fichaMontaje?.e0 && st.detalle?.key === st.fichaMontaje.key ? GN.escalaSexo(st.fichaMontaje.e0, st.fichaMontaje.sexo) : 1);
function botonesSexo(actual, poner) {
  return el("div", { class: "acciones", role: "group", "aria-label": "Sexo" }, ...[["macho", "♂ Macho"], ["hembra", "♀ Hembra"]].map(([s, t]) =>
    el("button", { class: "boton" + (actual === s ? " on" : ""), "aria-pressed": String(actual === s), onclick: () => poner(s) }, t)));
}
function textoSexo(f, sexo) {
  const lib = f["librea_" + sexo], e = GN.escalaSexo(f, sexo);
  return (lib ? lib.descripcion || "librea propia" : "librea base de la ficha") + (e < 0.999 ? ` · tamaño ×${e.toFixed(2).replace(".", ",")} del otro sexo` : "");
}
function panelSexo() {
  const X = st.sexos;
  if (!X) return null;
  return grupo("Sexo", "dos libreas",
    botonesSexo(X.sexo, ponerSexo),
    campo("Dimorfismo", "g93", el("output", {}, GN.dimorfismo(X.ficha).join(" + "))),
    el("p", { class: "nota" }, textoSexo(X.ficha, X.sexo) + ". Los controles de abajo cambian solo este sexo; «Guardar ficha» escribe las dos libreas."));
}

function aleatorio() {
  st.sexos = null;
  st.G = GN.randomGenes(cat, listas, { fantasia: st.fantasia });
  panelCriatura();
  rebuild(true);
}

function guardarFicha() {
  const X = st.sexos;
  if (X) for (const s of GN.SEXOS) X.G[s] ||= s === X.sexo ? st.G : GN.fromFicha(cat, GN.fichaSexo(X.ficha, s), null);
  if (X) X.G[X.sexo] = st.G;
  const f = X ? GN.toFichaSexos(cat, X.ficha, X.G) : GN.toFicha(cat, st.G);
  descargar([f], (f.id || "ficha") + ".json");
  aviso(`Ficha guardada: ${f.id}.json`, "info");
}

// ------------------------------------------------------------------ galería y piezas
const NEUTRO = () => GN.resolveLook({ ...GN.defaultGenes(), tono: 188, sat: 0.12, luz: 0.6, tono2: 200, sat2: 0.35, luz2: 0.27,
  patron: "liso", cubierta: "", acabado: "mate", spec: 0.3 }, cat);

function vaciarCeldas() {
  for (const [k, s] of st.celdas) {
    if (st.detalle && st.detalle.key === k) continue; // la escena abierta en grande se conserva
    s.dispose();
    st.celdas.delete(k);
  }
}

function rejilla(items, { celda = 220, alto = 170 } = {}) {
  const g = $("#rejilla");
  g.style.setProperty("--celda", celda + "px");
  g.style.setProperty("--alto", alto + "px");
  g.replaceChildren(...items.map((it) => el("div", { class: "celda", "data-key": it.key, title: it.title || "", onclick: it.onclick },
    el("div", { class: "eti" }, it.label, it.sub ? el("small", {}, it.sub) : null))));
  g.scrollTop = 0;
}

function montajesFiltrados() {
  const f = st.filtro.toLowerCase();
  return Object.values(cat.montajes).filter((m) => !f || (m.id + " " + (m.plano || "") + " " + (m.especie_ref || "")).toLowerCase().includes(f))
    .sort((a, b) => String(a.plano).localeCompare(String(b.plano), "es") || a.id.localeCompare(b.id));
}

function panelGaleria() {
  const box = $("#panel-contenido");
  const buscar = el("input", { class: "buscar", placeholder: "Buscar criatura o plano…", value: st.filtro });
  buscar.addEventListener("input", () => { st.filtro = buscar.value; lista(); mostrarGaleria(); });
  const ul = el("div", { class: "lista" });
  const lista = () => {
    let plano = null;
    ul.replaceChildren();
    for (const m of montajesFiltrados().filter((m) => !m.id.includes("@"))) {
      if (m.plano !== plano) { plano = m.plano; ul.append(el("h3", { class: "cab" }, plano || "sin plano")); }
      ul.append(el("button", { onclick: () => abrirMontaje(m.id), class: st.detalle?.key === "m:" + m.id ? "activa" : "" },
        m.id.replace(/_/g, " "), el("small", {}, posesMontaje(m.id).length > 1 ? posesMontaje(m.id).map((q) => q.pose).join(" · ") : String(m.piezas.length))));
    }
  };
  const fm = st.fichaMontaje && st.detalle?.key === st.fichaMontaje.key ? panelColoresEspecie() : null;
  const pz = panelPoses();
  box.replaceChildren(
    ...(fm ? [fm] : []),
    ...(pz ? [pz] : []),
    el("h3", { class: "cab" }, "Galería de montajes"),
    el("p", { class: "nota" }, `${Object.keys(cat.montajes).length} criaturas no-pez montadas con sus colocaciones explícitas (kit/montajes). Pulsa una para verla en grande.`),
    el("div", { class: "acciones" }, el("button", { class: "boton ancho", onclick: () => { cerrarDetalle(); mostrarGaleria(); } }, "Ver todas en rejilla")),
    buscar, ul);
  lista();
  muestrasEspecie();
}

/** Poses de un montaje: la principal y sus <id>@<pose> (kit/POSES.md). [{pose, id}] */
function posesMontaje(id) {
  const base = String(id).split("@")[0];
  return [base, ...Object.keys(cat.montajes).filter((k) => k.startsWith(base + "@")).sort()].filter((k) => cat.montajes[k])
    .map((k) => ({ pose: cat.montajes[k].pose || (k.includes("@") ? k.split("@")[1] : "nado"), id: k }));
}
/** Botones para cambiar de pose el montaje abierto (o la especie abierta, con las poses de su ficha). */
function panelPoses() {
  const k = st.detalle?.key;
  if (!k || !k.startsWith("m:")) return null;
  const fm = st.fichaMontaje && st.fichaMontaje.key === k ? st.fichaMontaje : null;
  const actual = k.slice(2).split("#")[0];
  const lista = fm?.e.poses ? Object.entries(fm.e.poses).filter(([, mid]) => cat.montajes[mid]).map(([pose, id]) => ({ pose, id })) : posesMontaje(actual);
  if (lista.length < 2) return null;
  return el("div", { class: "acciones" }, el("h3", { class: "cab" }, "Poses"),
    ...lista.map((q) => el("button", { class: "boton" + (q.id === actual ? " on" : ""), title: q.id,
      onclick: () => abrirMontaje(q.id, fm ? fm.e : null, fm?.e0 ? { e0: fm.e0, sexo: fm.sexo } : null) }, q.pose)));
}

function mostrarGaleria() {
  vaciarCeldas();
  rejilla(montajesFiltrados().filter((m) => !m.id.includes("@")).map((m) => ({
    key: "m:" + m.id, label: m.id.replace(/_/g, " "), sub: m.plano, title: m.especie_ref || "",
    onclick: () => abrirMontaje(m.id),
  })), { celda: 250, alto: 190 });
}

function sceneFor(key) {
  if (st.celdas.has(key)) return st.celdas.get(key);
  let s;
  if (key.startsWith("m:")) s = buildMontaje(gl, cat, cat.montajes[key.slice(2).split("#")[0]]);   // «m:<montaje>#<especie>»: el montaje puede llevar @pose
  else s = buildPiece(gl, cat, key.slice(2), NEUTRO());
  s.warnings.forEach((w) => aviso(w));
  st.celdas.set(key, s);
  return s;
}

// ------------------------------------------------------------------ especie con montaje: colores editables
/** Colores efectivos: los del montaje, encima los de la ficha y encima lo editado en esta sesión. */
const edId = (e) => e._ed || e.id;   // clave de lo editado: la especie o, en el sexo que no es el de la librea base, «id@sexo»
function coloresEspecie(e) {
  const m = cat.montajes[e.montaje] || {};
  return { ...(m.colores || {}), ...(e.colores || {}), ...(st.editados.get(edId(e)) || {}) };
}
function escenaEspecie(id, e) {
  // GN.montajeDeFicha: además de los colores, los cambios de pieza de la ficha (`piezas`, que traen las libreas por sexo)
  const s = buildMontaje(gl, cat, GN.montajeDeFicha({ ...cat.montajes[id], colores: coloresEspecie(e) }, { piezas: e.piezas }));
  s.warnings.forEach((w) => aviso(w));
  return s;
}
const redondea = (v) => (Array.isArray(v) ? v.map(redondea) : typeof v === "number" ? Math.round(v * 1000) / 1000 : v);
function fichaEspecieActual(e) {
  const f = {};
  for (const [k, v] of Object.entries(e)) if (!k.startsWith("_")) f[k] = v;
  const ed = st.editados.get(edId(e));
  if (ed) f.colores = Object.fromEntries(Object.entries({ ...(e.colores || {}), ...ed }).map(([k, v]) => [k, redondea(v)]));
  return f;
}
/** Ficha para guardar: con dos libreas, la ficha original con lo editado en el bloque del sexo abierto (o en la librea base). */
function fichaGuardar(fm) {
  if (!fm.e0) return fichaEspecieActual(fm.e);
  const f = {};
  for (const [k, v] of Object.entries(fm.e0)) if (!k.startsWith("_")) f[k] = v;
  const ed = st.editados.get(edId(fm.e));
  if (!ed) return f;
  const r = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, redondea(v)]));
  if (fm.e._ed) { const b = fm.e0["librea_" + fm.sexo] || {}; f["librea_" + fm.sexo] = { ...b, colores: r({ ...(b.colores || {}), ...ed }) }; }
  else f.colores = r({ ...(fm.e0.colores || {}), ...ed });
  return f;
}
function infoEspecie(fm) {
  const e = fm.e;
  return JSON.stringify({ especie: e.id, montaje: fm.id, cm: e.cm, tanque: e.tanque, colores: fichaEspecieActual(e).colores,
    sexo: fm.sexo, dimorfismo: fm.e0 ? GN.dimorfismo(fm.e0).join(" + ") : undefined, piezas: e.piezas,
    nota: e.nota, montaje_ideal: e.montaje_ideal, editada: st.editados.has(edId(e)) || undefined }, null, 1);
}
let recolorPend = false;
function recolorear() {
  if (recolorPend) return;
  recolorPend = true;
  requestAnimationFrame(() => {
    recolorPend = false;
    const fm = st.fichaMontaje;
    if (!fm) return;
    const old = st.celdas.get(fm.key);
    const s = escenaEspecie(fm.id, fm.e);
    st.celdas.set(fm.key, s);
    if (st.detalle?.key === fm.key) { st.detalle.scene = s; $("#detalle-info").textContent = infoEspecie(fm); }
    if (old && old !== s) old.dispose();
    st.tq?.invalidar(fm.e.id);
    muestrasEspecie();
    const d = $("#deshacer-colores");
    if (d) d.disabled = !st.editados.has(edId(fm.e));
  });
}
function muestrasEspecie() {
  const box = $("#muestras-especie");
  if (!box || !st.fichaMontaje) return;
  const c = coloresCompletos(coloresEspecie(st.fichaMontaje.e));
  const g = genomaColor(c, c.base, c.second, coloresEspecie(st.fichaMontaje.e).fin || null);
  box.replaceChildren(...[["base", c.base], ["secundario", g.second], ["acento", g.accent], ["aleta", g.fin], ["iris", c.iris]].map(([n, v]) =>
    el("div", { style: `background:${GN.toHex(v)}` }, el("span", {}, n))));
}
/** Igual que los valores por defecto de buildMontaje. */
function coloresCompletos(col) {
  const base = col.base || [0.55, 0.6, 0.62];
  const second = col.second || base.map((x) => x * 0.5);
  const fin = col.fin || base.map((x, i) => x * 0.75 + second[i] * 0.25);
  return { ...col, base, second, fin, iris: col.iris || [0.85, 0.72, 0.3], belly: col.belly ?? 0.4, spec: col.spec ?? 0.3,
    patron: col.patron || "liso", patron_d: col.patron_d ?? 0.5, patron_c: col.patron_c ?? 0.85 };
}
function rango(valor, min, max, step, alCambiar, fmt = (v) => v.toFixed(2)) {
  const i = el("input", { type: "range", min, max, step });
  i.value = valor;
  const o = el("output", {}, fmt(+valor));
  i.addEventListener("input", () => { o.textContent = fmt(+i.value); alCambiar(+i.value); });
  return el("div", { class: "deslizador" }, i, o);
}
function panelColoresEspecie() {
  const fm = st.fichaMontaje, e = fm.e;
  const c = coloresCompletos(coloresEspecie(e));
  const set = (k, v) => {
    if (!st.editados.has(edId(e))) st.editados.set(edId(e), {});
    st.editados.get(edId(e))[k] = v;
    recolorear();
  };
  const color = (k) => {
    const i = el("input", { type: "color", value: GN.toHex(c[k]) });
    i.addEventListener("input", () => set(k, GN.fromHex(i.value)));
    return i;
  };
  const [p1, p2] = String(c.patron).split("+").map((x) => x.trim());
  const legado = !c.patron2 && !!p2;  // «a+b»: codominancia de siempre
  const s1 = el("select", {}, ...PATRONES.map((p) => el("option", { value: p }, p)));
  const s2 = el("select", {}, el("option", { value: "" }, "(ninguno)"), ...PATRONES.filter((p) => p !== "liso").map((p) => el("option", { value: p }, p)));
  s1.value = PATRONES.includes(p1) ? p1 : "liso";
  const v2 = c.patron2 || p2;
  s2.value = v2 && PATRONES.includes(v2) ? v2 : "";
  s1.addEventListener("change", () => set("patron", legado && s2.value ? `${s1.value}+${s2.value}` : s1.value));
  s2.addEventListener("change", () => { set("patron", s1.value); set("patron2", s2.value || null); panelGaleria(); });
  // genes 96–107
  const g = genomaColor(c, c.base, c.second, c.fin || null);
  const lista = (k, opts, idx, extra = {}) => {
    const x = el("select", {}, ...opts.map((o) => el("option", { value: o }, o)));
    x.value = opts[idx];
    x.addEventListener("change", () => { set(k, x.value); if (extra.after) extra.after(x.value); });
    return x;
  };
  const angI = rango(c.patron_ang ?? -10, -10, 90, 1, (v) => set("patron_ang", v < 0 ? null : v), (v) => (v < 0 ? "propia" : Math.round(v) + "°"));
  const colorLibre = (k, v) => { const i = el("input", { type: "color", value: GN.toHex(v) }); i.addEventListener("input", () => set(k, GN.fromHex(i.value))); return i; };
  const acentoI = el("input", { type: "color", value: GN.toHex(g.accent) });
  acentoI.addEventListener("input", () => set("acento", GN.fromHex(acentoI.value)));
  const sinPatronCuerpo = !cat.montajes[fm.id].piezas.some((p) => (p.rol || "cuerpo") === "cuerpo");
  return el("div", { class: "ficha-especie" },
    el("h3", { class: "cab" }, e.nombre),
    el("p", { class: "nota" }, el("i", {}, e.cientifico || ""), ` · ${e.cm ?? "?"} cm · ${nombreTanque(e.tanque ?? "—")} · montaje ${fm.id}`),
    fm.e0 ? botonesSexo(fm.sexo, (s) => abrirEspecieMontaje(fm.e0, s)) : null,
    fm.e0 ? el("p", { class: "nota" }, `Dimorfismo (g93): ${GN.dimorfismo(fm.e0).join(" + ")}. ${textoSexo(fm.e0, fm.sexo)}.`) : null,
    grupo("Colores de la especie", "en vivo",
      el("div", { class: "muestras", id: "muestras-especie" }),
      campo("Base", null, color("base")),
      campo("Secundario", null, color("second")),
      campo("Aleta", null, color("fin")),
      campo("Iris", null, color("iris")),
      campo("Acento", "g98", acentoI),
      campo("Uso del acento", "g99", lista("acento_uso", GN.ACENTO_USOS, g.uso)),
      campo("Aletas", "g100", lista("aletas_modo", GN.ALETAS_MODOS, g.modo ?? (coloresEspecie(e).fin ? 3 : 0))),
      campo("Vientre", "g102", lista("vientre_modo", GN.VIENTRE_MODOS, g.vm)),
      campo("Patrón", "g47", s1),
      campo("Zona del patrón", "g103", lista("patron_zona", GN.ZONAS, g.z1)),
      campo("Orientación", "g104", angI),
      campo("Segundo patrón", "g105", s2),
      legado ? el("p", { class: "nota" }, "El 2.º patrón viene de «a+b» (codominancia de siempre). Si lo cambias pasa a ser el gen 105.") : null,
      campo("Zona del 2.º patrón", "g106", lista("patron2_zona", GN.ZONAS, g.z2)),
      campo("Patrón de aletas", "g107", lista("aletas_patron", GN.ALETAS_PATRON, g.aleta)),
      campo("Patrón de aletas en", "g113", lista("aletas_patron_en", GN.PATRON_EN, GN.PATRON_EN.indexOf(g.patEn))),
      campo("Zona destacada", "g108", lista("zona_color", GN.ZONAS_COLOR, g.zona)),
      campo("Color de la zona", "g109·110", colorLibre("zona_tono", g.zonaCol)),
      campo("Aleta destacada", "g111", lista("aleta_color", GN.ALETAS_SEL, GN.ALETAS_SEL.indexOf(g.aletaSel))),
      campo("Color aleta destacada", "g112", colorLibre("aleta_tono", g.aletaCol)),
      campo("Acabado", "g45", lista("acabado", GN.ACABADOS, Math.max(0, GN.ACABADOS.indexOf(c.acabado || "mate")))),
      campo("Pigmentación", "g46", lista("pigmento", GN.PIGMENTOS, Math.max(0, GN.PIGMENTOS.indexOf(c.pigmento || "normal")))),
      sinPatronCuerpo ? el("p", { class: "nota" }, "Este montaje no tiene piezas con rol «cuerpo»: el patrón no se verá.") : null,
      campo("Densidad", "g48", rango(c.patron_d, 0, 1, 0.01, (v) => set("patron_d", v))),
      campo("Contraste", "g49", rango(c.patron_c, 0, 1, 0.01, (v) => set("patron_c", v))),
      campo("Intensidad vientre", "g102", rango(c.belly, 0, 0.9, 0.01, (v) => set("belly", v))),
      campo("Brillo", null, rango(c.spec, 0, 1, 0.01, (v) => set("spec", v))),
      el("div", { class: "acciones" },
        el("button", { class: "boton primario", onclick: () => guardarFichaEspecie(e), title: "Descarga la ficha con el bloque «colores» actualizado (formato de kit/especies)" }, "Guardar ficha"),
        el("button", { class: "boton", id: "deshacer-colores", disabled: !st.editados.has(edId(e)),
          onclick: () => { st.editados.delete(edId(e)); recolorear(); panelGaleria(); } }, "Deshacer cambios"))));
}
function guardarFichaEspecie(e) {
  const f = st.fichaMontaje?.e === e ? fichaGuardar(st.fichaMontaje) : fichaEspecieActual(e);
  descargar([f], (f.id || "especie") + ".json");
  aviso(`Ficha guardada: ${f.id}.json`, "info");
}
function descargar(obj, nombre) {
  const blob = new Blob([JSON.stringify(obj, null, 1)], { type: "application/json" });
  const a = el("a", { href: URL.createObjectURL(blob), download: nombre });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function abrirMontaje(id, especie = null, sx = null) {
  const m = cat.montajes[id];
  if (especie) {
    const key = "m:" + id + "#" + especie.id + (sx ? "@" + sx.sexo : "");   // sx = {e0, sexo}: especie con dos libreas
    if (!st.celdas.has(key)) st.celdas.set(key, escenaEspecie(id, especie));
    st.fichaMontaje = { e: especie, id, key, ...(sx || {}) };
    abrirDetalle(key, `${especie.nombre}  ·  ${especie.cientifico || ""}  ·  montaje ${id}`, infoEspecie(st.fichaMontaje));
    if (st.vista === "galeria") panelGaleria();
    return;
  }
  st.fichaMontaje = null;
  abrirDetalle("m:" + id, `${id.replace(/_/g, " ")}  ·  ${m.plano || ""}${m.especie_ref ? "  ·  " + m.especie_ref : ""}`,
    JSON.stringify({ ...m, piezas: m.piezas.map((p) => `${p.id}  capa ${p.capa ?? 0}  ${p.rol || ""}${p.voltear ? "  volteada" : ""}${p.oscurecer ? "  oscurecida" : ""}${cat.piezas[p.id] ? "" : "  (FALTA)"}`) }, null, 1));
  if (st.vista === "galeria") panelGaleria();
}

function panelPiezas() {
  const box = $("#panel-contenido");
  const cats = Object.keys(cat.categorias).sort((a, b) => a.localeCompare(b, "es"));
  const conm = el("div", { class: "conmutador" }, ...["iluminada", "n", "a", "k"].map((t, i) =>
    el("button", { class: st.raw === i ? "activa" : "", title: ["sombreado completo", "normales + alfa", "oclusión · envolvente · profundidad", "acento · translucidez · zona"][i],
      onclick: () => { st.raw = i; panelPiezas(); } }, t)));
  const buscar = el("input", { class: "buscar", placeholder: "Buscar pieza…", value: st.filtro });
  buscar.addEventListener("input", () => { st.filtro = buscar.value; mostrarPiezas(); });
  box.replaceChildren(
    el("h3", { class: "cab" }, "Texturas"), conm,
    buscar,
    el("h3", { class: "cab" }, "Categorías"),
    el("div", { class: "lista" }, ...cats.map((c) => el("button", { class: c === st.piezasCat ? "activa" : "",
      onclick: () => { st.piezasCat = c; st.filtro = ""; cerrarDetalle(); panelPiezas(); mostrarPiezas(); } },
      c.replace(/_/g, " "), el("small", {}, String(cat.categorias[c].length))))),
    el("p", { class: "nota" }, "n: normales en espacio de cámara · a: R oclusión, G envolvente, B profundidad · k: R acento, G translucidez, B zona."));
}

function mostrarPiezas() {
  vaciarCeldas();
  const f = st.filtro.toLowerCase();
  const ids = f ? Object.keys(cat.piezas).filter((id) => (id + " " + (cat.piezas[id].alelo || "")).toLowerCase().includes(f))
    : (cat.categorias[st.piezasCat] || []).slice();
  ids.sort();
  rejilla(ids.map((id) => {
    const m = cat.piezas[id];
    return { key: "p:" + id, label: (m.alelo || id) + (m.fantasia ? " ✦" : ""), sub: id, onclick: () => abrirPieza(id) };
  }), { celda: 200, alto: 160 });
}

function abrirPieza(id) {
  const m = cat.piezas[id];
  const info = { ...m };
  if (info.contorno) info.contorno = `(${info.contorno.u?.length || 0} puntos)`;
  abrirDetalle("p:" + id, `${m.alelo || id}  ·  ${id}`, JSON.stringify(info, null, 1));
}

function abrirDetalle(key, titulo, info) {
  st.detalle = { key, scene: sceneFor(key) };
  ondaDePrueba(st.detalle.scene, true);  // prueba de nado (lab.onda)
  st.cam = null;
  st.zoom = 1;
  $("#rejilla").hidden = true;
  $("#detalle-barra").hidden = false;
  $("#detalle-titulo").textContent = titulo;
  $("#detalle-info").textContent = info || "";
  datosVisibles(!!info);
  $("#escenario").classList.remove("vista-rejilla");
}

/** El panel de datos del detalle se ve por defecto si hay sitio; en pantallas estrechas, con el botón «Datos». */
function datosVisibles(hay = !!$("#detalle-info").textContent) {
  const ver = hay && (st.verDatos ?? $("#escenario").clientWidth >= 900);
  $("#detalle-info").hidden = !ver;
  $("#ver-datos").hidden = !hay;
  $("#ver-datos").classList.toggle("on", ver);
}

function cerrarDetalle() {
  st.detalle = null;
  $("#detalle-barra").hidden = true;
  $("#detalle-info").hidden = true;
  if (st.vista !== "criatura") { $("#rejilla").hidden = false; $("#escenario").classList.add("vista-rejilla"); }
}

// ------------------------------------------------------------------ tanque
function tanque() {
  if (!st.tq) st.tq = new Tanque({ gl, cat, aviso, editados: st.editados });
  return st.tq;
}
const cmEditor = () => +(cat.especies.find((e) => e.id === st.G.id)?.cm) || 10;

function panelTanque() {
  const tq = tanque();
  const box = $("#panel-contenido");
  const sel = el("select", { "aria-label": "Tanque" });
  for (const t of tq.tanques()) {
    const n = tq.especiesDe(t).length;   // sus fichas o, en F3 y el Océano, la muestra de la escena
    sel.append(el("option", { value: t }, `${nombreTanque(t)}  (${n})`));
  }
  sel.value = tq.id;
  sel.addEventListener("change", () => abrirTanque(sel.value));
  const fmtEsc = (v) => (v < 0.03 ? "real" : v > 0.97 ? "compr." : Math.round(v * 100) + " %");
  const lista = el("div", { class: "lista tq-lista" });
  const visibles = tq.especies.filter((sp) => sp.visible).length;
  for (const sp of tq.especies) {
    const cb = el("input", { type: "checkbox", checked: sp.visible, disabled: !sp.ok });
    cb.addEventListener("change", () => { sp.visible = cb.checked; tq.repoblar(); if (tq.sel?.sp === sp && !sp.visible) seleccionar(null); panelTanque(); });
    const tipo = sp.kind === "montaje" ? sp.e.plano : sp.kind === "editor" ? "editor" : "pez";
    const fila = el("label", { class: "tq-fila" + (sp.ok ? "" : " apagada") + (tq.sel?.sp === sp ? " activa" : ""),
      title: `${sp.e.cientifico || ""}\n${sp.cm} cm · ${tipo} · ${ZONA_TXT[sp.comp.zona]}${sp.ok ? "" : "\nsin montaje"}${sp.e.nota ? "\n" + sp.e.nota : ""}` },
      cb, el("span", { class: "tq-nom" }, sp.e.nombre || sp.e.id),
      el("small", {}, `${fmtCm(sp.cm)} · ${ZONA_TXT[sp.comp.zona]}`),
      sp.kind === "editor" ? el("button", { class: "tq-quitar", title: "Quitar del tanque", onclick: (ev) => { ev.preventDefault(); tq.quitar(sp.key); seleccionar(null); panelTanque(); } }, "×") : null);
    lista.append(fila);
  }
  const todas = (v) => { for (const sp of tq.especies) if (sp.ok) sp.visible = v; tq.repoblar(); seleccionar(null); panelTanque(); };
  box.replaceChildren(
    el("h3", { class: "cab" }, "Tanque de prueba"),
    el("p", { class: "nota" }, "Las especies de un tanque del juego nadando juntas. " + (tq.esc ? `Escena del tanque: ventana de ${tq.esc.altoM.toLocaleString("es")} m de alto; rueda o flechas para recorrerlo.` : "Fondo provisional: este tanque aún no tiene escena.")),
    campo("Tanque", null, sel),
    campo("Escala", "real ↔ compr.", rango(tq.escala, 0, 1, 0.01, (v) => { tq.escala = v; tq.colocar(); }, fmtEsc)),
    campo("Individuos", `< ${tq.pequena} cm`, rango(tq.n, 1, 5, 1, (v) => { if (v !== tq.n) { tq.n = v; tq.repoblar(); tituloTanque(); } }, (v) => String(Math.round(v)))),
    ...(tq.controlesEscena ? tq.controlesEscena(campo, rango, el) : []),
    el("div", { class: "acciones" },
      el("button", { class: "boton", onclick: () => todas(true) }, "Todas"),
      el("button", { class: "boton", onclick: () => todas(false) }, "Ninguna"),
      el("button", { class: "boton ancho", onclick: anadirEditor, title: "Mete en el tanque una copia de la criatura abierta ahora en la vista Criatura" },
        `Añadir la criatura del editor (${st.G.nombre})`),
      el("button", { class: "boton ancho", onclick: () => { tq.semilla++; tq.inds = []; tq.repoblar(); seleccionar(null); }, title: "Recolocar los individuos al azar" }, "Recolocar")),
    el("h3", { class: "cab" }, `Especies · ${visibles} de ${tq.especies.length}`),
    lista,
    el("p", { class: "nota" }, "Clic en una criatura: su ficha. Doble clic: abrirla en Criatura (peces) o en la Galería (montajes). Arrastrar: mover la luz."));
}
const fmtCm = (cm) => (cm >= 100 ? (cm / 100).toLocaleString("es", { maximumFractionDigits: 1 }) + " m" : cm < 0.1 ? (cm * 10000).toLocaleString("es", { maximumFractionDigits: 0 }) + " µm" : cm < 1 ? (cm * 10).toLocaleString("es", { maximumFractionDigits: 1 }) + " mm" : cm.toLocaleString("es", { maximumFractionDigits: 1 }) + " cm");

function abrirTanque(id) {
  const tq = tanque();
  if (st.vista !== "tanque") setVista("tanque");
  tq.cargar(id);
  seleccionar(null);
  panelTanque();
  tituloTanque();
}
function tituloTanque() {
  const tq = st.tq;
  if (!tq) return;
  $("#tq-titulo").textContent = `${nombreTanque(tq.id)} · ${tq.especies.filter((s) => s.visible).length} especies · ${tq.inds.length} individuos`;
}

function anadirEditor() {
  const tq = tanque();
  const sp = tq.anadirEditor(st.G, cmEditor());
  aviso(`«${sp.e.nombre}» añadida al ${nombreTanque(tq.id)} (${fmtCm(sp.cm)})`, "info");
  if (st.vista === "tanque") { panelTanque(); tituloTanque(); }
}

function seleccionar(d) {
  const tq = st.tq;
  if (tq) tq.sel = d;
  const t = $("#tarjeta");
  if (!d) { t.hidden = true; document.querySelectorAll(".tq-fila.activa").forEach((x) => x.classList.remove("activa")); return; }
  const e = d.sp.e;
  const tipo = d.sp.kind === "montaje" ? `${e.plano} · montaje ${e.montaje}` : d.sp.kind === "editor" ? "criatura del editor" : "pez";
  const es = d.sexo ? tq.fichaDe(d.sp, d.sexo) : e;   // librea por sexo: el individuo es macho o hembra
  t.replaceChildren(
    el("button", { class: "cerrar", title: "Cerrar", onclick: () => seleccionar(null) }, "×"),
    el("strong", {}, e.nombre || e.id, d.sexo ? ` · ${d.sexo === "macho" ? "♂ macho" : "♀ hembra"}` : ""),
    e.cientifico ? el("i", {}, e.cientifico) : null,
    el("div", { class: "datos" }, `${fmtCm(tq.cmDe(d.sp, d.sexo))} de adulto · ${tipo} · ${ZONA_TXT[d.sp.comp.zona]}`),
    d.sexo && es.descripcion ? el("p", {}, es.descripcion) : null,
    e.nota ? el("p", {}, e.nota) : null,
    el("div", { class: "botones" },
      el("button", { class: "boton", onclick: () => abrirDesdeTanque(d.sp, d.sexo) }, d.sp.kind === "montaje" ? "Abrir en la Galería" : "Abrir en Criatura"),
      el("button", { class: "boton", onclick: () => { d.sp.visible = false; tq.repoblar(); seleccionar(null); panelTanque(); tituloTanque(); } }, "Ocultar")));
  t.hidden = false;
  document.querySelectorAll(".tq-fila").forEach((x, i) => x.classList.toggle("activa", tq.especies[i] === d.sp));
}

function abrirDesdeTanque(sp, sexo = null) {
  seleccionar(null);
  if (sp.kind === "montaje") { abrirEspecieMontaje(sp.e, sexo); return; }
  if (sp.kind === "editor") { st.sexos = null; st.G = JSON.parse(JSON.stringify(sp.e._G)); setVista("criatura"); rebuild(true); return; }
  setVista("criatura");
  cargarFichaPez(sp.e, sexo);   // con dos libreas, por el sexo del individuo que se tocó
}

/** Punto del lienzo (px CSS) -> mundo del tanque. */
function puntoTanque(ev) {
  const r = gl.canvas.getBoundingClientRect();
  return [(ev.clientX - r.left) / r.height, (r.bottom - ev.clientY) / r.height];
}

// ------------------------------------------------------------------ cruce
function vistaCruce() {
  cruceV ||= new Cruce({ gl, cat, aviso, el, descargar, abrirMontaje: abrirMontajeLibre,
    abrirG: (G) => { st.sexos = null; st.G = JSON.parse(JSON.stringify(G)); setVista("criatura"); rebuild(true); } });
  return cruceV;
}
/** Abre en la Galería un montaje que no está en el catálogo (una cría de la vista Cruce); no se añade a la lista. */
function abrirMontajeLibre(m, titulo) {
  setVista("galeria");
  const key = "m:" + m.id + "#cruce";
  st.celdas.get(key)?.dispose();
  st.celdas.set(key, buildMontaje(gl, cat, m.cuerpo_de ? { ...m, id: m.cuerpo_de } : m));   // nada como la especie que da el cuerpo
  st.fichaMontaje = null;
  abrirDetalle(key, titulo, JSON.stringify({ ...m, piezas: m.piezas.map((p) => `${p.id}  capa ${p.capa ?? 0}  ${p.rol || ""}${p.voltear ? "  volteada" : ""}${cat.piezas[p.id] ? "" : "  (FALTA)"}`) }, null, 1));
  panelGaleria();
}

// ------------------------------------------------------------------ vistas
function setVista(v) {
  if (!cat) return;   // aún sin catálogo
  if (st.vista === "catalogo" && v !== "catalogo") catV?.ocultar();
  if (st.vista === "cruce" && v !== "cruce") cruceV?.ocultar();
  st.vista = v;
  document.querySelectorAll("#vistas button").forEach((b) => b.classList.toggle("activa", b.dataset.vista === v));
  st.filtro = "";
  st.detalle = null;
  $("#detalle-barra").hidden = true;
  $("#detalle-info").hidden = true;
  st.cam = null;
  st.zoom = 1;
  $("#escenario").classList.toggle("vista-tanque", v === "tanque");
  $("#tarjeta").hidden = true;
  $("#tq-titulo").hidden = v !== "tanque";
  $("#pista").textContent = v === "tanque" ? "clic: ficha · doble clic: abrir · arrastra para mover la luz" : "arrastra para mover la luz · rueda para acercar";
  if (v === "catalogo") {
    vaciarCeldas();
    $("#rejilla").hidden = true;
    catV ||= new Catalogo({ gl, cat, aviso, abrirEnLab: (f, sexo = null) => window.lab.cargarFicha(f, sexo) });
    catV.mostrar($("#escenario"));
  } else if (v === "criatura" || v === "tanque") {
    vaciarCeldas();
    $("#rejilla").hidden = true;
    $("#escenario").classList.remove("vista-rejilla");
    if (v === "criatura") panelCriatura();
    else {
      const tq = tanque();
      if (!tq.id) tq.cargar(cat.especies.find((e) => e.tanque)?.tanque ?? "1");
      tq.sel = null;
      panelTanque();
      tituloTanque();
    }
  } else if (v === "cruce") {   // dos especies y un tanque: progenitores y camada (js/cruce.js)
    vaciarCeldas();
    $("#rejilla").hidden = true;
    $("#escenario").classList.add("vista-rejilla");
    vistaCruce().mostrar($("#panel-contenido"), $("#escenario"));
  } else {
    $("#rejilla").hidden = false;
    $("#escenario").classList.add("vista-rejilla");
    if (v === "galeria") { panelGaleria(); mostrarGaleria(); }
    else { panelPiezas(); mostrarPiezas(); }
  }
}

// ------------------------------------------------------------------ cámara
function fit(bounds, w, h, margin, zoom, ampPad = 0) {
  const bw = Math.max(0.05, bounds[2] - bounds[0]), bh = Math.max(0.05, bounds[3] - bounds[1] + ampPad);
  const scale = Math.min(w / (bw * margin), h / (bh * margin)) * zoom;
  return { cx: (bounds[0] + bounds[2]) / 2, cz: (bounds[1] + bounds[3]) / 2, scale };
}

// ------------------------------------------------------------------ bucle
let last = performance.now();
let lastVersion = -1;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!st.paused) {
    st.phase += dt * TAU * FREQ * st.speed; st.t += dt;
    if (st.vista === "tanque" && st.tq) st.tq.paso(dt * st.speed);
  }
  const t0 = performance.now();
  try { draw(); } catch (e) { console.error(e); aviso("Error al dibujar: " + e.message); }
  // medida de fluidez (lab.fps()): intervalo entre cuadros y coste en JS de simular y dibujar
  const m = st.medida || (st.medida = { n: 0, dt: 0, js: 0 });
  m.n++; m.dt += (now - (m.prev ?? now)) ; m.prev = now; m.js += performance.now() - t0;
  requestAnimationFrame(frame);
}

function draw() {
  gl.t = st.t;  // reloj de los efectos por gen (pulso, vaivén, deriva) para todo lo que se dibuje con gl.drawScene
  if (st.vista === "catalogo" && catV) {   // el Catálogo dibuja sus criaturas y las copia a sus lienzos
    const p = catV.dibujar({ phase: st.phase, t: st.t, light: lightVec() });
    st.pending = p + gl.loading + gl.queue.length;
    $("#cargando").hidden = !st.pending;
    if (st.pending) $("#cargando").textContent = `cargando texturas… (${gl.loading + gl.queue.length})`;
    return;
  }
  const dpr = gl.resize();
  const g = gl.gl;
  const W = gl.canvas.width, H = gl.canvas.height;
  g.enable(g.SCISSOR_TEST);
  const L = lightVec();
  const enTanque = st.vista === "tanque" && st.tq && cat;
  gl.drawBg([0, 0, W, H], st.t, L, 1, enTanque ? st.tq.borde : null);
  if (!cat) return;
  let pending = 0;
  const fr = { phase: st.phase, ampMul: 1, light: L, raw: 0, amb: st.amb };  // amb: luz de prueba (Criatura y Galería)
  if (enTanque) {
    st.tq.setAspect(W / H);
    pending += st.tq.dibujar((s, vp, cam, f, clip) => gl.drawScene(s, vp, cam, f, clip), L, [0, 0, W, H], H);
  }
  const single = enTanque ? null : st.vista === "criatura" ? st.scene : st.detalle?.scene;
  if (single) {
    const isPiece = st.detalle?.key?.startsWith("p:");
    fr.raw = isPiece ? st.raw : 0;
    fr.ampMul = isPiece ? 0 : 1;
    // en el detalle, la ficha de la derecha no debe tapar la criatura
    const VW = st.detalle && !$("#detalle-info").hidden && W > 600 * dpr ? W - 316 * dpr : W;
    const target = fit(single.bounds, VW, H * (st.detalle ? 0.92 : 1), st.vista === "criatura" ? 1.22 : 1.3, st.zoom * escalaSexoActual(), single.wave.amp * 2);
    if (!st.cam) st.cam = { ...target };
    const k = 0.18;
    st.cam.cx += (target.cx - st.cam.cx) * k;
    st.cam.cz += (target.cz - st.cam.cz) * k;
    st.cam.scale += (target.scale - st.cam.scale) * k;
    pending += gl.drawScene(single, [0, 0, Math.round(VW), H], st.cam, fr, [0, 0, W, H]);
  } else if (st.vista === "cruce" && cruceV) {
    pending += cruceV.dibujar(fr, dpr);
  } else if (st.vista === "galeria" || st.vista === "piezas") {
    const cr = gl.canvas.getBoundingClientRect();
    const grid = $("#rejilla");
    const gr = grid.getBoundingClientRect();
    fr.raw = st.vista === "piezas" ? st.raw : 0;
    fr.ampMul = st.vista === "piezas" ? 0 : 1;
    for (const c of grid.children) {
      const r = c.getBoundingClientRect();
      if (r.bottom < gr.top || r.top > gr.bottom) continue;
      const s = sceneFor(c.dataset.key);
      const x = (r.left - cr.left) * dpr, y = (cr.bottom - r.bottom) * dpr, w = r.width * dpr, h = (r.height - 18) * dpr;
      const y2 = y + 18 * dpr;
      // recorte: solo la parte visible de la celda dentro de la rejilla
      const top = Math.min(cr.bottom - Math.max(r.top, gr.top), cr.bottom - cr.top) * dpr;
      const bot = Math.max(cr.bottom - Math.min(r.bottom, gr.bottom), 0) * dpr;
      if (top - bot < 2) continue;
      const cam = fit(s.bounds, w, h, 1.15, 1, s.wave.amp * 2);
      const vp = [Math.round(x), Math.round(y2), Math.round(w), Math.round(h)];
      pending += gl.drawScene(s, vp, cam, fr, [vp[0], Math.round(bot), vp[2], Math.round(top - bot)]);
    }
  }
  const cargando = $("#cargando");
  const busy = pending > 0 || gl.loading > 0;
  cargando.hidden = !busy;
  if (busy) cargando.textContent = `cargando texturas… (${gl.loading + gl.queue.length})`;
  st.pending = pending + gl.loading + gl.queue.length;
  const li = $("#luz i");
  li.style.left = (50 + L[0] * 42) + "%";
  li.style.top = (50 - L[1] * 42) + "%";
}

// ------------------------------------------------------------------ entrada
function bindInput() {
  const cv = $("#lienzo");
  let drag = null;
  cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, l: st.light.slice(), moved: false }; cv.setPointerCapture(e.pointerId); cv.classList.add("arrastrando"); });
  cv.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4 && !drag.moved) return;
    drag.moved = true;
    const k = 1 / 260;
    st.light = [drag.l[0] + (e.clientX - drag.x) * k, drag.l[1] - (e.clientY - drag.y) * k];
    const r = Math.hypot(...st.light);
    if (r > 0.97) st.light = st.light.map((v) => (v * 0.97) / r);
  });
  const up = () => { drag = null; cv.classList.remove("arrastrando"); };
  cv.addEventListener("pointerup", (e) => {
    // en el tanque, un clic sin arrastrar selecciona la criatura que hay debajo
    if (drag && !drag.moved && st.vista === "tanque" && st.tq) seleccionar(st.tq.tocar(...puntoTanque(e)));
    up();
  });
  cv.addEventListener("pointercancel", up);
  cv.addEventListener("dblclick", (e) => {
    if (st.vista !== "tanque" || !st.tq) return;
    const d = st.tq.tocar(...puntoTanque(e));
    if (d) abrirDesdeTanque(d.sp, d.sexo);
  });
  $("#escenario").addEventListener("wheel", (e) => {
    if (st.vista === "tanque" || (st.vista !== "criatura" && !st.detalle)) return; // en la rejilla la rueda desplaza
    e.preventDefault();
    st.zoom = Math.min(5, Math.max(0.35, st.zoom * Math.exp(-e.deltaY * 0.0015)));
  }, { passive: false });
  // la rejilla deja pasar el arrastre de luz cuando no se pulsa una celda
  const vel = $("#velocidad"), velv = $("#velocidad-v");
  vel.addEventListener("input", () => { st.speed = +vel.value; velv.textContent = (+vel.value).toFixed(1) + "×"; });
  $("#pausa").addEventListener("click", togglePausa);
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && !/INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement?.tagName || "")) { e.preventDefault(); togglePausa(); }
    if (e.key === "Escape" && st.detalle) cerrarDetalle();
    if (e.key === "Escape" && st.vista === "tanque") seleccionar(null);
  });
  document.querySelectorAll("#vistas button").forEach((b) => b.addEventListener("click", () => setVista(b.dataset.vista)));
  $("#volver").addEventListener("click", () => { cerrarDetalle(); if (st.vista === "galeria") panelGaleria(); });
  $("#plegar").addEventListener("click", () => $("#panel").classList.toggle("plegado"));
  $("#ver-datos").addEventListener("click", () => { st.verDatos = $("#detalle-info").hidden; datosVisibles(); });
}
function togglePausa() {
  st.paused = !st.paused;
  $("#pausa").textContent = st.paused ? "Seguir" : "Pausa";
  $("#pausa").classList.toggle("on", st.paused);
}

// ------------------------------------------------------------------ arranque
async function main() {
  try {
    gl = new GL($("#lienzo"), (m) => aviso(m));
  } catch (e) {
    $("#escenario").append(el("p", { class: "fallo" }, "No se pudo iniciar WebGL2: " + e.message));
    console.error(e);
    return;
  }
  bindInput();
  requestAnimationFrame(frame);
  try {
    const r = await fetch("../out/catalogo.json", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status + " " + r.statusText);
    cat = await r.json();
    cat.piezas ||= {}; cat.cubiertas ||= {}; cat.montajes ||= {}; cat.especies ||= []; cat.categorias ||= {};
  } catch (e) {
    aviso("No se pudo leer ../out/catalogo.json (" + e.message + "). ¿Está el servidor arrancado en la carpeta padre de lab?");
    $("#panel-contenido").append(el("p", { class: "nota" }, "Sin catálogo. Abre el Laboratorio con abrir.command."));
    return;
  }
  buildListas();
  const i = cat.especies.findIndex((e) => cat.piezas[e.cuerpo]);
  if (i >= 0) cargarEspecie(i);
  else { panelCriatura(); rebuild(true); }
  const n = Object.keys(cat.piezas).length;
  aviso(`Catálogo: ${n} piezas, ${Object.keys(cat.montajes).length} montajes, ${cat.especies.length} especies`, "info");
}

// API para pruebas y para la consola
window.lab = {
  setTime(t) { st.paused = true; $("#pausa").textContent = "Seguir"; $("#pausa").classList.add("on"); st.phase = t * TAU * FREQ; st.t = t; },
  setView: setVista,
  especie(x) {
    const i = typeof x === "number" ? x : cat.especies.findIndex((e) => e.id === x);
    const e = cat.especies[i];
    if (!e) return;
    if (e.cuerpo && !e.montaje) { if (st.vista !== "criatura") setVista("criatura"); cargarEspecie(i); } else abrirEspecieMontaje(e);
  },
  aleatorio,
  abrirMontaje, abrirPieza, cerrarDetalle,
  genes: () => st.G,
  set(k, v) { st.G[k] = v; panelCriatura(); rebuild(); },
  ficha: () => (st.sexos ? GN.toFichaSexos(cat, st.sexos.ficha, { ...st.sexos.G, [st.sexos.sexo]: st.G }) : GN.toFicha(cat, st.G)),
  /** Carga una ficha (objeto, formato kit/especies): pez en Criatura, montaje en la Galería. */
  cargarFicha(f, sexo = null) {
    if (f.cuerpo && !f.montaje) { if (st.vista !== "criatura") setVista("criatura"); cargarFichaPez(f, sexo); }
    else if (f.montaje_generado && !f.montaje) abrirMontajeLibre(f.montaje_generado, f.nombre || f.id);   // cría con forma propia (Cruce, Catálogo)
    else abrirEspecieMontaje(f, sexo);
  },
  /** Librea por sexo (gen 93): lab.sexo("hembra") cambia el sexo de la criatura abierta (Criatura o Galería); sin argumento, el actual. */
  sexo(s) {
    if (s && st.vista === "criatura") ponerSexo(s);
    else if (s && st.fichaMontaje?.e0) abrirEspecieMontaje(st.fichaMontaje.e0, s);
    return st.vista === "criatura" ? st.sexos?.sexo ?? null : st.fichaMontaje?.sexo ?? null;
  },
  pendientes: () => st.pending ?? 1,
  /** Luz de prueba de los efectos por gen: lab.amb({actinica: 1, lente: 1, luz: 0.12}); sin argumento, la actual. */
  amb(o) { if (o) { Object.assign(st.amb, o); if (st.vista === "criatura") panelCriatura(); } return { ...st.amb }; },
  /** Bioluminiscencia (gen 51) de la criatura abierta: {alelo, color, luces} o null (lo que usarán los halos del Tanque). */
  bio: () => (st.vista === "criatura" ? st.scene : st.detalle?.scene)?.bio || null,
  raw(i) { st.raw = i; if (st.vista === "piezas") panelPiezas(); },
  categoria(c) { st.piezasCat = c; panelPiezas(); mostrarPiezas(); },
  luz(x, y) { st.light = [x, y]; },
  zoom(z) { st.zoom = z; },
  get listo() { return !!cat; },
  get cat() { return cat; },
  rebuild: () => rebuild(),
  /** Prueba de nado: lab.onda({eje: "auto"|"lateral"|"vertical", tipo: "auto"|"anguila"|"comun"|"carangiforme"|"atun"|"rigido",
   *  ajuste: {gan, fv, persp, aleta, luz}}); sin argumento, la onda de la criatura o el montaje abiertos. */
  onda(o) {
    if (o) {
      if (o.ajuste) Object.assign(AJUSTE, o.ajuste);
      if (o.eje) ondaPrueba.eje = o.eje;
      if (o.tipo) ondaPrueba.tipo = o.tipo;
      ondaDePrueba(st.scene); ondaDePrueba(st.detalle?.scene, true);
      if (st.vista === "criatura") panelCriatura();
    }
    const s = st.vista === "criatura" ? st.scene : st.detalle?.scene;
    return s ? { prueba: { ...ondaPrueba }, onda: s.onda ? { ...s.onda } : null, modo: s.onda?.nado?.modo || s.nado?.modo || null, mov: s.mov ? { ...s.mov } : null } : null;
  },
  // vista Cruce: lab.cruce({a, b, tanque, semilla, pose}) → Promise del estado; lab.otraCamada(); lab.cruceEstado()
  cruce(o = {}) { if (st.vista !== "cruce") setVista("cruce"); return vistaCruce().poner(o); },
  cruceEstado: () => cruceV?.estado() || null,
  otraCamada: () => vistaCruce().otraCamada().then(() => cruceV.estado()),
  // vista Tanque
  tanque(id) { abrirTanque(String(id)); return st.tq.especies.map((s) => s.key); },
  tanques: () => tanque().tanques(),
  tanqueEstado: () => st.tq && { id: st.tq.id, escala: st.tq.escala, n: st.tq.n,
    especies: st.tq.especies.map((s) => ({ id: s.key, nombre: s.e.nombre, cm: s.cm, zona: s.comp.zona, visible: s.visible, ok: s.ok })),
    individuos: st.tq.inds.map((d) => ({ id: d.sp.key, ...(d.sexo ? { sexo: d.sexo } : {}), x: +d.x.toFixed(3), y: +d.y.toFixed(3), z: +d.z.toFixed(2), largo: +d.L.toFixed(3), mira: Math.cos(d.th) >= 0 ? "dcha" : "izda" })) },
  mostrar(id, v = true) { const sp = st.tq.especies.find((s) => s.key === id); if (sp) { sp.visible = v; st.tq.repoblar(); panelTanque(); tituloTanque(); } },
  escala(t) { st.tq.escala = t; st.tq.colocar(); panelTanque(); },
  individuos(n) { st.tq.n = n; st.tq.repoblar(); panelTanque(); tituloTanque(); },
  /** Simula s segundos del tanque de golpe (para pruebas; sirve también con la pausa puesta). */
  avanzar(s, paso = 1 / 30) { for (let t = 0; t < s; t += paso) st.tq.paso(paso); },
  /** Selecciona (como un clic) el primer individuo de una especie; devuelve su posición en px CSS del lienzo. */
  tocar(id) {
    const d = st.tq.inds.find((x) => x.sp.key === id);
    seleccionar(d || null);
    if (!d) return null;
    const r = gl.canvas.getBoundingClientRect();
    return { x: r.left + d.x * r.height, y: r.bottom - d.y * r.height };
  },
  /** Coloca el primer individuo de una especie mirando a un lado (1 derecha, -1 izquierda), en x, y (mundo) si se dan. */
  mirar(id, dir, x, y, z) {
    const d = st.tq.inds.find((q) => q.sp.key === id);
    if (!d) return;
    if (z != null) { d.z = z; st.tq.colocar(); }
    d.dir = dir; d.th = dir > 0 ? 0 : Math.PI; d.pitch = 0;
    if (x != null) d.x = x;
    if (y != null) { d.y = d.yB = d.yT = y; d.bobA = 0; }
  },
  anadirEditor,
  abrirDesdeTanque(id) { const sp = st.tq.especies.find((s) => s.key === id); if (sp) abrirDesdeTanque(sp); },
  fps() { const m = st.medida; st.medida = null; return m && m.n ? { fps: +(1000 / (m.dt / m.n)).toFixed(1), jsMs: +(m.js / m.n).toFixed(2), cuadros: m.n } : null; },
  // colores de especies con montaje (Galería)
  colorEspecie(k, v) {
    const fm = st.fichaMontaje;
    if (!fm) return;
    if (!st.editados.has(edId(fm.e))) st.editados.set(edId(fm.e), {});
    st.editados.get(edId(fm.e))[k] = v;
    recolorear();
    panelGaleria();
  },
  fichaEspecie: () => st.fichaMontaje && fichaGuardar(st.fichaMontaje),
  // vista Catálogo
  catalogo: () => catV,
};

main();

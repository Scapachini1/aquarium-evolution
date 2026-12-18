// Acuario · arranque, bucle y lo que flota sobre el agua (rótulo, reloj, avisos).
// El dibujo es el del Laboratorio (lab/js), la vida es la del núcleo de simulación (app/sim).
import { GL } from "../../../lab/js/gl.js";
import { kitDe } from "../../../lab/js/planos.js";
import { TanqueVivo } from "./tanque_vivo.js";
import * as P from "./partida.js";
import J, { aviso, avisoUnaVez, contar, pasoSucesos } from "./estado.js";
import { $, el, relojDe, nombreTanque, HORA } from "./ui.js";
import { Retratos } from "./retratos.js";
import { abrirFicha, seFue, fichaAbierta } from "./ficha.js";
import { elegirPareja, eligiendoPareja, cruzar, abrirPuesta, pintarAvisoPuesta } from "./cria.js";
import "./catalogo.js";
import "./diario.js";
import { vistaOceano, panelOceano, olvidarElegida, nadando } from "./oceano.js";
import { luzDelDia } from "./dia.js";
import { sonido } from "./sonido.js";
import { abrirHoja, cerrarHoja, hojaAbierta, repintarHoja, cerrarPanel, ensenarAusencia, dialogoAbierto, cerrarDialogo, partidaCambiada } from "./paneles.js";

const { S, E } = P;

// «?mini»: el tanque sin interfaz, pequeño y de bajo consumo (base del widget; ver WIDGET.md). No guarda nunca.
const PARAMS = new URLSearchParams(location.search);
const MINI = PARAMS.has("mini");
const MINI_DATOS = MINI && /datos/.test(PARAMS.get("mini") || "");
if (MINI) document.body.classList.add("mini");

/** Texto corto para el pie de pantalla a partir de un suceso del núcleo (solo los del tanque que se mira). */
function fraseDe(s) {
  if (s.tanque && s.tanque !== E.tanque) return null;
  if (s.tipo === "cruce" || s.tipo === "puesta decidida" || s.tipo === "migración" || s.tipo === "especie nueva" || s.tipo === "legendario" || s.tipo === "cambio de sexo") return s.texto;
  return null;   // variantes y pruebas: muchas por puesta; se ven en el diario y en el catálogo
}

// ------------------------------------------------------------------ tanque abierto
function abrirTanque(id) {
  id = String(id);
  if (!E.p.tanques[id]) return false;
  if (J.lugar === "oceano") { cerrarPanel(); olvidarElegida(); }
  J.lugar = "tanque";
  document.body.classList.remove("en-oceano");
  E.tanque = id;
  E.sucia = true;
  J.tq.semilla = (E.p.semilla % 9973) + 1;
  J.tq.abrir(id);
  J.vista = S.vistaTanque(E.p, id);
  J.sincronizar = true;
  pintarRotulo();
  return true;
}

/** El océano como lugar: su escena con las últimas llegadas nadando y, al lado, la lista. */
function irAOceano() {
  if (J.lugar === "oceano") { panelOceano(null); return; }
  cerrarHoja(); cerrarPanel();
  J.lugar = "oceano";
  document.body.classList.add("en-oceano");
  J.tq.semilla = (E.p.semilla % 9973) + 7;
  const N = nadando();
  J.tq.abrir("OC", N.length ? N.map((x) => x.d.cm) : [12]);
  J.vistaOc = null;
  J.sincronizar = true;
  pintarRotulo();
  panelOceano(null);
}
function irATanque() { if (J.lugar !== "tanque") abrirTanque(E.tanque); }

function pintarRotulo() {
  const V = J.vista;
  $("#volver-tanque").hidden = J.lugar !== "oceano";
  if (J.lugar === "oceano") {
    const O = E.p.oceano, n = J.vistaOc?.individuos.length ?? 0;
    $("#rotulo-nombre").textContent = "Océano";
    $("#rotulo-sub").textContent = `${O.total.toLocaleString("es")} ${O.total === 1 ? "llegada" : "llegadas"}` + (n ? ` · nadan aquí las ${n === 1 ? "última" : n + " últimas"}` : " · en calma");
    $("#volver-tanque").textContent = `← ${nombreTanque(E.tanque)}`;
    $("#aviso-puesta").hidden = true;
    return;
  }
  $("#rotulo-nombre").textContent = V ? V.nombre : nombreTanque(E.tanque);
  if (!V) return;
  const crias = V.criasPendientes;
  $("#rotulo-sub").textContent = `${nombreTanque(V.id)} · ${V.residentes} de ${V.capacidad}` + (crias ? ` · ${crias} ${crias === 1 ? "cría" : "crías"}` : "") +
    (J.tq.sinDibujo.size ? ` · ${J.tq.sinDibujo.size} que aún no se ${J.tq.sinDibujo.size === 1 ? "sabe" : "saben"} dibujar` : "");
  pintarAvisoPuesta();
  pintarAvisos();
}

/** Lo que se puede hacer ahora, a la vista: llave para otro tanque (junto al rótulo) y novedades en el botón Diario. */
function pintarAvisos() {
  const pr = P.progresion(), ll = $("#aviso-llave");
  const hay = !pr.libre && pr.llaves > 0 && J.lugar === "tanque";
  ll.hidden = !hay;
  if (hay) { ll.textContent = pr.llaves === 1 ? "1 llave" : `${pr.llaves} llaves`; ll.title = (pr.llaves === 1 ? "Tienes una llave: puedes abrir otro tanque" : `Tienes ${pr.llaves} llaves: puedes abrir otros tantos tanques`) + " (T)"; }
  const n = P.novedades(), marca = $("#novedad-diario"), abierto = hojaAbierta()?.nombre === "diario";
  marca.hidden = !n.total || abierto;
  marca.textContent = n.total > 99 ? "99+" : String(n.total);
  marca.classList.toggle("grande", n.grandes > 0);
  marca.parentElement.title = "Diario: lo que ha pasado (D)" + (n.total ? ` · ${n.total === 1 ? "1 novedad" : n.total + " novedades"} desde la última vez` + (n.grandes ? ", y no de las de todos los días" : "") : "");
}

/** Un toque en el tanque: una criatura abre su ficha (o es la pareja que se estaba eligiendo); un huevo, su puesta. */
function tocar(cosa) {
  if (J.lugar === "oceano") { panelOceano(cosa?.id || null); return; }
  if (cosa?.id) {
    const a = eligiendoPareja();
    if (a && a !== cosa.id) { cruzar(a, cosa.id); return; }
    abrirFicha(cosa.id);
  } else if (cosa?.huevo) {
    const pu = E.p.individuos[cosa.huevo]?.puesta;
    if (pu) abrirPuesta(pu);
  } else if (J.panel) cerrarPanel();
}

function pintarReloj() {
  const r = relojDe(E.p.reloj.t), v = P.velocidad();
  pintarDia(r.frac);
  $("#reloj-texto").textContent = r.texto + (v === 0 ? " · en pausa" : "");
  $("#reloj-arco").style.strokeDasharray = `${(r.frac * 100).toFixed(1)} 100`;
  $("#reloj").classList.toggle("pausa", v === 0);
  for (const b of $("#velocidades").children) b.classList.toggle("activa", +b.dataset.v === v);
  // el muelle se arrima al reloj, que cambia de ancho («en pausa», días de tres cifras)
  const w = $("#tiempo").offsetWidth;
  if (w && w !== anchoTiempo) { anchoTiempo = w; document.documentElement.style.setProperty("--tiempo", w + "px"); }
}
let anchoTiempo = 0;

/** Día y noche suaves, ligados al reloj de juego: un velo de color sobre el agua y el sol que cruza de lado a lado. */
let diaPintado = -1;
function pintarDia(frac) {
  const activo = !!E.ajustes.diaNoche;
  const L = luzDelDia(activo ? frac : 0.5);
  if (Math.abs(frac - diaPintado) > 0.002 || !activo) {
    diaPintado = frac;
    const v = $("#velo-dia");
    v.style.backgroundColor = L.velo;
    v.style.opacity = activo ? String(L.opacidad) : "0";
    J.luz = L.luz;
    $("#reloj").dataset.momento = activo ? L.momento : "";
    $("#reloj").title = "Reloj del acuario" + (activo ? " · " + L.nombre : "");
    sonido.noche(activo && L.noche);
  }
  // el océano tiene escena de noche
  if (J.lugar === "oceano" && J.tq?.esc) { const quiere = activo && L.noche ? "noche" : null; if ((J.tq.varEsc || null) !== quiere && J.tq.esc.def0?.variantes?.noche) J.tq.variante(quiere); }
}

function montarTiempo() {
  const c = $("#velocidades");
  c.append(el("button", { class: "pausa", "data-v": 0, title: "Pausa: el tiempo se detiene; los peces siguen nadando (barra espaciadora)", onclick: (e) => { ponVelocidad(0); e.currentTarget.blur(); } }, "Pausa"));
  for (const v of P.VELOCIDADES) c.append(el("button", { "data-v": v, title: v === 1 ? "Tiempo real" : v < 1 ? `Cámara lenta: el tiempo y el nado van a ${String(v).replace(".", ",")} de su ritmo` : `El tiempo corre ${v} veces más deprisa y los animales nadan más rápido`, onclick: (e) => { ponVelocidad(v); e.currentTarget.blur(); } }, ({ 0.25: "¼", 0.5: "½", 0.75: "¾" }[v] || v) + "×"));
}
function ponVelocidad(v) { P.ponerVelocidad(v); pintarReloj(); }
/** Sonido ambiente (desactivado por defecto): lo cambia la hoja «Partida» o la tecla M. */
function alternarSonido(si = !E.ajustes.sonido) {
  P.ponerAjuste("sonido", !!si);
  const ok = sonido.activar(!!si);
  if (si && !ok) aviso("Este navegador no puede sintetizar el sonido.", "mal");
  else contar(si ? "Sonido ambiente: activado." : "Sonido ambiente: en silencio.");
  if (hojaAbierta()?.nombre === "partida") repintarHoja();
  return ok;
}

// ------------------------------------------------------------------ bucle
function luzVec() {
  const [x, y] = J.luz;
  return [x, y, Math.sqrt(Math.max(0.0009, 1 - x * x - y * y))];
}

function procesar(sucesos) {
  if (!sucesos.length) return;
  for (const s of sucesos) contar(fraseDe(s));
  J.sincronizar = true;
  for (const f of J.oyentes) f(sucesos);
}

let ultimo = performance.now(), ultimoGuardado = performance.now(), saltados = 0;
const AHORRO = PARAMS.has("ahorro");
// «?mini»: 30 cuadros por segundo como mucho, y nada mientras no se ve (ventana oculta o lienzo fuera de la vista)
const MINI_MS = 1000 / 30;
let miniVisible = true, miniEspera = null;
function cuadro(ahora) {
  if (MINI) {
    if (document.hidden || !miniVisible) { miniEspera = setTimeout(() => requestAnimationFrame(cuadro), 500); return; }
    if (ahora - ultimo < MINI_MS - 3) { requestAnimationFrame(cuadro); return; }
  }
  const real = ahora - ultimo;
  ultimo = ahora;
  const t0 = performance.now();
  try {
    // el tiempo del juego: con la ventana a la vista corre a la velocidad elegida; si el cuadro llega tarde (ventana
    // oculta, equipo dormido), lo ocurrido se calcula de una vez, como al abrir la app
    if (real > 4000) { const a = MINI ? miniAlDia() : P.ponerAlDia(); procesar(a.sucesos); if (!MINI && a.real > 10 * 60000) ensenarAusencia(a); }
    else procesar(P.avanzar(real));
    J.desdeSync += real;
    if (J.sincronizar || J.desdeSync > (MINI ? 1000 : P.velocidad() > 8 ? 100 : 300)) {
      J.vista = S.vistaTanque(E.p, E.tanque);
      if (J.lugar === "oceano") {
        // en el océano solo cambia algo cuando llega alguien
        const n = E.p.oceano.total;
        if (!J.vistaOc || J.vistaOc.total !== n) { J.vistaOc = vistaOceano(); J.vistaOc.total = n; J.tq.sincronizar(J.vistaOc); }
      } else J.tq.sincronizar(J.vista);
      J.sincronizar = false; J.desdeSync = 0;
      if (MINI) pintarMini(); else { pintarRotulo(); pintarReloj(); }
    }
    const dt = Math.min(0.1, real / 1000);
    // el nado y el agua siguen a la velocidad del tiempo (P.ritmoNado); en pasos cortos para que no se desboque
    const dtN = dt * P.ritmoNado();
    J.t += dtN;
    for (let q = Math.max(1, Math.ceil(dtN / 0.05)), i = 0; i < q; i++) J.tq.cuadro(dtN / q);
    const lg = performance.now() - t0;
    J.medida.logica += lg; if (lg > (J.medida.peorLogica || 0)) J.medida.peorLogica = lg;
    // ?ahorro: en una máquina sin GPU cada cuadro tarda tanto que las texturas no llegan a cargarse; mientras
    // haya cargas en marcha solo se dibuja uno de cada ocho cuadros
    if (!(AHORRO && J.gl.loading + J.gl.queue.length > 0 && ++saltados % 8)) dibujar();
    pasoSucesos(ahora);
    for (const f of J.cadaCuadro) f(dt, ahora);
  } catch (e) {
    console.error(e);
    avisoUnaVez("Error en el cuadro: " + e.message);
  }
  const m = J.medida, js = performance.now() - t0;
  m.n++; m.dt += real; m.js += js; if (js > m.peor) m.peor = js;
  if (!MINI && ahora - ultimoGuardado > 20000) { ultimoGuardado = ahora; P.guardar(); }
  requestAnimationFrame(cuadro);
}

// ------------------------------------------------------------------ «?mini»
/**
 * El modo mini no escribe nunca la partida: la lee, la pone al día en memoria y la deja correr. Al volver a verse
 * (o cada minuto) la vuelve a leer, por si la app grande ha cambiado algo; como la simulación es determinista, lo
 * que enseña es lo mismo que calculará la app al abrirse.
 */
let miniLeida = 0;
function miniAlDia() {
  if (performance.now() - miniLeida > 60000) { miniLeida = performance.now(); P.releer().then((ok) => { if (ok) { if (!E.p.tanques[E.tanque]) E.tanque = Object.keys(E.p.tanques)[0]; J.tq.abrir(E.tanque); J.sincronizar = true; } }); }
  return P.ponerAlDia();
}
function pintarMini() {
  const frac = relojDe(E.p.reloj.t).frac;
  pintarDia(frac);
  const pie = $("#mini-pie");
  pie.hidden = !MINI_DATOS;
  if (!MINI_DATOS || !J.vista) return;
  const V = J.vista, r = relojDe(E.p.reloj.t), n = P.novedades();
  const dato = V.puestas.length ? `${V.puestas.length === 1 ? "1 puesta espera" : V.puestas.length + " puestas esperan"}` : n.grandes ? "hay una novedad grande" : n.formas ? `${n.formas === 1 ? "1 forma nueva" : n.formas + " formas nuevas"}` : `${V.residentes} de ${V.capacidad}`;
  pie.replaceChildren(el("b", {}, V.nombre), el("span", {}, `${r.texto} · ${dato}`));
}

function dibujar() {
  const { gl, tq } = J;
  gl.t = J.t;
  gl.resize();
  const g = gl.gl, W = gl.canvas.width, H = gl.canvas.height;
  g.enable(g.SCISSOR_TEST);
  g.viewport(0, 0, W, H); g.scissor(0, 0, W, H);
  g.clearColor(0.027, 0.075, 0.094, 1); g.clear(g.COLOR_BUFFER_BIT);
  tq.setAspect(W / H);
  J.pendientes = tq.dibujar((s, vp, cam, f, clip) => gl.drawScene(s, vp, cam, f, clip), luzVec(), [0, 0, W, H], H) + gl.loading + gl.queue.length;
}

// ------------------------------------------------------------------ entrada
function puntoTanque(e) {
  const r = J.gl.canvas.getBoundingClientRect();
  return [((e.clientX - r.left) / r.height), 1 - (e.clientY - r.top) / r.height];
}

let reposo = null;
function despertar() {
  document.body.classList.remove("reposo");
  clearTimeout(reposo);
  reposo = setTimeout(() => { if (!J.panel && !document.body.classList.contains("con-hoja")) document.body.classList.add("reposo"); }, 9000);
}

function entrada() {
  const cv = $("#lienzo");
  let abajo = null;
  cv.addEventListener("pointerdown", (e) => { abajo = { x: e.clientX, y: e.clientY }; });
  cv.addEventListener("pointerup", (e) => {
    if (!abajo || Math.hypot(e.clientX - abajo.x, e.clientY - abajo.y) > 6) { abajo = null; return; }
    abajo = null;
    J.alTocar?.(J.tq.bajo(...puntoTanque(e)));
  });
  cv.addEventListener("pointermove", (e) => {
    despertar();
    if (e.buttons) return;
    cv.classList.toggle("sobre", !!J.tq?.bajo(...puntoTanque(e)));
  });
  window.addEventListener("pointermove", despertar, { passive: true });
  window.addEventListener("pointerdown", despertar, { passive: true, capture: true });
  window.addEventListener("keydown", (e) => {
    despertar();
    if (e.target.closest?.("input, select, textarea")) return;
    if (e.code === "Space" && !e.target.closest?.("button")) { e.preventDefault(); P.pausar(); pintarReloj(); }
    if (e.key === "Escape") { if (dialogoAbierto()) cerrarDialogo(); else if (hojaAbierta()) cerrarHoja(); else if (J.panel) cerrarPanel(); }
    // atajos: una letra abre (o cierra) cada pantalla; del 1 al 7, la velocidad; M, el sonido
    if (e.metaKey || e.ctrlKey || e.altKey || dialogoAbierto()) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : "";
    const hoja = { c: "catalogo", d: "diario", p: "partida", t: "tanques" }[k];
    if (hoja) { if (hojaAbierta()?.nombre === hoja) cerrarHoja(); else abrirHoja(hoja); }
    else if (k === "o") { if (J.lugar === "oceano") irATanque(); else irAOceano(); }
    else if (k >= "1" && k <= "9" && P.VELOCIDADES[+k - 1]) ponVelocidad(P.VELOCIDADES[+k - 1]);
    else if (k === "m") alternarSonido();
  });
  for (const b of $("#muelle").querySelectorAll("button")) b.addEventListener("click", () => (b.dataset.abre === "oceano" ? irAOceano() : b.dataset.abre === "laboratorio" ? (matchMedia("(pointer: coarse)").matches ? (P.guardar(true), location.assign(new URL("../../lab/index.html", location.href))) : window.open(new URL("../../lab/index.html", location.href), "laboratorio")) : abrirHoja(b.dataset.abre)));
  $("#rotulo-tanque").addEventListener("click", () => abrirHoja("tanques"));
  $("#aviso-llave").addEventListener("click", () => abrirHoja("tanques"));
  $("#volver-tanque").addEventListener("click", irATanque);
  // guardar al esconder o cerrar la ventana
  document.addEventListener("visibilitychange", () => { if (document.hidden) P.guardar(true); sonido.ocultar(document.hidden); });
  // lo que mande el Laboratorio («Llevar a mi acuario») entra al volver a esta ventana, o en el momento si está a la vista
  import("./genoma.js").then((G) => { const mira = () => { if (!document.hidden) G.recogerDelLaboratorio(); }; window.addEventListener("storage", (e) => { if (e.key === "acuario-llegada") mira(); }); document.addEventListener("visibilitychange", mira); window.addEventListener("focus", mira); mira(); });
  window.addEventListener("pagehide", () => { P.guardar(true); });
  // Electron: al cerrar la ventana, la envoltura espera a que la partida esté escrita en su archivo
  window.acuarioDisco?.alCerrar?.(async () => { await P.guardar(true); });
}

// ------------------------------------------------------------------ arranque
async function arrancar() {
  try {
    J.gl = new GL($("#lienzo"), avisoUnaVez);
    // Resolución de dibujo adaptable: el coste por cuadro es casi todo de píxeles pintados (medido en un M1: 17 cuadros
    // por segundo a 2880 px de ancho, 45 a 1440). El lienzo se pinta a `J.escala` píxeles por punto de pantalla y esa
    // escala baja sola si el cuadro tarda y vuelve a subir cuando sobra tiempo. Con ?nitido se queda en la máxima.
    {
      const c = J.gl.canvas, tope = Math.min(window.devicePixelRatio || 1, 2), fijo = new URLSearchParams(location.search).has("nitido");
      J.escala = fijo ? tope : Math.min(tope, 1.25);
      J.gl.resize = () => { const w = Math.max(1, Math.round(c.clientWidth * J.escala)), h = Math.max(1, Math.round(c.clientHeight * J.escala)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return J.escala; };
      let n = 0, t0 = performance.now(), holgura = 0, techo = tope, hasta = 0;
      J.cadaCuadro.add((dt, ahora) => {
        if (fijo || document.hidden) { n = 0; t0 = ahora; return; }
        if (++n < 45) return;
        const ms = (ahora - t0) / n; n = 0; t0 = ahora;
        if (ms > 19.5 && J.escala > 0.7) { if (ms <= 28) { techo = J.escala * 0.97; hasta = ahora + 120000; } J.escala = Math.max(0.7, J.escala * (ms > 28 ? 0.8 : 0.92)); holgura = 0; }
        else if (ms < 17.4 && J.escala < (ahora < hasta ? techo : tope) && ++holgura >= 6) { J.escala = Math.min(ahora < hasta ? techo : tope, J.escala * 1.06); holgura = 3; }
      });
    }
  } catch (e) {
    document.body.append(el("p", { class: "fallo" }, "No se pudo iniciar el dibujo (WebGL2): " + e.message));
    return;
  }
  try {
    const r = await fetch("../out/catalogo.json");
    if (!r.ok) throw new Error(r.status + " " + r.statusText);
    const cat = await r.json();
    cat.piezas ||= {}; cat.cubiertas ||= {}; cat.montajes ||= {}; cat.especies ||= []; cat.categorias ||= {}; cat.tanques ||= {};
    J.cat = cat;
  } catch (e) {
    document.body.append(el("p", { class: "fallo" }, "No se encuentran los datos del acuario (out/catalogo.json): " + e.message + ". La app se sirve desde la carpeta que contiene lab/, out/ y app/."));
    return;
  }
  // familias de forma (out/planos): con ellas las 500 especies tienen genoma y lo que no es pez se puede montar
  let planos = null;
  try {
    const K = kitDe(J.cat);
    await K.base();
    const fams = Object.keys(K.indice.familias);
    await K.preparar(...fams);
    planos = Object.fromEntries(fams.map((f) => [f, K.plano(f)]));
    J.K = K;
  } catch (e) {
    console.error(e);
    aviso("Faltan los datos de forma (out/planos): de momento solo habrá peces. " + e.message, "mal");
  }
  P.preparar(J.cat, planos);
  const ini = await P.iniciar({ soloLeer: MINI });
  J.inicio = ini;
  if (MINI && PARAMS.get("tanque") && E.p.tanques[PARAMS.get("tanque")]) E.tanque = PARAMS.get("tanque");
  J.tq = new TanqueVivo({
    gl: J.gl, cat: J.cat, K: J.K, aviso: avisoUnaVez,
    padresDe: (id) => E.p.individuos[id]?.padres || [],
    alIrse: (id) => J.alIrse?.(id),
  });
  J.retratos = new Retratos(J.cat, J.K, avisoUnaVez);
  J.cadaCuadro.add((dt) => J.retratos.cuadro(dt));
  J.alTocar = tocar;
  J.alIrse = seFue;
  J.elegirPareja = elegirPareja;
  J.alCambiarPartida = () => { cerrarPanel(); J.retratos.vaciar(); J.lugar = "tanque"; document.body.classList.remove("en-oceano"); };
  J.irAOceano = irAOceano; J.irATanque = irATanque; J.abrirHoja = abrirHoja;
  J.alCambiarNombre = () => { J.sincronizar = true; };
  J.alternarSonido = alternarSonido;
  J.abrirPuesta = abrirPuesta;
  if (MINI) { arrancarMini(); return; }
  montarTiempo();
  entrada();
  abrirTanque(E.tanque);
  pintarReloj();
  ultimo = performance.now();
  requestAnimationFrame(cuadro);
  document.body.classList.remove("arrancando");
  despertar();
  if (E.ajustes.sonido) sonido.activar(true);   // sonará con el primer gesto
  if (E.error) aviso(E.error, "mal");
  if (E.aviso) { aviso(E.aviso, "bien"); contar(E.aviso); E.aviso = null; }
  if (ini.nueva) { contar("Tu acuario acaba de empezar. No hay prisa: míralo."); contar("Toca una criatura para saber quién es."); }
  else ensenarAusencia(ini.ausencia);
  for (const f of J.alArrancar) f(ini);
}

/** «?mini»: solo el tanque. Sin rótulo, sin muelle, sin diálogos, sin teclas y sin guardar. */
function arrancarMini() {
  J.tq.entrada = false;                // la rueda y las flechas no mueven nada
  J.tq.semilla = (E.p.semilla % 9973) + 1;
  J.tq.abrir(E.tanque);
  J.vista = S.vistaTanque(E.p, E.tanque);
  J.sincronizar = true;
  // con la pantalla densa se dibuja a la mitad de puntos (el lienzo mide la mitad y se estira): menos trabajo
  if ((window.devicePixelRatio || 1) > 1.5) document.body.classList.add("mini-medio");
  if ("IntersectionObserver" in window) new IntersectionObserver((v) => { miniVisible = v.some((x) => x.isIntersecting); }).observe($("#escenario"));
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { clearTimeout(miniEspera); requestAnimationFrame(cuadro); } });
  miniLeida = performance.now();
  ultimo = performance.now();
  requestAnimationFrame(cuadro);
  document.body.classList.remove("arrancando");
  pintarMini();
}

// utilidades de consola (y de las pruebas)
J.abrirTanque = abrirTanque;
window.juego = {
  J, E, S, P, abrirHoja, cerrarHoja, abrirFicha, abrirPuesta, elegirPareja, cruzar, irAOceano, irATanque,
  importarTexto: async (txt) => { const a = P.importar(txt); await partidaCambiada(); return a.lineas; },
  /** Cuadros por segundo y ms de JS por cuadro desde la última llamada. */
  fps() { const m = J.medida; const r = { mallas: { ...J.tq.mallas, ms: +J.tq.mallas.ms.toFixed(1), peor: +J.tq.mallas.peor.toFixed(1) }, cuadros: m.n, fps: m.n ? +(1000 * m.n / m.dt).toFixed(1) : 0, jsMs: m.n ? +(m.js / m.n).toFixed(2) : 0, logicaMs: m.n ? +(m.logica / m.n).toFixed(3) : 0, peorMs: +m.peor.toFixed(1), peorLogicaMs: +(m.peorLogica || 0).toFixed(1) }; J.medida = { n: 0, dt: 0, js: 0, peor: 0, logica: 0, peorLogica: 0 }; J.tq.mallas = { n: 0, ms: 0, peor: 0 }; return r; },
  estado() { return { lugar: J.lugar, ...J.tq.estado(), pendientes: J.pendientes, retratos: J.retratos.pendientes + J.retratos.glw.loading + J.retratos.glw.queue.length, t: E.p.reloj.t, reloj: relojDe(E.p.reloj.t).texto, velocidad: P.velocidad(), residentes: J.vista?.residentes, crias: J.vista?.criasPendientes, guardado: E.guardado, error: E.error }; },
  /** Hace pasar horas de juego de golpe (pruebas). */
  saltar(horas) { const s = S.avanzarHasta(E.p, E.p.reloj.t + horas * HORA); E.sucia = true; procesar(s); J.sincronizar = true; return s.map((x) => x.tipo + ": " + x.texto); },
  /** Hace correr la animación del tanque sin dibujar (pruebas: aquí no hay GPU y cada cuadro tarda). */
  correr(seg, paso = 1 / 30) { for (let t = 0; t < seg; t += paso) { if (J.sincronizar && J.lugar === "tanque") { J.vista = S.vistaTanque(E.p, E.tanque); J.tq.sincronizar(J.vista); J.sincronizar = false; } J.tq.cuadro(paso, 50); } return J.tq.estado(); },
  tanque: (id) => abrirTanque(id),
  velocidad: (v) => ponVelocidad(v),
  sonido, alternarSonido, MINI,
  guardar: () => P.guardar(true),
  get listo() { return !!J.tq && !document.body.classList.contains("arrancando"); },
};

arrancar();

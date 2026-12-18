// Vista Cruce: dos especies cualesquiera (pez o no) y un tanque → progenitor A, progenitor B y una camada de 6 crías
// dibujadas y animadas, con los alelos que hereda cada una por ranura, lo que queda latente y su color.
//
// Las crías salen del MOTOR DE GENES de la app (app/motor/dist, solo lectura): genoma homocigoto de cada especie
// (`fichaAGenoma`, `genotipoAGenoma`), gametos con recombinación, mutación con las reglas del tanque, expresión y, de
// ahí, la ficha de pez (`genomaAFicha` → fromFicha + buildFish) o el genotipo de forma (`genomaAGenotipo` → montar +
// buildMontaje) que el Laboratorio ya dibuja. Además de lo de siempre enseña el sexo, los genes en los que la cría es
// portadora, las mutaciones (gen y alelo), los cromosomas recombinados y permite cruzar dos crías de la camada
// («siguiente generación»). Semilla visible: misma semilla y mismo linaje, misma camada.
//
// Límites del motor que la vista enseña tal cual (no se arreglan aquí): pez × plano de montaje no intercambia
// injertos; las piezas de un montaje no mutan (solo el cuerpo y las repeticiones). Lo que el motor devuelve y el
// Laboratorio no sabe dibujar se dice en la celda en vez de dibujar otra cosa.
//
// Conmutador «Simplificada»: la herencia de antes, sin cromosomas, recombinación ni mutación, para comparar:
//   pez × pez            → GN.cruzarPeces → resolveLook + buildFish
//   misma familia        → planos.cruzar (herencia por ranura) → planos.montar → buildMontaje
//   familias distintas   → quimera: en Sin reglas (F3) los injertos se expresan ya en la primera cría; en los demás
//                          tanques quedan latentes los que «domina ninguno»; en un tanque real solo si son del mismo
//                          grupo: si no, se dice en pantalla y no se dibuja nada imposible
// Diseño y reglas: kit/FORMA_PLANOS.md. Los datos de cada familia (out/planos/<familia>.json) se piden al elegirla.
import * as GN from "./genes.js";
import { buildFish, buildMontaje, OUT } from "./montaje.js";
import { kitDe, montar, cruzar, compatibilidad, posesDe, azar } from "./planos.js";

const N_CRIAS = 6;
const bonito = GN.nombreVariante;   // «violinista pata 1+2+3+4», «violinista pinza mayor + menor»
const hsl = (c) => GN.rgb2hsl(c);
const difTono = (a, b) => { const d = Math.abs(hsl(a)[0] - hsl(b)[0]) % 360; return d > 180 ? 360 - d : d; };
const esPez = (e) => !!(e && e.cuerpo && !e.montaje);

// ------------------------------------------------------------------ motor de genes (app/motor/dist)
// Se sirve junto a lab/: la carpeta que se sirve contiene lab/, out/ y app/ (ver lab/LEEME.md, «Cruce»). Se pide la
// primera vez que hace falta; si no está, la vista sigue con la herencia simplificada y lo dice.
export const MOTOR_URL = new URL("../../app/motor/dist/index.js", import.meta.url).href;
let motorP = null;
export const cargarMotor = () => (motorP ||= import(MOTOR_URL).then((M) => ({ M, error: null }), (error) => ({ M: null, error })));
const SIMBOLO = { macho: "♂", hembra: "♀", hermafrodita: "⚥", tercero: "3.º" };
const MOTIVO_LATENTE = { fantasia: "✦: solo se ve en fantasía", grupo: "no es de su grupo", sexo: "solo se ve en el otro sexo", plano: "su plano no lo dibuja" };
const TASAS = [[null, "la del tanque"], [0, "0 % (sin mutación)"], [0.01, "1 %"], [0.03, "3 %"], [0.1, "10 %"]];
const num = (x) => (typeof x === "number" ? String(Math.round(x * 1000) / 1000).replace(".", ",") : String(x));
const corto = (t, n = 46) => (String(t).length > n ? String(t).slice(0, n - 1) + "…" : String(t));

export class Cruce {
  /**
   * ctx: {gl, cat, aviso, el (constructor de DOM de main.js), abrirG(G) (abre un pez en Criatura),
   *       abrirMontaje(montaje, título) (abre un montaje generado en la Galería), descargar(objeto, nombre)}
   */
  constructor(ctx) {
    Object.assign(this, ctx);
    this.K = kitDe(ctx.cat, OUT + "planos/");
    const con = ctx.cat.especies.filter((e) => e.montaje || esPez(e));
    this.especies = con.slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"));
    // motor: true = crías del motor de genes; false = herencia simplificada de antes. mut: tasa de mutación (null = la del tanque)
    this.st = { a: "cangrejo_verde", b: "cangrejo_violinista", tanque: "F3", semilla: 1, pose: null, filtroA: "", filtroB: "", motor: true, mut: null };
    for (const k of ["a", "b"]) this.st[k] = (this.ficha(this.st[k]) || this.especies.find((e) => e.montaje) || this.especies[0])?.id;
    this.cel = [];          // [{rol: "A"|"B"|"cria", i, scene, pez: G | null, g: genotipo | null, m: montaje | null, info, genoma, registro, noDibuja}]
    this.M = null;          // el motor (app/motor/dist), cuando está cargado
    this.sinMotor = null;   // por qué no se ha podido cargar
    this.planos = {};       // familias de forma cargadas, para el motor ({familia: planos/<familia>.json})
    this.padres = null;     // {A, B}: individuos (genomas) que crían en esta generación; null = las dos especies elegidas
    this.linaje = [];       // generaciones anteriores: [{tanque, semilla, crias: [n.º de A, n.º de B], padres}]
    this.sel = { A: null, B: null };   // crías elegidas (índice en la camada) para la siguiente generación
    this.ocupado = false;
    this.medida = null;     // {ms de generar la camada, datos: ms de leer familias, piezas}
    this.turno = 0;
    this.raiz = null;
  }
  /** Ficha por id de especie o, si no la hay, la primera especie que usa ese montaje. */
  ficha(id) { return this.cat.especies.find((e) => e.id === id) || this.cat.especies.find((e) => e.montaje && e.montaje === id) || null; }
  tanques() {
    const ids = Object.keys(this.cat.tanques || {}).filter((t) => t !== "OC");
    for (const t of ["F1", "F2", "F3"]) if (!ids.includes(t)) ids.push(t);
    const k = (t) => (t.startsWith("F") ? 100 + +t.slice(1) : +t);
    return ids.sort((a, b) => k(a) - k(b)).map((id) => ({ id, nombre: this.cat.tanques?.[id]?.nombre || (id === "F3" ? "Sin reglas" : ""), fantasia: id.startsWith("F") }));
  }

  // ---------------------------------------------------------------- DOM
  mostrar(panel, escenario) {
    this.panel = panel;
    if (!this.raiz) {
      this.raiz = this.el("div", { id: "cruce" });
      escenario.append(this.raiz);
    }
    this.raiz.hidden = false;
    this.pintarPanel();
    if (!this.cel.length) this.generar();
  }
  ocultar() {
    if (this.raiz) this.raiz.hidden = true;
    this.soltar();
    this.cel = [];
  }
  soltar() { for (const c of this.cel) c.scene?.dispose(); }

  pintarPanel() {
    const el = this.el, st = this.st;
    const selector = (k) => {
      const filtro = el("input", { class: "buscar", placeholder: "Buscar por nombre, plano o id…", value: st["filtro" + k.toUpperCase()] });
      const sel = el("select", { class: "cz-sel", size: 7, "aria-label": "Progenitor " + k.toUpperCase() });
      const llenar = () => {
        const f = filtro.value.trim().toLowerCase();
        st["filtro" + k.toUpperCase()] = filtro.value;
        const lista = this.especies.filter((e) => !f || `${e.nombre} ${e.id} ${e.plano || "pez"} ${e.cientifico || ""}`.toLowerCase().includes(f) || e.id === st[k]);
        sel.replaceChildren(...lista.map((e) => el("option", { value: e.id, selected: e.id === st[k] }, `${e.nombre} · ${esPez(e) ? "pez" : e.plano || "?"}`)));
      };
      filtro.addEventListener("input", llenar);
      sel.addEventListener("change", () => { st[k] = sel.value; st.pose = null; this.aEspecies(); this.generar(); this.pintarPanel(); });
      llenar();
      const e = this.ficha(st[k]);
      return el("div", { class: "cz-prog" }, el("h3", { class: "cab" }, `Progenitor ${k.toUpperCase()}`),
        el("div", { class: "cz-elegida" }, e ? `${e.nombre} · ${e.cientifico || ""}` : "—"), filtro, sel);
    };
    const tq = el("select", { "aria-label": "Tanque" }, ...this.tanques().map((t) =>
      el("option", { value: t.id, selected: t.id === st.tanque }, `${t.fantasia ? "Fantasía " + t.id.slice(1) : "Tanque " + t.id}${t.nombre ? " · " + t.nombre : ""}`)));
    tq.addEventListener("change", () => { st.tanque = tq.value; this.sel = { A: null, B: null }; this.generar(); this.pintarPanel(); });
    const f = String(st.tanque).startsWith("F");
    // herencia: motor de genes (app/motor) o la simplificada de antes, para comparar mientras se valida
    const modo = (motor, texto, titulo) => el("button", { class: "boton" + (st.motor === motor ? " on" : ""), title: titulo, disabled: motor && !!this.sinMotor,
      onclick: () => { if (st.motor !== motor) this.poner({ motor }); } }, texto);
    const semilla = el("input", { type: "number", id: "cz-semilla", min: 1, max: 99999, step: 1, value: st.semilla, "aria-label": "Semilla de la camada",
      title: "Semilla de la camada: con la misma semilla (y el mismo linaje) sale la misma camada" });
    semilla.addEventListener("change", () => { const v = Math.min(99999, Math.max(1, Math.round(+semilla.value) || 1)); st.semilla = v; semilla.value = v; this.sel = { A: null, B: null }; this.generar(); });
    const mut = el("select", { id: "cz-mut", "aria-label": "Tasa de mutación", disabled: !st.motor }, ...TASAS.map(([v, t]) => el("option", { value: String(v), selected: v === st.mut }, t)));
    mut.addEventListener("change", () => { st.mut = mut.value === "null" ? null : +mut.value; this.sel = { A: null, B: null }; this.generar(); this.pintarPanel(); });
    const tasa = st.motor && this.M ? this.M.reglasDe(st.tanque, st.mut != null ? { tasaMutacion: st.mut } : {}).tasaMutacion : null;
    this.panel.replaceChildren(
      el("h3", { class: "cab" }, "Cruce"),
      el("p", { class: "nota" }, "Dos especies y un tanque: progenitores y una camada de 6 crías. La forma se hereda por ranuras (kit/FORMA_PLANOS.md)."),
      el("h3", { class: "cab" }, "Herencia"),
      el("div", { class: "acciones cz-herencia" },
        modo(true, "Motor de genes", "Las crías salen del motor de la app (app/motor): dos copias por gen, 9 cromosomas, recombinación, mutación y expresión"),
        modo(false, "Simplificada", "La herencia de antes (planos.cruzar y genes.cruzarPeces): sin cromosomas, recombinación ni mutación. Para comparar")),
      el("p", { class: "nota" + (this.sinMotor ? " cz-falta" : "") }, this.sinMotor ? `No se ha podido cargar el motor de genes (${this.sinMotor}). Sirve la carpeta que contiene lab/, out/ y app/ (lab/LEEME.md). Mientras tanto, herencia simplificada.`
        : st.motor ? "Genoma de cada progenitor (homocigoto de su especie), gametos con recombinación (15 % por cromosoma), mutación con las reglas del tanque y expresión con dominancia."
          : "Herencia de antes, sin cromosomas, recombinación ni mutación: no hay portadoras, mutaciones ni segunda generación."),
      selector("a"), selector("b"),
      el("h3", { class: "cab" }, "Tanque donde nace la camada"), tq,
      el("p", { class: "nota" }, st.tanque === "F3" ? "Sin reglas: cualquier plano cría con cualquiera y los injertos entre planos se ven ya en la primera cría. Color: mezcla por el camino corto de la rueda."
        : f ? "Fantasía: cualquier plano cría con cualquiera, pero los injertos que «domina ninguno» (extremidades, antenas, caparazón, adornos) quedan latentes hasta la segunda generación. Color: mezcla por el camino corto."
          : "Tanque real: crían planos del mismo grupo. Color: tonos a 60° o menos se mezclan; más lejos, la cría lleva el tono de uno de los dos y se acerca un 25 % al otro en luz y saturación."),
      el("h3", { class: "cab" }, "Semilla y mutación"),
      el("div", { class: "cz-campos" },
        el("label", {}, "Semilla ", semilla),
        el("label", { title: "Tasa de mutación por gen y por copia heredada. El jugador puede ajustarla de 0 a 10 %; en Sin reglas el motor usa siempre 10 %" }, "Mutación ", mut)),
      tasa != null ? el("p", { class: "nota", id: "cz-tasa" }, `Tasa que aplica el motor en este tanque: ${num(tasa * 100)} % por gen y copia (el gen 1, plano, 0,1 %).`) : null,
      el("div", { class: "acciones" },
        el("button", { class: "boton primario ancho", id: "cz-otra", onclick: () => this.otraCamada() }, "Otra camada"),
        el("button", { class: "boton", title: "Intercambia las dos especies (vuelve a la primera generación)", onclick: () => { [st.a, st.b] = [st.b, st.a]; [st.filtroA, st.filtroB] = [st.filtroB, st.filtroA]; this.aEspecies(); this.generar(); this.pintarPanel(); } }, "A ↔ B"),
        el("button", { class: "boton", title: "Repite la primera camada", onclick: () => { st.semilla = 1; this.sel = { A: null, B: null }; this.generar(); this.pintarPanel(); } }, "Semilla 1")),
      el("div", { id: "cz-poses" }),
      el("p", { class: "nota", id: "cz-medida" }));
    this.pintarPoses();
  }
  pintarPoses() {
    const box = this.panel?.querySelector("#cz-poses");
    if (!box) return;
    const ps = this.poses || [];
    if (ps.length < 2) { box.replaceChildren(); return; }
    box.replaceChildren(this.el("h3", { class: "cab" }, "Pose"), this.el("div", { class: "acciones cz-poses" }, ...ps.map((p) =>
      this.el("button", { class: "boton" + ((this.st.pose || ps[0]) === p ? " on" : ""), onclick: () => { this.st.pose = p; this.generar(); } }, p))),
    this.el("p", { class: "nota" }, "La pose es del cuerpo: cada criatura usa la suya si la tiene y, si no, su pose principal."));
  }

  // ---------------------------------------------------------------- generar
  otraCamada() { this.st.semilla = (this.st.semilla % 99999) + 1; this.sel = { A: null, B: null }; return this.generar().then(() => { if (this.panel && !this.raiz?.hidden) this.pintarPanel(); }); }
  /** Vuelve a la primera generación: crían las dos especies elegidas. */
  aEspecies() { this.padres = null; this.linaje = []; this.sel = { A: null, B: null }; }
  /**
   * Cambia especies, tanque, semilla, pose, herencia (`motor`: true | false) o tasa de mutación (`mut`: 0…0,1 | null) y
   * genera la camada. → estado()
   *   siguiente: [n, m]   cruza las crías n.º n (A) y n.º m (B) de la camada que salga y pasa a la generación siguiente
   *   linaje: [{tanque, semilla, crias: [n, m]}, …]   repite un linaje desde las dos especies (lo que da estado().linaje)
   *   generacion: 1       vuelve a las dos especies;  anterior: true   vuelve a la generación anterior
   */
  async poner(o = {}) {
    const st = this.st;
    for (const k of ["a", "b", "pose"]) if (k in o) st[k] = k === "pose" ? o[k] : this.ficha(o[k])?.id ?? o[k];
    if ("motor" in o) st.motor = !!o.motor && !this.sinMotor;
    if ("mut" in o) st.mut = o.mut == null ? null : Math.min(0.1, Math.max(0, +o.mut || 0));
    if ("a" in o || "b" in o) { if (!("pose" in o)) st.pose = null; }
    if ("a" in o || "b" in o || "linaje" in o || o.generacion === 1 || !st.motor) this.aEspecies();
    if (o.anterior && this.linaje.length) { const p = this.linaje.pop(); this.padres = p.padres; st.tanque = p.tanque; st.semilla = p.semilla; }
    if (o.linaje && st.motor) {
      for (const paso of o.linaje) {
        if (paso.tanque != null) st.tanque = String(paso.tanque);
        if (paso.semilla != null) st.semilla = +paso.semilla;
        if (!(await this.avanzar(paso.crias))) break;
      }
    }
    for (const k of ["tanque", "semilla"]) if (k in o) st[k] = k === "tanque" ? String(o[k]) : Math.max(1, Math.round(+o[k]) || 1);
    this.sel = { A: null, B: null };
    if (o.siguiente && st.motor) { if (await this.avanzar(o.siguiente)) { /* la camada nueva usa la misma semilla */ } }
    await this.generar();
    if (this.panel && !this.raiz?.hidden) this.pintarPanel();
    return this.estado();
  }
  /** Marca una cría (índice en la camada) como progenitor A o B de la siguiente generación; otra vez sobre la misma la quita. */
  elegir(rol, i) {
    const otro = rol === "A" ? "B" : "A";
    this.sel[rol] = this.sel[rol] === i ? null : i;
    if (this.sel[otro] === this.sel[rol]) this.sel[otro] = null;
    this.pintar();
  }
  /** Cruza las dos crías elegidas: pasan a ser los progenitores A y B y nace su camada (con la semilla visible). */
  async siguienteGeneracion() {
    const { A, B } = this.sel;
    if (A == null || B == null) return this.estado();
    return this.poner({ siguiente: [A + 1, B + 1] });
  }
  /**
   * Pasa a la generación siguiente sin dibujar: calcula la camada de los progenitores actuales con el tanque y la semilla
   * de ahora y deja como progenitores las crías n.º `crias[0]` (A) y n.º `crias[1]` (B). → false si no se puede.
   */
  async avanzar(crias) {
    const st = this.st, M = await this.motor();
    if (!M || !Array.isArray(crias) || crias.length !== 2) return false;
    try {
      const { A, B } = await this.progenitores();
      const op = this.opCruce(A, B);
      if (!M.compatibles(A.genoma, B.genoma, st.tanque, op.grupos).ok) return false;
      const cam = M.camada(A.genoma, B.genoma, N_CRIAS, op);
      const [ia, ib] = crias.map((n) => Math.round(+n) - 1);
      if (!cam[ia] || !cam[ib] || ia === ib) return false;
      const gen = this.linaje.length + 1;
      const ind = (i) => ({ e: null, genoma: cam[i].cria, sexo: cam[i].cria.sexo, id: this.idCria(i, gen), nombre: `cría ${i + 1} de la gen. ${gen}` });
      this.linaje.push({ tanque: st.tanque, semilla: st.semilla, crias: [ia + 1, ib + 1], padres: this.padres });
      this.padres = { A: ind(ia), B: ind(ib) };
      return true;
    } catch (e) { console.error(e); return false; }
  }
  idCria(i, gen = this.linaje.length + 1) { return `${gen > 1 ? "g" + gen + "_" : ""}cria_${i + 1}_${this.st.a}_x_${this.st.b}`; }

  /** El motor de genes, o null si no se puede cargar (entonces la vista pasa a la herencia simplificada y lo dice). */
  async motor() {
    if (this.M) return this.M;
    const r = await cargarMotor();
    if (r.M) return (this.M = r.M);
    this.sinMotor = String(r.error?.message || r.error || "no está en ../app/motor/dist/");
    this.st.motor = false;
    this.aEspecies();
    return null;
  }

  async generar() {
    const turno = ++this.turno, st = this.st, K = this.K;
    this.ocupado = true;
    const R = { cel: [], aviso: null, poses: [], modo: null, color: null, notas: [] };
    let tDatos = 0, t0 = performance.now();
    try {
      if (st.motor) {
        const b0 = performance.now(), antes = !!this.M;
        await this.motor();
        if (turno !== this.turno) return;
        if (!antes) { tDatos += performance.now() - b0; if (this.panel && !this.raiz?.hidden) this.pintarPanel(); }
      }
      if (st.motor) {
        const b0 = performance.now();
        const P = await this.progenitores();
        tDatos += performance.now() - b0;
        t0 = performance.now();
        if (turno !== this.turno) return;
        this.camadaMotor(R, P.A, P.B);
      } else {
        const ea = this.ficha(st.a), eb = this.ficha(st.b);
        if (!ea || !eb) throw new Error("Elige dos especies.");
        if (esPez(ea) && esPez(eb)) this.camadaPeces(R, ea, eb);
        else {
          const b0 = performance.now();
          await K.preparar(st.a, st.b);
          tDatos = performance.now() - b0;
          t0 = performance.now();
          if (turno !== this.turno) return;
          this.camadaPlanos(R, ea, eb);
        }
      }
    } catch (e) {
      console.error(e);
      R.aviso = { tipo: "error", texto: e.message + (/planos\//.test(e.message) ? " — faltan los datos de la forma heredable: ejecuta «python3 kit/catalogo.py --out out» (escribe out/planos/) y recarga." : "") };
    }
    if (turno !== this.turno) { for (const c of R.cel) c.scene?.dispose(); return; }
    const ms = performance.now() - t0;
    this.soltar();
    this.cel = R.cel; this.poses = R.poses; this.modo = R.modo; this.avisoTxt = R.aviso; this.color = R.color; this.notas = R.notas;
    this.medida = { generar_ms: +ms.toFixed(1), datos_ms: +tDatos.toFixed(1), piezas: R.cel.reduce((a, c) => a + (c.scene?.items.length || 0), 0), criaturas: R.cel.length };
    for (const c of R.cel) for (const w of c.scene?.warnings || []) this.aviso(w);
    this.ocupado = false;
    this.pintar();
  }

  // ---------------------------------------------------------------- camada con el motor de genes (app/motor)
  /** Grupo (VP, VT, AR…) de cada familia de forma, para `compatibles` y `expresar`. */
  grupos() { const f = this.K.indice?.familias; return f ? Object.fromEntries(Object.entries(f).map(([k, x]) => [k, x.grupo])) : {}; }
  /** Individuo de una especie de catálogo: su genoma homocigoto (pez: de su ficha; montaje: de su genotipo de forma). */
  async indEspecie(e, sexo) {
    const M = this.M, K = this.K;
    if (esPez(e)) return { e, sexo, id: e.id, nombre: e.nombre, genoma: M.fichaAGenoma(e, { sexo }) };
    await K.preparar(e.id);
    const mot = K.motivo(e.id);
    if (mot) throw new Error(`${e.nombre}: ${mot}`);
    const g0 = K.genotipo(e.id), P = K.plano(g0.plano);
    this.planos[g0.plano] = P;
    return { e, sexo, id: e.id, nombre: e.nombre, g0, genoma: M.genotipoAGenoma(g0, P, { ficha: e, sexo }) };
  }
  /** Los dos individuos que crían ahora: las especies elegidas (A macho, B hembra) o dos crías de la generación anterior. */
  async progenitores() {
    if (this.padres) return this.padres;
    const ea = this.ficha(this.st.a), eb = this.ficha(this.st.b);
    if (!ea || !eb) throw new Error("Elige dos especies.");
    return { A: await this.indEspecie(ea, "macho"), B: await this.indEspecie(eb, "hembra") };
  }
  /** Opciones de `cruzar` del motor para estos dos progenitores en el tanque y con la semilla de ahora. */
  opCruce(A, B) {
    const st = this.st;
    return { tanque: st.tanque, semilla: st.semilla, grupos: this.grupos(), cuerpos: this.M.cuerposDePlanos(this.planos),
      ...(st.mut != null ? { tasaMutacion: st.mut } : {}),
      especiesDistintas: !!(A.e && B.e && A.e.id !== B.e.id),   // vigor híbrido (solo visual): tamaño +5 %, saturación +0,1
      emparentados: !A.e && !B.e };                             // dos crías de la misma camada: saturación −0,15
  }
  /**
   * Lo que el motor dice de un genoma y, si el Laboratorio sabe dibujarlo, cómo: `pez` (genes del Laboratorio, de la
   * ficha de `genomaAFicha`) o `g` (genotipo de forma de `genomaAGenotipo`). Si no, `noDibuja` dice por qué.
   */
  leerGenoma(genoma, id, nombre) {
    const M = this.M, tanque = this.st.tanque, grupos = this.grupos();
    const v = { genoma, id, nombre, F: null, pez: null, g: null, ficha: null, sinPieza: [], avisos: [], noDibuja: null };
    try {
      const F = v.F = M.expresar(genoma, { tanque, grupos });
      if (F.familia === "pez") {
        const r = M.genomaAFicha(genoma, { tanque, grupos, fenotipo: F, id, nombre });
        v.ficha = r.ficha; v.sinPieza = r.sinPieza;
        const sx = genoma.sexo === "macho" || genoma.sexo === "hembra" ? genoma.sexo : null;
        v.fichaVista = GN.fichaSexo(r.ficha, sx);
        v.pez = GN.fromFicha(this.cat, v.fichaVista, (w) => v.avisos.push(w));
        v.pez.id = id; v.pez.nombre = nombre;
      } else if (!F.familia || !this.planos[F.familia]) {
        v.noDibuja = `El motor devuelve el plano «${F.plano}»${F.familia ? ` (familia de forma «${F.familia}», sin cargar)` : " sin familia de forma (mutación del gen 1: el motor no da piezas para ese plano)"}. El Laboratorio no puede dibujarlo.`;
      } else {
        const r = M.genomaAGenotipo(genoma, this.planos, { tanque, grupos, fenotipo: F });
        v.g = r.genotipo; v.ocultas = r.ocultas;
      }
    } catch (e) {
      console.warn(e);
      v.noDibuja = `El Laboratorio no puede dibujar lo que devuelve el motor: ${e.message}`;
    }
    return v;
  }
  /** Añade a `v` (leerGenoma) su escena: pez → buildFish; montaje → montar + buildMontaje en la pose pedida. */
  dibujarGenoma(v, pose) {
    if (v.noDibuja) return v;
    try {
      if (v.pez) v.scene = this.escenaPez(v.pez);
      else Object.assign(v, this.escenaMontaje(v.g, v.id, null, pose));
    } catch (e) {
      console.warn(e);
      v.scene = null;
      v.noDibuja = `El Laboratorio no puede montar lo que devuelve el motor: ${e.message}`;
    }
    return v;
  }
  /** Montaje y escena de un genotipo de forma en la pose pedida (la suya principal si su cuerpo no la tiene). */
  escenaMontaje(g, id, e = null, pose = null) {
    const K = this.K, ps = posesDe(K, g);
    let m = montar(K, g, pose && ps.includes(pose) ? pose : null, id);
    if (e?.piezas) m = GN.montajeDeFicha(m, { piezas: e.piezas });   // cambios de pieza de la ficha (solo en los progenitores)
    // la criatura nada como la especie que da el cuerpo: su plano de montaje y su id en esa pose (reglas de js/nado.js)
    const P = K.plano(g.plano), C = P.cuerpos[g.cuerpo], de = C.de.includes(g.plantilla) ? g.plantilla : C.de[0];
    m.plano = this.cat.montajes[de]?.plano || m.plano;
    m.cuerpo_de = P.individuos[de]?.poses?.[m.pose] || de;
    return { m, scene: buildMontaje(this.gl, this.cat, { ...m, id: m.cuerpo_de }) };
  }

  camadaMotor(R, A, B) {
    const M = this.M, st = this.st, K = this.K;
    const op = this.opCruce(A, B), gen = this.linaje.length + 1;
    // progenitores: una especie se dibuja de su ficha o de su montaje, como siempre; una cría, de su genoma
    const ver = (ind) => {
      if (!ind.e) return this.leerGenoma(ind.genoma, ind.id, ind.nombre);
      const v = { genoma: ind.genoma, id: ind.id, nombre: ind.nombre, F: M.expresar(ind.genoma, { tanque: st.tanque, grupos: op.grupos }), pez: null, g: null, sinPieza: [], avisos: [], noDibuja: null };
      if (esPez(ind.e)) v.pez = GN.fromFicha(this.cat, GN.fichaSexo(ind.e, ind.sexo), null); else v.g = ind.g0;
      return v;
    };
    const va = ver(A), vb = ver(B);
    for (const [v, ind] of [[va, A], [vb, B]]) if (ind.e && v.pez) v.fichaVista = GN.fichaSexo(ind.e, ind.sexo);
    const vistoA = this.visto(va), vistoB = this.visto(vb);
    const poses = new Set();
    for (const v of [va, vb]) if (v.g) for (const p of posesDe(K, v.g)) poses.add(p);
    R.poses = [...poses];
    const pose = st.pose && poses.has(st.pose) ? st.pose : null;
    const dib = (v, ind) => {
      if (ind.e && v.g) { try { Object.assign(v, this.escenaMontaje(v.g, ind.e.id, ind.e, pose)); } catch (e) { v.noDibuja = e.message; } return v; }
      return this.dibujarGenoma(v, pose);
    };
    dib(va, A); dib(vb, B);
    const base = (v) => (v.pez ? GN.coloresCrudos(v.pez).base : v.g?.colores?.base);
    const celda = (rol, ind, v) => ({ rol, e: ind.e, ind, sexo: ind.genoma.sexo, genoma: ind.genoma, F: v.F, pez: v.pez, g: v.g, m: v.m || null, scene: v.scene || null, noDibuja: v.noDibuja, avisos: v.avisos });
    R.cel.push(celda("A", A, va), celda("B", B, vb));

    // qué cruce es y qué límites del motor le tocan
    const fa = va.F.familia, fb = vb.F.familia, pa = fa === "pez", pb = fb === "pez";
    const nomFam = (f) => (f === "pez" ? "pez" : (this.planos[f]?.nombre || f || "?").split(" (")[0]);
    const comp = M.compatibles(A.genoma, B.genoma, st.tanque, op.grupos);
    const tasa = M.reglasDe(st.tanque, op).tasaMutacion;
    R.modo = !comp.ok ? { modo: "incompatible", texto: comp.motivo }
      : pa && pb ? { modo: "peces", texto: "Pez × pez (motor de genes): cada pieza sale de la copia de A o de B según la dominancia de su gen; tallas y tonos, intermedios." }
        : pa !== pb ? { modo: "pez_montaje", texto: `Pez × plano de montaje (${nomFam(pa ? fb : fa)}): el motor los cruza y cada cría sale pez o ${nomFam(pa ? fb : fa)} según la copia del gen 1 que exprese, con color y tallas heredados.` }
          : fa === fb ? { modo: "mismo", texto: `Misma familia de forma (${nomFam(fa)}): el cuerpo (gen 116) es el de A o el de B y cada ranura expresa una de sus dos copias según la dominancia de su gen.` }
            : { modo: "quimera", texto: `Planos distintos (${nomFam(fa)} × ${nomFam(fb)}, grupos ${comp.grupos.join(" y ")}): la cría expresa el plano de una de sus dos copias del gen 1 y las ranuras del otro entran como injertos`
              + (M.reglasDe(st.tanque).injertosF1 ? ", que en Sin reglas se expresan ya en la primera cría (50 % cada uno)." : "; los de genes donde «domina ninguno» y sin ranura homóloga quedan latentes hasta la segunda generación.") };
    R.notas.push(`Motor de genes · generación ${gen} · semilla ${st.semilla} · mutación ${num(tasa * 100)} % por gen y copia, recombinación 15 % por cromosoma.`);
    if (comp.ok && pa !== pb) R.notas.push("Límite del motor: pez × plano de montaje no intercambia injertos. Una cría pez no monta piezas del otro plano (lo que no tiene pieza de pez se dice en su celda) y una cría de montaje no recibe las del pez.");
    if (comp.ok && (!pa || !pb)) R.notas.push("Límite del motor: las piezas de un montaje no mutan; solo su cuerpo (gen 116) y sus repeticiones.");
    if (gen > 1) R.notas.push("Los progenitores son crías de la camada anterior (emparentados: colores algo más apagados, solo visual).");
    if (!comp.ok) { R.aviso = { tipo: "incompatible", texto: comp.motivo }; return; }
    const ba = base(va), bb = base(vb);
    R.color = Array.isArray(ba) && Array.isArray(bb) ? this.reglaColor(ba, bb) : null;
    const cam = M.camada(A.genoma, B.genoma, N_CRIAS, op);
    cam.forEach(({ cria, registro }, i) => {
      const id = this.idCria(i, gen), nombre = `Cría ${i + 1}${gen > 1 ? " (gen. " + gen + ")" : ""} · ${this.ficha(st.a)?.nombre} × ${this.ficha(st.b)?.nombre}`;
      const v = this.dibujarGenoma(this.leerGenoma(cria, id, nombre), pose);
      R.cel.push({ rol: "cria", i, sexo: cria.sexo, genoma: cria, registro, F: v.F, pez: v.pez, g: v.g, m: v.m || null, ficha: v.ficha, scene: v.scene || null, noDibuja: v.noDibuja,
        avisos: v.avisos, info: this.infoMotor(v, registro, ba, bb, vistoA, vistoB) });
    });
  }

  /**
   * Lo que se escribe bajo una cría del motor: de qué copia (A o B) sale cada pieza, lo que lleva sin expresar, los genes
   * en los que es portadora, las mutaciones, los cromosomas recombinados y cómo le ha quedado el color.
   * La copia 0 de cada gen viene del progenitor A y la 1 del B (así arma `cruzar` los cromosomas de la cría).
   */
  infoMotor(v, reg, ba, bb, vistoA = null, vistoB = null) {
    const M = this.M, F = v.F, G = M.GENES, genoma = v.genoma;
    const info = { ranuras: [], latentes: [], portadora: [], mutaciones: [], gametos: [], sinPieza: [], motor: true, quimera: false, cuerpoDe: "?", colores: {}, color: "" };
    if (!F) return info;
    const muta = (n, j) => reg.mutaciones.some((m) => m.gen === n && (j == null || m.juego === j));
    const nom = (n) => G[n].nombre.toLowerCase();
    const txt = (p) => (p ? bonito(p.variante && p.variante !== M.SIN_PIEZA ? p.variante : p.alelo) : "ninguno");
    // gen de un pez: de qué copia sale lo que se ve. Si una copia es de montaje (pez × plano de montaje), el pez solo puede
    // montar la suya; si lo que se ve no es de ninguna de las dos copias tal cual, «?»
    const simple = (n, etiqueta, valor) => {
      const r = F.rasgos[n], cs = r.copias, comp = cs.map((c) => M.esCompuesta(c));
      const P2 = cs.map((c, j) => (comp[j] ? null : M.leerCopia(c)[0]));
      let de;
      if (n === 116) { const a = P2[0]?.variante === v.pez.arquetipo, b = P2[1]?.variante === v.pez.arquetipo; de = a && b ? "=" : a ? "A" : b ? "B" : "?"; }
      else if (comp[0] || comp[1]) de = comp[0] && comp[1] ? "?" : /^ningun[oa]$/.test(valor) ? "?" : comp[0] ? "B" : "A";
      else de = cs[0] === cs[1] ? "=" : r.indice === 0 ? "A" : r.indice === 1 ? "B" : "AB";
      const j = de === "A" ? 0 : de === "B" ? 1 : null;
      const fila = { ranura: etiqueta, alelo: valor, de, gen: n, mut: j == null ? muta(n) : muta(n, j) };
      const otra = j == null ? null : P2[1 - j];
      if (otra && r.estado !== "portadora" && r.estado !== "atavismo" && M.norm(otra.alelo) !== M.norm(P2[j]?.alelo ?? ""))
        info.latentes.push(`${etiqueta}: ${txt(otra)}`);
      if (r.estado === "atavismo") fila.atavismo = true;
      return fila;
    };
    if (v.pez) {
      const Gp = v.pez;
      for (const [k, n, valor, siempre] of this.filasPez(v)) if (siempre || (F.rasgos[n].heterocigoto && !F.rasgos[n].partes)) info.ranuras.push(simple(n, k, valor));
      info.cuerpoDe = info.ranuras[0].de;
      info.sinPieza = v.sinPieza.map((n) => `${nom(n)} (gen ${n})`);
      const C = GN.coloresCrudos(Gp);
      info.colores = { base: C.base, second: C.second, patron: [Gp.patron, Gp.patron2].filter(Boolean).join(" + ") };
    } else if (v.g) {
      const g = v.g, fam = g.plano, P = this.planos[fam];
      // copias de montaje: {«familia/ranura»: [parte de la copia de A, parte de la copia de B]}
      const partes = new Map();
      for (let n = 2; n < G.length; n++) {
        if (G[n].tipo !== "D") continue;
        M.copias(genoma, n).forEach((c, j) => { if (M.esCompuesta(c)) for (const q of M.leerCopia(c)) { const k = `${q.familia}/${q.ranura}`; if (!partes.has(k)) partes.set(k, [null, null, n]); partes.get(k)[j] = q; } });
      }
      const c116 = M.copias(genoma, 116).map((c) => M.leerCopia(c)[0].variante);
      const deC = c116[0] === c116[1] ? "=" : g.cuerpo === c116[0] ? "A" : g.cuerpo === c116[1] ? "B" : "?";
      const fam1 = M.copias(genoma, 1).map((c) => M.leerCopia(c)[0].variante);   // familia de forma de cada copia del gen 1
      info.cuerpoDe = deC; info.quimera = fam1[0] !== fam1[1] || (g.injertos || []).length > 0 || (g.latentes || []).some((x) => x.de !== fam);
      info.ranuras.push({ ranura: "cuerpo", alelo: bonito(g.cuerpo), de: deC, gen: 116, mut: muta(116) });
      if (deC === "A" || deC === "B") { const o = c116[deC === "A" ? 1 : 0]; if (o && P.cuerpos[o]) info.latentes.push(`cuerpo: ${bonito(o)}`); }
      if (F.rasgos[1].heterocigoto) { const o = M.leerCopia(F.rasgos[1].copias[F.rasgos[1].indice === 0 ? 1 : 0])[0]; info.latentes.push(`plano: ${o.alelo}${o.variante ? ", familia " + o.variante : ", sin familia de forma"} (la otra copia del gen 1)`); }
      for (const [r, x] of Object.entries(g.alelos)) {
        if (P.ranuras[r]?.fija) continue;
        const [qa, qb, n] = partes.get(`${fam}/${r}`) || [null, null, P.ranuras[r]?.genes?.[0]];
        const xa = qa?.variante ?? null, xb = qb?.variante ?? null;
        if (x == null && xa == null && xb == null) continue;
        const de = xa === xb ? "=" : x != null ? (x === xa ? "A" : x === xb ? "B" : "?") : xa == null ? "A" : xb == null ? "B" : "?";
        info.ranuras.push({ ranura: r, alelo: x ? bonito(x) : "ninguno", de, gen: n, n: g.n[r] ?? null, k: g.k[r] ?? null, mut: n != null && (de === "=" ? muta(n) : muta(n, de === "B" ? 1 : 0)) });
        const otra = de === "A" ? qb : de === "B" ? qa : null;
        if (otra && otra.variante != null && otra.variante !== x) info.latentes.push(`${r.replace(/_/g, " ")}: ${bonito(otra.variante)}`);
      }
      const deCopia = (i) => { const [qa, qb] = partes.get(`${i.de}/${i.ranura}`) || []; const a = qa?.variante === i.alelo, b = qb?.variante === i.alelo; return a && b ? "AB" : a ? "A" : b ? "B" : "?"; };
      for (const i of g.injertos || []) info.ranuras.push({ ranura: i.ranura, alelo: bonito(i.alelo), de: deCopia(i), injerto: true, n: i.n, k: i.k });
      const porMotivo = new Map();   // injertos que lleva y no se ven, agrupados por familia y motivo
      for (const i of g.latentes || []) {
        const R2 = this.planos[i.de]?.ranuras[i.ranura];
        const por = i.de === fam ? "✦ para su grupo: solo se ve en fantasía" : !R2 ? `de ${i.de}: familia sin cargar` : !M.TIPOS_INJERTABLES.includes(R2.tipo) || R2.fija || R2.cuelga_de ? `de ${i.de}: esa ranura no se injerta`
          : `injerto de ${i.de} sin expresar: puede salir en la siguiente generación`;
        if (!porMotivo.has(por)) porMotivo.set(por, []);
        porMotivo.get(por).push(`${i.ranura.replace(/_/g, " ")}: ${bonito(i.alelo)}`);
      }
      for (const [por, l] of porMotivo) info.latentes.push(`${l.join(", ")} (${por})`);
      // lo que el genotipo trae y el montaje no llega a dibujar (una ranura que cuelga de otra pieza que no la trae, una
      // pieza que este cuerpo no ancla en esta pose…): se dice en la etiqueta en vez de darlo por dibujado
      if (v.m) {
        const enMontaje = new Set(v.m.piezas.map((q) => q.id));
        const ids = (famR, r, x) => { const A = this.planos[famR]?.alelos[r]?.[x]; return A ? [...(A.piezas || []), ...Object.values(A.por_pose || {}).flat()] : String(x).split("+"); };
        for (const f of info.ranuras) {
          if (f.ranura === "cuerpo" || f.alelo === "ninguno") continue;
          const inj = f.injerto ? (g.injertos || []).find((i) => i.ranura === f.ranura && bonito(i.alelo) === f.alelo) : null;
          const x = f.injerto ? inj?.alelo : g.alelos[f.ranura];
          if (!x || ids(f.injerto ? inj.de : fam, f.ranura, x).some((id) => enMontaje.has(id))) continue;
          const pr = !f.injerto && P.ranuras[f.ranura]?.cuelga_de;
          f.sinDibujo = pr ? `cuelga de «${pr}» y la que expresa esta cría no la lleva` : "este cuerpo no la dibuja en esta pose";
        }
      }
      const c = g.colores || {};
      info.colores = { base: c.base, second: c.second, patron: c.patron || "liso" };
    }
    // lo que no muestra ninguno de los dos progenitores: un recesivo que reaparece (o una mutación)
    if (vistoA && vistoB) for (const r of info.ranuras) if (!r.injerto && r.ranura in vistoA && r.ranura in vistoB && vistoA[r.ranura] !== r.alelo && vistoB[r.ranura] !== r.alelo) r.nuevo = true;
    // latente para el motor: lo que lleva y aquí no puede verse (✦ fuera de fantasía, otro grupo, otro sexo, su plano no lo dibuja)
    for (const n of F.latentes) {
      const r = F.rasgos[n];
      if (r.latente == null || G[n].tipo !== "D" || M.esNulo(n, String(r.latente)) || String(r.latente) === String(M.porDefecto(n)) || /^0$/.test(String(r.latente))) continue;
      info.latentes.push(`${nom(n)}: ${r.latente} (${MOTIVO_LATENTE[r.motivoLatente] || "latente"})`);
    }
    // portadora: un recesivo oculto por dominancia; reaparece al cruzar dos portadoras
    // (en una copia de montaje, la pieza: el motor guarda «?» como alelo de las piezas que no declaran uno de la tabla)
    const pieza = (q) => (q.alelo === M.ALELO_DESCONOCIDO ? bonito(q.variante ?? "?") : q.alelo + (q.variante ? " · " + bonito(q.variante) : ""));
    const ocultoDe = (r) => (r.partes ? r.partes.filter((q) => q.oculto).map((q) => `${q.ranura}: ${pieza(q.oculto)}`).join(" + ") : String(r.oculto ?? ""));
    const veDe = (r) => (r.partes ? r.partes.filter((q) => q.parte).map((q) => `${q.ranura}: ${pieza(q.parte)}`).join(" + ") || "ninguno" : String(M.textoRasgo(r)));
    info.portadora = F.portadora.map((n) => ({ gen: n, nombre: G[n].nombre, ve: veDe(F.rasgos[n]), oculto: ocultoDe(F.rasgos[n]), visible: G[n].crom <= 6 }));
    if (genoma.atavismo) info.atavismo = { gen: genoma.atavismo, nombre: G[genoma.atavismo].nombre };
    // mutaciones: gen, copia (de A o de B) y alelo
    info.mutaciones = reg.mutaciones.map((m) => ({ gen: m.gen, nombre: G[m.gen].nombre, de: m.juego === 0 ? "A" : "B", antes: m.de, despues: m.a, visible: G[m.gen].crom <= 6, texto: this.textoMutacion(m) }));
    // recombinación: cromosomas del gameto de A o de B con un corte
    reg.gametos.forEach((ga, k) => ga.corte.forEach((corte, c) => { if (corte != null) info.gametos.push({ de: k ? "B" : "A", crom: c + 1, nombre: M.TABLA.cromosomas[c].nombre, gen: M.CROMOSOMAS[c][corte] }); }));
    const vis = genoma.origen?.visual;
    info.visual = vis ? `saturación ${vis.saturacion > 0 ? "+" : ""}${num(vis.saturacion)}${vis.talla && vis.talla !== 1 ? ", talla ×" + num(vis.talla) : ""} (${vis.saturacion > 0 ? "vigor híbrido" : "endogamia o híbrido entre grupos"}; solo visual)` : "";
    info.color = Array.isArray(ba) && Array.isArray(bb) ? this.colorCria(info.colores.base, ba, bb) : "";
    return info;
  }
  /** Filas de forma de un pez: [etiqueta, gen, lo que se ve, ¿se enseña siempre?]. Las que no son «siempre», solo si el gen es heterocigoto. */
  filasPez(v) {
    const M = this.M, F = v.F, Gp = v.pez, f = v.fichaVista || v.ficha || {};
    const out = [["cuerpo", 116, bonito(Gp.arquetipo), true], ["cabeza", 11, Gp.cabeza, Gp.cabeza !== "roma"]];
    for (const n of [20, 22, 26, 24, 25, 16, 14]) { const k = M.CAMPOS_PIEZA[n].campo; out.push([k, n, f[k] ? bonito(f[k]) : "ninguna", true]); }
    for (const n of [12, 15, 19, 27, 30, 31, 33, 34, 36, 37, 38, 40]) {
      const k = M.CAMPOS_PIEZA[n].campo;
      const suyo = f[k] && M.CAMPOS_PIEZA[n].prefijo.some((p) => String(f[k]).startsWith(p));
      out.push([M.GENES[n].nombre.toLowerCase(), n, suyo ? bonito(f[k]) : String(M.textoRasgo(F.rasgos[n])), !!suyo]);
    }
    return out;
  }
  /** Lo que se ve de un individuo, ranura a ranura ({ranura: texto}), para saber qué enseña una cría que no enseñan sus progenitores. */
  visto(v) {
    if (v.pez && v.F) return Object.fromEntries(this.filasPez(v).map(([k, , valor]) => [k, valor]));
    if (v.g) return { cuerpo: bonito(v.g.cuerpo), ...Object.fromEntries(Object.entries(v.g.alelos).map(([r, x]) => [r, x ? bonito(x) : "ninguno"])) };
    return null;
  }
  /** Una mutación en una línea: «cola (gen 20, copia de A): horquillada → velo». En una copia de montaje, solo lo que cambia. */
  textoMutacion(m) {
    const M = this.M, d = M.GENES[m.gen];
    const cab = `${d.nombre} (gen ${m.gen}, copia de ${m.juego === 0 ? "A" : "B"})`;
    if (d.tipo === "C") return `${cab}: ${num(+(+m.de).toFixed(3))} → ${num(+(+m.a).toFixed(3))}`;
    const parte = (q) => `${q.alelo === M.ALELO_DESCONOCIDO ? "" : q.alelo}${q.variante ? (q.alelo === M.ALELO_DESCONOCIDO ? "" : " · ") + bonito(q.variante) : ""}${q.n != null ? " ×" + q.n : ""}`;
    if (M.esCompuesta(m.de) || M.esCompuesta(m.a)) {
      const A = M.esCompuesta(m.de) ? M.leerCopia(m.de) : [], B = M.esCompuesta(m.a) ? M.leerCopia(m.a) : [];
      const dif = [];
      for (const q of B) { const p0 = A.find((x) => x.familia === q.familia && x.ranura === q.ranura); if (!p0 || M.escribirParte(p0) !== M.escribirParte(q)) dif.push(`${q.ranura}: ${p0 ? parte(p0) : "—"} → ${parte(q)}`); }
      if (!M.esCompuesta(m.de)) dif.unshift(`${parte(M.leerCopia(m.de)[0])} → copia de montaje`);
      if (!M.esCompuesta(m.a)) dif.push(`copia de montaje → ${parte(M.leerCopia(m.a)[0])}`);
      return `${cab}: ${dif.join("; ") || "sin cambio visible"}`;
    }
    return `${cab}: ${parte(M.leerCopia(m.de)[0])} → ${parte(M.leerCopia(m.a)[0])}`;
  }

  escenaPez(G) { return buildFish(this.gl, this.cat, GN.toSpec(this.cat, G), GN.resolveLook(G, this.cat)); }

  camadaPeces(R, ea, eb) {
    const st = this.st, cat = this.cat;
    const Ga = GN.fromFicha(cat, GN.fichaSexo(ea, null), null), Gb = GN.fromFicha(cat, GN.fichaSexo(eb, null), null);
    R.modo = { modo: "peces", texto: "Pez × pez: herencia gen a gen (piezas de uno de los dos, tallas intermedias)." };
    R.color = this.reglaColor(GN.coloresCrudos(Ga).base, GN.coloresCrudos(Gb).base);
    R.cel.push({ rol: "A", e: ea, pez: Ga, scene: this.escenaPez(Ga) }, { rol: "B", e: eb, pez: Gb, scene: this.escenaPez(Gb) });
    const PZ = [["cuerpo", (G) => `${G.arquetipo}${G.cabeza !== "roma" ? " · " + G.cabeza : ""}`, (x, y) => x.arquetipo === y.arquetipo && x.cabeza === y.cabeza],
      ...["cola", "dorsal", "anal", "pectoral", "pelvica", "ojo", "boca"].map((k) => [k, (G) => G[k], (x, y) => x[k] === y[k]])];
    for (let i = 0; i < N_CRIAS; i++) {
      const G = GN.cruzarPeces(cat, Ga, Gb, azar(st.semilla, i + 1), st.tanque);
      G.id = `cria_${i + 1}_${ea.id}_x_${eb.id}`; G.nombre = `Cría ${i + 1} · ${ea.nombre} × ${eb.nombre}`;
      const ranuras = PZ.map(([r, v, eq]) => {
        const a = eq(G, Ga), b = eq(G, Gb);
        return { ranura: r, alelo: v(G) ? bonito(v(G)) : "ninguna", de: a && b ? "=" : a ? "A" : b ? "B" : "?", latente: a && b ? null : bonito(v(a ? Gb : Ga)) || "ninguna" };
      });
      for (const k of GN.EXTRA_KEYS) if (Ga[k] || Gb[k]) ranuras.push({ ranura: k.replace(/_/g, " "), alelo: G[k] ? bonito(G[k]) : "ninguno",
        de: G[k] === (Ga[k] || "") && G[k] === (Gb[k] || "") ? "=" : G[k] === (Ga[k] || "") ? "A" : "B", latente: G[k] ? null : bonito(Ga[k] || Gb[k]) });
      const C = GN.coloresCrudos(G);
      R.cel.push({ rol: "cria", i, pez: G, scene: this.escenaPez(G), info: { ranuras, latentes: ranuras.filter((x) => x.latente && x.de !== "=").map((x) => `${x.ranura}: ${x.latente}`),
        colores: { base: C.base, second: C.second, patron: [G.patron, G.patron2].filter(Boolean).join(" + ") }, color: this.colorCria(C.base, GN.coloresCrudos(Ga).base, GN.coloresCrudos(Gb).base) } });
    }
  }

  camadaPlanos(R, ea, eb) {
    const st = this.st, K = this.K;
    for (const [e, k] of [[ea, "A"], [eb, "B"]]) { const m = K.motivo(e.id); if (m) throw new Error(`Progenitor ${k}: ${m}`); }
    const ga = K.genotipo(ea.id), gb = K.genotipo(eb.id);
    const comp = compatibilidad(K, ga, gb, st.tanque);
    const PA = K.plano(ga.plano), PB = K.plano(gb.plano);
    const poses = new Set([...posesDe(K, ga), ...posesDe(K, gb)]);
    R.poses = [...poses];
    const pose = st.pose && poses.has(st.pose) ? st.pose : null;
    const escena = (g, id, e = null) => {
      const ps = posesDe(K, g);
      let m = montar(K, g, pose && ps.includes(pose) ? pose : null, id);
      if (e?.piezas) m = GN.montajeDeFicha(m, { piezas: e.piezas });   // cambios de pieza de la ficha (solo en los progenitores)
      // la criatura nada como la especie que da el cuerpo: su plano de montaje y su id en esa pose (reglas de js/nado.js)
      const P = K.plano(g.plano), C = P.cuerpos[g.cuerpo], de = C.de.includes(g.plantilla) ? g.plantilla : C.de[0];
      m.plano = this.cat.montajes[de]?.plano || m.plano;
      m.cuerpo_de = P.individuos[de]?.poses?.[m.pose] || de;
      return { m, scene: buildMontaje(this.gl, this.cat, { ...m, id: m.cuerpo_de }) };
    };
    R.cel.push({ rol: "A", e: ea, g: ga, ...escena(ga, ea.id, ea) }, { rol: "B", e: eb, g: gb, ...escena(gb, eb.id, eb) });
    const ba = ga.colores.base, bb = gb.colores.base;
    R.modo = comp.modo === "mismo" ? { modo: "mismo", texto: `Misma familia de forma (${PA.nombre.split(" (")[0]}): el cuerpo es el de uno de los dos y cada ranura hereda el alelo de A o de B.` }
      : comp.modo === "quimera" ? { modo: "quimera", texto: `Planos distintos (${PA.plano.split(":")[0]} × ${PB.plano.split(":")[0]}, grupos ${comp.grupos.join(" y ")}): la cría tiene el cuerpo de uno y las ranuras del otro entran como injertos`
        + (comp.injertosF1 ? ", que en Sin reglas se expresan ya en la primera cría (50 % cada uno)." : "; los de extremidades, antenas, caparazón y adornos sin ranura homóloga quedan latentes hasta la segunda generación.") }
        : { modo: "incompatible", texto: comp.motivo };
    if (comp.modo === "incompatible") { R.aviso = { tipo: "incompatible", texto: comp.motivo }; return; }
    R.color = comp.modo === "mismo" && Array.isArray(ba) && Array.isArray(bb) ? this.reglaColor(ba, bb) : { texto: "Quimera: la cría lleva la paleta del progenitor que da el cuerpo y las piezas injertadas toman su color." };
    for (let i = 0; i < N_CRIAS; i++) {
      const h = cruzar(K, ga, gb, azar(st.semilla, i + 1), st.tanque);
      const id = `cria_${i + 1}_${ea.id}_x_${eb.id}`;
      const x = escena(h, id);
      R.cel.push({ rol: "cria", i, g: h, ...x, info: this.infoCria(h, ga, gb, comp) });
    }
  }

  /** Qué regla de color toca (según el tanque y la distancia entre los tonos base de los progenitores). */
  reglaColor(ba, bb) {
    const fant = String(this.st.tanque).startsWith("F"), d = Math.round(difTono(ba, bb));
    const gris = hsl(ba)[1] < 0.12 || hsl(bb)[1] < 0.12;
    return { grados: d, texto: gris ? "Color: uno de los dos es casi gris, manda el tono del otro."
      : fant ? `Color: tonos base a ${d}°; en fantasía se mezclan por el camino corto de la rueda.`
        : d <= 60 ? `Color: tonos base a ${d}° (60° o menos): se mezclan.`
          : `Color: tonos base a ${d}° (más de 60°): cada cría lleva el tono de A o de B y se acerca un 25 % al otro en luz y saturación.` };
  }
  colorCria(c, ba, bb) {
    if (!Array.isArray(c) || !Array.isArray(ba) || !Array.isArray(bb)) return "";
    const da = difTono(c, ba), db = difTono(c, bb);
    if (hsl(c)[1] < 0.06) return "casi gris";
    return da < 4 && db >= 4 ? "tono de A" : db < 4 && da >= 4 ? "tono de B" : da < 4 && db < 4 ? "tono de A y B" : `mezcla (a ${Math.round(da)}° de A y ${Math.round(db)}° de B)`;
  }

  /** Lo que se escribe bajo una cría: alelo heredado por ranura (y de quién), lo latente y el color. */
  infoCria(h, ga, gb, comp) {
    const K = this.K, P = K.plano(h.plano);
    const de = h.plano === ga.plano && h.cuerpo === ga.cuerpo && (h.plantilla ?? null) === (ga.plantilla ?? null) ? "A" : "B";
    const ranuras = [{ ranura: "cuerpo", alelo: bonito(h.cuerpo), de: comp.modo === "mismo" && ga.cuerpo === gb.cuerpo ? "=" : de, gen: 116 }];
    const latentes = [];
    if (comp.modo === "mismo") {
      const otroCuerpo = de === "A" ? gb.cuerpo : ga.cuerpo;
      if (otroCuerpo !== h.cuerpo) latentes.push(`cuerpo: ${bonito(otroCuerpo)}`);
      for (const [r, x] of Object.entries(h.alelos)) {
        const a = ga.alelos[r] ?? null, b = gb.alelos[r] ?? null;
        if (P.ranuras[r]?.fija) continue;
        ranuras.push({ ranura: r, alelo: x ? bonito(x) : "ninguno", de: a === b ? "=" : x === a ? "A" : "B", n: h.n[r] ?? null, k: h.k[r] ?? null });
        const otro = x === a ? b : a;
        if (a !== b && otro) latentes.push(`${r.replace(/_/g, " ")}: ${bonito(otro)}`);
      }
    } else {
      const don = de === "A" ? gb : ga, PD = K.plano(don.plano), cuerpoDe = de === "A" ? ga : gb;
      for (const [r, x] of Object.entries(cuerpoDe.alelos)) if (x && !P.ranuras[r]?.fija) ranuras.push({ ranura: r, alelo: bonito(x), de });
      const dd = de === "A" ? "B" : "A";
      for (const inj of h.injertos || []) ranuras.push({ ranura: inj.ranura, alelo: bonito(inj.alelo), de: dd, injerto: true });
      const fuera = new Set([...(h.injertos || []), ...(h.latentes || [])].map((i) => i.ranura));
      for (const inj of h.latentes || []) latentes.push(`${inj.ranura.replace(/_/g, " ")}: ${bonito(inj.alelo)} (domina ninguno: saldría en la 2.ª generación)`);
      for (const [r, x] of Object.entries(don.alelos)) {
        const R2 = PD.ranuras[r];
        if (!x || !R2 || R2.fija || fuera.has(r)) continue;
        latentes.push(`${r.replace(/_/g, " ")}: ${bonito(x)}`);
      }
      latentes.push(`plano: ${PD.plano.split(":")[0]} (cuerpo ${bonito(don.cuerpo)})`);
    }
    const c = h.colores || {};
    return { ranuras, latentes, cuerpoDe: de, colores: { base: c.base, second: c.second, patron: c.patron || "liso" },
      color: comp.modo === "mismo" ? this.colorCria(c.base, ga.colores.base, gb.colores.base) : `paleta de ${de}` };
  }

  // ---------------------------------------------------------------- pintar la página
  pintar() {
    if (!this.raiz) return;
    const el = this.el, st = this.st, motor = st.motor, gen = this.linaje.length + 1;
    const chip = (c) => (Array.isArray(c) ? el("i", { class: "cz-chip", style: `background:${GN.toHex(c)}`, title: GN.toHex(c) }) : null);
    const sx = (c) => (motor && c.sexo ? el("span", { class: "cz-sexo", title: c.sexo }, SIMBOLO[c.sexo] || c.sexo) : null);
    // líneas que solo da el motor: portadora, mutaciones y recombinación (lo que no se dibuja se cuenta aparte)
    const lista = (items, max, corta) => {
      const vis = items.filter((x) => x.visible), ve = vis.slice(0, max), mas = vis.length - ve.length, resto = items.length - vis.length;
      return (ve.length ? ve.map(corta).join(" · ") : items.length ? "" : "ninguna") + (mas ? ` · +${mas} más` : "") + (resto ? `${ve.length ? " · " : ""}+${resto} en genes que no se dibujan` : "");
    };
    const recomb = (gs) => ["A", "B"].map((k) => { const l = gs.filter((x) => x.de === k); return l.length ? `de ${k}, crom. ${l.map((x) => x.crom).join(", ")}` : ""; }).filter(Boolean).join(" · ");
    const lineasMotor = (c) => {
      const I = c.info;
      if (!I?.motor) return [];
      const tp = I.portadora.map((x) => `${x.nombre} (gen ${x.gen}): se ve ${x.ve}; oculto: ${x.oculto}`).join("\n");
      const tm = I.mutaciones.map((x) => x.texto).join("\n");
      return [
        el("div", { class: "cz-lat cz-port", title: "Genes con un alelo recesivo oculto por dominancia: reaparece al cruzar dos portadoras\n" + tp },
          el("b", {}, `Portadora (${I.portadora.length}): `), lista(I.portadora, 6, (x) => `${x.nombre.toLowerCase()}: ${corto(x.oculto, 38)}`),
          I.atavismo ? el("em", {}, ` · atavismo en ${I.atavismo.nombre.toLowerCase()} (gen ${I.atavismo.gen}): se expresa el recesivo`) : null),
        el("div", { class: "cz-lat cz-mut", title: "Mutaciones de esta cría: gen, copia (de A o de B) y alelo\n" + tm },
          el("b", {}, `Mutaciones (${I.mutaciones.length}): `), lista(I.mutaciones, 5, (x) => corto(x.texto.replace(/ \(gen (\d+), copia de ([AB])\)/, " [$2]"), 60))),
        I.gametos.length ? el("div", { class: "cz-lat cz-rec", title: "Cromosomas del gameto de cada progenitor que llegan recombinados (hasta el corte, uno de sus dos juegos; después, el otro)\n"
          + I.gametos.map((x) => `cromosoma ${x.crom} (${x.nombre}) de ${x.de}: corte en el gen ${x.gen}`).join("\n") },
          el("b", {}, "Recombinación: "), recomb(I.gametos)) : null,
        I.sinPieza.length ? el("div", { class: "cz-lat cz-falta" }, el("b", {}, "Sin pieza de pez: "), I.sinPieza.join(", "), " — el motor no monta piezas de montaje en un pez: no se dibuja nada en su sitio.") : null,
      ];
    };
    const celda = (c) => {
      const cria = c.rol === "cria";
      const e = c.e, col = cria ? c.info.colores : c.pez ? GN.coloresCrudos(c.pez) : c.g?.colores || {};
      const titulo = cria ? `Cría ${c.i + 1}` : `${c.rol} · ${e ? e.nombre : c.ind?.nombre || ""}`;
      const inj = (c.g?.injertos || []).length;
      const sub = cria ? (c.noDibuja ? "no se dibuja" : c.pez ? "pez" : `${c.info.cuerpoDe === "=" ? "mismo cuerpo en A y B" : "cuerpo de " + c.info.cuerpoDe}${inj ? " · " + inj + " injertos" : ""}`)
        : `${c.pez ? "pez" : e ? e.plano || "" : c.g?.plano || ""}${c.m ? " · " + c.m.pose : ""}`;
      const elegida = cria && motor ? (this.sel.A === c.i ? "A" : this.sel.B === c.i ? "B" : null) : null;
      const d = el("div", { class: "cz-celda cz-" + (cria ? "cria" : "prog") + (elegida ? " cz-elegida-" + elegida : ""), "data-i": String(this.cel.indexOf(c)) },
        el("div", { class: "cz-arte" }, c.noDibuja ? el("p", { class: "cz-nodib" }, el("b", {}, "No se dibuja. "), c.noDibuja) : null),
        el("div", { class: "cz-pie" },
          el("div", { class: "cz-tit" }, el("b", {}, titulo), sx(c), el("small", {}, sub), el("span", { class: "cz-chips" }, chip(col.base), chip(col.second))),
          cria ? el("div", { class: "cz-ranuras" }, ...this.chips(c).map((r) => el("span", { class: "cz-r cz-de-" + (r.de === "=" ? "ig" : r.de === "?" ? "nn" : r.de) + (r.injerto ? " cz-inj" : "") + (r.mut ? " cz-mutada" : "") + (r.nuevo ? " cz-nuevo" : "") + (r.sinDibujo ? " cz-sindib" : ""), title: r.titulo },
            el("i", {}, r.de === "AB" ? "±" : r.de), r.texto, r.nuevo ? el("em", {}, " ↺") : null, r.mut ? el("sup", { title: "El gen de esta ranura ha mutado en esta cría" }, "✱") : null))) : null,
          cria ? el("div", { class: "cz-lat", title: "Copias que la cría lleva sin expresar" }, el("b", {}, "Latente: "), c.info.latentes.length ? c.info.latentes.join(" · ") : "nada") : null,
          ...(cria ? lineasMotor(c) : []),
          cria ? el("div", { class: "cz-col" }, el("b", {}, "Color: "), `${c.info.color}${c.info.colores.patron && c.info.colores.patron !== "liso" ? " · patrón " + c.info.colores.patron : ""}${c.info.visual ? " · " + c.info.visual : ""}`) : null,
          (c.avisos || []).length ? el("div", { class: "cz-lat cz-falta" }, el("b", {}, "Aviso: "), c.avisos.join(" · ")) : null,
          el("div", { class: "cz-bot" },
            c.scene ? el("button", { class: "boton", onclick: () => this.abrir(c) }, c.pez ? "Abrir en Criatura" : "Abrir en Galería") : null,
            cria ? el("button", { class: "boton", onclick: () => this.guardar(c) }, "Guardar ficha") : null,
            cria && motor ? el("span", { class: "cz-elige", title: "Elegir esta cría como progenitor de la siguiente generación" },
              el("button", { class: "boton cz-eA" + (elegida === "A" ? " on" : ""), "aria-pressed": String(elegida === "A"), onclick: () => this.elegir("A", c.i) }, "→ A"),
              el("button", { class: "boton cz-eB" + (elegida === "B" ? " on" : ""), "aria-pressed": String(elegida === "B"), onclick: () => this.elegir("B", c.i) }, "→ B")) : null)));
      return d;
    };
    const A = this.cel.find((c) => c.rol === "A"), B = this.cel.find((c) => c.rol === "B");
    const crias = this.cel.filter((c) => c.rol === "cria");
    const tq = this.tanques().find((t) => t.id === st.tanque);
    const centro = el("div", { class: "cz-centro" },
      el("div", { class: "cz-x" }, "×"),
      el("div", { class: "cz-tq" }, `${tq?.fantasia ? "Fantasía " + st.tanque.slice(1) : "Tanque " + st.tanque}${tq?.nombre ? " · " + tq.nombre : ""}`),
      this.modo && this.modo.modo !== "incompatible" ? el("p", { class: "cz-modo" }, this.modo.texto) : null,
      this.color ? el("p", { class: "cz-modo" }, this.color.texto) : null,
      ...(this.notas || []).map((t) => el("p", { class: "cz-modo cz-nota" + (/^Límite/.test(t) ? " cz-limite" : "") }, t)),
      el("p", { class: "cz-tenue", id: "cz-camada-n" }, motor ? `generación ${gen} · semilla ${st.semilla}` : `camada n.º ${st.semilla} · herencia simplificada`));
    const aviso = this.avisoTxt ? el("div", { class: "cz-aviso cz-" + this.avisoTxt.tipo },
      el("b", {}, this.avisoTxt.tipo === "incompatible" ? "No pueden criar en este tanque. " : "No se puede dibujar este cruce. "), this.avisoTxt.texto) : null;
    // siguiente generación: dos crías de la camada pasan a ser los progenitores
    const nomSel = (k) => (this.sel[k] == null ? "—" : `cría ${this.sel[k] + 1} ${SIMBOLO[crias[this.sel[k]]?.sexo] || ""}`);
    const linaje = this.linaje.map((p, i) => `G${i + 1}: tanque ${p.tanque}, semilla ${p.semilla}, crías ${p.crias[0]} × ${p.crias[1]}`).join(" → ");
    const barra = motor ? el("div", { class: "cz-gen" },
      el("b", {}, `Generación ${gen}`),
      el("span", { class: "cz-gen-txt" }, crias.length ? `Elige dos crías con «→ A» y «→ B» para cruzarlas: A = ${nomSel("A")}, B = ${nomSel("B")}.` : ""),
      el("button", { class: "boton primario", id: "cz-sig", disabled: this.sel.A == null || this.sel.B == null, title: "Cruza las dos crías elegidas: en la segunda generación reaparecen los recesivos y los injertos latentes",
        onclick: () => this.siguienteGeneracion() }, "Siguiente generación"),
      gen > 1 ? el("button", { class: "boton", id: "cz-ant", onclick: () => this.poner({ anterior: true }) }, "Generación anterior") : null,
      gen > 1 ? el("button", { class: "boton", id: "cz-esp", onclick: () => this.poner({ generacion: 1 }) }, "Volver a las especies") : null,
      linaje ? el("span", { class: "cz-linaje", title: "Con estas semillas y estas crías se repite el linaje: lab.cruce({a, b, linaje: lab.cruceEstado().linaje, tanque, semilla})" }, linaje) : null) : null;
    this.raiz.replaceChildren(
      el("div", { class: "cz-padres" }, A ? celda(A) : null, centro, B ? celda(B) : null),
      el("div", { class: "cz-camada" }, barra, aviso, crias.length ? el("div", { class: "cz-crias" }, ...crias.map(celda)) : null));
    this.pintarPoses();
    const sem = this.panel?.querySelector("#cz-semilla");
    if (sem && document.activeElement !== sem) sem.value = st.semilla;
    const m = this.panel?.querySelector("#cz-medida");
    if (m && this.medida) m.textContent = `Camada generada en ${this.medida.generar_ms} ms (${this.medida.criaturas} criaturas, ${this.medida.piezas} piezas)` + (this.medida.datos_ms > 1 ? `; datos de las familias${motor ? " y del motor" : ""} leídos en ${this.medida.datos_ms} ms` : "") + ".";
  }

  /**
   * Etiquetas de los alelos heredados por ranura: una por ranura con su procedencia (A, B); las que son iguales en los dos
   * progenitores van juntas en una («=»), y en una quimera las ranuras propias del cuerpo van con él y los injertos aparte.
   */
  chips(c) {
    const rs = c.info.ranuras, nom = (r) => r.ranura.replace(/_/g, " ");
    const det = (r) => `${nom(r)}: ${r.alelo}${r.n ? " · " + r.n + " repeticiones" : ""}${r.k ? " · talla ×" + r.k : ""}`;
    const deTxt = (r) => (r.de === "AB" ? "A y B" : r.de === "?" ? "ninguna de las dos copias tal cual" : r.de);
    const uno = (r) => ({ de: r.de, injerto: r.injerto, mut: r.mut, nuevo: r.nuevo, sinDibujo: r.sinDibujo, texto: `${nom(r)}: ${r.alelo}${r.sinDibujo ? " (no se dibuja)" : ""}`,
      titulo: det(r) + (r.gen ? " · gen " + r.gen : "") + (r.injerto ? " · injerto de " + deTxt(r) : r.de === "=" ? " · las dos copias iguales" : " · de " + deTxt(r)) + (r.mut ? " · gen mutado en esta cría" : "") + (r.atavismo ? " · atavismo" : "")
        + (r.nuevo ? "\nNo lo muestra ninguno de los dos progenitores: reaparece un recesivo que llevaban oculto, o es una mutación" : "")
        + (r.sinDibujo ? "\nLa cría lo expresa, pero no se dibuja: " + r.sinDibujo : "") });
    const out = [];
    if (c.info.motor ? c.info.quimera : this.modo?.modo === "quimera") {
      const propias = rs.filter((r) => !r.injerto && !r.sinDibujo);
      if (!propias.length) return rs.map(uno);
      out.push({ de: propias[0].de, mut: propias.some((r) => r.mut), texto: `cuerpo: ${propias[0].alelo}${propias.length > 1 ? " · con su " + propias.slice(1).map(nom).join(", ") : ""}`,
        titulo: "Cuerpo y ranuras propias (de " + propias[0].de + "):\n" + propias.map(det).join("\n") });
      out.push(...rs.filter((r) => r.injerto || r.sinDibujo).map(uno));
      return out;
    }
    out.push(...rs.filter((r) => r.de !== "=" || r.nuevo || r.sinDibujo).map(uno));
    const ig = rs.filter((r) => r.de === "=" && !r.nuevo && !r.sinDibujo);
    if (ig.length) out.push({ de: "=", mut: ig.some((r) => r.mut), texto: ig.map(nom).join(", "), titulo: (c.info.motor ? "Las dos copias son iguales:\n" : "Igual en los dos progenitores:\n") + ig.map(det).join("\n") });
    return out;
  }

  abrir(c) {
    if (c.pez) return this.abrirG(c.pez);
    const t = c.rol === "cria" ? `Cría ${c.i + 1} · ${this.ficha(this.st.a)?.nombre} × ${this.ficha(this.st.b)?.nombre} · ${c.m.plano} · ${c.m.pose}` : `${c.e ? c.e.nombre : c.ind?.nombre} · montaje generado de su genotipo · ${c.m.pose}`;
    this.abrirMontaje(c.m, t);
  }
  /** Ficha de una cría: pez → formato de kit/especies con `genes_lab`; montaje → ficha con `forma` (el genotipo) y el montaje generado. */
  fichaCria(c) {
    const ea = this.ficha(this.st.a), eb = this.ficha(this.st.b);
    // del motor: además de la ficha o la forma, el genoma entero (dos copias por gen) y cómo se llegó a él
    const motor = c.genoma ? { genoma: c.genoma, cruce: { motor: "app/motor", tanque: this.st.tanque, semilla: this.st.semilla, serie: c.i, generacion: this.linaje.length + 1,
      linaje: this.linaje.map((p) => ({ tanque: p.tanque, semilla: p.semilla, crias: p.crias })), mutaciones: c.registro?.mutaciones || [] } } : {};
    if (c.pez && c.ficha) return { ...c.ficha, id: c.pez.id, nombre: `Cría de ${ea.nombre} × ${eb.nombre}`, sexo: c.sexo, progenitores: [ea.id, eb.id], tanque: this.st.tanque, ...motor };
    if (c.pez) return { ...GN.toFicha(this.cat, c.pez), progenitores: [ea.id, eb.id], tanque: this.st.tanque };
    if (!c.m) return { id: this.idCria(c.i), nombre: `Cría de ${ea.nombre} × ${eb.nombre}`, tanque: this.st.tanque, progenitores: [ea.id, eb.id], nota: "El Laboratorio no puede dibujarla: " + (c.noDibuja || ""), ...motor };
    const g = c.g, m = c.m;
    return { id: m.id, nombre: `Cría de ${ea.nombre} × ${eb.nombre}`, plano: m.plano, tanque: this.st.tanque, progenitores: [ea.id, eb.id], ...motor,
      cm: Math.round(Math.sqrt((+ea.cm || 10) * (+eb.cm || 10)) * 10) / 10, colores: g.colores,
      forma: { plano: g.plano, cuerpo: g.cuerpo, alelos: g.alelos, n: g.n, k: g.k, cuerpo_k: g.cuerpo_k, injertos: g.injertos || [], latentes: g.latentes || [], plantilla: g.plantilla, bases: g.bases },
      montaje_generado: { id: m.id, plano: m.plano, pose: m.pose, piezas: m.piezas, colores: m.colores, ...("suelo" in m ? { suelo: m.suelo } : {}) },
      nota: "Generada en la vista Cruce del Laboratorio. `forma` es el genotipo de forma (kit/FORMA_PLANOS.md); `montaje_generado`, el montaje que da en la pose abierta." };
  }
  guardar(c) {
    const f = this.fichaCria(c);
    this.descargar([f], f.id + ".json");
    this.aviso(`Ficha guardada: ${f.id}.json`, "info");
  }

  // ---------------------------------------------------------------- dibujo (lo llama el bucle de main.js)
  /** Dibuja las criaturas en el lienzo, cada una en el hueco de su celda. → piezas que esperan textura */
  dibujar(fr, dpr) {
    if (!this.raiz || this.raiz.hidden) return 0;
    const gl = this.gl, cr = gl.canvas.getBoundingClientRect(), gr = this.raiz.getBoundingClientRect();
    let pend = this.ocupado ? 1 : 0;
    for (const d of this.raiz.querySelectorAll(".cz-celda")) {
      const c = this.cel[+d.dataset.i];
      if (!c || !c.scene) continue;
      const r = d.firstChild.getBoundingClientRect();
      if (r.bottom < gr.top || r.top > gr.bottom) continue;
      const x = (r.left - cr.left) * dpr, y = (cr.bottom - r.bottom) * dpr, w = r.width * dpr, h = r.height * dpr;
      const top = Math.min(cr.bottom - Math.max(r.top, gr.top), cr.bottom - cr.top) * dpr;
      const bot = Math.max(cr.bottom - Math.min(r.bottom, gr.bottom), 0) * dpr;
      if (top - bot < 2 || w < 4 || h < 4) continue;
      const s = c.scene, b = s.bounds;
      const bw = Math.max(0.05, b[2] - b[0]), bh = Math.max(0.05, b[3] - b[1] + s.wave.amp * 2);
      const cam = { cx: (b[0] + b[2]) / 2, cz: (b[1] + b[3]) / 2, scale: Math.min(w / (bw * 1.14), h / (bh * 1.14)) };
      const vp = [Math.round(x), Math.round(y), Math.round(w), Math.round(h)];
      pend += gl.drawScene(s, vp, cam, fr, [vp[0], Math.round(bot), vp[2], Math.round(top - bot)]);
    }
    return pend;
  }

  /** Para pruebas y para la consola (lab.cruceEstado()). */
  estado() {
    return { ...this.st, modo: this.modo?.modo || null, aviso: this.avisoTxt, poses: this.poses || [], color: this.color, medida: this.medida,
      sinMotor: this.sinMotor, notas: this.notas || [], generacion: this.linaje.length + 1, elegidas: { ...this.sel },
      linaje: this.linaje.map((p) => ({ tanque: p.tanque, semilla: p.semilla, crias: p.crias })),
      criaturas: this.cel.map((c) => ({ rol: c.rol, i: c.i, pez: !!c.pez, piezas: c.scene?.items.length || 0, pose: c.m?.pose, plano: c.m?.plano || (c.pez ? "pez" : null),
        cuerpo: c.g?.cuerpo || c.pez?.arquetipo, alelos: c.g?.alelos, injertos: (c.g?.injertos || []).map((i) => i.ranura), latentes: c.info?.latentes,
        base: c.info?.colores?.base || c.g?.colores?.base, color: c.info?.color, avisos: [...(c.scene?.warnings || []), ...(c.avisos || [])],
        ...(c.genoma ? { sexo: c.sexo, familia: c.F?.familia ?? null, planoDoc: c.F?.plano ?? null, noDibuja: c.noDibuja || null, sinPieza: c.info?.sinPieza || [],
          ranuras: (c.info?.ranuras || []).map((r) => ({ ranura: r.ranura, alelo: r.alelo, de: r.de, ...(r.injerto ? { injerto: true } : {}), ...(r.mut ? { mut: true } : {}), ...(r.nuevo ? { nuevo: true } : {}), ...(r.sinDibujo ? { sinDibujo: r.sinDibujo } : {}) })),
          portadora: (c.info?.portadora || []).map((x) => ({ gen: x.gen, nombre: x.nombre, ve: x.ve, oculto: x.oculto })),
          mutaciones: (c.info?.mutaciones || []).map((x) => ({ gen: x.gen, copia: x.de, texto: x.texto })),
          recombinacion: c.info?.gametos || [], visual: c.info?.visual || "" } : {}) })) };
  }
}

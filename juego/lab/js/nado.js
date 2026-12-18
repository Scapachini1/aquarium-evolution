// Nado: qué onda mueve a cada criatura y cómo se ve según la pose. Diseño completo en kit/NADO.md; la tabla que
// sale de estas reglas, criatura a criatura, está en kit/refs/nado_especies.json (la escribe lab/nado_auditar.mjs).
//
// Dos preguntas distintas:
//   1. MODO (anatómico): ¿qué parte del animal empuja y en qué eje? lateral, vertical, aleteo, aletas, remo,
//      chorro, cilios, caminar, sesil, deriva.
//   2. PANTALLA: con la vista de esa pose (perfil, cenital, frontal), ¿la onda del cuerpo se ve como desplazamiento
//      en el plano de la pantalla («plano», el sombreador de siempre) o va hacia la cámara y hacia el fondo
//      («fondo»: acortamiento, giro de las normales y un resto de vertical; variante LAT de los sombreadores)?
// Este módulo no depende del DOM ni de WebGL: se puede importar desde node.

/** Modos anatómicos. `hecho`: tiene dibujo propio; si no, se dibuja como hasta ahora (onda suave en el plano).
 *  lateral y vertical son ondas del cuerpo (ondaMontaje); los demás, movimiento por piezas (MOV, movMontaje). */
export const MODOS = {
  lateral: { nombre: "onda lateral del cuerpo y la cola (de lado a lado)", hecho: true },
  vertical: { nombre: "onda dorsoventral (de arriba abajo)", hecho: true },
  aleteo: { nombre: "aleteo de alas o aletas pectorales", hecho: true },
  aletas: { nombre: "ondulación de aletas con el cuerpo rígido", hecho: true },
  remo: { nombre: "remo de patas o apéndices", hecho: true },
  chorro: { nombre: "chorro o pulsos de campana", hecho: true },
  cilios: { nombre: "cilios o flagelos", hecho: true },
  caminar: { nombre: "camina o repta por el fondo", hecho: true },
  sesil: { nombre: "sésil: no se desplaza", hecho: true },
  deriva: { nombre: "a la deriva", hecho: true },
};

/**
 * Tipos de onda lateral = alelos del gen 64 (tipo de nado) que mueven el cuerpo de lado a lado.
 *   amp   amplitud lateral en el pedúnculo de un pez (u = 1), en largos de cuerpo (la real: 0,07–0,10)
 *   ampM  amplitud en la punta de la cola de un montaje (su onda se mide sobre la criatura entera, cola incluida)
 *   ondas ondas completas a lo largo del cuerpo
 *   e0    amplitud en el hocico respecto al pedúnculo (cabeceo)
 *   ex    exponente de la envolvente: 1 = todo el cuerpo, 2 = mitad trasera, 4–5 = casi solo pedúnculo y cola
 *   mc    pendiente de la envolvente detrás del pedúnculo (aleta caudal de los peces): cuanto mayor, más gira la
 *         aleta respecto al cuerpo (es flexible y va retrasada) y más se estrecha a mitad de batida
 */
export const TIPOS = {
  anguila: { gen64: "ondulante de anguila", nombre: "anguiliforme", amp: 0.075, ampM: 0.085, ondas: 1.45, e0: 0.30, ex: 1.0, mc: 1.5 },
  comun: { gen64: "pez común", nombre: "subcarangiforme", amp: 0.100, ampM: 0.150, ondas: 0.85, e0: 0.07, ex: 2.0, mc: 4.5 },
  carangiforme: { gen64: "pez común", nombre: "carangiforme", amp: 0.095, ampM: 0.150, ondas: 0.70, e0: 0.04, ex: 3.0, mc: 5.0 },
  atun: { gen64: "atún", nombre: "tuniforme", amp: 0.085, ampM: 0.140, ondas: 0.55, e0: 0.02, ex: 4.5, mc: 6.0 },
  rigido: { gen64: "rígido", nombre: "ostraciforme", amp: 0.060, ampM: 0.100, ondas: 0.40, e0: 0.0, ex: 8.0, mc: 7.0 },
};
export const TIPOS_ORDEN = ["anguila", "comun", "carangiforme", "atun", "rigido"];

/** Alelos del gen 64 (documento de diseño, tabla de genes) → modo y tipo. */
export const GEN64 = {
  "ondulante de anguila": { modo: "lateral", tipo: "anguila" },
  "pez común": { modo: "lateral", tipo: "comun" },
  "atún": { modo: "lateral", tipo: "atun" },
  "rígido": { modo: "lateral", tipo: "rigido" },
  "raya": { modo: "aletas" },
  "remo pectoral": { modo: "remo" },
  "anal ondulante": { modo: "aletas" },
  "chorro": { modo: "chorro" },
  "planeo": { modo: "deriva" },
  "deriva": { modo: "deriva" },
  "reptar": { modo: "caminar" },
  "cabeza abajo": { modo: "lateral", tipo: "comun" },
  "vertical": { modo: "lateral", tipo: "rigido" },
  "sésil": { modo: "sesil" },
};

const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ------------------------------------------------------------------ plano pez (fichas con `cuerpo`)
// El tipo sale del cuerpo (y de la cola); gana la primera fila que encaje. Los cuerpos que nadan con una aleta
// (cuchillos, anguila eléctrica: anal ondulante) llevan el cuerpo rígido y el modo «aletas» (movPez).
const CUERPO_TIPO = [
  [/anguila_electrica|cuchillo/, "rigido", "anal ondulante"],
  [/navaja/, "rigido", "vertical"],
  [/globoso|blobfish|lumpo/, "rigido", "rígido"],
  [/anguiliforme|pez_lobo|vibora|arowana/, "anguila", "ondulante de anguila"],
  [/torpedo/, "atun", "atún"],
  [/alto|disco|oval|romboidal|hacha|hoja/, "carangiforme", "pez común"],
];
/** {modo, tipo, gen64} de una ficha de pez. `ficha.nado` (alelo del gen 64 o tipo) manda si está. */
export function nadoPez(ficha) {
  const f = ficha || {};
  if (f.nado) {
    const k = sinTildes(f.nado);
    if (TIPOS[k]) return { modo: "lateral", tipo: k, gen64: TIPOS[k].gen64, regla: "ficha" };
    const al = Object.keys(GEN64).find((a) => sinTildes(a) === k);
    if (al) return { tipo: "rigido", ...GEN64[al], gen64: al, regla: "ficha" };
  }
  const cuerpo = String(f.cuerpo || f._cuerpo || "").split("__")[0];
  // el alelo que da el cuerpo puede no ser lateral (cuchillos: anal ondulante → modo «aletas», movPez); `tipo` queda
  // como onda lateral de reserva
  for (const [re, tipo, gen64] of CUERPO_TIPO) if (re.test(cuerpo)) return { modo: GEN64[gen64]?.modo || "lateral", tipo, gen64, regla: "cuerpo" };
  if (/lunada/.test(f.cola || "")) return { modo: "lateral", tipo: "carangiforme", gen64: "pez común", regla: "cola" };
  return { modo: "lateral", tipo: "comun", gen64: "pez común", regla: "plano" };
}

// ------------------------------------------------------------------ montajes
// Reglas por plano: se comparan con «plano · id» sin tildes y gana la PRIMERA que encaje (lo específico arriba).
const R = (re, modo, tipo = null) => [re, { modo, tipo }];
export const REGLAS = [
  // fantasía que no sigue a su nombre
  R(/golem|hidra marina/, "caminar"),
  // peces y afines de cuerpo flexible: baten de lado a lado
  R(/anguila|agnato|serpiente/, "lateral", "anguila"),
  R(/tiburon|eugeneodonte|ictiodectiforme|placodermo|ostracodermo|tetrapodomorfo|biomecanico/, "lateral", "comun"),
  R(/cocodrilo|reptil|leviatan/, "lateral", "carangiforme"),
  R(/anfibio/, "lateral", "anguila"),
  R(/lofiforme/, "lateral", "rigido"),
  R(/sarcopterigio/, "lateral", "anguila"),
  // aletas que ondulan con el cuerpo rígido
  R(/raya|singnatido|tetraodontiforme|pez luna|heteropodo|anomalocarido|opabinido/, "aletas"),
  R(/quimera|mariposa de mar|liebre de mar/, "aleteo"),
  // mamíferos: cola horizontal (cetáceos, sirenios) y nutrias, onda dorsoventral
  // (los peces planos nadan tumbados: su onda, lateral para ellos, es vertical para quien mira)
  R(/cetaceo|sirenio|nutria|sanguijuela|quetognato|dragon marino|pez plano/, "vertical"),
  R(/pinnipedo/, "lateral", "carangiforme"),
  R(/mamifero/, "remo"),
  // aves
  R(/ave buceadora/, "aleteo"),
  R(/(^|[^a-z])pato([^a-z]|$)|gaviota/, "remo"),
  R(/ave pescadora/, "aleteo"),
  R(/ave zancuda|ave limicola/, "caminar"),
  R(/tortuga/, "remo"),
  // artrópodos
  R(/gamba|krill|anfipodo|camaron|branquiopodo|copepodo|ostracodo|remipedo|estomatopodo|insecto|euripterido/, "remo"),
  R(/cirripedo/, "sesil"),
  R(/crustaceo|cangrejo|isopodo|pantopodo|trilobite|lobopodo|wiwaxido|tardigrado/, "caminar"),
  // moluscos
  R(/cefalopodo|amonites|belemnites|ortocono/, "chorro"),
  R(/molusco con concha|nudibranquio|quiton/, "caminar"),
  // gusanos
  R(/gusano marino/, "lateral", "anguila"),
  // equinodermos, sésiles y plancton
  R(/estrella|erizo|ofiura|pepino/, "caminar"),
  R(/coral|esponja|anemona|ascidia|braquiopodo|briozoo|polipo|crinoideo/, "sesil"),
  R(/medusa|salpa|pirosoma|espectro/, "chorro"),
  R(/ctenoforo|microorganismo|rotifero|placozoo|larvaceo/, "cilios"),
  R(/sifonoforo|burbuja|cristal|etapa/, "deriva"),
];

/** Excepciones a mano por id de montaje (sin la pose): corrigen el modo o el tipo que daría el plano. */
export const EXCEPCIONES = {
  // tiburones: los lámnidos baten casi solo la cola; los de fondo ondulan todo el cuerpo
  marrajo: { tipo: "atun" }, tiburon_blanco: { tipo: "atun" }, megalodon: { tipo: "atun" },
  tiburon_zorro: { tipo: "carangiforme" }, tiburon_ballena: { tipo: "carangiforme" }, tiburon_martillo: { tipo: "carangiforme" },
  tiburon_anguila: { tipo: "anguila" }, tiburon_bambu: { tipo: "anguila" }, tiburon_cebra: { tipo: "anguila" },
  tiburon_alfombra: { tipo: "anguila" },
  xiphactinus: { tipo: "carangiforme" }, dunkleosteus: { tipo: "carangiforme" },
  // rayas con cola de tiburón: empujan con la cola, no con el disco
  pez_guitarra: { modo: "lateral", tipo: "comun" }, pez_sierra: { modo: "lateral", tipo: "comun" },
  torpedo: { modo: "lateral", tipo: "comun" },
  raya_manta: { modo: "aleteo" },
  // lofiformes que caminan sobre las aletas
  pez_murcielago: { modo: "caminar" }, pez_sapo: { modo: "caminar" }, pez_sargazo: { modo: "caminar" },
  celacanto: { modo: "remo" },
  // reptiles marinos
  ictiosaurio: { tipo: "atun" }, plesiosaurio: { modo: "aleteo" }, pliosaurio: { modo: "aleteo" },
  // anfibios: las ranas y los sapos nadan a patadas; el renacuajo lleva la cabeza rígida
  rana: { modo: "remo" }, rana_enana: { modo: "remo" }, rana_surinam: { modo: "remo" }, rana_titicaca: { modo: "remo" },
  sapo: { modo: "remo" }, renacuajo: { tipo: "comun" },
  // pinnípedos: las focas y la morsa barren las aletas traseras; los otáridos vuelan con las delanteras
  leon_marino: { modo: "aleteo" }, lobo_fino: { modo: "aleteo" },
  // aves buceadoras que reman con las patas
  gaviota_vuelo: { modo: "aleteo" },
  cormoran_buceando: { modo: "remo" }, cormoran_no_volador: { modo: "remo" }, zampullin_buceando: { modo: "remo" },
  // tortugas marinas: vuelo con las aletas delanteras
  tortuga_boba: { modo: "aleteo" }, tortuga_laud: { modo: "aleteo" }, tortuga_marina: { modo: "aleteo" },
  // crustáceos e insectos
  cangrejo_nadador: { modo: "remo" }, galera_mantis: { modo: "caminar" }, triops: { modo: "remo" },
  larva_mosquito: { modo: "lateral", tipo: "anguila" }, larva_libelula: { modo: "caminar" },
  larva_friganea: { modo: "caminar" }, ninfa_plecoptero: { modo: "caminar" }, escorpion_de_agua: { modo: "caminar" },
  camaron_pistola: { modo: "caminar" }, synalpheus: { modo: "caminar" },
  // moluscos
  pulpo_dumbo: { modo: "aleteo" }, calamar_vampiro: { modo: "aleteo" },
  vieira: { modo: "chorro" }, caracol_violeta: { modo: "deriva" }, dragon_azul: { modo: "deriva" },
  bailarina_espanola: { modo: "vertical" },
  almeja_gigante: { modo: "sesil" }, berberecho: { modo: "sesil" }, bivalvo_almeja: { modo: "sesil" }, mejillon: { modo: "sesil" },
  nacra: { modo: "sesil" }, navaja: { modo: "sesil" }, nayade: { modo: "sesil" }, ostra_acesta: { modo: "sesil" },
  // gusanos: tubícolas y de madriguera no nadan; el plano ondula los bordes
  gusano_arbol_navidad: { modo: "sesil" }, gusano_plumero: { modo: "sesil" }, gusano_tubo_gigante: { modo: "sesil" },
  gusano_pompeya: { modo: "sesil" }, gusano_arena: { modo: "sesil" }, gusano_bobbit: { modo: "sesil" },
  gusano_plano_policlado: { modo: "aletas" }, nemertino: { modo: "caminar" },
  // equinodermos y plancton
  crinoideo_comatula: { modo: "aleteo" }, medusa_invertida: { modo: "chorro" },
  carabela_portuguesa: { modo: "deriva" }, velella: { modo: "deriva" }, sifonoforo_cadena: { modo: "chorro" },
  vorticella: { modo: "sesil" }, stentor: { modo: "sesil" }, ameba: { modo: "caminar" },
  diatomea_centrica: { modo: "deriva" }, diatomea_pennada: { modo: "deriva" }, cianobacteria: { modo: "deriva" },
  cianobacteria_filamento: { modo: "deriva" }, cocolitoforo: { modo: "deriva" }, radiolario: { modo: "deriva" },
  foraminifero: { modo: "deriva" }, hidra: { modo: "aleteo" },
};

/**
 * Vista con la que está dibujado un montaje cuando no es la que dice su pose. Clave: id completo (con @pose).
 *   cenital  visto desde arriba, o dibujado serpenteando en el plano de la pantalla (la onda lateral ya se ve)
 *   perfil   de lado
 */
export const VISTAS = {
  anaconda: "cenital", culebra_agua: "cenital", serpiente_marina: "cenital", "anguila_jardinera@nado": "cenital",
  tomopteris: "cenital", gusano_de_fuego: "cenital", quetognato: "cenital", rape_costero: "cenital",
  ostracodermo: "cenital", pez_guitarra: "cenital", "torpedo@nado": "cenital",
};

export const baseId = (id) => String(id || "").split("@")[0];

/** Vista de un montaje: la de la tabla VISTAS o la de su pose (planta = cenital, frente = frontal, resto = perfil). */
export function vistaDe(id, pose) {
  if (VISTAS[id]) return VISTAS[id];
  return pose === "planta" ? "cenital" : pose === "frente" ? "frontal" : "perfil";
}

/**
 * Cómo se dibuja la onda del cuerpo de un modo con una vista y una pose.
 *   "fondo"  la onda va hacia la cámara: acortamiento + luz (variante LAT)
 *   "plano"  la onda se ve en el plano de la pantalla (sombreador de siempre)
 */
export function pantallaDe(modo, vista, pose) {
  if (pose === "reposo" || pose === "posado") return "plano";   // quieta: solo respira (como hasta ahora)
  if (vista === "frontal") return "plano";                      // de frente: sin regla propia todavía
  if (modo === "lateral") return vista === "cenital" ? "plano" : "fondo";
  if (modo === "vertical") return vista === "cenital" ? "fondo" : "plano";
  return "plano";                                               // los demás modos: como hasta ahora
}

/** Clasificación de un montaje: {modo, tipo, vista, pose, pantalla, regla}. `mon` = {id, plano, pose}. */
export function nadoMontaje(mon) {
  const id = String(mon?.id || ""), b = baseId(id);
  const pose = mon?.pose || (id.includes("@") ? id.split("@")[1] : "nado");
  const txt = sinTildes(`${mon?.plano || ""} · ${b}`);
  let modo = "deriva", tipo = null, regla = "sin regla";
  for (const [re, c] of REGLAS) if (re.test(txt)) { modo = c.modo; tipo = c.tipo; regla = "plano"; break; }
  const ex = EXCEPCIONES[b];
  if (ex) {
    if (ex.modo && ex.modo !== modo) { modo = ex.modo; tipo = ex.tipo || null; } else if (ex.tipo) tipo = ex.tipo;
    regla = "excepción";
  }
  if (modo === "lateral" && !tipo) tipo = "comun";
  if (modo === "vertical" && !tipo) tipo = "comun";
  if (modo !== "lateral" && modo !== "vertical") tipo = null;
  const vista = vistaDe(id, pose);
  return { modo, tipo, vista, pose, pantalla: pantallaDe(modo, vista, pose), regla: VISTAS[id] ? regla + " + vista" : regla };
}

// ------------------------------------------------------------------ parámetros de la onda «fondo» (uOndaEje)
/** Ajustes globales de la onda lateral vista de perfil. Se pueden tocar en caliente desde la consola (lab.onda). */
export const AJUSTE = {
  gan: 1,        // multiplica la amplitud lateral de todos los tipos
  fv: 0.045,     // fracción de la onda lateral que se deja como desplazamiento vertical (para que no parezca rígido)
  persp: 0.35,   // perspectiva: lo que se acerca a la cámara crece (por largo de cuerpo de desplazamiento)
  aleta: 0.3,    // lo que queda del aleteo vertical de la aleta caudal (el resto pasa a giro: luz que la recorre)
  luz: 1.3,      // realce del giro de las normales (1 = el giro real del tramo)
  ritmo: 1,      // 1 = el ritmo depende del tamaño de la especie (ritmoDe); 0 = todas al mismo ritmo (como antes)
};

// ------------------------------------------------------------------ ritmo por tamaño
// Los animales grandes baten más despacio: la frecuencia de todo el nado de una criatura (onda del cuerpo, piezas y
// aleteo de aletas) se multiplica por (cm / ref)^exp, entre min y max. Es un número fijo por escena (scene.ritmo) que
// multiplica la fase al dibujar. Con 30 cm no cambia; 3 cm, ×1,4 (tope); 1 m, ×0,79; 3 m o más, ×0,63–0,6 (tope).
export const RITMO = { ref: 30, exp: -0.2, min: 0.6, max: 1.4 };
/** Multiplicador de frecuencia de una especie de `cm` centímetros de largo (1 si no se sabe). */
export function ritmoDe(cm) {
  if (!AJUSTE.ritmo || !(cm > 0)) return 1;
  return Math.min(RITMO.max, Math.max(RITMO.min, Math.pow(cm / RITMO.ref, RITMO.exp)));
}
// Longitud aproximada (cm) de los montajes del catálogo que no tienen ficha de especie con `cm` (solo para el ritmo:
// el exponente es pequeño y hay topes, así que basta el orden de magnitud). Una ficha con `cm` manda.
export const CM_MONTAJE = {
  aguila_pescadora: 58, amonites: 30, anemona_plumosa: 30, anemona_tubo: 30, anfipodo: 1.5, anomalocaris: 60, arandaspis: 15, argonauta: 20,
  artemia: 1, ascidia: 10, ascidia_colonial: 10, ascidia_corazon: 8, ballena_azul: 2500, ballena_jorobada: 1400, basilosaurio: 1800, belemnites: 30,
  biomecanico: 60, bivalvo_almeja: 5, bothriolepis: 30, braquiopodo: 4, braquiopodo_articulado: 4, briozoo: 10, burbuja: 5, cachalote: 1600,
  calamar_gigante: 1000, camaron_pistola: 4, capibara: 120, caracol_marino_conico: 8, caracola_strombus: 25, castor: 100, celacanto: 180, ceratium: 0.03,
  cianobacteria_filamento: 0.01, cocodrilo: 400, cocolitoforo: 0.001, coral_blando: 40, coral_burbuja: 30, coral_hongo: 20, coral_ramificado: 60, crinoideo_comatula: 20,
  ctenoforo_grosella: 2, cubomedusa: 30, dafnia: 0.3, diatomea_pennada: 0.01, dolar_de_arena: 8, dragon_de_mar_foliado: 30, dragon_marino: 300, dugongo: 300,
  dunkleosteus: 600, erizo_lapicero: 15, espectro: 80, esponja_incrustante: 20, esponja_tubo: 60, esponja_vidrio: 40, estrella_cojin: 25, estrella_corona_espinas: 35,
  etapa_forma_ascendida_aura: 100, euripterido: 100, flamenco: 130, frailecillo: 30, garza_real: 95, gavial: 450, gaviota_vuelo: 60, golem_coral: 200,
  gusano_arbol_navidad: 4, gusano_bobbit: 100, gusano_de_fuego: 15, gusano_plano_policlado: 5, gusano_plumero: 25, hallucigenia: 3, helicoprion: 700, ictiosaurio: 300,
  lamprea_marina: 90, medusa_invertida: 25, megalodon: 1500, mosasaurio: 1200, nipponites: 10, nudibranquio_dorido: 6, nutria_marina_flotando: 130, nutria_rio: 110,
  ofiura: 15, opabinia: 7, ornitorrinco: 50, ortiga_de_mar: 50, ortocono: 300, ostracodermo: 20, pato_zambullido: 55, percebe: 5,
  pez_erizo: 40, pez_erizo_inflado: 40, pez_globo_inflado: 30, pez_guitarra: 100, pez_sapo: 30, pez_vaca: 40, pinguino_buceando: 70, plesiosaurio: 350,
  pliosaurio: 1000, pluma_de_mar: 40, pterygotus: 170, pulpo_anillos_azules: 15, quetognato: 3, radiolario: 0.02, renacuajo: 3, rodaballo: 60,
  salpa: 8, salpa_cadena: 100, ser_cristal: 30, serpiente_marina: 120, tiburon_anguila: 150, tiburon_blanco: 450, tiburon_duende: 350, tiburon_sierra: 130,
  tiktaalik: 200, tomopteris: 4, trilobite: 8, trilobite_espinoso: 8, triton_liso: 9, varano: 150, vieira: 12, vorticella: 0.01,
  wiwaxia: 4, xiphactinus: 500, zapatero: 1.5, zarapito: 55,
};
const CM = new WeakMap();   // catálogo → {id de especie o «m:» + id de montaje: cm}
/**
 * Longitud real (cm) de la especie de un montaje: `mon.cm` si lo trae; si no, la de la ficha que usa ese montaje (o
 * cualquiera de sus poses); en una cría (`mon.genotipo.de`), la media geométrica de las de sus progenitores. null si no se sabe.
 */
export function cmDe(cat, mon) {
  if (mon?.cm > 0) return mon.cm;
  if (!cat || !Array.isArray(cat.especies)) return null;
  let m = CM.get(cat);
  if (!m) {
    m = new Map();
    for (const e of cat.especies) {
      if (!(e.cm > 0)) continue;
      m.set(e.id, e.cm);
      for (const q of [e.montaje, ...Object.values(e.poses || {})]) if (q && !m.has("m:" + baseId(q))) m.set("m:" + baseId(q), e.cm);
    }
    CM.set(cat, m);
  }
  const b = baseId(mon?.id);
  if (m.has("m:" + b)) return m.get("m:" + b);
  if (m.has(b)) return m.get(b);
  if (CM_MONTAJE[b] > 0) return CM_MONTAJE[b];
  const de = mon?.genotipo?.de;
  if (Array.isArray(de) && de.length) {
    let s = 0, k = 0;
    for (const d of de) { const c = m.get(String(d)) ?? m.get(String(d).replace(/^m:/, "")) ?? m.get("m:" + String(d)) ?? CM_MONTAJE[String(d).replace(/^m:/, "")]; if (c > 0) { s += Math.log(c); k++; } }
    if (k) return Math.exp(s / k);
  }
  return null;
}

/**
 * Parámetros de una escena que bate de lado a lado vista de perfil (scene.onda). `wave` es scene.wave
 * ({xn, len, ...}); y0 la altura del eje del cuerpo.
 */
export function ondaLateral(tipo, wave, { y0 = 0, montaje = false } = {}) {
  const T = TIPOS[tipo] || TIPOS.comun;
  return {
    eje: "lateral", tipo: TIPOS[tipo] ? tipo : "comun",
    amp: (montaje ? T.ampM : T.amp) * wave.len * AJUSTE.gan,
    ondas: T.ondas, e0: T.e0, ex: T.ex, mc: T.mc, fv: AJUSTE.fv, persp: AJUSTE.persp, y0, aleta: AJUSTE.aleta, luz: AJUSTE.luz,
  };
}

/** scene.onda de un pez (buildFish): siempre de perfil, así que su onda lateral va al fondo. */
export function ondaPez(spec, wave) {
  const n = nadoPez(spec);
  if (n.modo !== "lateral") return null;
  return { ...ondaLateral(n.tipo, wave, { y0: 0 }), nado: n };
}

/** scene.onda de un montaje (buildMontaje) o null si su onda se dibuja en el plano (sombreador de siempre). */
export function ondaMontaje(mon, wave, y0 = 0) {
  const n = nadoMontaje(mon);
  if (n.pantalla !== "fondo") return null;
  return { ...ondaLateral(n.tipo, wave, { y0, montaje: true }), nado: n };
}

// ------------------------------------------------------------------ movimiento propio por modo (variante MOV)
// Los modos que no son una onda del cuerpo se dibujan con el cuerpo rígido (cabecea y sube y baja un poco) y las
// piezas que empujan girando alrededor de su anclaje. Qué pieza es qué sale de su ranura (`encaje.slot` de la
// pieza en el catálogo: ala, pata, pata_del, brazos, antena…), no de su nombre. Todo son números fijos por escena
// y por pieza que se suben como uniformes: el sombreador los anima con la fase (kit/NADO.md, «Movimiento propio»).
//
// escena:   f        ciclos por ciclo de nado (1 = 1,1 Hz en el editor)
//           d        fracción del ciclo que dura el golpe (0,5 = simétrico; menos = golpe seco y recobro lento)
//           cabeceo  giro del cuerpo entero, en radianes
//           vaiven   subida y bajada del cuerpo, en largos
//           avance   tirón a lo largo del eje con cada golpe, en largos
//           pulso    contracción de chorro (fracción del ancho); ondasPulso: ondas a lo largo del eje
//           ala      {amp, exp, ondas, lag}: los bordes del cuerpo suben y bajan (manta, raya de disco). amp en
//                    semialtos; visto desde arriba, fracción que se estrecha
//           sesil    vaivén de la copa con la base quieta, en largos; ondasSesil
// piezas:   [ranura, parámetros, id opcional]; gana la primera fila que encaje.
//           giro     amplitud del giro alrededor del anclaje (radianes); signo: "arriba" (las puntas suben a la vez),
//                    "atras" (golpe hacia la cola), "eje" (se cierran hacia el eje: chorro) o 1
//           flex     giro añadido en la punta (la pieza se dobla); lag: retraso de la punta, en radianes
//           acorta   fracción que se acorta a media batida (viene hacia la cámara)
//           f, d     frecuencia y golpe propios (por defecto, los de la escena)
//           fase     desfase fijo; fx: desfase por largo de cuerpo hacia la cola (onda metacronal);
//           alterna  el lado lejano va a contrapié; par: una de cada dos, a contrapié; azar: desfase propio;
//           espejo   la pieza que queda a la izquierda del centro del cuerpo va a contrapié (pares vistos de frente)
//           rizo     {amp, ondas}: onda que recorre la aleta desde su base (fracción de su alto, ondas por largo)
//           suave    resto de la onda suave de siempre (colas de látigo)
//           bate     {hasta, lag, giro}: batido hacia la cámara (alas y aletas vistas de perfil; no desde arriba ni de
//                    frente). La pieza se acorta a lo alto (perpendicular al eje del cuerpo) hasta `hasta` veces su alto
//                    dibujado en el otro extremo de la batida; negativo = pasa al otro lado del cuerpo y enseña su otra
//                    cara. Las dibujadas hacia arriba y las dibujadas hacia abajo van a la vez (nunca se cruzan); lag:
//                    retraso de la punta; giro: lo que queda del giro y la flexión en el plano (×)
//           conHijas parámetros que sustituyen a los de la fila cuando la pieza lleva otras encima (CUELGA, abajo):
//                    una pinza con anémonas o una cabeza con ojos se mueven de verdad, porque sus hijas las siguen.
//                    Una fila que solo tiene `conHijas` no mueve la pieza si no lleva ninguna
const ALA = "ala|alas|pata_del|pectoral|aleta|parapodio";
export const MOV = {
  aleteo: {
    escena: { f: 0.6, d: 0.45, cabeceo: 0.022, vaiven: 0.012 },
    variantes: [
      // aves (pingüinos, frailecillo, gaviota en vuelo…): las alas suben y bajan, es decir, vienen hacia la cámara:
      // se acortan, pasan al otro lado del cuerpo y enseñan su otra cara; casi no giran en el plano
      [/ave |gaviota/, { f: 1.25, cabeceo: 0.012, vaiven: 0.008, piezas: [
        [`^(${ALA})$`, { giro: 0.34, flex: 0.26, lag: 0.9, acorta: 0.1, signo: "arriba", bate: { hasta: -0.6, lag: 0.9, giro: 0.22 } }]] }],
      [/raya/, { f: 0.5, cabeceo: 0.012, vaiven: 0.02, ala: { amp: 0.27, exp: 1.5, ondas: 0.2, lag: 1.1 } }],
      [/cefalopodo|crinoideo|mariposa|liebre/, { f: 0.8, cabeceo: 0.01 }],
      // tortugas marinas, leones marinos, plesiosaurios, quimera: la aleta se acorta al subir (viene hacia la cámara)
      [/tortuga|pinnipedo|reptil marino|plesiosaur|pliosaur|quimera/, { piezas: [
        [`^(${ALA})$`, { giro: 0.34, flex: 0.26, lag: 0.9, acorta: 0.1, fx: 1.4, signo: "arriba", bate: { hasta: 0.3, lag: 0.8, giro: 0.7 } }]] }],
    ],
    // de frente: las dos alas suben y bajan a la vez, reflejadas; el cuerpo no cabecea
    frente: { escena: { cabeceo: 0, vaiven: 0.014 }, piezas: [
      [`^(${ALA})$`, { giro: 0.36, flex: 0.3, lag: 0.9, acorta: 0.06, signo: "arriba" }]] },
    piezas: [
      [`^(${ALA})$`, { giro: 0.34, flex: 0.26, lag: 0.9, acorta: 0.1, fx: 1.4, signo: "arriba" }],
      ["^(pata_tras|pata|pelvica)$", { giro: 0.05, flex: 0.07, lag: 0.8, fase: 1.4, signo: "arriba" }],
      // tortugas marinas: la cabeza acompaña al aleteo (el ojo va encima y la sigue)
      ["^cabeza$", { conHijas: { giro: 0.045, flex: 0.035, lag: 0.7, f: 1, fase: 2.2 } }],
      ["^(cola|caudal)$", { giro: 0.02, flex: 0.04, fase: 2, suave: 1 }],
      ["^(brazo|brazos|cirro)$", { giro: 0.08, flex: 0.3, lag: 1.3, azar: 1 }],
      ["^cuello$", { flex: 0.1, lag: 1, f: 0.5, azar: 1 }],
      ["^(bigotera|filamento|rinoforos|labiales|antena|oreja)$", { flex: 0.06, lag: 1, f: 0.7, azar: 1 }],
    ],
    // visto desde arriba las aletas vienen hacia la cámara: se acortan y barren un poco hacia atrás
    cenital: { giro: 0.4, flex: 0.5, acorta: 2.4, signo: "atras" },
  },
  // remo: golpe hacia atrás seco y recobro lento; cada familia rema a su manera
  remo: {
    escena: { f: 1, d: 0.34, cabeceo: 0.008, vaiven: 0.004 },
    variantes: [
      // peces con el alelo «remo pectoral» del gen 64 (movPez): reman con las pectorales, golpe seco hacia atrás
      [/^gen64 · /, { f: 1.1, d: 0.34, cabeceo: 0.01, vaiven: 0.005, avance: 0.012, piezas: [
        ["^pectoral$", { giro: 0.5, flex: 0.25, lag: 0.6, acorta: 0.2, signo: "atras" }],
        ["^pelvica$", { giro: 0.06, flex: 0.1, lag: 1 }],
        ["^(caudal|cola)$", { giro: 0.04, flex: 0.08, lag: 1, f: 0.5 }],
        ["^(dorsal|anal)$", { rizo: { amp: 0.06, ondas: 1.4 }, f: 1.5 }]] }],
      // ranas y sapos: patada de las dos traseras a la vez (se estiran al empujar) y tirón del cuerpo
      [/anfibio/, { f: 0.8, d: 0.26, avance: 0.05, cabeceo: 0.012, piezas: [
        ["^pata_tras$", { giro: 0.3, flex: 0.2, lag: 0.5, acorta: 0.3, signo: "atras" }],
        ["^pata_del$", { giro: 0.1, flex: 0.08, fase: 0.6, signo: "atras" }]] }],
      // tortugas de agua dulce: cuatro patas en diagonal
      [/tortuga/, { f: 0.8, d: 0.4, cabeceo: 0.014, piezas: [
        ["^pata$", { giro: 0.36, flex: 0.14, lag: 0.6, acorta: 0.1, signo: "atras", par: 1, alterna: 1 }],
        // la cabeza sube y baja despacio y se asoma un poco (el ojo va encima y la sigue)
        ["^cabeza$", { conHijas: { giro: 0.06, flex: 0.05, lag: 0.8, acorta: 0.05, f: 0.5, fase: 0.7 } }],
        ["^cola$", { giro: 0.03, flex: 0.05 }]] }],
      // patos, cormoranes, zampullines y gaviotas: patas palmeadas alternas
      [/pato|ave |gaviota/, { f: 1.3, d: 0.36, cabeceo: 0.008, vaiven: 0.003, piezas: [
        ["^pata$", { giro: 0.42, flex: 0.2, lag: 0.7, acorta: 0.12, signo: "atras", alterna: 1 }],
        ["^(cola|ala)$", { giro: 0.012, fase: 1 }]] }],
      [/mamifero/, { f: 1, d: 0.4, cabeceo: 0.014, vaiven: 0.006, piezas: [
        ["^pata_tras$", { giro: 0.36, flex: 0.16, lag: 0.6, signo: "atras", alterna: 1 }],
        ["^pata_del$", { giro: 0.24, flex: 0.12, lag: 0.6, signo: "atras", alterna: 1, fase: 1.6 }],
        ["^caudal$", { giro: 0.05, flex: 0.1, lag: 1, fase: 0.8 }]] }],
      // insectos: solo reman las patas remo (las dos a la vez); las demás cuelgan
      [/insecto/, { f: 1.1, d: 0.24, avance: 0.035, cabeceo: 0.006, piezas: [
        ["^pata$", { giro: 0.5, flex: 0.12, lag: 0.4, acorta: 0.08, signo: "atras" }, "remo|trasera|media|escarabajo_pata"],
        ["^pata$", { giro: 0.05, flex: 0.05, azar: 1 }]] }],
      [/euripterido/, { f: 0.8, d: 0.3, avance: 0.02, piezas: [
        ["^apendice$", { giro: 0.4, flex: 0.12, lag: 0.4, signo: "atras" }, "remo"],
        ["^apendice$", { giro: 0.07, flex: 0.06, signo: "atras", fx: 4 }]] }],
      [/cangrejo/, { f: 1.6, d: 0.4, cabeceo: 0.01, piezas: [
        ["^pata$", { giro: 0.26, flex: 0.12, lag: 0.6, signo: "atras", alterna: 1 }, "remo"],
        ["^pata$", { giro: 0.06, flex: 0.05, par: 1 }],
        ["^pinza$", { giro: 0.02, f: 0.5, azar: 1, conHijas: { giro: 0.12, flex: 0.04, lag: 0.5, f: 0.9, alterna: 1, espejo: 1, azar: 0.15 } }]] }],
      [/sarcopterigio/, { f: 0.7, d: 0.45, cabeceo: 0.01, piezas: [
        ["^(pectoral|pelvica|anal|dorsal2)$", { giro: 0.26, flex: 0.2, lag: 0.8, signo: "atras", par: 1, alterna: 1 }],
        ["^caudal$", { giro: 0.03, flex: 0.08, lag: 1 }]] }],
      // gambas, krill, anfípodos, branquiópodos, copépodos…: patas nadadoras en onda de atrás adelante
      [/./, { f: 1.7, d: 0.4, cabeceo: 0.006, vaiven: 0.004, piezas: [
        ["^pleopodo$", { giro: 0.4, flex: 0.2, lag: 0.6, signo: "atras", fx: -5 }],
        ["^(pata|apendice)$", { giro: 0.16, flex: 0.1, lag: 0.6, signo: "atras", fx: -5 }],
        ["^(antena|antenula)$", { giro: 0.03, flex: 0.1, lag: 1.2, f: 0.35, azar: 1 }],
        ["^(uropodos|furca|cola)$", { giro: 0.03, flex: 0.04, f: 0.5 }]] }],
    ],
    piezas: [
      ["^(antena|antenula|bigotera|oreja|branquia)$", { flex: 0.07, lag: 1, f: 0.5, azar: 1 }],
    ],
    // de frente (cangrejo nadador): los remos baten arriba y abajo a los dos lados a la vez; las demás patas, poco y
    // a contrapié una de cada dos; el cuerpo sube y baja con cada golpe, sin cabecear
    frente: { escena: { f: 1.6, d: 0.4, cabeceo: 0, vaiven: 0.01 }, piezas: [
      ["^(pata|pata_tras|apendice|pleopodo)$", { giro: 0.3, flex: 0.16, lag: 0.6, signo: "arriba" }, "remo"],
      ["^(pata|pata_tras|pata_del|apendice)$", { giro: 0.07, flex: 0.05, lag: 0.5, signo: "arriba", par: 1 }],
      ["^(pinza|garra)$", { giro: 0.03, flex: 0.02, f: 0.5, azar: 1, conHijas: { giro: 0.12, flex: 0.04, lag: 0.5, f: 0.9, alterna: 1, espejo: 1, azar: 0.15 } }]] },
  },
  // caminar: cuerpo rígido (un caparazón no ondula), patas alternas con poca amplitud, antenas y tentáculos que se mecen
  caminar: {
    frontal: true,
    escena: { f: 0.9, d: 0.5, cabeceo: 0.004, vaiven: 0.003 },
    variantes: [
      [/ave /, { f: 0.7, cabeceo: 0.006, piezas: [["^pata$", { giro: 0.13, flex: 0.08, lag: 0.5, alterna: 1 }], ["^(cola|ala)$", { giro: 0.01 }]] }],
      // cuerpos blandos que reptan: les queda algo de la onda suave
      [/nudibranquio|pepino|gusano|microorganismo|lobopodo|tardigrado|quiton/, { f: 0.6, blando: 0.7 }],
      [/molusco con concha/, { f: 0.5, blando: 0.5 }],
      [/erizo|estrella|ofiura/, { f: 0.5, cabeceo: 0, vaiven: 0 }],
    ],
    piezas: [
      ["^(pata|pata_tras|pata_del|apendice|pectoral|pelvica|pleopodo)$", { giro: 0.1, flex: 0.06, lag: 0.5, par: 1, alterna: 1 }],
      // pinzas casi quietas; las del boxeador, que llevan sus anémonas, las agitan a contrapié
      ["^(pinza|garra)$", { giro: 0.05, flex: 0.02, f: 0.45, azar: 1, conHijas: { giro: 0.14, flex: 0.05, lag: 0.5, f: 1.1, alterna: 1, espejo: 1, azar: 0.15 } }],
      ["^pua$", { giro: 0.035, f: 0.6, azar: 1 }],
      ["^brazo$", { giro: 0.03, flex: 0.12, lag: 1.6, f: 0.8, azar: 1 }],
      ["^boca$", { giro: 0.05, flex: 0.1, lag: 1, f: 1.3 }],
      ["^(antena|antenula|tentaculos|tentaculos_orales|rinoforos|labiales|frente|sifon|proboscide|penacho|cerata|nuca|contorno|lobulo|manto)$", { giro: 0.015, flex: 0.07, lag: 1.2, f: 0.5, azar: 1 }],
      ["^(cola|caudal|uropodos|dorsal)$", { giro: 0.012, flex: 0.03, f: 0.5 }],
    ],
  },
  // sésil: nada se desplaza; solo se mecen las partes blandas (tentáculos, plumeros, cirros) y, en los blandos, la copa
  sesil: {
    frontal: true,
    escena: { f: 0.45, d: 0.5 },
    variantes: [
      [/cirripedo/, { f: 0.45 }],
      [/anemona|polipo|crinoideo|gusano|microorganismo|coral_blando|gorgonia|abanico|latigo|pluma|xenia|cuero|hongo_cuero|kenya|arbol|alga/, { sesil: 0.012, ondasSesil: 0.6 }],
    ],
    piezas: [
      // los cirros del percebe y la bellota barren el agua: sacan el abanico y lo recogen de golpe
      ["^cirros$", { giro: 0.2, flex: 0.2, lag: 0.5, acorta: 0.35, f: 2.4, d: 0.3 }],
      ["^(borde|corona|brazo|pluma|branquias|hipostoma|tentaculos|manto)$", { giro: 0.03, flex: 0.12, lag: 1.3, fx: 2.5, azar: 0.35 }],
      ["^(sifones|pie|pedunculo|biso|tallo)$", { flex: 0.04, lag: 1, f: 0.6, azar: 1 }],
    ],
  },
  // chorro: contracción seca (el cuerpo se estrecha hacia atrás y se alarga), tirón a lo largo del eje y deslizamiento;
  // los brazos y tentáculos se cierran hacia el eje y vuelven a abrirse. El eje sale de dónde cuelgan los tentáculos
  chorro: {
    frontal: true,
    escena: { f: 0.75, d: 0.3, pulso: 0.1, ondasPulso: 0.2, avance: 0.04, cabeceo: 0.006 },
    variantes: [
      // medusas: golpe algo más largo; los tentáculos largos apenas giran (ya los cierra el pulso de la campana)
      [/medusa|espectro/, { f: 0.6, d: 0.38, pulso: 0.2, ondasPulso: 0.15, avance: 0.05, piezas: [
        ["^(borde|manubrio|pectoral|contorno)$", { giro: 0.025, flex: 0.045, lag: 1.2, fase: -0.5, signo: "eje" }]] }],
      [/salpa|pirosoma|sifonoforo/, { f: 0.7, d: 0.4, pulso: 0.07, ondasPulso: 1.2, avance: 0.015 }],
      // con concha: la concha no se contrae; tirones y balanceo
      [/amonites|nautilus|belemnites|ortocono|nipponites|argonauta|molusco con concha/, { f: 0.7, d: 0.3, pulso: 0, avance: 0.035, cabeceo: 0.03 }],
    ],
    piezas: [
      ["^(brazos|borde|hocico|manubrio|tentaculos|zooides|pectoral|contorno|manto)$", { giro: 0.1, flex: 0.2, lag: 1.4, fase: -0.5, signo: "eje" }],
      ["^(aleta|dorsal|aleta_contorno)$", { rizo: { amp: 0.22, ondas: 1.4 }, f: 2.4 }],
    ],
  },
  // aletas: el cuerpo no ondula; empujan las aletas (dorsal y anal que se rizan, pectorales que abanican) o el borde del disco
  aletas: {
    escena: { f: 1, d: 0.5, cabeceo: 0.008, vaiven: 0.006 },
    variantes: [
      // peces con alelos del gen 64 que empujan con una aleta (movPez). «raya»: las pectorales baten y se ondulan;
      // «anal ondulante» (cuchillos, anguila eléctrica): la anal lleva una onda que la recorre y el cuerpo va rígido
      [/^gen64 · raya/, { f: 0.9, cabeceo: 0.01, vaiven: 0.008, piezas: [
        ["^pectoral$", { giro: 0.3, flex: 0.45, lag: 1.4, acorta: 0.12, signo: "arriba" }],
        ["^(caudal|cola)$", { giro: 0.03, flex: 0.06, lag: 1, f: 0.8 }]] }],
      [/^gen64 · anal/, { f: 1, cabeceo: 0.004, vaiven: 0.004, piezas: [
        ["^anal$", { rizo: { amp: 0.3, ondas: 2.4 }, f: 2.2 }],
        ["^dorsal$", { rizo: { amp: 0.1, ondas: 1.6 }, f: 2.2 }],
        ["^(pectoral|pelvica)$", { giro: 0.1, flex: 0.3, lag: 1.8, f: 2.4 }],
        ["^(caudal|cola)$", { giro: 0.015, flex: 0.03, f: 0.6 }]] }],
      [/^gen64 · /, { piezas: [["^(caudal|cola)$", { giro: 0.03, flex: 0.07, lag: 1, f: 0.8 }]] }],
      [/raya/, { f: 0.9, cabeceo: 0.006, ala: { amp: 0.1, exp: 2, ondas: 1.3, lag: 0.5 } }],
      [/gusano|heteropodo/, { f: 0.9, ala: { amp: 0.07, exp: 2, ondas: 2.2, lag: 0.3 } }],
      // pez luna: dorsal y anal reman a la vez de lado a lado
      [/pez luna/, { f: 0.7, cabeceo: 0.012, piezas: [["^(dorsal|anal)$", { giro: 0.16, flex: 0.14, lag: 0.9, signo: "arriba" }], ["^caudal$", { rizo: { amp: 0.1, ondas: 1.2 } }]] }],
      [/anomalocarido|opabinido/, { f: 1, piezas: [["^apendice$", { giro: 0.16, flex: 0.2, lag: 0.8, fx: -6, signo: "arriba" }]] }],
      // aletas pequeñas en cuerpos grandes (caballitos, globos, cofres, ballestas): el rizo y el abanico, más marcados
      [/singnatido/, { f: 1, cabeceo: 0.012, vaiven: 0.01, piezas: [
        ["^(dorsal|dorsal1|dorsal2|anal|aleta)$", { giro: 0.06, rizo: { amp: 0.3, ondas: 1.8 }, f: 2.6 }],
        ["^(pectoral|pelvica)$", { giro: 0.14, flex: 0.4, lag: 1.8, f: 2.8 }]] }],
      [/tetraodontiforme/, { f: 1, piezas: [
        ["^(dorsal|dorsal2|anal|aleta)$", { giro: 0.09, rizo: { amp: 0.26, ondas: 1.6 }, f: 2.3 }],
        ["^(pectoral|pelvica)$", { giro: 0.14, flex: 0.38, lag: 1.8, f: 2.6 }]] }],
    ],
    piezas: [
      ["^(dorsal|dorsal1|dorsal2|anal|aleta|aleta_contorno)$", { giro: 0.04, rizo: { amp: 0.16, ondas: 1.6 }, f: 2.3 }],
      ["^(pectoral|pelvica)$", { giro: 0.08, flex: 0.3, lag: 1.8, f: 2.5 }],
      ["^(caudal|cola)$", { giro: 0.03, flex: 0.07, lag: 1, f: 0.8, suave: 1 }],
      ["^(contorno|frente|hocico|labiales)$", { flex: 0.05, lag: 1, f: 0.5, azar: 1 }],
    ],
    // de frente: las pectorales abanican a los dos lados a la vez; el cuerpo no cabecea
    frente: { escena: { cabeceo: 0 }, piezas: [["^(pectoral|pelvica)$", { giro: 0.12, flex: 0.3, lag: 1.8, f: 2.5, signo: "arriba" }]] },
  },
  // cilios: gira despacio sobre sí misma y sus bordes vibran fino; los flagelos dan latigazos
  cilios: {
    frontal: true,
    escena: { f: 0.3, d: 0.5, cabeceo: 0.06, vaiven: 0.008, ala: { amp: 0.016, exp: 1, ondas: 8, lag: 0, f: 14 } },
    piezas: [
      ["^(flagelo|flagelos)$", { giro: 0.05, flex: 0.3, lag: 3, f: 9 }],
      ["^(cilios|corona)$", { giro: 0.01, flex: 0.035, lag: 3, f: 11 }],
      ["^(vaina|pie|casa)$", { flex: 0.1, lag: 1.4, f: 2, azar: 1 }],
    ],
  },
  // deriva: balanceo lento; lo que cuelga se mece
  deriva: {
    frontal: true,
    escena: { f: 0.22, d: 0.5, cabeceo: 0.06, vaiven: 0.012 },
    piezas: [
      ["^(zooides|tentaculos|flagelos|balsa|pectoral|caudal|dorsal|anal|labiales)$", { giro: 0.02, flex: 0.1, lag: 1.4, f: 2.5, azar: 1 }],
    ],
  },
};

// ------------------------------------------------------------------ piezas hijas (cuelgan de otra pieza que gira)
// Una pieza colocada sobre otra que se mueve la sigue: gira con ella alrededor del anclaje de su padre, como si
// estuviera pegada al punto donde va, y encima hace su propio movimiento. De dónde sale el padre de cada pieza:
//   1. `padre: {id, pos}` en la pieza del montaje: lo pone `montar` de js/planos.js en las ranuras que cuelgan de otra
//      (`ranuras.<r>.cuelga_de` y `alelos.<padre>.<alelo>.hijas` de planos/<familia>.json; kit/FORMA_PLANOS.md).
//   2. `encaje.pieza` de la pieza en el catálogo (la pieza sobre la que se dibuja).
//   3. Los montajes del catálogo no llevan `padre`: se deduce con esta tabla, que repite las ranuras que cuelgan en los
//      planos. [ranura de la hija, expresión sobre su id o null, ranura del padre]. El padre es la pieza de esa ranura
//      (que no sea ella misma otra hija) sobre la que cae el anclaje de la hija; si cae sobre varias, la más cercana.
// Un nivel: hija → padre → cuerpo (hoy no hay piezas nietas; una nieta seguiría solo a su padre).
export const CUELGA = [
  ["ojo", null, "cabeza"],                    // tortuga: `ojo` cuelga de `cabeza`
  ["pinza", "pompon|anemona", "pinza"],       // cangrejo: `acompanante` (las anémonas del boxeador) cuelga de `pinza`
  ["velo", null, "concha"],                   // cefalópodo: el `velo` del argonauta cuelga de su `concha`
];
const MARGEN_PADRE = 0.2;   // la caja del padre se agranda esta fracción de su tamaño al buscar sobre quién cae la hija

/**
 * Padre de cada pieza: índice en `piezas` o -1. `piezas` = las entradas de movMontaje (con `caja`, `padre`, `sobre`).
 * La pieza principal del cuerpo no cuenta como padre: lo que va sobre ella ya se mueve con el cuerpo.
 */
export function padresDe(piezas) {
  const cerca = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const centro = (q) => (q.caja ? [(q.caja[0] + q.caja[2]) / 2, (q.caja[1] + q.caja[3]) / 2] : q.pos);
  const mejor = (p, cand) => cand.reduce((a, j) => (a < 0 || cerca(p.pos, centro(piezas[j])) < cerca(p.pos, centro(piezas[a])) ? j : a), -1);
  const otros = (i, vale) => { const l = []; piezas.forEach((q, j) => { if (q && j !== i && !q.principal && vale(q)) l.push(j); }); return l; };
  return piezas.map((p, i) => {
    if (!p || p.principal) return -1;
    if (p.padre && Array.isArray(p.padre.pos)) {             // 1. lo dice el montaje
      const en = otros(i, (q) => cerca(q.pos, p.padre.pos) < 2e-4);
      return en.find((k) => piezas[k].id === p.padre.id) ?? en[0] ?? -1;
    }
    if (p.sobre) return mejor(p, otros(i, (q) => q.id === p.sobre));   // 2. lo dice la pieza
    for (const [reH, reId, reP] of CUELGA_RE) {              // 3. ranuras que cuelgan de otra
      if (!reH.test(p.slot || "") || (reId && !reId.test(p.id))) continue;
      const cand = otros(i, (q) => {
        if (!reP.test(q.slot || "") || (reId && reId.test(q.id)) || !q.caja) return false;
        const mx = MARGEN_PADRE * (q.caja[2] - q.caja[0]), my = MARGEN_PADRE * (q.caja[3] - q.caja[1]);
        return p.pos[0] >= q.caja[0] - mx && p.pos[0] <= q.caja[2] + mx && p.pos[1] >= q.caja[1] - my && p.pos[1] <= q.caja[3] + my;
      });
      if (cand.length) return mejor(p, cand);
    }
    return -1;
  });
}
const CUELGA_RE = CUELGA.map(([h, id, pa]) => [new RegExp(`^(${h})$`), id ? new RegExp(id) : null, new RegExp(`^(${pa})$`)]);

const hash01 = (i) => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
const TAU = 2 * Math.PI;

/**
 * Con qué se dibuja el nado de un montaje ya clasificado (`n` = nadoMontaje):
 *   "fondo"  onda del cuerpo hacia la cámara (variante LAT)
 *   "plano"  onda del cuerpo en el plano de la pantalla (lateral vista desde arriba, vertical de perfil)
 *   "mov"    movimiento propio por piezas (variante MOV)
 *   "suave"  la onda suave de cuerpo entero de siempre (quieta en reposo o posada, salvo lo que camina y los sésiles)
 */
export function dibujoDe(n) {
  if (n.pantalla === "fondo") return "fondo";
  const M = MOV[n.modo];
  if (M && MODOS[n.modo].hecho) {
    // quieta: respira, como siempre. Un sésil no tiene otro estado: su única pose también deja de ondular; y lo que
    // camina (cangrejos, estrellas, caracoles) tampoco ondula en reposo: cuerpo rígido, con el movimiento a medias
    if ((n.pose === "reposo" || n.pose === "posado") && n.modo !== "sesil" && !(n.modo === "caminar" && n.pose === "reposo")) return "suave";
    if (n.vista === "frontal" && !M.frontal && !M.frente) return "suave";   // de frente: los modos sin eje de avance o con regla propia (`frente`)
    return "mov";
  }
  if (n.pose === "reposo" || n.pose === "posado" || n.vista === "frontal") return "suave";
  return n.modo === "lateral" || n.modo === "vertical" ? "plano" : "suave";
}

/**
 * Movimiento propio de un montaje. `mon` = {id, plano, pose}; `piezas` = una entrada por pieza dibujada, en orden:
 * {id, rol, slot, pos: [x, y] anclaje, dir: [x, y] hacia dónde apunta, largo, lejos, ejeX: [x, y], alto, principal};
 * `caja` = {b: [x0, y0, x1, y1] de la criatura, cuerpo: [x, y] centro de la pieza de cuerpo o null}.
 * Para encadenar las piezas hijas (CUELGA), cada entrada puede traer además `caja` ([x0, y0, x1, y1] en el mundo),
 * `padre` ({id, pos} que dice el montaje) y `sobre` (`encaje.pieza`).
 * Devuelve null (se dibuja con la onda de siempre) o {nado, escena: {C, R, T, W, S, K?}, piezas: [null | {modo, a, b, c, e, t?, pad?}],
 * padres: [índice | -1]}: los uniformes uMov* y uArt* de la variante MOV. `pad` = {a, b, c} (uniformes uPad*) es el
 * movimiento del padre visto desde el anclaje de la hija; solo lo llevan las hijas de una pieza que se mueve. `t`
 * (uniforme uArt5) es el batido hacia la cámara de alas y aletas; `K`, la ganancia de la escena (pose de reposo).
 */
export function movMontaje(mon, piezas, caja) {
  const n = nadoMontaje(mon);
  if (dibujoDe(n) !== "mov") return null;
  return movDe(n, sinTildes(`${mon?.plano || ""} · ${baseId(mon?.id)}`) + " ", piezas, caja);
}
/** Ganancia del movimiento propio en la pose `reposo` de lo que camina (cuerpo rígido, patas y antenas a medias). */
export const K_REPOSO = 0.5;
/**
 * Movimiento propio de un pez del plano pez (buildFish) cuyo alelo del gen 64 no es una onda lateral del cuerpo: raya y
 * anal ondulante (modo «aletas»), remo pectoral («remo»), y también chorro, planeo, deriva, reptar y sésil con las
 * reglas de su modo. `spec` = ficha o spec del pez (`nado` = alelo, o el que da el cuerpo); `piezas` y `caja`, como en
 * movMontaje (las aletas sobre el contorno traen además `largoLocal` y `altoLocal`). null = onda lateral de siempre.
 */
export function movPez(spec, piezas, caja) {
  const np = nadoPez(spec);
  if (np.modo === "lateral" || np.modo === "vertical" || !MOV[np.modo]) return null;
  const n = { modo: np.modo, tipo: null, vista: "perfil", pose: "nado", pantalla: "plano", regla: np.regla, gen64: np.gen64 };
  return movDe(n, `gen64 · ${sinTildes(np.gen64)} `, piezas, caja);
}
/** Núcleo de movMontaje y movPez: `n` = clasificación ({modo, vista, pose…}); `txt` = texto con el que se eligen las variantes. */
function movDe(n, txt, piezas, caja) {
  const M = MOV[n.modo];
  const b = caja.b, L = Math.max(b[2] - b[0], 1e-3), cen = n.vista === "cenital", fre = n.vista === "frontal" && !!M.frente;
  const E = { f: 1, d: 0.5, cabeceo: 0, vaiven: 0, avance: 0, pulso: 0, ondasPulso: 0, sesil: 0, ondasSesil: 0.5, ala: null, eje: 0, blando: 0, ...M.escena };
  let reglas = M.piezas;
  for (const [re, v] of M.variantes || []) if (re.test(txt)) { const { piezas: pz, ...resto } = v; Object.assign(E, resto); if (pz) reglas = [...pz, ...reglas]; break; }
  if (fre) { Object.assign(E, M.frente.escena); reglas = [...(M.frente.piezas || []), ...reglas]; }   // de frente: regla propia del modo
  // eje del cuerpo (el de su pieza principal) para el batido hacia la cámara
  const pp = piezas.find((p) => p && p.principal);
  const ejeB = pp ? Math.atan2(pp.ejeX[1], pp.ejeX[0]) : 0, nxB = [-Math.sin(ejeB), Math.cos(ejeB)];
  // centro del cuerpo: el de su pieza principal; un sésil se mece desde la base de su caja
  const enCaja = !caja.cuerpo || E.sesil > 0;
  const cx = enCaja ? (b[0] + b[2]) / 2 : caja.cuerpo[0], cy = enCaja ? (b[1] + b[3]) / 2 : caja.cuerpo[1];
  const H = Math.max(b[3] - cy, cy - b[1], 1e-3);
  const xn = b[2];
  const filaDe = (p) => reglas.find(([re, , reId]) => new RegExp(re).test(p.slot || "") && (!reId || new RegExp(reId).test(p.id)));
  if (E.pulso || E.avance) {
    // eje de avance: de donde cuelgan los tentáculos (piezas que se cierran hacia el eje) hacia el cuerpo; si no
    // hay, a lo largo de la caja (hacia el hocico, o hacia arriba si es más alta que larga)
    let sx = 0, sy = 0, k = 0;
    for (const p of piezas) if (p && !p.principal && filaDe(p)?.[1].signo === "eje") { sx += p.pos[0] + p.dir[0] * p.largo * 0.5; sy += p.pos[1] + p.dir[1] * p.largo * 0.5; k++; }
    const ccx = caja.cuerpo ? caja.cuerpo[0] : cx, ccy = caja.cuerpo ? caja.cuerpo[1] : cy;
    if (k && Math.hypot(ccx - sx / k, ccy - sy / k) > 0.04 * L) E.eje = Math.atan2(ccy - sy / k, ccx - sx / k);
    else E.eje = n.modo === "chorro" && b[3] - b[1] > L ? Math.PI / 2 : 0;
  }
  const cuenta = new Map();
  const padres = padresDe(piezas), conHijas = new Set(padres.filter((j) => j >= 0));
  const out = piezas.map((p, i) => {
    if (!p) return null;
    if (p.principal || (p.rol === "cuerpo" && E.blando)) return E.blando ? { modo: 0, a: [0, 1, 0, 0.5], b: [0, 1, 0, 0], c: [0, 0, 1, 0], e: [1, 0, E.blando, 1] } : null;
    const fila = filaDe(p);
    if (!fila) return null;
    let R = fila[1];
    if (R.conHijas) {   // la pieza lleva otras encima: se mueve de verdad (sus hijas la siguen); si no, como siempre
      const { conHijas: ch, ...base } = R;
      R = conHijas.has(i) ? { ...base, ...ch } : base;
      if (!R.giro && !R.flex && !R.rizo && !R.suave) return null;
    }
    // piezas superpuestas al cuerpo (mantos, flecos en anillo): no giran; como mucho se rizan
    if (p.tipo === "superpuesta" || p.tipo === "anillo") { if (!R.rizo) return null; R = { rizo: R.rizo, f: R.f }; }
    if (cen && M.cenital && R.giro && R.signo === "arriba") R = { ...R, giro: R.giro * M.cenital.giro, flex: (R.flex || 0) * M.cenital.flex, acorta: (R.acorta || 0) * M.cenital.acorta, signo: M.cenital.signo, bate: null };
    const k = cuenta.get(fila) || 0; cuenta.set(fila, k + 1);
    const dx = p.dir[0], dy = p.dir[1];
    const sg = R.signo === "arriba" ? (dx > 0.2 ? 1 : dx < -0.2 ? -1 : dy > 0 ? 1 : -1)
      : R.signo === "atras" ? (dy > 0.2 ? -1 : dy < -0.2 ? 1 : 1)
      : R.signo === "eje" ? ejeSigno(p, E, cx, cy) : (R.signo || 1);
    // una pata que cuelga recta hacia atrás no puede «remar» girando: casi todo su golpe es estirarse
    const kg = R.signo === "atras" ? Math.min(1, Math.max(0.2, Math.abs(dy) * 1.6)) : 1;
    const u = (xn - p.pos[0]) / L;
    const fase = (R.fase || 0) - (fre ? 0 : R.fx || 0) * u + (R.alterna && p.lejos ? Math.PI : 0) + (R.par && k % 2 ? Math.PI : 0) + (R.azar ? TAU * R.azar * hash01(i + 1) : 0) + (R.espejo && p.pos[0] < cx ? Math.PI : 0);
    const f = E.f * (R.f || 1), rz = R.rizo;
    const bt = R.bate && !fre ? R.bate : null, kb = bt ? bt.giro ?? 1 : 1;
    const art = {
      modo: 2,
      a: [sg * kg * kb * (R.giro || 0), f, fase, R.d ?? E.d],
      b: [sg * kg * kb * (R.flex || 0), 1 / Math.max(p.largo, 1e-3), R.lag || 0, R.acorta || 0],
      c: [rz ? rz.amp * p.alto : 0, rz ? rz.ondas / Math.max(p.largoLocal ?? p.largo, 1e-3) : 0, 1 / Math.max(p.altoLocal ?? p.alto, 1e-3), R.faseAcorta ?? 1.5708],
      e: [p.ejeX[0], p.ejeX[1], R.suave || 0, 1],
    };
    if (bt) {
      // batido hacia la cámara: alto de la pieza (perpendicular al eje del cuerpo) = medio + amplitud · golpe. La pieza
      // dibujada hacia arriba está entera arriba de la batida (golpe = +1) y la dibujada hacia abajo, abajo (golpe = −1)
      const arriba = dx * nxB[0] + dy * nxB[1] >= 0 ? 1 : -1, h = bt.hasta ?? 0;
      art.t = [(1 + h) / 2, arriba * (1 - h) / 2, bt.lag || 0, ejeB];
    }
    return art;
  });
  // piezas hijas: el giro, la flexión y el acortamiento de su padre, evaluados en el punto donde va la hija
  padres.forEach((j, i) => {
    const Ap = j >= 0 ? out[j] : null, q = piezas[j], p = piezas[i];
    if (!Ap || Ap.modo !== 2 || !(Ap.a[0] || Ap.b[0] || Ap.b[3])) return;
    const rc = Math.min(Math.hypot(p.pos[0] - q.pos[0], p.pos[1] - q.pos[1]) * Ap.b[1], 1.6);   // 0 en el anclaje del padre, 1 en su punta
    out[i] = { ...(out[i] || { modo: 0, a: [0, 1, 0, 0.5], b: [0, 1, 0, 0], c: [0, 0, 1, 0], e: [1, 0, 0, 1] }),
      pad: { a: [Ap.a[0], Ap.a[1], Ap.a[2], Ap.a[3]], b: [Ap.b[0] * rc, Ap.b[2] * rc, Ap.b[3], Ap.c[3]], c: [q.pos[0], q.pos[1], 1, 0] } };
  });
  const A = E.ala;
  return {
    nado: n, padres,
    escena: {
      ...(n.pose === "reposo" && n.modo === "caminar" ? { K: K_REPOSO } : {}),
      C: [cx, cy, 1 / L, 1 / H],
      R: [E.cabeceo, E.vaiven * L, E.avance * L, E.pulso],
      T: [E.f, 0, E.d, E.eje],
      W: A ? [cen ? Math.min(0.6, A.amp * 1.4) : A.amp * H, A.exp, A.ondas, A.lag] : [0, 1, 0, 0],
      S: [(cen ? -1 : 1) * (A?.f || 1), E.ondasPulso, E.sesil * L, E.ondasSesil],
    },
    piezas: out,
  };
}
/** Signo del giro que acerca la punta de una pieza al eje del cuerpo (tentáculos que se cierran con el chorro). */
function ejeSigno(p, E, cx, cy) {
  const ex = Math.cos(E.eje), ey = Math.sin(E.eje);
  // lado del eje en el que queda la punta (> 0: a su izquierda) y si la pieza apunta hacia atrás
  const lado = ex * (p.pos[1] + p.dir[1] * p.largo - cy) - ey * (p.pos[0] + p.dir[0] * p.largo - cx);
  if (Math.abs(lado) < 0.03 * p.largo) return 0;                 // sobre el eje: cuelga recta
  const atras = ex * p.dir[0] + ey * p.dir[1] < 0;
  const cierra = (lado > 0 ? 1 : -1) * (atras ? 1 : -1);         // giro que acerca la punta al eje
  return -cierra;                                               // golpe = −1 es la contracción: ahí se cierra
}

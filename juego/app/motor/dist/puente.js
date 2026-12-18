// Puente con los assets (peces): ficha de especie ↔ genoma.
//   fichaAGenoma(ficha)   → genoma homocigoto de una especie base
//   genomaAFicha(genoma)  → ficha con el formato de kit/especies, que el Laboratorio ya sabe dibujar
// Los planos de montaje (lo que no es pez) están en puente_planos.ts.
// Campos y genes: kit/ESPECIES.md, kit/COLOR_GENOMA*.md y kit/FORMA_PLANOS.md (sección c).
import { azar } from "./azar.js";
import { acota, esRgb, hslRgb, red, rgbHsl, vuelta } from "./color.js";
import { expresar } from "./expresion.js";
import { copias, genomaHomocigoto, ponerCopia, porDefecto } from "./genoma.js";
import { CAMPOS_PIEZA, GENES_LATENTES_PEZ, PIEZAS, SIN_PIEZA, ALELO_DESCONOCIDO, aleloCanon, aleloNulo, copia, esNulo, gen, leerCopia, norm, variantesPez } from "./tabla.js";
import { aguaAGen, esFantasia, genAProf, genATamano, profAGen, tamanoAGen, tanqueDoc, tempAGen } from "./tanques.js";
/** Una ficha de pez se monta gen a gen: tiene `cuerpo` y no tiene `montaje`. */
export const esFichaDePez = (f) => !!f && typeof f.cuerpo === "string" && !f.montaje;
// ---------------------------------------------------------------- escalas
/** Multiplicador de talla (×0,25 … ×4, 1 = lo típico) ↔ valor de gen (0..1), en escala logarítmica. */
export const multAGen = (m) => acota(0.5 + Math.log(Math.max(m, 1e-6)) / (2 * Math.log(4)));
export const genAMult = (v) => Math.pow(4, 2 * v - 1);
const tonoDe = (c) => rgbHsl(c)[0] / 360;
const r5 = (x) => red(x, 5);
const rgb5 = (c) => [r5(c[0]), r5(c[1]), r5(c[2])];
// ---------------------------------------------------------------- tablas de campos
/** Genes que el plano pez no puede dibujar (kit/CATALOGO.md, `planos.pez.latentes`). */
export const LATENTES_PEZ = GENES_LATENTES_PEZ;
/**
 * Valor por defecto, en un pez, de los genes que las fichas aún no definen y cuyo valor general (`porDefecto`) no le
 * pega a un pez. El resto de comportamiento, fisiología y rasgos 57–63 toma `porDefecto` (ver LEEME.md). Lo que la
 * ficha trae en su bloque `vida` manda sobre todos ellos.
 */
export const DEFECTOS_PEZ = { 7: 0, 10: "hueso", 64: "pez común", 69: "omnívoro" };
/** Campos numéricos con gen continuo: [campo, gen, valor que toma el Laboratorio si falta, "mult" | "01"]. */
const NUMERICOS = [
    ["ojo_escala", 17, 1, "mult"], ["cola_largo", 21, 1, "mult"], ["dorsal_alto", 23, 1, "mult"], ["fin_scale", 28, 1, "mult"],
    ["patron_d", 48, 0.4, "01"], ["patron_c", 49, 0.85, "01"], ["iridiscencia", 50, 0, "01"],
];
/** Campos discretos con gen: [campo, gen, alelo que vale si falta]. */
const DISCRETOS = [
    ["boca_pos", 13, "terminal"], ["acabado", 45, "mate"], ["pigmento", 46, "normal"], ["biolum", 51, "ninguna"], ["efecto", 53, "ninguno"],
    ["efecto_fx", 56, "ninguno"], ["acento_uso", 99, "ninguno"], ["vientre_modo", 102, "claro"], ["patron_zona", 103, "todo el cuerpo"],
    ["patron2_zona", 106, "todo el cuerpo"], ["aletas_patron", 107, "liso"], ["zona_color", 108, "ninguna"], ["aleta_color", 111, "ninguna"],
    ["aletas_patron_en", 113, "todas"],
];
/** Rasgos sin gen en la tabla que se guardan tal cual en `ajustes` (ver DUDAS.md). */
const SIN_GEN_NUM = ["belly", "spec", "gloss", "seed", "boca_escala", "anal_alto", "cubierta_escala"];
/** Nombre con el que el Laboratorio escribe un alelo cuando no es el de la tabla. */
const NOMBRE_FICHA = { 99: { "zonas de acento de las piezas": "zonas de acento" } };
const nombreFicha = (n, alelo) => NOMBRE_FICHA[n]?.[alelo] ?? alelo;
/** Ángulo propio de cada patrón direccional cuando la ficha no da `patron_ang` (kit/patterns.py, ANG_PROPIO). */
export const ANG_PROPIO = { atigrado: 90, "bandas de advertencia": 90, "banda única": 90, "rayas diagonales": 45, chevrones: 55 };
const PIEZAS_CAMPOS = Object.entries(CAMPOS_PIEZA).filter(([n]) => +n !== 33 && +n !== 34).map(([n, c]) => [+n, c.campo]);
const DESCRIPTIVOS = ["id", "nombre", "cientifico", "tanque", "plano", "nota", "origen", "bounds", "montaje_ideal", "descripcion"];
const DE_LIBREA = ["librea_macho", "librea_hembra", "sexo_ficha"];
const CONOCIDOS = new Set([...DESCRIPTIVOS, ...DE_LIBREA, ...PIEZAS_CAMPOS.map(([, c]) => c), ...DISCRETOS.map(([c]) => c), ...NUMERICOS.map(([c]) => c),
    ...SIN_GEN_NUM, "cm", "cuerpo", "cubierta", "dorsal_u", "anal_u", "pectoral_ang", "fluorescente", "base", "second", "luz2", "sat2", "acento", "fin",
    "aletas_modo", "zona_tono", "aleta_tono", "patron", "patron2", "patron_ang", "patron2_d", "patron2_c", "iris", "biolum_color", "extras", "genes_lab", "genes", "vida"]);
const SOLO_PEZ = new Set([...PIEZAS_CAMPOS.map(([, c]) => c), "cuerpo", "cubierta", "dorsal_u", "anal_u", "pectoral_ang", "boca_pos", "ojo_escala", "cola_largo",
    "dorsal_alto", "fin_scale", "boca_escala", "anal_alto", "cubierta_escala", "extras", "genes_lab", "genes"]);
const SEXO_TAM = ["escala"];
const SEXO_ALETAS = ["cola", "dorsal", "anal", "pectoral", "pelvica", "aleta_extra", "cola_largo", "dorsal_alto", "anal_alto", "fin_scale", "dorsal_u", "anal_u", "pectoral_ang"];
const SEXO_ADORNOS = ["adorno_cabeza", "adorno_cuerpo", "adorno_luz", "adorno_fx", "hocico", "dientes", "barbillon", "antena", "respiracion", "extras", "piezas", "montaje", "poses", "cuerpo", "boca", "boca_escala", "ojo", "ojo_escala"];
const SEXO_NADA = ["descripcion", "nota", "genes_lab", "genes", "bounds"];
// ---------------------------------------------------------------- genes de vida (bloque `vida` de la ficha)
/**
 * Genes que una ficha puede fijar en su bloque `vida`: rasgos (57–63), comportamiento (64–80) y fisiología (81–95).
 * Falta el 93 (dimorfismo sexual), que se deduce de los bloques `librea_<sexo>`. Ver kit/ESPECIES.md, «Genes de vida».
 */
export const GENES_VIDA = Array.from({ length: 39 }, (_, i) => 57 + i).filter((n) => n !== 93);
const esDic = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
/**
 * Lee un bloque `vida`: una copia por gen, lista para un genoma homocigoto. Lo que no vale (gen que no es de vida,
 * alelo que no está en la tabla, número fuera de 0..1 en un continuo) se deja pasar sin tocar el gen, que conserva su
 * valor por defecto; `problemasVida` dice qué es.
 */
export function leerVida(vida) {
    const o = {};
    if (!esDic(vida))
        return o;
    for (const [k, x] of Object.entries(vida)) {
        const n = Number(k);
        if (!GENES_VIDA.includes(n))
            continue;
        if (gen(n).tipo === "C") {
            if (typeof x === "number" && x >= 0 && x <= 1)
                o[n] = x;
            continue;
        }
        const a = typeof x === "string" ? aleloCanon(n, x) : null;
        if (a != null)
            o[n] = a;
    }
    return o;
}
/**
 * Qué está mal en un bloque `vida` (lista vacía si nada): genes que no son de vida, alelos que no están en la tabla o
 * no están escritos tal cual, números fuera de rango y alelos ✦. Los alelos bloqueados salen en la lista aparte
 * `bloqueados` (una especie base solo puede traerlos de casa si el documento lo dice: lo decide quien llama).
 */
export function problemasVida(vida) {
    const problemas = [], bloqueados = [];
    if (vida === undefined)
        return { problemas, bloqueados };
    if (!esDic(vida))
        return { problemas: ["`vida` no es un objeto {número de gen: alelo o valor}"], bloqueados };
    for (const [k, x] of Object.entries(vida)) {
        const n = Number(k);
        if (!GENES_VIDA.includes(n)) {
            problemas.push(`gen ${k}: no es un gen de vida (57–95, salvo el 93)`);
            continue;
        }
        const d = gen(n);
        if (d.tipo === "C") {
            if (!(typeof x === "number" && x >= 0 && x <= 1))
                problemas.push(`gen ${n} (${d.nombre}): es continuo y pide un número de 0 a 1, no ${JSON.stringify(x)}`);
            continue;
        }
        const a = typeof x === "string" ? d.alelos.find((al) => al.nombre === x) : undefined;
        if (!a) {
            problemas.push(`gen ${n} (${d.nombre}): «${String(x)}» no es un alelo de la tabla`);
            continue;
        }
        if (a.fantasia)
            problemas.push(`gen ${n} (${d.nombre}): «${a.nombre}» es un alelo ✦`);
        if (a.bloqueado)
            bloqueados.push({ gen: n, alelo: a.nombre });
    }
    return { problemas, bloqueados };
}
/**
 * Bloque `vida` de un genoma de especie base: los genes que su ficha traía en el bloque, con el valor que el genoma
 * lleva (el alelo, sin variante). `undefined` si la ficha no traía bloque o si no es una especie base (una cría no
 * lleva bloque: sus genes de vida se leen del genoma, con `expresar`).
 */
export function vidaDeGenoma(g) {
    const ns = g.ajustes.meta?.vida;
    if (!Array.isArray(ns) || !ns.length)
        return undefined;
    const o = {};
    for (const n of ns) {
        const [a, b] = copias(g, n);
        if (typeof a === "number" && typeof b === "number")
            o[n] = a === b ? a : r5((a + b) / 2);
        else {
            const x = leerCopia(a)[0].alelo, y = leerCopia(b)[0].alelo;
            o[n] = x === y ? x : `${x}+${y}`;
        }
    }
    return o;
}
/** Gen 93: en qué se diferencian los sexos, deducido de los bloques `librea_<sexo>` (igual que lab/js/genes.js). */
export function dimorfismo(f) {
    const D = ["ninguno", "color", "tamaño", "aletas", "adornos nupciales"];
    const r = new Set();
    for (const s of ["macho", "hembra"])
        for (const k of Object.keys(f["librea_" + s] || {})) {
            if (SEXO_NADA.includes(k))
                continue;
            r.add(SEXO_TAM.includes(k) ? 2 : SEXO_ALETAS.includes(k) ? 3 : SEXO_ADORNOS.includes(k) ? 4 : 1);
        }
    return r.size ? [...r].sort().map((i) => D[i]) : ["ninguno"];
}
/**
 * Tipos de dimorfismo sexual que se ven (gen 93): los alelos que se expresan y, si una copia trae una combinación
 * («color:color+aletas»), todos los de la combinación.
 */
export function dimorfismoVisto(r) {
    const alelos = Array.isArray(r.valor) ? r.valor : [String(r.valor)];
    const todos = alelos.flatMap((a, i) => { const v = r.variante[i]; return v && v.includes("+") ? v.split("+") : [a]; });
    const vistos = [...new Set(todos)];
    return vistos.length > 1 ? vistos.filter((x) => x !== "ninguno") : vistos;
}
/** Sexo de la librea base (igual que `sexoBase` del Laboratorio). */
export const sexoBase = (f) => (f.sexo_ficha === "macho" || f.sexo_ficha === "hembra" ? f.sexo_ficha : f.librea_macho && !f.librea_hembra ? "hembra" : "macho");
/** Ficha de un sexo: funde el bloque `librea_<sexo>` sobre la librea base (igual que `fichaSexo` del Laboratorio). */
export function fichaSexo(f, sexo) {
    const lib = sexo ? f["librea_" + sexo] : undefined;
    if (!lib)
        return f;
    const o = { ...f, ...lib, sexo };
    for (const k of ["colores", "piezas"])
        if (lib[k] && typeof lib[k] === "object" && !Array.isArray(lib[k]))
            o[k] = { ...(f[k] || {}), ...lib[k] };
    return o;
}
// ---------------------------------------------------------------- cuerpos de pez
/** Arquetipo y cabeza de un cuerpo de pez (misma lectura que `fishBodies` del Laboratorio). */
export function cuerpoDePez(id) {
    const c = PIEZAS.cuerpoPezDe[id];
    if (c)
        return { arquetipo: c.arquetipo, cabeza: c.cabeza };
    const m = /^cuerpo_pez_([a-z0-9]+)(?:__(.+))?$/.exec(id);
    return { arquetipo: m ? m[1] : id, cabeza: m && m[2] ? m[2] : "roma" };
}
const CABEZA_DE_ALELO = {};
for (const c of Object.values(PIEZAS.cuerpoPezDe))
    if (c.alelo11)
        CABEZA_DE_ALELO[c.alelo11] ||= c.cabeza;
/** Id de la pieza de cuerpo para un arquetipo y una cabeza; si esa cabeza no existe para el arquetipo, la roma. */
export function idCuerpoPez(arquetipo, cabeza) {
    const a = PIEZAS.cuerposPez[arquetipo];
    if (!a)
        return `cuerpo_pez_${arquetipo}${cabeza !== "roma" ? "__" + cabeza : ""}`;
    return a[cabeza] ?? a.roma ?? Object.values(a)[0];
}
/** Copia de un gen de pieza a partir del id de pieza de la ficha (o de su falta). */
function copiaDePieza(n, id) {
    if (typeof id === "string" && id) {
        const p = PIEZAS.piezas[id];
        return copia(p && p.gen === n && p.alelo ? p.alelo : ALELO_DESCONOCIDO, id);
    }
    const nulo = aleloNulo(n);
    if (nulo)
        return nulo;
    const d = String(porDefecto(n));
    return variantesPez(n, d).length ? copia(d, SIN_PIEZA) : d; // el alelo por defecto tiene pieza y aquí no hay ninguna
}
const canon = (n, v, def) => (v == null || v === "" ? def : aleloCanon(n, v) ?? def);
/** Forma de un pez: plano, arquetipo (116), cabeza (11), deformación fina (4–6) y una pieza por gen. */
function leerFormaPez(f, v, piezas) {
    const tiene = (k) => f[k] !== undefined;
    v[1] = "pez:pez";
    const { arquetipo, cabeza } = cuerpoDePez(f.cuerpo);
    v[116] = copia("cuerpo", arquetipo);
    v[11] = aleloCanon(11, PIEZAS.cuerpoPezDe[f.cuerpo]?.alelo11 ?? cabeza) ?? copia(ALELO_DESCONOCIDO, cabeza);
    const gl = f.genes_lab ?? {};
    v[4] = multAGen(typeof gl.alargamiento === "number" ? gl.alargamiento : 1);
    v[5] = multAGen(typeof gl.altura === "number" ? gl.altura : 1);
    v[6] = multAGen(typeof gl.cabeza_escala === "number" ? gl.cabeza_escala : 1);
    // piezas
    // un campo de pieza es su id o, con colocación propia, {id, escala, pos, ang…}: lo que no es el id va a ajustes.piezas
    for (const [n, campo] of PIEZAS_CAMPOS) {
        const x = f[campo];
        if (x && typeof x === "object" && typeof x.id === "string") {
            const { id, ...resto } = x;
            v[n] = copiaDePieza(n, id);
            (piezas[id] ||= {}).ficha = resto;
        }
        else
            v[n] = copiaDePieza(n, x);
    }
    const cub = f.cubierta;
    if (typeof cub === "string" && cub) {
        const p = PIEZAS.piezas[cub];
        if (p?.gen === 34 || cub.startsWith("piel_")) {
            v[33] = "sin escamas";
            v[34] = copia(p?.alelo ?? ALELO_DESCONOCIDO, cub);
        }
        else {
            v[33] = copia(p?.alelo ?? ALELO_DESCONOCIDO, cub);
            v[34] = "lisa";
        }
    }
    else {
        v[33] = "sin escamas";
        v[34] = copia("lisa", SIN_PIEZA);
    }
    for (const [campo, extra, clave] of [["dorsal", "dorsal_u", "u"], ["anal", "anal_u", "u"], ["pectoral", "pectoral_ang", "ang"]]) {
        if (tiene(extra) && f[extra] != null)
            (piezas[typeof f[campo] === "string" && f[campo] ? f[campo] : "_" + campo] ||= {})[clave] = f[extra];
    }
}
/**
 * Gen 83 de una especie base que vive a la profundidad de su tanque: el valor que, al volver a metros, no pasa de ella.
 * Sin esto, 10 m vuelve como 10,000000000000002 m y cae en la franja siguiente (superficie: hasta 10 m): una especie
 * exigente (tolerancia < 0,5) dejaría de encajar en su propio tanque (9, 10, 30 y 31).
 */
function profDeTanque(m) {
    let x = profAGen(m);
    for (let i = 0; i < 8 && x > 0 && genAProf(x) > m; i++)
        x -= x * Number.EPSILON;
    return x;
}
/**
 * Genoma homocigoto de una especie base a partir de su ficha de pez. Comportamiento, fisiología y rasgos 57–63 salen
 * de su bloque `vida`; lo que el bloque no trae toma su valor por defecto (temperatura, salinidad y profundidad, los de
 * su tanque).
 */
export function fichaAGenoma(ficha, op = {}) {
    if (!esFichaDePez(ficha))
        throw new Error(`«${String(ficha?.id)}» no es una ficha de pez: usa genotipoAGenoma (puente_planos) con su genotipo de forma`);
    return leerFicha(ficha, true, op);
}
/**
 * Lectura común a peces y montajes. Con `pez` = false, `ficha` es la ficha de una criatura de montaje con sus `colores`
 * ya subidos al primer nivel: se leen color, patrón, tamaño y tanque; la forma la pone puente_planos.ts en `forma`.
 */
export function leerFicha(ficha, pez, op = {}, forma = {}) {
    const f = ficha;
    const v = pez ? { ...DEFECTOS_PEZ } : {};
    const aj = {};
    const expl = {};
    const piezas = {};
    const sl = {};
    const tiene = (k) => f[k] !== undefined;
    for (const k of Object.keys(f))
        if (!DESCRIPTIVOS.includes(k) && !DE_LIBREA.includes(k))
            expl[k] = true;
    if (typeof f.cm === "number")
        v[2] = tamanoAGen(f.cm);
    if (pez)
        leerFormaPez(f, v, piezas);
    // discretos y numéricos con gen
    for (const [campo, n, def] of DISCRETOS)
        if (pez || n !== 13)
            v[n] = canon(n, f[campo], def);
    for (const [campo, n, def, tipo] of NUMERICOS) {
        if (!pez && tipo === "mult")
            continue;
        const x = typeof f[campo] === "number" ? f[campo] : def;
        v[n] = tipo === "mult" ? multAGen(x) : acota(x);
    }
    v[52] = f.fluorescente ? "sí" : "no";
    if (f.fluorescente && f.fluorescente !== true)
        aj.fluorescente = f.fluorescente;
    // color: base (41–43), secundario (44, 96, 97)
    const base = esRgb(f.base) ? f.base : [0.5, 0.5, 0.5];
    const [hb, sb, lb] = rgbHsl(base);
    v[41] = hb / 360;
    v[42] = lb;
    v[43] = sb;
    const second = esRgb(f.second) ? f.second : base.map((x) => x * 0.5);
    const [h2, s2, l2] = rgbHsl(second);
    v[44] = h2 / 360;
    v[96] = typeof f.luz2 === "number" ? f.luz2 : l2;
    v[97] = typeof f.sat2 === "number" ? f.sat2 : s2;
    // acento (98): sin campo, el tono opuesto al base
    if (esRgb(f.acento)) {
        const [h, s, l] = rgbHsl(f.acento);
        v[98] = h / 360;
        sl.acento = [s, l];
    }
    else
        v[98] = vuelta(hb / 360 + 0.5);
    if (typeof f.acento === "number")
        aj.acento_num = f.acento; // en `colores` de un montaje: intensidad del ribete (significado antiguo)
    // aletas (100, 101): sin `fin`, 75 % base + 25 % secundario
    const mezcla = base.map((x, i) => x * 0.75 + second[i] * 0.25);
    if (esRgb(f.fin)) {
        const [h, s, l] = rgbHsl(f.fin);
        v[101] = h / 360;
        sl.fin = [s, l];
    }
    else
        v[101] = tonoDe(mezcla);
    v[100] = canon(100, f.aletas_modo, esRgb(f.fin) ? "propio" : "como el cuerpo");
    // zona y aleta destacadas (109, 110, 112): sin campo, el secundario
    if (esRgb(f.zona_tono)) {
        const [h, s, l] = rgbHsl(f.zona_tono);
        v[109] = h / 360;
        v[110] = l;
        sl.zona = [s];
    }
    else {
        v[109] = h2 / 360;
        v[110] = l2;
    }
    if (esRgb(f.aleta_tono)) {
        const [h, s, l] = rgbHsl(f.aleta_tono);
        v[112] = h / 360;
        sl.aleta = [s, l];
    }
    else
        v[112] = h2 / 360;
    // patrón (47) y segundo patrón (105); «a+b» es la codominancia de siempre: se guarda b en el 105 con la marca patron_ab
    const partes = String(f.patron ?? "liso").split("+").map((x) => x.trim());
    v[47] = canon(47, partes[0], "liso");
    if (f.patron2)
        v[105] = canon(105, f.patron2, "liso");
    else if (partes.length > 1) {
        v[105] = canon(105, partes[1], "liso");
        aj.patron_ab = true;
    }
    else
        v[105] = "liso";
    v[104] = acota((typeof f.patron_ang === "number" ? f.patron_ang : ANG_PROPIO[String(v[47])] ?? 0) / 90);
    v[114] = typeof f.patron2_d === "number" ? acota(f.patron2_d) : v[48];
    v[115] = typeof f.patron2_c === "number" ? acota(f.patron2_c) : v[49];
    // dimorfismo (93) y libreas
    const dim = dimorfismo(f).map((x) => aleloCanon(93, x) ?? "ninguno");
    if (f.librea_macho || f.librea_hembra || f.sexo_ficha) {
        const lib = {};
        for (const k of DE_LIBREA)
            if (f[k] !== undefined)
                lib[k === "sexo_ficha" ? k : k.slice(7)] = f[k];
        aj.libreas = lib;
    }
    // fisiología que sale del tanque de origen: «las especies base siempre pueden vivir en su tanque»
    const t = f.tanque != null ? tanqueDoc(String(f.tanque)) : null;
    if (t) {
        if (t.temp != null)
            v[81] = tempAGen(t.temp);
        v[82] = aguaAGen(t.agua);
        if (t.profundidad_m != null)
            v[83] = profDeTanque(t.profundidad_m);
    }
    // genes de vida que la ficha fija en su bloque `vida` (comportamiento, fisiología, rasgos 57–63): mandan sobre los
    // valores por defecto y sobre los del tanque
    const vida = leerVida(f.vida);
    Object.assign(v, vida);
    // rasgos sin gen
    for (const k of SIN_GEN_NUM)
        if (typeof f[k] === "number")
            aj[k] = f[k];
    if (esRgb(f.iris))
        aj.iris = f.iris.slice(0, 3);
    if (esRgb(f.biolum_color))
        aj.biolum_color = f.biolum_color.slice(0, 3);
    if (Array.isArray(f.extras))
        aj.extras = f.extras;
    const otros = {};
    for (const k of Object.keys(f))
        if (!CONOCIDOS.has(k) || (!pez && SOLO_PEZ.has(k)))
            otros[k] = f[k]; // campos que el motor no conoce: se conservan
    if (Object.keys(otros).length)
        aj.otros = otros;
    if (Object.keys(sl).length)
        aj.sl = sl;
    if (Object.keys(piezas).length)
        aj.piezas = piezas;
    aj.explicito = expl;
    const meta = {};
    for (const k of DESCRIPTIVOS)
        if (f[k] !== undefined)
            meta[k] = f[k];
    if (Object.keys(vida).length)
        meta.vida = Object.keys(vida).map(Number).sort((x, y) => x - y); // qué genes traía el bloque (no pasa a la cría)
    aj.meta = meta;
    const sexo = op.sexo ?? (aj.libreas ? sexoBase(f) : "hembra");
    Object.assign(v, forma);
    const g = genomaHomocigoto(v, {
        sexo, semilla: op.semilla ?? 1, ajustes: JSON.parse(JSON.stringify(aj)),
        origen: { tanque: f.tanque != null ? String(f.tanque) : null, fantasia: esFantasia(f.tanque), generacion: 0, ...(typeof f.id === "string" ? { especie: f.id } : {}) },
    });
    // dimorfismo: una especie base es homocigota también aquí. Con varios tipos a la vez (color + aletas…), las dos
    // copias llevan el primero como alelo y la combinación entera como variante («color:color+aletas»): así sus crías
    // no pierden ninguno, y caben tres o más (ver `dimorfismoVisto`).
    ponerCopia(g, 93, dim.length > 1 ? copia(dim[0], dim.join("+")) : dim[0]);
    return g;
}
const txt = (r) => (Array.isArray(r.valor) ? r.valor[0] : String(r.valor));
/** Pieza que dibuja un rasgo de pieza: la variante de la copia que se ve o, si no trae, la primera pieza de ese alelo. */
function piezaDe(n, r, sinPieza) {
    if (r.partes) {
        sinPieza.push(n);
        return null;
    } // copia de un plano de montaje: un pez no la puede montar (ver LEEME, «Qué falta»)
    if (r.estado === "latente")
        return null;
    const alelo = txt(r);
    let va = r.variante[0] ?? null;
    if (Array.isArray(r.valor) && r.valor.length > 1 && (va == null || va === SIN_PIEZA))
        va = r.variante[1] ?? null; // codominante: la que tenga pieza
    if (va === SIN_PIEZA)
        return null;
    if (va != null)
        return va;
    if (esNulo(n, alelo))
        return null;
    const vs = variantesPez(n, alelo);
    if (vs.length)
        return vs[0];
    if (alelo !== String(porDefecto(n)))
        sinPieza.push(n);
    return null;
}
/**
 * Ficha de pez (formato de kit/especies) de un genoma. Con el genoma homocigoto de una especie base devuelve su ficha
 * campo a campo. `tanque`: dónde vive (decide qué queda latente); por defecto, su tanque natal.
 */
export function genomaAFicha(g, op = {}) {
    const F = op.fenotipo ?? expresar(g, { ...op, latentesPlano: op.latentesPlano ?? LATENTES_PEZ });
    return escribirFicha(g, F, true, op);
}
/**
 * Bloque `colores` (color, patrón, efectos) de una criatura de montaje a partir de su genoma: los mismos campos que una
 * ficha de pez, sin los de forma. Lo usa puente_planos.ts.
 */
export function coloresDeGenoma(g, F) {
    const f = escribirFicha(g, F, false, {}).ficha;
    for (const k of [...DESCRIPTIVOS, ...DE_LIBREA, "cm"])
        delete f[k];
    return f;
}
function escribirFicha(g, F, pez, op) {
    const R = F.rasgos;
    const aj = g.ajustes;
    const expl = aj.explicito ?? {};
    const sl = aj.sl ?? {};
    const pz = aj.piezas ?? {};
    const num = (n) => R[n].valor;
    const sinPieza = [];
    const f = {};
    const meta = aj.meta ?? {};
    for (const k of ["id", "nombre", "cientifico"])
        if (meta[k] !== undefined)
            f[k] = meta[k];
    if (op.id)
        f.id = op.id;
    if (op.nombre)
        f.nombre = op.nombre;
    if (!aj.explicito || expl.cm)
        f.cm = red(genATamano(num(2)), 4);
    for (const k of ["tanque", "plano"])
        if (meta[k] !== undefined)
            f[k] = meta[k];
    if (!aj.meta && pez) {
        f.plano = "pez";
        if (g.origen.tanque != null)
            f.tanque = g.origen.tanque;
    } // una cría: sin datos de especie
    if (pez) {
        // cuerpo: arquetipo (116) y cabeza (11)
        // un cuerpo de otro plano no es un arquetipo de pez: si la copia que se ve no lo es, vale el de la otra copia
        const esArq = (x) => !!x && (!!PIEZAS.cuerposPez[x] || !x.startsWith("cuerpo_"));
        const arq = R[116].variante[0];
        const arquetipo = esArq(arq) ? arq : R[116].copias.map((c) => leerCopia(c)[0].variante).find(esArq) ?? "fusiforme";
        const a11 = txt(R[11]);
        const cabeza = R[11].variante[0] ?? CABEZA_DE_ALELO[a11] ?? norm(a11).replace(/ /g, "_");
        f.cuerpo = idCuerpoPez(arquetipo, cabeza);
        // piezas
        for (const [n, campo] of PIEZAS_CAMPOS) {
            const id = piezaDe(n, R[n], sinPieza);
            if (id != null)
                f[campo] = pz[id]?.ficha ? { id, ...pz[id].ficha } : id;
            else if (expl[campo])
                f[campo] = null;
        }
        const r33 = R[33], r34 = R[34];
        const cub = r33.estado !== "latente" && !esNulo(33, txt(r33)) ? piezaDe(33, r33, sinPieza) : piezaDe(34, r34, sinPieza);
        if (cub != null)
            f.cubierta = cub;
        else if (expl.cubierta)
            f.cubierta = null;
        for (const [campo, extra, clave] of [["dorsal", "dorsal_u", "u"], ["anal", "anal_u", "u"], ["pectoral", "pectoral_ang", "ang"]]) {
            const x = pz[typeof f[campo] === "string" ? f[campo] : "_" + campo]?.[clave];
            if (x !== undefined)
                f[extra] = x;
        }
    }
    // discretos y numéricos con gen: se escriben si la especie los traía o si no valen lo que el Laboratorio da por defecto
    for (const [campo, n, def] of DISCRETOS) {
        if (!pez && n === 13)
            continue;
        const x = txt(R[n]);
        if (expl[campo] || x !== def)
            f[campo] = nombreFicha(n, x);
    }
    for (const [campo, n, def, tipo] of NUMERICOS) {
        if (!pez && tipo === "mult")
            continue;
        const x = r5(tipo === "mult" ? genAMult(num(n)) : num(n));
        if (expl[campo] || Math.abs(x - def) > 1e-9)
            f[campo] = x;
    }
    if (txt(R[52]) === "sí")
        f.fluorescente = aj.fluorescente ?? true;
    else if (expl.fluorescente)
        f.fluorescente = false;
    for (const k of SIN_GEN_NUM)
        if (typeof aj[k] === "number")
            f[k] = aj[k];
    if (esRgb(aj.iris))
        f.iris = aj.iris;
    if (esRgb(aj.biolum_color))
        f.biolum_color = aj.biolum_color;
    if (Array.isArray(aj.extras))
        f.extras = aj.extras;
    // color
    const base = hslRgb(num(41) * 360, num(43), num(42));
    f.base = rgb5(base);
    const second = hslRgb(num(44) * 360, num(97), num(96));
    f.second = rgb5(second);
    const mezcla = base.map((x, i) => x * 0.75 + second[i] * 0.25);
    const modo = txt(R[100]);
    const conFin = sl.fin != null || modo === "propio";
    if (conFin) {
        const [, s, l] = sl.fin ? [0, sl.fin[0], sl.fin[1]] : rgbHsl(mezcla);
        f.fin = rgb5(hslRgb(num(101) * 360, s, l));
    }
    if (expl.aletas_modo || modo !== (conFin ? "propio" : "como el cuerpo"))
        f.aletas_modo = modo;
    const dAc = vuelta(num(98) - num(41) - 0.5);
    const autoAcento = dAc < 1e-9 || dAc > 1 - 1e-9; // ¿sigue siendo el tono opuesto al base?
    if (typeof aj.acento_num === "number" && !sl.acento)
        f.acento = aj.acento_num;
    else if (sl.acento || !autoAcento)
        f.acento = rgb5(hslRgb(num(98) * 360, sl.acento?.[0] ?? 0.75, sl.acento?.[1] ?? 0.5));
    if (sl.zona || expl.zona_tono)
        f.zona_tono = rgb5(hslRgb(num(109) * 360, sl.zona?.[0] ?? rgbHsl(second)[1], num(110)));
    if (sl.aleta || expl.aleta_tono) {
        const [, s, l] = sl.aleta ? [0, sl.aleta[0], sl.aleta[1]] : rgbHsl(second);
        f.aleta_tono = rgb5(hslRgb(num(112) * 360, s, l));
    }
    // patrón
    const r47 = R[47], r105 = R[105];
    let p2 = Array.isArray(r105.valor) ? r105.valor[azar(g.semilla, 105).random() < 0.5 ? 0 : 1] : String(r105.valor); // 105 codominante: el de uno de los dos
    if (esNulo(105, p2))
        p2 = "";
    if (Array.isArray(r47.valor)) {
        f.patron = r47.valor.join("+");
        if (p2)
            f.patron2 = p2;
    }
    else if (aj.patron_ab && p2 && !esNulo(47, r47.valor))
        f.patron = `${String(r47.valor)}+${p2}`;
    else {
        if (pez || expl.patron || !esNulo(47, r47.valor))
            f.patron = r47.valor;
        if (p2)
            f.patron2 = p2;
        else if (expl.patron2)
            f.patron2 = null;
    }
    const p1 = String(f.patron ?? "liso").split("+")[0];
    const ang = r5(num(104) * 90);
    if (expl.patron_ang || Math.abs(ang - (ANG_PROPIO[p1] ?? 0)) > 1e-6)
        f.patron_ang = ang;
    if (expl.patron2_d || Math.abs(num(114) - num(48)) > 1e-9)
        f.patron2_d = r5(num(114));
    if (expl.patron2_c || Math.abs(num(115) - num(49)) > 1e-9)
        f.patron2_c = r5(num(115));
    // forma fina (genes 4, 5 y 6): el Laboratorio la lee de genes_lab con solo_forma
    const k4 = r5(genAMult(num(4))), k5 = r5(genAMult(num(5))), k6 = r5(genAMult(num(6)));
    if (pez && (k4 !== 1 || k5 !== 1 || k6 !== 1))
        f.genes_lab = { solo_forma: true, alargamiento: k4, altura: k5, cabeza_escala: k6 };
    for (const k of DESCRIPTIVOS)
        if (meta[k] !== undefined && f[k] === undefined)
            f[k] = meta[k];
    if (pez) {
        const vd = vidaDeGenoma(g);
        if (vd)
            f.vida = vd;
    } // bloque `vida` de la especie base
    if (aj.otros)
        for (const [k, x] of Object.entries(aj.otros))
            if (f[k] === undefined)
                f[k] = x;
    // libreas por sexo: solo si el dimorfismo (93) se expresa
    const lib = aj.libreas;
    let ficha = f;
    if (lib && !(R[93].valor === "ninguno")) {
        if (lib.sexo_ficha !== undefined)
            f.sexo_ficha = lib.sexo_ficha;
        for (const s of ["macho", "hembra"])
            if (lib[s] !== undefined)
                f["librea_" + s] = lib[s];
        if (op.fundirSexo && (g.sexo === "macho" || g.sexo === "hembra")) {
            ficha = fichaSexo(f, g.sexo);
            delete ficha.librea_macho;
            delete ficha.librea_hembra;
            delete ficha.sexo_ficha;
        }
    }
    return { ficha, fenotipo: F, latentes: F.latentes, sinPieza };
}
/** Reglas del tanque de un genoma (el natal), para quien solo tiene el genoma. */
export const tanqueDe = (g) => g.origen.tanque ?? "1";

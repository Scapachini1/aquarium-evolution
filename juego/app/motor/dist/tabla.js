// Tabla de genes en memoria: consulta por número, cromosomas, alelos, copias y variantes.
import { TABLA } from "./datos/genes.js";
import { PIEZAS } from "./datos/piezas.js";
import { PARTES } from "./datos/partes_grupo.js";
export { TABLA, PIEZAS, PARTES };
export const N_GENES = TABLA.genes.length;
export const N_CROMOSOMAS = TABLA.cromosomas.length;
/** GENES[n] = definición del gen n (el índice 0 no se usa). */
export const GENES = [];
for (const g of TABLA.genes)
    GENES[g.n] = g;
/** Números de gen de cada cromosoma (índice 0 = cromosoma 1), en orden. */
export const CROMOSOMAS = TABLA.cromosomas.map((c) => TABLA.genes.filter((g) => g.crom === c.n).map((g) => g.n).sort((a, b) => a - b));
/** Dónde está cada gen: [índice de cromosoma, posición dentro de él]. */
export const POS = [];
CROMOSOMAS.forEach((ns, c) => ns.forEach((n, i) => { POS[n] = [c, i]; }));
export function gen(n) {
    const g = GENES[n];
    if (!g)
        throw new Error(`No existe el gen ${n}`);
    return g;
}
/** Sin tildes, sin guiones bajos, en minúsculas. */
const NORM = new Map();
export function norm(t) {
    const k = String(t ?? "");
    let v = NORM.get(k);
    if (v === undefined) {
        v = k.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/_/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
        if (NORM.size < 20000)
            NORM.set(k, v);
    }
    return v;
}
const INDICE = [];
for (const g of TABLA.genes)
    if (g.alelos)
        INDICE[g.n] = new Map(g.alelos.map((a, i) => [norm(a.nombre), i]));
/**
 * Posición de un alelo en la línea de su gen; -1 si no está. Vale sin tildes y por su comienzo («zonas» → «zonas de
 * acento de las piezas»), como en las fichas.
 */
export function indiceAlelo(n, nombre) {
    const g = gen(n);
    if (!g.alelos || nombre == null || nombre === "")
        return -1;
    const idx = INDICE[n];
    const directo = idx.get(nombre);
    if (directo != null)
        return directo;
    const t = norm(String(nombre).replace(/^✦\s*/, ""));
    const i = idx.get(t);
    if (i != null) {
        if (typeof nombre === "string" && idx.size < 400)
            idx.set(nombre, i);
        return i;
    }
    if (t.length < 3)
        return -1;
    let j = g.alelos.findIndex((a) => norm(a.nombre).startsWith(t));
    if (j < 0) {
        let largo = 0;
        g.alelos.forEach((a, k) => { const x = norm(a.nombre); if (t.startsWith(x) && x.length > largo) {
            largo = x.length;
            j = k;
        } });
    }
    return j;
}
/**
 * Nombre canónico del alelo que coincide exactamente con `nombre` (sin tildes ni mayúsculas), o null. No busca por
 * el comienzo: «cangrejo» no es «cangrejo herradura».
 */
export function aleloExacto(n, nombre) {
    const g = gen(n);
    if (!g.alelos || nombre == null || nombre === "")
        return null;
    const i = INDICE[n].get(norm(String(nombre).replace(/^✦\s*/, "")));
    return i == null ? null : g.alelos[i].nombre;
}
/** Nombre canónico del alelo, o null si no es de la tabla. */
export function aleloCanon(n, nombre) {
    const i = indiceAlelo(n, nombre);
    return i < 0 ? null : gen(n).alelos[i].nombre;
}
export function defAlelo(n, nombre) {
    const i = indiceAlelo(n, nombre);
    return i < 0 ? null : gen(n).alelos[i];
}
export const ALELO_DESCONOCIDO = "?";
/** Variante que significa «sin pieza» en genes que no tienen alelo de ausencia (24, 26…). */
export const SIN_PIEZA = "ninguna";
/** `"alelo:variante"` → sus partes. Una copia simple da una sola parte sin ranura. */
export function leerCopia(c) {
    const t = String(c);
    if (!t.includes(">")) {
        const i = t.indexOf(":");
        return [{ familia: null, ranura: null, alelo: i < 0 ? t : t.slice(0, i), variante: i < 0 ? null : t.slice(i + 1), n: null }];
    }
    return t.split("|").map((p) => {
        const m = /^(?:([^/>]*)\/)?([^>]*)>([^:#]*)(?::([^#]*))?(?:#(\d+))?$/.exec(p);
        if (!m)
            throw new Error(`Copia de montaje mal formada: «${p}»`);
        return { familia: m[1] || null, ranura: m[2] || null, alelo: m[3], variante: m[4] ?? null, n: m[5] != null ? +m[5] : null };
    });
}
export function escribirParte(p) {
    const av = p.variante != null ? `${p.alelo}:${p.variante}` : p.alelo;
    if (p.ranura == null)
        return av;
    return `${p.familia ? p.familia + "/" : ""}${p.ranura}>${av}${p.n != null ? "#" + p.n : ""}`;
}
export const escribirCopia = (ps) => ps.map(escribirParte).join("|");
/** Copia simple `alelo[:variante]`. */
export const copia = (alelo, variante) => (variante != null && variante !== "" ? `${alelo}:${variante}` : alelo);
export const esCompuesta = (c) => typeof c === "string" && c.includes(">");
/** Alelo «nulo» de un gen: el que significa que no hay nada (ninguno, liso, ausente, sin cola…). */
const NULO = /^(ningun[oa]|liso|ausentes?|sin .+|no|0)$/;
const NULOS = [];
export function aleloNulo(n) {
    if (NULOS[n] !== undefined)
        return NULOS[n];
    const g = gen(n);
    const a = g.alelos?.find((x) => NULO.test(norm(x.nombre)));
    return (NULOS[n] = a ? a.nombre : null);
}
export const esNulo = (n, alelo) => { const z = aleloNulo(n); return z != null && norm(z) === norm(alelo); };
/** ¿Domina este alelo en su gen? (solo en genes «Dominan X»). */
export function esDominante(n, alelo) {
    const g = gen(n);
    if (g.herencia.tipo !== "domina")
        return false;
    const c = aleloCanon(n, alelo);
    return c != null && g.herencia.dominantes.includes(c);
}
// ---------------------------------------------------------------- variantes de pez (piezas del kit)
// Categoría de pieza y prefijo de id de cada gen que una ficha de pez monta con una pieza.
export const CAMPOS_PIEZA = {
    12: { campo: "hocico", cat: "hocico", prefijo: ["hocico_"] },
    14: { campo: "boca", cat: "boca", prefijo: ["boca_"] },
    15: { campo: "dientes", cat: "dientes", prefijo: ["dientes_"] },
    16: { campo: "ojo", cat: "ojo", prefijo: ["ojo_"] },
    19: { campo: "respiracion", cat: "respiracion", prefijo: ["resp_"] },
    20: { campo: "cola", cat: "cola", prefijo: ["cola_"] },
    22: { campo: "dorsal", cat: "dorsal", prefijo: ["dorsal_"] },
    24: { campo: "pectoral", cat: "pectoral", prefijo: ["pectoral_"] },
    25: { campo: "pelvica", cat: "pelvica", prefijo: ["pelvica_"] },
    26: { campo: "anal", cat: "anal", prefijo: ["anal_"] },
    27: { campo: "aleta_extra", cat: "aleta_extra", prefijo: ["extra_"] },
    30: { campo: "antena", cat: "antena", prefijo: ["antena_"] },
    31: { campo: "barbillon", cat: "barbillon", prefijo: ["barb_"] },
    33: { campo: "cubierta", cat: "cubierta", prefijo: ["escamas_"] },
    34: { campo: "cubierta", cat: "cubierta", prefijo: ["piel_"] },
    36: { campo: "adorno_cabeza", cat: "adorno_cabeza", prefijo: ["adcab_"] },
    37: { campo: "adorno_cuerpo", cat: "adorno_cuerpo", prefijo: ["adcue_"] },
    38: { campo: "adorno_luz", cat: "adorno_luz", prefijo: ["adluz_"] },
    40: { campo: "adorno_fx", cat: "adorno_fx", prefijo: ["adfx_"] },
};
const VAR_PEZ = {};
for (const [id, p] of Object.entries(PIEZAS.piezas)) {
    const c = CAMPOS_PIEZA[p.gen];
    if (!c || p.cat !== c.cat || !c.prefijo.some((x) => id.startsWith(x)) || p.alelo == null)
        continue;
    ((VAR_PEZ[p.gen] ||= {})[p.alelo] ||= []).push(id);
}
for (const m of Object.values(VAR_PEZ))
    for (const l of Object.values(m))
        l.sort();
/** Piezas de pez que cumplen ese alelo (variantes), en orden; vacío si no hay ninguna. */
export const variantesPez = (n, alelo) => VAR_PEZ[n]?.[alelo] ?? [];
/** Gen y alelo que declara una pieza del kit; null si no es de un gen. */
export function aleloDePieza(id) {
    const p = PIEZAS.piezas[id];
    return p ? { gen: p.gen, alelo: p.alelo } : null;
}
/** Genes que el plano pez no puede dibujar (kit/CATALOGO.md, `planos.pez.latentes`). */
export const GENES_LATENTES_PEZ = [7, 8, 9, 29, 35, 39];
// ---------------------------------------------------------------- partes por grupo
/**
 * Estado de un alelo (o de un gen continuo) para un grupo, según «Partes por grupo»:
 * "si" (✓), "raro" (~: ×0,2 al mutar en tanques reales) o "fantasia" (✦: en tanques reales queda latente).
 * Lo que la tabla no lista es ✓ en todos los grupos.
 */
const ESTADOS = new Map();
export function estadoParte(n, alelo, grupo) {
    if (!grupo)
        return "si";
    const k = n + "|" + (alelo ?? "") + "|" + grupo;
    let e = ESTADOS.get(k);
    if (e === undefined) {
        e = estadoParteSinCache(n, alelo, grupo);
        if (ESTADOS.size < 50000)
            ESTADOS.set(k, e);
    }
    return e;
}
function estadoParteSinCache(n, alelo, grupo) {
    const g = gen(n);
    const origen = PARTES.origen[String(n)];
    if (origen && alelo != null) {
        const c = aleloCanon(n, alelo);
        if (c && origen[c])
            return origen[c].includes(grupo) ? "si" : "fantasia";
    }
    let peor = "si";
    for (const p of PARTES.partes)
        for (const s of p.selectores) {
            if (s.gen !== n)
                continue;
            if (g.tipo === "D") {
                const c = alelo == null ? null : aleloCanon(n, alelo);
                if (c == null)
                    continue;
                if (s.solo && !s.solo.some((x) => norm(x) === norm(c)))
                    continue;
                if (s.salvo && s.salvo.some((x) => norm(x) === norm(c)))
                    continue;
            }
            const e = p.estado[grupo];
            if (!e)
                continue;
            if (e === "fantasia")
                peor = "fantasia";
            else if (e === "raro" && peor === "si")
                peor = "raro";
            // un alelo citado por dos filas (ojo «normal») toma la más permisiva de las que lo nombran expresamente
            if (g.tipo === "D" && s.solo)
                return e;
        }
    return peor;
}

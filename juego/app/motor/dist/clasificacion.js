// Clasificación de una cría: variante, en prueba o especie nueva (kit/CATALOGO.md, «Regla: variante o especie nueva»).
// Funciones puras: quien llama da las candidatas (las especies de su linaje y las especies nuevas ya reconocidas).
import { expresar } from "./expresion.js";
import { genAMult } from "./puente.js";
import { registroPlanos } from "./registro.js";
import { PIEZAS, esNulo, leerCopia, norm } from "./tabla.js";
import { genATamano } from "./tanques.js";
/** Genes que cuentan como rasgo clave y su nombre. */
export const RASGOS_CLAVE = {
    1: "plano corporal", 116: "variante de cuerpo", 2: "tamaño adulto", 4: "alargamiento", 5: "compresión", 16: "tipo de ojo", 20: "cola", 22: "dorsal", 36: "adorno de cabeza",
    41: "tono base", 47: "patrón", 57: "defensa", 58: "electricidad", 59: "sigilo", 60: "movilidad extra", 61: "sentidos", 62: "ataque", 63: "rasgo ✦",
};
export const MINIMO_ESPECIE = 2, GENERACIONES_ESPECIE = 3, FACTOR_TAMANO = 1.5;
const banda = (v) => Math.floor(v / 0.2 + 1e-6);
const junto = (v) => (Array.isArray(v) ? v.map(norm).sort().join("+") : norm(v));
/**
 * Rasgos clave que se ven en una criatura. El alargamiento y la compresión son los nominales de su arquetipo de cuerpo
 * (pez) por los genes 4 y 5. Los rasgos 57–63 entran con su alelo (las fichas aún no los definen: valen el de por defecto).
 * `fenotipo`: el suyo, si ya está calculado (por ejemplo, el que devuelve `cruzar`).
 */
export function rasgosClave(g, ctx = {}, fenotipo) {
    // lo que su plano no dibuja queda latente: lo decide `expresar` según la familia que se exprese (pez o de montaje)
    const F = fenotipo ?? expresar(g, ctx);
    const R = F.rasgos;
    const num = (n) => R[n].valor;
    const arq = R[116].variante[0] ?? "";
    const nominal = PIEZAS.arquetipos[arq] ?? [1, 1];
    // en una pieza sin alelo de la tabla («?») cuenta la pieza
    const alelo = (n) => { const r = R[n]; const v = junto(r.valor); return v === "?" ? `?:${r.variante[0] ?? ""}` : v; };
    const esPez = F.familia === "pez" || (F.familia == null && norm(F.plano) === "pez");
    const r = {
        1: F.familia ?? (F.plano === "?" ? "?:" : norm(F.plano)),
        2: genATamano(num(2)),
        4: banda(nominal[0] * genAMult(num(4))), 5: banda(nominal[1] * genAMult(num(5))),
        16: alelo(16), 20: alelo(20), 22: alelo(22), 36: alelo(36),
        41: Math.floor(((((num(41) * 360) % 360) + 360) % 360) / 60),
        47: junto(R[47].valor),
    };
    // «a+b» de las fichas antiguas: el segundo patrón también es patrón visible
    const p2 = R[105].valor;
    if (g.ajustes.patron_ab && !Array.isArray(p2) && !esNulo(105, p2) && r[47] !== "liso")
        r[47] = [r[47], norm(p2)].sort().join("+");
    for (let n = 57; n <= 63; n++)
        r[n] = alelo(n);
    // variante de cuerpo: la que se dibuja (la de una copia que sea de la familia que se expresa, si se conocen los planos)
    if (!esPez) {
        const cuerpos = F.familia ? registroPlanos()?.planos[F.familia]?.cuerpos : undefined;
        const copias116 = R[116].copias.map((c) => leerCopia(c)[0].variante);
        r[116] = (cuerpos && !(arq in cuerpos) ? copias116.find((c) => c != null && c in cuerpos) : null) ?? arq;
    }
    return r;
}
/** Rasgos clave en los que se diferencian dos criaturas (números de gen). */
export function diferencias(a, b) {
    const d = [];
    for (const n of Object.keys(RASGOS_CLAVE).map(Number)) {
        const x = a[n], y = b[n];
        if (x === undefined && y === undefined)
            continue;
        if (n === 2) {
            if (typeof x === "number" && typeof y === "number" && x > 0 && y > 0 && Math.max(x, y) / Math.min(x, y) >= FACTOR_TAMANO)
                d.push(n);
            continue;
        }
        if (String(x) !== String(y))
            d.push(n);
    }
    return d;
}
/**
 * Clasifica una cría frente a sus candidatas (las especies de su linaje y las especies nuevas ya reconocidas; nunca una
 * especie base ajena a su linaje):
 * - a un solo rasgo clave de la más cercana, o solo en rasgos no clave → variante de esa especie;
 * - a dos o más → especie nueva si esa combinación lleva 3 generaciones seguidas; si no, en prueba.
 * `generacionesEstables`: cuántas generaciones seguidas lleva esa combinación de rasgos clave (ver `generacionesEstables`).
 */
export function clasificar(rasgos, candidatas, generaciones = 1, op = {}) {
    const minimo = op.minimo ?? MINIMO_ESPECIE, hacen = op.generaciones ?? GENERACIONES_ESPECIE;
    let mejor = null;
    for (const c of candidatas) {
        const d = diferencias(rasgos, c.rasgos);
        if (!mejor || d.length < mejor.d.length || (d.length === mejor.d.length && !!c.linaje && !mejor.c.linaje))
            mejor = { c, d };
    }
    if (!mejor)
        return { tipo: generaciones >= hacen ? "especie_nueva" : "en_prueba", referencia: null, diferencias: [], nombres: [] };
    const tipo = mejor.d.length < minimo ? "variante" : generaciones >= hacen ? "especie_nueva" : "en_prueba";
    return { tipo, referencia: mejor.c.id, diferencias: mejor.d, nombres: mejor.d.map((n) => RASGOS_CLAVE[n]) };
}
/**
 * Generaciones seguidas que lleva la combinación de rasgos clave de la última: `linea` va de la más antigua a la más
 * nueva (una entrada por generación de la línea de la cría, ella incluida).
 */
export function generacionesEstables(linea) {
    if (!linea.length)
        return 0;
    const ultima = linea[linea.length - 1];
    let n = 0;
    for (let i = linea.length - 1; i >= 0 && diferencias(linea[i], ultima).length === 0; i--)
        n++;
    return n;
}

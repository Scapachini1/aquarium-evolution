// Genoma: dos copias por gen, agrupadas en 9 cromosomas.
import { CROMOSOMAS, GENES, POS, aleloNulo, gen, N_GENES } from "./tabla.js";
/**
 * Valor por defecto de un gen cuando nadie lo define: en los discretos, el primer alelo dominante, el alelo nulo
 * («ninguno», «liso»…) o el primero de la lista; en los continuos, 0,5.
 */
export function porDefecto(n) {
    const g = gen(n);
    if (g.tipo === "C")
        return 0.5;
    if (g.herencia.tipo === "domina")
        return g.herencia.dominantes[0];
    return aleloNulo(n) ?? g.alelos[0].nombre;
}
/** Genoma homocigoto a partir de un valor por gen (los que falten, su valor por defecto). */
export function genomaHomocigoto(valores = {}, extra = {}) {
    const cromosomas = CROMOSOMAS.map((ns) => {
        const h = ns.map((n) => valores[n] ?? porDefecto(n));
        return [h, h.slice()];
    });
    return {
        v: 1, cromosomas, sexo: extra.sexo ?? "hembra", semilla: extra.semilla ?? 1,
        origen: extra.origen ?? { tanque: null, fantasia: false, generacion: 0 }, ajustes: extra.ajustes ?? {},
    };
}
/** Las dos copias de un gen: [la del primer juego, la del segundo]. */
export function copias(g, n) {
    const p = POS[n];
    if (!p)
        throw new Error(`No existe el gen ${n}`);
    const par = g.cromosomas[p[0]];
    return [par[0][p[1]], par[1][p[1]]];
}
/** Cambia una copia (0 o 1) o las dos (`cual` sin dar) de un gen. Modifica el genoma. */
export function ponerCopia(g, n, valor, cual) {
    const p = POS[n];
    if (!p)
        throw new Error(`No existe el gen ${n}`);
    const par = g.cromosomas[p[0]];
    if (cual == null || cual === 0)
        par[0][p[1]] = valor;
    if (cual == null || cual === 1)
        par[1][p[1]] = valor;
    return g;
}
export const esHomocigoto = (g, n) => { const [a, b] = copias(g, n); return a === b; };
export function clonar(g) {
    return {
        ...g,
        cromosomas: g.cromosomas.map(([a, b]) => [a.slice(), b.slice()]),
        origen: { ...g.origen, ...(g.origen.visual ? { visual: { ...g.origen.visual } } : {}) },
        ajustes: JSON.parse(JSON.stringify(g.ajustes)),
    };
}
/** Comprueba la forma del genoma; devuelve la lista de problemas (vacía si está bien). */
export function validar(g) {
    const e = [];
    if (g.cromosomas.length !== CROMOSOMAS.length)
        e.push(`tiene ${g.cromosomas.length} cromosomas y deben ser ${CROMOSOMAS.length}`);
    CROMOSOMAS.forEach((ns, c) => {
        const par = g.cromosomas[c];
        if (!par)
            return;
        for (const j of [0, 1]) {
            if (par[j].length !== ns.length) {
                e.push(`cromosoma ${c + 1}, juego ${j}: ${par[j].length} genes y deben ser ${ns.length}`);
                continue;
            }
            ns.forEach((n, i) => {
                const v = par[j][i], d = GENES[n];
                if (d.tipo === "C" ? !(typeof v === "number" && v >= 0 && v <= 1) : typeof v !== "string" || v === "")
                    e.push(`gen ${n} (${d.nombre}), juego ${j}: valor no válido ${JSON.stringify(v)}`);
            });
        }
    });
    return e;
}
/** Todas las copias en una lista plana por número de gen: `plano[n] = [a, b]` (para guardar o mirar). */
export function aTabla(g) {
    const o = {};
    for (let n = 1; n <= N_GENES; n++)
        o[n] = copias(g, n);
    return o;
}
export const SEXOS = ["macho", "hembra", "hermafrodita", "tercero"];

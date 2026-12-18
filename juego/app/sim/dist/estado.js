// Consultas y operaciones básicas sobre el estado: tanques, individuos, capacidad, diario.
import { AJUSTES } from "./ajustes.js";
import { puedeVivir } from "./ambiente.js";
import { alelosVistos, expresar, genATamano, tanqueDoc, norm } from "./motor.js";
export function tanqueDe(p, id) {
    const t = p.tanques[id];
    if (!t)
        throw new Error(`El tanque «${id}» no está abierto`);
    return t;
}
/** Individuos que viven en un tanque, por orden de llegada (huevos y alevines sin decidir incluidos). */
export const individuosDe = (p, tanque) => tanqueDe(p, tanque).individuos.map((id) => p.individuos[id]);
/** Los que cuentan para el límite: todos menos las crías de una puesta sin decidir. */
export const residentes = (p, tanque) => individuosDe(p, tanque).filter((i) => i.puesta == null);
export function capacidad(tanque) {
    const clase = tanqueDoc(tanque)?.tamano ?? "M";
    return AJUSTES.capacidad[clase] ?? AJUSTES.capacidad.M ?? 20;
}
export const libres = (p, tanque) => capacidad(tanque) - residentes(p, tanque).length;
/** Fenotipo de un genoma en el tanque donde vive (el motor deja latente lo que su plano no puede dibujar). */
export const fenotipoEn = (g, tanque) => expresar(g, { tanque });
/** Alelos que se ven de un gen discreto (o que se verían, si está latente), sin tildes y en minúsculas. */
export const alelos = (r) => alelosVistos(r);
export function derivar(g, tanque, F) {
    const R = F.rasgos;
    const num = (n) => R[n].valor;
    const texto = (n) => alelos(R[n]).join("+");
    return {
        cm: genATamano(num(2)), plano: F.plano, familia: F.familia, grupo: F.grupo, sistema: norm(F.sistemaSexual),
        vistoso: num(21) >= AJUSTES.umbralVistoso || num(28) >= AJUSTES.umbralVistoso,
        encaja: puedeVivir(g, tanque, F).ok,
        cazador: alelos(R[69]).includes("cazador activo"),
        inmortal: alelos(R[95]).includes("rejuvenecimiento"),
        fino: AJUSTES.genesFinos.map(texto).join("|"),
        tono: num(41) * 360, saturacion: num(43), luz: num(42),
        conHuevo: AJUSTES.modosConHuevo.some((m) => alelos(R[88]).includes(norm(m))),
    };
}
/** Apunta un suceso en el diario de la partida y en la lista de lo ocurrido en este avance. */
export function apuntar(p, s, salida) {
    const su = { t: p.reloj.t, ...s };
    if (su.entrada && su.nombre == null) {
        const n = p.catalogo.entradas[su.entrada]?.nombre;
        if (n)
            su.nombre = n;
    }
    p.diario.push(su);
    if (p.diario.length > AJUSTES.diarioMax)
        p.diario.splice(0, p.diario.length - AJUSTES.diarioMax);
    salida?.push(su);
}
export const nuevoId = (p, clase) => `${clase === "individuo" ? "i" : clase === "puesta" ? "p" : "L"}${++p.cuenta[clase]}`;
export const numeroDe = (id) => Number(id.slice(1)) || 0;
/** Nodo de árbol de un individuo, para colgarlo en sus crías. `nivel` 1: con sus padres; 2: solo sus planos. */
export function nodoDe(i, nombre, nivel) {
    const n = { id: i.id, entrada: i.entrada, nombre, sexo: i.genoma.sexo, plano: i.d.plano };
    if (nivel === 1)
        n.padres = i.arbol.map((x) => (x ? { id: x.id, entrada: x.entrada, nombre: x.nombre, sexo: x.sexo, plano: x.plano, planosPadres: (x.padres ?? []).filter((y) => y).map((y) => y.plano) } : null));
    return n;
}
/** Planos corporales de sus abuelos y bisabuelos (hasta 12), para la receta de la Hidra quimérica. */
export function planosDeAbuelos(arbol) {
    const out = [];
    for (const padre of arbol)
        for (const abuelo of padre?.padres ?? []) {
            if (!abuelo)
                continue;
            out.push(abuelo.plano, ...(abuelo.planosPadres ?? []));
        }
    return out;
}
/** ¿Son hermanos, o uno es progenitor del otro? (mecánica 8: endogamia) */
export function emparentados(a, b) {
    if (a.padres.includes(b.id) || b.padres.includes(a.id))
        return true;
    return a.padres.some((x) => x != null && b.padres.includes(x));
}

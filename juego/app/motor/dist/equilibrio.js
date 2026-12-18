const sinTildes = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
/** Lo que dice el documento, tal cual («Mutación»): 3 % por gen, 80/15/5 %, desviación 0,05, gen 1 al 0,1 %. */
export const MUTACION_DOCUMENTO = Object.freeze({
    escala: 1, tasaDeTabla: true, multiplicador: {}, soloVecino: [], desviacionGeneral: 0.05, desviacion: {}, rareza: {},
});
const RARO = 0.1;
/**
 * Valores de partida (provisionales, a confirmar por el dueño):
 * - escala 0,1: unas 0,7 mutaciones por cría en un tanque real (3 %) y unas 2,4 en Sin reglas (10 %);
 * - genes 1 (plano), 88 (reproducción) y 90 (sistema sexual): un décimo de la tasa y solo al alelo vecino;
 * - gen 2 (tamaño): una mutación típica multiplica o divide el tamaño por 1,15 (antes, por 2,4);
 * - rasgos 57–63: los alelos que no son «ninguno» salen 1 de cada 10 veces.
 */
export const MUTACION_PROVISIONAL = Object.freeze({
    escala: 0.1,
    tasaDeTabla: false,
    multiplicador: { 1: 0.1, 88: 0.1, 90: 0.1 },
    soloVecino: [1, 88, 90],
    desviacionGeneral: 0.05,
    desviacion: { 2: Math.log(1.15) / Math.log(4000 / 1e-4) }, // la escala del gen 2 va de 1 µm a 40 m, logarítmica
    rareza: {
        57: { "*": RARO, ninguna: 1 }, 58: { "*": RARO, ninguna: 1 }, 59: { "*": RARO, ninguno: 1 }, 60: { "*": RARO, ninguna: 1 },
        61: { "*": RARO, normales: 1 }, 62: { "*": RARO, ninguno: 1 }, 63: { "*": RARO, ninguno: 1 },
    },
});
const copiar = (a) => JSON.parse(JSON.stringify(a));
/** Ajustes en vigor. Se cambian con `ajustarMutacion` (o a mano: es un objeto corriente). */
export const AJUSTES_MUTACION = copiar(MUTACION_PROVISIONAL);
/**
 * Cambia los ajustes de mutación: `"documento"` (reglas del documento tal cual), `"provisional"` (valores de partida)
 * o los campos que se den. Devuelve los ajustes en vigor.
 */
export function ajustarMutacion(cambios) {
    const nuevos = cambios === "documento" ? copiar(MUTACION_DOCUMENTO) : cambios === "provisional" ? copiar(MUTACION_PROVISIONAL) : copiar({ ...AJUSTES_MUTACION, ...cambios });
    for (const k of Object.keys(AJUSTES_MUTACION))
        delete AJUSTES_MUTACION[k];
    Object.assign(AJUSTES_MUTACION, nuevos);
    RAREZAS.clear();
    return AJUSTES_MUTACION;
}
/** Tasa de mutación de un gen (por copia heredada) con la tasa del tanque. Con la tasa del tanque a 0, no muta nada. */
export function tasaDeGen(n, tasaTanque, tasaPropia) {
    if (!(tasaTanque > 0))
        return 0;
    const A = AJUSTES_MUTACION;
    const base = A.tasaDeTabla && tasaPropia != null ? tasaPropia : tasaTanque * (A.multiplicador[n] ?? 1);
    return Math.min(1, Math.max(0, base * A.escala));
}
/** Desviación típica de la mutación de un gen continuo. */
export const desviacionDeGen = (n) => AJUSTES_MUTACION.desviacion[n] ?? AJUSTES_MUTACION.desviacionGeneral;
export const mutaSoloAlVecino = (n) => AJUSTES_MUTACION.soloVecino.includes(n);
const RAREZAS = new Map();
/** Rareza de un alelo como destino de una mutación (1 = sin rareza). */
export function rarezaDeAlelo(n, a) {
    const tabla = AJUSTES_MUTACION.rareza[n];
    if (!tabla)
        return 1;
    const k = n + "|" + a.nombre;
    let v = RAREZAS.get(k);
    if (v === undefined) {
        const t = sinTildes(a.nombre);
        const propia = Object.entries(tabla).find(([x]) => x !== "*" && sinTildes(x) === t);
        v = Math.min(1, Math.max(0, propia ? propia[1] : tabla["*"] ?? 1));
        RAREZAS.set(k, v);
    }
    return v;
}
/** Mutaciones esperadas por cría con una tasa de tanque (119 genes, dos copias), con los ajustes en vigor. */
export function mutacionesEsperadas(tasaTanque, genes) {
    let s = 0;
    for (const g of genes)
        s += 2 * tasaDeGen(g.n, tasaTanque, g.tasaMutacion);
    return s;
}

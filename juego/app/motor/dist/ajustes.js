import { difTono, esRgb, hslRgb, red, rgbHsl, vuelta } from "./color.js";
const esDic = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
const copiaProfunda = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
/** Claves que describen a la especie y no pasan a la cría. */
export const AJUSTES_NO_HEREDABLES = ["meta"];
/**
 * Mezcla de dos colores como una cría: tono por el camino corto y luminosidad y saturación medias. En tanques reales
 * (`fantasia` = false; decisión 16) no se cruza la rueda: si los tonos están a más de 60°, el tono de uno de los dos y
 * solo un 25 % de acercamiento al otro en luminosidad y saturación. Un gris (saturación < 0,12) no tiene tono.
 * Es la misma regla que `mezclaColor` de lab/js/planos.js.
 */
export function mezclaRgb(a, b, rng, fantasia) {
    let [ha, sa, la] = rgbHsl(a), [hb, sb, lb] = rgbHsl(b);
    let h;
    if (sa < 0.12 || sb < 0.12)
        h = sa < sb ? hb : ha;
    else {
        const d = difTono(ha / 360, hb / 360);
        if (!fantasia && Math.abs(d) > 1 / 6) {
            if (rng.random() < 0.5) {
                [ha, hb] = [hb, ha];
                [sa, sb] = [sb, sa];
                [la, lb] = [lb, la];
            }
            return hslRgb(ha, sa + (sb - sa) * 0.25, la + (lb - la) * 0.25).map((x) => red(x, 4));
        }
        h = vuelta(ha / 360 + d * 0.5) * 360;
    }
    return hslRgb(h, (sa + sb) / 2, (la + lb) / 2).map((x) => red(x, 4));
}
function mezclar(x, y, rng, fantasia) {
    if (typeof x === "number" && typeof y === "number")
        return red((x + y) / 2, 5);
    if (esRgb(x) && esRgb(y) && x.length === 3 && y.length === 3)
        return mezclaRgb(x, y, rng, fantasia);
    if (Array.isArray(x) && Array.isArray(y) && x.length === y.length && x.every((v) => typeof v === "number") && y.every((v) => typeof v === "number")) {
        return x.map((v, i) => red((v + y[i]) / 2, 5));
    }
    if (esDic(x) && esDic(y)) {
        const o = {};
        for (const k of [...new Set([...Object.keys(x), ...Object.keys(y)])].sort()) {
            o[k] = k in x && k in y ? mezclar(x[k], y[k], rng, fantasia) : copiaProfunda(k in x ? x[k] : y[k]);
        }
        return o;
    }
    return copiaProfunda(rng.random() < 0.5 ? x : y);
}
/**
 * Ajustes de una cría: lo que tienen los dos progenitores se mezcla (números: la media; colores: `mezclaRgb`; tablas
 * por pieza: la unión; lo demás: de uno de los dos). Lo que solo tiene uno pasa al 50 %, salvo las tablas, que pasan
 * siempre (son datos por pieza o por sexo que solo se usan si el gen correspondiente se expresa).
 */
export function heredarAjustes(a, b, rng, fantasia) {
    const o = {};
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
        if (AJUSTES_NO_HEREDABLES.includes(k))
            continue;
        const x = a[k], y = b[k];
        if (x !== undefined && y !== undefined)
            o[k] = mezclar(x, y, rng, fantasia);
        else {
            const v = x !== undefined ? x : y;
            if (esDic(v) || rng.random() < 0.5)
                o[k] = copiaProfunda(v);
        }
    }
    return o;
}

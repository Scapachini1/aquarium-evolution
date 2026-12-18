/** h en grados, s y l en 0..1. */
export function hslRgb(h, s, l) {
    h = (((h % 360) + 360) % 360) / 360;
    if (s === 0)
        return [l, l, l];
    const m2 = l <= 0.5 ? l * (1 + s) : l + s - l * s;
    const m1 = 2 * l - m2;
    const v = (hue) => {
        hue = ((hue % 1) + 1) % 1;
        if (hue < 1 / 6)
            return m1 + (m2 - m1) * hue * 6;
        if (hue < 0.5)
            return m2;
        if (hue < 2 / 3)
            return m1 + (m2 - m1) * (2 / 3 - hue) * 6;
        return m1;
    };
    return [v(h + 1 / 3), v(h), v(h - 1 / 3)];
}
/** → [h en grados, s, l]. Un gris devuelve tono 0. */
export function rgbHsl(c) {
    const r = c[0], g = c[1], b = c[2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = (mx + mn) / 2;
    if (mx === mn)
        return [0, 0, l];
    const d = mx - mn;
    const s = l <= 0.5 ? d / (mx + mn) : d / (2 - mx - mn);
    let h;
    if (mx === r)
        h = (g - b) / d + (g < b ? 6 : 0);
    else if (mx === g)
        h = (b - r) / d + 2;
    else
        h = (r - g) / d + 4;
    return [h * 60, s, l];
}
export const esRgb = (x) => Array.isArray(x) && x.length >= 3 && x.slice(0, 3).every((v) => typeof v === "number");
/** Diferencia de tono b − a por el camino corto, en vueltas: (−0,5, 0,5]. Los tonos van en 0..1. */
export function difTono(a, b) {
    let d = (b - a) % 1;
    if (d > 0.5)
        d -= 1;
    if (d <= -0.5)
        d += 1;
    return d;
}
export const vuelta = (x) => ((x % 1) + 1) % 1;
export const acota = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const red = (x, d = 5) => { const k = 10 ** d; return Math.round(x * k) / k; };

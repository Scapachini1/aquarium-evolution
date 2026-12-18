// Azar con semilla (mulberry32). Es el mismo generador que `azar()` de lab/js/planos.js: misma semilla, misma secuencia.
/** `serie` da generadores independientes para la misma semilla (una cría de la camada cada uno). */
export function azar(semilla = 1, serie = 0) {
    let a = ((Math.imul(semilla | 0, 0x9e3779b1) ^ Math.imul((serie | 0) + 1, 0x85ebca6b)) >>> 0) || 1;
    if (!serie)
        a = (semilla >>> 0) || 1;
    const random = () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
        random,
        choice: (l) => l[Math.floor(random() * l.length)],
        gauss: (mu = 0, sigma = 1) => mu + sigma * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()),
        entero: (n) => Math.floor(random() * n),
        prob: (p) => random() < p,
        semilla: () => (Math.floor(random() * 4294967296) >>> 0) || 1,
    };
}
/** Semilla estable a partir de un texto (FNV-1a). */
export function semillaDe(texto) {
    let h = 2166136261;
    for (let i = 0; i < texto.length; i++)
        h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
    return (h >>> 0) || 1;
}
/** Elige un índice con probabilidad proporcional a su peso; -1 si todos son 0. */
export function ponderado(pesos, rng) {
    let total = 0;
    for (const w of pesos)
        total += w;
    if (!(total > 0))
        return -1;
    let x = rng.random() * total;
    for (let i = 0; i < pesos.length; i++) {
        x -= pesos[i];
        if (x < 0)
            return i;
    }
    return pesos.length - 1;
}

// Puente con los assets (planos de montaje, todo lo que no es pez): genotipo de forma de lab/js/planos.js ↔ genoma.
//   genotipoAGenoma(genotipo, plano, { ficha })  → genoma homocigoto de una especie base de montaje
//   genomaAGenotipo(genoma, planos)              → genotipo de forma que `montar()` de planos.js ya sabe dibujar
// Reglas: kit/FORMA_PLANOS.md, secciones c («Qué gen manda en cada ranura») y d («Reglas de cruce»).
import { azar } from "./azar.js";
import { red } from "./color.js";
import { expresar, resolverRanura } from "./expresion.js";
import { copias } from "./genoma.js";
import { LATENTES_PEZ, coloresDeGenoma, esFichaDePez, fichaAGenoma, genAMult, genomaAFicha, leerFicha, multAGen } from "./puente.js";
import { ponerRegistroPlanos, registroPlanos } from "./registro.js";
import { ALELO_DESCONOCIDO, GENES, PIEZAS, aleloCanon, aleloExacto, aleloNulo, copia, escribirCopia, esCompuesta, estadoParte, gen, leerCopia, norm } from "./tabla.js";
import { reglasDe } from "./tanques.js";
/** Tipos de ranura que se pueden injertar en otro plano (lab/js/planos.js, TIPOS_INJERTABLES). */
export const TIPOS_INJERTABLES = ["pinza", "pata", "pata_del", "cola", "dorsal", "anal", "boca", "antena", "brazos", "concha", "ojo", "cabeza"];
/** Límites de los genes continuos de talla de un montaje (FORMA_PLANOS.md, «Qué escala cada gen continuo»). */
export const LIM_K = [0.7, 1.45];
export const LIM_CUERPO_K = [0.85, 1.2];
const r3 = (x) => red(x, 3);
const clave = (familia, ranura) => `${familia}/${ranura}`;
const acotaK = (x, l) => Math.min(l[1], Math.max(l[0], x));
/** Grupo de cada familia de forma (para `compatibles` y `expresar`). */
export const gruposDe = (planos) => Object.fromEntries(Object.values(planos).map((P) => [P.plano, P.grupo]));
/** Para `cruzar(..., { cuerpos })`: los cuerpos de la familia a la que pertenece un cuerpo (el gen 116 muta entre ellos). */
export function cuerposDePlanos(planos) {
    const de = new Map();
    for (const P of Object.values(planos)) {
        const l = Object.keys(P.cuerpos);
        for (const c of l)
            de.set(c, l);
    }
    return (c) => de.get(c) ?? [];
}
// ---------------------------------------------------------------- registro de planos
/** Genes de partes del cuerpo: los que un plano puede no saber dibujar (documento, «Genes latentes»). */
export const GENES_DE_PARTES = [7, 8, 9, 12, 14, 15, 16, 18, 19, 20, 22, 24, 25, 26, 27, 29, 30, 31, 35, 36, 37, 38, 39];
/**
 * Genes que una familia de forma no puede dibujar: los genes de partes que no gobiernan ninguna de sus ranuras.
 * Para el pez, los de kit/CATALOGO.md (`LATENTES_PEZ`).
 */
export function latentesDeFamilia(P) {
    if (P === "pez" || P.plano === "pez")
        return LATENTES_PEZ;
    const usa = new Set();
    for (const R of Object.values(P.ranuras)) {
        for (const n of R.genes ?? [])
            usa.add(n);
        if (R.gen_n != null)
            usa.add(R.gen_n);
    }
    return GENES_DE_PARTES.filter((n) => !usa.has(n));
}
/** Genes latentes de cada familia de forma (y del pez), para `expresar(…, { latentesPorFamilia })`. */
export const latentesDePlanos = (planos) => ({ pez: LATENTES_PEZ, ...Object.fromEntries(Object.values(planos).map((P) => [P.plano, latentesDeFamilia(P)])) });
const limpio = (x) => String(x ?? "").replace(/\(extint[oa]s?\)/g, "").replace(/^\s*✦\s*/, "").trim();
/**
 * Da al motor las familias de forma de la app (`planos/<familia>.json`, por nombre de familia). A partir de aquí
 * `expresar`, `compatibles`, `cruzar`, `rasgosClave`, `genomaAGenotipo` y `genomaADibujo` conocen el grupo, los genes
 * latentes y los cuerpos de cada familia sin que haya que pasárselos. `null` lo quita. Devuelve el registro.
 */
export function registrarPlanos(planos) {
    if (!planos) {
        ponerRegistroPlanos(null);
        return null;
    }
    const familiaDeDoc = {}, familiaDeMontaje = {};
    for (const fam of Object.keys(planos).sort()) {
        const P = planos[fam];
        for (const nombre of [...(P.planos_montaje ?? []), ...String(P.plano_doc ?? "").split("/")].map(limpio).filter(Boolean)) {
            familiaDeDoc[norm(aleloExacto(1, nombre) ?? nombre)] ??= P.plano;
        }
        for (const mid of Object.keys(P.individuos ?? {}))
            familiaDeMontaje[mid] ??= P.plano;
    }
    const r = { planos, grupos: gruposDe(planos), latentes: latentesDePlanos(planos), cuerpos: cuerposDePlanos(planos), familiaDeDoc, familiaDeMontaje };
    ponerRegistroPlanos(r);
    return r;
}
/** Los planos registrados con `registrarPlanos`, o null. */
export const planosRegistrados = () => registroPlanos()?.planos ?? null;
function planosO(planos) {
    const p = planos ?? planosRegistrados();
    if (!p)
        throw new Error("Faltan los planos de montaje: pásalos o regístralos con registrarPlanos(planos)");
    return p;
}
/** Familia de forma a la que pertenece un montaje del kit, o null. */
export function familiaDeMontaje(mid, planos) {
    const reg = registroPlanos();
    if (!planos || planos === reg?.planos)
        return reg?.familiaDeMontaje[mid] ?? null;
    for (const fam of Object.keys(planos).sort())
        if (planos[fam].individuos?.[mid])
            return fam;
    return null;
}
/**
 * Genotipo de forma de una especie base de montaje a partir de su ficha (`kit/especies`): lo mismo que
 * `K.genotipo(id)` de lab/js/planos.js, sin necesidad del Laboratorio. `coloresMontaje`: el bloque `colores` de su
 * montaje (`catalogo.montajes[id].colores`), sobre el que mandan los `colores` de la ficha.
 */
export function genotipoDeFicha(ficha, planos, coloresMontaje) {
    const P0 = planosO(planos);
    const mid = typeof ficha.montaje === "string" ? ficha.montaje : null;
    if (!mid)
        throw new Error(`«${String(ficha.id)}» no tiene montaje`);
    const fam = familiaDeMontaje(mid, P0);
    const ind = fam ? P0[fam].individuos?.[mid] : undefined;
    if (!fam || !ind)
        throw new Error(`el montaje «${mid}» no está en ninguna familia de forma (no es separable en alelos o falta volver a derivar los planos)`);
    const col = { ...(coloresMontaje ?? {}), ...(ficha.colores ?? {}) };
    return {
        plano: fam, cuerpo: ind.cuerpo, alelos: { ...ind.alelos }, n: { ...(ind.n ?? {}) }, k: { ...(ind.k ?? {}) }, cuerpo_k: [1, 1], injertos: [],
        colores: col, de: [String(ficha.id ?? mid)], plantilla: mid, bases: esRgbLista(col.base) ? { [mid]: col.base } : {},
    };
}
const esRgbLista = (x) => Array.isArray(x);
/**
 * Genoma homocigoto de una especie base cualquiera a partir de su ficha: un pez (`fichaAGenoma`) o una criatura de
 * montaje (`genotipoDeFicha` + `genotipoAGenoma`). Lanza un error, con el porqué, si no se puede.
 */
export function especieAGenoma(ficha, op = {}) {
    if (esFichaDePez(ficha))
        return fichaAGenoma(ficha, op);
    if (typeof ficha.montaje !== "string")
        throw new Error(`«${String(ficha?.id)}» no tiene cuerpo de pez ni montaje`);
    const planos = planosO(op.planos);
    const g = genotipoDeFicha(ficha, planos, op.montajes?.[ficha.montaje]?.colores);
    return genotipoAGenoma(g, planos[g.plano], { ficha, sexo: op.sexo, semilla: op.semilla });
}
/** Alelo de la tabla que cumple una variante en un gen: el que declaran sus piezas, o «?». */
export function aleloDoc(P, ranura, variante, n) {
    const A = P.alelos[ranura]?.[variante];
    const d = A?.gen_doc?.find((x) => x[0] === n);
    if (d) {
        const c = aleloCanon(n, d[1]);
        if (c)
            return c;
    }
    for (const id of A?.piezas ?? variante.split("+")) {
        const p = PIEZAS.piezas[id];
        if (p && p.gen === n && p.alelo)
            return p.alelo;
    }
    return ALELO_DESCONOCIDO;
}
/**
 * Genes que en un pez monta una pieza (o dan forma a la cabeza) y cuyo valor por defecto es un alelo que se ve. En una
 * criatura de montaje sin ranura para ellos se guardan como «?» (sin información) en vez de con ese valor por defecto.
 */
export const GENES_SIN_INFORMACION = [11, 12, 13, 14, 16, 19, 20, 22, 24, 25, 26, 33, 34];
/** Alelo de un gen de repeticiones (8, 9) más cercano a una cuenta. */
function aleloDeCuenta(n, cuenta) {
    const al = gen(n).alelos;
    let mejor = al[0].nombre, dist = Infinity;
    for (const a of al) {
        const x = parseFloat(a.nombre);
        if (!Number.isNaN(x) && Math.abs(x - cuenta) < dist) {
            dist = Math.abs(x - cuenta);
            mejor = a.nombre;
        }
    }
    const max = Math.max(...al.map((a) => parseFloat(a.nombre)).filter((x) => !Number.isNaN(x)));
    return cuenta > max * 1.25 && al.some((a) => a.nombre === "muchos") ? "muchos" : mejor;
}
/**
 * Genoma homocigoto de una criatura de montaje a partir de su genotipo de forma (`K.genotipo(id)` de planos.js) y de su
 * familia `P` (`planos/<familia>.json`).
 * - Gen 1: plano del documento con la familia como variante («crustáceo:cangrejo»). Gen 116: el cuerpo.
 * - Cada ranura va al primer gen que la gobierna, como una parte `familia/ranura>alelo:variante#n` de la copia.
 * - Los continuos de talla (17, 21, 23, 28, 117, 118, 119) llevan la media de sus ranuras; lo que cada ranura se aparta
 *   de esa media queda en `ajustes.k_rel`.
 */
export function genotipoAGenoma(g, P, op = {}) {
    const ficha = op.ficha ?? {};
    const v = {};
    // gen 1: el plano del documento que diga la ficha o, si no casa, el primero de la familia que sí
    const candidatos = [ficha.plano, ...(P.planos_montaje ?? []), ...String(P.plano_doc ?? "").split("/")].map((x) => String(x ?? "").replace(/\(extinto\)/g, "").replace(/^\s*✦\s*/, "").trim()).filter(Boolean);
    // coincidencia exacta primero («cangrejo» no es «cangrejo herradura»: es el «crustáceo» de su familia); solo si
    // ningún candidato es un plano de la tabla tal cual se busca por el comienzo
    let a1 = null;
    for (const c of candidatos) {
        a1 = aleloExacto(1, c);
        if (a1)
            break;
    }
    if (!a1)
        for (const c of candidatos) {
            a1 = aleloCanon(1, c);
            if (a1)
                break;
        }
    v[1] = copia(a1 ?? ALELO_DESCONOCIDO, P.plano);
    v[116] = copia("cuerpo", g.cuerpo);
    const ck = g.cuerpo_k ?? [1, 1];
    v[4] = multAGen(ck[0] ?? 1);
    v[5] = multAGen(ck[1] ?? 1);
    // ranuras → partes de la copia de su gen
    const partes = {};
    const sinGen = {};
    const kDe = {};
    const kRel = {};
    for (const r of Object.keys(P.ranuras).sort()) {
        const R = P.ranuras[r], aid = g.alelos[r] ?? null;
        const n = R.genes?.[0];
        if (n == null || !GENES[n] || GENES[n].tipo !== "D" || n === 1 || n === 116) {
            if (aid != null)
                sinGen[clave(P.plano, r)] = { alelo: aid, n: g.n[r] ?? null, k: g.k[r] ?? 1 };
            continue;
        }
        if (aid == null) { // ausencia propia de esta familia, escrita para distinguirla de «viene de otro plano»
            const nulo = aleloNulo(n);
            if (!R.fija && nulo)
                (partes[n] ||= []).push({ familia: P.plano, ranura: r, alelo: nulo, variante: null, n: null });
            continue;
        }
        (partes[n] ||= []).push({ familia: P.plano, ranura: r, alelo: aleloDoc(P, r, aid, n), variante: aid, n: g.n[r] ?? null });
        const c = R.gen_cont?.[0];
        if (c != null && GENES[c]?.tipo === "C")
            (kDe[c] ||= []).push({ r, k: g.k[r] ?? 1 });
        else if (g.k[r] != null && g.k[r] !== 1)
            kRel[clave(P.plano, r)] = g.k[r];
        if (R.gen_n === 8 && g.n[r])
            v[8] = aleloDeCuenta(8, g.n[r] / 2);
        if (R.gen_n === 9 && g.n[r])
            v[9] = aleloDeCuenta(9, g.n[r]);
    }
    for (const [n, ps] of Object.entries(partes))
        v[+n] = escribirCopia(ps);
    // genes de pieza de pez de los que esta familia no dice nada (no tiene ranura para ellos): copia «?» = sin
    // información. No domina a nada: en una cría con cuerpo de pez manda el alelo del pez (antes mandaba el valor por
    // defecto del montaje: la cría de betta × cangrejo salía con cola horquillada).
    for (const n of GENES_SIN_INFORMACION)
        if (v[n] === undefined)
            v[n] = ALELO_DESCONOCIDO;
    for (const [c, l] of Object.entries(kDe)) {
        const media = Math.exp(l.reduce((s, x) => s + Math.log(Math.max(x.k, 1e-6)), 0) / l.length);
        v[+c] = multAGen(media);
        for (const x of l)
            kRel[clave(P.plano, x.r)] = x.k / genAMult(multAGen(media));
    }
    // color, tamaño, tanque y lo descriptivo: la lectura común con los peces
    const f = { ...(g.colores ?? {}) };
    for (const k of ["id", "nombre", "cientifico", "cm", "tanque", "plano", "nota", "origen", "montaje_ideal", "librea_macho", "librea_hembra", "sexo_ficha", "vida"])
        if (ficha[k] !== undefined)
            f[k] = ficha[k];
    const G = leerFicha(f, false, op, v);
    const forma = { plantillas: g.plantilla ? { [g.cuerpo]: g.plantilla } : {}, bases: g.bases ?? {}, de: Object.fromEntries((g.de ?? []).map((x) => [x, true])) };
    if (Object.keys(sinGen).length)
        forma.sin_gen = sinGen;
    G.ajustes.forma = JSON.parse(JSON.stringify(forma));
    if (Object.keys(kRel).length)
        G.ajustes.k_rel = kRel;
    if (typeof ficha.montaje === "string")
        G.ajustes.meta.montaje = ficha.montaje;
    return G;
}
const TEXTO_MOTIVO = {
    "sin plano": "falta el plano de su familia o esa pieza ya no existe en él",
    "no injertable": "esa clase de ranura no se injerta en otro cuerpo (va fija o cuelga de otra pieza)",
    "fantasía": "es una parte ✦ para su grupo: fuera de los tanques de fantasía queda latente",
    "domina ninguno": "en su gen domina la ausencia y este cuerpo no tiene una ranura parecida: aparece cuando las dos copias la traen (segunda generación)",
    azar: "podía verse y no salió (una de cada dos veces)",
};
/**
 * Genotipo de forma de un genoma, para `montar(K, genotipo, pose)` de lab/js/planos.js. `planos` debe traer la familia
 * que se expresa y las de los injertos (las que falten dejan sus ranuras latentes).
 *
 * - Plano (gen 1): una de las dos copias (aleatoria, fija por individuo). El cuerpo (116) es el de una copia que
 *   pertenezca a esa familia.
 * - Ranuras de su familia: la dominancia del gen de la tabla, por alelo; «domina ninguno» hace que la ausencia domine.
 *   Si la otra copia viene de otro plano, la ranura propia se conserva (el cuerpo trae sus anclajes).
 * - Ranuras de otro plano (injertos): con las dos copias, se expresan; con una, al 50 % si el cuerpo tiene una ranura
 *   homóloga, si nace en Sin reglas o si en su gen la ausencia no domina; si no, quedan latentes hasta F2.
 * - En tanques reales, las partes ✦ para su grupo («Partes por grupo») quedan latentes.
 */
export function genomaAGenotipo(g, planos0, op = {}) {
    const planos = planosO(planos0);
    const grupos = { ...gruposDe(planos), ...(op.grupos ?? {}) };
    const F = op.fenotipo ?? expresar(g, { ...op, grupos });
    const fam = F.familia;
    const P = fam ? planos[fam] : undefined;
    if (!fam || !P)
        throw new Error(fam === "pez" ? "Es un pez: usa genomaAFicha" : `Falta el plano de la familia «${fam}» (pásalo en \`planos\`)`);
    const t0 = op.tanque ?? g.origen.tanque;
    const Rg = t0 != null ? reglasDe(t0) : null;
    const dibujaTodo = Rg ? Rg.dibujaFantasia : true;
    // los injertos se deciden donde nació la cría (decisión 12: en Sin reglas se ven ya en la primera)
    const injertosF1 = g.origen.tanque != null && reglasDe(g.origen.tanque).injertosF1;
    const aj = g.ajustes;
    const kRel = aj.k_rel ?? {};
    const forma = aj.forma ?? {};
    const num = (n) => F.rasgos[n].valor;
    // cuerpo: el de una copia que sea de esta familia
    const c116 = copias(g, 116).map((c) => leerCopia(c)[0].variante);
    const visto = F.rasgos[116].variante[0];
    const todos = Object.keys(P.cuerpos);
    // (sin ninguna copia de esta familia —un plano recién adquirido sin cuerpo escrito—, uno fijo para este individuo)
    const cuerpo = (visto && P.cuerpos[visto] ? visto : c116.find((c) => c && P.cuerpos[c])) ?? todos[azar(g.semilla, 116 * 7).entero(todos.length)];
    const out = {
        plano: fam, cuerpo, alelos: {}, n: {}, k: {},
        cuerpo_k: [r3(acotaK(genAMult(num(4)), LIM_CUERPO_K)), r3(acotaK(genAMult(num(5)), LIM_CUERPO_K))],
        injertos: [], latentes: [], colores: coloresDeGenoma(g, F), plantilla: forma.plantillas?.[cuerpo] ?? null,
        bases: forma.bases ?? {}, de: Object.keys(forma.de ?? {}),
    };
    if (g.origen.generacion > 0)
        out.recolor = true; // una cría traslada el color propio de cada pieza a su paleta
    const ocultas = [];
    const motivosLatentes = [];
    const decisiones = [];
    const latente = (inj, motivo) => { out.latentes.push(inj); motivosLatentes.push({ de: inj.de, ranura: inj.ranura, alelo: inj.alelo, motivo, texto: TEXTO_MOTIVO[motivo] }); };
    const kDe = (familia, ranura, R) => {
        const c = R?.gen_cont?.[0];
        const base = c != null && GENES[c]?.tipo === "C" ? genAMult(num(c)) : 1;
        return r3(base * (kRel[clave(familia, ranura)] ?? 1)); // sin tope: hay especies base fuera de 0,7–1,45 (montar() pone los suyos)
    };
    const tiposPropios = new Set();
    const ajenas = [];
    const genesConPropias = new Set(); // genes en los que el genoma dice algo de esta familia (ausencias incluidas)
    for (let n = 2; n < GENES.length; n++) {
        const d = GENES[n];
        if (d.tipo !== "D")
            continue;
        const cs = copias(g, n);
        if (!esCompuesta(cs[0]) && !esCompuesta(cs[1]))
            continue;
        const A = esCompuesta(cs[0]) ? leerCopia(cs[0]) : [], B = esCompuesta(cs[1]) ? leerCopia(cs[1]) : [];
        const rng = azar(g.semilla, n);
        const medio = () => rng.random() < 0.5;
        // ranuras de su familia
        const propias = [...new Set([...A, ...B].filter((p) => p.familia === fam && p.ranura && P.ranuras[p.ranura]).map((p) => p.ranura))].sort();
        if (propias.length)
            genesConPropias.add(n);
        for (const r of propias) {
            const de = (L) => { const p = L.find((x) => x.familia === fam && x.ranura === r); return p === undefined ? undefined : p.variante == null ? null : p; };
            const pa = de(A), pb = de(B);
            let parte;
            if (pa === undefined || pb === undefined)
                parte = (pa ?? pb) ?? null; // la otra copia viene de otro plano: se conserva la propia
            else {
                const x = resolverRanura(n, pa, pb, medio);
                parte = x.parte;
                if (x.oculto && !x.alAzar)
                    ocultas.push({ ranura: r, alelo: x.oculto.variante ?? x.oculto.alelo });
                const id = (q) => (q ? q.variante ?? q.alelo : null);
                if (id(pa) !== id(pb)) {
                    const otra = x.parte === pa ? pb : pa;
                    decisiones.push({ ranura: r, gen: n, visto: id(x.parte), noVisto: id(x.oculto ?? otra), por: x.alAzar ? "azar" : "dominancia" });
                }
                if (parte && pa?.n != null && pb?.n != null)
                    parte = { ...parte, n: Math.round((pa.n + pb.n) / 2) }; // repeticiones: intermedia
            }
            if (parte && parte.variante != null && !P.alelos[r]?.[parte.variante])
                parte = null; // variante que este plano no tiene
            if (parte && !dibujaTodo && estadoParte(n, parte.alelo, F.grupo) === "fantasia") {
                latente({ de: fam, ranura: r, alelo: parte.variante, n: parte.n, k: kDe(fam, r, P.ranuras[r]) }, "fantasía");
                parte = null;
            }
            out.alelos[r] = parte ? parte.variante : null;
            if (parte) {
                out.n[r] = parte.n;
                out.k[r] = kDe(fam, r, P.ranuras[r]);
                tiposPropios.add(P.ranuras[r].tipo);
            }
        }
        // ranuras de otro plano: candidatas a injerto
        const vistas = new Set();
        [...A.map((p) => [p, B]), ...B.map((p) => [p, A])].forEach(([p, otra], i) => {
            if (!p.familia || p.familia === fam || !p.ranura || p.variante == null)
                return;
            const k = clave(p.familia, p.ranura) + ">" + p.variante;
            if (vistas.has(k))
                return;
            vistas.add(k);
            ajenas.push({ n, i, p, doble: otra.some((q) => q.familia === p.familia && q.ranura === p.ranura && q.variante === p.variante) });
        });
    }
    // lo que la familia monta sin gen en la tabla (flagelos, núcleo…)
    let sinGenPropio = false;
    for (const [k, x] of Object.entries(forma.sin_gen ?? {})) {
        const [f0, r] = k.split("/");
        if (f0 === fam)
            sinGenPropio = true;
        if (f0 === fam && P.ranuras[r] && P.alelos[r]?.[x.alelo]) {
            out.alelos[r] = x.alelo;
            out.n[r] = x.n;
            out.k[r] = x.k;
        }
    }
    // ranuras de las que el genoma no dice nada para esta familia: un gen que viene entero de un pez o de otro plano, o
    // un cuerpo recién adquirido (mutación del gen 1, Salto a tierra). El cuerpo trae sus anclajes: lleva la pieza con
    // la que ese cuerpo viene de casa; en un cuerpo nuevo, antes, la pieza de la familia que cumpla el alelo que se expresa.
    const plantilla = forma.plantillas?.[cuerpo];
    const deCasa = plantilla ? P.individuos?.[plantilla] : undefined;
    const casa = deCasa ?? Object.values(P.individuos ?? {}).find((x) => x.cuerpo === cuerpo);
    if (casa)
        for (const r of Object.keys(P.ranuras).sort()) {
            if (out.alelos[r] !== undefined)
                continue;
            const R = P.ranuras[r];
            const n = R.genes?.[0];
            const conGen = n != null && GENES[n]?.tipo === "D" && n !== 1 && n !== 116;
            if (conGen ? genesConPropias.has(n) : sinGenPropio)
                continue;
            let v = null;
            if (conGen && !deCasa && !R.fija && !F.rasgos[n].partes && F.rasgos[n].estado !== "latente") {
                const ve = F.rasgos[n].valor;
                for (const a of Array.isArray(ve) ? ve : [String(ve)]) {
                    v = Object.keys(P.alelos[r] ?? {}).find((x) => aleloDoc(P, r, x, n) === a) ?? null;
                    if (v != null)
                        break;
                }
            }
            const nativa = casa.alelos[r] ?? null;
            v ??= nativa;
            if (v == null || !P.alelos[r]?.[v])
                continue;
            if (!dibujaTodo && conGen && estadoParte(n, aleloDoc(P, r, v, n), F.grupo) === "fantasia")
                continue;
            out.alelos[r] = v;
            out.n[r] = casa.n?.[r] ?? R.rep?.[0] ?? null;
            out.k[r] = r3((v === nativa ? casa.k?.[r] ?? 1 : 1) * (conGen ? kDe(fam, r, R) : 1));
            tiposPropios.add(R.tipo);
        }
    // injertos
    for (const { n, i, p, doble } of ajenas) {
        const PB = planos[p.familia], RB = PB?.ranuras[p.ranura];
        const inj = { de: p.familia, ranura: p.ranura, alelo: p.variante, n: p.n, k: kDe(p.familia, p.ranura, RB) };
        if (!PB || !RB || !PB.alelos[p.ranura]?.[p.variante]) {
            latente(inj, "sin plano");
            continue;
        }
        if (!TIPOS_INJERTABLES.includes(RB.tipo) || RB.fija || RB.cuelga_de) {
            latente(inj, "no injertable");
            continue;
        }
        if (!dibujaTodo && estadoParte(n, p.alelo, F.grupo) === "fantasia") {
            latente(inj, "fantasía");
            continue;
        }
        const nulo = aleloNulo(n);
        const dominaAusente = gen(n).herencia.tipo === "domina" && nulo != null && gen(n).herencia.dominantes.includes(nulo);
        const alAzar = !doble && (tiposPropios.has(RB.tipo) || injertosF1 || !dominaAusente);
        const expresa = doble || (alAzar && azar(g.semilla, n * 131 + i + 7).random() < 0.5);
        if (expresa)
            out.injertos.push(inj);
        else
            latente(inj, alAzar ? "azar" : "domina ninguno");
    }
    return { genotipo: out, fenotipo: F, latentes: out.latentes, ocultas, motivosLatentes, decisiones };
}
/**
 * De un genoma cualquiera a algo dibujable: si expresa el plano pez, su ficha (`genomaAFicha`); si expresa una familia
 * de montaje, su genotipo de forma (`genomaAGenotipo`). El fenotipo se calcula una sola vez.
 */
export function genomaADibujo(g, op = {}) {
    const planos = op.planos ?? planosRegistrados();
    const F = op.fenotipo ?? expresar(g, { tanque: op.tanque, latentesPlano: op.latentesPlano, latentesPorFamilia: op.latentesPorFamilia, grupos: planos ? { ...gruposDe(planos), ...(op.grupos ?? {}) } : op.grupos });
    if (F.familia == null || F.familia === "pez")
        return { tipo: "pez", ...genomaAFicha(g, { ...op, fenotipo: F }) };
    if (!planos?.[F.familia])
        throw new Error(`Falta el plano de la familia «${F.familia}»: regístralo con registrarPlanos(planos)`);
    const r = genomaAGenotipo(g, planos, { ...op, fenotipo: F });
    return { tipo: "montaje", ...r, latentesGenes: F.latentes };
}

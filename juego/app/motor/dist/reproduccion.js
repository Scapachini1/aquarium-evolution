// Reproducción: compatibilidad, gametos con recombinación, mutación con sesgos y cría.
// Documento: «Compatibilidad», «Mutación», «Sesgos ambientales», «Recombinación», «Modelo de sexo», mecánicas 8 y 9.
// Orden de aplicación: herencia → recombinación → mutación (con los pesos de ~, ✦ y los sesgos) → [legendarios: fuera del motor].
import { heredarAjustes } from "./ajustes.js";
import { azar, ponderado } from "./azar.js";
import { acota, vuelta } from "./color.js";
import { desviacionDeGen, mutaSoloAlVecino, rarezaDeAlelo, tasaDeGen } from "./equilibrio.js";
import { expresar, expresarGen, planoDe } from "./expresion.js";
import { copias, ponerCopia } from "./genoma.js";
import { aleloDoc, TIPOS_INJERTABLES } from "./puente_planos.js";
import { registroPlanos } from "./registro.js";
import { CROMOSOMAS, GENES, PIEZAS, aleloCanon, copia, escribirCopia, estadoParte, gen, leerCopia, norm, variantesPez } from "./tabla.js";
import { TASA_RECOMBINACION, reglasDe } from "./tanques.js";
/** ¿Puede `a` cruzarse con `b` según el sistema sexual de `a`? (gen 90) */
function puedeCon(fa, fb) {
    const s = norm(fa.sistema);
    if (s === "hermafrodita")
        return true;
    if (s === "tres sexos")
        return fa.sexo !== fb.sexo;
    // macho y hembra, cambio de sexo, partenogénesis (que además puede criar sola): hace falta el sexo contrario
    return (fa.sexo === "macho" && fb.sexo === "hembra") || (fa.sexo === "hembra" && fb.sexo === "macho") || fb.sexo === "hermafrodita";
}
const textoDe = (v) => (Array.isArray(v) ? v[0] : String(v));
/** Sistema sexual que se expresa (gen 90), sin calcular el fenotipo entero. */
function sistemaDe(g, ctx, plano, fenotipo) {
    return fenotipo ? fenotipo.sistemaSexual : textoDe(expresarGen(g, 90, ctx, plano).valor);
}
/**
 * ¿Pueden criar estas dos criaturas en ese tanque?
 * - Tanques reales: solo el mismo grupo (el del plano corporal que se expresa).
 * - Carcinización, Caldo primordial y Sin reglas: cualquier grupo con cualquier otro.
 * - Sexo: basta con que uno de los dos pueda con el otro según su sistema (gen 90).
 * `grupos` da el grupo de las familias de forma que la tabla del gen 1 no nombra (por defecto, el de los planos
 * registrados). `fenotipos`: los de `a` y `b` en ese tanque, si ya están calculados (si no, solo se miran los genes 1 y 90).
 */
export function compatibles(a, b, tanque, grupos, fenotipos) {
    const R = reglasDe(tanque);
    const ctx = { tanque: R, grupos };
    const fa = fenotipos?.[0], fb = fenotipos?.[1];
    const pa = fa ? undefined : planoDe(a, ctx), pb = fb ? undefined : planoDe(b, ctx);
    const A = (fa ?? pa), B = (fb ?? pb);
    const gs = [A.grupo, B.grupo];
    const entreGrupos = A.grupo !== B.grupo;
    if (!R.cruzaGrupos && (entreGrupos || A.grupo == null || A.grupo === "✦")) {
        return { ok: false, entreGrupos, grupos: gs, motivo: `En un tanque real solo se cruzan criaturas del mismo grupo: ${A.plano} es ${A.grupo ?? "de grupo desconocido"} y ${B.plano} es ${B.grupo ?? "de grupo desconocido"}.` };
    }
    const sa = { sexo: a.sexo, sistema: sistemaDe(a, ctx, pa, fa) }, sb = { sexo: b.sexo, sistema: sistemaDe(b, ctx, pb, fb) };
    if (!(puedeCon(sa, sb) || puedeCon(sb, sa))) {
        return { ok: false, entreGrupos, grupos: gs, motivo: `Sus sexos no encajan: ${sa.sexo} (${sa.sistema}) con ${sb.sexo} (${sb.sistema}).` };
    }
    return { ok: true, entreGrupos, grupos: gs };
}
/**
 * ¿Puede tener crías sola? (partenogénesis: las dos copias de la cría salen del mismo padre, con recombinación).
 * `fenotipo`: el suyo en ese tanque, si ya está calculado.
 */
export const puedeCriarSola = (g, tanque = g.origen.tanque ?? "1", fenotipo) => norm(sistemaDe(g, { tanque }, undefined, fenotipo)) === "partenogenesis";
/**
 * Un gameto: de cada cromosoma, uno de los dos juegos al 50 %; con un 15 % de probabilidad se elige un punto de corte al
 * azar entre dos genes y a partir de él se sigue con el otro juego.
 */
export function gameto(g, rng, tasaRecombinacion = TASA_RECOMBINACION) {
    const out = { cromosomas: [], inicio: [], corte: [] };
    g.cromosomas.forEach((par, c) => {
        const i = rng.random() < 0.5 ? 0 : 1;
        const largo = CROMOSOMAS[c].length;
        let corte = null;
        if (largo > 1 && rng.random() < tasaRecombinacion)
            corte = 1 + rng.entero(largo - 1);
        const h = corte == null ? par[i].slice() : [...par[i].slice(0, corte), ...par[(1 - i)].slice(corte)];
        out.cromosomas.push(h);
        out.inicio.push(i);
        out.corte.push(corte);
    });
    return out;
}
const DESV_CONTINUO = 0.05;
const ARQUETIPOS = Object.keys(PIEZAS.cuerposPez).sort();
/**
 * Gen 116 (variante de cuerpo): muta entre los cuerpos de su plano. En el pez, entre los arquetipos del kit; en los
 * demás, entre los que dé `ctx.cuerpos`. El orden «por parecido» no está decidido: se usa el de la lista (ver DUDAS.md).
 */
function mutarCuerpo(c, ctx, rng) {
    const actual = leerCopia(c)[0];
    if (actual.variante == null)
        return c;
    const lista = PIEZAS.cuerposPez[actual.variante] ? ARQUETIPOS : ctx.cuerpos?.(actual.variante) ?? [];
    const pos = lista.indexOf(actual.variante);
    if (pos < 0 || lista.length < 2)
        return c;
    const n1 = [pos - 1, pos + 1].filter((j) => j >= 0 && j < lista.length).length, n2 = [pos - 2, pos + 2].filter((j) => j >= 0 && j < lista.length).length;
    const pesos = lista.map((_, j) => { const d = Math.abs(j - pos); return d === 0 ? 0 : (d === 1 ? 0.8 / n1 : 0) + (d === 2 ? 0.15 / n2 : 0) + 0.05 / (lista.length - 1); });
    const k = ponderado(pesos, rng);
    return k < 0 ? c : `${actual.alelo}:${lista[k]}`;
}
/** Peso de un alelo como destino de una mutación: 0 = no puede salir. */
function pesoAlelo(n, i, ctx) {
    const R = ctx.reglas, a = gen(n).alelos[i];
    if (a.bloqueado)
        return 0; // solo con un rasgo legendario
    let w = 1;
    if (n === 1) {
        if (!R.fantasia) {
            if (a.extinto || a.fantasia || !ctx.grupo || a.grupo !== ctx.grupo)
                return 0;
        } // reales: solo planos de su grupo
        else if (a.fantasia)
            w *= R.pesoFantasia;
    }
    else {
        if (a.fantasia)
            w *= R.pesoFantasia; // ✦: 0 en reales, ×1 en Carcinización y Caldo, ×3 en Sin reglas
        if (w > 0 && R.pesoRaro !== 1 && estadoParte(n, a.nombre, ctx.grupo) === "raro")
            w *= R.pesoRaro; // ~: ×0,2 en reales
    }
    if (w > 0)
        for (const s of R.sesgos) {
            if (s.gen !== n)
                continue;
            if (s.grupo ? a.grupo === s.grupo : s.alelos?.some((x) => norm(a.nombre).startsWith(norm(x))))
                w *= s.factor;
        }
    return w;
}
/**
 * Muta un gen discreto. La línea es la lista de alelos y, dentro de cada alelo, sus variantes: el 80 % salta al de al
 * lado (primero recorre las variantes del mismo alelo), el 15 % a dos pasos y el 5 % a cualquiera. Devuelve la copia
 * nueva, o la misma si ningún destino es posible.
 */
function mutarDiscreto(n, c, ctx, rng) {
    const g = gen(n);
    if (c.includes(">"))
        return mutarCompuesta(n, c, ctx, rng);
    if (g.dinamico)
        return mutarCuerpo(c, ctx, rng);
    if (c === "?")
        return c; // sin información (un montaje sin ranura para este gen): no hay alelo desde el que saltar
    const actual = leerCopia(c)[0];
    const vars = ctx.variantes ?? variantesPez;
    // línea de destinos: [índice de alelo, variante | null]
    const linea = [];
    let pos = -1;
    g.alelos.forEach((a, i) => {
        let vs = g.dinamico ? [] : [...vars(n, a.nombre)];
        const esActual = aleloCanon(n, actual.alelo) === a.nombre;
        if (esActual && actual.variante != null && !vs.includes(actual.variante))
            vs = [...vs, actual.variante];
        if (!vs.length) {
            if (esActual)
                pos = linea.length;
            linea.push([i, null]);
            return;
        }
        for (const v of vs) {
            if (esActual && (actual.variante === v || (actual.variante == null && pos < 0)))
                pos = linea.length;
            linea.push([i, v]);
        }
    });
    if (pos < 0)
        pos = linea.length; // alelo que no es de la tabla: se trata como el final de la línea
    const N = linea.length;
    const w = linea.map(([i]) => pesoAlelo(n, i, ctx)); // 0: ese alelo no puede salir
    let pesos;
    if (mutaSoloAlVecino(n)) {
        // gen estructural (ajuste `soloVecino`): solo al alelo posible más cercano a cada lado
        const ia = pos < N ? linea[pos][0] : -1;
        const vecino = (paso) => { for (let j = pos + paso; j >= 0 && j < N; j += paso)
            if (w[j] > 0 && linea[j][0] !== ia)
                return j; return -1; };
        const iz = vecino(-1), de = vecino(1);
        pesos = linea.map((_, j) => (j === iz || j === de ? w[j] : 0));
    }
    else {
        const n1 = [pos - 1, pos + 1].filter((j) => j >= 0 && j < N && j !== pos).length;
        const n2 = [pos - 2, pos + 2].filter((j) => j >= 0 && j < N && j !== pos).length;
        const otros = N - (pos < N ? 1 : 0);
        pesos = linea.map((_, j) => {
            if (j === pos)
                return 0;
            const dist = Math.abs(j - pos);
            const base = (dist === 1 ? 0.8 / n1 : 0) + (dist === 2 ? 0.15 / n2 : 0) + 0.05 / otros;
            return base * w[j];
        });
    }
    const k = ponderado(pesos, rng);
    if (k < 0)
        return c;
    const [i, v0] = linea[k];
    const destino = g.alelos[i];
    // rareza por alelo (ajuste): la mutación que caería en un alelo raro solo ocurre una parte de las veces
    const rareza = rarezaDeAlelo(n, destino);
    if (rareza < 1 && !(rng.random() < rareza))
        return c;
    // un plano nuevo (gen 1) lleva su familia de forma, si la app ha registrado los planos
    const v = v0 ?? (n === 1 ? familiaDePlano(destino.nombre) : null);
    return v != null ? `${destino.nombre}:${v}` : destino.nombre;
}
/** Familia de forma de un plano corporal del documento («pez» para el pez), o null si no se conoce. */
function familiaDePlano(plano) {
    const t = norm(plano);
    return t === "pez" ? "pez" : registroPlanos()?.familiaDeDoc[t] ?? null;
}
/**
 * Copia de montaje: muta una de sus ranuras. Con los planos registrados, la pieza salta a otra variante de esa ranura
 * en su familia (80 % a la de al lado en la lista del plano, 15 % a dos pasos, 5 % a cualquiera; con los pesos de ✦,
 * ~ y bloqueados del alelo que declare) o, una de cada cuatro veces si la ranura las cuenta, cambian sus repeticiones
 * (±1). Sin planos, solo las repeticiones. Una ranura vacía sigue vacía (no aparecen ni se pierden partes).
 */
function mutarCompuesta(n, c, ctx, rng) {
    const ps = leerCopia(c);
    const reg = registroPlanos();
    const conN = ps.filter((p) => p.n != null && p.n > 1);
    const conPieza = reg ? ps.filter((p) => p.variante != null && p.familia != null && p.ranura != null && (reg.planos[p.familia]?.ranuras[p.ranura]?.alelos?.length ?? 0) > 1) : [];
    if (conPieza.length && !(conN.length && rng.random() < 0.25)) {
        const p = rng.choice(conPieza);
        const P = reg.planos[p.familia], lista = P.ranuras[p.ranura].alelos;
        const pos = lista.indexOf(p.variante), N = lista.length;
        const aleloDe = lista.map((v) => aleloDoc(P, p.ranura, v, n));
        const n1 = [pos - 1, pos + 1].filter((j) => j >= 0 && j < N).length, n2 = [pos - 2, pos + 2].filter((j) => j >= 0 && j < N).length;
        const pesos = lista.map((_, j) => {
            if (j === pos)
                return 0;
            const dist = pos < 0 ? 3 : Math.abs(j - pos);
            const i = gen(n).alelos.findIndex((a) => a.nombre === aleloDe[j]);
            return ((dist === 1 ? 0.8 / n1 : 0) + (dist === 2 ? 0.15 / n2 : 0) + 0.05 / Math.max(1, N - 1)) * (i < 0 ? 1 : pesoAlelo(n, i, ctx));
        });
        const k = ponderado(pesos, rng);
        if (k >= 0) {
            p.variante = lista[k];
            p.alelo = aleloDe[k];
            return escribirCopia(ps);
        }
    }
    if (!conN.length)
        return c;
    const p = rng.choice(conN);
    p.n = Math.max(1, p.n + (rng.random() < 0.5 ? -1 : 1));
    return escribirCopia(ps);
}
function mutarContinuo(n, v, sesgos, rng) {
    const desv = desviacionDeGen(n), escala = desv / DESV_CONTINUO; // un gen con desviación propia reduce su sesgo en proporción
    let media = 0;
    for (const s of sesgos) {
        if (s.gen !== n)
            continue;
        const paso = (s.factor >= 3 ? 0.05 : 0.03) * escala; // ×3 desplaza la media 0,05; las reglas ×2, 0,03
        if (s.extremo)
            media += paso * s.extremo;
        else if (s.hacia != null)
            media += paso * Math.sign(s.hacia - v);
    }
    const x = v + rng.gauss(media, desv);
    return gen(n).circular ? vuelta(x) : acota(x); // los tonos son una rueda: dan la vuelta en vez de chocar con el borde
}
/** Muta una copia de un gen (se llama solo cuando ya ha tocado mutar). */
export function mutarCopia(n, c, ctx, rng) {
    return typeof c === "number" ? mutarContinuo(n, c, ctx.reglas.sesgos, rng) : mutarDiscreto(n, c, ctx, rng);
}
/** Pasa la mutación por un haplotipo entero: cada copia heredada se comprueba por separado. Modifica `h`. */
export function mutarHaplotipo(h, crom, juego, ctx, rng, registro = []) {
    const ns = CROMOSOMAS[crom];
    for (let i = 0; i < ns.length; i++) {
        const n = ns[i];
        // tasa del tanque con los ajustes de equilibrio (escala, multiplicador por gen); documento: el gen 1, 0,1 % fijo.
        // Con la tasa del tanque a 0 no muta ningún gen (tampoco el 1).
        const tasa = tasaDeGen(n, ctx.reglas.tasaMutacion, GENES[n].tasaMutacion);
        if (!(rng.random() < tasa))
            continue;
        const antes = h[i], despues = mutarCopia(n, antes, ctx, rng);
        if (despues !== antes) {
            h[i] = despues;
            registro.push({ gen: n, juego, de: antes, a: despues });
        }
    }
    return registro;
}
function sexoAlNacer(sistema, rng) {
    const s = norm(sistema);
    if (s === "hermafrodita")
        return "hermafrodita";
    if (s === "tres sexos")
        return rng.choice(["macho", "hembra", "tercero"]);
    if (s === "partenogenesis")
        return "hembra";
    return rng.random() < 0.5 ? "macho" : "hembra"; // macho y hembra, cambio de sexo (nace con uno)
}
/** Caldo primordial: probabilidad por cría de que aparezca un anclaje nuevo (documento, «Los tres tanques de fantasía»). */
export const PROB_ANCLAJE_NUEVO = 0.1;
/**
 * Anclaje nuevo del Caldo primordial: la cría gana una parte de otro plano corporal (una ranura injertable de una
 * familia registrada que no sea la suya, con una de sus piezas) en las dos copias de su gen, así que se ve desde ya y
 * la heredan sus crías. La criatura se va construyendo pieza a pieza. Devuelve lo añadido, o null si no ha podido.
 */
function anclajeNuevo(cria, rng) {
    const reg = registroPlanos();
    const propias = new Set(copias(cria, 1).map((c) => leerCopia(c)[0].variante));
    const familias = Object.keys(reg.planos).filter((f) => !propias.has(f) && reg.grupos[f] !== "✦").sort();
    for (let intento = 0; intento < 12 && familias.length; intento++) {
        const P = reg.planos[rng.choice(familias)];
        const ranuras = Object.keys(P.ranuras).sort().filter((r) => { const R = P.ranuras[r], n = R.genes?.[0]; return n != null && GENES[n]?.tipo === "D" && n !== 1 && n !== 116 && TIPOS_INJERTABLES.includes(R.tipo) && !R.fija && !R.cuelga_de && Object.keys(P.alelos[r] ?? {}).length > 0; });
        if (!ranuras.length)
            continue;
        const r = rng.choice(ranuras), R = P.ranuras[r], n = R.genes[0];
        const cs = copias(cria, n);
        // no se pisa la pieza de pez de un pez, ni se repite una ranura que ya lleva
        if (cs.some((c) => typeof c === "string" && !c.includes(">") && leerCopia(c)[0].variante != null && leerCopia(c)[0].variante !== "ninguna"))
            continue;
        if (cs.some((c) => typeof c === "string" && c.includes(">") && leerCopia(c).some((p) => p.familia === P.plano && p.ranura === r && p.variante != null)))
            continue;
        const v = rng.choice(Object.keys(P.alelos[r]).sort());
        const parte = `${P.plano}/${r}>${copia(aleloDoc(P, r, v, n), v)}${R.rep?.[0] != null ? "#" + R.rep[0] : ""}`;
        for (const j of [0, 1]) {
            const c = String(cs[j]);
            const resto = c.includes(">") ? c.split("|").filter((x) => !x.startsWith(`${P.plano}/${r}>`)) : [];
            ponerCopia(cria, n, [...resto, parte].join("|"), j);
        }
        return { gen: n, de: P.plano, ranura: r, alelo: v };
    }
    return null;
}
/**
 * Un plano nuevo por mutación del gen 1 necesita cuerpo: en el mismo juego, el gen 116 pasa a un cuerpo de la familia
 * de forma del plano nuevo (uno cualquiera de los registrados; en el pez, un arquetipo). Sin planos registrados no hace nada.
 */
function darCuerpoAlPlanoNuevo(cria, mutaciones, rng) {
    for (const m of mutaciones.filter((x) => x.gen === 1)) {
        const fam = leerCopia(m.a)[0].variante;
        if (fam == null || fam === leerCopia(m.de)[0].variante)
            continue;
        const lista = fam === "pez" ? ARQUETIPOS : Object.keys(registroPlanos()?.planos[fam]?.cuerpos ?? {});
        if (!lista.length)
            continue;
        const antes = copias(cria, 116)[m.juego];
        if (lista.includes(leerCopia(antes)[0].variante ?? ""))
            continue;
        const despues = copia("cuerpo", rng.choice(lista));
        ponerCopia(cria, 116, despues, m.juego);
        mutaciones.push({ gen: 116, juego: m.juego, de: antes, a: despues });
    }
}
/**
 * Una cría de `a` y `b` en un tanque. Si `b` es null, `a` cría sola (partenogénesis): las dos copias salen de ella.
 * Lanza un error si no son compatibles (salvo `sinComprobar`). Determinista: misma semilla y serie, misma cría.
 * Devuelve también el `fenotipo` de la cría en ese tanque (el mismo que daría `expresar(cria, { tanque })`).
 */
export function cruzar(a, b, op) {
    const R = reglasDe(op.tanque, op);
    const rng = op.rng ?? azar(op.semilla ?? 1, op.serie ?? 0);
    const sola = b == null;
    const otro = b ?? a;
    let comp;
    if (sola) {
        comp = { ok: op.sinComprobar || puedeCriarSola(a, R), entreGrupos: false, grupos: [null, null], motivo: "Solo cría sola una criatura con partenogénesis (gen 90)." };
    }
    else if (op.sinComprobar) { // sin comprobar: solo hacen falta los grupos (gen 1) para el efecto visual
        const ga = planoDe(a, { tanque: R, grupos: op.grupos }).grupo, gb = planoDe(otro, { tanque: R, grupos: op.grupos }).grupo;
        comp = { ok: true, entreGrupos: ga !== gb, grupos: [ga, gb] };
    }
    else
        comp = compatibles(a, otro, R, op.grupos);
    if (!comp.ok && !op.sinComprobar)
        throw new Error(comp.motivo ?? "No son compatibles");
    // 1) herencia y 2) recombinación
    const ga = gameto(a, rng), gb = gameto(otro, rng);
    const cria = {
        v: 1,
        cromosomas: ga.cromosomas.map((h, c) => [h, gb.cromosomas[c]]),
        sexo: "hembra", semilla: 1,
        origen: { tanque: R.id, fantasia: R.fantasia, generacion: Math.max(a.origen.generacion, otro.origen.generacion) + 1 },
        ajustes: heredarAjustes(a.ajustes, otro.ajustes, rng, R.fantasia),
    };
    // 3) mutación, con el grupo que tendría la cría antes de mutar
    cria.semilla = rng.semilla();
    const ctxE = { tanque: R, grupos: op.grupos, latentesPlano: op.latentesPlano, latentesPorFamilia: op.latentesPorFamilia };
    const grupo = planoDe(cria, ctxE).grupo;
    const ctx = { reglas: R, grupo, variantes: op.variantes, cuerpos: op.cuerpos ?? registroPlanos()?.cuerpos };
    const mutaciones = [];
    cria.cromosomas.forEach((par, c) => { mutarHaplotipo(par[0], c, 0, ctx, rng, mutaciones); mutarHaplotipo(par[1], c, 1, ctx, rng, mutaciones); });
    if (mutaciones.some((m) => m.gen === 1))
        darCuerpoAlPlanoNuevo(cria, mutaciones, rng);
    // Caldo primordial: en cada cría, un 10 % de probabilidad de que aparezca un anclaje nuevo (necesita los planos)
    const anclaje = R.tipo === "caldo" && registroPlanos() && rng.random() < (op.anclajeNuevo ?? PROB_ANCLAJE_NUEVO) ? anclajeNuevo(cria, rng) : null;
    // sexo (el sistema que se expresa tras mutar)
    cria.sexo = sexoAlNacer(sistemaDe(cria, ctxE), rng);
    // mecánica 8 (solo visual)
    let sat = 0, talla = 1;
    if (op.emparentados || sola)
        sat -= 0.15;
    if (comp.entreGrupos)
        sat -= 0.1;
    else if (op.especiesDistintas) {
        sat += 0.1;
        talla = 1.05;
    }
    if (sat !== 0 || talla !== 1)
        cria.origen.visual = { saturacion: sat, talla };
    // fenotipo de la cría, una sola vez: se devuelve para que quien llama no tenga que volver a expresarla
    let f = expresar(cria, ctxE);
    // mecánica 9: atavismo (un recesivo oculto se expresa aunque no le toque)
    if (rng.random() < (op.atavismo ?? 0.01) && f.portadora.length) {
        cria.atavismo = rng.choice(f.portadora);
        f = expresar(cria, ctxE);
    }
    const de = (g, c) => (g.corte[c] != null ? "mezcla" : String(g.inicio[c]));
    return { cria, registro: { mutaciones, cromosomas: ga.cromosomas.map((_, c) => ({ deA: de(ga, c), deB: de(gb, c) })), gametos: [ga, gb], compatibilidad: comp, sola, ...(anclaje ? { anclaje } : {}) }, fenotipo: f };
}
/** Una camada: `n` crías del mismo cruce, cada una con su serie (0, 1, 2…) de la misma semilla. */
export function camada(a, b, n, op) {
    const out = [];
    for (let i = 0; i < n; i++)
        out.push(cruzar(a, b, { ...op, rng: undefined, serie: (op.serie ?? 0) + i }));
    return out;
}
/**
 * Rango de la puesta según el gen 88 y posición dentro de él según el gen 89 (documento, «Reproducción»).
 * `fenotipo`: el suyo en ese tanque, si ya está calculado (si no, solo se miran los genes 88 y 89).
 */
export function tamanoDePuesta(g, tanque = g.origen.tanque ?? "1", fenotipo) {
    const r88 = fenotipo ? fenotipo.rasgos[88] : expresarGen(g, 88, { tanque });
    const [x, y] = copias(g, 89);
    const v89 = fenotipo ? fenotipo.rasgos[89].valor : (x + y) / 2;
    const modo = norm(textoDe(r88.valor));
    const [mn, mx] = /crias vivas|placenta/.test(modo) ? [3, 8] : /incubacion bucal|bolsa del macho/.test(modo) ? [5, 15] : /gemacion|fision/.test(modo) ? [1, 3] : [10, 30];
    return Math.round(mn + (mx - mn) * v89);
}

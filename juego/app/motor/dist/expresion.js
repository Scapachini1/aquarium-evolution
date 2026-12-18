// Expresión: de las dos copias de cada gen a lo que se ve (fenotipo).
// Documento: «Cómo leer las tablas» (Herencia), «Recombinación y dominancia múltiple», «Genes latentes», «Modelo de
// sexo», «Partes por grupo», mecánicas 5, 6, 8 y 9; kit/DECISIONES.md, decisión 16 (color de las crías).
import { azar } from "./azar.js";
import { acota, difTono, vuelta } from "./color.js";
import { copias, porDefecto } from "./genoma.js";
import { registroPlanos } from "./registro.js";
import { ALELO_DESCONOCIDO, GENES, GENES_LATENTES_PEZ, N_GENES, aleloCanon, aleloNulo, defAlelo, esCompuesta, esNulo, estadoParte, gen, indiceAlelo, leerCopia, norm, variantesPez } from "./tabla.js";
import { genATamano, reglasDe, tamanoAGen } from "./tanques.js";
// trío tono / luminosidad / saturación que se mezclan juntos (decisión 16); los demás tonos van solos
const TRIOS = [{ tono: 41, luz: 42, sat: 43 }, { tono: 44, luz: 96, sat: 97 }];
const TONO_DE = {};
for (const t of TRIOS) {
    TONO_DE[t.luz] = t.tono;
    TONO_DE[t.sat] = t.tono;
}
const UMBRAL_TONO = 1 / 6; // 60°
const GRIS = 0.12;
function mezclarTono(g, n, fantasia) {
    const [a, b] = copias(g, n);
    const trio = TRIOS.find((t) => t.tono === n);
    if (trio) { // un gris no tiene tono: manda el del otro
        const [sa, sb] = copias(g, trio.sat);
        if (sa < GRIS || sb < GRIS)
            return { modo: "mezcla", indice: 0, tono: sa < sb ? b : a, alAzar: false };
    }
    const d = difTono(a, b);
    if (!fantasia && Math.abs(d) > UMBRAL_TONO + 1e-12) {
        const i = azar(g.semilla, n).random() < 0.5 ? 0 : 1;
        return { modo: "uno", indice: i, tono: i === 0 ? a : b, alAzar: true };
    }
    return { modo: "mezcla", indice: 0, tono: vuelta(a + d * 0.5), alAzar: false };
}
/** ¿Puede expresarse este alelo en este contexto? Si no, por qué. */
function latencia(n, alelo, sexo, grupo, R) {
    if (n === 1)
        return null; // el plano corporal siempre se expresa: la criatura tiene que tener cuerpo
    const d = defAlelo(n, alelo);
    if (d?.sexo && sexo !== d.sexo && sexo !== "hermafrodita")
        return "sexo";
    if (!R.dibujaFantasia) {
        if (d?.fantasia)
            return "fantasia";
        if (estadoParte(n, alelo, grupo) === "fantasia")
            return "grupo";
    }
    return null;
}
/** Lo que se ve cuando ninguna copia puede expresarse: el alelo nulo, el primer dominante o el primero no ✦. */
function visiblePorDefecto(n) {
    const g = gen(n);
    return aleloNulo(n) ?? (g.herencia.tipo === "domina" ? g.herencia.dominantes[0] : g.alelos.find((a) => !a.fantasia && !a.sexo).nombre);
}
/**
 * Dos copias de montaje en la misma ranura (o una y nada). Las piezas son estructurales y no se mezclan: manda la
 * dominancia del gen por su alelo de la tabla y, si no decide, una de las dos al 50 %. Donde el gen dice «domina
 * ninguno», la ausencia domina y la pieza queda oculta.
 */
export function resolverRanura(n, pa, pb, medio) {
    const g = gen(n);
    if (!pa && !pb)
        return { parte: null };
    const nulo = aleloNulo(n);
    const domNulo = g.herencia.tipo === "domina" && nulo != null && g.herencia.dominantes.includes(nulo);
    if (!pa || !pb) {
        const p = (pa ?? pb), i = pa ? 0 : 1;
        if (domNulo)
            return { parte: null, oculto: p };
        if (g.herencia.tipo === "domina" && esDom(n, p.alelo))
            return { parte: p, indice: i };
        return medio() ? { parte: p, alAzar: true, indice: i } : { parte: null, oculto: p, alAzar: true };
    }
    if (pa.alelo === pb.alelo && pa.variante === pb.variante)
        return { parte: pa, indice: 0 };
    if (g.herencia.tipo === "domina") {
        const da = esDom(n, pa.alelo), db = esDom(n, pb.alelo);
        if (da && !db)
            return { parte: pa, oculto: pb, indice: 0 };
        if (db && !da)
            return { parte: pb, oculto: pa, indice: 1 };
    }
    return medio() ? { parte: pa, alAzar: true, indice: 0 } : { parte: pb, alAzar: true, indice: 1 };
}
const esDom = (n, alelo) => { const c = aleloCanon(n, alelo); return c != null && gen(n).herencia.dominantes.includes(c); };
/** Alelo de una parte o, si su pieza no tiene alelo en la tabla («?»), el id de la pieza. */
const nombreParte = (p) => (p.alelo === ALELO_DESCONOCIDO && p.variante ? p.variante : p.alelo);
/** Alelo de pez de una parte de montaje, si la tabla lo conoce (y, a ser posible, con pieza de pez). */
function aleloParaPez(n, partes) {
    const validas = partes.filter((p) => p.variante != null).map((p) => aleloCanon(n, p.alelo)).filter((a) => a != null);
    return validas.find((a) => variantesPez(n, a).length > 0) ?? validas[0] ?? null;
}
function expresarDiscreto(g, n, grupo, R, latentesPlano, familia) {
    const cs = copias(g, n);
    const d = gen(n);
    const rng = azar(g.semilla, n);
    let usado = false;
    const medio = () => { usado = true; return rng.random() < 0.5; };
    const het = cs[0] !== cs[1];
    const r = { gen: n, copias: cs, valor: "", variante: [null], estado: "expresa", heterocigoto: het };
    const planoLatente = () => {
        if (latentesPlano?.includes(n) && r.estado !== "latente") {
            r.latente = Array.isArray(r.valor) ? r.valor.join(" + ") : String(r.valor);
            r.estado = "latente";
            r.motivoLatente = "plano";
        }
    };
    if (esCompuesta(cs[0]) || esCompuesta(cs[1])) {
        const A = esCompuesta(cs[0]) ? leerCopia(cs[0]) : [], B = esCompuesta(cs[1]) ? leerCopia(cs[1]) : [];
        // un pez con copias de un plano de montaje: no puede montar esas piezas. Se ve su copia de pez; si no le queda
        // ninguna, el alelo de la tabla que traen (lo dibuja la pieza de pez de ese alelo) o, si no hay, el de por defecto.
        if (familia === "pez") {
            const simples = [0, 1].filter((i) => !esCompuesta(cs[i]));
            r.ajenas = [...A, ...B].filter((p) => p.variante != null);
            let alelo = null, vari = null;
            if (simples.length === 1) {
                const p = leerCopia(cs[simples[0]])[0];
                alelo = aleloCanon(n, p.alelo) ?? p.alelo;
                vari = p.variante;
                r.indice = simples[0];
            }
            else {
                const a = aleloParaPez(n, A), b = aleloParaPez(n, B);
                if (a != null && b != null && a !== b && d.herencia.tipo === "domina" && esDom(n, a) !== esDom(n, b))
                    alelo = esDom(n, a) ? a : b;
                else
                    alelo = a != null && b != null && a !== b ? (medio() ? a : b) : a ?? b;
                alelo ??= String(porDefecto(n));
            }
            const lat = latencia(n, alelo, g.sexo, grupo, R);
            if (lat) {
                r.valor = visiblePorDefecto(n);
                r.estado = "latente";
                r.latente = alelo;
                r.motivoLatente = lat;
            }
            else {
                r.valor = alelo;
                r.variante = [vari];
            }
            if (r.estado !== "latente") {
                const otros = [...new Set(r.ajenas.map((p) => aleloCanon(n, p.alelo) ?? p.alelo))].filter((x) => x !== alelo);
                if (otros.length) {
                    r.latente = otros.join(" + ");
                    r.motivoLatente = "plano";
                }
            }
            planoLatente();
            if (usado)
                r.alAzar = true;
            return r;
        }
        // copias de montaje: una resolución por ranura (el puente decide después qué es nativo y qué injerto). Una ranura
        // de la familia que se expresa se conserva cuando la otra copia viene de otro plano (el cuerpo trae sus anclajes).
        const claves = [...new Set([...A, ...B].map((p) => `${p.familia ?? ""}/${p.ranura}`))].sort();
        r.partes = claves.map((k) => {
            const pa = A.find((p) => `${p.familia ?? ""}/${p.ranura}` === k) ?? null, pb = B.find((p) => `${p.familia ?? ""}/${p.ranura}` === k) ?? null;
            // (una copia simple nula —«ninguna»— sí es ausencia: ahí manda la dominancia del gen, como siempre)
            const otra = cs[pa ? 1 : 0];
            const propia = familia != null && (pa ?? pb).familia === familia && (!pa || !pb) && !(!esCompuesta(otra) && esNulo(n, leerCopia(otra)[0].alelo));
            const x = propia ? { parte: (pa ?? pb), indice: (pa ? 0 : 1) } : resolverRanura(n, pa, pb, medio);
            const nn = pa?.n != null && pb?.n != null ? Math.round((pa.n + pb.n) / 2) : x.parte?.n ?? null; // repeticiones: intermedia
            return { ranura: (pa ?? pb).ranura, familia: (pa ?? pb).familia, n: nn, ...x };
        });
        const ve = r.partes.filter((p) => p.parte).map((p) => p.parte);
        r.valor = ve.length ? [...new Set(ve.map((p) => p.alelo))] : visiblePorDefecto(n);
        r.variante = ve.length ? ve.map((p) => p.variante) : [null];
        // (una pieza sin alelo en la tabla se nombra por su id, no como «?»)
        if (r.partes.some((p) => p.oculto)) {
            r.estado = "portadora";
            r.oculto = r.partes.filter((p) => p.oculto).map((p) => nombreParte(p.oculto)).join(" + ");
        }
        r.alAzar = usado;
        return r;
    }
    const P = [leerCopia(cs[0])[0], leerCopia(cs[1])[0]];
    // una copia «?» sin pieza no trae información (un montaje sin ranura para este gen): se ve la otra; si son las dos,
    // el valor por defecto del gen
    const vacia = P.map((p) => p.alelo === ALELO_DESCONOCIDO && p.variante == null);
    if (vacia[0] || vacia[1]) {
        const i = vacia[0] && vacia[1] ? null : (vacia[0] ? 1 : 0);
        const alelo = i == null ? String(porDefecto(n)) : aleloCanon(n, P[i].alelo) ?? P[i].alelo;
        const l = latencia(n, alelo, g.sexo, grupo, R);
        if (l) {
            r.valor = visiblePorDefecto(n);
            r.estado = "latente";
            r.latente = alelo;
            r.motivoLatente = l;
        }
        else {
            r.valor = alelo;
            r.variante = [i == null ? null : P[i].variante];
            if (i != null)
                r.indice = i;
        }
        planoLatente();
        return r;
    }
    const lat = [latencia(n, P[0].alelo, g.sexo, grupo, R), latencia(n, P[1].alelo, g.sexo, grupo, R)];
    const pon = (i) => { r.valor = aleloCanon(n, P[i].alelo) ?? P[i].alelo; r.variante = [P[i].variante]; r.indice = i; };
    const libres = [0, 1].filter((i) => !lat[i]);
    if (libres.length === 0) { // ninguna copia puede verse aquí: latente
        const quien = P[0].alelo === P[1].alelo || medio() ? 0 : 1;
        r.valor = visiblePorDefecto(n);
        r.variante = [null];
        r.estado = "latente";
        r.latente = aleloCanon(n, P[quien].alelo) ?? P[quien].alelo;
        r.motivoLatente = lat[quien];
    }
    else if (libres.length === 1) { // una sola puede verse: se ve esa y la otra queda latente
        const i = libres[0], j = (1 - i);
        pon(i);
        if (norm(P[i].alelo) !== norm(P[j].alelo)) {
            r.latente = aleloCanon(n, P[j].alelo) ?? P[j].alelo;
            r.motivoLatente = lat[j];
        }
    }
    else {
        const ia = indiceAlelo(n, P[0].alelo), ib = indiceAlelo(n, P[1].alelo);
        const mismo = ia >= 0 ? ia === ib : P[0].alelo === P[1].alelo;
        const h = d.herencia.tipo;
        if (mismo)
            pon(P[0].variante === P[1].variante || medio() ? 0 : 1);
        else if (h === "domina") {
            const da = esDom(n, P[0].alelo), db = esDom(n, P[1].alelo);
            if (da !== db) {
                const i = da ? 0 : 1, j = (1 - i);
                if (g.atavismo === n) {
                    pon(j);
                    r.estado = "atavismo";
                    r.oculto = aleloCanon(n, P[i].alelo) ?? P[i].alelo;
                }
                else {
                    pon(i);
                    r.estado = "portadora";
                    r.oculto = aleloCanon(n, P[j].alelo) ?? P[j].alelo;
                }
            }
            else
                pon(medio() ? 0 : 1);
        }
        else if (h === "codominante") {
            const ve = [0, 1].filter((i) => !esNulo(n, P[i].alelo));
            if (ve.length === 2) {
                r.valor = [aleloCanon(n, P[0].alelo) ?? P[0].alelo, aleloCanon(n, P[1].alelo) ?? P[1].alelo];
                r.variante = [P[0].variante, P[1].variante];
            }
            else
                pon(ve.length === 1 ? ve[0] : 0);
        }
        else if (h === "intermedia" && ia >= 0 && ib >= 0) {
            const m = (ia + ib) / 2;
            const k = Number.isInteger(m) ? m : medio() ? Math.floor(m) : Math.ceil(m);
            if (k === ia)
                pon(0);
            else if (k === ib)
                pon(1);
            else {
                r.valor = d.alelos[k].nombre;
                r.variante = [null];
            }
        }
        else
            pon(medio() ? 0 : 1); // aleatoria (y lo que no tiene sitio en la línea)
    }
    planoLatente();
    if (usado)
        r.alAzar = true;
    return r;
}
const SIN_TANQUE = { ...reglasDe("F3"), id: "-", nombre: "sin tanque", tipo: "real", fantasia: false, cruzaGrupos: false, injertosF1: false, dibujaFantasia: true };
/** Reglas del tanque donde se expresa un genoma: el que se dé, el natal o, sin ninguno, nada latente por tanque. */
function reglasDeExpresion(g, ctx) {
    const t0 = ctx.tanque ?? g.origen.tanque;
    return t0 != null ? reglasDe(t0) : SIN_TANQUE;
}
/**
 * Plano corporal, familia de forma y grupo que expresa un genoma. Solo mira el gen 1: es mucho más barato que
 * `expresar`. Un plano sin familia escrita (una mutación antigua del gen 1) toma la de los planos registrados.
 */
export function planoDe(g, ctx = {}) {
    const reg = registroPlanos();
    const rasgo = expresarDiscreto(g, 1, null, reglasDeExpresion(g, ctx), undefined, null);
    const plano = String(rasgo.valor);
    let familia = rasgo.variante[0] ?? null;
    if (familia == null && norm(plano) !== "pez") {
        familia = reg?.familiaDeDoc[norm(plano)] ?? null;
        if (familia != null)
            rasgo.variante = [familia];
    }
    const grupo = defAlelo(1, plano)?.grupo ?? (familia ? ctx.grupos?.[familia] ?? reg?.grupos[familia] ?? null : null);
    const latentesPlano = ctx.latentesPlano ?? (familia ? ctx.latentesPorFamilia?.[familia] ?? reg?.latentes[familia] ?? (familia === "pez" ? GENES_LATENTES_PEZ : undefined) : undefined);
    return { plano, familia, grupo, rasgo, latentesPlano };
}
/**
 * Lo que se ve de un solo gen discreto (sin calcular el fenotipo entero). Da lo mismo que `expresar(g, ctx).rasgos[n]`.
 */
export function expresarGen(g, n, ctx = {}, plano = planoDe(g, ctx)) {
    if (n === 1)
        return plano.rasgo;
    if (gen(n).tipo !== "D")
        throw new Error(`expresarGen solo vale para genes discretos; el ${n} es continuo: usa expresar`);
    return expresarDiscreto(g, n, plano.grupo, reglasDeExpresion(g, ctx), plano.latentesPlano, plano.familia);
}
/** Fenotipo completo de un genoma. Es una función pura: el mismo genoma en el mismo tanque da siempre lo mismo. */
export function expresar(g, ctx = {}) {
    // sin tanque (una especie de catálogo que no vive en ninguno) no hay nada latente por tanque
    const R = reglasDeExpresion(g, ctx);
    const rasgos = [];
    // el plano primero: de él salen el grupo y lo que el cuerpo no puede dibujar, que deciden lo latente
    const { plano, familia, grupo, rasgo: r1, latentesPlano } = planoDe(g, ctx);
    rasgos[1] = r1;
    const fantasiaNatal = g.origen.fantasia;
    const mezclas = {};
    for (let n = 2; n <= N_GENES; n++) {
        const d = GENES[n];
        if (d.tipo === "D") {
            rasgos[n] = expresarDiscreto(g, n, grupo, R, latentesPlano, familia);
            continue;
        }
        const cs = copias(g, n);
        const r = { gen: n, copias: cs, valor: 0, variante: [null], estado: "expresa", heterocigoto: cs[0] !== cs[1] };
        if (d.circular) {
            const m = (mezclas[n] = mezclarTono(g, n, fantasiaNatal));
            r.valor = m.tono;
            if (m.alAzar) {
                r.alAzar = true;
                r.indice = m.indice;
            }
        }
        else if (TONO_DE[n] != null) { // luminosidad y saturación siguen la decisión de su tono
            const m = (mezclas[TONO_DE[n]] ||= mezclarTono(g, TONO_DE[n], fantasiaNatal));
            r.valor = m.modo === "uno" ? cs[m.indice] + (cs[1 - m.indice] - cs[m.indice]) * 0.25 : (cs[0] + cs[1]) / 2;
            if (m.modo === "uno")
                r.indice = m.indice;
        }
        else
            r.valor = (cs[0] + cs[1]) / 2;
        if ((!R.dibujaFantasia && estadoParte(n, null, grupo) === "fantasia") || latentesPlano?.includes(n)) {
            r.estado = "latente";
            r.latente = String(r.valor);
            r.motivoLatente = latentesPlano?.includes(n) ? "plano" : "grupo";
        }
        rasgos[n] = r;
    }
    // mecánica 8 (solo visual, no se hereda): vigor híbrido, endogamia, híbrido entre grupos
    const vis = g.origen.visual;
    if (vis) {
        if (vis.saturacion)
            rasgos[43].valor = acota(rasgos[43].valor + vis.saturacion);
        if (vis.talla && vis.talla !== 1)
            rasgos[2].valor = tamanoAGen(genATamano(rasgos[2].valor) * vis.talla);
    }
    // mecánica 5: efectos secundarios fijos
    const num = (n) => rasgos[n].valor;
    let velocidad = num(65), amplitud = num(66);
    if (num(21) >= 0.8 || num(28) >= 0.8)
        velocidad -= 0.2;
    if (genATamano(num(2)) >= 200) {
        velocidad -= 0.1;
        amplitud -= 0.1;
    }
    const pig = norm(rasgos[46].valor);
    const sis = rasgos[90];
    return {
        rasgos, plano, familia, grupo, sexo: g.sexo, sistemaSexual: Array.isArray(sis.valor) ? sis.valor[0] : String(sis.valor),
        portadora: rasgos.filter((r) => r && r.estado === "portadora").map((r) => r.gen),
        latentes: rasgos.filter((r) => r && (r.estado === "latente" || r.latente != null)).map((r) => r.gen),
        derivados: { velocidad: acota(velocidad), amplitud: acota(amplitud), ojos: pig === "albino" ? "rojos" : pig === "leucistico" ? "oscuros" : null },
    };
}
/** Alelos que se ven de un gen discreto (o que se verían, si está latente), sin tildes y en minúsculas. */
export function alelosVistos(r) {
    if (r.estado === "latente" && r.latente != null)
        return r.latente.split(" + ").map(norm);
    return (Array.isArray(r.valor) ? r.valor : [String(r.valor)]).map(norm);
}
/**
 * Valor que se ve de un gen discreto como texto (los codominantes, unidos con « + »). Una pieza sin alelo en la
 * tabla («?») se nombra por su id.
 */
export const textoRasgo = (r) => (Array.isArray(r.valor) ? r.valor : [String(r.valor)]).map((a, i) => (a === ALELO_DESCONOCIDO && r.variante[i] ? r.variante[i] : a)).join(" + ");
/** Genes de los que la criatura es portadora: alelo recesivo oculto que puede reaparecer al cruzar dos portadoras. */
export function portadoraDe(g, ctx = {}) {
    const f = expresar(g, ctx);
    // una pieza sin alelo en la tabla («?») se nombra por su id
    const oculto = (r) => {
        if (r.oculto !== ALELO_DESCONOCIDO || r.indice == null)
            return r.oculto;
        const otra = r.copias[1 - r.indice];
        return (typeof otra === "string" ? leerCopia(otra)[0].variante : null) ?? r.oculto;
    };
    return f.portadora.map((n) => ({ gen: n, nombre: GENES[n].nombre, ve: textoRasgo(f.rasgos[n]), oculto: oculto(f.rasgos[n]) }));
}

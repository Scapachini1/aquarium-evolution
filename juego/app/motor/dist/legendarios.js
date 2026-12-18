// Rasgos legendarios: las 25 recetas del documento («Rasgos legendarios»), en su orden y con los mismos ids y las mismas
// condiciones (una pista cada una) que lab/js/catalogo_legendarios.js. Están aquí, una sola vez, para el motor, la
// simulación y el Laboratorio. Se comprueban al nacer cada cría, con sus genes expresados (o, si están latentes, con lo
// que se expresaría) y los parámetros del tanque donde nace. Los alelos bloqueados de la tabla solo salen por aquí.
import { acota } from "./color.js";
import { alelosVistos } from "./expresion.js";
import { copias, ponerCopia } from "./genoma.js";
import { genAMult, multAGen } from "./puente.js";
import { aleloDoc } from "./puente_planos.js";
import { registroPlanos } from "./registro.js";
import { PIEZAS, aleloCanon, copia, esCompuesta, escribirCopia, esNulo, leerCopia, norm, variantesPez } from "./tabla.js";
import { genATamano, reglasDe, tamanoAGen } from "./tanques.js";
/** Tamaño adulto (cm) que se ve en un fenotipo. */
export const cmDeFenotipo = (F) => genATamano(F.rasgos[2].valor);
/**
 * Contexto para comprobar las recetas de una cría: su genoma, su fenotipo en el tanque donde nace y lo que hay que
 * saber de fuera (quién vive en el tanque y de qué planos eran sus abuelos).
 */
export function contextoReceta(g, F, tanque, extra = {}) {
    const R = reglasDe(tanque);
    return { g, F, reglas: R, amb: R.tipo === "sinReglas" ? null : R.ambiente, cm: cmDeFenotipo(F), grupo: F.grupo, plano: F.plano, gruposEnTanque: extra.gruposEnTanque ?? [], planosAbuelos: extra.planosAbuelos ?? [] };
}
const es = (c, n, ...nombres) => { const v = alelosVistos(c.F.rasgos[n]); return nombres.some((x) => v.includes(norm(x))); };
const num = (c, n) => c.F.rasgos[n].valor;
const grupo = (c, ...gs) => c.grupo != null && gs.includes(c.grupo);
const plano = (c, p) => norm(c.plano) === norm(p);
const luz = (c, v) => c.amb?.luz === v;
const turbia = (c) => c.amb?.turbidez === "alta";
const tempHasta = (c, t) => c.amb?.temp != null && c.amb.temp <= t;
const profHasta = (c, m) => c.amb?.profundidad_m != null && c.amb.profundidad_m <= m;
/**
 * Alargamiento y compresión en la escala del documento (0..1, 0,5 = proporción corriente). En el motor los genes 4 y 5
 * multiplican la proporción nominal del arquetipo de cuerpo; aquí se deshace esa cuenta.
 */
function proporcion(c, n) {
    const arq = c.F.rasgos[116]?.variante[0] ?? "";
    const nominal = PIEZAS.arquetipos[arq]?.[n === 4 ? 0 : 1] ?? 1;
    return multAGen(nominal * genAMult(num(c, n)));
}
export const alargamientoDoc = (c) => proporcion(c, 4);
export const compresionDoc = (c) => proporcion(c, 5);
const entre = (x, a, b) => x >= a - 1e-9 && x <= b + 1e-9;
export const RECETAS = [
    { id: "carcinizacion", nombre: "Carcinización",
        condiciones: [(c) => grupo(c, "AR"), (c) => alargamientoDoc(c) <= (c.reglas.tipo === "carcinizacion" ? 0.7 : 0.4) + 1e-9, (c) => es(c, 80, "sobre el fondo"), (c) => es(c, 20, "abanico de urópodos", "sin cola")],
        resultado: () => [{ gen: 20, alelo: "sin cola" }, { gen: 29, alelo: "pinzas trituradoras" }, { gen: 5, valor: 0.15 }] },
    { id: "organo_electrico", nombre: "Órgano eléctrico",
        condiciones: [(c) => es(c, 58, "electrorrecepción"), (c) => es(c, 70, "nocturno"), turbia],
        resultado: (c) => [{ gen: 58, alelo: c.cm >= 100 ? "descarga fuerte" : "descarga débil" }] },
    { id: "ojo_de_camara", nombre: "Ojo de cámara", generaciones: 3,
        condiciones: [(c) => grupo(c, "MO", "CN"), (c) => es(c, 16, "estenopeico"), (c) => es(c, 69, "cazador activo"), (c) => es(c, 70, "diurno"), null],
        resultado: () => [{ gen: 16, alelo: "cámara" }] },
    { id: "torpedo", nombre: "Torpedo",
        condiciones: [(c) => es(c, 20, "lunada"), (c) => entre(alargamientoDoc(c), 0.4, 0.6) && entre(compresionDoc(c), 0.4, 0.6), (c) => num(c, 65) >= 0.8, (c) => es(c, 80, "nadador libre")],
        resultado: () => [{ gen: 64, alelo: "atún" }, { gen: 65, suma: 0.1 }] },
    { id: "anguiliforme", nombre: "Anguiliforme",
        condiciones: [(c) => alargamientoDoc(c) >= 0.85, (c) => es(c, 25, "ausentes"), (c) => es(c, 22, "continua")],
        resultado: () => [{ gen: 64, alelo: "ondulante de anguila" }, { gen: 20, alelo: "protocerca" }] },
    { id: "filtrador_colosal", nombre: "Filtrador colosal",
        condiciones: [(c) => es(c, 14, "filtro de barbas") || es(c, 15, "barbas de ballena"), (c) => c.cm >= 500, (c) => num(c, 65) <= 0.3],
        resultado: () => [{ gen: 69, alelo: "filtrador" }, { gen: 87, suma: 0.2 }] },
    { id: "ultranegro", nombre: "Ultranegro",
        condiciones: [(c) => es(c, 46, "melánico"), (c) => luz(c, "nula"), (c) => es(c, 69, "acecho", "cazador activo")],
        resultado: () => [{ gen: 53, alelo: "ultranegro" }] },
    { id: "faro_rojo", nombre: "Faro rojo",
        condiciones: [(c) => !es(c, 51, "ninguna"), (c) => luz(c, "nula"), (c) => es(c, 61, "visión UV")],
        resultado: () => [{ gen: 51, alelo: "luz roja" }] },
    { id: "anticongelante", nombre: "Anticongelante",
        condiciones: [(c) => tempHasta(c, 2), (c) => num(c, 87) >= 0.6, (c) => es(c, 45, "translúcido")],
        resultado: () => [{ gen: 95, alelo: "anticongelante" }] },
    { id: "sangre_caliente", nombre: "Sangre caliente regional",
        condiciones: [(c) => es(c, 64, "atún"), (c) => tempHasta(c, 15), (c) => c.cm >= 100],
        resultado: () => [{ gen: 95, alelo: "sangre caliente regional" }] },
    { id: "propulsion_a_chorro", nombre: "Propulsión a chorro",
        condiciones: [(c) => grupo(c, "MO", "CN", "TU"), (c) => es(c, 20, "sin cola")],
        resultado: () => [{ gen: 60, alelo: "propulsión a chorro" }, { gen: 64, alelo: "chorro" }] },
    { id: "planeo", nombre: "Planeo",
        condiciones: [(c) => es(c, 24, "alas de vuelo", "abanico"), (c) => num(c, 65) >= 0.7, (c) => luz(c, "alta") && profHasta(c, 10)],
        resultado: () => [{ gen: 60, alelo: "planear" }] },
    { id: "senuelo", nombre: "Señuelo",
        condiciones: [(c) => es(c, 69, "acecho"), (c) => num(c, 6) >= 0.7, (c) => es(c, 22, "filamento")],
        resultado: (c) => [{ gen: 22, alelo: "señuelo" }, ...(luz(c, "nula") ? [{ gen: 51, alelo: "señuelo" }] : [])] },
    { id: "mandibula_alien", nombre: "Mandíbula alien",
        condiciones: [(c) => alargamientoDoc(c) >= 0.8, (c) => es(c, 69, "acecho", "cazador activo"), (c) => es(c, 15, "colmillos")],
        resultado: () => [{ gen: 14, alelo: "faríngea doble" }] },
    { id: "placenta", nombre: "Placenta",
        condiciones: [(c) => es(c, 88, "crías vivas"), (c) => !es(c, 92, "ninguno"), (c) => num(c, 89) <= 0.3],
        resultado: () => [{ gen: 88, alelo: "placenta" }] },
    { id: "ecolocalizacion", nombre: "Ecolocalización",
        condiciones: [(c) => grupo(c, "VT"), (c) => es(c, 70, "nocturno"), turbia],
        resultado: () => [{ gen: 61, alelo: "ecolocalización" }] },
    { id: "animal_solar", nombre: "Animal solar",
        condiciones: [(c) => plano(c, "nudibranquio"), (c) => es(c, 69, "raspador de algas"), (c) => luz(c, "alta")],
        resultado: () => [{ gen: 95, alelo: "fotosíntesis" }] },
    { id: "urticante_robado", nombre: "Urticante robado",
        condiciones: [(c) => plano(c, "nudibranquio"), (c) => c.gruposEnTanque.includes("CN")],
        resultado: () => [{ gen: 57, alelo: "urticantes robados" }] },
    { id: "inmortal", nombre: "Inmortal",
        condiciones: [(c) => plano(c, "medusa"), (c) => es(c, 95, "regeneración"), (c) => c.cm <= 1],
        resultado: () => [{ gen: 95, alelo: "rejuvenecimiento" }] },
    { id: "superorganismo", nombre: "Superorganismo",
        condiciones: [(c) => grupo(c, "CN", "TU", "AR"), (c) => es(c, 67, "colonia"), (c) => num(c, 89) >= 0.7],
        resultado: () => [{ gen: 67, alelo: "eusocial" }] },
    { id: "troglobio", nombre: "Troglobio", generaciones: 3, mismoTanque: true,
        condiciones: [(c) => luz(c, "nula"), (c) => es(c, 46, "leucístico", "albino"), null],
        resultado: () => [{ gen: 16, alelo: "ciego" }, { gen: 17, valor: 0 }, { gen: 31, alelo: "largos" }] },
    { id: "salto_a_tierra", nombre: "Salto a tierra",
        condiciones: [(c) => es(c, 24, "lobuladas"), (c) => es(c, 19, "pulmones"), (c) => es(c, 95, "estivación"), (c) => profHasta(c, 1)],
        resultado: () => [{ gen: 24, alelo: "patas" }, { gen: 1, alelo: "anfibio" }] },
    { id: "mantis_prisma", nombre: "Mantis prisma",
        condiciones: [(c) => plano(c, "estomatópodo"), (c) => es(c, 16, "compuesto"), (c) => es(c, 62, "golpe de mantis")],
        resultado: () => [{ gen: 61, alelo: "visión hiperespectral" }, { gen: 53, alelo: "polarizado" }] },
    { id: "leviatan", nombre: "✦ Leviatán", fantasia: true,
        condiciones: [(c) => es(c, 64, "atún"), (c) => es(c, 69, "filtrador"), (c) => c.cm >= 1000, (c) => !es(c, 51, "ninguna")],
        resultado: () => [{ gen: 2, valor: tamanoAGen(3000) }, { gen: 56, alelo: "galaxia" }] },
    { id: "hidra_quimerica", nombre: "✦ Hidra quimérica", fantasia: true,
        condiciones: [(c) => new Set(c.planosAbuelos.map(norm)).size >= 3, (c) => es(c, 95, "regeneración")],
        resultado: () => [{ gen: 36, alelo: "multicabeza" }] },
];
export const RECETA = Object.fromEntries(RECETAS.map((r) => [r.id, r]));
/**
 * Evalúa todas las recetas para una cría. `rachasPadres`: la racha más alta de sus progenitores en cada receta con
 * generaciones (de los nacidos en este tanque, si la receta lo pide); sin ella, 0.
 */
export function evaluarRecetas(c, rachasPadres = () => 0) {
    const ev = { pistas: {}, cumple: [], rachas: {} };
    for (const r of RECETAS) {
        if (r.fantasia && !c.reglas.fantasia)
            continue;
        const ok = r.condiciones.map((f) => (f ? f(c) : false));
        const iGen = r.condiciones.indexOf(null);
        if (iGen >= 0) {
            const resto = ok.every((x, i) => i === iGen || x);
            if (resto) {
                const racha = 1 + rachasPadres(r.id, !!r.mismoTanque);
                ev.rachas[r.id] = racha;
                ok[iGen] = racha >= (r.generaciones ?? 3);
            }
        }
        const idx = ok.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
        if (idx.length)
            ev.pistas[r.id] = idx;
        if (ok.every((x) => x))
            ev.cumple.push(r.id);
    }
    return ev;
}
/**
 * Escribe un alelo en una copia de montaje (`familia/ranura>alelo:pieza|…`): en la ranura de la familia que se expresa
 * que tenga una pieza para ese alelo, esa pieza; si el alelo es la ausencia («sin cola»), las ranuras de ese gen quedan
 * vacías; si la familia no tiene pieza para él, la primera ranura toma el alelo y conserva su pieza (el rasgo cuenta,
 * el dibujo no cambia). Devuelve la copia nueva, o null si esa copia no tiene ranuras de la familia.
 */
function escribirEnMontaje(n, c, alelo, familia) {
    const ps = leerCopia(c);
    const propias = ps.filter((p) => p.ranura != null && (familia == null || p.familia === familia));
    if (!propias.length)
        return null;
    if (esNulo(n, alelo)) {
        for (const p of propias) {
            p.alelo = alelo;
            p.variante = null;
            p.n = null;
        }
        return escribirCopia(ps);
    }
    const P = familia ? registroPlanos()?.planos[familia] : undefined;
    for (const p of propias) {
        const v = P ? Object.keys(P.alelos[p.ranura] ?? {}).find((x) => aleloDoc(P, p.ranura, x, n) === alelo) : undefined;
        if (v) {
            p.alelo = alelo;
            p.variante = v;
            if (p.n == null)
                p.n = P.ranuras[p.ranura]?.rep?.[0] ?? null;
            return escribirCopia(ps);
        }
    }
    const p = propias.find((x) => x.variante != null) ?? propias[0];
    p.alelo = alelo;
    return escribirCopia(ps);
}
/**
 * Da a un juego (0 o 1) un plano corporal del documento: el gen 1 pasa a `plano:familia` y, en el mismo juego, el gen
 * 116 a un cuerpo de esa familia (fijo para ese individuo). Las ranuras del cuerpo nuevo las pone el puente con las
 * que ese cuerpo trae de casa. Sin planos registrados solo se escribe el nombre del plano. Devuelve si cambió algo.
 */
export function ponerPlano(g, juego, planoDoc) {
    const nombre = aleloCanon(1, planoDoc) ?? planoDoc;
    const reg = registroPlanos();
    const fam = norm(nombre) === "pez" ? "pez" : reg?.familiaDeDoc[norm(nombre)] ?? null;
    const antes = copias(g, 1)[juego];
    const nueva = copia(nombre, fam);
    if (antes === nueva)
        return false;
    ponerCopia(g, 1, nueva, juego);
    const cuerpos = fam === "pez" ? Object.keys(PIEZAS.cuerposPez).sort() : Object.keys((fam && reg?.planos[fam]?.cuerpos) || {});
    if (cuerpos.length && !cuerpos.includes(leerCopia(copias(g, 116)[juego])[0].variante ?? "")) {
        ponerCopia(g, 116, copia("cuerpo", cuerpos[(g.semilla >>> 3) % cuerpos.length]), juego);
    }
    return true;
}
/**
 * Aplica el resultado de una receta al genoma: en genes discretos cambia una de las dos copias (si ninguna lo tiene ya)
 * y en continuos las dos. Los resultados que suman (+0,1…) solo se aplican si la cría no expresa ya el alelo que la
 * receta fija, para que no se acumulen generación tras generación. En una criatura de montaje el alelo se escribe
 * dentro de su copia de montaje (no se pierde al expresar); «plano corporal = anfibio» lleva su familia y su cuerpo.
 * Devuelve si cambió algo (si es así, hay que volver a expresar).
 */
export function aplicarReceta(r, c) {
    const cambios = r.resultado(c);
    const discretos = cambios.filter((x) => x.alelo != null);
    const yaLoTiene = discretos.length > 0 && discretos.every((x) => es(c, x.gen, x.alelo));
    const juego = (c.g.semilla & 1);
    let cambio = false;
    for (const x of cambios) {
        const [a, b] = copias(c.g, x.gen);
        if (x.alelo != null) {
            const tiene = (v) => typeof v === "string" && leerCopia(v).some((q) => norm(q.alelo) === norm(x.alelo));
            if (tiene(a) || tiene(b))
                continue;
            if (x.gen === 1) {
                cambio = ponerPlano(c.g, juego, x.alelo) || cambio;
                continue;
            }
            const alelo = aleloCanon(x.gen, x.alelo) ?? x.alelo;
            // criatura de montaje: se escribe en la copia de montaje (la de este juego o, si no lo es, la otra)
            const montada = [juego, (1 - juego)].find((j) => esCompuesta([a, b][j]));
            const nueva = montada != null ? escribirEnMontaje(x.gen, [a, b][montada], alelo, c.F.familia) : null;
            if (montada != null && nueva != null)
                ponerCopia(c.g, x.gen, nueva, montada);
            else
                ponerCopia(c.g, x.gen, copia(alelo, variantesPez(x.gen, alelo)[0]), juego);
            cambio = true;
        }
        else if (x.valor != null) {
            if (a !== x.valor || b !== x.valor) {
                ponerCopia(c.g, x.gen, x.valor);
                cambio = true;
            }
        }
        else if (x.suma != null && !yaLoTiene) {
            ponerCopia(c.g, x.gen, acota(a + x.suma), 0);
            ponerCopia(c.g, x.gen, acota(b + x.suma), 1);
            cambio = true;
        }
    }
    return cambio;
}

// Interfaz para el dibujo: lo que la vista necesita de un tanque, sin depender de ningún motor gráfico.
// La ficha dibujable sale del puente del motor (`genomaAFicha`), con la librea del sexo del individuo ya fundida.
import { capacidad, residentes, tanqueDe } from "./estado.js";
import { expresarGen, genomaADibujo, genomaAFicha, norm, reglasDe, tanqueDoc } from "./motor.js";
import { noMigra } from "./simulacion.js";
import { crecimiento, edadRelativa, etapa, tAdulto, tFin, tallaRelativa } from "./tiempos.js";
/** Dónde toca dibujar una puesta según el modo de reproducción (gen 88) de la madre. */
export function sitioDePuesta(modo) {
    const m = norm(modo);
    if (/burbuja/.test(m))
        return "superficie";
    if (/nido/.test(m))
        return "nido";
    if (/planta|adhesiv/.test(m))
        return "plantas";
    if (/huevo/.test(m))
        return "fondo"; // dispersos: la vista puede pegar a las plantas los que caen sobre vegetación
    return "madre";
}
const MODOS = new WeakMap();
/** Modo de reproducción que expresa un genoma en su tanque (gen 88), sin tildes y en minúsculas. */
export function modoDe(g, tanque) {
    let m = MODOS.get(g);
    if (!m || m.tanque !== tanque) {
        let modo = "";
        try {
            modo = norm(String([].concat(expresarGen(g, 88, { tanque }).valor)[0] ?? ""));
        }
        catch {
            modo = "";
        }
        m = { tanque, modo };
        MODOS.set(g, m);
    }
    return m.modo;
}
/** Solo el puente de peces del motor: cualquier genoma sale como ficha de pez. */
export const dibujablePeces = (g, tanque) => {
    const r = genomaAFicha(g, { tanque, fundirSexo: true });
    return { ficha: r.ficha, latentes: r.latentes };
};
/**
 * Por defecto: lo que diga el motor según el plano que exprese el genoma. Un pez, su ficha; lo demás, su genotipo de
 * forma (hacen falta los planos registrados: `crearBanco(fichas, { planos })` o `usarPlanos`).
 */
export const dibujableTodo = (g, tanque) => {
    const d = genomaADibujo(g, { tanque, fundirSexo: true });
    return d.tipo === "pez" ? { ficha: d.ficha, latentes: d.latentes } : { ficha: null, genotipo: d.genotipo, latentes: d.latentesGenes };
};
// el dibujo de un individuo no cambia mientras no cambie de tanque ni de sexo: se guarda fuera de la partida
const FICHAS = new WeakMap();
export function vistaIndividuo(p, i, t = p.reloj.t, dibujable = dibujableTodo) {
    const clave = `${i.tanque}|${i.genoma.sexo}`;
    let f = FICHAS.get(i.genoma);
    if (!f || f.clave !== clave || f.por !== dibujable) {
        try {
            const r = dibujable(i.genoma, i.tanque);
            f = { clave, por: dibujable, ficha: r.ficha ? { ...r.ficha, id: i.id } : null, ...(r.genotipo ? { genotipo: r.genotipo } : {}), latentes: r.latentes };
        }
        catch (e) {
            f = { clave, por: dibujable, ficha: null, latentes: [], error: e.message };
        }
        FICHAS.set(i.genoma, f);
    }
    const e = p.catalogo.entradas[i.entrada];
    const talla = tallaRelativa(i, t);
    return {
        id: i.id, dibujo: f.ficha ? "pez" : f.genotipo ? "montaje" : null, ficha: f.ficha, ...(f.genotipo ? { genotipo: f.genotipo } : {}),
        ...(f.error ? { sinFicha: f.error } : {}), semilla: i.genoma.semilla,
        nombre: e?.nombre ?? "", entrada: i.entrada, tipo: e?.tipo ?? "en_prueba", ...(i.nombre ? { propio: i.nombre } : {}), modo: modoDe(i.genoma, i.tanque),
        sexo: i.genoma.sexo, plano: i.d.plano, familia: i.d.familia, grupo: i.d.grupo,
        cm: i.d.cm, cmAhora: i.d.cm * talla, talla, etapa: etapa(i, t),
        edad: t - i.nace, crecimiento: crecimiento(i, t), vida: edadRelativa(i, t),
        nace: i.nace, tAdulto: tAdulto(i), tFin: noMigra(i) ? null : tFin(i),
        estado: i.puesta != null ? "cría sin decidir" : "residente",
        ...(i.puesta != null ? { puesta: i.puesta } : {}), ...(i.elegida != null ? { elegida: i.elegida } : {}),
        estrella: !!i.estrella, esperaRelevo: !!i.espera, inmortal: i.d.inmortal,
        visitante: i.genoma.origen.tanque !== i.tanque, generacion: i.genoma.origen.generacion,
        latentes: f.latentes, legendarios: i.legendarios ?? [],
    };
}
/**
 * Todo lo que la vista necesita de un tanque en el momento `t` (por defecto, ahora). No cambia la partida. Entre dos
 * avances la vista puede pedirla con un `t` algo posterior para animar el crecimiento sin esperar al siguiente avance.
 */
export function vistaTanque(p, tanque, t = p.reloj.t, dibujable = dibujableTodo) {
    const tq = tanqueDe(p, tanque), doc = tanqueDoc(tanque);
    const viven = residentes(p, tanque);
    const cms = viven.map((i) => i.d.cm).sort((a, b) => a - b);
    return {
        id: tq.id, nombre: doc?.nombre ?? tq.id, t, ambiente: doc, fantasia: reglasDe(tanque).fantasia, capacidad: capacidad(tanque),
        residentes: viven.length, criasPendientes: tq.individuos.length - viven.length,
        cmMediano: cms.length ? cms[Math.floor((cms.length - 1) / 2)] : 0,
        puestas: tq.puestas.map((id) => {
            const pu = p.puestas[id];
            const [a, b] = pu.padres.map((x) => (x ? p.individuos[x] : undefined));
            const madre = b && a && a.genoma.sexo !== "hembra" && b.genoma.sexo === "hembra" ? b : a ?? b;
            // si la madre ya no está, el modo sale de una de sus crías (lo heredan casi siempre)
            const ref = madre ?? pu.crias.map((x) => p.individuos[x]).find((x) => x);
            const modo = ref ? modoDe(ref.genoma, tq.id) : "";
            return { id, decide: pu.decide, total: pu.total, crias: [...pu.crias], modo, sitio: sitioDePuesta(modo), madre: madre?.id ?? null, padres: [...pu.padres], origen: pu.origen };
        }),
        individuos: tq.individuos.map((id) => vistaIndividuo(p, p.individuos[id], t, dibujable)),
    };
}
/** Resumen del catálogo para la cabecera del álbum. */
export function resumenCatalogo(p) {
    const es = Object.values(p.catalogo.entradas);
    const cuenta = (tipo) => es.filter((e) => e.tipo === tipo).length;
    return {
        especiesBase: cuenta("especie_base"), especiesNuevas: cuenta("especie_nueva"), enPrueba: cuenta("en_prueba"), variantes: cuenta("variante"),
        legendarios: Object.values(p.legendarios).filter((l) => l.descubierto).length, tanquesAbiertos: Object.keys(p.tanques).length,
        oceano: p.oceano.total, eclosiones: p.catalogo.totales.eclosiones,
    };
}

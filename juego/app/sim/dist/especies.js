// Banco de especies base: las fichas de kit/especies convertidas a genoma con los puentes del motor (peces y planos de
// montaje). No forma parte de la partida (son datos de la app): la partida solo guarda las especies que ya han entrado
// en algún tanque.
import { esFichaDePez, especieAGenoma, fichaAGenoma, planosRegistrados, registrarPlanos } from "./motor.js";
/** Solo peces: el puente de peces del motor. */
export const conversorPeces = (f, op) => {
    if (!esFichaDePez(f))
        throw new Error(`«${String(f.id)}» no es una ficha de pez`);
    return fichaAGenoma(f, op);
};
/**
 * Conversor para todas las especies: peces con el puente de peces y montajes con el de planos. Sin `datos`, usa los
 * planos ya registrados en el motor (`usarPlanos` o `registrarPlanos`); si no hay ninguno, solo convierte peces.
 */
export function conversorDe(datos) {
    return (f, op) => {
        if (esFichaDePez(f))
            return fichaAGenoma(f, op);
        if (!datos && !planosRegistrados())
            throw new Error(`«${String(f.id)}» no es un pez y no hay planos de montaje registrados (pásalos a crearBanco o llama a usarPlanos)`);
        return especieAGenoma(f, { ...op, planos: datos?.planos, montajes: datos?.montajes });
    };
}
/**
 * Da a la simulación (y al motor) las familias de forma de la app. Hace falta para todo lo que no es pez: grupo,
 * genes latentes, cuerpos y dibujo. `crearBanco(fichas, { planos })` ya lo llama.
 */
export function usarPlanos(planos) { registrarPlanos(planos); }
/**
 * Crea el banco con las fichas de las especies base (todas las de kit/especies/tanque_*.json juntas, o las que se
 * quieran). El segundo argumento es un conversor de ficha a genoma o, lo normal, los datos de los planos de montaje
 * (`{ planos, montajes? }`), que además quedan registrados en el motor. Sin él: peces y, si ya hay planos
 * registrados, también montajes.
 */
export function crearBanco(fichas, conversor) {
    let aGenoma;
    if (typeof conversor === "function")
        aGenoma = conversor;
    else {
        if (conversor)
            usarPlanos(conversor.planos);
        aGenoma = conversorDe(conversor);
    }
    const b = {
        especies: {}, porTanque: {}, sinGenoma: [], motivos: {},
        genoma(id, op = {}) {
            const e = b.especies[id];
            if (!e)
                throw new Error(`No existe la especie base «${id}»`);
            return aGenoma(e.ficha, op);
        },
    };
    for (const f of fichas) {
        const id = String(f.id ?? "");
        if (!id || f.tanque == null)
            continue; // las fichas sin tanque (héroes de prueba, citadas) no son especies base
        const tanque = String(f.tanque);
        b.especies[id] = { id, nombre: String(f.nombre ?? id), cientifico: String(f.cientifico ?? ""), tanque, cm: Number(f.cm) || 0, plano: String(f.plano ?? ""), ficha: f };
        (b.porTanque[tanque] ||= []).push(id);
        try {
            aGenoma(f, {});
        }
        catch (e) {
            b.sinGenoma.push(id);
            b.motivos[id] = e.message;
        }
    }
    return b;
}

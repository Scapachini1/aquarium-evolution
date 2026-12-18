import type { Banco } from "./especies.js";
import { type Sexo } from "./motor.js";
import type { Partida, Resultado } from "./tipos.js";
/**
 * Abre un tanque (vacío). Con la progresión activa en la partida (`p.progresion.activa`; provisional, ver
 * `AJUSTES.progresion`) hace falta una llave: el primer tanque no la gasta. Sin ella, se abre sin más.
 */
export declare function abrirTanque(p: Partida, id: string): Resultado;
export interface OpcionesSoltar {
    sexo?: Sexo;
    /** Edad con la que entra, como fracción de su vida (0 = recién nacida; por defecto, adulta recién hecha). */
    edad?: number;
}
/** Suelta en un tanque un ejemplar de una especie base. La primera vez la descubre en el catálogo. */
export declare function soltarEspecie(p: Partida, banco: Banco, tanque: string, especie: string, op?: OpcionesSoltar): Resultado<{
    individuo: string;
}>;
/**
 * Puebla un tanque recién abierto: `porEspecie` ejemplares de cada especie base suya que tenga genoma (sexos alternos y
 * edades repartidas para que no se vayan todas a la vez), hasta llenar. Es la progresión mínima: ver DUDAS.md.
 */
export declare function poblarInicial(p: Partida, banco: Banco, tanque: string, op?: {
    especies?: string[];
    porEspecie?: number;
}): Resultado<{
    individuos: string[];
}>;
/** Cruce elegido por el jugador. Hace falta que las dos sean adultas, vivan en el mismo tanque y sean compatibles. */
export declare function forzarCruce(p: Partida, a: string, b: string | null): Resultado<{
    puesta: string;
    crias: string[];
}>;
/** El jugador elige si una cría de una puesta sin decidir se queda (true), se va (false) o lo deja a la app (null). */
export declare function elegirCria(p: Partida, id: string, quedarse: boolean | null): Resultado;
/** Decide ya una puesta (sin esperar a que lleguen a juveniles). */
export declare function decidirAhora(p: Partida, puesta: string): Resultado<{
    quedan: string[];
    alOceano: number;
}>;
/** Suelta una criatura al océano (su genoma queda guardado). */
export declare function soltarAlOceano(p: Partida, id: string): Resultado;
/** Mueve una criatura a otro tanque abierto, si cabe y puede vivir allí. */
export declare function moverATanque(p: Partida, id: string, tanque: string): Resultado;
/** Estrella de una criatura: mientras la tenga no migra al océano. */
export declare function marcarEstrella(p: Partida, id: string, si: boolean): Resultado;
/** Estrella de una entrada del catálogo (favorita del álbum; no cambia nada en los tanques). */
export declare function marcarEstrellaEntrada(p: Partida, entrada: string, si: boolean): Resultado;
/** Nombre propio de una criatura (el de su ficha; el del catálogo es el de su forma). Vacío o null lo quita. */
export declare function nombrarIndividuo(p: Partida, id: string, nombre: string | null): Resultado;
export declare function renombrar(p: Partida, entrada: string, nombres: {
    nombre?: string;
    cientifico?: string;
}): Resultado;
/** Velocidad del juego con la app abierta (0 = pausa). */
export declare function ponerVelocidad(p: Partida, v: number): Resultado;
/** Tasa de mutación de un tanque (0 a 0,10); null vuelve a la del tanque. En Sin reglas siempre es 0,10. */
export declare function ponerTasaMutacion(p: Partida, tanque: string, tasa: number | null): Resultado;
/** Activa o para los cruces espontáneos de un tanque. */
export declare function ponerEspontaneos(p: Partida, tanque: string, si: boolean): Resultado;
/**
 * Replica en un tanque un genoma guardado: el representativo de una entrada del catálogo (`{ entrada }`) o el de una
 * llegada reciente al océano (`{ llegada }`, su posición en `oceano.llegadas`). Entra como cría recién nacida.
 */
export declare function replicar(p: Partida, origen: {
    entrada: string;
} | {
    llegada: number;
}, tanque: string): Resultado<{
    individuo: string;
}>;
/** Activa o desactiva la progresión (llaves de tanques) de esta partida. No se pierde nada al cambiarla. */
export declare function ponerProgresion(p: Partida, activa: boolean): Resultado;
/** Criaturas de otros tanques que viven ahora en este (visitantes), por entrada. */
export declare function visitantes(p: Partida, tanque: string): {
    entrada: string;
    vivas: number;
}[];
/**
 * Progresión mínima (provisional; `AJUSTES.progresion`): cuántos tanques se pueden abrir todavía. Una llave por cada
 * `nacimientosPorTanque` nacimientos de toda la partida; el primer tanque no gasta llave. Sin castigos: nunca baja
 * salvo al abrir un tanque. Con la progresión desactivada, `libre` es true y no hay nada que contar.
 */
export declare function progresion(p: Partida): {
    libre: boolean;
    llaves: number;
    ganadas: number;
    nacimientos: number;
    faltan: number;
    cada: number;
};

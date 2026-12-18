import type { AleloDef } from "./tipos.js";
export interface AjustesMutacion {
    /** Escala global: multiplica la tasa de mutación de todos los genes en todos los tanques (documento: 1). */
    escala: number;
    /**
     * true: los genes con tasa propia en la tabla (gen 1: 0,1 %) usan esa tasa fija, sea cual sea la del tanque
     * (documento). false: todos los genes siguen la tasa del tanque, con su multiplicador.
     */
    tasaDeTabla: boolean;
    /** Multiplicador de la tasa por gen (documento: ninguno). */
    multiplicador: Record<number, number>;
    /** Genes estructurales que solo saltan al alelo posible más cercano a cada lado (documento: ninguno; 80/15/5 % en todos). */
    soloVecino: number[];
    /** Desviación típica de la mutación de un gen continuo (documento: 0,05 en todos). */
    desviacionGeneral: number;
    /** Desviación propia de algunos genes continuos (documento: ninguna). Su sesgo ambiental se reduce en la misma proporción. */
    desviacion: Record<number, number>;
    /**
     * Rareza por alelo: probabilidad (0 a 1) de que una mutación que caería en ese alelo ocurra de verdad; si no ocurre,
     * la copia se queda como estaba. `"*"` vale para los alelos del gen que no se nombran. Documento: sin rareza.
     */
    rareza: Record<number, Record<string, number>>;
}
/** Lo que dice el documento, tal cual («Mutación»): 3 % por gen, 80/15/5 %, desviación 0,05, gen 1 al 0,1 %. */
export declare const MUTACION_DOCUMENTO: Readonly<AjustesMutacion>;
/**
 * Valores de partida (provisionales, a confirmar por el dueño):
 * - escala 0,1: unas 0,7 mutaciones por cría en un tanque real (3 %) y unas 2,4 en Sin reglas (10 %);
 * - genes 1 (plano), 88 (reproducción) y 90 (sistema sexual): un décimo de la tasa y solo al alelo vecino;
 * - gen 2 (tamaño): una mutación típica multiplica o divide el tamaño por 1,15 (antes, por 2,4);
 * - rasgos 57–63: los alelos que no son «ninguno» salen 1 de cada 10 veces.
 */
export declare const MUTACION_PROVISIONAL: Readonly<AjustesMutacion>;
/** Ajustes en vigor. Se cambian con `ajustarMutacion` (o a mano: es un objeto corriente). */
export declare const AJUSTES_MUTACION: AjustesMutacion;
/**
 * Cambia los ajustes de mutación: `"documento"` (reglas del documento tal cual), `"provisional"` (valores de partida)
 * o los campos que se den. Devuelve los ajustes en vigor.
 */
export declare function ajustarMutacion(cambios: "documento" | "provisional" | Partial<AjustesMutacion>): AjustesMutacion;
/** Tasa de mutación de un gen (por copia heredada) con la tasa del tanque. Con la tasa del tanque a 0, no muta nada. */
export declare function tasaDeGen(n: number, tasaTanque: number, tasaPropia?: number): number;
/** Desviación típica de la mutación de un gen continuo. */
export declare const desviacionDeGen: (n: number) => number;
export declare const mutaSoloAlVecino: (n: number) => boolean;
/** Rareza de un alelo como destino de una mutación (1 = sin rareza). */
export declare function rarezaDeAlelo(n: number, a: Pick<AleloDef, "nombre">): number;
/** Mutaciones esperadas por cría con una tasa de tanque (119 genes, dos copias), con los ajustes en vigor. */
export declare function mutacionesEsperadas(tasaTanque: number, genes: readonly {
    n: number;
    tasaMutacion?: number;
}[]): number;

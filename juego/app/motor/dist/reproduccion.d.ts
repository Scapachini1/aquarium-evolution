import { type Azar } from "./azar.js";
import { type Fenotipo } from "./expresion.js";
import { type ProveedorVariantes } from "./tabla.js";
import { type OpcionesReglas, type ReglasTanque } from "./tanques.js";
import type { Copia, Genoma, Haplotipo } from "./tipos.js";
export interface Compatibilidad {
    ok: boolean;
    motivo?: string; /** Padres de grupos distintos (solo en fantasía). */
    entreGrupos: boolean;
    grupos: [string | null, string | null];
}
/**
 * ¿Pueden criar estas dos criaturas en ese tanque?
 * - Tanques reales: solo el mismo grupo (el del plano corporal que se expresa).
 * - Carcinización, Caldo primordial y Sin reglas: cualquier grupo con cualquier otro.
 * - Sexo: basta con que uno de los dos pueda con el otro según su sistema (gen 90).
 * `grupos` da el grupo de las familias de forma que la tabla del gen 1 no nombra (por defecto, el de los planos
 * registrados). `fenotipos`: los de `a` y `b` en ese tanque, si ya están calculados (si no, solo se miran los genes 1 y 90).
 */
export declare function compatibles(a: Genoma, b: Genoma, tanque: string | number | ReglasTanque, grupos?: Readonly<Record<string, string>>, fenotipos?: readonly [Fenotipo | undefined, Fenotipo | undefined]): Compatibilidad;
/**
 * ¿Puede tener crías sola? (partenogénesis: las dos copias de la cría salen del mismo padre, con recombinación).
 * `fenotipo`: el suyo en ese tanque, si ya está calculado.
 */
export declare const puedeCriarSola: (g: Genoma, tanque?: string | number | ReglasTanque, fenotipo?: Fenotipo) => boolean;
export interface Gameto {
    /** Un haplotipo por cromosoma. */
    cromosomas: Haplotipo[];
    /** Por cromosoma: de qué juego del progenitor empieza (0 o 1). */
    inicio: (0 | 1)[];
    /** Por cromosoma: posición del corte si hubo recombinación (antes del corte, un juego; después, el otro); null si no. */
    corte: (number | null)[];
}
/**
 * Un gameto: de cada cromosoma, uno de los dos juegos al 50 %; con un 15 % de probabilidad se elige un punto de corte al
 * azar entre dos genes y a partir de él se sigue con el otro juego.
 */
export declare function gameto(g: Genoma, rng: Azar, tasaRecombinacion?: number): Gameto;
export interface Mutacion {
    gen: number;
    juego: 0 | 1;
    de: Copia;
    a: Copia;
}
export interface ContextoMutacion {
    reglas: ReglasTanque;
    /** Grupo de la cría (para los alelos ~ y, en el gen 1, para no salir del grupo en tanques reales). */
    grupo: string | null;
    /** Variantes (piezas) de cada alelo. Por defecto, las piezas de pez del kit. */
    variantes?: ProveedorVariantes;
    /** Gen 116 fuera del pez: cuerpos entre los que puede mutar el cuerpo dado (los de su familia; `cuerposDePlanos`). */
    cuerpos?: (cuerpo: string) => readonly string[];
}
/** Muta una copia de un gen (se llama solo cuando ya ha tocado mutar). */
export declare function mutarCopia(n: number, c: Copia, ctx: ContextoMutacion, rng: Azar): Copia;
/** Pasa la mutación por un haplotipo entero: cada copia heredada se comprueba por separado. Modifica `h`. */
export declare function mutarHaplotipo(h: Haplotipo, crom: number, juego: 0 | 1, ctx: ContextoMutacion, rng: Azar, registro?: Mutacion[]): Mutacion[];
export interface OpcionesCruce extends OpcionesReglas {
    /** Tanque donde nace la cría. */
    tanque: string | number | ReglasTanque;
    /** Semilla del cruce; con la misma semilla (y serie), la misma cría. */
    semilla?: number;
    /** Número de cría dentro de la camada: generadores independientes para la misma semilla. */
    serie?: number;
    rng?: Azar;
    variantes?: ProveedorVariantes;
    /** Gen 116 fuera del pez: ver `ContextoMutacion.cuerpos`. */
    cuerpos?: (cuerpo: string) => readonly string[];
    grupos?: Readonly<Record<string, string>>;
    /** Padres emparentados (hermanos, o padre o madre con su cría): saturación −0,15 (solo visual). */
    emparentados?: boolean;
    /** Padres de especies distintas del mismo grupo: tamaño +5 % y saturación +0,1 (solo visual). */
    especiesDistintas?: boolean;
    /** Caldo primordial: probabilidad de que a la cría le salga un anclaje nuevo (10 %). */
    anclajeNuevo?: number;
    /** Probabilidad de atavismo por cría (1 %). */
    atavismo?: number;
    /** No comprobar la compatibilidad (para pruebas o cruces forzados por el Laboratorio). */
    sinComprobar?: boolean;
    /** Para el fenotipo que se devuelve: ver `ContextoExpresion`. Por defecto, los de la familia que exprese la cría. */
    latentesPlano?: readonly number[];
    latentesPorFamilia?: Readonly<Record<string, readonly number[]>>;
}
export interface RegistroCruce {
    /** Caldo primordial: el anclaje nuevo que le ha salido a esta cría (una parte de otro plano, en sus dos copias). */
    anclaje?: {
        gen: number;
        de: string;
        ranura: string;
        alelo: string;
    };
    mutaciones: Mutacion[];
    /** Por cromosoma y progenitor: «a», «b» (de qué juego suyo) o «mezcla» si hubo recombinación. */
    cromosomas: {
        deA: "0" | "1" | "mezcla";
        deB: "0" | "1" | "mezcla";
    }[];
    gametos: [Gameto, Gameto];
    compatibilidad: Compatibilidad;
    sola: boolean;
}
/** Caldo primordial: probabilidad por cría de que aparezca un anclaje nuevo (documento, «Los tres tanques de fantasía»). */
export declare const PROB_ANCLAJE_NUEVO = 0.1;
/**
 * Una cría de `a` y `b` en un tanque. Si `b` es null, `a` cría sola (partenogénesis): las dos copias salen de ella.
 * Lanza un error si no son compatibles (salvo `sinComprobar`). Determinista: misma semilla y serie, misma cría.
 * Devuelve también el `fenotipo` de la cría en ese tanque (el mismo que daría `expresar(cria, { tanque })`).
 */
export declare function cruzar(a: Genoma, b: Genoma | null, op: OpcionesCruce): {
    cria: Genoma;
    registro: RegistroCruce;
    fenotipo: Fenotipo;
};
/** Una camada: `n` crías del mismo cruce, cada una con su serie (0, 1, 2…) de la misma semilla. */
export declare function camada(a: Genoma, b: Genoma | null, n: number, op: OpcionesCruce): {
    cria: Genoma;
    registro: RegistroCruce;
    fenotipo: Fenotipo;
}[];
/**
 * Rango de la puesta según el gen 88 y posición dentro de él según el gen 89 (documento, «Reproducción»).
 * `fenotipo`: el suyo en ese tanque, si ya está calculado (si no, solo se miran los genes 88 y 89).
 */
export declare function tamanoDePuesta(g: Genoma, tanque?: string | number | ReglasTanque, fenotipo?: Fenotipo): number;

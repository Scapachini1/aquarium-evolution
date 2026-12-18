import { type ContextoExpresion, type Fenotipo } from "./expresion.js";
import { type Ficha, type FichaDeGenoma, type OpcionesFichaSalida, type OpcionesGenoma } from "./puente.js";
import { type RegistroPlanos } from "./registro.js";
import type { Genoma, RGB } from "./tipos.js";
/** Lo que el motor lee de una ranura de `planos/<familia>.json`. */
export interface RanuraForma {
    tipo: string;
    genes: number[];
    gen_n?: number | null;
    gen_cont?: number[];
    fija?: boolean;
    cuelga_de?: string | null;
    alelos?: string[];
    rep?: number[];
}
/** Un individuo de `planos/<familia>.json` → `individuos`: el montaje de una especie base dicho en alelos de forma. */
export interface IndividuoForma {
    cuerpo: string;
    alelos: Record<string, string | null>;
    n?: Record<string, number | null>;
    k?: Record<string, number>;
    especies?: string[];
}
/** Lo que el motor lee de `planos/<familia>.json` (puede llevar más campos: no se tocan). */
export interface PlanoForma {
    plano: string;
    grupo: string;
    plano_doc?: string;
    planos_montaje?: string[];
    ranuras: Record<string, RanuraForma>;
    cuerpos: Record<string, unknown>;
    alelos: Record<string, Record<string, {
        piezas?: string[];
        gen_doc?: [number, string][];
    }>>;
    /** Montajes de las especies base de la familia (por id de montaje). Hace falta para `genotipoDeFicha`. */
    individuos?: Record<string, IndividuoForma>;
}
export type Planos = Readonly<Record<string, PlanoForma>>;
export interface Injerto {
    de: string;
    ranura: string;
    alelo: string;
    n: number | null;
    k: number;
}
/** Genotipo de forma, con el formato de lab/js/planos.js. */
export interface GenotipoForma {
    plano: string;
    cuerpo: string;
    alelos: Record<string, string | null>;
    n: Record<string, number | null>;
    k: Record<string, number>;
    cuerpo_k?: number[];
    injertos?: Injerto[];
    latentes?: Injerto[];
    colores?: Ficha;
    plantilla?: string | null;
    recolor?: boolean;
    bases?: Record<string, RGB>;
    de?: string[];
}
/** Tipos de ranura que se pueden injertar en otro plano (lab/js/planos.js, TIPOS_INJERTABLES). */
export declare const TIPOS_INJERTABLES: readonly string[];
/** Límites de los genes continuos de talla de un montaje (FORMA_PLANOS.md, «Qué escala cada gen continuo»). */
export declare const LIM_K: readonly [number, number];
export declare const LIM_CUERPO_K: readonly [number, number];
/** Grupo de cada familia de forma (para `compatibles` y `expresar`). */
export declare const gruposDe: (planos: Planos) => Record<string, string>;
/** Para `cruzar(..., { cuerpos })`: los cuerpos de la familia a la que pertenece un cuerpo (el gen 116 muta entre ellos). */
export declare function cuerposDePlanos(planos: Planos): (cuerpo: string) => readonly string[];
/** Genes de partes del cuerpo: los que un plano puede no saber dibujar (documento, «Genes latentes»). */
export declare const GENES_DE_PARTES: readonly number[];
/**
 * Genes que una familia de forma no puede dibujar: los genes de partes que no gobiernan ninguna de sus ranuras.
 * Para el pez, los de kit/CATALOGO.md (`LATENTES_PEZ`).
 */
export declare function latentesDeFamilia(P: PlanoForma | "pez"): readonly number[];
/** Genes latentes de cada familia de forma (y del pez), para `expresar(…, { latentesPorFamilia })`. */
export declare const latentesDePlanos: (planos: Planos) => Record<string, readonly number[]>;
/**
 * Da al motor las familias de forma de la app (`planos/<familia>.json`, por nombre de familia). A partir de aquí
 * `expresar`, `compatibles`, `cruzar`, `rasgosClave`, `genomaAGenotipo` y `genomaADibujo` conocen el grupo, los genes
 * latentes y los cuerpos de cada familia sin que haya que pasárselos. `null` lo quita. Devuelve el registro.
 */
export declare function registrarPlanos(planos: Planos | null): RegistroPlanos | null;
/** Los planos registrados con `registrarPlanos`, o null. */
export declare const planosRegistrados: () => Planos | null;
/** Familia de forma a la que pertenece un montaje del kit, o null. */
export declare function familiaDeMontaje(mid: string, planos?: Planos | null): string | null;
/**
 * Genotipo de forma de una especie base de montaje a partir de su ficha (`kit/especies`): lo mismo que
 * `K.genotipo(id)` de lab/js/planos.js, sin necesidad del Laboratorio. `coloresMontaje`: el bloque `colores` de su
 * montaje (`catalogo.montajes[id].colores`), sobre el que mandan los `colores` de la ficha.
 */
export declare function genotipoDeFicha(ficha: Ficha, planos?: Planos | null, coloresMontaje?: Ficha | null): GenotipoForma;
export interface OpcionesEspecie extends OpcionesGenoma {
    /** Familias de forma; por defecto, las registradas. */
    planos?: Planos | null;
    /** Bloque `colores` de cada montaje del kit (`catalogo.montajes`), por id de montaje. */
    montajes?: Readonly<Record<string, {
        colores?: Ficha;
    } | undefined>> | null;
}
/**
 * Genoma homocigoto de una especie base cualquiera a partir de su ficha: un pez (`fichaAGenoma`) o una criatura de
 * montaje (`genotipoDeFicha` + `genotipoAGenoma`). Lanza un error, con el porqué, si no se puede.
 */
export declare function especieAGenoma(ficha: Ficha, op?: OpcionesEspecie): Genoma;
/** Alelo de la tabla que cumple una variante en un gen: el que declaran sus piezas, o «?». */
export declare function aleloDoc(P: PlanoForma, ranura: string, variante: string, n: number): string;
/**
 * Genes que en un pez monta una pieza (o dan forma a la cabeza) y cuyo valor por defecto es un alelo que se ve. En una
 * criatura de montaje sin ranura para ellos se guardan como «?» (sin información) en vez de con ese valor por defecto.
 */
export declare const GENES_SIN_INFORMACION: readonly number[];
export interface OpcionesGenotipo extends OpcionesGenoma {
    /** Ficha de la especie (id, cm, tanque, plano…). Sus `colores` ya van en el genotipo de `K.genotipo(id)`. */
    ficha?: Ficha;
}
/**
 * Genoma homocigoto de una criatura de montaje a partir de su genotipo de forma (`K.genotipo(id)` de planos.js) y de su
 * familia `P` (`planos/<familia>.json`).
 * - Gen 1: plano del documento con la familia como variante («crustáceo:cangrejo»). Gen 116: el cuerpo.
 * - Cada ranura va al primer gen que la gobierna, como una parte `familia/ranura>alelo:variante#n` de la copia.
 * - Los continuos de talla (17, 21, 23, 28, 117, 118, 119) llevan la media de sus ranuras; lo que cada ranura se aparta
 *   de esa media queda en `ajustes.k_rel`.
 */
export declare function genotipoAGenoma(g: GenotipoForma, P: PlanoForma, op?: OpcionesGenotipo): Genoma;
export interface OpcionesForma extends ContextoExpresion {
    fenotipo?: Fenotipo;
}
export interface GenotipoDeGenoma {
    genotipo: GenotipoForma;
    fenotipo: Fenotipo;
    /** Ranuras de otro plano que la criatura lleva y no se ven (también van en `genotipo.latentes`). */
    latentes: Injerto[];
    /** Ranuras propias que lleva ocultas (portadora): reaparecen al cruzar dos portadoras. */
    ocultas: {
        ranura: string;
        alelo: string;
    }[];
    /** Por qué no se ve cada entrada de `latentes` (misma posición) y con qué texto explicarlo. */
    motivosLatentes: MotivoInjerto[];
    /**
     * Ranuras propias en las que las dos copias traían piezas distintas: cuál se ve, cuál no y por qué («dominancia»:
     * manda la tabla, y la otra también sale en `ocultas`; «azar»: ninguna domina y salió una de las dos al 50 %).
     */
    decisiones: {
        ranura: string;
        gen: number;
        visto: string | null;
        noVisto: string | null;
        por: "dominancia" | "azar";
    }[];
}
export type MotivoLatente2 = "sin plano" | "no injertable" | "fantasía" | "domina ninguno" | "azar";
export interface MotivoInjerto {
    de: string;
    ranura: string;
    alelo: string;
    motivo: MotivoLatente2;
    texto: string;
}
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
export declare function genomaAGenotipo(g: Genoma, planos0?: Planos | null, op?: OpcionesForma): GenotipoDeGenoma;
export interface OpcionesDibujo extends OpcionesFichaSalida {
    /** Familias de forma; por defecto, las registradas con `registrarPlanos`. */
    planos?: Planos | null;
}
/** Lo que hace falta para dibujar una criatura: una ficha de pez o un genotipo de forma para `montar()` de planos.js. */
export type Dibujo = ({
    tipo: "pez";
    genotipo?: undefined;
} & FichaDeGenoma) | ({
    tipo: "montaje";
    ficha?: undefined;
    sinPieza?: undefined; /** Genes que lleva y no se dibujan. */
    latentesGenes: number[];
} & GenotipoDeGenoma);
/**
 * De un genoma cualquiera a algo dibujable: si expresa el plano pez, su ficha (`genomaAFicha`); si expresa una familia
 * de montaje, su genotipo de forma (`genomaAGenotipo`). El fenotipo se calcula una sola vez.
 */
export declare function genomaADibujo(g: Genoma, op?: OpcionesDibujo): Dibujo;

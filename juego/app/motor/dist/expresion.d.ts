import { type Parte } from "./tabla.js";
import { type ReglasTanque } from "./tanques.js";
import type { Copia, Genoma, Sexo } from "./tipos.js";
export type Estado = "expresa" | "portadora" | "latente" | "atavismo";
export type MotivoLatente = "fantasia" | "grupo" | "sexo" | "plano";
export interface Rasgo {
    gen: number;
    copias: [Copia, Copia];
    /** Lo que se ve: número 0..1 (continuo), alelo (discreto) o lista de alelos (codominante con dos a la vez). */
    valor: number | string | string[];
    /** Pieza o juego de piezas del alelo que se ve (null si la copia no trae variante); una por alelo si son dos. */
    variante: (string | null)[];
    estado: Estado;
    heterocigoto: boolean;
    /** Portadora: alelo recesivo que lleva sin mostrar. */
    oculto?: string;
    /** Latente: lo que se vería si pudiera expresarse, y por qué no puede. */
    latente?: string;
    motivoLatente?: MotivoLatente;
    /** Se decidió «una de las dos al 50 %» (fijo para este individuo). */
    alAzar?: boolean;
    /** Qué copia se ve (0 o 1), cuando es una sola. */
    indice?: 0 | 1;
    /** Copias de montaje: lo que se ve en cada ranura. */
    partes?: ResultadoRanura[];
    /** En un pez: partes de un plano de montaje que lleva en este gen y no puede montar (las hereda su descendencia). */
    ajenas?: Parte[];
}
export interface ResultadoRanura {
    ranura: string;
    familia: string | null;
    parte: Parte | null;
    oculto?: Parte;
    alAzar?: boolean;
    n: number | null;
    indice?: 0 | 1;
}
export interface Fenotipo {
    /** rasgos[n] = lo que se ve del gen n (el índice 0 no se usa). */
    rasgos: Rasgo[];
    /** Plano corporal del documento que se expresa («pez», «crustáceo»…; «?» si la ficha no lo casa con la tabla). */
    plano: string;
    /** Familia de forma (variante del gen 1): «pez», «cangrejo», «ave»… */
    familia: string | null;
    /** Grupo de compatibilidad: VP, VT, AR, MO, GU, EQ, CN, TU, MI o ✦. */
    grupo: string | null;
    sexo: Sexo;
    sistemaSexual: string;
    /** Genes con un recesivo oculto. */
    portadora: number[];
    latentes: number[];
    /** Efectos secundarios fijos (mecánica 5): ya aplicados a `velocidad` y `amplitud`; `ojos` por pigmentación. */
    derivados: {
        velocidad: number;
        amplitud: number;
        ojos: "rojos" | "oscuros" | null;
    };
}
export interface ContextoExpresion {
    /** Tanque donde vive ahora (decide lo latente). Por defecto, el natal; sin ninguno, nada queda latente por tanque. */
    tanque?: string | number | ReglasTanque | null;
    /**
     * Genes que el plano corporal no puede dibujar. Si no se da, el motor pone los de la familia que se expresa: los de
     * `latentesPorFamilia`, los de los planos registrados (`registrarPlanos`) o, para el pez, 7, 8, 9, 29, 35 y 39.
     * Una lista vacía los desactiva.
     */
    latentesPlano?: readonly number[];
    /** Genes latentes de cada familia de forma (ver `latentesDePlanos`). */
    latentesPorFamilia?: Readonly<Record<string, readonly number[]>>;
    /** Grupo de cada familia de forma, para planos que la tabla no nombra. Por defecto, el de los planos registrados. */
    grupos?: Readonly<Record<string, string>>;
}
/**
 * Dos copias de montaje en la misma ranura (o una y nada). Las piezas son estructurales y no se mezclan: manda la
 * dominancia del gen por su alelo de la tabla y, si no decide, una de las dos al 50 %. Donde el gen dice «domina
 * ninguno», la ausencia domina y la pieza queda oculta.
 */
export declare function resolverRanura(n: number, pa: Parte | null, pb: Parte | null, medio: () => boolean): {
    parte: Parte | null;
    oculto?: Parte;
    alAzar?: boolean;
    indice?: 0 | 1;
};
export interface PlanoExpresado {
    plano: string;
    familia: string | null;
    grupo: string | null;
    rasgo: Rasgo;
    latentesPlano: readonly number[] | undefined;
}
/**
 * Plano corporal, familia de forma y grupo que expresa un genoma. Solo mira el gen 1: es mucho más barato que
 * `expresar`. Un plano sin familia escrita (una mutación antigua del gen 1) toma la de los planos registrados.
 */
export declare function planoDe(g: Genoma, ctx?: ContextoExpresion): PlanoExpresado;
/**
 * Lo que se ve de un solo gen discreto (sin calcular el fenotipo entero). Da lo mismo que `expresar(g, ctx).rasgos[n]`.
 */
export declare function expresarGen(g: Genoma, n: number, ctx?: ContextoExpresion, plano?: PlanoExpresado): Rasgo;
/** Fenotipo completo de un genoma. Es una función pura: el mismo genoma en el mismo tanque da siempre lo mismo. */
export declare function expresar(g: Genoma, ctx?: ContextoExpresion): Fenotipo;
/** Alelos que se ven de un gen discreto (o que se verían, si está latente), sin tildes y en minúsculas. */
export declare function alelosVistos(r: Rasgo): string[];
/**
 * Valor que se ve de un gen discreto como texto (los codominantes, unidos con « + »). Una pieza sin alelo en la
 * tabla («?») se nombra por su id.
 */
export declare const textoRasgo: (r: Rasgo) => string;
/** Genes de los que la criatura es portadora: alelo recesivo oculto que puede reaparecer al cruzar dos portadoras. */
export declare function portadoraDe(g: Genoma, ctx?: ContextoExpresion): {
    gen: number;
    nombre: string;
    ve: string;
    oculto: string;
}[];

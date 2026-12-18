import { type ContextoExpresion, type Fenotipo, type Rasgo } from "./expresion.js";
import { type ReglasTanque } from "./tanques.js";
import type { Copia, Genoma, Sexo } from "./tipos.js";
export type Ficha = Record<string, unknown>;
/** Una ficha de pez se monta gen a gen: tiene `cuerpo` y no tiene `montaje`. */
export declare const esFichaDePez: (f: Ficha) => boolean;
/** Multiplicador de talla (×0,25 … ×4, 1 = lo típico) ↔ valor de gen (0..1), en escala logarítmica. */
export declare const multAGen: (m: number) => number;
export declare const genAMult: (v: number) => number;
/** Genes que el plano pez no puede dibujar (kit/CATALOGO.md, `planos.pez.latentes`). */
export declare const LATENTES_PEZ: readonly number[];
/**
 * Valor por defecto, en un pez, de los genes que las fichas aún no definen y cuyo valor general (`porDefecto`) no le
 * pega a un pez. El resto de comportamiento, fisiología y rasgos 57–63 toma `porDefecto` (ver LEEME.md). Lo que la
 * ficha trae en su bloque `vida` manda sobre todos ellos.
 */
export declare const DEFECTOS_PEZ: Readonly<Record<number, Copia>>;
/** Ángulo propio de cada patrón direccional cuando la ficha no da `patron_ang` (kit/patterns.py, ANG_PROPIO). */
export declare const ANG_PROPIO: Readonly<Record<string, number>>;
/**
 * Genes que una ficha puede fijar en su bloque `vida`: rasgos (57–63), comportamiento (64–80) y fisiología (81–95).
 * Falta el 93 (dimorfismo sexual), que se deduce de los bloques `librea_<sexo>`. Ver kit/ESPECIES.md, «Genes de vida».
 */
export declare const GENES_VIDA: readonly number[];
/** Bloque `vida` de una ficha: por número de gen, el alelo de la tabla (genes discretos) o un número de 0 a 1 (continuos). */
export type Vida = Record<string, string | number>;
/**
 * Lee un bloque `vida`: una copia por gen, lista para un genoma homocigoto. Lo que no vale (gen que no es de vida,
 * alelo que no está en la tabla, número fuera de 0..1 en un continuo) se deja pasar sin tocar el gen, que conserva su
 * valor por defecto; `problemasVida` dice qué es.
 */
export declare function leerVida(vida: unknown): Record<number, Copia>;
/**
 * Qué está mal en un bloque `vida` (lista vacía si nada): genes que no son de vida, alelos que no están en la tabla o
 * no están escritos tal cual, números fuera de rango y alelos ✦. Los alelos bloqueados salen en la lista aparte
 * `bloqueados` (una especie base solo puede traerlos de casa si el documento lo dice: lo decide quien llama).
 */
export declare function problemasVida(vida: unknown): {
    problemas: string[];
    bloqueados: {
        gen: number;
        alelo: string;
    }[];
};
/**
 * Bloque `vida` de un genoma de especie base: los genes que su ficha traía en el bloque, con el valor que el genoma
 * lleva (el alelo, sin variante). `undefined` si la ficha no traía bloque o si no es una especie base (una cría no
 * lleva bloque: sus genes de vida se leen del genoma, con `expresar`).
 */
export declare function vidaDeGenoma(g: Genoma): Vida | undefined;
/** Gen 93: en qué se diferencian los sexos, deducido de los bloques `librea_<sexo>` (igual que lab/js/genes.js). */
export declare function dimorfismo(f: Ficha): string[];
/**
 * Tipos de dimorfismo sexual que se ven (gen 93): los alelos que se expresan y, si una copia trae una combinación
 * («color:color+aletas»), todos los de la combinación.
 */
export declare function dimorfismoVisto(r: Rasgo): string[];
/** Sexo de la librea base (igual que `sexoBase` del Laboratorio). */
export declare const sexoBase: (f: Ficha) => "macho" | "hembra";
/** Ficha de un sexo: funde el bloque `librea_<sexo>` sobre la librea base (igual que `fichaSexo` del Laboratorio). */
export declare function fichaSexo(f: Ficha, sexo: string | null): Ficha;
/** Arquetipo y cabeza de un cuerpo de pez (misma lectura que `fishBodies` del Laboratorio). */
export declare function cuerpoDePez(id: string): {
    arquetipo: string;
    cabeza: string;
};
/** Id de la pieza de cuerpo para un arquetipo y una cabeza; si esa cabeza no existe para el arquetipo, la roma. */
export declare function idCuerpoPez(arquetipo: string, cabeza: string): string;
export interface OpcionesGenoma {
    sexo?: Sexo;
    semilla?: number;
}
/**
 * Genoma homocigoto de una especie base a partir de su ficha de pez. Comportamiento, fisiología y rasgos 57–63 salen
 * de su bloque `vida`; lo que el bloque no trae toma su valor por defecto (temperatura, salinidad y profundidad, los de
 * su tanque).
 */
export declare function fichaAGenoma(ficha: Ficha, op?: OpcionesGenoma): Genoma;
/**
 * Lectura común a peces y montajes. Con `pez` = false, `ficha` es la ficha de una criatura de montaje con sus `colores`
 * ya subidos al primer nivel: se leen color, patrón, tamaño y tanque; la forma la pone puente_planos.ts en `forma`.
 */
export declare function leerFicha(ficha: Ficha, pez: boolean, op?: OpcionesGenoma, forma?: Record<number, Copia>): Genoma;
export interface OpcionesFichaSalida extends ContextoExpresion {
    /** Devolver la librea del sexo del individuo ya fundida (true), o la ficha base con sus bloques de sexo (false, por defecto). */
    fundirSexo?: boolean;
    /** Fenotipo ya calculado (si no, se calcula con `expresar`). */
    fenotipo?: Fenotipo;
    id?: string;
    nombre?: string;
}
export interface FichaDeGenoma {
    ficha: Ficha;
    fenotipo: Fenotipo;
    /** Genes que la criatura lleva pero no se dibujan (el plano no puede, o no es un tanque de fantasía). */
    latentes: number[];
    /** Genes cuyo alelo expresado no tiene pieza de pez (no se dibuja nada en su sitio). */
    sinPieza: number[];
}
/**
 * Ficha de pez (formato de kit/especies) de un genoma. Con el genoma homocigoto de una especie base devuelve su ficha
 * campo a campo. `tanque`: dónde vive (decide qué queda latente); por defecto, su tanque natal.
 */
export declare function genomaAFicha(g: Genoma, op?: OpcionesFichaSalida): FichaDeGenoma;
/**
 * Bloque `colores` (color, patrón, efectos) de una criatura de montaje a partir de su genoma: los mismos campos que una
 * ficha de pez, sin los de forma. Lo usa puente_planos.ts.
 */
export declare function coloresDeGenoma(g: Genoma, F: Fenotipo): Ficha;
/** Reglas del tanque de un genoma (el natal), para quien solo tiene el genoma. */
export declare const tanqueDe: (g: Genoma) => string | ReglasTanque;

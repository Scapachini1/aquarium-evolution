export interface AleloDef {
    nombre: string;
    /** ✦: solo en tanques de fantasía. */
    fantasia?: boolean;
    /** Solo se consigue con un rasgo legendario: nunca sale por mutación. */
    bloqueado?: boolean;
    /** Solo se expresa en ese sexo (gonopodio). */
    sexo?: "macho" | "hembra";
    nota?: string;
    /** Gen 1: grupo del plano (VP, VT, AR…; «✦» para los de fantasía). */
    grupo?: string;
    /** Gen 1: plano extinto (solo aparece en tanques de fantasía). */
    extinto?: boolean;
    fuente?: string;
}
export type TipoHerencia = "domina" | "codominante" | "intermedia" | "aleatoria";
export interface HerenciaDef {
    tipo: TipoHerencia;
    dominantes?: string[];
    circular?: boolean;
    texto: string;
}
export interface GenDef {
    n: number;
    nombre: string;
    /** Cromosoma, 1 a 9. */
    crom: number;
    /** D = discreto (lista de alelos), C = continuo (0..1). */
    tipo: "D" | "C";
    alelos?: AleloDef[];
    rango?: string;
    /** Continuo que forma una rueda (tonos). */
    circular?: boolean;
    herencia: HerenciaDef;
    /** Gen entero de fantasía (40, 56, 63). */
    fantasia?: boolean;
    tieneFantasia?: boolean;
    tieneBloqueados?: boolean;
    /** Gen 116: sus variantes son los cuerpos de cada plano. */
    dinamico?: boolean;
    /** Tasa propia de mutación (gen 1: 0,1 %). */
    tasaMutacion?: number;
    alelosDe?: number;
    campo?: string;
    fuente?: string;
    textoAlelos?: string;
}
export interface TablaGenes {
    aviso: string;
    fuentes: unknown;
    cromosomas: {
        n: number;
        nombre: string;
    }[];
    genes: GenDef[];
}
export interface PlanoDoc {
    nombre: string;
    grupo: string;
    extinto?: boolean;
    fantasia?: boolean;
    nota?: string;
}
export interface PlanosDoc {
    aviso: string;
    grupos: string[];
    planos: PlanoDoc[];
}
export type EstadoParte = "si" | "raro" | "fantasia";
export interface SelectorParte {
    gen: number;
    solo?: string[];
    salvo?: string[];
}
export interface ParteGrupo {
    parte: string;
    texto: string;
    selectores: SelectorParte[];
    estado: Record<string, EstadoParte>;
}
export interface PartesGrupo {
    aviso: string;
    grupos: string[];
    partes: ParteGrupo[];
    origen: Record<string, Record<string, string[]>>;
}
export interface TanqueDoc {
    id: string;
    nombre: string;
    fantasia: boolean;
    temp: number | null;
    agua: string | null;
    profundidad_m: number | null;
    luz: string | null;
    turbidez: string | null;
    corriente: string | null;
    fondo: string | null;
    tamano?: string;
    pantallas?: number;
}
export interface TanquesDoc {
    aviso: string;
    tanques: TanqueDoc[];
}
export interface PiezaKit {
    gen: number;
    alelo: string | null;
    cat?: string;
    fantasia?: boolean;
    declarado?: string | null;
}
export interface PiezasKit {
    aviso: string;
    piezas: Record<string, PiezaKit>;
    /** arquetipo → cabeza → id de cuerpo. */
    cuerposPez: Record<string, Record<string, string>>;
    cuerpoPezDe: Record<string, {
        arquetipo: string;
        cabeza: string;
        alelo11: string | null;
    }>;
    /** [alargamiento, compresión] nominales por arquetipo. */
    arquetipos: Record<string, number[]>;
    sinAlelo: {
        pieza: string;
        gen: number;
        declarado: string | null;
    }[];
}
/**
 * Una copia de un gen.
 * - Continuo: número entre 0 y 1.
 * - Discreto: `"alelo"`, `"alelo:variante"` (la variante es la pieza o juego de piezas que lo cumple) o, en los planos de
 *   montaje, varias partes `"familia/ranura>alelo:variante#n"` unidas con `|` (una por ranura que gobierna ese gen).
 */
export type Copia = string | number;
/** Un cromosoma de uno de los dos juegos: las copias de sus genes, en orden de número. */
export type Haplotipo = Copia[];
export type Sexo = "macho" | "hembra" | "hermafrodita" | "tercero";
export type RGB = [number, number, number];
export interface Origen {
    /** Tanque donde nació (null: especie base sin tanque). */
    tanque: string | null;
    /** Nació en un tanque de fantasía (decide la mezcla de tonos: decisión 16). */
    fantasia: boolean;
    generacion: number;
    /** Especie base de la que sale (id de ficha), si es homocigota de catálogo. */
    especie?: string;
    /** Ajustes solo visuales de la mecánica 8 (vigor híbrido, endogamia, híbrido entre grupos). No se heredan. */
    visual?: {
        saturacion: number;
        talla: number;
    };
}
export interface Genoma {
    v: 1;
    /** 9 cromosomas; cada uno, sus dos juegos [de un progenitor, del otro]. */
    cromosomas: [Haplotipo, Haplotipo][];
    sexo: Sexo;
    /** Azar propio del individuo: fija los «una de las dos al 50 %» de la expresión. */
    semilla: number;
    origen: Origen;
    /** Gen cuyo alelo recesivo se expresa por atavismo (mecánica 9), si lo hay. */
    atavismo?: number;
    /** Rasgos de la ficha que no tienen gen en la tabla (ver LEEME.md, «Ajustes»). */
    ajustes: Record<string, unknown>;
}

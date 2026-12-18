import { type Rasgos } from "./motor.js";
/** Nombre de color de un tono (grados), con su saturación y luminosidad. */
export declare function nombreColor(tono: number, saturacion?: number, luz?: number): string;
/** Epíteto pseudolatino de un descriptor: el de la tabla o, si no está, su primera palabra latinizada. */
export declare function latinizar(desc: string): string;
/** Nombre de la tabla (con sus tildes) de un valor de rasgo clave, que llega sin tildes y con «+» entre codominantes. */
export declare function bonito(n: number, v: unknown): string;
/** Añade II, III… si el nombre ya está cogido. */
export declare function unico(nombre: string, usados: ReadonlySet<string>): string;
export interface DatosNombre {
    /** Especie de referencia. */
    ref: {
        nombre: string;
        cientifico: string;
        rasgos: Rasgos;
    };
    rasgos: Rasgos;
    /** Rasgos clave en los que se diferencia de la de referencia. */
    diferencias: number[];
    /** Color que se ve (para el rasgo 41). */
    color: string;
    /** Acabado y pigmentación si difieren de los de la referencia. */
    fino: string[];
    /** Nombre científico de la otra especie de sus progenitores, si es distinta de la de referencia. */
    otraCientifico?: string;
}
/** Familia de forma (o plano) dicha con palabras. */
export declare const nombreFamilia: (v: unknown) => string;
/** Variante de cuerpo dicha con palabras: «cuerpo_gamba_boxeadora» → «gamba boxeadora». */
export declare const nombreCuerpo: (v: unknown) => string;
/** Descriptor corto de un rasgo clave distinto. */
export declare function descriptor(n: number, d: DatosNombre): string;
/** Nombres de una variante: los de su especie más lo que la distingue («Guppy delta», «Poecilia reticulata var. deltoides»). */
export declare function nombrarVariante(d: DatosNombre): {
    nombre: string;
    cientifico: string;
    nota: string;
};
/**
 * Nombres de una especie nueva o en prueba: el sustantivo de la especie de referencia y hasta `maximo` descriptores;
 * género de la de referencia y epíteto del primer descriptor (o del epíteto de la otra especie progenitora).
 */
export declare function nombrarEspecie(d: DatosNombre, maximo: number): {
    nombre: string;
    cientifico: string;
    nota: string;
};

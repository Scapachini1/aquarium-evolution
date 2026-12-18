export declare const PISTAS: Record<string, {
    ejemplo: string;
    pistas: string[];
    nota?: string;
}>;
/**
 * Pistas de un legendario (una por condición de su receta, en su orden). Vacío si no existe. Si el motor llega a
 * traer el texto junto a la receta (`receta.pistas`), manda el del motor: así la tabla vive en un solo sitio.
 */
export declare const pistasDe: (id: string) => string[];
/** Receta para enseñar: nombre, ejemplo del mundo real, pistas en texto y si es solo de fantasía. */
export declare function recetaLegible(id: string): {
    id: string;
    nombre: string;
    ejemplo: string;
    pistas: string[];
    nota?: string;
    fantasia: boolean;
} | null;

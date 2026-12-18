import { type Ficha, type Genoma, type GenotipoForma, type Sexo, type TanqueDoc } from "./motor.js";
import type { Etapa, Individuo, Partida } from "./tipos.js";
export interface VistaIndividuo {
    id: string;
    /**
     * Cómo se dibuja: "pez" (con `ficha`), "montaje" (con `genotipo`, para `montar()` de lab/js/planos.js) o null si no
     * se ha podido (ver `sinFicha`).
     */
    dibujo: "pez" | "montaje" | null;
    /** Peces: ficha con el formato de kit/especies, lista para dibujar. En un montaje es null. */
    ficha: Ficha | null;
    /** Montajes (todo lo que no es pez): genotipo de forma, con sus `colores`, para `montar(K, genotipo, pose)`. */
    genotipo?: GenotipoForma;
    /** Por qué no hay nada que dibujar (falta el plano de su familia, por ejemplo). */
    sinFicha?: string;
    /** Semilla del individuo: para que la vista le dé siempre el mismo sitio, la misma fase de nado… */
    semilla: number;
    nombre: string;
    entrada: string;
    tipo: string;
    /** Nombre propio que le ha puesto el jugador, si lo tiene. */
    propio?: string;
    /** Modo de reproducción que expresa (gen 88), sin tildes y en minúsculas: dónde iría su puesta. */
    modo: string;
    sexo: Sexo;
    plano: string;
    familia: string | null;
    grupo: string | null;
    /** Tamaño adulto y tamaño ahora, en cm. */
    cm: number;
    cmAhora: number;
    /** Talla ahora como fracción de la adulta (las crías son iguales que los adultos, a escala). */
    talla: number;
    etapa: Etapa;
    /** Edad en ms de juego, fracción de su crecimiento (1 = adulta) y fracción de su vida. */
    edad: number;
    crecimiento: number;
    vida: number;
    /** Momentos (ms de juego) en que nació, llega a adulta y le toca migrar (null si no migra). */
    nace: number;
    tAdulto: number;
    tFin: number | null;
    /** Estado en el tanque. */
    estado: "cría sin decidir" | "residente";
    puesta?: string;
    elegida?: boolean;
    estrella: boolean;
    esperaRelevo: boolean;
    inmortal: boolean;
    /** Nació en otro tanque. */
    visitante: boolean;
    generacion: number;
    /** Genes que lleva y no se dibujan aquí. */
    latentes: number[];
    legendarios: string[];
}
export interface VistaTanque {
    id: string;
    nombre: string;
    t: number;
    ambiente: TanqueDoc | null;
    fantasia: boolean;
    capacidad: number;
    /** Criaturas que cuentan para el límite y crías sin decidir. */
    residentes: number;
    criasPendientes: number;
    /** Tamaño adulto mediano de las que viven en él (cm): sirve para el zoom del tanque. */
    cmMediano: number;
    /**
     * Puestas sin decidir. `modo`: modo de reproducción de la madre (gen 88, sin tildes y en minúsculas: «huevos
     * dispersos», «nido», «nido de burbujas», «incubacion bucal», «viviparo»…) y `sitio`, dónde toca dibujarla:
     * "fondo" (dispersos), "nido" (un hoyo en el fondo), "superficie" (nido de burbujas), "plantas" (pegados a la
     * vegetación o al decorado) o "madre" (no hay huevos a la vista: los lleva o nacen formadas). `madre`: su id.
     */
    puestas: {
        id: string;
        decide: number;
        total: number;
        crias: string[];
        modo: string;
        sitio: SitioPuesta;
        madre: string | null;
        padres: (string | null)[];
        origen: string;
    }[];
    individuos: VistaIndividuo[];
}
export type SitioPuesta = "fondo" | "nido" | "superficie" | "plantas" | "madre";
/** Dónde toca dibujar una puesta según el modo de reproducción (gen 88) de la madre. */
export declare function sitioDePuesta(modo: string): SitioPuesta;
/** Modo de reproducción que expresa un genoma en su tanque (gen 88), sin tildes y en minúsculas. */
export declare function modoDe(g: Genoma, tanque: string): string;
export type Dibujable = (g: Genoma, tanque: string) => {
    ficha: Ficha | null;
    genotipo?: GenotipoForma;
    latentes: number[];
};
/** Solo el puente de peces del motor: cualquier genoma sale como ficha de pez. */
export declare const dibujablePeces: Dibujable;
/**
 * Por defecto: lo que diga el motor según el plano que exprese el genoma. Un pez, su ficha; lo demás, su genotipo de
 * forma (hacen falta los planos registrados: `crearBanco(fichas, { planos })` o `usarPlanos`).
 */
export declare const dibujableTodo: Dibujable;
export declare function vistaIndividuo(p: Partida, i: Individuo, t?: number, dibujable?: Dibujable): VistaIndividuo;
/**
 * Todo lo que la vista necesita de un tanque en el momento `t` (por defecto, ahora). No cambia la partida. Entre dos
 * avances la vista puede pedirla con un `t` algo posterior para animar el crecimiento sin esperar al siguiente avance.
 */
export declare function vistaTanque(p: Partida, tanque: string, t?: number, dibujable?: Dibujable): VistaTanque;
/** Resumen del catálogo para la cabecera del álbum. */
export declare function resumenCatalogo(p: Partida): {
    especiesBase: number;
    especiesNuevas: number;
    enPrueba: number;
    variantes: number;
    legendarios: number;
    tanquesAbiertos: number;
    oceano: number;
    eclosiones: number;
};

import type { Genoma, Rasgos, Sexo } from "./motor.js";
/**
 * Versión del formato de la partida. 2 (tercera pasada de la app): la partida lleva dentro la genealogía, el diario
 * largo, la hora del día a la que empezó y si la progresión (llaves de tanques) está activa. Las de la 1 se migran.
 */
export declare const VERSION_PARTIDA = 2;
export interface Reloj {
    /** Tiempo de juego transcurrido, en ms. */
    t: number;
    /** Multiplicador de velocidad con la app abierta (0 = pausa). */
    velocidad: number;
    /** Momento real (ms de época) del último avance; null si nunca se ha puesto al día. */
    real: number | null;
    /** Momento real en que empezó la partida (para enseñar fechas). */
    inicioReal: number | null;
    /** Hora del día (ms desde medianoche) a la que empezó la partida: con ella, `horaDe` da el día y la hora del juego. */
    horaInicial?: number;
}
/**
 * Una criatura en la genealogía de la partida (claves cortas: son miles). `n`: nombre de su forma; `e`: entrada del
 * catálogo; `s`: sexo; `p`: sus dos progenitores (ids o null); `t`: cuándo nació (null si solo se sabe de ella por el
 * árbol de un descendiente); `q`: tanque donde vivía; `x`: nombre propio; `f`: cuándo dejó los tanques (sin el campo,
 * sigue en uno; -1: no se sabe cuándo).
 */
export interface Pariente {
    n: string;
    e: string;
    s: Sexo;
    p: (string | null)[];
    t: number | null;
    q: string | null;
    x?: string;
    f?: number;
}
export type Etapa = "huevo" | "alevin" | "juvenil" | "adulto";
export type TipoEntrada = "especie_base" | "especie_nueva" | "en_prueba" | "variante";
export type MotivoOceano = "crías no elegidas" | "fin de vida" | "soltada";
/** Antepasado resumido (para el árbol de la ficha y la receta de la Hidra). */
export interface NodoArbol {
    id: string;
    entrada: string;
    nombre: string;
    sexo: Sexo;
    plano: string;
    /** Sus dos progenitores, si se conocen (solo en el primer nivel). */
    padres?: (NodoArbol | null)[];
    /** Planos de sus progenitores (en el segundo nivel, donde ya no se guardan nodos). */
    planosPadres?: string[];
}
/** Datos que salen del genoma en el tanque donde vive; se recalculan al cambiar de tanque. */
export interface Derivados {
    /** Tamaño adulto en cm. */
    cm: number;
    plano: string;
    familia: string | null;
    grupo: string | null;
    /** Sistema sexual que se expresa (gen 90), sin tildes y en minúsculas. */
    sistema: string;
    /** Largo de cola o de aletas ≥ 0,8 (mecánica 7). */
    vistoso: boolean;
    /** Cumple las tolerancias del tanque donde vive. */
    encaja: boolean;
    /** Alimentación = cazador activo (mecánica 12). */
    cazador: boolean;
    /** Fisiología especial = rejuvenecimiento: no migra al océano. */
    inmortal: boolean;
    /** Acabado y pigmentación que se ven («mate|normal»). */
    fino: string;
    /** Tono base que se ve, en grados. */
    tono: number;
    saturacion: number;
    luz: number;
    /** Su modo de reproducción pasa por huevo. */
    conHuevo: boolean;
}
export interface Individuo {
    id: string;
    genoma: Genoma;
    tanque: string;
    /** Momento de nacer (puede ser negativo en los individuos con los que se puebla un tanque). */
    nace: number;
    /** Tiempo hasta adulto y vida total, en ms de juego. Se fijan al nacer. */
    tCrecer: number;
    tVida: number;
    /** Ya se procesó su llegada a adulto. */
    adulto: boolean;
    /** Puesta a la que pertenece mientras no se ha decidido si se queda. */
    puesta?: string;
    /** Elección del jugador para esa puesta: true se queda, false al océano. */
    elegida?: boolean;
    /** Nombre propio que le ha puesto el jugador (el de la ficha; el del catálogo es el de su forma). */
    nombre?: string;
    /** Marcada con estrella: no migra al océano. */
    estrella?: boolean;
    /** Le ha llegado el fin de vida pero espera relevo (ajuste `relevoAntesDeMigrar`). */
    espera?: boolean;
    /** Vía lenta: espera solo hasta este momento (la última de una forma en prueba); después se vuelve a comprobar. */
    esperaHasta?: number;
    padres: [string | null, string | null];
    arbol: (NodoArbol | null)[];
    /** Entrada del catálogo a la que pertenece. */
    entrada: string;
    /** Especie (base o nueva) a la que pertenece o de la que es variante; null si está en prueba. */
    especie: string | null;
    /** Especies de su linaje (las de sus progenitores y antepasados): sus candidatas al clasificar a sus crías. */
    linajeEspecies: string[];
    /** Generaciones seguidas que lleva su combinación de rasgos clave en su línea. */
    estables: number;
    rasgos: Rasgos;
    d: Derivados;
    /** Genes que mutaron al nacer. */
    mutados?: number[];
    /** De qué juego de cada progenitor viene cada cromosoma: 18 letras («0», «1» o «m» de mezcla), 9 del primero y 9 del segundo. */
    cromosomas?: string;
    /**
     * Mecánica 10: generaciones seguidas que su línea lleva criando dentro de su especie en este tanque, que no es el
     * de su especie (0 o sin dato: no cuenta).
     */
    aislada?: number;
    /** Generaciones seguidas cumpliendo recetas que lo piden (ojo de cámara, troglobio). */
    rachas?: Record<string, number>;
    /** Recetas legendarias que cumplió al nacer. */
    legendarios?: string[];
}
export interface Puesta {
    id: string;
    tanque: string;
    /** Cuándo se puso y cuándo se decide (cuando la primera cría llega a juvenil). */
    t: number;
    decide: number;
    padres: [string, string | null];
    origen: "espontáneo" | "forzado";
    /** Tamaño de la puesta (genes 88 y 89) y crías que no se materializaron (cálculo económico): van al océano al decidir. */
    total: number;
    sinMaterializar: number;
    /** Entrada a la que se apuntan las no materializadas (la de la madre). */
    entradaMadre: string;
    crias: string[];
}
export interface TanqueEstado {
    id: string;
    /** Cuándo se abrió. */
    abierto: number;
    /** Individuos que viven en él (huevos y alevines sin decidir incluidos), por orden de llegada. */
    individuos: string[];
    puestas: string[];
    /** Por dónde va el calendario de cruces espontáneos: día de juego y cuántos de ese día ya pasaron. */
    cruces: {
        dia: number;
        hechos: number;
    };
    /** Tasa de mutación elegida por el jugador (0 a 0,10); null = la del tanque. */
    tasaMutacion: number | null;
    /** Cruces espontáneos activados (el jugador puede pararlos). */
    espontaneos: boolean;
}
export interface Entrada {
    id: string;
    tipo: TipoEntrada;
    /** Tanque natal del primer individuo. */
    tanque: string;
    /** Número de álbum (solo especies nuevas; el de las base es su puesto en el orden de los tanques). */
    numero?: number;
    nombre: string;
    cientifico: string;
    /** El jugador ha cambiado el nombre: no se vuelve a generar. */
    nombreEditado?: boolean;
    descubierta: boolean;
    estrella?: boolean;
    /** eclosiones = vivas + oceano. */
    contadores: {
        eclosiones: number;
        vivas: number;
        oceano: number;
    };
    primeraEclosion: number;
    generacionMax: number;
    reconocida?: {
        generacion: number;
        t: number;
    };
    /** Solo en prueba: generaciones estables que lleva (de las 3). */
    generacionesEstables?: number;
    /** Entradas de los progenitores del primer individuo (con su nombre de entonces, por si se retiran). */
    progenitores?: ({
        id: string;
        nombre: string;
    } | null)[];
    /** Especie de referencia: de la que es variante, o de la que se separa. */
    madre?: string;
    /** Rasgos clave (números de gen) en los que se diferencia de `madre`. */
    diferencias?: number[];
    /** Qué la distingue, en texto corto («cola velo», «albino»). */
    nota?: string;
    linaje?: string;
    legendarios?: string[];
    /** Firma con la que se reconoce a sus individuos. */
    firma: string;
    rasgos: Rasgos;
    fino: string;
    /** Genoma representativo: el del primer individuo. Sirve para dibujar la carta y para replicarla. */
    genoma: Genoma;
    primerIndividuo: string;
}
export interface Catalogo {
    entradas: Record<string, Entrada>;
    /** Especies nuevas reconocidas, por orden: son candidatas para todas las crías. */
    nuevas: string[];
    siguienteNumero: number;
    /** Totales de toda la partida (también cuentan las entradas en prueba ya retiradas). */
    totales: {
        eclosiones: number;
        variantes: number;
        especiesNuevas: number;
        enPruebaRetiradas: number;
    };
}
export interface ApunteLinaje {
    t: number;
    g: number;
    tipo: "normal" | "portadora" | "mutacion" | "especie" | "legendario";
    texto: string;
    entrada?: string;
}
export interface Linaje {
    id: string;
    titulo: string;
    /** Especies de las que parte. */
    fundadores: string[];
    /** Entradas que le pertenecen, por orden de aparición. */
    entradas: string[];
    registro: ApunteLinaje[];
    generacionMax: number;
    eclosiones: number;
}
export interface Llegada {
    t: number;
    entrada: string;
    nombre: string;
    tanque: string;
    generacion: number;
    /** Cuántos individuos llegaron juntos. */
    n: number;
    motivo: MotivoOceano;
    /** Nombre propio de la criatura, si lo tenía (llegadas de una sola). */
    propio?: string;
    /** Genoma de uno de ellos, para replicarlo (solo en las llegadas más recientes). */
    genoma?: Genoma;
}
export interface Oceano {
    /** Genomas que han llegado al océano en toda la partida. */
    total: number;
    /** Últimas llegadas, de la más antigua a la más reciente. */
    llegadas: Llegada[];
}
export interface EstadoLegendario {
    descubierto?: boolean;
    t?: number;
    individuo?: string;
    entrada?: string;
    tanque?: string;
    generacion?: number;
    /** Veces que se ha cumplido. */
    veces?: number;
    /** Índices de las condiciones de la receta que alguna criatura ha cumplido ya (pistas reveladas). */
    pistas: number[];
}
export type TipoSuceso = "cruce" | "puesta decidida" | "migración" | "variante" | "en prueba" | "especie nueva" | "legendario" | "cambio de sexo" | "llegada" | "aviso";
export interface Suceso {
    t: number;
    tipo: TipoSuceso;
    tanque?: string;
    texto: string;
    individuo?: string;
    entrada?: string;
    n?: number;
    /** Nombre de la entrada del catálogo en ese momento (por si después se retira o se renombra). */
    nombre?: string;
}
export interface Partida {
    version: number;
    semilla: number;
    reloj: Reloj;
    /** Contadores para dar ids: nunca se reutilizan. */
    cuenta: {
        individuo: number;
        puesta: number;
        forzado: number;
        linaje: number;
    };
    tanques: Record<string, TanqueEstado>;
    individuos: Record<string, Individuo>;
    puestas: Record<string, Puesta>;
    catalogo: Catalogo;
    linajes: Record<string, Linaje>;
    oceano: Oceano;
    legendarios: Record<string, EstadoLegendario>;
    /** Últimos sucesos (hasta `AJUSTES.diarioMax`), del más antiguo al más reciente: el diario largo de la partida. */
    diario: Suceso[];
    /** Genealogía: todo lo que ha vivido en un tanque (hasta `AJUSTES.genealogiaMax`), por id. Ver `Pariente`. */
    genealogia: Record<string, Pariente>;
    /** Progresión (llaves de tanques) de esta partida. `activa: false`: cualquier tanque se abre sin más. */
    progresion: {
        activa: boolean;
    };
}
/** Respuesta de las acciones del jugador: nunca lanzan por una regla del juego, explican por qué no. */
export type Resultado<T = {}> = ({
    ok: true;
} & T) | {
    ok: false;
    motivo: string;
};

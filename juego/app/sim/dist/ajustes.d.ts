export declare const HORA = 3600000;
export declare const DIA: number;
export declare const AJUSTES: {
    /** Velocidad máxima que acepta `ponerVelocidad` (0 = pausa). */
    velocidadMaxima: number;
    /** Velocidad con la app cerrada; null = la que tuviera puesta el jugador. */
    velocidadAusencia: number | null;
    /** Tope de tiempo de juego que se calcula de una vez al volver (días de juego). Lo que pase de ahí no transcurre. */
    ausenciaMaximaDias: number;
    /** A partir de cuántas horas de juego de un solo salto se usa el cálculo económico (crías no materializadas). */
    ausenciaEconomicaDesdeHoras: number;
    /** Cálculo económico: crías que se materializan de cada puesta = huecos libres × este factor + `ausenciaCriasExtra`. */
    ausenciaFactorLibres: number;
    ausenciaCriasExtra: number;
    /** [tamaño adulto en cm, horas hasta adulto a 1×]. Entre puntos se interpola por el logaritmo del tamaño. */
    crecimiento: [number, number][];
    /** Gen 86: multiplica el tiempo de crecimiento entre estos dos extremos (0,5 del gen = ×1). */
    crecimientoMin: number;
    crecimientoMax: number;
    /** Gen 87: vida total = tiempo de crecimiento × (de 5 a 20; 0,5 del gen = ×10). */
    vidaMin: number;
    vidaMax: number;
    /** Variación de la vida de cada individuo alrededor de su valor (±; 0 = todos los iguales se van a la vez). */
    variacionVida: number;
    /** Fracción del crecimiento a la que una cría pasa a juvenil (documento: un cuarto). */
    fraccionJuvenil: number;
    /** Fracción del crecimiento que pasa como huevo (solo modos de reproducción con puesta). Solo afecta a la vista. */
    fraccionHuevo: number;
    /** Talla al nacer, como fracción de la talla adulta; crece en línea recta hasta 1. */
    tallaAlNacer: number;
    /** Las crías de estos modos del gen 88 pasan por huevo; las demás nacen ya formadas. */
    modosConHuevo: string[];
    /**
     * Criaturas por tanque, por clase de tamaño (S, M, L y XL: 1, 2, 3 y 4 pantallas de ancho). Huevos y alevines sin
     * decidir no cuentan. PROVISIONAL, pendiente del dueño (DUDAS.md, sección F): el documento dice «unas 20» para todos
     * (`{ S: 20, M: 20, L: 20, XL: 20 }`); con las especies base en pareja (hasta 15 especies, 30 criaturas) hace falta más
     * para que quede hueco para criar.
     */
    capacidad: Record<string, number>;
    /** Cruces espontáneos por día de juego y tanque: de `crucesMin` a `crucesMax` (documento: 1 o 2). */
    crucesMin: number;
    crucesMax: number;
    /** Puestas sin decidir que puede haber a la vez en un tanque (con más, el cruce espontáneo no ocurre). */
    puestasPendientesMax: number;
    /** Mecánica 7: peso al elegir progenitor si el largo de cola (21) o de aletas (28) es ≥ `umbralVistoso`. */
    pesoVistoso: number;
    umbralVistoso: number;
    /**
     * Peso de una pareja de la misma especie frente a una de otra especie (1 = sin preferencia, que es lo que el documento
     * deja sin decir). PROVISIONAL, pendiente del dueño: ×4 (ver DUDAS.md, «Equilibrio de mutación»).
     */
    preferenciaMismaEspecie: number;
    /**
     * Con quién se cruzan SOLAS las criaturas (mezclar a propósito es siempre cosa del jugador, «Criar con…»).
     * PROVISIONAL, pendiente del dueño (DUDAS.md, sección F):
     *  - "sinPareja": dentro de su especie (o de una variante suya) mientras en el tanque haya pareja posible de su
     *    especie, aunque aún sea joven; solo las que no tienen ninguna se mezclan, y entre ellas.
     *  - "siempre": al azar entre todas las compatibles, con `preferenciaMismaEspecie` (lo de antes).
     *  - "nunca": solo dentro de su especie.
     */
    mezclaEspontanea: "sinPareja" | "siempre" | "nunca";
    /**
     * Relevo también por especie: los últimos capaces de criar de su ESPECIE esperan a que haya quien los sustituya, y al
     * decidir una puesta va delante la cría que completa una pareja de su especie. false = solo por grupo (lo de antes).
     */
    relevoPorEspecie: boolean;
    /**
     * Reparto de una puesta (tercera pasada; DUDAS.md, sección G). PROVISIONAL, pendiente del dueño. Solo cuenta para las
     * crías que decide la app: las que elige el jugador se quedan mientras quepan.
     *  - Tope por puesta: de una puesta se quedan, como mucho, huecos ÷ especies del tanque (con `repartoMin` como
     *    divisor mínimo), entre `topeMin` y `topeMax`. Así una sola puesta no llena el tanque.
     *  - Reserva por especie: cada OTRA especie del tanque que puede criar y aún no tiene pareja joven que la releve
     *    guarda `reservaPorEspecie` huecos (o el que le falte). Una cría que no es relevo de su especie solo se queda
     *    si después siguen libres esos huecos, hasta `reservaMaxima` en total (3 relevos: los cruces llegan de uno en
     *    uno y los huecos se van liberando). Las crías de relevo (las que dan a su especie la pareja que le falta) se
     *    quedan siempre que quepan, y entre dos de relevo va delante la que es de la especie sin más.
     * Con `activo: false`, lo de antes: una puesta puede ocupar todos los huecos.
     */
    repartoPuesta: {
        activo: boolean;
        topeMin: number;
        topeMax: number;
        repartoMin: number;
        reservaPorEspecie: number;
        reservaMaxima: number;
    };
    /**
     * Vía lenta de especies nuevas sin intervenir (tercera pasada; DUDAS.md, sección G). PROVISIONAL, desactivable.
     * Una forma en prueba nacida dentro de una sola especie (por mutación, no por mezcla) se comporta como una pequeña
     * población: cría con los de su especie, prefiere a los de su misma forma, y de sus puestas se queda la pareja que
     * la continúa. Si su combinación aguanta 3 generaciones, el catálogo la reconoce (regla de siempre).
     *  - `preferenciaMismaForma`: peso de una pareja de la misma entrada del catálogo (misma variante, misma forma en
     *    prueba, o las dos de la especie sin más) frente a otra de su especie.
     *  - `pesoEnPrueba`: cuánto más probable es que le toque criar a una criatura de una forma en prueba.
     *  - `bonoForma`: nota con la que la primera cría de una forma en prueba se queda en el tanque (el relevo de una
     *    especie vale 60 y 30).
     *  - `esperaVidas`: la última de una forma en prueba que aún no ha dejado descendencia de su forma espera hasta
     *    este número de vidas antes de migrar (0 = no espera).
     * Con `activa: false`, lo de antes: una forma en prueba solo cría sola con otras que tampoco tengan pareja.
     */
    viaLenta: {
        activa: boolean;
        preferenciaMismaForma: number;
        pesoEnPrueba: number;
        bonoForma: number;
        esperaVidas: number;
    };
    /**
     * Una criatura que cría sola (partenogénesis) cuenta como «con pareja» en `mezclaEspontanea: "sinPareja"`: cría sola
     * en vez de mezclarse con el primer macho suelto de otra especie (todas son hembras: nunca tienen «pareja de su
     * especie»). PROVISIONAL (DUDAS.md, sección H, punto 3, y sección I). false = lo de antes.
     */
    partenogenesisCuentaComoPareja: boolean;
    /** Solo se cruzan solas las criaturas que encajan en el ambiente del tanque (tolerancias 81–84). */
    soloCrianLasQueEncajan: boolean;
    /** Una criatura con partenogénesis cría sola solo si no encuentra pareja (false: siempre sola). */
    partenogenesisSoloSinPareja: boolean;
    /** Relevo: los últimos capaces de criar de su grupo no migran al océano hasta que hay quien los sustituya. */
    relevoAntesDeMigrar: boolean;
    /** Al elegir «las más distintas», cuánto cuenta ser de otro sexo (en rasgos clave) y diferir solo en acabado o pigmento. */
    pesoSexoDistinto: number;
    pesoFinoDistinto: number;
    /** Individuos de cada especie base al poblar un tanque recién abierto, y edad máxima inicial (fracción de su vida). */
    inicialPorEspecie: number;
    edadInicialMax: number;
    /** Mecánica 12 (coevolución): factor del sesgo (documento: ×2). 0 = desactivada. */
    coevolucion: number;
    /**
     * Mecánica 10 (especiación): generaciones seguidas que una población de una especie tiene que criar entre sí en un
     * tanque que no es el de su especie para que el catálogo la registre como especie distinta (documento: 20). 0 = nunca.
     */
    generacionesEspeciacion: number;
    /** Número de álbum de la primera especie nueva (las base ocupan 1–500). */
    primerNumeroEspecieNueva: number;
    /** Una entrada en prueba sin individuos vivos se retira del catálogo (true) o se queda para siempre (false). */
    retirarEnPruebaSinVivos: boolean;
    /** Genes no clave que también distinguen una variante: acabado (45) y pigmentación (46). */
    genesFinos: number[];
    /** Descriptores que entran en el nombre común de una especie nueva. */
    descriptoresEnNombre: number;
    /**
     * PROVISIONAL, desactivable. Una especie base no descubre sola un legendario: con `soloConNovedad`, una receta no se
     * concede (ni se aplica, ni enseña sus pistas) a la cría de dos progenitores de una misma especie base, sin mezcla en
     * su linaje, cuando esa especie ya la cumple de casa (su ejemplar de referencia, en su tanque y con sus vecinas de
     * siempre): no hay novedad. Sí se concede en cuanto hay cruce entre especies o una mutación o variante que es la que
     * hace que la cumpla, o cuando la cumple por algo que ha hecho el jugador (otro tanque, otras vecinas).
     * Con los genes de vida reales, las crías de los mamíferos cumplían «Placenta» al nacer, y así otras. false = lo de antes.
     */
    legendarios: {
        soloConNovedad: boolean;
    };
    /** Últimas llegadas al océano que se guardan, y cuántas de ellas conservan su genoma completo. */
    oceanoLlegadasMax: number;
    oceanoGenomasMax: number;
    /** Sucesos recientes que guarda la partida (para la interfaz y el widget) y apuntes por linaje. */
    diarioMax: number;
    registroLinajeMax: number;
    /** Criaturas que recuerda la genealogía de la partida (las que siguen en un tanque no se olvidan nunca). */
    genealogiaMax: number;
    /** Hora del día a la que empieza una partida (ms desde medianoche): las 8:00 del día 1. */
    horaInicial: number;
    /** Horas a las que amanece y anochece en el reloj del juego (solo luz: no cambia la simulación). */
    dia: {
        amanece: number;
        anochece: number;
    };
    /**
     * PROVISIONAL, pendiente del dueño. Con `activa`, la partida empieza con `primerTanque` y los demás se abren al
     * cumplir una regla sencilla y sin castigos: cada `nacimientosPorTanque` nacimientos (eclosiones de toda la partida)
     * se gana una llave; cada llave abre el tanque que se quiera. Nada se pierde nunca. Con `activa: false`, cualquier
     * tanque se abre sin más (lo de antes). `activa` es el valor con el que nace una partida (`nuevaPartida`); cada
     * partida guarda el suyo (`p.progresion.activa`, que se cambia con `ponerProgresion`) y `abrirTanque` lo impone.
     */
    progresion: {
        activa: boolean;
        primerTanque: string;
        nacimientosPorTanque: number;
        llavesIniciales: number;
    };
};
export type Ajustes = typeof AJUSTES;

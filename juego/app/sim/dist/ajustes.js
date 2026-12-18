// AJUSTES: todos los valores que el documento de diseño no fija (o fija «a ojo») y que el núcleo ha tenido que elegir.
// Es el único sitio donde se cambian. Cada uno está explicado en DUDAS.md (el punto va junto a cada bloque).
// Son valores de código, no de la partida: una partida guardada se sigue con los ajustes que tenga la app que la abre.
export const HORA = 3_600_000;
export const DIA = 24 * HORA;
export const AJUSTES = {
    // ------------------------------------------------------------ reloj (DUDAS A.8, B.25)
    /** Velocidad máxima que acepta `ponerVelocidad` (0 = pausa). */
    velocidadMaxima: 64,
    /** Velocidad con la app cerrada; null = la que tuviera puesta el jugador. */
    velocidadAusencia: 1,
    /** Tope de tiempo de juego que se calcula de una vez al volver (días de juego). Lo que pase de ahí no transcurre. */
    ausenciaMaximaDias: 30,
    /** A partir de cuántas horas de juego de un solo salto se usa el cálculo económico (crías no materializadas). */
    ausenciaEconomicaDesdeHoras: 6,
    /** Cálculo económico: crías que se materializan de cada puesta = huecos libres × este factor + `ausenciaCriasExtra`. */
    ausenciaFactorLibres: 2,
    ausenciaCriasExtra: 2,
    // ------------------------------------------------------------ tiempos (documento, «Tiempos»; DUDAS A.1, B.14, B.15)
    /** [tamaño adulto en cm, horas hasta adulto a 1×]. Entre puntos se interpola por el logaritmo del tamaño. */
    crecimiento: [[3, 2], [30, 12], [300, 48], [1000, 96]],
    /** Gen 86: multiplica el tiempo de crecimiento entre estos dos extremos (0,5 del gen = ×1). */
    crecimientoMin: 0.5, crecimientoMax: 2,
    /** Gen 87: vida total = tiempo de crecimiento × (de 5 a 20; 0,5 del gen = ×10). */
    vidaMin: 5, vidaMax: 20,
    /** Variación de la vida de cada individuo alrededor de su valor (±; 0 = todos los iguales se van a la vez). */
    variacionVida: 0.15,
    /** Fracción del crecimiento a la que una cría pasa a juvenil (documento: un cuarto). */
    fraccionJuvenil: 0.25,
    /** Fracción del crecimiento que pasa como huevo (solo modos de reproducción con puesta). Solo afecta a la vista. */
    fraccionHuevo: 0.05,
    /** Talla al nacer, como fracción de la talla adulta; crece en línea recta hasta 1. */
    tallaAlNacer: 0.12,
    /** Las crías de estos modos del gen 88 pasan por huevo; las demás nacen ya formadas. */
    modosConHuevo: ["huevos dispersos", "nido", "nido de burbujas"],
    // ------------------------------------------------------------ población y cruces (DUDAS A.1, A.3, A.4, B.11–B.13, B.16–B.19)
    /**
     * Criaturas por tanque, por clase de tamaño (S, M, L y XL: 1, 2, 3 y 4 pantallas de ancho). Huevos y alevines sin
     * decidir no cuentan. PROVISIONAL, pendiente del dueño (DUDAS.md, sección F): el documento dice «unas 20» para todos
     * (`{ S: 20, M: 20, L: 20, XL: 20 }`); con las especies base en pareja (hasta 15 especies, 30 criaturas) hace falta más
     * para que quede hueco para criar.
     */
    capacidad: { S: 36, M: 40, L: 50, XL: 60 },
    /** Cruces espontáneos por día de juego y tanque: de `crucesMin` a `crucesMax` (documento: 1 o 2). */
    crucesMin: 1, crucesMax: 2,
    /** Puestas sin decidir que puede haber a la vez en un tanque (con más, el cruce espontáneo no ocurre). */
    puestasPendientesMax: 1,
    /** Mecánica 7: peso al elegir progenitor si el largo de cola (21) o de aletas (28) es ≥ `umbralVistoso`. */
    pesoVistoso: 1.5, umbralVistoso: 0.8,
    /**
     * Peso de una pareja de la misma especie frente a una de otra especie (1 = sin preferencia, que es lo que el documento
     * deja sin decir). PROVISIONAL, pendiente del dueño: ×4 (ver DUDAS.md, «Equilibrio de mutación»).
     */
    preferenciaMismaEspecie: 4,
    /**
     * Con quién se cruzan SOLAS las criaturas (mezclar a propósito es siempre cosa del jugador, «Criar con…»).
     * PROVISIONAL, pendiente del dueño (DUDAS.md, sección F):
     *  - "sinPareja": dentro de su especie (o de una variante suya) mientras en el tanque haya pareja posible de su
     *    especie, aunque aún sea joven; solo las que no tienen ninguna se mezclan, y entre ellas.
     *  - "siempre": al azar entre todas las compatibles, con `preferenciaMismaEspecie` (lo de antes).
     *  - "nunca": solo dentro de su especie.
     */
    mezclaEspontanea: "sinPareja",
    /**
     * Relevo también por especie: los últimos capaces de criar de su ESPECIE esperan a que haya quien los sustituya, y al
     * decidir una puesta va delante la cría que completa una pareja de su especie. false = solo por grupo (lo de antes).
     */
    relevoPorEspecie: true,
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
    repartoPuesta: { activo: true, topeMin: 2, topeMax: 6, repartoMin: 3, reservaPorEspecie: 2, reservaMaxima: 6 },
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
    viaLenta: { activa: true, preferenciaMismaForma: 6, pesoEnPrueba: 2, bonoForma: 50, esperaVidas: 1 },
    /**
     * Una criatura que cría sola (partenogénesis) cuenta como «con pareja» en `mezclaEspontanea: "sinPareja"`: cría sola
     * en vez de mezclarse con el primer macho suelto de otra especie (todas son hembras: nunca tienen «pareja de su
     * especie»). PROVISIONAL (DUDAS.md, sección H, punto 3, y sección I). false = lo de antes.
     */
    partenogenesisCuentaComoPareja: true,
    /** Solo se cruzan solas las criaturas que encajan en el ambiente del tanque (tolerancias 81–84). */
    soloCrianLasQueEncajan: true,
    /** Una criatura con partenogénesis cría sola solo si no encuentra pareja (false: siempre sola). */
    partenogenesisSoloSinPareja: true,
    /** Relevo: los últimos capaces de criar de su grupo no migran al océano hasta que hay quien los sustituya. */
    relevoAntesDeMigrar: true,
    /** Al elegir «las más distintas», cuánto cuenta ser de otro sexo (en rasgos clave) y diferir solo en acabado o pigmento. */
    pesoSexoDistinto: 0.6, pesoFinoDistinto: 0.5,
    /** Individuos de cada especie base al poblar un tanque recién abierto, y edad máxima inicial (fracción de su vida). */
    // PROVISIONAL (sección F): en pareja, hembra y macho. 1 = un ejemplar de cada una (lo de antes).
    inicialPorEspecie: 2, edadInicialMax: 0.5,
    /** Mecánica 12 (coevolución): factor del sesgo (documento: ×2). 0 = desactivada. */
    coevolucion: 2,
    // ------------------------------------------------------------ catálogo (DUDAS A.5, A.6, B.20)
    /**
     * Mecánica 10 (especiación): generaciones seguidas que una población de una especie tiene que criar entre sí en un
     * tanque que no es el de su especie para que el catálogo la registre como especie distinta (documento: 20). 0 = nunca.
     */
    generacionesEspeciacion: 20,
    /** Número de álbum de la primera especie nueva (las base ocupan 1–500). */
    primerNumeroEspecieNueva: 501,
    /** Una entrada en prueba sin individuos vivos se retira del catálogo (true) o se queda para siempre (false). */
    retirarEnPruebaSinVivos: true,
    /** Genes no clave que también distinguen una variante: acabado (45) y pigmentación (46). */
    genesFinos: [45, 46],
    /** Descriptores que entran en el nombre común de una especie nueva. */
    descriptoresEnNombre: 2,
    // ------------------------------------------------------------ legendarios (DUDAS, secciones H e I)
    /**
     * PROVISIONAL, desactivable. Una especie base no descubre sola un legendario: con `soloConNovedad`, una receta no se
     * concede (ni se aplica, ni enseña sus pistas) a la cría de dos progenitores de una misma especie base, sin mezcla en
     * su linaje, cuando esa especie ya la cumple de casa (su ejemplar de referencia, en su tanque y con sus vecinas de
     * siempre): no hay novedad. Sí se concede en cuanto hay cruce entre especies o una mutación o variante que es la que
     * hace que la cumpla, o cuando la cumple por algo que ha hecho el jugador (otro tanque, otras vecinas).
     * Con los genes de vida reales, las crías de los mamíferos cumplían «Placenta» al nacer, y así otras. false = lo de antes.
     */
    legendarios: { soloConNovedad: true },
    // ------------------------------------------------------------ océano y registros (DUDAS A.7, B.23)
    /** Últimas llegadas al océano que se guardan, y cuántas de ellas conservan su genoma completo. */
    oceanoLlegadasMax: 200, oceanoGenomasMax: 60,
    /** Sucesos recientes que guarda la partida (para la interfaz y el widget) y apuntes por linaje. */
    // (el diario es el diario largo de la partida: antes eran 200 y la app guardaba aparte una crónica de 1 200)
    diarioMax: 1200, registroLinajeMax: 80,
    /** Criaturas que recuerda la genealogía de la partida (las que siguen en un tanque no se olvidan nunca). */
    genealogiaMax: 4000,
    // ------------------------------------------------------------ hora del día (provisional; el documento no la fija)
    /** Hora del día a la que empieza una partida (ms desde medianoche): las 8:00 del día 1. */
    horaInicial: 8 * HORA,
    /** Horas a las que amanece y anochece en el reloj del juego (solo luz: no cambia la simulación). */
    dia: { amanece: 6, anochece: 20.5 },
    // ------------------------------------------------------------ progresión mínima (DUDAS A.4 y sección F; desactivable)
    /**
     * PROVISIONAL, pendiente del dueño. Con `activa`, la partida empieza con `primerTanque` y los demás se abren al
     * cumplir una regla sencilla y sin castigos: cada `nacimientosPorTanque` nacimientos (eclosiones de toda la partida)
     * se gana una llave; cada llave abre el tanque que se quiera. Nada se pierde nunca. Con `activa: false`, cualquier
     * tanque se abre sin más (lo de antes). `activa` es el valor con el que nace una partida (`nuevaPartida`); cada
     * partida guarda el suyo (`p.progresion.activa`, que se cambia con `ponerProgresion`) y `abrirTanque` lo impone.
     */
    progresion: { activa: false, primerTanque: "1", nacimientosPorTanque: 100, llavesIniciales: 0 },
};

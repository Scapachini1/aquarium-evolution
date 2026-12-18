// Texto de las pistas de los legendarios, en lenguaje de jugador: una por condición de cada receta, en el mismo orden
// que `RECETAS[id].condiciones` del motor. Salen de la tabla «Rasgos legendarios» del documento (la misma que
// lab/js/catalogo_legendarios.js), sin los números de gen. Si cambia la tabla, se cambia aquí.
import { RECETA } from "./motor.js";
export const PISTAS = {
    carcinizacion: { ejemplo: "forma de cangrejo, al menos 5 veces", pistas: ["grupo AR (artrópodos)", "alargamiento ≤ 0,4", "sustrato = sobre el fondo", "cola = abanico de urópodos o sin cola"], nota: "En el tanque Carcinización basta alargamiento ≤ 0,7." },
    organo_electrico: { ejemplo: "evolucionó al menos 6 veces", pistas: ["electricidad = electrorrecepción", "ritmo = nocturno", "tanque de turbidez alta"] },
    ojo_de_camara: { ejemplo: "pulpo, vertebrados, cubomedusa", pistas: ["grupo MO o CN (moluscos o cnidarios)", "tipo de ojo = estenopeico", "alimentación = cazador activo", "ritmo = diurno", "3 generaciones seguidas cumpliéndolo"] },
    torpedo: { ejemplo: "tiburón, ictiosaurio, delfín, atún", pistas: ["cola = lunada", "alargamiento y compresión entre 0,4 y 0,6", "velocidad ≥ 0,8", "sustrato = nadador libre"] },
    anguiliforme: { ejemplo: "anguila, serpiente marina, mixino", pistas: ["alargamiento ≥ 0,85", "pélvicas = ausentes", "dorsal = continua"] },
    filtrador_colosal: { ejemplo: "tiburón ballena, manta, ballena", pistas: ["boca = filtro de barbas, o dientes = barbas de ballena", "tamaño ≥ 5 m", "velocidad ≤ 0,3"] },
    ultranegro: { ejemplo: "al menos 7 veces en peces abisales", pistas: ["pigmentación = melánico", "tanque con luz nula", "alimentación = acecho o cazador activo"] },
    faro_rojo: { ejemplo: "Malacosteus", pistas: ["bioluminiscencia distinta de ninguna", "tanque con luz nula", "sentidos = visión UV"] },
    anticongelante: { ejemplo: "peces antárticos y bacalao ártico, por separado", pistas: ["tanque a 2 °C o menos", "longevidad ≥ 0,6", "acabado = translúcido"] },
    sangre_caliente: { ejemplo: "atún, marrajo, opah", pistas: ["tipo de nado = atún", "tanque a 15 °C o menos", "tamaño ≥ 1 m"] },
    propulsion_a_chorro: { ejemplo: "calamar, salpa, medusa, vieira", pistas: ["grupo MO, CN o TU (moluscos, cnidarios o tunicados)", "cola = sin cola"] },
    planeo: { ejemplo: "pez volador, calamar volador", pistas: ["pectorales = alas de vuelo o abanico", "velocidad ≥ 0,7", "tanque de luz alta y 10 m de profundidad o menos"] },
    senuelo: { ejemplo: "rape, tortuga caimán", pistas: ["alimentación = acecho", "tamaño de cabeza ≥ 0,7", "dorsal = filamento"] },
    mandibula_alien: { ejemplo: "morena", pistas: ["alargamiento ≥ 0,8", "alimentación = acecho o cazador activo", "dientes = colmillos"] },
    placenta: { ejemplo: "tiburón martillo, guppy", pistas: ["reproducción = crías vivas", "cuidado parental distinto de ninguno", "tamaño de puesta ≤ 0,3"] },
    ecolocalizacion: { ejemplo: "delfines", pistas: ["grupo VT (vertebrados tetrápodos)", "ritmo = nocturno", "tanque de turbidez alta"] },
    animal_solar: { ejemplo: "Elysia", pistas: ["plano nudibranquio", "alimentación = raspador de algas", "tanque de luz alta"] },
    urticante_robado: { ejemplo: "nudibranquio eolídeo", pistas: ["plano nudibranquio", "en el mismo tanque vive una criatura del grupo CN (cnidarios)"] },
    inmortal: { ejemplo: "Turritopsis", pistas: ["plano medusa", "fisiología especial = regeneración", "tamaño ≤ 1 cm"] },
    superorganismo: { ejemplo: "sifonóforo, camarón eusocial", pistas: ["grupo CN, TU o AR (cnidarios, tunicados o artrópodos)", "sociabilidad = colonia", "tamaño de puesta ≥ 0,7"] },
    troglobio: { ejemplo: "tetra ciego", pistas: ["tanque con luz nula", "pigmentación = leucístico o albino", "3 generaciones seguidas en ese tanque"] },
    salto_a_tierra: { ejemplo: "Tiktaalik", pistas: ["pectorales = lobuladas", "respiración incluye pulmones", "fisiología especial = estivación", "tanque de 1 m de profundidad o menos"] },
    mantis_prisma: { ejemplo: "galera mantis", pistas: ["plano estomatópodo", "tipo de ojo = compuesto", "ataque = golpe de mantis"] },
    leviatan: { ejemplo: "solo fantasía", pistas: ["tipo de nado = atún", "alimentación = filtrador", "tamaño ≥ 10 m", "bioluminiscencia distinta de ninguna"] },
    hidra_quimerica: { ejemplo: "solo fantasía", pistas: ["3 o más planos corporales distintos entre sus 12 abuelos y bisabuelos", "fisiología especial = regeneración"] },
};
/**
 * Pistas de un legendario (una por condición de su receta, en su orden). Vacío si no existe. Si el motor llega a
 * traer el texto junto a la receta (`receta.pistas`), manda el del motor: así la tabla vive en un solo sitio.
 */
export const pistasDe = (id) => RECETA[id]?.pistas ?? PISTAS[id]?.pistas ?? [];
/** Receta para enseñar: nombre, ejemplo del mundo real, pistas en texto y si es solo de fantasía. */
export function recetaLegible(id) {
    const r = RECETA[id], t = PISTAS[id];
    if (!r)
        return null;
    const delMotor = r;
    return { id, nombre: r.nombre, ejemplo: delMotor.ejemplo ?? t?.ejemplo ?? "", pistas: delMotor.pistas ?? t?.pistas ?? r.condiciones.map(() => ""), ...(t?.nota ? { nota: t.nota } : {}), fantasia: !!r.fantasia };
}

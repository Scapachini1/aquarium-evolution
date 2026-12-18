// Nombres de las criaturas nuevas: uno común descriptivo («Neón velo dorado») y uno pseudolatino derivado de los
// padres («Paracheirodon velifera»). Documento: «Especies nuevas y nombres». Los dos se pueden cambiar después.
import { GENES, RASGOS_CLAVE, norm } from "./motor.js";
/** Nombre de color de un tono (grados), con su saturación y luminosidad. */
export function nombreColor(tono, saturacion = 1, luz = 0.5) {
    if (luz < 0.12)
        return "negro";
    if (saturacion < 0.12)
        return luz > 0.8 ? "blanco" : luz > 0.45 ? "plateado" : "gris";
    const h = ((tono % 360) + 360) % 360;
    if (h < 15 || h >= 340)
        return "rojo";
    if (h < 40)
        return "naranja";
    if (h < 65)
        return "dorado";
    if (h < 95)
        return "lima";
    if (h < 160)
        return "verde";
    if (h < 200)
        return "turquesa";
    if (h < 250)
        return "azul";
    if (h < 290)
        return "violeta";
    return "rosa";
}
const LATIN = {
    velo: "velifera", lira: "lyrata", delta: "deltoides", abanico: "flabellata", espada: "xiphophora", "doble espada": "bixiphia", "media luna": "lunata",
    horquillada: "furcata", redonda: "rotunda", truncada: "truncata", doble: "duplicata", corona: "coronata", lunada: "lunaris", bandera: "vexillata",
    mariposa: "papilionacea", plakat: "brevicauda", pala: "spatulata", "sin cola": "ecaudata", lanceolada: "lanceolata", filamentosa: "filifera",
    rojo: "rubra", naranja: "aurantiaca", dorado: "aurata", lima: "citrina", verde: "viridis", turquesa: "turcosa", azul: "caerulea", violeta: "violacea",
    rosa: "rosea", plateado: "argentea", gris: "grisea", negro: "nigra", blanco: "alba",
    gigante: "gigantea", enano: "nana", alargado: "elongata", corto: "brevis", alto: "alta", bajo: "depressa",
    albino: "albina", leucistico: "leucistica", melanico: "melanica", xantico: "xanthica", eritristico: "erythrina", axantico: "axanthica",
    "metalico oro": "chrysea", "metalico plata": "argyrea", "metalico cobre": "cuprea", nacarado: "margaritacea", neon: "fulgens", pastel: "pallida",
    fluorescente: "fluorescens", translucido: "hyalina", "negro profundo": "atra", liso: "immaculata", "rayas horizontales": "lineata",
    "rayas verticales": "fasciata", puntos: "punctata", manchas: "maculata", marmolado: "marmorata", reticulado: "reticulata", "franja lateral": "taeniata",
    kohaku: "kohaku", vela: "velaris", cresta: "cristata", cuerno: "cornuta", joroba: "gibbosa", continua: "continua", espinosa: "spinosa",
    ombre: "umbrata", "silla de montar": "ephippiata", disruptivo: "disrupta", ribete: "marginata", bicolor: "bicolor", atigrado: "tigrina",
    contrasombreado: "obscura", "banda unica": "unifasciata", chevrones: "angulata", ocelos: "ocellata", caminar: "ambulans", saltar: "saltatrix",
    excavar: "fossor", enterrarse: "arenicola", ventosa: "adhaerens", espinas: "spinosa", armadura: "loricata", veneno: "venenosa", camuflaje: "cryptica",
    transparencia: "vitrea", mimetismo: "mimetica", electrorrecepcion: "electrica", "vision uv": "ultraviolacea", "vision polarizada": "polaris",
    magnetorrecepcion: "magnetica", tinta: "atramentaria", inflarse: "inflata", moco: "mucosa",
};
/** Epíteto pseudolatino de un descriptor: el de la tabla o, si no está, su primera palabra latinizada. */
export function latinizar(desc) {
    const k = norm(desc).replace(/^(de|con|sin) /, "");
    if (LATIN[k])
        return LATIN[k];
    const primero = k.split(" y ")[0];
    if (LATIN[primero])
        return LATIN[primero];
    const base = (primero.split(" ").find((x) => x.length > 2 && !["ojo", "dorsal", "cola"].includes(x)) ?? primero).replace(/[^a-z]+/g, "");
    if (!base)
        return "nova";
    return (/[aeiou]$/.test(base) ? base.slice(0, -1) : base) + "ata";
}
/** Nombre de la tabla (con sus tildes) de un valor de rasgo clave, que llega sin tildes y con «+» entre codominantes. */
export function bonito(n, v) {
    const lista = GENES[n]?.alelos;
    const partes = String(v).split("+").map((x) => lista?.find((a) => norm(a.nombre) === x)?.nombre ?? x);
    const sinNulos = partes.filter((x) => !/^(ningun[oa]|normal(es)?|liso)$/.test(norm(x)));
    return (sinNulos.length ? sinNulos : partes).join(" y ");
}
const ROMANOS = ["", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX", " X"];
/** Añade II, III… si el nombre ya está cogido. */
export function unico(nombre, usados) {
    for (let i = 0; i < 400; i++) {
        const n = nombre + (ROMANOS[i] ?? ` ${i + 1}`);
        if (!usados.has(n))
            return n;
    }
    return nombre;
}
const mayus = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
/** Nombre para enseñar de cada familia de forma (rasgo clave 1) cuando no coincide con su id. */
const FAMILIA = {
    tiburon: "tiburón", pez_fondo: "pez de fondo", singnatido: "singnátido", pez_arcaico: "pez arcaico", reptil_marino: "reptil marino", mamifero: "mamífero",
    pinnipedo: "pinnípedo", cetaceo: "cetáceo", crustaceo_menor: "crustáceo menor", artropodo_fosil: "artrópodo fósil", artropodo_planta: "artrópodo",
    cefalopodo: "cefalópodo", cefalopodo_fosil: "cefalópodo fósil", molusco_concha: "molusco con concha", pepino: "pepino de mar", anemona: "anémona",
    ctenoforo: "ctenóforo", micro: "microorganismo", fantasia: "criatura de fantasía",
};
/** Familia de forma (o plano) dicha con palabras. */
export const nombreFamilia = (v) => FAMILIA[String(v)] ?? String(v).replace(/^\?:/, "").replace(/_/g, " ");
/** Variante de cuerpo dicha con palabras: «cuerpo_gamba_boxeadora» → «gamba boxeadora». */
export const nombreCuerpo = (v) => String(v ?? "").replace(/^cuerpo_/, "").replace(/_+/g, " ").trim();
/** Descriptor corto de un rasgo clave distinto. */
export function descriptor(n, d) {
    const v = d.rasgos[n], r = d.ref.rasgos[n];
    const t = bonito(n, v), nada = /^(ningun[oa]|normal(es)?)$/.test(norm(t));
    switch (n) {
        case 1: return nombreFamilia(v);
        case 116: return v == null ? "de cuerpo de pez" : `de cuerpo ${nombreCuerpo(v)}`;
        case 2: return v > r ? "gigante" : "enano";
        case 4: return v > r ? "alargado" : "corto";
        case 5: return v > r ? "alto" : "bajo";
        case 16: return `de ojo ${t}`;
        case 20: return t;
        case 22: return `de dorsal ${t}`;
        case 36: return nada ? "sin adorno" : `con ${t}`;
        case 41: return d.color;
        case 47: return t;
        default: return nada ? `sin ${(RASGOS_CLAVE[n] ?? "rasgo").replace(/ extra$/, "")}` : `con ${t}`;
    }
}
// orden en que los descriptores entran en el nombre: cola, color, patrón, plano, tamaño y el resto
const ORDEN = [20, 41, 47, 1, 116, 2, 22, 36, 16, 4, 5, 57, 58, 59, 60, 61, 62, 63];
const enOrden = (ns) => [...ns].sort((a, b) => ORDEN.indexOf(a) - ORDEN.indexOf(b));
/** Nombres de una variante: los de su especie más lo que la distingue («Guppy delta», «Poecilia reticulata var. deltoides»). */
export function nombrarVariante(d) {
    const ds = [...enOrden(d.diferencias).map((n) => descriptor(n, d)), ...d.fino];
    const nota = ds.join(", ");
    return { nombre: `${d.ref.nombre} ${ds.join(" ")}`.trim(), cientifico: `${d.ref.cientifico} var. ${latinizar(ds[0] ?? "nova")}`, nota };
}
/**
 * Nombres de una especie nueva o en prueba: el sustantivo de la especie de referencia y hasta `maximo` descriptores;
 * género de la de referencia y epíteto del primer descriptor (o del epíteto de la otra especie progenitora).
 */
export function nombrarEspecie(d, maximo) {
    const todos = enOrden(d.diferencias).map((n) => descriptor(n, d));
    const ds = todos.slice(0, Math.max(1, maximo));
    const palabras = d.ref.nombre.split(/\s+/);
    // «Pez víbora» → «Pez víbora verde», no «Pez verde»
    const sustantivo = /^(pez|gran|falso|falsa)$/i.test(palabras[0] ?? "") && palabras[1] ? palabras.slice(0, 2).join(" ") : palabras[0] ?? d.ref.nombre;
    const genero = (d.ref.cientifico.split(/\s+/)[0] ?? "Aquaria").replace(/[^\p{L}]/gu, "") || "Aquaria";
    const corto = ds.find((x) => !/^(de|con|sin) /.test(x));
    let epiteto = corto ? latinizar(corto) : "";
    if (!epiteto) {
        const otro = (d.otraCientifico ?? "").split(/\s+/)[1]?.replace(/[^\p{L}]/gu, "").toLowerCase();
        epiteto = otro && otro !== "sp" ? otro.replace(/(us|a|um|is|i|ii|ae|e)$/, "") + "oides" : latinizar(ds[0].replace(/^(de|con|sin) /, ""));
    }
    return { nombre: mayus(`${sustantivo} ${ds.join(" ")}`.trim()), cientifico: `${mayus(genero)} ${epiteto}`, nota: todos.join(", ") };
}

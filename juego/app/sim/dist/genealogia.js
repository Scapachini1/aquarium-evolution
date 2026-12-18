// Genealogía de la partida: quién ha vivido en algún tanque, con sus padres, para el árbol de la ficha (antepasados,
// hermanos y descendientes) en cualquier cliente: la app, el widget o el teléfono. La lleva el núcleo, dentro de la
// partida (`p.genealogia`), y se guarda con ella. Las crías de una puesta sin decidir no entran hasta que se quedan.
import { AJUSTES } from "./ajustes.js";
import { numeroDe } from "./estado.js";
const nombreEntrada = (p, e) => p.catalogo.entradas[e]?.nombre ?? "";
/** Olvida a los más antiguos que ya no están cuando la genealogía pasa de `genealogiaMax` (los ids son correlativos). */
function recortar(p) {
    const G = p.genealogia, ids = Object.keys(G), max = AJUSTES.genealogiaMax;
    if (ids.length <= max + 50)
        return;
    const idos = ids.filter((id) => G[id].f != null).sort((a, b) => numeroDe(a) - numeroDe(b));
    for (const id of idos.slice(0, ids.length - max))
        delete G[id];
}
/** Apunta (o pone al día) a una criatura que vive en un tanque, y a los padres y abuelos que traiga en su árbol. */
export function apuntarPariente(p, i) {
    const G = (p.genealogia ||= {});
    const antepasado = (n) => {
        if (!n || G[n.id])
            return;
        // de un antepasado que no se llegó a apuntar en vida solo queda esto: sin fechas, y `f: -1` (ya no está)
        G[n.id] = { n: n.nombre, e: n.entrada, s: n.sexo, p: (n.padres ?? []).map((x) => x?.id ?? null), t: null, q: null, f: -1 };
        for (const a of n.padres ?? [])
            antepasado(a);
    };
    let g = G[i.id];
    if (!g || g.f != null) {
        g = G[i.id] = { n: nombreEntrada(p, i.entrada), e: i.entrada, s: i.genoma.sexo, p: [...i.padres], t: i.nace, q: i.tanque };
        for (const a of i.arbol ?? [])
            antepasado(a);
        recortar(p);
    }
    else {
        g.q = i.tanque;
        g.s = i.genoma.sexo;
        if (g.e !== i.entrada) {
            g.e = i.entrada;
            g.n = nombreEntrada(p, i.entrada);
        }
    }
    if (i.nombre)
        g.x = i.nombre;
    else
        delete g.x;
    return g;
}
/** La criatura deja los tanques (océano): queda en la genealogía con el momento en que se fue. */
export function darDeBaja(p, id) {
    const g = p.genealogia?.[id];
    if (g && g.f == null)
        g.f = p.reloj.t;
}
/**
 * Repasa la genealogía entera: apunta a quien vive en algún tanque y aún no está, y da de baja a quien ya no vive.
 * El núcleo la mantiene solo; esto sirve para las partidas anteriores a que la llevara (migración) y como red.
 */
export function censar(p) {
    const G = (p.genealogia ||= {});
    for (const i of Object.values(p.individuos))
        if (i.puesta == null)
            apuntarPariente(p, i);
    for (const [id, g] of Object.entries(G))
        if (g.f == null && (!p.individuos[id] || p.individuos[id].puesta != null))
            g.f = p.reloj.t;
}
/** Hijos conocidos de una criatura (ids), por orden de nacimiento. */
export function hijosDe(p, id) {
    const out = [];
    for (const [k, g] of Object.entries(p.genealogia ?? {}))
        if (g.p.includes(id))
            out.push(k);
    return out.sort((a, b) => numeroDe(a) - numeroDe(b));
}
/** La familia de una criatura, viva o no, con lo que guarda la genealogía. Ids; los datos de cada uno, en `p.genealogia`. */
export function familiaDe(p, id, niveles = 6) {
    const G = p.genealogia ?? {};
    const antepasados = [], vistos = new Set([id]);
    let nivel = (G[id]?.p ?? p.individuos[id]?.padres ?? []).filter((x) => !!x);
    for (let k = 0; k < niveles && nivel.length; k++) {
        nivel = [...new Set(nivel)].filter((x) => !vistos.has(x));
        for (const x of nivel)
            vistos.add(x);
        if (!nivel.length)
            break;
        antepasados.push(nivel);
        nivel = nivel.flatMap((x) => (G[x]?.p ?? []).filter((y) => !!y));
    }
    const hijos = new Map();
    for (const [k, g] of Object.entries(G))
        for (const pid of g.p)
            if (pid) {
                const l = hijos.get(pid);
                if (l)
                    l.push(k);
                else
                    hijos.set(pid, [k]);
            }
    const orden = (l) => l.sort((a, b) => numeroDe(a) - numeroDe(b));
    const padres = antepasados[0] ?? [];
    const hermanos = orden([...new Set(padres.flatMap((x) => hijos.get(x) ?? []))].filter((x) => x !== id));
    const descendientes = [], ya = new Set([id]);
    let gen = [id];
    for (let k = 0; k < niveles && gen.length; k++) {
        gen = orden([...new Set(gen.flatMap((x) => hijos.get(x) ?? []))].filter((x) => !ya.has(x)));
        for (const x of gen)
            ya.add(x);
        if (gen.length)
            descendientes.push(gen);
    }
    return { antepasados, hermanos, descendientes };
}

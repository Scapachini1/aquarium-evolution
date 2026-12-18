// Prueba de igualdad del porte de la forma heredable (lab/js/planos.js) contra kit/montar_plano.py.
//
//   node lab/planos_prueba.mjs [--out DIR_SALIDA] [--kit DIR_KIT] [--tol 1e-6] [--detalle]
//
// 1. Casos: ejecuta kit/planos/pruebas/caso_NN.json y compara el montaje que genera `montar(genotipo, pose)` con
//    `esperado`, pieza a pieza y en el mismo orden (id, capa, rol, voltear, color, color_zona iguales; posición, ángulo,
//    escala y oscurecer dentro de la tolerancia; el mismo `suelo`).
// 2. Ida y vuelta: para cada individuo de cada una de las 38 familias y cada una de sus poses, el genotipo de la
//    especie debe volver a dar su montaje (`montar_plano.py --verificar` da 494 de 494).
// Lee lo mismo que el Laboratorio: DIR_SALIDA/catalogo.json y DIR_SALIDA/planos/ (los escribe `kit/catalogo.py`).
// Por defecto DIR_SALIDA = ../out y DIR_KIT = ../kit respecto a lab/. Sale con código 1 si algo no coincide.
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Kit, montar, norma, wrap } from "./js/planos.js";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg("out", path.join(AQUI, "..", "out")));
const KITD = path.resolve(arg("kit", path.join(AQUI, "..", "kit")));
const TOL = +arg("tol", 1e-6);
const DETALLE = process.argv.includes("--detalle");
const json = async (f) => JSON.parse(await readFile(f, "utf8"));

const cat = await json(path.join(OUT, "catalogo.json"));
const K = new Kit({ piezas: cat.piezas, montajes: cat.montajes, especies: cat.especies, leer: (n) => json(path.join(OUT, "planos", n)) });
await K.base();

const cerca = (a, b) => Math.abs(a - b) <= TOL;
/** Diferencias entre dos piezas normalizadas ([] si son iguales). */
function difPieza(a, b) {
  const d = [];
  for (const k of ["id", "capa", "rol", "voltear", "color", "color_zona"]) if (a[k] !== b[k]) d.push(`${k}: ${a[k]} ≠ ${b[k]}`);
  for (const k of ["x", "z", "sx", "sz", "oscurecer"]) if (!cerca(a[k], b[k])) d.push(`${k}: ${a[k]} ≠ ${b[k]}`);
  if (!cerca(wrap(a.ang - b.ang), 0)) d.push(`ang: ${a.ang} ≠ ${b.ang}`);
  return d;
}
function comparar(mias, suyas, ordenar) {
  let A = norma(mias), B = norma(suyas);
  if (ordenar) {
    const clave = (p) => [p.id, p.x, p.z, p.ang, p.sx, p.sz, p.capa, p.voltear, p.rol, p.color, p.color_zona, p.oscurecer];
    const cmp = (p, q) => { const a = clave(p), b = clave(q); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; };
    A = A.sort(cmp); B = B.sort(cmp);
  }
  const dif = [];
  if (A.length !== B.length) dif.push(`nº de piezas: ${A.length} ≠ ${B.length}`);
  for (let i = 0; i < Math.min(A.length, B.length); i++) { const d = difPieza(A[i], B[i]); if (d.length) dif.push(`pieza ${i} (${B[i].id}): ${d.join("; ")}`); }
  return dif;
}

// ---------------------------------------------------------------- 1. casos
let fallos = 0;
const dirCasos = path.join(KITD, "planos", "pruebas");
const casos = (await readdir(dirCasos)).filter((f) => /^caso_\d+\.json$/.test(f)).sort();
let okCasos = 0, piezasCasos = 0;
console.log(`Casos de prueba (${dirCasos}), tolerancia ${TOL}`);
for (const f of casos) {
  const c = await json(path.join(dirCasos, f));
  const g = c.genotipo;
  let dif;
  try {
    await K.preparar(g.plano, ...(g.injertos || []).map((i) => i.de));
    const m = montar(K, g, c.pose || null, f.replace(".json", ""));
    dif = comparar(m.piezas, c.esperado.piezas, false);
    piezasCasos += c.esperado.piezas.length;
    if ("suelo" in c.esperado || "suelo" in m) if (!cerca(m.suelo ?? NaN, c.esperado.suelo ?? NaN)) dif.push(`suelo: ${m.suelo} ≠ ${c.esperado.suelo}`);
    for (const k of ["plano", "pose"]) if (m[k] !== c.esperado[k]) dif.push(`${k}: ${m[k]} ≠ ${c.esperado[k]}`);
  } catch (e) { dif = ["ERROR: " + (DETALLE ? e.stack : e.message)]; }
  if (!dif.length) okCasos++; else fallos++;
  console.log(`  ${dif.length ? "✗" : "✓"} caso ${String(c.caso).padStart(2)} · ${c.nombre} (${c.esperado.piezas.length} piezas)`);
  for (const d of dif.slice(0, DETALLE ? 99 : 4)) console.log("      " + d);
}
console.log(`Casos: ${okCasos} de ${casos.length} iguales (${piezasCasos} piezas comparadas)\n`);

// ---------------------------------------------------------------- 2. ida y vuelta
console.log("Ida y vuelta (el genotipo de cada especie real debe reproducir su montaje, en todas sus poses)");
let tot = 0, iguales = 0, piezas = 0;
for (const fam of Object.keys(K.indice.familias)) {
  const P = await K.cargar(fam);
  let n = 0;
  const mal = [];
  for (const [mid, ind] of Object.entries(P.individuos)) for (const [pose, k] of Object.entries(ind.poses)) {
    n++;
    let dif;
    try {
      dif = comparar(montar(K, K.genotipo("m:" + mid), pose).piezas, cat.montajes[k].piezas, true);
      piezas += cat.montajes[k].piezas.length;
    } catch (e) { dif = ["ERROR: " + (DETALLE ? e.stack : e.message)]; }
    if (dif.length) mal.push([k, dif]);
  }
  tot += n; iguales += n - mal.length;
  console.log(`  ${fam.padEnd(18)} ${String(n - mal.length).padStart(3)} de ${String(n).padStart(3)}` + (mal.length ? "  DISTINTOS: " + mal.map((x) => x[0]).join(", ") : ""));
  for (const [k, dif] of mal.slice(0, DETALLE ? 99 : 3)) for (const d of dif.slice(0, DETALLE ? 99 : 3)) console.log(`      ${k}: ${d}`);
}
fallos += tot - iguales;
console.log(`TOTAL ${iguales} de ${tot} montajes iguales (${piezas} piezas comparadas)`);
console.log(fallos ? `\nFALLA: ${fallos} diferencias` : "\nTodo igual.");
process.exit(fallos ? 1 : 0);

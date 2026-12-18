#!/usr/bin/env node
// Escribe kit/refs/nado_especies.json con las reglas de lab/js/nado.js (la misma tabla que usa el Laboratorio):
// para cada montaje y para el plano pez, el modo de onda por pose; recuentos; y la auditoría de lo que se movía
// mal antes del modo lateral. Uso:  node lab/nado_auditar.mjs [--kit RUTA/kit] [--salida RUTA.json]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as N from "./js/nado.js";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const KIT = path.resolve(arg("--kit", path.join(aqui, "..", "kit")));
const SALIDA = path.resolve(arg("--salida", path.join(KIT, "refs", "nado_especies.json")));
const lee = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const cuenta = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const orden = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));

// ------------------------------------------------------------------ montajes: modo por pose
const M = {};
for (const f of fs.readdirSync(path.join(KIT, "montajes")).filter((x) => x.endsWith(".json")).sort()) {
  const d = lee(path.join(KIT, "montajes", f));
  if (d && Array.isArray(d.piezas)) M[f.slice(0, -5)] = { id: f.slice(0, -5), plano: d.plano || null, pose: d.pose || null };
}
// lo que se dibujaba antes de dar dibujo a cada modo: siempre la onda en el plano de la pantalla («eje»: batía de
// arriba abajo lo que bate de lado a lado; «generica»: onda suave en un modo que no es una onda del cuerpo)
const ONDAS = new Set(["lateral", "vertical"]);
const mal = (n) => (n.pantalla === "fondo" ? "eje" : ONDAS.has(n.modo) ? null : "generica");
const montajes = {};
for (const id of Object.keys(M).sort()) {
  const m = M[id], b = N.baseId(id), n = N.nadoMontaje(m);
  const e = (montajes[b] ||= { plano: m.plano, modo: n.modo, ...(n.tipo ? { tipo: n.tipo } : {}), poses: {} });
  e.poses[n.pose] = { montaje: id, vista: n.vista, pantalla: n.pantalla, dibujo: N.dibujoDe(n), regla: n.regla, ...(mal(n) ? { antes_mal: mal(n) } : {}) };
}

// ------------------------------------------------------------------ especies
const especies = [];
for (const f of fs.readdirSync(path.join(KIT, "especies")).filter((x) => x.endsWith(".json")).sort()) {
  const d = lee(path.join(KIT, "especies", f));
  for (const e of Array.isArray(d) ? d : [d]) if (e && e.id) especies.push({ ...e, _archivo: f });
}
const peces = {}, porEspecie = {};
const aud = { eje: [], generica: [], bien: [], sin_montaje: [] };
const rec = { modo: {}, pantalla_nado: {}, tipo_lateral: {}, antes: {}, dibujo_al_nadar: {}, con_movimiento_propio: {} };
for (const e of especies) {
  let modo, tipo = null, pantalla, estado, poses = null, dibujo = "fondo", dibs = null;
  if (e.cuerpo && !(e.montaje && M[e.montaje])) {
    const n = N.nadoPez(e);
    modo = n.modo; tipo = n.tipo; pantalla = N.pantallaDe(modo, "perfil", "nado");
    peces[e.id] = { cuerpo: e.cuerpo, cola: e.cola || null, tipo, gen64: n.gen64, regla: n.regla };
    estado = pantalla === "fondo" ? "eje" : null;
  } else if (e.montaje && M[e.montaje]) {
    const ps = e.poses && Object.keys(e.poses).length ? e.poses : { [M[e.montaje].pose || "nado"]: e.montaje };
    poses = {};
    dibs = {};
    for (const [p, mid] of Object.entries(ps)) if (M[mid]) { const n = N.nadoMontaje(M[mid]); poses[p] = n.pantalla; dibs[p] = N.dibujoDe(n); modo = n.modo; tipo = n.tipo; }
    // pose con la que se desplaza (kit/POSES.md): nado, planta, reposo, posado
    const pn = ["nado", "planta", "reposo", "posado", "superficie", "frente"].find((p) => p in poses);
    pantalla = poses[pn]; dibujo = dibs[pn];
    estado = Object.values(poses).includes("fondo") ? "eje" : ONDAS.has(modo) ? null : "generica";
  } else { aud.sin_montaje.push(e.id); continue; }
  porEspecie[e.id] = { modo, ...(tipo ? { tipo } : {}), ...(poses ? { poses } : { poses: { nado: pantalla } }), ...(dibs ? { dibujo: dibs } : {}) };
  cuenta(rec.dibujo_al_nadar, dibujo);
  if (dibs && Object.values(dibs).includes("mov")) cuenta(rec.con_movimiento_propio, modo);
  cuenta(rec.modo, modo); cuenta(rec.pantalla_nado, pantalla); if (modo === "lateral") cuenta(rec.tipo_lateral, tipo);
  cuenta(rec.antes, estado || "bien");
  aud[estado || "bien"].push(e.id);
}
const recM = { modo: {}, pantalla: {}, dibujo: {}, movimiento_propio: {}, antes_mal: {} };
for (const b of Object.values(montajes)) for (const p of Object.values(b.poses)) {
  cuenta(recM.modo, b.modo); cuenta(recM.pantalla, p.pantalla); cuenta(recM.antes_mal, p.antes_mal || "bien");
  cuenta(recM.dibujo, p.dibujo); if (p.dibujo === "mov") cuenta(recM.movimiento_propio, b.modo);
}
const cuerpos = {};
for (const p of Object.values(peces)) cuerpos[p.cuerpo.split("__")[0]] = p.tipo;

const out = {
  _doc: "Modo de onda de nado por criatura y pose. Lo escribe lab/nado_auditar.mjs con las reglas de lab/js/nado.js (diseño: kit/NADO.md); no editar a mano: las excepciones van en EXCEPCIONES y VISTAS de nado.js.",
  claves: {
    modo: Object.fromEntries(Object.entries(N.MODOS).map(([k, v]) => [k, v.nombre + (v.hecho ? "" : " (sin dibujo propio todavía: onda suave en el plano, como antes)")])),
    pantalla: {
      fondo: "la onda va hacia la cámara y hacia el fondo: acortamiento, luz que barre el flanco y un resto de vertical (variante LAT)",
      plano: "la onda se ve como desplazamiento en el plano de la pantalla (el sombreador de siempre)",
    },
    dibujo: {
      fondo: "onda del cuerpo hacia la cámara (variante LAT)",
      plano: "onda del cuerpo en el plano de la pantalla",
      mov: "movimiento propio: cuerpo rígido y piezas que giran en su anclaje, ala de cuerpo, pulso de chorro o vaivén (variante MOV; tablas MOV de nado.js)",
      suave: "la onda suave de cuerpo entero de siempre: quieta en reposo o posada, o de frente en un modo con eje de avance",
    },
    vista: { perfil: "de lado", cenital: "desde arriba, o dibujada serpenteando en el plano", frontal: "de frente" },
    antes_mal: {
      eje: "antes del modo lateral ondulaba de arriba abajo cuando bate de lado a lado (o al revés)",
      generica: "su modo no es una onda del cuerpo y se dibujaba con la onda suave de cuerpo entero (ahora: ver `dibujo`)",
    },
    regla: "plano = por el plano corporal; excepción = corregida a mano por id; + vista = la vista no es la de su pose",
  },
  tipos_lateral: Object.fromEntries(N.TIPOS_ORDEN.map((t) => [t, N.TIPOS[t]])),
  gen64: N.GEN64,
  recuento: {
    especies: { total: especies.length, clasificadas: Object.keys(porEspecie).length, modo: orden(rec.modo), pantalla_al_nadar: orden(rec.pantalla_nado),
      tipo_lateral: orden(rec.tipo_lateral), dibujo_al_nadar: orden(rec.dibujo_al_nadar), con_movimiento_propio: orden(rec.con_movimiento_propio), antes: orden(rec.antes) },
    montajes: { total: Object.keys(M).length, criaturas: Object.keys(montajes).length, modo: orden(recM.modo), pantalla: orden(recM.pantalla), dibujo: orden(recM.dibujo), movimiento_propio: orden(recM.movimiento_propio), antes_mal: orden(recM.antes_mal) },
  },
  plano_pez: {
    _doc: "Fichas con `cuerpo` (buildFish). Siempre de perfil: su onda lateral va al fondo. El tipo sale del cuerpo y de la cola; `nado` en la ficha (alelo del gen 64) mandaría.",
    poses: { nado: "fondo", planta: "plano", frente: "plano (sin regla propia)" },
    cuerpos: Object.fromEntries(Object.entries(cuerpos).sort()),
    especies: peces,
  },
  montajes,
  especies: porEspecie,
  auditoria: {
    _doc: "Especies que se movían mal antes del modo lateral. `eje`: el fallo que señaló Max (cola de arriba abajo en animales que baten de lado a lado), corregido. `generica`: modos que no son una onda del cuerpo y ondulaban enteros; ahora tienen movimiento propio (campo `dibujo`).",
    eje: aud.eje.sort(), generica: aud.generica.sort(), sin_montaje: aud.sin_montaje.sort(),
  },
};
fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
fs.writeFileSync(SALIDA, JSON.stringify(out, null, 1) + "\n");
console.log(SALIDA);
console.log(JSON.stringify(out.recuento, null, 1));

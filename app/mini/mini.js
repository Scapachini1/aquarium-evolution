// Acuario mini (móvil): tres tanques para mirar. Usa el dibujo del Laboratorio tal cual (GL + vista Tanque).
// Publicada (app/mini/construir.py) lleva sus propias texturas en out/; en el Mac usa las del proyecto.
const AQUI = new URL(".", import.meta.url);
const TANQUES = [["1", "Tropical"], ["26", "Arrecife profundo"], ["36", "Fiordo"]];
const VELOCIDADES = [[0.25, "¼×"], [0.5, "½×"], [0.75, "¾×"], [1, "1×"], [2, "2×"]];
const $ = (s) => document.querySelector(s);
const estado = (t) => { $("#estado").textContent = t || ""; };

// ------------------------------------------------------------------ paquetes de texturas
async function montarPaquetes() {
  // versión publicada: las texturas de ../out van junto a la página en WebP a media resolución, agrupadas en un
  // archivo por tanque (out/tex_<grupo>.json, {ruta: base64}); out/mini.json dice en qué grupo está cada una.
  // Cada grupo se descarga la primera vez que hace falta una textura suya.
  const RAIZ = new URL("../../", AQUI);
  let donde;
  try { const r = await fetch(new URL("out/mini.json", RAIZ)); if (!r.ok) return; donde = await r.json(); } catch { return; }
  const nativo = window.fetch.bind(window), grupos = {};
  const grupo = (g) => grupos[g] || (grupos[g] = nativo(new URL(`out/tex_${g}.json`, RAIZ)).then((r) => r.json()).then((o) => {
    const m = new Map();
    for (const [k, b64] of Object.entries(o)) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); m.set(k, new Blob([u], { type: "image/webp" })); }
    return m;
  }));
  window.fetch = (url, op) => {
    const u = String(url?.url ?? url), k = u.lastIndexOf("out/");
    if (k < 0 || u.startsWith("blob:") || u.startsWith("data:")) return nativo(url, op);
    const rel = decodeURIComponent(u.slice(k + 4).split("?")[0]);
    if (!rel.endsWith(".png")) return nativo(new URL("out/" + rel, RAIZ));
    const g = donde[rel];
    if (g == null) return Promise.resolve(new Response(null, { status: 404, statusText: "no está en la mini versión" }));
    return grupo(g).then((m) => new Response(m.get(rel), { status: 200, headers: { "Content-Type": "image/webp" } }));
  };
}

// ------------------------------------------------------------------ sonido de agua, distinto en cada tanque
const SONIDO = {
  // corte: filtro del rumor (Hz) · rumor/brillo: niveles · burbuja: segundos entre burbujas [mín, máx] y tono base
  // oleaje: vaivén lento de mar (0 = sin él) · chasquido: crepitar de arrecife por segundo
  "1": { corte: 420, rumor: 0.75, brillo: 0.03, burbuja: [0.25, 1.1], tono: 420, oleaje: 0, chasquido: 0 },     // acuario de casa: filtro y aireador
  "26": { corte: 170, rumor: 1.0, brillo: 0.004, burbuja: [5, 14], tono: 180, oleaje: 0.25, chasquido: 2.2 },    // arrecife profundo: grave, lejano, crepitar
  "36": { corte: 300, rumor: 0.85, brillo: 0.02, burbuja: [2.5, 8], tono: 260, oleaje: 0.6, chasquido: 0 },      // fiordo: mar frío que respira
};
const audio = { ctx: null, maestro: null, activo: false, id: "1", t: null };
function ruido(c, seg, marron) {
  const n = Math.floor(c.sampleRate * seg), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  let u = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (marron) { u = (u + 0.02 * w) / 1.02; d[i] = u * 3.2; } else d[i] = w; }
  const f = Math.floor(c.sampleRate * 0.25);
  for (let i = 0; i < f; i++) { const k = i / f; d[n - f + i] = d[n - f + i] * (1 - k) + d[i] * k; }
  return b;
}
function montarAudio() {
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return false;
  const c = audio.ctx = new C();
  audio.maestro = c.createGain(); audio.maestro.gain.value = 0; audio.maestro.connect(c.destination);
  const fr = c.createBufferSource(); fr.buffer = ruido(c, 6, true); fr.loop = true;
  audio.filtro = c.createBiquadFilter(); audio.filtro.type = "lowpass"; audio.filtro.Q.value = 0.4;
  audio.rumor = c.createGain();
  const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.045; lg.gain.value = 0.22;
  audio.lfoCorte = c.createGain(); lfo.connect(audio.lfoCorte); audio.lfoCorte.connect(audio.filtro.frequency);
  // oleaje: el rumor entero sube y baja muy despacio
  audio.ola = c.createGain(); audio.ola.gain.value = 1;
  const lo = c.createOscillator(); lo.frequency.value = 0.085; audio.olaG = c.createGain(); audio.olaG.gain.value = 0; lo.connect(audio.olaG); audio.olaG.connect(audio.ola.gain);
  fr.connect(audio.filtro); audio.filtro.connect(audio.rumor); audio.rumor.connect(audio.ola); audio.ola.connect(audio.maestro);
  const fb = c.createBufferSource(); fb.buffer = ruido(c, 3, false); fb.loop = true;
  const banda = c.createBiquadFilter(); banda.type = "bandpass"; banda.frequency.value = 1500; banda.Q.value = 1.6;
  audio.brillo = c.createGain(); fb.connect(banda); banda.connect(audio.brillo); audio.brillo.connect(audio.ola);
  fr.start(); fb.start(); lfo.start(); lo.start();
  return true;
}
function ajustarAudio() {
  if (!audio.ctx) return;
  const p = SONIDO[audio.id], t = audio.ctx.currentTime, a = (prm, v) => prm.setTargetAtTime(v, t, 1.2);
  a(audio.filtro.frequency, p.corte); a(audio.lfoCorte.gain, p.corte * 0.25); a(audio.rumor.gain, p.rumor); a(audio.brillo.gain, p.brillo); a(audio.olaG.gain, p.oleaje * 0.5);
  a(audio.maestro.gain, audio.activo ? 0.16 : 0);
}
function pop(f0, dur, fuerza, sube) {
  const c = audio.ctx; if (!c || !audio.activo || c.state !== "running") return;
  const t = c.currentTime + 0.02, o = c.createOscillator(), g = c.createGain();
  o.type = "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * sube, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(fuerza, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let s = g; if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = Math.random() * 1.6 - 0.8; g.connect(pn); s = pn; }
  o.connect(g); s.connect(audio.maestro); o.start(t); o.stop(t + dur + 0.05);
}
function programarSonidos() {
  clearTimeout(audio.t);
  if (!audio.activo) return;
  const p = SONIDO[audio.id];
  pop(p.tono * (0.7 + Math.random()), 0.07 + Math.random() * 0.09, 0.2, 1.8 + Math.random() * 0.9);
  if (p.chasquido) for (let i = 0, n = Math.round(p.chasquido * 2 * Math.random()); i < n; i++) setTimeout(() => pop(2600 + Math.random() * 2400, 0.012, 0.05, 0.6), Math.random() * 1500);
  audio.t = setTimeout(programarSonidos, 1000 * (p.burbuja[0] + Math.random() * (p.burbuja[1] - p.burbuja[0])));
}
function ponSonido(si) {
  if (si && !audio.ctx && !montarAudio()) return false;
  audio.activo = si;
  if (si) audio.ctx.resume?.();
  ajustarAudio(); programarSonidos();
  return si;
}

// ------------------------------------------------------------------ arranque
const guardado = (() => { try { return JSON.parse(localStorage.getItem("acuario-mini") || "{}"); } catch { return {}; } })();
const guardar = () => { try { localStorage.setItem("acuario-mini", JSON.stringify({ tanque: S.id, vel: S.vel })); } catch { /* sin almacenamiento */ } };
const S = { id: TANQUES.some(([t]) => t === guardado.tanque) ? guardado.tanque : "1", vel: VELOCIDADES.some(([v]) => v === guardado.vel) ? guardado.vel : 1, t: 0, toque: 0, deriva: 1 };

async function main() {
  await montarPaquetes();
  estado("Preparando el acuario…");
  const [{ GL }, { Tanque }] = await Promise.all([import(new URL("../../lab/js/gl.js", AQUI)), import(new URL("../../lab/js/tanque.js", AQUI))]);
  const cv = $("#lienzo");
  let gl;
  try { gl = new GL(cv, (m) => console.warn(m)); } catch (e) { estado("Este navegador no puede dibujar el acuario (WebGL2): " + e.message); return; }
  const cat = await (await fetch("../out/catalogo.json")).json();
  const tq = new Tanque({ gl, cat, aviso: (m) => console.warn(m), editados: new Map(), embebido: true });
  const abrir = (id) => { S.id = id; tq.cargar(id); audio.id = id; ajustarAudio(); pintar(); guardar(); despertar(); };
  window.mini = { S, tq, gl, abrir };

  // botones
  const boton = (texto, alPulsar) => { const b = document.createElement("button"); b.textContent = texto; b.addEventListener("click", (e) => { e.stopPropagation(); alPulsar(b); despertar(); }); return b; };
  const bt = TANQUES.map(([id, nombre]) => { const b = boton(nombre, () => abrir(id)); b.dataset.id = id; $("#arriba").append(b); return b; });
  const bv = boton("", () => { const i = VELOCIDADES.findIndex(([v]) => v === S.vel); S.vel = VELOCIDADES[(i + 1) % VELOCIDADES.length][0]; pintar(); guardar(); });
  const bs = boton("Sonido", () => { ponSonido(!audio.activo); pintar(); });
  $("#abajo").append(bv, bs);
  function pintar() {
    for (const b of bt) b.classList.toggle("activa", b.dataset.id === S.id);
    bv.textContent = "Velocidad " + VELOCIDADES.find(([v]) => v === S.vel)[1];
    bs.textContent = audio.activo ? "Sonido: sí" : "Sonido: no"; bs.classList.toggle("activa", audio.activo);
  }
  let dormir = null;
  function despertar() { document.body.classList.remove("reposo"); clearTimeout(dormir); dormir = setTimeout(() => document.body.classList.add("reposo"), 5000); }

  // arrastrar para moverse por el tanque; un toque enseña los botones
  let dedo = null;
  cv.addEventListener("pointerdown", (e) => { dedo = { x: e.clientX }; cv.setPointerCapture?.(e.pointerId); despertar(); });
  cv.addEventListener("pointermove", (e) => { if (!dedo) return; tq.desplazar(-(e.clientX - dedo.x) / Math.max(cv.clientHeight, 1)); dedo.x = e.clientX; S.toque = performance.now(); });
  const soltar = () => { dedo = null; };
  cv.addEventListener("pointerup", soltar); cv.addEventListener("pointercancel", soltar);
  document.addEventListener("visibilitychange", () => { if (audio.ctx) audio.ctx[document.hidden ? "suspend" : "resume"]?.(); });

  abrir(S.id);
  let ultimo = performance.now();
  const L = (() => { const x = -0.3, y = 0.5; return [x, y, Math.sqrt(1 - x * x - y * y)]; })();
  function cuadro(ahora) {
    requestAnimationFrame(cuadro);
    const dt = Math.min(0.1, (ahora - ultimo) / 1000) * S.vel; ultimo = ahora;
    if (document.hidden) return;
    S.t += dt;
    // sin tocar un rato, la cámara pasea sola por el tanque
    if (!dedo && ahora - S.toque > 8000 && tq.ancho > tq.aspect + 0.05) {
      const antes = tq.camObj ?? tq.camX; tq.desplazar(S.deriva * dt * 0.018);
      if (Math.abs((tq.camObj ?? 0) - antes) < 1e-6) S.deriva = -S.deriva;
    }
    for (let q = Math.max(1, Math.ceil(dt / 0.05)), i = 0; i < q; i++) tq.paso(dt / q);
    try {
      gl.t = S.t; gl.resize();
      const g = gl.gl, W = cv.width, H = cv.height;
      g.enable(g.SCISSOR_TEST);
      gl.drawBg([0, 0, W, H], S.t, L, 1, tq.borde);
      tq.setAspect(W / H);
      const pend = tq.dibujar((s, vp, cam, f, clip) => gl.drawScene(s, vp, cam, f, clip), L, [0, 0, W, H], H) + gl.loading + gl.queue.length;
      estado(pend > 0 ? "Llegan los peces…" : "");
    } catch (e) { console.error(e); estado("Error al dibujar: " + e.message); }
  }
  requestAnimationFrame(cuadro);
}
// app web instalable: con el service worker de la raíz, todo queda guardado y funciona sin conexión
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register(new URL("../../sw.js", AQUI)).catch(() => {});
main().catch((e) => { console.error(e); estado("No se pudo abrir el acuario: " + e.message); });

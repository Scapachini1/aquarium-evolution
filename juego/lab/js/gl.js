// Utilidades WebGL2: programas, mallas y caché de texturas (carga perezosa, datos lineales, mipmaps).
import { PIECE_VS, PIECE_FS, PIECE_FS_LUZ, PIECE_FS_FX, BG_VS, BG_FS } from "./shaders.js";

import { conLat, conMov, conBorde } from "./shaders.js";  // batido lateral y modos con movimiento propio (kit/NADO.md): variantes LAT y MOV de los programas de piezas
// pieza sin movimiento propio dentro de una escena MOV: rígida con el cuerpo
const ART0 = { modo: 0, a: [0, 1, 0, 0.5], b: [0, 1, 0, 0], c: [0, 0, 1, 0], e: [1, 0, 0, 1] };
// pieza que no bate hacia la cámara (casi todas): uArt5.y = 0 y el sombreador no hace nada
const BATE0 = [1, 0, 0, 0];
// pieza sin padre que se mueva (casi todas): uPad3.z = 0 y el sombreador no hace nada
const PAD0 = { a: [0, 1, 0, 0.5], b: [0, 0, 0, 0], c: [0, 0, 0, 0] };
function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    throw new Error("Error de sombreador: " + log);
  }
  return s;
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Error al enlazar: " + gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, info.name);
  }
  return { p, u, vs, fs };  // vs y fs: para derivar la variante LAT del mismo programa
}

export class GL {
  constructor(canvas, onWarn) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("Este navegador no tiene WebGL2.");
    this.gl = gl;
    this.canvas = canvas;
    this.warn = onWarn || (() => {});
    this.piece = program(gl, PIECE_VS, PIECE_FS);
    this.pieceFx = null;  // variante con los efectos por gen: se compila la primera vez que hace falta
    this.pieceLuz = null; // variante base + luz de la escena (uLuz3): criaturas sin efectos en un tanque que atenúa la luz
    this.bg = program(gl, BG_VS, BG_FS);
    this.bgVao = gl.createVertexArray();
    this.tex = new Map();       // url -> {state, tex, w, h}
    this.loading = 0;
    this.maxLoads = 6;
    this.queue = [];
    this.version = 0;           // cambia cada vez que termina una textura
    // textura neutra 1x1 para huecos
    this.blank = this._mk1(0, 0, 0, 0);
    this.flatDetail = this._mk1(128, 128, 255, 255);
    this.aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    // efectos por gen (kit/COLOR_GENOMA_3.md, fase 2): reloj en segundos y luz de la escena. Valen para todo lo
    // que se dibuje con drawScene salvo que el cuadro traiga los suyos (frame.t, frame.amb).
    this.t = 0;
    this.amb = { actinica: 0, tinte: 0.7, lente: 0, luz: 1 };  // luz actínica 0..1 y su tinte, lente polarizada, intensidad
    this._fxCero = true;
  }

  _mk1(r, g, b, a) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([r, g, b, a]));
    return t;
  }

  /** Devuelve la textura si está lista; si no, la pide (perezosa) y devuelve null. 'error' si falló. */
  texture(url, repeat = false) {
    let e = this.tex.get(url);
    if (!e) {
      e = { state: "cola", tex: null, repeat };
      this.tex.set(url, e);
      this.queue.push(url);
      this._pump();
    }
    if (e.state === "ok") return e.tex;
    if (e.state === "error") return "error";
    return null;
  }

  _pump() {
    while (this.loading < this.maxLoads && this.queue.length) {
      const url = this.queue.shift();
      const e = this.tex.get(url);
      e.state = "cargando";
      this.loading++;
      this._load(url, e).finally(() => { this.loading--; this.version++; this._pump(); });
    }
  }

  async _load(url, e) {
    const gl = this.gl;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status + " " + r.statusText);
      const blob = await r.blob();
      // datos, no color: sin gestión de color ni premultiplicar
      const bmp = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const wrap = e.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      e.tex = t;
      e.w = bmp.width;
      e.h = bmp.height;
      e.state = "ok";
      bmp.close && bmp.close();
    } catch (err) {
      e.state = "error";
      this.warn(`No se pudo cargar ${url.split("/").slice(-2).join("/")} (${err.message})`);
    }
  }

  /** Crea un VAO con los atributos intercalados: pos(2) uv(2) nm(4) local(2). */
  mesh(data, index) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const st = 10 * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, st, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, st, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, st, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, st, 32);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vb, ib, count: index.length };
  }

  freeMesh(m) {
    if (!m) return;
    const gl = this.gl;
    gl.deleteVertexArray(m.vao);
    gl.deleteBuffer(m.vb);
    gl.deleteBuffer(m.ib);
  }

  resize() {
    const c = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return dpr;
  }

  /** Fondo de agua en el rectángulo [x, y, w, h] (píxeles de dispositivo, origen abajo-izquierda). */
  drawBg(rect, t, light, motes = 1, tank = null) {
    const gl = this.gl;
    gl.viewport(...rect);
    gl.scissor(...rect);
    gl.disable(gl.BLEND);
    gl.useProgram(this.bg.p);
    gl.uniform2f(this.bg.u.uRes, rect[2], rect[3]);
    gl.uniform1f(this.bg.u.uT, t);
    gl.uniform1f(this.bg.u.uMotes, motes);
    gl.uniform2f(this.bg.u.uLxy, light[0], light[1]);
    gl.uniform2f(this.bg.u.uTank, tank ? tank[0] : 0, tank ? tank[1] : 0);
    gl.bindVertexArray(this.bgVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * Dibuja una escena (lista de piezas ya montadas) en un rectángulo.
   * cam = {cx, cz, scale}: unidades de mundo -> píxeles de dispositivo.
   * frame.xf (opcional, vista Tanque) = {x, y, s, c, cx, cy, rot, tilt, fog: [r, g, b, cantidad]}: coloca
   * la escena entera (escala, volteo con c < 0, cabeceo) y la tiñe con el agua que tiene delante.
   * frame.t (segundos) y frame.amb = {actinica, tinte, lente, luz} (opcionales): instante de los efectos por gen y
   * luz de la escena para este dibujo; si faltan, los del objeto (this.t, this.amb).
   * Devuelve cuántas piezas quedan esperando textura.
   */
  drawScene(scene, rect, cam, frame, clip = rect) {
    const gl = this.gl;
    // efectos por gen: reloj y luz de la escena. Una criatura sin efectos con luz blanca plena se dibuja con el
    // sombreador base (el de siempre); si no, con la variante de efectos.
    const amb = frame.amb || this.amb;
    // frame.luz3 (fase 4, vista Tanque): [r, g, b] que multiplica lo reflejado (intensidad × pérdida de color por
    // canal a esa profundidad); lo que emite luz no lo nota.
    const act = amb.actinica > 0 ? amb.actinica : 0, tinteAct = act * (amb.tinte ?? 0.7), l3 = frame.luz3, lk = amb.luz ?? 1;
    const conFx = !!scene.fx;                                  // variante de efectos
    const conLuz = !conFx && (act > 0 || lk !== 1 || !!l3);    // variante base + luz de la escena
    const ambOn = act > 0 ? 2 : 0;
    const P00 = conFx ? (this.pieceFx ||= program(gl, PIECE_VS, PIECE_FS_FX))
      : conLuz ? (this.pieceLuz ||= program(gl, PIECE_VS, PIECE_FS_LUZ)) : this.piece;
    // acabado translúcido (scene.borde, lo fija Scene.finish): variante BORDE del programa elegido, compilada la primera vez
    const P0 = scene.borde ? (P00.bor ||= program(gl, P00.vs, conBorde(P00.fs))) : P00;
    // batido lateral visto de perfil (kit/NADO.md): scene.onda = {eje: "lateral", amp, ondas, e0, ex, mc, fv, persp,
    // y0, aleta, luz} (js/nado.js). Esas escenas usan la variante LAT del programa elegido (se compila la primera
    // vez); las demás, el programa de siempre.
    const on = scene.onda, lat = !!on && on.eje === "lateral";
    // modos con movimiento propio (aleteo, remo, caminar, sésil, chorro…): scene.mov = {C, R, T, W, S} (js/nado.js
    // movMontaje) y, por pieza, anim.art = {a, b, c, e}. Variante MOV del sombreador de vértices; el de fragmentos
    // es el mismo. Una escena con onda lateral forzada (prueba del panel) no la usa.
    const mv = lat ? null : scene.mov || null;
    const P = lat ? (P0.lat ||= program(gl, conLat(P0.vs), conLat(P0.fs))) : mv ? (P0.mov ||= program(gl, conMov(P0.vs), P0.fs)) : P0, u = P.u;
    gl.viewport(...rect);
    gl.scissor(...clip);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(P.p);
    gl.uniform4f(u.uCam, cam.cx, cam.cz, (2 * cam.scale) / rect[2], (2 * cam.scale) / rect[3]);
    gl.uniform1f(u.uTime, frame.phase * (scene.ritmo ?? 1));   // ritmo por tamaño de la especie (js/nado.js ritmoDe): fijo por escena
    const w = scene.wave;
    gl.uniform4f(u.uWave, w.xn, w.len, w.amp * frame.ampMul, w.waves);
    if (lat) {
      gl.uniform4f(u.uWave, w.xn, w.len, on.amp * frame.ampMul, on.ondas);
      gl.uniform4f(u.uOndaEje, on.fv, on.ex, on.e0, on.persp);
      gl.uniform4f(u.uOndaY, on.y0 || 0, on.aleta ?? 0.3, on.mc ?? 2, on.luz ?? 1);
    }
    if (mv) {
      gl.uniform4fv(u.uMovC, mv.C); gl.uniform4fv(u.uMovR, mv.R); gl.uniform4fv(u.uMovT, mv.T);
      gl.uniform4fv(u.uMovW, mv.W); gl.uniform4fv(u.uMovS, mv.S);
      gl.uniform1f(u.uMovK, Math.min(1, 2.5 * frame.ampMul) * (mv.K ?? 1));   // en el Tanque, las quietas se mueven menos; K: pose de reposo
      // piezas hijas (scene.movHijas; art.pad = {a, b, c}): solo las escenas que tienen alguna suben uPad* por pieza
      if (!scene.movHijas) gl.uniform4fv(u.uPad3, PAD0.c);
      // batido hacia la cámara (scene.movBate; art.t): igual, solo las escenas con alguna pieza que bate lo suben por pieza
      if (!scene.movBate) gl.uniform4fv(u.uArt5, BATE0);
    }
    const hijas = !!mv && !!scene.movHijas, bate = !!mv && !!scene.movBate;
    gl.uniform3fv(u.uL, frame.light);
    gl.uniform1i(u.uRaw, frame.raw || 0);
    gl.uniform1f(u.uAmbient, 0.42);
    gl.uniform3f(u.uBg, 0.04, 0.12, 0.16);
    gl.uniform1i(u.uTexN, 0);
    gl.uniform1i(u.uTexA, 1);
    gl.uniform1i(u.uTexK, 2);
    gl.uniform1i(u.uDetail, 3);
    const xf = frame.xf;
    if (xf) {
      gl.uniform4f(u.uXf, xf.x, xf.y, xf.s, xf.c);
      gl.uniform3f(u.uXc, xf.cx, xf.cy, xf.rot || 0);
      gl.uniform1f(u.uTurnN, xf.tilt || 0);
      const f = xf.fog || [0, 0, 0, 0];
      gl.uniform4f(u.uFog, f[0], f[1], f[2], f[3]);
    } else {
      gl.uniform4f(u.uXf, 0, 0, 1, 1);
      gl.uniform3f(u.uXc, 0, 0, 0);
      gl.uniform1f(u.uTurnN, 0);
      gl.uniform4f(u.uFog, 0, 0, 0, 0);
    }
    if (conFx) {
      gl.uniform1f(u.uT, frame.t ?? this.t);
      gl.uniform4f(u.uAmb, act, amb.tinte ?? 0.7, amb.lente || 0, 0);
      gl.uniform3f(u.uLuz3, lk * (l3 ? l3[0] : 1), lk * (l3 ? l3[1] : 1), lk * (l3 ? l3[2] : 1));
    } else if (conLuz) {   // sin efectos: el tinte actínico es solo un factor más por canal
      const ta = [1 + (0.22 - 1) * tinteAct, 1 + (0.34 - 1) * tinteAct, 1];
      gl.uniform3f(u.uLuz3, lk * ta[0] * (l3 ? l3[0] : 1), lk * ta[1] * (l3 ? l3[1] : 1), lk * ta[2] * (l3 ? l3[2] : 1));
    }
    let pending = 0;
    for (const it of scene.items) {
      if (!it.mesh) continue;
      const tx = it.textures();
      if (tx === "error") continue;
      if (!tx) { pending++; continue; }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.n);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tx.a);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tx.k);
      let det = null;
      if (it.detail) {
        det = this.texture(it.detail.url, true);
        if (det === "error" || !det) det = null;
      }
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, det || this.flatDetail);
      gl.uniform1i(u.uHasDetail, det ? 1 : 0);
      if (it.detail) gl.uniform3f(u.uDet, it.detail.nu, it.detail.nv, it.detail.str);
      const m = it.mat;
      gl.uniform1i(u.uRole, m.role);
      gl.uniform3fv(u.uBase, m.base);
      gl.uniform3fv(u.uSecond, m.second);
      gl.uniform3fv(u.uIris, m.iris || [0.85, 0.72, 0.3]);
      gl.uniform1f(u.uBelly, m.belly);
      gl.uniform1f(u.uSpec, m.spec);
      gl.uniform1f(u.uGloss, m.gloss);
      gl.uniform1f(u.uRim, m.rim);
      gl.uniform1f(u.uTrans, m.trans);
      gl.uniform1f(u.uRibete, m.ribete);
      if (m.zoneCol) gl.uniform4f(u.uZoneCol, m.zoneCol[0], m.zoneCol[1], m.zoneCol[2], 1); else gl.uniform4f(u.uZoneCol, 0, 0, 0, 0);
      gl.uniform1f(u.uDim, m.dim);
      gl.uniform3fv(u.uSpecCol, m.specCol || [1, 1, 1]);
      gl.uniform1f(u.uEmis, m.emis || 0);
      gl.uniform3fv(u.uGlow, m.glow || [0, 0, 0]);
      gl.uniform1f(u.uIrid, m.irid || 0);
      gl.uniform1f(u.uAlphaMul, m.alphaMul == null ? 1 : m.alphaMul);
      gl.uniform2i(u.uPat, m.pat ? m.pat[0] : -1, m.pat ? m.pat[1] : -1);
      gl.uniform2fv(u.uURange, m.uRange || [0.5, -0.5]);
      gl.uniform3f(u.uPatP, m.patD ?? 0.5, m.patC ?? 0.85, m.seed ?? 1);
      // genoma de color ampliado (genes 96–107); sin ellos, los valores de siempre
      gl.uniform3fv(u.uBellyCol, m.bellyCol || [0.95, 0.95, 0.92]);
      gl.uniform1i(u.uBellyInv, m.bellyInv ? 1 : 0);
      gl.uniform1f(u.uBellyK, m.bellyK ?? 2);
      gl.uniform3fv(u.uSecond2, m.second2 || m.second);
      gl.uniform1i(u.uPatLegacy, m.patLegacy === false ? 0 : 1);
      gl.uniform2i(u.uZona, m.zonas ? m.zonas[0] : 0, m.zonas ? m.zonas[1] : 0);
      gl.uniform3f(u.uPatX, m.patAng ?? -1, m.eyeU ?? 0.1, m.patAlt ? 1 : 0);
      gl.uniform3fv(u.uAccCol, m.accCol || m.second);
      gl.uniform2i(u.uFinSpill, m.finSpill ? m.finSpill[0] : 0, m.finSpill ? m.finSpill[1] : 0);
      gl.uniform4fv(u.uBodyUV, m.bodyUV || [0.5, -0.5, 0, 0.25]);
      gl.uniform1i(u.uFinPat, m.finPat || 0);
      gl.uniform1i(u.uFinDark, m.finDark ? 1 : 0);
      gl.uniform3fv(u.uAccent, m.accent || m.second);
      gl.uniform1f(u.uTipW, m.tipW || 0);
      gl.uniform3fv(u.uOcelo, m.ocelo || [0, 0, 0.05]);
      if (u.uMaskLocal) gl.uniform1i(u.uMaskLocal, m.maskLocal ? 1 : 0);
      // genes 108–115 (kit/COLOR_GENOMA_2.md); sin ellos, lo de siempre
      gl.uniform1i(u.uZonaD, m.zonaD || 0);
      gl.uniform3fv(u.uZonaCol, m.zonaCol || [1, 1, 1]);
      gl.uniform2f(u.uPat2P, m.pat2P ? m.pat2P[0] : (m.patD ?? 0.5), m.pat2P ? m.pat2P[1] : (m.patC ?? 0.85));
      gl.uniform3fv(u.uEyeZ, m.eyeZ || [0, 0.025, 1]);
      // efectos por gen (m.fx: montaje.js fxPieza); sin ellos y con luz blanca plena, uFxOn = 0 y el sombreador no hace nada
      const fx = conFx ? m.fx : null;
      if (conFx) gl.uniform1i(u.uFxOn, (fx ? 1 : 0) | ambOn);
      if (fx) {
        gl.uniform1f(u.uIri, fx.iri);
        gl.uniform2i(u.uBio, fx.bio[0], fx.bio[1]);
        gl.uniform3fv(u.uBioCol, fx.bioCol);
        gl.uniform3i(u.uFx, fx.ef, fx.fxs, fx.fluo ? 1 : 0);
        gl.uniform4fv(u.uFxBox, fx.box);
        gl.uniform3fv(u.uFxCol, fx.col || m.second);
        if (fx.fluo) { gl.uniform3fv(u.uFluo, fx.fluo); gl.uniform4fv(u.uFluoB, fx.fluoB); }
        gl.uniform1f(u.uFxW, fx.w);
        this._fxCero = false;
      } else if (conFx && !this._fxCero) {
        gl.uniform1f(u.uIri, 0); gl.uniform2i(u.uBio, 0, 0); gl.uniform3i(u.uFx, 0, 0, 0);
        this._fxCero = true;
      }
      // animación
      const an = it.anim;
      gl.uniform1i(u.uMode, an.mode);
      gl.uniform2f(u.uAnchor, an.anchor[0], an.anchor[1]);
      gl.uniform1f(u.uPivot, an.pivot ? an.pivot(frame) : 0);
      const fl = an.flutter || [0, 1, 0, 1];
      gl.uniform4f(u.uFlutter, fl[0] * frame.ampMul, fl[1], fl[2], fl[3]);
      gl.uniform1i(u.uFlutterDir, an.flutterDir || 0);
      if (lat && an.lat) { gl.uniform1i(u.uMode, an.lat.mode); gl.uniform1i(u.uFlutterDir, an.lat.flutterDir); }  // p. ej. la caudal
      if (mv) {
        const ar = an.art || ART0;
        gl.uniform1i(u.uMode, ar.modo);
        gl.uniform4fv(u.uArt, ar.a); gl.uniform4fv(u.uArt2, ar.b); gl.uniform4fv(u.uArt3, ar.c); gl.uniform4fv(u.uArt4, ar.e);
        if (hijas) { const pd = ar.pad || PAD0; gl.uniform4fv(u.uPad, pd.a); gl.uniform4fv(u.uPad2, pd.b); gl.uniform4fv(u.uPad3, pd.c); }
        if (bate) gl.uniform4fv(u.uArt5, ar.t || BATE0);
      }
      gl.bindVertexArray(it.mesh.vao);
      gl.drawElements(gl.TRIANGLES, it.mesh.count, gl.UNSIGNED_INT, 0);
    }
    gl.bindVertexArray(null);
    return pending;
  }
}

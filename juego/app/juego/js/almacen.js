// Dónde se guarda la partida. Tres sitios posibles, por este orden:
//   1. Electron: un archivo en la carpeta de datos de la app (lo expone electron/preload.js como window.acuarioDisco).
//   2. Navegador: IndexedDB (sin el límite de 5 MB de localStorage; una partida larga pasa de 2 MB).
//   3. Si IndexedDB no está disponible: localStorage.
// Todo es texto: el mismo que se exporta a un archivo.

const BD = "acuario", ALMACEN = "partida", CLAVE = "actual", CLAVE_LS = "acuario.partida";

function abrirBD() {
  return new Promise((ok, mal) => {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ALMACEN);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
}
function conBD(modo, f) {
  return abrirBD().then((bd) => new Promise((ok, mal) => {
    const tx = bd.transaction(ALMACEN, modo);
    const r = f(tx.objectStore(ALMACEN));
    tx.oncomplete = () => { bd.close(); ok(r?.result ?? null); };
    tx.onerror = tx.onabort = () => { bd.close(); mal(tx.error); };
  }));
}

const disco = () => (typeof window !== "undefined" ? window.acuarioDisco : null);

export const almacen = {
  /** «archivo» (Electron) o «navegador». */
  get donde() { return disco() ? "archivo" : "navegador"; },

  async leer() {
    if (disco()) return (await disco().leer()) || null;
    try { const t = await conBD("readonly", (s) => s.get(CLAVE)); if (t) return t; } catch { /* sin IndexedDB */ }
    try { return localStorage.getItem(CLAVE_LS); } catch { return null; }
  },

  async escribir(texto) {
    if (disco()) return disco().escribir(texto);
    try { await conBD("readwrite", (s) => s.put(texto, CLAVE)); return; } catch { /* sin IndexedDB */ }
    localStorage.setItem(CLAVE_LS, texto);
  },

  async borrar() {
    if (disco()) return disco().escribir("");
    try { await conBD("readwrite", (s) => s.delete(CLAVE)); } catch { /* sin IndexedDB */ }
    try { localStorage.removeItem(CLAVE_LS); } catch { /* nada */ }
  },
};

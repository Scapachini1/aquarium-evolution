let ACTUAL = null;
/** El registro en vigor, o null si la app no ha registrado planos. */
export const registroPlanos = () => ACTUAL;
/** Uso interno: lo pone `registrarPlanos`. */
export function ponerRegistroPlanos(r) { ACTUAL = r; }

/**
 * Si la extensión se recarga o se actualiza, lo que ya estaba en las páginas abiertas sigue en marcha, pero
 * suelto: no puede hablar con ella hasta que se recarga la página.
 */
export const connected = () => Boolean(chrome.runtime?.id);

/** Pregunta a la extensión. `null` si no contesta. Suelta, Chrome lanza el error sin esperar: `.catch` no basta. */
export async function ask(message: object): Promise<unknown> {
  try {
    return await chrome.runtime.sendMessage(message);
  } catch {
    return null;
  }
}

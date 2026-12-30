import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { z } from 'zod';

const BUSY = new Set(['EPERM', 'EACCES', 'EBUSY']);
const ATTEMPTS = 12;

/** En Windows no se puede sustituir un fichero que otro está leyendo (la app o el antivirus): se reintenta. */
async function replaceFile(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(from, to);
    } catch (error) {
      if (attempt === ATTEMPTS || !BUSY.has((error as NodeJS.ErrnoException).code ?? '')) throw error;
      // Hasta unos dos segundos en total.
      await new Promise((resolve) => setTimeout(resolve, Math.min(10 * 2 ** attempt, 250)));
    }
  }
}

/** Un fichero JSON validado al leerlo. Los cambios van de uno en uno. */
export class JsonFile<T> {
  #queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly path: string,
    private readonly schema: z.ZodType<T>,
    private readonly empty: () => T,
  ) {}

  /** Un fichero dañado lanza: rehacerlo en silencio perdería códigos o correcciones. */
  async #load(): Promise<T> {
    let raw: string;
    try {
      raw = await readFile(this.path, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return this.empty();
      throw error;
    }
    return this.schema.parse(JSON.parse(raw));
  }

  async read(): Promise<T> {
    await this.#queue;
    return this.#load();
  }

  change<R>(edit: (content: T) => R): Promise<R> {
    const run = this.#queue.then(async () => {
      const content = await this.#load();
      const result = edit(content);
      await mkdir(dirname(this.path), { recursive: true, mode: 0o700 });
      // Primero aparte y luego se cambia: un corte a medias no deja el fichero roto.
      const temporary = `${this.path}.tmp`;
      await writeFile(temporary, JSON.stringify(content, null, 2), { mode: 0o600 });
      await replaceFile(temporary, this.path);
      return result;
    });
    this.#queue = run.catch(() => {});
    return run;
  }
}

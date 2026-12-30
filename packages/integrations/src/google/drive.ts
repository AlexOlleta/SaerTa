import { z } from 'zod';

// Lectura de ficheros adjuntos a entregas (ADR 0007). Nunca se pide el nombre: suele ser el del alumno.
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
export const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
const TIMEOUT_MS = 60_000;
export const DRIVE_FILE_ID = /^[A-Za-z0-9_-]{1,200}$/;

/** `unreadable`: borrado, sin acceso o fallo de Google con ese fichero. `full`: no queda espacio. */
export type DriveErrorCode = 'unauthorized' | 'api_disabled' | 'too_big' | 'full' | 'unreadable';

export class DriveError extends Error {
  constructor(readonly code: DriveErrorCode) {
    super(`drive: ${code}`);
    this.name = 'DriveError';
  }
}

export interface DriveClient {
  getMimeType(accessToken: string, fileId: string): Promise<string>;
  /** `exportAs`: tipo al que Google convierte sus propios documentos. */
  read(accessToken: string, fileId: string, exportAs: string | null): Promise<Uint8Array>;
}

const errorSchema = z.object({
  error: z.object({ errors: z.array(z.object({ reason: z.string().default('') })).default([]) }),
});

export async function driveFailure(response: Response): Promise<DriveError> {
  if (response.status === 401) return new DriveError('unauthorized');
  const parsed = errorSchema.safeParse(await response.json().catch(() => null));
  const reasons = parsed.success ? parsed.data.error.errors.map((e) => e.reason) : [];
  if (reasons.includes('accessNotConfigured')) return new DriveError('api_disabled');
  if (reasons.includes('storageQuotaExceeded')) return new DriveError('full');
  return new DriveError(reasons.includes('exportSizeLimitExceeded') ? 'too_big' : 'unreadable');
}

/** Lee como mucho `MAX_FILE_BYTES`, diga lo que diga la cabecera. */
export async function readLimited(response: Response): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > MAX_FILE_BYTES) throw new DriveError('too_big');
    chunks.push(chunk);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

export function createDriveClient(): DriveClient {
  async function get<T>(
    token: string,
    path: string,
    params: Record<string, string>,
    use: (r: Response) => Promise<T>,
  ): Promise<T> {
    try {
      const response = await fetch(`${DRIVE_API}/${path}?${new URLSearchParams(params)}`, {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw await driveFailure(response);
      return await use(response);
    } catch (error) {
      throw error instanceof DriveError ? error : new DriveError('unreadable');
    }
  }
  function checkId(fileId: string) {
    if (!DRIVE_FILE_ID.test(fileId)) throw new DriveError('unreadable');
  }

  return {
    async getMimeType(token, fileId) {
      checkId(fileId);
      const schema = z.object({ mimeType: z.string().min(1) });
      const params = { fields: 'mimeType', supportsAllDrives: 'true' };
      return (await get(token, fileId, params, async (r) => schema.parse(await r.json()))).mimeType;
    },
    async read(token, fileId, exportAs) {
      checkId(fileId);
      return exportAs
        ? get(token, `${fileId}/export`, { mimeType: exportAs }, readLimited)
        : get(token, fileId, { alt: 'media', supportsAllDrives: 'true' }, readLimited);
    },
  };
}

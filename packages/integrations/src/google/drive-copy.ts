import { z } from 'zod';
import { DRIVE_API, DRIVE_FILE_ID, DriveError, driveFailure, readLimited } from './drive';

// Copia de una tarea en el Drive del docente (ADR 0015). Con este permiso solo se alcanza lo que creó la app.
export const DRIVE_COPY_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const TIMEOUT_MS = 60_000;
const MAX_PAGES = 20;

/** Marcas de la app en cada fichero: solo las ve ella, y valen aunque el docente lo mueva o le cambie el nombre. */
export type CopyProps = Record<string, string>;
export interface CopyItem {
  id: string;
  name: string;
  /** `null` en las carpetas. */
  md5: string | null;
  props: CopyProps;
}
export interface NewCopyItem {
  name: string;
  /** `null`: en la raíz de Mi unidad. */
  parent: string | null;
  props: CopyProps;
}

export interface DriveCopyClient {
  /** Lo que tiene todas esas marcas y es de la cuenta. Sin lo que está en la papelera. */
  find(accessToken: string, props: CopyProps): Promise<CopyItem[]>;
  createFolder(accessToken: string, item: NewCopyItem): Promise<string>;
  /** `replaceId`: cambia ese fichero en vez de crear otro. */
  upload(
    accessToken: string,
    item: NewCopyItem & { mimeType: string },
    bytes: Uint8Array,
    replaceId: string | null,
  ): Promise<void>;
  read(accessToken: string, id: string): Promise<Uint8Array>;
  trash(accessToken: string, id: string): Promise<void>;
}

const listSchema = z.object({
  nextPageToken: z.string().optional(),
  files: z.array(
    z.object({
      id: z.string().regex(DRIVE_FILE_ID),
      name: z.string(),
      md5Checksum: z.string().nullable().default(null),
      appProperties: z.record(z.string(), z.string()).default({}),
    }),
  ),
});
const quote = (value: string) => `'${value.replace(/[\\']/g, '\\$&')}'`;
const json = { 'content-type': 'application/json; charset=UTF-8' };

/** Google dice adónde subir el fichero: solo se acepta si es suyo. */
function uploadAddress(response: Response): string {
  const url = URL.parse(response.headers.get('location') ?? '');
  if (url?.protocol !== 'https:' || url.hostname !== new URL(DRIVE_UPLOAD_API).hostname) {
    throw new DriveError('unreadable');
  }
  return url.href;
}

export function createDriveCopyClient(): DriveCopyClient {
  async function send<T>(
    token: string,
    url: string,
    init: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array<ArrayBuffer> },
    use: (response: Response) => T | Promise<T>,
  ): Promise<T> {
    try {
      const response = await fetch(url, {
        ...init,
        headers: { ...init.headers, authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw await driveFailure(response);
      return await use(response);
    } catch (error) {
      throw error instanceof DriveError ? error : new DriveError('unreadable');
    }
  }
  function address(base: string, id: string | null, params: Record<string, string>) {
    if (id !== null && !DRIVE_FILE_ID.test(id)) throw new DriveError('unreadable');
    return `${base}${id === null ? '' : `/${id}`}?${new URLSearchParams(params)}`;
  }
  const metadata = ({ name, parent, props }: NewCopyItem, extra: Record<string, string>) => ({
    name,
    appProperties: props,
    ...(parent === null ? {} : { parents: [parent] }),
    ...extra,
  });

  return {
    async find(token, props) {
      const marks = Object.entries(props).map(
        ([key, value]) => `appProperties has { key=${quote(key)} and value=${quote(value)} }`,
      );
      const found: CopyItem[] = [];
      let pageToken: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const url = address(DRIVE_API, null, {
          q: ["'me' in owners", 'trashed = false', ...marks].join(' and '),
          fields: 'nextPageToken,files(id,name,md5Checksum,appProperties)',
          pageSize: '1000',
          ...(pageToken ? { pageToken } : {}),
        });
        const list = await send(token, url, {}, async (r) => listSchema.parse(await r.json()));
        for (const { id, name, md5Checksum, appProperties } of list.files) {
          found.push({ id, name, md5: md5Checksum, props: appProperties });
        }
        pageToken = list.nextPageToken;
        if (!pageToken) return found;
      }
      // Sin la lista entera no se sabe qué falta ni qué sobra.
      throw new DriveError('unreadable');
    },
    createFolder(token, item) {
      const body = JSON.stringify(metadata(item, { mimeType: FOLDER_TYPE }));
      const url = address(DRIVE_API, null, { fields: 'id' });
      const schema = z.object({ id: z.string().regex(DRIVE_FILE_ID) });
      return send(token, url, { method: 'POST', headers: json, body }, async (r) => schema.parse(await r.json()).id);
    },
    async upload(token, { mimeType, ...item }, bytes, replaceId) {
      // En dos pasos, como pide Google para más de 5 MB. Al sustituir, la carpeta no se toca.
      const place = replaceId === null ? item : { ...item, parent: null };
      const target = await send(
        token,
        address(DRIVE_UPLOAD_API, replaceId, { uploadType: 'resumable', fields: 'id' }),
        {
          method: replaceId === null ? 'POST' : 'PATCH',
          headers: { ...json, 'x-upload-content-type': mimeType },
          body: JSON.stringify(metadata(place, { mimeType })),
        },
        uploadAddress,
      );
      const body = new Uint8Array(bytes);
      await send(token, target, { method: 'PUT', headers: { 'content-type': mimeType }, body }, () => {});
    },
    read: async (token, id) => send(token, address(DRIVE_API, id, { alt: 'media' }), {}, readLimited),
    async trash(token, id) {
      const body = JSON.stringify({ trashed: true });
      await send(token, address(DRIVE_API, id, { fields: 'id' }), { method: 'PATCH', headers: json, body }, () => {});
    },
  };
}

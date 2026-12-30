// Drive real o el inventado del modo demo, y la carpeta local de descargas (ADR 0007 y 0008).
import { randomInt, randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { type ClassroomClient, createDriveClient, createDriveCopyClient } from '@saerta/integrations';
import { error } from '@sveltejs/kit';
import type { CopyDeps } from '#lib/server/copies/copy.ts';
import type { CorrectionDeps } from '#lib/server/correction/load.ts';
import { findProjectRoot, readDownloadsFolder } from '#lib/server/downloads/config.ts';
import type { DownloadDeps } from '#lib/server/downloads/download.ts';
import { getAuthDeps, getDemo } from '#server/auth.server.ts';
import * as env from '$app/env/private';

const drive = createDriveClient();
const copies = createDriveCopyClient();
let store: FileDownloadStore | null = null;
let corrections: FileCorrectionStore | null = null;

/** Lanza (y el servidor no arranca) si la carpeta no vale. Después de `initAuth`. */
export function initDownloads(): void {
  const places = { home: homedir(), project: findProjectRoot(process.cwd()), demo: getDemo() !== null };
  const folder = readDownloadsFolder(env, places);
  store ??= new FileDownloadStore(folder);
  corrections ??= new FileCorrectionStore(folder);
}

/** La tarea de la ruta y la cuenta que la pide: cada una solo ve sus descargas. */
export function downloadTarget({ locals, params }: { locals: App.Locals; params: { clase: string; tarea: string } }) {
  if (!locals.user) error(404);
  return { owner: locals.user.id, courseId: params.clase, workId: params.tarea };
}

export function downloadDeps(classroom: ClassroomClient): DownloadDeps {
  if (!store) throw new Error('initDownloads() no se ha ejecutado');
  return {
    classroom,
    store,
    drive: getDemo()?.drive ?? drive,
    randomInt: (max) => randomInt(max),
    now: getAuthDeps().now,
  };
}

export function correctionStore(): FileCorrectionStore {
  if (!corrections) throw new Error('initDownloads() no se ha ejecutado');
  return corrections;
}

export function correctionDeps(classroom: ClassroomClient): CorrectionDeps {
  if (!store || !corrections) throw new Error('initDownloads() no se ha ejecutado');
  return { classroom, store, corrections, now: getAuthDeps().now };
}

export const copyDeps = (classroom: ClassroomClient): CopyDeps => ({
  ...correctionDeps(classroom),
  copies: getDemo()?.copies ?? copies,
  newId: () => randomUUID(),
});

// Drive falso del modo demo y los E2E. Solo acepta tokens del Google falso con el permiso de Drive.
import { DRIVE_SCOPE, type DriveClient, DriveError } from './drive';

export interface FakeDriveFile {
  /** Cuenta de Google que puede leerlo. */
  ownerSubject: string;
  mimeType: string;
  /** Lo que daría Drive al leerlo o exportarlo. */
  bytes: Uint8Array;
}

export function createFakeDrive({
  files,
  accessTokenSubject,
}: {
  files: ReadonlyMap<string, FakeDriveFile>;
  accessTokenSubject: (accessToken: string, scope: string) => string | null;
}): DriveClient {
  function find(token: string, fileId: string): FakeDriveFile {
    const subject = accessTokenSubject(token, DRIVE_SCOPE);
    if (!subject) throw new DriveError('unauthorized');
    const file = files.get(fileId);
    if (!file || file.ownerSubject !== subject) throw new DriveError('unreadable');
    return file;
  }
  return {
    getMimeType: async (token, fileId) => find(token, fileId).mimeType,
    read: async (token, fileId) => find(token, fileId).bytes.slice(),
  };
}

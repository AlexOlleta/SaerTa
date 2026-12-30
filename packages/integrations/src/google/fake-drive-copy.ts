// Drive falso para las copias (ADR 0015): en memoria, y cada cuenta solo ve lo suyo.
import { createHash } from 'node:crypto';
import { DriveError } from './drive';
import { type CopyItem, DRIVE_COPY_SCOPE, type DriveCopyClient } from './drive-copy';

interface Saved extends CopyItem {
  owner: string;
  bytes: Uint8Array;
}

export function createFakeDriveCopy({
  accessTokenSubject,
}: {
  accessTokenSubject: (accessToken: string, scope: string) => string | null;
}): DriveCopyClient {
  const saved = new Map<string, Saved>();
  let next = 1;
  function account(token: string): string {
    const subject = accessTokenSubject(token, DRIVE_COPY_SCOPE);
    if (!subject) throw new DriveError('unauthorized');
    return subject;
  }
  function own(token: string, id: string): Saved {
    const owner = account(token);
    const item = saved.get(id);
    if (item?.owner !== owner) throw new DriveError('unreadable');
    return item;
  }
  return {
    async find(token, props) {
      const owner = account(token);
      return [...saved.values()]
        .filter((i) => i.owner === owner && Object.entries(props).every(([key, value]) => i.props[key] === value))
        .map(({ id, name, md5, props: own }) => ({ id, name, md5, props: { ...own } }));
    },
    async createFolder(token, { name, props }) {
      const id = `copia-${next++}`;
      saved.set(id, { id, name, props, md5: null, owner: account(token), bytes: new Uint8Array() });
      return id;
    },
    async upload(token, { name, props }, bytes, replaceId) {
      const id = replaceId === null ? `copia-${next++}` : own(token, replaceId).id;
      const md5 = createHash('md5').update(bytes).digest('hex');
      saved.set(id, { id, name, props, md5, owner: account(token), bytes: bytes.slice() });
    },
    read: async (token, id) => own(token, id).bytes.slice(),
    async trash(token, id) {
      saved.delete(own(token, id).id);
    },
  };
}

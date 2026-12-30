// Docentes inventados y Google falso del modo demo (docs/specs/fase-0.md).
import type { SessionStore } from '@saerta/data';
import { generateCourses, generateTeachers } from '@saerta/fixtures';
import {
  type ClassroomClient,
  createFakeClassroom,
  createFakeDrive,
  createFakeDriveCopy,
  createFakeOidc,
  createIdTokenVerifier,
  DEMO_CLIENT_ID,
  type DriveClient,
  type DriveCopyClient,
  type FakeAccount,
  type FakeOidc,
} from '@saerta/integrations';
import type { AuthDeps } from '#lib/server/auth/deps.ts';
import type { DemoConfig } from '#lib/server/demo/config.ts';

export const DEMO_AUTHORIZE_PATH = '/demo/google/authorize';

export interface Demo {
  accounts: readonly FakeAccount[];
  oidc: FakeOidc;
  /** Classroom inventado: solo acepta permisos del Google falso. */
  classroom: ClassroomClient;
  /** Los ficheros inventados de las entregas. */
  drive: DriveClient;
  /** Donde se guardan las copias, en memoria. */
  copies: DriveCopyClient;
  deps: AuthDeps;
}

export async function createDemo(
  config: DemoConfig,
  { sessions, now = () => new Date() }: { sessions: SessionStore; now?: () => Date },
): Promise<Demo> {
  const teachers = generateTeachers(config);
  const subjectOf = (teacherId: string) => `demo-${teacherId}`;
  const accounts = teachers.map(({ id, name, email }) => ({ subject: subjectOf(id), name, email }));
  const oidc = await createFakeOidc({ domain: config.domain, accounts, now });
  const deps: AuthDeps = {
    config: {
      clientId: DEMO_CLIENT_ID,
      // Sin secreto: el canje con el Google falso es en el propio proceso.
      clientSecret: '',
      allowedDomain: config.domain,
      authorizePath: DEMO_AUTHORIZE_PATH,
    },
    sessions,
    now,
    exchangeCode: (redirectUri, { code, codeVerifier }) =>
      oidc.exchange({ code, codeVerifier, clientId: DEMO_CLIENT_ID, redirectUri }),
    verifyIdToken: createIdTokenVerifier({ clientId: DEMO_CLIENT_ID, keys: oidc.keys, now }),
  };
  const courses = generateCourses({ seed: config.seed, teachers });
  const classroom = createFakeClassroom({
    courses: courses.map(({ teacherId, ...course }) => ({
      ...course,
      teacherSubject: subjectOf(teacherId),
    })),
    accessTokenSubject: oidc.accessTokenSubject,
  });
  const files = courses.flatMap(({ teacherId, work }) =>
    work.flatMap((w) => w.files.map((file) => [file.id, { ...file, ownerSubject: subjectOf(teacherId) }] as const)),
  );
  const drive = createFakeDrive({ files: new Map(files), accessTokenSubject: oidc.accessTokenSubject });
  const copies = createFakeDriveCopy({ accessTokenSubject: oidc.accessTokenSubject });
  return { accounts, oidc, classroom, drive, copies, deps };
}

// Descarga de los trabajos de una tarea sin nombres (docs/specs/fase-2.md).
import type { FileDownloadStore } from '@saerta/data';
import {
  createNameRemover,
  type DownloadedSubmission,
  type DownloadNote,
  pickCodes,
  type Resource,
  type Student,
  type Submission,
  submissionCode,
  type TaskDownload,
  type TaskKey,
} from '@saerta/domain';
import { convertFile, readingPlan } from '@saerta/files';
import { type ClassroomClient, ClassroomError, type DriveClient, DriveError } from '@saerta/integrations';
import { imageMark } from '#lib/work-images.ts';

export interface DownloadDeps {
  classroom: ClassroomClient;
  drive: DriveClient;
  store: FileDownloadStore;
  /** Entero al azar en [0, max). */
  randomInt: (max: number) => number;
  now: () => Date;
}

export interface DownloadRequest {
  accessToken: string;
  owner: string;
  courseId: string;
  workId: string;
  includeReturned: boolean;
}

type Target = Omit<DownloadRequest, 'includeReturned'>;

export type DownloadFailure = 'ocupada' | 'drive' | 'carpeta';
export type DownloadResult = { ok: true; submissions: number } | { ok: false; reason: DownloadFailure };

const PARALLEL = 4;
const running = new Set<string>();
const runningKey = ({ owner, courseId, workId }: TaskKey) => JSON.stringify([owner, courseId, workId]);

type Clean = (text: string) => { text: string; namesLeft: boolean };
interface Output {
  extension: string;
  content: string | Uint8Array;
  /** Las imágenes que lleva dentro: en el texto, `[imagen 1]` pasa a ser su nombre de fichero. */
  images?: Output[];
}

function textOutput(text: string, extension: string, clean: Clean, notes: Set<DownloadNote>): Output[] {
  if (!text.trim()) {
    notes.add('empty');
    return [];
  }
  const result = clean(text);
  if (result.namesLeft) notes.add('names');
  return [{ extension, content: result.text }];
}

async function readAttachment(
  drive: DriveClient,
  accessToken: string,
  attachment: Resource,
  clean: Clean,
  notes: Set<DownloadNote>,
): Promise<Output[]> {
  if (!attachment.fileId) {
    notes.add('notFile');
    return [];
  }
  const { fileId } = attachment;
  try {
    const mimeType = await drive.getMimeType(accessToken, fileId);
    const plan = readingPlan(mimeType);
    if (!plan) {
      notes.add('unsupported');
      return [];
    }
    const read = (exportAs: string | null): Promise<Uint8Array> =>
      drive.read(accessToken, fileId, exportAs).catch((error: unknown) => {
        const tooBig = error instanceof DriveError && error.code === 'too_big';
        const { ifTooBig } = plan;
        if (!tooBig || !ifTooBig || exportAs === ifTooBig) throw error;
        return read(ifTooBig);
      });
    const file = await convertFile(mimeType, await read(plan.exportAs));
    if (file.kind === 'failed') {
      notes.add('unreadable');
      return [];
    }
    if (file.kind === 'text') {
      if (!file.complete) notes.add('textOnly');
      const images = file.images.map(({ extension, bytes }) => ({ extension, content: bytes }));
      if (images.length > 0) notes.add('image');
      return [...textOutput(file.text, file.extension, clean, notes).map((o) => ({ ...o, images })), ...images];
    }
    notes.add(file.kind);
    return [{ extension: file.extension, content: file.bytes }];
  } catch (error) {
    // Lo que afecta a un solo fichero se avisa en su fila; el permiso o la API paran la descarga.
    if (!(error instanceof DriveError) || error.code === 'api_disabled') throw error;
    if (error.code === 'unauthorized') throw new ClassroomError('unauthorized', 401);
    notes.add(error.code === 'too_big' ? 'tooBig' : 'unreadable');
    return [];
  }
}

/** Hace `work` con cada elemento, unos pocos a la vez. Tras un fallo no empieza más y espera a los que van. */
async function inParallel<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  const worker = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      try {
        await work(item);
      } catch (error) {
        queue.length = 0;
        throw error;
      }
    }
  };
  const results = await Promise.allSettled(Array.from({ length: PARALLEL }, worker));
  const failed = results.find((r) => r.status === 'rejected');
  if (failed) throw failed.reason;
}

function withCodes(task: TaskDownload, submissions: readonly Submission[], randomInt: DownloadDeps['randomInt']) {
  const known = new Set(task.submissions.map((s) => s.submissionId));
  const added = submissions.filter((s) => !known.has(s.id));
  const codes = pickCodes(
    task.submissions.map((s) => s.code),
    added.length,
    randomInt,
  );
  const rows = added.map(
    (s, i): DownloadedSubmission => ({
      submissionId: s.id,
      code: codes[i] as number,
      files: [],
      notes: [],
      reviewed: [],
    }),
  );
  return { ...task, submissions: [...task.submissions, ...rows] };
}

/** Cambia los nombres de la clase por el código que tienen en esta tarea. */
export function taskNameRemover(
  task: TaskDownload,
  students: readonly Student[],
  submissions: readonly Submission[],
): ReturnType<typeof createNameRemover> {
  const rows = new Map(task.submissions.map((row) => [row.submissionId, row]));
  const authors = new Map(submissions.map((s) => [s.studentId, rows.get(s.id)]));
  return createNameRemover(
    students.map((s) => {
      const row = authors.get(s.id);
      return { ...s, code: row ? submissionCode(task.number, row.code) : 'alumnado' };
    }),
  );
}

async function run(deps: DownloadDeps, request: DownloadRequest): Promise<DownloadResult> {
  const { classroom, drive, store } = deps;
  const { accessToken, owner, includeReturned } = request;
  // Primero, que sea docente de la clase; después, lo demás.
  const course = await classroom.getCourse(accessToken, request.courseId);
  const work = await classroom.getCourseWork(accessToken, course.id, request.workId);
  const [students, submissions] = await Promise.all([
    classroom.listStudents(accessToken, course.id),
    classroom.listSubmissions(accessToken, course.id, work.id),
  ]);

  const key = { owner, courseId: course.id, workId: work.id };
  const task = withCodes(await store.findOrCreate(key), submissions, deps.randomInt);
  // Los códigos se guardan antes que los ficheros: nunca hay un trabajo sin saber de quién es.
  await store.save(task);

  const rows = new Map(task.submissions.map((row) => [row.submissionId, row]));
  const removeNames = taskNameRemover(task, students, submissions);
  const roster = new Set(students.map((s) => s.id));
  const wanted = submissions.filter((s) => s.status === 'turnedIn' || (includeReturned && s.status === 'returned'));

  try {
    await inParallel(wanted, async (submission) => {
      const row = rows.get(submission.id) as DownloadedSubmission;
      const clean: Clean = (text) => removeNames(text, submission.studentId);
      const notes = new Set<DownloadNote>(roster.has(submission.studentId) ? [] : ['unknownAuthor']);
      const outputs = submission.answer ? textOutput(submission.answer, 'txt', clean, notes) : [];
      for (const attachment of submission.attachments) {
        outputs.push(...(await readAttachment(drive, accessToken, attachment, clean, notes)));
      }
      if (outputs.length === 0 && notes.size === 0) notes.add('empty');
      const code = submissionCode(task.number, row.code);
      const names = outputs.map((o, i) => `${code}${outputs.length > 1 ? `-${i + 1}` : ''}.${o.extension}`);
      for (const output of outputs) {
        const { content, images = [] } = output;
        if (typeof content !== 'string') continue;
        output.content = content.replace(/\[imagen (\d+)\]/g, (mark, n) => {
          const image = images[Number(n) - 1];
          return image ? imageMark(names[outputs.indexOf(image)] as string) : mark;
        });
      }
      const old = row.files.filter((name) => !names.includes(name));
      // Lo revisado solo vale para lo que se revisó: si algo cambia, se vuelve a mirar.
      const again = submission.turnedInAt && task.downloadedAt && submission.turnedInAt > task.downloadedAt;
      const same = !again && (await isSame(store, task.number, row, names, outputs, notes));
      if (!same) row.reviewed = [];
      // Se apuntan antes de escribirlos: si algo se corta, se sabrá qué borrar.
      row.files = [...names, ...old];
      row.notes = [...notes];
      for (const [i, output] of outputs.entries()) await store.write(task.number, names[i] as string, output.content);
      await store.remove(task.number, old);
      row.files = names;
    });
    task.downloadedAt = deps.now();
  } finally {
    await store.save(task);
  }
  return { ok: true, submissions: wanted.length };
}

/** Si lo que hay en la carpeta es lo mismo que se acaba de descargar, con los mismos avisos. */
async function isSame(
  store: FileDownloadStore,
  task: number,
  row: DownloadedSubmission,
  names: readonly string[],
  outputs: readonly Output[],
  notes: ReadonlySet<DownloadNote>,
): Promise<boolean> {
  if (row.files.join() !== names.join() || [...row.notes].sort().join() !== [...notes].sort().join()) return false;
  for (const [i, { content }] of outputs.entries()) {
    const saved = await store.read(task, names[i] as string);
    if (!saved || !Buffer.from(saved).equals(Buffer.from(content as Uint8Array))) return false;
  }
  return true;
}

/**
 * Una sola cosa a la vez por tarea: la descarga guarda la tarea entera. Los fallos de Classroom se lanzan
 * (los resuelve `readClassroom`); el resto vuelve como motivo.
 */
async function exclusive(request: Target, work: () => Promise<DownloadResult>): Promise<DownloadResult> {
  const key = runningKey(request);
  if (running.has(key)) return { ok: false, reason: 'ocupada' };
  running.add(key);
  try {
    return await work();
  } catch (error) {
    if (error instanceof ClassroomError) throw error;
    // Sin el mensaje: el de un fallo de disco lleva la ruta, y con ella el usuario del ordenador.
    console.warn('descarga: fallo', error instanceof DriveError ? error.code : 'carpeta local');
    return { ok: false, reason: error instanceof DriveError ? 'drive' : 'carpeta' };
  } finally {
    running.delete(key);
  }
}

export const isDownloading = (task: TaskKey) => running.has(runningKey(task));

export const downloadTask = (deps: DownloadDeps, request: DownloadRequest) =>
  exclusive(request, () => run(deps, request));

/** Da código a quien no lo tenga, sin descargar nada: hace falta para corregir a mano. */
export function assignCodes(
  { classroom, store, randomInt }: Pick<DownloadDeps, 'classroom' | 'store' | 'randomInt'>,
  request: Target,
): Promise<DownloadResult> {
  return exclusive(request, async () => {
    const { accessToken, owner } = request;
    const course = await classroom.getCourse(accessToken, request.courseId);
    const work = await classroom.getCourseWork(accessToken, course.id, request.workId);
    const submissions = await classroom.listSubmissions(accessToken, course.id, work.id);
    const task = await store.findOrCreate({ owner, courseId: course.id, workId: work.id });
    const coded = withCodes(task, submissions, randomInt);
    if (coded.submissions.length > task.submissions.length) await store.save(coded);
    return { ok: true, submissions: submissions.length };
  });
}

/** Borra los ficheros del ordenador y conserva los códigos. */
export async function removeDownload(
  { classroom, store }: Pick<DownloadDeps, 'classroom' | 'store'>,
  { accessToken, owner, courseId, workId }: Target,
): Promise<void> {
  const course = await classroom.getCourse(accessToken, courseId);
  const task = await store.find({ owner, courseId: course.id, workId });
  if (!task) return;
  await store.remove(
    task.number,
    task.submissions.flatMap((s) => s.files),
  );
  const submissions = task.submissions.map((s) => ({ ...s, files: [], notes: [], reviewed: [] }));
  await store.save({ ...task, downloadedAt: null, submissions });
}

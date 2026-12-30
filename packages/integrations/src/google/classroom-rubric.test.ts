import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CLASSROOM_API, createClassroomClient } from './classroom-client';

// Respuestas inventadas de la API de Classroom.
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const client = createClassroomClient();

/** Responde en `path` y anota lo pedido. */
function serve(path: string, respond: (url: URL) => object | Response) {
  const seen: Request[] = [];
  server.use(
    http.get(CLASSROOM_API + path, ({ request }) => {
      seen.push(request);
      const body = respond(new URL(request.url));
      return body instanceof Response ? body : HttpResponse.json(body);
    }),
  );
  return seen;
}
const status = (code: number) => () => HttpResponse.json({ error: { message: 'dato privado' } }, { status: code });

describe('getRubric', () => {
  const path = '/courses/c1/courseWork/w1/rubrics';

  it('returns criteria and levels; points are optional', async () => {
    const levels = [
      { id: 'n1', title: 'Bien', points: 2 },
      { id: 'n2', title: 'Mal' },
    ];
    serve(path, () => ({ rubrics: [{ id: 'r', criteria: [{ id: 'k1', title: 'Contenido', levels }] }] }));
    expect(await client.getRubric('t', 'c1', 'w1')).toEqual({
      criteria: [
        {
          id: 'k1',
          title: 'Contenido',
          description: '',
          levels: [
            { id: 'n1', title: 'Bien', description: '', points: 2 },
            { id: 'n2', title: 'Mal', description: '', points: null },
          ],
        },
      ],
    });
  });

  it('is null without a rubric, but a refusal is an error', async () => {
    serve(path, () => ({}));
    expect(await client.getRubric('t', 'c1', 'w1')).toBeNull();
    serve(path, status(403));
    await expect(client.getRubric('t', 'c1', 'w1')).rejects.toMatchObject({ code: 'forbidden' });
  });
});

import { json } from '@sveltejs/kit';
import { standingItems } from '#lib/server/correction/schedule.ts';
import { correctionStore } from '#server/downloads.server.ts';
import type { RequestHandler } from './$types';

/** Sin sesión: a la hora programada puede haber caducado. El identificador no se puede adivinar. */
export const GET: RequestHandler = async ({ params }) => {
  const standing = await standingItems(correctionStore(), params.id);
  const headers = { 'cache-control': 'no-store' };
  return standing ? json({ standing }, { headers }) : json({}, { status: 404, headers });
};

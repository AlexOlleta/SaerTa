import { clases, docente } from './cuentas';

/**
 * Rutas que se comprueban en todos los E2E (axe, CSP, presupuesto de JS). Añadir aquí cada ruta nueva.
 * `/auth/login` lleva a la pantalla del Google falso del modo demo.
 */
const rutasPublicas = ['/acceso', '/acceso?motivo=dominio', '/auth/login'];
/** Exigen sesión: se comprueban tras entrar y conectar Classroom como un docente inventado. */
const [conTareas, , sinTareas] = clases.filter((c) => c.teacherId === docente.id);
const tareas = `/clases/${conTareas?.course.id}`;
const rutasConSesion = [
  '/classroom/conectar?motivo=permiso',
  '/clases',
  '/ayuda',
  tareas,
  `/clases/${sinTareas?.course.id}`,
  // Con rúbrica, pregunta corta y sin entregas en un filtro.
  ...(conTareas?.work.map(({ work }) => `${tareas}/tareas/${work.id}`) ?? []),
  `${tareas}/tareas/${conTareas?.work[0]?.work.id}?estado=devueltas`,
  `${tareas}/tareas/${conTareas?.work[0]?.work.id}/descarga`,
  `${tareas}/tareas/${conTareas?.work[0]?.work.id}/correccion`,
  `${tareas}/tareas/${conTareas?.work[0]?.work.id}/copia`,
  `${tareas}/tareas/${conTareas?.work[0]?.work.id}/devolucion`,
  `${tareas}/tareas/${conTareas?.work[3]?.work.id}/correccion`,
];

export const rutas = [
  ...rutasPublicas.map((ruta) => ({ ruta, sesion: false, cuenta: docente })),
  ...rutasConSesion.map((ruta) => ({ ruta, sesion: true, cuenta: docente })),
];

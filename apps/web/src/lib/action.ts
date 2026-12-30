/** Trazos de cada icono de botón, en un cuadro de 24. */
export const strokes = {
  ai: 'M10 4l1.9 5.1L17 11l-5.1 1.9L10 18l-1.9-5.1L3 11l5.1-1.9zM18.5 3v4M16.5 5h4M18.5 16v5M16 18.5h5',
  back: 'M20 12H4.5M11 5.5L4.5 12l6.5 6.5',
  cancel: 'M6 6l12 12M18 6L6 18',
  copy: 'M11 9h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM5 15h-.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5',
  done: 'M5 12.5l4.5 4.5L19 7.5',
  download: 'M12 3.5v12M7 11l5 5 5-5M4 20.5h16',
  edit: 'M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14.5 6l3.5 3.5',
  logout: 'M12 3v8.5M7 6.2a8 8 0 1 0 10 0',
  look: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  paste:
    'M8.5 5H6.5A1.5 1.5 0 0 0 5 6.5v13A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 17.5 5h-2M9.5 3h5a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8.5 12h7M8.5 16h5',
  publish:
    'M7.5 18.5H7a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.2 3.9 3.9 0 0 1-.4 7.76h-1M12 21v-8.5M8.8 15.5l3.2-3.2 3.2 3.2',
  refresh: 'M20 4v5h-5M4 20v-5h5M19.3 9A8 8 0 0 0 5.6 7.2M4.7 15a8 8 0 0 0 13.7 1.8',
  remove:
    'M4 6.5h16M9 6.5V4.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 6.5l1 12.6a1.5 1.5 0 0 0 1.5 1.4h7a1.5 1.5 0 0 0 1.5-1.4l1-12.6M10 10.5v6M14 10.5v6',
  schedule: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2',
  undo: 'M9 13.5l-4-4 4-4M5 9.5h10a4.5 4.5 0 0 1 0 9h-2',
  validate:
    'M7.5 10.5V21H5a2 2 0 0 1-2-2v-6.5a2 2 0 0 1 2-2zM7.5 10.5l4-7.5A2.5 2.5 0 0 1 14 5.5V9h4.6a2 2 0 0 1 2 2.3l-1.2 8a2 2 0 0 1-2 1.7H7.5',
} as const;

/** Los que van rellenos. */
export const shapes = {
  send: 'M7 5l11 7-11 7z',
  stop: 'M6.5 6.5h11v11h-11z',
} as const;

/** Lo que hace un botón, para ponerle su icono. */
export type Action = keyof typeof strokes | keyof typeof shapes | 'classroom' | 'drive';

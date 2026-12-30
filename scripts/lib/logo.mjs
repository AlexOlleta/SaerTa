// El dibujo del logo de SaerTa (ADR 0012): una T a mano, con la barra en onda y el tronco acabado en lápiz.
// Para retocarlo, cambia los colores o las medidas de aquí y lanza `pnpm run logo`.

export const colors = {
  /** Sobre fondo claro: la palabra. */
  light: { bar: '#0b7a85', pencil: '#f47b2a', wood: '#ffe0b8', lead: '#0c3a42', letters: '#0c3a42' },
  /** Sobre petróleo oscuro: el icono. */
  dark: { bar: '#5fd0d6', pencil: '#ff944a', wood: '#ffe6c7', lead: '#ffffff', tile: '#0c3a42' },
};

const round = (n) => Number(n.toFixed(1));
const point = (x, y) => `${round(x)} ${round(y)}`;

/** Una onda de grosor irregular y extremos redondos, como un trazo de rotulador. */
export function wave({ from, to, y, height, turns, thickness, phase }) {
  const steps = Math.max(24, Math.round((to - from) / 2.5));
  const radius = thickness / 2;
  const center = (x) => {
    const done = (x - from) / (to - from);
    return y + height * Math.sin(phase + done * turns * 2 * Math.PI) * (1 - 0.25 * done);
  };
  const top = [];
  const bottom = [];
  const shade = [];
  for (let i = 0; i <= steps; i++) {
    const done = (1 - Math.cos((Math.PI * i) / steps)) / 2;
    const x = from + done * (to - from);
    const nearEnd = Math.min(x - from, to - x, radius) / radius;
    const half = radius * (0.88 + 0.12 * Math.sin(done * 7 + 1)) * Math.sqrt(Math.max(0, 1 - (1 - nearEnd) ** 2));
    top.push(point(x, center(x) - half));
    bottom.unshift(point(x, center(x) + half));
    shade.push(point(x, center(x) + half * 0.3));
  }
  const close = (line) => `M${[...line, ...bottom].join('L')}Z`;
  return { center, outline: close(top), underside: close(shade) };
}

/** Las piezas de la T, de atrás adelante. `facets`: las caras del lápiz y la sombra de la onda sobre él. */
export function letterT({ bar, tip, width, tilt }, paint, { facets }) {
  const line = wave(bar);
  const angle = (tilt * Math.PI) / 180;
  // El tronco llega justo al centro de la onda, esté a la altura que esté.
  let length = tip.y - bar.y;
  for (let i = 0; i < 4; i++) length = (tip.y - line.center(tip.x + length * Math.sin(angle))) / Math.cos(angle);

  const half = width / 2;
  const third = width / 6;
  const cone = width * 1.3;
  const crest = cone + width * 0.34;
  const lead = cone * 0.42;
  const leadHalf = (half * lead) / cone;
  const transform = `translate(${tip.x} ${tip.y}) rotate(${tilt})`;
  const path = (...parts) => parts.map((part) => (typeof part === 'number' ? round(part) : part)).join(' ');
  const face = (left, right) =>
    path('M', left, -length, 'H', right, 'V', -cone, 'Q', (left + right) / 2, -crest, left, -cone, 'Z');
  const faces = [face(-half, -third), face(-third, third), face(third, half)];
  const scallop = (x) => ['Q', x + third, -crest, x, -cone];
  const body = path('M', -half, -length, 'H', half, 'V', -cone, ...[third, -third, -half].flatMap(scallop), 'Z');

  const pieces = [
    { d: path('M', -half, -cone - width * 0.3, 'H', half, 'V', -cone, 'L 0 0 L', -half, -cone, 'Z'), fill: paint.wood },
    ...(facets
      ? [{ d: path('M', third, -cone - width * 0.2, 'H', half, 'V', -cone, 'L 0 0 Z'), fill: '#000000', opacity: 0.13 }]
      : []),
    { d: path('M', -leadHalf, -lead, 'Q 0', -lead * 1.25, leadHalf, -lead, 'L 0 0 Z'), fill: paint.lead },
    { d: body, fill: paint.pencil },
    ...(facets
      ? [
          { d: faces[0], fill: '#ffffff', opacity: 0.3 },
          { d: faces[2], fill: '#000000', opacity: 0.2 },
        ]
      : []),
  ].map((piece) => ({ ...piece, transform }));

  if (facets) {
    const move = `translate(${round(width * 0.08)} ${round(width * 0.3)})`;
    pieces.push({ d: line.outline, fill: '#000000', opacity: 0.28, transform: move, clip: { d: body, transform } });
  }
  pieces.push({ d: line.outline, fill: paint.bar });
  if (facets) pieces.push({ d: line.underside, fill: '#000000', opacity: 0.16 });
  return pieces;
}

const LETTERS =
  'M35 55C32 48 26 45 19 45C9 45 3 50 3 58C3 75 37 69 37 86C37 95 29 100 20 100C11 100 4 96 1 89' +
  'M94 80a20 20 0 1 1-40 0a20 20 0 1 1 40 0M94 61v39' +
  'M113 81H152A20 20 0 1 0 145 95.5' +
  'M173 61v39M173 80C173 67 181 60 193 62' +
  'M284 80a20 20 0 1 1-40 0a20 20 0 1 1 40 0M284 61v39';

/** La palabra completa, con la barra de la T sobre todas las letras. */
export function word() {
  const shape = {
    bar: { from: -4, to: 303, y: 21, height: 4.6, turns: 3, thickness: 13, phase: 2.6 },
    tip: { x: 215, y: 112 },
    width: 16,
    tilt: 6,
  };
  return [{ d: LETTERS, stroke: colors.light.letters, width: 10 }, ...letterT(shape, colors.light, { facets: true })];
}

const TILE = 'M14 0H50A14 14 0 0 1 64 14V50A14 14 0 0 1 50 64H14A14 14 0 0 1 0 50V14A14 14 0 0 1 14 0Z';

/** Solo la T. En pequeño va plana y más gruesa: las sombras ahí solo ensucian. */
export function icon({ small }) {
  const shape = small
    ? {
        bar: { from: 6, to: 58, y: 17, height: 3.2, turns: 1, thickness: 12, phase: 3.3 },
        tip: { x: 29, y: 59 },
        width: 15,
        tilt: 7,
      }
    : {
        bar: { from: 9, to: 55, y: 18, height: 3.4, turns: 1, thickness: 10, phase: 3.3 },
        tip: { x: 29.5, y: 56 },
        width: 12.5,
        tilt: 7,
      };
  return [{ d: TILE, fill: colors.dark.tile }, ...letterT(shape, colors.dark, { facets: !small })];
}

/** El trazo suelto que subraya los títulos. */
export const stroke = () => [
  {
    d: wave({ from: 1, to: 95, y: 6, height: 2.6, turns: 1.5, thickness: 5, phase: 3.3 }).outline,
    fill: colors.light.pencil,
  },
];

/** La onda continua de la cabecera: se repite sin que se note la unión. */
export const ripple = () => [{ d: 'M-30 5Q-15 1 0 5T30 5T60 5T90 5', stroke: colors.light.bar, width: 3 }];

export function toSvg(pieces, { viewBox, title }) {
  const clips = [];
  const drawn = pieces.map(({ d, fill, opacity, transform, clip, stroke: line, width }) => {
    const move = transform ? ` transform="${transform}"` : '';
    if (line) {
      return `<path d="${d}" fill="none" stroke="${line}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    const shape = `<path d="${d}" fill="${fill}"${opacity ? ` opacity="${opacity}"` : ''}${move}/>`;
    if (!clip) return shape;
    clips.push(`<clipPath id="c${clips.length}"><path d="${clip.d}" transform="${clip.transform}"/></clipPath>`);
    return `<g clip-path="url(#c${clips.length - 1})">${shape}</g>`;
  });
  const defs = clips.length ? `<defs>${clips.join('')}</defs>` : '';
  const name = title ? `<title>${title}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${name}${defs}${drawn.join('')}</svg>\n`;
}

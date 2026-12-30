// El panel de la extensión, aislado de la página.
import logo from './logo.json';
import { styles } from './styles';

const PLACE = 'saerta-panel';

export function element<K extends keyof HTMLElementTagNameMap>(
  name: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const made = Object.assign(document.createElement(name), props);
  made.append(...children);
  return made;
}

/** Pieza a pieza, sin imagen: la página de Classroom podría bloquearla. */
function drawLogo(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  for (const piece of logo) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    for (const [name, value] of Object.entries(piece)) path.setAttribute(name, value);
    svg.append(path);
  }
  return svg;
}

export const panelOpen = () => document.getElementById(PLACE) !== null;
export const removePanel = () => document.getElementById(PLACE)?.remove();

export function panel(...children: Node[]): void {
  removePanel();
  const host = element('div', { id: PLACE });
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(styles);
  root.adoptedStyleSheets = [sheet];
  const section = element('section', {}, element('h2', {}, drawLogo(), 'SaerTa'), ...children);
  section.setAttribute('aria-label', 'SaerTa');
  root.append(section);
  document.body.append(host);
}

/** Una X arriba a la derecha. Va la última, para que con el teclado se llegue antes a lo que hay que hacer. */
export function closeButton(onclose: () => void = () => {}): HTMLButtonElement {
  const button = element('button', { type: 'button', className: 'close' }, '×');
  button.setAttribute('aria-label', 'Cerrar SaerTa');
  button.addEventListener('click', () => {
    removePanel();
    onclose();
  });
  return button;
}

export const status = (text: string) => {
  const line = element('p', {}, text);
  line.setAttribute('role', 'status');
  return line;
};

// Tipos para usar el escáner desde tests en TypeScript (p. ej., packages/fixtures).
export interface Hallazgo {
  linea: number;
  tipo: string;
  muestra: string;
}

export function analizarTexto(
  texto: string,
  opciones?: { nombres?: string[]; dominiosCentro?: string[]; ruta?: string },
): Hallazgo[];
export function correoPermitido(dominio: string): boolean;
export function dniValido(numero: string, letra: string): boolean;
export function nieValido(prefijo: string, numero: string, letra: string): boolean;
export function rutaProhibida(ruta: string): string | null;
export function leerListaLocal(texto: string): { nombres: string[]; dominiosCentro: string[] };

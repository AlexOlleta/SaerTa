import { es, type MessageKey } from './es';

type Values = Readonly<Record<string, string | number>>;

const messages: Readonly<Record<string, string>> = es;

/** Devuelve el texto de `key` sustituyendo `{nombre}` por `values.nombre`. */
export function t(key: MessageKey, values: Values = {}): string {
  const message = messages[key];
  if (message === undefined) {
    throw new Error(`Missing i18n key: ${key}`);
  }
  return message.replace(/\{(\w+)\}/g, (placeholder, name: string) => String(values[name] ?? placeholder));
}

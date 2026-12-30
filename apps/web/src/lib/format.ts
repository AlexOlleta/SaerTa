const dateTime = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'Europe/Madrid',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

/** Hora de Madrid, sea cual sea la del ordenador. */
export const formatDateTime = (date: Date | null): string | null => (date ? dateTime.format(date) : null);
export const formatNumber = (value: number): string => number.format(value);

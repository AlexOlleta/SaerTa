import { describe, expect, it } from 'vitest';
import { givenName, hideName, showName } from './student-name';

describe('givenName', () => {
  it('drops the family name', () => {
    expect(givenName({ fullName: 'Ana Gil Pérez', familyName: 'Gil Pérez' })).toBe('Ana');
    expect(givenName({ fullName: ' Luis Javier de la Fuente ', familyName: ' de la Fuente ' })).toBe('Luis Javier');
  });

  it('keeps it whole when it cannot be split', () => {
    expect(givenName({ fullName: 'Leo', familyName: '' })).toBe('Leo');
    expect(givenName({ fullName: 'Leo', familyName: 'Leo' })).toBe('Leo');
    expect(givenName({ fullName: 'Gil, Ana', familyName: 'Gil' })).toBe('Gil, Ana');
  });
});

describe('hideName and showName', () => {
  it('go and come back without losing anything', () => {
    for (const text of ['Ana, muy bien. Sigue así, Ana.', 'Sin nombre', '¡Ana!', '']) {
      const hidden = hideName(text, 'Ana');
      expect(hidden).not.toContain('Ana');
      expect(showName(hidden, 'Ana')).toBe(text);
    }
    expect(hideName('Ana, bien, Ana', 'Ana')).toBe('[nombre], bien, [nombre]');
  });

  it('only whole words, written the same', () => {
    for (const text of ['Anabel', 'Mariana', 'Susana', 'Ana2', 'ana', 'Anaé']) expect(hideName(text, 'Ana')).toBe(text);
    expect(hideName('Luis y Luis Javier', 'Luis Javier')).toBe('Luis y [nombre]');
  });

  it('a name with signs is taken as it is', () => {
    expect(hideName('M.ª Paz y Mxª Paz', 'M.ª Paz')).toBe('[nombre] y Mxª Paz');
    expect(showName('Hola, [nombre]', '$& Paz')).toBe('Hola, $& Paz');
  });

  it('without a name, nothing changes', () => {
    for (const none of [null, '']) {
      expect(hideName('Hola', none)).toBe('Hola');
      expect(showName('Hola, [nombre]', none)).toBe('Hola, [nombre]');
    }
  });
});

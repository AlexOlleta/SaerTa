import { describe, expect, it } from 'vitest';
import { createNameRemover, type NamedPerson } from './names';

const person = (id: string, given: string, familyName: string): NamedPerson => ({
  id,
  fullName: `${given} ${familyName}`.trim(),
  familyName,
  code: id.toUpperCase(),
});
const people = [
  person('a1', 'Pablo', 'Álvarez Ruiz'),
  person('a2', 'María José', 'García Lorca'),
  person('a3', 'Martín', "O'Neill de la Fuente"),
  person('a4', 'Rosa', 'Martín Martín'),
];
const clean = createNameRemover(people);
const by = (author: string, text: string) => clean(text, author);

describe('name with surname', () => {
  it.each([
    ['Pablo Álvarez Ruiz', '[A1]'],
    ['Hecho por Pablo Álvarez.', 'Hecho por [A1].'],
    ['ALVAREZ RUIZ, PABLO', '[A1]'],
    ['pablo alvarez', '[A1]'],
    ['**Pablo** **Álvarez**', '**[A1]**'],
    ['pablo.alvarez', '[A1]'],
    ['Pablo\nÁlvarez', '[A1]'],
    ['Con Martín O’Neill de la Fuente y Eva', 'Con [A3] y Eva'],
    ['Con Martin de la Fuente', 'Con [A3]'],
    ['Profesor Pablo Ruiz Sánchez', 'Profesor [A1] Sánchez'],
    ['Rosa Martín', '[A4]'],
  ])('%s', (text, expected) => {
    expect(by('a2', text)).toEqual({ text: expected, namesLeft: false });
  });

  it('replaces several people and keeps the rest of the text', () => {
    expect(by('a1', 'Pablo Ruiz con María José García: «fin».').text).toBe('[A1] con [A2]: «fin».');
  });

  it('does not join words of different sentences or paragraphs', () => {
    expect(by('a2', 'Vino Pablo. Ruiz no').text).toBe('Vino Pablo. Ruiz no');
    expect(by('a2', 'Vino Pablo; Ruiz no').text).toBe('Vino Pablo; Ruiz no');
  });
});

describe('two surnames or two given names', () => {
  it('replaces them alone', () => {
    expect(by('a1', 'la alumna García Lorca').text).toBe('la alumna [A2]');
    expect(by('a1', 'vino María José ayer').text).toBe('vino [A2] ayer');
  });

  it('keeps the name of another person and warns', () => {
    expect(by('a1', 'Federico García Lorca')).toEqual({ text: 'Federico García Lorca', namesLeft: true });
    expect(by('a1', 'María José Cantudo')).toEqual({ text: 'María José Cantudo', namesLeft: true });
  });

  it('a capital letter in another line or sentence does not count', () => {
    expect(by('a1', 'Tema\nGarcía Lorca').text).toBe('Tema\n[A2]');
    expect(by('a1', 'Tema: García Lorca').text).toBe('Tema: [A2]');
    expect(by('a1', 'María José. Fin').text).toBe('[A2]. Fin');
  });
});

describe('a single word', () => {
  it('replaces only the author, with a capital letter', () => {
    expect(by('a1', 'Soy Pablo y punto')).toEqual({ text: 'Soy [A1] y punto', namesLeft: false });
    expect(by('a1', 'el alumno Ruiz')).toEqual({ text: 'el alumno [A1]', namesLeft: false });
    expect(by('a1', 'soy pablo')).toEqual({ text: 'soy pablo', namesLeft: true });
  });

  it('keeps famous people of the same name', () => {
    expect(by('a1', 'un poema de Pablo Neruda')).toEqual({ text: 'un poema de Pablo Neruda', namesLeft: true });
    expect(by('a1', 'de Hipólito Ruiz')).toEqual({ text: 'de Hipólito Ruiz', namesLeft: true });
  });

  it('keeps classmates and common words, and warns only with a capital letter', () => {
    expect(by('a1', 'vino Rosa')).toEqual({ text: 'vino Rosa', namesLeft: true });
    expect(by('a1', 'una rosa de la fuente')).toEqual({ text: 'una rosa de la fuente', namesLeft: false });
  });

  it('the author wins when the word belongs to several people', () => {
    expect(by('a3', 'soy Martín').text).toBe('soy [A3]');
    expect(by('a4', 'soy Martín').text).toBe('soy [A4]');
  });
});

describe('other cases', () => {
  it('hides emails', () => {
    expect(by('a1', 'Escribe a pablo.alvarez+1@centro.test, gracias').text).toBe('Escribe a [correo], gracias');
  });

  it('leaves text without names as it is', () => {
    const text = 'La casa, de noche.\n\n¿Y tú?';
    expect(by('a1', text)).toEqual({ text, namesLeft: false });
    expect(by('a1', '')).toEqual({ text: '', namesLeft: false });
  });

  it('does not choose between two people with the same name', () => {
    const twins = createNameRemover([
      person('b1', 'Eva', 'Gil'),
      person('b2', 'Eva', 'Gil'),
      person('b3', 'Leo', 'Paz'),
    ]);
    expect(twins('con Eva Gil', 'b3').text).toBe('con [alumnado]');
    expect(twins('soy Eva Gil', 'b2').text).toBe('soy [B2]');
  });

  it('works when Google gives no surname', () => {
    const remove = createNameRemover([{ id: 'c1', fullName: 'Eva Gil', familyName: '', code: 'C1' }]);
    expect(remove('Autora Eva Gil Paz', 'x').text).toBe('Autora [C1] Paz');
  });
});

describe('details that must not break', () => {
  const only = (fullName: string, familyName: string) =>
    createNameRemover([{ id: 'x', fullName, familyName, code: 'X' }]);

  it.each(['de', 'del', 'la', 'las', 'los', 'y', 'i', 'da', 'do', 'dos'])('"%s" can be part of a name', (word) => {
    const remove = only(`Leo ${word} Gil`, `${word} Gil`);
    expect(remove(`Vino Leo ${word} Gil`, 'x').text).toBe('Vino [X]');
    expect(remove(word, 'x')).toEqual({ text: word, namesLeft: false });
  });

  it('hides every email whole, whatever its domain', () => {
    expect(by('a1', 'x@correo.centro.test y z@centro.test.').text).toBe('[correo] y [correo].');
  });

  it('understands the surname in any place, or missing from the full name', () => {
    expect(only('Gil Leo', 'Gil')('de Hipólito Gil', 'x').text).toBe('de Hipólito Gil');
    expect(only('Leo Paz', 'Gil')('Paz Gil', 'x').text).toBe('[X]');
  });

  it('a word that is both name and surname counts as either', () => {
    expect(only('Martín José Martín', 'Martín')('Martín José', 'x').text).toBe('[X]');
  });

  it('the most complete match wins, even over the author', () => {
    const remove = createNameRemover([person('p1', 'Ana', 'Gil'), person('p2', 'Ana', 'Gil Paz')]);
    expect(remove('Ana Gil Paz', 'p1').text).toBe('[P2]');
    const other = createNameRemover([person('p1', 'Ana', 'Gil Paz'), person('p2', 'Gil', 'Paz Ruiz')]);
    expect(other('Gil Paz Ruiz', 'p1').text).toBe('[P2]');
  });

  it('does not join a name across other words', () => {
    expect(by('a2', 'Pablo come Álvarez').text).toBe('Pablo come Álvarez');
  });

  it('looks at the neighbour only through plain spaces', () => {
    expect(by('a1', 'Federico (García Lorca)').text).toBe('Federico ([A2])');
    expect(by('a1', 'Federico  García Lorca').text).toBe('Federico  García Lorca');
    expect(by('a1', 'el iPad García Lorca').text).toBe('el iPad [A2]');
  });

  it('warns about the author in lower case, also when the name is shared', () => {
    expect(by('a3', 'soy martín').namesLeft).toBe(true);
  });
});

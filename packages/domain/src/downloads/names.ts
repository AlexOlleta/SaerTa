// Quita del texto los nombres de la clase (docs/specs/fase-2.md, "Nombres dentro del texto").

export interface NamedPerson {
  id: string;
  fullName: string;
  familyName: string;
  /** Lo que se escribe en su lugar. */
  code: string;
}

export interface AnonymizedText {
  text: string;
  /** Queda alguna palabra que coincide con un nombre y no se ha tocado. */
  namesLeft: boolean;
}

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
const WORD = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu;
/** Lo que puede haber entre dos palabras de un mismo nombre, también con formato de Markdown. */
const JOINER = /^(?:[ \t\u00a0\n,_*-]{1,6}|\.)$/;
const SPACE = /^[ \t\u00a0]+$/;
const CONNECTORS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'i', 'da', 'do', 'dos']);
const UNCLEAR = 'alumnado';

const normalize = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase();
const nameWords = (name: string) => (name.match(WORD) ?? []).map(normalize).filter((w) => !CONNECTORS.has(w));
const isCapitalized = (word: string) => /^\p{Lu}/u.test(word);

interface Token {
  word: string;
  key: string;
  start: number;
  end: number;
}
interface Known {
  person: NamedPerson;
  given: Set<string>;
  family: Set<string>;
}
/** Cuánto se parece a un nombre: 3, nombre y apellido; 2, dos nombres o dos apellidos; 1, uno suelto. */
type Strength = 1 | 2 | 3;
interface Match {
  known: Known;
  last: number;
  size: number;
  strength: Strength;
  givenOnly: boolean;
}

function toKnown(person: NamedPerson): Known {
  const family = nameWords(person.familyName);
  const given = nameWords(person.fullName);
  for (const word of family) {
    const at = given.lastIndexOf(word);
    if (at >= 0) given.splice(at, 1);
  }
  return { person, given: new Set(given), family: new Set(family) };
}

function strengthOf(words: string[], { given, family }: Known): Strength {
  if (words.length < 2) return 1;
  const both = words.some((w) => given.has(w)) && words.some((w) => family.has(w));
  return both || family.size === 0 ? 3 : 2;
}

export function createNameRemover(people: readonly NamedPerson[]) {
  const all = people.map(toKnown);
  const byWord = new Map<string, Known[]>();
  for (const known of all) {
    for (const word of new Set([...known.given, ...known.family])) {
      byWord.set(word, [...(byWord.get(word) ?? []), known]);
    }
  }

  return (original: string, authorId: string): AnonymizedText => {
    const text = original.replace(EMAIL, '[correo]');
    const tokens: Token[] = Array.from(text.matchAll(WORD), (m) => ({
      word: m[0],
      key: normalize(m[0]),
      start: m.index,
      end: m.index + m[0].length,
    }));
    const between = (i: number) => text.slice(tokens[i]?.end, tokens[i + 1]?.start);

    /** La racha más larga de palabras de `known` que empieza en `first`. */
    function matchFrom(first: number, known: Known): Match {
      const words: string[] = [];
      let last = first;
      for (let i = first; i < tokens.length; i++) {
        const { key } = tokens[i] as Token;
        const isName = known.given.has(key) || known.family.has(key);
        if (!isName && !CONNECTORS.has(key)) break;
        if (isName) {
          words.push(key);
          last = i;
        }
        if (!JOINER.test(between(i))) break;
      }
      const givenOnly = words.some((w) => known.given.has(w));
      return { known, last, size: words.length, strength: strengthOf(words, known), givenOnly };
    }

    /** "Pablo Neruda" o "Federico García Lorca": el nombre es de otra persona. */
    function insideAnotherName(first: number, { last, givenOnly }: Match): boolean {
      const [neighbour, gap] = givenOnly ? [tokens[last + 1], last] : [tokens[first - 1], first - 1];
      return neighbour !== undefined && isCapitalized(neighbour.word) && SPACE.test(between(gap));
    }

    let result = '';
    let copied = 0;
    let namesLeft = false;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i] as Token;
      const matches = (byWord.get(token.key) ?? []).map((known) => matchFrom(i, known));
      if (matches.length === 0) continue;
      const isAuthor = (m: Match) => m.known.person.id === authorId;
      matches.sort((a, b) => b.strength - a.strength || b.size - a.size || Number(isAuthor(b)) - Number(isAuthor(a)));
      const best = matches[0] as Match;
      const own = matches.find((m) => isAuthor(m) && m.strength === best.strength && m.size === best.size);
      const capitalized = isCapitalized(token.word);
      const replace =
        best.strength === 3 ||
        ((best.strength === 2 || (own !== undefined && capitalized)) && !insideAnotherName(i, own ?? best));
      if (!replace) {
        if (capitalized || matches.some(isAuthor)) namesLeft = true;
        i = best.last;
        continue;
      }
      const unclear = !own && matches.some((m) => m !== best && m.strength === best.strength && m.size === best.size);
      result += `${text.slice(copied, token.start)}[${unclear ? UNCLEAR : best.known.person.code}]`;
      copied = (tokens[best.last] as Token).end;
      i = best.last;
    }
    return { text: result + text.slice(copied), namesLeft };
  };
}

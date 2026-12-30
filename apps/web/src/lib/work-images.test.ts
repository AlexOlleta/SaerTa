import { describe, expect, it } from 'vitest';
import { splitImages } from './work-images';

describe('splitImages', () => {
  it('puts each image of the work in its place', () => {
    expect(splitImages('a [imagen T01-A07-2.png] b[imagen T01-A07-3.jpg]', ['T01-A07-2.png', 'T01-A07-3.jpg'])).toEqual(
      [
        { text: 'a ', image: null },
        { text: '', image: 'T01-A07-2.png' },
        { text: ' b', image: null },
        { text: '', image: 'T01-A07-3.jpg' },
      ],
    );
    expect(splitImages('', [])).toEqual([]);
  });

  it('leaves as text what is not of this work', () => {
    const text = 'a [imagen T01-A08-2.png] [imagen ../x.png] [imagen 1]';
    expect(splitImages(text, ['T01-A07-2.png', '../x.png'])).toEqual([{ text, image: null }]);
  });
});

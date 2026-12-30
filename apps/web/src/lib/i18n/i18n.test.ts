import { describe, expect, it } from 'vitest';
import { es } from './es';
import { t } from './t';

describe('es catalog', () => {
  it('has no empty texts', () => {
    for (const [key, text] of Object.entries(es)) {
      expect(text.trim(), key).not.toBe('');
    }
  });
});

describe('t', () => {
  it('returns the Spanish text for a key', () => {
    expect(t('app.name')).toBe('SaerTa');
    expect(t('layout.skipToContent')).toBe('Saltar al contenido');
  });

  it('interpolates named values', () => {
    expect(t('layout.footer', { year: 2026 })).toBe('SaerTa · 2026');
  });

  it('leaves unknown placeholders visible to catch mistakes', () => {
    expect(t('layout.footer')).toBe('SaerTa · {year}');
  });

  it('throws on a key that does not exist at runtime', () => {
    expect(() => t('does.not.exist' as never)).toThrow(/does\.not\.exist/);
  });
});

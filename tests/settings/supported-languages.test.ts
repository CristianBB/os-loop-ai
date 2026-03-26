import { describe, it, expect } from 'vitest';
import { SUPPORTED_LANGUAGES } from '@/lib/settings/supported-languages';

describe('supported-languages', () => {
  it('has at least 30 languages', () => {
    expect(SUPPORTED_LANGUAGES.length).toBeGreaterThanOrEqual(30);
  });

  it('has no duplicate codes', () => {
    const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
    const unique = new Set(codes);
    expect(unique.size).toBe(codes.length);
  });

  it('all entries have code and name', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(lang.code).toBeTruthy();
      expect(lang.name).toBeTruthy();
    }
  });

  it.each(['en', 'es', 'fr', 'de', 'pt', 'zh', 'ja', 'ko', 'ar', 'hi', 'ru', 'it'])(
    'contains common language: %s',
    (code) => {
      expect(SUPPORTED_LANGUAGES.some((l) => l.code === code)).toBe(true);
    },
  );
});

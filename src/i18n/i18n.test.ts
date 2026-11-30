import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { translations } from './translations';
import { mediaTranslations } from './mediaTranslations';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(p) && !p.endsWith('.test.ts') ? [p] : [];
  });
}

describe('i18n', () => {
  it('media strings exist in every language', () => {
    const en = Object.keys(mediaTranslations.en).sort();
    for (const [lang, table] of Object.entries(mediaTranslations)) {
      expect(Object.keys(table).sort(), lang).toEqual(en);
    }
  });

  it('every t("key") used in the code has an English string', () => {
    const missing: string[] = [];
    for (const file of walk('src')) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(/\bt\('([A-Za-z_-]+)'\)/g)) {
        const key = m[1] as string;
        if (!translations.en[key]) missing.push(`${file}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

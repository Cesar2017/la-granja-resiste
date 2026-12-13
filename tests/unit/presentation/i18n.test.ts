import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allTextKeys, t, type TextKey } from '../../../src/presentation/i18n';

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? sources(p) : /\.ts$/.test(e.name) ? [p] : [];
  });
}

describe('i18n', () => {
  it('todas las claves tienen texto no vacío', () => {
    for (const k of allTextKeys()) expect(t(k as TextKey).trim().length).toBeGreaterThan(0);
  });

  it('una clave inexistente se ve como ⚠clave', () => {
    expect(t('no.existe' as TextKey)).toBe('⚠no.existe');
  });

  it('toda clave usada con t(\'…\') en el código existe en es.json', () => {
    const known = new Set(allTextKeys());
    const missing: string[] = [];
    for (const f of sources(join(process.cwd(), 'src', 'presentation'))) {
      for (const m of readFileSync(f, 'utf8').matchAll(/\bt\('([^']+)'\)/g)) {
        const key = m[1] ?? '';
        if (!known.has(key)) missing.push(`${f}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

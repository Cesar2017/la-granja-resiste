import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(process.cwd(), 'src');

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.ts$/.test(e.name) ? [p] : [];
  });
}

function importsOf(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  const re = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  const out: string[] = [];
  for (const m of text.matchAll(re)) out.push(m[1] ?? m[2] ?? m[3] ?? '');
  return out;
}

function violations(layer: string, forbidden: RegExp[]): string[] {
  const bad: string[] = [];
  for (const f of files(join(SRC, layer))) {
    for (const imp of importsOf(f)) {
      if (forbidden.some((r) => r.test(imp))) bad.push(`${relative(process.cwd(), f)} -> ${imp}`);
    }
  }
  return bad;
}

describe('fronteras de capas (ADR-001)', () => {
  it('engine no importa phaser, game ni presentation', () => {
    expect(violations('engine', [/^phaser/, /(^|\/)game(\/|$)/, /(^|\/)presentation(\/|$)/])).toEqual([]);
  });

  it('game no importa phaser ni presentation', () => {
    expect(violations('game', [/^phaser/, /(^|\/)presentation(\/|$)/])).toEqual([]);
  });

  it('la simulación no usa Math.random, setTimeout ni setInterval', () => {
    const bad: string[] = [];
    for (const f of [...files(join(SRC, 'engine')), ...files(join(SRC, 'game'))]) {
      const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      if (/Math\.random|setTimeout|setInterval/.test(code)) bad.push(relative(process.cwd(), f));
    }
    expect(bad).toEqual([]);
  });
});

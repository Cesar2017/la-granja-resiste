import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const noPhaser = { name: 'phaser', message: 'Phaser solo se permite en src/presentation y src/main.ts.' };

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'public', 'assets-src'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      // Parámetros reservados por la interfaz (p. ej. `source` de las feromonas) se nombran con guion bajo.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-restricted-properties': ['error',
        { object: 'Math', property: 'random', message: 'Usa Rng (determinismo).' }],
    },
  },
  {
    // Scripts E2E: corren en Node y evalúan código dentro del navegador.
    files: ['tests/e2e/**/*.mjs'],
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly', document: 'readonly', window: 'readonly', KeyboardEvent: 'readonly', Event: 'readonly', performance: 'readonly', requestAnimationFrame: 'readonly' },
    },
  },
  {
    // engine: genérico, sin game, presentation ni Phaser
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [noPhaser],
        patterns: [{ group: ['**/game/**', '**/presentation/**'], message: 'engine no puede importar game ni presentation.' }],
      }],
      'no-restricted-globals': ['error',
        { name: 'setTimeout', message: 'Usa Timers del GameClock.' },
        { name: 'setInterval', message: 'Usa Timers del GameClock.' }],
    },
  },
  {
    // game: reglas de la granja, sin presentation ni Phaser
    files: ['src/game/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [noPhaser],
        patterns: [{ group: ['**/presentation/**'], message: 'game no puede importar presentation.' }],
      }],
      'no-restricted-globals': ['error',
        { name: 'setTimeout', message: 'Usa Timers del GameClock.' },
        { name: 'setInterval', message: 'Usa Timers del GameClock.' }],
    },
  },
);

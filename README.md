# La Granja Resiste

Juego de defensa por carriles (5 × 9 casillas) en el navegador. La familia del campo coloca **objetos de granja** para frenar a las **hormigas**, que siguen **rastros de feromona** y pueden cambiar de carril: defender también es leer, borrar y redirigir rastros.

Hecho con Phaser 3, TypeScript estricto, Vite, Vitest y Zod. La simulación es TypeScript puro (paso fijo de 60 ticks/s, semilla reproducible) y no importa Phaser.

## Jugar

```bash
npm install
npm run dev        # http://localhost:5173
```

- **Ratón / táctil:** clic o toque en una carta y después en una casilla. Rueda o pinza de dos dedos para el zoom.
- **Teclado:** flechas = cursor, `1`–`7` objetos, `Q`–`Y` poderes, `Tab` Plano del granjero, `Esc`/`P` pausa. Se pueden reasignar en Ajustes → Controles.
- **Mando estándar:** cruceta o stick izquierdo, `A` aceptar, `B` cancelar, `LB`/`RB` objetos, `X`/`Y`/`LT`/`RT` poderes, `Start` pausa.
- Ajustes: tamaño de texto, daltonismo, modo zurdo, tutorial y reinicio del progreso.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` / `npm run build` / `npm run preview` | Servidor de desarrollo, build de producción (`dist/`) y vista previa |
| `npm run typecheck` · `npm run lint` | Comprobación de tipos y estilo |
| `npm test` | Pruebas unitarias, de simulación, balance y rendimiento (Vitest) |
| `npm run validate:data` | Valida todos los JSON de `src/data` con sus esquemas y las referencias cruzadas con los atlas |
| `npm run check:build` | Comprueba que `dist/` pesa menos de 15 MB |
| `npm run test:smoke:all` | Todas las pruebas de humo en un navegador real (necesita `npm run dev`; ver `tests/e2e/`) |
| `npx tsx tests/balance/run-balance.ts --games 200 --skill medio` | Informe de balance por lotes (ver `docs/BALANCE_REPORT.md`) |

Las pruebas de humo usan Playwright. Por defecto abren Microsoft Edge; con `PW_BROWSER=chromium PW_CHANNEL=` usan el Chromium de Playwright y con `PW_BROWSER=firefox` o `webkit`, esos motores (`npx playwright-core install firefox webkit`).

## Estructura

```
src/engine/        Motor genérico (sin Phaser): ECS, rejilla, feromonas, entrada, guardado, rendimiento…
src/game/          Reglas del juego (sin Phaser): hormigas, defensas, oleadas, progresión, sesión de partida
src/presentation/  Phaser: escenas, vistas, interfaz, cámaras, adaptadores de entrada
src/data/          Contenido en JSON (hormigas, objetos, niveles, controles, textos en i18n/es.json)
tools/             Extracción de sprites, optimización de atlas, validación de datos, comprobación de la build
tests/             unit · sim (bot) · balance · perf · e2e (humo) · tools
docs/              Diseño, arquitectura, especificación de sistemas, decisiones (ADR) y estado
```

Empieza por `docs/PROJECT_STATUS.md` (qué está hecho y qué falta) y `docs/DECISIONS.md` (por qué).

## Publicar

`.github/workflows/pages.yml` despliega en GitHub Pages al subir a `main` si pasan todas las comprobaciones (actívalo en Settings → Pages → Source: GitHub Actions). La build usa rutas relativas (`base: './'`), así que la carpeta `dist/` también sirve tal cual en itch.io (súbela en un `.zip`). `.github/workflows/ci.yml` ejecuta las comprobaciones y las pruebas de humo en cada push y pull request.

## Arte y licencias

Todo el arte, los nombres y los niveles son originales del proyecto. Los recursos de partida están en `assets-src/originals/` (solo lectura); las herramientas escriben en `public/assets/`.

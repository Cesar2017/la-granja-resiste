# PROJECT_STATUS — La Granja Resiste

**Última actualización:** 2026-12-13 · **Fase actual:** 13 en curso (tareas 1–2 hechas: carga, CI, README; navegadores y móvil emulado); Fase 12 ✅ (3 tareas: guardado robusto; bot de balance por lotes y niveles ajustados; rendimiento medido y efectos adaptativos); Fase 11 ✅ (5 tareas: pantalla de ajustes; tutorial guiado; reasignar controles; mando; táctil y accesibilidad); Fase 10 ✅ (3 tareas: progresión por desbloqueos; niveles 2–5 equilibrados con el bot y filtro por lo desbloqueado; pantalla de niveles, «¡Nuevo!» en resultados, logros y dificultades); Fase 9 ✅ (3 tareas: cámaras con tomas, escenarios y entorno, minimapa y seguimiento de la Reina; Fase 8 ✅ cerrada con 12 objetos, 5 hormigas avanzadas, ladrona y reina; + mejoras de plantas: cultivos, 14 plantas por familias y selección de 7); siguiente: Fase 13 tarea 3 (pulido de textos y efectos), publicar en GitHub Pages (lo hace el usuario) y prueba con 3–5 personas.

## Resumen

| Fase | Estado | Notas |
|---|---|---|
| 0 Inspección y arquitectura | ✅ Terminada | Documentación creada. No se ha escrito código del juego. |
| 1 Base, escenas, tablero | ✅ Terminada | 177 pruebas unitarias + 48 comprobaciones de navegador. `npm run dev` muestra menú → tablero 5×9 → pausa |
| 2 Sprites y animaciones | ✅ Terminada | Atlas de 31 sprites, animación procedural, vistas, galería, desfile, ciclos de caminata y validación cruzada con los atlas. 251 pruebas + 48 + 13 de navegador. Única decisión abierta: ciclos `ants_walk` o sprite oficial en el tablero (ADR-028) |
| 3 Movimiento y feromonas | 🔄 En curso | **Tarea 1 ✅** `PheromoneField`, navegación, `TrailAuthor`, `LaneSpace`, `StateMachine`, `CommandQueue` (311 pruebas en total). Pendiente: hormigas + movimiento + `MatchSession` (tarea 2), vistas y panel de depuración (tarea 3) |
| 4 Defensas y colocación | ✅ Terminada | Tarea 1: datos, reglas y bloqueo headless. Tarea 2: entrada (clic, teclado, Mayús, derecho, arrastre ratón/táctil), Toolbar, fantasma, inspección. 400 pruebas + smoke4 19/19 |
| 5 Combate | ✅ Terminada | Tarea 1: `DamageResolver`, mordiscos, picotazo, muerte y migas. Tarea 2: estados, proyectiles con pools, 10 comportamientos de defensa, vistas de combate. 446 pruebas + smoke5 6/6 |
| 6 Economía y poderes | ✅ Terminada | Tarea 1: `Wallet`, coste de colocación, migas, 6 poderes con canon de esperas. Tarea 2: contador de granos, barra de poderes (clic, teclas, carril y casilla), tarjetas atenuadas, migas con el puntero. 485 pruebas + smoke6 17/17 |
| 7 Oleadas y avalanchas | ✅ Terminada (cierra M1) | Tarea 1: oleadas, avalanchas, director adaptativo, reglas, nivel 1 y bot (gana en ~5 min). Tarea 2: nivel en `GameScene`, `WaveMeter`, `GranaryBar`, aviso, resultados. Tarea 3: cámara «Plano del granjero» con mapa de calor (Tab o botón), workflow de GitHub Pages y nota de audio. 527 pruebas + smoke7 19/19 |
| 8 Hormigas avanzadas y Reina | 🔄 En curso | **Tarea 1 ✅** los 12 objetos de la hoja de diseño como datos (+ `scare` del espantapájaros y miel con rescate). Pendiente: cortadora, alada, excavadora, ácida, puente (tarea 2); ladrona, reina y `BehaviorTree` (tarea 3) |
| 9 – 13 | ⏳ Pendientes | |

## Recursos de arte

| Recurso | Estado |
|---|---|
| `C:/Users/HP/Downloads/imagenes base de juego de la granja.jpeg` | ✅ **Oficial**. 1600×533, 31 sprites estáticos (12 objetos, 9 hormigas, 6 poderes, granero, nido, grano y familia). Analizado en SPRITE_ANALYSIS. Se copia al repositorio en la Fase 2. |
| `C:/Users/HP/Downloads/Hoja de sprites del guerrero hormiga animado.png` | ❌ Descartada (estilo agresivo). ADR-023 |
| Losetas de terreno, fondos de escenario, proyectiles, partículas, rastro | No existen en la hoja → se generan por código en v1 (SPRITE_ANALYSIS §7) |

## Inventario actual del repositorio

| Ruta | Estado |
|---|---|
| `inicio.ts` | 🗑️ Eliminado (estaba vacío; el usuario lo autorizó) |
| `.claude/skills/la-granja-resiste/SKILL.md` | ✅ |
| `docs/*.md` (10 documentos) | ✅ |
| `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `index.html`, `src/main.ts` | ✅ Fase 1 |
| `src/engine/{core,world,grid,data,input,save}/*` | ✅ Fase 1 |
| `src/game/{content,input}/*`, `src/game/settings.ts` | ✅ Fase 1 |
| `src/presentation/*` (escenas, proyección, tablero, debug, entrada, UI mínima, i18n) | ✅ Fase 1 |
| `src/data/{terrain,balance}.json`, `src/data/input/*.json`, `src/data/i18n/es.json` | ✅ Fase 1 |
| `tools/data/validate-data.ts`, `tests/{unit,architecture,e2e}/*` | ✅ Fase 1 |
| `assets-src/`, `public/assets/atlases/`, `tools/sprites/`, `reports/sprites/` | Creados en la Fase 2 (tarea 1) |

## Bloqueos

Ninguno. Las preguntas de diseño Q1–Q10 se resolvieron con el criterio del arquitecto (ADR-025, delegado por el usuario). Los números marcados [prov] en GAME_DESIGN §11 se ajustan en la Fase 12 (balance).

## Fase 1: tareas

| # | Tarea | Estado |
|---|---|---|
| 1 | Proyecto Vite + TS strict + Phaser 3 + Vitest + zod + ESLint con fronteras; `engine/core` (GameClock, EventBus, Rng, Timers, ServiceRegistry, Logger, GameCore) + pruebas + prueba de arquitectura | ✅ 31 pruebas verdes; typecheck, lint y build limpios |
| 2 | `engine/world` (World, EntityId con generación, Pool) y `engine/grid` (Grid, terreno) + pruebas | ✅ 57 pruebas en total (26 nuevas); typecheck y lint limpios |
| 3 | `engine/data` (ContentRegistry, zod), `terrain.json`, `balance.json`, `tools/data/validate-data.ts` (`npm run validate:data`) | ✅ 79 pruebas en total (22 nuevas); `validate:data` verde y probado con datos rotos (exit 1) |
| 4 | `BoardProjection` (ida y vuelta) + escenas Boot/Preload/MainMenu/Game/Hud/Pause + `BoardView` + overlay F1 | ✅ 100 pruebas unitarias (21 nuevas) + 32 comprobaciones de navegador (`npm run test:smoke`) a 1280×720 y 1920×1080 |
| 5 | Núcleo de entrada (`engine/input`) + adaptadores + contextos `MainMenu`/`Gameplay`/`Pause` + SettingsStore + eliminar `inicio.ts` | ✅ 177 pruebas (77 nuevas) + 48 comprobaciones de navegador (ratón, táctil, teclado, foco) |

**Criterios de aceptación de la Fase 1** (DEVELOPMENT_PLAN): clic en casilla correcta a 1280×720 y 1920×1080 ✅ · clic en un botón del HUD no selecciona casilla ✅ · Esc pausa y reanuda ✅ · `engine/` sin imports de Phaser (prueba verde) ✅ · F1 muestra cuadrícula y coordenadas ✅ · `inicio.ts` eliminado ✅.

## Notas técnicas

- **Versiones:** Phaser fijado a `^3.90` (npm instala la 4 por defecto). Vite está en `^7`: bajé de Vite 8 al sospechar de él, pero el fallo era de la ruta (ver Windows). No se volvió a probar Vite 8; se deja 7 por ser la combinación verificada.
- **Windows:** ejecutar `npm test` desde **PowerShell o cmd** con la ruta `C:\...`. Desde Git Bash la ruta `c:/...` en minúscula hace que Vitest cargue dos copias de sí mismo y falle con "failed to find the current suite".
- **World:** `World<C>` es genérico; por defecto usa `Components` ([components.ts](../src/engine/world/components.ts)), que solo declara los componentes con tipos ya definidos (kind, lanePos, cell, health, armor, faction, tags, producer, pickup). Mover, ai, attacker, status y projectile se añaden en la fase que los necesite.
- **World.query** no tiene caché por firma (la spec la mencionaba): recorre el almacén más pequeño y devuelve un array nuevo. Es determinista (orden de inserción). Si el perfil de la Fase 3 (200 obreras ≤ 2 ms/tick) lo pide, se añade la caché.
- **EntityId:** 20 bits de índice y 11 de generación (la generación da la vuelta a las 2048 reutilizaciones de un mismo índice).
- **Grid** usa una interfaz `TerrainDef` propia; en la tarea 3 el esquema zod de `terrain.json` debe producir ese mismo tipo. `PlacementRules` queda para la Fase 4.
- **Datos (tarea 3):**
  - Capas: `engine/data` (Id/Ratio…, `ContentRegistry`, errores, provisionales) es genérico; `game/content` tiene `validateContent`/`loadContent`, el esquema de balance y `rawContent.ts` (JSON importado estáticamente para el navegador).
  - `validateContent` es pura y devuelve **todos** los errores a la vez (`{file, path, code, message}`); `loadContent` lanza `ContentValidationError`. La herramienta Node lee con `fs` (tolera BOM) y usa `tsx` (nueva devDependency, solo herramientas).
  - Esquemas `strictObject`: un campo con typo falla.
  - **Para añadir un JSON nuevo:** esquema → clave en `CONTENT` y `RawContent` → `validateContent` → `rawContent.ts` → lista `FILES` de `validate-data.ts`.
  - `npm run validate:data -- --report` lista los provisionales (hoy 5: piedra, charco, barro, surco y balance).
  - Terreno: los valores de `slow` (0.35) y `wetVariant` (0.5) del charco son **provisionales** (el diseño solo fija 40 % del aspersor y 50 % de la lluvia). Falta anotarlos en la tabla de GAME_DESIGN §11 cuando se usen (Fase 5/6).
  - La guardia de canon (`CANON_COSTS`/`CANON_COOLDOWNS`) llega con `defenses.json` y `abilities.json` (Fases 4 y 6).
- **Presentación (tarea 4):**
  - **Cómo verlo:** `npm run dev` → menú → Jugar → tablero 5×9 con terreno de prueba. Esc/P o el botón del HUD pausan; F1 (solo en dev o `?debug=1`) muestra cuadrícula, coordenadas y FPS.
  - **Proyección:** `LateralProjection` (puro, sin Phaser, testeado). Casilla de 120 px de ancho y carril de 74 px (120 × 0.62 redondeado a entero para evitar costuras). La conversión píxel→casilla tiene tolerancia `EPS` en las fronteras (con 74.4 px, la esquina exacta de una casilla caía en la anterior: lo encontró una prueba).
  - **Resolución:** el espacio del juego es siempre 1280×720; Phaser (`Scale.FIT`) convierte el puntero. Verificado en navegador a 1280×720 y 1920×1080: 45/45 casillas.
  - **UI y tablero:** `UiBlocker` guarda las zonas de la UI; el tablero lo consulta antes de interpretar un clic. No depende del orden de eventos entre escenas de Phaser.
  - **Hover por frame, no por evento:** tras pulsar el botón de pausa del HUD, Phaser descartaba el primer `pointermove` y el resaltado se quedaba sin actualizar. Ahora `GameScene.update` calcula la casilla con la posición del puntero.
  - **Datos de prueba:** `testTerrain.ts` reparte piedra, charco, barro y surco; se reemplaza por el terreno de cada nivel en la Fase 7. Los colores de `BoardView` son provisionales hasta las losetas de la Fase 2.
  - **Textos:** todos salen de `src/data/i18n/es.json` vía `t()`; una prueba comprueba que cada clave usada existe.
  - **Ganchos de prueba:** con `?test=1`, `window.__LGR_TEST__` expone `cellToScreen`, `selectedCell`, `hoveredCell`, `debugVisible`, `isPaused` y `contexts`.
  - **Prueba de humo:** [tests/e2e/fase1-smoke.mjs](../tests/e2e/fase1-smoke.mjs) (`npm run test:smoke`, 48 comprobaciones). Necesita el servidor (`npm run dev`) y Edge instalado; `BASE_URL` por defecto `http://localhost:5173`. Cubre ratón a 1280×720 y 1920×1080, Enter en el menú, táctil emulado (con control positivo del arrastre) y pérdida de foco. Se comprobó que la prueba de foco **falla** si se desactiva el manejador de `blur`. Añadió la devDependency `playwright-core` (ADR-008). Se sustituye por la suite completa en la Fase 11.
  - **Aviso del build:** Vite avisa de comentarios `@__PURE__` de zod que Rollup no interpreta. Es inocuo (solo quita el comentario) y el bundle pesa ~1.3 MB (365 KB gzip).
- **Entrada (tarea 5):**
  - **Flujo:** adaptador (DOM) → `RawInput` → `ActionMapper` (asignaciones + contexto) → `InputConflictResolver` → `ActionDispatcher` → manejadores de `game/input/farm-actions.ts`. `UniversalInputManager.pump` se llama una vez por frame en `POST_STEP`. Decisión en **ADR-026** (DOM en vez de los plugins de escena de Phaser, que se pausan con la escena).
  - **Contextos:** `MainMenu` (modal), `Gameplay` y `Pause` (modal). Las escenas reinician o apilan contextos; `Pause` bloquea el tablero y cancela lo que estuviera pulsado (regla 5). Esc = `CANCEL` (sin colocación activa, pausa), P = `PAUSE`, F1 = `DEBUG_TOGGLE`, clic izquierdo o tap = `SELECT`, Enter = `CONFIRM`.
  - **Clic derecho = `CANCEL` aún no está asignado:** pausaría la partida; se añade en la Fase 4, cuando haya una colocación que cancelar.
  - **Datos de entrada:** `src/data/input/{input-actions,input-contexts,keyboard-mapping}.json`, validados con zod y con referencias cruzadas (acciones existentes, `reinterpret` coherente, conflictos de asignación por contexto). `keyboard-mapping.json` contiene también ratón y gestos; `controls.json`, `gamepad-mapping.json`, `touch-layout.json` y `accessibility.json` llegan en la Fase 11.
  - **Pendiente a propósito:** del `GestureRecognizer` solo están tap, long press y drag (faltan doble toque, swipe y pinch: Fase 11); sin `ControlProfileManager`, `AccessibilityManager`, `InputRecorder` ni gamepad (Fases 11 y 12); el contexto no modal con `blocks` (CAMERA_PAN bloqueado en `ObjectPlacement`) se añade en la Fase 4.
  - **Ajustes:** `SettingsStore` (genérico, `engine/save`) con carga principal → copia `:bak` → valores por defecto, relleno de campos nuevos con los valores por defecto y guardado verificado. Se carga en `Boot` (si `localStorage` está bloqueado usa memoria y avisa). Aún no hay pantalla de ajustes (Fase 11); las migraciones llegan en la Fase 12.
  - **Hallazgo de pruebas:** un test falló porque mi colector no declinaba el evento y «consumía» antes que los manejadores reales: confirma que el despachador entrega al primero que consume.
- `GameCore.boot` es síncrono (la spec decía `async`); pasará a async cuando haya carga real en Boot (la carga de ajustes ya es asíncrona y se espera en `BootScene`).
- `EventBus.queue` durante un `flush` se entrega en el **siguiente** flush (evita bucles infinitos).
- `GameClock.step()` es quien avanza `time`/`tick`; `advance()` solo calcula ticks y alpha.

## Siguiente tarea recomendada

**Fase 8, tarea 2 — hormigas avanzadas (solo datos + comportamientos):** `cortadora` (inmune a daño `frontal`; la catapulta la daña y la gallina no), `alada` (capa `air`; solo la tocan el gato y las abejas), `excavadora` (se entierra bajo **solo** el primer obstáculo), `ácida` (ataque a distancia 2 casillas, ×3 a `inflamable`), `puente` (inmune a charcos; 3 juntas forman puente). Una prueba de simulación por tipo con su contraestrategia (`DEVELOPMENT_PLAN.md` Fase 8). Hay que registrar los comportamientos en `KNOWN_BEHAVIORS` (`schemas/ants.ts`) y `game/ants/behaviors.ts`, sin tocar `src/engine/` salvo con ADR. **Tarea 3:** `ladrona` (BFS al molino más cercano, roba con `Wallet.take`, suelta migas al morir) y `reina` (`BehaviorTree` mínimo, reescribe rastros cada 20 s exactos, pone obreras). Pendientes abiertos: alcance de la gallina (ver ADR-035), `not_in_loadout` (Fase 10), `cooldown` de colocación sin usar, charcos llenos con `wet` (Fase 9), vista propia de proyectiles, ayuda táctil de la Mano de la abuela, audio (`docs/AUDIO.md`), activar Pages y subir a git.

### Fase 8 · tarea 2 — hormigas avanzadas (ADR-043)
- Cortadora, alada, excavadora, ácida y puente en `ants.json` con las cifras del diseño; ganchos `onCreate`/`update` por tipo y `AntBehaviorSystem`. Terreno lento aplicado de verdad (charco y barro frenan a las terrestres; la puente lo ignora y 3 juntas hacen pasarela).
- Pruebas de contraestrategia (`HormigasAvanzadas.test.ts`): gallina y abejas no dañan a la cortadora y la catapulta sí; la alada pasa fardos y charcos y solo caen ante gato, abejas y la púa al aire; la excavadora cava solo el primer obstáculo; la ácida hace ×3 a inflamables a 2 casillas; la puente ignora barro y trampa. Sin cambios en `src/engine/`.
- Pendiente (tarea 3): ladrona y reina (BehaviorTree). Ninguna oleada usa aún estas hormigas (niveles, Fase 10). Sin arte propio para el escupitajo ácido (círculo de color) ni `wetVariant` de la lluvia.

### Fase 13 · tarea 2 — Firefox, WebKit y móvil emulado (ADR-061)
- **Resultado de las 22 pruebas de humo** (`npm run test:smoke:all`, `PW_BROWSER=firefox|webkit`): Chromium (Edge) todas; **Firefox** todas salvo una comprobación omitida a propósito; **WebKit** todas con los límites de más abajo. No salió ningún fallo del juego en los tres motores.
- **Arreglo real:** los botones táctiles medían 32 px reales en un móvil de 412 px de alto (64 px del juego × escala 0,5). `HudScene` calcula ahora el lado según la escala de la pantalla para que midan ≥ 48 px reales y se regeneran al girar o redimensionar.
- **Móvil emulado:** `npm run test:smoke22` (Pixel 7 con Chromium y iPhone 14 con WebKit, horizontal, toques reales): el lienzo cabe en 16:9, «Jugar» entra, botones ≥ 48 px, + acerca, carta y casilla colocan.
- **Herramientas de prueba:** `tests/e2e/launch.mjs` (`touchSession` imita CDP con `PointerEvent` de tipo toque en Firefox y WebKit; `SLOW` multiplica las esperas en WebKit).
- **Límites:** (1) el WebKit de Playwright en Windows dibuja por software a 5–8 FPS: la simulación va a cámara lenta (por diseño, máx. 5 ticks por frame) y los umbrales de FPS se rebajan; **no es Safari de verdad** ni se probó en iOS. (2) El arrastre táctil de una carta se omite fuera de Chromium (necesita eventos `touch*` reales). (3) Los botones «Plano» y «Pausa» del HUD miden 24 px reales en un móvil pequeño: **no cumplen 48 px** (pendiente: ampliar el área táctil). (4) Móvil emulado ≠ teléfono real. (5) El CI de GitHub sigue sin ejecutarse.

### Fase 13 · tarea 1 — carga, CI y README (ADR-060)
- **Carga:** antes de la tarea el menú tardaba **12,8 s** en una «4G rápida» simulada (9 Mbit/s, 170 ms) con 11,3 MB. Ahora **2,9 s** con 0,5 MB: el manifiesto separa `game` (todas las imágenes de la partida) y `fiero` (la hoja alternativa), y `LoadingScene` + `startWithAssets` los cargan al pulsar «Jugar» (o entrar a la galería) con barra de progreso: **7,2 s** y 7,8 MB más. Los 4 atlas PNG antiguos pasaron a WebP (3,9 → 1,1 MB) con `tools/assets/optimize-atlases.ts`. `dist/` pesa **10 MB** (límite 15; `npm run check:build`).
- **Medida:** `npm run test:smoke21` (sirve `dist/` con gzip, limita la red por CDP; exige menú ≤ 5 s y partida ≤ 10 s).
- **CI:** `.github/workflows/ci.yml` (typecheck, lint, datos, pruebas, build, tamaño y, en otro job, las pruebas de humo en Chromium, Firefox y WebKit; los dos últimos avisan pero no bloquean porque aún no se han ejecutado) y `pages.yml` con `check:build`. `tests/e2e/launch.mjs` elige el navegador (`PW_BROWSER`, `PW_CHANNEL`) y `npm run test:smoke:all` las ejecuta todas.
- **README.md** nuevo: cómo jugar, comandos, estructura y publicación.
- **Límites:** los workflows no se han ejecutado en GitHub (no hay remoto desde aquí); las pruebas de humo no se probaron en Firefox/WebKit ni en móvil emulado; la carga de la partida (7,2 s) supera los 5 s si se cuenta como «primera carga»; ya no hay atlas en `core`, así que cualquier escena nueva con imágenes debe entrar con `startWithAssets`; si se vuelven a ejecutar `sprites:extract*` hay que repetir `optimize-atlases`.

### Fase 12 · tarea 3 — rendimiento (ADR-059)
- `engine/perf`: `Profiler` (tiempo por sistema y tick, ventana con `reset`), `FrameStats` (anillo de 240 frames: media, p95, FPS) y `FxBudget` (escala de efectos 100/60/30/10 % según el p95, con histéresis y 1 s de espera). `MatchSession` acepta un `profiler` opcional (mismo hash con y sin él: probado).
- `GameScene` mide cada frame, alimenta el `FxBudget` cada 0,5 s y lo pasa a `CombatLayer` (tope de textos/bocanadas flotantes). Con `?perf=1` o en depuración activa el Profiler y el panel F1 muestra «frame p95», la escala de efectos y los 3 sistemas más caros. Hook `perf.*` en `__LGR_TEST__`.
- **Medido:** escenario de estrés (45 defensas + 200 hormigas, `tests/perf/stress.test.ts`): **0,8 ms por tick** de media (presupuesto 4 ms); el sistema más caro es `defense` (0,26 ms), seguido de `laneIndex` y `projectile`. En el navegador (`npm run test:smoke20`, sin GPU: dibujo por software) con 45 defensas y ≈ 180 hormigas simuladas + 100 vistas extra: p95 de frame **20–27 ms** y el presupuesto de efectos baja solo al 10–30 %.
- **Límites:** el objetivo «p95 ≤ 16,6 ms» **no está verificado en un equipo con GPU** (el navegador sin cabeza dibuja por software; el smoke solo exige ≤ 50 ms). No hay un sistema de partículas (solo textos y bocanadas flotantes, que son lo que el presupuesto reduce) ni se llegó a 100 proyectiles simultáneos (el estrés da ≈ 17). Las 4 cámaras del estrés no se midieron aparte. No hay culling de vistas fuera de cámara. `maxParticles` de `balance.json` sigue sin usarse.
- Pruebas: `perf.test.ts` (8), `stress.test.ts` (3) y `test:smoke20` (5/5).

### Fase 12 · tarea 2 — balance por lotes (ADR-058, informe en `docs/BALANCE_REPORT.md`)
- `tests/sim/bot.ts` gana **pericia** (`perfecto` = el de siempre, `medio`, `torpe`: fallos reproducibles con `Rng`) y **dificultad**; `tests/balance/run-balance.ts` juega N partidas por nivel y resume victorias, duración y granero.
- Con el bot medio en Normal (200 partidas): 78,5 % / 66 % / 78,5 % / 60 % / 71 % (objetivo 60–80 %). Para lograrlo se tocaron los datos de los niveles 1, 2, 4 y 5 (ver el informe). `levelsBot.test.ts` admite ahora hasta 420 s.
- Pruebas: `tests/balance/balance.test.ts` (reproducibilidad, perfecto ≥ medio ≥ torpe, tranquila ≥ normal ≥ tormenta en un nivel).
- **Límites:** el bot no es una persona; las dificultades tranquila/tormenta no se ordenan bien en los niveles 4–5 (`waveBudgetMul` no escala avalanchas); niveles 1, 2 y 4 superan los 6 min con el bot perfecto; no se hicieron las 1000 partidas por nivel (200); ningún `provisional` retirado (falta validación humana, Fase 13).

### Fase 12 · tarea 1 — guardado robusto (ADR-057)
- `engine/save/migrations.ts`: `migrate` (pasos puros `v(n)→v(n+1)`; sin versión, versión **futura** o paso que falta → error sin lanzar), `canonicalJson` y `checksum` (FNV-1a). `SettingsStore` (que guardan ajustes y avance) acepta `{version, migrations}`, escribe `_sum` en cada guardado y, al cargar, rechaza lo que no cuadra; un guardado sin `_sum` (anterior) se acepta.
- Recuperación: principal → copia `:bak` → valores de fábrica. Lo que no se pudo leer se guarda aparte en `<clave>:corrupt` (una sola vez) y `loadStatus` (`default|ok|migrated|backup|reset`) permite avisar: avisos en pantalla (`saveNotices.ts`) si se recuperó la copia, si se empezó de cero o si el navegador no deja guardar.
- Pruebas: `migrations.test.ts` (11: cadena v1→v3 con un esquema de ejemplo, versión futura no se pisa, suma alterada → copia) y `npm run test:smoke19` (5/5: ajustes dañados con copia, versión 99, sin guardado).
- Hoy ambos esquemas siguen en versión 1 (sin migraciones reales: el mecanismo está listo y probado). **No se hizo:** guardar al cerrar (`pagehide`: ya se guarda en cada cambio, sin nada pendiente), IndexedDB (no hay repeticiones ni historial), exportar/importar guardado.

### Fase 11 · tarea 5 — táctil y accesibilidad (ADR-056)
- **Pinza de dos dedos:** `GestureRecognizer` emite `pinchStart/pinch/pinchEnd` (escala, desplazamiento del punto medio) cuando dos dedos bajan sin arrastrar; anula los toques de ambos y un tercer dedo se ignora. `PointerAdapter.onPinch` → evento `input/pinch` del juego → `GameScene` hace zoom y paneo en la vista lateral. Una pinza que empieza sobre un botón no mueve la cámara.
- **Botones táctiles generados:** `engine/input/ControlLayoutGenerator` (puro) coloca una columna centrada en el borde de la mano dominante, lado ≥ 48 px, sin solaparse ni salirse. `HudScene` dibuja **+**, **−** y **✕** (solo con un objeto elegido) y los registra en `UiBlocker`; salen con pantalla táctil (`pointer: coarse`), tras tocar la pantalla o con `?touch=1`.
- **Accesibilidad** (`engine/input/AccessibilityManager` puro + `presentation/accessibility.ts`): tamaño de texto (normal ×1, grande ×1,2, muy grande ×1,4: el filtro envuelve `scene.add.text` y, al cambiarlo, Ajustes reinicia la escena), filtro de daltonismo (protanopía, deuteranopía, tritanopía con matrices de color sobre todas las cámaras; solo WebGL) y **modo zurdo** (botones táctiles a la izquierda). Los tres están en Ajustes (campos nuevos con valor por defecto: los guardados antiguos cargan igual).
- Pruebas: `GestureRecognizer.test.ts` (+4 de pinza), `touchAccessibility.test.ts` (diseño táctil y accesibilidad) y `npm run test:smoke18` (17/17: botones, ✕, pinza con eventos táctiles reales por CDP, zurdos, ratón sin botones, ajustes guardados y filtro aplicado). Smokes 14 y 16 con las coordenadas nuevas de Ajustes.
- **Límites conocidos:** las pistas de Ajustes no crecen con el texto (para no pisarse); algunas etiquetas fijas (cartas, tarjetas de nivel) pueden quedar justas en «muy grande»; las cámaras creadas después de crear la escena (p. ej. minimapas) no llevan el filtro; no hay joystick virtual (decisión de diseño); no se probó en un dispositivo táctil real; sin doble toque ni deslizamiento.

### Fase 11 · tarea 4 — mando (ADR-054)
- **Jugar con mando estándar:** cruceta o stick izquierdo = cursor de casillas (con repetición al mantener), **A** coloca/selecciona/acepta, **B** cancela (sin nada que cancelar, pausa), **Start** pausa, **Back** cambia al Plano, **LB/RB** recorren la barra de objetos, **X/Y/LT/RT** = poderes 1–4, **R3** quita el objeto inspeccionado. `src/data/input/gamepad-mapping.json` (validado: acciones existentes, solo controles `Pad:*`, sin conflictos tras mezclarlo con el teclado).
- **Menús con mando o flechas:** `MenuNavigator` (foco blanco + A/Intro) en el menú, niveles, ajustes, resultados, pausa y selección de objetos (cuadrícula; baja hasta «Volver» y «Comenzar»). B/Esc vuelve atrás donde tiene sentido. El menú principal acepta ahora CANCEL y las 4 direcciones; la pausa, las 4 direcciones.
- Código: `engine/input/GamepadTracker` (puro: botones estándar → pulsar/soltar, stick con zona muerta, repetición de direcciones) y `mergeMappings`; `presentation/input/GamepadAdapter` (sondeo de `navigator.getGamepads`, solo mapeo estándar, suelta todo al desconectarse).
- Pruebas: `gamepad.test.ts` (11) y `npm run test:smoke17` (7/7 con un `getGamepads` simulado: menú → nivel → molino con cursor → pausa). No se probó con un mando físico.
- **Cierre de pendientes del mando:** (1) poderes 5 y 6 con el **stick derecho ←/→** (el stick derecho ↑/↓ = zoom); `CAMERA_ZOOM_IN/OUT` son acciones nuevas y también valen con `+`/`−` del teclado (zoom por teclas, pendiente de la Fase 9). (2) Controles → pestaña **Mando**: reasigna los botones (A, B, Start, Back, cruceta, LB/RB, poderes 1–4, quitar objeto); rechaza un botón que ya usa otra acción del mismo contexto. (3) La pantalla de Controles se maneja con el mando (cruceta, A, B). (4) Avisos «Mando conectado/desconectado» y «no usa el mapeo estándar» (`ui/Toast`, HTML). (5) La ayuda del menú y de la selección de objetos cambia entre teclado y mando según el último dispositivo usado.
- Pruebas: `gamepad.test.ts` (16) y smoke17 ampliado (12/12: zoom con el stick, reasignar L3 como «Aceptar» y aviso de mando no estándar).
- Aún sin hacer: paneo con mando (solo zoom; con zoom la vista queda centrada), vibración, iconos gráficos de botones (la ayuda es texto), stick como cursor analógico.

### Fase 11 · tarea 3 — reasignar controles (ADR-053)
- Ajustes → **Controles**: 22 filas (pausa, plano, confirmar, cancelar, quitar, cursor ×4, objetos 1–7, poderes 1–6). Clic en la tecla y pulsa la nueva; Esc cancela, las teclas modificadoras no se pueden asignar y una tecla que ya usa otra acción en el mismo contexto se rechaza con aviso («“Tab” ya la usa “Plano / vista lateral”»). «Restablecer controles» lo devuelve todo.
- `engine/input/ControlProfileManager` (puro): perfil por defecto + **delta** del jugador (`settings.input.bindingsDelta`), `rebind`/`reset`/`load`/`conflictWith`; `ActionMapper.setMapping` y `InputSystem.applyProfile` aplican el cambio en vivo (cancelan lo pulsado y actualizan las teclas capturadas). Al arrancar se carga el delta guardado (no en pruebas de navegador). Un delta viejo con acciones desconocidas o en conflicto se ignora sin romper nada.
- Pruebas: `ControlProfileManager.test.ts` (13) y `npm run test:smoke16` (3/3; capturas en `reports/phase11`).
- Pendiente: reasignar el ratón y los botones del mando (llega con el mando), segundas teclas de acciones con varias (Intro numérico, Retroceso), perfiles múltiples con nombre (hoy: por defecto + el del jugador) y perfil de accesibilidad (zurdo, una mano).

### Fase 11 · tarea 2 — tutorial guiado (ADR-052)
- La primera vez que se juega el **Huerto de mañana** sale un globo abajo con 5 pasos («1/5 …»): poner un molino, una gallina, una línea de tiza, recoger migas y la avalancha final. Avanza al colocar el objeto pedido (aunque se ponga antes de tiempo) o pasados unos segundos; **Saltar tutorial** lo cierra. Al terminar o saltar se guarda `settings.tutorial.done`; Ajustes → «Ver el tutorial otra vez» lo reactiva.
- Datos: `src/data/tutorial.json` (esquema `schemas/tutorial.ts`, validado: nivel y objetos existen y están en el nivel). Lógica pura `game/tutorial/TutorialFlow.ts`; el globo vive en `HudScene`. En pruebas de navegador no sale salvo con `?tutorial=1`.
- Pruebas: `TutorialFlow.test.ts` (5) y `npm run test:smoke15` (5/5, captura `reports/phase11/tutorial.png`).
- Pendiente: flechas/resaltado sobre la carta o casilla pedida, bloqueo de contexto por paso (hoy el jugador puede hacer cualquier cosa), pasos del plano y del rastro de feromona, tutorial de los niveles siguientes.

### Fase 11 · tarea 1 — pantalla de ajustes (ADR-051)
- Menú → **Ajustes**: «Menos movimiento de cámara» y «Ojo de hormiga» (Sí/No, se guardan al instante con `SettingsStore`; la partida los lee en vivo) y «Reiniciar progreso» con confirmación a la segunda pulsación. Sin controles de audio (no hay sonido, decisión del usuario).
- El ajuste `autoCollectCrumbs` del esquema no se muestra: recoger migas con el cursor ya es el comportamiento por defecto con ratón, así que un interruptor sería falso. Queda en el esquema por compatibilidad.
- Prueba: `npm run test:smoke14` (3/3, capturas en `reports/phase11`). La galería de depuración bajó del y=500 al 570 del menú (smoke 2 ajustado). 671 pruebas; smokes 1–14 verdes.
- **Plan de la Fase 11** (una tarea por ejecución): 2 tutorial · 3 reasignar controles y perfiles · 4 mando (gamepad) · 5 táctil (layout generado, zoom/paneo) y accesibilidad (daltonismo, tamaño de texto). Pendiente de la 1: ajustes accesibles desde la pausa.

### Fase 10 · tarea 3 — pantalla de niveles, «¡Nuevo!», logros y dificultades (ADR-050)
- **Jugar** abre la pantalla de niveles: 5 tarjetas con candado, estrellas, mejor tiempo y botón Jugar/Repetir; botón de dificultad (Tranquila · Normal · Tormenta) y resumen de estrellas y logros. El nivel elegido se guarda en el registro de Phaser (`chooseLevel`); `?level=<id>` lo fuerza en depuración y pruebas.
- Resultados: lista lo desbloqueado ahora («¡Nuevo! Guisante lanzador, …»), los logros ganados y el botón **Siguiente nivel** (solo tras una victoria y si existe).
- `difficulty.json` (esquema estricto: solo `waveBudgetMul` y `startingGrainsMul`, nunca vida ni velocidad; `normal` debe valer 1 y 1) y `achievements.json` (7 logros por estadística y umbral). El avance guarda dificultad, logros y estadísticas (`wins`, `antsDefeated`, `crumbs`, `flawlessWins`, `threeStarWins`, `levelsWon`); los guardados antiguos siguen cargando.
- Pruebas: `DificultadLogros.test.ts` (11) y `npm run test:smoke13` (7/7, capturas en `reports/phase10`). **671 pruebas**; smokes 1–13 verdes; build ✓.
- Pendiente: nombres e iconos propios de los niveles (hoy usa el nombre del escenario), logros sin icono, logros ligados a eventos de partida (p. ej. desvíos con tiza), recorrido 1→5 jugado por una persona, reiniciar progreso en pantalla (Fase 11), integrar las hormigas del jeep y las avanzadas (jefes de los niveles 4–5).

### Fase 10 · tarea 2 — niveles 2–5 equilibrados y filtro por lo desbloqueado (ADR-049)
- Guiones de los niveles 2–5 reescritos y equilibrados con el bot (`tests/sim/bot.ts`, una estrategia por nivel): las 4 victorias en 240–360 s con las semillas 1–3 (`tests/sim/levelsBot.test.ts`; herramienta `npx tsx tests/sim/run-levels.ts [niveles]`). La cortadora aparece desde el nivel 3 (no el 2) y la catapulta se desbloquea al ganar el nivel 2.
- `currentLevel` filtra objetos y poderes del nivel por lo desbloqueado (en `?test=1` y con `?unlockAll=1` en depuración se usa el nivel completo); `?level=<id>` elige nivel en depuración y pruebas. Con 6 objetos iniciales el nivel 1 ya no muestra la pantalla de selección.
- **660 pruebas**; smokes 1–12 verdes; build ✓.
- Pendiente (tarea 3): pantalla de niveles, «¡Nueva planta!», logros, dificultades.

### Fase 10 · tarea 1 — progresión por desbloqueos (ADR-048)
- `progression.json`: empiezas con 6 objetos + lluvia; ganar cada nivel da 3–7 objetos y un poder (31 objetos y 6 poderes alcanzables, validado). `engine/progression` (genérico, inmutable) + `ProgressService` (guarda `lgr:progress`, se recupera de guardados corruptos o antiguos con `reconcile`). La partida registra la victoria del nivel (estrellas, récords, desbloqueos); el modo libre y las derrotas no cuentan.
- Cuatro niveles borrador 2–5 (escenario, abilities acumuladas, avalanchas finales de la tabla; el 5 termina con la Reina).
- Pruebas: `tests/unit/progression/*` (20) y `npm run test:smoke12` (9/9). **655 pruebas**; smokes 1–12 verdes; `validate:data` incluye progression y los 5 niveles.
- **Aún no hecho (tarea 3):** no hay selección de niveles, ni «¡Nueva planta!» en resultados, ni logros ni dificultades.

### Fase 9 · tarea 3 — minimapa del nido y seguimiento de la Reina (ADR-047)
- Minimapa en la esquina inferior izquierda (maqueta del túnel con una cámara por segmento del guion, la actual pulsa, y puntos-hormiga que marchan) y cámara de la Reina en la derecha (`startFollow`, zoom 1,7, solo si hay Reina). Ambas se ocultan con el plano abierto; el minimapa solo existe en un nivel.
- Pruebas: `tests/unit/cameras/nestMap.test.ts` (5) y `test:smoke10` ampliado (21/21). **635 pruebas**; smokes 1–11 verdes; capturas `minimapa.png` y `camara-reina.png` en `reports/phase9`.
- **Cierre de la Fase 9** (sin audio, decisión del usuario): faltan por ahora los fondos de arte de los escenarios, el efecto de lluvia con partículas de arte y el audio de ambiente. Pendientes menores: ajuste en pantalla de `antEyeCamera` y zoom/paneo táctil o con teclas (Fase 11), frases de la reina sin cámara en un nivel real (Fase 10).
- Incidencia: una sustitución con PowerShell estropeó las tildes de `GameScene.ts` y se reparó (usar Python o Edit para editar archivos con acentos, no `Set-Content`).

### Fase 9 · tarea 2 — escenarios y entorno (ADR-046)
- `scenarios.json` con los 5 escenarios (luz, clima, faroles, paleta) y referencia cruzada desde los niveles. Entorno de vista: tinte día/noche, 3 faroles parpadeantes en el establo, lluvia con gotas y charcos llenos. `?scenario=<id>` (depuración) permite verlos todos; el nivel 1 usa `huerto_manana`.
- Simulación: la lluvia del escenario deja `wet` toda la partida, el poder lluvia también y no la apaga; `wetVariant` aplicado de verdad (charco y barro frenan 0,5 con lluvia, cierra el pendiente de ADR-043).
- Pruebas: `Escenarios.test.ts` (8), `environment/look.test.ts` (5) y `npm run test:smoke11` (16/16: los 5 escenarios, lluvia del poder, 5 reinicios con texturas estables). **630 pruebas**; smokes 1–11 verdes; capturas en `reports/phase9`.
- Pendiente de la fase: minimapa del nido y seguimiento de la reina (tarea 3). Sin fondos de arte (colores provisionales), sin audio, sin niebla ni viento. Los niveles 2–5 son de la Fase 10 (hoy solo existe el escenario).

### Fase 9 · tarea 1 — cámaras (ADR-045)
- `cameras/shots.ts` (cola de prioridades, curvas y límites, puro) + `CameraDirector` ampliado: **ojo de hormiga** en el aviso de la avalancha final (2 s), **foto de la victoria** (zoom + giro leve, resultados a los 2,8 s), **sacudida** al dañarse el granero, **zoom** con la rueda (0,8–1,6) y paneo con el botón central. Ajustes: `reduceCameraMotion` quita todo y `antEyeCamera` solo el ojo.
- La entrada se calcula con la cámara deshecha (`getWorldPoint`) y la barra de objetos/poderes/panel los dibuja una cámara fija, así las tomas no los mueven.
- Pruebas: `tests/unit/cameras/shots.test.ts` (8) y `npm run test:smoke10` (15/15; `SHOTS=1` guarda capturas en `reports/phase9`). **617 pruebas**; smokes 1–10 verdes.
- Pendiente de la fase: escenarios (5) y entorno (día/noche, lluvia con `wet`, faroles), minimapa del nido, seguimiento de la reina. Sin audio (decisión del usuario). Sin opción de ajustes en pantalla para `antEyeCamera` (Fase 11) ni zoom táctil.

### Fase 8 · tarea 3 — ladrona y reina (ADR-044)
- `BehaviorTree` mínimo en `src/engine/ai/` (condition/action/selector/sequence). Ladrona: BFS al molino más cercano rodeando muros, roba 25 granos con `Wallet.take`, huye al nido y, si muere, suelta el botín como migas. Reina (3000 PV, inmune a aturdir y al ventilador): reescribe los rastros cada 20 s exactos y pone 2 obreras cada 12 s.
- Pruebas: `LadronaReina.test.ts` y `tests/unit/ai/BehaviorTree.test.ts`. Pendiente: arte/clips de huida y de la reina, oleadas que las usen (Fase 10), cámara de la reina (Fase 9), `wetVariant`.

### Hojas de plantas v2 (ADR-041)
- El usuario sustituyó las hojas por 29 hojas nuevas en `assets-src/originals/plantas/` (una por planta, PNG con alfa). Nuevo extractor por detección de dibujos y **19 atlas** `pl_*.webp` (6,7 MB). Plantas que disparan: reposo, ataque, desgaste (sana/dañada/muy dañada, también al atacar) y derrota; productoras con balanceo de 12 fotogramas y producir con brillo (sin marchitarse); muros con 6 pasos de desgaste y restos; explosivas con planta y explosión escalada al radio; proyectiles animados con impacto; semilla dorada de la hoja de proyectiles.
- **Cactus tirador (ADR-042):** escupe `pua` al frente a las terrestres y `pua_alta` hacia arriba a las aladas (solo las golpea a ellas); sin hormigas aladas aún en los datos.
- Pendiente: flor de miel sin hoja nueva, cargar solo los atlas del nivel, retrasar visualmente la semilla hasta el brillo máximo.

### Ajustes tras revisar las propuestas (ADR-040)
- Armadura **porcentual** (calabaza 30 %, batata 40 %, yuca 50 %, repollo 60 %, cactus 20 %) vía `resist`, sin tocar el motor. Frijol: disparo doble (`burst: 2`, coste 175), retirado del nivel 1 (22 objetos). Hojas de plantas regeneradas desde los **PNG con alfa** (`background.native`), sin halos. Selección: solo ratón y táctil por ahora. Pruebas 572/572 y 9 smokes verdes.

### Mejora (hecha): 14 plantas por familias y selección de 7 (ADR-039, `docs/PROPUESTAS_DISENO.md` P4–P7)
- Tres hojas nuevas del usuario → atlas `plantas_distancia` (50), `plantas_insitu` (50) y `plantas_defensa` (40) con `npm run sprites:extract-plants` (ahora procesa las 4 hojas de plantas; JPEG con fondo `#15181d`).
- **14 objetos** (todos provisionales, etiqueta `cultivo`): 5 a distancia con proyectil propio y sprite, 5 en el sitio (carnívora que digiere 20 s, cactus de púas, tomate bomba, patata mina que tarda 10 s en armarse, diente de león con esporas) y 4 muros con **armadura** (en porcentaje, ADR-040: calabaza 30 %, batata 40 %, repollo 60 %, yuca 50 %). Comportamientos nuevos `thorns` y `explode`; `pouncer` gana `digest`; estado `burn`.
- Vista: desgaste por vida (`wear`: los muros se roen en 7 pasos), estados de acción por evento `defense/acted`, restos al caer o explotar, proyectiles con sprite.
- **Selección de 7:** `LoadoutScene` entre el menú y la partida (23 objetos en el nivel 1, se llevan 7; el orden es el de las teclas; se guarda en ajustes). La barra del juego lleva solo los elegidos.
- Único cambio en `src/engine/`: componente `fuse` (3 líneas, ADR-039). `armor` de los datos ahora se aplica de verdad.
- Pruebas: `Plantas.test.ts` (20: catálogo, armadura, cada comportamiento y la selección), 3 de datos actualizadas → **571 pruebas**; smoke8 11/11 (con `?loadout=`), **smoke9 10/10** (selección con clics, colocación, desgaste, explosión); smokes 1–7 sin cambios. typecheck, lint, validate:data y build limpios.
- Pendiente de decisión del usuario: ver P5 (frijol/guisante repetidos, armadura plana o porcentaje, carnívora y jefes) y P7 (arte).

### Mejora (hecha): cultivos que dan semillas (ADR-038, `docs/PROPUESTAS_DISENO.md`)
- Hoja `plantas-sprite-cultivos-semillas.png` → atlas `plantas_cultivos` (36 fotogramas) con `npm run sprites:extract-plants`. 5 objetos `planta_*` (etiqueta `cultivo`, valores **provisionales**) en el menú; el nivel 1 ofrece ahora 9 objetos; tecla 9. Surco ×1,5 para cultivos (cierra Q3).
- Semilla dorada que vuela al contador de granos al producir (`SeedFlight`), clip `produce` al producir/disparar, `boardScale` por personaje.
- Barra de objetos adaptable (tarjetas 66–116 px) y barra de poderes a su derecha (ahora con 7 tarjetas como máximo, ver ADR-039).
- Pruebas: `Cultivos.test.ts`, `plant-sheet.test.ts`, smoke8 (11 comprobaciones); ajustados los tests de catálogo/nivel/atlas. **551 pruebas**, smoke 48/14/10/19/6/17/19/11 verdes; typecheck, lint, validate:data y build limpios.
- Pendiente de decisión del usuario: nivel 1 con 9 objetos, alcance de la gallina, fotogramas de golpeada/muerta, sprite del proyectil del frijol (ver PROPUESTAS_DISENO).

### Fase 8, tarea 1 (hecha): los 12 objetos como datos
- `defenses.json` pasa de 4 a **12 objetos** con el coste canónico (guardia `CANON_COSTS`): espantapájaros, panal de abejas, aspersor, charco de barro, trampa de miel, catapulta de calabazas, gato del granero y ventilador de establo, con sus textos en `es.json`. Todos los valores de vida y parámetros son **provisionales**. Los que tienen vida bloquean (se muerden); charco, miel y tiza no.
- Comportamiento nuevo `scare` (espantapájaros, ADR-037): las hormigas con etiqueta `obrera` que lo muerden retroceden 1 casilla; la recarga es **por hormiga** (6 s) mediante el estado marca `scared` (nuevo en `status-effects.json`), sin tocar `engine/`. El soldado no se asusta.
- La trampa `trap` gana `holdUntilRescue` (miel): retiene a la primera hormiga hasta que otra llega a su casilla; entonces la suelta y la trampa se consume. Si la presa muere, la trampa queda libre. Cierra el pendiente `hold_until_rescue`.
- Barra de objetos: los del nivel (en modo libre, los del nivel 1; `?defs=all` en depuración muestra hasta 8). Cada nivel decide su lista (la selección de objetos llega en la Fase 10).
- Pruebas: `Phase8Defenses.test.ts` (11: catálogo y textos, susto y recarga, solo obreras, charco 3 s una vez, miel con rescate y con muerte, ventilador cada 10 s solo en su carril, aspersor, panal y catapulta) → **538 en total**; smoke 48/14/10/19/6/17/19 y el bot del nivel 1 siguen igual. typecheck, lint, validate:data y build limpios. No se tocó ningún archivo de `src/engine/`.
- Pendiente de la fase: la catapulta que daña a la cortadora y la gallina que no, el gato y las abejas contra la alada, el charco que ignora la puente: necesitan las hormigas de la tarea 2.

### Fase 7, tarea 3 (hecha): Plano del granjero, publicación y nota de audio
- **Cámaras (ADR-036):** `CameraDirector` crea una segunda cámara que enfoca la capa táctica, dibujada en otra zona del mundo (`x ≥ 4000`, ADR-011); cada cámara solo ve su zona, sin `ignore`. Ocupa la pantalla bajo la barra del HUD (fundido de 180 ms). Mientras está abierta: la cámara principal no recibe punteros, `UiBlocker` bloquea el tablero y se cancelan la colocación y el poder que se apuntaba. **El tiempo no se detiene.**
- **Plano:** `projection/topDownLayout` (casillas cuadradas de 96 px, mismo sentido), `views/PheromoneHeatmap` (casillas de verde apagado a amarillo y rojo según `cellHeat`, flechas hacia donde girará cada rastro, defensas con la inicial de su nombre, hormigas como puntos; solo se repinta con el plano a la vista).
- **Entrada:** acción `CAMERA_SWITCH` (**Tab**) aceptada por Gameplay, ObjectPlacement, ObjectInspection y AbilitySelection; botón «Plano» en el HUD para ratón y táctil. No es un `GameCommand`: es presentación. Pendiente del documento de entrada: zoom, paneo, doble toque y mando.
- **Publicación:** `.github/workflows/pages.yml` (typecheck, lint, validate:data, pruebas, build y despliegue con `actions/deploy-pages`; hay que activar Pages → «GitHub Actions» en el repositorio). `base: './'` ya sirve para itch.io: subir `dist/` comprimido. **No se ha ejecutado**: el proyecto no es un repositorio git.
- **Audio:** no se implementó nada (sin música, sin efectos, sin dependencias ni archivos). `docs/AUDIO.md` documenta `AudioManager` con buses Música y SFX independientes, los eventos que necesitan sonido y dónde se enganchan. Solo hará falta **añadir** el evento `match/started`; el aviso de avalancha ya emite `wave/warning`.
- Pruebas: `planner.test.ts` (4) y `CAMERA_SWITCH` en `inputData.test.ts` → **527 en total**; `test:smoke7` **19/19** (plano con Tab y botón, sin colocar con el plano abierto, vuelta a lateral) y smoke 48/14/10/19/6/17 igual. typecheck, lint, validate:data y build limpios.
- Límites: el plano no tiene zoom ni paneo; no muestra el nido ni el granero como iconos, ni el rastro de avalancha en distinto color; con el plano abierto el tiempo sigue corriendo; los iconos son letras, no sprites.

### Fase 7, tarea 2 (hecha): interfaz y escenas del nivel
- `GameScene` carga `huerto_manana` por defecto (`LEVEL_ID`). Modo libre: `?free=1` en depuración, y **cualquier prueba con `?test=1` salvo `?level=1`** (así los smoke anteriores no cambian).
- HUD (con nivel): `GranaryBar` (verde / amarillo bajo 50 % / rojo bajo 25 %), `WaveMeter` (un bloque por segmento: calma, oleada, media y final; se atenúan los pasados y se resalta el actual; texto «Oleada 2/7», «¡Media avalancha!»…) y, durante el aviso, un cartel «¡Avalancha por el carril N!» con la cuenta atrás, destello rojo suave y las casillas del rastro parpadeando en rojo en el tablero. Sin nivel el HUD conserva la pista de siempre.
- `ResultsScene` única para Victoria y Derrota (título, estrellas que se encienden una a una, tiempo, hormigas derrotadas, migas y granero; «Jugar de nuevo» y «Salir al menú»). Se abre 0,9 s (victoria) o 1,2 s (derrota) tras terminar, con el contexto de entrada modal. La escena detecta el resultado cada fotograma (`session.result`).
- Textos nuevos en `es.json` (`wave.*`, `result.*`, `hud.granary`). `WaveDirector.kinds()` y `MatchSession.waveKinds()` alimentan el medidor.
- Ganchos `__LGR_TEST__.level.*` (progreso, granero, resultado, `fastForward`, `fastForwardToWarning`, `win`). Pruebas: `waveMeter.test.ts` → **523 en total**; `test:smoke7` **13/13** (modo libre intacto, nivel cargado, aviso a los 144 s con ≤5 s, derrota, resultados, reiniciar, victoria, menú, 0 errores); smoke 48/14/10/19/6/17 igual.
- Límites: sin sonido de aviso (no hay audio); la pausa no tiene «reiniciar»; el cartel puede tapar parte del tablero en pantallas pequeñas; una sola escena de resultados en vez de tres (misma pantalla, dos variantes).

### Fase 7, tarea 1 (hecha): oleadas, reglas y nivel 1 (simulación headless)
- `engine/waves`: `composeBudget` (reparto con pesos hasta agotar el presupuesto de amenaza) y `SpawnQueue`. `game/waves/WaveDirector` recorre los segmentos del guion (`calm`, `wave`, `avalanche` mid/final, `boss`); en la avalancha pinta el rastro en el aviso (**5 s** [canon]), suelta la columna por un carril (`base × entero de [min,max]`; nivel 1 final = **30 obreras**) renovando el rastro cada 4 s y deja **15 s de calma** [canon] salvo tras la final. `AdaptiveDirector`: cada 5 s mira granos, daño reciente al granero y hormigas adentro; si va mal retrasa la siguiente oleada (tope 24 s), si va sobrado suma como mucho una Alada o Ladrona (si existen). Nunca toca la vida. Cada decisión queda en `decisions`.
- `game/rules/GameRules`: granero 100 [prov], `granaryDamage` de cada hormiga que llega, victoria = guion terminado y ninguna hormiga viva, derrota = granero 0, estrellas ★/★★ (>50 %)/★★★ (intacto), contadores. Al terminar la simulación **se congela**. Sin nivel (`level` opcional en `MatchSession`) hay modo libre sin victoria ni derrota (los smoke siguen igual).
- Datos: `levels/huerto_manana.json` (15 segmentos, con media avalancha y final, 4 objetos y lluvia), esquema `LevelDefSchema` con validación cruzada, nueva hormiga **soldado** (180 de vida, muerde ×2 a los muros), bloques `waves`, `rules` y `director` en `balance.json`. `validate:data` lee `levels/*.json`.
- Hallazgo de balance (importante para el diseño): la gallina solo alcanza a la hormiga que **la muerde a ella** (alcance 1 desde su casilla, `contactOffset` 0,35); un fardo delante la deja sin blanco. El bot de pruebas coloca gallinas al frente.
- Pruebas: `waves` (composición, presupuesto, aviso exacto, calma, director), `levels` (canon), `Rules` (victoria, derrota, estrellas, congelado, modo libre) y `tests/sim/level1Bot.test.ts`: un bot con estrategia fija (molinos, gallinas al frente, refuerzo con 2 s de reacción al aviso) **gana en 284–305 s** con semillas 1–5 y es determinista. **522 pruebas** (49 archivos); typecheck, lint, validate:data, build y smoke 48/14/10/19/6/17 limpios.
- Límites: aún no hay interfaz ni escenas de resultado (tarea 2); los valores de oleadas, daño al granero y soldado son provisionales; el bot no usa poderes ni tiza.

### Fase 6, tarea 2 (hecha): interfaz de economía y poderes
- Entrada: acciones `SELECT_ABILITY` (Q W E R T Y; la ranura sale de la tecla) y `ABILITY_TARGET`; contexto `AbilitySelection` (no modal; reinterpreta `SELECT`/`CONFIRM` → `ABILITY_TARGET`; Esc y clic derecho cancelan, números sueltan el poder y eligen objeto, flechas mueven el cursor). `Gameplay`, `ObjectPlacement` y `ObjectInspection` aceptan `SELECT_ABILITY`.
- `AbilityController` (`game/input`, sin Phaser): sin objetivo se lanza al elegirlo; el perro pide un carril; la mano de la abuela pide objeto y luego casilla (origen sin objeto o destino inválido no cierran la selección y dejan el motivo). Si el poder está en espera no entra a elegir objetivo. Apuntar un poder suelta el objeto que se colocaba y viceversa.
- Vistas: `GrainCounter` en la barra del HUD (con salto al subir), `AbilityBar` (icono `ui/power/*`, cortina de recarga, segundos, tecla, marco amarillo mientras dura el efecto o se apunta, indicación de la etapa y motivo del rechazo), tarjetas de la `Toolbar` atenuadas si no alcanzan los granos (la colocación sigue permitida y falla con `no_funds`), migas recogibles con **clic, toque o paso del puntero** (`CombatLayer.crumbAt`, aviso `+5`). El MVP expone solo la lluvia; `?powers=all` (o una lista) los muestra en depuración, `?ready=1` los deja listos y `?grains=N` fija el saldo.
- Ganchos `__LGR_TEST__.economy.*`. Pruebas: `tests/unit/input/abilities.test.ts` (14) → **485 en total** (44 archivos); `test:smoke6` **17/17** (saldo y coste, atenuado, no_funds, lluvia por clic, E + carril, mano de la abuela en dos pasos, migas por puntero, 0 errores); smoke 48/14/10/19/6 siguen igual. typecheck, lint, validate:data y build limpios.
- Límites: el recogido por hover no se probó con un dedo real (solo `pointerdown` en táctil); la barra aún no explica en pantalla la descripción de cada poder (los textos `ability.<id>.description` existen para la ayuda de la Fase 11); no hay efecto visual propio de lluvia/gallo/humo (Fase 9 con los efectos de entorno).

### Fase 6, tarea 1 (hecha): economía y poderes (simulación headless)
- `engine/economy/Wallet`: `trySpend` (nunca negativo), `add`, `take` (robo, limitado a lo disponible); cada cambio emite `economy/changed`. Granos iniciales `balance.economy.startGrains` = 100 (**provisional**); `MatchSession({ startGrains })` y, en navegador con depuración, `?grains=N`.
- Colocar cuesta granos: `DefenseService.canPlace` añade `no_funds` tras las reglas del tablero (el fantasma ya lo recibe) y `place` cobra; una colocación inválida no cobra; retirar no devuelve (Q6). El molino ingresa su producción en la cartera (`acc += dt · producerMul`, independiente de los FPS).
- Migas: comando `collectPickup` → `+5 granos` (`crumb/collected`); no se recoge dos veces. Las que nadie recoge caducan a 8 s.
- `engine/abilities/AbilityRuntime` (genérico: esperas, comprobación, lanzamiento, efectos con duración) + `game/abilities/effects.ts` con los 5 efectos: `global_status` (lluvia: slow 0,5 durante 8 s sobre existentes y nuevas + marca `wet`; gallo: stun 2 s), `pheromone_clear` (humo), `producer_multiplier` (cosecha ×2 15 s), `lane_sweep` (perro: devuelve a la cola del nido, x = 9, a las no jefas del carril, Q5) y `move_defense` (mano de la abuela: `DefenseService.canMove/move`, conserva la salud, sin coste). Comando `castAbility` con rechazos `ability/rejected` (`cooldown`, `invalid_target`, `unknown`); `ability/cast` y `ability/ended`.
- `abilities.json` con los 6 poderes y **guardia de canon** de esperas (`CANON_COOLDOWNS`, `canonOverride` con ADR); empiezan con la mitad de la espera cumplida (**provisional**, `initialCooldown`). `MatchSession.grains`, `abilitySnapshot()`, `canCast()`; el hash incluye granos y esperas.
- Pruebas nuevas: `Wallet` (4), `abilities.json` (4), `Economy` (17: coste, `no_funds`, producción por FPS, migas, esperas exactas, los 5 efectos, rechazos, determinismo) → **471 en total** (43 archivos). Los smoke 4 y 5 usan `?grains=99999`; smoke 48/14/10/19/6 siguen igual. typecheck, lint, validate:data y build limpios.
- Límites: aún **no hay interfaz** para ver los granos, recoger migas ni lanzar poderes (tarea 2); el `GrainCounter` y las tarjetas atenuadas tampoco.

### Fase 5, tarea 2 (hecha): estados, proyectiles, comportamientos activos y vistas de combate
- `engine/status`: `StatusEffects` (acumulación `max`/`refresh`/`extend`/`stack_intensity`/`independent`, inmunidades por estado, daño periódico, `speedMul` del `mover`) y `knockback`. Datos en `status-effects.json` (slow, stun, root, poison; provisionales). El `StatusSystem` corre antes del movimiento; el `AttackSystem` no muerde si está aturdida.
- `engine/projectiles`: `ProjectileSim` con un `Pool` por definición (lineal con `pierce`, parabólico que vuela sin colisionar y aterriza en `toX`, `lane_homing` con relevo). Datos en `projectiles.json` (abeja, calabaza, semilla; provisionales). `game/projectiles` conecta con el mundo: golpe único o área con caída (`aoe.falloff`) y estados `onHit`. Orden del tick: … Movement → Attack → **Projectile** → Combat → … (el impacto se resuelve en el mismo tick).
- Los **10 comportamientos de defensa** están registrados (`activeBehaviors.ts`): `lane_shooter`, `catapult`, `aura`, `trap` (cada trampa atrapa a cada hormiga una sola vez), `pouncer`, `pusher`, más los de antes. Su contenido JSON llega en la Fase 8: las pruebas los cargan con contenido de prueba. `IMPLEMENTED_DEFENSE_BEHAVIORS` = los 10.
- Vistas: `CombatLayer` (proyectiles como círculos de color con sombra y arco, barras de vida solo de lo dañado, migas con aparición y caducidad, cifras de daño y nubes al caer algo). Operación de depuración `fireProjectile` y ganchos de prueba `sim.fire/projectiles/crumbs`.
- Pruebas: `StatusEffects` (8), `ProjectileSim` (9, incl. pool estable tras 10 000 y 100 proyectiles a la vez), `ActiveDefenses` (10, incl. determinismo) → **446 en total** (40 archivos); `test:smoke5` 6/6; smoke 48/14/10/19 siguen igual. typecheck, lint, validate:data y build limpios.
- Límites conocidos: la inmunidad parcial (reina: stun > 1 s al 50 %) y el `hold_until_rescue` de la trampa de miel quedan para la Fase 9/8; `scare` del espantapájaros, `bounce`, `homing` libre y el ácido de las hormigas (disparan hacia el oeste) no están hechos. No se midieron las asignaciones por frame en el perfil del navegador (criterio de aceptación): queda para la Fase 12 con el resto del rendimiento.

### Fase 5, tarea 1 (hecha): daño, mordiscos, picotazos y muerte (simulación headless)
- `src/engine/combat/DamageResolver.ts` (puro, sin Phaser): `DamagePacket` en cola → `resolveAll(world)` en el orden de la especificación: capa golpeable (aire/enterrado) → escudo frontal (bloquea `frontal`/`melee`) → vulnerabilidad/resistencia por tipo → armadura plana (mínimo 1; `pure` la ignora) → escudo HP → vida; curación topada al máximo; un cadáver no recibe más golpes.
- Componentes nuevos: `attacker`, `shield`, `armor.vulnerability`. `AntDef.bite` (obrera: 10 de daño cada 1 s, **provisional**) crea el `attacker` de la hormiga; el multiplicador por etiqueta (`multipliersVsTags`, p. ej. soldado ×2 a muros) se aplica al crear el paquete.
- Sistemas nuevos, en este orden: … Defense → Movement → **Attack** (hormigas detenidas muerden lo que las bloquea) → **Combat** (resuelve, destruye defensas y marca hormigas muertas) → Granary → **Pickup** (las migas caducan a `crumbTtl`) → Death → EventFlush. La muerte y el daño ocurren en el mismo tick.
- Gallina (`melee`): pica a la hormiga terrestre más cercana en su carril dentro de `range + 0.5` casillas; 100 de daño cada 2 s = una obrera de un picotazo.
- Eventos: `damage/dealt`, `defense/destroyed` (por daño; la retirada manual solo emite `defense/removed`), `ant/died`, `crumb/dropped`, `crumb/expired`. La miga es una entidad `pickup` con el valor de `economy.crumbValue` (aún sin recoger: Fase 6). El hash de estado incluye la vida de las hormigas.
- Pruebas: `tests/unit/combat/DamageResolver.test.ts` (11, tabla de casos) y `tests/unit/session/Combat.test.ts` (8); **419 en total**; smoke3 10/10 y smoke4 19/19. Falta la vista: las hormigas muertas desaparecen sin efecto y no se ven migas ni barras de vida hasta la tarea 2.

### Fase 4, tarea 2 (hecha): entrada, interfaz y vistas de las defensas
- Datos de entrada: acciones `SELECT_OBJECT` (teclas 1–8), `PLACE_OBJECT`, `PLACE_OBJECT_MULTI` (Mayús+clic), `REMOVE_OBJECT` (Supr/Retroceso), `GRID_*` (flechas, repetibles); contextos `ObjectPlacement` (no modal; reinterpreta `SELECT`/`CONFIRM` → `PLACE_OBJECT`) y `ObjectInspection`; `CANCEL` = Esc o clic derecho (el menú contextual del navegador se suprime).
- `PlacementController` (`src/game/input`, sin Phaser): estado de colocación, cursor de teclado (la primera flecha solo lo muestra), inspección y retirada; `registerPlacementHandlers` en `farm-actions.ts`.
- Vistas: `Toolbar` (tarjetas con tecla, coste y nombre; arrastre con umbral de 8 px y desplazamiento de 60 px para táctil), `PlacementGhost` (verde/rojo + motivo), `InspectPanel` («Retirar»), `DefenseLayer`/`DefenseView`; `GameScene` crea la sesión primero y usa su cuadrícula. Ganchos de prueba `__LGR_TEST__.placement`.
- Pruebas: 25 nuevas en `tests/unit/input/placement.test.ts` (**400 en total**, 35 archivos); `npm run test:smoke4` = **19/19** (clic, teclado, Mayús, derecho, arrastre ratón y táctil, piedra/ocupada, inspección y Supr, hormiga ante fardo, 0 errores de consola); `test:smoke`/`2`/`3` siguen 48/14/10. typecheck, lint, validate:data y build limpios.
- Límites conocidos: la colocación aún no cuesta granos ni respeta esperas; la gallina no ataca hasta la Fase 5.

### Fase 4, tarea 1 (hecha): defensas, reglas de colocación y bloqueo (simulación headless)
- Datos: `src/data/defenses.json` (molino 50, fardo 25, gallina 100, tiza 40; estadísticas provisionales) con esquema estricto (`schemas/defenses.ts`: `behavior` entre los 10 del catálogo, `IMPLEMENTED_DEFENSE_BEHAVIORS` = producer, wall, melee, chalk; `upgrades`/`evolutions` aceptados e ignorados) y **guardia de canon** (`CANON_COSTS` de los 12 objetos; un coste distinto falla salvo `canonOverride: "ADR-0xx"`), `blocks` exige `health`, el productor exige `every`/`amount`, `visual.character` debe existir. Integrado en `loadContent`, `rawContent` y `validate:data`. Nombres/descripciones en i18n (`defense.<id>.*`).
- Motor: `src/engine/grid/PlacementRules.ts` (`checkPlacement`, pura: `out_of_bounds` → `occupied` → `terrain_forbidden` → `needs_tag`; el surco pide la etiqueta `cultivo`, que ningún objeto tiene aún, Q3).
- Juego: `src/game/defenses/` — `DefenseService` (único que coloca y retira: valida, ocupa la casilla, crea la entidad, avisa; `canPlace` para el fantasma) y `behaviors.ts` (`producer`: ciclo `every`/`amount` con evento `defense/produced`, sin economía; `wall` y `melee` inertes; `chalk`: borra la feromona de su casilla cada tick, impide depositarla y retira el bloqueo al quitarla). Comandos `place` y `remove` (se **validan otra vez en el tick**; los fallos emiten `placement/rejected` con el motivo), eventos `defense/placed|removed|produced`, `DefenseSystem` en el pipeline (tras la IA, antes del movimiento), `DeathSystem` distingue hormigas y defensas, `MatchSession.canPlace/defenseSnapshot`, el hash de estado incluye defensas.
- Bloqueo: una hormiga terrestre se detiene si la casilla de su punto de contacto (`x − contactOffset`) tiene una defensa con `blocks`; entra en el estado nuevo `attacking` (sin daño todavía) y reanuda cuando la retiran. Las aéreas y enterradas no se bloquean (capa).
- Tiza: `navigate` aplica el desvío forzado al carril de arriba (o al de abajo si está en el borde) al cruzar el centro de su casilla, antes que cualquier rastro; en la columna 0 no desvía.
- Pruebas (+37, 376 en total): reglas de colocación (límites, ocupada, piedra, surco con/sin cultivo, orden de motivos), datos (canon, duplicados, comportamiento sin registrar, personaje inexistente, `blocks` sin vida, productor sin parámetros), sesión (colocar/retirar, doble comando en un tick, bloqueo y reanudación, otros carriles libres, molino 25/8 s, tiza arriba/abajo/columna 0/borra/retirada/gana al rastro, determinismo con defensas, 200 obreras + defensas ≤ 2 ms/tick).
- Pendiente: la presentación (tarea 2). Por ahora el tablero no dibuja las defensas ni tiene forma de colocarlas.

### Decisión de arte (11-12-2026): ciclos de caminata en el tablero + hoja «fiera» (ADR-029)
- El usuario eligió los ciclos de `ants_walk`: `walking`/`slowed`/`changingLane` → `walk_frames` en 7 de 9 hormigas (la alada sigue con `fly`; la `puente`, sin ciclo, con sprite oficial + `bob_tilt`). `?walk=procedural` recupera el aspecto anterior.
- Nueva hoja aportada: `ants-sprints-tipos-feroses.png` (mismas 8 hormigas, mirada agresiva, filas que se tocan). `tools/sprites/walkSheet.ts` gana `layout: "components"` (componentes conexos + reparto del resplandor), `framePrefix` y `WALK_MANIFEST_PATHS`; `npm run sprites:extract-walk` genera `ants_walk` y `ants_walk_fiero` (870 × 752, celda 145 × 94, escala 0.53, 48 fotogramas `antwalkfiero/<id>/NN`). Clips `walk_fiero` en las 8 hormigas; `AntView.setWalkStyle('frames' | 'fiero' | 'procedural')`; `?walk=fiero`; galería con tercera fila. No es el aspecto por defecto por el tono del juego (a decidir con el usuario si se usa en élites u oleadas finales).
- Pruebas: la batería de extracción corre sobre ambos manifiestos (+17), `animation` y `atlasCheck` actualizadas (339 pruebas en total); `test:smoke3` (10) valida los tres aspectos; `test:smoke2` (14).

### Fase 3, tarea 3 (hecha): presentación del rastro y de las hormigas
- `GameScene` crea la `MatchSession` (semilla `?seed=N`, 1337 por defecto), la avanza con el tiempo real (`advance(dt)` → alpha) y dibuja: `AntLayer` (una `AntView` por hormiga, creada/destruida por `ant/spawned`/`ant/removed`, posición interpolada entre `prevX/x` y `prevLaneVisual/laneVisual`, ritmo de animación = velocidad real en px / 36) y `PheromoneView` (punteado brillante dorado con halo: cada casilla/dirección con valor ≥ 0.04 dibuja un tramo hasta el centro de la casilla siguiente, recto o en diagonal; se repinta solo con `pheromone/changed`). El jugador ve hacia dónde girará la columna antes de que gire.
- `SimPanel` (solo depuración): botones «+1 obrera», «+10 obreras», «Trazar rastro», «Borrar rastros» y «Ver valores» (W/↖/↙ por casilla); solo envían comandos `debug`; registrados en `UiBlocker` para no seleccionar casillas. Textos en `es.json` (`debug.sim.*`).
- `AntParade` (Fase 2) deja de ser la vista por defecto: solo con `?parade=1` en depuración. `fase2-smoke` usa ahora `?parade=1`.
- Ganchos de prueba `__LGR_TEST__.sim` (`spawn`, `authorTrail`, `antCount`, `tick`, `hash`, `fieldTotal`) y `npm run test:smoke3` (8 comprobaciones: tablero vacío, ~60 ticks/s, 10 obreras con vista y rastro, botón del panel, ≈200 obreras a 60 FPS, sin errores de consola). `SHOTS=1` guarda capturas en `reports/phase3/`.
- Criterios de la Fase 3 revisados: obreras siguen rastros de 2 carriles, cambio solo en el centro, depósito solo en la dirección tomada, determinismo (hash 60 s; 30 vs 144 FPS), 200 obreras ≤ 2 ms/tick (headless) y 60 FPS en navegador.
- Pendiente menor: sin pruebas unitarias de las vistas de Phaser (cubiertas por `test:smoke3`); la inclinación visual durante el cambio de carril y las migas/sonido llegan en fases posteriores.

### Fase 3, tarea 2 (hecha): hormigas, movimiento y sesión headless
- Datos: `src/data/ants.json` (solo `obrera`, `provisional: true`), `schemas/ants.ts` (estricto; `crossCheckAnts`: ids duplicados, comportamiento registrado, `visual.character` y clips en `animations.json`), integrado en `loadContent`, `rawContent` y `validate:data`. Los nombres irán en i18n (`ant.<id>.name`) cuando la UI los pida.
- Componentes nuevos: `mover`, `ai`, `ant`. `src/game/ants/`: `AntFactory`, `AntRuntime` (una máquina de estados por hormiga: emerging/walking/changingLane/reachedGranary), `navigation` (`straight` y `pheromone`; en la columna 0 siempre recto), `behaviors`.
- `src/game/session/`: `MatchSession` (`enqueue`, `advance(realDt)`→alpha, `step()` público, `snapshot()`, `hash()`), `systems.ts` (CommandApply → LaneIndex → Pheromone → Ai → Movement → Granary → Death → EventFlush), `commands`, `events`, `SimContext`, `stateHash` (FNV-1a sobre hormigas y campo).
- Movimiento: `x += dir·speed·dt`; solo se decide al cruzar el centro de una casilla (no durante un cambio); el cambio dura 1 casilla de x (progreso por distancia, independiente de los FPS) y la hormiga cuenta en el carril de destino desde la mitad; la obrera deposita en el centro de la casilla y solo en la dirección tomada; `x ≤ 0` → llega al granero. RNG: `fork('nav')` persistente para desempates.
- Pruebas (+20, total 331): 10 obreras siguen un rastro de 2 carriles; sin rastro o bajo el umbral van rectas; cambio al cruzar el centro; carril de destino desde la mitad; depósito solo en la dirección tomada; columna 0 recta; mismo hash a 60 s con la misma semilla (distinto con otra); mismo estado a 30 y 144 FPS de render; pausa; 200 obreras ≤ 2 ms/tick; eventos; esquema de `ants.json`.
- Nota: con semillas 7 y 8 el rastro de diseño coincide por azar (espacio de rutas pequeño); las pruebas usan 7 y 9.

### Fase 3, tarea 1 (hecha): núcleo de feromonas y utilidades del motor
- `src/game/pheromones/`: `PheromoneField` (`Float32Array` casilla×dirección; `deposit` satura a 1 y respeta `blockedDeposit`; `raise` para rastros de diseño; `erase`/`eraseAll`; `decay` exponencial `0.5^(dt/halfLife)` que no depende del tamaño del paso; suciedad por cambios ≥ 2 % para la vista; `version`; `snapshot` para hashes), `decideNavigation` (pura: `straightBias`, `followThreshold`, carriles fuera del tablero o no transitables descartados, empate con recto gana recto, `tieBreak` inyectable para el RNG), `TrailAuthor` (`author` add/replace y `planCrossingPath` determinista por semilla, con `avoid` y errores claros).
- `src/engine/lanes/LaneSpace` (índice por carril y capa, `rebuild` una vez por tick, `inLane/firstAhead/inRange/inArea/canEnterLane`, orden por x y luego por id), `src/engine/ai/StateMachine` (salida voluntaria siempre válida; peticiones externas por prioridad; `onChange`) y `src/engine/commands/CommandQueue` (FIFO; lo encolado durante la aplicación espera al siguiente tick).
- 60 pruebas nuevas (campo 14, navegación 10, autoría 12, `LaneSpace` 11, máquina 10, cola 3). La semivida se verifica a ±1 % con ticks de 1/60 s.
- Convención fijada: `x` en casillas (0 = granero, 9 = nido); una casilla `(lane, col)` con dirección `NW`/`SW` significa que la hormiga que cruza su centro pasa al carril de arriba/abajo durante la casilla siguiente. Los rastros de diseño empiezan en la última columna (lado del nido) y sus desvíos están entre las columnas 1 y `cols-2`.
- Lint: los parámetros que empiezan por `_` (reservados por una interfaz, como `source` de las feromonas) no cuentan como no usados.

### Fase 2, tarea 4 (hecha): validación cruzada con los atlas
- `crossCheckAnimationsAtlas` (pura, en `schemas/animations.ts`): cada `frame` de cada personaje y cada fotograma de los clips `frames` (con el `atlas` del clip o el del personaje) debe existir en el atlas; atlas ausente del manifiesto, rango fuera del atlas o clip vacío son errores. Devuelve además los fotogramas sin referenciar.
- `npm run validate:data` ahora lee `assets-manifest.json`, comprueba que existan en `public/` las imágenes y JSON de cada entrada (`missing_file`), carga los atlas y ejecuta esa comprobación. Los fotogramas sin referenciar salen como **aviso** (hoy 10 de `granja_base`: los 6 poderes y los 4 de escenario, que no son personajes animados; `ants_walk` se usa entero).
- 7 pruebas en `tests/unit/data/atlasCheck.test.ts` (datos reales contra atlas reales, 48 fotogramas de caminata, casos rotos) y comprobación manual: con `ant/obrerax` la herramienta sale con código 1.
- Criterios de aceptación de la Fase 2 revisados: sin halo azul ni recortes (QA y vistas previas), antenas y patas completas (pérdida ≤ 4,2 %), alas de la alada translúcidas, sin saltos de pivote (fundido de 0.12 s probado), 200 hormigas animadas a 60 FPS, y añadir un sprite requiere solo manifiesto + JSON.

### Fase 2, tarea 3 (hecha): vistas, galería y ciclos de caminata
- Nueva fuente de arte del usuario: `assets-src/originals/base/ants-sprints-tipos.png` (8 hormigas × 6 fotogramas, PNG RGBA con alfa sucio). `npm run sprites:extract-walk` → atlas `ants_walk` (48 fotogramas `antwalk/<id>/NN`); `tools/sprites/walkSheet.ts` + `tests/tools/walk-sheet.test.ts` (10 pruebas). Documentado en SPRITE_ANALYSIS §9, ADR-028 y el SKILL.
- Reproductor de fotogramas en `AnimationController` (bucle, `yoyo`, `repeat`, ritmo, `frameAtlas/frameName`); `ProceduralAnimator` notifica con `onFrame`. Esquema de clips `frames` con `atlas` opcional. Clips `walk_frames` en las 8 hormigas con ciclo (no hay de `puente`).
- Carga: `PreloadScene` carga el grupo `core` de `assets-manifest.json` (`granja_base`, `ants_walk`), registra el `AnimationRegistry` (servicio `ANIMATION_SERVICE`) y genera `fx/shadow` y `fx/dot` (`textures/generateTextures.ts`).
- Vistas: `PuppetView` (imagen del atlas + controlador; pose base + animación, flip, estado, ritmo), `AntView`, `DefenseView`.
- Debug (solo con `import.meta.env.DEV` o `?debug=1`): botón «Galería de sprites» en el menú → `GalleryScene` (pestañas Objetos/Hormigas/Poderes/Escenario/Presets/Caminata; fondos pasto/blanco/oscuro; escalas ×1 y ×0.6; la pestaña Caminata compara el sprite oficial procedural con el ciclo de fotogramas). `AntParade` en el tablero: las 9 hormigas caminan con `bob_tilt` (la alada vuela con sombra); `?walk=frames` usa los ciclos; `?parade=0` lo oculta.
- Pruebas de navegador `npm run test:smoke2` (13): galería sin errores, atlas y texturas cargados, 9 vistas animadas y **200 hormigas animadas a 60 FPS** (tope de vsync en Edge headless; la prueba exige ≥ 50). `test:smoke` sigue en 48/48.
- Pendiente menor: los efectos (destello de golpe, estrellas, máscara de la excavadora) y `DefenseView` en el tablero llegan con las Fases 3–4; `ants_walk` se extrajo a escala 0.72.

### Fase 2, tarea 2 (hecha): animación procedural
- Datos: `src/data/animations.json` (21 personajes: 9 hormigas `ant_*` + 12 objetos `obj_*`, con sus `stateClips`) y `src/data/assets-manifest.json` (grupo `core` con el atlas). Esquemas zod en `src/game/content/schemas/{animations,assetsManifest}.ts`, con referencias cruzadas internas (fallback, estado → clip, claves duplicadas). Integrados en `validateContent`/`CONTENT`/`RawContent`/`validate:data`.
- `src/presentation/animation/` **sin importar Phaser** (se prueba en Node): `presets.ts` (9 presets puros: `bob_tilt, lunge, breathe, shake, float, topple, peck, recoil, pulse`), `AnimationController` (estado → clip, fundido de pose de 0.12 s, ritmo, fase por vista, clips de un disparo con `finished`), `AnimationRegistry`, `ProceduralAnimator` (un solo `update` por escena; sin asignaciones por frame; `mirror` para `flipX`).
- Pruebas: 29 en `tests/unit/animation/` (amplitud, periodo, continuidad, determinismo, fundido sin saltos, 200 hormigas < 2 ms/frame en Node) + 4 de validación en `loadContent.test.ts`.
- Desviaciones menores: `sample(t, params, out)` no recibe `rate`; el controlador integra el ritmo en el tiempo local (fase continua al cambiar de ritmo) y escribe en `out` en vez de devolver un objeto nuevo (sin basura por frame). `pivot` es opcional en `animations.json`: si falta, la vista usa el del atlas.
- Pendiente: los clips `frames` están soportados por el esquema y el controlador (`framesAnimKey`), pero no se registran en `this.anims` hasta que exista una hoja animada. Los efectos (destello de golpe, estrellas, sombra de la alada, máscara de la excavadora) llegan con las vistas.

### Fase 2, tarea 1 (hecha): extracción de sprites
- Original copiado a `assets-src/originals/base/granja_base.jpeg` (sha256 `96d44e13…0e385`, verificado por prueba). Manifiesto: `assets-src/manifests/sprite-sources.json` (31 cajas).
- `npm run sprites:extract` → `public/assets/atlases/granja_base.{png,json}` (Phaser JSON Hash, 864×864, 6 columnas) + `reports/sprites/{preview_green,preview_white}.png` y `qa.json`. Núcleo puro en `tools/sprites/spriteCore.ts`, orquestación con `sharp` en `sheetPipeline.ts`, 19 pruebas en `tests/tools/sprites.test.ts`.
- Desviaciones del plan de SPRITE_ANALYSIS §4 (medidas, ver ADR-027): celda **144** (no 128) y margen de recorte **8** (no 4), porque las puntas de las antenas sobresalen hasta 6 px de las cajas medidas con L1 > 40; filas excluidas `0–4` (ruido oscuro de JPEG bajo la línea clara del borde); la caja de `panal_abejas` pasa a `(541, 13, 126, 109)` para incluir la abeja diminuta del costado izquierdo. La escala 0.6 del tablero se obtiene con `setScale` en ejecución (no hay segundo atlas). `grano` y `familia` llevan `edgeClipped: true`.
- Resultado de QA: 0 píxeles de fondo puro; pérdida de antenas ≤ 4.2 % (límite 10 %). Revisado a ojo sobre verde y blanco: sin halo azul, antenas y alas completas.
- Pendiente menor: `tools/sprites/inspect-sheet.ts` no se creó; la medición de cajas la cubre una prueba. Los contornos sobre blanco se ven algo finos en patas muy delgadas (limitación del JPEG original).

## Registro de cambios

| Fecha | Fase | Cambio |
|---|---|---|
| 2026-12-13 | 11 | **Fase 11 terminada.** Tarea 5: pinza, botones táctiles generados, zurdos, tamaño de texto y daltonismo; ADR-056, `test:smoke18` |
| 2026-12-10 | 0 | Inspección de recursos y creación de toda la documentación de arquitectura |
| 2026-12-11 | 3 | Tarea 1: `PheromoneField`, `decideNavigation`, `TrailAuthor`, `LaneSpace`, `StateMachine`, `CommandQueue`; 60 pruebas |
| 2026-12-11 | 2 | **Fase 2 terminada.** Tarea 4: `validate:data` cruza `animations.json` con los atlas y comprueba los archivos del manifiesto; 7 pruebas |
| 2026-12-11 | 2 | Tarea 3: atlas `ants_walk`, reproductor de fotogramas, `PuppetView/AntView/DefenseView`, galería, desfile, carga de atlas, `test:smoke2`; ADR-028, SKILL actualizado |
| 2026-12-10 | 2 | Tarea 2: `animations.json`, `assets-manifest.json`, presets de títere, `AnimationController/Registry`, `ProceduralAnimator`; 33 pruebas nuevas |
| 2026-12-10 | 2 | Tarea 1: `sharp`, manifiesto de 31 sprites, extractor con desmezclado de borde, atlas `granja_base`, QA y 19 pruebas; ADR-027 |
| 2026-12-10 | 1 | **Fase 1 terminada.** Tarea 5: núcleo de entrada, adaptadores DOM, contextos, `SettingsStore`, ADR-026, `inicio.ts` eliminado; 177 pruebas + 48 de navegador |
| 2026-12-10 | 1 | Tarea 4: proyección lateral, 6 escenas, tablero 5×9, overlay F1, `UiBlocker`, i18n y prueba de humo en navegador |
| 2026-12-10 | 1 | Tarea 3: `engine/data`, esquemas zod, `terrain.json`, `balance.json` y `validate:data` con 22 pruebas |
| 2026-12-10 | 1 | Tarea 2: `engine/world` y `engine/grid` con 26 pruebas |
| 2026-12-10 | 1 | Tarea 1: proyecto base y `engine/core` con 31 pruebas |
| 2026-12-10 | 0 | Hoja base oficial confirmada y analizada; animación procedural (ADR-023, ADR-024); decisiones de diseño cerradas (ADR-025) |

# DEVELOPMENT_PLAN — La Granja Resiste

## Cómo usar este plan

- Una ejecución de Claude = **una fase o una tarea numerada** de una fase. Lee solo la fase actual y las secciones que cita.
- Una fase está terminada cuando se cumplen **todos** sus criterios de aceptación y `PROJECT_STATUS.md` está actualizado.
- Comando de verificación de cada fase: `npm run typecheck && npm run lint && npm test && npm run validate:data` (+ `npm run test:e2e` desde la Fase 11).

## Hitos

| Hito | Fases | Resultado |
|---|---|---|
| **M1 — Primera versión jugable** (hoja de diseño) | 1–7 con contenido reducido + parte de la 9 + publicación mínima de la 13 | Tablero 5×9 con arrastrar y soltar · Molino, fardo y gallina · Obrera y soldado con rastros que cambian de carril · Tiza y un poder (lluvia) · Un nivel con media avalancha y avalancha final · Dos cámaras (lateral y plano del granjero) · Exportado y publicado (GitHub Pages o itch.io) |
| **M2 — Contenido completo** | 8, 9, 10 | 9 hormigas, 12 objetos, 6 poderes, 5 niveles, todas las cámaras |
| **M3 — v1.0** | 11, 12, 13 | UX completa, controles completos, guardado, balance, rendimiento, publicación |

En las fases 4–7, **"contenido MVP"** = molino, fardo, gallina, tiza, obrera, soldado, lluvia y nivel 1. El resto se añade en las fases 8–10 **solo con datos y comportamientos**. Si eso obliga a cambiar el núcleo, hay un fallo de diseño: abre un ADR.

## Grafo de dependencias

```mermaid
flowchart LR
  F0[0 Arquitectura] --> F1[1 Base, escenas, tablero]
  F1 --> F2[2 Sprites y animaciones]
  F1 --> F3[3 Movimiento y feromonas]
  F2 --> F3
  F3 --> F4[4 Defensas y colocación]
  F4 --> F5[5 Combate y proyectiles]
  F5 --> F6[6 Economía y poderes]
  F6 --> F7[7 Oleadas y avalanchas]
  F7 --> M1{{M1}}
  F7 --> F8[8 Hormigas avanzadas y Reina]
  F7 --> F9[9 Cámaras y escenarios]
  F8 --> F10[10 Niveles y progresión]
  F9 --> F10
  F10 --> F11[11 UI y UX]
  F11 --> F12[12 Persistencia, balance, rendimiento]
  F12 --> F13[13 Pruebas, pulido, publicación]
```

---

## Fase 0 — Inspección y arquitectura ✅

- **Objetivo:** analizar los recursos, definir la arquitectura y documentarla.
- **Entregables:** `SKILL.md` y los documentos de `docs/`.
- **Criterio de aceptación:** documentos creados, contradicciones registradas y resueltas (GAME_DESIGN §12, ADR-025) y hoja base oficial analizada (SPRITE_ANALYSIS).

## Fase 1 — Proyecto base, escenas y tablero

- **Objetivo:** esqueleto ejecutable con las fronteras de capas aplicadas, un tablero 5×9 visible y el núcleo de entrada mínimo.
- **Sistemas:** Game Core, Scene Manager (Boot, Preload, MainMenu, Game, Hud, Pause), Entity System (World, pools), Grid, BoardProjection (lateral), ContentRegistry + zod, Input (manager, mouse, touch, teclado básico, contextos `MainMenu`/`Gameplay`/`Pause`), Debug overlay (cuadrícula y coordenadas), SaveService (solo ajustes).
- **Dependencias:** Fase 0.
- **Archivos:** `package.json`, `tsconfig.json` (strict, `noUncheckedIndexedAccess`), `vite.config.ts`, `vitest.config.ts`, `eslint.config.js` (fronteras de import), `index.html`, `src/main.ts`, `src/engine/core/*`, `src/engine/world/*`, `src/engine/grid/*`, `src/engine/data/*`, `src/engine/input/{UniversalInputManager,ActionMapper,ActionDispatcher,InputContextStack,InputConflictResolver,GestureRecognizer}.ts`, `src/presentation/input/*Adapter.ts`, `src/presentation/scenes/{Boot,Preload,MainMenu,Game,Hud,Pause}.ts`, `src/presentation/projection/*`, `src/presentation/views/BoardView.ts`, `src/data/{terrain,balance}.json`, `src/data/input/*.json` (mínimos), `tools/data/validate-data.ts`, `tests/architecture/imports.test.ts`. **Eliminar `inicio.ts`** (vacío) con el permiso del usuario.
- **Entregables:** `npm run dev` muestra el menú → partida con un tablero 5×9 (terreno de prueba: piedra, charco, surco) → pausa con Esc o P.
- **Pruebas:** GameClock (paso fijo, límite de ticks, pausa), EventBus (inmediato y en cola), Rng (determinismo), World (crear, destruir, reciclar con generación), Grid (límites, vecinos, terreno), BoardProjection (`cellToScreen ∘ screenToCell = id`), validación de datos (casos válidos e inválidos), fronteras de import, InputContextStack (modal, cancelación al apilar), conflicto UI/tablero.
- **Criterios de aceptación:** el clic en una casilla resalta la casilla correcta en 1280×720 y en 1920×1080 · el clic sobre un botón del HUD no selecciona casilla · Esc pausa y reanuda · `engine/` sin imports de Phaser (prueba verde) · F1 muestra la cuadrícula y las coordenadas.
- **Riesgos:** la proyección 2.5D y la conversión inversa del puntero (mitigación: probar con tests de ida y vuelta) · escalado en móviles (`Scale.FIT` + `autoCenter`).

## Fase 2 — Sprites originales y animaciones

- **Objetivo:** pipeline reproducible que convierte la hoja base JPG en un atlas con alfa limpio, y animación procedural de las hormigas y los objetos.
- **Sistemas:** Asset Management (manifiesto, grupos), Animation System (`ProceduralAnimator`, presets), `tools/sprites`, texturas generadas (losetas, rastro, partículas).
- **Dependencias:** Fase 1. Sin bloqueos (hoja oficial confirmada, ADR-023).
- **Archivos:** `assets-src/originals/base/granja_base.jpeg` (copia del original + SHA-256), `assets-src/manifests/sprite-sources.json` (las 31 cajas de SPRITE_ANALYSIS §2), `tools/sprites/{inspect-sheet,extract-sheet}.ts`, `public/assets/atlases/granja_base.{png,json}`, `src/data/{animations,assets-manifest}.json`, `src/presentation/animation/{AnimationRegistry,AnimationController,ProceduralAnimator,presets}.ts`, `src/presentation/views/{AntView,DefenseView}.ts`, `src/presentation/textures/generateTextures.ts`.
- **Entregables:** atlas con los 31 sprites; escena de depuración "galería" (cada sprite y cada preset sobre pasto, blanco y fondo oscuro, a escala 1.0 y 0.6); las 9 hormigas caminan por el tablero con `bob_tilt`.
- **Pruebas:** la herramienta es determinista (mismo hash de salida) · el original no se modifica (hash) · control de antenas (pérdida < 10 %) · ningún píxel con α > 0 del color exacto del fondo · los 31 fotogramas existen y están referenciados · los presets son funciones puras (`sample` probado en Node: amplitud, periodo, continuidad) · `validate:data` cruza `animations.json` ↔ atlas.
- **Criterios de aceptación:** sin halo azul oscuro ni recortes visibles sobre pasto a escala 1.0 y 0.6 · antenas y patas completas (inspección visual de la galería + métrica) · las alas de la alada conservan la transparencia del dibujo · sin saltos de pivote al cambiar de clip · 200 hormigas animadas a 60 FPS · añadir un sprite nuevo solo requiere manifiesto + JSON.
- **Riesgos:** contornos negros casi del color del fondo (mitigación: inundación + desmezclado, SPRITE_ANALYSIS §4) · los sprites `grano` y `familia` pueden estar recortados 1 px abajo · el icono del perro se lee como una oveja (solo es legibilidad).

## Fase 3 — Movimiento, navegación y feromonas

- **Objetivo:** las obreras caminan, dejan rastro y cambian de carril siguiendo la feromona. El rastro es visible.
- **Sistemas:** LaneSpace, MovementSystem, PheromoneField, PheromoneNavigator, TrailAuthor (rastros de nivel), FSM base (Emerging, Walking, ChangingLane, ReachedGranary), PheromoneView (punteado brillante), MatchSession (pipeline parcial), CommandQueue.
- **Dependencias:** Fases 1 y 2 (la lógica de simulación se puede desarrollar en paralelo con la 2, porque no depende de los sprites).
- **Archivos:** `src/engine/lanes/*`, `src/engine/ai/StateMachine.ts`, `src/engine/commands/*`, `src/game/pheromones/*`, `src/game/ants/{AntFactory,behaviors/obrera}.ts`, `src/game/session/*`, `src/presentation/views/{AntView,PheromoneView}.ts`, `src/data/ants.json` (obrera), overlay de depuración con valores de canal.
- **Entregables:** el panel de depuración genera obreras en un carril; un rastro de nivel diagonal las desvía; la columna refuerza el rastro; la evaporación lo borra con el tiempo.
- **Pruebas (simulación headless):** con una semilla fija, 10 obreras siguen un rastro que cruza 2 carriles y llegan por el carril esperado · sin rastro, siguen recto · la evaporación cumple la semivida (±1 %) · el umbral de seguimiento · el cambio de carril solo ocurre en el centro de la casilla · el depósito solo en dirección tomada · el determinismo (hash de estado tras 60 s es idéntico en 2 ejecuciones) · a 30 y a 144 FPS de render el estado por tick es idéntico.
- **Criterios de aceptación:** el jugador **ve** el rastro antes de que la columna gire · el cambio de carril es suave (interpolación) · 200 obreras ≤ 2 ms por tick de simulación.
- **Riesgos:** oscilación entre carriles (mitigación: `straightBias`, sin decisión durante la transición) · la legibilidad del rastro en la vista lateral.

## Fase 4 — Objetos defensivos y colocación

- **Objetivo:** seleccionar, colocar (clic, arrastrar, cursor de casillas) y retirar objetos con validación y fantasma.
- **Sistemas:** Defense System (factoría, `wall`, `producer` sin economía todavía, `chalk`), PlacementRules, Toolbar, PlacementGhost, contextos de entrada `ObjectSelection`/`ObjectPlacement`/`ObjectInspection`, bloqueo de hormigas por muros (Attacking sin daño todavía).
- **Dependencias:** Fase 3.
- **Archivos:** `src/engine/grid/PlacementRules.ts`, `src/game/defenses/*`, `src/game/input/*`, `src/presentation/ui/{Toolbar,PlacementGhost,InspectPanel}.ts`, `src/presentation/views/DefenseView.ts`, `src/data/defenses.json` (contenido MVP), `src/data/input/input-contexts.json`.
- **Entregables:** colocar molino, fardo, gallina y tiza; la tiza borra la feromona y desvía la columna; los muros detienen a las hormigas.
- **Pruebas:** reglas de colocación (piedra, ocupada, surco, fuera de límites) · el comando se valida otra vez en el tick · la tiza desvía al carril vecino (simulación) · el drag no dispara SELECT · `SELECT→PLACE_OBJECT` en ObjectPlacement · Mayús+clic colocación continua · teclado: cursor de casillas + Enter.
- **Criterios de aceptación:** colocación con ratón, táctil (drag desde la tarjeta con offset del dedo) y teclado · motivo visible al fallar · 0 acciones duplicadas en la batería de conflictos.
- **Riesgos:** conflicto entre arrastrar para colocar y paneo de cámara (mitigación: contexto) · precisión táctil en casillas pequeñas.

## Fase 5 — Combate, proyectiles y colisiones

- **Objetivo:** daño completo en ambos sentidos.
- **Sistemas:** Combat (DamageResolver), Status Effects (slow, stun, stuck, knockback), Projectile System con pools, TargetingSystem, AttackSystem, DeathSystem, behaviors `melee`, `lane_shooter`, `catapult`, `aura`, `trap`, `pouncer`, `pusher` (implementados ya aunque su contenido llegue en la Fase 8), escudo frontal, vulnerabilidades por tag.
- **Dependencias:** Fase 4.
- **Archivos:** `src/engine/{combat,status,projectiles}/*`, `src/game/defenses/behaviors/*`, `src/data/{projectiles,status-effects}.json`, `src/presentation/views/{ProjectileView,FxView}.ts`.
- **Entregables:** la gallina se come una obrera de un picotazo; las hormigas muerden y destruyen fardos; el soldado muerde los muros el doble de rápido.
- **Pruebas:** orden de resolución del daño (tabla de casos: aire, enterrado, escudo frontal frente a arco, armadura mínima 1, vulnerabilidad) · apilado de estados (`max` en slow: lluvia + aspersor = 50 %) · pool sin fugas (crear y destruir 10 000 proyectiles → el tamaño del pool es estable) · la parábola ignora muros · las abejas golpean a las aladas.
- **Criterios de aceptación:** combate estable con 100 proyectiles · 0 asignaciones por frame en los bucles calientes (perfil del navegador) · la muerte suelta una miga (todavía sin valor).
- **Riesgos:** el orden de los sistemas (daño el mismo tick en que muere) · la coherencia del contacto en los cambios de carril.

## Fase 6 — Economía y poderes

- **Objetivo:** granos, migas y poderes de la familia.
- **Sistemas:** Economy (Wallet, producers, pickups), Ability System + efectos `global_status`, `pheromone_clear`, `producer_multiplier`, `lane_sweep`, `move_defense`; UI GrainCounter, AbilityBar; contexto `AbilitySelection`.
- **Dependencias:** Fase 5.
- **Archivos:** `src/engine/{economy,abilities}/*`, `src/game/abilities/effects/*`, `src/data/abilities.json`, `src/presentation/ui/{GrainCounter,AbilityBar}.ts`, `src/presentation/views/PickupView.ts`.
- **Entregables:** el molino produce cada 8 s; las migas dan 5 granos; la colocación cuesta granos; la lluvia ralentiza un 50 % durante 8 s con una recarga de 60 s (los 6 poderes implementados; el MVP solo expone la lluvia).
- **Pruebas:** producción por acumulador independiente de los FPS · `trySpend` no deja saldo negativo · Cosecha ×2 durante 15 s · recargas exactas [canon] · humo borra todo · la Mano de la abuela conserva la salud · el perro empuja a la cola del nido (Q5) · validación del canon (costes y recargas).
- **Criterios de aceptación:** los costes y recargas coinciden con el canon (prueba automática) · recoger migas con tap, clic y hover (accesibilidad).
- **Riesgos:** la ambigüedad de Q5 (perro) · la UX táctil de la Mano de la abuela.

## Fase 7 — Oleadas y avalanchas → cierra el hito M1

- **Objetivo:** nivel 1 completo y ganable con ritmo calma → oleadas → avalancha.
- **Sistemas:** WaveScheduler, BudgetComposer, FarmWaveRules (aviso de 5 s, rastro de avalancha, calma de 15 s), AdaptiveDirector, RulesSystem (granero, victoria y derrota), Victory/Defeat/Results básicas, WaveMeter, GranaryBar, música por estados (mínima), cámara **Plano del granjero** (mapa de calor) y build de publicación.
- **Dependencias:** Fase 6.
- **Archivos:** `src/engine/waves/*`, `src/game/waves/*`, `src/game/rules/*`, `src/data/levels/huerto_manana.json`, `src/presentation/cameras/CameraDirector.ts` (lateral + planner), `src/presentation/views/PheromoneHeatmap.ts`, `src/presentation/scenes/{Victory,Defeat,Results}.ts`, `.github/workflows/pages.yml` (o guía para itch.io).
- **Entregables:** **M1 jugable y publicado.**
- **Pruebas:** el guion produce la composición esperada con una semilla · el presupuesto se respeta · la avalancha 3–4× (nivel 1: 30 obreras [canon]) en columna por el rastro · el aviso a −5 s exactos · 15 s de calma · el director adaptativo solo añade alada/ladrona o retrasa (nunca vida) · victoria = nido vacío + 0 vivas · derrota = granero a 0 · bot de simulación que juega el nivel 1 con una estrategia fija gana en un tiempo de 4–6 min.
- **Criterios de aceptación:** un jugador nuevo completa el nivel 1 con ratón y con táctil · la duración está en [4, 6] min con el bot · el aviso da tiempo real para colocar tiza (bot con reacción de 2 s).
- **Riesgos:** curva de dificultad (mitigación: bot de balance) · legibilidad del aviso en móviles.

## Fase 8 — Tipos avanzados de hormigas y Reina

- **Objetivo:** cortadora, alada, excavadora, ácida, puente, ladrona y reina, solo con datos + behaviors.
- **Sistemas:** behaviors `cortadora` (dato), `alada` (capa air), `excavadora` (Burrowing), `acida` (RangedAttack + proyectil), `puente` (Bridging + inmunidades), `ladrona` (seek_target BFS, Steal, Flee), `reina` (BT mínimo, RewriteTrails cada 20 s, LayEggs); defensas restantes en datos (espantapájaros, panal, aspersor, charco, miel, catapulta, gato, ventilador).
- **Dependencias:** Fase 7.
- **Archivos:** `src/game/ants/behaviors/*`, `src/engine/ai/BehaviorTree.ts`, `src/data/{ants,defenses,projectiles}.json`.
- **Pruebas:** una prueba de simulación por tipo con su contraestrategia del canon (la catapulta daña a la cortadora y la gallina no; solo el gato y las abejas tocan a la alada; la excavadora pasa bajo **solo** el primer obstáculo; la ácida hace ×3 a inflamables; la puente ignora el charco; la ladrona roba al molino más cercano y suelta lo robado al morir; la Reina reescribe los rastros cada 20 s exactos) · la miel con rescate · el espantapájaros empuja solo a obreras · el ventilador cada 10 s.
- **Criterios de aceptación:** **no se ha modificado ningún archivo de `src/engine/`**, salvo el BT nuevo y las correcciones justificadas en un ADR · todas las pruebas de contraestrategia en verde.
- **Riesgos:** la interacción entre la excavadora y los cambios de carril · el rendimiento del BFS de la ladrona (5×9: trivial; cachear por versión de la cuadrícula).

## Fase 9 — Cámaras y escenarios

- **Objetivo:** las 6 perspectivas y los 5 escenarios con su ambiente.
- **Sistemas:** CameraDirector completo (ojo de hormiga, minimapa del nido, seguimiento de la Reina, foto de la victoria, shake, zoom y paneo con límites), Environment (día/noche, lluvia, faroles), AudioDirector (ambiente y stems).
- **Dependencias:** Fase 7 (y la 8 para la cámara de la Reina).
- **Archivos:** `src/presentation/{cameras,environment,audio}/*`, `src/data/{scenarios,cameras,audio}.json`, grupos de assets por escenario.
- **Pruebas:** la cola de prioridades de cámara · la entrada nunca queda bloqueada durante tomas automáticas · `reduceCameraMotion` desactiva el shake y el ojo de hormiga · liberación de texturas al cambiar de escenario (memoria estable tras 5 cambios).
- **Criterios de aceptación:** 60 FPS con 4 cámaras activas en el escenario de estrés · la UI no se escala con el zoom.
- **Riesgos:** coste de render de varias cámaras (mitigación: `ignore` por capas y minimapa a resolución reducida o con actualización cada N frames).

## Fase 10 — Niveles y progresión

- **Objetivo:** 5 niveles, desbloqueos, estrellas, récords, logros, dificultades y la pantalla Loadout.
- **Sistemas:** Level System, Progression, LevelSelection, Loadout.
- **Dependencias:** Fases 8 y 9.
- **Archivos:** `src/data/levels/*.json`, `src/data/{progression,achievements,difficulty}.json`, `src/engine/progression/*`, escenas `LevelSelection`, `Loadout`.
- **Pruebas:** validación cruzada de los 5 niveles · el bot completa cada nivel en 4–6 min en Normal · desbloqueos encadenados · dificultad sin tocar la vida (esquema).
- **Criterios de aceptación:** recorrido completo 1→5 · cada avalancha final coincide con la tabla canónica.
- **Riesgos:** balance de los niveles 4–5 (mitigación: Fase 12).

## Fase 11 — Interfaz y experiencia de usuario

- **Objetivo:** UI completa, tutorial, ajustes, controles completos (gamepad, accesibilidad, layout táctil generado).
- **Sistemas:** UI System completo, Tutorial, Settings, GamepadAdapter, AccessibilityManager, ControlLayoutGenerator, ControlProfileManager (reasignación), iconos de ayuda según el dispositivo.
- **Dependencias:** Fase 10.
- **Archivos:** `src/presentation/ui/*`, `src/presentation/scenes/{Settings,Tutorial}.ts`, `src/engine/input/{ControlProfileManager,AccessibilityManager,ControlLayoutGenerator}.ts`, `src/presentation/input/PhaserGamepadAdapter.ts`, `src/data/input/*`, `src/data/levels/tutorial.json`, `src/data/i18n/es.json`.
- **Pruebas:** E2E con Playwright para los 4 perfiles (ver INPUT_SYSTEM §12) · resoluciones · cambio de dispositivo en caliente · foco/blur · modo zurdo.
- **Criterios de aceptación:** nivel 1 completable **solo con gamepad** y **solo con teclado** · objetivos táctiles ≥ 48 dp · sin joystick virtual.
- **Riesgos:** soporte irregular de gamepads en los navegadores (mitigación: el mapeo estándar y el aviso si no es `standard`).

## Fase 12 — Persistencia, balance y rendimiento

- **Objetivo:** guardado robusto, curva de dificultad ajustada y rendimiento medido.
- **Sistemas:** SaveService completo (migraciones, copia de seguridad, IndexedDB para repeticiones), InputRecorder (repeticiones), Profiler, partículas adaptativas, bot de balance por lotes.
- **Dependencias:** Fase 11.
- **Archivos:** `src/engine/save/*`, `src/engine/perf/*`, `tests/balance/*`, `tests/perf/*`, ajustes en `src/data/*.json` (retirar `provisional` de lo validado).
- **Pruebas:** migraciones v1→vN · recuperación ante un guardado corrupto · 1000 partidas simuladas por nivel (tasa de victoria del bot "medio" en Normal: 60–80 % [prov]) · escenario de estrés (200 hormigas, 45 defensas, 100 proyectiles, 4 cámaras) con p95 de frame ≤ 16.6 ms.
- **Criterios de aceptación:** ningún valor `provisional` sin revisar en el contenido final (o justificado en `GAME_DESIGN §11`) · el informe de balance se archiva en `docs/` (anexo de `PROJECT_STATUS`).
- **Riesgos:** la calidad del bot como sustituto del jugador (mitigación: pruebas con personas en la Fase 13).

## Fase 13 — Pruebas, pulido y publicación

- **Objetivo:** juego publicado y estable.
- **Sistemas:** todos. Pulido de FX, audio y textos; build optimizada; CI.
- **Dependencias:** Fase 12.
- **Archivos:** `.github/workflows/{ci,pages}.yml`, `vite.config.ts` (base path), `README.md`, página de itch.io (manual).
- **Pruebas:** suite completa + E2E en Chrome, Firefox y Safari (WebKit), y móvil emulado · prueba con 3–5 personas (registro de observaciones).
- **Criterios de aceptación:** build < 15 MB · primera carga < 5 s en 4G simulada · 0 errores en la consola en una partida completa · publicado en GitHub Pages y/o itch.io.
- **Riesgos:** compatibilidad de audio en iOS · rutas base de GitHub Pages.

# ARCHITECTURE — La Granja Resiste

## 1. Visión general

Tres capas con dependencias en un solo sentido:

```
presentation (Phaser)  ──►  game (reglas de la granja)  ──►  engine (núcleo genérico)
        │                                                        ▲
        └────────────────────────────────────────────────────────┘
```

| Capa | Carpeta | Puede importar | No puede importar |
|---|---|---|---|
| **engine** | `src/engine` | nada del proyecto (solo librerías aprobadas: zod) | `game`, `presentation`, `phaser` |
| **game** | `src/game` | `engine` | `presentation`, `phaser` |
| **presentation** | `src/presentation` | `engine`, `game`, `phaser` | — |
| **data** | `src/data` | — (JSON) | — |

Una regla de ESLint (`no-restricted-imports`) y una prueba de arquitectura (`tests/architecture/imports.test.ts`) hacen cumplir estas fronteras.

**Por qué:** la simulación sin Phaser se puede probar en Node, se puede reproducir con una semilla y se puede acelerar ×100 para pruebas de balance (ADR-001, ADR-002).

## 2. Estructura de carpetas

```
antsvsobjects/
├─ .claude/skills/la-granja-resiste/SKILL.md
├─ docs/                          # esta documentación
├─ index.html
├─ package.json  tsconfig.json  vite.config.ts  vitest.config.ts  eslint.config.js
├─ assets-src/                    # ORIGINALES (solo lectura) + manifiestos del pipeline
│  ├─ originals/base/granja_base.jpeg  # hoja base oficial (31 sprites estáticos)
│  ├─ originals/…                 # hojas futuras (animadas o nuevas unidades)
│  └─ manifests/sprite-sources.json
├─ public/
│  └─ assets/                     # generados y servidos
│     ├─ atlases/granja_base.png/.json   # objetos, hormigas, poderes, escenario
│     ├─ atlases/fx.png/.json            # texturas generadas: losetas, partículas
│     ├─ backgrounds/ ui/ audio/ fonts/
├─ tools/
│  ├─ sprites/extract-sheet.ts    # recorte, limpieza de fondo, normalización, atlas
│  ├─ sprites/inspect-sheet.ts    # informe de análisis (como el de SPRITE_ANALYSIS)
│  └─ data/validate-data.ts       # valida todos los JSON (CI)
├─ src/
│  ├─ main.ts                     # crea Phaser.Game y el GameCore
│  ├─ engine/
│  │  ├─ core/        GameCore, GameClock, Timers, EventBus, ServiceRegistry, Rng, Logger, errors
│  │  ├─ world/       World, EntityId, components, ComponentStore, Pool
│  │  ├─ grid/        Grid, CellCoord, Terrain, Occupancy, PlacementRules
│  │  ├─ lanes/       LaneSpace, LaneTransition, SpatialIndex
│  │  ├─ ai/          StateMachine, BehaviorTree (mínimo), Blackboard, Perception
│  │  ├─ combat/      DamagePacket, DamageResolver, Targeting
│  │  ├─ status/      StatusEffectSystem, stacking
│  │  ├─ projectiles/ ProjectileSystem, trajectories
│  │  ├─ economy/     Wallet, Producers, Pickups
│  │  ├─ waves/       WaveScheduler, BudgetComposer, AdaptiveDirector
│  │  ├─ abilities/   AbilitySystem, Cooldown
│  │  ├─ progression/ ProgressionService, Achievements
│  │  ├─ commands/    CommandQueue, GameCommand
│  │  ├─ data/        ContentRegistry, loaders, schemas base
│  │  ├─ save/        SaveService, StorageAdapter (LocalStorage, IndexedDB), migrations
│  │  ├─ input/       UniversalInputManager y compañía (ver INPUT_SYSTEM.md); sin Phaser
│  │  ├─ perf/        Profiler, FrameStats
│  │  └─ debug/       DebugFlags, CheatCommands
│  ├─ game/
│  │  ├─ session/     MatchSession (une todos los sistemas de una partida), SystemPipeline
│  │  ├─ pheromones/  PheromoneField, TrailAuthor, PheromoneNavigator, TrailModifiers
│  │  ├─ ants/        AntFactory, behaviors/{obrera,soldado,cortadora,alada,excavadora,acida,puente,ladrona,reina}.ts
│  │  ├─ defenses/    DefenseFactory, behaviors/{producer,wall,melee,lane_shooter,aura,trap,catapult,chalk,pouncer,pusher}.ts
│  │  ├─ abilities/   effects/{lluvia,gallo,perro,humo,cosecha,mano_abuela}.ts
│  │  ├─ rules/       Granary, VictoryConditions, DifficultyRules
│  │  ├─ waves/       FarmWaveRules (avalancha, aviso, rastro de avalancha)
│  │  ├─ input/       farm-actions.ts (acción → GameCommand), contexts
│  │  └─ content/     registerContent.ts (registra comportamientos por id)
│  ├─ presentation/
│  │  ├─ scenes/      Boot, Preload, MainMenu, LevelSelection, Loadout, Game, Hud, Pause,
│  │  │               Victory, Defeat, Results, Settings, Tutorial
│  │  ├─ projection/  BoardProjection (lógico ↔ píxel), LateralProjection, TopDownProjection
│  │  ├─ views/       ViewRegistry, AntView, DefenseView, ProjectileView, PickupView,
│  │  │               PheromoneView, PheromoneHeatmap, BoardView, FxView
│  │  ├─ cameras/     CameraDirector, camera presets
│  │  ├─ animation/   AnimationRegistry, AnimationController, ProceduralAnimator (presets de títere)
│  │  ├─ audio/       AudioDirector, MusicStateMachine
│  │  ├─ environment/ EnvironmentRenderer (cielo, luz, lluvia, niebla, viento)
│  │  ├─ ui/          widgets (Toolbar, AbilityBar, GrainCounter, GranaryBar, WaveMeter, Tooltip…)
│  │  ├─ input/       PhaserKeyboardAdapter, PhaserPointerAdapter, PhaserGamepadAdapter
│  │  └─ debug/       DebugOverlay, DebugPanel
│  └─ data/          (JSON validado; ver DATA_CONFIGURATION.md)
│     ├─ ants.json defenses.json projectiles.json abilities.json status-effects.json
│     ├─ terrain.json scenarios.json balance.json difficulty.json cameras.json audio.json
│     ├─ animations.json assets-manifest.json achievements.json progression.json
│     ├─ levels/huerto_manana.json …
│     ├─ input/ controls.json input-actions.json keyboard-mapping.json gamepad-mapping.json
│     │         touch-layout.json input-contexts.json accessibility.json
│     └─ i18n/es.json
└─ tests/  unit/ integration/ sim/ balance/ perf/ architecture/ e2e/
```

`inicio.ts` (vacío, en la raíz) no forma parte de la arquitectura. Se elimina en la Fase 1 con el permiso del usuario.

## 3. Módulos y responsabilidades

| Módulo | Capa | Responsabilidad | Depende de |
|---|---|---|---|
| GameCore | engine/core | Arranque, registro de servicios, configuración, manejo global de errores | EventBus, ServiceRegistry, Logger |
| GameClock + Timers | engine/core | Paso fijo (60 Hz), acumulador, escala de tiempo (pausa, ×2 en depuración), temporizadores de simulación | — |
| EventBus | engine/core | Eventos tipados síncronos (inmediatos) y en cola (se vacían al final del tick) | — |
| Rng | engine/core | PRNG con semilla (mulberry32) y sub-streams por sistema | — |
| World | engine/world | Entidades (`EntityId` numérico), almacenes de componentes, consultas, pools | — |
| Grid | engine/grid | Filas, columnas, terreno, ocupación, reglas de colocación, coordenadas lógicas | data |
| LaneSpace | engine/lanes | Posición continua `(lane, x)`, transiciones entre carriles, índice espacial por carril | Grid |
| AI | engine/ai | Máquina de estados jerárquica + árbol de comportamiento mínimo + percepción | World, LaneSpace |
| Combat | engine/combat | Paquetes de daño, armadura, resistencias, escudos, críticos, curación, muerte | World, Status |
| Status | engine/status | Efectos temporales con reglas de apilado e inmunidades | World, data |
| Projectiles | engine/projectiles | Trayectorias (lineal, parabólica, teledirigida…), pooling, impacto | World, LaneSpace, Combat |
| Economy | engine/economy | Monedero, productores, recolectables, transacciones | EventBus |
| Waves | engine/waves | Planificación de oleadas, presupuesto, composición, director adaptativo | Rng, data |
| Abilities | engine/abilities | Recargas, objetivos, ejecución de efectos registrados | World, EventBus |
| Progression | engine/progression | Desbloqueos, estrellas, récords, logros | SaveService |
| Commands | engine/commands | Cola de `GameCommand` (entrada, IA de prueba, repeticiones) | — |
| ContentRegistry | engine/data | Carga y valida JSON. Expone definiciones inmutables y registra comportamientos | zod |
| SaveService | engine/save | Persistencia versionada con migraciones | StorageAdapter |
| Input | engine/input | Dispositivos → acciones abstractas → contextos (ver INPUT_SYSTEM.md) | — (adaptadores en presentation) |
| Pheromones | game/pheromones | Campo de feromonas, autoría de rastros, navegación, modificadores | Grid, LaneSpace, EventBus |
| Ants / Defenses | game | Fábricas y comportamientos registrados por id | engine/* |
| MatchSession | game/session | Ensambla los sistemas de un nivel y los ejecuta en orden fijo | todo engine + game |
| Rules | game/rules | Granero, victoria y derrota, dificultad | World, Waves |
| Presentation | presentation | Escenas, vistas, cámaras, animación, audio, UI, entorno, depuración | engine, game, phaser |

## 4. Interfaces clave

```ts
// engine/core
interface SimSystem {
  readonly id: string;
  init?(ctx: SimContext): void;
  update(dt: number, ctx: SimContext): void;   // dt fijo = 1/60 s
  dispose?(): void;
}
interface SimContext {
  readonly world: World;
  readonly grid: Grid;
  readonly lanes: LaneSpace;
  readonly events: EventBus<SimEvents>;
  readonly rng: Rng;
  readonly clock: Readonly<ClockState>;   // time, tick, timeScale
  readonly content: ContentRegistry;
  readonly services: ServiceRegistry;
}

// engine/commands
type GameCommand =
  | { type: 'place'; defId: string; cell: CellCoord }
  | { type: 'remove'; cell: CellCoord }
  | { type: 'move'; from: CellCoord; to: CellCoord }          // Mano de la abuela
  | { type: 'castAbility'; abilityId: string; target?: AbilityTarget }
  | { type: 'collectPickup'; pickupId: EntityId }
  | { type: 'pause' | 'resume' }
  | { type: 'debug'; op: DebugOp };

// game/session
interface MatchSession {
  start(level: LevelDef, loadout: Loadout, seed: number): void;
  enqueue(cmd: GameCommand): void;
  advance(realDeltaSec: number): number;   // devuelve el alpha de interpolación
  snapshot(): MatchSnapshot;               // solo lectura para vistas y pruebas
  readonly events: EventBus<SimEvents>;
}
```

## 5. Orden fijo de sistemas por tick

| # | Sistema | Nota |
|---|---|---|
| 1 | CommandApplySystem | Aplica la cola de comandos (colocar, poderes, recoger) |
| 2 | AbilitySystem | Recargas y efectos activos |
| 3 | WaveSystem | Director: aviso, aparición, avalancha |
| 4 | PheromoneSystem | Depósito, evaporación, modificadores (tiza, aspersor), rastros de avalancha y de la Reina |
| 5 | PerceptionSystem | Rellena las pizarras de la IA (objetivo delante, casilla, rastro) |
| 6 | AiSystem | Máquinas de estados de hormigas y defensas → intenciones |
| 7 | MovementSystem | Avance, cambio de carril, empujes, enterrado |
| 8 | TrapSystem | Charco, miel, atascos |
| 9 | TargetingSystem | Las defensas eligen objetivo |
| 10 | AttackSystem | Cuerpo a cuerpo, auras, disparos (genera proyectiles) |
| 11 | ProjectileSystem | Trayectorias, colisiones, impactos |
| 12 | DamageSystem | Resuelve los `DamagePacket` en cola |
| 13 | StatusEffectSystem | Ticks, expiraciones |
| 14 | EconomySystem | Producción, migas, caducidad de recolectables |
| 15 | DeathSystem | Elimina entidades, suelta migas, devuelve al pool |
| 16 | RulesSystem | Granero, victoria y derrota |
| 17 | EventFlush | Emite los eventos en cola a la presentación |

## 6. Catálogo de eventos (sim → presentación y otros sistemas)

| Evento | Payload | Consumidores |
|---|---|---|
| `match/started` `match/paused` `match/resumed` | `{levelId}` | UI, audio, cámaras |
| `match/won` `match/lost` | `{stats}` | escenas Victory/Defeat, progresión |
| `ant/spawned` | `{id, typeId, lane, x}` | ViewRegistry, minimapa |
| `ant/stateChanged` | `{id, state}` | AnimationController |
| `ant/laneChanging` | `{id, from, to}` | AntView |
| `ant/died` | `{id, typeId, cause}` | FX, audio, stats |
| `ant/reachedGranary` | `{id, damage}` | GranaryBar, shake de cámara |
| `ant/stole` | `{id, amount, fromDefense}` | UI, audio |
| `defense/placed` `defense/removed` `defense/moved` | `{id, defId, cell}` | vistas, audio |
| `defense/damaged` `defense/destroyed` | `{id, hp}` | vistas |
| `defense/attacked` | `{id, kind}` | animación, audio |
| `projectile/fired` `projectile/hit` | `{id, kind, pos}` | ProjectileView, FX |
| `damage/dealt` | `{target, amount, blocked}` | números flotantes (opcional) |
| `status/applied` `status/expired` | `{target, effectId}` | tintes, iconos |
| `economy/changed` | `{grains, delta, reason}` | GrainCounter |
| `pickup/spawned` `pickup/collected` `pickup/expired` | `{id, value}` | PickupView, audio |
| `pheromone/changed` | `{dirtyCells: CellCoord[]}` | PheromoneView (redibujado incremental) |
| `pheromone/erased` | `{cells, source}` | FX, stats |
| `wave/scheduled` | `{waveIndex, preview}` | minimapa del nido |
| `wave/warning` | `{kind:'mid'|'final', lanes, trail}` | cámara "ojo de hormiga", audio de tambor, vibración |
| `wave/started` `wave/ended` | `{index, kind}` | música, UI |
| `wave/calm` | `{duration}` | música, UI |
| `ability/activated` `ability/ready` | `{abilityId}` | AbilityBar, FX, audio |
| `boss/spawned` `boss/rewroteTrails` | `{id}` | cámara de seguimiento, música |
| `granary/damaged` | `{hp, max}` | GranaryBar |

Los eventos de entrada (`input/*`) **no** pasan por este bus. Tienen su propio despachador (ver INPUT_SYSTEM.md).

## 7. Integración con Phaser

- **Una sola `GameScene`** contiene el mundo y todas las cámaras (lateral, cenital, minimapa, seguimiento). `HudScene` se lanza en paralelo para la UI de pantalla. `PauseScene` es una superposición.
- `GameScene.update(time, delta)` → `session.advance(delta/1000)` → `views.sync(snapshot, alpha)`. Las vistas interpolan la posición entre ticks.
- Los sprites son **vistas pasivas** creadas por `ViewRegistry` al recibir `*/spawned`, y devueltas a un pool al recibir `*/died`.
- La **capa táctica** (plano cenital y mapa de calor) se dibuja en otra zona del espacio del mundo (por ejemplo `x ≥ 4000`). Una cámara propia la enfoca y la cámara principal la `ignore` (ADR-011).

## 8. Diagramas

### 8.1 Arquitectura general

```mermaid
flowchart TB
  subgraph Presentation["presentation (Phaser)"]
    Scenes[Escenas]
    Views[ViewRegistry y Vistas]
    Cam[CameraDirector]
    Anim[AnimationController]
    Audio[AudioDirector]
    UI[HUD y UI]
    Env[EnvironmentRenderer]
    InAd[Adaptadores de entrada Phaser]
    Dbg[DebugOverlay]
  end
  subgraph Game["game (reglas de la granja)"]
    Session[MatchSession]
    Pher[Pheromones]
    Ants[Ants behaviors]
    Defs[Defense behaviors]
    Abil[Ability effects]
    Rules[Rules y Granary]
    FarmIn[Farm actions y contextos]
  end
  subgraph Engine["engine (genérico, sin Phaser)"]
    Core[GameCore Clock EventBus Rng]
    World[World y Pools]
    Grid[Grid y LaneSpace]
    AI[AI FSM y BT]
    Combat[Combat Status Projectiles]
    Eco[Economy]
    Waves[Waves]
    Prog[Progression]
    Save[SaveService]
    Input[UniversalInputManager]
    Data[ContentRegistry]
  end
  JSON[(src/data JSON)] --> Data
  Storage[(LocalStorage / IndexedDB)] <--> Save
  InAd --> Input --> FarmIn --> Session
  Session --> Pher & Ants & Defs & Abil & Rules
  Game --> Engine
  Session -- eventos --> Views & Anim & Audio & UI & Cam
  Scenes --> Session
```

### 8.2 Dependencias entre módulos

```mermaid
flowchart LR
  Core --> World
  Data --> Grid
  World --> Grid --> Lanes[LaneSpace]
  Lanes --> AI
  Lanes --> Projectiles
  Status --> Combat
  Combat --> Projectiles
  World --> Economy
  Rng --> Waves
  Data --> Waves
  Save --> Progression
  Lanes --> Pheromones
  Grid --> Pheromones
  Pheromones --> AntBehaviors
  AI --> AntBehaviors
  Combat --> AntBehaviors
  Combat --> DefenseBehaviors
  Projectiles --> DefenseBehaviors
  Economy --> DefenseBehaviors
  Waves --> FarmWaves[FarmWaveRules]
  Pheromones --> FarmWaves
  AntBehaviors --> Session[MatchSession]
  DefenseBehaviors --> Session
  FarmWaves --> Session
  Abilities --> Session
  Session --> GameScene
  Input --> FarmActions --> Session
```

### 8.3 Ciclo de vida del juego

```mermaid
stateDiagram-v2
  [*] --> Boot
  Boot --> Preload: config y servicios listos
  Preload --> MainMenu: assets base y JSON validados
  Preload --> FatalError: validación falla
  MainMenu --> LevelSelection
  MainMenu --> Settings
  MainMenu --> Tutorial
  LevelSelection --> Loadout
  Loadout --> Game: carga diferida del escenario
  Game --> Pause
  Pause --> Game
  Pause --> LevelSelection: abandonar
  Game --> Victory
  Game --> Defeat
  Victory --> Results
  Defeat --> Results
  Results --> LevelSelection
  Results --> Game: reintentar
  Settings --> MainMenu
  Tutorial --> Game
```

### 8.4 Flujo de una partida

```mermaid
sequenceDiagram
  participant P as Jugador
  participant IN as Input
  participant GS as GameScene
  participant MS as MatchSession
  participant WD as WaveSystem
  participant V as Vistas y HUD
  GS->>MS: start(level, loadout, seed)
  MS-->>V: match/started
  loop cada frame
    P->>IN: clic, tap o tecla
    IN->>MS: enqueue(GameCommand)
    GS->>MS: advance(delta)
    loop N ticks fijos
      MS->>MS: pipeline de 17 sistemas
      WD-->>MS: aviso, aparición, avalancha
    end
    MS-->>V: eventos en cola
    GS->>V: sync(snapshot, alpha)
  end
  MS-->>GS: match/won o match/lost
  GS->>GS: escena Victory o Defeat → Results
```

### 8.5 IA de hormigas

```mermaid
stateDiagram-v2
  [*] --> Emerging
  Emerging --> Walking
  Walking --> ChangingLane: el rastro apunta a carril vecino
  ChangingLane --> Walking
  Walking --> Attacking: defensa sólida delante
  Attacking --> Walking: defensa destruida
  Walking --> Stuck: trampa, miel o charco
  Stuck --> Walking: fin del atasco o rescate
  Walking --> Stunned: gallo
  Attacking --> Stunned
  Stunned --> Walking
  Walking --> Knockback: espantapájaros, ventilador o perro
  Knockback --> Walking
  Walking --> Special: hook del comportamiento
  Special --> Walking
  Walking --> ReachedGranary: x menor que 0
  Walking --> Dying: vida a 0
  Attacking --> Dying
  Stuck --> Dying
  Dying --> [*]
  ReachedGranary --> [*]
  note right of Special
    excavadora: Burrowing
    ladrona: SeekMill, Steal, Flee
    acida: RangedAttack
    puente: Bridging
    reina: LayEggs, RewriteTrails
  end note
```

### 8.6 Navegación por feromonas

```mermaid
flowchart TD
  A[Hormiga cruza el centro de una casilla] --> B{¿Comportamiento ignora rastros?}
  B -- sí, ladrona o reina --> Z[Navegación propia]
  B -- no --> C[Leer canales W, NW, SW de la casilla]
  C --> D{¿Tiza en la casilla siguiente?}
  D -- sí --> E[Forzar desvío al carril vecino libre]
  D -- no --> F{max intensidad mayor que umbral}
  F -- no --> G[Seguir recto W]
  F -- sí --> H[Puntuar: intensidad x preferencia x penalización]
  H --> I{¿Carril destino válido?}
  I -- no --> G
  I -- sí --> J[Iniciar LaneTransition diagonal]
  E --> J
  G --> K{¿Obrera?}
  J --> K
  K -- sí --> L[Depositar feromona en la dirección tomada]
  K -- no --> M[Fin]
  L --> M
```

### 8.7 Sistema de combate

```mermaid
flowchart LR
  Src[Atacante: defensa, hormiga, proyectil, poder] --> P[DamagePacket<br/>amount, type, delivery, tags, source]
  P --> Q[Cola de daño]
  Q --> R{¿Objetivo puede ser golpeado?<br/>capa air, enterrado, inmunidad}
  R -- no --> X[Descartado: evento blocked]
  R -- sí --> S{¿Escudo direccional?<br/>Cortadora frente a frontal}
  S -- bloquea --> X
  S -- pasa --> T[Multiplicadores: vulnerabilidad por tag, crítico, buffs y debuffs]
  T --> U[Armadura plana y luego escudo HP]
  U --> V[Vida -= daño]
  V --> W{¿vida menor o igual a 0?}
  W -- sí --> D[DeathSystem: migas, evento died, pool]
  W -- no --> E[Efectos on-hit: status]
```

### 8.8 Director de oleadas

```mermaid
stateDiagram-v2
  [*] --> Calm
  Calm --> Wave: termina la calma
  Wave --> Wave: siguiente oleada según el guion
  Wave --> Warning: toca media o final
  Warning --> Avalanche: 5 s de aviso
  Avalanche --> PostCalm: todas las hormigas emitidas
  PostCalm --> Wave: 15 s y quedan oleadas
  PostCalm --> WaitingClear: era la final
  WaitingClear --> Victory: nido vacío y 0 vivas
  state Wave {
    [*] --> Compose
    Compose --> Adapt: presupuesto y plantilla
    Adapt --> Spawn: si va sobrado, +alada o ladrona; si va mal, retraso
    Spawn --> [*]
  }
```

### 8.9 Colocación de objetos

```mermaid
sequenceDiagram
  participant P as Jugador
  participant UI as Toolbar
  participant IC as InputContextStack
  participant BV as BoardView
  participant MS as MatchSession
  participant G as Grid y PlacementRules
  participant E as Economy
  P->>UI: SELECT_OBJECT(gallina)
  UI->>IC: push(ObjectPlacement)
  P->>BV: mueve el puntero o el cursor de casillas
  BV->>G: canPlace(gallina, celda) ¿solo lectura?
  G-->>BV: ok o motivo (piedra, ocupada, surco, coste)
  BV-->>P: fantasma verde o rojo
  P->>IC: PLACE_OBJECT(celda)
  IC->>MS: enqueue(place)
  MS->>G: validar otra vez dentro del tick
  MS->>E: trySpend(100)
  E-->>MS: ok
  MS-->>BV: defense/placed y economy/changed
  IC->>IC: pop(ObjectPlacement) salvo con Mayús o colocación continua
```

### 8.10 Gestión de recursos (economía)

```mermaid
flowchart LR
  Mill[Molino: cada 8 s] -->|+25 x multiplicador de Cosecha| Wallet[(Wallet granos)]
  Death[Hormiga muere] --> Crumb[Miga en el suelo 8 s]
  Crumb -->|tap o hover| Wallet
  Crumb -->|caduca| Gone[Se pierde]
  Thief[Ladrona roba] -->|-25| Wallet
  Thief -->|muere| Crumb
  Wallet -->|trySpend| Place[Colocar objeto]
  Wallet --> Ev[economy/changed → HUD]
```

### 8.11 Cambio de cámaras

```mermaid
stateDiagram-v2
  [*] --> Lateral25D
  Lateral25D --> Planner: CAMERA_SWITCH o modo construir
  Planner --> Lateral25D: CAMERA_SWITCH o Esc
  Lateral25D --> AntEye: wave/warning y la opción está activa
  AntEye --> Lateral25D: 2 s
  Lateral25D --> VictoryShot: match/won
  state "Siempre activas" as Always {
    NestMinimap
    QueenFollow: solo en nivel 5
  }
```

### 8.12 Carga de recursos

```mermaid
sequenceDiagram
  participant B as BootScene
  participant P as PreloadScene
  participant CR as ContentRegistry
  participant AM as assets-manifest.json
  participant L as LevelSelection
  participant G as GameScene
  B->>B: configuración, servicios, guardado
  B->>P: start
  P->>CR: cargar y validar JSON (zod + referencias cruzadas)
  CR-->>P: ok o lista de errores (pantalla FatalError en dev)
  P->>AM: grupos core: UI, fuentes, atlas de hormigas comunes
  P-->>L: barra de progreso completa
  L->>G: start(levelId)
  G->>AM: grupo del escenario (fondo, ambiente, música)
  G->>G: crear animaciones desde animations.json
  G-->>G: al salir, liberar texturas del grupo del escenario
```

### 8.13 Persistencia

```mermaid
flowchart TD
  Ev[match/won, cambio de ajustes, logro] --> PS[ProgressionService o SettingsService]
  PS --> SS[SaveService.save slot]
  SS --> Ser[Serializar SaveData v N + checksum]
  Ser --> Ad{StorageAdapter}
  Ad -->|menor que 1 MB| LS[(LocalStorage)]
  Ad -->|repeticiones y estadísticas grandes| IDB[(IndexedDB)]
  Load[Boot] --> SS2[SaveService.load]
  SS2 --> Ver{¿versión antigua?}
  Ver -- sí --> Mig[Migraciones en cadena v1→v2→…]
  Ver -- no --> Val[Validar con zod]
  Mig --> Val
  Val -- corrupto --> Bak[Restaurar copia de seguridad o valores por defecto]
  Val -- ok --> State[Estado en memoria]
```

## 9. Motor genérico frente a contenido de la granja

| Genérico (`engine`, reutilizable) | Exclusivo de la granja (`game` + `data`) |
|---|---|
| Reloj, eventos, RNG, servicios, comandos | MatchSession y el orden concreto del pipeline |
| World, pools, componentes base | Comportamientos de las 9 hormigas y los 12 objetos |
| Grid, terreno por datos, reglas de colocación por tags | Terrenos piedra, charco, surco; granero y nido |
| LaneSpace y transiciones | Campo de feromonas y TrailModifiers (tiza, aspersor, humo, Reina) |
| FSM y BT mínimos, percepción | Estados especiales (Burrowing, Steal, Bridging…) |
| Daño, estados alterados, proyectiles | Escudo de hoja, vulnerabilidad `inflamable` |
| Monedero, productores, recolectables | Granos y migas |
| Planificador de oleadas, presupuesto, director adaptativo | Avalancha, aviso, rastro de avalancha |
| Habilidades con recarga | Los 6 poderes de la familia |
| Guardado, progresión, input universal | Contextos y acciones concretas de la granja |

Las expansiones previstas (nuevas hormigas, animales, defensas, poderes, escenarios, jefes, recursos o condiciones de victoria) entran como **datos + un comportamiento registrado**, sin tocar `engine`. Un nuevo **modo de navegación** se registra en `PheromoneNavigator` como una estrategia (`NavigationStrategy`) más.

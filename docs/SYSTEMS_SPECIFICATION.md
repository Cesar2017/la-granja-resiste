# SYSTEMS_SPECIFICATION — La Granja Resiste

La numeración sigue la sección 4 de la misión. Cada sistema indica: **responsabilidad**, **interfaces**, **reglas**, **eventos**, **fase** y **alcance** (MVP = primera versión jugable · Completo = v1.0 · Futuro = expansión documentada, no se implementa ahora).

Convenciones: tiempo en segundos, distancias en casillas, `dt` fijo = 1/60 s.

---

## 1. Game Core (`engine/core`) — Fase 1

**Responsabilidad:** arranque, ciclo de vida, configuración, tiempo, servicios, eventos y errores.

```ts
class GameCore {
  static async boot(cfg: CoreConfig): Promise<GameCore>;
  readonly services: ServiceRegistry;   // get<T>(key: ServiceKey<T>): T
  readonly events: EventBus<AppEvents>; // eventos de aplicación (no de simulación)
  readonly config: Readonly<RuntimeConfig>;
  shutdown(): void;
}

class GameClock {
  readonly fixedDt = 1 / 60;
  timeScale = 1;          // 0 = pausa; 2, 4 en depuración
  time = 0; tick = 0;
  /** Devuelve los ticks a ejecutar y el alpha de interpolación. Limita a 5 ticks por frame (anti espiral). */
  advance(realDt: number): { ticks: number; alpha: number };
}
class Timers { after(sec: number, fn: () => void): TimerId; every(sec: number, fn): TimerId; cancel(id): void; }

class EventBus<E extends Record<string, unknown>> {
  on<K extends keyof E>(k: K, fn: (p: E[K]) => void): Unsubscribe;
  emit<K extends keyof E>(k: K, p: E[K]): void;     // inmediato (dentro de la simulación)
  queue<K extends keyof E>(k: K, p: E[K]): void;    // se entrega en EventFlush
  flush(): void;
}
class Rng { constructor(seed: number); next(): number; int(a: number, b: number): number; pick<T>(a: readonly T[]): T; fork(name: string): Rng; }
```

**Reglas:**

- `realDt` se limita a 0.25 s (pestaña en segundo plano). `visibilitychange` → pausa automática.
- Errores: `GameError` con `code` y `context`. Un error en una vista se registra y no detiene la simulación. Un error en la simulación pausa la partida y abre un diálogo (en desarrollo, la traza completa).
- La configuración se carga de `balance.json` (global) y de los ajustes del usuario (SaveService).

## 2. Scene Manager (`presentation/scenes`) — Fases 1 y 11

| Escena | Tipo | Responsabilidad |
|---|---|---|
| `Boot` | única | Crea GameCore, carga el guardado y una configuración mínima |
| `Preload` | única | Valida el JSON, carga los grupos `core` del manifiesto y muestra el progreso |
| `MainMenu` | única | Jugar, Ajustes, Tutorial, Créditos |
| `LevelSelection` | única | Mapa de los 5 niveles, estrellas, bloqueo |
| `Loadout` | única | Elegir objetos y poderes (límites [prov] 8 y 3) |
| `Game` | principal | Mundo, MatchSession, cámaras del mundo |
| `Hud` | paralela a Game | UI de pantalla con su propia cámara, sin zoom |
| `Pause` | superpuesta | Reanudar, Reiniciar, Ajustes, Salir. `Game` queda en `pause()` |
| `Victory` / `Defeat` | superpuestas | Animación corta → `Results` |
| `Results` | única | Estrellas, récords, desbloqueos y botones |
| `Settings` | superpuesta o única | Audio, controles, accesibilidad, cámara |
| `Tutorial` | variante de Game | Nivel guiado: `levels/tutorial.json` + script de pasos |

Transiciones con `SceneRouter.go(key, data)` (envoltorio de `scene.start/launch/stop` que aplica fundidos y libera recursos). Cada escena declara `assetGroups` en su `init`.

## 3. Entity System (`engine/world`) — Fase 1

**Decisión (ADR-003):** mini-ECS con **almacenes de componentes por tipo** y **sistemas** que iteran. No hay herencia de clases de entidad ni se usa una librería ECS.

```ts
type EntityId = number & { __brand: 'EntityId' };
interface Components {
  kind: { kind: 'ant' | 'defense' | 'projectile' | 'pickup' | 'effect' | 'env'; defId: string };
  lanePos: { lane: number; x: number; layer: 'ground' | 'air' | 'under' };
  cell: { row: number; col: number };                 // defensas y trampas
  health: { hp: number; max: number };
  armor: { flat: number; resist: Partial<Record<DamageType, number>> };
  shield: { hp: number; directional?: 'frontal' };    // hoja de la Cortadora (directional, sin hp)
  faction: { side: 'farm' | 'colony' };
  tags: { set: ReadonlySet<string> };                 // 'muro','inflamable','obrera','jefe','cultivo'…
  mover: { speed: number; dir: -1 | 1; state: MoveState };
  laneTransition: { from: number; to: number; t: number; dur: number } ;
  navigator: { strategyId: string; lastCellX: number };
  ai: { fsmId: string; state: string; bb: Blackboard };
  attacker: { profileId: string; cooldown: number };
  producer: { every: number; amount: number; acc: number };
  status: { effects: ActiveEffect[] };
  pickup: { value: number; ttl: number };
  projectile: ProjectileState;
}
class World {
  create(): EntityId;  destroy(id: EntityId): void;   // destrucción diferida hasta DeathSystem
  add<K extends keyof Components>(id: EntityId, k: K, v: Components[K]): void;
  get<K>(id, k): Components[K] | undefined;  has(id, k): boolean;
  query<K extends keyof Components>(...ks: K[]): Iterable<EntityId>; // con caché por firma
}
```

- Las **fábricas** (`AntFactory`, `DefenseFactory`) componen la entidad a partir de su definición JSON.
- Los ids se reciclan con generación (`index | gen << 20`) para que una referencia antigua no apunte a otra entidad.
- Tipos de entidad soportados: hormigas, defensas, proyectiles, trampas (defensas sin `health`), efectos (con `ttl`), recolectables (migas), jefes (hormiga con tag `jefe`) y ambientales (charco natural dinámico, montículo de excavadora).

## 4. Grid System (`engine/grid`) — Fase 1

```ts
interface CellCoord { readonly row: number; readonly col: number }   // row = carril 0..4 (arriba→abajo)
class Grid {
  readonly rows: number; readonly cols: number;
  terrain(c: CellCoord): TerrainDef;            // de terrain.json
  occupant(c: CellCoord): EntityId | null;
  inBounds(c): boolean;
  neighbors(c, mode: '4' | '8'): CellCoord[];
  cellAtX(x: number): number;                   // floor(x), con límites
  setOccupant(c, id | null): void;              // solo PlacementService
}
interface PlacementRules {
  canPlace(defId: string, c: CellCoord, ctx): PlacementResult; // {ok} | {ok:false, reason}
}
type PlacementFailure = 'out_of_bounds' | 'occupied' | 'terrain_forbidden' | 'needs_tag' | 'no_funds' | 'not_in_loadout' | 'cooldown';
```

- Terreno por datos: `buildable`, `walkable`, `allowedTags` (`surco` → `["cultivo"]`), `slow` (charco), `visual`.
- **Coordenadas lógicas:** fila y columna enteras para casillas; `x` continuo para el movimiento (0 = borde del granero, 9 = borde del nido). **Coordenadas visuales:** solo `BoardProjection` (presentación). La simulación nunca ve píxeles.
- Selección: `GridCursor` (en `game/input`) mantiene la casilla enfocada para teclado y gamepad.
- Colisiones: no hay física. Se usa contacto por carril y `x` (ver §5).

## 5. Lane System (`engine/lanes`) — Fases 3 y 5

```ts
class LaneSpace {
  readonly lanes: number;
  /** Índice ordenado por x para cada carril y capa. Se reconstruye por inserción cada tick (n pequeño). */
  inLane(lane: number, layer?: Layer): readonly EntityId[];
  firstAhead(lane: number, x: number, dir: -1 | 1, filter): EntityId | null;
  inRange(lane: number, x0: number, x1: number, filter): EntityId[];
  inArea(centerLane: number, x: number, radius: number, filter): EntityId[];
  canEnterLane(lane: number, x: number): boolean;
}
```

- **Movimiento:** `x += dir * speed * speedMul * dt`, donde `speedMul` sale de los estados alterados y los efectos globales (lluvia).
- **Cambio de carril:** solo se decide al cruzar el **centro de una casilla** (`floor(x - 0.5)` cambia). La transición dura lo que tarda en recorrer 1 casilla de `x`. La posición visual interpola entre carriles. La entidad cuenta en **el carril de destino a partir de t ≥ 0.5** (para objetivos y colisiones).
- **Bloqueo:** una hormiga terrestre se detiene si hay una defensa con `health` y tag `bloquea` cuya casilla contiene `x - 0.35` (contacto). Las Aladas (capa `air`) y las excavadoras enterradas (`under`) no se bloquean.
- **Ocupación entre hormigas:** sin colisión entre ellas (van en fila). Para la legibilidad, la vista aplica un pequeño desplazamiento vertical aleatorio fijo por hormiga.
- **Rutas alternativas:** las proporciona el campo de feromonas (§7) o la estrategia propia de la Ladrona (§6).
- **Interacciones entre carriles:** aspersor 3×3, catapulta en área, perro (carril completo), ventilador (carril completo), tiza (desvío a carril vecino).

## 6. Enemy AI System (`engine/ai` + `game/ants`) — Fases 3 y 8

**Arquitectura:** máquina de estados jerárquica (HFSM) compartida + **hooks de comportamiento** por tipo. Un árbol de comportamiento mínimo (`Selector`, `Sequence`, `Condition`, `Action`) **solo** se usa en la Reina (ADR-005).

```ts
interface AntBehavior {
  readonly id: string;                       // 'obrera', 'ladrona'…, referenciado en ants.json
  onSpawn?(e: EntityId, ctx: SimContext): void;
  /** Se llama en Walking al cruzar un centro de casilla; puede devolver un estado especial. */
  onCellCenter?(e, ctx): StateRequest | void;
  /** Al encontrar un bloqueo: atacar (por defecto), excavar, saltar… */
  onBlocked?(e, blocker: EntityId, ctx): StateRequest | void;
  specialStates?: Record<string, StateHandler>;    // 'Burrowing', 'SeekMill', 'Steal', 'Flee'…
  navigation?: string;                       // id de NavigationStrategy; por defecto 'pheromone'
}
interface StateHandler { enter?(e, ctx): void; update(e, dt, ctx): StateRequest | void; exit?(e, ctx): void; }
```

Estados comunes (diagrama en ARCHITECTURE §8.5): `Emerging, Walking, ChangingLane, Attacking, Stuck, Stunned, Knockback, Dying, ReachedGranary`. Hay **prioridad** de transición: `Dying > Stunned > Knockback > Stuck > comportamiento`.

**Percepción** (`PerceptionSystem`, una vez por tick): rellena la pizarra con `blockerAhead`, `cellX`, `trailHere`, `nearestMill` (solo si el comportamiento lo pide) y `threatInRange`.

| Tipo | Hooks y estados propios |
|---|---|
| obrera | Deposita feromona al cruzar el centro de cada casilla |
| soldado | `attackSpeedMul: 2` contra tag `muro` (dato, no código) |
| cortadora | Componente `shield.directional = 'frontal'` (dato) |
| alada | `layer: 'air'` (dato). Ignora `onBlocked` y las trampas |
| excavadora | `onBlocked` (primera vez) → `Burrowing` (capa `under`, avanza hasta la casilla siguiente al bloqueo) → `Emerging` → obrera |
| acida | `RangedAttack`: si hay una defensa a ≤ 2 casillas delante, se detiene y escupe (proyectil `acido`) |
| puente | Inmunidad a `slow` de terreno y de charco. `Bridging` si hay ≥ 3 puentes en la misma casilla de charco [prov] |
| ladrona | `navigation: 'seek_target'`: BFS en la cuadrícula hasta el molino más cercano (recalculado si ese molino desaparece). Luego `Steal` (1.5 s) y `Flee` (dir +1 hacia el nido, clip `run`). Ignora las feromonas. |
| reina | BT: `RewriteTrails` cada 20 s [canon] · `LayEggs` cada 12 s [prov] (2 obreras en su carril) · `Walk` muy lento · `Attack` |

**Navegación:** el núcleo de movimiento es único (`MovementSystem`). Cada tipo solo elige **estrategia** (`pheromone`, `straight`, `seek_target`). Así no se duplica la navegación.

## 7. Pheromone System (`game/pheromones`) — Fase 3 (pieza central)

### 7.1 Modelo

```ts
type TrailDir = 'W' | 'NW' | 'SW';        // NW = al carril de arriba (row-1); SW = al de abajo (row+1)
class PheromoneField {
  // Float32Array [rows * cols * 3]: intensidad 0..1 por casilla y dirección
  get(c: CellCoord, d: TrailDir): number;
  deposit(c, d, amount: number, source: TrailSource): void;   // satura a 1
  erase(cells: Iterable<CellCoord>, source: EraseSource): void;
  eraseAll(source): void;
  decay(dt: number): void;                                    // I *= 0.5^(dt/halfLife)
  /** Marca de no-depósito: la tiza impide que se repinte. */
  setBlockedDeposit(c, on: boolean): void;
  dirty(): ReadonlySet<number>;                               // casillas cambiadas (para la vista)
  version: number;
}
interface Trail { id: string; cells: { c: CellCoord; d: TrailDir }[]; intensity: number; kind: 'worker'|'avalanche'|'queen'|'level' }
class TrailAuthor {           // genera rastros "de diseño": nivel, avalancha, reina
  author(path: Trail, mode: 'add' | 'replace'): void;
  planCrossingPath(fromLane: number, crossLanes: number, rng: Rng, avoid?: CellCoord[]): Trail;
}
```

**Por qué una rejilla de canales y no grafos de rastro:** la consulta en la decisión es O(1), el borrado por área es trivial, se serializa en un `Float32Array` para el mapa de calor, y una evaporación uniforme cuesta 135 floats por tick. Los "rastros" con identidad (`Trail`) solo existen para la autoría y la visualización del aviso.

### 7.2 Parámetros (balance.json, [prov])

| Parámetro | Valor | Descripción |
|---|---|---|
| `halfLife` | 12 s | Evaporación |
| `workerDeposit` | 0.35 | Depósito por obrera y casilla |
| `followThreshold` | 0.15 | Intensidad mínima para seguir un rastro |
| `straightBias` | 1.25 | Multiplicador a favor de seguir recto (estabilidad) |
| `avalancheIntensity` | 1.0 | Rastro de aviso y avalancha (no se evapora mientras dure la avalancha) |
| `queenRewritePeriod` | 20 s | [canon] |
| `sprinklerErasePulse` | 1.0 s | Borrado del aspersor |

### 7.3 Decisión de navegación (al cruzar el centro de la casilla `c`)

```
si comportamiento.navigation != 'pheromone' → delegar
si hay tiza en c o en la casilla siguiente (c.col-1) del mismo carril:
    destino = carril vecino libre (preferencia: el de menor intensidad de amenaza; empate → rng) → transición
    (la tiza además borra la feromona de su casilla en cada tick)
scores = { W: I(c,W)*straightBias, NW: I(c,NW), SW: I(c,SW) }
descartar direcciones con carril fuera de límites o no transitable
mejor = argmax(scores); si scores[mejor] < followThreshold → W
si mejor != W → LaneTransition(row → row±1)
si es obrera y no hay bloqueo de depósito → deposit(c, dirTomada, workerDeposit)
```

- **Intersecciones:** dos rastros que cruzan una casilla compiten por intensidad. Las obreras refuerzan el más usado (realimentación positiva, como en las hormigas reales). Así una columna "arrastra" a las demás.
- **Propagación:** no hay difusión entre casillas (decisión de legibilidad: el jugador ve exactamente dónde está el rastro). La difusión queda documentada como **extensión futura** (`diffusion` en balance, apagado por defecto).
- **Prioridades:** `avalanche` > `queen` > `level` > `worker`, solo para la representación y para "replace". En la simulación todo es intensidad.
- **Detección y seguimiento:** cualquier hormiga con estrategia `pheromone`. La representación (punteado brillante, rojo en el aviso, mapa de calor en el plano cenital) vive en `presentation/views/PheromoneView` y lee `field.dirty()`.

### 7.4 Modificadores

| Fuente | Acción |
|---|---|
| Línea de tiza | `erase(su casilla)` cada tick + `blockedDeposit` + desvío forzado (arriba) |
| Aspersor | `erase(3×3)` cada `sprinklerErasePulse` |
| Humo del fogón | `eraseAll` |
| Reina | `TrailAuthor.author(planCrossingPath(...), 'replace')` cada 20 s |
| Aviso de avalancha | `author(trail, 'add')` 5 s antes; `wave/warning` lleva la ruta para pintarla en rojo |
| Nivel | Rastros iniciales opcionales en `levels/*.json` |

## 8. Combat System (`engine/combat`) — Fase 5

```ts
type DamageType = 'physical' | 'peck' | 'sting' | 'blunt' | 'acid' | 'fire' | 'pure';
type Delivery = 'frontal' | 'arc' | 'area' | 'melee' | 'global';
interface DamagePacket {
  source: EntityId | 'ability' | 'env'; target: EntityId;
  amount: number; type: DamageType; delivery: Delivery;
  canHitAir: boolean; canHitUnder: boolean;
  critChance?: number; critMul?: number;
  onHit?: StatusApplication[];
}
class DamageResolver { enqueue(p: DamagePacket): void; resolveAll(ctx): void; }
```

Orden de resolución (ver diagrama ARCHITECTURE §8.7):

1. **Golpeable:** capa `air` → solo si `canHitAir`. Capa `under` → solo si `canHitUnder`. Inmunidades por tag.
2. **Escudo direccional:** `shield.directional === 'frontal'` y `delivery ∈ {frontal, melee}` → bloqueado (evento `damage/dealt {blocked:true}`).
3. **Multiplicadores:** `vulnerability[tag]` del defensor (p. ej. `inflamable` ×3 contra `acid`), `resist[type]`, buffs y debuffs de estado (`damage_up`, `armor_down`), crítico (Rng del sistema de combate).
4. **Armadura plana** (mínimo 1 de daño) → **escudo HP** → **vida**.
5. **Curación:** paquete con `amount < 0` y `type: 'heal'`, limitado a `max`.
6. vida ≤ 0 → marca `dying`. `DeathSystem` suelta migas (hormigas), libera la casilla (defensas) y devuelve la entidad al pool.

**Ataques directos** (cuerpo a cuerpo: gallina, gato, mordisco de hormiga), **de área** (catapulta, aspersor), **proyectiles** (§10) y **globales** (poderes) generan todos `DamagePacket`. No hay atajos.

## 9. Defense System (`game/defenses`) — Fases 4 y 5

Cada objeto = **definición JSON** + **comportamiento registrado** (`behavior`) + **parámetros** (`params`). Hay 10 comportamientos para 12 objetos:

| behavior | Objetos | Parámetros clave |
|---|---|---|
| `producer` | molino_viento | `every`, `amount` |
| `wall` | fardo_paja, espantapajaros | `scare: {tags:['obrera'], push:1, perTargetCooldown:3}` (opcional) |
| `melee` | gallina | `range:1`, `damage`, `cooldown`, `delivery:'frontal'` |
| `lane_shooter` | panal_abejas | `projectile:'abeja'`, `cooldown`, `canHitAir:true` |
| `aura` | aspersor | `area:'3x3'`, `slow:0.4`, `erasePheromone:true`, `pulse` |
| `trap` | charco_barro, trampa_miel | `mode:'stuck'|'hold_until_rescue'`, `duration`, `ignoresTags:['puente']`, `consumable` |
| `catapult` | catapulta_calabazas | `projectile:'calabaza'`, `aoeRadius`, `minRange`, `cooldown` |
| `chalk` | linea_tiza | `divert:true`, `erase:true` |
| `pouncer` | gato_granero | `range:3`, `priorityTags:['alada']`, `canHitAir:true` |
| `pusher` | ventilador_establo | `every:10`, `push:1.5`, `airPushMul:2` |

Campos comunes: `cost` [canon], `health`, `armor`, `tags`, `blocks`, `range`, `damage`, `cooldown`, `abilities` (lista de habilidades pasivas), `upgrades` y `evolutions` (**Futuro**: el esquema los acepta y el sistema los ignora en v1), `animations` (id de personaje) y `sfx`.

## 10. Projectile System (`engine/projectiles`) — Fase 5

```ts
type Trajectory = 'linear' | 'parabolic' | 'homing' | 'lane_homing';
interface ProjectileDef {
  id: string; trajectory: Trajectory; speed: number; damage: number; type: DamageType; delivery: Delivery;
  pierce?: number; bounce?: number; aoe?: { radius: number; falloff: number };
  canHitAir?: boolean; onHit?: StatusApplication[]; maxLifetime: number; arcHeight?: number;
}
```

- **Pool** por definición (tamaño inicial en `balance.json.pools`). Nunca hay `new` en el bucle caliente.
- **Lineal:** avanza por `x` en su carril; impacta en el primer objetivo golpeable (con `pierce` sigue).
- **Parabólico:** se calcula la `x` de destino al disparar (posición prevista del objetivo). Vuela sin colisionar e impacta al aterrizar (área). Por eso **pasa por encima de muros** y entrega `delivery:'arc'`.
- **Teledirigido / `lane_homing`** (abejas): sigue al objetivo dentro del carril. Si muere, retarget o desaparece.
- **Rebotante** (Futuro): `bounce` → busca el siguiente objetivo en radio.
- **Ácido** (de las hormigas): lineal hacia el oeste contra defensas.
- La vista interpola usando `arcHeight` para el dibujo de la parábola. La simulación solo conoce `t`.

## 11. Status Effect System (`engine/status`) — Fase 5

```ts
interface StatusDef {
  id: 'slow'|'freeze'|'stun'|'poison'|'burn'|'knockback'|'root'|'regen'|'shield'|'damage_up'|'armor_down'|string;
  stacking: 'refresh' | 'extend' | 'stack_intensity' | 'independent' | 'max';
  maxStacks?: number; tickEvery?: number;
  modifiers?: { speedMul?: number; attackSpeedMul?: number; damageMul?: number; armorAdd?: number };
  dot?: { amount: number; type: DamageType };
  blocksActions?: boolean;   // stun, freeze, root (root: sin movimiento pero puede atacar)
}
```

- Reglas de acumulación: `slow` → **max** (gana la ralentización más fuerte, no se suman: lluvia 50 % + aspersor 40 % = 50 %). `stun` → **refresh**. `poison`/`burn` → `stack_intensity` hasta `maxStacks`. `knockback` es instantáneo (un impulso de `x`, no una duración).
- **Inmunidades:** `immunities: string[]` en la definición de la entidad (p. ej. la reina inmune a `knockback` y `stun` > 1 s → se aplica al 50 %, [prov]). Las puentes son inmunes al `slow` con `source: 'terrain'|'mud'`.
- Los efectos globales (lluvia, gallo) se aplican como estado a cada hormiga existente **y** como "aura global" a las que aparecen durante su vigencia.

## 12. Economy System (`engine/economy`) — Fase 6

```ts
class Wallet { readonly grains: number; trySpend(n: number, reason: string): boolean; add(n: number, reason: string): void; }
interface ProducerState { every: number; amount: number; acc: number; multiplier: number }
```

- Producción por acumulador (`acc += dt`) para que sea independiente de los FPS.
- `Cosecha`: `multiplier = 2` en todos los productores durante 15 s.
- Migas: entidad `pickup` con `value:5` [canon] y `ttl`. El comando `collectPickup` las convierte en granos.
- Robo: `Wallet.take(n)` limitado a lo disponible. El robo se guarda en la Ladrona (`carrying`).
- Recursos especiales y bonificaciones (**Futuro**): `Wallet` admite `currencies: Record<string, number>`; v1 solo usa `grains`.
- Mejoras compradas entre niveles (**Futuro**): pertenecen a Progression, no a Wallet.

## 13. Wave Director (`engine/waves` + `game/waves`) — Fase 7

```ts
interface WaveScript {        // de levels/*.json
  calmStart: number;
  segments: Array<
    | { type: 'wave'; at?: number; budget: number; pool: WeightedAnt[]; lanes?: LaneRule; spacing: number }
    | { type: 'avalanche'; kind: 'mid'|'final'; multiplier: [3, 4]; base: WeightedAnt[]; crossLanes: number; warning: 5 }
    | { type: 'calm'; duration: number }
    | { type: 'boss'; antId: 'reina'; lane: number } >;
}
interface AdaptiveDirectorCfg {
  evalEvery: number;             // 5 s
  easyIf: { minGrains: number; maxGranaryDamageRecent: number; maxAntsPastCol: [number, number] };
  hardIf: { granaryDamageRecent: number; antsPastCol: [number, number] };
  easyBonus: { antIds: ['alada','ladrona']; maxExtraPerWave: 1 };
  hardDelay: { seconds: number; maxTotal: number };
}
```

- **Presupuesto:** cada hormiga tiene `threat`. `BudgetComposer` rellena el presupuesto de la oleada eligiendo del `pool` ponderado (Rng con semilla).
- **Aparición:** cola con espaciado (`spacing` s). El carril sale de `LaneRule` (aleatorio, fijo o "siguiendo el rastro").
- **Avalancha:** número = base × `rng.int(3,4)` [canon]. Todas aparecen **en columna** por el carril de entrada del rastro de avalancha (`TrailAuthor.planCrossingPath(crossLanes)`). Nivel 1: `crossLanes:0` ("en un carril"). Nivel 2: 2 carriles [canon].
- **Aviso** [canon]: 5 s antes → `wave/warning` (vibración de cámara, tambor, rastro rojo).
- **Calma posterior** [canon]: 15 s.
- **Adaptativo** [canon]: solo añade Aladas/Ladronas (va sobrado) o retrasa (va mal). **Nunca toca la vida ni las reglas.** Cada decisión se registra para la depuración.
- **Victoria:** guion terminado + cola vacía + 0 hormigas vivas (incluidas las robadoras que huyen).
- **Eventos especiales** (**Futuro**): segmento `event` con id registrado (p. ej. "tormenta").

## 14. Progression System (`engine/progression`) — Fase 10

- `ProgressionService`: niveles desbloqueados, estrellas por nivel, récords, objetos y poderes desbloqueados, logros y estadísticas acumuladas.
- Desbloqueos por datos (`progression.json`): `{ onComplete: 'huerto_manana', unlock: { defenses: [...], abilities: [...], levels: [...] } }`.
- Logros por datos (`achievements.json`): condición = contador + umbral sobre los eventos (`stat: 'chalkDiversions', gte: 100`).
- Dificultades (`difficulty.json`): multiplicadores de presupuesto y de granos iniciales.
- **Futuro:** mejoras permanentes, árbol de evoluciones y modo sin fin.

## 15. Ability System (`engine/abilities` + `game/abilities`) — Fase 6

```ts
interface AbilityDef { id: string; cooldown: number; initialCooldown: number; targeting: 'none'|'lane'|'cell'|'defense_then_cell'; effect: string; params: Record<string, unknown> }
interface AbilityEffect {             // registrado por id
  readonly id: string;
  validate(target: AbilityTarget | undefined, ctx): boolean;
  apply(target, params, ctx): ActiveAbility | void;   // con duración → se actualiza cada tick
}
```

| Poder | effect | targeting |
|---|---|---|
| lluvia | `global_status` (slow 0.5, 8 s) + `terrain_flag:wet` | none |
| gallo_amanecer | `global_status` (stun 2 s) | none |
| perro_pastor | `lane_sweep` (push a nido) | lane |
| humo_fogon | `pheromone_clear` | none |
| cosecha | `producer_multiplier` ×2, 15 s | none |
| mano_abuela | `move_defense` | defense_then_cell |

Añadir un poder = una entrada en `abilities.json` + (solo si el efecto es nuevo) un `AbilityEffect` registrado. El núcleo no cambia.

## 16. Camera Director (`presentation/cameras`) — Fase 9 (dos cámaras en el MVP)

| Cámara | Phaser | Cuándo | Detalle |
|---|---|---|---|
| **Lateral 2.5D** | `cameras.main` | juego normal | Proyección lateral inclinada (carriles como franjas con escala vertical 0.62 y orden en profundidad por fila) |
| **Plano del granjero** | cámara 2 sobre la capa táctica | al construir (botón o tecla) | Vista cenital de la cuadrícula + mapa de calor de feromonas + iconos. Ocupa toda la pantalla o se superpone con un fundido |
| **Ojo de hormiga** | `main` con `zoomTo` + `pan` | aviso de avalancha | Zoom a ras del suelo desde el nido. Dura 2 s [canon] y vuelve. Se puede desactivar |
| **Minimapa del nido** | cámara 3 pequeña, esquina | siempre | Enfoca una "maqueta" del túnel donde se ven las próximas oleadas |
| **Seguimiento de la Reina** | cámara 4 pequeña, `startFollow` | nivel 5 | Sigue a la Reina mientras cambia rastros |
| **Foto de la victoria** | `main` | fin del nivel | Paneo lento + zoom + rotación leve (aproximación isométrica, ADR-012) con la familia celebrando |
| Shake | `main.shake` | granero dañado, avalancha | Intensidad × ajuste de accesibilidad |
| Zoom/paneo táctico | `main` | `CAMERA_ZOOM` / `CAMERA_PAN` | Límites con `setBounds`. Zoom 0.8–1.6 |

```ts
class CameraDirector {
  constructor(scene: Phaser.Scene, layers: { world: Layer; tactical: Layer; nestDiorama: Layer; ui: Layer });
  request(shot: CameraShot, opts?: { priority: number; duration?: number }): void;  // cola por prioridad
  setMode(mode: 'lateral' | 'planner'): void;
  readonly activeMode: string;
}
```

- Cada cámara `ignore` las capas que no le corresponden. La UI vive en `HudScene` (cámara propia, sin zoom).
- **Prioridad:** victoria > ojo de hormiga > planner > lateral. La entrada nunca se bloquea por una toma automática.
- Las transiciones usan `pan`/`zoomTo` con easing, y fundidos para cambiar de modo.

## 17. Animation System (`presentation/animation`) — Fase 2

La hoja oficial tiene **sprites estáticos** (SPRITE_ANALYSIS §1). En v1 todas las animaciones son **procedurales** (ADR-024). Los clips de fotogramas quedan soportados para el futuro.

```ts
interface ProceduralPreset {               // registrado por id: bob_tilt, lunge, breathe, shake, float, topple, peck, recoil, pulse
  readonly id: string;
  /** Pura: devuelve el desplazamiento del sprite en el instante t (s). Sin estado, por lo que es testeable en Node. */
  sample(t: number, params: Readonly<Record<string, number>>, rate: number): PuppetPose;
}
interface PuppetPose { dx: number; dy: number; rot: number; sx: number; sy: number; alpha?: number }
class ProceduralAnimator {                 // presentation: una instancia por escena
  attach(view: Phaser.GameObjects.Image, clip: ProceduralClip): AnimHandle;
  update(dtReal: number): void;            // aplica pose = base + sample(...) a todas las vistas activas
}
```

- `AnimationRegistry.registerFromJson(animations.json)`: clips `frames` → `this.anims.create` (clave `characterId:clip`); clips `procedural` → `ProceduralAnimator`.
- `AnimationController` por vista: escucha `ant/stateChanged` → `stateClips[state]` → reproduce el clip (de fotogramas si existe; si no, el procedural). Ritmo × `speedMul`; ritmo 0 en `stun` (sustituido por el preset `shake` lento).
- Los presets son **funciones puras** del tiempo. No se crean tweens por hormiga: un único `update` por escena recorre las vistas activas (rendimiento con > 150 hormigas). Cada vista tiene una fase aleatoria fija para que la columna no se mueva al unísono.
- Las transiciones entre clips son un fundido de pose de 0.12 s (interpolación de `PuppetPose`).
- Animaciones especiales: muerte (`topple` + fundido → miga), destello de golpe (`setTintFill` 80 ms), FX de estados (partículas, iconos), alada (`float` + sombra), excavadora (máscara bajo el suelo).
- Atlas: `granja_base` (los 31 sprites) y `fx` (texturas generadas en `Preload`: losetas, partículas, rastro). Cargados por grupo del manifiesto.

## 18. Audio System (`presentation/audio`) — Fases 7 y 11

- `AudioDirector` con buses `music`, `sfx`, `ambient`, `ui` y volúmenes por bus (ajustes).
- `MusicStateMachine`: `calm → wave → warning → avalanche → calm`, con fundidos cruzados entre capas (stems) del mismo tema por escenario.
- SFX por eventos (tabla en `audio.json`: `event → sounds[] + volume + pitchJitter + maxConcurrent`).
- Ambiente por escenario (pájaros por la mañana, lluvia, grillos de noche).
- Limitador: máximo N instancias por sonido (evita saturar en avalanchas).
- Desbloqueo de audio con el primer gesto del usuario (requisito de los navegadores).

## 19. Environment System (`presentation/environment` + `game/rules`) — Fase 9

| Elemento | Simulación | Presentación |
|---|---|---|
| Día/noche | — | `scenarios.json.lighting` (tinte global, luz de faroles en el nivel 4 mediante Light2D o sprites aditivos) |
| Lluvia | flag `wet` (lluvia del nivel 3 o del poder) → charcos llenos | Partículas, oscurecimiento, charcos brillantes |
| Niebla | Futuro (reduciría la visibilidad de los rastros) | Capa con alfa |
| Viento | Futuro (podría desplazar feromona) | Vegetación que se mueve, molinos más rápidos |
| Terreno, agua, barro | `terrain.json` | Tiles del escenario |
| Vegetación | — | Decoración sin colisión |

Regla: el entorno solo afecta a la simulación mediante **flags declarados en datos**. Nada de efectos ocultos.

## 20. UI System (`presentation/ui`) — Fases 4, 6, 7 y 11

| Widget | Contenido |
|---|---|
| `GrainCounter` | Granos, con animación al cambiar |
| `Toolbar` (selector) | Tarjetas de objeto: icono, coste, estado (asequible, recargando, bloqueado) y atajo |
| `AbilityBar` | 3 poderes con recarga radial |
| `GranaryBar` | Salud del granero |
| `WaveMeter` | Progreso del nivel con marcas de media y final, y aviso |
| `NestMinimapFrame` | Marco de la cámara del minimapa |
| `InspectPanel` | Información de hormiga o defensa seleccionada (vida, estado, descripción) |
| `PlacementGhost` | Fantasma verde/rojo + motivo (tooltip) |
| Menús | MainMenu, LevelSelection, Loadout, Pause, Settings, Results |
| Tutorial | Globos con flecha, resaltado y bloqueo de contexto por paso |

- La UI está construida con objetos de Phaser (sin DOM) para el lienzo. **Excepción:** los formularios de reasignación de controles pueden usar DOM (`dom.createContainer`) por accesibilidad (ADR-014).
- Diseño adaptable: layout por anclas (`anchor: 'top-left'`) y escalado `Scale.FIT` con resolución base 1280×720. En pantallas táctiles estrechas, la toolbar pasa a la izquierda o la derecha (modo zurdo).

## 21. Level System (`src/data/levels`) — Fases 7 y 10

Cada nivel es un JSON (esquema en `DATA_CONFIGURATION.md §8`) con: escenario, dimensiones (5×9 por defecto), terreno especial, rastros iniciales, objetos y poderes disponibles, granos iniciales, guion de oleadas, victoria y derrota, estrellas, recompensas y eventos especiales. `LevelLoader` valida el JSON, aplica la dificultad y crea el `MatchSession`.

## 22. Save System (`engine/save`) — Fase 12 (ajustes básicos en la Fase 1)

```ts
interface StorageAdapter { get(key): Promise<string | null>; set(key, v: string): Promise<void>; remove(key): Promise<void>; }
interface SaveData { version: number; profile: {...}; progress: {...}; records: {...}; settings: {...}; input: {...}; stats: {...}; checksum: string }
```

- Claves: `lgr:save:slot0`, `lgr:save:slot0:bak`, `lgr:settings`. LocalStorage para el guardado principal (< 100 KB). IndexedDB solo para las repeticiones y el historial de estadísticas (Futuro).
- Escritura **atómica lógica**: escribir `bak` → escribir principal → verificar.
- Migraciones `v(n)→v(n+1)` puras y probadas.
- Guardado al terminar el nivel, al cambiar ajustes y al cerrar (`pagehide`). Nunca a mitad de un tick.

## 23. Asset Management (`presentation` + `assets-manifest.json`) — Fases 1, 2 y 9

- **Grupos:** `core` (UI, fuentes, atlas de hormigas y objetos comunes), `scenario:<id>` (fondo, ambiente, música), `fx`.
- `Preload` carga `core`. `Game.init` carga `scenario:<id>` con una pantalla de carga breve. Al salir, `textures.remove` del grupo del escenario anterior.
- Caché: Phaser ya cachea por clave. El manifiesto evita claves duplicadas (lo valida `validate:data`).
- Las fuentes se cargan con `FontFace` antes de crear textos.
- Atlas generados por `tools/sprites` (tamaño máximo 2048×2048 para compatibilidad móvil).

## 24. Performance System (`engine/perf` + depuración) — Fase 12

| Técnica | Aplicación |
|---|---|
| Object pooling | Entidades, vistas (sprites), proyectiles, migas, partículas, números flotantes |
| Culling | Las vistas fuera de la cámara activa no se actualizan (`setVisible(false)`); las capas que una cámara ignora no se dibujan |
| Colisiones | Índice por carril ordenado por `x` (n por carril ≤ ~60) → O(n) por carril. Sin motor de física |
| Caché | Consultas del `World` por firma; el mapa de calor solo redibuja las casillas sucias |
| Partículas | Límite global (`balance.json.fx.maxParticles`); se reduce automáticamente si el frame time > 20 ms |
| Actualización | Simulación a paso fijo; vistas por evento + interpolación. Sin `getBounds` por frame |
| Memoria | Sin closures nuevas en los bucles; `Float32Array` para la feromona; liberar texturas por escenario |
| Medición | `Profiler.mark(systemId)` por sistema y tick; `FrameStats` (FPS, p95 de frame time, entidades vivas, pools) |

Presupuesto: frame ≤ 16.6 ms en un portátil medio con 200 hormigas + 45 defensas + 100 proyectiles. Simulación ≤ 4 ms por tick.

## 25. Debug System (`engine/debug` + `presentation/debug`) — desde la Fase 1, crece en cada fase

- Se activa con `?debug=1` o con F1 (solo en builds de desarrollo; en producción se elimina con `import.meta.env.DEV`).
- **Overlay:** cuadrícula, coordenadas de casilla, rastros (valores numéricos por canal), rutas previstas, estado de FSM sobre cada hormiga, cajas de contacto y alcances, decisiones del director.
- **Panel:** velocidad de simulación (0, 0.25, 1, 2, 4, paso a paso), generar oleada o avalancha, crear una hormiga de un tipo en un carril, `+1000 granos`, recarga instantánea de poderes, ganar o perder, semilla actual, FPS/frame time/entidades.
- Todas las acciones de depuración son `GameCommand{type:'debug'}` → se pueden grabar y reproducir.

## 26. Input System (`engine/input` + adaptadores) — Fases 1, 4, 11 y 12

Especificación completa en **`INPUT_SYSTEM.md`**. Resumen: dispositivos → adaptadores → `ActionMapper` (perfil + contexto activo) → `ActionDispatcher` → manejadores de la granja → `GameCommand`.

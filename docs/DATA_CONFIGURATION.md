# DATA_CONFIGURATION — Esquemas JSON y validación

## 1. Principios

1. **Todo el contenido es dato.** Los sistemas leen definiciones inmutables de `ContentRegistry`. Añadir una hormiga, un objeto, un poder o un nivel no exige tocar `engine/`.
2. **El código aporta comportamientos registrados por id** (`behavior`, `effect`, `navigation`). Un JSON que cite un id no registrado **falla la validación**.
3. **Validación en dos niveles:**
   - **Esquema (zod):** tipos, rangos y valores por defecto (`.default()`).
   - **Referencias cruzadas:** ids existentes, ausencia de duplicados, coherencia (p. ej. el loadout de un nivel solo con objetos definidos).
4. **Dónde se valida:** `npm run validate:data` (CI y pre-commit) y al arrancar (`Preload`). En desarrollo, un error muestra la pantalla `FatalError` con la ruta JSON del problema. En producción no debería ocurrir (la build falla antes).
5. **Provisionales:** cualquier número no fijado por el diseño lleva `"provisional": true` en su objeto. `validate:data --report` lista todos los provisionales.
6. Los JSON se importan estáticamente desde `src/data` (Vite los empaqueta). Los tipos TS se **infieren** de los esquemas zod (`z.infer`), así no se duplican (ADR-007).

```
src/data/*.json ──import──► schemas/*.ts (zod) ──parse+defaults──► crossValidate() ──freeze──► ContentRegistry
```

Formato de error:

```json
{ "file": "defenses.json", "path": "[3].params.projectile", "code": "unknown_ref", "message": "projectile 'abejaa' no existe en projectiles.json" }
```

## 2. Tipos comunes

```ts
const Id = z.string().regex(/^[a-z][a-z0-9_]*$/);           // snake_case
const Seconds = z.number().nonnegative();
const Cells = z.number().nonnegative();
const Ratio = z.number().min(0).max(1);
const DamageType = z.enum(['physical','peck','sting','blunt','acid','fire','pure']);
const Delivery = z.enum(['frontal','arc','area','melee','global']);
const Tag = Id;
const StatusApplication = z.object({ status: Id, duration: Seconds.optional(), magnitude: z.number().optional(), chance: Ratio.default(1) });
const Provisional = { provisional: z.boolean().default(false) };
```

## 3. `ants.json`

```ts
const AntDef = z.object({
  id: Id, name: z.string(), description: z.string(),
  health: z.number().positive(),
  speed: z.number().positive(),                       // casillas/s
  layer: z.enum(['ground','air']).default('ground'),
  tags: z.array(Tag).default([]),                     // 'obrera','jefe','volador'
  bite: z.object({ damage: z.number(), cooldown: Seconds, type: DamageType.default('physical'),
                   multipliersVsTags: z.record(Tag, z.number()).default({}) }).optional(),
  ranged: z.object({ projectile: Id, range: Cells, cooldown: Seconds }).optional(),
  shield: z.object({ directional: z.literal('frontal') }).optional(),
  immunities: z.array(Id).default([]),
  vulnerabilities: z.record(Tag, z.number()).default({}),
  granaryDamage: z.number().nonnegative(),
  threat: z.number().positive(),                       // presupuesto de oleadas
  dropsCrumbs: z.number().int().nonnegative().default(1),
  behavior: Id,                                        // registrado en game/ants/behaviors
  navigation: z.enum(['pheromone','straight','seek_target']).default('pheromone'),
  leavesTrail: z.boolean().default(false),
  params: z.record(z.unknown()).default({}),           // validado por el esquema del behavior
  visual: z.object({ character: Id, scale: z.number().default(0.6), placeholder: z.boolean().default(false) }),
  ...Provisional,
});
```

Ejemplo:

```json
[
  { "id": "obrera", "name": "Obrera", "description": "La básica. Va en fila y deja rastro.",
    "health": 100, "speed": 0.25, "tags": ["obrera"], "bite": { "damage": 10, "cooldown": 1.0 },
    "granaryDamage": 10, "threat": 1, "behavior": "obrera", "leavesTrail": true,
    "visual": { "character": "ant_obrera" }, "provisional": true },
  { "id": "soldado", "name": "Soldado", "description": "Mandíbulas grandes: muerde los muros el doble de rápido.",
    "health": 180, "speed": 0.22, "bite": { "damage": 10, "cooldown": 1.0, "multipliersVsTags": { "muro": 2 } },
    "granaryDamage": 15, "threat": 2, "behavior": "soldado",
    "visual": { "character": "ant_soldado" }, "provisional": true },
  { "id": "ladrona", "name": "Ladrona", "description": "No ataca: corre al molino más cercano y roba granos.",
    "health": 90, "speed": 0.45, "granaryDamage": 0, "threat": 3, "behavior": "ladrona",
    "navigation": "seek_target", "params": { "target": "molino_viento", "steal": 25, "stealTime": 1.5 },
    "visual": { "character": "ant_ladrona" }, "provisional": true }
]
```

Esquemas de `params` por behavior (en el código del behavior, registrados junto a él): `ladrona {target, steal, stealTime}`, `reina {rewriteEvery: 20, layEvery, layCount, layAnt}`, `excavadora {burrowSpeedMul}`, `puente {bridgeMin}`, `acida {}`.

## 4. `defenses.json`

```ts
const DefenseDef = z.object({
  id: Id, name: z.string(), description: z.string(),
  cost: z.number().int().positive(),                   // [canon] — validate:data compara con CANON_COSTS
  health: z.number().positive().optional(),            // sin vida = no bloquea ni recibe daño (tiza, trampas)
  armor: z.number().default(0),
  tags: z.array(Tag).default([]),                      // 'muro','inflamable','productor','cultivo','bloquea'
  blocks: z.boolean().default(false),
  behavior: z.enum(['producer','wall','melee','lane_shooter','aura','trap','catapult','chalk','pouncer','pusher']),
  params: z.record(z.unknown()),
  placement: z.object({ allowedTerrain: z.array(Id).optional(), requiresTags: z.array(Tag).optional() }).default({}),
  upgrades: z.array(z.unknown()).default([]),          // Futuro: aceptado e ignorado en v1
  evolutions: z.array(z.unknown()).default([]),        // Futuro
  visual: z.object({ character: Id, icon: z.string() }),
  sfx: z.record(z.string()).default({}),
  ...Provisional,
});
```

**Guardia de canon:** `tools/data/validate-data.ts` contiene la tabla `CANON_COSTS` (molino 50, fardo 25, espantapájaros 75, gallina 100, panal 125, aspersor 100, charco 50, miel 75, catapulta 175, tiza 40, gato 150, ventilador 125) y `CANON_COOLDOWNS` (lluvia 60, gallo 45, perro 90, humo 50, cosecha 70, mano 30). Cualquier diferencia falla, salvo que `DECISIONS.md` tenga un ADR citado en `"canonOverride": "ADR-0xx"`.

Ejemplo:

```json
{ "id": "aspersor", "name": "Aspersor", "description": "Moja 3×3 casillas: frena un 40 % y borra rastros.",
  "cost": 100, "health": 300, "tags": ["bloquea"], "blocks": true, "behavior": "aura",
  "params": { "area": "3x3", "status": { "status": "slow", "magnitude": 0.4 }, "erasePheromone": true, "pulse": 1.0 },
  "visual": { "character": "obj_aspersor", "icon": "icon_aspersor" }, "provisional": true }
```

## 5. `projectiles.json`

```ts
const ProjectileDef = z.object({
  id: Id, trajectory: z.enum(['linear','parabolic','homing','lane_homing']),
  speed: z.number().positive(), damage: z.number(), type: DamageType, delivery: Delivery,
  pierce: z.number().int().default(0), bounce: z.number().int().default(0),
  aoe: z.object({ radius: Cells, falloff: Ratio.default(0) }).optional(),
  canHitAir: z.boolean().default(false), canHitUnder: z.boolean().default(false),
  onHit: z.array(StatusApplication).default([]),
  maxLifetime: Seconds.default(6), arcHeight: z.number().optional(),
  faction: z.enum(['farm','colony']), visual: z.object({ character: Id }),
});
```

Contenido v1: `abeja` (lane_homing, frontal, canHitAir), `calabaza` (parabolic, arc, aoe 0.6), `acido` (linear, colonia, tipo acid).

## 6. `abilities.json`

```ts
const AbilityDef = z.object({
  id: Id, name: z.string(), description: z.string(),
  cooldown: Seconds,                                  // [canon]
  initialCooldown: Seconds,                           // [prov] = cooldown/2
  targeting: z.enum(['none','lane','cell','defense_then_cell']),
  effect: Id,                                         // registrado: global_status, lane_sweep, pheromone_clear, producer_multiplier, move_defense
  params: z.record(z.unknown()),
  visual: z.object({ icon: z.string(), fx: z.string().optional() }),
  ...Provisional,
});
```

```json
{ "id": "lluvia", "name": "Lluvia", "description": "Todo el tablero un 50 % más lento durante 8 s; llena los charcos.",
  "cooldown": 60, "initialCooldown": 30, "targeting": "none", "effect": "global_status",
  "params": { "status": "slow", "magnitude": 0.5, "duration": 8, "envFlag": "wet" }, "visual": { "icon": "icon_lluvia" } }
```

## 7. `status-effects.json`

```ts
const StatusDef = z.object({
  id: Id, stacking: z.enum(['refresh','extend','stack_intensity','independent','max']),
  maxStacks: z.number().int().positive().default(1), tickEvery: Seconds.optional(),
  modifiers: z.object({ speedMul: z.number().optional(), attackSpeedMul: z.number().optional(),
                        damageMul: z.number().optional(), armorAdd: z.number().optional() }).default({}),
  dot: z.object({ amount: z.number(), type: DamageType }).optional(),
  blocksMovement: z.boolean().default(false), blocksActions: z.boolean().default(false),
  visual: z.object({ tint: z.string().optional(), icon: z.string().optional(), fx: z.string().optional() }).default({}),
});
```

Contenido v1: `slow`, `stun`, `stuck` (charco/miel: bloquea el movimiento), `knockback` (instantáneo), `root`, `burn`/`poison`/`regen`/`shield`/`damage_up`/`armor_down` (definidos para el motor; no los usa ningún contenido v1).

## 8. `levels/<id>.json`

```ts
const LevelDef = z.object({
  id: Id, index: z.number().int(), name: z.string(), scenario: Id,
  grid: z.object({ rows: z.number().int().default(5), cols: z.number().int().default(9) }).default({}),
  terrain: z.array(z.object({ row: z.number().int(), col: z.number().int(), type: Id })).default([]),
  initialTrails: z.array(z.object({ cells: z.array(z.tuple([z.number(), z.number(), z.enum(['W','NW','SW'])])), intensity: Ratio })).default([]),
  available: z.object({ defenses: z.array(Id), abilities: z.array(Id) }),
  loadoutLimits: z.object({ defenses: z.number().int().default(8), abilities: z.number().int().default(3) }).default({}),
  startingGrains: z.number().int().nonnegative(),
  granary: z.object({ health: z.number().positive().default(100) }).default({}),
  waves: WaveScript,                                  // ver abajo
  victory: z.array(z.object({ type: z.enum(['nest_empty','survive_time','protect_defense']), params: z.record(z.unknown()).default({}) })).default([{ type: 'nest_empty' }]),
  defeat: z.array(z.object({ type: z.enum(['granary_destroyed','defense_lost']), params: z.record(z.unknown()).default({}) })).default([{ type: 'granary_destroyed' }]),
  stars: z.object({ two: z.object({ granaryAbove: Ratio }), three: z.object({ granaryAbove: Ratio }) }),
  rewards: z.object({ unlock: z.object({ defenses: z.array(Id).default([]), abilities: z.array(Id).default([]), levels: z.array(Id).default([]) }) }),
  events: z.array(z.object({ at: Seconds, event: Id, params: z.record(z.unknown()).default({}) })).default([]),
  environment: z.object({ flags: z.array(Id).default([]) }).default({}),
  targetDuration: z.tuple([Seconds, Seconds]).default([240, 360]),   // [canon] 4–6 min
  ...Provisional,
});

const WeightedAnt = z.object({ ant: Id, weight: z.number().positive() });
const WaveScript = z.object({
  calmStart: Seconds,
  adaptive: AdaptiveDirectorCfg.optional(),
  segments: z.array(z.discriminatedUnion('type', [
    z.object({ type: z.literal('wave'), budget: z.number().positive(), pool: z.array(WeightedAnt).min(1),
               spacing: Seconds.default(1.5), lanes: z.union([z.literal('random'), z.array(z.number().int())]).default('random'),
               gapAfter: Seconds.default(18) }),
    z.object({ type: z.literal('avalanche'), kind: z.enum(['mid','final']), base: z.array(WeightedAnt).min(1),
               baseCount: z.number().int().positive(), multiplier: z.tuple([z.number(), z.number()]).default([3, 4]),
               crossLanes: z.number().int().min(0).max(4), entryLane: z.number().int().optional(),
               warning: Seconds.default(5), calmAfter: Seconds.default(15), spacing: Seconds.default(0.6) }),
    z.object({ type: z.literal('calm'), duration: Seconds }),
    z.object({ type: z.literal('boss'), ant: Id, lane: z.number().int() }),
  ])),
});
```

**Validaciones cruzadas de nivel:** `scenario` existe · los `terrain.type` existen · las celdas están dentro de la cuadrícula · `available.*` existen · hay exactamente una avalancha `final` y es el último segmento de oleada (salvo `boss` en el nivel 5) · hay como mucho una `mid` · la duración estimada del guion cae en `targetDuration` (aviso, no error) · `stars.two < stars.three`.

Ejemplo resumido (nivel 1):

```json
{ "id": "huerto_manana", "index": 1, "name": "Huerto de mañana", "scenario": "huerto_manana",
  "available": { "defenses": ["molino_viento","fardo_paja","gallina","linea_tiza"], "abilities": ["lluvia"] },
  "startingGrains": 75,
  "waves": { "calmStart": 25, "segments": [
    { "type": "wave", "budget": 3, "pool": [{ "ant": "obrera", "weight": 1 }] },
    { "type": "wave", "budget": 5, "pool": [{ "ant": "obrera", "weight": 1 }] },
    { "type": "wave", "budget": 7, "pool": [{ "ant": "obrera", "weight": 3 }, { "ant": "soldado", "weight": 1 }] },
    { "type": "avalanche", "kind": "mid", "base": [{ "ant": "obrera", "weight": 1 }], "baseCount": 4, "crossLanes": 0 },
    { "type": "wave", "budget": 8, "pool": [{ "ant": "obrera", "weight": 2 }, { "ant": "soldado", "weight": 1 }] },
    { "type": "wave", "budget": 10, "pool": [{ "ant": "obrera", "weight": 2 }, { "ant": "soldado", "weight": 1 }] },
    { "type": "avalanche", "kind": "final", "base": [{ "ant": "obrera", "weight": 1 }], "baseCount": 30, "multiplier": [1, 1], "crossLanes": 0 }
  ] },
  "stars": { "two": { "granaryAbove": 0.5 }, "three": { "granaryAbove": 0.999 } },
  "rewards": { "unlock": { "defenses": ["espantapajaros","panal_abejas","charco_barro"], "abilities": ["gallo_amanecer"], "levels": ["maizal_mediodia"] } },
  "provisional": true }
```

> La avalancha final del nivel 1 está definida en el canon como **"30 obreras en un carril"**. Por eso usa `baseCount: 30` con `multiplier [1,1]`: el canon manda sobre la regla genérica de 3–4×.

## 9. `terrain.json` y `scenarios.json`

```ts
const TerrainDef = z.object({ id: Id, buildable: z.boolean(), walkable: z.boolean().default(true),
  allowedTags: z.array(Tag).optional(), slow: z.object({ magnitude: Ratio, source: z.literal('terrain') }).optional(),
  wetVariant: z.object({ slowMagnitude: Ratio }).optional(), visual: z.string() });
// v1: pasto, piedra, charco (+wetVariant), barro (visual de charco), surco (allowedTags ['cultivo'])

const ScenarioDef = z.object({ id: Id, name: z.string(), timeOfDay: z.enum(['manana','mediodia','tarde','noche']),
  weather: z.enum(['despejado','lluvia']).default('despejado'),
  lighting: z.object({ ambientTint: z.string(), lights: z.array(z.object({ x: z.number(), y: z.number(), radius: z.number(), color: z.string() })).default([]) }),
  background: z.string(), music: z.string(), ambient: z.string(), assetGroup: Id });
```

## 10. `balance.json` y `difficulty.json`

```json
{
  "sim": { "tickRate": 60, "maxTicksPerFrame": 5 },
  "economy": { "crumbValue": 5, "crumbTtl": 8 },
  "pheromone": { "halfLife": 12, "workerDeposit": 0.35, "followThreshold": 0.15, "straightBias": 1.25,
                 "avalancheIntensity": 1.0, "sprinklerErasePulse": 1.0, "diffusion": 0 },
  "lanes": { "contactOffset": 0.35, "laneChangeAtMidpoint": 0.5 },
  "director": { "evalEvery": 5 },
  "pools": { "ant": 256, "projectile": 256, "pickup": 128, "fx": 256 },
  "fx": { "maxParticles": 600 },
  "provisional": true
}
```

`difficulty.json`: `[{ "id": "tranquila", "waveBudgetMul": 0.8, "startingGrainsMul": 1.25 }, { "id": "normal", ... 1, 1 }, { "id": "tormenta", "waveBudgetMul": 1.3, "startingGrainsMul": 0.9 }]`. El esquema **no admite** multiplicadores de vida ni de velocidad (regla [canon] del director).

## 11. Presentación: `animations.json`, `assets-manifest.json`, `audio.json`, `cameras.json`

```ts
// v1 (ADR-024): clips procedurales sobre un fotograma estático. 'frames' queda para hojas animadas futuras.
const ProceduralClip = z.object({ type: z.literal('procedural'),
  preset: z.enum(['bob_tilt','lunge','breathe','shake','float','topple','peck','recoil','pulse']),
  params: z.record(z.number()).default({}), speedFollowsMovement: z.boolean().default(false) });
const FramesClip = z.object({ type: z.literal('frames'),
  frames: z.union([z.object({ prefix: z.string(), start: z.number().int(), end: z.number().int(), zeroPad: z.number().int().default(2) }), z.array(z.string())]),
  fps: z.number().positive(), repeat: z.number().int().default(-1), yoyo: z.boolean().default(false) });
const Clip = z.discriminatedUnion('type', [ProceduralClip, FramesClip]);
const CharacterAnim = z.object({ id: Id, atlas: z.string(), frame: z.string(),       // fotograma base, p. ej. 'ant/obrera'
  pivot: z.tuple([Ratio, Ratio]).default([0.5, 0.95]), facing: z.enum(['left','right']),
  clips: z.record(Id, Clip), fallback: Id });
const StateClips = z.record(Id /* antId o defId */, z.object({ character: Id, stateClips: z.record(z.string(), z.string()) }));
```

Validación cruzada: `ants[].visual.character` y `defenses[].visual.character` existen · cada `stateClips` apunta a un clip existente · `frame` y los fotogramas de los clips `frames` existen en el atlas generado (comprobado por `validate:data` leyendo el JSON del atlas) · los 31 fotogramas de la hoja base están referenciados (aviso si alguno no se usa).

Personajes v1 (todos desde el atlas `granja_base`): `ant_<id>` para las 9 hormigas (`facing: left`), `obj_<id>` para los 12 objetos (`facing: right` o frontal), `ui/power/<id>` (botones; no son personajes), `scene/granero`, `scene/nido`, `scene/grano` (moneda y miga) y `scene/familia`.

`assets-manifest.json`: `{ groups: { core: AssetEntry[], "scenario:huerto_manana": [...] } }`, con `AssetEntry = { key, type: 'image'|'atlas'|'audio'|'font'|'json', url, atlasJson? }`. No se permiten claves duplicadas entre grupos.

`audio.json`: `{ buses: {...}, music: { [scenario]: { stems: {calm, wave, avalanche} } }, sfx: { [event]: { keys: string[], volume, pitchJitter, maxConcurrent } } }`.

`cameras.json`: presets (`lateral`, `planner`, `antEye`, `nestMinimap`, `queenFollow`, `victory`) con `viewport`, `zoom`, `bounds`, `durations` y `easing`.

## 12. Entrada (`src/data/input/`)

```ts
const Binding = z.string().regex(/^((Shift|Ctrl|Alt)\+)*(Key|Mouse|Pad|Gesture|Wheel):[A-Za-z0-9]+$/);
const InputActions = z.array(z.object({ id: z.string().regex(/^[A-Z_]+$/), kind: z.enum(['button','axis1d','axis2d','pointer']),
  repeatable: z.boolean().default(false), indexed: z.boolean().default(false), description: z.string() }));
const KeyboardMapping = z.object({ profile: Id, bindings: z.record(z.string(), z.array(Binding)), repeat: z.object({ delay: z.number(), rate: z.number() }) });
const GamepadMapping = z.object({ profile: Id, bindings: z.record(z.string(), z.array(Binding)),
  axes: z.record(z.string(), z.object({ deadzone: Ratio.default(0.2), curve: z.enum(['linear','quadratic']).default('quadratic'), invert: z.boolean().default(false) })) });
const TouchLayout = z.object({ slots: z.array(z.object({ id: Id, action: z.string(), index: z.number().int().optional(),
  anchor: z.enum(['top-left','top-right','bottom-left','bottom-right','left','right','top','bottom']), offset: z.tuple([z.number(), z.number()]),
  sizeDp: z.number().min(44), mirrorWhenLeftHanded: z.boolean().default(true) })), virtualJoystick: z.literal(false) });
const InputContexts = z.array(z.object({ id: z.string(), modal: z.boolean(), accepts: z.array(z.string()),
  remap: z.record(z.string(), z.string()).default({}), passthrough: z.array(z.string()).default([]) }));
const Accessibility = z.object({ buttonScale: z.number().min(1).max(2).default(1), leftHanded: z.boolean().default(false),
  holdToToggle: z.boolean().default(false), disablePinch: z.boolean().default(false), disableLongPress: z.boolean().default(false),
  longPressMs: z.number().min(300).max(1200).default(450), vibration: z.boolean().default(true),
  autoCollectOnHover: z.boolean().default(false), panSensitivity: z.number().min(0.25).max(3).default(1),
  reduceCameraMotion: z.boolean().default(false) });
const Controls = z.object({ version: z.number().int(), profiles: z.array(Id), defaultByPlatform: z.object({ desktop: Id, mobile: Id }) });
```

Validaciones cruzadas: toda acción citada en mappings, layouts o contextos existe en `input-actions.json` · ningún binding se repite dentro del mismo contexto (`InputConflictResolver.validateProfile`) · `touch-layout.virtualJoystick === false` (regla del juego).

## 13. `progression.json` y `achievements.json`

```json
{ "levelOrder": ["huerto_manana","maizal_mediodia","tarde_lluvia","establo_noche","frente_nido"],
  "initialUnlocks": { "levels": ["huerto_manana"], "defenses": ["molino_viento","fardo_paja","gallina","linea_tiza"], "abilities": ["lluvia"] } }
```

```json
[{ "id": "desvio_maestro", "name": "Desvío maestro", "stat": "chalkDiversions", "gte": 100, "provisional": true }]
```

## 14. `SaveData` (guardado)

```ts
const SaveData = z.object({
  version: z.number().int(),
  progress: z.object({ unlockedLevels: z.array(Id), stars: z.record(Id, z.number().int().min(0).max(3)),
    unlockedDefenses: z.array(Id), unlockedAbilities: z.array(Id), difficulty: Id.default('normal') }),
  records: z.record(Id, z.object({ bestTime: Seconds.optional(), maxCrumbs: z.number().optional(), granaryLeft: Ratio.optional() })),
  achievements: z.array(Id), stats: z.record(z.string(), z.number()),
  settings: z.object({ musicVol: Ratio, sfxVol: Ratio, ambientVol: Ratio, language: z.string().default('es'),
    antEyeCamera: z.boolean().default(true), showFps: z.boolean().default(false) }),
  input: z.object({ bindingsDelta: z.record(z.string(), z.array(z.string())), accessibility: Accessibility.partial() }),
  checksum: z.string(),
});
```

## 15. Recetas para añadir contenido

| Quiero añadir… | Pasos |
|---|---|
| Hormiga con comportamiento existente | Entrada en `ants.json` (+ `animations.json`) → `validate:data` → añadirla a un `pool` de nivel |
| Hormiga con comportamiento nuevo | Lo anterior + `game/ants/behaviors/<id>.ts` (implementa `AntBehavior` + esquema de `params`) + registro en `registerContent.ts` + prueba de simulación |
| Objeto con behavior existente | Entrada en `defenses.json` (+ visual) |
| Poder nuevo | Entrada en `abilities.json`. Si el `effect` es nuevo: `game/abilities/effects/<id>.ts` |
| Escenario | `scenarios.json` + grupo en `assets-manifest.json` + tiles |
| Nivel | `levels/<id>.json` + `progression.json.levelOrder` |
| Condición de victoria nueva | Valor del enum en `LevelDef.victory` + implementación en `game/rules/VictoryConditions.ts` (ADR si cambia reglas) |
| Perfil de control | `controls.json` + mappings + contextos si hacen falta |

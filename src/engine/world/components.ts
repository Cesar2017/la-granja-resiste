/**
 * Componentes disponibles hoy. Cada fase añade los suyos (mover, ai, attacker, status, projectile…)
 * cuando su sistema los necesita; no se declaran por adelantado.
 */
export type EntityKind = 'ant' | 'defense' | 'projectile' | 'pickup' | 'effect' | 'env';
export type Layer = 'ground' | 'air' | 'under';

export interface StatusInstance {
  id: string;
  remaining: number;
  stacks: number;
  /** `speedMul` de esta instancia. */
  value: number;
  /** Acumulador del daño periódico. */
  acc: number;
}

export interface Components {
  kind: { kind: EntityKind; defId: string };
  /** Posición continua: carril entero y x en casillas (0 = granero, 9 = nido). */
  lanePos: { lane: number; x: number; layer: Layer };
  /** Casilla de defensas y trampas. */
  cell: { row: number; col: number };
  health: { hp: number; max: number };
  /** `resist[tipo]` y `vulnerability[tipo]` son multiplicadores del daño recibido (1 = sin cambio); `flat` se resta después (mínimo 1). */
  armor: { flat: number; resist: Partial<Record<string, number>>; vulnerability: Partial<Record<string, number>> };
  /** Escudo: `frontal` bloquea por completo el daño `frontal`/`melee`; `hp` es un colchón previo a la vida. */
  shield: { directional: 'frontal' | 'none'; hp: number };
  /** Ataque directo repetido (mordisco de hormiga, picotazo de gallina). `acc` cuenta hacia `cooldown`. */
  attacker: { damage: number; cooldown: number; acc: number; type: string; delivery: string; canHitAir: boolean; canHitUnder: boolean; multipliersVsTags: Readonly<Record<string, number>> };
  faction: { side: 'farm' | 'colony' };
  tags: { set: ReadonlySet<string> };
  /** Movimiento a lo largo del carril (`dir` −1 = hacia el granero) y estado del cambio de carril en curso. */
  mover: {
    speed: number;
    speedMul: number;
    dir: -1 | 1;
    /** Carril visual (fraccionario durante un cambio) y los valores del tick anterior, para interpolar la vista. */
    laneVisual: number;
    prevX: number;
    prevLaneVisual: number;
    changing: boolean;
    laneFrom: number;
    laneTo: number;
    /** x del centro de casilla donde empezó el cambio: el progreso es la distancia recorrida desde ahí (1 casilla). */
    changeStartX: number;
  };
  /** Espejo del estado de la máquina de estados de la hormiga (la fuente de verdad es `AntRuntime`). */
  ai: { state: string };
  ant: { granaryDamage: number; navigation: string; leavesTrail: boolean; behavior: string };
  /** Marca de defensa: su comportamiento y si detiene a las hormigas terrestres. */
  defense: { behavior: string; blocks: boolean };
  /** Cuenta atrás de las defensas activas (disparo, pulso, empujón). */
  timer: { acc: number };
  /** Fase de una defensa de un solo uso (`explode`): espera a armarse, lista, o con la mecha encendida. */
  fuse: { phase: 'arming' | 'armed' | 'fusing'; acc: number };
  /** Hormigas que esta trampa ya atrapó (cada una cae una sola vez). */
  trapped: { ids: number[] };
  producer: { every: number; amount: number; acc: number };
  pickup: { value: number; ttl: number };
  /** Estados activos (lentitud, aturdimiento…) e inmunidades por id de estado. */
  status: { list: StatusInstance[]; immune: ReadonlySet<string> };
}

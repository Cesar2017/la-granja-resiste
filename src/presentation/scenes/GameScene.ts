import Phaser from 'phaser';
import type { Grid, CellCoord } from '../../engine/grid/Grid';
import { CONTENT } from '../../game/content/loadContent';
import type { EntityId } from '../../engine/world';
import { AbilityController } from '../../game/input/AbilityController';
import { CONTEXTS, registerAbilityHandlers, registerGameplayHandlers, registerPlacementHandlers } from '../../game/input/farm-actions';
import { PlacementController } from '../../game/input/PlacementController';
import { MatchSession } from '../../game/session';
import { colorblindCameraCount } from '../accessibility';
import { FrameStats, FxBudget, Profiler } from '../../engine/perf';
import { PINCH_EVENT } from '../input/installInput';
import { PROGRESS_SERVICE, SETTINGS_SERVICE, getAnimations, getContent, getCore, getInput, getUiBlocker, isDebugAvailable, isTestMode } from '../AppContext';
import { ProceduralAnimator } from '../animation/ProceduralAnimator';
import { AntParade, PARADE_ANTS } from '../debug/AntParade';
import { DebugOverlay } from '../debug/DebugOverlay';
import { SimPanel } from '../debug/SimPanel';
import { createBoardProjection } from '../projection/boardLayout';
import type { BoardProjection } from '../projection/BoardProjection';
import { AntLayer } from '../views/AntLayer';
import { AntView, type WalkStyle } from '../views/AntView';
import { BoardView } from '../views/BoardView';
import { CombatLayer } from '../views/CombatLayer';
import { TutorialFlow } from '../../game/tutorial/TutorialFlow';
import { currentLevel, slotsFor } from '../loadoutSource';
import { DefenseLayer } from '../views/DefenseLayer';
import { InspectPanel } from '../ui/InspectPanel';
import { AbilityBar } from '../ui/AbilityBar';
import { PlacementGhost } from '../ui/PlacementGhost';
import { Toolbar, TOUCH_DRAG_OFFSET } from '../ui/Toolbar';
import { PheromoneView } from '../views/PheromoneView';
import { SeedFlight } from '../views/SeedFlight';
import { CameraDirector } from '../cameras/CameraDirector';
import { MiniCameras } from '../cameras/MiniCameras';
import { Environment } from '../environment/Environment';
import { hexToInt } from '../environment/look';
import { createTopDownProjection, PLANNER_TOP, TACTICAL_ORIGIN_X } from '../projection/topDownLayout';
import { PheromoneHeatmap } from '../views/PheromoneHeatmap';
import { t, type TextKey } from '../i18n';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import type { MatchResult } from '../../game/rules/GameRules';
import type { SegmentKind, WaveProgress } from '../../game/waves/WaveDirector';
import type { HudScene } from './HudScene';
import { SCENES } from './keys';
import { applyTestTerrain } from './testTerrain';

const ROWS = 5;
const COLS = 9;

/**
 * Mundo de la partida: tablero 5×9, la simulación (`MatchSession`, Fase 3) y sus vistas (hormigas y rastro de
 * feromonas). La escena solo avanza la simulación con el tiempo real y dibuja lo que esta le cuenta.
 */
/** Poderes que muestra la barra en el MVP (el resto existe en los datos y se ve con `?powers=all` en depuración). */
const DEFAULT_POWERS = ['lluvia'] as const;

export class GameScene extends Phaser.Scene {
  private grid!: Grid;
  private projection!: BoardProjection;
  private board!: BoardView;
  private debug: DebugOverlay | null = null;
  private animator = new ProceduralAnimator();
  private session!: MatchSession;
  private ants!: AntLayer;
  private pheromones!: PheromoneView;
  private simPanel: SimPanel | null = null;
  private defenses!: DefenseLayer;
  private combat!: CombatLayer;
  private placement!: PlacementController;
  private abilities!: AbilityController;
  private abilityBar!: AbilityBar;
  private collecting = new Set<number>();
  private defCost = new Map<string, number>();
  private toolbar!: Toolbar;
  private ghost!: PlacementGhost;
  private inspect!: InspectPanel;
  private lastPointer = { x: -1, y: -1 };
  private lastRejection = 0;
  private parade: AntParade | null = null;
  private stress: AntView[] = [];
  private warning: { kind: 'mid' | 'final'; lane: number } | null = null;
  private warningGfx: Phaser.GameObjects.Graphics | null = null;
  private resultShown = false;
  private levelId: string | null = null;
  private cameraDirector: CameraDirector | null = null;
  private readonly frameStats = new FrameStats();
  private readonly fxBudget = new FxBudget();
  private profiler: Profiler | null = null;
  private perfClock = 0;
  private perfLines: string[] = [];
  private environment: Environment | null = null;
  private minis: MiniCameras | null = null;
  private uiObjects: Phaser.GameObjects.GameObject[] = [];
  /** Guía del primer nivel (solo la primera vez o si se pide en Ajustes). */
  private tutorial: TutorialFlow | null = null;
  private seeds: SeedFlight | null = null;
  private heatmap: PheromoneHeatmap | null = null;
  private plannerObjects: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super(SCENES.game);
  }

  /** Objetos elegidos en la pantalla de selección (si se pasó por ella). */
  private chosenLoadout: string[] | undefined;

  init(data?: { loadout?: string[] }): void {
    this.chosenLoadout = data?.loadout;
  }

  create(): void {
    const content = getContent(this);
    const params = new URLSearchParams(window.location.search);
    // Simulación: la cuadrícula es la de la sesión (el terreno de prueba se aplica sobre ella). Semilla con `?seed=N`.
    const seed = Number(params.get('seed') ?? 1337) >>> 0;
    // `?grains=N` solo para pruebas y depuración (el valor normal es balance.economy.startGrains).
    const grains = isDebugAvailable() && params.has('grains') ? Number(params.get('grains')) : undefined;
    // Con nivel (juego normal) hay oleadas, victoria y derrota. Modo libre: `?free=1` en depuración, o cualquier prueba (`?test=1`) salvo `?level=1` o `?select=1`.
    const free = (isDebugAvailable() && params.get('free') === '1') || (isTestMode() && params.get('level') !== '1' && params.get('select') !== '1');
    const levelDef = currentLevel(this);
    const level = free ? undefined : levelDef;
    this.levelId = level?.id ?? null;
    this.resultShown = false;
    this.warning = null;
    // Escenario: el del nivel; en depuración `?scenario=<id>` fuerza otro para verlo (luz, clima y colores).
    const scenarios = content.get(CONTENT.scenarios);
    const wanted = (isDebugAvailable() ? params.get('scenario') : null) ?? levelDef?.scenario ?? 'huerto_manana';
    const scenario = scenarios.find((s) => s.id === wanted) ?? scenarios[0];
    this.profiler = isDebugAvailable() || params.get('perf') === '1' ? new Profiler() : null;
    this.session = new MatchSession({ content, seed, ...(this.profiler ? { profiler: this.profiler } : {}), rows: ROWS, cols: COLS, ...(level ? { level } : {}), ...(scenario ? { scenario } : {}), ...(grains !== undefined && Number.isFinite(grains) ? { startGrains: grains } : {}), ...(isDebugAvailable() && params.get('ready') === '1' ? { abilitiesReady: true } : {}) });
    this.grid = this.session.ctx.grid;
    applyTestTerrain(this.grid);
    this.projection = createBoardProjection(ROWS, COLS);
    const look = scenario
      ? { grass: [hexToInt(scenario.palette.grass[0]), hexToInt(scenario.palette.grass[1])] as const, backdrop: hexToInt(scenario.palette.backdrop), granary: hexToInt(scenario.palette.granary), nest: hexToInt(scenario.palette.nest) }
      : undefined;
    this.board = new BoardView(this, this.grid, this.projection, look);
    this.debug = isDebugAvailable() ? new DebugOverlay(this, this.grid, this.projection) : null;
    this.animator = new ProceduralAnimator();
    // Aspecto de la caminata: ciclos de ants_walk por defecto; `?walk=fiero` (mirada agresiva) o `?walk=procedural` (sprite oficial + bob_tilt).
    const walkParam = params.get('walk');
    const walkStyle: WalkStyle = walkParam === 'fiero' || walkParam === 'procedural' ? walkParam : 'frames';
    const deps = { scene: this, animator: this.animator, registry: getAnimations(this) };

    this.pheromones = new PheromoneView(this, this.session.ctx.field, this.projection);
    const offChanged = this.session.events.on('pheromone/changed', () => this.pheromones.invalidate());
    this.ants = new AntLayer(deps, this.session, this.projection, walkStyle);
    this.defenses = new DefenseLayer(deps, this.session, this.projection);
    this.combat = new CombatLayer(this, this.session, this.projection);
    this.combat.fxBudget = this.fxBudget;
    this.seeds = new SeedFlight(deps, this.session, (id) => this.defenses.positionOf(id));
    this.simPanel = isDebugAvailable() ? new SimPanel(this, this.session, this.projection, getUiBlocker(this)) : null;

    // Desfile de la Fase 2: ya no es la vista por defecto; solo con `?parade=1` en depuración.
    this.parade = isDebugAvailable() && params.get('parade') === '1' ? new AntParade(deps, this.projection, walkStyle) : null;

    // Entrada: la partida es el contexto base; sus acciones llegan del sistema de entrada (ratón, táctil, teclado).
    const input = getInput(this);
    input.stack.reset([CONTEXTS.gameplay]);
    // Objetos de la barra: los del nivel (en modo libre, los del nivel 1; `?defs=all` en depuración muestra todos, máx. 8).
    const catalog = content.get(CONTENT.defenses);
    const showAll = isDebugAvailable() && params.get('defs') === 'all';
    // Con selección previa (nivel con `loadoutSize`) la barra lleva solo los elegidos, en el orden de la elección.
    const slotIds = levelDef ? slotsFor(this, levelDef, this.chosenLoadout) : null;
    const defs = showAll ? catalog.slice(0, 8) : catalog.filter((d) => slotIds?.includes(d.id) ?? true).sort((x, y) => (slotIds?.indexOf(x.id) ?? 0) - (slotIds?.indexOf(y.id) ?? 0));
    this.defCost = new Map(defs.map((d) => [d.id, d.cost]));
    this.placement = new PlacementController({
      stack: input.stack,
      slots: defs.map((d) => d.id),
      rows: ROWS,
      cols: COLS,
      canPlace: (defId, cell) => this.session.canPlace(defId, cell),
      hasDefenseAt: (cell) => this.session.defenseAt(cell) !== null,
      send: (cmd) => this.session.enqueue(cmd),
    });
    const cellAt = (x: number, y: number): CellCoord | null => (getUiBlocker(this).blocks(x, y) ? null : this.screenCell(x, y));
    const selectCell = (cell: CellCoord | null): void => {
      this.board.setSelected(cell);
      this.placement.inspect(cell);
    };
    const offGameplay = registerGameplayHandlers(input.dispatcher, {
      cellAt,
      selectCell,
      pause: () => this.requestPause(),
      switchCamera: () => this.toggleCamera(),
      zoom: (dir) => {
        if (this.cameraDirector?.mode === 'lateral') this.cameraDirector.zoomBy(dir > 0 ? 1.1 : 1 / 1.1);
      },
      ...(this.debug ? { toggleDebug: () => this.debug?.toggle() } : {}),
    });
    const offPlacement = registerPlacementHandlers(input.dispatcher, this.placement, { cellAt, selectCell });

    // Poderes: el MVP solo expone la lluvia; `?powers=all` (o una lista) los muestra todos en pruebas y depuración.
    const abilityDefs = content.get(CONTENT.abilities);
    const powers = isDebugAvailable() ? params.get('powers') : null;
    const exposed = powers === 'all' ? abilityDefs.map((a) => a.id) : powers ? powers.split(',') : [...DEFAULT_POWERS];
    this.abilities = new AbilityController({
      stack: input.stack,
      slots: exposed.filter((id) => abilityDefs.some((a) => a.id === id)),
      targetingOf: (id) => abilityDefs.find((a) => a.id === id)?.targeting,
      canCast: (id, target) => this.session.canCast(id, target),
      hasDefenseAt: (cell) => this.session.defenseAt(cell) !== null,
      send: (cmd) => this.session.enqueue(cmd),
      onBegin: () => this.placement.cancel(),
    });
    const offAbilities = registerAbilityHandlers(input.dispatcher, this.abilities, this.placement, { cellAt });
    const offHandlers = (): void => {
      offGameplay();
      offPlacement();
      offAbilities();
    };

    // Interfaz de colocación: barra de objetos, fantasma, panel de inspección y cursor del teclado.
    const registry = getAnimations(this);
    this.ghost = new PlacementGhost(this, this.projection, registry, (defId, cell) => this.session.canPlace(defId, cell));
    const beforeUi = new Set(this.children.list);
    this.toolbar = new Toolbar(this, this.placement, registry, getUiBlocker(this), {
      drop: (defId, x, y) => {
        const cell = this.screenCell(x, y);
        if (cell && this.placement.current.placing === defId) this.placement.place(cell);
        else this.placement.cancel();
      },
    }, exposed.length > 0 ? exposed.length * 74 + 40 : 0);
    this.toolbar.setCosts((defId) => defs.find((d) => d.id === defId)?.cost ?? 0);
    this.abilityBar = new AbilityBar(this, this.abilities, (id) => abilityDefs.find((a) => a.id === id)?.visual.icon ?? '', getUiBlocker(this), this.toolbar.right + 20);
    this.inspect = new InspectPanel(this, this.placement, getUiBlocker(this), (cell) => this.session.defenseAt(cell));
    // Barra de objetos, de poderes y panel: viven en la escena pero los dibuja una cámara fija (el zoom y el giro de las tomas no los tocan).
    this.uiObjects = this.children.list.filter((o) => !beforeUi.has(o));
    const offPlacementState = this.placement.onChange((s) => {
      if (s.placing !== null) this.abilities.cancel(); // elegir un objeto suelta el poder que se estaba apuntando
      this.ghost.setDefense(s.placing);
      this.board.setCursor(s.cursor);
      this.board.setSelected(s.inspected ?? (s.placing ? null : this.board.selection));
      if (s.rejection && s.rejection.serial !== this.lastRejection) {
        this.lastRejection = s.rejection.serial;
        this.ghost.flash(s.rejection.reason, s.rejection.cell);
      }
    });
    const offRemoved = this.session.events.on('defense/removed', (e) => this.placement.notifyRemoved(e.cell));
    const offRejected = this.session.events.on('placement/rejected', (e) => this.ghost.flash(e.reason, e.cell));

    // Clic o toque sobre una miga la recoge (el paso del puntero lo hace `update`).
    const onDown = (p: Phaser.Input.Pointer): void => this.collectUnderPointer(p, true);
    this.input.on('pointerdown', onDown);

    // Aviso de avalancha: las casillas del rastro se tiñen de rojo mientras dura la cuenta atrás.
    this.warningGfx = this.add.graphics().setDepth(62);
    const offWarning = this.session.events.on('wave/warning', (e) => {
      this.warning = { kind: e.kind, lane: e.lane };
      this.drawWarning(e.cells);
      // Ojo de hormiga: zoom a ras del suelo desde el nido (2 s). Solo en la avalancha final; la entrada sigue activa.
      if (e.kind === 'final') {
        const nest = this.projection.cellToScreen({ row: e.lane, col: COLS - 1 });
        this.cameraDirector?.request('antEye', { x: nest.x + 60, y: nest.y });
      }
    });
    const offGranaryHit = this.session.events.on('granary/damaged', (e) => this.cameraDirector?.shake(Math.min(0.012, 0.003 + e.amount * 0.0002)));
    const offWheel = (() => {
      const wheel = (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number): void => {
        if (getUiBlocker(this).blocks(_p.x, _p.y) || this.cameraDirector?.mode !== 'lateral') return;
        this.cameraDirector.zoomBy(dy < 0 ? 1.1 : 1 / 1.1);
      };
      const move = (p: Phaser.Input.Pointer): void => {
        if (!p.middleButtonDown() || this.cameraDirector?.mode !== 'lateral') return;
        const z = this.cameraDirector.zoom;
        this.cameraDirector.panBy(-(p.x - p.prevPosition.x) / z, -(p.y - p.prevPosition.y) / z);
      };
      // Pinza de dos dedos (táctil): acerca/aleja y mueve la vista lateral. Un paneo hacia la derecha arrastra el mundo con los dedos.
      const pinch = (p: { scale: number; dx: number; dy: number }): void => {
        const dir = this.cameraDirector;
        if (dir?.mode !== 'lateral') return;
        dir.zoomBy(p.scale);
        const z = dir.zoom;
        dir.panBy(-p.dx / z, -p.dy / z);
      };
      this.input.on('wheel', wheel);
      this.input.on('pointermove', move);
      this.game.events.on(PINCH_EVENT, pinch);
      return () => {
        this.input.off('wheel', wheel);
        this.input.off('pointermove', move);
        this.game.events.off(PINCH_EVENT, pinch);
      };
    })();
    const offCalm = this.session.events.on('wave/calm', () => this.clearWarning());
    this.tutorial = this.createTutorial(level?.id ?? null);
    const offTutorial = this.session.events.on('defense/placed', (e) => this.tutorial?.placedDefense(e.defId));
    if (scenario) this.environment = new Environment(this, scenario, this.projection, () => this.session.ctx.flags.has('wet'));
    this.createPlanner(defs);
    this.scene.launch(SCENES.hud);
    if (isTestMode()) this.exposeTestHooks();

    this.events.once('shutdown', () => {
      offHandlers();
      offWarning();
      offGranaryHit();
      offWheel();
      this.seeds?.destroy();
      this.seeds = null;
      this.heatmap?.destroy();
      this.heatmap = null;
      this.plannerObjects.forEach((o) => o.destroy());
      this.plannerObjects = [];
      this.cameraDirector?.destroy();
      this.cameraDirector = null;
      this.environment?.destroy();
      this.environment = null;
      this.minis?.destroy();
      this.minis = null;
      getUiBlocker(this).remove('planner');
      offCalm();
      offTutorial();
      this.tutorial = null;
      this.warningGfx?.destroy();
      this.warningGfx = null;
      offPlacementState();
      this.input.off('pointerdown', onDown);
      this.abilityBar.destroy();
      offRemoved();
      offRejected();
      this.toolbar.destroy();
      this.inspect.destroy();
      this.ghost.destroy();
      this.defenses.destroy();
      this.combat.destroy();
      this.board.destroy();
      this.debug?.destroy();
      this.debug = null;
      offChanged();
      this.ants.destroy();
      this.pheromones.destroy();
      this.simPanel?.destroy();
      this.simPanel = null;
      this.parade?.destroy();
      this.parade = null;
      this.stress.forEach((v) => v.destroy());
      this.stress = [];
      this.scene.stop(SCENES.hud);
    });
  }

  override update(_time: number, delta: number): void {
    const dt = delta / 1000;
    this.trackPerformance(delta, dt);
    const alpha = this.session.advance(dt);
    this.tickTutorial(dt);
    this.cameraDirector?.update(dt);
    this.environment?.update(dt);
    this.minis?.update(dt);
    this.board.setWet(this.session.ctx.flags.has('wet'));
    this.ants.render(alpha);
    this.combat.render(alpha);
    this.toolbar.setAffordable((defId) => this.session.grains >= (this.defCost.get(defId) ?? 0));
    this.abilityBar.update(this.session.abilitySnapshot(), this.time.now);
    this.pheromones.render();
    this.simPanel?.update();
    this.animator.update(dt);
    this.defenses.update(dt);
    this.seeds?.update(dt);
    this.parade?.update(dt);
    const pointer = this.input.activePointer;
    this.updatePlacement(pointer);
    this.collectUnderPointer(pointer);
    // El hover se calcula cada frame con la posición del puntero, no con eventos: Phaser puede descartar
    // el primer 'pointermove' tras pulsar un botón de otra escena (p. ej. el de pausa del HUD).
    const showHover = !(pointer.wasTouch && !pointer.isDown);
    this.board.setHover(showHover ? this.cellUnder(pointer) : null);
    this.debug?.update(this.game.loop.actualFps, pointer, this.board.hovered, this.perfLines);
    this.updateWarning();
    if (this.cameraDirector?.mode === 'planner') this.heatmap?.render();
    const result = this.session.result;
    if (result && !this.resultShown) this.showResult(result);
  }

  /** Tiempos de frame: alimenta el presupuesto de efectos y, con Profiler, el panel de depuración (cada 0,5 s). */
  private trackPerformance(deltaMs: number, dt: number): void {
    this.frameStats.push(deltaMs);
    this.perfClock += dt;
    if (this.perfClock < 0.5) return;
    const elapsed = this.perfClock;
    this.perfClock = 0;
    this.fxBudget.update(this.frameStats.p95(), elapsed);
    if (!this.debug?.visible || !this.profiler) return;
    const top = this.profiler.snapshot().filter((s) => s.id !== 'tick').slice(0, 3);
    const tick = this.profiler.snapshot().find((s) => s.id === 'tick');
    this.perfLines = [`frame p95: ${this.frameStats.p95().toFixed(1)} ms · efectos ${(this.fxBudget.scale * 100).toFixed(0)} %`, `tick: ${tick ? tick.avgMs.toFixed(2) : '-'} ms · ${top.map((s) => `${s.id} ${s.avgMs.toFixed(2)}`).join(' · ')}`];
    this.profiler.reset();
  }

  /** Plano del granjero: capa táctica en su zona del mundo, vista por la segunda cámara. */
  private createPlanner(defs: ReadonlyArray<{ id: string }>): void {
    const top = createTopDownProjection(ROWS, COLS);
    const bg = this.add.rectangle(TACTICAL_ORIGIN_X + BASE_WIDTH / 2, PLANNER_TOP + (BASE_HEIGHT - PLANNER_TOP) / 2, BASE_WIDTH, BASE_HEIGHT - PLANNER_TOP, 0x14230f).setDepth(0);
    const title = this.add.text(TACTICAL_ORIGIN_X + BASE_WIDTH / 2, PLANNER_TOP + 34, t('plan.title'), { fontFamily: 'system-ui, sans-serif', fontSize: '36px', fontStyle: 'bold', color: '#fff3b0' }).setOrigin(0.5).setDepth(1);
    const hint = this.add.text(TACTICAL_ORIGIN_X + BASE_WIDTH / 2, BASE_HEIGHT - 30, t('plan.hint'), { fontFamily: 'system-ui, sans-serif', fontSize: '18px', color: '#fff8dc' }).setOrigin(0.5).setDepth(1);
    this.plannerObjects = [bg, title, hint];
    const initials = new Map(defs.map((d) => [d.id, (t(`defense.${d.id}.name` as TextKey)[0] ?? '?').toUpperCase()]));
    this.heatmap = new PheromoneHeatmap(
      this,
      { field: this.session.ctx.field, ants: () => this.session.snapshot().ants, defenses: () => this.session.defenseSnapshot() },
      top,
      (id) => initials.get(id) ?? '?',
    );
    this.cameraDirector = new CameraDirector(this, (mode) => {
      const blocker = getUiBlocker(this);
      this.minis?.setPlannerOpen(mode === 'planner');
      if (mode === 'planner') {
        this.placement.cancel();
        this.abilities.cancel();
        blocker.set('planner', { x: 0, y: PLANNER_TOP, width: BASE_WIDTH, height: BASE_HEIGHT - PLANNER_TOP });
      } else {
        blocker.remove('planner');
        this.heatmap?.setVisible(false);
      }
    }, () => {
      const a = getCore(this).services.get(SETTINGS_SERVICE).current.accessibility;
      return { reduceMotion: a.reduceCameraMotion, antEyeEnabled: a.antEyeCamera };
    });
    this.cameraDirector.attachUi(this.uiObjects);
    const director = this.cameraDirector;
    this.minis = new MiniCameras(
      this,
      this.projection,
      { progress: () => this.session.waveProgress(), kinds: () => this.session.waveKinds(), ants: () => this.session.snapshot().ants },
      this.session.waveProgress() !== null,
      (objects) => director.addUi(objects),
      this.uiObjects,
    );
  }

  /** Alterna la vista lateral y el Plano del granjero (tecla Tab o botón del HUD). */
  toggleCamera(): void {
    if (this.session.result) return;
    this.cameraDirector?.toggle();
    if (this.cameraDirector?.mode === 'planner') this.heatmap?.setVisible(true);
  }

  /** Un paso de zoom (botones táctiles +/−); solo en la vista lateral. */
  zoomStep(dir: 1 | -1): void {
    if (this.cameraDirector?.mode === 'lateral') this.cameraDirector.zoomBy(dir > 0 ? 1.25 : 1 / 1.25);
  }

  /** ¿Hay un objeto elegido para colocar? (el botón táctil de cancelar solo se ve entonces). */
  get placingObject(): boolean {
    return this.placement.current.placing !== null;
  }

  /** Suelta el objeto elegido (botón táctil ✕). */
  cancelPlacement(): void {
    this.placement.cancel();
  }

  /** ¿Está abierto el Plano del granjero? (el HUD cambia el rótulo del botón). */
  get plannerOpen(): boolean {
    return this.cameraDirector?.mode === 'planner';
  }

  private warningCells: ReadonlyArray<{ row: number; col: number }> = [];

  private drawWarning(cells: ReadonlyArray<{ row: number; col: number }>): void {
    this.warningCells = cells;
  }

  private clearWarning(): void {
    this.warning = null;
    this.warningCells = [];
    this.warningGfx?.clear();
  }

  /** Parpadeo rojo de las casillas del rastro mientras dura el aviso; al aparecer la primera hormiga se apaga. */
  private updateWarning(): void {
    const left = this.session.waveProgress()?.warningLeft ?? 0;
    const g = this.warningGfx;
    if (!g) return;
    g.clear();
    if (left <= 0) {
      this.warning = null;
      return;
    }
    const pulse = 0.18 + 0.14 * Math.sin(this.time.now / 120);
    g.fillStyle(0xd9412b, pulse);
    for (const c of this.warningCells) {
      const r = this.projection.cellRect(c);
      g.fillRect(r.x, r.y, r.width, r.height);
    }
  }

  /** La guía solo sale en el nivel indicado, si no se ha visto ya; en pruebas de navegador, solo con `?tutorial=1`. */
  private createTutorial(levelId: string | null): TutorialFlow | null {
    const def = getContent(this).get(CONTENT.tutorial);
    if (levelId !== def.levelId) return null;
    if (isTestMode() ? new URLSearchParams(window.location.search).get('tutorial') !== '1' : getCore(this).services.get(SETTINGS_SERVICE).current.tutorial.done) return null;
    return new TutorialFlow(def.steps);
  }

  private tickTutorial(dt: number): void {
    if (!this.tutorial) return;
    this.tutorial.tick(dt);
    if (this.tutorial.done) this.finishTutorial();
  }

  /** Paso actual de la guía (texto, posición) para el HUD; null si no hay guía. */
  get tutorialStep(): { text: string; n: number; total: number } | null {
    const step = this.tutorial?.step;
    if (!this.tutorial || !step) return null;
    return { text: step.text, ...this.tutorial.position };
  }

  skipTutorial(): void {
    this.tutorial?.skip();
    this.finishTutorial();
  }

  private finishTutorial(): void {
    this.tutorial = null;
    if (isTestMode()) return;
    const store = getCore(this).services.get(SETTINGS_SERVICE);
    void store.save({ ...store.current, tutorial: { done: true } }).catch(() => undefined);
  }

  /** Abre la pantalla de resultados un instante después de terminar (la simulación ya está congelada). */
  /** Guarda la victoria del nivel (estrellas, récords y desbloqueos). El modo libre y las derrotas no cuentan. */
  private recordProgress(result: MatchResult): void {
    const levelId = this.levelId;
    if (!levelId || result.outcome !== 'won') return;
    const progress = getCore(this).services.get(PROGRESS_SERVICE);
    void progress
      .recordWin(
        { levelId, stars: result.stars, time: result.time, granaryLeft: result.granaryMax > 0 ? result.granaryHp / result.granaryMax : 0 },
        { antsDefeated: result.antsDefeated, crumbs: result.crumbsCollected },
      )
      .then((r) => {
        this.lastUnlock = r;
      })
      .catch(() => undefined);
  }

  /** Lo que desbloqueó la última victoria (la pantalla de resultados lo mostrará: Fase 10, tarea 3). */
  lastUnlock: import('../../game/progression/ProgressService').WinResult | null = null;

  private showResult(result: MatchResult): void {
    this.resultShown = true;
    this.recordProgress(result);
    getInput(this).stack.push(CONTEXTS.pause); // modal: la partida terminó, nada de debajo debe responder
    // Foto de la victoria: paneo + zoom + giro leve sobre la vista 2.5D (aproximación isométrica, ADR-012).
    const photo = result.outcome === 'won' && (this.cameraDirector?.request('victory', { x: BASE_WIDTH / 2 + 40, y: 360 }) ?? false);
    this.time.delayedCall(photo ? 2800 : result.outcome === 'won' ? 900 : 1200, () => {
      if (this.scene.isActive(SCENES.game)) this.scene.launch(SCENES.results, { result, levelId: this.levelId, progress: this.lastUnlock });
    });
  }

  /** Estado del nivel para el HUD (null en modo libre). */
  get levelHud(): { progress: WaveProgress; kinds: SegmentKind[]; granary: { hp: number; max: number }; warning: { kind: 'mid' | 'final'; lane: number } | null } | null {
    const progress = this.session.waveProgress();
    if (!progress) return null;
    return { progress, kinds: this.session.waveKinds(), granary: this.session.granary, warning: this.warning };
  }

  /** Fantasma, cursor del teclado y panel: se reajustan cada fotograma con el puntero. */
  private updatePlacement(pointer: Phaser.Input.Pointer): void {
    this.inspect.update();
    if (pointer.x !== this.lastPointer.x || pointer.y !== this.lastPointer.y) {
      this.lastPointer = { x: pointer.x, y: pointer.y };
      this.placement.hideCursor(); // el jugador volvió al puntero
    }
    const state = this.placement.current;
    if (state.placing === null) return;
    const drag = this.toolbar.dragging;
    if (drag) {
      const cell = this.screenCell(drag.x, drag.y);
      this.ghost.update(cell, cell ? null : { x: drag.x, y: drag.y });
    } else if (state.cursor) {
      this.ghost.update(state.cursor, null);
    } else {
      const showHover = !(pointer.wasTouch && !pointer.isDown);
      this.ghost.update(showHover ? this.cellUnder(pointer) : null, null);
    }
  }

  /** Granos disponibles (los lee el HUD). */
  get grains(): number {
    return this.session.grains;
  }

  /** Recoger migas: el puntero encima basta (ratón), y también el clic o el toque. No si hay UI debajo ni se arrastra una tarjeta. */
  private collectUnderPointer(pointer: Phaser.Input.Pointer, force = false): void {
    if (this.toolbar.dragging) return;
    if (!force && pointer.wasTouch) return; // con el dedo solo cuenta el toque (pointerdown)
    if (getUiBlocker(this).blocks(pointer.x, pointer.y)) return;
    const w = this.cameraDirector?.toWorld(pointer.x, pointer.y) ?? { x: pointer.x, y: pointer.y };
    const id = this.combat.crumbAt(w.x, w.y);
    if (id === null || this.collecting.has(id)) return;
    this.collecting.add(id);
    this.session.enqueue({ type: 'collectPickup', id: id as unknown as EntityId });
  }

  /** Pausa la partida y abre la superposición de pausa. La usan la entrada (Esc, P) y el botón del HUD. */
  requestPause(): void {
    if (!this.scene.isActive(SCENES.game)) return;
    this.scene.pause(SCENES.game);
    this.scene.pause(SCENES.hud);
    getInput(this).stack.push(CONTEXTS.pause); // modal: bloquea lo de debajo y cancela lo que estuviera pulsado
    this.scene.launch(SCENES.pause);
  }

  /** Casilla bajo un punto de pantalla, deshaciendo el zoom, el paneo y el giro de la cámara principal. */
  private screenCell(x: number, y: number): CellCoord | null {
    const w = this.cameraDirector?.toWorld(x, y) ?? { x, y };
    return this.projection.screenToCell(w.x, w.y);
  }

  /** Casilla bajo el puntero, o null si está fuera del tablero o sobre la UI. */
  private cellUnder(p: Phaser.Input.Pointer): CellCoord | null {
    return getUiBlocker(this).blocks(p.x, p.y) ? null : this.screenCell(p.x, p.y);
  }

  private exposeTestHooks(): void {
    const hooks = {
      cellToScreen: (row: number, col: number) => this.projection.cellToScreen({ row, col }),
      selectedCell: () => this.board.selection,
      hoveredCell: () => this.board.hovered,
      debugVisible: () => this.debug?.visible ?? false,
      isPaused: () => this.scene.isPaused(SCENES.game),
      contexts: () => getInput(this).stack.ids,
      hasTexture: (key: string) => this.textures.exists(key),
      animatedViews: () => this.animator.count,
      /** Progresión (Fase 10): avance del perfil y lo que desbloqueó la última victoria. */
      progress: {
        state: () => getCore(this).services.get(PROGRESS_SERVICE).current,
        lastUnlock: () => this.lastUnlock?.newlyUnlocked ?? null,
      },
      /** Cámaras pequeñas (Fase 9). */
      minis: {
        nest: () => this.minis?.nestVisible ?? false,
        queen: () => this.minis?.queenVisible ?? false,
        spawn: (antId: string, lane: number) => this.session.enqueue({ type: 'debug', op: { op: 'spawnAnt', antId, lane } }),
      },
      /** Escenario y entorno (Fase 9). */
      env: {
        scenario: () => this.environment?.scenario.id ?? null,
        raining: () => this.environment?.raining ?? false,
        lights: () => this.environment?.lightCount ?? 0,
        wet: () => this.session.ctx.flags.has('wet'),
        textureCount: () => this.textures.getTextureKeys().length,
        castRain: () => this.session.enqueue({ type: 'castAbility', abilityId: 'lluvia' }),
      },
      /** Cámaras (Fase 9). */
      shots: {
        shot: () => this.cameraDirector?.shotActive ?? null,
        lastShot: () => this.cameraDirector?.lastAcceptedShot ?? null,
        zoom: () => this.cameras.main.zoom,
        request: (kind: 'antEye' | 'victory') => this.cameraDirector?.request(kind, { x: 800, y: 360 }) ?? false,
        zoomBy: (f: number) => this.cameraDirector?.zoomBy(f),
        panBy: (dx: number, dy: number) => this.cameraDirector?.panBy(dx, dy),
        reset: () => this.cameraDirector?.resetView(),
      },
      /** Colocación (Fase 4): pruebas de navegador. */
      economy: {
        grains: () => this.session.grains,
        crumbs: () => this.combat.crumbCount,
        crumbPosition: () => this.combat.firstCrumbPosition(),
        affordable: (slot: number) => this.toolbar.isAffordable(slot),
        abilitySlotCenter: (n: number) => this.abilityBar.slotCenter(n),
        abilities: () => this.session.abilitySnapshot(),
        selecting: () => this.abilities.current.selecting,
        castDebug: (abilityId: string, target?: unknown) => this.session.enqueue({ type: 'castAbility', abilityId, ...(target ? { target: target as never } : {}) }),
        slots: () => [...this.abilities.slots],
      },
      placement: {
        placing: () => this.placement.current.placing,
        cursor: () => this.placement.current.cursor,
        inspected: () => this.placement.current.inspected,
        defenseCount: () => this.defenses.count,
        occupant: (row: number, col: number) => this.session.defenseAt({ row, col })?.defId ?? null,
        slotCenter: (n: number) => this.toolbar.slotCenter(n),
        ghostVisible: () => this.placement.current.placing !== null,
        touchOffset: TOUCH_DRAG_OFFSET,
      },
      seeds: { flying: () => this.seeds?.count ?? 0 },
      /** Estado de las defensas (vida) para pruebas de navegador. */
      defenses: () => this.session.defenseSnapshot(),
      /** Accesibilidad (Fase 11 T5): cuántas cámaras llevan el filtro de daltonismo. */
      a11y: { colorblindCameras: () => colorblindCameraCount(this.game) },
      /** Rendimiento (Fase 12). */
      perf: { p95: () => this.frameStats.p95(), avg: () => this.frameStats.avg(), fxScale: () => this.fxBudget.scale, reset: () => this.frameStats.reset(), profiled: () => this.profiler !== null },
      touchUi: () => (this.scene.get(SCENES.hud) as HudScene).touchState(),
      camera: { mode: () => this.cameraDirector?.mode ?? 'lateral', toggle: () => this.toggleCamera(), zoom: () => this.cameraDirector?.zoom ?? 1 },
      /** Oleadas y reglas (Fase 7). */
      level: {
        id: () => this.levelId,
        tutorial: () => this.tutorialStep,
        skipTutorial: () => this.skipTutorial(),
        active: () => this.session.waveProgress() !== null,
        progress: () => this.session.waveProgress(),
        granary: () => this.session.granary,
        result: () => this.session.result,
        resultsOpen: () => this.scene.isActive(SCENES.results),
        warning: () => this.warning,
        /** Avanza la simulación `seconds` sin esperar al reloj real. */
        fastForward: (seconds: number, keepGranary = false) => {
          const n = Math.round(seconds / this.session.clock.fixedDt);
          for (let i = 0; i < n && !this.session.result; i++) {
            this.session.step();
            if (keepGranary) this.session.ctx.rules.hp = this.session.ctx.rules.max;
          }
        },
        /** Avanza (con el granero a salvo) hasta que empiece el aviso de una avalancha; devuelve los segundos que hizo falta. */
        fastForwardToWarning: (limit = 400) => {
          const dt = this.session.clock.fixedDt;
          let t = 0;
          while (t < limit && this.session.ctx.waves && this.session.waveProgress()?.warningLeft === 0) {
            this.session.step();
            this.session.ctx.rules.hp = this.session.ctx.rules.max;
            t += dt;
          }
          return t;
        },
        damageGranary: (amount: number) => this.session.ctx.rules.damageGranary(amount),
        /** Termina la partida como ganada (solo pruebas). */
        win: () => this.session.ctx.rules.finish('won'),
      },
      /** Simulación (Fase 3): pruebas de navegador. */
      sim: {
        spawn: (lane: number, n = 1, antId = 'obrera') => {
          for (let i = 0; i < n; i++) this.session.enqueue({ type: 'debug', op: { op: 'spawnAnt', antId, lane } });
        },
        authorTrail: (fromLane: number, crossLanes: number) => this.session.enqueue({ type: 'debug', op: { op: 'authorTrail', fromLane, crossLanes } }),
        antCount: () => this.ants.count,
        place: (defId: string, row: number, col: number) => this.session.enqueue({ type: 'place', defId, cell: { row, col } }),
        fire: (projectileId: string, lane: number, x: number, toX?: number) =>
          this.session.enqueue({ type: 'debug', op: { op: 'fireProjectile', projectileId, lane, x, ...(toX !== undefined ? { toX } : {}) } }),
        projectiles: () => this.session.ctx.projectiles.active.length,
        crumbs: () => this.combat.crumbCount,
        antHp: () => this.session.ctx.world.query('ant', 'health').map((id) => this.session.ctx.world.get(id, 'health')?.hp ?? 0),
        tick: () => this.session.tick,
        hash: () => this.session.hash(),
        fieldTotal: () => this.session.ctx.field.total(),
      },
      /** Prueba de estrés de la Fase 2: n hormigas animadas repartidas por el tablero. */
      stressAnts: (n: number) => {
        this.stress.forEach((v) => v.destroy());
        this.stress = [];
        const deps = { scene: this, animator: this.animator, registry: getAnimations(this) };
        const board = this.projection.boardRect;
        for (let i = 0; i < n; i++) {
          const id = PARADE_ANTS[i % PARADE_ANTS.length] ?? 'obrera';
          const v = new AntView(deps, id, { phase: i * 0.013, x: board.x + ((i * 97) % board.width), y: board.y + 40 + ((i * 53) % (board.height - 40)) });
          v.setSpeedMul(0.8 + (i % 5) * 0.1);
          this.stress.push(v);
        }
        return this.stress.length;
      },
    };
    (window as unknown as { __LGR_TEST__?: typeof hooks }).__LGR_TEST__ = hooks;
  }
}

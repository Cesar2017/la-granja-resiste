import { EventBus } from './EventBus';
import { Logger } from './Logger';
import { ServiceRegistry } from './ServiceRegistry';

export interface CoreConfig {
  readonly seed: number;
  readonly debug?: boolean;
}

export interface RuntimeConfig {
  readonly seed: number;
  readonly debug: boolean;
}

/** Eventos de aplicación (no de simulación). */
export type AppEvents = {
  'core/booted': { seed: number };
  'core/shutdown': Record<string, never>;
};

/** Arranque y servicios globales. No sabe nada de Phaser ni de la granja. */
export class GameCore {
  readonly services = new ServiceRegistry();
  readonly logger: Logger;
  readonly events: EventBus<AppEvents>;
  readonly config: Readonly<RuntimeConfig>;

  private constructor(cfg: CoreConfig) {
    this.config = { seed: cfg.seed, debug: cfg.debug ?? false };
    this.logger = new Logger(this.config.debug ? 'debug' : 'info');
    this.events = new EventBus<AppEvents>(this.logger);
  }

  static boot(cfg: CoreConfig): GameCore {
    const core = new GameCore(cfg);
    core.events.emit('core/booted', { seed: core.config.seed });
    return core;
  }

  shutdown(): void {
    this.events.emit('core/shutdown', {});
    this.events.clear();
    this.services.clear();
  }
}

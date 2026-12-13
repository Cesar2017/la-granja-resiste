/** Error del juego con código estable y contexto para depuración. */
export class GameError extends Error {
  readonly code: string;
  readonly context: Readonly<Record<string, unknown>>;

  constructor(code: string, message: string, context: Record<string, unknown> = {}) {
    super(`[${code}] ${message}`);
    this.name = 'GameError';
    this.code = code;
    this.context = context;
  }
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogSink = (level: LogLevel, message: string, data?: unknown) => void;

const ORDER: Readonly<Record<LogLevel, number>> = { debug: 0, info: 1, warn: 2, error: 3 };

const consoleSink: LogSink = (level, message, data) => {
  const fn = level === 'debug' ? console.debug : level === 'info' ? console.info : level === 'warn' ? console.warn : console.error;
  if (data === undefined) fn(message);
  else fn(message, data);
};

export class Logger {
  constructor(
    private minLevel: LogLevel = 'info',
    private readonly sink: LogSink = consoleSink,
  ) {}

  setLevel(level: LogLevel): void {
    this.minLevel = level;
  }

  debug(message: string, data?: unknown): void { this.log('debug', message, data); }
  info(message: string, data?: unknown): void { this.log('info', message, data); }
  warn(message: string, data?: unknown): void { this.log('warn', message, data); }
  error(message: string, data?: unknown): void { this.log('error', message, data); }

  private log(level: LogLevel, message: string, data: unknown): void {
    if (ORDER[level] >= ORDER[this.minLevel]) this.sink(level, message, data);
  }
}

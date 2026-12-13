/** Nombre corto de un control de teclado para mostrarlo al jugador (`Key:KeyP` → `P`). Otros controles se muestran tal cual. */
export function controlLabel(control: string): string {
  const raw = control.split('+').pop() ?? control;
  const prefix = raw.slice(0, raw.indexOf(':') + 1);
  const code = raw.slice(prefix.length);
  if (prefix !== 'Key:') return raw.replace(':', ' ');
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return `Num ${code.slice(6)}`;
  const names: Readonly<Record<string, string>> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Escape: 'Esc',
    Enter: 'Intro',
    NumpadEnter: 'Intro (num)',
    Space: 'Espacio',
    Backspace: 'Retroceso',
    Delete: 'Supr',
    Tab: 'Tab',
    Minus: '-',
    Equal: '=',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Semicolon: ';',
  };
  return names[code] ?? code;
}

/** Teclas que no se pueden asignar: modificadores (ya se usan en combinaciones) y Escape (cancela la captura). */
export function isReservedKey(code: string): boolean {
  return /^(Shift|Control|Alt|Meta)(Left|Right)$/.test(code) || code === 'Escape' || code === 'OSLeft' || code === 'OSRight';
}

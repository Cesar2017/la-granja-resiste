export interface ProvisionalEntry {
  readonly file: string;
  readonly path: string;
}

/** Recorre un dato ya validado y devuelve la ruta de cada objeto con `provisional: true`. */
export function collectProvisionals(file: string, data: unknown): ProvisionalEntry[] {
  const out: ProvisionalEntry[] = [];
  const walk = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, i) => walk(item, `${path}[${i}]`));
    } else if (node !== null && typeof node === 'object') {
      const rec = node as Record<string, unknown>;
      if (rec['provisional'] === true) out.push({ file, path });
      for (const [k, v] of Object.entries(rec)) walk(v, path === '' ? k : `${path}.${k}`);
    }
  };
  walk(data, '');
  return out;
}

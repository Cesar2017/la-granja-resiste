/**
 * Núcleo puro de la extracción de sprites (SPRITE_ANALYSIS §4).
 * Trabaja sobre buffers crudos: sin sharp, sin sistema de archivos. Determinista.
 */

export interface RgbImage {
  readonly w: number;
  readonly h: number;
  /** RGB entrelazado, 3 bytes por píxel. */
  readonly data: Uint8Array;
}

export interface RgbaImage {
  readonly w: number;
  readonly h: number;
  /** RGBA entrelazado, 4 bytes por píxel (no premultiplicado). */
  readonly data: Uint8Array;
}

export interface BackgroundSpec {
  readonly color: readonly [number, number, number];
  /** Tolerancia L1 del relleno por inundación (fondo seguro). */
  readonly tolerance: number;
  /** Ancho (px) de la franja de transición que se desmezcla. */
  readonly unmixBand: number;
  readonly protectThin: boolean;
}

export interface ExtractStats {
  readonly bgPixels: number;
  readonly bandPixels: number;
  readonly thinPixels: number;
  readonly droppedSpecks: number;
}

export interface ExtractResult {
  readonly image: RgbaImage;
  readonly stats: ExtractStats;
}

/** Distancia L1 del primer plano "contorno negro" al fondo; sirve para estimar α de estructuras finas. */
const OUTLINE_DIST = 82;
const THIN_MIN_ALPHA = 0.35;
const THIN_STRONG_DIST = 40;
const MIN_VISIBLE_ALPHA = 0.05;
const MIN_COMPONENT_AREA = 40;
const HOLE_MIN_AREA = 20;
const SEARCH_RADIUS = 6;
const N8: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];
const N4: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
];

export function parseHexColor(hex: string): readonly [number, number, number] {
  const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(hex);
  if (!m) throw new Error(`Color inválido: ${hex}`);
  return [parseInt(m[1] ?? '0', 16), parseInt(m[2] ?? '0', 16), parseInt(m[3] ?? '0', 16)];
}

/** Recorta una región de la hoja (el rectángulo debe caber en la imagen). */
export function cropRgb(src: RgbImage, x: number, y: number, w: number, h: number): RgbImage {
  if (x < 0 || y < 0 || x + w > src.w || y + h > src.h || w <= 0 || h <= 0) {
    throw new Error(`Recorte fuera de la imagen: (${x}, ${y}, ${w}, ${h})`);
  }
  const data = new Uint8Array(w * h * 3);
  for (let row = 0; row < h; row++) {
    const from = ((y + row) * src.w + x) * 3;
    data.set(src.data.subarray(from, from + w * 3), row * w * 3);
  }
  return { w, h, data };
}

function l1ToBackground(data: Uint8Array, p: number, bg: readonly [number, number, number]): number {
  const i = p * 3;
  return (
    Math.abs((data[i] ?? 0) - bg[0]) + Math.abs((data[i + 1] ?? 0) - bg[1]) + Math.abs((data[i + 2] ?? 0) - bg[2])
  );
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/** Componentes conexos de los píxeles que cumplen `pred`; devuelve etiquetas (0 = ninguno) y áreas. */
function label(
  w: number,
  h: number,
  pred: (p: number) => boolean,
  neighbors: ReadonlyArray<readonly [number, number]>,
): { labels: Int32Array; areas: number[] } {
  const labels = new Int32Array(w * h);
  const areas: number[] = [0];
  const stack: number[] = [];
  for (let start = 0; start < w * h; start++) {
    if (labels[start] !== 0 || !pred(start)) continue;
    const id = areas.length;
    let area = 0;
    labels[start] = id;
    stack.push(start);
    while (stack.length > 0) {
      const p = stack.pop() as number;
      area++;
      const px = p % w;
      const py = (p - px) / w;
      for (const [dx, dy] of neighbors) {
        const nx = px + dx;
        const ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (labels[q] === 0 && pred(q)) {
          labels[q] = id;
          stack.push(q);
        }
      }
    }
    areas.push(area);
  }
  return { labels, areas };
}

/**
 * Pasos 2–7 del pipeline: relleno por inundación, huecos, desmezclado de la franja,
 * protección de estructuras finas, mediana solo en la máscara y sangrado de color.
 */
export function extractSprite(crop: RgbImage, bgSpec: BackgroundSpec): ExtractResult {
  const { w, h, data } = crop;
  const n = w * h;
  const bg = bgSpec.color;
  const dist = new Uint16Array(n);
  for (let p = 0; p < n; p++) dist[p] = l1ToBackground(data, p, bg);

  // 2. Fondo seguro: inundación 4-conexa desde el borde con tolerancia estricta.
  const isBg = new Uint8Array(n);
  const stack: number[] = [];
  const seed = (p: number): void => {
    if (isBg[p] === 0 && (dist[p] ?? 999) <= bgSpec.tolerance) {
      isBg[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < w; x++) {
    seed(x);
    seed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    seed(y * w);
    seed(y * w + w - 1);
  }
  while (stack.length > 0) {
    const p = stack.pop() as number;
    const px = p % w;
    const py = (p - px) / w;
    for (const [dx, dy] of N4) {
      const nx = px + dx;
      const ny = py + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) seed(ny * w + nx);
    }
  }

  // 3. Huecos interiores del color exacto del fondo y área > 20 px.
  const holes = label(w, h, (p) => isBg[p] === 0 && (dist[p] ?? 999) <= bgSpec.tolerance, N4);
  for (let p = 0; p < n; p++) {
    const id = holes.labels[p] ?? 0;
    if (id !== 0 && (holes.areas[id] ?? 0) > HOLE_MIN_AREA) isBg[p] = 1;
  }

  // Motas: componentes pequeños de no-fondo (ruido JPEG aislado) se descartan.
  const solid = label(w, h, (p) => isBg[p] === 0, N8);
  let droppedSpecks = 0;
  for (let p = 0; p < n; p++) {
    const id = solid.labels[p] ?? 0;
    if (id !== 0 && (solid.areas[id] ?? 0) < MIN_COMPONENT_AREA) {
      isBg[p] = 1;
      droppedSpecks++;
    }
  }

  // Distancia (Chebyshev) de cada píxel al fondo seguro: BFS multi-fuente.
  const bd = new Int16Array(n).fill(-1);
  let frontier: number[] = [];
  for (let p = 0; p < n; p++) {
    if (isBg[p] === 1) {
      bd[p] = 0;
      frontier.push(p);
    }
  }
  while (frontier.length > 0) {
    const next: number[] = [];
    for (const p of frontier) {
      const px = p % w;
      const py = (p - px) / w;
      for (const [dx, dy] of N8) {
        const nx = px + dx;
        const ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (bd[q] === -1) {
          bd[q] = (bd[p] ?? 0) + 1;
          next.push(q);
        }
      }
    }
    frontier = next;
  }

  // Estructuras finas (antenas, patas, tiza): píxeles de primer plano sin ningún "núcleo"
  // (≥ 3 px de profundidad) a ≤ 2 px. Es una apertura morfológica: lo que no sobrevive es fino.
  const thin = new Uint8Array(n);
  if (bgSpec.protectThin) {
    for (let p = 0; p < n; p++) {
      if (isBg[p] === 1) continue;
      const px = p % w;
      const py = (p - px) / w;
      let nearCore = false;
      for (let dy = -2; dy <= 2 && !nearCore; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = px + dx;
          const ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          if ((bd[ny * w + nx] ?? 0) > 2) {
            nearCore = true;
            break;
          }
        }
      }
      if (!nearCore) thin[p] = 1;
    }
  }

  // 4–5. Desmezclado de la franja de transición y protección de estructuras finas.
  const out = new Uint8Array(n * 4);
  const alpha = new Float32Array(n);
  let bandPixels = 0;
  let thinPixels = 0;
  let bgPixels = 0;
  for (let p = 0; p < n; p++) {
    const i = p * 3;
    if (isBg[p] === 1) {
      bgPixels++;
      continue;
    }
    const d = bd[p] ?? 99;
    if (d > bgSpec.unmixBand) {
      alpha[p] = 1;
      out[p * 4] = data[i] ?? 0;
      out[p * 4 + 1] = data[i + 1] ?? 0;
      out[p * 4 + 2] = data[i + 2] ?? 0;
      continue;
    }
    bandPixels++;
    const px = p % w;
    const py = (p - px) / w;
    // Primer plano F: vecino interior más cercano (fuera de la franja).
    let best = -1;
    let bestD2 = Infinity;
    for (let dy = -SEARCH_RADIUS; dy <= SEARCH_RADIUS; dy++) {
      for (let dx = -SEARCH_RADIUS; dx <= SEARCH_RADIUS; dx++) {
        const nx = px + dx;
        const ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if ((bd[q] ?? 0) > bgSpec.unmixBand && isBg[q] === 0) {
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = q;
          }
        }
      }
    }
    const c = dist[p] ?? 0;
    let a: number;
    const isThin = thin[p] === 1;
    if (best >= 0) {
      const fDist = Math.max(1, dist[best] ?? 1);
      // Si el interior es casi del color del fondo no hay información: se asume opaco.
      a = fDist < 12 ? 1 : clamp01(c / fDist);
      // Mezcla fondo + contorno casi negro (todos los canales ≤ fondo): el primer plano es el negro,
      // no el relleno de color vecino, que subestimaría α y adelgazaría el contorno.
      if (
        (data[i] ?? 0) <= bg[0] + 8 &&
        (data[i + 1] ?? 0) <= bg[1] + 8 &&
        (data[i + 2] ?? 0) <= bg[2] + 8
      ) {
        a = Math.max(a, clamp01(c / OUTLINE_DIST));
      }
    } else {
      // Sin interior cerca: contorno asumido casi negro.
      a = clamp01(c / OUTLINE_DIST);
    }
    if (isThin) {
      // Suelo de α solo para píxeles claramente de primer plano (L1 > 40, como la caja medida):
      // el ruido tenue de JPEG (L1 13–40) no debe volverse visible.
      if (c > THIN_STRONG_DIST) a = Math.max(a, THIN_MIN_ALPHA);
      thinPixels++;
    }
    if (a < MIN_VISIBLE_ALPHA) a = 0;
    alpha[p] = a;
    if (a > 0) {
      for (let k = 0; k < 3; k++) {
        out[p * 4 + k] = clampByte(((data[i + k] ?? 0) - (1 - a) * (bg[k] ?? 0)) / a);
      }
    }
  }

  // 6. Mediana 3×3 solo en la máscara de la franja (nunca en el color ni en estructuras finas).
  const medianAlpha = new Float32Array(alpha);
  const window9: number[] = new Array<number>(9).fill(0);
  for (let p = 0; p < n; p++) {
    if (isBg[p] === 1 || (bd[p] ?? 99) > bgSpec.unmixBand || thin[p] === 1) continue;
    const px = p % w;
    const py = (p - px) / w;
    let count = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx;
        const ny = py + dy;
        window9[count++] = nx < 0 || ny < 0 || nx >= w || ny >= h ? 0 : (alpha[ny * w + nx] ?? 0);
      }
    }
    window9.sort((a, b) => a - b);
    medianAlpha[p] = window9[4] ?? 0;
  }

  // 7. Sangrado de color bajo α = 0 (color del píxel opaco más cercano).
  const filled = new Uint8Array(n);
  let queue: number[] = [];
  for (let p = 0; p < n; p++) {
    let a = medianAlpha[p] ?? 0;
    // Un píxel que tras desmezclar quedó del color del fondo puro no aporta nada: transparente.
    if (
      a > 0 &&
      Math.abs((out[p * 4] ?? 0) - bg[0]) + Math.abs((out[p * 4 + 1] ?? 0) - bg[1]) + Math.abs((out[p * 4 + 2] ?? 0) - bg[2]) <= 3
    ) {
      a = 0;
    }
    out[p * 4 + 3] = Math.round(a * 255);
    if (a > 0) {
      filled[p] = 1;
      queue.push(p);
    }
  }
  while (queue.length > 0) {
    const next: number[] = [];
    for (const p of queue) {
      const px = p % w;
      const py = (p - px) / w;
      for (const [dx, dy] of N8) {
        const nx = px + dx;
        const ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (filled[q] === 0) {
          filled[q] = 1;
          out[q * 4] = out[p * 4] ?? 0;
          out[q * 4 + 1] = out[p * 4 + 1] ?? 0;
          out[q * 4 + 2] = out[p * 4 + 2] ?? 0;
          next.push(q);
        }
      }
    }
    queue = next;
  }

  return { image: { w, h, data: out }, stats: { bgPixels, bandPixels, thinPixels, droppedSpecks } };
}

export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Caja de los píxeles con alfa > 0; `null` si la imagen está vacía. */
export function alphaBounds(img: RgbaImage): Bounds | null {
  let minX = img.w;
  let minY = img.h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if ((img.data[(y * img.w + x) * 4 + 3] ?? 0) > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export type PivotKind = 'ground' | 'center';

export interface CellPlacement {
  readonly image: RgbaImage;
  /** Pivote normalizado (0..1) dentro de la celda. */
  readonly pivot: { readonly x: number; readonly y: number };
  /** Caja de contenido dentro de la celda. */
  readonly content: Bounds;
}

/**
 * Paso 9: centra el sprite recortado en una celda cuadrada.
 * `ground`: la base opaca queda a `groundPad` px del borde inferior y el pivote es su base.
 * `center`: centrado vertical y pivote en el centro de la celda.
 */
export function placeInCell(img: RgbaImage, cell: number, pivot: PivotKind, groundPad = 2): CellPlacement {
  const b = alphaBounds(img);
  if (!b) throw new Error('Sprite vacío tras la extracción');
  if (b.w > cell || b.h > cell) throw new Error(`Sprite ${b.w}×${b.h} no cabe en la celda ${cell}`);
  const data = new Uint8Array(cell * cell * 4);
  const dx = Math.floor((cell - b.w) / 2);
  const dy = pivot === 'ground' ? Math.max(0, cell - groundPad - b.h) : Math.floor((cell - b.h) / 2);
  for (let y = 0; y < b.h; y++) {
    const from = ((b.y + y) * img.w + b.x) * 4;
    data.set(img.data.subarray(from, from + b.w * 4), ((dy + y) * cell + dx) * 4);
  }
  const pivotY = pivot === 'ground' ? (dy + b.h) / cell : 0.5;
  return {
    image: { w: cell, h: cell, data },
    pivot: { x: 0.5, y: pivotY },
    content: { x: dx, y: dy, w: b.w, h: b.h },
  };
}

export interface QaReport {
  /** Píxeles con α > 0 cuyo color es ≈ fondo puro (debe ser 0). */
  readonly pureBackgroundPixels: number;
  /** Fracción de píxeles "de antena" del 20 % superior que se perdió (0..1). */
  readonly antennaLoss: number;
  readonly antennaEstimate: number;
}

/**
 * Paso 8: control de calidad. La estimación de antenas se hace con un umbral independiente
 * (L1 > 40 sobre el recorte original) en el 20 % superior de la caja de contenido.
 */
export function qaSprite(crop: RgbImage, out: RgbaImage, bgSpec: BackgroundSpec): QaReport {
  const bg = bgSpec.color;
  let pure = 0;
  for (let p = 0; p < out.w * out.h; p++) {
    if ((out.data[p * 4 + 3] ?? 0) === 0) continue;
    const d =
      Math.abs((out.data[p * 4] ?? 0) - bg[0]) +
      Math.abs((out.data[p * 4 + 1] ?? 0) - bg[1]) +
      Math.abs((out.data[p * 4 + 2] ?? 0) - bg[2]);
    if (d <= 3) pure++;
  }
  const b = alphaBounds(out);
  let estimate = 0;
  let kept = 0;
  if (b) {
    const yEnd = b.y + Math.ceil(b.h * 0.2);
    for (let y = b.y; y < yEnd; y++) {
      for (let x = 0; x < out.w; x++) {
        const p = y * out.w + x;
        if (l1ToBackground(crop.data, p, bg) > 40) {
          estimate++;
          // Conservado = visible (α ≥ 0.2); los bordes mezclados quedan semitransparentes a propósito.
          if ((out.data[p * 4 + 3] ?? 0) >= 51) kept++;
        }
      }
    }
  }
  const loss = estimate === 0 ? 0 : Math.max(0, (estimate - kept) / estimate);
  return { pureBackgroundPixels: pure, antennaLoss: loss, antennaEstimate: estimate };
}

import { frameNamesOf, type CharacterAnim, type Clip } from '../../game/content/schemas/animations';
import {
  PRESETS,
  copyPose,
  createPose,
  lerpPose,
  resetPose,
  resolveParams,
  type PresetParams,
  type ProceduralPreset,
  type PuppetPose,
} from './presets';

/** Fundido de pose al cambiar de clip (SYSTEMS_SPECIFICATION §17). */
export const DEFAULT_BLEND_SECONDS = 0.12;

/**
 * Reproductor de clips de UNA vista. Sin Phaser: el `ProceduralAnimator` aplica `pose` al objeto.
 * `update` no asigna memoria (rendimiento con más de 150 hormigas).
 */
export class AnimationController {
  /** Pose resultante del último `update` (ya mezclada con el clip anterior). */
  readonly pose: PuppetPose = createPose();

  private readonly raw = createPose();
  private readonly from = createPose();
  private clipId: string;
  private clip: Clip;
  private preset: ProceduralPreset | null = null;
  private params: PresetParams = {};
  private time = 0;
  private rate = 1;
  private blendElapsed = 0;
  private blending = false;
  private frameNames: readonly string[] = [];
  private frameIndex = 0;

  constructor(
    readonly characterKey: string,
    private readonly character: CharacterAnim,
    private readonly stateClips: Readonly<Record<string, string>>,
    /** Segundos de desfase para presets periódicos (lo fija la vista, una vez). */
    private readonly phase = 0,
    private readonly blendSeconds = DEFAULT_BLEND_SECONDS,
  ) {
    this.clipId = character.fallback;
    this.clip = this.requireClip(this.clipId);
    this.start();
    this.sampleRaw();
    copyPose(this.raw, this.pose);
  }

  get currentClipId(): string {
    return this.clipId;
  }

  get currentClip(): Clip {
    return this.clip;
  }

  /** Atlas del fotograma actual si el clip es de fotogramas; si no, null (la vista usa el fotograma base). */
  get frameAtlas(): string | null {
    return this.clip.type === 'frames' ? (this.clip.atlas ?? this.character.atlas) : null;
  }

  /** Nombre del fotograma actual si el clip es de fotogramas; si no, null. */
  get frameName(): string | null {
    return this.clip.type === 'frames' ? (this.frameNames[this.frameIndex] ?? null) : null;
  }

  /** Verdadero cuando un clip de un solo disparo (muerte, retroceso) ya terminó. */
  get finished(): boolean {
    if (this.clip.type === 'frames') {
      return this.clip.repeat >= 0 && this.time * this.clip.fps >= this.frameNames.length * (this.clip.repeat + 1);
    }
    return this.preset !== null && this.preset.finished(this.time, this.params);
  }

  /** Ritmo de reproducción (velocidad de la hormiga, `speedMul`...). 0 congela la pose. */
  setRate(rate: number): void {
    this.rate = rate < 0 ? 0 : rate;
  }

  /** ¿Este personaje tiene clip propio para el estado? (sin él, `setState` usaría el `fallback`). */
  hasState(state: string): boolean {
    return state in this.stateClips;
  }

  /** Cambia de clip según el estado lógico; un estado sin clip usa el `fallback`. Devuelve true si cambió. */
  setState(state: string): boolean {
    return this.play(this.stateClips[state] ?? this.character.fallback);
  }

  /** Reproduce un clip por id. Si ya es el actual no lo reinicia. */
  play(clipId: string): boolean {
    if (clipId === this.clipId) return false;
    this.clip = this.requireClip(clipId);
    this.clipId = clipId;
    copyPose(this.pose, this.from);
    this.blending = this.blendSeconds > 0;
    this.blendElapsed = 0;
    this.start();
    return true;
  }

  /** Avanza `dt` segundos reales y actualiza `pose`. */
  update(dt: number): PuppetPose {
    this.time += dt * this.rate;
    this.sampleRaw();
    if (this.blending) {
      this.blendElapsed += dt;
      const k = this.blendElapsed / this.blendSeconds;
      if (k >= 1) {
        this.blending = false;
        copyPose(this.raw, this.pose);
      } else {
        lerpPose(this.from, this.raw, k, this.pose);
      }
    } else {
      copyPose(this.raw, this.pose);
    }
    return this.pose;
  }

  private requireClip(id: string): Clip {
    const clip = this.character.clips[id];
    if (!clip) throw new Error(`El personaje "${this.characterKey}" no tiene el clip "${id}"`);
    return clip;
  }

  private start(): void {
    if (this.clip.type === 'procedural') {
      this.preset = PRESETS[this.clip.preset];
      this.params = resolveParams(this.preset, this.clip.params);
      this.time = this.preset.randomPhase ? this.phase : 0;
    } else {
      this.preset = null;
      this.params = {};
      this.frameNames = frameNamesOf(this.clip);
      this.time = this.clip.repeat < 0 ? this.phase : 0;
    }
  }

  private updateFrame(clip: Extract<Clip, { type: 'frames' }>): void {
    const n = this.frameNames.length;
    if (n <= 1) {
      this.frameIndex = 0;
      return;
    }
    let step = Math.floor(this.time * clip.fps);
    if (clip.repeat >= 0) step = Math.min(step, n * (clip.repeat + 1) - 1);
    if (clip.yoyo) {
      const period = 2 * n - 2;
      const k = step % period;
      this.frameIndex = k < n ? k : period - k;
    } else {
      this.frameIndex = step % n;
    }
  }

  private sampleRaw(): void {
    if (this.preset) {
      this.preset.sample(this.time, this.params, this.raw);
    } else {
      resetPose(this.raw);
      if (this.clip.type === 'frames') this.updateFrame(this.clip);
    }
  }
}

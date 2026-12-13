import { describe, expect, it } from 'vitest';
import type { SegmentKind, WaveProgress } from '../../../src/game/waves/WaveDirector';
import { WaveMeter } from '../../../src/presentation/ui/WaveMeter';

const kinds: SegmentKind[] = ['calm', 'wave', 'calm', 'wave', 'mid', 'final'];
const at = (index: number, phase: WaveProgress['phase'] = 'spawning'): WaveProgress => ({ index, total: kinds.length, phase, kind: kinds[index] ?? null, warningLeft: 0 });

describe('WaveMeter.describe', () => {
  it('numera las oleadas y nombra la calma y las avalanchas', () => {
    expect(WaveMeter.describe(at(0, 'calm'), kinds)).toBe('Calma');
    expect(WaveMeter.describe(at(1), kinds)).toBe('Oleada 1/2');
    expect(WaveMeter.describe(at(3), kinds)).toBe('Oleada 2/2');
    expect(WaveMeter.describe(at(4), kinds)).toContain('Media avalancha');
    expect(WaveMeter.describe(at(5), kinds)).toContain('Avalancha final');
    expect(WaveMeter.describe(at(5, 'done'), kinds)).toContain('últimas');
  });
});

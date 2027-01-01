// @vitest-environment node
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { iconNames, iconParts, iconPlan, type IconNode, type IconVariant } from './index';
import { iconMotionCss } from './motionCss';
import { ICON_MOTIONS } from './motions';
import { ALL } from './moves';
import { ownFrames } from './own';
import { nodesText, svgFile } from './svgText';

const SIZE = 72;
const ROOT = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

/** The icon's elements as its own motion has them at time `t`, or at rest. */
function posed(name: (typeof iconNames)[number], variant: IconVariant, t?: number): IconNode[] {
  const frames = ownFrames(name, ICON_MOTIONS[name]);
  const place = (node: IconNode): IconNode => {
    const part = node.role === 'all' ? ALL : node.index;
    const f = node.role && t !== undefined ? frames.find((x) => x.part === part) : undefined;
    const attrs = { ...node.attrs };
    if (f) {
      // between two keyframes, as a browser does it
      const k = Math.max(0, Math.min(f.times.length - 2, f.times.filter((at) => at <= t!).length - 1));
      const u = (t! - f.times[k]) / (f.times[k + 1] - f.times[k] || 1);
      const mix = (a: number, b: number) => a + (b - a) * u;
      if (f.matrix) attrs.transform = `matrix(${f.matrix[k].map((v, i) => mix(v, f.matrix![k + 1][i])).join(' ')})`;
      if (f.opacity) attrs.opacity = mix(f.opacity[k], f.opacity[k + 1]);
      // (a line half drawn: as good as faded, to see that it changed)
      if (f.dash && node.role !== 'fill') attrs.opacity = Number(attrs.opacity ?? 1) * Math.max(0, 1 - Math.abs(mix(f.dash[k], f.dash[k + 1])));
    }
    return { ...node, attrs, children: node.children?.map(place) };
  };
  return iconPlan(name, { id: 'x', variant, effect: 'auto' })!.map(place);
}

async function picture(name: (typeof iconNames)[number], variant: IconVariant, t?: number): Promise<Uint8Array> {
  const nodes = posed(name, variant, t);
  return new Uint8Array(await sharp(Buffer.from(svgFile(ROOT, nodesText(nodes), { size: SIZE, color: '#000' }))).ensureAlpha().extractChannel(3).raw().toBuffer());
}

/** The few CSS transform functions the recipes use, as a browser multiplies them. */
class DOMMatrixLike {
  constructor(readonly m = [1, 0, 0, 1, 0, 0]) {}
  private times([a, b, c, d, e, f]: number[]) {
    const [A, B, C, D, E, F] = this.m;
    return new DOMMatrixLike([A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]);
  }
  translate = (x: number, y: number) => this.times([1, 0, 0, 1, x, y]);
  apply(fn: string, [p, q]: number[]) {
    const r = (p * Math.PI) / 180;
    if (fn === 'translate') return this.translate(p, q);
    if (fn === 'rotate') return this.times([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]);
    if (fn === 'skewX') return this.times([1, 0, Math.tan(r), 1, 0, 0]);
    if (fn === 'scale') return this.times([p, 0, 0, q, 0, 0]);
    throw new Error('not a function the recipes use: ' + fn);
  }
}

/** How much two pictures differ, in units of the 24 grid. */
const apart = (a: Uint8Array, b: Uint8Array) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / 255 / (SIZE / 24) ** 2;

describe('own motion', () => {
  it('has a recipe for every icon, no two alike, for parts the icon has', () => {
    expect(Object.keys(ICON_MOTIONS).sort()).toEqual([...iconNames].sort());
    const seen = new Map<string, string>();
    for (const name of iconNames) {
      const { moves, duration } = ICON_MOTIONS[name];
      const count = iconParts(name)!.length;
      expect(moves.every((m) => m.part === ALL || (m.part >= 0 && m.part < count)), name).toBe(true);
      expect(duration, name).toBeGreaterThanOrEqual(1000);
      expect(duration, name).toBeLessThanOrEqual(3200);
      const key = JSON.stringify(moves);
      expect(seen.get(key), `${name} moves like another icon`).toBeUndefined();
      seen.set(key, name);
    }
  });

  it.each(['outline', 'solid', 'duotone'] as const)('moves every icon in %s, and ends where it began', async (variant) => {
    const wrong: string[] = [];
    await Promise.all(
      iconNames.map(async (name) => {
        const rest = await picture(name, variant);
        const still = iconPlan(name, { id: 'x', variant })!;
        const plain = new Uint8Array(await sharp(Buffer.from(svgFile(ROOT, nodesText(still), { size: SIZE, color: '#000' }))).ensureAlpha().extractChannel(3).raw().toBuffer());
        // (a badge's middle is tinted once here, twice there: next to nothing)
        if (apart(rest, plain) > 0.7) wrong.push(`${name}: its parts apart look different (${apart(rest, plain).toFixed(2)})`);
        const end = apart(rest, await picture(name, variant, 1));
        if (end > 1.6) wrong.push(`${name}: jumps ${end.toFixed(2)} at the end of a round`);
        const moved = await Promise.all([0.15, 0.25, 0.35, 0.5].map(async (t) => apart(rest, await picture(name, variant, t))));
        if (Math.max(...moved) < 1.5) wrong.push(`${name}: hardly moves (${Math.max(...moved).toFixed(2)})`);
      }),
    );
    expect(wrong.sort()).toEqual([]);
  }, 60_000);

  it.each(['outline', 'solid', 'duotone'] as const)('keeps every icon in %s near its box, without a jump', async (variant) => {
    const [ROOMY, SCALE, STEPS] = [12, 3, 60];
    const side = (24 + 2 * ROOMY) * SCALE;
    const wrong: string[] = [];
    await Promise.all(
      iconNames.map(async (name) => {
        const steps: number[] = [];
        let out = 0;
        let before: Uint8Array | undefined;
        for (let i = 0; i <= STEPS; i++) {
          const body = nodesText(posed(name, variant, i / STEPS));
          const attrs = Object.entries(ROOT).map(([k, v]) => `${k}="${v}"`).join(' ');
          const file = `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="${-ROOMY} ${-ROOMY} ${side / SCALE} ${side / SCALE}" ${attrs}>${body}</svg>`;
          const now = new Uint8Array(await sharp(Buffer.from(file)).ensureAlpha().extractChannel(3).raw().toBuffer());
          let sum = 0;
          for (let k = 0; k < now.length; k++) {
            if (before) sum += Math.abs(now[k] - before[k]);
            if (now[k] < 110) continue;
            const x = (k % side) / SCALE - ROOMY;
            const y = Math.floor(k / side) / SCALE - ROOMY;
            out = Math.max(out, -x, x - 24, -y, y - 24);
          }
          if (before) steps.push(sum / 255 / SCALE ** 2);
          before = now;
        }
        if (out > 2.5) wrong.push(`${name}: goes ${out.toFixed(1)} past its box`);
        steps.forEach((step, i) => {
          const around = Math.max(steps[i - 1] ?? 0, steps[i + 1] ?? 0);
          if (step > 15 && step > 2.5 * around) wrong.push(`${name}: jumps at ${((i + 1) / STEPS).toFixed(2)} (${step.toFixed(0)}, beside ${around.toFixed(0)})`);
        });
      }),
    );
    expect(wrong.sort()).toEqual([]);
  }, 240_000);

  it('turns by an angle a browser needn\'t work out, to the same place as the phone\'s matrix', () => {
    // between two matrices past half a turn, Firefox goes back the long way round
    const wrong: string[] = [];
    for (const name of iconNames) {
      expect(iconMotionCss(name), name).not.toContain('matrix(');
      for (const { part, about: [ox, oy], transform, matrix } of ownFrames(name, ICON_MOTIONS[name])) {
        const shapes = new Set(transform?.map((t) => t.replace(/\([^)]*\)/g, '')));
        if (shapes.size > 1) wrong.push(`${name} ${part}: not the same functions in every frame`);
        transform?.forEach((text, k) => {
          let at = new DOMMatrixLike().translate(ox, oy);
          for (const [, fn, args] of text.matchAll(/(\w+)\(([^)]*)\)/g)) at = at.apply(fn, args.split(',').map(parseFloat));
          at = at.translate(-ox, -oy);
          // where a corner of the box and one across from it land
          for (const [x, y] of [[0, 0], [24, 12]]) {
            const [p, q] = [at.m, matrix![k]].map(([a, b, c, d, e, f]) => [a * x + c * y + e, b * x + d * y + f]);
            if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) wrong.push(`${name} ${part}: frame ${k} is elsewhere`);
          }
        });
      }
    }
    expect([...new Set(wrong)].slice(0, 20)).toEqual([]);
    expect(iconMotionCss('refresh')).toContain('75%{transform:rotate(360deg)}');
  });

  it("moves a clock's hands apart: the minute hand faster than the hour hand", () => {
    for (const [name, minute, hour, way] of [['clock', 1, 2, 1], ['watch', 3, 4, 1], ['history', 2, 3, -1]] as const) {
      const last = (part: number) => ownFrames(name, ICON_MOTIONS[name]).find((f) => f.part === part)!.transform!.at(-1);
      expect(last(minute), name).toBe(`rotate(${way * 1080}deg)`);
      expect(last(hour), name).toBe(`rotate(${way * 360}deg)`);
    }
  });

  it('writes them as CSS for the icon that plays it only', () => {
    const css = iconMotionCss('bell');
    expect(css).toContain('@keyframes kb-own-bell-0{0%{transform:rotate(0deg)}');
    expect(css).toContain('[data-kb-own=bell] .kb-i1{transform-origin:12px 3px;animation:kb-own-bell-1 var(--kb-icon-duration,1800ms) linear');
    // (Safari zooms these distances twice on a zoomed page: a turn must not need any)
    expect(css).not.toContain('translate');
    expect(css).not.toMatch(/NaN|undefined|Infinity/);
    expect(iconMotionCss('check')).toContain('stroke-dasharray:1 3');
  });
});

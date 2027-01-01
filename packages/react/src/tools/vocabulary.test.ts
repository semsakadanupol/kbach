import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE_UTILITIES, MODIFIERS } from '.';
import { generateCssForToken } from '../vite-plugin/wasmNode';
import { defaultTheme } from '../theme';

const theme = JSON.stringify(defaultTheme);
const known = (token: string) => generateCssForToken(token, theme).rules.length > 0;

describe('the editor\'s word list', () => {
  it('suggests only what the engine knows', () => {
    expect(BASE_UTILITIES.filter((name) => !['group', 'peer', 'not-prose'].includes(name) && !known(name))).toEqual([]);
    expect(MODIFIERS.filter((variant) => !known(`${variant}flex`))).toEqual([]);
  });

  it('has the everyday names, and one of each family', () => {
    for (const name of [
      'flex', 'absolute', 'relative', 'items-center', 'transition', 'transform', 'rounded', 'p-4', 'w-1/2', '-mt-4', 'opacity-50', 'cursor-pointer',
      'animate-fade-in-up', 'animate-delay-200', 'stagger-100', 'pt-safe', 'h-screen-safe', 'p-fluid-8', 'text-fluid-4xl', 'grid-cols-fit-64',
      'anchor-bottom-start', 'corner-t-squircle', 'clip-star', 'text-stroke-2', 'text-gradient', 'ease-spring', '@container-scroll-state',
    ]) {
      expect(BASE_UTILITIES, name).toContain(name);
    }
    for (const variant of ['hover:', 'md:', 'max-md:', 'dark:', 'group-hover:', '@md:', 'stuck:', 'scrollable-top:']) expect(MODIFIERS, variant).toContain(variant);
  });

  it('is up to date: it has every animation in the engine\'s source', () => {
    const source = readFileSync(join(__dirname, '../../../core-engine/src/resolvers/animation.rs'), 'utf-8');
    const names = [...source.matchAll(/^ {8}"([a-z-]+)" => (enter|exit|attention|repeating)?/gm)].map((m) => `animate-${m[1]}`).filter(known);
    expect(names.length).toBeGreaterThan(45);
    expect(names.filter((name) => !BASE_UTILITIES.includes(name))).toEqual([]);
  });
});

// @vitest-environment jsdom
// Expo Web also uses dynamicTokens.ts, and needs it to write the CSS property on the page.
import { describe, it, expect, beforeEach } from 'vitest';
import { setDynamicToken, deleteDynamicToken, _resetForTests } from './dynamicTokens';

describe('dynamicTokens (jsdom)', () => {
  beforeEach(() => {
    _resetForTests();
    document.documentElement.style.cssText = '';
  });

  it('writes the real CSS custom property to the document root', () => {
    setDynamicToken('sidebar-width', '240px');
    expect(document.documentElement.style.getPropertyValue('--sidebar-width')).toBe('240px');
  });

  it('removes the CSS custom property when the token is deleted', () => {
    setDynamicToken('sidebar-width', '240px');
    deleteDynamicToken('sidebar-width');
    expect(document.documentElement.style.getPropertyValue('--sidebar-width')).toBe('');
  });
});

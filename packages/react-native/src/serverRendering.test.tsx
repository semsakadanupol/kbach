import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

// The store sees a dark system setting; the server must still render light, because the browser's
// first render (hydration) uses the same server value and has to match the HTML.
vi.mock('react-native', () => ({
  Appearance: { getColorScheme: () => 'dark', addChangeListener: () => ({ remove: () => {} }) },
}));
import { useTheme } from './useTheme';
import { useDynamicToken } from './useDynamicToken';
import { setDynamicToken, _resetForTests } from './dynamicTokens';
import { jsx } from './jsx-runtime.web';
import { KbachStyles } from './KbachStyles.web';
import { themeScript } from './themeScript';

// Expo Web renders pages on the server ("server" and "static" output, the default in Expo's app
// template). React throws there when useSyncExternalStore has no server snapshot, and the whole
// page falls back to rendering in the browser.
function Page(): string {
  const { isDark, mode } = useTheme();
  const accent = useDynamicToken('accent');
  return `${isDark ? 'dark' : 'light'} ${mode} ${accent ?? 'none'}`;
}

describe('server rendering', () => {
  beforeEach(() => _resetForTests());

  it('useTheme renders light and "system" on the server', () => {
    expect(renderToString(<Page />)).toContain('light system');
  });

  it('useDynamicToken renders the token set before rendering', () => {
    setDynamicToken('accent', '#8b5cf6');
    expect(renderToString(<Page />)).toContain('#8b5cf6');
  });

  it('a className renders on the server, where there is no page to add its CSS to', () => {
    expect(typeof document).toBe('undefined');
    function Box(): string {
      return (jsx('View', { className: 'p-[7px] bg-blue-6' }, undefined) as { props: { dataSet: { kb: string } } }).props.dataSet.kb;
    }
    expect(renderToString(<Box />)).toBe('p-[7px] bg-blue-6');
  });

  it('<KbachStyles> writes the theme script before the app, and the CSS of every class the server rendered', () => {
    function Box() {
      jsx('View', { className: 'p-[9px] dark:bg-blue-6' }, undefined);
      return <p>app</p>;
    }
    const html = renderToString(
      <KbachStyles>
        <Box />
      </KbachStyles>,
    );
    // the script runs before the browser has seen any content (React puts the style first here,
    // as a fragment has no <head> to move it into)
    const script = html.indexOf(`<script>${themeScript()}</script>`);
    expect(script).toBeGreaterThanOrEqual(0);
    expect(script).toBeLessThan(html.indexOf('<p>app</p>'));
    expect(html).toMatch(/<style[^>]*data-precedence="kbach"[^>]*>[^<]*\[data-kb~="p-\[9px\]"\]\[data-kb\][^<]*padding/);
    expect(html).toContain('[data-theme="dark"] [data-kb~="dark:bg-blue-6"][data-kb]');
  });

  it("<KbachStyles>'s CSS can't be closed early by a class's own text", () => {
    function Box() {
      jsx('View', { className: "before:content-['</style><b>x']" }, undefined);
      return null;
    }
    const html = renderToString(
      <KbachStyles>
        <Box />
      </KbachStyles>,
    );
    const at = html.indexOf('data-precedence="kbach"');
    const style = html.slice(at, html.indexOf('</style>', at));
    expect(style).toContain('\\3c /style>');
    expect(style).not.toContain('<b>');
  });
});

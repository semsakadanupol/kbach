const START = '/* kbach:start */';
const END = '/* kbach:end */';

/**
 * Adds the `/* kbach:start *\/` / `/* kbach:end *\/` pair the PostCSS plugin fills, at the end of
 * `globals.css`. When the pair is there, it never touches what's between them.
 */
export function ensureKbachCssMarkers(source: string): { changed: boolean; code: string } {
  if (source.includes(START) && source.includes(END)) {
    return { changed: false, code: source };
  }
  const separator = source.length > 0 && !source.endsWith('\n') ? '\n' : '';
  const block = `${separator}${source.length > 0 ? '\n' : ''}${START}\n${END}\n`;
  return { changed: true, code: source + block };
}

/** An SVG element: drawing.ts's IconNode, and the brands' nodes. */
type SvgNode = { tag: string; attrs: Record<string, string | number>; children?: SvgNode[] };

const escape = (v: string | number) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const attrText = (attrs: Record<string, string | number | undefined>) =>
  Object.entries(attrs)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => ` ${k}="${escape(v!)}"`)
    .join('');

/** Nodes as SVG markup. No imports: the brands' file uses it too, without the icons. */
export function nodesText(nodes: SvgNode[]): string {
  return nodes.map((n) => `<${n.tag}${attrText(n.attrs)}${n.children ? `>${nodesText(n.children)}</${n.tag}>` : '/>'}`).join('');
}

/**
 * A whole `.svg` file: xmlns (a file of its own needs it, unlike an <svg> inside HTML), the
 * 24 × 24 box, then `root`'s attributes. `color` sets what currentColor is, in the file.
 */
export function svgFile(root: Record<string, string | number | undefined>, body: string, o: { size?: number; color?: string; title?: string }): string {
  const size = o.size ?? 24;
  const title = o.title ? `<title>${escape(o.title)}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24"${attrText({ ...root, color: o.color })}>${title}${body}</svg>`;
}

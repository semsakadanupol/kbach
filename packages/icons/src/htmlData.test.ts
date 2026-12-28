// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
// @ts-expect-error a build script, without types
import { htmlData } from '../scripts/htmlData.mjs';
import { defineBrandElement } from './brandsElement';
import * as brands from './brands';
import { defineIconElement } from './element';
import * as icons from './index';

type Attribute = { name: string; values?: { name: string; description?: unknown }[] };
const { tags } = htmlData({ ...icons, ...brands }) as { tags: { name: string; attributes: Attribute[] }[] };
const values = (tag: number, name: string) => tags[tag].attributes.find((a) => a.name === name)!.values!;

describe('html-data.json, what an HTML editor suggests', () => {
  it('has every attribute the elements read, and no other', () => {
    defineIconElement();
    defineBrandElement();
    for (const tag of tags) {
      const { observedAttributes } = customElements.get(tag.name) as unknown as { observedAttributes: string[] };
      expect(tag.attributes.map((a) => a.name).sort(), tag.name).toEqual([...observedAttributes].sort());
    }
  });

  it('has every name, look and animation, with a picture of each icon', () => {
    expect(values(0, 'name').map((v) => v.name)).toEqual(icons.iconNames);
    expect(values(0, 'variant').map((v) => v.name)).toEqual([...icons.ICON_VARIANTS]);
    expect(values(0, 'animate').map((v) => v.name)).toEqual([...icons.ICON_ANIMATIONS]);
    expect(values(1, 'name').map((v) => v.name)).toEqual(brands.brandNames);
    expect(values(0, 'name')[0].description).toMatchObject({ kind: 'markdown', value: expect.stringMatching(/^!\[[a-z-]+\]\(data:image\/svg\+xml;base64,[\w+/=]+\)$/) });
  });
});

# `kbach-icons`: reference for contributors and AI assistants

Kbach's icon set: more than 550 icons drawn for a 24 × 24 box with a 1.5px round stroke, in
twelve groups, plus 383 brand logos ([Brand logos](#brand-logos)). One list of paths, in three
looks, with thirteen animations, drawn three ways:

| Where | Use | Size and color |
| :-- | :-- | :-- |
| React on the web | `import { Icon } from 'kbach-icons/react'`, then `<Icon name="home" className="size-5 text-ink" />` | 1em and `currentColor` until classes say otherwise |
| React Native (Expo) | `import { Icon } from 'kbach-icons/react-native'`, then the same JSX | 24 and black until `size-*` / `text-*` say otherwise |
| Plain HTML | `<script src="https://cdn.jsdelivr.net/npm/kbach-icons@beta"></script>`, then `<kb-icon name="home" class="size-5 text-ink"></kb-icon>` | 1em and `currentColor`, like text |

The names are in `iconNames`, the groups in `iconGroups`
(`import { iconNames, iconGroups } from 'kbach-icons'`); the type is `IconName`. A wrong
name is a type error in TypeScript and draws nothing at run time.

**The icons are hidden from screen readers** unless they're given a meaning:
`title` on `<Icon>`, `label` on `<kb-icon>`. An icon-only button can put its own
`aria-label` (or `accessibilityLabel`) on the button instead.

## How an icon looks

Being recognized comes first: an icon must say what it is at 16px, without its name. Keep to
these when adding or changing one:

- **Draw the parts that name the object.** A laptop has its keys, a TV its aerial and knobs, a
  message its tail, a tree its trunk. A plain rounded box says nothing. Two or three such
  details, no more, and at least 2.5 apart, so solid's gaps don't run together.
- **A box has four corners alike:** about 4 on an 18-wide box, 3 to 3.5 on a smaller one, 1.25
  to 2 on a part. Don't give an object one sharp corner: screens, cards and bags then all look
  the same. Only the grid's four petals have a crisp tip, meeting in the middle as a blossom.
- **Watch for faces:** two dots or dashes side by side in a shape read as eyes.
- **An arrowhead's sides bow out a little** and meet in a point, at every angle. A check's long
  side curves the same way.
- **Other corners are rounded** (a triangle, a star, a cube, a gear's teeth), and a doorway is
  arched to a point.
- **A doorway is open below in every look:** the line it stands on stops at its posts. Its kind
  is `h`, so solid cuts it out and the tint leaves it clear.
- **Circles stay circles,** 9 in radius for a status icon. A dot is `h.01`, or a circle of 0.6
  where solid needs a bigger one.
- **Check all three looks at 16, 24 and 96px** before it's done.

## Looks and animations

The same props everywhere (attributes on `<kb-icon>`, in kebab case):

| Prop | Values | Default |
| :-- | :-- | :-- |
| `variant` | `outline`, `solid`, `duotone` | `outline` |
| `size`, `color` | A number (pixels) or a CSS length, and a CSS color. On the web a class wins over them | `1em` (24 on a phone), the text's color |
| `hover` | `outline`, `solid`, `duotone`: the look while the button around it is hovered, pressed or focused. Web and Expo Web only | none |
| `tone` | A color for duotone's tint and sparkle's stars | the icon's color (at 20% for duotone) |
| `animate` | `auto`, `draw`, `fill`, `pop`, `sparkle`, `spin`, `pulse`, `beat`, `bounce`, `shake`, `wiggle`, `float`, `ping`. Alone (`true`, or an empty attribute) it's `auto` | none |
| `trigger` | `always`, `hover`, `group-hover`, `in-view` | `always` |
| `repeat` | `true` (again and again), `false` (once), or a number of times | once for `draw`, `fill` and `pop`, forever for the rest |
| `duration`, `delay` | milliseconds | per animation (`roundOf`): `ANIMATION_DEFAULTS`, or the icon's recipe for `auto` |
| `morph` | on or off: a new `name` or `variant` grows out of the old one, over `duration` | off |

- **The looks come from the paths.** Each part of an icon has a kind, one letter, in
  `ICON_KINDS`: `b` body (a closed shape), `h` hole (closed, inside a body), `c` cut (a line or
  dot inside a body), `l` line, `s` separate line, `p` separate piece. Duotone tints the bodies
  under the lines. In outline and duotone a separate part (a lid, a wheel, the slash of an
  "-off" icon) gets a gap cut around it, then is drawn on top.
- **One line width, not an option:** `ICON_STROKE`, 1.5 on the 24 grid. An icon of nothing but
  lines (an arrow, a check, a lens), or known by the lines inside it (`ban`, `globe`, `gem`), is
  `SOLID_STROKE`, 2.25, in solid. There's no `strokeWidth`
  prop or `stroke-width` attribute.
- **Solid is worked out from the outline; single parts may be drawn again.** `solidJobs()` (`geometry.ts`,
  run by `npm run meta`) gives each part a job from its shape and what it touches, and `solidPlan.ts`
  draws the jobs with one mask:

  | Job | For | In solid |
  | :-- | :-- | :-- |
  | `F` fill | a body | filled to the outline's outer edge |
  | `D` divider | a line whose ends reach the edge or another line (a card's stripe, a parcel's tape) | a gap run right through the edge |
  | `N` note | a line or dot with a free end (a check, a clock's hands) | cut out, the edge kept |
  | `H` hole | a small closed shape, a doorway | cut out whole |
  | `E` ring | a big closed shape (a lens) | its line cut out, its middle filled |
  | `W` window | a page, a car's glass | left clear, its line drawn |
  | `P`, `S` | a piece or a slash on top | drawn, with a gap around it |
  | `L` line | anything beside the body | a line of `SOLID_LINE`, 2 |
  | `O` | a detail too many | left out |

- **Solid's rules, measured from professional sets.** Don't undo them one icon at a time:
  - Its silhouette is the outline's.
  - It is not the outline with its colors swapped. A line inside the outline earns a gap where it
    names the thing or parts two pieces (a siren's lamp from its base, a trash can from its lid);
    a line that only shows what passes in front (a planet's ring) is left out.
  - A middle that looks back keeps its center (`E`): an eye's pupil, a gear's hub, a flower's heart.
    A plain hole (`H`) is for what is open: a map pin, a tag.
  - Where two filled parts meet, the join shows as a gap: `P` for the part in front, or a part
    drawn again further off. Not where the gap would leave crumbs (a turtle's legs, a bug's head).
  - Every gap is as wide as the line it stands for (`GAP` in `solidPlan.ts`, 1.5). A seam is half that.
  - A divider never leaves a thin rim at the edge.
  - Marks along an edge (a ruler's, a syringe's) stop well inside it (`N`): cut through it, they
    make a comb.
  - Filled, it still looks like the thing and not like another: laid out at 20px with no name, a
    thick laptop base makes a hat, a bucket's band a cupcake.
  - Nothing is thinner than 2 units. A 1.5 line beside a fill looks left over from the outline.
  - Every closed shape is filled: an icon half in outline looks unfinished. The exception is a
    shape its inner lines would cut into slices (a globe, a ball, a gem, a map): that icon is a
    bold outline, all `L`, with a middle that is a thing of its own filled (a wheel's hub, the
    knob of `toggle-off`, which also tells it from `toggle-on`). Devices stay filled, as a family.
  - Where a gap runs straight out through an edge its mouth is rounded (`roundedMouth()` in `solidPlan.ts`;
    `through` has an absolute `L` there, a relative `l` where it leaves slantwise).
  - A dot cut out is `DOT`, bigger than it is drawn, or it closes up at 16px.
- **Where filling the outline can't look right, draw the part again** in `SOLID_PATHS`
  (`solidPaths.ts`): a page's fold with a gap beside it, a bus's windscreen, a truck's cab. Each
  part keeps its place and its meaning, so `animate="auto"` moves it as before, and the icon
  keeps its box. Leave 1.5 between two fills (their paths 3 apart: a fill reaches 0.75 past its
  path). It ships, so only parts that need it go there.
- **A body that would be a flat blob gets one small cut** in `SOLID_DETAILS` (`solidPaths.ts`): a
  heart's shine, a moon's craters, a shirt's pocket. It names the part it lies on and moves with
  it. One idea an icon, on the left where it is a shine, inside the edge. Basic shapes (a circle,
  play, stop), people and icons that already have a cut get none. The outline and duotone don't show it.
- **Flat, or parts that run together: a seam** in `SOLID_SEAMS` (`solidPaths.ts`), a cut of half
  the line (`SEAM`, 0.75). Along a fold or between two parts it stops short of the edge, so the
  shape stays one (a flag from its pole, a phone's two ends); through a thin line it goes right
  across (a headphone's band above each cup). Graphs (share, git, network) keep their joins.
- **What geometry can't know is a hint** in `SOLID_OVERRIDES` (`solid.ts`), one letter a part,
  `.` for the automatic job: which part is in front, a door from a flap, a page from a lens.
  A hint that changes nothing fails the tests, and `solid.test.ts` draws every icon in both looks
  (with `sharp`, a devDependency) and compares their shapes.
- **`plan.ts` decides what to draw, once, for all three.** `iconPlan(name, options)` returns
  nodes (masks first, then groups and paths, each part tagged with its role and index).
  `element.ts`, `dom.tsx` and `native.tsx` only turn nodes into elements.
- **Masks need an id unique on the page:** a counter in `<kb-icon>`; in React (`dom.tsx`)
  `useId()`, but only after hydration. On the server and in the hydrating render the id is a
  hash of what the icon draws. **Don't use `useId()` there:** it matches only when the trees
  above the icon match, and Expo Router's server tree doesn't, so every mask became a
  hydration mismatch. Two icons alike share the hashed id until then, which is harmless:
  their masks are alike. `hydrate.test.tsx` covers it.
- **On the web the animations are CSS**, `ICON_MOTION_CSS` in `motionCss.ts`, injected once
  (`<style id="kb-icon-motion">`). The svg carries `data-kb-animate` and `data-kb-trigger`, and
  the options as `--kb-icon-duration`, `--kb-icon-delay` and `--kb-icon-repeat`.
  `prefers-reduced-motion` stops every animation. The numbers are shared with the phone's
  renderer: change one in `motion.ts`, `moves.ts`, `fronts.ts` or `water.ts`, not in a renderer.
- **`draw`** gives each line `pathLength="1"` and a dash that starts further back the later its
  part comes (`drawFrom`), so all lines share one round and a loop has no seam. On a look with a
  fill (`drawsWater`) the outline is drawn first, then the color comes in (`waterPlan`): where it
  has reached the filled look shows, elsewhere the outline, so the lines turn into the exact icon.
- **`fill`** is the color alone, out to the other look (solid, or outline for a solid icon) and
  back, so it ends as the icon it was. With a `hover` or `group-hover` trigger it's a state instead
  (`data-kb-hold`): `--kb-level` has a transition, so the icon fills, stays full, and drains from wherever
  it had got to. `repeat` (`true`, or a number above 1) keeps the there and back.
- **The first frame of a looping animation is the icon at rest,** or it jumps when a hover starts it.
- **A bare svg that moves is its own hover target:** `watchHover()` goes by where it was when the
  pointer came, or a bounce would leave the pointer, stop, and start again.
- **Each icon fills in its own way, by what it is.** `fills.ts` has the table: a battery charges
  in steps, a star grows out as a star, a clock sweeps round, an arrow fills the way it points, and
  only what holds a liquid, floats or flows gets water. **A new icon needs a place in it**
  (`fills.test.ts` fails without). The kinds of front are in `fronts.ts`: `go` (an edge that
  crosses), `bloom` and `closeIn` (a shape that grows or shrinks), `fan` (an edge that turns),
  `open` (a slit; not one that closes, which leaves a hairline). Any of the first two can come in 2 to 5 `steps`.
- **Halfway through, half of the icon is full:** a front's pace is measured from the drawing
  (`halfway`), or a shape that grows would be done long before the end. Steps go evenly instead,
  to stop where the bars or lines are.
- **The edge of the color is a clip path that never changes, on a group that moves,** with the drawing
  inside moved back by as much. **Don't animate the clip path or what's in it:** Safari doesn't
  repaint that, and react-native-svg may not.
- **On the web both moves read the same numbers,** `--kb-level` (0 to 1) and `--kb-flow` (the
  waves), registered with `@property` and animated on the svg. Each group's `transform` is a
  `calc()` of them, made by `fronts.ts` from the same steps as the phone's matrix. Distances
  in it are `%` of the box, not `px`, which Safari zooms twice on a zoomed page. **Don't animate the two groups' transforms instead:**
  Chromium puts each on a layer of its own and rounds them apart, so at a display scale of 125%
  or 150% the whole icon shakes. At 100% it doesn't show.
- **`auto` may go past the 24 box** (a turned arrowhead), so the web's svg is
  `overflow:visible`, and a phone draws a larger Svg over the same spot (`ROOM`), as an Svg
  there always cuts at its edge. `own.test.ts` keeps every icon within 2.5 of the box.
- **`auto` is a motion for each icon.** `motions.ts` has one recipe an icon, made of the moves in
  `moves.ts` (`swing`, `slide`, `redraw`…), by the parts' places in the path. `ownFrames` (`own.ts`) turns it
  into frames of matrix, opacity and dash; the web writes them as keyframes, for the icons that
  play it only (`iconMotionCss`, `<style id="kb-own-<name>">`, about 4 KB each), and a phone
  gives them to `<Moving>`. **The web's keyframes are written as `rotate()`, `scale()` and so on,
  never as `matrix()`:** past half a turn Firefox goes from one matrix to the next the long way
  round, and the turn runs backwards. **They turn about a `transform-origin`,** not by distances
  of their own: on a zoomed page Safari zooms those twice and a gear drifts. In solid what a part cuts out of the mask carries its place too
  (role `cut`), so a moving part takes its hole along: a recipe that moves a body must move
  what's drawn on it.
- **`morph` is drawn frame by frame** (`morph.ts`), because CSS can't bend one path into another
  in Safari. Another look of the same icon: its `fill`. Another icon: each part is paired with its
  nearest match, both as points; the whole icon turns if that lies better (an arrow, plus to
  cross), a shape both have stays put, and parts with no match shrink away or grow in. The mask's
  cuts are shapes like the others. `morphDom.ts` draws the frames in a group of its own
  (`data-kb-morph`) over the hidden icon (`data-kb-now`), so React's elements aren't touched; a
  phone sets them as state. A change under way goes on from the shapes on screen.
- **`hover`** is `variant` changed by `watchHover()` (`hover.ts`), always with a morph, in
  `HOVER_DURATION` (250 ms) unless `duration` or `morph` says otherwise. It listens to the nearest
  button, link or group around the icon, else the icon. A finger's press counts, because
  `pointerenter` and `pointerleave` also come when it lands and lifts. In a phone app an icon can't
  know its Pressable is pressed, so `native.tsx` ignores it: set `variant` from `pressed`.
- **`in-view`** uses an IntersectionObserver, plays once and then sets `data-kb-seen`. Until
  then a `draw` icon's lines and color are hidden, so it doesn't show drawn first.
- **A changing part never takes the pointer** (`pointer-events: none` on `<kb-icon>`'s svg with
  `hover`, on `[data-kb-now]` in React, and on the morph layer). A browser whose pointed-at element
  is taken away doesn't say when the pointer or finger leaves, and the icon stays changed.
- **`trigger="hover"`** plays while the nearest button, link or group around the icon is hovered,
  pressed or focused: `watchHover()`, as for `hover`, puts `data-kb-over` on the svg. An svg from `iconSvg()` has no
  script, so there it's the icon's own `:hover`.
- **`group-hover`** plays while an ancestor that is a group is hovered or holds the keyboard's focus
  (`:focus-visible`: a click's focus stays on the button, and would keep it playing). A
  group is the `group` class, or the word `group` in `data-kb`: on Expo Web a className
  reaches the page as `data-kb`, not `class`. Without that second selector, every
  `group-hover` icon on Expo Web plays all the time.
- **On a phone, moves of the whole icon are `Animated`:** one 0 → 1 value drives them, on
  a wrapping `Animated.View` with the native driver, but not under react-native-web (the
  docs' phone preview): it has none, and its fallback plays a loop only once
  (`usesNativeDriver`). `ping` and `sparkle` are views over the icon.
- **Each icon has its own middle and its own star spots** (`whole.ts`, worked out from the drawing,
  once an icon animates). `spin`, `pop`, `beat`, `wiggle` and `ping` turn and grow about the middle
  of what's drawn, where that isn't the box's (`play`, `broom`, 46 icons): `--kb-middle` on the web,
  `transformOrigin` on a phone. `watch` and `spinner` keep the box's: their round body is there.
  `sparkle`'s three stars each come as close as they can without touching a line.
- **An own motion never redraws a part that solid fills:** its dash would leave a jagged edge
  (`whole.test.ts` checks).
- **On a phone, `auto`, `draw` and `fill` move the drawing's own parts** on a clock in
  `nativeParts.tsx`: one frame loop for all icons sets React state, so what moves in a frame is
  drawn in one commit, and only the parts that move render. Dashes are as long as `ICON_LENGTHS`
  says. **Don't use `Animated` on react-native-svg's shapes:** on Android it crashes on an
  animated `transform` ("String cannot be cast to ReadableArray"), and it commits each part of
  each icon apart, several times slower. Transforms are six numbers, as a string would be parsed
  on every frame.
- **On a phone,** `hover` and `group-hover` don't play, and
  the system's reduce-motion setting is read with `AccessibilityInfo`.
- **For server rendering without a jump,** a page can put `ICON_MOTION_CSS` in its own
  `<style id="kb-icon-motion">` (with that id no second copy is added). React also injects
  it with `useInsertionEffect`, and `<kb-icon>` each time it draws an animation, so a copy
  that a page takes away comes back. For `auto`, add `iconMotionCss(name)` in a
  `<style id="kb-own-<name>">`.

## Brand logos

383 logos (Kbach, Facebook, Instagram, X, TikTok, YouTube, WhatsApp, GitHub, Google, Apple, Spotify…)
in seventeen groups. The one-color logos (`mono`, `badge`, and `brand` for most) are from
[Simple Icons](https://simpleicons.org); 120 brands' `brand` look is their full-color logo,
from [gilbarbara/logos](https://github.com/gilbarbara/logos) (`@iconify-json/logos`), or drawn
in `brandDrawn.ts` (Instagram, Snapchat, YouTube Music, Apple Music, Hugging Face). Cambodia's banks and payment
services are in neither set: `brandCambodia.ts` has them, traced. Both sets are CC0
devDependencies. The logos aren't icons of this set, so they have their own files and
subpaths, and an app that imports only `Icon` doesn't carry them.

| Where | Use |
| :-- | :-- |
| React | `import { BrandIcon } from 'kbach-icons/brands/react'`, then `<BrandIcon name="github" className="size-6" />` |
| React Native (Expo) | `import { BrandIcon } from 'kbach-icons/brands/react-native'`, the same JSX |
| Plain HTML | The icons' script, `<script src="https://cdn.jsdelivr.net/npm/kbach-icons@beta"></script>`, then `<kb-brand name="github"></kb-brand>` |
| Data only | `import { brandPlan, brandSvg, brandNames, brandGroups, BRAND_ICONS } from 'kbach-icons/brands'` |

- **Three looks,** `variant` (`brandPlan()` in `brands.ts`): `mono` (the default, the text's
  color), `brand` (the full-color logo, `art`, where the brand has one, `hasBrandArt()`: its
  colors, the shapes inside it, its gradients; otherwise the brand's one color, and a black or
  gray logo, `isMonochrome()`, keeps the text's color so it shows on dark), `badge` (a rounded
  square of the brand's color, or Instagram's gradient, the one-color logo white, or black
  when the color is light). No animations: a logo is drawn as its owner draws it.
- **A full-color logo is SVG markup** in `brands.generated.ts`, fitted to the 24 box in a
  `<g>`. `parseSvg()` turns it into nodes once. Its gradients have ids, `kb-<name>-<n>`: the
  same logo twice on a page shares them, and a gradient inside a hidden svg paints nothing,
  in the others too. `id` (`<BrandIcon>`, `brandPlan`, `brandSvg`) gives a drawing ids of its
  own; `<kb-brand>` gives each element its own. On a phone, react-native-svg draws each
  element by its name (`linearGradient` → `LinearGradient`); one it lacks (filters, in an
  older version) is left out. It reads a gradient offset of `.5` as 0, so `brandsNative.tsx`
  writes `0.5`.
- **Hidden from screen readers** unless titled: `title` on `<BrandIcon>`, `label` on
  `<kb-brand>`. `brandTitle(name)` gives the brand's own spelling ("YouTube").
- **`<BrandIcon>` has no hooks,** so it renders on the server as it is (no `"use client"`).
- **The list is `src/brandList.ts`:** Kbach's name → Simple Icons' slug, by group, and
  `BRAND_ART`: which brands take a full-color logo from gilbarbara/logos, by its name there,
  with the colors to change where that set has an older one (Facebook, Twitch, Mastodon), the
  parts to keep (Mastercard without its name) and `ink` (TikTok and Medium's black follows the
  text). Only logos the brand uses now: that set's Patreon, WordPress, Visa and Redis are older, so
  those stay one color. `npm run brands` writes `src/brands.generated.ts` (title, color, path,
  full-color logo of each) and `BRANDS.md` (the trademark notice, credits and a row per logo
  with its guidelines). `brands.test.tsx` fails when either is out of date, and checks each
  full-color logo: its references are its own ids, its tags are ones react-native-svg has.
- **A brand Simple Icons lacks** (Grok, Cohere, Runway, Stability AI) is an `OwnBrand` in the
  list: its logo in gilbarbara/logos, title, color and guidelines. `fitPath()` puts its shapes on
  the 24 box, unchanged. First check why Simple Icons lacks it: an owner's refusal rules it out.
  Kbach's own logo is in neither set: its entry has the `path` itself, traced from the picture.
- **Cambodia's banks and payment services** (ABA, ACLEDA, Wing, Bakong, KHQR…) are in
  `src/brandCambodia.ts`, traced from each owner's app icon or site, in flat colors: `path` for
  one color, `art` for full color (`$path` where the two share a shape). Holes go the other way
  round from the shape they are in, since a logo is filled without a fill rule. The owners gave
  no license, and `BRANDS.md` says so. Trace from the owner's own picture only, and compare the
  result with it. Left out: a logo that can only be had as a few pixels (Oriental Bank), one
  that is only its name in plain type (Phillip Bank, APD Bank), and a bank that closed (Prince Bank).
- **`BRAND_HEX`** replaces a color. Sony and Unity are white in Simple Icons, and a white badge is
  lost on a light page, so they're black.
- **`brand` keeps a navy logo navy,** so it's hard to see on a dark page. The Kbach icons page puts
  those on a light tile; an app can use `mono` or `badge` there.
- **Each logo is a trademark.** `BRANDS.md` says so and ships in the package. A logo whose
  license isn't CC0 needs its credit line there (Android's is CC BY 3.0); the generator
  writes it from Simple Icons' data.
- **Don't add the brands that asked Simple Icons to take their logos down** (LinkedIn,
  Microsoft, Amazon, Slack, Windows, Canva, Adobe, OpenAI, Xbox, Nintendo Switch…): they
  aren't in Simple Icons, and drawing them by hand ignores the owner's request. The test
  checks the names.

## Files

| File | Does |
| :-- | :-- |
| `src/paths.ts` | The set: `ICON_PATHS`, name → one `d` string, and `iconGroups`. **The only place an icon is drawn** |
| `src/solid.ts` | `SOLID_OVERRIDES`: the hints for solid, where geometry can't tell a part's job. Only `npm run meta` and the tests read it |
| `src/kindOverrides.ts` | The kinds `classify()` gets wrong, one string per icon. Build and test only |
| `src/solidPaths.ts` | `SOLID_PATHS`: the parts drawn another way in solid. `SOLID_DETAILS`: the small cut in a plain body. `SOLID_SEAMS`: the fine cut in a flat body or between two parts. Ships |
| `src/geometry.ts` | Parses, samples and measures paths; `classify()` guesses each part's kind and `solidJobs()` its job. Only `parsePath` and `sample` ship. **No imports:** `npm run meta` runs it in Node as it is |
| `scripts/htmlData.mjs`, `scripts/html-data.mjs` | The last step of a build: `dist/html-data.json`, what an HTML editor suggests for `<kb-icon>` and `<kb-brand>` (VS Code's custom data). The VS Code extension and the docs' playground take it from there. A new attribute on an element must be added there: `src/htmlData.test.ts` compares them |
| `scripts/meta.mts` | `npm run meta`: writes `src/meta.generated.ts` from the three above |
| `src/meta.generated.ts` | `ICON_KINDS`, `ICON_SOLID` (each part's job in solid) and `ICON_LENGTHS`. Generated: don't edit it |
| `src/plan.ts` | `iconPlan()`: the nodes for one icon in one look |
| `src/whole.ts` | Where an animation of the whole icon takes place: the middle it turns about (`middleOf`), and sparkle's stars (`starsOf`) |
| `src/drawing.ts` | What every plan is made of: the node types, an icon's parts, the pens and `ICON_STROKE` |
| `src/solidPlan.ts` | The solid look: its parts, and the mask with what's cut out |
| `src/water.ts` | `waterPlan()`: two looks with the edge of the color between them |
| `src/fills.ts` | `ICON_FILLS`: how each icon fills. **One place an icon** |
| `src/fronts.ts` | The kinds of edge fills are made of: their shapes, and where each is at any moment, as a matrix and as CSS |
| `src/svg.ts`, `src/svgText.ts` | `iconSvg()`: one icon as a whole `.svg` file's text (xmlns, size, `color`, masks named `kb-<name>-<look>-…`). Still, unless `animate` marks it as `<Icon>` would (same classes and data attributes, through `roleAttrs`); the page then needs the CSS (`ICON_MOTION_CSS`, `iconMotionCss`). `svgText.ts` turns nodes into markup and has no imports, so `brandSvg()` uses it without the icons |
| `src/motion.ts` | The animation and trigger names, their defaults and shared timings |
| `src/motionCss.ts` | The web's side of it: `ICON_MOTION_CSS`, `iconMotionCss()`, and the attributes and variables they read |
| `src/motions.ts` | `ICON_MOTIONS`: how each icon moves with `animate="auto"`. **One recipe an icon** |
| `src/moves.ts` | The moves recipes are made of |
| `src/own.ts` | `ownFrames()`: a recipe as frames |
| `src/morph.ts` | `Morph`: the frames from one icon or look to another |
| `src/morphShapes.ts`, `src/morphMatch.ts`, `src/morphBend.ts`, `src/morphNodes.ts` | Its steps: an icon's shapes as points; which shape becomes which; the shapes part of the way; and those as nodes |
| `src/hover.ts` | `watchHover()`: when the button, link or group around an icon is hovered, pressed or focused |
| `src/morphDom.ts` | The clock that plays a morph on a web page |
| `src/dom.tsx` | `DomIcon`: an `<svg>` from the plan, with the motion attributes. Used by React and Expo Web |
| `src/react.tsx` | `<Icon>` for React DOM. A client component (hooks, `"use client"` banner) |
| `src/native.tsx` | `<Icon>` for Android and iOS, with react-native-svg |
| `src/nativeBoxMotion.tsx` | On a phone, the animations that move the whole icon (`Animated`), `ping` and `sparkle` |
| `src/nativePartMotion.ts` | On a phone, how each part moves in `auto`, `draw` and `fill` |
| `src/useMorph.ts` | `morph` on a phone |
| `src/nativeParts.tsx` | The clock and `<Moving>`: how a phone moves an icon's parts, without `Animated` |
| `src/native.web.tsx` | `<Icon>` for Expo Web: `DomIcon` carrying Kbach's `dataSet`, so its classes are real CSS. No react-native-svg |
| `src/nativeTypes.ts` | The props both React Native versions take |
| `src/htmlElement.ts` | What `<kb-icon>` and `<kb-brand>` share: their CSS, `size` and `color`, and `<kb-icon />` |
| `src/element.ts` | `defineIconElement()`: the `<kb-icon>` custom element |
| `src/cdn.ts` | The CDN script, `dist/kb-icons.js`: registers `<kb-icon>`, sets `window.KbachIcons` |
| `src/brandList.ts` | The brand logos: Kbach name → Simple Icons slug, by group; `BRAND_ART`, the full-color ones. Build and test only |
| `src/brandCambodia.ts` | The logos of Cambodia's banks and payment services, traced. Build and test only |
| `src/brandDrawn.ts` | Full-color logos drawn here, on Simple Icons' shape, for brands gilbarbara/logos lacks. Build and test only |
| `src/brandSource.ts`, `scripts/brands.mts` | `npm run brands`: writes `src/brands.generated.ts` and `BRANDS.md` from the list, fitting each full-color logo to the box and renaming its ids |
| `src/brands.generated.ts` | `BRAND_ICONS` and `brandGroups`. Generated: don't edit it |
| `src/brands.ts` | `brandPlan()`: the nodes for one logo in one look, `parseSvg()`, `BRAND_VARIANTS`, `brandTitle()`, `hasBrandArt()` |
| `src/brandsReact.tsx` | `<BrandIcon>` for React DOM |
| `src/brandsNative.tsx`, `src/brandsNative.web.tsx` | `<BrandIcon>` for phones (react-native-svg) and for Expo Web (a plain `<svg>` with `data-kb`) |
| `src/brandElementBase.ts` | `<kb-brand>` without the logos: `kb-icons.js` has it, so it imports only types from `brands.ts` |
| `src/brandsElement.ts`, `src/brandsCdn.ts` | `defineBrandElement()`, which gives `<kb-brand>` its logos, and `dist/kb-brands.js` (sets `window.KbachBrands`) |
| `src/loadBrands.ts` | How `kb-icons.js` loads `kb-brands.js`: from beside its own address, once, at the page's first `<kb-brand>` |
| `src/react-native-svg.d.ts` | The little of react-native-svg's types `native.tsx` needs (it's an optional peer, not installed here) |

## How each one gets its classes

- **React:** `className` goes on the `<svg>`. Its `width="1em"` and
  `stroke="currentColor"` are attributes, so any CSS class beats them.
- **React Native:** Kbach's runtime turns `className` into `style` at the call
  site. `native.tsx` takes `width`, `height` and `color` out of it for the svg and
  styles its box with the rest. `size` and `color` props win over the style.
- **Expo Web:** Kbach's web runtime passes `dataSet.kb`; `native.web.tsx` puts it
  on the `<svg>` as `data-kb`, which the `[data-kb~="…"]` rules match.
- **`<kb-icon>`:** its own CSS is in `@layer kbach-icons`, put first in the head, so it's the
  weakest style on the page. Tailwind's classes are in layers too: outside one, this CSS would beat
  them whatever its specificity. So
  every class wins. Fill, stroke color and stroke width are set there, on
  `<kb-icon>`, and the svg inherits them, so `stroke-red-6` on `<kb-icon>` reaches
  the svg. **Don't put them back on the svg as attributes:** an attribute beats an
  inherited value, and that class would stop working.
- **The svg inside has a rule of its own outside the layer** (`kb-icon>svg`), so a page's
  `svg { fill: currentColor; height: auto }` doesn't change the drawing.
- **`<kb-icon />`:** HTML ignores the slash, so what follows lands inside the element. `freeContent()`
  moves it back out behind the icon once the page is read. Until then a redraw must take away only its own
  svg (`putSvg`): `replaceChildren()` would delete part of the page. The docs still write the closing tag.
- **Mask paths have no stroke width of their own on the web,** so they inherit the icon's. React Native has no inheritance there, so its plan asks for
  explicit widths (`explicitStroke`).

## Package layout

| Subpath | Build | Why |
| :-- | :-- | :-- |
| `.`, `./element` | ESM and CommonJS | As `kbach-react` ships |
| `./react` | ESM and CommonJS, its own build with a `"use client";` banner | Only the React file is a client module; the set and the element stay plain |
| `./react-native` | CommonJS only, with `react-native`, `browser` and `node` conditions | As `kbach-react-native`: Metro gets one format. `node` is Expo's server rendering, which must get the web build |
| CDN (`unpkg`, `jsdelivr`, `./kb-icons.js`) | One classic script, not minified | So it can be read; jsDelivr minifies it |
| `./brands`, `./brands/element`, `./brands/react` | ESM and CommonJS | Their own files, so the logos (about 840 KB, 330 KB compressed, most of it the full-color ones; Safari's alone is 35 KB) stay out of the icons' bundles. `packageExports.test.ts` checks it |
| `./brands/react-native` | CommonJS, the same conditions as `./react-native` | |
| `./kb-brands.js` | One classic script | The logos for `<kb-brand>`. **A page needs only the one tag, `kb-icons.js`'s:** it loads this file when it has a `<kb-brand>`, so a page with icons alone gets 80 KB compressed, not 405. A page with logos alone can load only this one |

`react`, `react-native` and `react-native-svg` are all **optional** peers: the
HTML script needs none of them, React needs only `react`, and only phone builds
need react-native-svg (`npx expo install react-native-svg`). `react-native` (0.81 or
newer) and `react-native-svg` (13 or newer) are in `peerDependenciesMeta` only, for the reason in
`kbach-react-native`'s AGENTS.md.

## Adding an icon

1. Add one entry to `ICON_PATHS` in `src/paths.ts`: kebab-case name, one `d`
   string, everything between 2 and 22 on both axes, strokes only, by
   the rules in [How an icon looks](#how-an-icon-looks). **Every part starts with an absolute `M`**: the parts are
   found by splitting on it. Draw it new; don't copy another set's paths.
2. Add the name to one group in `iconGroups`, where it sits in the list.
3. `npm run meta`, then look at it solid and duotone, at 20px too. If a part is tinted wrong,
   put its whole kinds string in `src/kindOverrides.ts`. If a part comes out wrong in solid, give
   it another job in `src/solid.ts`. Then `npm run meta` again.
4. Give it a recipe in `src/motions.ts`: what does the thing do when it's used? One idea, small
   moves (1 to 3 units, 5 to 20 degrees), and a rest at the end of the round. It must end where
   it began: a full `turn` only for a shape that looks the same after it.
5. `npm test`: it checks the name, the box, the groups, the overrides, that `meta.generated.ts`
   is up to date, and that the recipe is its own, moves the icon in every look, stays near its box, never jumps and ends in place.
6. `npm run build`. The docs show every icon by itself from `iconGroups`.

## Problems

| You see | Why, and what to do |
| :-- | :-- |
| Nothing on the phone, and Metro can't find react-native-svg | Install it: `npx expo install react-native-svg` |
| A black icon on a dark phone screen | React Native has no inherited color. Give it a `text-*` class (with `dark:`) or `color` |
| `<kb-icon>` is empty | The name is wrong, or the script isn't on the page. `KbachIcons.names` lists the names |
| `<kb-icon>` ignores `size-5` | Nothing on the page makes that class: load `kbach-browser` or Tailwind, or write the class in your own CSS |
| An icon sits a little low next to text in React | It's an inline `<svg>`. Put it in a flex row, or add `inline-block align-middle` |
| A solid icon is a plain blob, or a part comes out wrong | Its job is wrong: give that part another letter in `SOLID_OVERRIDES` (`solid.ts`), or draw it again in `SOLID_PATHS` (`solidPaths.ts`), then `npm run meta`. A right but flat one wants a line in `SOLID_DETAILS`, parts that run together one in `SOLID_SEAMS` |
| `paths.test.ts` says meta.generated.ts is out of date | Run `npm run meta` |
| `brands.test.tsx` says brands.generated.ts or BRANDS.md is out of date | Run `npm run brands` (after changing `brandList.ts` or `brandDrawn.ts`, or updating simple-icons or @iconify-json/logos) |
| A full-color logo shows without its gradient | The same logo is drawn earlier on the page inside something hidden, sharing its ids: give one an `id` |
| A brand logo vanishes on a dark screen | It's black (X, GitHub, Apple…) in `mono` with a black text color. Give it a light `text-*` with `dark:`; `brand` already draws those in the text's color |
| `<kb-brand>` is empty | The name is wrong (`KbachBrands.names`, there once the logos are), or `kb-icons.js` is copied to a server without `kb-brands.js` beside it, or bundled, so it has no address of its own: the console says so |
| An animation doesn't play | Reduced motion is on; or the trigger is `hover`/`group-hover` (never on a phone, and `group-hover` needs an ancestor with the `group` class); or it's `draw`/`fill`/`pop`, which play once: give it a new `key` to play again |
| `morph` does nothing | Reduced motion is on; or the icon is a new element each time (a changed `key`, or `dark ? <Icon … /> : <Icon … />` in different places): change `name` on the same `<Icon>` |
| In `auto`, a hole stays behind when its body moves | The recipe moves the body's part but not the one drawn on it: add that part's place to the move |

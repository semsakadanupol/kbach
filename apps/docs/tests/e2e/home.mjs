// The home page (/): what's on it, that it fits every width, and where its links go.
import { chromium } from 'playwright';
let failures = 0;
const check = (ok, msg) => {
  console.log((ok ? 'OK   ' : 'FAIL ') + msg);
  if (!ok) failures++;
};
const BASE = 'http://localhost:5176';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.goto(BASE + '/', { waitUntil: 'networkidle' });
await p.waitForTimeout(600);

check((await p.title()).startsWith('Kbach'), 'the home page has its own title (' + (await p.title()) + ')');
const h1 = await p.$eval('h1', (e) => e.textContent);
check(h1.includes('Write a class once'), 'the hero headline: ' + h1);
check((await p.$('aside nav[aria-label="Documentation"]')) === null, 'no docs sidebar on the home page');
const sections = await p.$$eval('main h2', (hs) => hs.map((h) => h.textContent));
check(sections.join(' / ') === 'Styling you can read, wherever your code runs / Explore the documentation / Try Kbach in your browser', 'it has its sections: ' + sections.join(' / '));

// every class on the page has CSS (a class the engine doesn't know would be bare)
const missing = await p.evaluate(() => {
  const text = [...document.styleSheets].map((s) => {
    try {
      return [...s.cssRules].map((r) => r.cssText).join('\n');
    } catch {
      return '';
    }
  }).join('\n');
  const tokens = new Set([...document.querySelectorAll('main [class]')].flatMap((e) => String(e.className.baseVal ?? e.className).split(/\s+/).filter(Boolean)));
  return [...tokens].filter((t) => !text.includes('.' + CSS.escape(t)));
});
check(missing.length === 0, 'every class on it has CSS' + (missing.length ? ': missing ' + missing.join(' ') : ''));

// the install box: tabs switch the command, Copy copies it
await p.click('[aria-label="Install for"] [role="tab"]:has-text("React Native")');
const cmd = await p.$eval('[aria-label="Install for"] + div code', (c) => c.textContent);
check(cmd === 'npm install @kbach/react-native', 'the React Native tab shows its command (' + cmd + ')');
await p.click('[aria-label="Install for"] + div button[aria-label="Copy code"]');
await p.waitForTimeout(200);
check((await p.evaluate(() => navigator.clipboard.readText())) === cmd, 'Copy copies it');

// the hero's code card: the highlighted lines carry the same classes in all three tabs, and no line runs past the card
{
  const card = p.locator('main section').first().locator('[role="tablist"]:not([aria-label]) >> xpath=..');
  const tabs = await card.locator('[role="tab"]').allTextContents();
  check(tabs.map((t) => t.trim()).join(',') === 'React,React Native,HTML', 'the code card has the React, React Native and HTML tabs (' + tabs.join(',') + ')');
  const seen = [];
  for (const name of ['React', 'React Native', 'HTML']) {
    await card.locator('[role="tab"]', { hasText: new RegExp('^\\s*' + name + '\\s*$') }).click();
    await p.waitForTimeout(100);
    seen.push(await card.evaluate((c) => ({
      classes: [...c.querySelectorAll('pre code > span.border-gold')].map((l) => (l.textContent.match(/class(?:Name)?="([^"]+)"/) ?? [])[1]),
      sideways: c.querySelector('pre').scrollWidth - c.querySelector('pre').clientWidth,
    })));
  }
  const same = seen.every((t) => t.classes.length === 3 && t.classes.every(Boolean) && JSON.stringify(t.classes) === JSON.stringify(seen[0].classes));
  check(same, 'the highlighted lines have the same three class lists in every tab ' + JSON.stringify(seen.map((t) => t.classes)));
  check(seen.every((t) => t.sideways <= 0), '1440px: every tab fits the card, no sideways scroll ' + JSON.stringify(seen.map((t) => t.sideways)));
  await card.locator('[role="tab"]').first().click();
}

// every internal link lands on a real page
const links = [...new Set(await p.$$eval('main a[href^="/"]', (as) => as.map((a) => a.getAttribute('href'))))];
const bad = [];
for (const href of links) {
  const t = await ctx.newPage();
  await t.goto(BASE + href, { waitUntil: 'networkidle' });
  const notFound = await t.$('text=Page not found');
  if (notFound) bad.push(href);
  await t.close();
}
check(bad.length === 0 && links.length > 20, links.length + ' internal links, all real pages' + (bad.length ? ': broken ' + bad.join(' ') : ''));

// Get started goes to the introduction, which is a docs page with the sidebar
await p.click('a:has-text("Get started")');
await p.waitForTimeout(500);
check(new URL(p.url()).pathname === '/introduction' && (await p.$('aside nav[aria-label="Documentation"]')) !== null, 'Get started opens /introduction, with the sidebar');
const crumb = await p.$eval('main article > div:first-child', (e) => e.textContent);
check(crumb.includes('Getting started') && crumb.includes('Introduction'), 'a doc page names its section and page above the title: ' + crumb);

// fits every width, in both themes
for (const [w, scheme] of [[320, 'light'], [390, 'dark'], [768, 'light'], [1024, 'dark'], [1440, 'light'], [1920, 'dark']]) {
  const t = await b.newPage({ viewport: { width: w, height: 900 }, colorScheme: scheme });
  await t.goto(BASE + '/', { waitUntil: 'networkidle' });
  await t.waitForTimeout(300);
  const m = await t.evaluate(() => ({
    over: document.documentElement.scrollWidth - innerWidth,
    h1: Math.round(document.querySelector('h1').getBoundingClientRect().right),
    vw: innerWidth,
  }));
  check(m.over <= 0 && m.h1 <= m.vw, w + 'px ' + scheme + ': no sideways scroll ' + JSON.stringify(m));
  if (w === 390 || w === 1440) await t.screenshot({ path: 'shots/home-' + w + '-' + scheme + '.png', fullPage: true });
  await t.close();
}

// dark mode details (each was a reported bug)
{
  const t = await b.newPage({ viewport: { width: 1920, height: 1000 }, colorScheme: 'dark' });
  await t.goto(BASE + '/', { waitUntil: 'networkidle' });
  await t.waitForTimeout(400);
  const d = await t.evaluate(() => {
    const grad = getComputedStyle(document.querySelector('h1 span')).backgroundImage;
    // the top light spans the window, not the 90rem column
    const backdrop = document.querySelector('main').previousElementSibling.getBoundingClientRect();
    return { grad, backdropWidth: Math.round(backdrop.width), vw: innerWidth };
  });
  check(!d.grad.includes('141, 105, 56'), 'the headline gradient has no dark bronze in dark mode');
  check(d.backdropWidth === d.vw, 'the hero light spans the whole 1920px window (' + d.backdropWidth + ')');
  await t.close();
}
// a preview's Code tab wraps long class lists, and is as tall as its code
{
  const t = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await t.goto(BASE + '/variants', { waitUntil: 'networkidle' });
  await t.waitForTimeout(500);
  const box = await t.evaluateHandle(() => [...document.querySelectorAll('[data-preview-canvas]')].find((c) => c.textContent.includes('Odd rows')).parentElement);
  await (await box.$('button[role="tab"]:has-text("Code")')).click();
  await t.waitForTimeout(200);
  const c = await box.evaluate((el) => {
    const pre = el.querySelector('pre');
    const panel = pre.parentElement;
    return { sideways: pre.scrollWidth - pre.clientWidth, gap: Math.round(panel.getBoundingClientRect().bottom - pre.getBoundingClientRect().bottom) };
  });
  check(c.sideways <= 0 && c.gap <= 1, 'the Code tab wraps (no sideways scroll) and has no empty space under the code ' + JSON.stringify(c));
  // like the playground editor: a line breaks only at a space, never inside a class (dark:divide-gray-|9)
  const split = await box.evaluate((el) => [...el.querySelectorAll('pre .whitespace-nowrap')].filter((s) => s.getClientRects().length > 1).map((s) => s.textContent));
  check(split.length === 0, 'no class in the Code tab is split across rows' + (split.length ? ': ' + split.join(' ') : ''));
  await t.close();
}
// the hero has no demo: trying classes is the playground's job
{
  const t = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await t.goto(BASE + '/', { waitUntil: 'networkidle' });
  const hero = await t.evaluate(() => {
    const section = document.querySelector('main section');
    return { demo: !!section.querySelector('[data-demo], [aria-label="Accent"]'), playground: !!section.querySelector('a[href="/playground"]') };
  });
  check(!hero.demo && hero.playground, 'the hero has no demo panel, and links to the playground ' + JSON.stringify(hero));
  await t.close();
}

// the hero's and the closing card's two buttons are the same size
for (const [w, scheme] of [[1440, 'light'], [390, 'dark']]) {
  const t = await b.newPage({ viewport: { width: w, height: 900 }, colorScheme: scheme });
  await t.goto(BASE + '/', { waitUntil: 'networkidle' });
  const r = await t.evaluate(() => ({
    pairs: [...document.querySelectorAll('main .grid.max-w-md')].map((g) => [...g.children].map((a) => Math.round(a.getBoundingClientRect().width) + 'x' + Math.round(a.getBoundingClientRect().height))),
  }));
  check(r.pairs.length === 2 && r.pairs.every((p) => p.length === 2 && p[0] === p[1]), w + 'px ' + scheme + ': both button pairs are the same size ' + JSON.stringify(r.pairs));
  await t.close();
}

// docs code blocks follow the theme: paper with deep colors in light, slate in dark
for (const scheme of ['light', 'dark']) {
  const t = await b.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: scheme });
  await t.goto(BASE + '/dark-mode', { waitUntil: 'networkidle' });
  const c = await t.evaluate(() => {
    const g = document.querySelector('main .group\\/code');
    const lum = (rgb) => {
      const [r, g2, b2] = rgb.match(/\d+/g).map(Number);
      return (0.299 * r + 0.587 * g2 + 0.114 * b2) / 255;
    };
    const bg = getComputedStyle(g).backgroundColor;
    const tokens = [...g.querySelectorAll('pre span[class*="text-"]')].map((s) => getComputedStyle(s).color);
    // the darkest-on-light (or lightest-on-dark) contrast between a token and the background
    const worst = Math.min(...tokens.map((tc) => Math.abs(lum(tc) - lum(bg))));
    return { bg, light: lum(bg) > 0.5, worst: Math.round(worst * 100) / 100 };
  });
  check(c.light === (scheme === 'light') && c.worst >= 0.3, scheme + ': code blocks have a ' + scheme + ' background and every token stands out from it ' + JSON.stringify(c));
  await t.close();
}
// the docs' title light fades out inside the column on a phone (no hard edges)
{
  const t = await b.newPage({ viewport: { width: 460, height: 400 }, colorScheme: 'dark' });
  await t.goto(BASE + '/layout', { waitUntil: 'networkidle' });
  const glow = await t.evaluate(() => getComputedStyle(document.querySelector('main#content > div[aria-hidden]')).backgroundImage);
  check(/radial-gradient\(50% 80% at 50% 0%/.test(glow), 'the title light is sized by the column, so it fades out before the edges (' + glow.slice(0, 60) + ')');
  await t.close();
}

// the icon tiles and the logo follow the theme: cream and the light logo in light mode, slate and the dark one in dark mode
for (const scheme of ['light', 'dark']) {
  const t = await b.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: scheme });
  const tiles = [];
  for (const path of ['/', '/introduction', '/installation']) {
    await t.goto(BASE + path, { waitUntil: 'networkidle' });
    tiles.push(...(await t.evaluate(() => [...document.querySelectorAll('[class*="dark:bg-logo"]')].filter((e) => e.offsetParent && !e.matches('section')).map((e) => getComputedStyle(e).backgroundColor))));
  }
  const want = scheme === 'light' ? 'rgb(245, 234, 210)' : 'rgb(46, 57, 63)';
  check(tiles.length >= 10 && tiles.every((c) => c === want), scheme + ': all ' + tiles.length + ' icon tiles are ' + (scheme === 'light' ? 'cream' : 'slate') + ' ' + JSON.stringify([...new Set(tiles)]));
  const logos = await t.evaluate(() => [...document.querySelectorAll('img[src*="kbach-logo"]')].filter((i) => getComputedStyle(i).display !== 'none').map((i) => new URL(i.currentSrc || i.src).pathname));
  check(logos.length > 0 && logos.every((src) => src.includes('-light-') === (scheme === 'light')), scheme + ': only the ' + scheme + ' logo shows (' + [...new Set(logos)].join(', ') + ')');
  await t.close();
}

// motion and layout: the code card beside the headline on a desktop, under it on a phone; cards that rise in; a bar on page change
{
  const place = async (t) =>
    t.evaluate(() => {
      const h1 = document.querySelector('h1').getBoundingClientRect();
      const code = document.querySelector('main section pre').closest('div.group\\/code, div[class*="rounded"]').getBoundingClientRect();
      return { beside: code.left >= h1.right - 1 && code.top < h1.bottom, below: code.top >= h1.bottom, inView: code.left >= 0 && code.right <= innerWidth };
    });
  const phone = await b.newPage({ viewport: { width: 390, height: 800 } });
  await phone.goto(BASE + '/', { waitUntil: 'networkidle' });
  const onPhone = await place(phone);
  check(onPhone.below && onPhone.inView, '390px: the code card sits under the headline, inside the window ' + JSON.stringify(onPhone));
  await phone.close();
  const t = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await t.goto(BASE + '/', { waitUntil: 'networkidle' });
  await t.waitForTimeout(900);
  const onDesktop = await place(t);
  check(onDesktop.beside && onDesktop.inView, '1440px: the code card sits beside the headline ' + JSON.stringify(onDesktop));
  // below the fold: hidden until scrolled to, then shown
  const before = await t.evaluate(() => {
    const r = [...document.querySelectorAll('[data-reveal]')].find((e) => e.getBoundingClientRect().top > innerHeight + 200);
    return r ? { shown: r.hasAttribute('data-in'), opacity: getComputedStyle(r).opacity } : null;
  });
  check(before && !before.shown && before.opacity === '0', 'content below the fold waits to be scrolled to ' + JSON.stringify(before));
  await t.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await t.waitForTimeout(1200);
  const hidden = await t.evaluate(() => [...document.querySelectorAll('[data-reveal]')].filter((e) => e.getBoundingClientRect().bottom < innerHeight && getComputedStyle(e).opacity !== '1').length);
  check(hidden === 0, 'after scrolling, everything that was passed is shown (' + hidden + ' still hidden)');
  // the page-change bar: none on the first load, one on a page change
  check((await t.$('.animate-\\[kbd-progress_700ms_cubic-bezier\\(0\\.22\\,1\\,0\\.36\\,1\\)_forwards\\]')) === null, 'no page-change bar on the first load');
  await t.evaluate(() => window.scrollTo(0, 0));
  await t.click('header a:has-text("Utilities")');
  await t.waitForTimeout(100);
  check((await t.$('div[class*="kbd-progress"]')) !== null, 'a page change runs the gold bar across the top');
  await t.close();
}
// less motion: nothing animates, nothing waits to be scrolled to
{
  const ctxR = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const t = await ctxR.newPage();
  await t.goto(BASE + '/', { waitUntil: 'networkidle' });
  const r = await t.evaluate(() => ({
    hidden: [...document.querySelectorAll('[data-reveal]')].filter((e) => getComputedStyle(e).opacity !== '1').length,
    animating: [...document.querySelectorAll('[class*="animate-[kbd-"]')].filter((e) => getComputedStyle(e).animationName !== 'none').length,
    h1: getComputedStyle(document.querySelector('h1')).opacity,
  }));
  check(r.hidden === 0 && r.animating === 0 && r.h1 === '1', 'with reduced motion everything shows at once, nothing animates ' + JSON.stringify(r));
  await ctxR.close();
}

// the sidebar: hovering a link nudges its text, not its border (the border is part of the line)
{
  const t = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await t.goto(BASE + '/variants', { waitUntil: 'networkidle' });
  const link = 'aside nav[aria-label="Documentation"] a[href="/colors"]';
  const measure = () =>
    t.evaluate((sel) => {
      const a = document.querySelector(sel);
      const line = a.closest('ul').getBoundingClientRect().left;
      return { border: Math.round(a.getBoundingClientRect().left - line), text: Math.round(a.querySelector('span').getBoundingClientRect().left - line) };
    }, link);
  const rest = await measure();
  await t.hover(link);
  await t.waitForTimeout(400);
  const hover = await measure();
  check(rest.border === 0 && hover.border === 0 && hover.text > rest.text, 'hovering a sidebar link keeps its border on the line and nudges the text ' + JSON.stringify({ rest, hover }));
  await t.close();
}

// the tab icon follows the BROWSER's theme (it sits in the browser's own bar); every logo in the page,
// the navbar's included, and the bar color follow the SITE's. A light browser with Dark picked, and the
// reverse, also after a reload.
for (const [system, pick] of [['light', 'Dark'], ['dark', 'Light']]) {
  const ctxT = await b.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: system });
  const t = await ctxT.newPage();
  await t.goto(BASE + '/', { waitUntil: 'networkidle' });
  const read = () =>
    t.evaluate(() => ({
      header: [...document.querySelectorAll('header img')].filter((i) => getComputedStyle(i).display !== 'none').map((i) => i.getAttribute('src')),
      footer: [...document.querySelectorAll('footer img')].filter((i) => getComputedStyle(i).display !== 'none').map((i) => i.getAttribute('src')),
      // one icon link, set from the browser's theme (Firefox ignores media on icons)
      icons: document.querySelectorAll('link[rel="icon"]').length,
      icon: document.getElementById('kb-icon').getAttribute('href'),
      bar: document.querySelector('meta[name="theme-color"]').getAttribute('content'),
    }));
  const want = {
    header: [pick === 'Dark' ? '/kbach-logo-64.png' : '/kbach-logo-light-64.png'],
    footer: [pick === 'Dark' ? '/kbach-logo-64.png' : '/kbach-logo-light-64.png'],
    icons: 1,
    icon: system === 'dark' ? '/kbach-icon-64.png' : '/kbach-icon-light-64.png',
    bar: pick === 'Dark' ? '#1a2125' : '#faf7f0',
  };
  await t.click('header [role="radio"][aria-label="' + pick + '"]');
  await t.waitForTimeout(200);
  const after = await read();
  await t.reload({ waitUntil: 'domcontentloaded' });
  const reloaded = await read();
  check(
    JSON.stringify(after) === JSON.stringify(want) && JSON.stringify(reloaded) === JSON.stringify(want),
    system + ' browser, ' + pick + ' picked: the tab icon follows the browser, the navbar and footer logos and the bar color follow the pick ' + JSON.stringify({ after, reloaded }),
  );
  await ctxT.close();
}

// System (the default) follows the device's theme, live; a picked Light or Dark holds until System is picked again
{
  const t = await b.newPage({ viewport: { width: 1280, height: 700 }, colorScheme: 'light' });
  await t.goto(BASE + '/typography', { waitUntil: 'networkidle' });
  const html = () => t.evaluate(() => document.documentElement.className);
  const first = await html();
  await t.emulateMedia({ colorScheme: 'dark' });
  await t.waitForTimeout(300);
  const followed = await html();
  await t.click('header [role="radio"][aria-label="Light"]');
  await t.emulateMedia({ colorScheme: 'dark' });
  await t.waitForTimeout(300);
  const held = await html();
  await t.click('header [role="radio"][aria-label="System"]');
  await t.waitForTimeout(300);
  const back = await html();
  check(first === 'light' && followed === 'dark' && held === 'light' && back === 'dark', 'System follows the device live, a pick holds, System gives it back to the device ' + JSON.stringify({ first, followed, held, back }));
  // with the site held on Light, a browser switch moves the tab icon, not the navbar logo
  await t.click('header [role="radio"][aria-label="Light"]');
  const both = () => t.evaluate(() => ({ navbar: [...document.querySelectorAll('header img')].find((i) => getComputedStyle(i).display !== 'none').getAttribute('src'), tab: document.getElementById('kb-icon').getAttribute('href') }));
  await t.emulateMedia({ colorScheme: 'dark' });
  await t.waitForTimeout(200);
  const inDark = await both();
  await t.emulateMedia({ colorScheme: 'light' });
  await t.waitForTimeout(200);
  const inLight = await both();
  check(
    inDark.navbar === '/kbach-logo-light-64.png' && inLight.navbar === '/kbach-logo-light-64.png' && inDark.tab === '/kbach-icon-64.png' && inLight.tab === '/kbach-icon-light-64.png',
    'a browser switch changes the tab icon live; the navbar logo stays with the site (Light) ' + JSON.stringify({ inDark, inLight }),
  );
  await t.close();
}

// the navbar fits where you are
{
  const t = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const header = () =>
    t.evaluate(() => {
      const h = document.querySelector('header');
      return {
        brand: h.querySelector('div > div').textContent.replace(/\s+/g, ' ').trim(),
        main: [...h.querySelectorAll('nav[aria-label="Main"] a')].map((a) => a.textContent),
        site: [...h.querySelectorAll('nav[aria-label="Site"] a')].map((a) => a.textContent + (a.getAttribute('aria-current') ? '*' : '')),
        getStarted: !!h.querySelector('a[href="/introduction"].bg-accent'),
        wideSearch: !!h.querySelector('button:has(kbd) span.truncate'),
        version: !!h.querySelector('a[href*="npmjs"]'),
        border: getComputedStyle(h).borderBottomColor,
        // a link or button taller than the bar's 36px controls has wrapped onto a second line
        rows: [...h.querySelectorAll('a, button')].filter((x) => x.offsetParent).some((x) => x.getBoundingClientRect().height > 44),
      };
    });
  await t.goto(BASE + '/', { waitUntil: 'networkidle' });
  const home = await header();
  check(home.brand === 'Kbach' && home.main.join(',') === 'Docs,Utilities,Customization,API,Playground' && home.getStarted && !home.version && home.site.length === 0, 'home: just the brand, the main links, and Get started ' + JSON.stringify(home));
  check(home.border === 'rgba(0, 0, 0, 0)', 'home: the bar is see-through over the hero (' + home.border + ')');
  await t.mouse.wheel(0, 600);
  await t.waitForTimeout(500);
  check((await header()).border !== 'rgba(0, 0, 0, 0)', 'home: it gets its border once the page scrolls');
  await t.goto(BASE + '/typography', { waitUntil: 'networkidle' });
  const docs = await header();
  check(docs.brand.includes('Docs') && docs.site.join(',') === 'Docs*,Playground' && docs.wideSearch && docs.version && docs.main.length === 0 && !docs.getStarted, 'a docs page: "Kbach / Docs", the wide search, the version, Docs marked in the switch ' + JSON.stringify(docs));
  // the playground is its own full-screen page: no navbar, no footer
  await t.goto(BASE + '/playground', { waitUntil: 'networkidle' });
  const pg = await t.evaluate(() => ({ header: !!document.querySelector('header'), footer: !!document.querySelector('footer') }));
  check(!pg.header && !pg.footer, 'the playground has no navbar and no footer ' + JSON.stringify(pg));
  for (const w of [1024, 1280]) {
    await t.setViewportSize({ width: w, height: 900 });
    await t.goto(BASE + '/', { waitUntil: 'networkidle' });
    check(!(await header()).rows, w + 'px: nothing in the home navbar wraps onto two lines');
  }
  // the phone menu starts with where you are
  await t.setViewportSize({ width: 390, height: 800 });
  await t.goto(BASE + '/typography', { waitUntil: 'networkidle' });
  await t.click('button[aria-label="Open navigation"]');
  await t.waitForTimeout(400);
  const places = await t.$$eval('.fixed nav[aria-label="Site"] a', (as) => as.map((a) => a.textContent + (a.getAttribute('aria-current') ? '*' : '')));
  check(places.join(',') === 'Home,Docs*,Playground', 'the phone menu: Home, Docs (current), Playground, then the sections (' + places.join(',') + ')');
  // on the home page the menu is the home links, not the docs' pages
  await t.goto(BASE + '/', { waitUntil: 'networkidle' });
  await t.click('button[aria-label="Open navigation"]');
  await t.waitForTimeout(400);
  const homeMenu = await t.evaluate(() => {
    const panel = document.querySelector('.fixed.inset-0.z-40');
    return {
      links: [...panel.querySelectorAll('nav[aria-label="Main"] a span.block.font-semibold, nav[aria-label="Main"] a span.text-\\[15px\\]')].map((s) => s.textContent),
      docsList: !!panel.querySelector('nav[aria-label="Documentation"]'),
      getStarted: !!panel.querySelector('a[href="/introduction"].bg-accent'),
    };
  });
  check(homeMenu.links.join(',') === 'Docs,Utilities,Customization,API,Playground' && !homeMenu.docsList && homeMenu.getStarted, 'the home page phone menu: the home links and Get started, not the docs list ' + JSON.stringify(homeMenu));
  await t.click('.fixed.inset-0.z-40 a:has-text("Utilities")');
  await t.waitForTimeout(400);
  check(new URL(t.url()).pathname === '/layout' && !(await t.isVisible('button[aria-label="Close navigation"]')), 'picking one goes there and closes the menu');
  // a docs page's bar starts see-through too
  await t.setViewportSize({ width: 1440, height: 900 });
  await t.goto(BASE + '/typography', { waitUntil: 'networkidle' });
  const top = await t.evaluate(() => ({ bg: getComputedStyle(document.querySelector('header')).backgroundColor, border: getComputedStyle(document.querySelector('header')).borderBottomColor }));
  check(top.bg === 'rgba(0, 0, 0, 0)' && top.border === 'rgba(0, 0, 0, 0)', 'a docs page: the bar is see-through at the top ' + JSON.stringify(top));
  await t.close();
}

// --- "Explore the documentation": the whole card is the link, and the chips on it still go to their own page ---
{
  const t = await ctx.newPage();
  await t.goto(BASE + '/', { waitUntil: 'networkidle' });
  const card = t.locator('h2:has-text("Explore the documentation") >> xpath=ancestor::section >> div.group').first();
  await card.evaluate((c) => c.scrollIntoView({ block: 'center' })); // clear of the sticky header
  await t.waitForTimeout(700);
  const hrefs = await card.evaluate((c) => [...c.querySelectorAll('a')].map((a) => a.getAttribute('href')));
  const [chipHref, startHref] = [hrefs[1], hrefs[hrefs.length - 1]];
  // a real mouse click on the blurb, plain text away from the link's own words (the link's overlay covers it)
  const blurb = await card.locator('p').boundingBox();
  await t.mouse.click(blurb.x + blurb.width / 2, blurb.y + blurb.height / 2);
  await t.waitForURL(BASE + startHref);
  check(new URL(t.url()).pathname === startHref, 'clicking the card body opens its first page (' + startHref + ')');
  await t.goBack({ waitUntil: 'networkidle' });
  await card.evaluate((c) => c.scrollIntoView({ block: 'center' })); // clear of the sticky header
  await t.waitForTimeout(700);
  await card.locator('ul a').nth(1).click();
  await t.waitForURL(BASE + chipHref);
  check(new URL(t.url()).pathname === chipHref && chipHref !== startHref, 'a chip on the card still opens its own page (' + chipHref + ')');
  await t.close();
}

// --- regression: a chip aimed at near its bottom edge opened the card's first page. The card
// lifted 4px on hover, sliding the chip out from under the pointer; and the gaps between chips
// were the card's link too ---
{
  const t = await ctx.newPage();
  await t.goto(BASE + '/', { waitUntil: 'networkidle' });
  const section = t.locator('h2:has-text("Explore the documentation") >> xpath=ancestor::section');
  await section.locator('div.group').nth(1).evaluate((c) => c.scrollIntoView({ block: 'center' }));
  await t.waitForTimeout(900);
  const chips = await section.evaluate((s) =>
    [...s.querySelectorAll('div.group ul a')]
      .map((a) => ({ href: a.getAttribute('href'), r: a.getBoundingClientRect() }))
      .filter(({ r }) => r.top > 80 && r.bottom < innerHeight)
      .map(({ href, r }) => ({ href, x: r.left + r.width / 2, y: r.bottom - 4 })),
  );
  const missed = [];
  for (const c of chips) {
    await t.mouse.move(c.x, c.y - 150);
    await t.mouse.move(c.x, c.y, { steps: 5 });
    await t.waitForTimeout(400); // past the card's hover transition
    const hit = await t.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href'), [c.x, c.y]);
    if (hit !== c.href) missed.push(c.href + '→' + hit);
  }
  check(chips.length >= 8 && missed.length === 0, 'with the pointer resting 4px above a chip’s bottom edge, every chip is still what a click opens (' + chips.length + ' chips' + (missed.length ? '; missed: ' + missed.join(', ') : '') + ')');
  // a real click there opens the chip's page
  const c = chips.find((x) => x.href !== chips[0].href) ?? chips[0];
  await t.mouse.move(c.x, c.y);
  await t.waitForTimeout(400);
  await t.mouse.click(c.x, c.y);
  await t.waitForURL(BASE + c.href);
  check(new URL(t.url()).pathname === c.href, 'a real click near a chip’s bottom edge opens that chip (' + c.href + ')');
  await t.goBack({ waitUntil: 'networkidle' });
  await section.locator('div.group').nth(1).evaluate((c) => c.scrollIntoView({ block: 'center' }));
  await t.waitForTimeout(900);
  // between two chips on a row: no link at all
  const gap = await section.evaluate((s) => {
    const [a, b] = [...s.querySelectorAll('div.group')][1].querySelectorAll('ul a');
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return { x: (ra.right + rb.left) / 2, y: ra.top + ra.height / 2 };
  });
  const gapHit = await t.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href') ?? null, [gap.x, gap.y]);
  check(gapHit === null, 'the gap between two chips opens nothing (a near miss doesn’t open the card’s first page) (' + gapHit + ')');
  await t.close();
}

check(errors.length === 0, 'no page errors ' + errors.join(' | '));
await b.close();
console.log(failures ? failures + ' FAILED' : 'ALL PASSED');
process.exit(failures ? 1 : 0);

import { useState, type CSSProperties } from "react";
import { clsx } from "@kbach/react";
import { KBACH_VERSION, NAV, getPage, hrefFor } from "../docs";
import { onLinkClick } from "../router";
import { localHref, tr } from "../i18n";
import { CopyButton } from "./CodeBlock";
import { SECTION_INFO } from "./sections";
import { Logo } from "./Logo";
import { BrandIcon, type Brand } from "./BrandIcon";
import { CountUp, Reveal } from "./Motion";
import {
  ArrowRightIcon,
  BoltIcon,
  CodeIcon,
  GlobeIcon,
  LayersIcon,
  PaletteIcon,
  PhoneIcon,
  PlayIcon,
  TerminalIcon,
} from "./icons";

// The home page (/). The docs proper start at /introduction; this page says
// what Kbach is in one screen and points into them.

// ---------------------------------------------------------------- the hero
// A centered headline, the two ways in (the docs, the playground) and the
// install command. Trying classes live is the playground's job.

const INSTALL = [
  { id: "react", label: "React", command: "npm install @kbach/react" },
  {
    id: "native",
    label: "React Native",
    command: "npm install @kbach/react-native",
  },
  {
    id: "html",
    label: "HTML",
    command:
      '<script src="https://cdn.jsdelivr.net/npm/@kbach/browser"></script>',
  },
];

function Install() {
  const [tab, setTab] = useState(INSTALL[0]);
  return (
    <div className="mx-auto mt-10 w-full max-w-2xl rounded-2xl border border-line bg-card/80 p-1.5 shadow-lg shadow-black/5 backdrop-blur sm:flex sm:items-center sm:gap-2">
      <div
        role="tablist"
        aria-label={tr("Install for")}
        className="flex shrink-0 rounded-xl bg-panel p-1"
      >
        {INSTALL.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab.id === t.id}
            onClick={() => setTab(t)}
            className={clsx(
              "flex-1 rounded-lg px-3 py-1.5 text-center text-[13px] font-medium whitespace-nowrap transition-colors",
              tab.id === t.id
                ? "bg-card text-ink shadow-sm ring-1 ring-line"
                : "text-muted hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left sm:py-0 sm:pl-1">
        <span
          className="font-mono text-sm text-accent select-none"
          aria-hidden="true"
        >
          {tab.id === "html" ? ">" : "$"}
        </span>
        <code className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink">
          {tab.command}
        </code>
        <CopyButton text={tab.command} tone="page" className="shrink-0" />
      </div>
    </div>
  );
}

/**
 * Class names drifting in the empty space beside the hero, on a wide screen:
 * the thing Kbach is about, as decoration. Each has its own place, tilt and
 * timing, and a color class shows its swatch. Those are inline styles, not
 * classes: the build only sees class strings written in className or clsx(),
 * so classes kept in this list would have no CSS.
 */
const CHIPS: {
  cls: string;
  dot?: string;
  pos: CSSProperties;
  tilt: number;
  delay: number;
}[] = [
  { cls: "rounded-2xl", pos: { top: "14%", left: "3%" }, tilt: -6, delay: 0 },
  {
    cls: "bg-amber-6",
    dot: "#d97706",
    pos: { top: "42%", left: "7%" },
    tilt: 3,
    delay: -2.5,
  },
  { cls: "md:flex-row", pos: { top: "70%", left: "2%" }, tilt: -2, delay: -4 },
  {
    cls: "dark:bg-gray-11",
    dot: "#030712",
    pos: { top: "16%", right: "3%" },
    tilt: 6,
    delay: -1.5,
  },
  {
    cls: "hover:scale-105",
    pos: { top: "45%", right: "6%" },
    tilt: -3,
    delay: -3.2,
  },
  {
    cls: "text-sky-7",
    dot: "#0284c7",
    pos: { top: "72%", right: "2%" },
    tilt: 2,
    delay: -5,
  },
];

function Chips() {
  return (
    <div
      className="pointer-events-none absolute inset-0 -z-10 hidden xl:block"
      aria-hidden="true"
    >
      {CHIPS.map((c) => (
        <div
          key={c.cls}
          className="absolute"
          style={{ ...c.pos, transform: "rotate(" + c.tilt + "deg)" }}
        >
          <span
            className="flex items-center gap-2 rounded-full border border-line bg-card/80 px-3 py-1.5 font-mono text-xs whitespace-nowrap text-muted shadow-md shadow-black/5 backdrop-blur animate-[kbd-float_7s_ease-in-out_infinite]"
            style={{ animationDelay: c.delay + "s" }}
          >
            {c.dot ? (
              <span
                className="size-2.5 rounded-full ring-1 ring-black/10"
                style={{ background: c.dot }}
              />
            ) : (
              <span className="text-accent">.</span>
            )}
            {c.cls}
          </span>
        </div>
      ))}
    </div>
  );
}

/** What Kbach works with, under the install bar, each with its official mark (BrandIcon). */
const WORKS_WITH: { name: string; brand: Brand }[] = [
  { name: "React", brand: "react" },
  { name: "Next.js", brand: "nextjs" },
  { name: "Vite", brand: "vite" },
  { name: "PostCSS", brand: "postcss" },
  { name: "React Native", brand: "react" },
  { name: "Expo", brand: "expo" },
  { name: "Plain HTML", brand: "html5" },
];

function Hero() {
  return (
    <section className="relative isolate pt-14 pb-20 text-center sm:pt-20 lg:pt-24">
      <Chips />
      <a
        href={localHref("/playground")}
        onClick={onLinkClick}
        className="group inline-flex items-center gap-2 rounded-full border border-gold/40 bg-card/70 py-1 pr-3 pl-1 text-[13px] text-muted shadow-sm backdrop-blur transition-colors hover:border-gold animate-[kbd-fade-up_800ms_cubic-bezier(0.22,1,0.36,1)_both]"
      >
        <span className="rounded-full bg-gold px-2 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap text-logo">
          v{KBACH_VERSION}
        </span>
        <span className="hidden sm:inline">
          {tr("New: the playground has an inspector")}
        </span>
        <span className="sm:hidden">{tr("Try the playground")}</span>
        <ArrowRightIcon className="text-accent transition-transform group-hover:translate-x-0.5" />
      </a>
      <h1 className="mx-auto mt-7 max-w-4xl font-display text-[2.75rem] leading-[1.02] font-semibold tracking-tight text-balance text-ink sm:text-6xl lg:text-[5.25rem] animate-[kbd-fade-up_800ms_cubic-bezier(0.22,1,0.36,1)_both] [animation-delay:90ms]">
        {tr("One set of classes.")}
        <span className="block bg-linear-to-r from-bronze via-gold to-ember bg-clip-text pb-2 text-transparent dark:from-gold dark:via-ember dark:to-[#f3e2b8]">
          {tr("Every platform.")}
        </span>
      </h1>
      <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-pretty text-muted sm:text-xl sm:leading-9 animate-[kbd-fade-up_800ms_cubic-bezier(0.22,1,0.36,1)_both] [animation-delay:180ms]">
        {tr(
          "Kbach is a styling engine: you style elements with short class names like p-4 and bg-blue-6. Write them once, and they style React on the web, React Native on iOS and Android, and a plain HTML page.",
        )}
      </p>
      {/* two equal buttons: the same width side by side, full width one under the other on a phone */}
      <div className="mx-auto mt-9 grid w-full max-w-md gap-3 sm:grid-cols-2 animate-[kbd-fade-up_800ms_cubic-bezier(0.22,1,0.36,1)_both] [animation-delay:270ms]">
        <a
          href={localHref("/introduction")}
          onClick={onLinkClick}
          className="group flex items-center justify-center gap-2 rounded-xl border border-transparent bg-accent px-6 py-3 text-sm font-semibold whitespace-nowrap text-accent-ink shadow-lg shadow-gold/25 transition hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          {tr("Get started")}{" "}
          <ArrowRightIcon className="transition-transform group-hover:translate-x-0.5" />
        </a>
        <a
          href={localHref("/playground")}
          onClick={onLinkClick}
          className="flex items-center justify-center gap-2 rounded-xl border border-line bg-card px-6 py-3 text-sm font-semibold whitespace-nowrap text-ink shadow-sm transition hover:border-gold/60 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          <PlayIcon className="text-accent" /> {tr("Open the playground")}
        </a>
      </div>
      <div className="animate-[kbd-fade-up_800ms_cubic-bezier(0.22,1,0.36,1)_both] [animation-delay:360ms]">
        <Install />
      </div>
      <div className="mx-auto mt-8 flex max-w-3xl flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm animate-[kbd-fade-up_800ms_cubic-bezier(0.22,1,0.36,1)_both] [animation-delay:450ms]">
        <span className="text-xs font-semibold tracking-[0.12em] text-faint uppercase">
          {tr("Works with")}
        </span>
        {WORKS_WITH.map(({ name, brand }) => (
          <span
            key={name}
            className="flex items-center gap-1.5 font-medium text-muted"
          >
            <BrandIcon brand={brand} className="text-base" />
            {tr(name)}
          </span>
        ))}
      </div>
    </section>
  );
}

const STATS = [
  { value: 1, label: "Rust engine behind every platform", icon: BoltIcon },
  { value: 3, label: "targets: React, React Native, HTML", icon: LayersIcon },
  { value: 312, label: "colors: 26 families of 12 shades", icon: PaletteIcon },
  {
    value: 0,
    label: "JavaScript for styles in the browser, with the build plugin",
    icon: CodeIcon,
  },
];

function Stats() {
  return (
    <Reveal>
      <section
        aria-label={tr("Kbach in numbers")}
        className="grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-card shadow-sm lg:grid-cols-4"
      >
        {STATS.map((s, i) => (
          <div
            key={s.label}
            className={clsx(
              "group relative p-5 transition-colors hover:bg-panel/60 sm:p-7",
              i % 2 === 1 && "border-l border-line",
              i >= 2 && "border-t border-line lg:border-t-0",
              i === 2 && "lg:border-l",
            )}
          >
            <s.icon className="absolute top-5 right-5 text-lg text-gold/60 transition-transform group-hover:scale-110 sm:top-7 sm:right-7" />
            <p className="font-display text-4xl font-semibold tracking-tight text-accent sm:text-5xl">
              <CountUp value={s.value} />
            </p>
            <p className="mt-2 max-w-[16rem] text-sm leading-6 text-muted">
              {tr(s.label)}
            </p>
          </div>
        ))}
      </section>
    </Reveal>
  );
}

const FEATURES = [
  {
    icon: LayersIcon,
    title: "Build time on the web",
    text: "A Vite or PostCSS plugin scans your source and writes a real kbach.css. className stays a plain string.",
    href: "/installation?tab=vite",
  },
  {
    icon: PhoneIcon,
    title: "Native without a stylesheet",
    text: "In React Native the same classes become style objects as each element renders, on Android, iOS and Expo.",
    href: "/installation?tab=react-native",
  },
  {
    icon: GlobeIcon,
    title: "A script tag is enough",
    text: "For a plain HTML page, one script from a CDN styles it in the browser. No bundler, no React.",
    href: "/installation?tab=html",
  },
  {
    icon: PaletteIcon,
    title: "A palette that lines up",
    text: "26 color families, 12 shades each, light and dark. Add your own theme colors in kbach.config.js.",
    href: "/colors",
  },
  {
    icon: CodeIcon,
    title: "Help in your editor",
    text: "The VS Code extension completes classes, shows their CSS on hover and offers the fix for a typo.",
    href: "/editor-setup",
  },
  {
    icon: TerminalIcon,
    title: "Set up in one command",
    text: "npx @kbach/cli init installs the package, adds the plugin and imports the CSS. doctor checks a project.",
    href: "/cli",
  },
];

function SectionTitle({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string;
  title: string;
  text: string;
}) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-semibold tracking-[0.14em] text-accent uppercase">
        {tr(eyebrow)}
      </p>
      <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-balance text-ink sm:text-4xl">
        {tr(title)}
      </h2>
      <p className="mt-4 text-base leading-7 text-pretty text-muted">{tr(text)}</p>
    </Reveal>
  );
}

function Features() {
  return (
    <section className="relative isolate py-28">
      {/* a faint dot grid behind the cards, fading out at the edges */}
      <div
        className="pointer-events-none absolute inset-0 -z-10 [background-image:radial-gradient(circle,rgb(127_127_127/0.18)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(60%_55%_at_50%_60%,black,transparent)]"
        aria-hidden="true"
      />
      <SectionTitle
        eyebrow="Why Kbach"
        title="The class names you know, wherever your code runs"
        text="One engine resolves every class, so a component looks the same on the web and on a phone, and you learn the names once."
      />
      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text, href }, i) => (
          <Reveal key={title} delay={(i % 3) * 90} className="h-full">
            <a
              href={localHref(href)}
              onClick={onLinkClick}
              className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card p-7 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-gold/50 hover:shadow-xl hover:shadow-gold/10 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-gold"
            >
              <span
                className="pointer-events-none absolute -top-16 -right-16 size-40 rounded-full bg-gold/10 opacity-0 blur-2xl transition-opacity group-hover:opacity-100"
                aria-hidden="true"
              />
              <span className="grid size-12 place-items-center rounded-xl bg-[#f5ead2] text-xl text-bronze shadow-md ring-1 ring-gold/30 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 dark:bg-logo dark:text-gold">
                <Icon />
              </span>
              <h3 className="mt-5 flex items-center gap-1.5 text-base font-semibold text-ink">
                {tr(title)}
                <ArrowRightIcon className="text-sm text-accent opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
              </h3>
              <p className="mt-2 text-sm leading-6 text-muted">{tr(text)}</p>
            </a>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

const STEPS = [
  {
    n: "1",
    title: "Write class names",
    text: "In className, in clsx() or kb(), or in an HTML class attribute.",
    chip: "flex gap-4 md:p-8 dark:bg-gray-11",
  },
  {
    n: "2",
    title: "One engine reads them",
    text: "The Rust engine parses each class and its variants, with your kbach.config.js theme.",
    chip: "kbach-core-engine",
  },
  {
    n: "3",
    title: "You get styles",
    text: "A CSS file on the web, style objects in React Native, a style tag in a plain page.",
    chip: ".p-4 { padding: 16px }",
  },
];

function HowItWorks() {
  return (
    // light: a card on the page; dark: the logo's slate
    <section className="relative overflow-hidden rounded-3xl border border-line bg-card px-6 py-16 text-ink shadow-sm sm:px-12 sm:py-20 dark:border-transparent dark:bg-logo dark:text-[#ece6d8] dark:shadow-none">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(40rem_20rem_at_80%_0%,rgb(199_162_93/0.22),transparent_70%)]"
        aria-hidden="true"
      />
      <div className="relative">
        <p className="text-xs font-semibold tracking-[0.14em] text-accent uppercase dark:text-gold">
          {tr("How it works")}
        </p>
        <h2 className="mt-3 max-w-2xl font-display text-3xl font-semibold tracking-tight text-balance text-ink sm:text-4xl dark:text-white">
          {tr("From a class name to a style, the same way on every platform")}
        </h2>
        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.n} className="list-none">
              <Reveal delay={i * 120} className="h-full">
                <div className="relative h-full flex flex-col rounded-2xl border border-line bg-panel/70 p-7 backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-gold/40 dark:border-white/10 dark:bg-white/5">
                  <span className="grid size-9 place-items-center rounded-full bg-gold font-display text-lg font-semibold text-logo">
                    {s.n}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-ink dark:text-white">
                    {tr(s.title)}
                  </h3>
                  <p className="mt-2 mb-auto text-sm leading-6 text-muted dark:text-[#b4c0c5]">
                    {tr(s.text)}
                  </p>
                  <code className="mt-5 block truncate rounded-lg border border-line bg-snippet px-3 py-2 font-mono text-xs text-accent dark:border-white/10 dark:bg-black/25 dark:text-ember">
                    {s.chip}
                  </code>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Explore() {
  return (
    <section className="py-28">
      <SectionTitle
        eyebrow="The docs"
        title="Explore the documentation"
        text="Start with the introduction, or jump straight to the part you need."
      />
      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {NAV.map((section) => {
          const info = SECTION_INFO[section.title];
          const Icon = info?.icon ?? LayersIcon;
          const first = section.pages[0];
          return (
            <Reveal
              key={section.title}
              delay={(NAV.indexOf(section) % 3) * 90}
              // a last card that would sit alone on its row takes the whole row
              className={clsx(
                "h-full",
                NAV.indexOf(section) === NAV.length - 1 && NAV.length % 2 === 1 && "sm:col-span-2",
                NAV.indexOf(section) === NAV.length - 1 && NAV.length % 3 === 1 && "lg:col-span-3",
              )}
            >
              {/* No lift on hover (unlike the other cards): the card holds several links, and
                  moving it under the pointer sent a click aimed at a chip to the card's own page */}
              <div className="group relative flex h-full flex-col rounded-2xl border border-line bg-card p-7 shadow-sm transition duration-300 hover:border-gold/50 hover:shadow-xl hover:shadow-gold/10">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-gold/12 text-lg text-accent ring-1 ring-gold/25 transition-transform duration-300 group-hover:scale-110">
                    <Icon />
                  </span>
                  <h3 className="text-base font-semibold text-ink">
                    {tr(section.title)}
                  </h3>
                  <span className="ml-auto rounded-full bg-raised px-2 py-0.5 text-[11px] font-medium text-muted">
                    {tr("{n} pages").replace("{n}", String(section.pages.length))}
                  </span>
                </div>
                <p className="mt-4 text-sm leading-6 text-muted">
                  {info && tr(info.blurb)}
                </p>
                {/* above the card's link (z-10), the gaps too: a near miss between two chips opens neither */}
                <ul className="relative z-10 mt-4 flex w-fit flex-wrap gap-1.5">
                  {section.pages.slice(0, 4).map((slug) => (
                    <li key={slug}>
                      <a
                        href={hrefFor(slug)}
                        onClick={onLinkClick}
                        className="inline-block rounded-md border border-line px-2 py-0.5 text-xs text-muted transition-colors hover:border-gold/60 hover:text-accent"
                      >
                        {getPage(slug)?.meta.nav ??
                          getPage(slug)?.title ??
                          slug}
                      </a>
                    </li>
                  ))}
                </ul>
                <a
                  href={hrefFor(first)}
                  onClick={onLinkClick}
                  // the ::after covers the card, so the whole card is this link; the chip row sits above it (z-10)
                  className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-semibold text-accent after:absolute after:inset-0 after:rounded-2xl"
                >
                  {tr("Start with {page}").replace("{page}", getPage(first)?.meta.nav ?? getPage(first)?.title ?? first)}
                  <ArrowRightIcon className="transition-transform group-hover:translate-x-0.5" />
                </a>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

function Closing() {
  return (
    <Reveal>
      <section className="relative overflow-hidden rounded-3xl border border-gold/30 bg-card px-6 py-16 text-center shadow-sm sm:px-12 sm:py-20">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(36rem_16rem_at_50%_120%,rgb(199_162_93/0.22),transparent_70%)]"
          aria-hidden="true"
        />
        <div className="relative">
          <div className="mx-auto size-16 animate-[kbd-float_6s_ease-in-out_infinite]">
            <Logo
              source={128}
              shown={64}
              className="size-16 rounded-2xl shadow-lg ring-1 ring-gold/30"
            />
          </div>
          <h2 className="mt-6 font-display text-3xl font-semibold tracking-tight text-balance text-ink sm:text-4xl">
            {tr("Try it without installing anything")}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-muted">
            {tr(
              "The playground runs Kbach in your browser: write HTML with classes, add a script, inspect any element and see the CSS it makes.",
            )}
          </p>
          <div className="mx-auto mt-8 grid w-full max-w-md gap-3 sm:grid-cols-2">
            <a
              href={localHref("/playground")}
              onClick={onLinkClick}
              className="flex items-center justify-center gap-2 rounded-xl border border-transparent bg-accent whitespace-nowrap px-5 py-3 text-sm font-semibold text-accent-ink shadow-lg shadow-gold/20 transition hover:opacity-90 active:scale-[0.98]"
            >
              <PlayIcon /> {tr("Open the playground")}
            </a>
            <a
              href={localHref("/installation")}
              onClick={onLinkClick}
              className="flex items-center justify-center gap-2 rounded-xl border border-line bg-raised/60 whitespace-nowrap px-5 py-3 text-sm font-semibold text-ink transition hover:border-gold/60 hover:bg-raised active:scale-[0.98]"
            >
              {tr("Install Kbach")} <ArrowRightIcon />
            </a>
          </div>
        </div>
      </section>
    </Reveal>
  );
}

/**
 * Light from the top of the home page, and a faint grid that fades out.
 * Full window width, behind everything: inside the page's 90rem column it
 * ended in a visible edge on a wide screen.
 */
export function HeroBackdrop() {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[46rem] overflow-hidden"
      aria-hidden="true"
    >
      <div className="absolute inset-0 bg-[radial-gradient(60rem_28rem_at_50%_0%,rgb(199_162_93/0.20),transparent_70%)]" />
      <div className="absolute inset-0 opacity-60 [background-image:linear-gradient(to_right,var(--grid-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--grid-line)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(50rem_26rem_at_50%_0%,black,transparent)] [--grid-line:rgb(127_127_127/0.12)]" />
    </div>
  );
}

export function Landing() {
  return (
    <div className="pb-8">
      <Hero />
      <Stats />
      <Features />
      <HowItWorks />
      <Explore />
      <Closing />
    </div>
  );
}

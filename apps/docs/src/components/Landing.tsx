import { useState } from "react";
import { clsx } from "@kbach/react";
import { KBACH_VERSION, NAV, getPage, hrefFor } from "../docs";
import { onLinkClick } from "../router";
import { localHref, tr } from "../i18n";
import { CodeTabs, CopyButton } from "./CodeBlock";
import type { CodeBlock as CodeBlockData } from "../markdown/parse";
import { SECTION_INFO } from "./sections";
import { Logo } from "./Logo";
import { BrandIcon, type Brand } from "./BrandIcon";
import { Reveal } from "./Motion";
import { ArrowRightIcon, CheckIcon, CodeIcon, LayersIcon, PlayIcon } from "./icons";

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

function Install({ className }: { className?: string }) {
  const [tab, setTab] = useState(INSTALL[0]);
  return (
    <div className={clsx("w-full max-w-xl rounded-2xl border border-line bg-card/80 p-1.5 shadow-lg shadow-black/5 backdrop-blur sm:flex sm:items-center sm:gap-2", className)}>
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

/**
 * The same small card in each of the three places Kbach runs. The classes
 * are identical in all three (and every one of them works on a phone too);
 * only the element names change. Kept as plain strings, not template
 * literals: the build plugin reads template literals, and these are code
 * to show, not classes for this page.
 */
const SAMPLE_CLASSES = {
  card: "rounded-2xl bg-white p-6 shadow-lg dark:bg-gray-10",
  title: "text-lg font-semibold text-gray-12 dark:text-white",
  text: "mt-2 text-sm text-gray-7 dark:text-gray-4",
};
const SAMPLES: CodeBlockData[] = [
  {
    t: "code",
    tab: "React",
    title: "Card.tsx",
    lang: "tsx",
    highlight: new Set([3, 4, 5]),
    code: [
      "export function Card() {",
      "  return (",
      '    <div className="' + SAMPLE_CLASSES.card + '">',
      '      <h2 className="' + SAMPLE_CLASSES.title + '">Kbach</h2>',
      '      <p className="' + SAMPLE_CLASSES.text + '">Any platform.</p>',
      "    </div>",
      "  );",
      "}",
    ].join("\n"),
  },
  {
    t: "code",
    tab: "React Native",
    title: "Card.tsx",
    lang: "tsx",
    highlight: new Set([5, 6, 7]),
    code: [
      "import { Text, View } from 'react-native';",
      "",
      "export function Card() {",
      "  return (",
      '    <View className="' + SAMPLE_CLASSES.card + '">',
      '      <Text className="' + SAMPLE_CLASSES.title + '">Kbach</Text>',
      '      <Text className="' + SAMPLE_CLASSES.text + '">Any platform.</Text>',
      "    </View>",
      "  );",
      "}",
    ].join("\n"),
  },
  {
    t: "code",
    tab: "HTML",
    title: "index.html",
    lang: "html",
    highlight: new Set([1, 2, 3]),
    code: [
      '<div class="' + SAMPLE_CLASSES.card + '">',
      '  <h2 class="' + SAMPLE_CLASSES.title + '">Kbach</h2>',
      '  <p class="' + SAMPLE_CLASSES.text + '">Any platform.</p>',
      "</div>",
    ].join("\n"),
  },
];

function Hero() {
  // a template literal, not a plain string: the build plugin reads those, so the class gets its CSS
  const rise = `animate-[kbd-fade-up_800ms_cubic-bezier(0.22,1,0.36,1)_both]`;
  return (
    <section className="relative isolate pt-12 pb-16 sm:pt-16 lg:pt-20">
      <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14">
        <div className="text-center lg:text-left">
          <p className={clsx("inline-flex items-center gap-2 rounded-full border border-gold/40 bg-card/70 px-3 py-1 text-[13px] text-muted shadow-sm backdrop-blur", rise)}>
            <span className="size-1.5 rounded-full bg-gold" aria-hidden="true" />
            {tr("Open source")} <span className="text-faint">·</span>
            <span className="font-mono text-xs">v{KBACH_VERSION}</span>
          </p>
          <h1 className={clsx("mt-6 font-display text-[2.6rem] leading-[1.05] font-semibold tracking-tight text-balance text-ink sm:text-6xl lg:text-[4.1rem] [animation-delay:90ms]", rise)}>
            {tr("Write a class once.")}
            <span className="block bg-linear-to-r from-bronze via-gold to-ember bg-clip-text pb-2 text-transparent dark:from-gold dark:via-ember dark:to-[#f3e2b8]">
              {tr("Style web, iOS, Android and HTML.")}
            </span>
          </h1>
          <p className={clsx("mx-auto mt-6 max-w-xl text-lg leading-8 text-pretty text-muted lg:mx-0 [animation-delay:180ms]", rise)}>
            {tr("Kbach styles React, React Native and plain HTML pages with short class names. One Rust engine reads them, so a class means the same thing everywhere.")}
          </p>
          <div className={clsx("mx-auto mt-8 grid w-full max-w-md gap-3 sm:grid-cols-2 lg:mx-0 [animation-delay:270ms]", rise)}>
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
          <div className={clsx("[animation-delay:360ms]", rise)}>
            <Install className="mx-auto mt-6 lg:mx-0" />
          </div>
        </div>
        {/* the code: highlighted lines are the classes, the same in every tab */}
        <div className={clsx("min-w-0 text-left [animation-delay:240ms] [&>div]:my-0 [&>div]:shadow-xl [&>div]:shadow-black/10", rise)}>
          <CodeTabs items={SAMPLES} />
          <p className="mt-3 text-center text-[13px] text-muted lg:text-left">
            {tr("The highlighted lines are the same in all three: switch the tabs.")}
          </p>
        </div>
      </div>
      <div className={clsx("mx-auto mt-14 flex max-w-4xl flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm [animation-delay:450ms]", rise)}>
        <span className="text-xs font-semibold tracking-[0.12em] text-faint uppercase">
          {tr("Works with")}
        </span>
        {WORKS_WITH.map(({ name, brand }) => (
          <span key={name} className="flex items-center gap-1.5 font-medium text-muted">
            <BrandIcon brand={brand} className="text-base" />
            {tr(name)}
          </span>
        ))}
      </div>
    </section>
  );
}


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

/** Why Kbach, in three points, each pointing to the page that shows it. */
const POINTS = [
  {
    icon: CodeIcon,
    title: "Read the look from the markup",
    text: "Each class sets one thing: p-6 is the padding, rounded-2xl rounds the corners. You see how an element looks without opening a stylesheet, and change it in place.",
    href: "/utility-classes",
    link: "Utility classes",
  },
  {
    icon: LayersIcon,
    title: "One engine, three platforms",
    text: "On the web a build plugin writes a CSS file. In React Native each element gets its styles as it renders. In a plain page, one script tag does it. The class names stay the same.",
    href: "/how-it-works",
    link: "How Kbach works",
  },
  {
    icon: CheckIcon,
    title: "Mistakes don't stay hidden",
    text: "The terminal, the VS Code extension and the playground name every class that doesn't exist, and the one you meant. AI assistants get Kbach's rules with one command.",
    href: "/common-mistakes",
    link: "Common mistakes",
  },
];

function Why() {
  return (
    <section className="py-24">
      <SectionTitle
        eyebrow="Why Kbach"
        title="Styling you can read, wherever your code runs"
        text="Short class names instead of stylesheets, one engine behind three platforms, and tools that catch mistakes as you type."
      />
      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {POINTS.map(({ icon: Icon, title, text, href, link }, n) => (
          <Reveal key={title} delay={n * 90} className="h-full">
            <a
              href={localHref(href)}
              onClick={onLinkClick}
              className="group flex h-full flex-col rounded-2xl border border-line bg-card p-7 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-xl hover:shadow-gold/10 focus-visible:outline-2 focus-visible:outline-gold"
            >
              <span className="grid size-11 place-items-center rounded-xl bg-gold/12 text-xl text-accent ring-1 ring-gold/25">
                <Icon />
              </span>
              <h3 className="mt-5 text-lg font-semibold text-ink">{tr(title)}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{tr(text)}</p>
              <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-semibold text-accent">
                {tr(link)}
                <ArrowRightIcon className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </a>
          </Reveal>
        ))}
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
            {tr("Try Kbach in your browser")}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-muted">
            {tr(
              "The playground runs the real engine: write HTML with classes, add a script, and inspect any element to see the CSS it gets. Nothing to install.",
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
      <Why />
      <Explore />
      <Closing />
    </div>
  );
}

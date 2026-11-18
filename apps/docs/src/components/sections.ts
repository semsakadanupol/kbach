import type { ComponentType } from 'react';
import { BoltIcon, BulbIcon, CodeIcon, GlobeIcon, InfoIcon, LayersIcon, PaletteIcon } from './icons';

// What each sidebar section is, for its icon (sidebar, page header) and the
// home page's "Explore the docs" cards. Keyed by the section titles in docs.ts NAV.
export const SECTION_INFO: Record<string, { icon: ComponentType<{ className?: string }>; blurb: string }> = {
  'Getting started': { icon: BoltIcon, blurb: 'What Kbach is, how to install it, and your first styled component, step by step.' },
  'Core concepts': { icon: BulbIcon, blurb: 'How Kbach works, how class names are built, states and screen sizes, colors, dark mode.' },
  Platforms: { icon: GlobeIcon, blurb: 'What happens on the web, in React Native and in a plain HTML page, and what each one supports.' },
  Utilities: { icon: LayersIcon, blurb: 'Every class, with the CSS it makes, a live preview, and whether it works on React Native.' },
  Customization: { icon: PaletteIcon, blurb: 'Make it yours in kbach.config.js: your colors, spacing, screen sizes and fonts.' },
  'API reference': { icon: CodeIcon, blurb: 'Everything the packages export, the build plugin options, the CDN script and the CLI.' },
  Help: { icon: InfoIcon, blurb: 'Common mistakes and how to check a page, AI assistants, coming from Tailwind CSS, troubleshooting and FAQ.' },
};

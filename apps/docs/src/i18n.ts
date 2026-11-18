import { usePath } from "./router";

export type Locale = "en" | "km";

export const LANGUAGES: { locale: Locale; label: string; name: string }[] = [
  { locale: "en", label: "EN", name: "English" },
  { locale: "km", label: "ខ្មែរ", name: "ភាសាខ្មែរ" },
];

/** The language a path is in: /km and /km/… are Khmer. */
export function localeOf(path: string): Locale {
  return path === "/km" ||
    path.startsWith("/km/") ||
    path.startsWith("/km?") ||
    path.startsWith("/km#")
    ? "km"
    : "en";
}

/** The language of the page being read. */
export function currentLocale(): Locale {
  return localeOf(window.location.pathname);
}

export function useLocale(): Locale {
  return localeOf(usePath());
}

/** The path without its language: /km/installation → /installation, /km → /. */
export function stripLocale(path: string): string {
  return localeOf(path) === "km" ? path.slice(3) || "/" : path;
}

/**
 * An internal link in a language (by default the page's): /installation is
 * /km/installation in Khmer. Leaves alone links elsewhere, links already in
 * Khmer, and files (/logos/vite.svg).
 */
export function localHref(
  href: string,
  locale: Locale = currentLocale(),
): string {
  if (locale === "en" || !href.startsWith("/") || href.startsWith("//"))
    return href;
  const path = href.split(/[?#]/)[0];
  if (localeOf(path) === "km" || /\.[a-z0-9]+$/i.test(path)) return href;
  return "/km" + (path === "/" ? href.slice(1) : href);
}

/** The same page in another language (its query and #section kept). */
export function hrefIn(locale: Locale): string {
  const here =
    stripLocale(window.location.pathname) +
    window.location.search +
    window.location.hash;
  return locale === "km" ? localHref(here, "km") : here;
}

/** The interface's words in the page's language: t('Search') is ស្វែងរក in Khmer. */
export function useT(): (english: string) => string {
  const locale = useLocale();
  return (english) => (locale === "km" && KM[english]) || english;
}

/** The same, outside a component (reads the page's language now). */
export function tr(english: string): string {
  return (currentLocale() === "km" && KM[english]) || english;
}

// prettier-ignore
export const KM: Record<string, string> = {
  // header, menus, footer
  'Docs': 'ឯកសារ',
  'Playground': 'Playground',
  'Home': 'ទំព័រដើម',
  'Search': 'ស្វែងរក',
  'Search the docs': 'ស្វែងរកក្នុងឯកសារ',
  'Search the docs…': 'ស្វែងរកក្នុងឯកសារ…',
  'Search pages and sections': 'ស្វែងរកទំព័រ និងផ្នែក',
  'Popular': 'ពេញនិយម',
  'No results for': 'រកមិនឃើញលទ្ធផលសម្រាប់',
  'Get started': 'ចាប់ផ្តើម',
  'Open navigation': 'បើកម៉ឺនុយ',
  'Close navigation': 'បិទម៉ឺនុយ',
  'Theme': 'រចនាប័ទ្ម',
  'Color theme': 'រចនាប័ទ្ម',
  'Light': 'ភ្លឺ',
  'System': 'តាមប្រព័ន្ធ',
  'Dark': 'ងងឹត',
  'Language': 'ភាសា',
  'Kbach home': 'ទំព័រដើម Kbach',
  'Kbach on GitHub': 'Kbach នៅលើ GitHub',
  'The latest release on npm': 'កំណែចុងក្រោយនៅលើ npm',
  'Skip to content': 'រំលងទៅមាតិកា',
  'Documentation': 'ឯកសារ',
  'Main': 'មេ',
  'Site': 'គេហទំព័រ',
  'Packages': 'កញ្ចប់',
  'VS Code extension': 'VS Code extension',
  'Community': 'សហគមន៍',
  'Report an issue': 'រាយការណ៍បញ្ហា',
  'Copyright': 'រក្សាសិទ្ធិ',
  'Released under the MIT License.': 'ចេញផ្សាយក្រោមអាជ្ញាប័ណ្ណ MIT។',
  'Last updated': 'កែប្រែចុងក្រោយ',
  'Edit this page on GitHub': 'កែទំព័រនេះលើ GitHub',
  'Popular pages': 'ទំព័រពេញនិយម',
  'Style React, React Native and plain HTML with short class names, from one Rust engine.':
    'រចនា React, React Native និង HTML ធម្មតា ដោយឈ្មោះ class ខ្លីៗ ពី Rust engine តែមួយ។',
  'Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.':
    'Tailwind CSS ជាពាណិជ្ជសញ្ញារបស់ Tailwind Labs Inc.។ Kbach ជាគម្រោងឯករាជ្យ មិនមានទំនាក់ទំនង មិនទទួលការឧបត្ថម្ភ និងមិនទទួលការគាំទ្រពី Tailwind Labs ឡើយ។',

  // the docs' sections (docs.ts NAV) and what each is for
  'Getting started': 'ការចាប់ផ្តើម',
  'Core concepts': 'គោលគំនិតសំខាន់ៗ',
  'Platforms': 'Platform',
  'Utilities': 'Utilities',
  'Customization': 'ការប្ដូរតាមបំណង',
  'API reference': 'ឯកសារយោង API',
  'Help': 'ជំនួយ',
  'What Kbach is, how to install it, and your first styled component, step by step.':
    'Kbach ជាអ្វី របៀបដំឡើង និងបង្កើត component ដំបូង ម្តងមួយជំហាន។',
  'How Kbach works, how class names are built, states and screen sizes, colors, dark mode.':
    'Kbach ដំណើរការយ៉ាងណា ឈ្មោះ class ផ្គុំយ៉ាងណា ស្ថានភាព ទំហំអេក្រង់ ពណ៌ និង dark mode។',
  'What happens on the web, in React Native and in a plain HTML page, and what each one supports.':
    'Kbach ដំណើរការយ៉ាងណាលើ web, ក្នុង React Native និងក្នុងទំព័រ HTML ធម្មតា ហើយកន្លែងនីមួយៗប្រើអ្វីបានខ្លះ។',
  'Every class, with the CSS it makes, a live preview, and whether it works on React Native.':
    'Class ទាំងអស់ ជាមួយ CSS ដែលបង្កើត ឧទាហរណ៍ផ្ទាល់ និងប្រាប់ថាប្រើបានលើ React Native ឬអត់។',
  'Make it yours in kbach.config.js: your colors, spacing, screen sizes and fonts.':
    'កំណត់តាមចិត្តក្នុង kbach.config.js៖ ពណ៌ គម្លាត ទំហំអេក្រង់ និង font។',
  'Everything the packages export, the build plugin options, the CDN script and the CLI.':
    'អ្វីៗដែល package នីមួយៗ export, ជម្រើសរបស់ build plugin, CDN script និង CLI។',
  'Common mistakes and how to check a page, AI assistants, coming from Tailwind CSS, troubleshooting and FAQ.':
    'កំហុសដែលជួបញឹកញាប់ និងរបៀបពិនិត្យទំព័រ ការប្រើជាមួយ AI, អ្នកមកពី Tailwind CSS, ការដោះស្រាយបញ្ហា និងសំណួរញឹកញាប់។',

  // reference tables (components/ClassTableFrame.tsx)
  'Styles': 'Style',
  'Web only': 'Web only',
  'Does nothing on React Native': 'គ្មានប្រសិទ្ធភាពលើ React Native',
  'None of these classes do anything on React Native.': 'Class ទាំងនេះគ្មានប្រសិទ្ធភាពលើ React Native ទេ។',
  'Show fewer': 'បង្ហាញតិចជាងនេះ',
  'Show all {n} classes': 'បង្ហាញ class ទាំង {n}',

  // the home page's links
  'API': 'API',
  'Start here: what Kbach is, and how to install it': 'ចាប់ផ្តើមនៅទីនេះ៖ Kbach ជាអ្វី និងរបៀបដំឡើងវា',
  'Every class, with its CSS and a live preview': 'Class ទាំងអស់ ជាមួយ CSS និងឧទាហរណ៍ផ្ទាល់',
  'Your colors, spacing and fonts in kbach.config.js': 'ពណ៌ spacing និង fonts របស់អ្នកក្នុង kbach.config.js',
  'React, React Native, the plugins, the CDN script, the CLI': 'React, React Native, plugins, CDN script និង CLI',
  'Try classes in your browser, nothing to install': 'សាកល្បង class ក្នុង browser របស់អ្នក ដោយមិនចាំបាច់ដំឡើងអ្វីទាំងអស់',

  // a page
  'On this page': 'នៅលើទំព័រនេះ',
  'Back to top': 'ត្រឡប់ទៅខាងលើ',
  'Previous': 'មុន',
  'Next': 'បន្ទាប់',
  'Previous and next page': 'ទំព័រមុន និងបន្ទាប់',
  'Page not found': 'រកមិនឃើញទំព័រ',
  "That page doesn't exist, or it moved.": 'ទំព័រនេះមិនមាន ឬបានប្តូរទីតាំងហើយ។',
  'Go to the home page': 'ទៅទំព័រដើម',
  "This page isn't in Khmer yet: here it is in English.": 'ទំព័រនេះមិនទាន់មានជាភាសាខ្មែរនៅឡើយទេ៖ នេះគឺជាកំណែភាសាអង់គ្លេស។',
  'Copy': 'ចម្លង',
  'Copied': 'បានចម្លង',
  'Copy code': 'ចម្លងកូដ',
  'Choose your setup': 'ជ្រើសរើសការរៀបចំរបស់អ្នក',
  'Step': 'ជំហាន',
  'Preview': 'Preview',
  'Code': 'កូដ',
  'Class': 'Class',
  'Properties': 'Properties',
  'Click a swatch to copy its class name. Hover for the hex value.': 'ចុចលើប្រអប់ពណ៌ ដើម្បីចម្លងឈ្មោះពណ៌។ ដាក់ mouse លើវា ដើម្បីមើលតម្លៃ hex។',
  'Copied {cls}': 'បានចម្លង {cls}',

  // the home page
  'Install for': 'ដំឡើងសម្រាប់',
  'New: the playground has an inspector': 'ថ្មី៖ playground មាន inspector ហើយ',
  'Try the playground': 'សាកល្បង playground',
  'One set of classes.': 'class តែមួយឈុត។',
  'Every platform.': 'គ្រប់ platform។',
  'Kbach is a styling engine: you style elements with short class names like p-4 and bg-blue-6. Write them once, and they style React on the web, React Native on iOS and Android, and a plain HTML page.':
    'Kbach ជា styling engine ដែលឱ្យអ្នករចនា element ដោយឈ្មោះ class ខ្លីៗ ដូចជា p-4 និង bg-blue-6។ សរសេរតែម្តង ប្រើបានទាំង React លើ web, React Native លើ iOS និង Android និងទំព័រ HTML ធម្មតា។',
  'Open the playground': 'បើក playground',
  'Works with': 'ដំណើរការជាមួយ',
  'Kbach in numbers': 'Kbach តាមតួលេខ',
  'Rust engine behind every platform': 'Rust engine នៅពីក្រោយគ្រប់ platform',
  'targets: React, React Native, HTML': 'គោលដៅ៖ React, React Native, HTML',
  'colors: 26 families of 12 shades': 'ពណ៌៖ 26 ក្រុម ក្រុមនីមួយៗមាន 12 កម្រិត',
  'JavaScript for styles in the browser, with the build plugin': 'JavaScript សម្រាប់ style ក្នុង browser នៅពេលប្រើ build plugin',
  'Why Kbach': 'ហេតុអ្វីជ្រើសរើស Kbach',
  'The class names you know, wherever your code runs': 'ឈ្មោះ class ដែលអ្នកស្គាល់ នៅគ្រប់កន្លែងដែលកូដរបស់អ្នកដំណើរការ',
  'One engine resolves every class, so a component looks the same on the web and on a phone, and you learn the names once.':
    'Engine តែមួយបំប្លែង class ទាំងអស់ ដូច្នេះ component មើលទៅដូចគ្នាទាំងលើ web និងលើទូរស័ព្ទ ហើយអ្នករៀនឈ្មោះ class តែម្តងគត់។',
  'Build time on the web': 'នៅពេល build លើ web',
  'A Vite or PostCSS plugin scans your source and writes a real kbach.css. className stays a plain string.':
    'Plugin របស់ Vite ឬ PostCSS អានកូដរបស់អ្នក ហើយសរសេរ CSS ចូលឯកសារ kbach.css។ className នៅតែជា string ធម្មតា។',
  'Native without a stylesheet': 'Native ដោយគ្មាន stylesheet',
  'In React Native the same classes become style objects as each element renders, on Android, iOS and Expo.':
    'ក្នុង React Native class ដដែលក្លាយជា style object ពេល element render ទាំងលើ Android, iOS និង Expo។',
  'A script tag is enough': 'Tag script តែមួយគ្រប់គ្រាន់',
  'For a plain HTML page, one script from a CDN styles it in the browser. No bundler, no React.':
    'សម្រាប់ទំព័រ HTML ធម្មតា គ្រាន់តែដាក់ script ពី CDN នោះ browser ដាក់ style ឱ្យទំព័រដោយខ្លួនឯង។ មិនបាច់ bundler មិនបាច់ React។',
  'A palette that lines up': 'តារាងពណ៌ដែលស៊ីគ្នាល្អ',
  '26 color families, 12 shades each, light and dark. Add your own theme colors in kbach.config.js.':
    'ពណ៌ 26 ក្រុម ក្រុមនីមួយៗមាន 12 កម្រិត សម្រាប់ភ្លឺ និងងងឹត។ បន្ថែមពណ៌ theme ផ្ទាល់ខ្លួនរបស់អ្នកក្នុង kbach.config.js។',
  'Help in your editor': 'ជំនួយក្នុង editor របស់អ្នក',
  'The VS Code extension completes classes, shows their CSS on hover and offers the fix for a typo.':
    'VS Code extension ណែនាំ class ពេលវាយ បង្ហាញ CSS ពេល hover និងជួយកែពេលវាយខុស។',
  'Set up in one command': 'រៀបចំដោយប្រើពាក្យបញ្ជាតែមួយ',
  'npx @kbach/cli init installs the package, adds the plugin and imports the CSS. doctor checks a project.':
    'npx @kbach/cli init ដំឡើង package ដាក់ plugin និង import CSS ឱ្យអ្នក។ doctor ពិនិត្យ project ដែលរៀបចំរួច។',
  'How it works': 'របៀបដែលវាដំណើរការ',
  'From a class name to a style, the same way on every platform': 'ពីឈ្មោះ class ទៅជា style តាមរបៀបដូចគ្នានៅគ្រប់ platform',
  'Write class names': 'សរសេរឈ្មោះ class',
  'In className, in clsx() or kb(), or in an HTML class attribute.': 'ក្នុង className ក្នុង clsx() ឬ kb() ឬក្នុង attribute class របស់ HTML។',
  'One engine reads them': 'Engine តែមួយអាន class ទាំងនោះ',
  'The Rust engine parses each class and its variants, with your kbach.config.js theme.':
    'Rust engine បកស្រាយ class និង variant នីមួយៗ ដោយប្រើ theme ក្នុង kbach.config.js របស់អ្នក។',
  'You get styles': 'អ្នកទទួលបាន style',
  'A CSS file on the web, style objects in React Native, a style tag in a plain page.':
    'ឯកសារ CSS លើ web, style object ក្នុង React Native និង tag style ក្នុងទំព័រធម្មតា។',
  'The docs': 'ឯកសារ',
  'Explore the documentation': 'ស្វែងយល់ពីឯកសារ',
  'Start with the introduction, or jump straight to the part you need.': 'ចាប់ផ្តើមពីសេចក្តីផ្តើម ឬលោតទៅផ្នែកដែលអ្នកត្រូវការភ្លាម។',
  '{n} pages': '{n} ទំព័រ',
  'Start with {page}': 'ចាប់ផ្តើមពី {page}',
  'Try it without installing anything': 'សាកល្បងវាដោយមិនចាំបាច់ដំឡើងអ្វីទាំងអស់',
  'The playground runs Kbach in your browser: write HTML with classes, add a script, inspect any element and see the CSS it makes.':
    'Playground ដំណើរការ Kbach ក្នុង browser របស់អ្នក៖ សរសេរ HTML ជាមួយ class បន្ថែម script ពិនិត្យ element ណាមួយ ហើយមើល CSS ដែលវាបង្កើត។',
  'Install Kbach': 'ដំឡើង Kbach',

  // the VS Code extension box (::extension)
  'Completion, hover and diagnostics for Kbach classes in VS Code.': 'Completion, hover និង diagnostics សម្រាប់ class របស់ Kbach ក្នុង VS Code។',
  'Install in VS Code': 'ដំឡើងក្នុង VS Code',

  // callouts (> [!NOTE] in Markdown)
  'Note': 'ចំណាំ',
  'Tip': 'គន្លឹះ',
  'Important': 'សំខាន់',
  'Warning': 'ការព្រមាន',

  // the cards (::cards in Markdown)
  'React (web)': 'React (web)',
  'React Native': 'React Native',
  'Plain HTML': 'HTML ធម្មតា',
  'Colors': 'ពណ៌',
  'CLI': 'CLI',
  'A Vite or PostCSS plugin writes a real CSS file when you build.': 'Vite ឬ PostCSS plugin សរសេរឯកសារ CSS ពិតប្រាកដមួយ នៅពេលអ្នក build។',
  'The same class names become React Native styles, on Android, iOS and Expo.': 'ឈ្មោះ class ដដែលក្លាយជា style របស់ React Native លើ Android, iOS និង Expo។',
  'One script tag from a CDN. No build step and no React.': 'tag script តែមួយពី CDN។ គ្មានការ build និងគ្មាន React។',
  '26 color families with 12 shades each, plus your own theme colors.': 'ពណ៌ 26 ក្រុម ដែលក្រុមនីមួយៗមាន 12 កម្រិត បូកនឹងពណ៌ theme ផ្ទាល់ខ្លួនរបស់អ្នក។',
  'HTML with Kbach classes and a JS or TS script, running live at any device size.': 'HTML ជាមួយ class របស់ Kbach និង script ជា JS ឬ TS ដែលដំណើរការផ្ទាល់ នៅគ្រប់ទំហំឧបករណ៍។',
  'npx @kbach/cli init sets a project up. doctor checks it.': 'npx @kbach/cli init រៀបចំ project មួយ។ doctor ពិនិត្យវា។',

  // Additional Programming & UI Interface Terms
  'Dashboard': 'ផ្ទាំងគ្រប់គ្រង',
  'Settings': 'ការកំណត់',
  'Profile': 'ប្រវត្តិរូប',
  'Account': 'គណនី',
  'Sign in': 'ចូលគណនី',
  'Log in': 'ចូលគណនី',
  'Sign out': 'ចេញពីគណនី',
  'Log out': 'ចេញពីគណនី',
  'Sign up': 'ចុះឈ្មោះ',
  'Register': 'ចុះឈ្មោះ',
  'Password': 'ពាក្យសម្ងាត់',
  'Username': 'ឈ្មោះអ្នកប្រើប្រាស់',
  'Submit': 'ដាក់ស្នើ',
  'Cancel': 'បោះបង់',
  'Save': 'រក្សាទុក',
  'Delete': 'លុប',
  'Edit': 'កែសម្រួល',
  'Update': 'ធ្វើបច្ចុប្បន្នភាព',
  'Loading...': 'កំពុងដំណើរការ...',
  'Error': 'កំហុស',
  'Success': 'ជោគជ័យ',
  'Info': 'ព័ត៌មាន',
  'Filter': 'តម្រង',
  'Sort': 'តម្រៀប',
  'Clear': 'សម្អាត',
  'Reset': 'កំណត់ឡើងវិញ',
  'Download': 'ទាញយក',
  'Upload': 'ផ្ទុកឡើង',
  'Share': 'ចែករំលែក',
  'Details': 'លម្អិត',
  'View all': 'មើលទាំងអស់',
};

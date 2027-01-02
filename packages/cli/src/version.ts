declare const __KBACH_CLI_VERSION__: string | undefined;

/** Written in by tsup at build time (tsup.config.ts); "dev" when run from source, as in tests. */
export const VERSION: string = typeof __KBACH_CLI_VERSION__ === 'string' ? __KBACH_CLI_VERSION__ : 'dev';

/** '@beta' for a beta: npm's `latest` isn't the beta, so a name alone would bring something else. */
export const npmTag = (version: string): string => (version.includes('-beta.') ? '@beta' : '');

/** How to run this CLI: "npx kbach-cli@beta" while it's a beta. */
export const RUN = `npx kbach-cli${npmTag(VERSION)}`;

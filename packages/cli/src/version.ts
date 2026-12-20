declare const __KBACH_CLI_VERSION__: string | undefined;

/** Written in by tsup at build time (tsup.config.ts); "dev" when run from source, as in tests. */
export const VERSION: string = typeof __KBACH_CLI_VERSION__ === 'string' ? __KBACH_CLI_VERSION__ : 'dev';

// Writes dist/html-data.json from the build: the last step of `npm run build`.
import { writeFileSync } from 'node:fs';
import * as react from '../dist/react.mjs';
import * as brands from '../dist/brands.mjs';
import { htmlData } from './htmlData.mjs';

writeFileSync(new URL('../dist/html-data.json', import.meta.url), JSON.stringify(htmlData({ ...react, ...brands })));

import {readFileSync,writeFileSync} from 'node:fs';
import {deskAssets} from '../worker/desktop-assets.js';
const src=readFileSync(new URL('../worker/index.js',import.meta.url),'utf8');
const marker="import {deskAssets} from './desktop-assets.js';";
if(!src.includes(marker))throw Error('Desktop asset import missing');
writeFileSync(new URL('../dist/server/index.js',import.meta.url),src.replace(marker,()=> 'const deskAssets='+JSON.stringify(deskAssets)+';'));

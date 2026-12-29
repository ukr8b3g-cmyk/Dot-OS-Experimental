// Development and tests only. The build embeds exactly these assets in the Worker.
import { readFileSync } from 'node:fs';
export const deskAssets=Object.fromEntries(['index.html','desk.css','desk.js','dusk.svg','hybrid.html','hybrid.js'].map(name=>[
  name,readFileSync(new URL('../desktop/'+name,import.meta.url),'utf8')
]));

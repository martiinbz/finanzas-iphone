import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
const html=await readFile('dist/index.html','utf8');
const worker=await readFile('dist/sw.js','utf8');
const hash=createHash('sha256').update(html).update(worker).digest('hex').slice(0,16);
await writeFile('dist/sw.js',worker.replace('finanzas-shell-v1','finanzas-shell-'+hash));

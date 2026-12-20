import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n');
const code=['engine.mjs','study.mjs','app.js'].map(name=>read(name)
  .replace(/^import \{[^}]+\} from '\.\/engine\.mjs';$/gm,'')
  .replace(/^export function /gm,'function ')).join('\n');
if (/<\/script/i.test(code)) throw Error('Unexpected script terminator');
const notice=read('../README.md').split('\n').find(line=>line.startsWith('> Public data from '));
if(!notice || /[<>]/.test(notice.slice(2))) throw Error('Missing parent project statement');
const html=read('template.html').replace('/* STYLE */',()=>read('style.css'))
  .replace('/* STATEMENT */',()=>notice.slice(2))
  .replace('/* SCRIPTS */',()=>"(() => {\n'use strict';\n"+code+'\n})();');
const target='../web/public/gatefold.html';
if(process.argv.includes('--check')) {
  if(read(target)!==html) throw Error('Run node gatefold/build.mjs to refresh the public page.');
} else {
  mkdirSync(new URL('../web/public/',import.meta.url),{recursive:true});
  writeFileSync(new URL(target,import.meta.url),html);
}

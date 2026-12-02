import { readFile, access } from 'node:fs/promises';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(root, 'dist');
const html = await readFile(path.join(dist, 'index.html'), 'utf8');
for (const match of html.matchAll(/(?:src|href)="(\.\/[^"#]+)"/g)) await access(path.resolve(dist, match[1]));
assert(html.includes("connect-src 'none'"), 'A demonstração deve bloquear conexões de dados.');
const app = await readFile(path.join(dist, 'assets/app.js'), 'utf8');
new vm.Script(app, { filename: 'app.js' });
assert(!/\b(fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB)\s*[.(]/.test(app), 'O protótipo não deve usar APIs remotas ou persistir dados.');
assert(!/https?:\/\//.test(html), 'Não devem existir recursos de terceiros no HTML.');
const context = vm.createContext({ window: {} });
new vm.Script(await readFile(path.join(dist, 'assets/fixtures.js'), 'utf8')).runInContext(context);
const demo = context.window.RTC_DEMO;
for (const mode of ['regular', 'simples']) {
  assert(demo[mode].complete.rows.every(row => !row.error));
  assert(demo[mode].partial.rows.some(row => row.error));
}
assert.equal((await readFile(path.join(dist, 'amostras/nfse-exemplo-demonstrativo.xml'), 'utf8')).trim(), demo.xml.trim());
const pdf = await readFile(path.join(dist, 'amostras/danfse-demonstrativo.pdf'));
assert(pdf.subarray(0, 5).toString() === '%PDF-');
const management=await readFile(path.join(dist,'gestao.html'),'utf8');
for(const match of management.matchAll(/(?:src|href)="(\.\/[^"#]+)"/g))await access(path.resolve(dist,match[1]));
const runtimeContext=vm.createContext({window:{}});
new vm.Script(await readFile(path.join(dist,'assets/runtime.js'),'utf8')).runInContext(runtimeContext);
assert.equal(runtimeContext.window.RTC_RUNTIME.mode,'demo','O runtime estático deve permanecer demonstrativo.');
for(const file of ['management.js','management-csv.js','management-domain.js','management-demo.js','issuance-domain.js','issuance-ui.js']){
  const result=spawnSync(process.execPath,['--check',path.join(dist,'assets',file)],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
}
console.log('Recursos locais, fixtures legadas, runtime demonstrativo e sintaxe da gestão verificados.');

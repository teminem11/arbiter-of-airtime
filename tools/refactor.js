// Mechanical extraction used for this refactor; kept to make the changes auditable.
// Copyright (C) 2026 Leonid V. Postnov. See ../LICENSE.
import fs from 'node:fs';
import { parse } from 'acorn';
import { analyze } from 'eslint-scope';

const sourcePath = process.argv[2];
if (!sourcePath) throw new Error('Pass the path of the original HTML');
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(sourcePath, 'utf8');
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ast = parse(script, { ecmaVersion: 2022, ranges: true });
const scope = analyze(ast, { ecmaVersion: 2022, sourceType: 'script' }).globalScope;
const marker = (text) => script.indexOf(text);
const ranges = [
  ['engine', 0, marker('  const DEMO_CFG')],
  ['examples', marker('  const DEMO_CFG'), marker('  const $')],
  ['session', marker('  const $'), marker('  /* ---------- tabs')],
  ['ui', marker('  /* ---------- tabs'), marker('  /* ---------- sound')],
  ['audio', marker('  /* ---------- sound'), marker('  /* ---------- video tiles')],
  ['ui', marker('  /* ---------- video tiles'), marker('  /* ---------- host: guests')],
  ['network', marker('  /* ---------- host: guests'), marker('  function makeSnap')],
  ['ui', marker('  function makeSnap'), marker('  /* ---------- host networking')],
  ['network', marker('  /* ---------- host networking'), marker('  /* ---------- watchdogs')],
  ['wake', marker('  /* ---------- watchdogs'), marker('  /* ---------- main loop')],
  ['app', marker('  /* ---------- main loop'), marker('  /* ---------- settings')],
  ['config', marker('  /* ---------- settings'), marker('  /* ---------- start')],
  ['app', marker('  /* ---------- start'), script.length],
];
if (ranges.some(([,a,b]) => a < 0 || b < a)) throw new Error('Source markers changed');
const owner = (pos) => ranges.find(([,a,b]) => pos >= a && pos < b)?.[0];
const edits = [];
const exportsByModule = {};
const shared = [];
const shorthands = new Set();
function visit(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'Property' && node.shorthand) shorthands.add(node.value.start);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') visit(value);
  }
}
visit(ast);
for (const variable of scope.variables) {
  const def = variable.defs[0];
  if (!def) continue;
  const module = owner(def.name.start);
  if (['engine','examples'].includes(module)) continue;
  if (variable.name === '$') {
    edits.push([def.parent.start, def.parent.end, '']);
    continue;
  }
  if (def.type === 'FunctionName') {
    (exportsByModule[module] ??= []).push(variable.name);
    for (const ref of variable.references) {
      if (owner(ref.identifier.start) !== module)
        edits.push([ref.identifier.start, ref.identifier.end, `${module === 'app' ? 'actions' : module}.${variable.name}`]);
    }
    continue;
  }
  const cross = module === 'session' || variable.references.some(ref => owner(ref.identifier.start) !== module);
  if (!cross) continue;
  shared.push(variable.name);
  for (const ref of variable.references) {
    if (ref.identifier.start === def.name.start) continue;
    edits.push([ref.identifier.start, ref.identifier.end,
      `${shorthands.has(ref.identifier.start) ? variable.name + ': ' : ''}session.${variable.name}`]);
  }
}
// Rewrite each top-level declaration as separate declarations/assignments so
// mutable cross-module bindings refer to one explicit session object.
for (const node of ast.body) {
  if (node.type !== 'VariableDeclaration' || ['engine','examples'].includes(owner(node.start))) continue;
  const parts = node.declarations.map(d => {
    if (d.id.name === '$') return '';
    const init = d.init ? apply(d.init.start, d.init.end) : 'undefined';
    return shared.includes(d.id.name)
      ? `session.${d.id.name} = ${init};`
      : `${node.kind} ${d.id.name}${d.init ? ` = ${init}` : ''};`;
  });
  const contained = edits.filter(([a,b]) => a >= node.start && b <= node.end);
  for (const e of contained) edits.splice(edits.indexOf(e), 1);
  edits.push([node.start, node.end, parts.join('\n  ')]);
}
function apply(start,end) {
  let s = script.slice(start,end);
  for (const [a,b,v] of edits.filter(([a,b]) => a >= start && b <= end).sort((x,y)=>y[0]-x[0]))
    s = s.slice(0,a-start) + v + s.slice(b-start);
  return s;
}
const notice = '// Copyright (C) 2026 Leonid V. Postnov. See ../LICENSE.\n';
function write(path, value) {
  const url = new URL(path, root);
  fs.mkdirSync(new URL('./',url),{recursive:true});
  fs.writeFileSync(url,value);
}
write('original/arbiter-online-v10.html',html);
write('css/style.css',html.match(/<style>([\s\S]*?)<\/style>/)[1]);
// Deliberately retain the original document mode: adding a doctype would change layout.
write('index.html',html.replace(/<style>[\s\S]*?<\/style>/,'<link rel="stylesheet" href="./css/style.css" />')
  .replace(/<script>[\s\S]*?<\/script>/,'<script type="module" src="./js/app.js"></script>'));
const block = (name) => ranges.filter(([n])=>n===name).map(([,a,b])=>apply(a,b)).join('\n');
write('js/dom.js',notice+'export const $ = (id) => document.getElementById(id);\n');
write('js/engine.js',notice+block('engine')+'\nexport { fmt, buildPlan, Engine, replay };\n');
write('js/examples.js',notice+block('examples')+'\nexport { DEMO_CFG, DEMO_SCRIPT };\n');
write('js/session.js',notice+`import { DEMO_CFG } from './examples.js';\nexport function createSession() {\n  const session = {};\n${block('session')}\n  return session;\n}\n`);
for (const name of ['audio','ui','network','wake','config']) {
  const title = name[0].toUpperCase()+name.slice(1);
  write(`js/${name}.js`, notice+
    `import { $ } from './dom.js';\nimport { Engine, fmt } from './engine.js';\n`+
    `export function create${title}(session, dependencies) {\n`+
    `  const { audio, ui, network, wake, config, actions } = dependencies;\n`+
    block(name)+`\n  return { ${(exportsByModule[name]||[]).join(', ')} };\n}\n`);
}
write('js/app.js',notice+
  `import { $ } from './dom.js';\nimport { Engine } from './engine.js';\nimport { createSession } from './session.js';\n`+
  ['audio','ui','network','wake','config'].map(n=>`import { create${n[0].toUpperCase()+n.slice(1)} } from './${n}.js';`).join('\n')+
  `\nconst session = createSession();\nconst dependencies = { audio: {}, ui: {}, network: {}, wake: {}, config: {}, actions: {} };\n`+
  `const { audio, ui, network, wake, config, actions } = dependencies;\n`+
  ['audio','ui','config','network','wake'].map(n=>`Object.assign(${n}, create${n[0].toUpperCase()+n.slice(1)}(session, dependencies));`).join('\n')+
  `\nObject.assign(actions, { ${(exportsByModule.app||[]).join(', ')} });\n`+block('app'));
write('docs/source-map.json',JSON.stringify({source:sourcePath,sharedState:shared,functions:exportsByModule,ranges},null,2)+'\n');
console.log('Extracted modules; shared bindings:',shared.join(', '));

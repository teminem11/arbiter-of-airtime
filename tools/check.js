import fs from 'node:fs';
import { parse } from 'acorn';
import { analyze } from 'eslint-scope';
const globals = new Set(['Object','document','window','navigator','location','localStorage','sessionStorage','performance','MediaStream','Peer','URLSearchParams','Float32Array','Math','JSON','String','Date','setTimeout','clearTimeout','setInterval']);
globals.add('undefined');
let count = 0;
for (const file of fs.readdirSync(new URL('../js/',import.meta.url))) {
  if (!file.endsWith('.js')) continue;
  const url = new URL('../js/'+file,import.meta.url);
  const ast = parse(fs.readFileSync(url,'utf8'),{ecmaVersion:2022,sourceType:'module',ranges:true});
  for (const node of ast.body) {
    if (node.type === 'ImportDeclaration' && !fs.existsSync(new URL(node.source.value,url)))
      throw new Error(`${file}: missing import ${node.source.value}`);
  }
  const scope = analyze(ast,{ecmaVersion:2022,sourceType:'module'});
  for (const ref of scope.globalScope.through)
    if (!globals.has(ref.identifier.name)) throw new Error(`${file}: unresolved ${ref.identifier.name}`);
  count++;
}
console.log(`${count} application modules: syntax, imports and free references checked.`);

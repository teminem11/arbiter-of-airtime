import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = p => fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('HTML is unchanged except for external CSS and module entry point',()=>{
  const expected=read('original/arbiter-online-v10.html')
    .replace(/<style>[\s\S]*?<\/style>/,'<link rel="stylesheet" href="./css/style.css" />')
    .replace(/<script>[\s\S]*?<\/script>/,'<script type="module" src="./js/app.js"></script>');
  assert.equal(read('index.html'),expected);
});
test('all CSS is retained verbatim',()=>{
  assert.equal(read('css/style.css'),read('original/arbiter-online-v10.html').match(/<style>([\s\S]*?)<\/style>/)[1]);
});

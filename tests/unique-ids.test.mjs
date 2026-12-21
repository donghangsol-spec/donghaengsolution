// 앱 화면(next.html)과 각 화면 스크립트에서 같은 id를 두 곳이 쓰면 버튼이 엉뚱한 화면에 연결되므로 막습니다.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const files = ['next.html', ...readdirSync(new URL('assets/', root)).filter(f => f.endsWith('-ui.js')).map(f => 'assets/' + f)];
const seen = new Map();
for (const f of files) {
  const s = readFileSync(new URL(f, root), 'utf8');
  const inFile = new Map();
  for (const m of s.matchAll(/id="([A-Za-z][\w-]*)"/g)) { if (!seen.has(m[1])) seen.set(m[1], new Set()); seen.get(m[1]).add(f); inFile.set(m[1], (inFile.get(m[1]) || 0) + 1); }
  if (f === 'next.html') { const d = [...inFile].filter(([, n]) => n > 1).map(([k]) => k); assert.deepEqual(d, [], 'next.html 안에 같은 id가 두 번 있습니다'); }
}
const dup = [...seen].filter(([, v]) => v.size > 1).map(([k, v]) => `${k}: ${[...v].join(', ')}`);
assert.deepEqual(dup, [], '같은 id를 여러 파일에서 씁니다');
console.log(`unique ids ok (${seen.size})`);

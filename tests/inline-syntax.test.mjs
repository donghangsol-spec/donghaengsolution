// 화면(html) 안에 직접 쓴 스크립트에 문법 오류가 없는지 검사
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Script } from 'node:vm';
const files = readdirSync(new URL('..', import.meta.url)).filter((f) => f.endsWith('.html'));
let n = 0;
for (const f of files) {
  const s = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  for (const m of s.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    try { new Script(`(async()=>{${m[1]}\n})`); n++; } catch (e) { assert.fail(`${f} 스크립트 문법 오류: ${e.message}`); }
  }
}
console.log(`inline scripts ok (${n})`);

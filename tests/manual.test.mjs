// 앱 왼쪽 메뉴의 모든 화면에 사용 설명서(services/manual.html) 항목이 있는지 확인합니다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync(new URL('../next.html', import.meta.url), 'utf8');
const man = readFileSync(new URL('../services/manual.html', import.meta.url), 'utf8');
const views = [...app.matchAll(/class="nav[^"]*" data-view="([a-z]+)"/g)].map(m => m[1]);
assert.ok(views.length > 10);
const missing = views.filter(v => !man.includes(`class="mn-s" id="${v}"`));
assert.deepEqual(missing, [], '설명서에 없는 화면');
assert.ok(app.includes('id="helpFab"'));
console.log(`manual ok (${views.length} screens)`);

import assert from 'node:assert/strict';
import handler, { buildEduMail } from '../api/edu-notify.js';

const m1 = buildEduMail({ event: 'new', course_title: '나레이션', name: '홍길동', phone: '010', org_name: '', reason: '배우고 싶어요' }, 'https://bokjiedu-web.vercel.app');
assert.match(m1.subject, /수강 신청\] 홍길동 · 나레이션/); assert.match(m1.text, /\/admin\/requests/);
assert.match(buildEduMail({ event: 'result', status: 'approved', course_id: 'c', course_title: 'A', name: 'B' }, 's').subject, /승인됐어요/);
assert.match(buildEduMail({ event: 'result', status: 'rejected', course_id: 'c', course_title: 'A', name: 'B', decision_note: '정원' }, 's').text, /사유: 정원/);

const res = () => { const r = { code: 0, body: null, headers: {} }; r.setHeader = (k, v) => { r.headers[k] = v; }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; return r; };
let r = res(); await handler({ method: 'GET', headers: {} }, r); assert.equal(r.code, 405);
r = res(); await handler({ method: 'POST', headers: {}, body: {} }, r); assert.equal(r.code, 401);
r = res(); await handler({ method: 'POST', headers: { authorization: 'Bearer t', 'x-edu-anon': 'a' }, body: { request_id: 'x', event: 'new' } }, r); assert.equal(r.code, 400);

const calls = []; const realFetch = globalThis.fetch;
process.env.RESEND_API_KEY = 'k'; process.env.EDU_NOTIFY_TO = ''; process.env.CONTACT_FROM_EMAIL = '동행솔루션 <noreply@donghangsolution.co.kr>';
globalThis.fetch = async (url, opt) => { calls.push({ url, body: JSON.parse(opt.body) });
  if (String(url).includes('claim_course_request_notice')) return { ok: true, status: 200, json: async () => ({ event: 'new', course_title: 'A', name: 'B', course_id: 'c' }) };
  return { ok: true, status: 200, json: async () => ({}) }; };
r = res(); await handler({ method: 'POST', headers: { authorization: 'Bearer t', 'x-edu-anon': 'a' }, body: { request_id: '00000000-0000-0000-0000-000000000001', event: 'new', site: 'https://evil.example' } }, r);
assert.equal(r.body.sent, true);
assert.ok(calls[0].url.startsWith('https://qynygxixhnokghglsooc.supabase.co/rest/v1/rpc/'));
const mail = calls.find((c) => String(c.url).includes('resend')).body;
assert.deepEqual(mail.to, ['donghangsol@gmail.com']); assert.equal(mail.from, '복지에듀 <noreply@donghangsolution.co.kr>');
assert.ok(mail.text.includes('https://bokjiedu-web.vercel.app/admin/requests'), '외부 주소는 무시');
globalThis.fetch = realFetch;
console.log('edu-notify ok');

// 대기 수급자(신규 상담·입소 대기) 관리 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const STATUS = ['대기', '상담중', '이용확정', '취소'];
  const SERVICES = ['방문요양', '방문목욕', '방문간호', '주야간보호', '단기보호', '복지용구', '시설(요양원)', '기타'];
  const GRADES = ['1등급', '2등급', '3등급', '4등급', '5등급', '인지지원등급', '등급외', '신청 중', '모름'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RRN = /\d{6}\s*-?\s*[1-8]\d{6}/;
  function age(f, today) {
    if (f.birth_date) { const [y, m, d] = f.birth_date.split('-').map(Number), [ty, tm, td] = today.split('-').map(Number); return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0); }
    return f.age ? Number(f.age) : null;
  }
  function validate(f, today) {
    const e = [];
    if (!f.received_on) e.push('접수일을 넣어 주세요.');
    if (!String(f.name || '').trim() && !String(f.applicant || '').trim()) e.push('수급자 이름이나 신청자 이름 중 하나는 적어 주세요.');
    if (!STATUS.includes(f.status)) e.push('상태를 골라 주세요.');
    if (f.age && !(Number(f.age) >= 1 && Number(f.age) <= 120)) e.push('나이는 1~120 사이로 적어 주세요.');
    if (f.next_contact && f.received_on && f.next_contact < f.received_on) e.push('다음 연락일이 접수일보다 빠릅니다.');
    if (RRN.test(Object.values(f).join(' '))) e.push('주민등록번호로 보이는 값이 있습니다. 지워 주세요.');
    return e;
  }
  // 대기 순번: 상태가 '대기'·'상담중'인 사람을 접수일(같으면 등록순) 기준으로 번호 매김
  function withQueue(rows) {
    const live = rows.filter(r => r.data?.status === '대기' || r.data?.status === '상담중').sort((a, b) => (a.record_date || '').localeCompare(b.record_date || '') || String(a.created_at || '').localeCompare(String(b.created_at || '')));
    const q = new Map(live.map((r, i) => [r.id, i + 1]));
    return rows.map(r => ({ ...r, queue: q.get(r.id) || null }));
  }
  function filter(rows, f) {
    const s = String(f.q || '').trim();
    return rows.filter(r => (!f.from || r.record_date >= f.from) && (!f.to || r.record_date <= f.to) && (!f.status || r.data?.status === f.status) && (!s || [r.data?.name, r.data?.applicant, r.data?.phone].some(v => String(v || '').includes(s))))
      .sort((a, b) => (a.queue || 9999) - (b.queue || 9999) || (b.record_date || '').localeCompare(a.record_date || ''));
  }
  function followUps(rows, today) { return rows.filter(r => (r.data?.status === '대기' || r.data?.status === '상담중') && r.data?.next_contact && r.data.next_contact <= today); }
  // 수급자 목록으로 옮길 때 쓰는 값 (recipients 표 제약에 맞춤)
  function toRecipient(d) {
    const svc = ['방문요양', '방문목욕', '방문간호', '주야간보호', '단기보호', '복지용구', '기타'].includes(d.service) ? d.service : d.service === '시설(요양원)' || !d.service ? null : '기타';
    const grade = ['1등급', '2등급', '3등급', '4등급', '5등급', '인지지원등급', '등급외'].includes(d.grade) ? d.grade : null;
    const o = { name: String(d.name || '').trim().slice(0, 50), gender: ['남', '여'].includes(d.gender) ? d.gender : null, birth_date: d.birth_date || null, care_grade: grade, primary_service: svc, status: '대기', phone: d.recipient_phone || null, address: d.address ? String(d.address).slice(0, 200) : null, guardian_name: d.applicant || null, guardian_relation: d.relation || null, guardian_phone: d.phone || null, note: d.memo ? ('대기 접수에서 옮김: ' + d.memo).slice(0, 1000) : '대기 접수에서 옮김' };
    if (d.service === '시설(요양원)') o.care_setting = '시설';
    return o;
  }
  function printList(rows, org, period, today) {
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>대기 수급자 목록</title><style>body{font-family:'Malgun Gothic',sans-serif;margin:20px;font-size:12px}h2{text-align:center;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border:1px solid #333;padding:5px;text-align:center}th{background:#eee}td.l{text-align:left}@page{size:A4 landscape}@media print{button{display:none}}</style></head><body><button onclick="print()">인쇄</button><h2>대기 수급자 목록</h2><div style="text-align:center">${esc(org || '')} · 접수일 ${esc(period || '전체')} · 출력일 ${esc(today)}</div>
<table><thead><tr><th>번호</th><th>상태</th><th>대기순번</th><th>접수일</th><th>접수자</th><th>신청자(관계)</th><th>연락처</th><th>수급자</th><th>성별</th><th>나이</th><th>희망 서비스</th><th>등급</th><th>주소</th><th>참고</th><th>다음 연락</th></tr></thead><tbody>${rows.map((r, i) => { const d = r.data || {}; return `<tr><td>${i + 1}</td><td>${esc(d.status)}</td><td>${r.queue || ''}</td><td>${esc(r.record_date)}</td><td>${esc(r.receiver || '')}</td><td>${esc(d.applicant || '')}${d.relation ? `(${esc(d.relation)})` : ''}</td><td>${esc(d.phone || '')}</td><td>${esc(d.name || '')}</td><td>${esc(d.gender || '')}</td><td>${r.age ?? ''}</td><td>${esc(d.service || '')}</td><td>${esc(d.grade || '')}</td><td class="l">${esc(d.address || '')}</td><td class="l">${esc(d.memo || '')}</td><td>${esc(d.next_contact || '')}</td></tr>`; }).join('') || '<tr><td colspan="15">대기자가 없습니다.</td></tr>'}</tbody></table></body></html>`;
  }
  root.DHWaitlist = { STATUS, SERVICES, GRADES, age, validate, withQueue, filter, followUps, toRecipient, printList };
})(globalThis);

// 재가 상태변화기록지(요양보호사 주 1회) 점검 모듈 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const AREAS = ['신체', '인지', '정서·감정', '식사(영양)', '배설', '피부', '수면', '기타'];
  const LEVELS = ['변화 없음', '좋아짐', '나빠짐'];
  const NOTES = ['병원동행', '건강상태 변화', '특이행동', '낙상·사고', '입원·퇴원', '기타'];
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  function addDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

  // 저장 전 확인: 상태 → 제공한 서비스 → 반응·결과 순서로 구체적으로
  function validate(r) {
    if (!D(r.date)) return { error: '작성일을 입력하세요.', warns: [] };
    if (!r.caregiver_id) return { error: '작성한 요양보호사를 고르세요.', warns: [] };
    const obs = (r.obs || []).filter(o => o.area && (o.level || String(o.text || '').trim()));
    if (!obs.length) return { error: '관찰한 영역을 한 가지 이상 적으세요(신체·인지·정서·식사·배설·피부 등).', warns: [] };
    if (!String(r.service || '').trim()) return { error: '상태에 따라 제공한 서비스 내용을 적으세요.', warns: [] };
    if (!String(r.result || '').trim()) return { error: '수급자의 반응과 결과를 적으세요.', warns: [] };
    const warns = [];
    if (obs.some(o => o.level === '나빠짐') && !r.report) warns.push('나빠진 영역이 있습니다. 관리자(사회복지사)에게 알렸는지 체크하세요.');
    if (obs.some(o => o.level && o.level !== '변화 없음' && !String(o.text || '').trim())) warns.push('좋아지거나 나빠진 영역은 무엇이 어떻게 바뀌었는지 구체적으로 적으세요.');
    if ((r.notes || []).length && !String(r.note_text || '').trim()) warns.push('특이사항을 골랐으면 내용(경과 포함)을 적으세요.');
    if (!r.signed) warns.push('요양보호사 서명을 받았는지 확인하세요.');
    return { error: null, warns };
  }
  // 수급자 경고. since: 점검을 시작한 날(기록을 처음 쓴 날). serviceDates: 그 수급자의 서비스 날짜 목록
  function alerts(recId, records, serviceDates, today, since) {
    const out = [], mine = records.filter(x => x.recipient_id === recId).sort((a, b) => b.record_date.localeCompare(a.record_date));
    const last = mine[0]?.record_date || null, from = last || since;
    if (from) {
      const firstAfter = serviceDates.filter(d => d > (last || addDays(since, -1)) && d <= today).sort()[0];
      if (firstAfter) {
        const gap = days(firstAfter, today);
        if (gap >= 7) out.push({ level: 'red', text: last ? `상태변화기록 ${days(last, today)}일째 없음(7일 넘음)` : '서비스는 했는데 상태변화기록이 없음' });
        else if (gap >= 5) out.push({ level: 'amber', text: `${addDays(firstAfter, 6).slice(5)}까지 상태변화기록 작성` });
      }
    }
    mine.filter(x => x.data?.report && !String(x.data?.action || '').trim()).slice(0, 3).forEach(x => out.push({ level: 'amber', text: `${x.record_date.slice(5)} 보고 건 관리자 조치 기록 필요` }));
    if (mine[0] && !mine[0].data?.signed) out.push({ level: 'brown', text: `${mine[0].record_date.slice(5)} 기록 서명 확인` });
    return out;
  }
  // 최근 기록과 비교해 계속 나빠지는 영역(2번 연속)
  function trend(recId, records) {
    const mine = records.filter(x => x.recipient_id === recId).sort((a, b) => b.record_date.localeCompare(a.record_date)).slice(0, 2);
    if (mine.length < 2) return [];
    const bad = r => new Set((r.data?.obs || []).filter(o => o.level === '나빠짐').map(o => o.area));
    const a = bad(mine[0]), b = bad(mine[1]);
    return [...a].filter(x => b.has(x));
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nl = s => esc(s).replace(/\n/g, '<br>');
  function buildPrint(list, ctx) {
    const { rec = {}, empName = () => '', company = {}, period = '' } = ctx || {};
    const rows = [...list].sort((a, b) => a.record_date.localeCompare(b.record_date)).map(x => {
      const d = x.data || {};
      return `<tr><td>${esc(x.record_date)}</td><td>${(d.obs || []).map(o => `<b>${esc(o.area)}</b>${o.level ? ` (${esc(o.level)})` : ''} ${esc(o.text || '')}`).join('<br>')}</td><td>${nl(d.service)}</td><td>${nl(d.result)}</td><td>${(d.notes || []).map(esc).join(', ')}${d.note_text ? '<br>' + nl(d.note_text) : ''}${d.action ? `<br><i>조치: ${nl(d.action)}</i>` : ''}</td><td>${esc(empName(d.caregiver_id))}<br>${d.signed ? '(서명)' : ''}</td></tr>`;
    }).join('');
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>상태변화기록지 ${esc(rec.name || '')}</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;color:#111;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 4px}.sub{display:flex;justify-content:space-between;margin:0 0 6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:5px;vertical-align:top}th{background:#eef2f7}tr{page-break-inside:avoid}</style></head><body>
<h1>상태변화기록지</h1><div class="sub"><span>수급자: <b>${esc(rec.name || '')}</b> ${esc(rec.care_grade || '')}</span><span>${esc(period)} · ${esc(company.name || '')}</span></div>
<table><thead><tr><th style="width:9%">작성일</th><th style="width:25%">수급자 상태 (영역별 관찰)</th><th style="width:20%">제공한 서비스</th><th style="width:18%">반응·결과</th><th style="width:18%">특이사항·조치</th><th style="width:10%">요양보호사</th></tr></thead><tbody>${rows || '<tr><td colspan="6">기록이 없습니다.</td></tr>'}</tbody></table></body></html>`;
  }
  root.DHStatusChange = { AREAS, LEVELS, NOTES, validate, alerts, trend, buildPrint, addDays };
})(globalThis);

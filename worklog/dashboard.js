// =====================================================================
// 동행솔루션 — 확인할 일(경고 알림) · 어르신별 현황(대시보드)
//
// 서버에 새 표를 만들지 않고, 이미 있는 3개 표만 "읽어서" 계산한다.
//   - care_plans          (계획서: 수급자·방문 일정·작성일)
//   - worklog_records     (요양보호사가 전송한 방문 기록)
//   - monitoring_records  (사회복지사 모니터링 방문 기록)
// 이 화면은 읽기만 하고 아무것도 저장·수정하지 않는다 → 기존 데이터에 영향 없음.
//
// 참고: 아이퀘스트 "얼마에요"의 '예산 초과 사전 경고' 아이디어를
//       장기요양 현장 업무(기록 누락·계획서 재작성 시기 등)에 맞게 바꾼 것.
// =====================================================================

// ---- 기준값 (센터 방침에 맞게 숫자만 바꾸면 된다) --------------------
const MISSED_LOOKBACK_DAYS = 14;   // 최근 며칠 동안의 기록 누락을 찾을지
const PLAN_REVIEW_MONTHS = 12;     // 계획서 작성(동의)일로부터 몇 개월 뒤를 재작성 시기로 볼지
const PLAN_REVIEW_WARN_DAYS = 30;  // 재작성 시기 며칠 전부터 미리 알려줄지
const LIST_PREVIEW = 5;            // 알림 카드마다 처음에 보여줄 줄 수
// ---------------------------------------------------------------------

const DAY_LABEL_BY_JS_DAY = ["일", "월", "화", "수", "목", "금", "토"];

let currentOrg = null;
let tab = "alerts";          // 'alerts' | 'clients'
let selectedClientId = null; // 어르신별 현황에서 상세로 연 수급자
let searchText = "";
let expanded = {};           // 알림 카드 '더 보기' 상태
let DATA = null;             // { plans, worklogs, monitorings, computed }

// ---------------------------------------------------------------------
// 작은 도구들
// ---------------------------------------------------------------------
function pad2(n) { return String(n).padStart(2, "0"); }
function localDateStr(d) {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}
function parseDate(str) {               // "YYYY-MM-DD" → 현지 자정 Date
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate() + n); return d; }
function addMonths(date, n) { const d = new Date(date); d.setMonth(d.getMonth() + n); return d; }
function daysBetween(a, b) { return Math.round((parseDate(localDateStr(b)) - parseDate(localDateStr(a))) / 86400000); }
function fmtKDate(str) {
  if (!str) return "-";
  const d = parseDate(str.slice(0, 10));
  return `${d.getMonth() + 1}/${d.getDate()}(${DAY_LABEL_BY_JS_DAY[d.getDay()]})`;
}
// 이름 등에 < > 같은 글자가 있어도 화면이 깨지지 않도록
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// ---------------------------------------------------------------------
// 서버에서 읽어오기
// ---------------------------------------------------------------------
async function loadAll() {
  const today = new Date();
  // 지난달 1일부터 읽는다 — 이번 달 현황 + 최근 14일 누락 + '마지막 방문일' 계산용
  const from = localDateStr(new Date(today.getFullYear(), today.getMonth() - 1, 1));

  const [plansRes, logsRes, monRes] = await Promise.all([
    supabase.from("care_plans")
      .select("id, client_name, grade, assigned_caregiver, schedule_blocks, short_term_goals, long_term_goal, service_items, recipient_sig_path, sw_sig_path, consent_date, created_at, updated_at")
      .eq("org_id", currentOrg.orgId),
    supabase.from("worklog_records")
      .select("id, client_id, visit_date, start_tag, end_tag, auto_extension, worker_name, sw_review_name")
      .eq("org_id", currentOrg.orgId)
      .gte("visit_date", from)
      .order("visit_date", { ascending: false }),
    supabase.from("monitoring_records")
      .select("id, client_id, visited_at, status, writer_name, confirmer_name")
      .eq("org_id", currentOrg.orgId)
      .order("visited_at", { ascending: false })
  ]);

  const errors = [plansRes, logsRes, monRes].filter(r => r.error).map(r => r.error.message);
  if (errors.length) throw new Error(errors.join(" / "));

  const plans = (plansRes.data || []).map(p => ({
    id: p.id,
    name: p.client_name || "(이름 미입력)",
    grade: p.grade || "-",
    caregiver: p.assigned_caregiver || "",
    blocks: (p.schedule_blocks || []).filter(b => b && b.days && b.days.length && b.start && b.end),
    raw: p,
    consentDate: p.consent_date || null,
    // 계획서를 처음 등록한 날 이전은 '누락'으로 세지 않는다 (가짜 경고 방지)
    startDate: p.created_at ? localDateStr(p.created_at) : null
  }));

  return { plans, worklogs: logsRes.data || [], monitorings: monRes.data || [] };
}

// ---------------------------------------------------------------------
// 계산
// ---------------------------------------------------------------------
function blockOn(plan, dateStr) {
  const label = DAY_LABEL_BY_JS_DAY[parseDate(dateStr).getDay()];
  return plan.blocks.find(b => b.days.includes(label)) || null;
}

function isPlanIncomplete(raw) {
  const shortGoals = raw.short_term_goals || [];
  const items = raw.service_items || [];
  const blocks = raw.schedule_blocks || [];
  const hasGoals = raw.long_term_goal && shortGoals.some(g => g && String(g).trim());
  const hasItems = items.some(s => s.category && s.item && s.method && s.minutes && s.frequency);
  const hasSchedule = blocks.some(s => s.days && s.days.length && s.start && s.end);
  const hasSign = raw.recipient_sig_path && raw.sw_sig_path;
  return !(hasGoals && hasItems && hasSchedule && hasSign);
}

function compute({ plans, worklogs, monitorings }) {
  const now = new Date();
  const todayStr = localDateStr(now);
  const monthStart = localDateStr(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = localDateStr(new Date(now.getFullYear(), now.getMonth() + 1, 0));

  // 기록 빠르게 찾기: "수급자id|날짜" → 기록
  const logKey = {};
  worklogs.forEach(w => { logKey[w.client_id + "|" + w.visit_date] = w; });

  const missed = [];        // 기록 누락
  const incomplete = [];    // 계획서 작성 미완료
  const review = [];        // 계획서 재작성 시기
  const noMonitoring = [];  // 이번 달 모니터링 없음
  const perClient = {};

  plans.forEach(p => {
    // --- 최근 N일 기록 누락 (오늘은 아직 방문 중일 수 있으니 어제까지만) ---
    for (let i = MISSED_LOOKBACK_DAYS; i >= 1; i--) {
      const ds = localDateStr(addDays(now, -i));
      if (p.startDate && ds < p.startDate) continue;
      const b = blockOn(p, ds);
      if (b && !logKey[p.id + "|" + ds]) {
        missed.push({ clientId: p.id, name: p.name, date: ds, time: `${b.start}~${b.end}`, caregiver: p.caregiver });
      }
    }

    // --- 이번 달 예정/완료/누락 ---
    let scheduled = 0, done = 0, missedCnt = 0, upcoming = 0;
    for (let ds = monthStart; ds <= monthEnd; ds = localDateStr(addDays(parseDate(ds), 1))) {
      if (p.startDate && ds < p.startDate) continue;
      if (!blockOn(p, ds)) continue;
      scheduled++;
      if (logKey[p.id + "|" + ds]) done++;
      else if (ds < todayStr) missedCnt++;
      else upcoming++;
    }

    // --- 계획서 상태 ---
    const isIncomplete = isPlanIncomplete(p.raw);
    if (isIncomplete) incomplete.push({ clientId: p.id, name: p.name });

    let reviewInfo = null;
    if (p.consentDate) {
      const due = addMonths(parseDate(p.consentDate), PLAN_REVIEW_MONTHS);
      const left = daysBetween(now, due);
      if (left <= PLAN_REVIEW_WARN_DAYS) {
        reviewInfo = { due: localDateStr(due), left };
        review.push({ clientId: p.id, name: p.name, consentDate: p.consentDate, ...reviewInfo });
      }
    }

    // --- 모니터링 ---
    const mons = monitorings.filter(m => m.client_id === p.id);
    const lastMon = mons[0] || null;
    const monThisMonth = mons.some(m => localDateStr(m.visited_at) >= monthStart);
    if (!monThisMonth && p.blocks.length) noMonitoring.push({ clientId: p.id, name: p.name, last: lastMon ? localDateStr(lastMon.visited_at) : null });

    const logs = worklogs.filter(w => w.client_id === p.id);
    const weekly = p.blocks.reduce((sum, b) => sum + b.days.length, 0);

    perClient[p.id] = {
      plan: p, scheduled, done, missed: missedCnt, upcoming, weekly,
      lastVisit: logs[0] ? logs[0].visit_date : null,
      lastMon: lastMon ? localDateStr(lastMon.visited_at) : null,
      monThisMonth, isIncomplete, reviewInfo,
      recentMissed: 0, logs, mons
    };
  });

  missed.forEach(m => { perClient[m.clientId].recentMissed++; });
  missed.sort((a, b) => (a.date < b.date ? 1 : -1));          // 최근 날짜 먼저
  review.sort((a, b) => a.left - b.left);                        // 급한 것 먼저

  // --- 기록 기준 알림 ---
  const nameOf = id => (perClient[id] ? perClient[id].plan.name : "(삭제된 계획서)");
  const swPending = worklogs.filter(w => !w.sw_review_name)
    .map(w => ({ name: nameOf(w.client_id), date: w.visit_date, worker: w.worker_name }));
  const monPending = monitorings.filter(m => m.status !== "확인완료")
    .map(m => ({ name: nameOf(m.client_id), date: localDateStr(m.visited_at), writer: m.writer_name, confirmer: m.confirmer_name }));
  const extensions = worklogs.filter(w => w.auto_extension && w.visit_date >= monthStart)
    .map(w => ({ name: nameOf(w.client_id), date: w.visit_date, over: w.auto_extension.overMinutes, worker: w.worker_name }));

  return { todayStr, missed, incomplete, review, noMonitoring, swPending, monPending, extensions, perClient };
}

// ---------------------------------------------------------------------
// 화면: 확인할 일
// ---------------------------------------------------------------------
function alertCard(key, level, title, hint, items, rowFn, action) {
  if (!items.length) return "";
  const open = expanded[key];
  const shown = open ? items : items.slice(0, LIST_PREVIEW);
  const rest = items.length - shown.length;
  return `
    <div class="card alert alert--${level}">
      <p class="card__title">${title} <span class="count count--${level}">${items.length}건</span></p>
      <p class="card__hint">${hint}</p>
      ${shown.map(rowFn).join("")}
      ${rest > 0 ? `<p class="more"><a href="#" onclick="expanded['${key}']=true;render();return false;" style="color:var(--accent);">${rest}건 더 보기</a></p>` : ""}
      ${action ? `<div style="margin-top:10px;">${action}</div>` : ""}
    </div>`;
}

function renderAlerts() {
  const c = DATA.computed;
  const urgent = c.missed.length;
  const todo = c.incomplete.length + c.review.length + c.swPending.length + c.monPending.length;
  const clientsCount = Object.keys(c.perClient).length;

  const summary = `
    <div class="summary">
      <div class="sum ${urgent ? "sum--danger" : "sum--ok"}"><div class="sum__num">${urgent}</div><div class="sum__label">기록 누락</div></div>
      <div class="sum ${todo ? "sum--warn" : "sum--ok"}"><div class="sum__num">${todo}</div><div class="sum__label">처리할 일</div></div>
      <div class="sum"><div class="sum__num">${clientsCount}</div><div class="sum__label">관리 중 어르신</div></div>
    </div>`;

  const cards = [
    alertCard("missed", "danger", "방문 기록 누락",
      `계획서상 방문일인데 요양보호사 기록이 전송되지 않은 날입니다 (최근 ${MISSED_LOOKBACK_DAYS}일, 어제까지). 실제로 방문했는지 확인하세요.`,
      c.missed,
      m => `<div class="row"><div>${esc(m.name)} <span class="row__meta">${fmtKDate(m.date)} ${esc(m.time)}${m.caregiver ? " · " + esc(m.caregiver) : ""}</span></div>
            <button class="btn btn--ghost btn--sm" onclick="openClient('${m.clientId}')">어르신 보기</button></div>`,
      `<button class="btn btn--ghost btn--block" onclick="location.href='calendar.html'">완료 현황 달력에서 보기</button>`),

    alertCard("review", "warn", "계획서 재작성 시기",
      `계획서 작성(동의)일로부터 ${PLAN_REVIEW_MONTHS}개월이 되었거나 ${PLAN_REVIEW_WARN_DAYS}일 안에 도래합니다. 인정유효기간·등급 변경 여부도 함께 확인하세요.`,
      c.review,
      r => `<div class="row"><div>${esc(r.name)} <span class="row__meta">작성 ${esc(r.consentDate)} → ${r.left < 0 ? `<b style="color:var(--danger);">${-r.left}일 지남</b>` : `${r.left}일 남음`}</span></div>
            <button class="btn btn--ghost btn--sm" onclick="location.href='care-plan.html'">계획서로</button></div>`),

    alertCard("incomplete", "warn", "작성이 덜 된 계획서",
      "목표·급여항목·방문 일정·서명 중 빠진 것이 있습니다. 이대로면 요양보호사 앱에서 체크할 항목이 부족할 수 있어요.",
      c.incomplete,
      p => `<div class="row"><div>${esc(p.name)}</div>
            <button class="btn btn--ghost btn--sm" onclick="location.href='care-plan.html'">계획서로</button></div>`),

    alertCard("swPending", "warn", "업무수행일지 확인 대기",
      "요양보호사가 보낸 기록 중 사회복지사 확인 서명이 아직 없는 건입니다 (지난달 1일 이후).",
      c.swPending,
      w => `<div class="row"><div>${esc(w.name)} <span class="row__meta">${fmtKDate(w.date)} · 작성 ${esc(w.worker || "-")}</span></div></div>`,
      `<button class="btn btn--ghost btn--block" onclick="location.href='worklog-review.html'">업무수행일지 확인하러 가기</button>`),

    alertCard("monPending", "warn", "모니터링 기록 확인 대기",
      "확인자(센터장 등)의 확인 처리가 아직 안 된 모니터링 기록입니다.",
      c.monPending,
      m => `<div class="row"><div>${esc(m.name)} <span class="row__meta">${fmtKDate(m.date)} · 확인자 ${esc(m.confirmer || "-")}</span></div></div>`,
      `<button class="btn btn--ghost btn--block" onclick="location.href='monitoring.html'">모니터링 기록으로</button>`),

    alertCard("noMonitoring", "info", "이번 달 모니터링 기록 없음",
      "방문 일정이 있는데 이번 달 모니터링 방문 기록이 없는 어르신입니다. 센터의 모니터링 주기에 맞춰 확인하세요.",
      c.noMonitoring,
      n => `<div class="row"><div>${esc(n.name)} <span class="row__meta">마지막 ${n.last ? fmtKDate(n.last) : "기록 없음"}</span></div>
            <button class="btn btn--ghost btn--sm" onclick="location.href='monitoring.html'">기록하기</button></div>`),

    alertCard("extensions", "info", "이번 달 30분 자동연장 발생",
      "종료 태그가 늦어 30분 연장 처리된 방문입니다. 반복되는 어르신·요양보호사는 일정 조정을 검토하세요.",
      c.extensions,
      e => `<div class="row"><div>${esc(e.name)} <span class="row__meta">${fmtKDate(e.date)} · ${e.over || "?"}분 지체 · ${esc(e.worker || "-")}</span></div></div>`)
  ].join("");

  const clear = cards.trim() ? "" : `<div class="card all-clear">확인할 일이 없습니다. 모두 잘 처리되고 있어요.</div>`;
  return summary + cards + clear +
    `<p style="font-size:12px;color:var(--ink-soft);text-align:center;">기준일 ${DATA.computed.todayStr} · 화면을 새로고침하면 최신 내용으로 다시 계산됩니다.</p>`;
}

// ---------------------------------------------------------------------
// 화면: 어르신별 현황
// ---------------------------------------------------------------------
function clientFlags(s) {
  const f = [];
  if (s.recentMissed) f.push(`<span class="flag flag--danger">누락 ${s.recentMissed}</span>`);
  if (s.isIncomplete) f.push(`<span class="flag flag--warn">작성 필요</span>`);
  if (s.reviewInfo) f.push(`<span class="flag flag--warn">재작성 ${s.reviewInfo.left < 0 ? "지남" : "D-" + s.reviewInfo.left}</span>`);
  if (!s.monThisMonth && s.plan.blocks.length) f.push(`<span class="flag flag--warn">모니터링 필요</span>`);
  if (!f.length) f.push(`<span class="flag flag--ok">정상</span>`);
  return f.join("");
}

function progressBar(s) {
  if (!s.scheduled) return `<p class="bar-legend" style="margin-top:8px;">이번 달 예정된 방문이 없습니다.</p>`;
  const pct = n => (n / s.scheduled * 100).toFixed(1) + "%";
  return `
    <div class="bar"><div class="bar__done" style="width:${pct(s.done)}"></div><div class="bar__missed" style="width:${pct(s.missed)}"></div></div>
    <div class="bar-legend">이번 달 예정 ${s.scheduled}회 · 완료 ${s.done} · 누락 ${s.missed} · 남음 ${s.upcoming}</div>`;
}

function renderClientList() {
  const all = Object.values(DATA.computed.perClient);
  if (!all.length) return `<div class="card">등록된 계획서가 없습니다. 계획서를 먼저 만들어주세요.</div>`;

  // 문제가 많은 어르신이 위로 오도록 정렬
  const score = s => s.recentMissed * 10 + (s.isIncomplete ? 3 : 0) + (s.reviewInfo ? 3 : 0) + (!s.monThisMonth && s.plan.blocks.length ? 1 : 0);
  const q = searchText.trim();
  const list = all
    .filter(s => !q || s.plan.name.includes(q) || (s.plan.caregiver || "").includes(q))
    .sort((a, b) => score(b) - score(a) || a.plan.name.localeCompare(b.plan.name, "ko"));

  return `
    <input class="search" placeholder="어르신 또는 요양보호사 이름으로 찾기" value="${esc(searchText)}"
      oninput="searchText=this.value;renderSoon();" />
    ${list.map(s => `
      <div class="card client-card" onclick="openClient('${s.plan.id}')">
        <div class="client-card__top">
          <div>
            <div class="client-card__name">${esc(s.plan.name)}</div>
            <div class="client-card__meta">${esc(s.plan.grade)} · 담당 ${esc(s.plan.caregiver || "미지정")} · 주 ${s.weekly}회</div>
          </div>
          <div class="flags">${clientFlags(s)}</div>
        </div>
        ${progressBar(s)}
      </div>`).join("") || `<div class="card">검색 결과가 없습니다.</div>`}`;
}

function renderClientDetail() {
  const s = DATA.computed.perClient[selectedClientId];
  if (!s) { selectedClientId = null; return renderClientList(); }
  const p = s.plan;
  const schedule = p.blocks.length
    ? p.blocks.map(b => `${b.days.join("·")} ${b.start}~${b.end}`).join("<br/>")
    : "방문 일정 없음";

  const missedRows = DATA.computed.missed.filter(m => m.clientId === p.id);
  const logRows = s.logs.slice(0, 10).map(w => `
    <div class="row"><div>${fmtKDate(w.visit_date)} <span class="row__meta">
      ${w.start_tag ? new Date(w.start_tag).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false }) : "-"}~${w.end_tag ? new Date(w.end_tag).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false }) : "-"}
      · ${esc(w.worker_name || "-")}${w.auto_extension ? " · 30분 연장" : ""}</span></div>
      <span class="flag ${w.sw_review_name ? "flag--ok" : "flag--warn"}">${w.sw_review_name ? "확인 완료" : "확인 대기"}</span></div>`).join("");
  const monRows = s.mons.slice(0, 5).map(m => `
    <div class="row"><div>${fmtKDate(localDateStr(m.visited_at))} <span class="row__meta">작성 ${esc(m.writer_name || "-")}</span></div>
      <span class="flag ${m.status === "확인완료" ? "flag--ok" : "flag--warn"}">${m.status === "확인완료" ? "확인 완료" : "확인 대기"}</span></div>`).join("");

  return `
    <button class="btn btn--ghost btn--sm" style="margin-bottom:12px;" onclick="closeClient()">‹ 어르신 목록</button>

    <div class="card">
      <div class="client-card__top">
        <div>
          <div class="client-card__name">${esc(p.name)}</div>
          <div class="client-card__meta">${esc(p.grade)}</div>
        </div>
        <div class="flags">${clientFlags(s)}</div>
      </div>
      ${progressBar(s)}
    </div>

    <div class="card">
      <p class="card__title">계획서</p>
      <div class="kv-grid">
        <div><b>담당 요양보호사</b>${esc(p.caregiver || "미지정")}</div>
        <div><b>방문 일정 (주 ${s.weekly}회)</b>${schedule}</div>
        <div><b>작성(동의)일</b>${esc(p.consentDate || "-")}</div>
        <div><b>재작성 기준일</b>${p.consentDate ? localDateStr(addMonths(parseDate(p.consentDate), PLAN_REVIEW_MONTHS)) : "-"}</div>
        <div><b>마지막 방문 기록</b>${s.lastVisit ? fmtKDate(s.lastVisit) : "최근 기록 없음"}</div>
        <div><b>마지막 모니터링</b>${s.lastMon ? fmtKDate(s.lastMon) : "기록 없음"}</div>
      </div>
      <button class="btn btn--ghost btn--block" style="margin-top:12px;" onclick="location.href='care-plan.html'">계획서 목록에서 수정하기</button>
    </div>

    ${missedRows.length ? `
    <div class="card alert alert--danger">
      <p class="card__title">기록 누락 <span class="count count--danger">${missedRows.length}건</span></p>
      ${missedRows.map(m => `<div class="row"><div>${fmtKDate(m.date)} <span class="row__meta">${esc(m.time)}</span></div></div>`).join("")}
    </div>` : ""}

    <div class="card">
      <p class="card__title">최근 방문 기록</p>
      ${logRows || `<p class="card__hint">지난달 1일 이후 전송된 기록이 없습니다.</p>`}
      <button class="btn btn--ghost btn--block" style="margin-top:10px;" onclick="location.href='worklog-review.html'">업무수행일지 전체 보기</button>
    </div>

    <div class="card">
      <p class="card__title">모니터링 기록</p>
      ${monRows || `<p class="card__hint">아직 모니터링 기록이 없습니다.</p>`}
      <button class="btn btn--ghost btn--block" style="margin-top:10px;" onclick="location.href='monitoring.html'">모니터링 기록하러 가기</button>
    </div>`;
}

// ---------------------------------------------------------------------
// 화면 전환
// ---------------------------------------------------------------------
function render() {
  document.getElementById("tabAlerts").classList.toggle("on", tab === "alerts");
  document.getElementById("tabClients").classList.toggle("on", tab === "clients");
  const root = document.getElementById("root");
  if (tab === "alerts") root.innerHTML = renderAlerts();
  else root.innerHTML = selectedClientId ? renderClientDetail() : renderClientList();
}

// 검색창에 글자를 칠 때마다 화면을 다시 그리면 입력칸이 사라지므로, 목록 부분만 갱신
let renderTimer = null;
function renderSoon() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => {
    const pos = document.activeElement && document.activeElement.selectionStart;
    render();
    const input = document.querySelector(".search");
    if (input) { input.focus(); if (pos != null) input.setSelectionRange(pos, pos); }
  }, 150);
}

function switchTab(t) {
  tab = t;
  if (t === "alerts") selectedClientId = null;
  render();
  window.scrollTo(0, 0);
}
function openClient(id) { tab = "clients"; selectedClientId = id; render(); window.scrollTo(0, 0); }
function closeClient() { selectedClientId = null; render(); window.scrollTo(0, 0); }

// ---------------------------------------------------------------------
// 시작
// ---------------------------------------------------------------------
async function init() {
  let ctx;
  try {
    ctx = await requireOrgContext();
    if (!ctx) return;
  } catch (err) {
    console.error("인증 확인 실패:", err);
    window.location.href = "login.html";
    return;
  }
  currentOrg = ctx.org;
  document.getElementById("orgBar").textContent = ctx.org.orgName;

  try {
    const raw = await loadAll();
    DATA = { ...raw, computed: compute(raw) };
    if (location.hash === "#clients") tab = "clients";
    render();
  } catch (err) {
    console.error(err);
    document.getElementById("root").innerHTML =
      `<div class="card alert alert--danger">자료를 불러오지 못했습니다: ${esc(err.message)}<br/><br/>
       <button class="btn btn--ghost" onclick="location.reload()">다시 시도</button></div>`;
  }
}
init();

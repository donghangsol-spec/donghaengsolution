// =====================================================================
// 동행솔루션 — 완료 현황 달력
// care-plan.html이 저장한 계획서의 방문 일정과, worklog-flow.html이
// 전송한 방문 기록을 서버(Supabase)에서 함께 불러와 날짜별로
// 완료/예정/미완료를 계산해 보여준다.
// =====================================================================

let currentOrg = null;
const DAY_LABEL_BY_JS_DAY = ["일", "월", "화", "수", "목", "금", "토"];

function pad2(n) { return String(n).padStart(2, "0"); }
function toDateStr(y, m, d) { return `${y}-${pad2(m + 1)}-${pad2(d)}`; } // m은 0-11

let viewYear, viewMonth; // viewMonth: 0-11
let selectedDate = null;

function initCalendarState() {
  const today = new Date();
  viewYear = today.getFullYear();
  viewMonth = today.getMonth();
  selectedDate = toDateStr(today.getFullYear(), today.getMonth(), today.getDate());
}

// 이 요양기관의 모든 계획서에서 "수급자 + 방문 일정"만 가볍게 가져온다.
async function loadPlansFromServer() {
  const { data, error } = await supabase
    .from("care_plans")
    .select("id, client_name, schedule_blocks")
    .eq("org_id", currentOrg.orgId);
  if (error) { console.error(error); return []; }
  return (data || []).map(p => ({ id: p.id, name: p.client_name, scheduleBlocks: p.schedule_blocks || [] }));
}

// 이번 달(year/month)에 해당하는 방문 기록만 가져온다.
async function loadSubmittedForMonth(year, month) {
  const start = toDateStr(year, month, 1);
  const end = toDateStr(year, month, new Date(year, month + 1, 0).getDate());

  const { data, error } = await supabase
    .from("worklog_records")
    .select("client_id, visit_date, start_tag, end_tag, auto_extension, worker_name")
    .eq("org_id", currentOrg.orgId)
    .gte("visit_date", start)
    .lte("visit_date", end);

  if (error) { console.error(error); return []; }
  return (data || []).map(r => ({
    clientId: r.client_id, visitDate: r.visit_date, startTag: r.start_tag,
    endTag: r.end_tag, autoExtension: r.auto_extension, workerName: r.worker_name
  }));
}

// 어떤 날짜(dateStr, YYYY-MM-DD)에 어떤 수급자들이 예정되어 있는지 계산.
function clientsScheduledOn(dateStr, plans) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dayLabel = DAY_LABEL_BY_JS_DAY[new Date(y, m - 1, d).getDay()];
  const result = [];
  plans.forEach(p => {
    const block = (p.scheduleBlocks || []).find(b => b.days && b.days.includes(dayLabel));
    if (!block) return;
    result.push({ id: p.id, name: p.name, time: `${block.start}~${block.end}` });
  });
  return result;
}

function findRecord(dateStr, clientId, submitted) {
  return submitted.find(r => r.visitDate === dateStr && r.clientId === clientId);
}

function statusOf(dateStr, clientId, submitted) {
  const rec = findRecord(dateStr, clientId, submitted);
  if (rec) return "done";
  const isPast = dateStr < todayStr();
  return isPast ? "missed" : "pending";
}

function todayStr() {
  const t = new Date();
  return toDateStr(t.getFullYear(), t.getMonth(), t.getDate());
}

function fmtTimeOnly(d) {
  if (!d) return "-";
  return new Date(d).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
}

// ---------------------------------------------------------------------
// 렌더링
// ---------------------------------------------------------------------
async function renderCalendar() {
  const plans = await loadPlansFromServer();
  const submitted = await loadSubmittedForMonth(viewYear, viewMonth);

  document.getElementById("monthTitle").textContent = `${viewYear}년 ${viewMonth + 1}월`;

  const firstDow = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const dowHeader = ["일", "월", "화", "수", "목", "금", "토"]
    .map(d => `<div class="grid__dow">${d}</div>`).join("");

  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(`<div class="day-cell empty"></div>`);

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = toDateStr(viewYear, viewMonth, d);
    const scheduled = clientsScheduledOn(dateStr, plans);
    const isToday = dateStr === todayStr();

    const clientDots = scheduled.slice(0, 3).map(c => {
      const st = statusOf(dateStr, c.id, submitted);
      const dotClass = st === "done" ? "dot--done" : st === "missed" ? "dot--missed" : "dot--pending";
      return `<div class="day-cell__client"><i class="dot ${dotClass}"></i>${c.name}</div>`;
    }).join("");
    const more = scheduled.length > 3 ? `<div class="day-cell__client">+${scheduled.length - 3}명</div>` : "";

    cells.push(`
      <div class="day-cell ${isToday ? "today" : ""}" onclick="selectDate('${dateStr}')">
        <div class="day-cell__num">${d}</div>
        ${clientDots}${more}
      </div>
    `);
  }

  document.getElementById("grid").innerHTML = dowHeader + cells.join("");
  renderDetail(plans, submitted);
}

function selectDate(dateStr) {
  selectedDate = dateStr;
  renderCalendar();
}

function changeMonth(delta) {
  viewMonth += delta;
  if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
  if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
  renderCalendar();
}

function renderDetail(plans, submitted) {
  const el = document.getElementById("detail");

  if (!selectedDate) { el.innerHTML = ""; return; }

  const scheduled = clientsScheduledOn(selectedDate, plans);
  const rows = scheduled.length
    ? scheduled.map(c => {
        const st = statusOf(selectedDate, c.id, submitted);
        const badge = st === "done"
          ? `<span class="status-badge status-badge--done">완료</span>`
          : st === "missed"
            ? `<span class="status-badge status-badge--missed">미완료</span>`
            : `<span class="status-badge status-badge--pending">예정</span>`;

        const rec = st === "done" ? findRecord(selectedDate, c.id, submitted) : null;
        const tagDetail = rec
          ? `<div style="font-size:12px;color:var(--ink-soft);margin-top:2px;padding-left:2px;">
               태그: 시작 ${fmtTimeOnly(rec.startTag)} · 종료 ${fmtTimeOnly(rec.endTag)}
               ${rec.autoExtension ? ` · <span style="color:var(--danger);">30분 연장(${rec.autoExtension.overMinutes}분 지체)</span>` : ""}
               ${rec.workerName ? ` · 작성 ${rec.workerName}` : ""}
             </div>`
          : "";

        return `
          <div class="detail-row" style="flex-direction:column;align-items:stretch;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span>${c.name} <span style="color:var(--ink-soft);font-size:12px;">(예정 ${c.time})</span></span>
              ${badge}
            </div>
            ${tagDetail}
          </div>
        `;
      }).join("")
    : `<p style="font-size:13px;color:var(--ink-soft);">이 날짜에 예정된 방문이 없습니다.</p>`;

  el.innerHTML = `
    <p class="detail-panel__title">${selectedDate} 방문 현황</p>
    ${rows}
  `;
}

// ---------------------------------------------------------------------
// 이번 달 완료현황 엑셀로 내보내기
// ---------------------------------------------------------------------
async function exportMonthToExcel() {
  const plans = await loadPlansFromServer();
  const submitted = await loadSubmittedForMonth(viewYear, viewMonth);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const statusLabel = { done: "완료", pending: "예정(대기)", missed: "미완료(지남)" };

  const rows = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = toDateStr(viewYear, viewMonth, d);
    clientsScheduledOn(dateStr, plans).forEach(c => {
      rows.push({
        "날짜": dateStr,
        "수급자": c.name,
        "예정시간": c.time,
        "상태": statusLabel[statusOf(dateStr, c.id, submitted)]
      });
    });
  }

  if (!rows.length) {
    alert("이번 달에는 예정된 방문이 없습니다.");
    return;
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [{ wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "완료현황");
  XLSX.writeFile(wb, `동행솔루션_완료현황_${viewYear}-${pad2(viewMonth + 1)}.xlsx`);
}

// 시작
async function init() {
  try {
    const ctx = await requireOrgContext();
    if (!ctx) return;
    currentOrg = ctx.org;

    initCalendarState();
    renderCalendar();
  } catch (err) {
    console.error("초기화 실패:", err);
    window.location.href = "login.html";
  }
}
init();

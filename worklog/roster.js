// =====================================================================
// 동행솔루션 — 근무표 (담당 요양보호사별 근무 현황)
// 계획서의 방문 일정(schedule_blocks)과 담당 요양보호사(assigned_caregiver)를
// 서버에서 불러와, 이번 달에 각 수급자가 며칠 서비스를 받는지,
// 요양보호사별로 누가 몇 명을 담당하는지 보여준다.
// =====================================================================

let currentOrg = null;
const DAY_LABEL_BY_JS_DAY = ["일", "월", "화", "수", "목", "금", "토"];

let viewYear, viewMonth; // viewMonth: 0-11

function initState() {
  const today = new Date();
  viewYear = today.getFullYear();
  viewMonth = today.getMonth();
}

function changeMonth(delta) {
  viewMonth += delta;
  if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
  if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
  render();
}

// 이 계획서(수급자)가 이번 달에 며칠 서비스를 받는지 (같은 날 방문이 여러 건이어도 "일 수"는 1로 센다)
function countVisitDaysInMonth(scheduleBlocks, year, month) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  let count = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const dayLabel = DAY_LABEL_BY_JS_DAY[new Date(year, month, d).getDay()];
    const matched = (scheduleBlocks || []).some(b => b.days && b.days.includes(dayLabel));
    if (matched) count++;
  }
  return count;
}

function schedulePatternText(scheduleBlocks) {
  const blocks = (scheduleBlocks || []).filter(b => b.days && b.days.length && b.start && b.end);
  if (!blocks.length) return "일정 없음";
  return blocks.map(b => `${b.days.join("·")} ${b.start}~${b.end}`).join(", ");
}

async function loadPlansForRoster() {
  const { data, error } = await supabase
    .from("care_plans")
    .select("id, client_name, grade, assigned_caregiver, schedule_blocks")
    .eq("org_id", currentOrg.orgId);
  if (error) { console.error(error); return []; }
  return data || [];
}

async function buildRosterRows() {
  const plans = await loadPlansForRoster();
  return plans.map(p => ({
    id: p.id,
    name: p.client_name || "(이름 미입력)",
    grade: p.grade || "-",
    caregiver: p.assigned_caregiver || "",
    pattern: schedulePatternText(p.schedule_blocks),
    visitDays: countVisitDaysInMonth(p.schedule_blocks, viewYear, viewMonth)
  }));
}

// ---------------------------------------------------------------------
// 렌더링
// ---------------------------------------------------------------------
function render() {
  document.getElementById("monthTitle").textContent = `${viewYear}년 ${viewMonth + 1}월 근무표`;
  buildRosterRows().then(rows => {
    document.getElementById("root").innerHTML = renderByCaregiver(rows) + renderByClient(rows);
  });
}

function renderByCaregiver(rows) {
  const groups = {};
  rows.forEach(r => {
    const key = r.caregiver.trim() || "담당자 미배정";
    if (!groups[key]) groups[key] = [];
    groups[key].push(r);
  });

  const groupKeys = Object.keys(groups).sort((a, b) => a === "담당자 미배정" ? 1 : b === "담당자 미배정" ? -1 : a.localeCompare(b));

  const groupsHtml = groupKeys.map(name => {
    const clients = groups[name];
    const totalDays = clients.reduce((sum, c) => sum + c.visitDays, 0);
    const rowsHtml = clients.map(c => `
      <tr>
        <td>${c.name} <span style="color:var(--ink-soft);font-size:12px;">(${c.grade})</span></td>
        <td>${c.pattern}</td>
        <td class="num">${c.visitDays}일</td>
      </tr>
    `).join("");

    return `
      <div class="caregiver-group">
        <div class="caregiver-group__name">${name}</div>
        <div class="caregiver-group__meta">담당 수급자 ${clients.length}명 · 이번 달 총 방문 ${totalDays}일</div>
        <table>
          <tr><th>수급자</th><th>일정</th><th>방문일수</th></tr>
          ${rowsHtml}
        </table>
      </div>
    `;
  }).join("");

  return `
    <div class="card">
      <p class="card__title">요양보호사별 근무 현황</p>
      ${groupsHtml || `<p style="font-size:13px;color:var(--ink-soft);">등록된 계획서가 없습니다.</p>`}
    </div>
  `;
}

function renderByClient(rows) {
  if (!rows.length) return "";
  const sorted = [...rows].sort((a, b) => b.visitDays - a.visitDays);
  const rowsHtml = sorted.map(r => `
    <tr>
      <td>${r.name}</td>
      <td>${r.caregiver || "미배정"}</td>
      <td class="num">${r.visitDays}일</td>
    </tr>
  `).join("");

  return `
    <div class="card">
      <p class="card__title">수급자별 이번 달 방문일수</p>
      <table>
        <tr><th>수급자</th><th>담당 요양보호사</th><th>방문일수</th></tr>
        ${rowsHtml}
      </table>
    </div>
  `;
}

// ---------------------------------------------------------------------
// 엑셀로 내보내기
// ---------------------------------------------------------------------
async function exportRosterToExcel() {
  const rows = await buildRosterRows();
  if (!rows.length) { alert("등록된 계획서가 없습니다."); return; }

  const excelRows = rows
    .sort((a, b) => (a.caregiver || "").localeCompare(b.caregiver || ""))
    .map(r => ({
      "담당 요양보호사": r.caregiver || "미배정",
      "수급자": r.name,
      "등급": r.grade,
      "방문 일정": r.pattern,
      "이번달 방문일수": r.visitDays
    }));

  const ws = XLSX.utils.json_to_sheet(excelRows);
  ws["!cols"] = [{ wch: 16 }, { wch: 12 }, { wch: 10 }, { wch: 28 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "근무표");
  XLSX.writeFile(wb, `동행솔루션_근무표_${viewYear}-${String(viewMonth + 1).padStart(2, "0")}.xlsx`);
}

// 시작
async function init() {
  try {
    const ctx = await requireOrgContext();
    if (!ctx) return;
    currentOrg = ctx.org;

    initState();
    render();
  } catch (err) {
    console.error("초기화 실패:", err);
    window.location.href = "login.html";
  }
}
init();

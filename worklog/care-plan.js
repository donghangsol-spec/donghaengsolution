// =====================================================================
// 동행솔루션 — 개인별 장기요양이용계획서 관리 (사회복지사용)
// 참고 문서: 노인장기요양보험법 시행규칙 별지 제11호서식 안내 매뉴얼
// 원칙: 이 계획서에 있는 항목만 요양보호사 앱(방문업무처리)에서 체크할 수 있다.
//       "필수 구성 7가지" 중 하나라도 비면 저장할 수 없게 만든다 (반려 방지).
// =====================================================================

const GRADE_OPTIONS = ["1등급", "2등급", "3등급", "4등급", "5등급", "인지지원등급"];

// 등급별 작성 포인트 - 저장을 막지는 않고, 선택 시 참고용으로만 보여준다.
const GRADE_HINTS = {
  "1등급": "중증(와상) — 욕창, 체위변경, 기저귀, 석션 등을 구체적으로. 정서지원보다 신체활동지원 비중을 높게 잡으세요.",
  "2등급": "중증(와상) — 욕창, 체위변경, 기저귀, 석션 등을 구체적으로. 정서지원보다 신체활동지원 비중을 높게 잡으세요.",
  "3등급": "경증·치매 — 인지관리지원, 행동변화 대응, 배회 대응, 안전관리 필수. '가스·전기 안전 확인' 문구를 넣으세요.",
  "4등급": "경증·치매 — 인지관리지원, 행동변화 대응, 배회 대응, 안전관리 필수. '가스·전기 안전 확인' 문구를 넣으세요.",
  "5등급": "치매전담 — 인지자극활동, 잔존기능 유지, 일상생활 함께하기에 초점을 두고 인지훈련 프로그램명을 적으세요.",
  "인지지원등급": "치매전담 — 인지자극활동, 잔존기능 유지, 일상생활 함께하기에 초점을 두고 인지훈련 프로그램명을 적으세요."
};

const CATEGORY_OPTIONS = ["신체활동지원", "인지활동지원", "인지관리지원", "정서지원", "일상생활지원·환경관리", "개인활동지원", "지역자원연계"];
const DAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];

// 현지(한국) 날짜를 YYYY-MM-DD로 만든다.
// ⚠ toISOString()은 세계표준시(UTC) 기준이라 한국 시간 자정 근처(0시~9시)에는
//   하루 전 날짜로 잘못 계산된다. 날짜만 쓸 때는 반드시 이 함수를 써야 한다.
function toLocalDateStr(d) {
  const dt = new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// ---------------------------------------------------------------------
// 서버(Supabase) ↔ 화면 데이터 모양 변환
// 화면 코드(입력폼 등)는 예전 localStorage 버전과 똑같은 모양(중첩 객체)을
// 그대로 쓰고, 여기서만 서버 표의 평평한 칸(column) 모양으로 바꿔준다.
// ---------------------------------------------------------------------
function rowToPlan(row) {
  return {
    id: row.id,
    basicInfo: {
      name: row.client_name || "", birthDate: row.birth_date || "", grade: row.grade || "",
      certNo: row.cert_no || "", address: row.address || "", guardianPhone: row.guardian_phone || "",
      mainConditions: row.main_conditions || "", adl: row.adl || "",
      cognition: row.cognition || "", problemBehavior: row.problem_behavior || ""
    },
    goals: {
      longTerm: row.long_term_goal || "",
      shortTerm: (row.short_term_goals && row.short_term_goals.length) ? row.short_term_goals : [""]
    },
    serviceItems: (row.service_items && row.service_items.length) ? row.service_items : [{ category: "", item: "", method: "", minutes: "", frequency: "" }],
    scheduleBlocks: (row.schedule_blocks && row.schedule_blocks.length) ? row.schedule_blocks : [{ days: [], start: "", end: "" }],
    staffNotes: {
      assignedCaregiver: row.assigned_caregiver || "",
      qualification: row.staff_qualification || "",
      cautions: row.staff_cautions || ""
    },
    devicesNA: !!row.devices_na,
    assistiveDevices: (row.assistive_devices && row.assistive_devices.length) ? row.assistive_devices : [""],
    linkedServices: (row.linked_services && row.linked_services.length) ? row.linked_services : [""],
    consent: {
      swName: row.consent_sw_name || "",
      date: row.consent_date || toLocalDateStr(new Date()),
      recipientSig: row.recipient_sig_path || null,   // 서명 이미지는 base64 문자열 그대로 이 칸에 저장한다
      swSig: row.sw_sig_path || null
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function planToRow(p, orgId) {
  return {
    org_id: orgId,
    client_name: p.basicInfo.name,
    birth_date: p.basicInfo.birthDate,
    grade: p.basicInfo.grade,
    cert_no: p.basicInfo.certNo,
    address: p.basicInfo.address,
    guardian_phone: p.basicInfo.guardianPhone,
    main_conditions: p.basicInfo.mainConditions,
    adl: p.basicInfo.adl,
    cognition: p.basicInfo.cognition,
    problem_behavior: p.basicInfo.problemBehavior,
    long_term_goal: p.goals.longTerm,
    short_term_goals: p.goals.shortTerm,
    service_items: p.serviceItems,
    schedule_blocks: p.scheduleBlocks,
    assigned_caregiver: p.staffNotes.assignedCaregiver,
    staff_qualification: p.staffNotes.qualification,
    staff_cautions: p.staffNotes.cautions,
    devices_na: p.devicesNA,
    assistive_devices: p.assistiveDevices,
    linked_services: p.linkedServices,
    consent_sw_name: p.consent.swName,
    consent_date: p.consent.date,
    recipient_sig_path: p.consent.recipientSig,
    sw_sig_path: p.consent.swSig
  };
}

async function loadPlansFromServer() {
  const { data, error } = await supabase
    .from("care_plans")
    .select("*")
    .eq("org_id", currentOrg.orgId)
    .order("created_at", { ascending: true });

  if (error) {
    setBanner("danger", "계획서 목록을 불러오지 못했습니다: " + error.message);
    return {};
  }

  const result = {};
  (data || []).forEach(row => { result[row.id] = rowToPlan(row); });
  return result;
}

let currentOrg = null;
let currentUserId = null;
let plans = {};
let view = "list";      // 'list' | 'edit'
let editingId = null;
let draft = null;
let banner = null;
let quickEditId = null;      // 지금 "일정만 빠르게 수정" 중인 계획서 id
let quickEditBlocks = null;  // 그 계획서의 방문 일정 임시 편집본
let quickEditCaregiver = ""; // 그 계획서의 담당 요양보호사 임시 편집본

function setBanner(type, message) {
  banner = message ? { type, message } : null;
}

function renderBanners() {
  const el = document.getElementById("banners");
  if (!banner) { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="banner banner--${banner.type}">${banner.message}</div>`;
}

function renderAll() {
  renderBanners();
  const root = document.getElementById("root");
  root.innerHTML = view === "list" ? renderList() : renderEdit();
  attachDynamicHandlers();
}

// ---------------------------------------------------------------------
// 목록 화면
// ---------------------------------------------------------------------
function isPlanIncomplete(p) {
  const hasGoals = p.goals && p.goals.longTerm && p.goals.shortTerm.some(g => g.trim());
  const hasItems = p.serviceItems && p.serviceItems.some(s => s.category && s.item && s.method && s.minutes && s.frequency);
  const hasSchedule = p.scheduleBlocks && p.scheduleBlocks.some(s => s.days.length && s.start && s.end);
  const hasSign = p.consent && p.consent.recipientSig && p.consent.swSig;
  return !(hasGoals && hasItems && hasSchedule && hasSign);
}

function renderList() {
  const ids = Object.keys(plans);
  const items = ids.length
    ? ids.map(id => {
        const p = plans[id];
        const incomplete = isPlanIncomplete(p);
        return `
          <div class="list-item">
            <div>
              <div class="list-item__name">${p.basicInfo.name || "(이름 미입력)"} ${incomplete ? `<span class="badge" style="background:var(--warn-soft);color:var(--warn);font-size:11px;font-weight:700;padding:2px 8px;border-radius:3px;margin-left:6px;">작성 필요</span>` : ""}</div>
              <div class="list-item__meta">${p.basicInfo.grade || "-"} · 최근 수정 ${p.updatedAt ? new Date(p.updatedAt).toLocaleDateString("ko-KR") : "-"}</div>
            </div>
            <div class="btn-row">
              <button class="btn btn--ghost btn--sm" onclick="startQuickEdit('${id}')">일정만 수정</button>
              <button class="btn btn--ghost btn--sm" onclick="startEdit('${id}')">수정</button>
              <button class="btn btn--danger btn--sm" onclick="deletePlan('${id}')">삭제</button>
            </div>
          </div>
          ${quickEditId === id ? renderQuickEditPanel() : ""}
        `;
      }).join("")
    : `<p class="banner banner--hint">아직 등록된 계획서가 없습니다. 아래 버튼으로 새로 작성해보세요.</p>`;

  return `
    <button class="btn btn--block" style="margin-bottom:14px;padding:14px 18px;font-size:15px;" onclick="location.href='dashboard.html'">
      오늘 확인할 일 · 어르신별 현황 보기
    </button>

    <div class="card">
      <p class="card__title">등록된 계획서</p>
      ${items}
      <button class="btn btn--block" style="margin-top:10px;" onclick="startNew()">+ 새 계획서 작성</button>
      <button class="btn btn--ghost btn--block" style="margin-top:8px;" onclick="location.href='worklog-review.html'">업무수행일지 확인</button>
      <button class="btn btn--ghost btn--block" style="margin-top:8px;" onclick="location.href='calendar.html'">완료 현황 달력 보기</button>
      <button class="btn btn--ghost btn--block" style="margin-top:8px;" onclick="location.href='roster.html'">근무표 보기</button>
      <button class="btn btn--ghost btn--block" style="margin-top:8px;" onclick="location.href='monitoring.html'">모니터링 방문 기록</button>
      <p style="text-align:center;margin-top:10px;"><a href="index.html" style="color:var(--ink-soft);font-size:13px;">처음 화면으로</a></p>
    </div>

    <div class="card">
      <p class="card__title">AI로 계획서 자동 작성</p>
      <p class="card__hint">공단에서 발급받은 계획서·일정표 PDF나 사진을 올리면, AI가 읽고 초안을 만들어줘요. <b>반드시 내용을 검토·수정한 뒤 저장해야 해요</b> — 자동으로 저장되지 않아요.</p>
      <label class="btn btn--block" style="display:block;text-align:center;cursor:pointer;">
        문서 올려서 AI 초안 만들기 (PDF·사진, 여러 장 가능)
        <input type="file" accept=".pdf,.jpg,.jpeg,.png" multiple style="display:none;" onchange="startAIImport(event)" />
      </label>
    </div>

    <div class="card">
      <p class="card__title">엑셀로 여러 명 한 번에 등록</p>
      <p class="card__hint">기본정보와 방문 일정만 엑셀로 올리면 계획서 초안이 한 번에 만들어져요. 목표·급여항목 상세·서명은 각 계획서를 열어서 마저 채워야 완료돼요.</p>
      <button class="btn btn--ghost btn--block" onclick="downloadTemplate()">엑셀 양식 다운로드</button>
      <label class="btn btn--block" style="margin-top:8px;display:block;text-align:center;cursor:pointer;">
        엑셀 파일 올리기
        <input type="file" accept=".xlsx,.xls" style="display:none;" onchange="handleExcelUpload(event)" />
      </label>
    </div>
  `;
}

function emptyDraft(id) {
  return {
    id,
    basicInfo: {
      name: "", birthDate: "", grade: "", certNo: "", address: "", guardianPhone: "",
      mainConditions: "", adl: "", cognition: "", problemBehavior: ""
    },
    goals: { longTerm: "", shortTerm: [""] },
    serviceItems: [{ category: "", item: "", method: "", minutes: "", frequency: "" }],
    scheduleBlocks: [{ days: [], start: "", end: "" }],
    staffNotes: { assignedCaregiver: "", qualification: "", cautions: "" },
    devicesNA: false,
    assistiveDevices: [""],
    linkedServices: [""],
    consent: { swName: "", date: toLocalDateStr(new Date()), recipientSig: null, swSig: null },
    createdAt: null,
    updatedAt: null
  };
}

// ---------------------------------------------------------------------
// 일정만 빠르게 수정 (전체 계획서를 열지 않고 방문 요일·시간만 바로 수정)
// ---------------------------------------------------------------------
function startQuickEdit(id) {
  quickEditId = id;
  quickEditBlocks = JSON.parse(JSON.stringify(plans[id].scheduleBlocks || []));
  if (!quickEditBlocks.length) quickEditBlocks = [{ days: [], start: "", end: "" }];
  quickEditCaregiver = (plans[id].staffNotes && plans[id].staffNotes.assignedCaregiver) || "";
  setBanner(null);
  renderAll();
}

function quickEditCancel() {
  quickEditId = null;
  quickEditBlocks = null;
  quickEditCaregiver = "";
  setBanner(null);
  renderAll();
}

function quickEditToggleDay(blockIdx, day, checked) {
  const days = quickEditBlocks[blockIdx].days;
  if (checked) { if (!days.includes(day)) days.push(day); }
  else { quickEditBlocks[blockIdx].days = days.filter(d => d !== day); }
}

function quickEditAddBlock() {
  quickEditBlocks.push({ days: [], start: "", end: "" });
  renderAll();
}

function quickEditRemoveBlock(idx) {
  quickEditBlocks.splice(idx, 1);
  if (!quickEditBlocks.length) quickEditBlocks.push({ days: [], start: "", end: "" });
  renderAll();
}

function renderQuickEditPanel() {
  const rows = quickEditBlocks.map((s, i) => {
    const dayBoxes = DAY_LABELS.map(d => `
      <label>
        <input type="checkbox" ${s.days.includes(d) ? "checked" : ""}
          onchange="quickEditToggleDay(${i}, '${d}', this.checked); renderAll();" /> ${d}
      </label>
    `).join("");

    return `
      <div class="row-box">
        <div class="row-box__head">
          <span class="row-box__head-title">방문 일정 ${i + 1}</span>
          <button class="btn btn--danger btn--sm" onclick="quickEditRemoveBlock(${i})">삭제</button>
        </div>
        <div class="field">
          <label class="field__label">요일</label>
          <div class="day-picker">${dayBoxes}</div>
        </div>
        <div class="field-row">
          <div class="field">
            <label class="field__label">시작 시간</label>
            <input type="time" value="${s.start}" onchange="quickEditBlocks[${i}].start=this.value; renderAll();" />
          </div>
          <div class="field">
            <label class="field__label">종료 시간</label>
            <input type="time" value="${s.end}" onchange="quickEditBlocks[${i}].end=this.value; renderAll();" />
          </div>
        </div>
      </div>
    `;
  }).join("");

  return `
    <div class="card" style="border-color:var(--accent);">
      <p class="card__title">일정 빠르게 수정 — ${plans[quickEditId].basicInfo.name}</p>
      <p class="card__hint">방문 요일·시간, 담당 요양보호사만 바로 바꿉니다. 목표·급여항목 등 나머지 내용은 그대로 유지됩니다.</p>
      <div class="field">
        <label class="field__label">담당 요양보호사</label>
        <input type="text" value="${quickEditCaregiver}" placeholder="예: 박OO"
          oninput="quickEditCaregiver=this.value" />
      </div>
      ${rows}
      <button class="btn btn--ghost btn--sm" onclick="quickEditAddBlock()">+ 방문 일정 추가</button>
      <div class="btn-row" style="margin-top:12px;">
        <button class="btn btn--ghost btn--block" onclick="quickEditCancel()">취소</button>
        <button class="btn btn--block" onclick="quickEditSave()">저장</button>
      </div>
    </div>
  `;
}

async function quickEditSave() {
  const validBlocks = quickEditBlocks.filter(s => s.days.length && s.start && s.end);
  if (!validBlocks.length) {
    setBanner("warn", "요일과 시작·종료 시간을 모두 채운 일정이 최소 1개 있어야 합니다.");
    renderAll();
    return;
  }
  const tooShort = validBlocks.some(s => timeDiffMinutes(s.start, s.end) < 60);
  if (tooShort) {
    setBanner("warn", "방문요양은 1회 60분 이상이어야 인정됩니다. 시간을 다시 확인하세요.");
    renderAll();
    return;
  }
  const summary = scheduleWeeklySummary(validBlocks);
  if (summary.overDay) {
    setBanner("warn", "하루 3회를 초과하는 일정이 있습니다. 1일 3회 이내로 조정하세요.");
    renderAll();
    return;
  }
  if (summary.overWeekly) {
    setBanner("warn", "주 7회를 초과하는 일정입니다. 주 7회 이내로 조정하세요.");
    renderAll();
    return;
  }

  const { data, error } = await supabase
    .from("care_plans")
    .update({ schedule_blocks: quickEditBlocks, assigned_caregiver: quickEditCaregiver })
    .eq("id", quickEditId)
    .select()
    .single();

  if (error) {
    setBanner("danger", "저장 실패: " + error.message);
    renderAll();
    return;
  }

  plans[quickEditId] = rowToPlan(data);
  setBanner("hint", `${plans[quickEditId].basicInfo.name} 님의 방문 일정이 수정되었습니다.`);
  quickEditId = null;
  quickEditBlocks = null;
  quickEditCaregiver = "";
  renderAll();
}

function startNew() {
  const id = "p_" + Date.now();
  draft = emptyDraft(id);
  editingId = id;
  view = "edit";
  quickEditId = null;
  quickEditBlocks = null;
  quickEditCaregiver = "";
  setBanner(null);
  renderAll();
}

function startEdit(id) {
  // 얕은 복사가 아니라 깊은 복사 — 저장 전 취소하면 원본이 그대로 남도록.
  draft = JSON.parse(JSON.stringify(plans[id]));
  if (!draft.assistiveDevices || !draft.assistiveDevices.length) draft.assistiveDevices = [""];
  if (!draft.linkedServices || !draft.linkedServices.length) draft.linkedServices = [""];
  if (!draft.staffNotes) draft.staffNotes = { assignedCaregiver: "", qualification: "", cautions: "" };
  if (draft.staffNotes.assignedCaregiver === undefined) draft.staffNotes.assignedCaregiver = "";
  editingId = id;
  view = "edit";
  quickEditId = null;
  quickEditBlocks = null;
  quickEditCaregiver = "";
  setBanner(null);
  renderAll();
}

async function deletePlan(id) {
  if (!confirm(plans[id].basicInfo.name + " 님의 계획서를 삭제할까요? 되돌릴 수 없습니다.")) return;

  const { error } = await supabase.from("care_plans").delete().eq("id", id);
  if (error) {
    setBanner("danger", "삭제 실패: " + error.message);
    renderAll();
    return;
  }

  delete plans[id];
  if (quickEditId === id) { quickEditId = null; quickEditBlocks = null; quickEditCaregiver = ""; }
  renderAll();
}

function cancelEdit() {
  draft = null;
  editingId = null;
  view = "list";
  setBanner(null);
  renderAll();
}

// ---------------------------------------------------------------------
// 편집 화면
// ---------------------------------------------------------------------
function renderEdit() {
  return `
    <div id="sec1">${section1BasicInfo()}</div>
    <div id="sec2">${section2Goals()}</div>
    <div id="sec3">${section3ServiceItems()}</div>
    <div id="sec4">${section4Schedule()}</div>
    <div id="sec5">${section5StaffNotes()}</div>
    <div id="sec6">${section6Devices()}</div>
    <div id="sec7">${section7Consent()}</div>
    <div class="btn-row">
      <button class="btn btn--ghost btn--block" onclick="cancelEdit()">목록으로 (저장 안 함)</button>
      <button class="btn btn--block" onclick="saveDraft()">저장</button>
    </div>
  `;
}

// 섹션 하나만 다시 그린다. 다른 섹션(특히 7번 서명 캔버스)은 건드리지 않으므로,
// 아직 저장하지 않은 서명이 다른 칸을 고치다가 사라지는 일이 없다.
function refreshSection(id, renderFn) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = renderFn();
  attachDynamicHandlers();
}

function section1BasicInfo() {
  const b = draft.basicInfo;
  const gradeHint = b.grade ? `<p class="banner banner--hint">${GRADE_HINTS[b.grade]}</p>` : "";
  return `
    <div class="card">
      <p class="card__section-no">1</p>
      <p class="card__title">수급자 기본정보 및 욕구사정</p>
      <div class="field-row">
        <div class="field">
          <label class="field__label">성명</label>
          <input type="text" value="${b.name}" oninput="draft.basicInfo.name=this.value" />
        </div>
        <div class="field">
          <label class="field__label">장기요양등급</label>
          <select onchange="draft.basicInfo.grade=this.value; refreshSection('sec1', section1BasicInfo);">
            <option value="">선택하세요</option>
            ${GRADE_OPTIONS.map(g => `<option value="${g}" ${b.grade === g ? "selected" : ""}>${g}</option>`).join("")}
          </select>
        </div>
      </div>
      ${gradeHint}
      <div class="field-row">
        <div class="field">
          <label class="field__label">생년월일</label>
          <input type="text" placeholder="예: 1941-11-19" value="${b.birthDate}" oninput="draft.basicInfo.birthDate=this.value" />
        </div>
        <div class="field">
          <label class="field__label">인정번호</label>
          <input type="text" value="${b.certNo}" oninput="draft.basicInfo.certNo=this.value" />
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field__label">주보호자 연락처</label>
          <input type="text" value="${b.guardianPhone}" oninput="draft.basicInfo.guardianPhone=this.value" />
        </div>
      </div>
      <div class="field">
        <label class="field__label">주소</label>
        <input type="text" value="${b.address}" oninput="draft.basicInfo.address=this.value" />
      </div>
      <div class="field">
        <label class="field__label">주요 질환</label>
        <textarea oninput="draft.basicInfo.mainConditions=this.value">${b.mainConditions}</textarea>
      </div>
      <div class="field">
        <label class="field__label">ADL (일상생활수행능력) — 구체적으로 (예: 화장실 이용 시 부축 필요)</label>
        <textarea oninput="draft.basicInfo.adl=this.value">${b.adl}</textarea>
      </div>
      <div class="field">
        <label class="field__label">인지기능</label>
        <textarea oninput="draft.basicInfo.cognition=this.value">${b.cognition}</textarea>
      </div>
      <div class="field">
        <label class="field__label">문제행동 (없으면 "없음"으로 기재)</label>
        <textarea oninput="draft.basicInfo.problemBehavior=this.value">${b.problemBehavior}</textarea>
      </div>
    </div>
  `;
}

function section2Goals() {
  const g = draft.goals;
  const shortTermRows = g.shortTerm.map((v, i) => `
    <div class="field-row" style="align-items:flex-end;">
      <div class="field" style="grid-column: span 1;">
        <input type="text" value="${v}" placeholder="예: 낙상 없이 화장실 이동 자립도 유지"
          oninput="draft.goals.shortTerm[${i}]=this.value" />
      </div>
      <button class="btn btn--danger btn--sm" style="height:40px;" onclick="removeShortTerm(${i})">삭제</button>
    </div>
  `).join("");

  return `
    <div class="card">
      <p class="card__section-no">2</p>
      <p class="card__title">장기요양 목표</p>
      <div class="field">
        <label class="field__label">장기목표 (6개월~1년)</label>
        <textarea oninput="draft.goals.longTerm=this.value">${g.longTerm}</textarea>
      </div>
      <div class="field">
        <label class="field__label">단기목표 (1~3개월, 구체적으로 — SMART하게)</label>
        ${shortTermRows}
        <button class="btn btn--ghost btn--sm" onclick="addShortTerm()">+ 단기목표 추가</button>
      </div>
    </div>
  `;
}

function addShortTerm() { draft.goals.shortTerm.push(""); refreshSection("sec2", section2Goals); }
function removeShortTerm(i) {
  draft.goals.shortTerm.splice(i, 1);
  if (!draft.goals.shortTerm.length) draft.goals.shortTerm.push("");
  refreshSection("sec2", section2Goals);
}

function section3ServiceItems() {
  const rows = draft.serviceItems.map((s, i) => `
    <div class="row-box">
      <div class="row-box__head">
        <span class="row-box__head-title">급여 항목 ${i + 1}</span>
        <button class="btn btn--danger btn--sm" onclick="removeServiceItem(${i})">삭제</button>
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field__label">구분</label>
          <select onchange="draft.serviceItems[${i}].category=this.value">
            <option value="">선택</option>
            ${CATEGORY_OPTIONS.map(c => `<option value="${c}" ${s.category === c ? "selected" : ""}>${c}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label class="field__label">세부 항목 (예: 식사도움)</label>
          <input type="text" value="${s.item}" oninput="draft.serviceItems[${i}].item=this.value" />
        </div>
      </div>
      <div class="field">
        <label class="field__label">제공 방법 (구체적으로 — 어디를/어떻게)</label>
        <input type="text" value="${s.method}" placeholder="예: 죽 형태로 차려드림 및 숟가락 쥐는 것 보조"
          oninput="draft.serviceItems[${i}].method=this.value" />
      </div>
      <div class="field-row">
        <div class="field">
          <label class="field__label">1회 소요시간(분)</label>
          <input type="number" min="1" value="${s.minutes}" oninput="draft.serviceItems[${i}].minutes=this.value" />
        </div>
        <div class="field">
          <label class="field__label">빈도</label>
          <input type="text" value="${s.frequency}" placeholder="예: 매일 / 주3회"
            oninput="draft.serviceItems[${i}].frequency=this.value" />
        </div>
      </div>
    </div>
  `).join("");

  return `
    <div class="card">
      <p class="card__section-no">3</p>
      <p class="card__title">급여 종류 및 제공 내용</p>
      <p class="card__hint">여기 등록한 항목만 요양보호사 앱에서 체크할 수 있습니다. "청소"라고만 쓰지 말고 어디를 어떻게, 몇 분인지 적어주세요.</p>
      ${rows}
      <button class="btn btn--ghost btn--sm" onclick="addServiceItem()">+ 급여 항목 추가</button>
    </div>
  `;
}

function addServiceItem() {
  draft.serviceItems.push({ category: "", item: "", method: "", minutes: "", frequency: "" });
  refreshSection("sec3", section3ServiceItems);
}
function removeServiceItem(i) {
  draft.serviceItems.splice(i, 1);
  if (!draft.serviceItems.length) draft.serviceItems.push({ category: "", item: "", method: "", minutes: "", frequency: "" });
  refreshSection("sec3", section3ServiceItems);
}

function toggleScheduleDay(blockIdx, day, checked) {
  const days = draft.scheduleBlocks[blockIdx].days;
  if (checked) { if (!days.includes(day)) days.push(day); }
  else { draft.scheduleBlocks[blockIdx].days = days.filter(d => d !== day); }
}

function section4Schedule() {
  const rows = draft.scheduleBlocks.map((s, i) => {
    const dayBoxes = DAY_LABELS.map(d => `
      <label>
        <input type="checkbox" ${s.days.includes(d) ? "checked" : ""}
          onchange="toggleScheduleDay(${i}, '${d}', this.checked); refreshSection('sec4', section4Schedule);" /> ${d}
      </label>
    `).join("");

    let minuteNote = "";
    if (s.start && s.end) {
      const mins = timeDiffMinutes(s.start, s.end);
      minuteNote = mins > 0
        ? `<p class="sig-status ${mins < 60 ? "" : "done"}">1회 ${mins}분 ${mins < 60 ? "(⚠ 방문요양은 1회 60분 이상만 인정됩니다)" : ""}</p>`
        : `<p class="sig-status">종료시간이 시작시간보다 빠릅니다.</p>`;
    }

    return `
      <div class="row-box">
        <div class="row-box__head">
          <span class="row-box__head-title">방문 일정 ${i + 1}</span>
          <button class="btn btn--danger btn--sm" onclick="removeScheduleBlock(${i})">삭제</button>
        </div>
        <div class="field">
          <label class="field__label">요일</label>
          <div class="day-picker">${dayBoxes}</div>
        </div>
        <div class="field-row">
          <div class="field">
            <label class="field__label">시작 시간</label>
            <input type="time" value="${s.start}" onchange="draft.scheduleBlocks[${i}].start=this.value; refreshSection('sec4', section4Schedule);" />
          </div>
          <div class="field">
            <label class="field__label">종료 시간</label>
            <input type="time" value="${s.end}" onchange="draft.scheduleBlocks[${i}].end=this.value; refreshSection('sec4', section4Schedule);" />
          </div>
        </div>
        ${minuteNote}
      </div>
    `;
  }).join("");

  const weeklyInfo = scheduleWeeklySummary(draft.scheduleBlocks);

  return `
    <div class="card">
      <p class="card__section-no">4</p>
      <p class="card__title">급여 제공 시간 및 요일</p>
      <p class="card__hint">방문요양은 1회 60분 이상, 1일 3회 이내, 주 7회 이내만 인정됩니다.</p>
      ${rows}
      <button class="btn btn--ghost btn--sm" onclick="addScheduleBlock()">+ 방문 일정 추가</button>
      <p class="sig-status" style="margin-top:10px;">주간 총 방문 ${weeklyInfo.totalWeekly}회 ${weeklyInfo.overWeekly ? "(⚠ 주 7회 초과)" : ""}</p>
    </div>
  `;
}

function timeDiffMinutes(start, end) {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return (eh * 60 + em) - (sh * 60 + sm);
}

function scheduleWeeklySummary(blocks) {
  const perDay = {};
  DAY_LABELS.forEach(d => perDay[d] = 0);
  blocks.forEach(b => b.days.forEach(d => { perDay[d] = (perDay[d] || 0) + 1; }));
  const totalWeekly = Object.values(perDay).reduce((a, b) => a + b, 0);
  const overDay = Object.values(perDay).some(c => c > 3);
  const overWeekly = totalWeekly > 7;
  return { perDay, totalWeekly, overDay, overWeekly };
}

function addScheduleBlock() { draft.scheduleBlocks.push({ days: [], start: "", end: "" }); refreshSection("sec4", section4Schedule); }
function removeScheduleBlock(i) {
  draft.scheduleBlocks.splice(i, 1);
  if (!draft.scheduleBlocks.length) draft.scheduleBlocks.push({ days: [], start: "", end: "" });
  refreshSection("sec4", section4Schedule);
}

function section5StaffNotes() {
  const s = draft.staffNotes;
  return `
    <div class="card">
      <p class="card__section-no">5</p>
      <p class="card__title">제공 인력 및 유의사항</p>
      <div class="field">
        <label class="field__label">담당 요양보호사 (근무표 기준)</label>
        <input type="text" value="${s.assignedCaregiver}" placeholder="예: 박OO"
          oninput="draft.staffNotes.assignedCaregiver=this.value" />
      </div>
      <div class="field">
        <label class="field__label">자격 조건 / 성별 선호</label>
        <input type="text" value="${s.qualification}" placeholder="예: 2인 부축 필요, 여성 요양보호사 선호"
          oninput="draft.staffNotes.qualification=this.value" />
      </div>
      <div class="field">
        <label class="field__label">주의사항</label>
        <textarea placeholder="예: 낙상 고위험군으로 미끄럼방지 매트 필수" oninput="draft.staffNotes.cautions=this.value">${s.cautions}</textarea>
      </div>
    </div>
  `;
}

function simpleListSection(title, arrKey, placeholder) {
  const arr = draft[arrKey];
  const rows = arr.map((v, i) => `
    <div class="field-row" style="align-items:flex-end;">
      <div class="field">
        <input type="text" value="${v}" placeholder="${placeholder}"
          oninput="draft.${arrKey}[${i}]=this.value" />
      </div>
      <button class="btn btn--danger btn--sm" style="height:40px;" onclick="removeListItem('${arrKey}', ${i})">삭제</button>
    </div>
  `).join("");
  return { rows };
}

function removeListItem(arrKey, i) {
  draft[arrKey].splice(i, 1);
  if (!draft[arrKey].length) draft[arrKey].push("");
  refreshSection("sec6", section6Devices);
}

function section6Devices() {
  const deviceRows = simpleListSection("복지용구", "assistiveDevices", "예: 미끄럼방지매트(화장실)").rows;
  const linkedRows = simpleListSection("연계 서비스", "linkedServices", "예: 방문간호 월 1회 혈압 체크").rows;

  return `
    <div class="card">
      <p class="card__section-no">6</p>
      <p class="card__title">복지용구 및 연계 서비스</p>
      <div class="field">
        <label>
          <input type="checkbox" ${draft.devicesNA ? "checked" : ""}
            onchange="draft.devicesNA=this.checked; refreshSection('sec6', section6Devices);" /> 해당 없음
        </label>
      </div>
      ${draft.devicesNA ? "" : `
        <div class="field">
          <label class="field__label">복지용구</label>
          ${deviceRows}
          <button class="btn btn--ghost btn--sm" onclick="draft.assistiveDevices.push(''); refreshSection('sec6', section6Devices);">+ 추가</button>
        </div>
        <div class="field">
          <label class="field__label">연계 서비스</label>
          ${linkedRows}
          <button class="btn btn--ghost btn--sm" onclick="draft.linkedServices.push(''); refreshSection('sec6', section6Devices);">+ 추가</button>
        </div>
      `}
    </div>
  `;
}

// ---------------------------------------------------------------------
// 7. 동의 서명 (수급자/보호자 + 사회복지사)
// ---------------------------------------------------------------------
let signaturePads = {};

function section7Consent() {
  const c = draft.consent;
  return `
    <div class="card">
      <p class="card__section-no">7</p>
      <p class="card__title">보호자 및 수급자 의견, 동의 서명</p>
      <div class="field-row">
        <div class="field">
          <label class="field__label">사회복지사 이름</label>
          <input type="text" value="${c.swName}" oninput="draft.consent.swName=this.value" />
        </div>
        <div class="field">
          <label class="field__label">작성일자</label>
          <input type="text" value="${c.date}" disabled />
        </div>
      </div>
      ${signerField("recipientSig", "수급자 / 보호자 서명")}
      ${signerField("swSig", "사회복지사 서명")}
    </div>
  `;
}

function signerField(key, label) {
  const done = draft.consent[key];
  return `
    <div class="field">
      <label class="field__label">${label}</label>
      ${done
        ? `<p class="sig-status done">서명 완료</p><img src="${done}" style="max-height:70px;border:1px solid var(--line);" />
           <button class="btn btn--ghost btn--sm" style="margin-top:6px;" onclick="draft.consent.${key}=null; refreshSection('sec7', section7Consent);">다시 서명</button>`
        : `<div class="sig-box"><canvas id="canvas_${key}"></canvas></div>
           <div class="btn-row">
             <button class="btn btn--ghost btn--sm" onclick="clearSignature('${key}')">지우기</button>
             <button class="btn btn--sm" onclick="confirmSignature('${key}')">서명 완료</button>
           </div>`
      }
    </div>
  `;
}

function initSignaturePad(key) {
  const canvas = document.getElementById("canvas_" + key);
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = rect.height;
  const ctx = canvas.getContext("2d");
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#1F2A24";

  let drawing = false;
  const pos = e => {
    const r = canvas.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    return { x: p.clientX - r.left, y: p.clientY - r.top };
  };
  const start = e => { drawing = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); e.preventDefault(); };
  const move = e => { if (!drawing) return; const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); e.preventDefault(); };
  const end = () => { drawing = false; };

  canvas.addEventListener("mousedown", start);
  canvas.addEventListener("mousemove", move);
  window.addEventListener("mouseup", end);
  canvas.addEventListener("touchstart", start);
  canvas.addEventListener("touchmove", move);
  canvas.addEventListener("touchend", end);

  signaturePads[key] = { canvas, ctx };
}

function clearSignature(key) {
  const pad = signaturePads[key];
  if (!pad) return;
  pad.ctx.clearRect(0, 0, pad.canvas.width, pad.canvas.height);
}

function isCanvasBlank(canvas) {
  const ctx = canvas.getContext("2d");
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < data.length; i += 4) { if (data[i] !== 0) return false; }
  return true;
}

function confirmSignature(key) {
  const pad = signaturePads[key];
  if (!pad || isCanvasBlank(pad.canvas)) {
    // 서명 칸을 다시 그리면 그리던 내용이 사라지니, 배너 문구만 갱신한다.
    setBanner("warn", "서명이 비어 있습니다. 직접 서명한 뒤 완료를 눌러주세요.");
    renderBanners();
    return;
  }
  draft.consent[key] = pad.canvas.toDataURL();
  setBanner(null);
  refreshSection("sec7", section7Consent);
}

function attachDynamicHandlers() {
  if (view !== "edit") return;
  ["recipientSig", "swSig"].forEach(key => {
    if (draft.consent[key]) return; // 이미 서명 완료 — 캔버스 자체가 없음
    const canvas = document.getElementById("canvas_" + key);
    if (!canvas) return;
    // 같은 캔버스 DOM 요소면 다시 초기화하지 않는다 (초기화하면 그리던 서명이 지워짐).
    if (signaturePads[key] && signaturePads[key].canvas === canvas) return;
    initSignaturePad(key);
  });
}

// ---------------------------------------------------------------------
// 저장 및 검증 — "필수 구성 7가지" 중 하나라도 비면 저장하지 않는다.
// ---------------------------------------------------------------------
function validateDraft(d) {
  const errors = [];
  const b = d.basicInfo;
  if (!b.name) errors.push("① 수급자 성명을 입력하세요.");
  if (!b.birthDate) errors.push("① 생년월일을 입력하세요.");
  if (!b.grade) errors.push("① 장기요양등급을 선택하세요.");
  if (!b.certNo) errors.push("① 인정번호를 입력하세요.");
  if (!b.address) errors.push("① 주소를 입력하세요.");
  if (!b.guardianPhone) errors.push("① 주보호자 연락처를 입력하세요.");
  if (!b.mainConditions) errors.push("① 주요 질환을 입력하세요.");
  if (!b.adl) errors.push("① ADL을 입력하세요.");
  if (!b.cognition) errors.push("① 인지기능을 입력하세요.");
  if (!b.problemBehavior) errors.push("① 문제행동을 입력하세요 (없으면 '없음').");

  if (!d.goals.longTerm) errors.push("② 장기목표를 입력하세요.");
  if (!d.goals.shortTerm.some(g => g.trim())) errors.push("② 단기목표를 최소 1개 입력하세요.");

  const validItems = d.serviceItems.filter(s => s.category && s.item && s.method && s.minutes && s.frequency);
  if (!validItems.length) errors.push("③ 급여 항목을 최소 1개, 구분·항목·제공방법·시간·빈도를 모두 채워 입력하세요.");

  const validBlocks = d.scheduleBlocks.filter(s => s.days.length && s.start && s.end);
  if (!validBlocks.length) {
    errors.push("④ 방문 일정을 최소 1개, 요일과 시작·종료 시간을 모두 채워 입력하세요.");
  } else {
    const tooShort = validBlocks.some(s => timeDiffMinutes(s.start, s.end) < 60);
    if (tooShort) errors.push("④ 방문요양은 1회 60분 이상이어야 인정됩니다. 시간을 다시 확인하세요.");
    const summary = scheduleWeeklySummary(validBlocks);
    if (summary.overDay) errors.push("④ 하루 3회를 초과하는 일정이 있습니다. 1일 3회 이내로 조정하세요.");
    if (summary.overWeekly) errors.push("④ 주 7회를 초과하는 일정입니다. 주 7회 이내로 조정하세요.");
  }

  if (!d.staffNotes.qualification && !d.staffNotes.cautions) {
    errors.push("⑤ 제공 인력 조건 또는 유의사항을 입력하세요 (해당 없으면 '해당 없음').");
  }

  if (!d.devicesNA) {
    const hasDevice = d.assistiveDevices.some(v => v.trim());
    const hasLinked = d.linkedServices.some(v => v.trim());
    if (!hasDevice && !hasLinked) {
      errors.push("⑥ 복지용구/연계서비스를 입력하거나, 해당 없음에 체크하세요.");
    }
  }

  if (!d.consent.swName) errors.push("⑦ 사회복지사 이름을 입력하세요.");
  if (!d.consent.recipientSig) errors.push("⑦ 수급자/보호자 서명을 완료하세요.");
  if (!d.consent.swSig) errors.push("⑦ 사회복지사 서명을 완료하세요.");

  return errors;
}

async function saveDraft() {
  const errors = validateDraft(draft);
  if (errors.length) {
    // 배너만 갱신한다 — 화면 전체를 다시 그리면, 마침 그려두고 아직
    // "서명완료"를 안 누른 서명 칸 내용이 통째로 사라질 수 있기 때문.
    setBanner("danger", "저장할 수 없습니다 (반려 방지). 아래 항목을 채워주세요:<br/>" + errors.join("<br/>"));
    renderBanners();
    window.scrollTo(0, 0);
    return;
  }

  const isNew = !draft.createdAt;
  const row = planToRow(draft, currentOrg.orgId);

  let result;
  if (isNew) {
    row.created_by = currentUserId;
    result = await supabase.from("care_plans").insert(row).select().single();
  } else {
    result = await supabase.from("care_plans").update(row).eq("id", draft.id).select().single();
  }

  if (result.error) {
    setBanner("danger", "저장 실패: " + result.error.message);
    renderBanners();
    window.scrollTo(0, 0);
    return;
  }

  const saved = rowToPlan(result.data);
  if (isNew && draft.id !== saved.id) delete plans[draft.id]; // 서버가 새로 부여한 진짜 id로 교체
  plans[saved.id] = saved;

  setBanner("hint", `${saved.basicInfo.name} 님의 계획서가 저장되었습니다.`);
  view = "list";
  draft = null;
  editingId = null;
  renderAll();
}

// ---------------------------------------------------------------------
// 엑셀로 여러 명 한 번에 등록
// ---------------------------------------------------------------------
const EXCEL_HEADERS = [
  "성명", "생년월일", "등급", "인정번호", "주소", "보호자연락처",
  "주요질환", "ADL", "인지기능", "문제행동", "방문요일", "시작시간", "종료시간"
];

function downloadTemplate() {
  const example = {
    "성명": "홍길동", "생년월일": "1940-01-01", "등급": "3등급", "인정번호": "1-1234567",
    "주소": "서울시 OO구 OO동", "보호자연락처": "010-0000-0000",
    "주요질환": "고혈압, 경도인지장애", "ADL": "화장실 이용 시 부축 필요",
    "인지기능": "단기 기억 저하", "문제행동": "없음",
    "방문요일": "월,수,금", "시작시간": "10:00", "종료시간": "11:30"
  };
  const ws = XLSX.utils.json_to_sheet([example], { header: EXCEL_HEADERS });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "계획서양식");
  XLSX.writeFile(wb, "동행솔루션_계획서_일괄등록_양식.xlsx");
}

function handleExcelUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async e => {
    let rows;
    try {
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
    } catch (err) {
      setBanner("danger", "엑셀 파일을 읽지 못했습니다. 양식 파일을 내려받아 그 형식 그대로 채워주세요.");
      renderAll();
      return;
    }

    if (!rows.length) {
      setBanner("warn", "엑셀에 등록할 내용이 없습니다.");
      renderAll();
      return;
    }

    let skipped = 0;
    const rowsToInsert = [];

    rows.forEach(row => {
      const name = String(row["성명"] || "").trim();
      if (!name) { skipped++; return; } // 성명이 없는 빈 줄은 건너뜀

      const d = emptyDraft("tmp");
      d.basicInfo.name = name;
      d.basicInfo.birthDate = String(row["생년월일"] || "").trim();
      d.basicInfo.grade = String(row["등급"] || "").trim();
      d.basicInfo.certNo = String(row["인정번호"] || "").trim();
      d.basicInfo.address = String(row["주소"] || "").trim();
      d.basicInfo.guardianPhone = String(row["보호자연락처"] || "").trim();
      d.basicInfo.mainConditions = String(row["주요질환"] || "").trim();
      d.basicInfo.adl = String(row["ADL"] || "").trim();
      d.basicInfo.cognition = String(row["인지기능"] || "").trim();
      d.basicInfo.problemBehavior = String(row["문제행동"] || "").trim();

      const days = String(row["방문요일"] || "")
        .split(/[,，·\s]+/)
        .map(s => s.trim())
        .filter(s => DAY_LABELS.includes(s));
      const start = String(row["시작시간"] || "").trim();
      const end = String(row["종료시간"] || "").trim();
      if (days.length && start && end) {
        d.scheduleBlocks = [{ days, start, end }];
      }

      const r = planToRow(d, currentOrg.orgId);
      r.created_by = currentUserId;
      rowsToInsert.push(r);
    });

    if (!rowsToInsert.length) {
      setBanner("warn", `등록할 내용이 없습니다 (성명이 없는 ${skipped}줄은 건너뜀).`);
      event.target.value = "";
      renderAll();
      return;
    }

    const { data, error } = await supabase.from("care_plans").insert(rowsToInsert).select();
    if (error) {
      setBanner("danger", "일괄 등록 실패: " + error.message);
      event.target.value = "";
      renderAll();
      return;
    }

    (data || []).forEach(row => { plans[row.id] = rowToPlan(row); });

    setBanner(
      data.length ? "hint" : "warn",
      `${data.length}명 등록되었습니다${skipped ? ` (성명이 없는 ${skipped}줄은 건너뜀)` : ""}. 목표·급여항목 상세·서명은 각 계획서를 열어서 마저 채워주세요.`
    );
    event.target.value = ""; // 같은 파일을 다시 올릴 수 있도록 초기화
    renderAll();
  };
  reader.readAsArrayBuffer(file);
}

// ---------------------------------------------------------------------
// AI로 계획서 자동 작성 — 업로드한 문서를 서버(Edge Function)가 AI로 읽어서
// 초안 JSON을 만들어 돌려주면, 그 내용을 편집 화면에 채워 넣는다.
// 저장은 사람이 검토 후 직접 "저장" 버튼을 눌러야만 이루어진다.
// ---------------------------------------------------------------------

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result.split(",")[1]; // "data:...;base64,XXXX" 에서 뒷부분만
      resolve({ mediaType: file.type || "application/octet-stream", data: base64 });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function buildDraftFromAI(aiJson) {
  const id = "p_" + Date.now();
  const d = emptyDraft(id);
  const b = aiJson.basicInfo || {};
  d.basicInfo.name = b.name || "";
  d.basicInfo.birthDate = b.birthDate || "";
  d.basicInfo.grade = b.grade || "";
  d.basicInfo.certNo = b.certNo || "";
  d.basicInfo.address = b.address || "";
  d.basicInfo.guardianPhone = b.guardianPhone || "";
  d.basicInfo.mainConditions = b.mainConditions || "";
  d.basicInfo.adl = b.adl || "";
  d.basicInfo.cognition = b.cognition || "";
  d.basicInfo.problemBehavior = b.problemBehavior || "";

  const g = aiJson.goals || {};
  d.goals.longTerm = g.longTerm || "";
  d.goals.shortTerm = (g.shortTerm && g.shortTerm.length) ? g.shortTerm : [""];

  const items = (aiJson.serviceItems || []).map(s => ({
    category: s.category || "", item: s.item || "", method: s.method || "",
    minutes: s.minutes || "", frequency: s.frequency || ""
  }));
  d.serviceItems = items.length ? items : [{ category: "", item: "", method: "", minutes: "", frequency: "" }];

  const blocks = (aiJson.scheduleBlocks || [])
    .map(b => ({
      days: Array.isArray(b.days) ? b.days.filter(x => DAY_LABELS.includes(x)) : [],
      start: b.start || "", end: b.end || ""
    }))
    .filter(b => b.days.length || b.start || b.end);
  d.scheduleBlocks = blocks.length ? blocks : [{ days: [], start: "", end: "" }];

  const sn = aiJson.staffNotes || {};
  d.staffNotes.assignedCaregiver = sn.assignedCaregiver || "";
  d.staffNotes.qualification = sn.qualification || "";
  d.staffNotes.cautions = sn.cautions || "";

  d._aiNotes = aiJson.notes || "";
  return d;
}

async function startAIImport(event) {
  const files = Array.from(event.target.files || []);
  if (!files.length) return;

  setBanner("hint", "AI가 문서를 읽고 있습니다… 문서 양에 따라 10~30초 정도 걸릴 수 있어요.");
  renderAll();

  try {
    const encoded = await Promise.all(files.map(fileToBase64));
    const { data, error } = await supabase.functions.invoke("parse-care-plan-doc", {
      body: { files: encoded }
    });

    if (error || !data || data.error) {
      const msg = (data && data.error) ? data.error : (error ? error.message : "알 수 없는 오류");
      setBanner("danger", "AI 초안 생성 실패: " + msg);
      event.target.value = "";
      renderAll();
      return;
    }

    draft = buildDraftFromAI(data.draft);
    editingId = draft.id;
    view = "edit";
    quickEditId = null;
    quickEditBlocks = null;
    quickEditCaregiver = "";
    setBanner("warn", "AI가 문서를 읽고 만든 초안입니다. 모든 항목을 꼼꼼히 검토·수정한 뒤 저장해주세요."
      + (draft._aiNotes ? ` (AI 메모: ${draft._aiNotes})` : ""));
    event.target.value = "";
    renderAll();
  } catch (err) {
    setBanner("danger", "처리 중 오류: " + err.message);
    event.target.value = "";
    renderAll();
  }
}

// 시작
async function init() {
  try {
    const ctx = await requireOrgContext();
    if (!ctx) return;
    currentOrg = ctx.org;
    currentUserId = ctx.session.user.id;

    document.getElementById("orgBar").innerHTML =
      `${ctx.org.orgName} · ${ctx.org.displayName || ""} · <a href="#" onclick="signOut();return false;">로그아웃</a>`;

    plans = await loadPlansFromServer();
    renderAll();
  } catch (err) {
    console.error("초기화 실패:", err);
    window.location.href = "login.html";
  }
}
init();

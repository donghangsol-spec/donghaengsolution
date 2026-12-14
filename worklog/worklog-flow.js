// =====================================================================
// 동행솔루션 — 방문 업무 처리 흐름 (스마트장기요양 앱 매뉴얼 반영)
// 원칙: 시작태그 → 서비스 → 기록 → 3자 서명 → 종료태그 → 전송
//       위 순서를 프로그램이 강제로 지키게 만든다 (사람의 실수를 원천 차단).
// =====================================================================

const STEP_LABELS = [
  "로그인 확인", "시작 태그", "서비스 체크", "상태관찰·기록", "특이사항", "전자서명", "종료·전송"
];

const DAY_LABEL_BY_JS_DAY = ["일", "월", "화", "수", "목", "금", "토"]; // Date.getDay(): 0=일요일

let currentOrg = null;
let currentUserId = null;
let SCHEDULE = [];

// 오늘 방문 일정을 서버(계획서 표)에서 만들어낸다.
// plan = 계획서 3번 섹션(급여 제공 내용)에 등록된 항목만 나열 — 여기 없는 항목은 체크 화면에 아예 안 뜬다.
async function loadTodaySchedule() {
  const { data, error } = await supabase
    .from("care_plans")
    .select("*")
    .eq("org_id", currentOrg.orgId);

  if (error) { console.error(error); return []; }

  const todayLabel = DAY_LABEL_BY_JS_DAY[new Date().getDay()];
  const schedule = [];

  (data || []).forEach(p => {
    const blocks = p.schedule_blocks || [];
    const block = blocks.find(b => b.days && b.days.includes(todayLabel));
    if (!block) return; // 오늘 요일에 방문 일정이 없는 수급자는 목록에서 제외
    const validItems = (p.service_items || []).filter(s => s.category && s.item);
    schedule.push({
      id: p.id,
      name: p.client_name,
      address: p.address,
      birthDate: p.birth_date,
      grade: p.grade,
      certNo: p.cert_no,
      time: `${block.start} ~ ${block.end}`,
      plan: validItems.map(s => s.item),
      serviceItemsFull: validItems // 항목별 "제공방법" 힌트와 인쇄용 분류(구분)에 사용
    });
  });

  return schedule;
}

let state = {
  step: 1,
  worker: null,
  selectedClientId: null,
  startTag: null,
  checkedItems: [],
  observation: { meal: "", bowel: "", sleep: "", pain: "", mood: "" },
  serviceNotes: "",
  specialNotes: "특이사항 없음",
  signatures: { worker: null, recipient: null, socialWorker: null },
  recipientRelation: "본인",
  endTag: null,
  sent: false,
  finalChecklist: { plan: false, actual: false, order: false }, // 7단계 최종 점검 체크박스 상태
  autoExtension: null, // 5분 초과 지체 시 자동 30분 연장 정보
  banner: null // { type: 'warn'|'danger', message: '...' }
};

function selectedClient() {
  return SCHEDULE.find(c => c.id === state.selectedClientId) || null;
}

function setBanner(type, message) {
  state.banner = message ? { type, message } : null;
}

function fmtTime(d) {
  if (!d) return "-";
  return new Date(d).toLocaleString("ko-KR", { hour12: false });
}

// 계획서의 예정 시간("10:00 ~ 11:30")에서 종료 시각만 뽑아, 오늘 방문 날짜와 합쳐
// 실제 시각과 비교할 수 있는 Date로 만든다.
function scheduledEndDateTime(client, referenceDate) {
  if (!client || !client.time) return null;
  const parts = client.time.split("~");
  if (parts.length < 2) return null;
  const endStr = parts[1].trim(); // "11:30"
  const [h, m] = endStr.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const d = new Date(referenceDate);
  d.setHours(h, m, 0, 0);
  return d;
}

// 현지(한국) 날짜를 YYYY-MM-DD로 만든다.
// ⚠ new Date().toISOString()은 세계표준시(UTC) 기준이라, 한국 시간 자정 근처
//   (0시~9시)에는 하루 전 날짜로 잘못 계산된다. 반드시 이 함수를 써야 한다.
function toLocalDateStr(d) {
  const dt = new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// ---------------------------------------------------------------------
// 렌더링
// ---------------------------------------------------------------------

function renderAll() {
  renderStepbar();
  renderBanners();
  renderSteps();
  attachDynamicHandlers();
}

function renderStepbar() {
  const bar = document.getElementById("stepbar");
  bar.innerHTML = STEP_LABELS.map((_, i) => {
    const n = i + 1;
    let cls = "stepbar__dot";
    if (n < state.step || state.sent) cls += " done";
    else if (n === state.step) cls += " current";
    return `<div class="${cls}"></div>`;
  }).join("");
}

function renderBanners() {
  const el = document.getElementById("banners");
  if (!state.banner) { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="banner banner--${state.banner.type}">${state.banner.message}</div>`;
}

function stepCardClass(n) {
  if (state.sent) return "card locked";
  if (n < state.step) return "card"; // 완료된 단계도 내용은 보이되 되돌리기는 지원하지 않음(초보자 혼란 방지)
  if (n === state.step) return "card";
  return "card locked";
}

function renderSteps() {
  const html = [
    step1(), step2(), step3(), step4(), step5(), step6(), step7()
  ].join("");
  document.getElementById("steps").innerHTML = html;
}

// ---------------------------------------------------------------------
// 1단계: 로그인 확인
// ---------------------------------------------------------------------
function step1() {
  return `
    <div class="${stepCardClass(1)}">
      <p class="card__step">1단계</p>
      <p class="card__title">로그인 확인 (본인 계정)</p>
      <div class="field">
        <label class="field__label">요양보호사 본인 이름</label>
        <input type="text" id="workerName" placeholder="예: 박OO"
          value="${state.worker ? state.worker.name : (currentOrg.displayName || "")}"
          ${state.step > 1 ? "disabled" : ""} />
      </div>
      ${state.step === 1 ? `<button class="btn btn--block" onclick="confirmWorker()">본인 확인</button>` : ""}
    </div>
  `;
}

function confirmWorker() {
  const name = document.getElementById("workerName").value.trim();
  if (!name) { setBanner("warn", "본인 이름을 입력해야 다음 단계로 진행할 수 있습니다."); renderAll(); return; }
  state.worker = { name };
  state.step = 2;
  setBanner(null);
  renderAll();
}

// ---------------------------------------------------------------------
// 2단계: 시작 태그 (오늘 일정 선택 → 스캔)
// ---------------------------------------------------------------------
function step2() {
  if (state.step < 2) return "";
  const listLocked = state.step > 2;

  if (!SCHEDULE.length) {
    return `
      <div class="${stepCardClass(2)}">
        <p class="card__step">2단계</p>
        <p class="card__title">방문 시작 - 시작 태그 스캔</p>
        <div class="banner banner--warn">오늘 요일에 방문 일정이 등록된 수급자가 없습니다. "개인별 장기요양이용계획서 관리" 화면에서 오늘 요일이 포함된 방문 일정을 등록했는지 확인해주세요.</div>
      </div>
    `;
  }

  const list = SCHEDULE.map(c => `
    <div class="schedule-item ${state.selectedClientId === c.id ? "selected" : ""}"
         style="${listLocked ? "opacity:0.55;pointer-events:none;" : ""}"
         onclick="selectClient('${c.id}')">
      <div>
        <div class="schedule-item__name">${c.name}</div>
        <div class="schedule-item__meta">${c.address}</div>
      </div>
      <div class="schedule-item__meta">${c.time}</div>
    </div>
  `).join("");

  return `
    <div class="${stepCardClass(2)}">
      <p class="card__step">2단계</p>
      <p class="card__title">방문 시작 - 시작 태그 스캔</p>
      <div class="field">
        <label class="field__label">오늘 방문할 수급자를 선택하세요</label>
        ${list}
      </div>
      ${state.startTag
        ? `<div class="banner">시작 태그 스캔 완료 · ${fmtTime(state.startTag.time)}</div>`
        : (state.step === 2
            ? `<button class="btn btn--block" ${state.selectedClientId ? "" : "disabled"} onclick="scanStartTag()">시작 태그 스캔</button>`
            : "")
      }
    </div>
  `;
}

function selectClient(id) {
  if (state.step !== 2) return;
  state.selectedClientId = id;
  renderAll();
}

function scanStartTag() {
  const client = selectedClient();
  if (!client) return;

  const time = new Date();
  state.startTag = { time, geo: null };

  // 위치 확인은 되면 좋고, 안 되면 그냥 진행 (프로토타입이므로 막지 않음)
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      pos => { state.startTag.geo = { lat: pos.coords.latitude, lng: pos.coords.longitude }; },
      () => { state.startTag.geo = "확인불가"; }
    );
  }

  setBanner(null);
  state.step = 3;
  renderAll();
}

// ---------------------------------------------------------------------
// 3단계: 급여 제공 내용 체크 (계획에 있는 항목만 노출 — 구조적으로 허위청구 방지)
// ---------------------------------------------------------------------
function step3() {
  if (state.step < 3) return "";
  const client = selectedClient();
  if (!client) return "";

  const items = (client.serviceItemsFull || []).map(s => `
    <label class="check-item" style="align-items:flex-start;flex-direction:column;gap:2px;">
      <span style="display:flex;align-items:center;gap:8px;">
        <input type="checkbox" value="${s.item}"
          ${state.checkedItems.includes(s.item) ? "checked" : ""}
          ${state.step === 3 ? "" : "disabled"}
          onchange="toggleItem('${s.item}', this.checked)" />
        <strong>[${s.category}] ${s.item}</strong>
      </span>
      <span style="font-size:12px;color:var(--ink-soft);padding-left:24px;">
        계획서 제공방법: ${s.method} (${s.minutes}분, ${s.frequency})
      </span>
    </label>
  `).join("");

  return `
    <div class="${stepCardClass(3)}">
      <p class="card__step">3단계</p>
      <p class="card__title">급여 제공 내용 체크</p>
      <p class="sig-status">계획서에 등록된 항목만 표시됩니다. 계획에 없는 서비스는 체크할 수 없습니다. 체크 후 4단계 서비스 내용에는 계획서의 "제공방법"을 참고해 실제로 한 일을 구체적으로 풀어써주세요.</p>
      ${items}
      ${state.step === 3
        ? `<div style="margin-top:14px;">
             <button class="btn btn--block" ${state.checkedItems.length ? "" : "disabled"} onclick="confirmServices()">다음</button>
           </div>`
        : ""}
    </div>
  `;
}

function toggleItem(item, checked) {
  if (checked) { if (!state.checkedItems.includes(item)) state.checkedItems.push(item); }
  else { state.checkedItems = state.checkedItems.filter(i => i !== item); }
  renderAll();
}

function confirmServices() {
  if (!state.checkedItems.length) return;
  setBanner(null);
  state.step = 4;
  renderAll();
}

// ---------------------------------------------------------------------
// 4단계: 상태관찰 · 기록 (5가지 분류 선택 + 구체적 설명 추가, 5W1H, 복붙 금지 검사)
// ---------------------------------------------------------------------
const OBS_FIELDS = [
  { key: "meal", label: "식사",
    options: ["평소대로 섭취", "평소보다 적게 섭취(1/2 이하)", "거의 섭취 안함", "평소보다 많이 섭취"] },
  { key: "bowel", label: "배변",
    options: ["정상", "변비 증상", "설사", "실금(대변)", "실금(소변)", "기저귀 교환함"] },
  { key: "sleep", label: "수면",
    options: ["평소대로 수면", "잠들기 어려워함", "자주 깸", "낮잠 많이 잠", "불면 호소"] },
  { key: "pain", label: "통증",
    options: ["통증 호소 없음", "경미한 통증 호소", "심한 통증 호소"] },
  { key: "mood", label: "기분",
    options: ["밝고 안정적", "우울감 보임", "불안·초조함", "짜증·화남", "무기력함"] }
];

// 다음 버튼을 눌렀다가 경고가 떠서 화면이 다시 그려져도, 이미 고른 분류·적은 설명이
// 사라지지 않도록 임시로 붙잡아두는 자리 (아직 "저장 확정"은 아님).
function draftObs(key) {
  if (!state._draftObs) state._draftObs = {};
  if (!state._draftObs[key]) state._draftObs[key] = { preset: "", detail: "" };
  return state._draftObs[key];
}

function step4() {
  if (state.step < 4) return "";

  const obsInputs = OBS_FIELDS.map(f => {
    const d = draftObs(f.key);
    const opts = f.options.map(o =>
      `<option value="${o}" ${d.preset === o ? "selected" : ""}>${o}</option>`
    ).join("");
    return `
      <div class="field">
        <label class="field__label">${f.label} 상태 (분류를 먼저 선택하세요)</label>
        <select id="obs_${f.key}_preset" ${state.step === 4 ? "" : "disabled"}
          onchange="draftObs('${f.key}').preset = this.value;">
          <option value="">선택하세요</option>
          ${opts}
        </select>
        <input type="text" id="obs_${f.key}_detail" style="margin-top:6px;"
          placeholder="구체적으로 추가 설명 (선택 입력, 예: 죽만 조금 드심)"
          value="${d.detail}"
          oninput="draftObs('${f.key}').detail = this.value;"
          ${state.step === 4 ? "" : "disabled"} />
      </div>
    `;
  }).join("");

  return `
    <div class="${stepCardClass(4)}">
      <p class="card__step">4단계</p>
      <p class="card__title">수급자 상태 관찰 · 서비스 내용 기록</p>
      ${obsInputs}
      <div class="field">
        <label class="field__label">서비스 내용 (최소 3줄, 구체적으로 — 언제/무엇을/얼마나)</label>
        <textarea id="serviceNotes" rows="5"
          placeholder="예)&#10;오전 9시, 거실 청소기 및 걸레질(20분) 실시함.&#10;'어지럽다' 호소하여 침상 안정 도움.&#10;점심 식사량 평소 대비 1/2로 감소 관찰됨."
          oninput="state._draftServiceNotes = this.value;"
          ${state.step === 4 ? "" : "disabled"}>${state._draftServiceNotes !== undefined ? state._draftServiceNotes : state.serviceNotes}</textarea>
      </div>
      ${state.step === 4
        ? `<button class="btn btn--block" onclick="confirmObservation()">다음</button>`
        : ""}
    </div>
  `;
}

async function confirmObservation() {
  const obs = {};
  let missingPreset = false;
  for (const f of OBS_FIELDS) {
    const preset = document.getElementById("obs_" + f.key + "_preset").value;
    const detail = document.getElementById("obs_" + f.key + "_detail").value.trim();
    if (!preset) missingPreset = true;
    obs[f.key] = preset + (detail ? ` - ${detail}` : "");
  }
  const notesRaw = document.getElementById("serviceNotes").value;
  const lines = notesRaw.split("\n").map(l => l.trim()).filter(l => l.length >= 10);

  if (missingPreset) {
    setBanner("warn", "식사·배변·수면·통증·기분 5가지 모두 분류를 선택해야 합니다 (구체적 설명은 선택사항입니다).");
    renderAll();
    return;
  }
  if (lines.length < 3) {
    setBanner("warn", "서비스 내용은 구체적으로 최소 3줄 이상 적어주세요 (한 줄에 10자 이상). 예: '청소함. 양호함.' 같은 짧은 문구는 심사에서 반려될 수 있습니다.");
    renderAll();
    return;
  }

  // 복붙 금지: 같은 수급자의 직전 기록(서버에 저장된 것)과 완전히 똑같은 문구인지 확인
  const client = selectedClient();
  const combined = JSON.stringify(obs) + "||" + lines.join("\n");

  const { data: lastRecords, error } = await supabase
    .from("worklog_records")
    .select("observation, service_notes")
    .eq("client_id", client.id)
    .order("created_at", { ascending: false })
    .limit(1);

  if (!error && lastRecords && lastRecords.length) {
    const lastCombined = JSON.stringify(lastRecords[0].observation) + "||" + (lastRecords[0].service_notes || "");
    if (lastCombined === combined) {
      setBanner("danger", "직전 기록과 내용이 완전히 동일합니다. 실제 상태와 서비스 내용을 다시 확인해 다르게 작성해주세요. 동일 문구 반복은 심사에서 반려 사유가 됩니다.");
      renderAll();
      return;
    }
  }

  state.observation = obs;
  state.serviceNotes = lines.join("\n");
  setBanner(null);
  state.step = 5;
  renderAll();
}

// ---------------------------------------------------------------------
// 5단계: 특이사항
// ---------------------------------------------------------------------
function step5() {
  if (state.step < 5) return "";
  return `
    <div class="${stepCardClass(5)}">
      <p class="card__step">5단계</p>
      <p class="card__title">특이사항 및 건의사항</p>
      <p class="sig-status">낙상, 거부, 병원 동행, 보호자 요청 등이 있으면 반드시 기록하세요. 없으면 "특이사항 없음"으로 둡니다.</p>
      <div class="field">
        <textarea id="specialNotes" rows="3" ${state.step === 5 ? "" : "disabled"}>${state.specialNotes}</textarea>
      </div>
      ${state.step === 5
        ? `<button class="btn btn--block" onclick="confirmSpecialNotes()">다음</button>`
        : ""}
    </div>
  `;
}

function confirmSpecialNotes() {
  const val = document.getElementById("specialNotes").value.trim();
  state.specialNotes = val || "특이사항 없음";
  setBanner(null);
  state.step = 6;
  renderAll();
}

// ---------------------------------------------------------------------
// 6단계: 전자서명 (요양보호사 → 수급자/보호자 → 사회복지사, 순서 강제)
// ---------------------------------------------------------------------
function step6() {
  if (state.step < 6) return "";

  const relationOptions = ["본인", "보호자(아들)", "보호자(딸)", "서명불가(지문·도장 대체)"];

  return `
    <div class="${stepCardClass(6)}">
      <p class="card__step">6단계</p>
      <p class="card__title">전자서명 (정해진 순서로만 진행됩니다)</p>

      ${signerBlock("worker", "① 요양보호사 본인", state.worker ? state.worker.name : "", true)}

      <div class="field">
        <label class="field__label">② 수급자 / 보호자 관계</label>
        <select id="recipientRelation" ${state.signatures.worker && !state.signatures.recipient ? "" : "disabled"}
          onchange="state.recipientRelation=this.value; renderAll();">
          ${relationOptions.map(r => `<option value="${r}" ${state.recipientRelation === r ? "selected" : ""}>${r}</option>`).join("")}
        </select>
      </div>
      ${signerBlock("recipient", "② 수급자 / 보호자", "", !!state.signatures.worker)}

      ${signerBlock("socialWorker", "③ 사회복지사 (센터 최종 승인)", "", !!state.signatures.recipient)}

    </div>
  `;
}

function signerBlock(key, title, prefillName, unlocked) {
  const done = !!state.signatures[key];
  const canDraw = unlocked && !done && state.step === 6;
  const noSignAllowed = key === "recipient" && state.recipientRelation === "서명불가(지문·도장 대체)";
  const displayTitle = prefillName ? `${title} (${prefillName})` : title;

  return `
    <div class="field" style="${unlocked ? "" : "opacity:0.4;"}">
      <label class="field__label">${displayTitle}</label>
      ${done
        ? `<p class="sig-status done">서명 완료 · ${fmtTime(state.signatures[key].time)}</p>
           <img src="${state.signatures[key].dataUrl}" style="max-height:80px;border:1px solid var(--line);" />`
        : `
          <p class="sig-status">${unlocked ? "아래 칸에 직접 서명해주세요." : "이전 순서의 서명이 끝나야 진행할 수 있습니다."}</p>
          ${noSignAllowed
            ? `<button class="btn btn--block" onclick="confirmSignature('${key}', true)">서명 불가 확인 (지문·도장 대체함)</button>`
            : `
              <div class="sig-box">
                <canvas id="canvas_${key}" ${canDraw ? "" : "style=\"pointer-events:none;opacity:0.5;\""}></canvas>
              </div>
              <div class="btn-row">
                <button class="btn btn--ghost" ${canDraw ? "" : "disabled"} onclick="clearSignature('${key}')">지우기</button>
                <button class="btn" ${canDraw ? "" : "disabled"} onclick="confirmSignature('${key}', false)">서명 완료</button>
              </div>
            `
          }
        `
      }
    </div>
  `;
}

let signaturePads = {}; // key -> {ctx, drawing}

function initSignaturePad(key) {
  const canvas = document.getElementById("canvas_" + key);
  if (!canvas) return;
  // 캔버스 실제 픽셀 크기를 화면 크기에 맞춤 (흐릿하게 안 보이도록)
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
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 0) return false;
  }
  return true;
}

function confirmSignature(key, isNoSign) {
  const time = new Date();
  if (isNoSign) {
    state.signatures[key] = { dataUrl: "", time, noSign: true };
  } else {
    const pad = signaturePads[key];
    if (!pad || isCanvasBlank(pad.canvas)) {
      setBanner("warn", "서명이 비어 있습니다. 직접 서명한 뒤 완료를 눌러주세요.");
      renderAll();
      return;
    }
    state.signatures[key] = { dataUrl: pad.canvas.toDataURL(), time };
  }
  setBanner(null);

  if (state.signatures.worker && state.signatures.recipient && state.signatures.socialWorker) {
    state.step = 7;
  }
  renderAll();
}

function attachDynamicHandlers() {
  if (state.step === 6) {
    ["worker", "recipient", "socialWorker"].forEach(key => {
      const done = !!state.signatures[key];
      const noSignAllowed = key === "recipient" && state.recipientRelation === "서명불가(지문·도장 대체)";
      if (!done && !noSignAllowed) initSignaturePad(key);
    });
  }
}

// ---------------------------------------------------------------------
// 7단계: 종료 태그 및 전송
// ---------------------------------------------------------------------
function step7() {
  if (state.step < 7 && !state.sent) return "";

  if (state.sent) {
    const ext = state.autoExtension;
    return `
      <div class="card">
        <p class="card__step">완료</p>
        <p class="card__title">전송 완료</p>
        <div class="banner">이 방문 기록이 정상적으로 전송되었습니다. 시작태그 → 서비스 → 기록 → 3자 서명 → 종료태그 → 전송까지 모두 순서대로 완료했습니다.</div>
        ${ext ? `<div class="banner banner--warn">예정 시간보다 ${ext.overMinutes}분 지체되어 30분 연장 근무로 자동 처리되었습니다 (연장 종료 ${fmtTime(ext.extendedEnd)}).</div>` : ""}
        <button class="btn btn--block" onclick="printOfficialForm()">정식 서식으로 출력</button>
        <div class="btn-row" style="margin-top:10px;">
          <button class="btn btn--ghost btn--block" onclick="location.reload()">다음 방문 시작하기</button>
          <button class="btn btn--ghost btn--block" onclick="location.href='index.html'">처음 화면으로</button>
        </div>
      </div>
    `;
  }

  const client = selectedClient();
  const checklist = [
    { id: "chk_plan", key: "plan", label: "계획대로 했는가? (급여제공계획서 항목만 체크했는지)" },
    { id: "chk_true", key: "actual", label: "본대로 썼는가? (실제 관찰한 내용을 구체적으로 적었는지)" },
    { id: "chk_order", key: "order", label: "순서대로 서명했는가? (요양보호사 → 수급자/보호자 → 사회복지사)" }
  ];

  return `
    <div class="${stepCardClass(7)}">
      <p class="card__step">7단계</p>
      <p class="card__title">방문 종료 - 종료 태그 및 전송</p>

      <div class="final-check">
        ${checklist.map(c => `
          <label>
            <input type="checkbox" id="${c.id}"
              ${state.finalChecklist[c.key] || state.endTag ? "checked" : ""}
              ${state.endTag ? "disabled" : ""}
              onchange="state.finalChecklist['${c.key}']=this.checked; updateEndTagButton();" />
            ${c.label}
          </label>
        `).join("")}
      </div>

      ${state.endTag
        ? `<div class="banner">종료 태그 스캔 완료 · ${fmtTime(state.endTag.time)}</div>`
        : `<button class="btn btn--block" id="endTagBtn" ${allChecked(checklist) ? "" : "disabled"} onclick="scanEndTag()">종료 태그 스캔</button>`
      }

      ${state.endTag
        ? `<button class="btn btn--block" style="margin-top:10px;" onclick="sendRecord()">전송</button>`
        : ""}
    </div>
  `;
}

// 체크박스 하나를 누를 때마다 화면 전체를 다시 그리면(renderAll) 방금 누른
// 체크 표시 자체가 다시 그려지며 풀려버린다. 그래서 버튼의 활성/비활성만
// 직접 바꿔주고, 화면 전체는 다시 그리지 않는다.
function updateEndTagButton() {
  const btn = document.getElementById("endTagBtn");
  if (!btn) return;
  const allDone = state.finalChecklist.plan && state.finalChecklist.actual && state.finalChecklist.order;
  btn.disabled = !allDone;
}

function allChecked(checklist) {
  return checklist.every(c => state.finalChecklist[c.key]);
}

function scanEndTag() {
  const time = new Date();

  // 서명 시간 역전 금지: 종료태그 시간보다 수급자 서명 시간이 늦으면 오류
  const recipientTime = state.signatures.recipient && state.signatures.recipient.time;
  if (recipientTime && new Date(recipientTime) > time) {
    setBanner("danger", "오류: 수급자 서명 시간이 종료 태그 시간보다 늦습니다. 순서를 다시 확인해주세요.");
    renderAll();
    return;
  }

  // 5분 이상 지체 시 자동 30분 연장 근무 처리
  const client = selectedClient();
  const scheduledEnd = scheduledEndDateTime(client, state.startTag.time);
  let autoExtension = null;
  if (scheduledEnd) {
    const overMinutes = Math.round((time - scheduledEnd) / 60000);
    if (overMinutes > 5) {
      autoExtension = {
        scheduledEnd,
        overMinutes,
        extendedEnd: new Date(scheduledEnd.getTime() + 30 * 60000)
      };
      setBanner("warn", `예정 종료 시간(${fmtTime(scheduledEnd)})보다 ${overMinutes}분 지체되어, 30분 연장 근무로 자동 처리되었습니다.`);
    }
  }

  state.endTag = { time };
  state.autoExtension = autoExtension;
  if (!autoExtension) setBanner(null);
  renderAll();
}

async function sendRecord() {
  const client = selectedClient();

  // 방문일자를 YYYY-MM-DD로 따로 뽑아둔다.
  // → 나중에 달력 화면에서 "이 수급자, 이 날짜에 완료" 를 바로 찾아 표시할 수 있도록
  //   날짜(visitDate)와 수급자(clientId)를 조회하기 쉬운 형태로 남겨두는 것.
  const visitDate = toLocalDateStr(state.startTag.time);

  const sw = state.signatures.socialWorker;
  const worker = state.signatures.worker;
  const recipient = state.signatures.recipient;

  const row = {
    org_id: currentOrg.orgId,
    client_id: client.id,
    worker_id: currentUserId,
    worker_name: state.worker.name,
    visit_date: visitDate,
    start_tag: state.startTag.time,
    end_tag: state.endTag.time,
    checked_items: state.checkedItems,
    plan_service_items: client.serviceItemsFull, // 인쇄 시 정확한 구분(신체활동지원 등)을 계획서 원본에서 그대로 가져오기 위함
    observation: state.observation,
    service_notes: state.serviceNotes,
    special_notes: state.specialNotes,
    recipient_relation: state.recipientRelation,
    worker_sig_path: worker ? worker.dataUrl : null,
    worker_sig_time: worker ? worker.time : null,
    recipient_sig_path: (recipient && !recipient.noSign) ? recipient.dataUrl : null,
    recipient_sig_time: recipient ? recipient.time : null,
    recipient_no_sign: recipient ? !!recipient.noSign : false,
    sw_sig_path: sw ? sw.dataUrl : null,
    sw_sig_time: sw ? sw.time : null,
    auto_extension: state.autoExtension,
    status: "완료"
  };

  const { data, error } = await supabase.from("worklog_records").insert(row).select().single();

  if (error) {
    setBanner("danger", "전송 실패: " + error.message);
    renderAll();
    return;
  }

  state._lastRecord = {
    id: data.id,
    institution: { name: currentOrg.orgName },
    workerName: data.worker_name,
    clientName: client.name,
    clientAddress: client.address,
    clientBirthDate: client.birthDate,
    clientGrade: client.grade,
    clientCertNo: client.certNo,
    planServiceItems: data.plan_service_items,
    visitDate: data.visit_date,
    startTag: data.start_tag,
    endTag: data.end_tag,
    checkedItems: data.checked_items,
    observation: data.observation,
    serviceNotes: data.service_notes,
    specialNotes: data.special_notes,
    recipientRelation: data.recipient_relation,
    signatures: {
      worker: data.worker_sig_path ? { dataUrl: data.worker_sig_path, time: data.worker_sig_time } : null,
      recipient: data.recipient_no_sign
        ? { noSign: true, time: data.recipient_sig_time }
        : (data.recipient_sig_path ? { dataUrl: data.recipient_sig_path, time: data.recipient_sig_time } : null),
      socialWorker: data.sw_sig_path ? { dataUrl: data.sw_sig_path, time: data.sw_sig_time } : null
    },
    autoExtension: data.auto_extension
  };
  state.sent = true;
  setBanner(null);
  renderAll();
}

// ---------------------------------------------------------------------
// 정식 서식(장기요양급여 제공기록지) 형태로 출력하기
// 실제로 수집한 데이터만 사용한다 — 시간·항목 등 수집하지 않은 값은
// 지어내지 않고, 수집한 그대로(체크된 항목명, 실제 방문 시간)만 보여준다.
// ---------------------------------------------------------------------

function minutesBetween(start, end) {
  return Math.round((new Date(end) - new Date(start)) / 60000);
}

// 체크된 항목명을 계획서 원본의 "구분"(카테고리)으로 정확하게 묶는다.
// 추측하는 키워드 지도 대신, 실제로 이 수급자의 계획서에 적힌 카테고리를 그대로 쓴다.
// (공단 서식 기준 분류는 4개가 아니라 7개까지 있을 수 있어, 정해진 목록으로 미리
//  제한하지 않고 계획서에 실제 존재하는 분류만 사용한다.)
function categorizeByPlan(checkedItems, planServiceItems) {
  const items = planServiceItems || [];
  const buckets = {};
  checkedItems.forEach(name => {
    const found = items.find(s => s.item === name);
    const cat = (found && found.category) ? found.category : "기타";
    if (!buckets[cat]) buckets[cat] = [];
    buckets[cat].push(name);
  });
  return buckets;
}

function renderPrintableFormHTML(r) {
  const buckets = categorizeByPlan(r.checkedItems, r.planServiceItems);
  const totalMinutes = minutesBetween(r.startTag, r.endTag);

  const serviceRows = Object.keys(buckets).map(cat => `
    <tr>
      <th>${cat}</th>
      <td>${buckets[cat].length ? buckets[cat].join(", ") : "해당 없음"}</td>
    </tr>
  `).join("");

  const obsRows = OBS_FIELDS.map(f => `
    <tr><th>${f.label}</th><td>${r.observation[f.key] || "-"}</td></tr>
  `).join("");

  function sigCell(key, label) {
    const s = r.signatures[key];
    if (!s) return `<td>${label}<br/>(서명 없음)</td>`;
    if (s.noSign) return `<td>${label}<br/>서명불가(지문·도장 대체) · ${fmtTime(s.time)}</td>`;
    return `<td>${label}<br/><img src="${s.dataUrl}" style="max-height:60px;" /><br/>${fmtTime(s.time)}</td>`;
  }

  return `
    <!DOCTYPE html>
    <html lang="ko">
    <head>
    <meta charset="UTF-8" />
    <title>장기요양급여 제공기록지 - ${r.clientName}</title>
    <style>
      body { font-family: "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; color: #1F2A24; margin: 24px; }
      h1 { font-size: 18px; text-align: center; margin-bottom: 4px; }
      p.sub { text-align: center; color: #5B6660; font-size: 13px; margin-top: 0; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; }
      th, td { border: 1px solid #C9CFC9; padding: 8px 10px; text-align: left; }
      th { background: #E6EEEA; width: 150px; }
      .notes { border: 1px solid #C9CFC9; padding: 10px; font-size: 13px; white-space: pre-wrap; margin-bottom: 16px; }
      @media print { .no-print { display: none; } }
    </style>
    </head>
    <body>
      <h1>장기요양급여 제공기록지 (방문요양)</h1>
      <p class="sub">${r.institution.name}</p>

      <table>
        <tr><th>수급자 성명</th><td>${r.clientName}</td><th>생년월일</th><td>${r.clientBirthDate}</td></tr>
        <tr><th>장기요양등급</th><td>${r.clientGrade}</td><th>인정번호</th><td>${r.clientCertNo}</td></tr>
        <tr><th>담당 요양보호사</th><td>${r.workerName}</td><th>방문일자</th><td>${r.visitDate}</td></tr>
        <tr><th>시작 시각</th><td>${fmtTime(r.startTag)}</td><th>종료 시각</th><td>${fmtTime(r.endTag)} (총 ${totalMinutes}분)</td></tr>
        ${r.autoExtension ? `<tr><th>연장 근무</th><td colspan="3">예정 종료(${fmtTime(r.autoExtension.scheduledEnd)})보다 ${r.autoExtension.overMinutes}분 지체 → 30분 자동 연장 (연장 종료 ${fmtTime(r.autoExtension.extendedEnd)})</td></tr>` : ""}
      </table>

      <table>${serviceRows}</table>

      <table>${obsRows}</table>

      <p><strong>서비스 내용</strong></p>
      <div class="notes">${r.serviceNotes}</div>

      <p><strong>특이사항</strong></p>
      <div class="notes">${r.specialNotes}</div>

      <table>
        <tr>
          ${sigCell("worker", "① 요양보호사")}
          ${sigCell("recipient", "② 수급자/보호자 (" + r.recipientRelation + ")")}
          ${sigCell("socialWorker", "③ 사회복지사")}
        </tr>
      </table>

      <p class="no-print" style="text-align:center;">
        <button onclick="window.print()">인쇄하기</button>
      </p>
    </body>
    </html>
  `;
}

function printOfficialForm() {
  const record = state._lastRecord;
  if (!record) return;
  const win = window.open("", "_blank");
  if (!win) {
    setBanner("warn", "팝업이 차단되어 출력 창을 열 수 없습니다. 브라우저의 팝업 차단을 해제해주세요.");
    renderAll();
    return;
  }
  win.document.write(renderPrintableFormHTML(record));
  win.document.close();
  win.focus();
}

// 시작
async function init() {
  try {
    const ctx = await requireOrgContext();
    if (!ctx) return;
    currentOrg = ctx.org;
    currentUserId = ctx.session.user.id;
    document.getElementById("orgBar").innerHTML =
      `${ctx.org.orgName} · <a href="care-plan.html">계획서로</a> · <a href="#" onclick="signOut();return false;">로그아웃</a>`;

    SCHEDULE = await loadTodaySchedule();
    renderAll();
  } catch (err) {
    console.error("초기화 실패:", err);
    window.location.href = "login.html";
  }
}
init();


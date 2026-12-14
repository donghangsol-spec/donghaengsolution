// =====================================================================
// 동행솔루션 — 업무수행일지 확인 (사회복지사용)
// worklog-flow.html에서 전송한 방문 기록(worklog_records 표)을
// 센터 내부용 "업무기록지" 6칸 형식으로 정리해서 보여주고,
// 사회복지사가 확인 서명을 추가할 수 있게 한다.
// 급여제공기록지(공단 제출용)와는 다른, 센터 내부 관리 문서이다.
// =====================================================================

let currentOrg = null;
let currentUserId = null;
let view = "list";     // 'list' | 'detail'
let records = [];
let selectedId = null;
let banner = null;
let signaturePad = null;

function setBanner(type, message) {
  banner = message ? { type, message } : null;
}
function renderBanners() {
  const el = document.getElementById("banners");
  el.innerHTML = banner ? `<div class="card" style="border-left:3px solid var(--warn);background:var(--warn-soft);color:var(--warn);">${banner.message}</div>` : "";
}

function fmtTimeOnly(d) {
  if (!d) return "-";
  return new Date(d).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
}
function minutesBetween(start, end) {
  return Math.round((new Date(end) - new Date(start)) / 60000);
}

// 서버 표(worklog_records + 연결된 care_plans의 수급자명/등급)를 화면에서
// 쓰던 것과 같은 모양으로 바꾼다.
function rowToRecord(row) {
  return {
    id: row.id,
    visitDate: row.visit_date,
    startTag: row.start_tag,
    endTag: row.end_tag,
    checkedItems: row.checked_items || [],
    observation: row.observation || {},
    serviceNotes: row.service_notes || "",
    specialNotes: row.special_notes || "",
    workerName: row.worker_name,
    clientName: row.care_plans ? row.care_plans.client_name : "(알 수 없음)",
    clientGrade: row.care_plans ? row.care_plans.grade : "-",
    autoExtension: row.auto_extension,
    swReview: row.sw_review_name
      ? { name: row.sw_review_name, sig: row.sw_review_sig_path, time: row.sw_review_time }
      : null
  };
}

async function loadRecordsFromServer() {
  const { data, error } = await supabase
    .from("worklog_records")
    .select("*, care_plans(client_name, grade)")
    .eq("org_id", currentOrg.orgId)
    .order("visit_date", { ascending: false });

  if (error) {
    setBanner("danger", "기록을 불러오지 못했습니다: " + error.message);
    return [];
  }
  return (data || []).map(rowToRecord);
}

// 6칸 중 "오늘 한 일" 요약 — 체크한 항목명을 그대로 나열
function summaryOfWork(r) {
  return (r.checkedItems || []).join(", ") || "-";
}

// 6칸 중 "수급자 컨디션" 요약 — 식사·배변·수면·통증·기분 5가지를 한 줄로
function summaryOfCondition(r) {
  const o = r.observation || {};
  const labels = { meal: "식사", bowel: "배변", sleep: "수면", pain: "통증", mood: "기분" };
  return Object.keys(labels).map(k => `${labels[k]}: ${o[k] || "-"}`).join(" · ");
}

function renderAll() {
  renderBanners();
  const root = document.getElementById("root");
  root.innerHTML = view === "list" ? renderList() : renderDetail();
  attachDynamicHandlers();
}

// ---------------------------------------------------------------------
// 목록 화면
// ---------------------------------------------------------------------
function renderList() {
  if (!records.length) {
    return `<div class="card">아직 전송된 방문 기록이 없습니다. 요양사랑에서 방문 업무를 전송하면 여기에 나타납니다.</div>`;
  }

  const sorted = [...records].sort((a, b) => (b.visitDate < a.visitDate ? -1 : 1));

  const exportBtn = `<button class="btn btn--ghost btn--block" style="margin-bottom:12px;" onclick="exportToExcel()">엑셀로 다운로드 (${records.length}건)</button>`;

  return exportBtn + sorted.map(r => {
    const mins = minutesBetween(r.startTag, r.endTag);
    const reviewed = !!r.swReview;
    return `
      <div class="card list-card" onclick="openDetail('${r.id}')">
        <div class="list-card__top">
          <div>
            <div class="list-card__title">${r.clientName} <span style="font-weight:400;color:var(--ink-soft);font-size:13px;">/ ${r.clientGrade}</span></div>
            <div class="list-card__meta">${r.visitDate} ${fmtTimeOnly(r.startTag)}~${fmtTimeOnly(r.endTag)} (${mins}분) · 작성 ${r.workerName}</div>
          </div>
          ${reviewed ? `<span class="badge badge--done">확인 완료</span>` : `<span class="badge badge--wait">확인 대기</span>`}
        </div>
        <div class="kv"><b>오늘 한 일</b> ${summaryOfWork(r)}</div>
      </div>
    `;
  }).join("");
}

function openDetail(id) {
  selectedId = id;
  view = "detail";
  setBanner(null);
  renderAll();
}

function backToList() {
  selectedId = null;
  view = "list";
  setBanner(null);
  renderAll();
}

// ---------------------------------------------------------------------
// 상세 화면 (업무기록지 6칸 + 사회복지사 확인)
// ---------------------------------------------------------------------
function renderDetail() {
  const r = records.find(x => x.id === selectedId);
  if (!r) return `<div class="card">기록을 찾을 수 없습니다.</div><button class="btn btn--ghost btn--block" onclick="backToList()">목록으로</button>`;

  const mins = minutesBetween(r.startTag, r.endTag);
  const reviewed = !!r.swReview;

  return `
    <div class="card">
      <p class="kv"><b>1. 일자/시간</b><br/>${r.visitDate} ${fmtTimeOnly(r.startTag)}~${fmtTimeOnly(r.endTag)} (${mins}분)${r.autoExtension ? ` <span style="color:var(--warn);font-weight:700;">· 30분 연장(${r.autoExtension.overMinutes}분 지체)</span>` : ""}</p>
      <p class="kv"><b>2. 수급자명/등급</b><br/>${r.clientName} / ${r.clientGrade}</p>
      <p class="kv"><b>3. 오늘 한 일</b></p>
      <div class="notes">${summaryOfWork(r)}\n\n${r.serviceNotes || ""}</div>
      <p class="kv" style="margin-top:12px;"><b>4. 수급자 컨디션</b><br/>${summaryOfCondition(r)}</p>
      <p class="kv"><b>5. 특이사항 및 건의</b></p>
      <div class="notes">${r.specialNotes || "없음"}</div>
      <p class="kv" style="margin-top:12px;"><b>6. 서명 — 요양보호사</b><br/>${r.workerName} (${fmtTimeOnly(r.startTag)} 방문 기록)</p>
    </div>

    <div class="card">
      <p class="kv"><b>사회복지사 확인</b></p>
      ${reviewed
        ? `
          <p class="sig-status done">확인 완료 · ${r.swReview.name} · ${fmtTimeOnly(r.swReview.time)}</p>
          <img src="${r.swReview.sig}" style="max-height:70px;border:1px solid var(--line);" />
        `
        : `
          <div class="field">
            <label class="field__label">사회복지사 이름</label>
            <input type="text" id="swName" />
          </div>
          <div class="sig-box"><canvas id="canvas_sw"></canvas></div>
          <div class="btn-row">
            <button class="btn btn--ghost" onclick="clearSig()">지우기</button>
            <button class="btn" onclick="confirmReview()">확인 서명</button>
          </div>
        `
      }
    </div>

    <button class="btn btn--block" style="margin-top:4px;" onclick="printWorklogForm('${r.id}')">표준 양식으로 출력</button>
    <button class="btn btn--ghost btn--block" style="margin-top:8px;" onclick="backToList()">목록으로</button>
  `;
}

// ---------------------------------------------------------------------
// 서명 캔버스
// ---------------------------------------------------------------------
function initSignaturePad() {
  const canvas = document.getElementById("canvas_sw");
  if (!canvas) return;
  if (signaturePad && signaturePad.canvas === canvas) return; // 같은 캔버스면 다시 초기화하지 않음 (그리던 내용 보존)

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

  signaturePad = { canvas, ctx };
}

function clearSig() {
  if (!signaturePad) return;
  signaturePad.ctx.clearRect(0, 0, signaturePad.canvas.width, signaturePad.canvas.height);
}

function isCanvasBlank(canvas) {
  const ctx = canvas.getContext("2d");
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < data.length; i += 4) { if (data[i] !== 0) return false; }
  return true;
}

async function confirmReview() {
  const name = document.getElementById("swName").value.trim();
  if (!name) {
    setBanner("warn", "사회복지사 이름을 입력해주세요.");
    renderBanners();
    return;
  }
  if (!signaturePad || isCanvasBlank(signaturePad.canvas)) {
    setBanner("warn", "서명이 비어 있습니다. 직접 서명한 뒤 확인 서명을 눌러주세요.");
    renderBanners();
    return;
  }

  const sigDataUrl = signaturePad.canvas.toDataURL();

  const { data, error } = await supabase.rpc("confirm_worklog_review", {
    p_record_id: selectedId,
    p_name: name,
    p_sig_path: sigDataUrl
  });

  if (error) {
    setBanner("danger", "확인 처리 실패: " + error.message);
    renderBanners();
    return;
  }

  const idx = records.findIndex(x => x.id === selectedId);
  if (idx !== -1) {
    records[idx].swReview = { name: data.sw_review_name, sig: data.sw_review_sig_path, time: data.sw_review_time };
  }
  setBanner(null);
  renderAll();
}

function attachDynamicHandlers() {
  if (view === "detail") initSignaturePad();
}

// ---------------------------------------------------------------------
// 엑셀로 다운로드 — 업무기록지 6칸 형식 그대로
// ---------------------------------------------------------------------
function exportToExcel() {
  const rows = records.map(r => {
    const mins = minutesBetween(r.startTag, r.endTag);
    return {
      "일자": r.visitDate,
      "시간": `${fmtTimeOnly(r.startTag)}~${fmtTimeOnly(r.endTag)} (${mins}분)`,
      "연장근무": r.autoExtension ? `30분 연장 (${r.autoExtension.overMinutes}분 지체)` : "",
      "수급자명": r.clientName,
      "등급": r.clientGrade,
      "오늘 한 일": summaryOfWork(r),
      "서비스 내용 상세": r.serviceNotes || "",
      "수급자 컨디션": summaryOfCondition(r),
      "특이사항 및 건의": r.specialNotes || "",
      "작성(요양보호사)": r.workerName,
      "사회복지사 확인": r.swReview ? `${r.swReview.name} (${fmtTimeOnly(r.swReview.time)})` : "확인 대기"
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [
    { wch: 12 }, { wch: 18 }, { wch: 16 }, { wch: 10 }, { wch: 8 }, { wch: 24 },
    { wch: 36 }, { wch: 30 }, { wch: 24 }, { wch: 12 }, { wch: 18 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "업무기록지");
  XLSX.writeFile(wb, `동행솔루션_업무기록지_${todayDateStr()}.xlsx`);
}

function todayDateStr() {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------
// 업무기록지 표준 양식(6칸)으로 출력
// ---------------------------------------------------------------------
function renderWorklogPrintHTML(r) {
  const mins = minutesBetween(r.startTag, r.endTag);
  const reviewed = !!r.swReview;

  const swCell = reviewed
    ? `<img src="${r.swReview.sig}" style="max-height:55px;" /><br/>${r.swReview.name} · ${fmtTimeOnly(r.swReview.time)}`
    : "확인 대기";

  return `
    <!DOCTYPE html>
    <html lang="ko">
    <head>
    <meta charset="UTF-8" />
    <title>업무기록지 - ${r.clientName}</title>
    <style>
      body { font-family: "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; color: #1F2A24; margin: 24px; }
      h1 { font-size: 18px; text-align: center; margin-bottom: 4px; }
      p.sub { text-align: center; color: #5B6660; font-size: 13px; margin-top: 0; margin-bottom: 20px; }
      table { width: 100%; border-collapse: collapse; font-size: 13px; }
      th, td { border: 1px solid #C9CFC9; padding: 10px 12px; text-align: left; vertical-align: top; }
      th { background: #E6EEEA; width: 130px; }
      .notes { white-space: pre-wrap; min-height: 40px; }
      @media print { .no-print { display: none; } }
    </style>
    </head>
    <body>
      <h1>업무기록지</h1>
      <p class="sub">센터 내부 관리용 · 급여제공기록지(공단 제출용)와는 다른 문서입니다</p>

      <table>
        <tr><th>1. 일자/시간</th><td>${r.visitDate} ${fmtTimeOnly(r.startTag)}~${fmtTimeOnly(r.endTag)} (${mins}분)${r.autoExtension ? ` · 30분 연장(${r.autoExtension.overMinutes}분 지체)` : ""}</td></tr>
        <tr><th>2. 수급자명/등급</th><td>${r.clientName} / ${r.clientGrade}</td></tr>
        <tr><th>3. 오늘 한 일</th><td class="notes">${summaryOfWork(r)}\n\n${r.serviceNotes || ""}</td></tr>
        <tr><th>4. 수급자 컨디션</th><td>${summaryOfCondition(r)}</td></tr>
        <tr><th>5. 특이사항 및 건의</th><td class="notes">${r.specialNotes || "없음"}</td></tr>
        <tr><th>6. 서명 — 요양보호사</th><td>${r.workerName} (${fmtTimeOnly(r.startTag)} 방문 기록)</td></tr>
        <tr><th>사회복지사 확인</th><td>${swCell}</td></tr>
      </table>

      <p class="no-print" style="text-align:center;margin-top:20px;">
        <button onclick="window.print()">인쇄하기</button>
      </p>
    </body>
    </html>
  `;
}

function printWorklogForm(id) {
  const r = records.find(x => x.id === id);
  if (!r) return;
  const win = window.open("", "_blank");
  if (!win) {
    setBanner("warn", "팝업이 차단되어 출력 창을 열 수 없습니다. 브라우저의 팝업 차단을 해제해주세요.");
    renderBanners();
    return;
  }
  win.document.write(renderWorklogPrintHTML(r));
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

    records = await loadRecordsFromServer();
    renderAll();
  } catch (err) {
    console.error("초기화 실패:", err);
    window.location.href = "login.html";
  }
}
init();

// =====================================================================
// 동행솔루션 — 모니터링 방문 기록 (사회복지사가 어르신 댁 방문 시 남기는 기록)
// 확인자(예: 센터장)가 그 내용을 확인했음을 표시하는 기능까지 포함.
// 이제 서버(monitoring_records 표)에 저장되어 다른 기기에서도 보인다.
// 다만 자동 알림(푸시·문자)은 아직 없어서, 확인자가 이 화면을 직접 열어야 한다.
// =====================================================================

let currentOrg = null;
let currentUserId = null;

let view = "list"; // 'list' | 'new' | 'detail'
let records = [];
let selectedId = null;
let draft = null;
let banner = null;

function setBanner(type, message) {
  banner = message ? { type, message } : null;
}
function renderBanners() {
  const el = document.getElementById("banners");
  el.innerHTML = banner ? `<div class="card" style="border-left:3px solid var(--warn);background:var(--warn-soft);color:var(--warn);">${banner.message}</div>` : "";
}

function fmtTime(d) {
  if (!d) return "-";
  return new Date(d).toLocaleString("ko-KR", { hour12: false });
}

function rowToRecord(row) {
  return {
    id: row.id,
    clientId: row.client_id,
    clientName: row.care_plans ? row.care_plans.client_name : "(알 수 없음)",
    visitedAt: row.visited_at,
    content: row.content,
    writerName: row.writer_name,
    confirmerName: row.confirmer_name,
    status: row.status,
    confirmedBy: row.confirmed_by,
    confirmedAt: row.confirmed_at
  };
}

async function loadRecordsFromServer() {
  const { data, error } = await supabase
    .from("monitoring_records")
    .select("*, care_plans(client_name)")
    .eq("org_id", currentOrg.orgId)
    .order("visited_at", { ascending: false });

  if (error) {
    setBanner("danger", "기록을 불러오지 못했습니다: " + error.message);
    return [];
  }
  return (data || []).map(rowToRecord);
}

async function loadClientOptions() {
  const { data, error } = await supabase
    .from("care_plans")
    .select("id, client_name")
    .eq("org_id", currentOrg.orgId);
  if (error) { console.error(error); return []; }
  return (data || []).map(p => ({ id: p.id, name: p.client_name || "(이름 미입력)" }));
}

function renderAll() {
  renderBanners();
  const root = document.getElementById("root");
  if (view === "list") root.innerHTML = renderList();
  else if (view === "new") root.innerHTML = renderNewForm();
  else root.innerHTML = renderDetail();
}

// ---------------------------------------------------------------------
// 목록
// ---------------------------------------------------------------------
function renderList() {
  const newBtn = `<button class="btn btn--block" style="margin-bottom:12px;" onclick="startNew()">+ 새 모니터링 기록</button>`;

  if (!records.length) {
    return newBtn + `<div class="card">아직 등록된 모니터링 방문 기록이 없습니다.</div>`;
  }

  const sorted = [...records].sort((a, b) => new Date(b.visitedAt) - new Date(a.visitedAt));
  const rows = sorted.map(r => `
    <div class="card list-card" onclick="openDetail('${r.id}')">
      <div class="list-card__top">
        <div>
          <div class="list-card__title">${r.clientName}</div>
          <div class="list-card__meta">${fmtTime(r.visitedAt)} · 작성 ${r.writerName} · 확인자 지정: ${r.confirmerName}</div>
        </div>
        ${r.status === "확인완료" ? `<span class="badge badge--done">확인 완료</span>` : `<span class="badge badge--wait">확인 대기</span>`}
      </div>
    </div>
  `).join("");

  return newBtn + rows;
}

// ---------------------------------------------------------------------
// 새 기록 작성
// ---------------------------------------------------------------------
async function startNew() {
  const clientOptions = await loadClientOptions();
  draft = {
    clientId: clientOptions[0] ? clientOptions[0].id : "",
    visitedAt: new Date(),
    content: "",
    writerName: "",
    confirmerName: ""
  };
  draft._clientOptions = clientOptions;
  view = "new";
  setBanner(null);
  renderAll();
}

function renderNewForm() {
  const opts = draft._clientOptions;

  if (!opts.length) {
    return `
      <div class="card">등록된 계획서가 없어 수급자를 선택할 수 없습니다. 계획서를 먼저 만들어주세요.</div>
      <button class="btn btn--ghost btn--block" onclick="backToList()">목록으로</button>
    `;
  }

  return `
    <div class="card">
      <p class="card__title">새 모니터링 방문 기록</p>
      <div class="field">
        <label class="field__label">수급자</label>
        <select onchange="draft.clientId=this.value">
          ${opts.map(o => `<option value="${o.id}" ${draft.clientId === o.id ? "selected" : ""}>${o.name}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label class="field__label">방문 일시</label>
        <input type="text" value="${fmtTime(draft.visitedAt)}" disabled />
      </div>
      <div class="field">
        <label class="field__label">모니터링 내용 (관찰한 것, 요양보호사 근무 상태 등)</label>
        <textarea oninput="draft.content=this.value" placeholder="예: 정시 방문 확인, 서비스 제공 상태 양호. 수급자 특이사항 없음."></textarea>
      </div>
      <div class="field">
        <label class="field__label">작성자 (사회복지사)</label>
        <input type="text" oninput="draft.writerName=this.value" />
      </div>
      <div class="field">
        <label class="field__label">확인자 지정 (예: 센터장 이름)</label>
        <input type="text" oninput="draft.confirmerName=this.value" placeholder="예: 김센터장" />
      </div>
      <div class="btn-row">
        <button class="btn btn--ghost btn--block" onclick="backToList()">취소</button>
        <button class="btn btn--block" onclick="saveNew()">저장</button>
      </div>
    </div>
  `;
}

async function saveNew() {
  if (!draft.content.trim()) { setBanner("warn", "모니터링 내용을 입력해주세요."); renderAll(); return; }
  if (!draft.writerName.trim()) { setBanner("warn", "작성자(사회복지사) 이름을 입력해주세요."); renderAll(); return; }
  if (!draft.confirmerName.trim()) { setBanner("warn", "확인자를 지정해주세요."); renderAll(); return; }

  const row = {
    org_id: currentOrg.orgId,
    client_id: draft.clientId,
    visited_at: draft.visitedAt,
    content: draft.content.trim(),
    writer_id: currentUserId,
    writer_name: draft.writerName.trim(),
    confirmer_name: draft.confirmerName.trim(),
    status: "확인대기"
  };

  const { data, error } = await supabase
    .from("monitoring_records")
    .insert(row)
    .select("*, care_plans(client_name)")
    .single();

  if (error) {
    setBanner("danger", "저장 실패: " + error.message);
    renderAll();
    return;
  }

  records.unshift(rowToRecord(data));

  draft = null;
  view = "list";
  setBanner("hint", "모니터링 방문 기록이 저장되었습니다.");
  renderAll();
}

function backToList() {
  draft = null;
  view = "list";
  setBanner(null);
  renderAll();
}

// ---------------------------------------------------------------------
// 상세 및 확인 처리
// ---------------------------------------------------------------------
function openDetail(id) {
  selectedId = id;
  view = "detail";
  setBanner(null);
  renderAll();
}

function renderDetail() {
  const r = records.find(x => x.id === selectedId);
  if (!r) return `<div class="card">기록을 찾을 수 없습니다.</div><button class="btn btn--ghost btn--block" onclick="backToList()">목록으로</button>`;

  return `
    <div class="card">
      <p class="kv"><b>수급자</b><br/>${r.clientName}</p>
      <p class="kv"><b>방문 일시</b><br/>${fmtTime(r.visitedAt)}</p>
      <p class="kv"><b>모니터링 내용</b></p>
      <div class="notes">${r.content}</div>
      <p class="kv" style="margin-top:10px;"><b>작성자</b> ${r.writerName}</p>
      <p class="kv"><b>확인자 지정</b> ${r.confirmerName}</p>
    </div>

    <div class="card">
      <p class="kv"><b>확인 처리</b></p>
      ${r.status === "확인완료"
        ? `<p style="color:var(--accent);font-weight:700;font-size:13px;">확인 완료 · ${r.confirmedBy} · ${fmtTime(r.confirmedAt)}</p>`
        : `
          <div class="field">
            <label class="field__label">확인자 이름 (${r.confirmerName} 본인 확인)</label>
            <input type="text" id="confirmerInput" placeholder="이름 입력 후 확인 처리" />
          </div>
          <button class="btn btn--block" onclick="confirmRecord()">확인 처리</button>
        `
      }
    </div>

    <button class="btn btn--ghost btn--block" onclick="backToList()">목록으로</button>
  `;
}

async function confirmRecord() {
  const name = document.getElementById("confirmerInput").value.trim();
  if (!name) { setBanner("warn", "확인자 이름을 입력해주세요."); renderBanners(); return; }

  const { data, error } = await supabase.rpc("confirm_monitoring_record", {
    p_record_id: selectedId,
    p_confirmed_by: name
  });

  if (error) {
    setBanner("danger", "확인 처리 실패: " + error.message);
    renderBanners();
    return;
  }

  const idx = records.findIndex(x => x.id === selectedId);
  if (idx !== -1) {
    records[idx].status = data.status;
    records[idx].confirmedBy = data.confirmed_by;
    records[idx].confirmedAt = data.confirmed_at;
  }
  setBanner(null);
  renderAll();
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

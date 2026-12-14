// =====================================================================
// 동행솔루션 업무일지 앱 — 모든 화면이 함께 쓰는 서버 연결 설정
// 이 값들은 "공개해도 안전한 값"이다 (publishable/anon key).
// =====================================================================

// const 대신 var를 쓴다 — 이 파일이 실수로(캐시 문제 등으로) 두 번 불러와져도
// "이미 선언됨" 오류로 화면 전체가 멈추는 일이 없도록 하기 위함.
var SUPABASE_URL = "https://rcyqwyrzpqbqhyurwhpy.supabase.co";
var SUPABASE_ANON_KEY = "sb_publishable_Tl9s_QvdfkMlNAsDm-jOsg_khoXPy2h";

// 이미 만들어진 연결이 있으면 재사용하고, 없을 때만 새로 만든다.
var supabase = window.__dhSupabaseClient || window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.__dhSupabaseClient = supabase;

// 로그인 안 되어 있으면 로그인 화면으로 보낸다. 되어 있으면 세션을 반환한다.
async function requireLogin() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    window.location.href = "login.html";
    return null;
  }
  return session;
}

// 로그인한 사람이 소속된 요양기관 목록을 가져온다.
async function fetchMyOrgs() {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return [];

  const { data, error } = await supabase
    .from("care_org_members")
    .select("org_id, role, display_name, care_organizations(name)")
    .eq("user_id", userData.user.id);

  if (error) { console.error(error); return []; }

  return (data || []).map(row => ({
    orgId: row.org_id,
    orgName: row.care_organizations ? row.care_organizations.name : "(이름 없음)",
    role: row.role,
    displayName: row.display_name
  }));
}

// 지금 이 기기에서 "선택된 요양기관"을 기억해둔다 (데이터 자체가 아니라
// 화면 편의를 위한 값이라 여기는 localStorage를 써도 괜찮다).
function getSelectedOrgId() {
  return localStorage.getItem("dh_selected_org_id");
}
function setSelectedOrgId(orgId) {
  localStorage.setItem("dh_selected_org_id", orgId);
}

// 로그인 + 소속 요양기관까지 확인해서 {session, org} 형태로 반환.
// 소속이 없거나 여러 곳이라 선택이 필요하면 onboarding.html로 보낸다.
async function requireOrgContext() {
  const session = await requireLogin();
  if (!session) return null;

  const orgs = await fetchMyOrgs();
  if (!orgs.length) {
    window.location.href = "onboarding.html";
    return null;
  }

  let selectedId = getSelectedOrgId();
  let org = orgs.find(o => o.orgId === selectedId);

  if (!org) {
    if (orgs.length === 1) {
      org = orgs[0];
      setSelectedOrgId(org.orgId);
    } else {
      window.location.href = "onboarding.html";
      return null;
    }
  }

  return { session, org, allOrgs: orgs };
}

async function signOut() {
  await supabase.auth.signOut();
  localStorage.removeItem("dh_selected_org_id");
  window.location.href = "login.html";
}

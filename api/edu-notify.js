// 복지에듀 수강 신청 알림 메일 (복지에듀 서버가 대신 요청)
// - 복지에듀에는 메일 키가 없어서, 이 사이트에 있는 Resend 키로 보낸다.
// - 메일 내용과 받는 사람은 복지에듀 저장소 함수(claim_course_request_notice)가
//   신청자/관리자 본인 권한으로 한 번만 내어 주는 값만 쓴다(아무 주소로나 못 보냄).
//   new    → 관리자(EDU_NOTIFY_TO)에게 새 신청 알림
//   result → 신청한 수강생(가입 이메일)에게 승인·반려 결과
const BOKJI_URL = 'https://qynygxixhnokghglsooc.supabase.co'; // 복지에듀 저장소 주소(고정)
const DEFAULT_ADMIN_TO = 'donghangsol@gmail.com';

const line = (v, max) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);

export function buildEduMail(info, site) {
  const title = line(info.course_title, 80);
  if (info.event === 'new') {
    return {
      subject: `[복지에듀 수강 신청] ${line(info.name, 30)} · ${title}`,
      text: `새 수강 신청이 들어왔습니다.\n\n과정: ${title}\n신청자: ${line(info.name, 30)}\n연락처: ${line(info.phone, 30)}\n소속: ${line(info.org_name, 80) || '-'}\n신청 이유: ${String(info.reason ?? '-').slice(0, 500)}\n\n승인·반려하기: ${site}/admin/requests`,
    };
  }
  const ok = info.status === 'approved';
  return {
    subject: ok ? `[복지에듀] '${title}' 수강이 승인됐어요` : `[복지에듀] '${title}' 수강 신청 결과 안내`,
    text: ok
      ? `${line(info.name, 30)}님, 신청하신 '${title}' 과정 수강이 승인됐습니다.\n\n지금 강의실에서 바로 들으실 수 있어요.\n강의실: ${site}/my/${info.course_id}` + (info.decision_note ? `\n\n안내: ${String(info.decision_note).slice(0, 300)}` : '')
      : `${line(info.name, 30)}님, 신청하신 '${title}' 과정은 이번에 승인되지 않았습니다.\n\n사유: ${String(info.decision_note ?? '').slice(0, 300)}\n\n궁금한 점은 동행솔루션(042-673-3338)으로 문의해 주세요.\n과정 보기: ${site}/courses/${info.course_id}`,
  };
}

const safeSite = (v) => (/^https:\/\/([a-z0-9-]+\.)*(vercel\.app|donghangsolution\.co\.kr)$/i.test(String(v || '')) ? String(v) : 'https://bokjiedu-web.vercel.app');

async function rpc(name, args, token, anon) {
  return fetch(`${BOKJI_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: anon, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const anon = String(req.headers['x-edu-anon'] || '');
  const id = String(req.body?.request_id || '');
  const event = req.body?.event === 'result' ? 'result' : req.body?.event === 'new' ? 'new' : '';
  if (!token || !anon) return res.status(401).json({ error: 'authentication_required' });
  if (!/^[0-9a-f-]{36}$/i.test(id) || !event) return res.status(400).json({ error: 'bad_request' });

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(200).json({ ok: true, sent: false, reason: 'not_configured' });
  const fromAddr = String(process.env.CONTACT_FROM_EMAIL || 'noreply@donghangsolution.co.kr').replace(/^.*<([^>]+)>.*$/, '$1');
  const from = `복지에듀 <${fromAddr}>`;
  const adminTo = String(process.env.EDU_NOTIFY_TO || DEFAULT_ADMIN_TO).split(',').map((s) => s.trim()).filter(Boolean);

  const claim = await rpc('claim_course_request_notice', { p_id: id, p_event: event }, token, anon);
  if (!claim.ok) return res.status(claim.status === 401 ? 401 : 502).json({ error: 'claim_failed' });
  const info = await claim.json();
  if (!info) return res.status(200).json({ ok: true, sent: false });

  const to = event === 'new' ? adminTo : [String(info.email || '')].filter(Boolean);
  if (!to.length) return res.status(200).json({ ok: true, sent: false });
  const mail = buildEduMail(info, safeSite(req.body?.site));
  const sent = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject: mail.subject, text: mail.text }),
  });
  if (!sent.ok) {
    await rpc('release_course_request_notice', { p_id: id, p_event: event }, token, anon).catch(() => null);
    return res.status(502).json({ ok: false, sent: false, error: 'send_failed' });
  }
  return res.status(200).json({ ok: true, sent: true });
}

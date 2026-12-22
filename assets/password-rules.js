// 비밀번호 규칙(로그인 서버 설정과 같게): 8자 이상, 영문 소문자·대문자·숫자·특수문자 각 1개 이상
(function (root) {
  'use strict';
  const RULE_TEXT = '8자 이상, 영문 대문자·소문자·숫자·특수문자(!@#$ 등)를 각각 1개 이상 넣어 주세요.';
  function check(pw) {
    pw = String(pw || '');
    const miss = [];
    if (pw.length < 8) miss.push('8자 이상');
    if (!/[a-z]/.test(pw)) miss.push('영문 소문자');
    if (!/[A-Z]/.test(pw)) miss.push('영문 대문자');
    if (!/[0-9]/.test(pw)) miss.push('숫자');
    if (!/[^A-Za-z0-9]/.test(pw)) miss.push('특수문자');
    return miss.length ? `비밀번호에 ${miss.join(', ')}이(가) 필요합니다. (${RULE_TEXT})` : null;
  }
  // 로그인 서버의 영어 오류를 쉬운 한국어로
  function friendly(msg) {
    const m = String(msg || '');
    if (/Password should contain|Password should be at least|weak.?password/i.test(m)) return '비밀번호가 너무 단순합니다. ' + RULE_TEXT;
    if (/User already registered|already been registered/i.test(m)) return '이미 가입된 이메일입니다. 로그인하거나 비밀번호 찾기를 이용해 주세요.';
    if (/rate limit|too many/i.test(m)) return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    if (/invalid.*email|Unable to validate email/i.test(m)) return '이메일 주소 형식을 확인해 주세요.';
    if (/New password should be different/i.test(m)) return '이전과 다른 새 비밀번호를 입력해 주세요.';
    if (/Error sending confirmation email|sending.*email/i.test(m)) return '인증 메일을 보내지 못했습니다. 잠시 후 다시 시도하거나 관리자에게 문의해 주세요.';
    return m;
  }
  root.DHPw = { RULE_TEXT, check, friendly };
})(globalThis);

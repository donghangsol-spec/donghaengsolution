// 장기요양급여 이용 표준약관(주야간보호) — 공정거래위원회 표준약관 제10068호(2014.9.19. 개정)
// 수급자·기관·보호자 정보와 이용요일·시간, 비급여 금액을 채워 A4로 출력합니다.
(function (root) {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  const COPAY_TYPES = ['일반', '40%감경대상자', '50%감경대상자', '60%감경대상자', '국민기초생활 수급권자', '기타의료급여 수급권자(50%)', '기타의료급여 수급권자(60%)'];
  // 재가 본인부담률 → 표준약관 체크 항목
  const copayType = rate => ({ 15: '일반', 9: '40%감경대상자', 6: '60%감경대상자', 0: '국민기초생활 수급권자' }[Number(rate)] || '');
  // 별표 1: 2026.01.01 기준 (출처: 사용자 제공 표준약관 출력물)
  const FEES = {
    2026: { rows: [['3시간 미만', 33460, 30980, 28590, 27300, 25990, 25990], ['3시간 이상 ~ 6시간 미만', 41820, 38720, 35740, 34120, 32490, 32490], ['6시간 이상 ~ 8시간 미만', 56060, 51930, 47940, 46300, 44650, 44650],
      ['8시간 이상 ~ 10시간 미만', 69730, 64590, 59640, 58010, 56360, 56360], ['10시간 이상 ~ 13시간 이하', 76820, 71160, 65750, 64090, 62460, 56360], ['13시간 초과', 82370, 76310, 70500, 68860, 67240, 56360],
      ['가족휴가 12시간미만', 37030, 34290, 31680, 30840, 30000, 30000], ['가족휴가 12시간이상', 74060, 68580, 63350, 61680, 60000, 60000]],
      limits: [2512900, 2331200, 1528200, 1409700, 1208900, 676320] }
  };
  const won = n => (n === '' || n == null ? '' : Number(n).toLocaleString('ko-KR') + '원');
  const ymdK = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[1]}년 ${m[2]}월 ${m[3]}일` : '____년 __월 __일'; };
  const box = on => (on ? '■' : '□');

  function defaults(rec, company, today) {
    const y = Number(today.slice(0, 4));
    return { contract_on: today, period_start: rec.contract_start || today, period_end: rec.contract_end || rec.recognition_end || '', days: ['월', '화', '수', '목', '금'], use_from: '08:00', use_to: '18:30',
      open_weekday: '09:00 ~ 17:00', open_sat: '09:00 ~ 17:00', open_holiday: '', copay_type: copayType(rec.copay_rate), settle_day: 5, statement_day: 10, pay_day: 20, pay_method: '계좌이체',
      meal_b: 4000, meal_l: 4000, meal_d: 4000, snack_am: 1500, snack_pm: 1500, haircut: '', guardian_birth: '', guardian_addr: '', recipient_addr: rec.address || '', fee_year: FEES[y] ? y : 2026,
      agree1: true, agree2: true, agree3: true, safety_note: '' };
  }

  const RRN = /\d{6}\s*-?\s*[1-8]\d{6}/;
  function validate(c) {
    if (RRN.test(JSON.stringify(c))) return '주민등록번호로 보이는 값이 있습니다. 지워 주세요.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.period_start || '') || !/^\d{4}-\d{2}-\d{2}$/.test(c.period_end || '')) return '계약기간 시작일과 끝일을 넣어 주세요.';
    if (c.period_end < c.period_start) return '계약기간 끝이 시작보다 앞섭니다.';
    if (!(c.days || []).length) return '이용요일을 하나 이상 골라 주세요.';
    if (!/^\d{2}:\d{2}$/.test(c.use_from || '') || !/^\d{2}:\d{2}$/.test(c.use_to || '') || c.use_to <= c.use_from) return '이용시간을 확인해 주세요.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.contract_on || '')) return '계약일을 넣어 주세요.';
    return null;
  }

  const ampm = t => { const [h, m] = t.split(':').map(Number); return `${h < 12 ? '오전' : '오후'} ${String(h <= 12 ? h : h - 12).padStart(2, '0')}시 ${String(m).padStart(2, '0')}분`; };
  const P = (h, n) => `<p class="art"><b>${h}</b> ${n}</p>`;

  function build(o) {
    const c = o.contract, r = o.recipient, co = o.company || {}, fee = FEES[c.fee_year] || FEES[2026];
    const head = `<table class="hd"><colgroup><col style="width:10%"><col style="width:14%"><col style="width:26%"><col style="width:14%"><col></colgroup>
<tr><th colspan="5" class="ttl">장기요양급여 이용 표준약관<br><small>(주야간보호)</small></th></tr>
<tr><th rowspan="4">이용자<br>(갑)</th><th>성 명</th><td>${esc(r.name)} <span class="sg">(서명)</span></td><th>등 급<br>(인정번호)</th><td>${esc(r.care_grade || '')}<br>(${esc(r.recognition_no || '')})</td></tr>
<tr><th>생년월일</th><td>${esc(r.birth_date || '')}</td><th>연락처</th><td>${esc(r.phone || '')}</td></tr>
<tr><th>주 소</th><td colspan="3">${esc(c.recipient_addr || '')}</td></tr>
<tr><th>기 타</th><td colspan="3" class="sm">${COPAY_TYPES.map(t => `${box(c.copay_type === t)} ${t}`).join(' &nbsp;')}</td></tr>
<tr><th rowspan="3">제공자<br>(을)</th><th>시설명</th><td>${esc(co.name || '')}</td><th>시설종류</th><td>주야간보호센터</td></tr>
<tr><th>시설장 성명</th><td>${esc(c.ceo || co.representative || '')} <span class="sg">(서명)</span></td><th>연락처</th><td>${esc(c.facility_phone || co.phone || '')}</td></tr>
<tr><th>주 소</th><td colspan="3">${esc(c.facility_addr || co.address || '')}</td></tr>
<tr><th rowspan="3">대리인<br>또는<br>보호자<br>(병)</th><th>성 명</th><td>${esc(r.guardian_name || '')} <span class="sg">(서명)</span></td><th>관 계</th><td>${esc(r.guardian_relation || '')}</td></tr>
<tr><th>생년월일</th><td>${esc(c.guardian_birth || '')}</td><th>연락처</th><td>${esc(r.guardian_phone || '')}</td></tr>
<tr><th>주 소</th><td colspan="3">${esc(c.guardian_addr || '')}</td></tr></table>
<p class="lead">이용자, 제공자 및 대리인(보호자)은 장기요양급여 중 주야간보호 이용에 대하여 다음과 같은 조건으로 계약을 체결한다.</p>`;
    const [ps, pe] = [c.period_start, c.period_end].map(d => d.split('-'));
    const body = [
      P('제1조(목적)', '고령이나 노인성질병 등으로 인하여 혼자서 일상생활을 수행하기 어려운 노인들 중 장기요양등급을 받은 분들에게 주야간보호급여를 제공하여 노후의 건강증진 및 생활안정을 도모하고 그 가족의 부담을 덜어줌으로써 삶의 질을 향상시키고자 한다.'),
      P('제2조(계약기간)', `① 계약기간은 ${ps[0]}년 ${ps[1]}월 ${ps[2]}일 부터 ${pe[0]}년 ${pe[1]}월 ${pe[2]}일까지로 한다.<br>② 1항의 기간은 당사자 간의 협의에 따라 변경할 수 있다.`),
      P('제3조(급여범위)', '주야간보호급여는 수급자를 하루 중 일정한 시간 동안 장기요양기관에 보호하여 신체활동 지원 및 심신기능의 유지·향상을 위한 교육·훈련 등을 제공하는 장기요양급여로 한다.'),
      P('제4조(급여이용 및 제공)', `① 주야간보호급여 이용 및 제공은 장기요양급여 이용(제공)계획서에 의한다.<br>② ‘갑’의 주야간보호급여 이용시간은 아래와 같이 한다. 다만, 이 시간은 장기요양 요원이 수급자의 가정에 도착했을 때부터 가정에 모셔다 드린 시간까지로 한다.</p>
<table><tr><th>이용요일</th><th>이용시간</th></tr><tr><td class="c">${DAYS.map(d => `${box((c.days || []).includes(d))} ${d}`).join(' ')}</td><td class="c">${ampm(c.use_from)} ~ ${ampm(c.use_to)}</td></tr></table>
<p class="art">※ 사정에 의해 일시적으로 이용시간을 지키기 어려운 경우 서비스 이용시작 1시간 전에 '을'에게 연락을 취해야함.<br>③ ‘을’의 주야간보호급여 제공시간은 아래와 같다.</p>
<table><tr><th>요일</th><th>시간</th><th>비고</th></tr><tr><td class="c">월요일 ~ 금요일</td><td class="c">${esc(c.open_weekday)}</td><td></td></tr><tr><td class="c">토요일</td><td class="c">${esc(c.open_sat)}</td><td></td></tr><tr><td class="c">공휴일</td><td class="c">${esc(c.open_holiday)}</td><td></td></tr></table>
<p class="art">④ ‘을’은 장기요양급여 제공을 하고자하는 경우에는 개인별장기요양이용계획서를 반영하여 급여계약을 체결하고 급여이용계획서에 따라 장기요양급여를 제공한다.`),
      P('제5조(계약자의 의무 및 권리)', '① ‘갑’은 다음 각 호의 의무를 성실하게 이행하여야 한다.<br>1. 월 이용료 납부의무 2. 주야간보호급여 범위내 서비스 이용 3. 장기요양급여 이용수칙 준수 4. 기타 ‘을’과 협의한 규칙 이행<br>② ‘을’은 다음 각 호를 성실하게 이행하여야 한다.<br>1. 주야간보호급여 제공 계약내용 준수<br>2. 급여 제공시간에 ‘갑’에게 일어난 신병이상에 대하여 즉시 ‘병’에게 통보<br>3. ‘갑’의 건강상태를 고려한 주야간급여 제공계획을 수립하여 ‘갑’(또는 ‘병’)에게 전달하고 성실히 이행<br>4. 급여제공 중 알게 된 ‘갑’의 신상 및 질환증에 관한 비밀유지(단, 치료 등의 조치가 필요한 경우는 예외)<br>5. ‘갑’의 식사제공, 이용상담, 이용편익 제공<br>6. ‘갑’의 건강관리 프로그램 및 활동 제공<br>7. 노인학대 예방 및 노인인권 보호 준수<br>8. 건물 및 부대시설의 청결 및 유지관리<br>9. 기타 ‘갑’(또는 ‘병’)의 요청에 협조<br>③ ‘병’은 다음 각 호를 성실하게 이행하여야 한다.<br>1. ‘갑’에 관한 건강 및 필요한 자료제공<br>2. ‘갑’의 월 이용료 등 입소비용 부담<br>3. 인적 사항 및 장기요양보험 등급 변경 시 즉시 ‘을’에게 통보<br>4. ‘갑’에 대한 의무이행이 어려울시 대리인 선정 및 ‘을’에게 통보<br>5. 기타 ‘을’의 협조요청 이행'),
      P('제6조(계약해지 요건)', '① ‘갑’(또는 ‘병’)은 다음 각 호에 해당되는 경우에는 ‘을’과 협의하여 계약을 해지 할 수 있다.<br>1. 제2조의 계약기간이 만료된 경우<br>2. 제3조의 주야간보호급여 범위에 해당하는 서비스를 이행하지 아니한 경우<br>3. 제4조제2항의 주야간보호급여 제공시간을 ‘갑’(또는 ‘병’)의 동의 없이 ‘을’이 임의로 변경한 경우<br>② ‘을’은 다음 각호에 해당되는 경우에는 ‘갑’(또는 ‘병’)과 협의하여 계약을 해지 할 수 있다.<br>1. 제2조의 계약기간이 만료되거나 사망한 경우<br>2. ‘갑’이 장기요양보험 등급외자로 등급변경이 발생한 경우<br>3. ‘갑’의 건강진단 결과 「감염병의예방및관리에대한법률」에 따른 감염병 환자로서 감염의 위험성이 있는 경우로 판정될 때<br>4. ‘갑’의 건강상의 이유로 서비스 이용이 어려울 때<br>5. 이용계약시 제시된 이용안내를 ‘갑’이 정당한 이유 없이 따르지 않는 등 서비스 제공에 심각한 지장을 줄 때<br>6. ‘갑’이 월 5회 이상 무단으로 주야간보호급여 이용시간과 장소를 지키지 아니하였을 때'),
      P('제7조(계약의 해지)', '① ‘갑’(또는 ‘병’)은 제6조제1항의 계약해지 요건이 발생한 경우에는 해당일 또는 계약기간 만료일전에 별지 제2호서식의 장기요양급여 종결 신청서를 제출하여야 한다. 다만, 기타 부득이한 경우에는 우선 유선으로 할 수 있다.<br>② ‘을’은 제6조제2항에 의한 계약해지 요건이 발생한 경우에는 계약해지 의사를 별지 제2호서식의 장기요양급여 종결안내서 및 관련 증빙서류와 함께 ‘갑’과 ‘병’에게 통보하고 충분히 설명해야 한다.<br>③ ‘갑’(또는 ‘병’)은 제1항 및 제2항으로 계약해지가 발생하는 경우에는 주야간보호시설내에 ‘갑’의 개인물품을 인수하여야 한다. 다만, 개인물품을 1개월 이내에 인수하지 않을 경우에는 ‘을’은 등기, 택배 등 수신을 확인할 수 있는 방법을 통하여 물품을 ‘갑’(또는 ‘병’)에게 송달처리 한다.'),
      P('제8조(미이용 비용산정)', '① ‘을’은 월 15일 이상 이용하고자 급여계약을 체결한 후 ‘갑’의 사정으로 이용하지 아니 한 경우에는 월 5일의 범위 안에서 장기요양급여 제공계획서 상 이용예정 급여비용의 50%를 청구할 수 있다.<br>② 제1항의 미이용일에 대한 적용은 평일(월∼금요일)기준으로 한다.'),
      P('제9조(이용료 납부)', `① 주야간보호 급여비용 및 본인부담 기준은 별표 1과 같다.<br>② 주야간보호 비급여대상항목 및 기타 실비 수납기준은 별표 2와 같다.<br>③ ‘을’은 전월 1일부터 말일까지의 이용료를 매월 ${esc(c.settle_day)}일에 정산하고 ‘갑’(또는 ‘병’)에게 ${esc(c.statement_day)}일까지 별지 제3호서식의 장기요양급여 이용료 세부내역서를 제공한다.<br>④ ‘갑’은 매월 이용료를 ${esc(c.pay_method)}(으)로 ${esc(c.pay_day)}일에 납부 한다. 다만, 납부일이 공휴일인 경우에는 그 익일로 한다.<br>⑤ ‘을’은 ‘갑’이 납부한 비용에 대해서는 별지 제4호서식의 장기요양급여 납부확인서를 발급한다.`),
      P('제10조(재계약)', '다음 각 호에 해당하는 경우에는 이를 반영한 계약서를 재작성한다.<br>1. 제2조의 계약기간이 만료된 경우 2. 장기요양 인정등급이 변경된 경우 3. 주야간보호 급여비용 및 본인부담 기준이 변경된 경우 4. 기타 ‘갑’과 ‘을’이 필요한 경우'),
      P('제11조(개인물품)', '① ‘갑’은 주야간보호시설 이용시에는 필요한 개인물품은 ‘갑’이 구비하여야 한다.<br>② ‘을’이 지정한 물품이외의 개인물품을 사용하고자 할 때에는 ‘을’과 협의 하여 사용하여야 한다.'),
      P('제12조(시설관리)', '① ‘을’은 ‘갑’ 또는 ‘병’이 장기요양급여와 관련된 상담 또는 기타 업무처리를 위해 시설을 방문했을 때에 불편함이 없도록 공간을 마련하여야 한다.<br>② ‘을’은 보건, 위생, 방범, 방화 기타 시설이용에 필요한 서비스 제공을 위하여 시설물 관리에 만전을 기해야 한다.'),
      P('제13조(건강관리)', '① ‘을’은 ‘갑’의 건강 및 감염병 예방을 위하여 종사자들에게 연 1회 이상 건강진단을 실시하여야 한다.<br>② ‘갑’이 질병으로 인하여 진료가 필요하다고 판단 될 때에는 ‘병’에게 즉시 통보하고 적절한 조치를 취하여야 한다.<br>③ ‘병’은 제2항의 규정에 의한 통보를 받았을 경우에는 신속하게 대처하여야 한다.<br>④ ‘을’이 주야간보호급여 제공도중 ‘갑’에게 상해를 입혔을 경우에는 ‘갑’에게 적절한 조치를 취해야 한다.'),
      P('제14조(시설물 배상)', '① ‘갑’은 ‘을’의 시설물에 대하여 그 본래의 용도로 사용해야 하며, ‘갑’에 의한 파손 또는 멸실에 대하여는 ‘갑’(또는 ‘병’)이 원상회복 하여야 한다.<br>② ‘갑’ 또는 ‘병’이 원상회복을 할 수 없을 때에는 ‘을’은 시설물의 잔존가치 등을 고려하여 실비로 산출한 비용을 그 내역과 함께 제시하고 ‘갑’ 또는 ‘병’은 이에 대하여 납부하여야 한다.'),
      P('제15조(위급 시 조치)', '① ‘을’은 ‘갑’의 생명이 위급한 상태라고 판단된 때에는 협약의료기관, ‘갑’(또는 ‘병’)이 지정한 병원 또는 관련 의료기관으로 즉시 후송하고 ‘병’에게 즉시 통보하여야 한다.<br>② ‘병’은 제1항의 규정에 의한 통보를 받았을 때에는 신속하게 대처하여야 한다. 다만, 대처가 어려울 경우에는 우선 진료를 받을 수 있도록 조치하여야 한다.<br>③ ‘갑’이 서비스 이용도중 사망하였을 경우에는 ‘을’은 즉시 ‘병’에게 통보하고 다른 이용자들이 동요하지 않도록 조치를 취하여야 한다.'),
      P('제16조(개인정보 보호의무)', '① ‘갑’은 본인의 개인정보에 대해 알 권리가 있다.<br>② ‘을’은 ‘갑’의 개인정보를 관계규정에 따라 보호하여야 한다.<br>③ ‘을’은 장기요양서비스 제공에 필요한 ‘갑’의 개인 정보 자료를 수집하고 활용하며 동 자료를 노인장기요양보험 운영주체 등에게 관계규정에 따라 제출할 수 있다.<br>④ ‘을’은 개인정보수집 및 활용을 하고자 하는 경우에는 ‘갑’에게 개인정보제공 및 활용동의서를 받아야 한다.<br>⑤ ‘을’은 ‘갑’의 사생활을 존중하고, 업무상 알게 된 개인정보는 철저히 비밀을 보장한다.'),
      P('제17조(기록 및 공개)', '수급자의 생활과 장기요양서비스에 관한 모든 내용을 상세히 관찰하여 정확히 기록하고, ‘갑’(또는 ‘병’)이 요구할 경우에는 표준양식에 의거한 기록을 공개하여야 한다.'),
      P('제18조(배상책임)', '① ‘을’은 다음 각 호의 경우에는 ‘갑’(또는 ‘병’)에게 배상의무가 있으며 배상책임은 관계규정에 따른다.<br>1. 장기요양요원(또는 ‘을’)이 고의나 과실로 인하여 ‘갑’을 부상케 하는 등 건강을 상하게 하거나 사망에 이르게 하였을 때<br>2. 장기요양요원(또는 ‘을’)의 학대(노인복지법 제1조의2 제4호의 노인학대 및 같은 법 제39조의9의 금지행위를 말한다)로 인하여 ‘갑’의 건강상태가 악화되거나, 사망에 이르게 하였을 때<br>3. 시설장비 또는 시설관리가 부실하여 ‘갑’을 부상케 하거나 사망에 이르게 하였을 때<br>4. 요양시설에서 보호하고 있는 중 상한 음식을 제공하는 등 ‘갑’의 건강을 상하게 하거나 사망에 이르게 하였을 때<br>② 다음 각 호에 해당되는 경우에는 ‘갑’(또는 ‘병’)은 ‘을’에게 배상을 요구할 수 없다.<br>1. 자연사 또는 질환에 의하여 사망 하였을 때<br>2. ‘을’이 선량한 주의의무를 다했음에도 임의로 외출하여 상해를 당했거나 사망 하였을 때<br>3. 천재지변으로 인하여 상해를 당했거나 사망 하였을 때<br>4. ‘갑’이 고의 또는 중과실로 인하여 상해를 당했거나 사망하였을 때'),
      P('제19조(기타)', '① 이 계약서에서 규정하지 않은 사항은 민법이나 사회상규에 따른다.<br>② 부득이한 사정으로 소송이 제기될 경우 ‘갑’(또는 ‘병’) 또는 시설이 속한 소재지역의 관할법원으로 한다.')
    ].join('');
    const yn = v => `예${box(v)} 아니오${box(!v)}`;
    const agree = `<h3>【 확인 및 동의 】</h3><table><tr><td class="c" style="width:6%">1</td><td>계약서 작성 시 중요한 사항에 대해 충분히 설명해 주었습니다.<br>(계약내용, 기간, 비용, 손해배상책임, 개인정보보호, 서비스 내용 및 이용방법 등)</td><td class="c" style="width:20%">${yn(c.agree1)}</td></tr>
<tr><td class="c">2</td><td>미이용일 비용(수급자 사정으로 미이용 시 평일(월~금요일) 기준으로 월 5일(미 이용일 급여비용)에 대해 「노인장기요양보험법」에 따라 급여비용의 50% 산정하여 수급자가 부담함)에 대해 안내를 받았습니다.</td><td class="c">${yn(c.agree2)}</td></tr>
<tr><td class="c">3</td><td>이동서비스 안전수칙을 제공받았습니다.${c.safety_note ? ' ' + esc(c.safety_note) : ''}</td><td class="c">${yn(c.agree3)}</td></tr></table>
<p class="art">위와 같이 계약을 체결하고 본 계약체결을 증명하기 위하여 쌍방이 계약서를 작성 날인 후 각각 1부씩 보관키로 한다.<br>상기 내용을 읽고 그 내용에 동의합니다.<br>상기 내용에 대한 충분한 설명을 ‘갑’과 ‘병’에게 제공하였습니다.</p>
<p class="date">${ymdK(c.contract_on)}</p><table class="sign"><tr><th>‘을’ 시설장</th><td>${esc(c.ceo || co.representative || '')}</td><td class="c">(인)</td></tr><tr><th>‘갑’ 이용자</th><td>${esc(r.name)}</td><td class="c">(인)</td></tr><tr><th>‘병’ 대리인(보호자)</th><td>${esc(r.guardian_name || '')}</td><td class="c">(인)</td></tr></table>`;
    const t1 = `<section class="pg"><h3>[별표 1] 주야간보호 급여비용 및 본인부담 기준 (${c.fee_year}.01.01)</h3><p class="art">○ 주야간보호 이용시간별 급여비용(원)</p>
<table class="fee"><tr><th>구분</th><th>1등급</th><th>2등급</th><th>3등급</th><th>4등급</th><th>5등급</th><th>인지지원등급</th></tr>${fee.rows.map(rw => `<tr><td>${rw[0]}</td>${rw.slice(1).map(v => `<td class="n">${won(v)}</td>`).join('')}</tr>`).join('')}</table>
<p class="art">○ 등급별 재가급여 월 한도액(원)</p><table class="fee"><tr><th>1등급</th><th>2등급</th><th>3등급</th><th>4등급</th><th>5등급</th><th>인지지원등급</th></tr><tr>${fee.limits.map(v => `<td class="n">${won(v)}</td>`).join('')}</tr></table>
<p class="sm">※ 요양급여비용은 매년 장기요양위원회(위원장: 보건복지부 차관)가 결정, 고시하는 장기요양급여비용 등에 관한 고시(보건복지부 고시)에 따름</p>
<p class="art">○ 수급자 자격별 급여비용 본인일부부담 비율</p><table class="fee"><tr><th>구분</th><th>재가급여</th></tr><tr><td>일반</td><td class="c">15%</td></tr><tr><td>기초수급권자</td><td class="c">0%</td></tr><tr><td>기타 의료수급권자</td><td class="c">6%</td></tr><tr><td>차상위 의료급여 건강보험 자격전환자(희귀난치성, 만성질환자), 저소득층(본인부담금 감경 고시 해당자)</td><td class="c">9%, 6%</td></tr></table>
<h3 style="margin-top:14px">[별표 2] 비급여 대상 항목 및 기타 실비 수납 기준</h3>
<p class="art sm">1. 비급여 항목 세부기준<br>1) 기본원칙: 비급여 항목은 식사재료비, 상급침실 이용에 따른 추가비용, 이·미용비이며, 실제 소요비용만을 산정해야 함. 그 밖의 비용은 기관에서 임의로 수납할 수 없음<br>2) 세부기준 ① 식사재료비: 경관영양 유동식, 간식도 식재료비의 일종임 ② 이·미용비: 수급자 희망에 의해 이·미용사 초빙하여 서비스 받는 경우 비급여 가능, 단 시설종사자·자원봉사자에 의해 제공되는 서비스는 비급여 항목으로 수납 불가, 손·발톱 정리 등의 명목으로 별도 수납은 불가<br>
2. 비급여 항목 외 실비 수납기준<br>1) 기본원칙: 수급자가 개별적으로 요구하는 물품 및 용역을 시설에서 구매하여 제공하는 경우 실비를 수납할 수 있으며, 기관은 실비 이외에 추가비용을 수납하지 못함<br>2) 세부기준 ① 주야간보호를 이용하는 수급자의 기저귀 비용: 사용량에 따라 실비수납 가능, 또는 수급자가 원할 경우 이용자가 직접 구입한 기저귀를 이용토록 함 ② 기호품 등 수급자의 희망에 의한 일상용품 구입비용: 일률적으로 제공되는 일상용품(휴지, 비누, 수건, 실내화 등)에 대해서는 비용수납 불가 ③ 각종 프로그램 비용: 원칙적으로 프로그램 운영은 장기요양급여의 일환으로 제공되는 기본 서비스 범주에 해당하므로 별도 비용수납은 불가. 단, 수급자의 개별적 희망에 의해 외부의 서비스 제공자가 개인을 대상으로 제공하는 것에 대해서 수급자가 실비를 부담하는 것은 가능</p>
<p class="art">○ 비급여 수가</p><table class="fee"><tr><th>비급여 청구 항목</th><th>금액</th><th>비고</th></tr><tr><td>① 식사재료비</td><td>아침: ${won(c.meal_b)}<br>점심: ${won(c.meal_l)}<br>저녁: ${won(c.meal_d)}</td><td>(1식) 기준으로 계산</td></tr><tr><td>② 이·미용비(월)</td><td>${won(c.haircut) || '원'}</td><td>(1개월) 기준으로 계산</td></tr><tr><td>③ 간식비</td><td>오전: ${won(c.snack_am)}<br>오후: ${won(c.snack_pm)}</td><td>(1식) 기준으로 계산</td></tr></table></section>`;
    const CSS = `@page{size:A4;margin:13mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif;color:#111;font-size:9.5pt;line-height:1.55}.pg{page-break-before:always}
table{width:100%;border-collapse:collapse;table-layout:fixed;margin:4px 0}td,th{border:1px solid #333;padding:4px 5px;vertical-align:middle;word-break:keep-all;overflow-wrap:anywhere}th{background:#dbe5f1;font-weight:600}
.hd th.ttl{font-size:16pt;background:#8eaed6;padding:10px}.hd th.ttl small{font-size:11pt}.sg{float:right;color:#666;font-size:8.5pt}.sm{font-size:8.5pt}.c{text-align:center}.n{text-align:right}.lead{margin:8px 0}
p.art{margin:5px 0}h3{font-size:11pt;margin:10px 0 4px}.date{text-align:center;font-size:12pt;margin:14px 0}.sign{width:70%;margin:0 auto}.sign th{width:35%}.sign td{height:28px}.fee td,.fee th{text-align:center}.fee td.n{text-align:right}`;
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>주야간보호 이용 표준약관 ${esc(r.name)}</title><style>${CSS}</style></head><body><div class="sm" style="text-align:right">표준약관 제10068호 (2014. 9. 19. 개정)</div>${head}${body}${agree}${t1}</body></html>`;
  }

  root.DHDaycareContract = { DAYS, COPAY_TYPES, FEES, copayType, defaults, validate, build };
})(typeof globalThis !== 'undefined' ? globalThis : this);

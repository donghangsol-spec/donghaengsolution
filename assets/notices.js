(function(root){
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const CATEGORIES=['공지','업데이트','자료실','점검'];
  const DAY=86400000;
  // 본문 간단 서식: "■ 제목" 굵은 소제목, "| a | b |" 표(첫 줄은 머리글), "※"·"*" 시작 줄은 빨간 안내, "> " 시작 줄은 파란 강조 상자
  function renderBody(text){
    const lines=String(text||'').replace(/\r/g,'').split('\n');let html='',table=[],para=[];
    const flushP=()=>{if(para.length){html+='<p>'+para.map(esc).join('<br>')+'</p>';para=[]}};
    const flushT=()=>{if(!table.length)return;const rows=table.filter(r=>!/^\|?\s*:?-{2,}/.test(r)).map(r=>r.replace(/^\||\|$/g,'').split('|').map(c=>c.trim()));
      html+='<table class="ntTable"><thead><tr>'+rows[0].map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(1).map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';table=[]};
    for(const raw of lines){const l=raw.trim();
      if(l.startsWith('|')){flushP();table.push(l);continue}flushT();
      if(!l){flushP();continue}
      if(/^■/.test(l)){flushP();html+='<h4 class="ntHead">'+esc(l)+'</h4>';continue}
      if(/^(※|\*)/.test(l)){flushP();html+='<p class="ntWarn">'+esc(l)+'</p>';continue}
      if(/^>/.test(l)){flushP();html+='<p class="ntBox">'+esc(l.replace(/^>\s?/,''))+'</p>';continue}
      para.push(l)}
    flushP();flushT();return html}
  function isActive(n,today){return !!n&&n.is_published!==false&&String(n.starts_on||'')<=today&&(!n.ends_on||String(n.ends_on)>=today)}
  function hiddenUntilKey(id){return 'dh_notice_hide_'+id}
  function hideUntil(kind,now){const d=new Date(now);d.setHours(0,0,0,0);return d.getTime()+(kind==='week'?7:1)*DAY}
  function popupsToShow(list,today,storeGet,now){return (list||[]).filter(n=>n.is_popup&&isActive(n,today)).filter(n=>{const v=Number(storeGet(hiddenUntilKey(n.id))||0);return !(v>now)}).sort((a,b)=>(Number(!!b.is_pinned)-Number(!!a.is_pinned))||String(b.starts_on).localeCompare(String(a.starts_on))||String(b.created_at||'').localeCompare(String(a.created_at||'')))}
  function isNew(n,today){return n&&n.starts_on&&(Date.parse(today)-Date.parse(n.starts_on))<7*DAY}
  function safeUrl(u){return /^https?:\/\//i.test(String(u||''))?String(u):''}
  function validate(f){const e=[];if(!String(f.title||'').trim())e.push('제목을 입력해 주세요.');if(!CATEGORIES.includes(f.category))e.push('구분을 골라 주세요.');if(!f.starts_on)e.push('게시 시작일을 입력해 주세요.');if(f.ends_on&&f.ends_on<f.starts_on)e.push('게시 종료일이 시작일보다 빠릅니다.');if(f.link_url&&!safeUrl(f.link_url))e.push('링크 주소는 http:// 또는 https:// 로 시작해야 합니다.');return e}
  root.DHNotices={CATEGORIES,renderBody,isActive,hiddenUntilKey,hideUntil,popupsToShow,isNew,safeUrl,validate,esc};
})(globalThis);

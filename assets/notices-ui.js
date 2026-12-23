(function(){
  const N=window.DHNotices;if(!N)return;
  const esc=N.esc;let cache=[],popupsShown=false;
  const css=document.createElement('style');
  css.textContent='.ntBack{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:900}.ntModal{position:fixed;left:50%;top:70px;transform:translateX(-50%);width:min(560px,94vw);max-height:calc(100vh - 110px);display:flex;flex-direction:column;background:#fff;border-radius:14px;box-shadow:0 18px 50px rgba(15,23,42,.35);z-index:901}.ntModal header{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:16px 18px;border-bottom:1px solid #e2e8f0}.ntModal header h3{margin:0;font-size:17px}.ntX{border:0;background:#334155;color:#fff;width:28px;height:28px;border-radius:50%;cursor:pointer;font-size:15px;flex:none}.ntBody{padding:14px 18px;overflow:auto;font-size:13.5px;line-height:1.6;color:#1e293b}.ntBody p{margin:0 0 8px}.ntHead{margin:12px 0 4px;font-size:14px}.ntWarn{color:#b91c1c;font-size:12px}.ntBox{background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af;padding:8px 10px;border-radius:8px}.ntTable{width:100%;border-collapse:collapse;margin:6px 0 10px;font-size:12.5px}.ntTable th,.ntTable td{border:1px solid #e2e8f0;padding:6px 8px;text-align:center}.ntTable th{background:#f8fafc}.ntTable td:first-child{text-align:left}.ntLinks{display:flex;flex-direction:column;gap:6px;margin-top:6px}.ntLinks a,.ntLinks button{display:block;text-align:left;background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;padding:9px 11px;border-radius:8px;font-weight:800;font-size:13px;text-decoration:none;cursor:pointer}.ntModal footer{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 18px;border-top:1px solid #e2e8f0;font-size:13px}.ntModal footer label{margin-right:10px;cursor:pointer}.ntClose{border:1px solid #cbd5e1;background:#fff;color:#0f172a;padding:8px 16px;border-radius:8px;font-weight:800;cursor:pointer;font-size:13px}.ntMuted{color:#64748b;font-size:12px}.ntModal footer input{vertical-align:middle;margin:0 4px 0 0}.ntCat{display:inline-block;font-size:11px;font-weight:800;padding:2px 7px;border-radius:999px;background:#e0f2fe;color:#075985;margin-right:6px}.ntCat.업데이트{background:#ede9fe;color:#5b21b6}.ntCat.자료실{background:#dcfce7;color:#166534}.ntCat.점검{background:#fef3c7;color:#92400e}.ntNew{color:#dc2626;font-size:11px;font-weight:900;margin-left:5px}.ntList{list-style:none;margin:0;padding:0}.ntList li{display:flex;justify-content:space-between;gap:10px;padding:8px 2px;border-bottom:1px solid #f1f5f9;cursor:pointer;font-size:13px}.ntList li:hover{background:#f8fafc}.ntFilters{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px}.ntFilters button{border:0;background:#f1f5f9;padding:5px 10px;border-radius:999px;font-size:12px;font-weight:800;cursor:pointer}.ntFilters button.on{background:#0f172a;color:#fff}';
  document.head.appendChild(css);
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
  const store={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
  async function openFile(n){
    let url='';
    try{
      if(typeof sb!=='undefined'){const {data}=await sb.storage.from('platform-notices').createSignedUrl(n.file_path,600);url=data?.signedUrl||''}
      else{const c=window.__DONGHAENG_CONFIG__||{};const r=await fetch(c.supabaseUrl+'/storage/v1/object/sign/platform-notices/'+n.file_path.split('/').map(encodeURIComponent).join('/'),{method:'POST',headers:{apikey:c.supabaseAnonKey,Authorization:'Bearer '+c.supabaseAnonKey,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:600})});const j=await r.json();if(j.signedURL)url=c.supabaseUrl+'/storage/v1'+j.signedURL}
    }catch(e){}
    if(!url)return alert('첨부파일을 열지 못했습니다. 잠시 후 다시 시도해 주세요.');
    window.open(url,'_blank','noopener');
  }
  function modal(n,offset,asPopup){
    const back=document.querySelector('.ntBack')?null:Object.assign(document.createElement('div'),{className:'ntBack'});
    const m=document.createElement('div');m.className='ntModal';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');
    m.style.top=(70+offset*34)+'px';
    const url=N.safeUrl(n.link_url);
    m.innerHTML='<header><h3><span class="ntCat '+esc(n.category)+'">'+esc(n.category)+'</span>'+esc(n.title)+'</h3><button class="ntX" aria-label="닫기">✕</button></header>'
      +'<div class="ntBody">'+N.renderBody(n.body)+((url||n.file_path)?'<div class="ntLinks">'+(url?'<a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(n.link_label||'자세히 보기')+'</a>':'')+(n.file_path?'<button type="button" data-file>📎 '+esc(n.file_name||'첨부파일 열기')+'</button>':'')+'</div>':'')+'</div>'
      +'<footer><div>'+(asPopup?'<label><input type="checkbox" data-hide="day"> 오늘 하루 보지 않기</label><label><input type="checkbox" data-hide="week"> 일주일간 보지 않기</label>':'<span class="ntMuted">게시일 '+esc(n.starts_on)+'</span>')+'</div><button class="ntClose" data-close>닫기</button></footer>';
    const close=()=>{const h=m.querySelector('[data-hide]:checked');if(h)store.set(N.hiddenUntilKey(n.id),String(N.hideUntil(h.dataset.hide,Date.now())));m.remove();if(!document.querySelector('.ntModal'))document.querySelectorAll('.ntBack').forEach(b=>b.remove())};
    m.querySelectorAll('[data-hide]').forEach(c=>c.onchange=()=>{if(c.checked)m.querySelectorAll('[data-hide]').forEach(o=>{if(o!==c)o.checked=false})});
    m.querySelector('.ntX').onclick=close;m.querySelector('[data-close]').onclick=close;
    const f=m.querySelector('[data-file]');if(f)f.onclick=()=>openFile(n);
    if(back)document.body.appendChild(back);document.body.appendChild(m);
  }
  function showPopups(){
    const list=N.popupsToShow(cache,today(),store.get,Date.now()).slice(0,5);
    // 가장 중요한 소식이 맨 위에 보이도록 뒤에서부터 쌓음
    list.slice().reverse().forEach((n,i)=>modal(n,i,true));
  }
  let filter='전체';
  function renderBoard(){
    const box=document.getElementById('noticeBoard');if(!box)return;
    const t=today(),items=cache.filter(n=>N.isActive(n,t)||(n.is_published!==false&&String(n.starts_on)<=t&&n.category==='자료실'));
    if(!items.length){box.hidden=true;return}box.hidden=false;
    const shown=items.filter(n=>filter==='전체'||n.category===filter).slice(0,8);
    box.innerHTML='<div class="sectionTitle">소식 · 자료실</div><div class="ntFilters">'+['전체'].concat(N.CATEGORIES).map(c=>'<button type="button" data-f="'+c+'" class="'+(c===filter?'on':'')+'">'+c+'</button>').join('')+'</div>'
      +'<ul class="ntList">'+(shown.map(n=>'<li data-id="'+esc(n.id)+'"><span><span class="ntCat '+esc(n.category)+'">'+esc(n.category)+'</span>'+(n.is_pinned?'📌 ':'')+esc(n.title)+(N.isNew(n,t)?'<span class="ntNew">N</span>':'')+(n.file_path?' 📎':'')+'</span><span class="muted" style="flex:none">'+esc(n.starts_on)+'</span></li>').join('')||'<li class="muted">이 구분의 소식이 없습니다.</li>')+'</ul>';
    box.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{filter=b.dataset.f;renderBoard()});
    box.querySelectorAll('li[data-id]').forEach(li=>li.onclick=()=>{const n=cache.find(x=>x.id===li.dataset.id);if(n)modal(n,0,false)});
  }
  window.DHNoticePreview=(n,asPopup)=>modal(n,0,!!asPopup);
  window.loadHomeNotices=async function(){
    const c=window.__DONGHAENG_CONFIG__;if(!c||!c.supabaseUrl)return;
    try{const r=await fetch(c.supabaseUrl+'/rest/v1/platform_notices?select=*&show_on_home=eq.true&is_published=eq.true&order=is_pinned.desc,starts_on.desc&limit=20',{headers:{apikey:c.supabaseAnonKey,Authorization:'Bearer '+c.supabaseAnonKey}});
      if(!r.ok)return;const j=await r.json();if(Array.isArray(j)){cache=j.map(n=>Object.assign({},n,{is_popup:true}));showPopups()}}catch(e){}
  };
  window.loadNotices=async function(){
    if(typeof sb==='undefined')return;
    const {data,error}=await sb.from('platform_notices').select('*').eq('is_published',true).lte('starts_on',today()).order('is_pinned',{ascending:false}).order('starts_on',{ascending:false}).limit(60);
    if(error){const b=document.getElementById('noticeBoard');if(b)b.hidden=true;return}
    cache=data||[];renderBoard();
    if(!popupsShown){popupsShown=true;showPopups()}
  };
})();

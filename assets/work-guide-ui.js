// 업무 가이드 화면
(function () {
  'use strict';
  const W = window.DHWorkGuide, root = document.getElementById('wgRoot'); if (!W || !root) return;
  root.innerHTML = `<style>#wgRoot .wgGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;margin-top:10px}#wgRoot .wgCard{text-align:left;border:1px solid #e2e8f0;background:#fff;border-radius:12px;padding:14px;cursor:pointer;font:inherit}#wgRoot .wgCard:hover{border-color:#94a3b8;box-shadow:0 4px 14px rgba(15,23,42,.08)}#wgRoot .wgTag{font-size:11px;font-weight:800;border-radius:6px;padding:2px 6px;margin-left:4px;background:#e0f2fe;color:#075985}#wgRoot .wgTag.f{background:#f1f5f9;color:#334155}</style>
    <div class="card"><div class="sectionTitle">업무 가이드</div><div class="muted">언제, 무엇을, 어느 화면에서 하는지 한눈에 봅니다. 카드를 누르면 그 화면으로 갑니다. <span class="wgTag">공단</span> 표시는 공단 장기요양정보시스템에서도 함께 처리해야 하는 일입니다.</div></div>
    ${W.GROUPS.map(g => `<div class="card" style="margin-top:13px"><div class="sectionTitle" style="font-size:17px">${esc(g.title)}</div><div class="wgGrid">${g.cards.map(c => `<button type="button" class="wgCard" data-go="${c.v}"><b>${esc(c.t)}</b>${c.gong ? '<span class="wgTag">공단</span>' : ''}${c.freq ? `<span class="wgTag f">${esc(c.freq)}</span>` : ''}<div class="muted" style="margin-top:6px">${esc(c.d)}</div></button>`).join('')}</div></div>`).join('')}`;
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => document.querySelector(`.nav[data-view="${b.dataset.go}"]`)?.click());
})();

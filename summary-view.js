/* Summaries remain separate from the textbook and its lecture annotations. */
(function(root){
 'use strict';
 const labels={core:'핵심',case:'판례',view:'교재 견해',caution:'구별·주의'};
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function stats(summary){const bullets=summary.sections.flatMap(s=>s.bullets);return {sections:summary.sections.length,bullets:bullets.length,minutes:Math.max(1,Math.ceil(bullets.reduce((n,b)=>n+b.text.length,0)/450))}}
 function pageRefs(refs){return refs.filter((r,i)=>refs.findIndex(x=>x.book===r.book)===i)}
 function findSection(summary,page,block=null){
  let found=0;
  for(const [i,s] of summary.sections.entries()){
   const r=s.bullets[0].refs[0];
   if(r.book===page&&block===null)return i;
   if(r.book<page||(r.book===page&&r.block<=block))found=i;
  }
  return found;
 }
 function render(summary){
  const n=stats(summary);
  return `<div class="summary-intro"><div class="summary-eyebrow">단원 개조식 요약 <span>${n.sections}개 주제 · ${n.bullets}개 항목</span></div><p>${esc(summary.lede)}</p><small>교재의 핵심 논점을 정리했습니다. 각 항목의 쪽수를 누르면 해당 본문으로 이동합니다.</small><div class="summary-legend" aria-label="요약 구분">${Object.entries(labels).map(([k,v])=>`<span class="summary-kind ${k}">${v}</span>`).join('')}</div></div>`+
   `<nav class="summary-contents" aria-label="요약 목차">${summary.sections.map((s,i)=>`<a href="#chapter=${summary.id}&view=summary&section=${i}" data-summary-jump="${i}"><span>${String(i+1).padStart(2,'0')}</span>${esc(s.title)}</a>`).join('')}</nav>`+
   summary.sections.map((s,i)=>`<section class="summary-section" id="summary-${i}" data-summary-section="${i}" data-page="${s.bullets[0].refs[0].book}"><h2><span class="summary-number">${String(i+1).padStart(2,'0')}</span>${esc(s.title)}</h2><ul class="summary-bullets">${s.bullets.map(b=>`<li class="summary-item ${b.kind}"><span class="summary-kind ${b.kind}">${labels[b.kind]}</span><p>${esc(b.text)}</p><div class="summary-refs">${pageRefs(b.refs).map(r=>`<a href="#chapter=${summary.id}&view=text&page=${r.book}&block=${r.block}" data-summary-source="${r.book}:${r.block}" aria-label="책 ${r.book}쪽 관련 본문 확인">본문 ${r.book}쪽 ↗</a>`).join('')}</div></li>`).join('')}</ul></section>`).join('');
 }
 const api={labels,stats,findSection,render};if(typeof module==='object'&&module.exports)module.exports=api;else root.SummaryView=api;
})(typeof window==='object'?window:globalThis);

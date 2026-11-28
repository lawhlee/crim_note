/* Additive annotations. The textbook text and its endnotes stay untouched. */
(function(root){
 'use strict';
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const labels={focus:'수업 강조',compare:'견해 구분',memo:'보충 필기',supplement:'보충 필기 · 교수 설명',memorize:'암기 포인트'};
 function sourceLabel(n){const ps=n.sourcePages;return `${n.lesson}회차 복기 ${ps.length===1?ps[0]:ps.every((p,i)=>!i||p===ps[i-1]+1)?ps[0]+'–'+ps[ps.length-1]:ps.join(', ')}쪽`}
 function noteHTML(n,sourceURL){
  const citation=sourceURL
   ? `<a href="${esc(sourceURL)}#page=${n.sourcePages[0]}" target="_blank" rel="noopener">${sourceLabel(n)}</a>`
   : `<span>${sourceLabel(n)}</span>`;
  return `<aside class="lecture-note ${n.kind}" id="lecture-${n.id}" data-lecture="${n.id}" role="note" tabindex="-1" aria-label="${esc(n.title)}"><div class="lecture-note-meta"><span class="lecture-kind">${labels[n.kind]}</span><span>${n.lesson}회차</span></div><h4>${esc(n.title)}</h4><p>${esc(n.body)}</p><div class="lecture-citation">${citation}<span>교재 ${n.book}쪽</span></div></aside>`}
 function options(notes,lessons=[]){
  const sources=new Map(lessons.map(l=>[l.id,l.url]));
  const groups=new Map();for(const n of notes){const k=`${n.book}:${n.block}`;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(n)}
  for(const list of groups.values())list.sort((a,b)=>a.start-b.start);
  return {
   fragment(part,start,end,format){let at=start,html='';for(const n of groups.get(`${part.book}:${part.block}`)||[]){const a=Math.max(start,n.start),b=Math.min(end,n.end);if(a>=b)continue;html+=format(part.text.slice(at,a))+`<mark class="lecture-highlight ${n.kind}" title="${esc(n.title)} · ${n.lesson}회차">`+format(part.text.slice(a,b))+'</mark>';at=b}return html+format(part.text.slice(at,end))},
   afterBlock(block){return block.parts.flatMap(p=>groups.get(`${p.book}:${p.block}`)||[]).map(n=>noteHTML(n,sources.get(n.lesson))).join('')}
  };
 }
 const api={options,noteHTML,sourceLabel,labels};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.LectureView=api;
})(typeof globalThis!=='undefined'?globalThis:this);

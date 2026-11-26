/* Shared, DOM-independent renderer: text flows by chapter, notes follow it. */
(function(root){
 'use strict';
 function render(chapter,format,annotations={},showCases=true){
  const seenPages=new Set(),counts=new Map(),firstRefs=new Map();
  const text=chapter.reading.blocks.map(block=>{
   const content=block.parts.map(part=>{
    let anchor='';
    if(!seenPages.has(part.book)){
     seenPages.add(part.book);
     anchor=`<span class="source-anchor" id="page-${part.book}" data-page="${part.book}" aria-hidden="true"></span>`;
    }
    if(block.type==='case' && !showCases){
     return anchor + `<span class="omitted-case" id="block-${part.book}-${part.block}" aria-hidden="true"></span>`;
    }
    let at=0,html='';
    const segment=(start,end)=>annotations.fragment?annotations.fragment(part,start,end,format):format(part.text.slice(start,end));
    for(const ref of part.refs){
     const count=(counts.get(ref.number)||0)+1;counts.set(ref.number,count);
     const id=`fnref-${chapter.id}-${ref.number}-${count}`;
     if(!firstRefs.has(ref.number))firstRefs.set(ref.number,id);
     html+=segment(at,ref.start)+`<sup class="footnote-ref"><a id="${id}" href="#fn-${chapter.id}-${ref.number}" data-footnote="${ref.number}" role="doc-noteref" aria-label="각주 ${ref.number}">${ref.number}</a></sup>`;
     at=ref.end;
    }
    html+=segment(at,part.text.length);
    return part.join+anchor+`<span class="reading-fragment" id="block-${part.book}-${part.block}" data-source-page="${part.book}">${html}</span>`;
   }).join('');
   const extra=annotations.afterBlock?annotations.afterBlock(block):'';
   if(block.type==='case' && !showCases)return content+extra;
   if(block.type==='h2'||block.type==='h3')return `<${block.type} class="reading-heading">${content}</${block.type}>`+extra;
   if(block.type==='case'||block.type==='example'){
    const label=block.type==='case'?'수록 판례':'표준문제';
    return `<aside class="${block.type}-box" aria-label="${label}"><span class="case-label">${label}</span><p>${content}</p></aside>`+extra;
   }
   return `<p>${content}</p>`+extra;
  }).join('');
  const notes=showCases ? chapter.reading.footnotes : chapter.reading.footnotes.filter(note=>firstRefs.has(note.id) || !note.referenced);
  if(!notes.length)return text;
  return text+`<section class="chapter-notes" role="doc-endnotes" aria-labelledby="notes-heading"><h2 id="notes-heading">각주 <small>${notes.length}</small></h2><ol>${notes.map(note=>`<li id="fn-${chapter.id}-${note.id}" value="${note.id}" data-source-page="${note.book}" tabindex="-1" title="책 ${note.book}쪽 각주 ${note.local}">${format(note.text)}${firstRefs.has(note.id)?` <a class="note-backlink" href="#${firstRefs.get(note.id)}" data-note-back="${note.id}" aria-label="각주 ${note.id}의 본문으로 돌아가기">본문으로 ↩</a>`:''}</li>`).join('')}</ol></section>`;
 }
 if(typeof module==='object'&&module.exports)module.exports={render};
 else root.ReadingView={render};
})(typeof globalThis!=='undefined'?globalThis:this);

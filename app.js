'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>`<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const KEY='criminal-law-reader-v1';
const defaults={font:18,leading:1.95,family:'sans',theme:'paper',showCases:true};
let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')}catch{}
const state={settings:{...defaults,...saved.settings},marks:Array.isArray(saved.marks)?saved.marks:[],read:Array.isArray(saved.read)?saved.read:[],annotations:{enabled:saved.annotations?.enabled!==false,lesson:Number(saved.annotations?.lesson)||0},positions:saved.positions||{},last:saved.last||null};
let lectureMeta=null,lectureNotes=[],lectureReady=false;
const summaryCache=new Map();
async function getSummary(id){if(summaryCache.has(id))return summaryCache.get(id);const data=await fetchJSON(`data/summaries/${id}.json`);summaryCache.set(id,data);return data}
function route(id=current,opts={}){const p=new URLSearchParams({chapter:id,view:opts.view||view});for(const key of ['page','block','section'])if(opts[key]!==null&&opts[key]!==undefined)p.set(key,opts[key]);return '#'+p}
let index=[],chapter=null,current=80,currentPage=389,view='text',cache=new Map(),searchData=null,searchPromise=null,searchTerm='',activeHit='',loading=false,requestId=0,scrollTimer,toastTimer,searchTimer;
function persist(){try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}}
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2400)}
function applySettings(){
 const s=state.settings;s.font=Math.max(15,Math.min(28,Number(s.font)||18));s.leading=Math.max(1.5,Math.min(2.4,Number(s.leading)||1.95));
 document.documentElement.style.setProperty('--font-size',s.font+'px');document.documentElement.style.setProperty('--leading',s.leading);document.documentElement.style.setProperty('--reader-font',s.family==='serif'?'"Noto Serif CJK KR","Noto Serif KR","Nanum Myeongjo","Batang",serif':'-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans CJK KR",sans-serif');
 document.body.dataset.theme=['dark','light','paper'].includes(s.theme)?s.theme:'paper';
 $('showCases').checked=s.showCases;
 $('fontSize').value=s.font;$('fontOutput').value=s.font+'px';$('lineHeight').value=s.leading;$('lineOutput').value=s.leading.toFixed(2);
 document.querySelectorAll('[data-font]').forEach(b=>{b.classList.toggle('selected',b.dataset.font===s.family);b.setAttribute('aria-pressed',b.dataset.font===s.family)});
 document.querySelectorAll('.theme-choices [data-theme]').forEach(b=>{b.classList.toggle('selected',b.dataset.theme===s.theme);b.setAttribute('aria-pressed',b.dataset.theme===s.theme)});
 document.querySelector('meta[name=theme-color]').content=s.theme==='dark'?'#1d2422':s.theme==='light'?'#ffffff':'#faf9f5';
 persist();
}
applySettings();
async function fetchJSON(path){const r=await fetch(path+'?v=notes-20261201',{cache:'no-cache'});if(!r.ok)throw Error('파일을 불러오지 못했습니다.');return r.json()}
async function getChapter(id){if(cache.has(id))return cache.get(id);const c=await fetchJSON(`data/${id}.json`);cache.set(id,c);return c}
function renderSidebar(){
 const groups=['재산죄','사회적 법익','국가적 법익'];
 const oldOpen=new Map([...document.querySelectorAll('.chapter-group')].map(g=>[g.dataset.group,!g.classList.contains('closed')]));
 $('chapterList').innerHTML=groups.map((g,i)=>{
  const list=index.filter(c=>c.group===g),open=list.some(c=>c.id===current)||oldOpen.get(g);
  return `<section class="chapter-group${open?'':' closed'}" data-group="${esc(g)}"><button class="group-toggle" aria-expanded="${!!open}">${icon('right')}<span>${i===0?'개인적 법익 · ':''}${esc(g)}</span><small>${list.length}</small></button><div class="group-links">${list.map(c=>`<a class="chapter-link${c.id===current?' active':''}" href="${route(c.id)}" data-chapter="${c.id}"${c.id===current?' aria-current="page"':''}><span class="num">${c.id}</span><span class="name">${esc(c.title)}</span>${state.read.includes(c.id)?icon('check'):''}</a>`).join('')}</div></section>`;
 }).join('');
 $('chapterList').querySelectorAll('.group-toggle').forEach(b=>b.onclick=()=>{const g=b.closest('.chapter-group');g.classList.toggle('closed');b.setAttribute('aria-expanded',!g.classList.contains('closed'))});
 $('marksCount').textContent=state.marks.length;$('readCount').textContent=`${state.read.length} / 40`;$('overallBar').style.width=state.read.length/40*100+'%';
}
function menu(open){$('sidebar').classList.toggle('open',open);$('shade').hidden=!open;$('menuBtn').setAttribute('aria-expanded',open);document.body.style.overflow=open?'hidden':'';if(open)$('closeMenu').focus();else $('menuBtn').blur()}
$('menuBtn').onclick=()=>menu(true);$('closeMenu').onclick=()=>menu(false);$('shade').onclick=()=>menu(false);$('crumb').onclick=()=>{if(innerWidth<=720)menu(true);else document.querySelector('.chapter-link.active')?.scrollIntoView({block:'center',behavior:'smooth'})};
function highlight(t){if(!activeHit)return esc(t);const lower=t.toLocaleLowerCase(),q=activeHit.toLocaleLowerCase();let from=0,i,out='';while((i=lower.indexOf(q,from))>=0){out+=esc(t.slice(from,i))+'<mark class="search-hit">'+esc(t.slice(i,i+q.length))+'</mark>';from=i+q.length}return out+esc(t.slice(from))}
function renderContent(){
 if(!chapter)return;
 for(const mode of ['text','scan','summary']){const b=$(mode+'View');b.classList.toggle('active',view===mode);b.setAttribute('aria-selected',view===mode);b.tabIndex=view===mode?0:-1}
 $('content').setAttribute('aria-labelledby',view+'View');$('content').classList.toggle('is-summary',view==='summary');$('lecturePanel').hidden=view==='summary';
 $('readingTime').textContent=view==='summary'?`요약 약 ${SummaryView.stats(summaryCache.get(current)).minutes}분`:`약 ${chapter.minutes}분`;
 $('content').innerHTML=view==='summary'?SummaryView.render(summaryCache.get(current)):view==='text'?ReadingView.render(chapter,highlight,LectureView.options(visibleLectureNotes(),lectureMeta?.lessons),state.settings.showCases):'<div class="scan-help">교재의 실제 페이지입니다. 이미지를 누르면 크게 열어 확대할 수 있습니다. 여러 단원이 함께 실린 쪽은 페이지 전체를 표시합니다.</div>'+chapter.pages.map(p=>`<section class="page-section" id="page-${p.book}" data-page="${p.book}"><div class="page-label"><span class="page-label-left">책 ${p.book}쪽</span><button data-source="${p.book}" aria-label="책 ${p.book}쪽 텍스트 보기">${icon('book')}텍스트 보기</button></div><a href="${p.image}" target="_blank" rel="noopener" aria-label="책 ${p.book}쪽 원본 이미지 확대"><img class="source-scan" src="${p.image}" width="1600" height="2430" loading="lazy" decoding="async" alt="홍영기 형법 총론과 각론, 책 ${p.book}쪽 원본"></a><a class="scan-link" href="${p.image}" target="_blank" rel="noopener">크게 보기 ↗</a></section>`).join('');
 $('content').querySelectorAll('[data-summary-source]').forEach(a=>a.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();const [page,block]=a.dataset.summarySource.split(':').map(Number);history.replaceState(null,'',route(current,{section:Number(a.closest('[data-summary-section]').dataset.summarySection)}));navigate(current,{view:'text',page,block})});
 $('content').querySelectorAll('[data-summary-jump]').forEach(a=>a.onclick=e=>{e.preventDefault();jumpSummary(Number(a.dataset.summaryJump))});
 const noteReturns=new Map();
 $('content').querySelectorAll('[data-footnote]').forEach(a=>a.onclick=e=>{
  e.preventDefault();noteReturns.set(a.dataset.footnote,a.id);
  const target=$(`fn-${current}-${a.dataset.footnote}`);
  target?.scrollIntoView({block:'start',behavior:'instant'});target?.focus({preventScroll:true});
 });
 $('content').querySelectorAll('[data-note-back]').forEach(a=>a.onclick=e=>{
  e.preventDefault();const target=$(noteReturns.get(a.dataset.noteBack)||a.getAttribute('href').slice(1));
  target?.scrollIntoView({block:'center',behavior:'instant'});target?.focus({preventScroll:true});
 });
 $('content').querySelectorAll('[data-source]').forEach(b=>b.onclick=()=>changeView(view==='text'?'scan':'text',Number(b.dataset.source)));
 $('content').querySelectorAll('img').forEach(im=>im.addEventListener('error',()=>{im.alt='원본 이미지를 불러오지 못했습니다. 새로고침 후 다시 시도하세요.';toast('원본 이미지 로딩에 실패했습니다.')}));
 renderOutline();updateLecturePanel();
}
function renderOutline(){
 if(view==='summary'){const summary=summaryCache.get(current);$('outlineList').innerHTML=summary.sections.map((s,i)=>`<a href="${route(current,{section:i})}" data-summary-outline="${i}">${esc(s.title)}</a>`).join('');$('outlineList').querySelectorAll('a').forEach(a=>a.onclick=e=>{e.preventDefault();jumpSummary(Number(a.dataset.summaryOutline))});return}
 $('outlineList').innerHTML=chapter.headings.length?chapter.headings.map(h=>`<a href="#chapter=${current}&page=${h.page}&block=${h.block}" data-outline="${h.page}:${h.block}">${esc(h.text)}</a>`).join(''):'<p class="no-headings">이 단원은 소제목 없이 이어집니다.</p>';
 $('outlineList').querySelectorAll('a').forEach(a=>a.onclick=e=>{e.preventDefault();const [p,b]=a.dataset.outline.split(':').map(Number);jump(p,view==='text'?b:null);history.replaceState(null,'',route(current,{page:p,block:view==='text'?b:null}))});
}
function renderNavigation(){
 const prev=index.find(c=>c.id===current-1),next=index.find(c=>c.id===current+1);
 $('chapterNav').innerHTML=(prev?`<a class="nav-card" href="${route(prev.id)}" data-chapter="${prev.id}"><small>${icon('left')}이전 단원 · ${prev.id}</small><strong>${esc(prev.title)}</strong></a>`:'<div></div>')+(next?`<a class="nav-card next" href="${route(next.id)}" data-chapter="${next.id}"><small>다음 단원 · ${next.id}${icon('right')}</small><strong>${esc(next.title)}</strong></a>`:'<div></div>');
 $('mobilePrev').disabled=!prev;$('mobileNext').disabled=!next;updateComplete();
}
function updateComplete(){const done=state.read.includes(current);$('completeBtn').classList.toggle('done',done);$('completeBtn').querySelector('span').textContent=done?'읽음 · 다시 표시 취소':'읽음으로 표시'}
function readHash(){const p=new URLSearchParams(location.hash.slice(1));const id=Number(p.get('chapter'));return {id:id>=80&&id<=119?id:null,page:Number(p.get('page'))||null,block:p.has('block')?Number(p.get('block')):null,view:['text','scan','summary'].includes(p.get('view'))?p.get('view'):null,section:p.has('section')?Number(p.get('section')):null}}
function savePosition(){
 if(loading||!chapter)return;
 const pages=[...document.querySelectorAll('#content [data-page]')];const threshold=innerWidth<=720?130:160;let active=pages[0];
 for(const p of pages){if(p.getBoundingClientRect().top<=threshold)active=p;else break}
 if(!active)return;
 currentPage=Number(active.dataset.page);const ratio=Math.max(0,Math.min(1,(threshold-active.getBoundingClientRect().top)/sourceHeight(active)));
 const full=Math.max(1,$('chapterFinish').getBoundingClientRect().bottom+scrollY-innerHeight);const percent=Math.max(0,Math.min(100,Math.round(scrollY/full*100)));
 state.positions[current]={page:currentPage,ratio,percent,view,section:view==='summary'?Number(active.dataset.summarySection):null};state.last={id:current,page:currentPage};persist();updateProgress(percent);
 if(view==='summary'){document.querySelectorAll('[data-summary-outline]').forEach(a=>a.classList.toggle('active',a.dataset.summaryOutline===active.dataset.summarySection));return}
 const headings=[...document.querySelectorAll('#content h2.reading-heading .reading-fragment')];let h=null;for(const el of headings){if(el.getBoundingClientRect().top<=threshold)h=el;else break}
 document.querySelectorAll('#outlineList a').forEach(a=>{const [p,b]=a.dataset.outline.split(':');a.classList.toggle('active',!!h&&h.id===`block-${p}-${b}`)});
}
function updateProgress(percent=0){
 $('progressBar').style.width=percent+'%';$('percentLabel').textContent=percent+'% 읽는 중';$('currentPageBtn').innerHTML=`${currentPage} <span>쪽</span>`;$('mobilePage').innerHTML=`${currentPage}쪽 <span>· ${percent}%</span>`;
 const marked=state.marks.some(m=>m.id===current&&m.page===currentPage);$('markBtn').classList.toggle('active',marked);$('markBtn').setAttribute('aria-pressed',marked);$('markBtn').setAttribute('aria-label',`책 ${currentPage}쪽 책갈피 ${marked?'해제':'추가'}`);
}
function sourceHeight(anchor){
 if(view==='scan'||view==='summary')return Math.max(1,anchor.offsetHeight);
 const anchors=[...document.querySelectorAll('#content [data-page]')];
 const next=anchors[anchors.indexOf(anchor)+1]||$('notes-heading')||$('chapterFinish');
 return Math.max(1,next.getBoundingClientRect().top-anchor.getBoundingClientRect().top);
}
function jumpSummary(section,updateURL=true,ratio=0){
 const el=$(`summary-${section}`);if(!el)return;const offset=innerWidth<=720?84:104;window.scrollTo({top:Math.max(0,el.getBoundingClientRect().top+scrollY-offset+ratio*el.offsetHeight),behavior:'instant'});savePosition();if(updateURL)history.replaceState(null,'',route(current,{section}));
}
function jump(page,block=null,ratio=0){
 if(view==='summary'){jumpSummary(SummaryView.findSection(summaryCache.get(current),page,block),false,ratio);return}
 let target=block!==null?$(`block-${page}-${block}`):$(`page-${page}`);if(!target)return;
 if(target.classList.contains('omitted-case'))target=offerCaseDisplay(target,page,block);
 const offset=innerWidth<=720?84:104;
 window.scrollTo({top:Math.max(0,target.getBoundingClientRect().top+scrollY-offset+(ratio?sourceHeight(target)*ratio:0)),behavior:'instant'});
 currentPage=page;savePosition();
}
async function loadChapter(id,opts={}){
 const ticket=++requestId;savePosition();loading=true;current=id;activeHit=opts.query||'';menu(false);$('resumeNotice').hidden=true;$('chapterFinish').hidden=true;
 $('content').innerHTML='<div class="loading-state"><span class="spinner"></span><p>책장을 펼치고 있습니다.</p></div>';
 try{
  const c=await getChapter(id);if(ticket!==requestId)return;chapter=c;let pos=opts.resume?state.positions[id]:null;view=opts.view||pos?.view||view;if(pos?.view!==view)pos=null;if(view==='summary')await getSummary(id);if(ticket!==requestId)return;
  $('chapterTitle').textContent=c.title;$('crumb').textContent=c.title;$('chapterNumber').textContent=`CHAPTER ${c.id}`;$('groupName').textContent=c.group==='재산죄'?'개인적 법익 · 재산죄':c.group;
  $('pageRange').textContent=`책 ${c.start}–${c.end}쪽`;$('readingTime').textContent=`약 ${c.minutes}분`;
  document.title=`[${c.id}] ${c.title} · 형법 읽기`;renderSidebar();renderContent();renderNavigation();$('chapterFinish').hidden=false;currentPage=c.start;loading=false;
  history.replaceState(null,'',route(id,{page:opts.page,block:opts.block,section:opts.section}));
  const page=opts.page||pos?.page;if(view==='summary'&&(opts.section??pos?.section)!=null){jumpSummary(opts.section??pos.section,false,opts.section!=null?0:pos?.ratio||0)}else if(page&&chapter.pages.some(p=>p.book===page)){jump(page,opts.block??null,opts.page?0:pos?.ratio||0);if(pos?.percent>2&&!opts.page)$('resumeNotice').hidden=false}else{scrollTo({top:0,behavior:'instant'});savePosition()}
  if(opts.query){
   const hit=opts.page?$('content').querySelector(`[data-source-page="${opts.page}"] .search-hit`):$('content').querySelector('.search-hit');
   if(hit){
    hit.scrollIntoView({block:'center',behavior:'instant'});
   }else if(!state.settings.showCases && opts.page){
    const omitted=caseSearchTarget(c,opts.page,opts.query);
    if(omitted)jump(omitted.book,omitted.block);
   }
   savePosition();
  }
  // Prefetch just the next small text chapter; original page images stay lazy.
  if(id<119)getChapter(id+1).catch(()=>{});
 }catch(e){if(ticket!==requestId)return;loading=false;$('content').innerHTML='<div class="error-state"><p>본문을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p><button id="retryBtn">다시 불러오기</button></div>';$('retryBtn').onclick=()=>loadChapter(id,opts)}
}
function navigate(id,opts={}){if(id<80||id>119)return;opts={...opts,view:opts.view||view};history.pushState(null,'',route(id,opts));return loadChapter(id,opts)}
document.addEventListener('click',e=>{const a=e.target.closest('a[data-chapter]');if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();navigate(Number(a.dataset.chapter),{resume:true})}});
addEventListener('popstate',()=>{const h=readHash();if(h.id)loadChapter(h.id,{page:h.page,block:h.block,section:h.section,view:h.view,resume:!h.page&&h.section===null})});
addEventListener('scroll',()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(savePosition,100)},{passive:true});
addEventListener('pagehide',savePosition);document.addEventListener('visibilitychange',()=>{if(document.hidden)savePosition()});
async function changeView(next,page=currentPage,block=null){
 if(loading)return;const id=current,ticket=++requestId;try{if(next==='summary')await getSummary(id);if(id!==current||ticket!==requestId)return;savePosition();view=next;activeHit='';renderContent();renderSidebar();renderNavigation();jump(page,block);history.replaceState(null,'',route(current,{page,block}));}catch{toast('요약을 불러오지 못했습니다. 다시 눌러 주세요.')}
}
$('summaryView').onclick=()=>{if(view!=='summary')changeView('summary')};
const viewTabs=[...document.querySelectorAll('.view-tabs [role=tab]')];viewTabs.forEach((tab,i)=>tab.onkeydown=e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;let at;if(e.key==='ArrowRight')at=(i+1)%viewTabs.length;else if(e.key==='ArrowLeft')at=(i+viewTabs.length-1)%viewTabs.length;else if(e.key==='Home')at=0;else if(e.key==='End')at=viewTabs.length-1;else return;e.preventDefault();viewTabs[at].focus();viewTabs[at].click()});
$('textView').onclick=()=>{if(view!=='text')changeView('text')};$('scanView').onclick=()=>{if(view!=='scan')changeView('scan')};
$('mobilePrev').onclick=()=>navigate(current-1,{resume:true});$('mobileNext').onclick=()=>navigate(current+1,{resume:true});
$('completeBtn').onclick=()=>{const i=state.read.indexOf(current);if(i>=0)state.read.splice(i,1);else state.read.push(current);persist();updateComplete();renderSidebar();toast(i<0?'이 단원을 읽음으로 표시했습니다.':'읽음 표시를 취소했습니다.')};
$('topBtn').onclick=()=>scrollTo({top:0,behavior:'smooth'});$('restartBtn').onclick=()=>{$('resumeNotice').hidden=true;scrollTo({top:0,behavior:'smooth'})};
function openDialog(id){menu(false);$(id).showModal()}
document.querySelectorAll('.close-dialog').forEach(b=>b.onclick=()=>b.closest('dialog').close());document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}}));
function offerCaseDisplay(marker,page,block){
 $('caseReveal')?.remove();
 const button=document.createElement('button');
 button.type='button';
 button.id='caseReveal';
 button.className='case-reveal';
 button.textContent='숨겨진 판례입니다. 수록 판례 표시 켜기';
 button.onclick=()=>{
  setCaseDisplay(true);
  jump(page,block);
  $('content').setAttribute('tabindex','-1');
  $('content').focus({preventScroll:true});
 };
 marker.after(button);
 return button;
}
function caseSearchTarget(chapter,page,query){
 const match=text=>text.toLocaleLowerCase().includes(query.toLocaleLowerCase());
 const parts=chapter.reading.blocks.filter(block=>block.type==='case').flatMap(block=>block.parts);
 const noteNumbers=new Set(chapter.reading.footnotes.filter(note=>note.book===page && match(note.text)).map(note=>note.id));
 return parts.find(part=>part.book===page && match(part.text)) ||
        parts.find(part=>part.refs.some(ref=>noteNumbers.has(ref.number)));
}
function setCaseDisplay(show){
 const changed=state.settings.showCases!==show;
 state.settings.showCases=show;
 applySettings();
 if(changed && view==='text' && chapter && !loading){
  const offset=innerWidth<=720?84:104;
  const anchor=[...$('content').querySelectorAll('.reading-fragment, .lecture-note, .chapter-notes li')]
   .find(el=>el.getBoundingClientRect().bottom>offset);
  const top=anchor?.getBoundingClientRect().top;
  renderContent();
  const replacement=anchor && $(anchor.id);
  if(replacement)scrollBy(0,replacement.getBoundingClientRect().top-top);
  savePosition();
 }
}
$('showCases').onchange=e=>setCaseDisplay(e.target.checked);
$('settingsBtn').onclick=()=>openDialog('settingsDialog');
$('fontSize').oninput=e=>{state.settings.font=Number(e.target.value);applySettings()};$('fontMinus').onclick=()=>{state.settings.font--;applySettings()};$('fontPlus').onclick=()=>{state.settings.font++;applySettings()};$('lineHeight').oninput=e=>{state.settings.leading=Number(e.target.value);applySettings()};
document.querySelectorAll('[data-font]').forEach(b=>b.onclick=()=>{state.settings.family=b.dataset.font;applySettings()});document.querySelectorAll('.theme-choices [data-theme]').forEach(b=>b.onclick=()=>{state.settings.theme=b.dataset.theme;applySettings()});$('resetSettings').onclick=()=>{
 const previous=state.settings.showCases;
 state.settings={...defaults,showCases:previous};
 setCaseDisplay(defaults.showCases);
};
$('markBtn').onclick=()=>{if(!chapter)return;savePosition();const i=state.marks.findIndex(m=>m.id===current&&m.page===currentPage);if(i<0)state.marks.unshift({id:current,page:currentPage,at:Date.now()});else state.marks.splice(i,1);persist();renderSidebar();updateProgress(state.positions[current]?.percent||0);toast(i<0?`${currentPage}쪽에 책갈피를 꽂았습니다.`:'책갈피를 지웠습니다.')};
function renderMarks(){
 $('marksList').innerHTML=state.marks.length?state.marks.map(m=>`<div class="bookmark-item"><button data-bookmark="${m.id}:${m.page}"><strong>[${m.id}] ${esc(index.find(c=>c.id===m.id)?.title||'')}</strong><small>책 ${m.page}쪽</small></button><button class="icon-btn" data-remove="${m.id}:${m.page}" aria-label="${m.page}쪽 책갈피 지우기">${icon('close')}</button></div>`).join(''):'<div class="empty-state">아직 책갈피가 없습니다.<br>읽다가 상단의 책갈피 아이콘을 눌러 보세요.</div>';
 $('marksList').querySelectorAll('[data-bookmark]').forEach(b=>b.onclick=()=>{const [id,page]=b.dataset.bookmark.split(':').map(Number);$('marksDialog').close();navigate(id,{page,view:'text'})});
 $('marksList').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{const [id,page]=b.dataset.remove.split(':').map(Number);state.marks=state.marks.filter(m=>m.id!==id||m.page!==page);persist();renderMarks();renderSidebar();updateProgress(state.positions[current]?.percent||0)});
}
$('bookmarksBtn').onclick=()=>{renderMarks();openDialog('marksDialog')};
for(const id of ['aboutBtn','sourceNoteBtn'])$(id).onclick=()=>openDialog('aboutDialog');
function openPage(){if(!chapter)return;$('pageInput').value=currentPage;$('pageError').textContent='';openDialog('pageDialog');$('pageInput').select()}
for(const id of ['pageJumpBtn','currentPageBtn','mobilePage'])$(id).onclick=openPage;
$('pageForm').onsubmit=async e=>{
 e.preventDefault();const page=Number($('pageInput').value);
 if(page===506||page===507||page===575){$('pageError').textContent='편을 구분하는 쪽입니다. 가까운 본문 쪽수로 이동해 주세요.';return}
 const candidates=index.filter(c=>c.start<=page&&c.end>=page);
 if(!candidates.length){$('pageError').textContent='389–633쪽 사이의 본문 쪽수를 입력하세요.';return}
 const same=candidates.find(c=>c.id===current),c=same||candidates[candidates.length-1];
 const submit=$('pageForm').querySelector('button[type=submit]');submit.disabled=true;$('pageError').textContent='';
 try{
  const data=await getChapter(c.id);
  if(!data.pages.some(p=>p.book===page)){$('pageError').textContent='해당 쪽의 본문이 없습니다.';return}
  $('pageDialog').close();
  if(c.id===current){if(view==='summary')await changeView('text',page);else{jump(page);history.replaceState(null,'',route(current,{page}))}}else navigate(c.id,{page,view:'text'});
 }catch{$('pageError').textContent='본문을 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도하세요.'}
 finally{submit.disabled=false}
};
function getSearch(){if(searchData)return Promise.resolve(searchData);if(!searchPromise)searchPromise=fetchJSON('data/search.json').then(d=>(searchData=d)).catch(e=>{searchPromise=null;throw e});return searchPromise}
function openSearch(){openDialog('searchDialog');$('searchInput').focus();getSearch().catch(()=>{$('searchStatus').textContent='검색 본문을 불러오지 못했습니다. 검색어를 입력해 다시 시도하세요.'})}
for(const id of ['openSearchSide','searchBtn'])$(id).onclick=openSearch;
$('searchInput').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(runSearch,180)});
async function runSearch(){
 const q=$('searchInput').value.trim();searchTerm=q;
 if(!q){$('searchResults').innerHTML='';$('searchStatus').textContent='40개 단원의 본문과 판례, 각주를 함께 검색합니다.';return}
 $('searchStatus').textContent='본문을 검색하고 있습니다.';
 try{
  const data=await getSearch();if(q!==searchTerm)return;const hits=[],lower=q.toLocaleLowerCase();
  for(const c of data){for(const p of c.pages){const at=p.text.toLocaleLowerCase().indexOf(lower);if(at>=0)hits.push({id:c.id,page:p.book,text:p.text,at})}}
  const titleHits=index.filter(c=>c.title.toLocaleLowerCase().includes(lower)&&!hits.some(h=>h.id===c.id));for(const c of titleHits)hits.unshift({id:c.id,page:c.start,text:c.title,at:c.title.toLocaleLowerCase().indexOf(lower)});
  $('searchStatus').textContent=hits.length?`${hits.length}개의 페이지에서 찾았습니다.${hits.length>150?' 처음 150개를 표시합니다.':''}`:'검색 결과가 없습니다. 더 짧은 단어나 판례번호로 검색해 보세요.';
  $('searchResults').innerHTML=hits.slice(0,150).map((h,i)=>{const start=Math.max(0,h.at-45),end=Math.min(h.text.length,h.at+q.length+95),snip=h.text.slice(start,end);const at=h.at-start;return `<button class="search-result" data-hit="${i}"><strong>[${h.id}] ${esc(index.find(c=>c.id===h.id).title)}<span>${h.page}쪽 ↗</span></strong><p>${start?'…':''}${esc(snip.slice(0,at))}<mark>${esc(snip.slice(at,at+q.length))}</mark>${esc(snip.slice(at+q.length))}${end<h.text.length?'…':''}</p></button>`}).join('');
  $('searchResults').querySelectorAll('[data-hit]').forEach(b=>b.onclick=()=>{const h=hits[Number(b.dataset.hit)];$('searchDialog').close();navigate(h.id,{page:h.page,query:q,view:'text'})});
 }catch{$('searchStatus').textContent='검색 본문을 불러오지 못했습니다. 다시 입력해 주세요.'}
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('sidebar').classList.contains('open'))menu(false);if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&!document.querySelector('dialog[open]')){e.preventDefault();openSearch()}});
addEventListener('resize',()=>{if(innerWidth>720&&$('sidebar').classList.contains('open'))menu(false)});
async function init(){try{await loadLectures(false);index=await fetchJSON('data/index.json');const h=readHash(),last=state.last?.id>=80&&state.last?.id<=119?state.last.id:80;const id=h.id||last;history.replaceState(null,'',route(id,{page:h.page,block:h.block,section:h.section,view:h.view||state.positions[id]?.view||view}));await loadChapter(id,{page:h.page,block:h.block,section:h.section,view:h.view,resume:!h.page&&h.section===null})}catch{$('content').innerHTML='<div class="error-state">목차를 불러오지 못했습니다. 페이지를 새로고침해 주세요.</div>'}}

function visibleLectureNotes(){return state.annotations.enabled?lectureNotes.filter(n=>n.chapter===current&&(!state.annotations.lesson||n.lesson===state.annotations.lesson)):[]}
function updateLecturePanel(){
 const all=lectureNotes.filter(n=>n.chapter===current),shown=visibleLectureNotes();
 $('lectureEnabled').checked=state.annotations.enabled;$('lectureFilter').value=state.annotations.lesson;
 $('lectureScope').textContent=!lectureReady?($('lectureLoadError').hidden?'수업 필기를 불러오는 중입니다.':'교재 본문은 수업 필기 없이도 읽을 수 있습니다.'):all.length?`이 단원 필기 ${all.length}개`:'이 단원에 등록된 수업 필기가 없습니다.';
 $('lectureCount').textContent=!lectureReady?'':view==='scan'?'텍스트 보기에서 필기가 표시됩니다.':state.annotations.enabled?`${shown.length}개 표시 중`:'필기 숨김';
 $('firstLectureNote').disabled=!shown.length;
}
function refreshLectures(){
 const anchor=[...document.querySelectorAll('.reading-fragment')].find(el=>el.getBoundingClientRect().bottom>110);
 const top=anchor?.getBoundingClientRect().top,id=anchor?.id;
 renderContent();if(id&&$(id))scrollBy(0,$(id).getBoundingClientRect().top-top);persist();
}
async function loadLectures(refresh=true){
 $('lectureLoadError').hidden=true;
 try{const [meta,notes]=await Promise.all([fetchJSON('data/lectures.json'),fetchJSON('data/lecture-notes.json')]);lectureMeta=meta;lectureNotes=notes.notes;
  $('lectureEdition').textContent=`1–${meta.through}회차`;
  $('lectureCoverage').textContent=meta.scope+' 반영했습니다. ';
  for(const id of ['lectureFilter','lectureListFilter']){
   const select=$(id),value=select.value;
   select.options.length=1;
   for(const lesson of meta.lessons){
    const date=lesson.date.slice(5).replace('-','.')+'.';
    select.add(new Option(`${lesson.id}회차`+(id==='lectureFilter'?` · ${date}`:''),String(lesson.id)));
   }
   select.value=value;
  }
  lectureReady=true;if(refresh)refreshLectures();renderLectureList()}
 catch{$('lectureLoadError').hidden=false;$('lectureScope').textContent='교재 본문은 수업 필기 없이도 읽을 수 있습니다.'}
}
async function showLectureNote(id){
 const n=lectureNotes.find(n=>n.id===id);if(!n)return;
 state.annotations.enabled=true;if(state.annotations.lesson&&state.annotations.lesson!==n.lesson)state.annotations.lesson=0;persist();
 $('lectureDialog').close();await navigate(n.chapter,{page:n.book,block:n.block,view:'text'});
 const el=$('lecture-'+id);el?.scrollIntoView({block:'center',behavior:'instant'});el?.focus({preventScroll:true});savePosition();
}
function renderLectureList(){
 const lesson=Number($('lectureListFilter').value),q=$('lectureQuery').value.trim().toLocaleLowerCase();
 const notes=lectureNotes.filter(n=>(!lesson||n.lesson===lesson)&&(!q||[LectureView.labels[n.kind],n.title,n.body,n.quote].join(' ').toLocaleLowerCase().includes(q)));
 $('lectureListStatus').textContent=lectureReady?`${notes.length}개 필기`:'필기를 불러오지 못했습니다. 창을 닫고 다시 불러오기를 눌러 주세요.';
 $('lectureNotesList').innerHTML=notes.length?notes.map(n=>`<button class="lecture-list-item ${n.kind}" data-open-note="${n.id}"><small>${n.lesson}회차 · 교재 ${n.book}쪽 · ${LectureView.labels[n.kind]}</small><strong>${esc(n.title)}</strong><span>${esc(n.body)}</span><em>본문에서 읽기 ↗</em></button>`).join(''):'<p class="empty-state">표시할 필기가 없습니다.</p>';
 $('lectureNotesList').querySelectorAll('[data-open-note]').forEach(b=>b.onclick=()=>showLectureNote(b.dataset.openNote));
 $('lessonList').innerHTML=(lectureMeta?.lessons||[]).map(l=>`<article><strong>${l.id}회차 · ${l.date}</strong><p>${esc(l.scope)}</p>${l.examNote?`<p><strong>기말고사 안내</strong> · ${esc(l.examSource)}<br>${esc(l.examNote)}</p>`: ''}<button data-lesson-start="${l.id}">진도 시작으로 이동</button>${l.url?`<a href="${esc(l.url)}" target="_blank" rel="noopener">복기 원문 (${l.pages}쪽)</a>`:''}</article>`).join('');
 $('lessonList').querySelectorAll('[data-lesson-start]').forEach(b=>b.onclick=()=>{const l=lectureMeta.lessons.find(l=>l.id===Number(b.dataset.lessonStart));$('lectureDialog').close();state.annotations.enabled=true;state.annotations.lesson=l.id;persist();navigate(l.start.chapter,{page:l.start.book,block:l.start.block,view:'text'})});
}
$('lectureEnabled').onchange=e=>{state.annotations.enabled=e.target.checked;refreshLectures()};
$('lectureFilter').onchange=e=>{state.annotations.lesson=Number(e.target.value);refreshLectures()};
$('firstLectureNote').onclick=()=>{const n=visibleLectureNotes()[0];if(n)showLectureNote(n.id)};
$('lectureIndexBtn').onclick=()=>{$('lectureListFilter').value=state.annotations.lesson;renderLectureList();openDialog('lectureDialog')};
$('lectureListFilter').onchange=renderLectureList;$('lectureQuery').oninput=renderLectureList;
$('retryLectures').onclick=()=>loadLectures();
init();

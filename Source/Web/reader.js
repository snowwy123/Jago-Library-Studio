// SPDX-License-Identifier: MIT
// One reader for PDFs, Word, slides, sheets, RTF and OpenDocument. A "book" gives it pages, text and contents.
const readerPasswords=new Map();let readerNow=null;
const READER_ICONS={side:'<path d="M4 5h16v14H4zM9 5v14"/>',prev:'<path d="m6 15 6-6 6 6"/>',next:'<path d="m6 9 6 6 6-6"/>',less:'<path d="M5 12h14"/>',more:'<path d="M5 12h14M12 5v14"/>',dots:'<path d="M5 12h.01M12 12h.01M19 12h.01"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'};

/* ---------- PDF pages ---------- */
async function pdfBook(a,source,{alive,ask}){
 const {renderer}=await pdfReady(),key=a.id+':'+a.size;
 const open=async password=>{const task=renderer.getDocument({...source,data:source.data.slice(),password});let timer;try{return {task,doc:await Promise.race([task.promise,new Promise((_,no)=>{timer=setTimeout(()=>no(Error('Opening took too long.')),90000);})])};}catch(e){task.destroy().catch(()=>{});throw e;}finally{clearTimeout(timer);}};
 let opened,password=readerPasswords.get(key),wrong=false;
 for(;;)try{opened=await open(password);if(password)readerPasswords.set(key,password);break;}catch(e){if(e.name!=='PasswordException')throw e;if(!alive())throw Error('Closed.');password=await ask(wrong||!!password);wrong=true;if(password===null)throw Error('Closed.');}
 const {task,doc}=opened,sizes=[],turned=Array(doc.numPages).fill(0),texts=new Map(),slots=[],drawn=new Map();let scale=1,job=null,styles;
 const sizeOf=async n=>{const page=await doc.getPage(n+1),v=page.getViewport({scale:1,rotation:((page.rotate||0)+turned[n])%360});return {w:v.width,h:v.height};};
 const first=await sizeOf(0);for(let n=0;n<doc.numPages;n++)sizes.push(n<40?await sizeOf(n):first);
 const fit=n=>{slots[n].style.width=sizes[n].w*scale+'px';slots[n].style.height=sizes[n].h*scale+'px';};
 const content=async n=>{if(texts.has(n))return texts.get(n);const c=await(await doc.getPage(n+1)).getTextContent();texts.set(n,c);if(texts.size>80)texts.delete(texts.keys().next().value);return c;};
 const empty=n=>{const slot=slots[n];slot.querySelectorAll('canvas').forEach(c=>c.width=c.height=0);slot.replaceChildren();drawn.delete(n);};
 const book={kind:'pdf',doc,bytes:source.data,count:doc.numPages,sizes,protected:!!password,note:'',
  mount(view){for(let n=0;n<doc.numPages;n++){const slot=document.createElement('section');slot.className='pdfPageSurface pdfScrollPage';slot.dataset.pdfScrollPage=n;slot.setAttribute('aria-label','Page '+(n+1));slots.push(slot);}view.append(...slots);return slots;},
  // Later pages can differ in size; they are measured after opening so long files open at once.
  async measure(changed){for(let n=40;n<doc.numPages;n++){if(!alive())return;const s=await sizeOf(n);if(Math.abs(s.w-sizes[n].w)>1||Math.abs(s.h-sizes[n].h)>1)changed(()=>{sizes[n]=s;fit(n);});}},
  scale(k){scale=k;job?.cancel();for(const n of [...drawn.keys()])if(drawn.get(n)!==k)slots[n].dataset.stale=1;slots.forEach((s,n)=>fit(n));},
  has:n=>drawn.get(n)===scale,
  async draw(n,go,node){
   const page=await doc.getPage(n+1),at=scale,view=page.getViewport({scale:at,rotation:((page.rotate||0)+turned[n])%360}),sharp=Math.min(Math.max(1,devicePixelRatio||1)*1.15,2.5,Math.sqrt(16e6/(view.width*view.height))),c=document.createElement('canvas');c.width=Math.max(1,Math.round(view.width*sharp));c.height=Math.max(1,Math.round(view.height*sharp));if(!alive())return;
   job=page.render({canvasContext:c.getContext('2d'),viewport:view,transform:sharp===1?null:[c.width/view.width,0,0,c.height/view.height,0,0]});try{await job.promise;}finally{job=null;}
   const text=await content(n),layer=document.createElement('div');layer.className='textLayer pdfTextOverlay';layer.style.setProperty('--total-scale-factor',at);layer.style.setProperty('--scale-factor',at);const t=new renderer.TextLayer({textContentSource:text,container:layer,viewport:view});await t.render();
   // Line ends are real breaks, so copied text and Find read as people do.
   const divs=t.textDivs;text.items.filter(i=>i.str!==undefined).forEach((item,i)=>{if(item.hasEOL&&divs[i]?.isConnected!==false&&divs[i]?.parentNode&&divs[i].nextSibling?.tagName!=='BR')divs[i].after(document.createElement('br'));});
   const links=document.createElement('div');links.className='readerLinks';for(const l of await page.getAnnotations({intent:'display'}))if(l.subtype==='Link'&&(l.url||l.dest)){const [x1,y1,x2,y2]=view.convertToViewportRectangle(l.rect),b=document.createElement(l.url?'a':'button');b.style.cssText=`left:${Math.min(x1,x2)}px;top:${Math.min(y1,y2)}px;width:${Math.abs(x2-x1)}px;height:${Math.abs(y2-y1)}px`;if(l.url&&/^(https?|mailto):/i.test(l.url)){b.href=l.url;b.target='_blank';b.rel='noopener noreferrer';b.title=l.url;}else if(l.dest)b.onclick=async()=>{const at=await book.where(l.dest);if(at>=0)go(at);};else continue;b.setAttribute('aria-label',l.url||'Go to the linked page');links.append(b);}
   if(!alive()||at!==scale){c.width=c.height=0;return;}slots[n].replaceChildren(c,layer,links);delete slots[n].dataset.stale;drawn.set(n,at);return c;
  },
  trim(near){for(const n of [...drawn.keys()].sort((a,b)=>Math.abs(b-near)-Math.abs(a-near))){if(drawn.size<=6)break;empty(n);}},
  textRoot:n=>slots[n].querySelector('.textLayer'),
  async text(n){return (await content(n)).items.map(i=>(i.str||'')+(i.hasEOL?'\n':'')).join('');},
  async lines(n){const page=await doc.getPage(n+1);return JagoPDFLayout.rows(await content(n),page.getViewport({scale:1})).map(r=>r.text).join('\n');},
  async where(dest){try{if(typeof dest==='string')dest=await doc.getDestination(dest);return dest?typeof dest[0]==='number'?dest[0]:await doc.getPageIndex(dest[0]):-1;}catch{return -1;}},
  async contents(){const out=[],walk=async(list,level)=>{for(const o of list||[]){if(out.length>600)return;out.push({title:o.title,dest:o.dest,url:o.url,level});await walk(o.items,level+1);}};await walk(await doc.getOutline(),1);return out;},
  async thumb(n){const page=await doc.getPage(n+1),size=page.getViewport({scale:1,rotation:((page.rotate||0)+turned[n])%360}),v=page.getViewport({scale:Math.min(110/size.width,150/size.height)*1.5,rotation:size.rotation}),c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);await page.render({canvasContext:c.getContext('2d'),viewport:v}).promise;return c;},
  async turn(n){turned[n]=(turned[n]+90)%360;sizes[n]=await sizeOf(n);fit(n);if(drawn.has(n))empty(n);},turned,
  async info(){const m=(await doc.getMetadata()).info||{};return [['Title',m.Title],['Author',m.Author],['Made with',m.Creator||m.Producer],['Pages',doc.numPages],['Page size',Math.round(sizes[0].w/72*25.4)+' × '+Math.round(sizes[0].h/72*25.4)+' mm'],['File size',(source.data.length/1e6).toFixed(2)+' MB']].filter(([,v])=>v);},
  close(){job?.cancel();for(const n of [...drawn.keys()])empty(n);texts.clear();task.destroy().catch(()=>{});}};
 return book;
}

/* ---------- Pages laid out by Library ---------- */
async function layoutBook(a){
 const made=await JagoOfficePages.layout(a),sizes=made.pages.map(p=>({w:+p.dataset.width,h:+p.dataset.height}));let host,wrap;
 return {kind:'layout',made,count:made.pages.length,sizes,note:made.note,
  mount(view){host=document.createElement('div');host.className='readerHost';const root=host.attachShadow({mode:'open'}),style=document.createElement('style');style.textContent=made.css+`:host{display:block}.pages{display:flex!important;flex-direction:column;align-items:center;gap:20px;padding:0!important;background:none!important}.pages>section{box-shadow:0 1px 8px #0004!important;margin:0!important;flex:none}::highlight(reader-hit){background:#ffd83d99}::highlight(reader-here){background:#ff9a1f}`;wrap=document.createElement('div');wrap.className='pages '+made.wrapper;wrap.append(...made.pages);root.append(style,wrap);view.append(host);return made.pages;},
  async measure(){},scale(k){wrap.style.zoom=k;},has:()=>true,async draw(){},trim(){},
  textRoot:n=>made.pages[n],async text(n){return readerText(made.pages[n]).text;},async lines(n){return made.pages[n].innerText;},
  async contents(){return made.outline;},async info(){return [['Pages',made.pages.length],['Page size',Math.round(sizes[0].w/96*25.4)+' × '+Math.round(sizes[0].h/96*25.4)+' mm'],['File size',((a.size||0)/1e6).toFixed(2)+' MB']];},
  close(){host?.remove();}};
}

/* ---------- Text shared by Find and Copy ---------- */
function readerText(root){
 const nodes=[];let text='';const walk=n=>{for(const c of n.childNodes){if(c.nodeType===3){nodes.push([text.length,c]);text+=c.data;}else if(c.nodeType===1){if(c.tagName==='BR'){text+='\n';continue;}const block=/^(P|H\d|LI|TR|TD|TH|TABLE|HEADER|FOOTER|ARTICLE)$/.test(c.tagName);if(block&&text&&!/\s$/.test(text))text+='\n';walk(c);if(block&&!/\s$/.test(text))text+='\n';}}};walk(root);
 return {text,range(from,to){const spot=i=>{let lo=0,hi=nodes.length-1;while(lo<hi){const mid=lo+hi+1>>1;if(nodes[mid][0]<=i)lo=mid;else hi=mid-1;}const [start,node]=nodes[lo];return [node,Math.min(node.data.length,i-start)];},r=document.createRange(),[a,x]=spot(from),[b,y]=spot(to-1);r.setStart(a,x);r.setEnd(b,Math.min(b.data.length,y+1));return r;}};
}
function readerPattern(query,{whole,exact}){const words=query.trim().split(/\s+/).filter(Boolean).map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));if(!words.length)return null;const body=words.join('\\s+');return new RegExp(whole?`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`:body,'gu'+(exact?'':'i'));}

/* ---------- The window ---------- */
function openReader(a,load,{actions=()=>[],note=''}={}){
 readerNow?.close();const revision=++pdfReaderRevision,owner=state,dlg=$('dialog'),I=k=>JagoLook.icon(READER_ICONS[k]);let leave=null,live=true,book=null,slots=[],index=0,zoom='fit',shown=1,busy=false,queue=new Set(),observer,thumbs,hits=[],hit=-1,findRun=0,findTimer,frame=0,single=false,quiet=false;
 dialog(`<div class="reader pdfReader08 pdfContinuous" tabindex="-1"><header class="readerBar"><button id="readerSide" class="sq" aria-pressed="true" title="Pages and contents" aria-label="Pages and contents">${I('side')}</button><h2 title="${esc(a.name)}">${esc(a.name)}</h2><span class="readerGroup"><button id="pdfReaderPrevious" class="sq" aria-label="Previous page" title="Previous page">${I('prev')}</button><input id="pdfReaderPage" type="number" min="1" value="1" aria-label="Page"><span id="readerCount"></span><button id="pdfReaderNext" class="sq" aria-label="Next page" title="Next page">${I('next')}</button></span><span class="readerGroup"><button id="readerOut" class="sq" aria-label="Zoom out" title="Zoom out">${I('less')}</button><select id="pdfReaderZoom" aria-label="Zoom"><option value="fit">Fit width</option><option value="page">Fit page</option><option value="0.5">50%</option><option value="0.75">75%</option><option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option><option value="3">300%</option><option value="4">400%</option></select><button id="readerIn" class="sq" aria-label="Zoom in" title="Zoom in">${I('more')}</button></span><span class="readerFind"><input id="pdfReaderSearch" type="search" placeholder="Find in document" aria-label="Find in document"><span id="pdfFindCount" role="status"></span><button id="pdfFindPrevious" class="sq" aria-label="Previous match" title="Previous match">${I('prev')}</button><button id="pdfFindNext" class="sq" aria-label="Next match" title="Next match">${I('next')}</button></span><span class="readerActions" id="readerActions"></span><button id="readerMore" class="sq" popovertarget="readerMenu" aria-label="More" title="More">${I('dots')}</button><button id="readerClose" class="sq" aria-label="Close" title="Close (Esc)">${I('close')}</button></header><div id="readerMenu" class="menu" popover><button id="pdfReaderCopy">Copy the text of this page</button><button id="readerCopyAll">Copy all text</button><button id="pdfReaderRotate">Turn this page</button><button id="pdfSinglePage" aria-pressed="false">One page at a time</button><button id="readerWhole" aria-pressed="false">Find whole words only</button><button id="readerExact" aria-pressed="false">Find exact capitals</button><button id="pdfReaderInfo">About this document</button><span id="readerMenuExtra"></span></div><div class="readerBody"><aside class="readerSide" id="readerSideBox"><div class="readerTabs"><button id="readerTabPages" aria-pressed="true">Pages</button><button id="readerTabContents" aria-pressed="false" hidden>Contents</button></div><div id="pdfReaderPages" class="readerPages" aria-label="Pages"></div><div id="readerContents" class="readerContents" hidden></div></aside><div id="pdfReaderView" class="readerViewport" tabindex="0" aria-label="Document pages"><div class="readerWait" role="status"><strong>Opening…</strong></div></div></div><p id="pdfReaderStatus" class="readerStatus" role="status">${esc(note)}</p></div>`);
 const menu=$('readerMenu');menu.addEventListener('beforetoggle',e=>{if(e.newState==='open'){const r=$('readerMore').getBoundingClientRect();Object.assign(menu.style,{left:'auto',right:innerWidth-r.right+'px',top:r.bottom+6+'px',maxHeight:innerHeight-r.bottom-22+'px'});}});menu.addEventListener('click',e=>{if(e.target.closest('button'))menu.hidePopover();});
 const root=dlg.querySelector('.reader'),view=$('pdfReaderView'),alive=()=>live&&revision===pdfReaderRevision&&owner===state&&view.isConnected,say=t=>{if(alive())$('pdfReaderStatus').textContent=t;};
 const close=()=>{if(!live)return;live=false;leave?.();findRun++;clearTimeout(findTimer);cancelAnimationFrame(frame);observer?.disconnect();thumbs?.disconnect();sized.disconnect();CSS.highlights?.delete('reader-hit');CSS.highlights?.delete('reader-here');book?.close();book=null;dlg.removeEventListener('close',shut);if(readerNow===api)readerNow=null;};
 // The event can arrive late, when the next document is already open.
 const shut=()=>{if(!dlg.open)close();};dlg.addEventListener('close',shut);activeReaderCleanup=close;
 const wait=(title,text='',more='')=>{view.replaceChildren();const box=document.createElement('div');box.className='readerWait';box.setAttribute('role','status');box.innerHTML='<strong>'+esc(title)+'</strong>'+(text?'<p>'+esc(text)+'</p>':'')+more;view.append(box);return box;};
 const ask=again=>new Promise(done=>{const box=wait('This document is locked',again?'That password did not open it. Try again.':'Type its password to read it. It is kept only until Library closes.','<form><input type="password" aria-label="Password" autocomplete="off"><button class="primary">Unlock</button></form>');box.querySelector('input').focus();box.querySelector('form').onsubmit=e=>{e.preventDefault();const value=box.querySelector('input').value;wait('Opening…');done(value);};leave=()=>done(null);});
 const scaleFor=n=>{const {w,h}=book.sizes[n],fit=Math.max(.05,(view.clientWidth-48)/w);return zoom==='fit'?Math.min(fit,2.2):zoom==='page'?Math.max(.05,Math.min(fit,(view.clientHeight-32)/h)):+zoom*(book.kind==='pdf'?96/72:1);};
 const controls=()=>{if(!alive()||!book)return;$('pdfReaderPage').value=index+1;$('pdfReaderPrevious').disabled=index===0;$('pdfReaderNext').disabled=index===book.count-1;view.dataset.page=index+1;const now=$('pdfReaderPages').querySelector('.active'),b=$('pdfReaderPages').children[index];if(now!==b){now?.classList.remove('active');b?.classList.add('active');if(!$('pdfReaderPages').hidden)b?.scrollIntoView({block:'nearest'});}};
 const topOf=n=>slots[n].getBoundingClientRect().top-view.getBoundingClientRect().top+view.scrollTop;
 const pump=async()=>{if(busy||!alive()||!book)return;busy=true;try{while(queue.size&&alive()){const n=[...queue].sort((x,y)=>Math.abs(x-index)-Math.abs(y-index))[0];queue.delete(n);if(book.has(n))continue;try{await book.draw(n,go);if(!alive())return;mark();}catch(e){if(e.name!=='RenderingCancelledException'){slots[n].textContent='This page could not be drawn. '+e.message;}else if(alive())queue.add(n);}book?.trim(index);}}finally{busy=false;}};
 const near=()=>{const out=[],top=view.getBoundingClientRect().top;for(const [n,s]of slots.entries()){const r=s.getBoundingClientRect();if(r.height&&r.bottom>top-400&&r.top<top+view.clientHeight+400)out.push(n);if(r.top>top+view.clientHeight+400)break;}return out;};
 const refresh=(keep=index,part=0)=>{if(!book)return;shown=scaleFor(keep);book.scale(shown);if(single)slots.forEach((s,n)=>s.hidden=n!==index);quiet=true;view.scrollTop=topOf(keep)-14+part*slots[keep].getBoundingClientRect().height;requestAnimationFrame(()=>quiet=false);for(const n of near())queue.add(n);controls();pump();};
 const place=()=>{const r=slots[index].getBoundingClientRect(),t=view.getBoundingClientRect().top+14;return r.height?Math.max(0,Math.min(1,(t-r.top)/r.height)):0;};
 const setZoom=(value,part=place())=>{zoom=String(value);const list=$('pdfReaderZoom');list.querySelector('[data-own]')?.remove();if(![...list.options].some(o=>o.value===zoom)){const o=new Option(Math.round(+zoom*100)+'%',zoom);o.dataset.own='';list.append(o);}list.value=zoom;refresh(index,part);};
 const step=d=>{const now=shown/(book.kind==='pdf'?96/72:1);setZoom(Math.max(.25,Math.min(5,Math.round((d>0?now*1.2:now/1.2)*100)/100)));};
 function go(n){if(!book)return;index=Math.max(0,Math.min(book.count-1,n));if(single){slots.forEach((s,k)=>s.hidden=k!==index);refresh(index);return;}quiet=true;view.scrollTop=topOf(index)-14;requestAnimationFrame(()=>quiet=false);controls();for(const k of near())queue.add(k);queue.add(index);pump();}
 view.onscroll=()=>{if(frame||quiet)return;frame=requestAnimationFrame(()=>{frame=0;if(!alive()||!book||single)return;const top=view.getBoundingClientRect().top+view.clientHeight*.3;let lo=0,hi=slots.length-1;while(lo<hi){const mid=lo+hi+1>>1;if(slots[mid].getBoundingClientRect().top<=top)lo=mid;else hi=mid-1;}index=lo;controls();});};
 view.addEventListener('wheel',e=>{if(!e.ctrlKey||!book)return;e.preventDefault();step(-e.deltaY);},{passive:false});
 let width=0;const sized=new ResizeObserver(()=>{if(!book||!alive()||Math.abs(view.clientWidth-width)<2)return;width=view.clientWidth;if(zoom==='fit'||zoom==='page')refresh(index,place());});sized.observe(view);

 /* Find */
 const options={whole:false,exact:false};
 function mark(){if(!CSS.highlights||!book)return;const all=new Highlight(),here=new Highlight(),pattern=readerPattern($('pdfReaderSearch').value,options);if(pattern&&hits.length)for(const n of new Set(hits.map(h=>h.page))){const box=book.textRoot(n);if(!box)continue;const t=readerText(box);let k=0;for(const m of t.text.matchAll(pattern)){const r=t.range(m.index,m.index+m[0].length);if(hits[hit]?.page===n&&hits[hit].k===k){here.add(r);if(hits[hit].bring){hits[hit].bring=false;const q=r.getBoundingClientRect(),v=view.getBoundingClientRect();if(q.height&&(q.top<v.top+30||q.bottom>v.bottom-30))view.scrollTop+=q.top-v.top-view.clientHeight*.35;}}else all.add(r);k++;}}CSS.highlights.set('reader-hit',all);CSS.highlights.set('reader-here',here);}
 const count=()=>{$('pdfFindCount').textContent=hits.length?(hit+1)+' of '+hits.length:$('pdfReaderSearch').value.trim()?'No matches':'';};
 const jump=d=>{if(!hits.length)return;hit=(hit+d+hits.length)%hits.length;hits[hit].bring=true;count();if(index!==hits[hit].page||single)go(hits[hit].page);mark();};
 async function find(){const run=++findRun,pattern=readerPattern($('pdfReaderSearch').value,options);hits=[];hit=-1;if(!pattern){count();mark();return;}$('pdfFindCount').textContent='Looking…';let last=performance.now(),seen=0;for(let n=0;n<book.count;n++){const text=await book.text(n);if(!alive()||run!==findRun)return;if(text.trim())seen++;let k=0;for(const m of text.matchAll(pattern))if(m[0])hits.push({page:n,k:k++});if(performance.now()-last>40){last=performance.now();await new Promise(r=>setTimeout(r));}}
  if(!alive()||run!==findRun)return;if(!seen)say('These pages are pictures of text. Recognise the scan to search it.');if(hits.length){hit=Math.max(0,hits.findIndex(h=>h.page>=index));hits[hit].bring=true;count();if(hits[hit].page!==index)go(hits[hit].page);mark();}else{count();mark();}}
 const search=()=>find().catch(e=>say(e.message));
 $('pdfReaderSearch').oninput=()=>{clearTimeout(findTimer);findTimer=setTimeout(search,220);};$('pdfReaderSearch').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();clearTimeout(findTimer);hits.length?jump(e.shiftKey?-1:1):search();}else if(e.key==='Escape'&&e.target.value){e.preventDefault();e.target.value='';search();view.focus();}};
 $('pdfFindPrevious').onclick=()=>jump(-1);$('pdfFindNext').onclick=()=>jump(1);for(const [id,k]of [['readerWhole','whole'],['readerExact','exact']])$(id).onclick=()=>{options[k]=!options[k];$(id).setAttribute('aria-pressed',options[k]);search();};

 /* Bar, menu and keys */
 $('pdfReaderPrevious').onclick=()=>go(index-1);$('pdfReaderNext').onclick=()=>go(index+1);$('pdfReaderPage').onchange=e=>go((+e.target.value||1)-1);$('pdfReaderPage').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')go((+e.target.value||1)-1);};
 $('pdfReaderZoom').onchange=e=>setZoom(e.target.value);$('readerOut').onclick=()=>step(-1);$('readerIn').onclick=()=>step(1);$('readerClose').onclick=()=>dlg.close();
 $('readerSide').onclick=()=>{const shut=root.classList.toggle('noSide');$('readerSide').setAttribute('aria-pressed',!shut);};
 const tab=contents=>{$('pdfReaderPages').hidden=contents;$('readerContents').hidden=!contents;$('readerTabPages').setAttribute('aria-pressed',!contents);$('readerTabContents').setAttribute('aria-pressed',contents);};$('readerTabPages').onclick=()=>tab(false);$('readerTabContents').onclick=()=>tab(true);
 const copy=async(text,what)=>{if(!text.trim())return say('There is no text to copy here. It may be a scan.');try{await navigator.clipboard.writeText(text);say(what+' copied.');}catch{say('Copying was blocked. Select the text and press Ctrl+C.');}};
 $('pdfReaderCopy').onclick=async()=>copy(await book.lines(index),'Page text');$('readerCopyAll').onclick=async()=>{const out=[];for(let n=0;n<book.count&&alive();n++){if(n%10===0)say('Reading page '+(n+1)+' of '+book.count+'…');out.push(await book.lines(n));}copy(out.join('\n\n'),'All text');};
 $('pdfReaderRotate').onclick=async()=>{if(book.turn){await book.turn(index);refresh(index);}else say('Only PDF pages can be turned.');};
 $('pdfSinglePage').onclick=()=>{single=!single;$('pdfSinglePage').setAttribute('aria-pressed',single);slots.forEach((s,n)=>s.hidden=single&&n!==index);if(single&&zoom==='fit')setZoom('page',0);else refresh(index);};
 $('pdfReaderInfo').onclick=async()=>{const rows=await book.info();say(rows.map(([k,v])=>k+': '+v).join(' · '));};
 root.onkeydown=e=>{if(!book||e.target.closest('input,select,textarea'))return;const key=e.key;if((e.ctrlKey||e.metaKey)&&key.toLowerCase()==='f'){e.preventDefault();$('pdfReaderSearch').select();return;}if((e.ctrlKey||e.metaKey)&&'+=-0'.includes(key)){e.preventDefault();key==='0'?setZoom('fit'):step(key==='-'?-1:1);return;}if(e.ctrlKey||e.metaKey||e.altKey)return;const page=()=>{e.preventDefault();};if(key==='ArrowRight'||single&&key==='PageDown'){page();go(index+1);}else if(key==='ArrowLeft'||single&&key==='PageUp'){page();go(index-1);}else if(key==='Home'){page();go(0);}else if(key==='End'){page();go(book.count-1);}else if(key==='F3'){page();jump(e.shiftKey?-1:1);}};
 // The app keeps Ctrl+F for itself elsewhere; here it means this document.
 const keys=e=>{if(!alive()){removeEventListener('keydown',keys,true);return;}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();e.stopImmediatePropagation();$('pdfReaderSearch').focus();$('pdfReaderSearch').select();}};addEventListener('keydown',keys,true);

 async function show(next){
  const at=book&&book.count?(index+place())/book.count:0,query=$('pdfReaderSearch').value;observer?.disconnect();thumbs?.disconnect();queue.clear();hits=[];hit=-1;book?.close();book=next;view.replaceChildren();slots=book.mount(view);width=view.clientWidth;index=Math.min(book.count-1,Math.floor(at*book.count));
  $('readerCount').textContent='of '+book.count;$('pdfReaderPage').max=book.count;for(const id of ['pdfReaderRotate'])$(id).hidden=!book.turn;
  const list=$('pdfReaderPages');list.replaceChildren(...slots.map((s,n)=>{const b=document.createElement('button');b.id='pdfThumb'+n;b.dataset.readerPage=n;b.textContent=n+1;b.setAttribute('aria-label','Page '+(n+1));b.onclick=()=>go(n);if(book.thumb){const {w,h}=book.sizes[n];const c=document.createElement('span');c.className='readerThumb';c.style.aspectRatio=w+'/'+h;b.prepend(c);}else b.classList.add('plain');return b;}));
  const thumbQueue=new Set();let making=false;const make=async()=>{if(making)return;making=true;const from=book;try{while(thumbQueue.size&&alive()&&book===from){const n=thumbQueue.values().next().value;thumbQueue.delete(n);const b=list.children[n],c=await from.thumb(n).catch(()=>null);if(c&&b?.isConnected)b.firstChild.replaceWith(c);}}finally{making=false;}};
  if(book.thumb){thumbs=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){thumbs.unobserve(e.target);thumbQueue.add(+e.target.dataset.readerPage);}make();},{root:$('readerSideBox'),rootMargin:'200px'});for(const b of list.children)thumbs.observe(b);}
  if(book.kind==='pdf'){observer=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting)queue.add(+e.target.dataset.pdfScrollPage);pump();},{root:view,rootMargin:'300px'});slots.forEach(s=>observer.observe(s));}
  refresh(index,at*book.count-index);const contents=await book.contents().catch(()=>[]);if(!alive()||book!==next)return;$('readerTabContents').hidden=!contents.length;$('readerContents').replaceChildren(...contents.map(o=>{const b=document.createElement('button');b.textContent=o.title||'Untitled';b.style.paddingLeft=10+Math.min(5,o.level-1)*14+'px';b.onclick=async()=>{const n=o.page??await book.where(o.dest);if(n>=0)go(n);};return b;}));if(contents.length>2&&$('readerTabPages').getAttribute('aria-pressed')==='true'&&book.kind==='layout')tab(true);else if(!contents.length)tab(false);
  buttons();if(query.trim())search();book.measure(change=>{const p=place();change();if(!single&&view.scrollTop){quiet=true;view.scrollTop=topOf(index)-14+p*slots[index].getBoundingClientRect().height;requestAnimationFrame(()=>quiet=false);}}).catch(()=>{});
 }
 function buttons(){const bar=$('readerActions'),menu=$('readerMenuExtra');bar.replaceChildren();menu.replaceChildren();for(const {name,run,go:main,menu:inMenu}of actions(api)){const b=document.createElement('button');b.textContent=name;if(main)b.className='primary';b.onclick=()=>Promise.resolve().then(run).catch(e=>say(e.message));(inMenu?menu:bar).append(b);}}
 const api=readerNow={asset:a,close,show,say,go,wait,ask,alive,jump,refresh:buttons,get book(){return book;},get page(){return index;},find:q=>{$('pdfReaderSearch').value=q;return find();}};
 api.ready=Promise.resolve().then(()=>load(api)).catch(e=>{if(!alive()||e.message==='Closed.')return;book=null;const box=wait('This document could not be opened',/Invalid PDF|structure/i.test(e.message)?'The file is damaged or incomplete. Try getting it again from where it came from.':e.message);if(!native){const label=document.createElement('label');label.innerHTML='Choose the file again <input id="pdfReaderLocalFile" type="file" accept=".pdf,application/pdf">';label.firstElementChild.onchange=ev=>{const f=ev.target.files[0];if(f){const url=URL.createObjectURL(f);openPDFReader({id:id(),name:f.name,size:f.size,type:'pdf',url}).finally(()=>URL.revokeObjectURL(url));}};box.append(label);}buttons();});
 view.focus();return api;
}

/* ---------- Opening a PDF ---------- */
openPDFReader=async function(a){
 const reader=openReader(a,async r=>{const book=await pdfBook(a,await continuousPDFSource(a,()=>!r.alive()),r);if(!r.alive()){book.close();return;}await r.show(book);},{actions:r=>r.book?[
  {name:'Convert to Word…',run:()=>readerTools(a,r,true)},{name:'Edit pages & export…',go:true,run:()=>readerTools(a,r)},
  {name:'Use this page as artwork…',menu:true,run:()=>documentPageArtwork(a,r.book.bytes,r.page)}]:[]});
 await reader.ready;
};
async function readerTools(a,r,toWord){
 const {book}=r;if(book.bytes.length>80000000)throw Error('Page tools work with PDFs up to 80 MB.');if(book.count>300)throw Error('Page tools work with up to 300 pages.');
 const {writer}=await pdfReady();await writer.PDFDocument.load(book.bytes).catch(()=>{throw Error('This PDF is protected against changes. You can read it here, but its pages cannot be edited or converted.');});
 pdfBenchItems=Array.from({length:book.count},(_,n)=>({source:a.id,name:a.name,page:n,rotation:book.turned[n],bytes:book.bytes}));pdfBenchHistory=[];toWord?wordConversionDialog([...pdfBenchItems]):pdfWorkbenchUI();
}

/* ---------- Opening an Office document ---------- */
const documentPDFSource=bytes=>({data:bytes});
async function previewOfficeDocument(a){
 let exact=null,by='Library';const reader=openReader(a,async r=>{
  const quick=JagoOfficePages.canLayout(a),engine=documentExactFor(a);let failure=null;
  if(quick)try{const book=await layoutBook(a);if(!r.alive())return;await r.show(book);r.say(engine?'Preparing exact pages with '+engine+'…':book.note||'Laid out by Library. Fonts missing on this computer can move a line or two.');}catch(e){failure=e;}
  if(!r.alive())return;
  if(engine)try{if(failure||!quick)r.wait('Preparing pages with '+engine+'…');const bytes=await renderedDocument(a);if(!r.alive())return;const book=await pdfBook(a,documentPDFSource(bytes),r);if(!r.alive()){book.close();return;}exact=bytes;by=documentPDFBy.get(bytes)||engine;await r.show(book);r.say('Exact pages by '+by+'.');}catch(e){if(!r.alive())return;if(failure||!quick)throw e;r.say(e.message+' Showing Library’s own layout.');}
  else if(failure)throw failure;else if(!quick)throw Error('This older format needs Microsoft Office or LibreOffice on this computer. Saving it as .docx, .pptx or .xlsx lets Library open it alone.');
 },{actions:r=>r.book?[
  native?{name:'Save as PDF…',go:true,run:()=>documentExportDialog(a,exact)}:{name:'Print or save as PDF…',go:true,run:()=>readerPrint(a,r.book)},
  ...(native?[{name:'Use this page as artwork…',menu:true,run:async()=>documentPageArtwork(a,exact||await renderedDocument(a),r.page)},{name:'Keep a PDF copy in Library',menu:true,run:async()=>readerKeep(a,exact||await renderedDocument(a),r)}]:[]),
  {name:'Page layout settings…',menu:true,run:documentEngineSettings}]:[{name:'Page layout settings…',menu:true,run:documentEngineSettings}]});
 await reader.ready;
}
async function readerKeep(a,bytes,r){if(bytes.length>8000000)throw Error('This PDF is large. Save it, then add the file to keep it as a link.');const before=state.assets.length;await importFiles([new File([bytes],a.name.replace(/\.[^.]+$/,'')+'.pdf',{type:'application/pdf'})]);if(state.assets.length===before)throw Error('This collection is full. Save the PDF and add it as a file.');r.say('A PDF copy is in this collection. Save the project to keep it.');}
// The browser edition hands the finished pages to the browser's own print window, which can save a PDF.
async function readerPrint(a,book){const frame=document.createElement('iframe');frame.sandbox='allow-same-origin allow-modals';frame.style.cssText='position:fixed;width:0;height:0;border:0;left:-99px';frame.srcdoc=JagoOfficePages.printable(book.made,a.name);document.body.append(frame);await new Promise(done=>frame.onload=done);frame.contentWindow.onafterprint=()=>setTimeout(()=>frame.remove(),500);frame.contentWindow.print();}

window.JagoReader={open:openPDFReader,openOffice:previewOfficeDocument,pattern:readerPattern,text:readerText,get now(){return readerNow;}};
if(window.JagoDocuments)Object.assign(JagoDocuments,{preview:previewOfficeDocument});

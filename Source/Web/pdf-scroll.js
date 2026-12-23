// SPDX-License-Identifier: MIT
// Continuous PDF reader: one render at a time, six bounded page canvases retained.
const singlePagePDFReader=openPDFReader;
async function readNativePDF(asset, cancelled) {
  const bridge=window.chrome.webview;
  let bytes, offset=0;
  do {
    if(cancelled())throw Error('PDF opening was cancelled.');
    const request=crypto.randomUUID();
    const chunk=await new Promise((resolve,reject)=>{
      function cleanup(){clearTimeout(timer);bridge.removeEventListener('message',receive);}
      function receive(event){
        const message=event.data;
        if(message.type!=='pdf-reader-chunk'||message.request!==request)return;
        cleanup();
        if(message.error)reject(Error(message.error));else resolve(message);
      }
      const timer=setTimeout(()=>{cleanup();reject(Error('Library could not read the linked PDF.'));},15000);
      bridge.addEventListener('message',receive);
      try{bridge.postMessage({type:'pdf-reader-chunk',request,id:asset.id,offset});}
      catch(error){cleanup();reject(error);}
    });
    bytes??=new Uint8Array(chunk.length);
    const part=atob(chunk.data);
    if(chunk.length!==bytes.length||!part.length||offset+part.length>bytes.length)
      throw Error('The PDF changed while opening. Try opening it again.');
    for(let i=0;i<part.length;i++)bytes[offset+i]=part.charCodeAt(i);
    offset+=part.length;
  }while(offset<bytes.length);
  return bytes;
}
async function continuousPDFSource(asset,cancelled) {
  if (asset.size > 256 * 1024 * 1024) throw Error('The reader supports PDFs up to 256 MiB.');
  if (asset.documentPreview) return {data:Uint8Array.from(atob(asset.documentPreview.split(',')[1]), c=>c.charCodeAt(0))};
  const url = new URL(asset.url || '', location.href);
  if (native && asset.rootId) return {data:await readNativePDF(asset,cancelled)};
  if (!native && url.protocol === 'blob:') {
    const response = await fetch(url);
    return {data:new Uint8Array(await response.arrayBuffer())};
  }
  return {data:await pdfAssetBytes(asset)};
}
function pdfOpeningMessage(asset,message,isError=false){
  dialog('<h2>'+esc(asset.name)+'</h2><p role="'+(isError?'alert':'status')+'">'+esc(message)+'</p>'+
    (!native?'<label>Open PDF directly <input id="pdfReaderLocalFile" type="file" accept=".pdf,application/pdf"></label>':''));
  const input=$('pdfReaderLocalFile');
  if(input)input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    const url=URL.createObjectURL(file);
    try{await openPDFReader({id:id(),name:file.name,size:file.size,url});}
    finally{URL.revokeObjectURL(url);}
  };
}
openPDFReader=async function(a){activeReaderCleanup?.();const revision=++pdfReaderRevision,owner=state;pdfOpeningMessage(a,'Opening PDF…');let task,disposed=false,renderTask,observer;const loadingClose=()=>{disposed=true;task?.destroy().catch(()=>{});};$('dialog').addEventListener('close',loadingClose,{once:true});try{const source=await continuousPDFSource(a,()=>disposed||revision!==pdfReaderRevision||owner!==state),{renderer}=await pdfReady();
 if(disposed||revision!==pdfReaderRevision||owner!==state)return;
 task=renderer.getDocument({...source,isEvalSupported:false,enableXfa:false});
 let timer;
 const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Opening timed out. Try your system PDF viewer.')),60000);});
 const doc=await Promise.race([task.promise,timeout]).finally(()=>clearTimeout(timer));
 if(disposed||revision!==pdfReaderRevision||owner!==state){await task.destroy();return;}if(doc.numPages>300)throw Error('Reader supports up to 300 pages.');dialog('<div class="pdfReader08 pdfContinuous"><h2>'+esc(a.name)+'</h2><div class="toolbar"><button id="pdfReaderPrevious">Previous</button><input id="pdfReaderPage" type="number" min="1" max="'+doc.numPages+'" value="1" aria-label="Page" style="width:70px"><span>of '+doc.numPages+'</span><button id="pdfReaderNext">Next</button><select id="pdfReaderZoom" aria-label="PDF zoom"><option value="fit">Fit width</option><option value="page">Fit page</option><option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option><option value="3">300%</option></select><button id="pdfReaderRotate">Rotate view</button><button id="pdfReaderCopy">Copy page text</button><button id="pdfReaderInfo">Document info</button><button id="pdfReaderTools">PDF tools & export</button><button id="pdfSinglePage">Single-page view</button></div><div class="pdfSearchRow"><input id="pdfReaderSearch" type="search" placeholder="Find text in this PDF" aria-label="Search PDF"><button id="pdfFindPrevious">Previous match</button><button id="pdfFindNext">Next match</button><span id="pdfFindCount" role="status"></span></div><div class="readerBody"><aside id="pdfReaderPages" class="readerPages" aria-label="Page thumbnails"></aside><div id="pdfReaderView" class="readerViewport" aria-label="Continuous PDF pages"></div></div><p id="pdfReaderStatus" class="readerStatus" role="status">Scroll to read through the document.</p></div>');const view=$('pdfReaderView'),root=document.querySelector('.pdfContinuous'),slots=[],visible=new Set(),jobs=new Set(),cache=new Map(),textCache=new Map(),rotations=Array(doc.numPages).fill(0);let index=0,zoom='fit',busy=false,epoch=0,scrollFrame=0,searchTicket=0,hits=[],hit=-1,findTimer;const first=await doc.getPage(1),base=first.getViewport({scale:1});
 const alive=()=>!disposed&&revision===pdfReaderRevision&&owner===state&&view.isConnected;
 const text=async n=>{if(textCache.has(n))return textCache.get(n);const data=await(await doc.getPage(n+1)).getTextContent();textCache.set(n,data);if(textCache.size>50)textCache.delete(textCache.keys().next().value);return data;};
 const status=message=>{if(alive())$('pdfReaderStatus').textContent=message;};
 const controls=()=>{if(!alive())return;$('pdfReaderPage').value=index+1;$('pdfReaderPrevious').disabled=index===0;$('pdfReaderNext').disabled=index===doc.numPages-1;view.dataset.page=index+1;for(const b of $('pdfReaderPages').children)b.classList.toggle('active',+b.dataset.readerPage===index);};
 function dimensions(v){const fit=Math.max(.1,(view.clientWidth-32)/v.width),scale=zoom==='fit'?fit:zoom==='page'?Math.max(.1,Math.min(fit,(view.clientHeight-32)/v.height)):+zoom;return{scale,w:Math.round(v.width*scale),h:Math.round(v.height*scale)};}
 function placeholder(slot,v){const d=dimensions(v);slot.style.width=d.w+'px';slot.style.height=d.h+'px';}
 function trim(){for(const n of [...cache.keys()].sort((a,b)=>Math.abs(b-index)-Math.abs(a-index))){if(cache.size<=6)break;const slot=slots[n],c=slot.querySelector('canvas');if(c)c.width=c.height=1;slot.replaceChildren();cache.delete(n);}}
 async function pump(){if(busy||!alive())return;busy=true;try{while(jobs.size&&alive()){const n=[...jobs].sort((a,b)=>Math.abs(a-index)-Math.abs(b-index))[0];jobs.delete(n);if(cache.has(n)||!visible.has(n)&&n!==index)continue;const ticket=epoch,page=await doc.getPage(n+1),v=page.getViewport({scale:1,rotation:((page.rotate||0)+rotations[n])%360}),d=dimensions(v),scale=Math.min(d.scale*Math.min(1.5,devicePixelRatio||1),Math.sqrt(3000000/(v.width*v.height))),viewport=page.getViewport({scale,rotation:v.rotation}),c=document.createElement('canvas');c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);if(!alive()||ticket!==epoch)continue;renderTask=page.render({canvasContext:c.getContext('2d'),viewport});await renderTask.promise;const data=await text(n);if(!alive()||ticket!==epoch)continue;const overlay=document.createElement('div');overlay.className='pdfTextOverlay';const tv=page.getViewport({scale:d.scale,rotation:v.rotation}),measure=document.createElement('canvas').getContext('2d'),query=$('pdfReaderSearch').value.toLowerCase();for(const run of data.items){if(!run.str)continue;const t=renderer.Util.transform(tv.transform,run.transform),style=data.styles[run.fontName]||{},size=Math.hypot(t[2],t[3]),angle=Math.atan2(t[1],t[0])+(style.vertical?Math.PI/2:0),ascent=size*(style.ascent||1),span=document.createElement('span');span.textContent=run.str;Object.assign(span.style,{left:(t[4]+ascent*Math.sin(angle))+'px',top:(t[5]-ascent*Math.cos(angle))+'px',fontSize:size+'px',fontFamily:style.fontFamily||'sans-serif'});measure.font=size+'px '+span.style.fontFamily;const w=measure.measureText(run.str).width;span.style.transform='rotate('+angle+'rad) scaleX('+(w?(style.vertical?run.height:run.width)*d.scale/w:1)+')';if(query&&run.str.toLowerCase().includes(query))span.className='pdfHit';overlay.append(span);}placeholder(slots[n],v);slots[n].replaceChildren(c,overlay);cache.set(n,true);const button=$('pdfThumb'+n);if(button&&!button.querySelector('canvas')){const thumb=document.createElement('canvas');thumb.width=90;thumb.height=Math.max(1,Math.round(c.height/c.width*90));thumb.getContext('2d').drawImage(c,0,0,thumb.width,thumb.height);button.prepend(thumb);}trim();status('Page '+(index+1)+' of '+doc.numPages+' · Scroll through pages · Select text directly on a page.');}}catch(e){if(alive()&&e.name!=='RenderingCancelledException')status(e.message);}finally{busy=false;if(jobs.size&&alive())setTimeout(pump,0);}}
 function jump(n){index=Math.max(0,Math.min(doc.numPages-1,n));controls();view.scrollTop=slots[index].offsetTop-12;visible.add(index);jobs.add(index);pump();}
 function refresh(){epoch++;renderTask?.cancel();cache.clear();jobs.clear();for(const s of slots){s.querySelectorAll('canvas').forEach(c=>c.width=c.height=1);s.replaceChildren();placeholder(s,base);}jump(index);for(const n of visible)jobs.add(n);pump();}
 observer=new IntersectionObserver(entries=>{for(const e of entries){const n=+e.target.dataset.pdfScrollPage;if(e.isIntersecting){visible.add(n);jobs.add(n);}else visible.delete(n);}trim();pump();},{root:view,rootMargin:'250px'});
 for(let n=0;n<doc.numPages;n++){const slot=document.createElement('div');slot.className='pdfPageSurface pdfScrollPage';slot.dataset.pdfScrollPage=n;slot.setAttribute('aria-label','Page '+(n+1));if(!n)slot.id='pdfPageSurface';placeholder(slot,base);view.append(slot);slots.push(slot);observer.observe(slot);const b=reviewButton('Page '+(n+1),()=>jump(n));b.id='pdfThumb'+n;b.dataset.readerPage=n;$('pdfReaderPages').append(b);}
 view.tabIndex=0;view.onwheel=e=>{if(!e.ctrlKey)return;e.preventDefault();const current=zoom==='fit'||zoom==='page'?dimensions(base).scale:+zoom;zoom=String(Math.max(.25,Math.min(4,current*(e.deltaY<0?1.12:1/1.12))));refresh();};view.onscroll=()=>{if(scrollFrame)return;scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;if(!alive())return;const top=view.scrollTop+view.clientHeight*.25;let nearest=0;for(let n=0;n<slots.length;n++){if(slots[n].offsetTop<=top)nearest=n;else break;}index=nearest;controls();});};
 const cleanup=()=>{if(disposed)return;disposed=true;epoch++;searchTicket++;clearTimeout(findTimer);cancelAnimationFrame(scrollFrame);observer?.disconnect();renderTask?.cancel();jobs.clear();cache.clear();for(const s of slots)s.querySelectorAll('canvas').forEach(c=>c.width=c.height=1);task?.destroy().catch(()=>{});$('dialog').removeEventListener('close',cleanup);if(activeReaderCleanup===cleanup)activeReaderCleanup=null;};$('dialog').removeEventListener('close',loadingClose);activeReaderCleanup=cleanup;$('dialog').addEventListener('close',cleanup);
 $('pdfReaderPrevious').onclick=()=>jump(index-1);$('pdfReaderNext').onclick=()=>jump(index+1);$('pdfReaderPage').onchange=e=>jump((+e.target.value||1)-1);$('pdfReaderZoom').onchange=e=>{zoom=e.target.value;refresh();};$('pdfReaderRotate').onclick=()=>{rotations[index]=(rotations[index]+90)%360;refresh();};$('pdfReaderCopy').onclick=async()=>{try{const data=await text(index),page=await doc.getPage(index+1),rows=JagoPDFLayout.rows(data,page.getViewport({scale:1}));if(!rows.length)throw Error('This page has no selectable text. Use OCR for an image-only page.');await navigator.clipboard.writeText(rows.map(r=>r.text).join('\n'));status('Page text copied.');}catch(e){status(e.message);}};$('pdfReaderInfo').onclick=async()=>{try{const info=(await doc.getMetadata()).info;status('Title: '+(info.Title||a.name)+' · Author: '+(info.Author||'Not specified')+' · '+doc.numPages+' pages · '+((a.size||source.data?.length||0)/1000000).toFixed(2)+' MB · Producer: '+(info.Producer||'Not specified'));}catch(e){status(e.message);}};$('pdfReaderTools').onclick=async()=>{try{
 const limit=80000000;
 if(a.size>limit)throw Error('PDF tools support files up to '+limit/1000000+' MB.');
 const bytes=await doc.getData();
 if(!alive())return;
 if(bytes.length>limit)throw Error('This file is too large for PDF tools.');
 pdfBenchItems=Array.from({length:doc.numPages},(_,n)=>({source:a.id,name:a.name,page:n,rotation:rotations[n],bytes}));pdfBenchHistory=[];pdfWorkbenchUI();}catch(e){status(e.message);}};const singlePageButton=$('pdfSinglePage');
if(a.size>(80000000)){
 singlePageButton.hidden=true;

}else singlePageButton.onclick=()=>singlePagePDFReader(a);
 async function find(){const ticket=++searchTicket,q=$('pdfReaderSearch').value.trim().toLowerCase();hits=[];hit=-1;if(q){$('pdfFindCount').textContent='Searching…';for(let n=0;n<doc.numPages;n++){if(!alive()||ticket!==searchTicket)return;if((await text(n)).items.map(i=>i.str||'').join(' ').toLowerCase().includes(q))hits.push(n);await exportYield();}}if(!alive()||ticket!==searchTicket)return;$('pdfFindCount').textContent=hits.length+' matching pages';refresh();if(hits.length){hit=0;jump(hits[0]);}}
 const nextHit=delta=>{if(!hits.length)return;hit=(hit+delta+hits.length)%hits.length;jump(hits[hit]);$('pdfFindCount').textContent=(hit+1)+' / '+hits.length+' matching pages';};$('pdfReaderSearch').oninput=()=>{clearTimeout(findTimer);findTimer=setTimeout(()=>find().catch(e=>status(e.message)),250);};$('pdfReaderSearch').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();clearTimeout(findTimer);if(hits.length)nextHit(e.shiftKey?-1:1);else find().catch(e=>status(e.message));}};$('pdfFindPrevious').onclick=()=>nextHit(-1);$('pdfFindNext').onclick=()=>nextHit(1);root.onkeydown=e=>{if(e.target.closest('input,select,textarea'))return;if(e.key==='ArrowRight'){e.preventDefault();jump(index+1);}else if(e.key==='ArrowLeft'){e.preventDefault();jump(index-1);}};jump(0);
 }catch(e){$('dialog').removeEventListener('close',loadingClose);const showError=!disposed&&revision===pdfReaderRevision&&owner===state&&$('dialog').open;disposed=true;observer?.disconnect();task?.destroy().catch(()=>{});if(showError)pdfOpeningMessage(a,'PDF could not be opened: '+e.message,true);}};
const scrollPDFCSS=document.createElement('style');scrollPDFCSS.textContent='.pdfContinuous .readerViewport{position:relative;display:block!important;overflow:auto;scrollbar-gutter:stable;overflow-anchor:none;padding:12px;box-sizing:border-box}.pdfContinuous .pdfScrollPage{position:relative;margin:0 auto 22px;background:white;box-shadow:0 1px 6px #0004;flex:none;max-width:none}.pdfContinuous .pdfScrollPage:empty:after{content:attr(aria-label);position:absolute;top:20px;left:20px;color:#555;font-size:14px}.pdfContinuous .pdfScrollPage>canvas{width:100%;height:100%;display:block}.pdfContinuous .readerPages button canvas{max-width:90px;max-height:130px;object-fit:contain}';document.head.append(scrollPDFCSS);

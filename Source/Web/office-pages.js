// SPDX-License-Identifier: MIT
// Lays out Word, slides, sheets, RTF and OpenDocument files as real pages, without any other program.
// layoutOffice(a) gives {css, pages:[section element], outline, note}. Nothing in the result can run or load.
const JagoOfficePages=(()=>{
const PT=12700,NS='http://www.w3.org/1999/xhtml';
const BASE_CSS=`section.page{box-sizing:border-box;position:relative;overflow:hidden;background:#fff;color:#000;font:11pt/1.25 Calibri,Carlito,Arial,sans-serif;text-align:left}
section.page *{box-sizing:border-box}section.page p{margin:0;min-height:1em;white-space:pre-wrap;overflow-wrap:break-word}section.page table{border-collapse:collapse}`;
const parse=text=>{const d=new DOMParser().parseFromString(text,'application/xml');if(d.querySelector('parsererror'))throw Error('Part of this document is damaged.');return d;};
const kids=(n,name)=>n?[...n.children].filter(c=>!name||c.localName===name):[],kid=(n,...path)=>path.reduce((x,name)=>x&&[...x.children].find(c=>c.localName===name),n),deep=(n,name)=>n?[...n.getElementsByTagNameNS('*',name)]:[];
const at=(n,name)=>n?.getAttribute(name)??[...(n?.attributes||[])].find(a=>a.localName===name)?.value??null;
const make=(tag,css,text)=>{const e=document.createElement(tag);if(css)e.style.cssText=css;if(text!==undefined)e.textContent=text;return e;};
const mime=name=>({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',bmp:'image/bmp',svg:'image/svg+xml',webp:'image/webp'})[name.split('.').pop().toLowerCase()];
const dataURL=(bytes,type)=>{let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return 'data:'+type+';base64,'+btoa(s);};
async function archive(a){
 const bytes=await documentBytes(a);if(bytes[0]===0xD0&&bytes[1]===0xCF)throw Error('This file is protected with a password. Open it in Office and save a copy without one.');
 const zip=await projectReadArchive(bytes,400000000,120000000),decode=async name=>new TextDecoder().decode(await zip.read(name));
 return {names:zip.names,has:n=>zip.names.includes(n),xml:async n=>zip.names.includes(n)?parse(await decode(n)):null,image:async n=>zip.names.includes(n)&&mime(n)?dataURL(await zip.read(n),mime(n)):null};
}
async function relations(zip,part){const slash=part.lastIndexOf('/'),dir=part.slice(0,slash+1),doc=await zip.xml(dir+'_rels/'+part.slice(slash+1)+'.rels'),out={};for(const r of deep(doc,'Relationship')){if(at(r,'TargetMode')==='External')continue;const target=at(r,'Target')||'',stack=target.startsWith('/')?[]:dir.split('/').filter(Boolean);for(const step of target.split('/').filter(Boolean))if(step==='..')stack.pop();else if(step!=='.')stack.push(step);out[at(r,'Id')]={path:stack.join('/'),type:(at(r,'Type')||'').split('/').pop()};}return out;}

/* ---------- Safety: pages are pictures of a document, never programs ---------- */
function clean(root){
 for(const e of [...root.querySelectorAll('script,iframe,object,embed,link,meta,form,input,button,base,video,audio,source,foreignObject')])e.remove();
 for(const e of [root,...root.querySelectorAll('*')])for(const {name,value}of [...e.attributes]){const local=name.toLowerCase().replace(/^.*:/,'');if(/^on/i.test(name)||local==='srcdoc'||local==='srcset'||local==='target'||local==='action')e.removeAttribute(name);else if(local==='href'&&!/^#/.test(value)&&!/^data:image\//i.test(value)||local==='src'&&!/^data:image\//i.test(value)&&!/^blob:/i.test(value))e.removeAttribute(name);else if(name==='style')e.setAttribute('style',cleanCSS(value));}
 return root;
}
const cleanCSS=css=>css.replace(/@import[^;]*;?/gi,'').replace(/url\(\s*(['"]?)(?!\1?(?:data:|blob:|#))[^)]*\)/gi,'none');

/* ---------- A quiet room for measuring ---------- */
async function room(work){
 const frame=document.createElement('iframe');frame.sandbox='allow-same-origin';frame.setAttribute('aria-hidden','true');frame.style.cssText='position:fixed;left:-9000px;top:0;width:2600px;height:1200px;border:0;visibility:hidden';
 frame.srcdoc='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; font-src data: blob:; style-src \'unsafe-inline\'"><body style="margin:0"><main></main>';
 document.body.append(frame);try{await new Promise(done=>frame.onload=done);const doc=frame.contentDocument;return await work(doc,doc.querySelector('main'));}finally{frame.remove();}
}
const settle=doc=>Promise.race([Promise.all([doc.fonts?.ready,...[...doc.images].map(i=>i.decode?.().catch(()=>{}))]),new Promise(r=>setTimeout(r,6000))]);

/* ---------- Page breaks: carry what does not fit to a new page ---------- */
function bodyLimit(section){const s=getComputedStyle(section),footer=section.querySelector(':scope>footer'),top=section.getBoundingClientRect().top,h=parseFloat(section.dataset.height);let foot=0;if(footer)foot=Math.max(0,footer.offsetHeight+(parseFloat(getComputedStyle(footer).marginBottom)||0));return top+h-parseFloat(s.paddingBottom)-foot;}
function continued(section,article){
 const next=section.cloneNode(false),body=article.cloneNode(false);for(const e of section.children){if(e===article)next.append(body);else if(e.matches('header,footer'))next.append(e.cloneNode(true));}
 section.after(next);return {section:next,article:body};
}
const heading=e=>/^H[1-6]$/.test(e.tagName)||/heading|title/i.test(e.className||'');
function splitLines(p,limit){
 const doc=p.ownerDocument,walker=doc.createTreeWalker(p,4),range=doc.createRange(),nodes=[];while(walker.nextNode())if(walker.currentNode.data.length)nodes.push(walker.currentNode);if(!nodes.length||p.querySelector('img,svg,table'))return null;
 const over=(node,i)=>{range.setStart(node,i);range.setEnd(node,Math.min(node.data.length,i+1));const r=range.getClientRects();return r.length&&r[r.length-1].bottom>limit+.5;};
 const node=nodes.find(n=>over(n,n.data.length-1));if(!node)return null;let lo=0,hi=node.data.length-1;while(lo<hi){const mid=lo+hi>>1;if(over(node,mid))hi=mid;else lo=mid+1;}
 // At least two lines stay behind, otherwise the paragraph moves whole.
 range.setStart(node,lo);range.setEnd(node,Math.min(node.data.length,lo+1));const line=parseFloat(p.ownerDocument.defaultView.getComputedStyle(p).lineHeight)||16;if((range.getClientRects()[0]?.top||0)-p.getBoundingClientRect().top<line*1.6)return null;
 range.setStart(node,lo);range.setEnd(p,p.childNodes.length);const rest=p.cloneNode(false),style=p.ownerDocument.defaultView.getComputedStyle(p);rest.append(range.extractContents());rest.removeAttribute('id');
 rest.style.marginLeft=style.marginLeft;rest.style.paddingLeft=style.paddingLeft;rest.style.textIndent='0';rest.style.marginTop='0';p.style.marginBottom='0';if(style.textAlign==='justify')p.style.textAlignLast='justify';
 rest.className=[...rest.classList].filter(c=>!/-num-/.test(c)).join(' ');return rest;
}
function paginate(sections){
 const out=[];let guard=0;
 for(let section of sections){
  out.push(section);let article=section.querySelector(':scope>article');if(!article)continue;
  if(getComputedStyle(article).columnCount!=='auto')continue;
  for(;guard<3000;guard++){
   const limit=bodyLimit(section),bottom=e=>e.getBoundingClientRect().bottom,items=[...article.children],used=items.length?Math.max(...items.map(bottom)):0;
   if(!items.length||used<=limit+1)break;
   const room=limit-article.getBoundingClientRect().top;
   // A page saved by Word already breaks here; a slightly different font should not spill one line onto a page of its own.
   if(section.dataset.known&&used-limit<room*.07){article.style.zoom=String(Math.max(.93,room/(used-article.getBoundingClientRect().top)));break;}
   let index=items.findIndex(e=>bottom(e)>limit+1),item=items[index],rest=null;
   if(item.tagName==='TABLE'){const rows=[...item.rows],row=rows.findIndex(r=>bottom(r)>limit+1);if(row>0){rest=item.cloneNode(false);const cols=item.querySelector(':scope>colgroup');if(cols)rest.append(cols.cloneNode(true));const body=item.ownerDocument.createElement('tbody');body.append(...rows.slice(row));rest.append(body);}}
   else if(item.tagName==='P')rest=splitLines(item,limit);
   else if(index===0&&item.children.length>1&&['DIV','UL','OL'].includes(item.tagName)){const n=[...item.children].findIndex(e=>bottom(e)>limit+1);if(n>0){rest=item.cloneNode(false);rest.append(...[...item.children].slice(n));}}
   let moved=items.slice(index+(rest?1:0));if(!rest&&index>0&&heading(items[index-1])&&index>1)moved=items.slice(index-1);
   if(!rest&&index===0){if(items.length===1)break;moved=items.slice(1);}
   const next=continued(section,article);if(rest)next.article.append(rest);next.article.append(...moved);section=next.section;article=next.article;out.push(section);
  }
 }
 return out;
}
function numberPages(pages){for(const [i,page]of pages.entries()){const w=page.ownerDocument.createTreeWalker(page,4);while(w.nextNode())if(/[\uE001\uE002]/.test(w.currentNode.data))w.currentNode.data=w.currentNode.data.replace(/\uE001/g,i+1).replace(/\uE002/g,pages.length);}}
function headings(pages,levelOf){const out=[];for(const [page,section]of pages.entries())for(const e of section.querySelectorAll('article p,article h1,article h2,article h3,article h4,article h5,article h6')){const level=levelOf(e),title=e.textContent.replace(/\s+/g,' ').trim();if(level&&title&&out.length<400)out.push({title:title.slice(0,120),page,level});}return out;}
const take=(pages,css)=>pages.map(p=>{const page=clean(document.importNode(p,true));page.classList.add('page');page.style.height=p.dataset.height+'px';page.style.minHeight='0';page.style.margin='0';page.style.overflow='hidden';page.dataset.width=p.dataset.width;return page;});

/* ---------- Word ---------- */
async function word(a){
 const file=await safeDOCX(a,(name,bytes)=>{
  if(!/^word\/(document|header\d*|footer\d*)\.xml$/.test(name))return bytes;
  // Page numbers are saved as the number Word last showed. Marks let each page show its own.
  const xml=parse(new TextDecoder().decode(bytes));let changed=false;const mark=code=>/^\s*PAGE\b/i.test(code)?'\uE001':/^\s*NUMPAGES\b/i.test(code)?'\uE002':'';
  const put=(runs,m)=>{let first=true;for(const t of runs)for(const x of t.localName==='t'?[t]:deep(t,'t')){x.textContent=first?m:'';first=false;changed=true;}};
  for(const f of deep(xml,'fldSimple')){const m=mark(at(f,'instr')||'');if(m)put([f],m);}
  for(const p of deep(xml,'p')){let code='',state='',shown=[];for(const r of deep(p,'r'))for(const c of r.children){if(c.localName==='fldChar'){const type=at(c,'fldCharType');if(type==='begin'){code='';state='code';shown=[];}else if(type==='separate')state='shown';else if(type==='end'){const m=mark(code);if(m&&shown.length)put(shown,m);state='';}}else if(c.localName==='instrText'&&state==='code')code+=c.textContent;else if(c.localName==='t'&&state==='shown')shown.push(c);}}
  return changed?new TextEncoder().encode(new XMLSerializer().serializeToString(xml)):bytes;
 });
 const zip=await archive(a),known=deep(await zip.xml('word/document.xml'),'lastRenderedPageBreak').length>0;await loadDOCXRenderer();
 return room(async(doc,main)=>{
  await docx.renderAsync(file,main,doc.head,{className:'jagoDoc',inWrapper:true,breakPages:true,ignoreLastRenderedPageBreak:false,useBase64URL:true,renderComments:false,renderAltChunks:false,ignoreFonts:false});await settle(doc);
  const extra=doc.createElement('style');extra.textContent='.jagoDoc-wrapper{padding:0!important;background:none!important;display:block!important}section.jagoDoc{margin:0 0 20px!important;box-shadow:none!important}';doc.head.append(extra);
  const sections=[...doc.querySelectorAll('section.jagoDoc')];if(!sections.length)throw Error('This document has no pages to show.');
  for(const s of sections){s.dataset.height=Math.round(parseFloat(doc.defaultView.getComputedStyle(s).minHeight))||1123;s.dataset.width=Math.round(s.getBoundingClientRect().width)||794;if(known)s.dataset.known=1;}
  const pages=paginate(sections);numberPages(pages);
  const outline=headings(pages,e=>{const m=/heading\s*-?_?(\d)/i.exec(e.className);return m?+m[1]:/(^|_|-|\s)title(\s|$)/i.test(e.className)?1:0;});
  return {css:[...doc.querySelectorAll('style')].map(s=>cleanCSS(s.textContent)).join('\n'),wrapper:'jagoDoc-wrapper',pages:take(pages),outline,note:''};
 });
}

/* ---------- Flowing text shared by RTF and OpenDocument ---------- */
async function flow(blocks,{width=794,height=1123,margins=[96,96,96,96],levelOf}={}){
 return room(async(doc,main)=>{
  const style=doc.createElement('style');style.textContent=BASE_CSS+'section.page{display:flex;flex-direction:column}section.page h1{font-size:20pt;margin:14pt 0 6pt}section.page h2{font-size:16pt;margin:12pt 0 5pt}section.page h3,section.page h4,section.page h5,section.page h6{font-size:13pt;margin:10pt 0 4pt}section.page td{border:1px solid #999;padding:3pt 5pt;vertical-align:top}section.page img{max-width:100%}';doc.head.append(style);
  const section=doc.createElement('section'),article=doc.createElement('article');section.className='page';section.style.cssText=`width:${width}px;min-height:${height}px;padding:${margins.map(m=>m+'px').join(' ')}`;section.dataset.width=width;section.dataset.height=height;article.append(...blocks.map(b=>doc.importNode(b,true)));section.append(article);main.append(section);await settle(doc);
  const groups=[section];let current=section,body=article;for(const e of [...article.children])if(e.dataset.break&&body.firstChild&&e!==body.firstChild){const next=continued(current,body);for(let n=e;n;){const after=n.nextSibling;next.article.append(n);n=after;}current=next.section;body=next.article;groups.push(current);}
  const pages=paginate(groups);return {css:style.textContent,wrapper:'',pages:take(pages),outline:headings(pages,levelOf||(e=>/^H\d$/.test(e.tagName)?+e.tagName[1]:0)),note:''};
 });
}

/* ---------- RTF ---------- */
async function rtf(a){
 const bytes=await documentBytes(a);let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));if(!/^\s*\{\\rtf/.test(s))throw Error('This is not a readable RTF document.');
 const page=+(/\\ansicpg(\d+)/.exec(s)?.[1]||1252),decoder=(()=>{try{return new TextDecoder({932:'shift_jis',936:'gbk',949:'euc-kr',950:'big5'}[page]||'windows-'+page);}catch{return new TextDecoder('windows-1252');}})();
 const colours=['#000000'],fonts={},twip=v=>v/15,blocks=[],skip=new Set(['stylesheet','info','generator','listtable','listoverridetable','revtbl','rsidtbl','themedata','colorschememapping','latentstyles','datastore','xmlnstbl','header','footer','headerl','headerr','headerf','footerl','footerr','footerf','footnote','annotation','fldinst','object','bkmkstart','bkmkend','pntext','nonshppict','mmathPr','wgrffmtfilter','pgdsctbl','filetbl','userprops']);
 let st={b:0,i:0,u:0,strike:0,fs:24,cf:0,f:0,uc:1,dest:'',v:0},para={al:'left',li:0,fi:0,sb:0,sa:0,table:false,brk:false},stack=[],runs=[],hex=[],pic='',picType='',skipChars=0,cells=[],cellRuns=[],fontName='',colour=[0,0,0],size={w:12240,h:15840,l:1800,r:1800,t:1440,b:1440};
 const flush=()=>{if(hex.length){const text=decoder.decode(new Uint8Array(hex));hex=[];put(text,true);}};
 const put=(text,raw)=>{if(!raw)flush();if(st.dest==='fonttbl'){fontName+=text;const end=fontName.indexOf(';');if(end>=0){fonts[st.f]=fontName.slice(0,end).trim();fontName='';}return;}if(st.dest==='pict'){pic+=text.replace(/\s/g,'');return;}if(st.dest||st.v)return;const e=make('span',`font-size:${st.fs/2}pt;${st.b?'font-weight:bold;':''}${st.i?'font-style:italic;':''}${st.u||st.strike?`text-decoration:${st.u?'underline ':''}${st.strike?'line-through':''};`:''}${colours[st.cf]?'color:'+colours[st.cf]+';':''}`,text);if(fonts[st.f])e.style.fontFamily=JSON.stringify(fonts[st.f])+',sans-serif';runs.push(e);};
 const endPara=()=>{flush();const p=make('p',`text-align:${para.al};padding-left:${twip(para.li)}px;text-indent:${twip(para.fi)}px;margin-top:${twip(para.sb)}px;margin-bottom:${twip(para.sa)}px`);p.append(...runs);if(para.brk){p.dataset.break=1;para.brk=false;}runs=[];if(para.table)cellRuns.push(p);else blocks.push(p);};
 for(let i=0;i<s.length;i++){
  const c=s[i];if(c==='{'){flush();stack.push({...st});continue;}if(c==='}'){flush();if(st.dest==='pict'&&pic&&picType&&(stack.at(-1)?.dest||'')!=='pict'){const data=new Uint8Array(pic.length>>1);for(let k=0;k<data.length;k++)data[k]=parseInt(pic.substr(k*2,2),16);const im=make('img');im.src=dataURL(data,picType);runs.push(im);}if(st.dest==='pict'){pic='';picType='';}st=stack.pop()||st;continue;}
  if(c==='\r'||c==='\n')continue;
  if(c!=='\\'){if(skipChars){skipChars--;continue;}if(st.dest==='colortbl'){if(c===';'){colours[colours.length-(colours.started?0:1)]='#'+colour.map(v=>v.toString(16).padStart(2,'0')).join('');colours.started=true;colour=[0,0,0];}continue;}let j=i;while(j<s.length&&!'\\{}\r\n'.includes(s[j])&&!(st.dest==='colortbl'))j++;put(s.slice(i,j));i=j-1;continue;}
  const next=s[i+1];if(next==="'"){if(skipChars)skipChars--;else if(!st.dest||st.dest==='fonttbl')hex.push(parseInt(s.substr(i+2,2),16)||32);i+=3;continue;}
  if(!/[a-z]/i.test(next)){i++;if(next==='*'){st.star=true;continue;}if(next==='~')put('\u00a0');else if(next==='_')put('\u2011');else if('\\{}'.includes(next))put(next);continue;}
  const m=/^([a-z]+)(-?\d+)? ?/i.exec(s.slice(i+1,i+60)),w=m[1],n=m[2]===undefined?null:+m[2];i+=m[0].length;if(w!=='u')flush();
  if(st.star){st.star=false;if(!['shppict'].includes(w)){st.dest='skip';continue;}}
  if(w==='bin'){i+=n||0;continue;}if(skip.has(w)){st.dest='skip';continue;}if(w==='fonttbl'||w==='colortbl'||w==='pict'){st.dest=w;continue;}
  if(st.dest==='pict'){if(w==='pngblip')picType='image/png';if(w==='jpegblip')picType='image/jpeg';continue;}if(st.dest==='colortbl'){const k=['red','green','blue'].indexOf(w);if(k>=0)colour[k]=Math.min(255,n||0);continue;}
  if(w==='u'){flush();put(String.fromCharCode(n<0?n+65536:n));skipChars=st.uc;continue;}
  if(st.dest==='skip')continue;
  if(w==='f')st.f=n;else if(st.dest==='fonttbl')continue;
  else if(w==='par')endPara();else if(w==='line')put('\n');else if(w==='tab')put('\t');else if(w==='page'){if(runs.length)endPara();para.brk=true;}
  else if(w==='sect'){endPara();para.brk=true;}else if(w==='pard')para={al:'left',li:0,fi:0,sb:0,sa:0,table:false,brk:para.brk};else if(w==='plain')Object.assign(st,{b:0,i:0,u:0,strike:0,fs:24,cf:0,v:0});
  else if(w==='b'||w==='i'||w==='strike'||w==='v')st[w]=n===0?0:1;else if(w==='ul')st.u=n===0?0:1;else if(w==='ulnone')st.u=0;else if(w==='fs')st.fs=n||24;else if(w==='cf')st.cf=n||0;else if(w==='uc')st.uc=n??1;
  else if(['ql','qr','qc','qj'].includes(w))para.al={ql:'left',qr:'right',qc:'center',qj:'justify'}[w];else if(['li','fi','sb','sa'].includes(w))para[w]=n||0;else if(w==='intbl')para.table=true;
  else if(w==='cell'){if(runs.length||!cellRuns.length)endParaCell();cells.push(cellRuns);cellRuns=[];}else if(w==='row'){row();}
  else if(w==='paperw')size.w=n;else if(w==='paperh')size.h=n;else if(/^marg[lrtb]$/.test(w))size[w[4]]=n;
  else{const chars={emdash:'—',endash:'–',bullet:'•',lquote:'‘',rquote:'’',ldblquote:'“',rdblquote:'”',emspace:'\u2003',enspace:'\u2002'};if(chars[w])put(chars[w]);}
 }
 function endParaCell(){const was=para.table;para.table=true;endPara();para.table=was;}
 function row(){let table=blocks.at(-1);if(table?.tagName!=='TABLE'){table=make('table','width:100%;margin:4pt 0');blocks.push(table);}const tr=make('tr');for(const c of cells){const td=make('td');td.append(...c);tr.append(td);}cells=[];table.append(tr);}
 if(runs.length||hex.length)endPara();return flow(blocks,{width:Math.round(twip(size.w)),height:Math.round(twip(size.h)),margins:[size.t,size.r,size.b,size.l].map(v=>Math.round(twip(v)))});
}

/* ---------- OpenDocument text and sheets ---------- */
const px=v=>{const m=/^(-?[\d.]+)(cm|mm|in|pt|px|pc)?$/.exec(v||'');return m?+m[1]*({cm:37.795,mm:3.7795,in:96,pt:1.3333,pc:16,px:1}[m[2]||'px']):0;};
async function openText(a){
 const zip=await archive(a),content=await zip.xml('content.xml'),styles=await zip.xml('styles.xml'),map={},images={};if(!content)throw Error('This OpenDocument file has no content.');
 for(const d of [styles,content])for(const s of deep(d,'style'))map[at(s,'name')]=s;for(const n of zip.names)if(n.startsWith('Pictures/'))images[n]=await zip.image(n);
 const look=(name,part,tries=0)=>{const s=map[name];if(!s||tries>8)return {};const own=Object.fromEntries([...(kid(s,part)?.attributes||[])].map(x=>[x.localName,x.value]));return {...look(at(s,'parent-style-name'),part,tries+1),...own};};
 const textCSS=t=>[t['font-size']&&!/%/.test(t['font-size'])&&'font-size:'+t['font-size'],t['font-weight']&&'font-weight:'+t['font-weight'],t['font-style']&&'font-style:'+t['font-style'],t.color&&'color:'+t.color,t['background-color']&&'background-color:'+t['background-color'],t['font-name']&&`font-family:"${t['font-name'].replace(/["\\]/g,'')}",sans-serif`,t['text-underline-style']&&t['text-underline-style']!=='none'&&'text-decoration:underline'].filter(Boolean).join(';');
 const inline=(n,out)=>{for(const c of n.childNodes){if(c.nodeType===3)out.append(c.data.replace(/\s+/g,' '));else if(c.nodeType===1){const k=c.localName;if(k==='s')out.append(' '.repeat(Math.min(200,+at(c,'c')||1)));else if(k==='tab')out.append('\t');else if(k==='line-break')out.append('\n');else if(k==='span'){const e=make('span',textCSS(look(at(c,'style-name'),'text-properties')));inline(c,e);out.append(e);}else if(k==='frame'){const im=kid(c,'image'),src=images[at(im,'href')];if(src){const e=make('img',`width:${px(at(c,'width'))}px;height:${px(at(c,'height'))}px;vertical-align:bottom`);e.src=src;out.append(e);}else if(kid(c,'text-box'))for(const b of blocksOf(kid(c,'text-box')))out.append(...b.childNodes);}else if(k==='page-number')out.append('\uE001');else if(k==='page-count')out.append('\uE002');else if(!['note','annotation','tracked-changes','bookmark-start'].includes(k))inline(c,out);}}};
 const paragraph=(n,tag)=>{const name=at(n,'style-name'),pp=look(name,'paragraph-properties'),e=make(tag,textCSS(look(name,'text-properties'))+`;text-align:${({end:'right',start:'left'})[pp['text-align']]||pp['text-align']||'left'};margin:${px(pp['margin-top'])}px 0 ${px(pp['margin-bottom'])}px ${px(pp['margin-left'])}px;text-indent:${px(pp['text-indent'])}px`);if(pp['break-before']==='page')e.dataset.break=1;inline(n,e);return e;};
 function blocksOf(root){const out=[];for(const n of root.children){const k=n.localName;if(k==='p')out.push(paragraph(n,'p'));else if(k==='h')out.push(paragraph(n,'h'+Math.min(6,+at(n,'outline-level')||1)));else if(k==='list'){const e=make('ul','margin:0;padding-left:28px');for(const item of kids(n)){const li=make('li');li.append(...blocksOf(item));e.append(li);}out.push(e);}else if(k==='table'){const e=make('table','width:100%;margin:4pt 0');for(const r of deep(n,'table-row')){const tr=make('tr');for(const c of kids(r,'table-cell')){const td=make('td');td.colSpan=+at(c,'number-columns-spanned')||1;td.append(...blocksOf(c));tr.append(td);}e.append(tr);}out.push(e);}else if(['section','index-body','table-of-content'].includes(k))out.push(...blocksOf(n));}return out;}
 const layout=deep(styles,'page-layout-properties')[0],w=px(at(layout,'page-width'))||794,h=px(at(layout,'page-height'))||1123,m=s=>px(at(layout,'margin-'+s))||px(at(layout,'margin'))||76;
 return flow(blocksOf(deep(content,'text').find(n=>n.parentNode.localName==='body')||content.documentElement),{width:Math.round(w),height:Math.round(h),margins:['top','right','bottom','left'].map(m).map(Math.round)});
}
async function openSheet(a){
 const content=await(await archive(a)).xml('content.xml'),sheets=[];
 for(const t of deep(content,'table').slice(0,30)){const rows=[];for(const r of deep(t,'table-row')){const cells=[];for(const c of kids(r)){const times=Math.min(100,+at(c,'number-columns-repeated')||1),text=kids(c,'p').map(p=>p.textContent).join('\n');for(let i=0;i<times;i++)cells.push({text,right:['float','currency','percentage'].includes(at(c,'value-type'))});}const times=+at(r,'number-rows-repeated')||1,filled=cells.some(c=>c.text);for(let i=0;i<Math.min(filled?200:1,times)&&rows.length<3000;i++)rows.push({cells});}sheets.push({name:at(t,'name'),rows,widths:[],merged:[]});}
 return grid(sheets);
}

/* ---------- Spreadsheets ---------- */
const INDEXED=['#000000','#FFFFFF','#FF0000','#00FF00','#0000FF','#FFFF00','#FF00FF','#00FFFF'];
function colour(theme,node,map={}){
 if(!node)return null;let base=null;const rgb=at(node,'rgb');if(rgb)base='#'+rgb.slice(-6);else if(at(node,'theme')!==null){const names=['lt1','dk1','lt2','dk2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink'];base=theme[names[+at(node,'theme')]];}else if(at(node,'indexed')!==null)base=INDEXED[+at(node,'indexed')%8]||null;
 const tint=+at(node,'tint')||0;return base&&tint?mix(base,tint>0?'#ffffff':'#000000',Math.abs(tint)):base;
}
const hexRGB=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mix=(a,b,t)=>{const x=hexRGB(a),y=hexRGB(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('');};
const themeColours=doc=>{const out={};for(const n of kids(deep(doc,'clrScheme')[0])){const c=n.children[0];out[n.localName]='#'+(at(c,'lastClr')||at(c,'val')||'000000').slice(-6);}return out;};
function showNumber(value,format){
 const n=Number(value);if(!Number.isFinite(n)||value==='')return value;const f=(format||'General').split(';')[n<0&&format?.includes(';')?1:0].replace(/\[[^\]]*\]/g,''),bare=f.replace(/"[^"]*"|\\./g,'');
 if(/[dyhs]/i.test(bare)||/m{2,}/i.test(bare)){const date=new Date(Math.round((n-25569)*86400)*1000),two=v=>String(v).padStart(2,'0'),day=/[dy]/i.test(bare)?`${two(date.getUTCDate())}/${two(date.getUTCMonth()+1)}/${date.getUTCFullYear()}`:'',time=/[hs]/i.test(bare)?`${two(date.getUTCHours())}:${two(date.getUTCMinutes())}`:'';return [day,time].filter(Boolean).join(' ');}
 if(f==='General'||f==='@')return String(+n.toPrecision(11));
 const places=/[.]([0#?]+)/.exec(bare)?.[1].length||0,percent=bare.includes('%'),text=(Math.abs(n)*(percent?100:1)).toLocaleString('en-GB',{minimumFractionDigits:places,maximumFractionDigits:places,useGrouping:/#,|0,/.test(bare)}),around=f.match(/^([^0#?]*).*?([^0#?.,]*)$/),plain=t=>(t||'').replace(/"([^"]*)"/g,'$1').replace(/\\(.)/g,'$1').replace(/_./g,' ').replace(/\*./g,'').trim();
 return (n<0&&!format.includes(';')?'-':'')+plain(around[1])+text+plain(around[2]);
}
async function sheet(a){
 const zip=await archive(a),book=await zip.xml('xl/workbook.xml'),rel=await relations(zip,'xl/workbook.xml'),shared=deep(await zip.xml('xl/sharedStrings.xml'),'si').map(si=>deep(si,'t').filter(t=>t.parentNode.localName!=='rPh').map(t=>t.textContent).join('')),styles=await zip.xml('xl/styles.xml'),theme=themeColours(await zip.xml(Object.values(rel).find(r=>r.type==='theme')?.path||'')),sheets=[];
 const formats={9:'0%',10:'0.00%',1:'0',2:'0.00',3:'#,##0',4:'#,##0.00',14:'d/m/yyyy',15:'d/m/yy',16:'d/m',17:'mm/yy',18:'h:mm',19:'h:mm',20:'h:mm',21:'h:mm',22:'d/m/yy h:mm',37:'#,##0',38:'#,##0',39:'#,##0.00',40:'#,##0.00',44:'#,##0.00'};for(const f of deep(styles,'numFmt'))formats[at(f,'numFmtId')]=at(f,'formatCode');
 const fonts=kids(kid(styles?.documentElement,'fonts')),fills=kids(kid(styles?.documentElement,'fills')),borders=kids(kid(styles?.documentElement,'borders')),xfs=kids(kid(styles?.documentElement,'cellXfs')).map(x=>{const f=fonts[+at(x,'fontId')],fill=kid(fills[+at(x,'fillId')],'patternFill'),al=kid(x,'alignment'),b=borders[+at(x,'borderId')],on=n=>{const v=kid(f,n);return v&&at(v,'val')!=='0';};let css=`${on('b')?'font-weight:bold;':''}${on('i')?'font-style:italic;':''}${on('u')?'text-decoration:underline;':''}font-size:${at(kid(f,'sz'),'val')||11}pt;`;const c=colour(theme,kid(f,'color')),bg=at(fill,'patternType')!=='none'&&colour(theme,kid(fill,'fgColor'));if(c)css+='color:'+c+';';if(bg)css+='background:'+bg+';';for(const s of ['left','right','top','bottom'])if(at(kid(b,s),'style'))css+=`border-${s}:${/medium|thick/.test(at(kid(b,s),'style'))?2:1}px solid ${colour(theme,kid(kid(b,s),'color'))||'#000'};`;if(at(al,'horizontal'))css+='text-align:'+({centerContinuous:'center'}[at(al,'horizontal')]||at(al,'horizontal'))+';';css+='vertical-align:'+({center:'middle',top:'top'}[at(al,'vertical')]||'bottom')+';';if(at(al,'wrapText')==='1')css+='white-space:pre-wrap;';return {css,format:formats[at(x,'numFmtId')],aligned:!!at(al,'horizontal')};});
 const column=ref=>[...ref.replace(/\d/g,'')].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;let formulas=false;
 for(const s of deep(book,'sheet').slice(0,40)){
  if(at(s,'state')&&at(s,'state')!=='visible')continue;const path=rel[s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||at(s,'id')]?.path,doc=path&&await zip.xml(path);if(!doc)continue;
  const widths=[],rows=[],merged=deep(doc,'mergeCell').map(m=>{const [x,y]=at(m,'ref').split(':');return {c:column(x),r:+x.replace(/\D/g,'')-1,c2:column(y||x),r2:+(y||x).replace(/\D/g,'')-1};});
  for(const c of deep(doc,'col'))for(let i=+at(c,'min')-1;i<Math.min(200,+at(c,'max'));i++)widths[i]=at(c,'hidden')==='1'?0:Math.round(+at(c,'width')*7+5);
  for(const r of deep(doc,'row')){const index=+at(r,'r')-1||rows.length;if(index>=3000)break;while(rows.length<index)rows.push({cells:[]});const cells=[];for(const c of kids(r,'c')){const col=at(c,'r')?column(at(c,'r')):cells.length;if(col>=200)continue;const type=at(c,'t'),v=kid(c,'v')?.textContent??'',xf=xfs[+at(c,'s')||0];let text=type==='s'?shared[+v]??'':type==='inlineStr'?deep(c,'t').map(t=>t.textContent).join(''):type==='b'?(v==='1'?'TRUE':'FALSE'):type==='str'||type==='e'?v:showNumber(v,xf?.format),css=xf?.css||'';if(!v&&type!=='inlineStr'&&kid(c,'f')){text='='+kid(c,'f').textContent;css+='color:#777;font-style:italic;';formulas=true;}cells[col]={text,css,right:!type||type==='n'&&!xf?.aligned};}rows[index]={cells,height:at(r,'hidden')==='1'?-1:+at(r,'ht')*4/3||0};}
  sheets.push({name:at(s,'name'),rows,widths,merged});
 }
 const out=await grid(sheets);if(formulas)out.note='Some cells were never calculated by the program that saved them, so their formula is shown.';return out;
}
async function grid(sheets){
 const pages=[],outline=[];
 for(const s of sheets){
  while(s.rows.length&&!s.rows.at(-1)?.cells.some(c=>c&&(c.text||/background|border/.test(c.css||''))))s.rows.pop();
  const columns=Math.min(200,Math.max(1,...s.rows.map(r=>r.cells.length)));
  for(let c=0;c<columns;c++)if(s.widths[c]===undefined)s.widths[c]=Math.min(260,Math.max(64,...s.rows.slice(0,300).map(r=>(r.cells[c]?.text||'').split('\n')[0].length*7+14)));
  const natural=s.widths.slice(0,columns).reduce((a,b)=>a+b,0),width=Math.min(4000,Math.max(natural+80,natural>714?1123:794)),height=width>794?Math.round(width*.707):1123;
  outline.push({title:s.name||'Sheet',page:pages.length,level:1});let table,used,page;
  const begin=()=>{page=make('section',`width:${width}px;height:${height}px;padding:36px 40px`);page.className='page';page.dataset.width=width;page.dataset.height=height;page.append(make('p','font:600 13px Arial,sans-serif;color:#555;margin:0 0 10px',s.name||'Sheet'));table=make('table','table-layout:fixed;width:'+natural+'px');const cols=make('colgroup');for(let c=0;c<columns;c++)cols.append(make('col','width:'+s.widths[c]+'px'));table.append(cols);page.append(table);used=70;pages.push(page);};begin();
  const covered=new Set();for(const [i,r]of s.rows.entries()){
   if(r.height<0)continue;const h=r.height||Math.max(20,...r.cells.map(c=>c?(c.text.split('\n').length)*18+2:0));if(used+h>height-36&&used>70)begin();used+=h;
   const tr=make('tr','height:'+h+'px');for(let c=0;c<columns;c++){if(covered.has(i+':'+c))continue;const cell=r.cells[c],td=make('td',`border:1px solid #e3e3e3;padding:1px 4px;overflow:hidden;white-space:pre;font-size:11pt;line-height:1.2;${cell?.right?'text-align:right;':''}${cell?.css||''}`,cell?.text||''),m=s.merged.find(m=>m.r===i&&m.c===c);if(m){td.colSpan=Math.min(columns,m.c2+1)-m.c;td.rowSpan=m.r2-m.r+1;for(let y=m.r;y<=m.r2;y++)for(let x=m.c;x<=m.c2;x++)covered.add(y+':'+x);}
    // Text runs on into empty neighbours, as it does in a spreadsheet.
    else if(cell?.text&&!cell.right&&!/pre-wrap/.test(cell.css||'')&&!r.cells[c+1]?.text)td.style.overflow='visible';tr.append(td);}table.append(tr);
  }
 }
 if(!pages.length)throw Error('This spreadsheet has no visible sheets.');return {css:BASE_CSS,wrapper:'',pages:pages.map(clean),outline,note:''};
}

/* ---------- Slides ---------- */
const SHAPES={triangle:'50% 0,100% 100%,0 100%',rtTriangle:'0 0,100% 100%,0 100%',diamond:'50% 0,100% 50%,50% 100%,0 50%',parallelogram:'25% 0,100% 0,75% 100%,0 100%',trapezoid:'25% 0,75% 0,100% 100%,0 100%',hexagon:'25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%',pentagon:'50% 0,100% 38%,82% 100%,18% 100%,0 38%',homePlate:'0 0,75% 0,100% 50%,75% 100%,0 100%',chevron:'0 0,75% 0,100% 50%,75% 100%,0 100%,25% 50%',rightArrow:'0 25%,60% 25%,60% 0,100% 50%,60% 100%,60% 75%,0 75%',leftArrow:'100% 25%,40% 25%,40% 0,0 50%,40% 100%,40% 75%,100% 75%',upArrow:'25% 100%,25% 40%,0 40%,50% 0,100% 40%,75% 40%,75% 100%',downArrow:'25% 0,25% 60%,0 60%,50% 100%,100% 60%,75% 60%,75% 0',star5:'50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%',plus:'35% 0,65% 0,65% 35%,100% 35%,100% 65%,65% 65%,65% 100%,35% 100%,35% 65%,0 65%,0 35%,35% 35%'};
async function slides(a){
 const zip=await archive(a),deck=await zip.xml('ppt/presentation.xml');if(!deck)throw Error('This presentation has no slides.');
 const size=deep(deck,'sldSz')[0],W=+at(size,'cx')/PT||720,H=+at(size,'cy')/PT||540,rel=await relations(zip,'ppt/presentation.xml'),parts={},pages=[],outline=[];let missed=0;
 const part=async path=>parts[path]??={path,doc:await zip.xml(path),rel:await relations(zip,path)};
 const follow=async(p,type)=>{const r=Object.values(p.rel).find(r=>r.type===type);return r?part(r.path):null;};
 for(const id of deep(deck,'sldId').slice(0,400)){
  const slide=await part(rel[id.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')]?.path);if(!slide.doc||at(slide.doc.documentElement,'show')==='0')continue;
  const layout=await follow(slide,'slideLayout'),master=layout&&await follow(layout,'slideMaster'),theme=master&&await follow(master,'theme'),scheme=themeColours(theme?.doc),clr=deep(master?.doc,'clrMap')[0],fontOf=t=>{const f=at(t,'typeface');return f==='+mj-lt'?at(deep(deep(theme?.doc,'majorFont')[0],'latin')[0],'typeface'):f==='+mn-lt'?at(deep(deep(theme?.doc,'minorFont')[0],'latin')[0],'typeface'):f;};
  const paint=(node,own)=>{const c=node&&[...node.children].find(x=>/Clr$/.test(x.localName));if(!c)return null;let hex=c.localName==='srgbClr'?'#'+at(c,'val'):c.localName==='schemeClr'?at(c,'val')==='phClr'?own:scheme[at(clr,at(c,'val'))||at(c,'val')]:c.localName==='sysClr'?'#'+(at(c,'lastClr')||'000000'):c.localName==='prstClr'?({white:'#ffffff',black:'#000000',red:'#ff0000',blue:'#0000ff',green:'#008000',yellow:'#ffff00'})[at(c,'val')]:null;if(!hex)return null;let alpha=1;const mods=Object.fromEntries(kids(c).map(m=>[m.localName,+at(m,'val')/100000]));if(mods.tint!==undefined)hex=mix(hex,'#ffffff',1-mods.tint);if(mods.shade!==undefined)hex=mix(hex,'#000000',1-mods.shade);if(mods.lumMod!==undefined||mods.lumOff!==undefined)hex=light(hex,mods.lumMod??1,mods.lumOff||0);if(mods.alpha!==undefined)alpha=mods.alpha;const [r,g,b]=hexRGB(hex);return `rgba(${r},${g},${b},${alpha})`;};
  const picture=async(p,blip)=>zip.image(p.rel[blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','embed')]?.path||'');
  const fillOf=async(p,pr)=>{if(!pr)return undefined;for(const c of pr.children){if(c.localName==='noFill')return null;if(c.localName==='solidFill')return paint(c);if(c.localName==='gradFill'){const stops=deep(c,'gs').map(g=>`${paint(g)||'transparent'} ${+at(g,'pos')/1000}%`),lin=kid(c,'lin');return lin||!kid(c,'path')?`linear-gradient(${(+at(lin,'ang')||0)/60000+90}deg,${stops.join(',')})`:`radial-gradient(${stops.join(',')})`;}if(c.localName==='blipFill'){const src=await picture(p,kid(c,'blip'));return src?`url("${src}") center/100% 100% no-repeat`:null;}}return undefined;};
  const styleFill=(sp,name)=>{const ref=kid(sp,'style',name);return ref&&+at(ref,'idx')>0?paint(ref):undefined;};
  const ph=sp=>kid(sp,'nvSpPr','nvPr','ph')||kid(sp,'nvPicPr','nvPr','ph'),find=(p,h)=>{if(!p||!h)return null;const list=deep(p.doc,'sp').filter(s=>ph(s)),type=at(h,'type')||'body',idx=at(h,'idx'),same=t=>({ctrTitle:'title',subTitle:'body',obj:'body'}[t]||t);return list.find(s=>idx&&at(ph(s),'idx')===idx)||list.find(s=>same(at(ph(s),'type')||'body')===same(type));};
  const page=make('section',`width:${W}pt;height:${H}pt`);page.className='page';page.dataset.width=Math.round(W*4/3);page.dataset.height=Math.round(H*4/3);
  for(const p of [slide,layout,master]){const bg=deep(p?.doc,'bg')[0];if(!bg)continue;const f=await fillOf(p,kid(bg,'bgPr'))??paint(kid(bg,'bgRef'));if(f)page.style.background=f;break;}
  const text=(p,sp,chain,box)=>{
   const body=kid(sp,'txBody');if(!body)return;const h=ph(sp)||null,type=at(h,'type')||(h?'body':'other'),bodies=[body,...chain.map(c=>kid(c,'txBody'))].filter(Boolean),bp=n=>{for(const b of bodies){const v=at(kid(b,'bodyPr'),n);if(v!==null)return v;}return null;},ins=(n,d)=>(bp(n)!==null?+bp(n)/PT:d)+'pt',styles=kid(master?.doc?.documentElement,'txStyles',/title/i.test(type)?'titleStyle':h?'bodyStyle':'otherStyle'),fit=kid(body,'bodyPr','normAutofit'),scale=(+at(fit,'fontScale')||100000)/100000;
   const wrap=make('div',`position:absolute;inset:0;padding:${ins('tIns',3.6)} ${ins('rIns',7.2)} ${ins('bIns',3.6)} ${ins('lIns',7.2)};display:flex;flex-direction:column;justify-content:${{ctr:'center',b:'flex-end'}[bp('anchor')]||'flex-start'}`),holder=make('div',bp('wrap')==='none'?'white-space:nowrap':''),count={};
   if(bp('vert')==='vert270')wrap.style.writingMode='sideways-lr';else if(/vert/.test(bp('vert')||''))wrap.style.writingMode='vertical-rl';
   for(const para of kids(body,'p')){
    const pp=kid(para,'pPr'),lvl=+at(pp,'lvl')||0,levels=[pp,...bodies.map(b=>kid(b,'lstStyle','lvl'+(lvl+1)+'pPr')),kid(styles,'lvl'+(lvl+1)+'pPr'),deep(deck,'defaultTextStyle')[0]&&kid(deep(deck,'defaultTextStyle')[0],'lvl'+(lvl+1)+'pPr')].filter(Boolean),get=n=>{for(const l of levels){const v=at(l,n);if(v!==null)return v;}return null;},part=n=>{for(const l of levels){const v=kid(l,n);if(v)return v;}return null;},bullet=levels.map(l=>kids(l).find(c=>/^bu(None|Char|AutoNum)$/.test(c.localName))).find(Boolean);
    const runCSS=r=>{const own=kid(r,'rPr')||kid(para,'endParaRPr'),list=[own,...levels.map(l=>kid(l,'defRPr'))].filter(Boolean),v=n=>{for(const l of list){const x=at(l,n);if(x!==null)return x;}return null;},c=list.map(l=>kid(l,'solidFill')).find(Boolean),font=list.map(l=>kid(l,'latin')).find(Boolean),fam=font&&fontOf(font),ref=kid(sp,'style','fontRef'),near=[own,kid(pp,'defRPr'),...bodies.map(b=>kid(b,'lstStyle','lvl'+(lvl+1)+'pPr','defRPr'))].map(l=>kid(l,'solidFill')).find(Boolean);return `font-size:${((+v('sz')||1800)/100*scale).toFixed(2)}pt;${v('b')==='1'?'font-weight:bold;':''}${v('i')==='1'?'font-style:italic;':''}${v('u')&&v('u')!=='none'?'text-decoration:underline;':''}${v('cap')==='all'?'text-transform:uppercase;':''}color:${paint(near)||paint(ref)||paint(c)||scheme[at(clr,'tx1')]||'#000'};font-family:${JSON.stringify(fam||at(deep(deep(theme?.doc,'minorFont')[0],'latin')[0],'typeface')||'Calibri').replace(/"/g,"'")},Carlito,Arial,sans-serif`;};
    const space=n=>{const s=part(n);return s?+at(kid(s,'spcPts'),'val')/100||0:0;},gap=part('spcBef'),pct=+at(kid(gap,'spcPct'),'val')/100000||0,line=+at(kid(part('lnSpc'),'spcPct'),'val')/100000||1,e=make('p',`text-align:${{ctr:'center',r:'right',just:'justify'}[get('algn')]||'left'};padding-left:${(+get('marL')||0)/PT}pt;line-height:${(line*1.2).toFixed(2)};margin-top:${holder.firstChild?`calc(${space('spcBef')}pt + ${pct}em)`:0};margin-bottom:${space('spcAft')}pt`),runs=kids(para).filter(r=>['r','br','fld'].includes(r.localName));
    e.style.cssText+=';'+runCSS(runs[0]||para);const has=runs.some(r=>r.localName==='br'||kid(r,'t')?.textContent);
    if(has&&bullet&&bullet.localName!=='buNone'){count[lvl]=(count[lvl]||0)+1;const char=at(bullet,'char'),mark=make('span',`display:inline-block;width:${Math.max(8,-(+get('indent')||0)/PT)}pt;margin-left:${Math.min(0,(+get('indent')||0)/PT)}pt`,bullet.localName==='buAutoNum'?count[lvl]+'.':/[\uF000-\uF0FF]/.test(char)?'▪':char);e.append(mark);}else if(+get('indent')&&bullet?.localName==='buNone')e.style.textIndent=(+get('indent')/PT)+'pt';
    for(const r of runs)e.append(r.localName==='br'?make('br'):make('span',runCSS(r),r.localName==='fld'&&/slidenum/.test(at(r,'type'))?String(pages.length+1):kid(r,'t')?.textContent||''));holder.append(e);
   }
   wrap.append(holder);box.append(wrap);
  };
  const place=(x,css='')=>{const off=kid(x,'off'),ext=kid(x,'ext'),turn=(+at(x,'rot')||0)/60000,fx=at(x,'flipH')==='1'?-1:1,fy=at(x,'flipV')==='1'?-1:1;return `position:absolute;left:${+at(off,'x')/PT}pt;top:${+at(off,'y')/PT}pt;width:${+at(ext,'cx')/PT}pt;height:${+at(ext,'cy')/PT}pt;${turn||fx<0||fy<0?`transform:rotate(${turn}deg) scale(${fx},${fy});`:''}${css}`;};
  const lineOf=(sp,pr)=>{const ln=kid(pr,'ln'),c=ln&&kid(ln,'noFill')?null:paint(kid(ln,'solidFill'))||(kid(ln,'noFill')?null:styleFill(sp,'lnRef')||null);return c?{c,w:Math.max(.5,(+at(ln,'w')||9525)/PT),dash:!!kid(ln,'prstDash')&&at(kid(ln,'prstDash'),'val')!=='solid'}:null;};
  const outlineSVG=(geom,fill,line,w,h)=>{const path=kid(geom,'pathLst','path'),pw=+at(path,'w')||w*PT,phh=+at(path,'h')||h*PT,pts=n=>deep(n,'pt').map(q=>+at(q,'x')+' '+at(q,'y')).join(' ');let d='';for(const s of kids(path))d+={moveTo:'M'+pts(s),lnTo:'L'+pts(s),cubicBezTo:'C'+pts(s),quadBezTo:'Q'+pts(s),close:'Z'}[s.localName]||'';const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox',`0 0 ${pw} ${phh}`);svg.setAttribute('preserveAspectRatio','none');svg.style.cssText='position:absolute;inset:0;width:100%;height:100%;overflow:visible';p.setAttribute('d',d);p.setAttribute('fill',fill&&!/gradient|url/.test(fill)?fill:fill?'#999':'none');if(line){p.setAttribute('stroke',line.c);p.setAttribute('stroke-width',line.w);p.setAttribute('vector-effect','non-scaling-stroke');}svg.append(p);return svg;};
  const draw=async(p,tree,host,inherited)=>{for(let sp of tree.children){
   if(sp.localName==='AlternateContent')sp=kid(sp,'Fallback')?.children[0]||kid(sp,'Choice')?.children[0];if(!sp)continue;const k=sp.localName;
   if(at(kid(sp,'nvSpPr','cNvPr')||kid(sp,'nvPicPr','cNvPr'),'hidden')==='1')continue;
   if(k==='grpSp'){const x=kid(sp,'grpSpPr','xfrm');if(!x){await draw(p,sp,host);continue;}const box=make('div',place(x)),off=kid(x,'chOff'),ext=kid(x,'chExt'),e=kid(x,'ext'),inner=make('div',`position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(${(+at(e,'cx')/(+at(ext,'cx')||1))||1},${(+at(e,'cy')/(+at(ext,'cy')||1))||1}) translate(${-at(off,'x')/PT}pt,${-at(off,'y')/PT}pt)`);box.append(inner);await draw(p,sp,inner);host.append(box);continue;}
   if(k==='graphicFrame'){const x=kid(sp,'xfrm'),tbl=deep(sp,'tbl')[0];if(!x)continue;const box=make('div',place(x));if(tbl){const t=make('table','table-layout:fixed;width:100%;height:100%'),cols=make('colgroup');for(const g of deep(tbl,'gridCol'))cols.append(make('col','width:'+(+at(g,'w')/PT)+'pt'));t.append(cols);const first=at(kid(tbl,'tblPr'),'firstRow')==='1';for(const [ri,r]of kids(tbl,'tr').entries()){const tr=make('tr','height:'+(+at(r,'h')/PT)+'pt');for(const c of kids(r,'tc')){if(at(c,'hMerge')==='1'||at(c,'vMerge')==='1')continue;const f=await fillOf(p,kid(c,'tcPr')),head=first&&ri===0,td=make('td',`position:relative;border:1px solid #fff;padding:0;vertical-align:top;background:${f===undefined?head?scheme.accent1||'#4472c4':scheme.accent1?mix(scheme.accent1,'#ffffff',ri%2?.8:.9):'#eee':f||'transparent'}`);td.colSpan=+at(c,'gridSpan')||1;td.rowSpan=+at(c,'rowSpan')||1;const holder=make('div','position:relative;padding:3.6pt 7.2pt');for(const para of deep(c,'p')){const line=make('p',`text-align:${{ctr:'center',r:'right'}[at(kid(para,'pPr'),'algn')]||'left'}`);for(const r of kids(para,'r')){const rp=kid(r,'rPr');line.append(make('span',`font-size:${(+at(rp,'sz')||1800)/100}pt;${at(rp,'b')==='1'||head?'font-weight:bold;':''}color:${paint(kid(rp,'solidFill'))||(head?'#fff':scheme.dk1||'#000')}`,kid(r,'t')?.textContent||''));}holder.append(line);}td.append(holder);tr.append(td);}t.append(tr);}box.append(t);}else{missed++;box.style.cssText+='border:1.5pt dashed #999;display:flex;align-items:center;justify-content:center;color:#666;font:12pt Arial,sans-serif';box.append(at(kid(sp,'nvGraphicFramePr','cNvPr'),'descr')||'Chart or diagram');}host.append(box);continue;}
   if(!['sp','pic','cxnSp'].includes(k))continue;const h=ph(sp);if(inherited&&h)continue;const near=find(layout,h),far=find(master,near?ph(near):h),chain=p===slide?[near,far].filter(Boolean):[],pr=kid(sp,'spPr'),x=[sp,...chain].map(s=>kid(s,'spPr','xfrm')).find(Boolean);if(!x)continue;
   const box=make('div',place(x)),geom=[sp,...chain].map(s=>kid(s,'spPr','prstGeom')).find(Boolean),shape=at(geom,'prst'),line=lineOf(sp,pr),ext=kid(x,'ext'),w=+at(ext,'cx')/PT,hh=+at(ext,'cy')/PT;
   if(k==='pic'){const blip=kid(sp,'blipFill'),src=await picture(p,kid(blip,'blip')),crop=kid(blip,'srcRect'),cut=n=>(+at(crop,n)||0)/100000;if(!src){missed++;continue;}const l=cut('l'),r=cut('r'),t=cut('t'),b=cut('b'),im=make('img',`position:absolute;width:${100/(1-l-r)}%;height:${100/(1-t-b)}%;left:${-l/(1-l-r)*100}%;top:${-t/(1-t-b)*100}%;max-width:none`);im.src=src;box.style.overflow='hidden';if(shape==='ellipse')box.style.borderRadius='50%';if(shape==='roundRect')box.style.borderRadius=Math.min(w,hh)*.16667+'pt';if(line)box.style.outline=`${line.w}pt solid ${line.c}`;box.append(im);host.append(box);continue;}
   if(k==='cxnSp'||shape==='line'||/Connector/.test(shape||'')){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),l=document.createElementNS(svg.namespaceURI,'line');svg.style.cssText='position:absolute;inset:0;width:100%;height:100%;overflow:visible';for(const [n,v]of [['x1',0],['y1',0],['x2','100%'],['y2','100%'],['stroke',line?.c||'#000'],['stroke-width',(line?.w||.75)+'pt']])l.setAttribute(n,v);if(line?.dash)l.setAttribute('stroke-dasharray','6 4');svg.append(l);box.append(svg);host.append(box);continue;}
   let fill=await fillOf(p,pr);if(fill===undefined)for(const c of chain){fill=await fillOf(c===near?layout:master,kid(c,'spPr'));if(fill!==undefined)break;}if(fill===undefined)fill=styleFill(sp,'fillRef');
   const custom=kid(pr,'custGeom');if(custom)box.append(outlineSVG(custom,fill,line,w,hh));else if(fill||line){const face=make('div',`position:absolute;inset:0;${fill?'background:'+fill+';':''}${line?`border:${line.w}pt ${line.dash?'dashed':'solid'} ${line.c};`:''}`);if(shape==='ellipse')face.style.borderRadius='50%';else if(/^(round|flowChartAlternate)/.test(shape||''))face.style.borderRadius=Math.min(w,hh)*(+(/val (\d+)/.exec(at(deep(geom,'gd')[0],'fmla')||'')?.[1]||16667)/100000)+'pt';else if(SHAPES[shape])face.style.clipPath='polygon('+SHAPES[shape]+')';box.append(face);}
   text(p,sp,chain,box);host.append(box);
   if(p===slide&&/title/i.test(at(h,'type')||'')){const t=kid(sp,'txBody')?.textContent.replace(/\s+/g,' ').trim();if(t)outline.push({title:t.slice(0,120),page:pages.length,level:1});}
  }};
  if(master&&at(layout.doc.documentElement,'showMasterSp')!=='0'&&at(slide.doc.documentElement,'showMasterSp')!=='0')await draw(master,deep(master.doc,'spTree')[0],page,true);
  if(layout&&at(slide.doc.documentElement,'showMasterSp')!=='0')await draw(layout,deep(layout.doc,'spTree')[0],page,true);
  await draw(slide,deep(slide.doc,'spTree')[0],page);if(!outline.length||outline.at(-1).page!==pages.length)outline.push({title:'Slide '+(pages.length+1),page:pages.length,level:1});pages.push(clean(page));
 }
 if(!pages.length)throw Error('This presentation has no visible slides.');return {css:BASE_CSS,wrapper:'',pages,outline,note:missed?missed+(missed===1?' chart, diagram or picture is':' charts, diagrams or pictures are')+' shown as a placeholder.':''};
}
function light(hex,mod,off){let [r,g,b]=hexRGB(hex).map(v=>v/255);const max=Math.max(r,g,b),min=Math.min(r,g,b);let h=0,s=0,l=(max+min)/2;const d=max-min;if(d){s=l>.5?d/(2-max-min):d/(max+min);h=max===r?(g-b)/d+(g<b?6:0):max===g?(b-r)/d+2:(r-g)/d+4;h/=6;}l=Math.max(0,Math.min(1,l*mod+off));const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q,f=t=>{t=(t+1)%1;return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p;};return '#'+[h+1/3,h,h-1/3].map(t=>Math.round(f(t)*255).toString(16).padStart(2,'0')).join('');}

const KINDS=[[/\.docx$/i,word],[/\.rtf$/i,rtf],[/\.odt$/i,openText],[/\.xlsx$/i,sheet],[/\.ods$/i,openSheet],[/\.pptx$/i,slides]];
const canLayout=a=>KINDS.some(([r])=>r.test(a?.name||''));
async function layout(a){const kind=KINDS.find(([r])=>r.test(a.name));if(!kind)throw Error('This older format needs Microsoft Office or LibreOffice.');if(a.size>80000000)throw Error('Open documents under 80 MB.');return kind[1](a);}
// One self-contained web page, for printing or saving as a PDF.
function printable(book,title){
 const sizes=new Map(),name=p=>{const key=p.dataset.width+'x'+p.dataset.height;if(!sizes.has(key))sizes.set(key,'s'+sizes.size);return sizes.get(key);},body=book.pages.map(p=>{const c=p.cloneNode(true);c.style.page=name(p);return new XMLSerializer().serializeToString(c);}).join('');
 return '<!doctype html><html><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>'+book.css.replace(/<\/style/gi,'')+[...sizes].map(([k,n])=>{const [w,h]=k.split('x');return `@page ${n}{size:${w}px ${h}px;margin:0}`;}).join('')+'html,body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}.pages{display:block!important;padding:0!important;background:none!important}.pages>section{break-after:page;break-inside:avoid;margin:0!important;box-shadow:none!important}.pages>section:last-child{break-after:auto}</style></head><body><div class="pages '+book.wrapper+'">'+body+'</div></body></html>';
}
return {layout,canLayout,printable,clean,showNumber,headings};
})();

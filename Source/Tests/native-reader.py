# SPDX-License-Identifier: MIT
"""The Windows reader: Office, LibreOffice and Library's own layout, printing to PDF, and PDF to Word.
Usage: python native-reader.py <folder with awkward PDFs> <folder with Office samples> [soffice.exe]"""
import json, shutil, subprocess, sys, tempfile, time
from pathlib import Path
repo = Path(__file__).resolve().parents[2]
work = Path(tempfile.mkdtemp(prefix='jago-reader-'))
fixture = work / 'Fixture'; fixture.mkdir()
for folder in sys.argv[1:3]:
    for f in Path(folder).iterdir(): shutil.copy2(f, fixture)
if len(sys.argv) > 3: (work / 'document-engine.txt').write_text(sys.argv[3], encoding='utf-8')
(work / 'probe.js').write_text(r'''
(async()=>{const checks=[],notes={},sleep=ms=>new Promise(r=>setTimeout(r,ms)),ok=(v,why)=>{if(!v)throw Error(why);checks.push(why)};
const wait=async(fn,why,ms=30000)=>{const end=Date.now()+ms;while(Date.now()<end){if(fn())return;await sleep(100)}throw Error('Timed out: '+why)};
const pages=async bytes=>{const {renderer}=await pdfReady(),t=renderer.getDocument({data:bytes.slice()}),d=await t.promise,first=(await (await d.getPage(1)).getTextContent()).items.map(i=>i.str).join(' '),n=d.numPages;await t.destroy();return {n,first}};
const save=(b,n)=>LibraryFiles.save(b instanceof Blob?b:new Blob([b]),n);
try{
 chrome.webview.postMessage({type:'test-folder'});await wait(()=>state.assets.some(a=>a.name==='Handbook.docx')&&state.assets.some(a=>a.name==='Mixed pages.pdf'),'sources');const find=n=>state.assets.find(a=>a.name===n);
 managedPost({type:'document-status'});await sleep(3000);notes.office=documentOffice;notes.libre=documentLibre;
 for(const choice of ['jago',...(documentOffice?['office']:[]),...(documentLibre?['libreoffice']:[])]){
  documentPDFCache.clear();managedPost({type:'document-choice',choice});await wait(()=>documentChoice===choice,'choice '+choice);
  for(const name of ['Handbook.docx','Festival.pptx','Fees.xlsx','Letter.odt']){const t=Date.now(),bytes=await renderedDocument(find(name)),p=await pages(bytes);notes[choice+' '+name]={pages:p.n,ms:Date.now()-t,by:documentPDFBy.get(bytes)};ok(p.n>=2&&p.first.trim().length>5,choice+' turns '+name+' into a readable PDF');save(bytes,choice+'-'+name+'.pdf');await sleep(300)}
 }
 managedPost({type:'document-choice',choice:'automatic'});await wait(()=>documentChoice==='automatic','back to automatic');
 previewOfficeDocument(find('Handbook.docx'));await wait(()=>readerNow?.book,'Handbook opens');ok(readerNow.book.count>=5,'Word document opens as pages');$('dialog').close();await sleep(300);
 openPDFReader(find('Fax scan.pdf'));await wait(()=>document.querySelector('.pdfScrollPage canvas'),'Fax opens');await sleep(500);{const c=document.querySelector('.pdfScrollPage canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let dark=0;for(let i=0;i<d.length;i+=4)dark+=d[i]<80;ok(dark>1000,'fax scan is visible')}$('dialog').close();
 managedPost({type:'pdf-engine-status'});await sleep(2500);notes.word=pdfWordByOffice;const items=await pdfLoadItems([find('Mixed pages.pdf')]);
 let t=Date.now();save(await pdfToWordPlaced(items),'placed.docx');notes.placed=Date.now()-t;checks.push('PDF to Word, same look');
 if(pdfWordByOffice){t=Date.now();save(await pdfToWordByOffice(items),'word.docx');notes.byWord=Date.now()-t;checks.push('PDF to Word by Microsoft Word')}
 await sleep(800);window.testResult={ok:true,checks,notes}
}catch(e){window.testResult={ok:false,error:e.message,stack:e.stack,checks,notes}}})();
''', encoding='utf-8')
si = subprocess.STARTUPINFO(); si.dwFlags = subprocess.STARTF_USESHOWWINDOW; si.wShowWindow = 0
proc = subprocess.Popen([str(repo / 'Jago-Library.exe'), '--test', str(work)], startupinfo=si)
try: proc.wait(timeout=300)
except subprocess.TimeoutExpired: proc.kill(); print('Timed out')
print('Results:', work)
for name in ('result.txt', 'result.json'):
    if (work / name).exists(): print((work / name).read_text(encoding='utf-8-sig'))
raise SystemExit(0 if (work / 'result.txt').exists() and (work / 'result.txt').read_text(encoding='utf-8-sig').startswith('PASS') else 1)

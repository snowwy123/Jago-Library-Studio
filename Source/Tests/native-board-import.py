# SPDX-License-Identifier: MIT
"""Awkward files dropped on a board in the Windows app. Usage: python native-board-import.py <folder of files>"""
import json, os, shutil, subprocess, sys, tempfile, time
from pathlib import Path
repo = Path(__file__).resolve().parents[2]
work = Path(tempfile.mkdtemp(prefix='jago-board-import-')); fixture = work / 'Fixture'; fixture.mkdir()
for f in Path(sys.argv[1]).iterdir():
    if f.is_file(): shutil.copy2(f, fixture)
names = sorted(f.name for f in fixture.iterdir())
(work / 'probe.js').write_text('(async()=>{const names=' + json.dumps(names) + r''';try{
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),wait=async(fn,why,ms=20000)=>{const end=Date.now()+ms;while(Date.now()<end){if(fn())return;await sleep(80)}throw Error('Timed out: '+why)};
await wait(()=>window.JagoBoard,'board');setWorkspace('references');await sleep(300);const input=document.createElement('input');input.id='boardTestFileInput';input.type='file';input.multiple=true;input.hidden=true;document.body.append(input);
let ready=false;chrome.webview.addEventListener('message',e=>{if(e.data.type==='jago-test-files-ready')ready=true});chrome.webview.postMessage({type:'jago-test-file-input',names});await wait(()=>ready&&input.files.length===names.length,'files');
const t=performance.now();await referenceImportAndAdd(input.files);const ms=Math.round(performance.now()-t),board=referenceCurrent();
await wait(()=>[...document.querySelectorAll('.referenceItem img')].every(i=>['shown','failed','missing'].includes(i.closest('.referenceItem').dataset.state)),'pictures',30000).catch(()=>{});
const nodes=new Map([...$('referenceLayer').children].map(n=>[n.dataset.reference,n])),items=board.items.map(i=>{const n=nodes.get(i.id),im=n?.querySelector('img');return {name:asset(i.assetId)?.name||i.kind,w:+i.w.toFixed(1),h:+i.h.toFixed(1),state:n?.dataset.state,px:im?im.naturalWidth+'x'+im.naturalHeight:'',why:n?.title}});
const why=$('dialog').open?$('dialogBody').innerText:'';window.testResult={ok:items.every(i=>i.w>=20&&i.h>=20&&(!i.px||i.state==='shown')),ms,items,why};}catch(e){window.testResult={ok:false,error:e.stack}}})()''', encoding='utf-8')
env = dict(os.environ, JAGO_SUITE_ROOT=str(work / 'Suite'))
si = subprocess.STARTUPINFO(); si.dwFlags = subprocess.STARTF_USESHOWWINDOW; si.wShowWindow = 0
p = subprocess.Popen([str(repo / 'Jago-Library.exe'), '--test', str(work)], env=env, startupinfo=si)
try: p.wait(timeout=100)
finally:
    if p.poll() is None: p.terminate()
r = json.loads((work / 'result.json').read_text(encoding='utf-8-sig'))
for i in r.get('items', []): print(i)
print(r.get('ms'), r.get('why'), r.get('error'))
sys.exit(0 if r['ok'] else 1)

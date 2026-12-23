# SPDX-License-Identifier: GPL-3.0-or-later
"""Private UI supplement: synthetic-only HID and synthetic keymaps."""
from pathlib import Path
import subprocess
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
import os,json,tempfile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
seed=json.loads(subprocess.check_output([
    "node","--input-type=module","-e", "import {AIR75} from './packages/core/dist/index.js';console.log(JSON.stringify(AIR75.defaultKeymap))"
],cwd=root, text=True))
fake="""
(()=>{
if ('hid' in navigator) throw Error('Native WebHID must be disabled');
const log={sets:0,gets:0,choosers:0}; window.synthetic=log;
const memory=SEED, clone=()=>structuredClone(memory);log.memory=clone;
let mode,held;
const d={opened:false,vendorId:0x05ac,productId:0x024f,productName:'Air75',
collections:[{usagePage:0xff00,usage:1,featureReports:[5,6].map((id)=>({reportId:id,items:[{reportCount:id===5?5:1031,reportSize:8}]}))}],
async open(){this.opened=true;},async close(){this.opened=false;},
async sendFeatureReport(id,b){if(id===5){if(b[0]!==0x84||b.length!==5)throw Error('invalid GET');log.gets++;mode=b[1]===0xd8?'win':'mac';return;} if(id!==6||b.length!==1031||b[0]!==4)throw Error('invalid SET');log.sets++;const m=b[1]===0xd8?'win':'mac';const v=new DataView(b.buffer,b.byteOffset,b.byteLength);for(let i=0;i<256;i++)memory[m][i]=v.getUint32(7+i*4,true);},
async receiveFeatureReport(id){const v=new DataView(new ArrayBuffer(1032));v.setUint8(0,6);v.setUint8(2,mode==='mac'?2:1);memory[mode].forEach((w,i)=>v.setUint32(8+4*i,w,true));if(log.hold){log.hold=false;log.held=true;await new Promise(r=>{log.release=r});}return v;}}
Object.defineProperty(navigator,'hid',{value:{addEventListener(){},async requestDevice(){log.choosers++;return[d];},async getDevices(){throw Error('automatic device query')}}});
})();
""".replace('SEED', json.dumps(seed))
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
def serve(path):
 srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(path)));Thread(target=srv.serve_forever,daemon=True).start();return srv
def run():
 with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
  browser=pw.chromium.launch(executable_path=os.environ.get('AUDIT_CHROMIUM'),chromium_sandbox=True,args=['--disable-features=WebHID','--disable-blink-features=WebHID'])
  for ed in ['dist','dist-private']:
   srv=serve(root/'packages/web'/ed);url=f'http://127.0.0.1:{srv.server_port}/'
   ctx=browser.new_context(locale='ru',reduced_motion='reduce',viewport={'width':1000,'height':750},accept_downloads=True)
   ctx.add_init_script(fake)
   page=ctx.new_page();page.set_default_timeout(6000); errors=[];foreign=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else (foreign.append(r.request.url),r.abort())[1]);page.goto(url+'?private=1')
   events=lambda:page.evaluate('[synthetic.choosers,synthetic.gets,synthetic.sets]')
   assert events()==[0,0,0]; assert bool(page.locator('.private-banner').count())==(ed!='dist')
   page.locator('.landing-guide').click();assert events()==[0,0,0];page.keyboard.press('Escape')
   page.locator('.landing-connect').click();page.locator('#editor-mode-mac').click()
   if ed=='dist':
    assert page.locator('#editor-apply').is_disabled() and not page.locator('#editor-restore').count()
   else:
    page.locator('#app-language').select_option('en')
    # Opposite-mode draft must survive both forward and reverse.
    def edit(m,k,v):
     page.locator('#editor-mode-'+m).click();page.locator('#'+k).click();page.locator('#editor-capture').click();page.keyboard.press(v)
    edit('win','end','b');edit('mac','end','s')
    page.locator('#editor-apply').click();assert page.locator('#private-confirm').is_disabled();assert page.locator('#private-backup-file').is_disabled()
    with page.expect_download() as x: page.locator('#private-backup-download').click()
    path=Path(tmp)/'copy.json';x.value.save_as(path);field=page.locator('#private-backup-file');review=page.locator('#private-review');confirm=page.locator('#private-confirm')
    def select():field.set_input_files(path);review.click();page.wait_for_selector('#private-confirm:enabled')
    field.set_input_files({'name':'large.json','mimeType':'application/json','buffer':b' '*65537});review.click();assert '64' in page.locator('#private-message').inner_text() and confirm.is_disabled()
    select(); assert 'End [94]' in page.locator('#private-diff').inner_text()
    assert not page.locator('dialog[open] .ui-language,dialog[open] [data-theme-toggle]').count()
    assert confirm.inner_text()=='Apply to keyboard' and events()==[1,2,0]
    field.dispatch_event('cancel');assert confirm.is_disabled() and not page.locator('#private-diff li').count()
    select(); before=page.evaluate('synthetic.memory()')
    # Only synthetic GET reads after user confirmation; pressing Escape during a held
    # preflight must produce not-attempted, never a stale transmission.
    page.evaluate('synthetic.hold=true');confirm.click();page.wait_for_function('synthetic.held===true')
    page.keyboard.press('Escape');page.evaluate('synthetic.release()');page.wait_for_selector('#private-result[data-status=not-attempted]');assert events()[2]==0
    page.locator('#editor-apply').click()
    with page.expect_download() as x:page.locator('#private-backup-download').click()
    x.value.save_as(path);select();confirm.click();page.wait_for_selector('#private-result[data-status=matched]')
    forward=page.evaluate('synthetic.memory()');assert events()[2]==1 and before['win']==forward['win'] and forward['mac'][94]==0x16000000
    assert page.evaluate('window.config.marshall().keys.end.key')=='b'
    page.locator('#editor-restore').click();assert not page.locator('#private-backup-download').count();assert confirm.is_disabled();select();confirm.click()
    page.wait_for_function('document.querySelector("#private-result").textContent.includes("Restore readback")')
    assert page.evaluate('synthetic.memory()')==before and events()[2]==2 and page.evaluate('window.config.marshall().keys.end.key')=='b'
   assert not errors and not foreign,(errors,foreign)
   print(ed, events(),'PASS: actual build, offline guide, origin-only resources, no page errors',flush=True)
   ctx.close();srv.shutdown()
  browser.close()
if __name__=='__main__':run()

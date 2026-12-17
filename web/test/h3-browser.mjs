// Run from web with a preview-only development server on the loopback interface.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { chromium } from '../.next-h3-tools/node_modules/playwright-core/index.mjs';
import { DemoAdapter } from '../src/demo/adapter.ts';
import { demoWallet, demoSecret } from '../src/demo/fixtures.ts';

const origin='http://127.0.0.1:3193';
const pass=randomBytes(24).toString('base64');
const browser=await chromium.launch({headless:true,args:['--disable-extensions']});
let requests=0, leaks=0, wallets=0, step='start';
async function fresh(state) {
  const ctx=await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});
  await ctx.route('**/*',route=>{
    const req=route.request(), url=new URL(req.url());
    if((req.postData()||'').includes(pass)||req.url().includes(pass)) leaks++;
    if(url.protocol==='blob:') return route.continue();
    if(url.origin!==origin || url.pathname.startsWith('/rpc')) { requests++;return route.abort(); }
    return route.continue();
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(10000);
  await page.exposeFunction('walletTouched',()=>{wallets++});
  await page.addInitScript(snapshot=>{
    Object.defineProperty(window,'adena',{get(){window.walletTouched();return undefined}});
    if(snapshot) sessionStorage.setItem('fossil-demo-state-v1:active',snapshot);
  },state);
  page.on('console',msg=>{if(msg.text().includes(pass)) leaks++});
  page.on('pageerror',()=>{leaks++});
  return page;
}
const upload=async(page,buffer)=>page.locator('input[type=file]').setInputFiles({name:'test.json',mimeType:'application/json',buffer});
const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function clean(page){
  assert.ok(await page.evaluate(p=>![JSON.stringify(localStorage),JSON.stringify(sessionStorage),document.body.innerText].some(x=>x.includes(p)),pass));
  assert.equal(wallets+requests+leaks,0);
}
try {
  step='preview isolation';
  const lab=await fresh();
  await lab.goto(origin+'/preview');
  await lab.locator('iframe[data-fossil-demo]').waitFor();
  await lab.reload();
  await lab.locator('iframe[data-fossil-demo]').waitFor();
  await clean(lab);
  await lab.context().close();
  step='prepare';
  const page=await fresh();
  await page.goto(origin+'/event/2?previewWallet=connected');
  for (const url of await page.locator('script[src]').evaluateAll(nodes=>nodes.map(node=>node.src))) {
    assert.equal(new URL(url).origin,origin);
    const script=await (await page.request.get(url,{maxRedirects:0})).text();
    assert.ok(!/DoContract|AddEstablish|vm\/qeval_json/.test(script));
  }
  await button(page,'TRUE').click();
  await button(page,'Prepare commitment').click();
  const hash=await page.locator('.secret-backup code').innerText();
  const confirm=button(page,'Confirm vote');
  assert.ok(await confirm.isDisabled());
  step='download';
  await page.locator('input[type=password]').fill(pass);
  const received=page.waitForEvent('download');
  await button(page,'Download encrypted backup').click();
  const bytes=await readFile(await (await received).path());
  assert.equal(JSON.parse(bytes).format,'fossil-backup-v2');
  assert.ok(!bytes.includes(pass) && !bytes.includes('saltHex') && !bytes.includes(hash));
  step='wrong passphrase';
  await upload(page,bytes);
  await page.locator('input[type=password]').fill(pass+'!');
  await button(page,'Verify backup').click();
  await page.locator('.secret-backup [role=alert]').waitFor();
  assert.ok(await confirm.isDisabled());
  step='verify';
  await page.locator('input[type=password]').fill(pass);
  await button(page,'Verify backup').click();
  await page.locator('.secret-backup [role=status]').waitFor();
  assert.ok(await confirm.isEnabled());
  await button(page,'Start over').click();
  assert.ok(await confirm.isDisabled());
  await clean(page);
  await page.context().close();

  // Rebuild only the fictional public chain from the displayed hash.
  let snapshot;
  const demo=new DemoAdapter('active',{getItem:()=>null,setItem:(_,s)=>{snapshot=s}},true);
  await demo.callRealm({wallet:demoWallet,func:'Commit',args:['2',hash],send:1000000n});
  demo.advance(2);
  step='new browser context';
  const next=await fresh(snapshot);
  await next.setViewportSize({width:390,height:844});
  await next.goto(origin+'/event/2?previewWallet=connected');
  await upload(next,bytes);
  const reveal=button(next,'Reveal vote');
  assert.ok(await reveal.isDisabled());
  await next.locator('input[type=password]').fill(pass);
  await button(next,'Unlock backup').click();
  await next.getByText(/CHOICE VERIFIED.*TRUE/i).waitFor();
  assert.ok(await reveal.isEnabled());
  assert.ok(await next.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  await clean(next);
  await reveal.click();
  await next.getByText(/fictional vote was revealed/i).waitFor();
  await clean(next);
  step='legacy recovery';
  // The clock advanced for #2 has already closed #3. Use its original fixture.
  await next.context().close();
  const historical=await fresh();
  const legacyReveal=button(historical,'Reveal vote');
  await historical.goto(origin+'/event/3?previewWallet=connected');
  await upload(historical,Buffer.from(JSON.stringify({...demoSecret(3),demoOnly:true})));
  await historical.getByText(/unencrypted/i).first().waitFor();
  await historical.getByText(/CHOICE VERIFIED/i).waitFor();
  assert.ok(await legacyReveal.isEnabled());
  step='corrupt legacy file';
  await upload(historical,Buffer.from('{'));
  await historical.locator('.protocol-action [role=alert]').waitFor();
  assert.ok(await legacyReveal.isDisabled());
  await clean(historical);
  step='submit confirmation';
  const submit=await fresh();
  await submit.goto(origin+'/submit?previewWallet=connected');
  await submit.locator('#claim-statement').fill('Example');
  await submit.locator('#claim-context').fill('Fictional context');
  await button(submit,'False').click();
  await submit.getByRole('button',{name:/Review claim/i}).click();
  const publish=button(submit,'Simulate publication');
  assert.ok(await publish.isDisabled());
  await submit.locator('input[type=password]').fill(pass);
  const saved=submit.waitForEvent('download');
  await button(submit,'Download encrypted backup').click();
  const proposal=await readFile(await (await saved).path());
  await upload(submit,bytes);
  await submit.locator('input[type=password]').fill(pass);
  await button(submit,'Verify backup').click();
  await submit.locator('.secret-backup [role=alert]').waitFor();
  assert.ok(await publish.isDisabled());
  await upload(submit,proposal);
  await submit.locator('input[type=password]').fill(pass);
  await button(submit,'Verify backup').click();
  await submit.locator('.secret-backup [role=status]').waitFor();
  assert.ok(await publish.isEnabled());
  await clean(submit);
  console.log('PASS Chromium',browser.version(),'download, wrong password, reimport, fresh context, simulated reveal, legacy, corruption. Zero wallet/RPC or passphrase alerts.');
} catch {
  console.error('Browser check failed during',step,'(diagnostics suppressed to protect test material)');
  process.exitCode=1;
} finally { await browser.close(); }

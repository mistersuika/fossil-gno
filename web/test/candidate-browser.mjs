// Run against the mainnet-profile production build on loopback. No external traffic.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { chromium } from '../.next-h3-tools/node_modules/playwright-core/index.mjs';

for (const dir of ['.next/static','.next/server/chunks']) {
  for (const file of await readdir(dir,{recursive:true})) {
    if (!file.endsWith('.js')) continue;
    const source = await readFile(dir+'/'+file,'utf8');
    assert.ok(!/A public observatory published|fossil-demo-state-v1:|DEMO MODE/.test(source), file);
  }
}
const origin='http://127.0.0.1:3194';
const browser=await chromium.launch({headless:true,args:['--disable-extensions']});
try {
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(8000);
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
  await page.addInitScript(()=>{
    window.violations=[];
    document.addEventListener('securitypolicyviolation',e=>window.violations.push(e.effectiveDirective));
    window.walletCalls=0;
    Object.defineProperty(window,'adena',{get(){window.walletCalls++;}});
  });
  for (const path of ['/preview','/preview/a','/rpc/status','/rpc/broadcast_tx_commit']) {
    assert.equal((await page.request.get(origin+path,{maxRedirects:0})).status(),404,path);
  }
  assert.equal((await page.request.post(origin+'/rpc',{data:{}})).status(),404);
  let previous;
  for (const path of ['/?scenario=active&previewWallet=connected','/whitepaper','/submit']) {
    const response=await page.goto(origin+path);
    const headers=response.headers(), csp=headers['content-security-policy'];
    assert.equal(response.status(),200);
    assert.equal(headers['x-frame-options'],'DENY');
    assert.equal(headers['x-content-type-options'],'nosniff');
    assert.equal(headers['strict-transport-security'],'max-age=31536000');
    assert.ok(!headers['x-powered-by']);
    assert.ok(csp.includes("connect-src 'self' https://rpc.gno.land:443"));
    assert.ok(csp.includes("frame-ancestors 'none'"));
    const nonce=csp.match(/script-src 'nonce-([^']+)' 'strict-dynamic'/)[1];
    assert.notEqual(nonce,previous);
    previous=nonce;
    await page.waitForFunction(()=>document.body.innerText.trim().length>40);
    assert.deepEqual(await page.evaluate(()=>window.violations),[]);
    assert.equal(await page.evaluate(()=>window.walletCalls),0);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('fossil-demo-scenario')),null);
  }
  // Exercise the browser HTML parser, not a trusted script loader under strict-dynamic.
  await page.route(origin+'/whitepaper?probe=1',async route=>{
    const response=await route.fetch({maxRedirects:0});
    const body=(await response.text()).replace('</head>','<script>window.testExecuted=true</script></head>');
    assert.ok(body.includes('window.testExecuted'));
    await route.fulfill({response,body});
  });
  await page.goto(origin+'/whitepaper?probe=1');
  await page.waitForFunction(()=>window.violations.includes('script-src-elem'));
  assert.equal(await page.evaluate(()=>!!window.testExecuted),false);
  console.log('PASS production Chromium',browser.version(),'CSP, hydration, headers, preview, fixtures and RPC isolation');
} finally { await browser.close(); }

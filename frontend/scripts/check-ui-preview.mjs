import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
await mkdir('preview-artifacts', {recursive:true});
const browser = await chromium.launch({headless:true});
try {
  for (const viewport of [{width:1440,height:900},{width:1280,height:720}]) {
    for (const route of ['screening','product-hits']) {
      const page=await browser.newPage({viewport});
      const errors=[],writes=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
      page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push(r.method()+' '+r.url());});
      // Preview has no authenticated identity. Avoid a known, expected 401
      // from the identity probe without masking any other API failures.
      await page.route('**/api/auth/identity',async route=>{
        if(route.request().method()==='GET')await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:false})});
        else await route.continue();
      });
      try {
        const response=await page.goto('http://127.0.0.1:3000/shell-preview/'+route,{waitUntil:'networkidle'});
        assert.equal(response?.status(),200);
        await page.getByText('Development preview · SYNTHETIC DATA ONLY · No production writes',{exact:true}).waitFor();
        if(route==='screening'){
          const save=page.getByRole('button',{name:'Save draft',exact:true});
          const submit=page.getByRole('button',{name:'Submit QC',exact:true});
          const reload=page.getByRole('button',{name:/Reload assessment/i});
          const header=page.getByRole('columnheader',{name:'Assessment field',exact:true});
          const table=header.locator('xpath=ancestor::table');
          const scroll=table.locator('xpath=..');
          async function inViewport(locator){
            const box=await locator.boundingBox();
            assert.ok(box&&box.y>=0&&box.y+box.height<=viewport.height&&box.x>=0&&box.x+box.width<=viewport.width,'Control outside viewport');
            assert.ok(await locator.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),'Control clipped or covered');
          }
          await inViewport(save);await inViewport(submit);await inViewport(reload);
          await scroll.evaluate(el=>{el.scrollTop=el.scrollHeight;});
          await inViewport(save);await inViewport(submit);await inViewport(reload);await inViewport(header);
          await scroll.evaluate(el=>{el.scrollTop=0;});
          const group=page.getByRole('button',{name:'Article-level assessment',exact:true});
          await group.click();assert.equal(await group.getAttribute('aria-expanded'),'false');
          await group.click();assert.equal(await group.getAttribute('aria-expanded'),'true');
          assert.equal(await submit.isDisabled(),true);
          await save.click();
        }
        assert.deepEqual(writes,[],'Synthetic preview attempted API writes');
        assert.deepEqual(errors,[],'Browser errors');
      } finally {
        await page.screenshot({path:'preview-artifacts/'+route+'-'+viewport.width+'.png'});
        await page.close();
      }
    }
  }
} finally {await browser.close();}

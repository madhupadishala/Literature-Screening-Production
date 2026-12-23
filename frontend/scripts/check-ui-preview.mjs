import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
await mkdir('preview-artifacts', {recursive:true});
const browser = await chromium.launch({headless:true});
try {
  for (const viewport of [{width:1440,height:900},{width:1280,height:720}]) {
    for (const route of ['screening','product-hits','medical-review','dashboard','workspace-administration']) {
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
          const copilot=page.getByRole('region',{name:'Local deterministic Copilot'});
          const toggle=copilot.getByRole('button',{name:/Copilot · Local deterministic assistance/});
          assert.equal(await toggle.getAttribute('aria-expanded'),'false');
          const fullText=page.getByRole('combobox',{name:'Full text required',exact:true});
          const decision=page.getByRole('combobox',{name:'Screening decision',exact:true});
          const before=[await fullText.inputValue(),await decision.inputValue()];
          await toggle.click();
          await copilot.getByRole('textbox',{name:'Reviewer instruction'}).fill('Set country to India; request full text; set screening decision to REVIEW');
          await copilot.getByRole('button',{name:'Preview changes',exact:true}).click();
          const diff=copilot.getByRole('table');
          await diff.waitFor();
          assert.match(await diff.innerText(),/India/);
          assert.match(await diff.innerText(),/YES/);
          assert.match(await diff.innerText(),/REVIEW/);
          assert.deepEqual([await fullText.inputValue(),await decision.inputValue()],before,'Copilot auto-applied before confirmation');
          await copilot.getByRole('button',{name:'Confirm and apply changes',exact:true}).click();
          assert.equal(await fullText.inputValue(),'YES');
          assert.equal(await decision.inputValue(),'REVIEW');
          await page.getByRole('button',{name:'Full text required: Not verified',exact:true}).waitFor({state:'attached'});
          await toggle.click();
          await page.getByRole('button',{name:'Suspect products',exact:true}).click();
          const rationale=page.getByRole('region',{name:'Field evidence and rationale'});
          await rationale.waitFor();
          assert.match(await rationale.innerText(),/Suspect products/);
          const passage=page.getByRole('button',{name:'Select linked assessment fields',exact:true});
          await passage.waitFor();
          assert.ok(await passage.locator('mark').innerText());
          await passage.click();
          await page.getByRole('button',{name:'Country of incidence',exact:true}).first().click();
          assert.match(await rationale.innerText(),/No supporting passage supplied/);
          await scroll.evaluate(el=>{el.scrollTop=0;});
          await inViewport(save);await inViewport(submit);await inViewport(reload);
        }
        if(route==='medical-review'){
          const worklist=page.getByRole('table').filter({has:page.getByRole('button',{name:/^Record ID(?: [↑↓])?$/})});
          await worklist.waitFor();
          await worklist.getByRole('columnheader').filter({has:page.getByRole('button',{name:/^Record ID(?: [↑↓])?$/})}).waitFor();
          await worklist.getByRole('row').filter({hasText:'demo-med-0'}).waitFor();
          const footer=page.locator('[class*="intelligenceActions"]').first();
          await footer.waitFor();
          const box=await footer.boundingBox();
          assert.ok(box&&box.y>=0&&box.y+box.height<=viewport.height,'Medical Review footer outside viewport');
          assert.equal(await footer.getByRole('button').first().isDisabled(),true);
        }
        if(route==='screening'||route==='medical-review'){
          const center=page.locator('[class*="intelligenceWorkspace"]').first();
          const evidence=page.locator('[class*="reviewEvidencePane"]').first();
          const footer=center.locator('[class*="intelligenceActions"]');
          const box=await center.boundingBox(), right=await evidence.boundingBox();
          assert.ok(box&&right&&box.width>=460&&right.width>=200,'Review panel too narrow');
          const actions=await footer.getByRole('button').all();
          const positions=await Promise.all(actions.map(a=>a.boundingBox()));
          assert.ok(positions.every(p=>p&&p.x>=0&&p.x+p.width<=viewport.width&&p.y>=0&&p.y+p.height<=viewport.height),'Review action clipped');
          assert.ok(positions.every(p=>Math.abs(p.y-positions[0].y)<=2),'Review footer wrapped');
          const history=evidence.locator('details').filter({has:page.locator('summary')}).first();
          assert.equal(await history.evaluate(el=>el.open),false);
          await history.locator('summary').click();
          assert.equal(await history.evaluate(el=>el.open),true);
          await history.locator('summary').click();
        }
        if(route==='dashboard'){
          const dashboard=page.locator('[data-dashboard-refinement]');
          await dashboard.getByRole('table').waitFor();
          const metrics=dashboard.locator('button[aria-pressed]');
          assert.equal(await metrics.count(),5);
          await metrics.nth(3).click();
          assert.equal(await metrics.nth(3).getAttribute('aria-pressed'),'true');
          await dashboard.getByRole('row').filter({hasText:'Synthetic QC pending'}).first().waitFor();
        }
        if(route==='workspace-administration'){
          const config=page.locator('[data-config-refinement]');
          await config.getByRole('table').first().waitFor();
          await config.getByRole('row').filter({hasText:'draft'}).first().getByRole('button').click();
          await config.getByRole('combobox').waitFor();
          assert.equal(await config.locator('button:disabled').count()>=2,true);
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

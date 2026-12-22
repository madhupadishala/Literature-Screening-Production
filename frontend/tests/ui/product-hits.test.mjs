import {test} from "node:test";
import assert from "node:assert/strict";
import {expressions,errors,initial,parseRIS,journals,modes,providers,dates} from "../../app/_literature/hits/model.ts";

test("two previews retain AND groups and journal OR with index-specific dates",()=>{
  const c={...initial,term:"Study",keywords:"treatment",provider:providers[2],
    titles:journals.slice(0,2),language:"English",from:"2025-01-01",to:"2025-03-01"};
  const [pub,europe]=expressions(c).split("\n");
  assert.match(pub,/\[ta\] OR .*\[ta\].*\[dp\].*English\[la\]/);
  assert.match(europe,/JOURNAL:.* OR JOURNAL:.*FIRST_PDATE.*LANG:eng/);
  assert.match(expressions({...c,provider:providers[0],basis:dates[1]}),/\[crdt\]/);
});
test("identifiers and incomplete dates remain invalid until corrected",()=>{
  assert.ok(errors({...initial,term:"1a",mode:modes[3]}).term);
  assert.ok(errors({...initial,term:"10.",mode:modes[4]}).term);
  assert.ok(errors({...initial,from:"2025-10-10"}).to);
  assert.ok(errors({...initial,from:"2025-10-10",to:"2024-10-10"}).to);
  assert.equal(errors({...initial,term:"123",mode:modes[3]}).term,"");
});
const raw="TY  - JOUR\nTI  - Study\nAU  - Collective group\nAU  - Second author\nKW  - example\nAB  - article detail\nDA  - 2024/02/29\nID  - SRC1\nER  -\nTY  - JOUR\nER  -";
test("RIS preserves author order, accepts keywords, abstract and source identifiers",()=>{
 for(const term of ["example","article detail","SRC1"]){
  const x=parseRIS(raw,{...initial,term,mode:modes[1]});
  assert.deepEqual(x.rows[0].authors,["Collective group","Second author"]);
  assert.match(x.reports[0],/1 skipped/);
  assert.equal(x.rows[0].doi,undefined);
 }
});
test("RIS rejects malformed content and incomplete dates",()=>{
 assert.throws(()=>parseRIS("<script>",initial));
 const c={...initial,term:"Study",from:"2024-01-01",to:"2024-03-01"};
 assert.equal(parseRIS(raw,c).rows.length,1);
 assert.equal(parseRIS(raw.replace("2024/02/29","2024"),c).rows.length,0);
});

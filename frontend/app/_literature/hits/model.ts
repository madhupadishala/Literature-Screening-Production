import {buildEuropePmcQuery,buildPubMedQuery} from "../../../lib/literature/adhoc-search/query-builder";

export const access=["Unknown","Available","Open access","Subscription required","Not available"] as const;
export const requests=["Not requested","Requested","Received"] as const;
export const stages=["Pending Hits QC","Exception","AI initial screening","Processing"] as const;
export type Article={
 readonly id:string;title:string;source:string;journal?:string;doi?:string;pmid?:string;sid?:string;
 authors:string[];year?:string;abstract?:string;url?:string;countries?:string[];product?:string;
 matched?:string;suspect?:string;owner?:string;origin?:"Manual"|"Scheduled";archived?:boolean;
 stage?:typeof stages[number];qc?:"Pending"|"Held"|"Completed"|"Not required"|"Processing failure"|"Exception"|"Processing";
 policy?:"All articles"|"Exceptions only";policyVersion?:string;
 duplicate?:"Potential duplicate"|"Confirmed duplicate"|"Unique article"|"Follow-up publication"|"Updated publication";
 access?:typeof access[number];fta?:typeof requests[number];retrieved?:string;run?:string;version:number;
 evidence?:string[];exceptions?:string[];modelVersion?:string;instructionVersion?:string;sopVersion?:string;
 attribution?:"Extracted"|"AI inference"|"Human confirmed";sent?:boolean;restricted?:boolean;
};
export type Operation={kind:"transfer";rows:Article[];owner?:string}|{kind:"assign";row:Article;owner:string}|
 {kind:"review";row:Article;decision:"approve"|"hold";reason:string}|
 {kind:"update";row:Article;access:Article["access"];fta:Article["fta"]};
export type Outcome={updated:Article[];failed:{id:string;reason:string}[]};
export type SearchResult={rows:Article[];reports:string[]};
export type WorklistRequest={search:string;owner:string;stage:string;origin:string;sort?:string;desc?:boolean;cursor?:string};
export type Evidence={article:Article;fullText?:string};
export interface HitsPort {
 list:(query:WorklistRequest,signal:AbortSignal)=>Promise<{rows:Article[];total:number;next?:string}>;
 search:(criteria:Criteria,signal:AbortSignal)=>Promise<SearchResult>;
 evidence:(row:Article,signal:AbortSignal)=>Promise<Evidence>;
 submit:(op:Operation)=>Promise<Outcome>;
}
export type Preview={
 rows:Article[];reviewers:string[];samples:()=>Article[];search:HitsPort["search"];evidence:HitsPort["evidence"];
 candidates:(rows:Article[],field:string,term:string,scope:string,source?:Article)=>Article[];
 submit:(op:Operation,rows:Article[])=>Promise<Outcome>;
};
export const providers=["PubMed","Europe PMC","Both indexes","Local journal RIS"];
export const modes=["Product / ingredient","Keywords","Boolean string","PMID","DOI"];
export const labels=["Brand or generic name","Search terms","Native Boolean search string","PubMed identifier","Digital object identifier"];
export const dates=["Publication date","PubMed create date"];
export const ranges=["All dates","Last 7 days","Last 30 days","Last 90 days","Custom"];
export const languages=["All languages","English","Hindi","French","German","Spanish"];
export const journals=[
 "Indian Journal of Pharmacology","Indian Journal of Medical Research","Indian Pediatrics","Indian Journal of Pediatrics",
 "Indian Journal of Dermatology","Indian Journal of Psychiatry","Indian Journal of Ophthalmology","Indian Journal of Anaesthesia",
 "Indian Journal of Critical Care Medicine","Indian Heart Journal","Indian Journal of Cancer","Indian Journal of Gastroenterology"
];
const abbr=["Indian J Pharmacol","Indian J Med Res","Indian Pediatr","Indian J Pediatr","Indian J Dermatol","Indian J Psychiatry","Indian J Ophthalmol","Indian J Anaesth","Indian J Crit Care Med","Indian Heart J","Indian J Cancer","Indian J Gastroenterol"];
export const initial={provider:providers[0],mode:modes[0],term:"",keywords:"",basis:dates[0],range:ranges[0],from:"",to:"",language:languages[0],titles:[] as string[],custom:""};
export type Criteria=typeof initial;
export function errors(c:Criteria){
 const t=c.term.trim(),mode=modes.indexOf(c.mode);
 const issue=!t?"Enter a search term.":mode===3&&!/^\d+$/.test(t)?"Enter digits only for a PMID.":
 mode===4&&!/^10\.\d{4,9}\/\S+$/i.test(t)?"Enter a DOI starting with 10. followed by a registrant and suffix.":"";
 const incomplete=!!(c.from||c.to||c.range==="Custom");
 return {term:issue,from:incomplete&&!c.from?"Select a start date.":"",
 to:incomplete&&!c.to?"Select an end date.":c.from>c.to?"End date must be on or after the start date.":"",
 custom:c.provider!==providers[0]&&c.provider!==providers[3]&&/^\d{4}-?\d{3}[\dx]$/i.test(c.custom.trim())?"Use a journal title for Europe PMC. ISSN is supported for PubMed only.":""};
}

export function expressions(c:Criteria){
 const mode=modes.indexOf(c.mode),t=c.term.trim();
 if(c.provider===providers[3])return "Local RIS · "+[t,mode<2&&c.keywords,c.from&&c.from+" to "+c.to].filter(Boolean).join(" AND ");
 return providers.slice(0,2).filter(p=>p===c.provider||c.provider===providers[2]).map(p=>{
  const ep=p===providers[1],parts:string[]=[];
  if(t)parts.push((ep?buildEuropePmcQuery:buildPubMedQuery)({
    pmid:mode===3?t:undefined,doi:mode===4?t:undefined,searchString:mode<=2?(mode===0?'"'+t.replaceAll('"','')+'"':t):undefined
  },{matched:false,searchTerms:[]}));
  if(mode<2&&c.keywords.trim())parts.push("("+c.keywords.trim()+")");
  const titles=[...c.titles.map(x=>ep?x:abbr[journals.indexOf(x)]),c.custom.trim()].filter(Boolean);
  if(titles.length)parts.push("("+titles.map(x=>{const phrase='"'+x.replaceAll('"','')+'"';return ep?"JOURNAL:"+phrase:phrase+"[ta]"}).join(" OR ")+")");
  if(c.from&&c.to)parts.push(ep?"FIRST_PDATE:["+c.from+" TO "+c.to+"]":(c.from+":"+c.to).replaceAll("-","/")+(c.basis===dates[1]?"[crdt]":"[dp]"));
  const lang=languages.indexOf(c.language);
  if(lang>0)parts.push(ep?"LANG:"+["","eng","hin","fre","ger","spa"][lang]:c.language+"[la]");
  return p+" · "+parts.join(" AND ");
 }).join("\n");
}

export function parseRIS(raw:string,c:Criteria):SearchResult {
 if(raw.includes("\0")||!/^TY\s*-\s*\S/m.test(raw))throw Error("Invalid RIS structure");
 const rows:Article[]=[];let skipped=0,valid=0;
 const term=c.term.trim().toLowerCase(),mode=modes.indexOf(c.mode);
 for(const entry of raw.split(/(?=^TY\s*-)/m)){
  if(!entry.trim())continue;
  const fields=new Map<string,string[]>();
  let last="";
  for(const line of entry.split(/\r?\n/)){
    const m=line.match(/^([A-Z0-9]{2})\s*-\s*(.*)$/);
    if(m){last=m[1];fields.set(last,[...fields.get(last)??[],m[2].trim()])}
    else if(last&&line.trim()){const values=fields.get(last)!;values[values.length-1]+=" "+line.trim()}
  }
  const value=(...keys:string[])=>keys.map(k=>fields.get(k)?.join(" ")).find(Boolean);
  const title=value("TI","T1"),date=value("DA","Y1","PY")?.replaceAll("/","-").slice(0,10);
  if(!title||!fields.has("ER")||!fields.has("TY")){skipped++;continue}
  if(c.from){
    if(!date||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date){skipped++;continue}
    if(date<c.from||date>c.to)continue;
  }
  valid++;
  const abstract=value("AB","N2"),doi=value("DO"),sid=value("ID","AN"),pmid=value("PM");
  const text=[title,abstract,value("KW")].join(" ").toLowerCase();
  if(mode===3?![pmid,sid,value("AN")].includes(term):mode===4?doi?.toLowerCase()!==term:
   !([term,c.keywords.trim().toLowerCase()].every(x=>text.includes(x))||sid?.toLowerCase()===term))continue;
  rows.push({id:crypto.randomUUID(),version:1,source:"RIS",title,abstract,doi,sid,pmid,year:date?.slice(0,4),journal:value("JO","JF","T2"),
    authors:[...entry.matchAll(/^(?:AU|A1)[ \t]*-[ \t]*(.+)$/gm)].map(x=>x[1].trim())})
 }
 return {rows,reports:[`Local RIS · ${rows.length} matches loaded · ${valid} citations checked · ${skipped} skipped (malformed or incomplete date). File stays on this device.`]};
}

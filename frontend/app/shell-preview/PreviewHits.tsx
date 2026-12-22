"use client";
import {useState} from "react";
import {ProductHits} from "../_literature/hits/ProductHits";
import {access,journals,requests,type Article,type Preview} from "../_literature/hits/model";

const reviewers=["Preview reviewer A","Preview reviewer B"];
function fixture(i:number,now:number):Article{
 const k=(i-1)%10,source=i%2?"PubMed":"Europe PMC";
 const product=["Example compound A","Study compound B","Investigational product C"][i%3];
 const title=["A multicentre review of exposure patterns during longitudinal follow-up in outpatient settings","Evaluation of medication reporting in regional surveillance programmes","A retrospective review of published safety observations"][i%3];
 const authors=["Research consortium "+i,"Study group "+i];
 if(k===0)authors.push(...Array.from({length:12},(_,n)=>"Collaborative research unit "+(n+1)));
 return {id:"preview-"+i,version:1,title:title+" · Synthetic "+i,source,sid:"Index-"+i,
   year:"2025",authors:k===4?[]:authors,journal:journals[i%12],
   abstract:k===4?undefined:"Synthetic citation "+i+". This training record illustrates the available bibliographic fields and evidence review. No clinical conclusion has been established.",
   countries:k===0?["India","Canada"]:k===1?undefined:k===4?["Not reported"]:["Germany"],product,matched:product,
   policy:k%2?"Exceptions only":"All articles",policyVersion:"Preview 1",origin:"Scheduled",
   retrieved:new Date(now-(i%2?0:86400000)).toISOString(),owner:k===6?reviewers[0]:"Unassigned",
   access:access[k%5],fta:requests[k%3],restricted:k===7,
   duplicate:k===1?"Potential duplicate":undefined,
   exceptions:k===1?["Potential duplicate","Uncertain country evidence"]:k===4?["Incomplete metadata"]:k===5?["Source processing failure"]:[],
   qc:(["Pending","Exception","Completed","Not required","Held","Processing failure","Processing","Pending","Pending","Pending"] as const)[k],
   stage:k===2||k===3?"AI initial screening":k===6?"Processing":[1,4,5].includes(k)?"Exception":"Pending Hits QC"};
}
function createPreview(scenario?:string):Preview{
 const now=Date.now(),rows=Array.from({length:3000},(_,i)=>fixture(i+1,now));
 const archive:Article[]=[{...rows[1],archived:true,id:"prior",sid:"Archive-2",title:rows[1].title+" · Earlier publication",retrieved:"2025-01-01T00:00:00Z"}];
 const samples=()=>rows.slice(0,4).map(r=>({...r,id:crypto.randomUUID(),title:r.title+" · Manual",stage:undefined,qc:undefined,policy:undefined,origin:"Manual" as const}));
 const normalize=(x:string)=>x.trim().toLowerCase().replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:|pmid:)\s*/,"");
 return {
  rows,reviewers,samples,
  async search(c){
   const sources=c.provider==="Both indexes"?["PubMed","Europe PMC"]:[c.provider];
   const reports:string[]=[];
   const result:Article[]=[];
   const pool=samples();
   for(const source of sources){
     if(scenario==="failed"||(scenario==="partial"&&source==="Europe PMC")){
       reports.push(source+" · simulated source failure. Retry the search later.");
       continue;
     }
     const matches=pool.filter(a=>a.source===source&&[a.title,a.product,a.abstract]
       .join(" ").toLowerCase().includes(c.term.toLowerCase()));
     result.push(...matches);
     reports.push(source+" · "+matches.length+" loaded from synthetic text search. Index total unknown. Source filters are previewed only.");
   }
   return {rows:result,reports};
  },
  async evidence(article,signal){
   await new Promise(resolve=>setTimeout(resolve,160));
   if(signal.aborted||article.qc==="Processing failure")throw Error();
   return {article}
  },
  candidates(records,field,term,scope,a){
   const t=normalize(term);
   return [...records,...archive].filter(r=>{
    if(scope==="Archived"?!r.archived:scope!=="Current + archived"&&r.archived)return false;
    if(scope==="Today"&&r.retrieved?.slice(0,10)!==new Date().toISOString().slice(0,10))return false;
    if(a)return a.id!==r.id&&!!((a.sid&&a.source===r.source&&a.sid===r.sid)||(a.doi&&r.doi&&normalize(a.doi)===normalize(r.doi))||(a.pmid&&a.pmid===r.pmid)||normalize(r.title).includes(t.replace(" · manual","")));
    const keys:Record<string,string|undefined>={"Article title":r.title,DOI:r.doi,PMID:r.pmid,"Source record ID":r.sid,Authors:r.authors.join(" "), "Primary author":r.authors[0],Journal:r.journal,Product:r.product,"Publication year":r.year};
    if(field==="Source record ID"&&t.includes(":"))return normalize(r.source+":"+r.sid)===t;
    if(field==="All fields")return Object.values(keys).some(v=>v&&normalize(v).includes(t));
    const value=normalize(keys[field]??"");
    if(field==="Article title"&&t.split(/\s+/).length>=4){
      const words=t.split(/\s+/);return words.filter(w=>value.includes(w)).length>=words.length-1
    }
    return ["DOI","PMID","Source record ID"].includes(field)?value===t:value.includes(t)
   })
  },
  async submit(op,records){
   const updated:Article[]=[],failed:{id:string;reason:string}[]=[];
   for(const row of op.kind==="transfer"?op.rows:[op.row]){
    const current=records.find(r=>r.id===row.id);
    if(scenario==="conflict"||(scenario==="partial"&&op.kind==="transfer"&&row.source==="Europe PMC")){
      failed.push({id:row.id,reason:row.title+" · record changed concurrently. Refresh and verify the latest version."});
      continue;
    }
    if(row.restricted||(op.kind==="transfer"?!!current:current?.version!==row.version)){
      failed.push({id:row.id,reason:row.title+" · restricted or changed. Refresh before retrying."});continue
    }
    const next={...row,version:row.version+1};
    switch(op.kind){
     case "transfer":Object.assign(next,{owner:op.owner??"Unassigned",origin:"Manual",qc:"Processing",stage:"Processing",policy:"All articles",retrieved:new Date().toISOString(),fta:"Not requested"});break;
     case "assign":next.owner=op.owner;break;
     case "update":next.access=op.access;next.fta=op.fta;break;
     case "review":next.qc=op.decision==="hold"?"Held":"Completed";next.stage=op.decision==="hold"?"Exception":"AI initial screening";break;
    }
    updated.push(next)
   }
   return {updated,failed}
  }
 }
}
export function PreviewHits({scenario}:{scenario?:string}){
 return scenario==="off" ? <ProductHits/> : <FixtureScreen scenario={scenario}/>;
}
function FixtureScreen({scenario}:{scenario?:string}){
 const [preview]=useState(()=>createPreview(scenario));
 return <ProductHits preview={preview}/>
}

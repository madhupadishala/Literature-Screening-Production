import {useRef,useState,useId,type FormEvent,type ReactNode} from "react";
import {Input} from "@/components/ui/forms/Fields";
import {Button} from "@/components/ui/primitives/Button";
import {Loading,Notice,ValidationSummary} from "@/components/ui/feedback/Feedback";
import {Multiline,Options,Select} from "@/components/ui/operational/Controls";
import {initial,errors,expressions,labels,providers,journals,modes,dates,ranges,languages,parseRIS,type SearchResult,type Preview} from "./model";
import s from "./hits.module.css";
import shared from "@/components/ui/operational/operations.module.css";
import {SectionRibbon} from "@/components/ui/operational/SectionRibbon";
import {FieldGrid,WideField,FieldToolbar,FieldHint} from "@/components/ui/operational/FieldLayout";
import {OperationalMeta} from "@/components/ui/operational/OperationalTypography";
function Section({number,title,summary,open,toggle,children}:{number:string;title:string;summary?:string;open:boolean;toggle:()=>void;children:ReactNode}){
 const id=useId();
 return <section aria-label={title} className={shared.section} data-child={number.includes(".")}>
 <SectionRibbon {...{number,title,summary,open,toggle}} controls={id}/>
 <div id={id} hidden={!open} className={shared.body}>{children}</div>
 </section>;
}

export function Search({preview,children,onResults,count}:{preview?:Preview;children:ReactNode;onResults:(x:SearchResult)=>void;count:number}){
 const [c,set]=useState(initial);
 const [open,expand]=useState([true,false,false,false]);
 const [validate,check]=useState(false);
 const [failure,fail]=useState("");
 const [busy,loading]=useState(false);
 const [copied,copy]=useState("");
 const file=useRef<HTMLInputElement>(null);
 const pending=useRef(false);
 const local=c.provider===providers[3],mode=modes.indexOf(c.mode);
 const query=expressions(c),issues=errors(c);
 const update=(change:Partial<typeof initial>)=>{set({...c,...change});copy("")};
 function section(i:number,title:string,summary?:string){
  return {number:"1."+(i+1),title,summary,open:open[i],toggle:()=>expand(open.map((v,j)=>j===i?!v:v))}
 }
 function field(id:"term"|"from"|"to"|"keywords"|"custom",label:string){
  const shared={id,label,value:c[id],placeholder:id==="term"?["Brand or generic name","Search terms","Native query","Digits only","10.…/…"][mode]:id==="keywords"?"Additional search terms":undefined,error:validate&&id!=="keywords"?issues[id]:undefined};
  if(id==="term"&&mode===2)return <Multiline {...shared} rows={2} onChange={e=>update({term:e.target.value})}/>;
  const date=id==="from"||id==="to";
  return <Input {...shared} required={id==="term"} type={date?"date":"text"} onChange={e=>update({[id]:e.target.value,...date?{range:"Custom"}:{}})}/>
 }
 function receive(result:SearchResult){
  onResults(result);check(false);fail("");expand([open[0],open[1],open[2],true])
 }
 async function search(e:FormEvent){
  e.preventDefault();if(pending.current)return;
  check(true);fail("");
  if(Object.values(issues).some(Boolean)){expand([true,!!issues.custom||open[1],open[2],open[3]]);return}
  pending.current=true;loading(true);
  try{
    if(local){
      const f=file.current?.files?.[0];
      if(!f||!/[.](ris|txt)$/i.test(f.name)||f.size>5*1024*1024||!f.size){
        fail("Choose a non-empty RIS or RIS-formatted TXT file up to 5 MiB.");return
      }
      receive(parseRIS(await f.text(),c))
    }else if(preview)receive(await preview.search(c,new AbortController().signal))
  }catch{fail(local?"Cannot read citations. Check the RIS tags and file format.":"Search unavailable. Check the source and retry.")}
  finally{pending.current=false;loading(false)}
 }
 const selected=c.titles.length+Number(!!c.custom.trim());
 return <>
 <form noValidate onSubmit={search}>
 <fieldset disabled={busy} className={s.form}>
 <Section {...section(0,"Literature Search Criteria")}>
 <FieldGrid>
 <Select label="Source" options={providers} value={c.provider} onChange={e=>{
   const provider=e.target.value;
   update({provider,mode:providers.indexOf(provider)>1&&mode===2?modes[1]:c.mode,basis:provider!==providers[0]?dates[0]:c.basis});
   fail("")
 }}/>
 <Select label="Search by" options={modes} value={c.mode} disabledOptions={providers.indexOf(c.provider)>1?[modes[2]]:[]} onChange={e=>update({mode:e.target.value})}/>
 <WideField>{field("term",labels[mode])}</WideField>
 {mode<2&&<WideField>{field("keywords","Additional keywords (AND)")}</WideField>}
 <WideField><Select label="Date field" value={c.basis} options={dates} disabledOptions={c.provider===providers[0]?[]:[dates[1]]} onChange={e=>update({basis:e.target.value})}/></WideField>
 {field("from","From")}{field("to","To")}
 <Select label="Range" options={ranges} value={c.range} onChange={e=>{
   const range=e.target.value,days=parseInt(range.split(" ")[1]);
   const now=new Date(),iso=(d:Date)=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
   if(days){const to=iso(now);now.setDate(now.getDate()-days+1);update({range,from:iso(now),to})}
   else update(range===ranges[0]?{range,from:"",to:""}:{range})
 }}/>
 {local?<WideField><Input id="citation" ref={file} type="file" label="Local RIS or TXT · 5 MiB max" required accept=".ris,.txt"
 error={failure} onChange={()=>fail("")}/></WideField>:<Select label="Language" options={languages} value={c.language} onChange={e=>update({language:e.target.value})}/>}
 </FieldGrid></Section>
 {!local&&<Section {...section(1,"Journal & Source Selection",selected?selected+" selected":"All indexed titles · 12 India presets + custom")}>
 <FieldToolbar><Button variant="secondary" onClick={()=>update({titles:journals,custom:""})}>Choose 12 India-focused titles</Button>
 <Button variant="ghost" onClick={()=>update({titles:[],custom:""})}>Clear journal filters</Button>
 <FieldHint>Titles are combined with OR. Index coverage varies.</FieldHint></FieldToolbar>
 <Options label="Find journal presets" items={journals} selected={c.titles} change={titles=>update({titles})}/>
 {field("custom","Other journal · exact title or PubMed ISSN")}
 </Section>}
 <Section {...section(2,"Review Search String")}>
 <OperationalMeta>Local query preview · server execution unconfirmed</OperationalMeta>
 <output className={s.query}>{query}</output>
 <Button variant="ghost" onClick={async()=>{try{await navigator.clipboard.writeText(query);copy("Copied")}catch{copy("Select and copy the expression above.")}}}>Copy query</Button>{copied}
 {issues.custom&&<Notice>{issues.custom}</Notice>}
 </Section>
 {validate&&<ValidationSummary errors={issues}/>}
 {validate&&Object.values(issues).filter(Boolean).length===1&&<Notice>{Object.values(issues).find(Boolean)}</Notice>}
 {failure&&<Notice>{failure}</Notice>}
 <FieldToolbar>
 <FieldHint>{local?"Local search only. Use Keywords for a source ID. Dates require complete citation dates.":preview?null:"Index searches unavailable pending workspace isolation and filter support."}</FieldHint>
 {preview&&!local&&<Button variant="secondary" onClick={()=>receive({rows:preview.samples(),reports:["Synthetic results · 4 loaded · no external search"]})}>Load sample results</Button>}
 <Button variant="ghost" onClick={()=>{set(initial);check(false);fail("");copy("");onResults({rows:[],reports:[]});expand([true,false,false,false]);if(file.current)file.current.value=""}}>Clear</Button>
 <Button type="submit" disabled={!preview&&!local} pending={busy?"Searching…":undefined}>Search articles →</Button>
 </FieldToolbar>
 </fieldset>
 </form>
 {busy&&<Loading>Searching selected sources…</Loading>}
 <Section {...section(3,"Manual Search Results",String(count))}>{children}</Section>
 </>
}

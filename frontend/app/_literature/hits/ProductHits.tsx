"use client";
import {useMemo,useState,useRef,useSyncExternalStore} from "react";
import {Button} from "@/components/ui/primitives/Button";
import {Notice} from "@/components/ui/feedback/Feedback";
import {Input} from "@/components/ui/forms/Fields";
import {Section,Select,Dialog,Tag,Split} from "@/components/ui/operational/Controls";
import {Grid,type Column,type Command} from "@/components/ui/operational/Grid";
import {Search} from "./Search";
import {Evidence,type View} from "./Evidence";
import {access,requests,stages,type Article,type SearchResult,type Preview,type Operation} from "./model";
import s from "./hits.module.css";

type Area="manual"|"duplicate"|"work";
const fields=["All fields","Article title","DOI","PMID","Source record ID","Authors","Primary author","Journal","Product","Publication year"];
const scopes=["Current + archived","Today","Current","Archived"];
const filters=["All stages",...stages],origins=["All origins","Manual","Scheduled"];
function columns(area:Area,opened:boolean,narrow:boolean):Column<Article>[]{
 const work=area==="work",compact=opened||narrow;
 const col=(label:string,text:(a:Article)=>string|undefined,width=125,pin=false,render?:Column<Article>["render"]):Column<Article>=>({
  label,key:label,text:a=>text(a)||"—",width,pin,render,sortable:label==="Article title"||label==="DOI"
 });
 const common=[col("Article title",a=>a.title,compact?190:280,true),
 col("Source / journal",a=>[a.source,a.journal].join(" · "),compact?100:140,work,a=><><Tag>{a.source}</Tag>{a.journal}</>),
 col("DOI",a=>a.doi,130,work&&!compact),
 col("PMID / Source ID",a=>[...new Set([a.pmid,a.sid].filter(Boolean))].join(" / "),120,work&&!compact),
 col("Authors",a=>a.authors.join(" · ")),col("Primary author",a=>a.authors[0])];
 if(!work)return [...common,...(area==="manual"?[col("Transfer",a=>a.sent?"Sent":"Not sent")]:
 [col("Record scope",a=>a.archived?"Archived":"Current"),col("Stage",a=>a.stage)])];
 return [...common,col("Country of incidence",a=>a.countries?.join(", ")||"Unknown"),col("Primary product",a=>a.product||"Unknown"),
 col("Full text",a=>a.access||"Unknown"),col("FTA",a=>a.fta),
 col("Owner",a=>a.owner,125,false,a=><Tag tone="neutral">{a.owner||"Not reported"}</Tag>),
 col("Hits QC",a=>a.qc,125,false,a=><Tag tone={a.qc==="Exception"||a.qc==="Held"||a.qc==="Processing failure"?"warning":a.qc==="Completed"?"done":"info"}>{a.qc||"Unknown"}</Tag>),
 col("Next stage",a=>a.stage==="AI initial screening"?a.stage:"—")];
}
function Results({area,rows,side,commands,selection,resetKey,message,close}:{
 area:Area;rows:Article[];side?:React.ReactNode;commands:(a:Article)=>Command[];
 selection?:React.ComponentProps<typeof Grid<Article>>["selection"];resetKey?:string;message:React.ReactNode;close:()=>void
}){
 const [sort,order]=useState({key:"",desc:false});
 const narrow=useNarrow();
 const opened=!!side;
 const cols=useMemo(()=>columns(area,opened,narrow),[area,opened,narrow]);
 const ordered=useMemo(()=>{
  const column=cols.find(c=>c.key===sort.key);
  return column?[...rows].sort((a,b)=>(sort.desc?-1:1)*column.text(a).localeCompare(column.text(b))||a.id.localeCompare(b.id)):rows
 },[rows,cols,sort]);
 return <Split label="Source evidence" side={side} close={close}>
  <Grid label={area==="manual"?"Manual articles":area==="work"?"Hits Worklist":"Duplicate candidates"} columns={cols}
   rows={ordered} {...{commands,selection,message,resetKey}} sort={{...sort,change:key=>order({key,desc:key===sort.key&&!sort.desc})}}/>
 </Split>
}

const media="(max-width:850px)";
function subscribe(cb:()=>void){const q=matchMedia(media);q.addEventListener("change",cb);return ()=>q.removeEventListener("change",cb)}
function useNarrow(){return useSyncExternalStore(subscribe,()=>matchMedia(media).matches,()=>false)}

type Panel={area:Area;row:Article;view:View};
type Modal={kind:"assign"|"update";area:Area;rows:Article[]};
const defaults={search:"",stage:filters[0],origin:origins[0],owner:"All owners"};
export function ProductHits({preview}:{preview?:Preview}){
 const [open,setOpen]=useState<Record<string,boolean>>({"1":true,"2":false,"2.1":true,"2.2":true,"3":true});
 const [records,store]=useState(preview?.rows??[]);
 const [manual,results]=useState<SearchResult>({rows:[],reports:[]});
 const [selected,mark]=useState(new Set<string>());
 const [field,choose]=useState(fields[0]),[scope,range]=useState(scopes[0]),[term,find]=useState("");
 const [candidates,list]=useState<Article[]>();
 const [source,compare]=useState<Article>();
 const [filter,change]=useState(defaults);
 const [panel,show]=useState<Panel>();
 const [modal,dialog]=useState<Modal>();
 const [busy,loading]=useState(false);
 const lock=useRef(false);
 const [error,fail]=useState(""),[note,inform]=useState("");
 const reviewers=preview?.reviewers??[];
 const closePanel=()=>show(undefined);
 const chosen=manual.rows.filter(x=>selected.has(x.id)&&!x.sent);
 const visible=useMemo(()=>records.filter(a=>
  (filter.stage===filters[0]||a.stage===filter.stage)&&(filter.origin===origins[0]||a.origin===filter.origin)&&
  (filter.owner===defaults.owner||filter.owner===a.owner)&&(!filter.search.trim()||
   [a.title,a.doi,a.pmid,a.sid,a.product,a.source,a.journal,a.year,a.owner,...a.authors,...a.countries??[]].join(" ").toLowerCase().includes(filter.search.trim().toLowerCase()))
 ),[records,filter]);
 function section(number:string,title:string,summary?:string){
  return {number,title,summary,open:open[number],toggle:()=>setOpen({...open,[number]:!open[number]})}
 }
 function duplicate(a?:Article){
  if(!preview)return;
  const value=a?.title??term.trim();
  if(!value)return;
  compare(a);
  if(a){find(value);choose(fields[0]);range(scopes[0])}
  list(preview.candidates(records,a?fields[0]:field,value,a?scopes[0]:scope,a));
  setOpen({...open,"2":true,"2.1":true,"2.2":true});show(undefined);
  requestAnimationFrame(()=>document.querySelector('section[aria-label="Duplicate Search Results"]')?.scrollIntoView({block:"nearest"}))
 }
 async function submit(op:Operation){
  if(!preview||lock.current)return;
  lock.current=true;loading(true);fail("");inform("");
  try{
   const result=await preview.submit(op,records);
   const updates=new Map(result.updated.map(a=>[a.id,a]));
   if(op.kind==="transfer"){
     store(old=>[...result.updated,...old]);setOpen(old=>({...old,"3":true}));
     results(old=>({...old,rows:old.rows.map(a=>updates.has(a.id)?{...a,sent:true}:a)}));
     mark(old=>new Set([...old].filter(id=>!updates.has(id))));
   }else{
     store(old=>old.map(a=>updates.get(a.id)??a));
     list(old=>old?.map(a=>updates.get(a.id)??a));
   }
   show(old=>old&&updates.has(old.row.id)?{...old,row:updates.get(old.row.id)!,view:old.view==="Review Hits QC"?"View Article Details":old.view}:old);
   inform(!result.updated.length?"":"Preview only · "+result.updated.length+(op.kind==="transfer"?" transferred to processing":" updated")+" · changes are temporary.");
   if(result.failed.length){
     fail(result.failed.map(f=>f.reason).join(" · "));
     const failed=new Set(result.failed.map(f=>f.id));
     dialog(current=>current?{...current,rows:current.rows.filter(a=>failed.has(a.id))}:undefined);
   }
   else dialog(undefined);
  }catch{fail("Preview update failed. Review ownership and the latest record version before retrying.")}
  finally{lock.current=false;loading(false)}
 }
 function transfer(rows:Article[],owner?:string){return submit({kind:"transfer",rows,owner})}
 function commands(area:Area,a:Article):Command[]{
  function view(view:View){return {label:view,run:()=>{fail("");show({view,area,row:a})}}}
  const base:Command[]=[view("View Abstract"),view("View Article Details"),view("View Full Text")];
  if(area==="duplicate")return base;
  base.push({label:"Check duplicate",group:"compare",run:()=>duplicate(a),reason:preview?undefined:"Workspace-scoped lookup unavailable"});
  const manual=area==="manual";
  const reason=!preview?"Authorized submission unavailable":busy?"Update pending":a.restricted?"Restricted for this reviewer":
   manual?(a.sent?"Already sent":undefined):a.stage==="Processing"?"Processing":a.stage==="AI initial screening"?"Review closed":undefined;
  const action=(label:string,run:()=>void,why=reason)=>base.push({label,run,reason:why,group:"write"});
  if(manual)action("Send to Hits Worklist",()=>transfer([a]));
  action("Self-assign",()=>manual?transfer([a],"Me"):submit({kind:"assign",row:a,owner:"Me"}));
  action("Assign to user",()=>dialog({kind:"assign",area,rows:[a]}));
  if(!manual){
    action("Update full text / FTA",()=>dialog({kind:"update",area,rows:[a]}));
    action("Review Hits QC",view("Review Hits QC").run,reason||(a.qc==="Processing failure"?"Resolve the processing failure first":undefined))
  }
  return base
 }
 function grid(area:Area,rows:Article[],message:string){
  const active=panel?.area===area?panel:undefined;
  return <Results {...{area,rows,message}} close={closePanel} commands={a=>commands(area,a)}
   resetKey={area==="work"?JSON.stringify(filter):rows[0]?.id}
   selection={area==="manual"?{ids:selected,change:mark,eligible:a=>!a.sent}:undefined}
   side={active&&<Evidence key={active.row.id+active.view+active.row.version} row={active.row} view={active.view}
    compare={area==="duplicate"?source:undefined} {...{preview,submit,busy,error}}/>}/>
 }
 const disable=!preview||busy||!chosen.length;
 return <div className={s.page}>
 {note&&<div role="status">{note}</div>}{!modal&&error&&<Notice>{error}</Notice>}
 <Section {...section("1","Manual Literature Search")}>
 <Search preview={preview} count={manual.rows.length} onResults={x=>{results(x);mark(new Set());if(panel?.area==="manual")show(undefined);inform("");fail("")}}>
 {manual.reports.map(x=><div role="status" key={x}>{x}</div>)}
 <div className={s.bar}>
 <b>{chosen.length} selected</b>
 <Button disabled={disable} onClick={()=>transfer(chosen)}>Send to Hits Worklist</Button>
 <Button disabled={disable} variant="secondary" onClick={()=>transfer(chosen,"Me")}>Self-assign</Button>
 <Button disabled={disable} variant="secondary" onClick={()=>dialog({kind:"assign",rows:chosen,area:"manual"})}>Assign to user</Button>
 <Button disabled={disable||chosen.length!==1} variant="ghost" onClick={()=>duplicate(chosen[0])}>Check duplicate</Button>
 <Button variant="ghost" disabled={!chosen.length} onClick={()=>mark(new Set())}>Clear selection</Button>
 <span className={s.hint}>{preview?"Assignment also sends to processing":"Transfer and assignment unavailable pending authorized handoff."}</span>
 </div>
 {grid("manual",manual.rows,manual.reports.length?"No matching records.":"No search performed.")}
 </Search></Section>
 <Section {...section("2","Duplicate Search")}>
 <Section {...section("2.1","Duplicate Search Criteria")}>
 <form className={s.bar} onSubmit={e=>{e.preventDefault();duplicate()}}>
 <Select label="Duplicate field" value={field} options={fields} onChange={e=>choose(e.target.value)}/>
 <Input label="Search current and archived records" required placeholder={field==="Source record ID"?"Source:ID or ID":"Title or identifier"} id="duplicate" value={term} onChange={e=>find(e.target.value)}/>
 <Select label="Record scope" value={scope} options={scopes} onChange={e=>range(e.target.value)}/>
 <Button type="submit" disabled={!preview||!term.trim()}>Find candidates</Button>
 <span className={s.hint}>{preview?"Today uses preview workspace time (UTC). Candidates require comparison.":"Workspace-scoped archive search unavailable."}</span>
 </form></Section>
 <Section {...section("2.2","Duplicate Search Results",candidates?candidates.length+" candidates":"")}>
 {grid("duplicate",candidates??[],candidates?"No matching candidates.":"Enter criteria or check an article.")}
 </Section></Section>
 <Section {...section("3","Hits Worklist",preview?visible.length+" of "+records.length:"Unavailable")}>
 <div className={s.bar}>
 <Input id="hits-query" label="Find hits" type="search" placeholder="Find article, DOI, product…" disabled={!preview} value={filter.search} onChange={e=>change({...filter,search:e.target.value})}/>
 <Select label="Workflow stage" options={filters} disabled={!preview} value={filter.stage} onChange={e=>change({...filter,stage:e.target.value})}/>
 <Select label="Retrieval origin" options={origins} disabled={!preview} value={filter.origin} onChange={e=>change({...filter,origin:e.target.value})}/>
 <Select label="Owner" options={[defaults.owner,"Me","Unassigned",...reviewers]} disabled={!preview} value={filter.owner} onChange={e=>change({...filter,owner:e.target.value})}/>
 </div>
 <div className={s.work}>{grid("work",visible,preview?"No matching records.":"Worklist unavailable. Authorized complete retrieval and clinical metadata are pending.")}</div>
 <div className={s.bar}><span className={s.hint}>{preview?visible.length+" records · filtering the complete preview":"Operational filtering unavailable"}</span>Right-click or ••• for actions · Click row to select only</div>
 </Section>
 {modal&&<Dialog title={modal.kind==="assign"?"Assign to reviewer":"Update full text / FTA"} close={()=>{if(!busy)dialog(undefined)}}>
 <form onSubmit={e=>{
  e.preventDefault();const data=new FormData(e.currentTarget),row=modal.rows[0],owner=String(data.get("reviewer"));
  if(modal.kind==="assign"){
    if(modal.area==="manual")transfer(modal.rows.filter(a=>!manual.rows.find(r=>r.id===a.id)?.sent),owner);
    else submit({kind:"assign",row,owner})
  }else submit({kind:"update",row,access:access.find(x=>x===data.get("access")),fta:requests.find(x=>x===data.get("fta"))})
 }}>
 <p>{modal.rows.length===1?modal.rows[0].title:modal.rows.length+" selected records"}</p>
 {modal.kind==="assign"?<Select name="reviewer" label="Reviewer" options={["Me",...reviewers]}/>:<>
 <Select name="access" label="Full text access" options={access} defaultValue={modal.rows[0].access}/>
 <Select name="fta" label="Full text request" options={requests} defaultValue={modal.rows[0].fta}/></>}
 <p>Preview only · no requests or changes will be sent.</p>
 {error&&<Notice>{error}</Notice>}
 <Button type="submit" pending={busy?"Updating…":undefined}>{modal.kind==="assign"?"Assign":"Update preview"}</Button>
 </form></Dialog>}
 </div>
}

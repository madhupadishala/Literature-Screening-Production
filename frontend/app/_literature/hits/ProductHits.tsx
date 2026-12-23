"use client";
import {useTranslation, type MessageKey} from "@/lib/i18n";
import {useEffect,useMemo,useState,useRef,useSyncExternalStore,useId,type ReactNode} from "react";
import {Button} from "@/components/ui/primitives/Button";
import {Notice} from "@/components/ui/feedback/Feedback";
import {Input} from "@/components/ui/forms/Fields";
import {Select,Dialog,Tag,Split} from "@/components/ui/operational/Controls";
import {Grid,type Column,type Command} from "@/components/ui/operational/Grid";
import {Search} from "./Search";
import {Evidence,type View} from "./Evidence";
import {access,requests,stages,type Article,type SearchResult,type HitsPort,type Operation,type Preview} from "./model";
import s from "./hits.module.css";
import shared from "@/components/ui/operational/operations.module.css";
import {SectionRibbon} from "@/components/ui/operational/SectionRibbon";
import {FieldToolbar,FieldToolbarForm,FieldHint} from "@/components/ui/operational/FieldLayout";
import {OperationalBody,OperationalLabel,OperationalMeta} from "@/components/ui/operational/OperationalTypography";

function Section({number,title,summary,open,toggle,children}:{number:string;title:string;summary?:string;open:boolean;toggle:()=>void;children:ReactNode}){
 const id=useId();
 return <section aria-label={title} className={shared.section} data-child={number.includes(".")}>
 <SectionRibbon {...{number,title,summary,open,toggle}} controls={id}/>
 <div id={id} hidden={!open} className={shared.body}>{children}</div>
 </section>;
}

const labelKeys: Record<string,MessageKey> = {"Article title":"hits.label1","DOI":"hits.label2","PMID":"hits.label3","Authors":"hits.label4","Primary author":"hits.label5","Journal":"hits.label6","Product":"hits.label7","Publication year":"hits.label8","Source / journal":"hits.label9","PMID / Source ID":"hits.label10","Transfer":"hits.label11","Sent":"hits.label12","Not sent":"hits.label13","Record scope":"hits.label14","Stage":"hits.label15","Country of incidence":"hits.label16","Unknown":"hits.label17","Primary product":"hits.label18","Full text":"hits.label19","FTA":"hits.label20","Owner":"hits.label21","Not reported":"hits.label22","Hits QC":"hits.label23","Next stage":"hits.label24","Source evidence":"hits.label25","Manual articles":"hits.label26","Hits Worklist":"hits.label27","Duplicate candidates":"hits.label28","Duplicate Search Results":"hits.label29","Update failed. Review ownership and the latest record version before retrying.":"hits.label30","Check duplicate":"hits.label31","Workspace-scoped lookup unavailable":"hits.label32","Authorized submission unavailable":"hits.label33","Update pending":"hits.label34","Restricted for this reviewer":"hits.label35","Already sent":"hits.label36","Review closed":"hits.label37","Send to Hits Worklist":"hits.label38","Self-assign":"hits.label39","Assign to user":"hits.label40","Update full text / FTA":"hits.label41","Resolve the processing failure first":"hits.label42","Manual Literature Search":"hits.label43","Assignment also sends to processing":"hits.label44","Transfer and assignment unavailable pending authorized handoff.":"hits.label45","No matching records.":"hits.label46","No search performed.":"hits.label47","Duplicate Search":"hits.label48","Duplicate Search Criteria":"hits.label49","Duplicate field":"hits.label50","Search current and archived records":"hits.label51","Source:ID or ID":"hits.label52","Title or identifier":"hits.label53","Candidates require comparison.":"hits.label54","Workspace-scoped archive search unavailable.":"hits.label55","No matching candidates.":"hits.label56","Enter criteria or check an article.":"hits.label57","Unavailable":"hits.label58","Find hits":"hits.label59","Find article, DOI, product…":"hits.label60","Workflow stage":"hits.label61","Retrieval origin":"hits.label62","Worklist unavailable. Authorized complete retrieval and clinical metadata are pending.":"hits.label63","Operational filtering unavailable":"hits.label64","Assign to reviewer":"hits.label65","Reviewer":"hits.label66","Full text access":"hits.label67","Full text request":"hits.label68","Updating…":"hits.label69","Assign":"hits.label70","Update":"hits.label71","Archived":"hits.label72","Current":"hits.label73","View Abstract":"hits.label74","View Article Details":"hits.label75","View Full Text":"hits.label76","Review Hits QC":"hits.label77","Source record ID":"hits.label78","All fields":"hits.label79","Current + archived":"hits.label80","Today":"hits.label81","All stages":"hits.label82","All origins":"hits.label83","All owners":"hits.label84","Manual":"hits.label85","Scheduled":"hits.label86","Me":"hits.label87","Unassigned":"hits.label88","Processing":"hits.label89"};
type Area="manual"|"duplicate"|"work";
const fields=["All fields","Article title","DOI","PMID","Source record ID","Authors","Primary author","Journal","Product","Publication year"];
const scopes=["Current + archived","Today","Current","Archived"];
const filters=["All stages",...stages],origins=["All origins","Manual","Scheduled"];
function columns(area:Area,opened:boolean,narrow:boolean,t:ReturnType<typeof useTranslation>["t"]):Column<Article>[]{
 const work=area==="work",compact=opened||narrow;
 const col=(label:string,text:(a:Article)=>string|undefined,width=125,pin=false,render?:Column<Article>["render"]):Column<Article>=>({
  label:t(labelKeys[label] ?? "hits.unknown"),key:label,text:a=>text(a)||"—",width,pin,render,sortable:label==="Article title"||label==="DOI"
 });
 const common=[col("Article title",a=>a.title,compact?190:280,true),
 col("Source / journal",a=>[a.source,a.journal].join(" · "),compact?100:140,work,a=><><Tag>{a.source}</Tag>{a.journal}</>),
 col("DOI",a=>a.doi,130,work&&!compact),
 col("PMID / Source ID",a=>[...new Set([a.pmid,a.sid].filter(Boolean))].join(" / "),120,work&&!compact),
 col("Authors",a=>a.authors.join(" · ")),col("Primary author",a=>a.authors[0])];
 if(!work)return [...common,...(area==="manual"?[col("Transfer",a=>a.sent?t("hits.label12"):t("hits.label13"))]:
 [col("Record scope",a=>a.archived?"Archived":"Current"),col("Stage",a=>a.stage)])];
 return [...common,col("Country of incidence",a=>a.countries?.join(", ")||t("hits.label17")),col("Primary product",a=>a.product||t("hits.label17")),
 col("Full text",a=>a.access||t("hits.label17")),col("FTA",a=>a.fta),
 col("Owner",a=>a.owner,125,false,a=><Tag tone="neutral">{a.owner||t("hits.label22")}</Tag>),
 col("Hits QC",a=>a.qc,125,false,a=><Tag tone={a.qc==="Exception"||a.qc==="Held"||a.qc==="Processing failure"?"warning":a.qc==="Completed"?"done":"info"}>{a.qc||t("hits.label17")}</Tag>),
 col("Next stage",a=>a.stage==="AI initial screening"?a.stage:"—")];
}
function Results({area,rows,side,commands,selection,resetKey,message,close}:{
 area:Area;rows:Article[];side?:React.ReactNode;commands:(a:Article)=>Command[];
 selection?:React.ComponentProps<typeof Grid<Article>>["selection"];resetKey?:string;message:React.ReactNode;close:()=>void
}){
 const {t}=useTranslation();
 const [sort,order]=useState({key:"",desc:false});
 const narrow=useNarrow();
 const opened=!!side;
 const cols=useMemo(()=>columns(area,opened,narrow,t),[area,opened,narrow,t]);
 const ordered=useMemo(()=>{
  const column=cols.find(c=>c.key===sort.key);
  return column?[...rows].sort((a,b)=>(sort.desc?-1:1)*column.text(a).localeCompare(column.text(b))||a.id.localeCompare(b.id)):rows
 },[rows,cols,sort]);
 return <Split label={t("hits.label25")} side={side} close={close}>
  <Grid label={area==="manual"?t("hits.label26"):area==="work"?t("hits.label27"):t("hits.label28")} columns={cols}
   rows={ordered} {...{commands,selection,message,resetKey}} sort={{...sort,change:key=>order({key,desc:key===sort.key&&!sort.desc})}}/>
 </Split>
}

const media="(max-width:850px)";
function subscribe(cb:()=>void){const q=matchMedia(media);q.addEventListener("change",cb);return ()=>q.removeEventListener("change",cb)}
function useNarrow(){return useSyncExternalStore(subscribe,()=>matchMedia(media).matches,()=>false)}

type Panel={area:Area;row:Article;view:View};
type Modal={kind:"assign"|"update";area:Area;rows:Article[]};
const defaults={search:"",stage:filters[0],origin:origins[0],owner:"All owners"};
export interface AuthorizedHitsData {
 rows: Article[]; reviewers: string[];
 evidence: HitsPort["evidence"]; submit: HitsPort["submit"];
 candidates: (field:string,term:string,scope:string,source?:Article)=>Promise<Article[]>;
}
export function ProductHits({data:authorized,preview}:{data?:AuthorizedHitsData;preview?:Preview}){
 const {t}=useTranslation();
 const [previewRows,setPreviewRows]=useState<Article[]>(preview?.rows??[]);
 const data=useMemo<AuthorizedHitsData|undefined>(()=>preview?{rows:previewRows,reviewers:preview.reviewers,evidence:preview.evidence,candidates:async(field,term,scope,source)=>preview.candidates(previewRows,field,term,scope,source),submit:async op=>{const outcome=await preview.submit(op,previewRows);const updates=new Map(outcome.updated.map(row=>[row.id,row]));setPreviewRows(old=>op.kind==="transfer"?[...outcome.updated,...old]:old.map(row=>updates.get(row.id)??row));return outcome;}}:authorized,[preview,previewRows,authorized]);
 const [open,setOpen]=useState<Record<string,boolean>>({"1":true,"2":false,"2.1":true,"2.2":true,"3":true});
 const [records,store]=useState<(Article & {mine?:boolean})[]>(data?.rows??[]);
 const [readState,setReadState]=useState<"loading"|"ready"|"error">(data?"ready":"loading");
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  if(data){store(data.rows);setReadState("ready");return;}
  const controller=new AbortController();
  store([]);setReadState("loading");
  async function load(){
   const all=new Map<string,Article & {mine?:boolean}>();
   let offset:number|null=0;
   while(offset!==null){
    const response: Response=await fetch("/api/literature/hits?limit=250&offset="+offset,{signal:controller.signal,credentials:"same-origin",cache:"no-store"});
    if(!response.ok)throw new Error("Worklist request failed");
    const body=await response.json();
    if(body.success!==true||!Array.isArray(body.data?.rows))throw new Error("Invalid worklist response");
    for(const row of body.data.rows){
     if(typeof row.id!=="string"||typeof row.title!=="string"||!Array.isArray(row.authors))throw new Error("Invalid worklist row");
     all.set(row.id,row);
    }
    const next: number | null=body.data.next;
    if(next!==null&&(!Number.isSafeInteger(next)||next<=offset))throw new Error("Invalid pagination");
    offset=next;
   }
   if(!controller.signal.aborted){store([...all.values()]);setReadState("ready");}
  }
  load().catch(()=>{if(!controller.signal.aborted){store([]);setReadState("error");}});
  return ()=>controller.abort();
 },[data,retry]);
 const workReady=readState==="ready";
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
 const reviewers=data?.reviewers??[];
 const owners=[...new Set(records.flatMap(a=>a.owner?[a.owner]:[]))];
 const closePanel=()=>show(undefined);
 const chosen=manual.rows.filter(x=>selected.has(x.id)&&!x.sent);
 const visible=useMemo(()=>records.filter(a=>
  (filter.stage===filters[0]||a.stage===filter.stage)&&(filter.origin===origins[0]||a.origin===filter.origin)&&
  (filter.owner===defaults.owner||(filter.owner==="Me"?(a.mine===true||(!!preview&&a.owner==="Me")):filter.owner==="Unassigned"?(!a.owner|| (!!preview&&a.owner==="Unassigned")):filter.owner===a.owner))&&(!filter.search.trim()||
   [a.title,a.doi,a.pmid,a.sid,a.product,a.source,a.journal,a.year,a.owner,...a.authors,...a.countries??[]].join(" ").toLowerCase().includes(filter.search.trim().toLowerCase()))
 ),[records,filter,preview]);
 function section(number:string,title:string,summary?:string){
  return {number,title,summary,open:open[number],toggle:()=>setOpen({...open,[number]:!open[number]})}
 }
 async function duplicate(a?:Article){
  if(!data)return;
  const value=a?.title??term.trim();
  if(!value)return;
  compare(a);
  if(a){find(value);choose(fields[0]);range(scopes[0])}
  try { list(await data.candidates(a?fields[0]:field,value,a?scopes[0]:scope,a)); } catch { fail(t("hits.lookupFailed")); return; }
  setOpen({...open,"2":true,"2.1":true,"2.2":true});show(undefined);
  requestAnimationFrame(()=>Array.from(document.querySelectorAll("section[aria-label]")).find(el=>el.getAttribute("aria-label")===t("hits.label29"))?.scrollIntoView({block:"nearest"}))
 }
 async function submit(op:Operation){
  if(!data||lock.current)return;
  lock.current=true;loading(true);fail("");inform("");
  try{
   const result=await data.submit(op);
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
   inform(!result.updated.length?"":t("hits.updated",{count:result.updated.length}));
   if(result.failed.length){
     fail(result.failed.map(f=>f.reason).join(" · "));
     const failed=new Set(result.failed.map(f=>f.id));
     dialog(current=>current?{...current,rows:current.rows.filter(a=>failed.has(a.id))}:undefined);
   }
   else dialog(undefined);
  }catch{fail(t("hits.label30"))}
  finally{lock.current=false;loading(false)}
 }
 function transfer(rows:Article[],owner?:string){return submit({kind:"transfer",rows,owner})}
 function commands(area:Area,a:Article):Command[]{
  function view(view:View){return {label:t(labelKeys[view]),run:()=>{fail("");show({view,area,row:a})}}}
  const base:Command[]=[view("View Abstract"),view("View Article Details"),view("View Full Text")];
  if(area==="duplicate")return base;
  base.push({label:t("hits.label31"),group:"compare",run:()=>duplicate(a),reason:data?undefined:t("hits.label32")});
  const manual=area==="manual";
  const reason=!data?t("hits.label33"):busy?t("hits.label34"):a.restricted?t("hits.label35"):
   manual?(a.sent?t("hits.label36"):undefined):a.stage==="Processing"?"Processing":a.stage==="AI initial screening"?t("hits.label37"):undefined;
  const action=(label:string,run:()=>void,why=reason)=>base.push({label,run,reason:why,group:"write"});
  if(manual)action(t("hits.label38"),()=>transfer([a]));
  action(t("hits.label39"),()=>manual?transfer([a],"Me"):submit({kind:"assign",row:a,owner:"Me"}));
  action(t("hits.label40"),()=>dialog({kind:"assign",area,rows:[a]}));
  if(!manual){
    action(t("hits.label41"),()=>dialog({kind:"update",area,rows:[a]}));
    action(t("hits.label77"),view("Review Hits QC").run,reason||(a.qc==="Processing failure"?t("hits.label42"):undefined))
  }
  return base
 }
 function grid(area:Area,rows:Article[],message:string){
  const active=panel?.area===area?panel:undefined;
  return <Results {...{area,rows,message}} close={closePanel} commands={a=>commands(area,a)}
   resetKey={area==="work"?JSON.stringify(filter):rows[0]?.id}
   selection={area==="manual"?{ids:selected,change:mark,eligible:a=>!a.sent}:undefined}
   side={active&&<Evidence key={active.row.id+active.view+active.row.version} row={active.row} view={active.view}
    compare={area==="duplicate"?source:undefined} {...{data,submit,busy,error}}/>}/>
 }
 const disable=!data||busy||!chosen.length;
 return <div className={s.page}>
 {note&&<div role="status">{note}</div>}{!modal&&error&&<Notice>{error}</Notice>}
 <Section {...section("1",t("hits.label43"))}>
 <Search preview={preview} count={manual.rows.length} onResults={x=>{results(x);mark(new Set());if(panel?.area==="manual")show(undefined);inform("");fail("")}}>
 {manual.reports.map(x=><div role="status" key={x}>{x}</div>)}
 <FieldToolbar>
 <OperationalLabel>{t("hits.selected",{count:chosen.length})}</OperationalLabel>
 <Button disabled={disable} onClick={()=>transfer(chosen)}>{t("hits.label38")}</Button>
 <Button disabled={disable} variant="secondary" onClick={()=>transfer(chosen,"Me")}>{t("hits.label39")}</Button>
 <Button disabled={disable} variant="secondary" onClick={()=>dialog({kind:"assign",rows:chosen,area:"manual"})}>{t("hits.label40")}</Button>
 <Button disabled={disable||chosen.length!==1} variant="ghost" onClick={()=>duplicate(chosen[0])}>{t("hits.label31")}</Button>
 <Button variant="ghost" disabled={!chosen.length} onClick={()=>mark(new Set())}>Clear selection</Button>
 <FieldHint>{data?t("hits.label44"):t("hits.label45")}</FieldHint>
 </FieldToolbar>
 {grid("manual",manual.rows,manual.reports.length?t("hits.label46"):t("hits.label47"))}
 </Search></Section>
 <Section {...section("2",t("hits.label48"))}>
 <Section {...section("2.1",t("hits.label49"))}>
 <FieldToolbarForm onSubmit={e=>{e.preventDefault();duplicate()}}>
 <Select label={t("hits.label50")} value={field} options={fields} onChange={e=>choose(e.target.value)}/>
 <Input label={t("hits.label51")} required placeholder={field==="Source record ID"?t("hits.label52"):t("hits.label53")} id="duplicate" value={term} onChange={e=>find(e.target.value)}/>
 <Select label={t("hits.label14")} value={scope} options={scopes} onChange={e=>range(e.target.value)}/>
 <Button type="submit" disabled={!data||!term.trim()}>Find candidates</Button>
 <FieldHint>{data?t("hits.label54"):t("hits.label55")}</FieldHint>
 </FieldToolbarForm></Section>
 <Section {...section("2.2",t("hits.label29"),candidates?t("hits.candidates",{count:candidates.length}):"")}>
 {grid("duplicate",candidates??[],candidates?t("hits.label56"):t("hits.label57"))}
 </Section></Section>
 <Section {...section("3",t("hits.label27"),workReady?t("hits.count",{shown:visible.length,total:records.length}):t("hits.label58"))}>
 <FieldToolbar>
 <Input id="hits-query" label={t("hits.label59")} type="search" placeholder={t("hits.label60")} disabled={!workReady} value={filter.search} onChange={e=>change({...filter,search:e.target.value})}/>
 <Select label={t("hits.label61")} options={filters} disabled={!data} value={filter.stage} onChange={e=>change({...filter,stage:e.target.value})}/>
 <Select label={t("hits.label62")} options={origins} disabled={!data} value={filter.origin} onChange={e=>change({...filter,origin:e.target.value})}/>
 <Select label={t("hits.label21")} options={[defaults.owner,"Me","Unassigned",...owners.filter(owner=>!preview||!["Me","Unassigned"].includes(owner))]} disabled={!data} value={filter.owner} onChange={e=>change({...filter,owner:e.target.value})}/>
 </FieldToolbar>
 {readState==="loading"?<div role="status">{t("hits.worklistLoading")}</div>:readState==="error"?<Notice>{t("hits.worklistError")} <Button onClick={()=>setRetry(n=>n+1)}>{t("hits.worklistRetry")}</Button></Notice>:<div className={s.work}>{grid("work",visible,t("hits.label46"))}</div>}
 <FieldToolbar><FieldHint>{workReady?t("hits.loaded",{count:visible.length}):t("hits.label64")}</FieldHint>{t("hits.actions")}</FieldToolbar>
 </Section>
 {modal&&<Dialog title={modal.kind==="assign"?t("hits.label65"):t("hits.label41")} close={()=>{if(!busy)dialog(undefined)}}>
 <form onSubmit={e=>{
  e.preventDefault();const data=new FormData(e.currentTarget),row=modal.rows[0],owner=String(data.get("reviewer"));
  if(modal.kind==="assign"){
    if(modal.area==="manual")transfer(modal.rows.filter(a=>!manual.rows.find(r=>r.id===a.id)?.sent),owner);
    else submit({kind:"assign",row,owner})
  }else submit({kind:"update",row,access:access.find(x=>x===data.get("access")),fta:requests.find(x=>x===data.get("fta"))})
 }}>
 <OperationalBody>{modal.rows.length===1?modal.rows[0].title:t("hits.selectedRecords",{count:modal.rows.length})}</OperationalBody>
 {modal.kind==="assign"?<Select name="reviewer" label={t("hits.label66")} options={["Me",...reviewers]}/>:<>
 <Select name="access" label={t("hits.label67")} options={access} defaultValue={modal.rows[0].access}/>
 <Select name="fta" label={t("hits.label68")} options={requests} defaultValue={modal.rows[0].fta}/></>}
 <OperationalMeta>Changes require server authorization and current record version.</OperationalMeta>
 {error&&<Notice>{error}</Notice>}
 <Button type="submit" pending={busy?t("hits.label69"):undefined}>{modal.kind==="assign"?t("hits.label70"):t("hits.label71")}</Button>
 </form></Dialog>}
 </div>
}

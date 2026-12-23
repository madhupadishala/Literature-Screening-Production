"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type ComponentProps } from "react";
import { Button } from "../primitives/Button";
import { Input, ErrorReason } from "../forms/Fields";
import s from "./operations.module.css";

export function Section({ number, title, open, toggle, children, summary, actions }: {
  number:string; title:string; open:boolean; toggle:()=>void; children:ReactNode;
  summary?:ReactNode; actions?:ReactNode;
}) {
  const id=useId();
  return <section aria-label={title} className={s.section} data-child={number.includes(".")}>
    <div className={s.ribbon}>
      <Button variant="secondary" aria-controls={id} aria-expanded={open} onClick={toggle}>
        <span aria-hidden>{open?"▾":"▸"}</span>{number}　{title}{summary && <span>{summary}</span>}
      </Button>{actions}
    </div>
    <div hidden={!open} id={id} className={s.body}>{children}</div>
  </section>;
}

export function Select({label, options, disabledOptions=[], ...props}:ComponentProps<"select"> & {
  label:string; options:readonly (string | {value:string;label:string})[]; disabledOptions?:string[];
}) {
  return <label className={s.select} data-control="select"><span className={s.controlLabel}>{label}</span>
    <select {...props} aria-label={props["aria-label"]??label}>{options.map(x=>{const value=typeof x==="string"?x:x.value;return <option key={value} value={value} disabled={disabledOptions.includes(value)}>{typeof x==="string"?x:x.label}</option>})}</select>
  </label>;
}

export function Multiline({label,error,...props}: ComponentProps<"textarea"> & {label:string;error?:string}) {
  const id=useId();
  return <div className={s.select} data-control="multiline"><label className={s.controlLabel} htmlFor={id}>{label}</label>
    <div className={s.multi}>
      <textarea {...props} id={id} aria-invalid={!!error} aria-describedby={error?id+"err":undefined}/>
      {error && <ErrorReason id={id+"err"} message={error}/>}
    </div>
  </div>;
}

export function Check({mixed, ...props}: ComponentProps<"input"> & {mixed?:boolean}) {
  return <input {...props} className={s.check} type="checkbox" ref={node=>{if(node)node.indeterminate=!!mixed}}/>;
}

export function Options({items,selected,change,label}:{
  items:readonly string[]; selected:string[]; change:(values:string[])=>void;label:string;
}) {
  const [q,search]=useState("");
  return <div>
    <Input id={useId()} label={label} type="search" value={q} onChange={e=>search(e.target.value)}/>
    <div className={s.options}>{items.filter(x=>x.toLowerCase().includes(q.toLowerCase())).map(x=>
      <label key={x}><Check checked={selected.includes(x)} onChange={e=>change(e.target.checked?
        [...selected,x]:selected.filter(i=>i!==x))}/>{x}</label>)}</div>
  </div>;
}

export function Tag({children,tone="info"}:{children:ReactNode;tone?:"info"|"warning"|"neutral"|"done"}) {
  return <span className={s.tag} data-tone={tone}>{children}</span>;
}

export function Dialog({title,children,close}:{title:string;children:ReactNode;close:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const el=ref.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog className={s.dialog} ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close()}}>
    <strong>{title}</strong>{children}<Button variant="ghost" onClick={close}>Cancel</Button>
  </dialog>;
}

export function Split({children,side,close,label,initial=35,minimum=260,maximum=65}:{
  children:ReactNode;side?:ReactNode;close:()=>void;label:string;initial?:number;minimum?:number;maximum?:number;
}) {
  const [percent,set]=useState(initial);
  const root=useRef<HTMLDivElement>(null);
  const back=useRef<HTMLButtonElement>(null);
  const opened=!!side;
  useEffect(()=>{
    if(!opened)return;
    const prior=document.activeElement;
    back.current?.focus({preventScroll:true});
    return ()=>{if(prior instanceof HTMLElement && prior.isConnected)prior.focus({preventScroll:true})};
  },[opened]);
  function resize(value:number){
    const width=root.current!.clientWidth;
    set(Math.max(100*minimum/width,Math.min(value,maximum,100*(width-minimum-8)/width)));
  }
  return <div ref={root} className={s.split} onKeyDown={e=>{
    if(e.key==="Escape"&&!e.defaultPrevented&&opened){e.preventDefault();close()}
  }}>
    <div className={s.primary}>{children}</div>
    {side && <>
      <div role="separator" tabIndex={0} aria-orientation="vertical" aria-label={"Resize "+label}
        aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={maximum} className={s.grip}
        onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={e=>{
          if(e.currentTarget.hasPointerCapture(e.pointerId)){
            const box=root.current!.getBoundingClientRect();
            resize((box.right-e.clientX)*100/box.width)
          }
        }}
        onKeyDown={e=>{
          if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();resize(percent+(e.key==="ArrowLeft"?3:-3))}
        }}>⋮</div>
      <aside className={s.side} aria-label={label} style={{flexBasis:percent+"%",minWidth:minimum,maxWidth:"min("+maximum+"%, calc(100% - "+(minimum+8)+"px))"}}>
        <div className={s.head}>{label}<Button ref={back} variant="inverse" onClick={close}>Return to grid ×</Button></div>
        {side}
      </aside>
    </>}
  </div>
}

export function CompactInput(props:ComponentProps<"input">){return <input {...props} className={s.compactInput}/>;}
export function CompactSelect({items,...props}:ComponentProps<"select">&{items:readonly string[]}){return <select {...props} className={s.compactInput}><option value="">Not assessed</option>{items.map(v=><option key={v}>{v}</option>)}</select>;}
export function CompactText(props:ComponentProps<"textarea">){return <textarea {...props} className={s.compactInput}/>;}
export function CompactDisclosure({label,summary,children}:{label:string;summary:string;children:ReactNode}){
 return <details className={s.compactDisclosure}><summary aria-label={label} title={summary}><span>{summary}</span><span className={s.disclosureChevron} aria-hidden="true"/></summary><div className={s.compactDetail}>{children}</div></details>;
}
export function CompactMultiSelect({label,values,items,disabled,change}:{label:string;values:readonly string[];items:readonly string[];disabled?:boolean;change:(v:string[])=>void}){
 const [query,setQuery]=useState("");
 const choices=[...new Set([...items,...values])].filter(v=>v.toLowerCase().includes(query.toLowerCase()));
 return <CompactDisclosure label={label} summary={values.join(", ")||"Select values"}><CompactInput aria-label={"Search "+label} value={query} disabled={disabled} onChange={e=>setQuery(e.target.value)}/><div className={s.compactChoices}>{choices.map(v=><label key={v}><Check disabled={disabled} checked={values.includes(v)} onChange={e=>change(e.target.checked?[...values,v]:values.filter(x=>x!==v))}/>{v}</label>)}</div><Button variant="secondary" disabled={disabled||!query.trim()||values.includes(query.trim())} onClick={()=>{change([...values,query.trim()]);setQuery("");}}>Add value</Button></CompactDisclosure>;
}

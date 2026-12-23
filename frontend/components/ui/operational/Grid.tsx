"use client";
import { useState,useRef,useLayoutEffect,useEffect,type ReactNode,type CSSProperties } from "react";
import {createPortal} from "react-dom";
import {Button} from "../primitives/Button";
import {Check} from "./Controls";
import s from "./grid.module.css";

export type Command={label:string;run:()=>void;reason?:string;group?:string};
type Target={x:number;y:number;trigger:HTMLElement;id:string};
function Menu({target,commands,close}:{target:Target;commands:Command[];close:()=>void}){
 const ref=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
   const menu=ref.current!;
   menu.style.left=Math.max(0,Math.min(target.x,innerWidth-menu.offsetWidth-6))+"px";
   menu.style.top=Math.max(0,Math.min(target.y,innerHeight-menu.offsetHeight-6))+"px";
   menu.querySelector("button")?.focus({preventScroll:true});
   const dismiss=(e:Event)=>{if(!menu.contains(e.target as Node))close()};
   document.addEventListener("pointerdown",dismiss);
   window.addEventListener("resize",dismiss);
   return ()=>{document.removeEventListener("pointerdown",dismiss);window.removeEventListener("resize",dismiss)};
 },[target,close]);
 return createPortal(<div ref={ref} role="menu" aria-label="Record actions" className={s.menu} onKeyDown={e=>{
   const buttons=Array.from(ref.current!.querySelectorAll("button"));
   const i=buttons.indexOf(document.activeElement as HTMLButtonElement);
   if(e.key==="Escape"||e.key==="Tab"){e.preventDefault();e.stopPropagation();close()}
   if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){
    e.preventDefault();
    buttons[e.key==="Home"?0:e.key==="End"?buttons.length-1:(i+(e.key==="ArrowUp"?-1:1)+buttons.length)%buttons.length].focus()
   }
 }}>{commands.map((a,i)=><Button key={a.label} role="menuitem" variant="ghost" tabIndex={-1}
 data-break={i>0&&commands[i-1].group!==a.group} aria-disabled={!!a.reason}
 onClick={()=>{if(!a.reason){close();a.run()}}}>{a.label}{a.reason&&<small>{a.reason}</small>}</Button>)}</div>,document.body)
}

export type Column<T>={key:string;label:string;width:number;min?:number;max?:number;pin?:boolean;
 text:(row:T)=>string;render?:(row:T)=>ReactNode;sortable?:boolean};
type Props<T>={
 label:string;rows:T[];columns:Column<T>[];commands:(r:T)=>Command[];message?:ReactNode;
 selection?:{ids:Set<string>;eligible:(r:T)=>boolean;change:(ids:Set<string>)=>void};
 sort?:{key:string;desc:boolean;change:(key:string)=>void};
 page?:{offset:number;total:number;size:number;change:(offset:number)=>void};
 activeRowId?:string;onRowSelect?:(row:T)=>void;rowSelectionDisabled?:boolean;
 resetKey?:string;rowHeight?:number;step?:number;actionsWidth?:number;
};
export function Grid<T extends {readonly id:string}>({label,rows,columns,commands,message,selection,sort,page,activeRowId,onRowSelect,rowSelectionDisabled,resetKey,rowHeight=30,step=180,actionsWidth=42}:Props<T>){
 const ref=useRef<HTMLDivElement>(null);
 const range=useRef<HTMLInputElement>(null);
 const [box,measure]=useState({w:0,h:0});
 const [start,scroll]=useState(0);
 const [focus,select]=useState("");
 function activate(row:T){if(rowSelectionDisabled)return;select(row.id);onRowSelect?.(row)}
 const [menu,popup]=useState<Target>();
 const [widths,resize]=useState<Record<string,number>>({});
 const [tip,hint]=useState<{x:number;y:number;text:string}>();
 const [touch,setTouch]=useState(false);
 useEffect(()=>{
  const media=window.matchMedia("(max-width: 48rem), (pointer: coarse)");
  const update=()=>setTouch(media.matches);
  update();media.addEventListener("change",update);
  return ()=>media.removeEventListener("change",update);
 },[]);
 const height=touch?Math.max(rowHeight,44):rowHeight;
 const end=Math.min(rows.length,start+Math.ceil(box.h/height)+12);
 const first=Math.min(start,Math.max(0,rows.length-1));
 const focusVisible=rows.slice(first,end).some(row=>row.id===focus);
 function sync(){
   const el=ref.current!,bar=range.current!;
   bar.max=String(Math.max(0,el.scrollWidth-el.clientWidth));bar.value=String(el.scrollLeft);
 }
 useLayoutEffect(()=>{
  const el=ref.current!;
  const ro=new ResizeObserver(()=>{measure({w:el.clientWidth,h:el.clientHeight});sync()});
  ro.observe(el);return ()=>ro.disconnect()
 },[]);
 useLayoutEffect(()=>{ref.current!.scrollTop=0;ref.current!.scrollLeft=0},[resetKey]);
 useLayoutEffect(()=>{sync()});
 useEffect(()=>{if(!tip)return;const clear=()=>hint(undefined);window.addEventListener("scroll",clear,true);return ()=>window.removeEventListener("scroll",clear,true)},[tip]);
 const check=selection?36:0;
 const offsets=[check];
 const layout=columns.map((c,i)=>{
  const min=c.min??80,max=c.max??600;
  let width=widths[c.key+":"+c.width]??c.width;
  if(!i&&box.w>0)width=Math.min(width,Math.max(80,box.w-actionsWidth-check-140));
  const pinned=offsets[i];const sticky=c.pin&&pinned>=0&&pinned+width<=box.w-actionsWidth-78;
  const style:CSSProperties={width,minWidth:width,maxWidth:width,...(sticky?{position:"sticky",left:pinned}:{})};
  offsets.push(sticky?pinned+width:-1);
  const adjust=(v:number)=>resize(old=>({...old,[c.key+":"+c.width]:Math.min(max,Math.max(min,v))}));
  return {c,style,width,min,max,adjust}
 });
 const eligible=selection?rows.filter(selection.eligible):[];
 const marked=eligible.filter(r=>selection?.ids.has(r.id)).length;
 const target=menu&&rows.find(x=>x.id===menu.id);
 function close(){menu?.trigger.focus({preventScroll:true});popup(undefined)}
 function open(id:string,trigger:HTMLElement,x?:number,y?:number){
  const rect=trigger.getBoundingClientRect();
  hint(undefined);select(id);popup({trigger,id,x:x??rect.left+12,y:y??rect.bottom})
 }
 function describe(el:HTMLElement,text:string){
   if(el.scrollWidth<=el.clientWidth)return;
   const rect=el.getBoundingClientRect();
   hint({text,x:Math.max(0,Math.min(innerWidth-320,rect.x)),y:rect.bottom<innerHeight/2?rect.bottom:rect.top})
 }
 const total=layout.reduce((n,v)=>n+v.width,check+actionsWidth);
 const span=columns.length+1+Number(!!selection);
 const spacer=(n:number)=>n>0?<tr aria-hidden><td colSpan={span} style={{height:n*height,padding:0,border:0}}/></tr>:null;
 return <>
 <div ref={ref} className={s.grid} tabIndex={0} role="region" aria-label={label}
 style={{"--rh":height+"px","--aw":actionsWidth+"px"} as CSSProperties}
 onScroll={e=>{scroll(Math.max(0,Math.floor(e.currentTarget.scrollTop/height)-5));sync();hint(undefined);popup(undefined)}}>
 <table aria-label={label} aria-rowcount={(page?.total??rows.length)+1} style={{width:total}}>
 <thead><tr>{selection&&<th className={s.mark}><Check aria-label="Select all remaining results" disabled={!eligible.length}
 checked={!!marked&&marked===eligible.length} mixed={marked>0&&marked<eligible.length}
 onChange={e=>selection.change(new Set(e.target.checked?eligible.map(r=>r.id):[]))}/></th>}
 {layout.map(({c,style,width,min,max,adjust})=><th key={c.key} style={style}
 title={c.label} aria-sort={sort?.key===c.key?(sort.desc?"descending":"ascending"):undefined}>
 {sort&&c.sortable?<Button variant="icon" onClick={()=>sort.change(c.key)}>{c.label}{sort.key===c.key?(sort.desc?" ↓":" ↑"):""}</Button>:c.label}
 <span role="separator" tabIndex={0} aria-orientation="vertical" aria-label={"Resize "+c.label}
 aria-valuemin={min} aria-valuemax={max} aria-valuenow={width} className={s.handle}
 onKeyDown={e=>{if(["ArrowRight","ArrowLeft"].includes(e.key)){e.preventDefault();adjust(width+(e.key==="ArrowRight"?10:-10))}}}
 onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.dataset.anchor=String(e.clientX-width)}}
 onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))adjust(e.clientX-Number(e.currentTarget.dataset.anchor))}}/>
 </th>)}
 <th className={s.actions} aria-label="Actions">•••</th></tr></thead>
 <tbody>{spacer(first)}
 {rows.slice(first,end).map((r,i)=>{
  const index=i+first;
  return <tr key={r.id} data-id={r.id} aria-rowindex={index+2+(page?.offset??0)}
   data-active={(activeRowId===undefined?focus===r.id:activeRowId===r.id)||selection?.ids.has(r.id)} tabIndex={focus===r.id||(!focusVisible&&index===first)?0:-1}
   onClick={e=>{if(!(e.target instanceof Element)||!e.target.closest("button,input"))activate(r)}} onContextMenu={e=>{e.preventDefault();open(r.id,e.currentTarget,e.clientX,e.clientY)}}
   onKeyDown={e=>{
    if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")){e.preventDefault();open(r.id,e.currentTarget);return}
    if(e.key==="Escape")hint(undefined);
    if(e.target instanceof HTMLButtonElement||e.target instanceof HTMLInputElement)return;
    if(e.key==="Enter"||e.key===" "){e.preventDefault();activate(r)}
    if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){
      e.preventDefault();const n=e.key==="Home"?0:e.key==="End"?rows.length-1:index+(e.key==="ArrowDown"?1:-1);
      if(!rows[n])return;
      activate(rows[n]);const el=ref.current!;
      if(n*height<el.scrollTop)el.scrollTop=n*height;
      if((n+2)*height>el.clientHeight+el.scrollTop)el.scrollTop=(n+2)*height-el.clientHeight;
      requestAnimationFrame(()=>el.querySelector<HTMLElement>('tr[data-id="'+CSS.escape(rows[n].id)+'"]')?.focus({preventScroll:true}))
    }
   }}>
   {selection&&<td className={s.mark}><Check aria-label={"Select result "+(index+1)} disabled={!selection.eligible(r)} checked={selection.ids.has(r.id)}
    onChange={e=>{const next=new Set(selection.ids);if(e.target.checked)next.add(r.id);else next.delete(r.id);selection.change(next)}}/></td>}
   {layout.map(({c,style})=><td key={c.key} style={style} tabIndex={focus===r.id?0:-1}
    onMouseEnter={e=>describe(e.currentTarget,c.text(r))} onMouseLeave={()=>hint(undefined)}
    onFocus={e=>{
      const cell=e.currentTarget,grid=ref.current!,rect=cell.getBoundingClientRect(),bounds=grid.getBoundingClientRect();
      const left=layout.reduce((max,item)=>item.style.position==="sticky"?max+item.width:max,check);
      if(!style.position){
       if(rect.left<bounds.left+left)grid.scrollLeft+=rect.left-bounds.left-left;
       else if(rect.right>bounds.right-actionsWidth&&rect.width<=bounds.width-left-actionsWidth)grid.scrollLeft+=rect.right-bounds.right+actionsWidth;
      }
      describe(cell,c.text(r))
    }} onBlur={()=>hint(undefined)}>{c.render?.(r)??c.text(r)}</td>)}
   <td className={s.actions}><Button variant="icon" aria-haspopup="menu" aria-expanded={menu?.id===r.id}
    aria-label={"Actions for "+columns[0].text(r)} onClick={e=>open(r.id,e.currentTarget)}>•••</Button></td>
  </tr>
 })}
 {spacer(rows.length-end)}
 </tbody></table>
 {!rows.length&&<div className={s.message} role="status">{message??"No matching records."}</div>}
 </div>
 <div className={s.bar}>
 <Button variant="icon" aria-label="Scroll left" onClick={()=>ref.current!.scrollLeft-=step}>‹</Button>
 <input type="range" min="0" ref={range} defaultValue="0" aria-label={label+" horizontal scroll"} onInput={e=>ref.current!.scrollLeft=+e.currentTarget.value}/>
 <Button variant="icon" aria-label="Scroll right" onClick={()=>ref.current!.scrollLeft+=step}>›</Button>
 </div>
 {page&&<div><Button disabled={!page.offset} onClick={()=>page.change(Math.max(0,page.offset-page.size))}>Previous</Button>
 {page.offset+1}–{page.offset+rows.length} of {page.total}
 <Button disabled={page.offset+rows.length>=page.total} onClick={()=>page.change(page.offset+page.size)}>Next</Button></div>}
 {menu&&target&&<Menu target={menu} commands={commands(target)} close={close}/>}
 {tip&&createPortal(<div role="tooltip" className={s.tip} style={{left:tip.x,top:tip.y,transform:tip.y>=innerHeight/2?"translateY(-100%)":undefined}}>{tip.text}</div>,document.body)}
 </>
}

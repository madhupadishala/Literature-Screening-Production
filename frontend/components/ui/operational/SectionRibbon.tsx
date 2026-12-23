"use client";
import type { ReactNode } from "react";
import { Button } from "../primitives/Button";
import s from "./operations.module.css";

export function SectionRibbon({number,title,open,toggle,controls,summary,actions}:{number?:string;title:string;open?:boolean;toggle?:()=>void;controls?:string;summary?:ReactNode;actions?:ReactNode}){
 const label=<><span className={s.ribbonTitle}>{number?number+"  ":""}{title}</span>{summary&&<span className={s.ribbonSummary}>{summary}</span>}</>;
 return <div className={s.standardRibbon} data-child={number?.includes(".")??false}>
 {toggle?<Button variant="ghost" aria-expanded={open} aria-controls={controls} onClick={toggle}><span aria-hidden>{open?"▾":"▸"}</span>{label}</Button>:<div className={s.ribbonStatic}>{label}</div>}
 {actions&&<div className={s.ribbonActions}>{actions}</div>}
 </div>;
}

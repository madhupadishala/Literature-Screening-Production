"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/lib/i18n";
import { WorkspaceState } from "@/components/ui/shell/Workspace";
import { Button } from "@/components/ui/primitives/Button";
import { Grid, type Column } from "@/components/ui/operational/Grid";
import s from "@/components/ui/operational/operations.module.css";

const categories = [
  { key: "overdue", label: "dashboard.1" },
  { key: "disagreement", label: "dashboard.2" },
  { key: "qcFailed", label: "dashboard.3" },
  { key: "qcPending", label: "dashboard.4" },
  { key: "prioritySafety", label: "dashboard.5" },
] as const;
type Category = typeof categories[number]["key"];
export type DashboardException = {
  id: string; title: string; detail: string; owner?: string; dueAt?: string;
};
export type DashboardSnapshot = {
  asOf: string;
  categories: Partial<Record<Category, { count: number; items: readonly DashboardException[] } | null>>;
};

function formatUtc(value:string){const date=new Date(value);return Number.isNaN(date.getTime())?value:date.toISOString().replace("T"," ").slice(0,16)+" UTC";}

export function Dashboard({ snapshot: supplied }: { snapshot?: DashboardSnapshot }) {
  const { t } = useTranslation();
  const [category, select] = useState<Category>("overdue");
  const [loaded,setLoaded]=useState<DashboardSnapshot>();
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  function reload(){setLoaded(undefined);setFailed(false);setRetry(n=>n+1);}
  useEffect(()=>{
    if(supplied)return;
    const controller=new AbortController();
    fetch("/api/literature/dashboard",{credentials:"same-origin",cache:"no-store",signal:controller.signal})
      .then(async response=>{
        const body=await response.json();
        if(!response.ok||body.success!==true||typeof body.data?.asOf!=="string"||!body.data.categories)throw new Error("Invalid snapshot");
        for(const {key} of categories){
          const metric=body.data.categories[key];
          if(metric!=null&&(!Number.isSafeInteger(metric.count)||metric.count<0||!Array.isArray(metric.items)))throw new Error("Invalid metric");
        }
        if(!controller.signal.aborted)setLoaded(body.data);
      }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[supplied,retry]);
  const snapshot=supplied??loaded;
  if(!snapshot)return <div role={failed?"alert":"status"}>{t(failed?"dashboard.error":"dashboard.loading")} {failed&&<Button onClick={reload}>{t("dashboard.retry")}</Button>}</div>;
  const active = categories.find(item => item.key === category)!;
  const queue = snapshot?.categories[category];
  const columns: Column<DashboardException>[] = [
    {key:"title",label:t("dashboard.15"),width:320,text:r=>r.title,render:r=><span title={r.id}>{r.title}</span>},
    {key:"detail",label:t("dashboard.16"),width:300,text:r=>r.detail},
    {key:"owner",label:t("dashboard.17"),width:180,text:r=>r.owner??t("dashboard.19")},
    {key:"due",label:t("dashboard.18"),width:170,text:r=>r.dueAt?formatUtc(r.dueAt):t("dashboard.19")},
    {key:"id",label:"Record ID",width:160,text:r=>r.id}
  ];
  return <div className={s.adminReview} data-dashboard-refinement>
    <div className={s.adminToolbar}><span>{t("dashboard.8",{asOf:formatUtc(snapshot.asOf)})}</span>{!supplied&&<Button onClick={reload}>{t("dashboard.refresh")}</Button>}</div>
    <div className={s.exceptionStrip} role="group" aria-label={t("dashboard.6")}>
      {categories.map(item=>{const metric=snapshot.categories[item.key];return <button type="button" key={item.key} aria-pressed={category===item.key} onClick={()=>select(item.key)}><span>{t(item.label)}</span><strong>{metric?metric.count:t("dashboard.10")}</strong></button>})}
    </div>
    <section className={s.adminSection} aria-label={t("dashboard.11")}>
      <h2>{t(active.label)}</h2>
      {!queue?<WorkspaceState state="empty">{t("dashboard.12")}</WorkspaceState>:!queue.items.length?<WorkspaceState state="empty">{queue.count===0?t("dashboard.13"):t("dashboard.14")}</WorkspaceState>:<Grid label={t(active.label)} rows={[...queue.items]} columns={columns} commands={()=>[]} rowHeight={26} resetKey={category}/>}
      {category==="disagreement"&&<p>{t("dashboard.disagreementScope")}</p>}
      {category==="qcPending"&&<p>{t("dashboard.pendingScope")}</p>}
      {queue&&<p>{t("dashboard.20",{shown:queue.items.length,total:queue.count})}</p>}
    </section>
  </div>;
}

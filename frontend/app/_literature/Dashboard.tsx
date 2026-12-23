"use client";

import { useEffect, useState } from "react";
import { useTranslation, type MessageKey } from "@/lib/i18n";
import { WorkspaceContainer, WorkspaceState } from "@/components/ui/shell/Workspace";
import { Button } from "@/components/ui/primitives/Button";
import { Tag } from "@/components/ui/operational/Controls";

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
  return <WorkspaceContainer panels={[
    { name: t("dashboard.6"), initialWidth: "23%", content: <div style={{padding:"var(--nx-inset)"}}>
      <h2>{t("dashboard.7")}</h2>
      {!supplied&&<Button onClick={reload}>{t("dashboard.refresh")}</Button>}
      <p>{snapshot ? t("dashboard.8",{asOf:formatUtc(snapshot.asOf)}) : t("dashboard.9")}</p>
      {categories.map(item => {
        const metric = snapshot?.categories[item.key];
        return <div key={item.key} style={{borderBottom:"var(--nx-rule)",paddingBlock:"var(--nx-gap)"}}>
          <Button variant="ghost" aria-pressed={category === item.key} onClick={() => select(item.key)}>{t(item.label)}</Button>
          <Tag tone={metric && metric.count > 0 ? "warning" : "neutral"}>{metric ? metric.count : t("dashboard.10")}</Tag>
        </div>;
      })}
    </div> },
    { name: t("dashboard.11"), content: <div style={{padding:"var(--nx-inset)"}}>
      <h2>{t(active.label)}</h2>
      {!queue ? <WorkspaceState state="empty">{t("dashboard.12")}</WorkspaceState> :
        queue.items.length === 0 ? <WorkspaceState state="empty">{queue.count === 0 ? t("dashboard.13") : t("dashboard.14")}</WorkspaceState> :
        <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",textAlign:"left"}}>
          <thead><tr>{["dashboard.15","dashboard.16","dashboard.17","dashboard.18"].map(label => <th key={label} scope="col">{t(label as MessageKey)}</th>)}</tr></thead>
          <tbody>{queue.items.map(item => <tr key={item.id} style={{borderTop:"var(--nx-rule)"}}>
            <td>{item.title}<div>{item.id}</div></td><td>{item.detail}</td><td>{item.owner ?? t("dashboard.19")}</td><td>{item.dueAt ? formatUtc(item.dueAt) : t("dashboard.19")}</td>
          </tr>)}</tbody>
        </table></div>}
      {category==="disagreement"&&<p>{t("dashboard.disagreementScope")}</p>}
      {category==="qcPending"&&<p>{t("dashboard.pendingScope")}</p>}
      {queue && <p>{t("dashboard.20",{shown:queue.items.length,total:queue.count})}</p>}
    </div> }
  ]}/>;
}

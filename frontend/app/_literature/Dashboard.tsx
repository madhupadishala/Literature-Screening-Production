"use client";

import { useState } from "react";
import { WorkspaceContainer, WorkspaceState } from "@/components/ui/shell/Workspace";
import { Button } from "@/components/ui/primitives/Button";
import { Tag } from "@/components/ui/operational/Controls";

const categories = [
  { key: "overdue", label: "Overdue items" },
  { key: "disagreement", label: "AI–human disagreements" },
  { key: "qcFailed", label: "Failed QC" },
  { key: "qcPending", label: "Pending QC" },
  { key: "prioritySafety", label: "High-priority safety hits" },
] as const;
type Category = typeof categories[number]["key"];
export type DashboardException = {
  id: string; title: string; detail: string; owner?: string; dueAt?: string;
};
export type DashboardSnapshot = {
  asOf: string;
  categories: Partial<Record<Category, { count: number; items: readonly DashboardException[] }>>;
};

export function Dashboard({ snapshot }: { snapshot?: DashboardSnapshot }) {
  const [category, select] = useState<Category>("overdue");
  const active = categories.find(item => item.key === category)!;
  const queue = snapshot?.categories[category];
  return <WorkspaceContainer panels={[
    { name: "Exception overview", initialWidth: "23%", content: <div style={{padding:"var(--nx-inset)"}}>
      <h2>Exceptions</h2>
      <p>{snapshot ? "Snapshot: " + snapshot.asOf : "Authorized metrics unavailable"}</p>
      {categories.map(item => {
        const metric = snapshot?.categories[item.key];
        return <div key={item.key} style={{borderBottom:"var(--nx-rule)",paddingBlock:"var(--nx-gap)"}}>
          <Button variant="ghost" aria-pressed={category === item.key} onClick={() => select(item.key)}>{item.label}</Button>
          <Tag tone={metric && metric.count > 0 ? "warning" : "neutral"}>{metric ? metric.count : "Unavailable"}</Tag>
        </div>;
      })}
    </div> },
    { name: "Exception worklist", content: <div style={{padding:"var(--nx-inset)"}}>
      <h2>{active.label}</h2>
      {!queue ? <WorkspaceState state="empty">No authorized data source is connected for this category. Counts and records are unknown.</WorkspaceState> :
        queue.items.length === 0 ? <WorkspaceState state="empty">{queue.count === 0 ? "No exceptions reported in this snapshot." : "Exception details are unavailable."}</WorkspaceState> :
        <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",textAlign:"left"}}>
          <thead><tr>{["Record","Exception","Owner","Due date"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{queue.items.map(item => <tr key={item.id} style={{borderTop:"var(--nx-rule)"}}>
            <td>{item.title}<div>{item.id}</div></td><td>{item.detail}</td><td>{item.owner ?? "Not reported"}</td><td>{item.dueAt ?? "Not reported"}</td>
          </tr>)}</tbody>
        </table></div>}
      {queue && <p>Showing {queue.items.length} of {queue.count} reported exceptions.</p>}
    </div> }
  ]}/>;
}

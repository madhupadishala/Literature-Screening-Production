import Link from "next/link";
import { Dashboard, type DashboardSnapshot } from "./Dashboard";
import { Screening, type ScreeningRecord } from "./Screening";
import { ApplicationShell, type Context } from "@/components/ui/shell/ApplicationShell";
import { Breadcrumb, PageHeader, SecondaryNavigation, WorkspaceContainer, WorkspaceState } from "@/components/ui/shell/Workspace";
import { groups, type destinations } from "./navigation";

export function Literature({ items, workspace, context, preview, hits, screeningRecords, dashboardSnapshot }: {
  items: ReturnType<typeof destinations>; workspace: string; context: Context; preview?: React.ReactNode; hits?: React.ReactNode; screeningRecords?: readonly ScreeningRecord[]; dashboardSnapshot?: DashboardSnapshot;
}) {
  const active = items.find(item => item.slug === workspace);
  const current = { label: "Literature Screening", href: items[0].href };
  const admin = active?.slug === "workspace-administration";
  const title = active?.label ?? "Access restricted";
  const empty = <WorkspaceState state="empty">
    {admin ? "Configuration is unavailable. Expand a group to inspect its planned sections." :
      title + " content is pending implementation."}
  </WorkspaceState>;
  return <ApplicationShell {...{items, context, current, active, preview}} modules={[current]}
    status={active?.slug === "product-hits" ? (preview ? "Synthetic records · local changes only" : "Operational services pending") : active?.slug === "dashboard" ? (dashboardSnapshot ? "Exception snapshot · " + dashboardSnapshot.asOf : "Dashboard · authorized metrics unavailable") : active?.slug === "screening" ? "Screening · authorized review service required" : active ? "Operational content pending" : "Restricted"}>
    <PageHeader title={title} breadcrumbs={active && active !== items[0] ?
      <Breadcrumb trail={[current, active]}/> : undefined}/>
    {active?.slug === "dashboard" ? <Dashboard snapshot={dashboardSnapshot}/> : active?.slug === "screening" ? <Screening records={screeningRecords}/> : <WorkspaceContainer panels={admin ? [
      { name: "Administration navigation", content: <SecondaryNavigation groups={groups}/>, initialWidth: "22rem" },
      { name: title, content: empty },
    ] : [{ name: title, content: active?.slug === "product-hits" ? hits : active ? empty :
      <WorkspaceState state="restricted">This destination is unavailable for your current access.{" "}
        <Link href={items[0].href}>Return to {items[0].label}</Link>
      </WorkspaceState> }]}/>}
  </ApplicationShell>;
}

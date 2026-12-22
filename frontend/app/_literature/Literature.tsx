import Link from "next/link";
import { MedicalReview, type MedicalReviewRecord } from "./MedicalReview";
import { ConfigVersioning, type ConfigVersion } from "./ConfigVersioning";
import { Dashboard, type DashboardSnapshot } from "./Dashboard";
import { Screening, type ScreeningRecord } from "./Screening";
import { ApplicationShell, type Context } from "@/components/ui/shell/ApplicationShell";
import { Breadcrumb, PageHeader, SecondaryNavigation, WorkspaceContainer, WorkspaceState } from "@/components/ui/shell/Workspace";
import { groups, type destinations } from "./navigation";

export function Literature({ items, workspace, context, preview, hits, screeningRecords, dashboardSnapshot, configVersions, medicalReviewRecords }: {
  items: ReturnType<typeof destinations>; workspace: string; context: Context; preview?: React.ReactNode; hits?: React.ReactNode; screeningRecords?: readonly ScreeningRecord[]; dashboardSnapshot?: DashboardSnapshot; configVersions?: readonly ConfigVersion[]; medicalReviewRecords?: readonly MedicalReviewRecord[];
}) {
  const active = items.find(item => item.slug === workspace);
  const current = { label: "Literature Screening", href: items[0].href };
  const admin = active?.slug === "workspace-administration";
  const title = active?.label ?? "Access restricted";
  const empty = <WorkspaceState state="empty">
    {title + " content is pending implementation."}
  </WorkspaceState>;
  return <ApplicationShell {...{items, context, current, active, preview}} modules={[current]}
    status={active?.slug === "product-hits" ? (preview ? "Synthetic records · local changes only" : "Operational services pending") : active?.slug === "dashboard" ? (dashboardSnapshot ? "Exception snapshot · " + dashboardSnapshot.asOf : "Dashboard · authorized metrics unavailable") : active?.slug === "screening" ? "Screening · authorized review service required" : active?.slug === "medical-review" ? "Medical review · authorized review service required" : admin ? "Configuration history · read-only" : active ? "Operational content pending" : "Restricted"}>
    <PageHeader title={title} breadcrumbs={active && active !== items[0] ?
      <Breadcrumb trail={[current, active]}/> : undefined}/>
    {active?.slug === "dashboard" ? <Dashboard snapshot={dashboardSnapshot}/> : active?.slug === "screening" ? <Screening records={screeningRecords}/> : active?.slug === "medical-review" ? <MedicalReview records={medicalReviewRecords}/> : <WorkspaceContainer panels={admin ? [
      { name: "Administration navigation", content: <><nav aria-label="Available administration sections"><a href="#configuration-history" aria-current="page">Configuration History</a></nav><SecondaryNavigation groups={Object.fromEntries(Object.entries(groups).map(([group, entries]) => [group, entries.filter(entry => entry !== "Configuration History")]))}/></>, initialWidth: "22rem" },
      { name: "Configuration History", content: <div id="configuration-history"><ConfigVersioning versions={configVersions}/></div> },
    ] : [{ name: title, content: active?.slug === "product-hits" ? hits : active ? empty :
      <WorkspaceState state="restricted">This destination is unavailable for your current access.{" "}
        <Link href={items[0].href}>Return to {items[0].label}</Link>
      </WorkspaceState> }]}/>}
  </ApplicationShell>;
}

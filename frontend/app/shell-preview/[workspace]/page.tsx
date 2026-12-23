import Link from "next/link";
import { notFound } from "next/navigation";
import { Literature } from "../../_literature/Literature";
import { destinations, pageMetadata } from "../../_literature/navigation";

type Props = {
  params: Promise<{ workspace: string }>; searchParams: Promise<{ limited?: string; services?: string }>;
};

async function previewScope({ params, searchParams }: Props) {
  if (process.env.NODE_ENV !== "development" || process.env.NEXUS_SHELL_PREVIEW !== "1") notFound();
  const { workspace } = await params;
  const limited = (await searchParams).limited === "1";
  const role = limited ? "WORKSPACE_MEMBER" : "WORKSPACE_ADMIN";
  const items = destinations("/shell-preview", {
    workspaceRole: role, hasPermission: () => !limited,
  }, limited ? "?limited=1" : "");
  return { items, workspace, role, limited };
}

export async function generateMetadata(props: Props) {
  const { items, workspace } = await previewScope(props);
  return pageMetadata(items, workspace);
}

export default async function Preview(props: Props) {
  const { items, workspace, role, limited } = await previewScope(props);
  const scenario = (await props.searchParams).services;
  const fixtures = await import("../fixtures");
  const Hits = process.env.NODE_ENV === "development" && workspace === "product-hits" && !limited
    ? (await import("../PreviewHits")).PreviewHits : null;
  return <Literature {...{workspace, items}} dashboardSnapshot={fixtures.dashboardSnapshot} screeningRecords={limited ? [] : fixtures.screeningRecords} medicalReviewRecords={limited ? [] : fixtures.medicalReviewRecords} configVersions={limited ? [] : fixtures.configVersions} hits={Hits ? <Hits key={scenario} scenario={scenario}/> : undefined} context={{
    name: "Preview User", email: "preview@example.test", organization: "Example Pharmaceuticals",
    environment: "UAT", role,
  }} preview={<><strong style={{color:"var(--nx-ink)",background:"var(--nx-section)",padding:"2px var(--nx-inset)"}}>Development preview · SYNTHETIC DATA ONLY · No production writes</strong>
    <Link href={limited ? items[0].href.split("?")[0] : "?limited=1"}>{limited ? "Restore preview access" : "Limit preview access"}</Link>
  </>}/>;
}

import { WorkspaceState } from "@/components/ui/shell/Workspace";

export default function Loading() {
  return <main><WorkspaceState state="loading">Checking workspace access…</WorkspaceState></main>;
}

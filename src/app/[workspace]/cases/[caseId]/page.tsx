import { notFound } from "next/navigation";
import { WorkspaceEntry } from "@/components/workspace-entry";
export default async function CasePage({
  params,
}: {
  params: Promise<{ workspace: string; caseId: string }>;
}) {
  const { workspace, caseId } = await params;
  if (workspace !== "vendor" && workspace !== "procurement") notFound();
  return (
    <WorkspaceEntry
      key={workspace + caseId}
      workspace={workspace}
      caseId={caseId}
    />
  );
}

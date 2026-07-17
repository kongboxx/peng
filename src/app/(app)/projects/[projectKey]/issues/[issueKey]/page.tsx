import { IssueDetail } from "@/components/issue/IssueDetail";

interface Props {
  params: Promise<{ projectKey: string; issueKey: string }>;
}

export default async function IssueDetailPage({ params }: Props) {
  const { projectKey, issueKey } = await params;
  return <IssueDetail projectKey={projectKey} issueKey={issueKey} />;
}

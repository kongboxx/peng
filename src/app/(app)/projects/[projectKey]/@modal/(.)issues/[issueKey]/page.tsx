import { IssueDetail } from "@/components/issue/IssueDetail";
import { IssueSlideOver } from "@/components/issue/IssueSlideOver";

interface Props {
  params: Promise<{ projectKey: string; issueKey: string }>;
}

/**
 * Intercepting route — เปิดรายละเอียดงานเป็น slide-over ทับบอร์ด/ลิสต์
 * (soft navigation จาก <Link>). refresh/deep-link จะได้หน้าเต็มแทน.
 */
export default async function InterceptedIssuePage({ params }: Props) {
  const { projectKey, issueKey } = await params;
  return (
    <IssueSlideOver>
      <IssueDetail projectKey={projectKey} issueKey={issueKey} />
    </IssueSlideOver>
  );
}

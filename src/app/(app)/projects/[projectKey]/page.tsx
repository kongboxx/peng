import { redirect } from "next/navigation";

interface Props {
  params: Promise<{ projectKey: string }>;
}

/**
 * หน้าหลักของโปรเจกต์ = บอร์ด (สไตล์ Jira) — เด้งจากลิสต์งานแบนเดิม
 * ไปที่บอร์ดโดยตรง เพื่อไม่ให้มี "งานเดียวกัน 2 ที่" ที่ทำให้สับสน.
 */
export default async function ProjectIndexPage({ params }: Props) {
  const { projectKey } = await params;
  redirect(`/projects/${projectKey}/board`);
}

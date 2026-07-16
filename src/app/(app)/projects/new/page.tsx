import Link from "next/link";

import { NewProjectForm } from "@/components/project/NewProjectForm";

export const metadata = { title: "สร้างโปรเจกต์ · แพลนเอง" };

export default function NewProjectPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Link href="/projects" className="text-sm text-foreground/50 underline">
          ← กลับไปรายการโปรเจกต์
        </Link>
        <h1 className="text-2xl font-semibold">สร้างโปรเจกต์ใหม่</h1>
      </div>
      <NewProjectForm />
    </div>
  );
}

import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai, IBM_Plex_Mono, Mitr } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

// สายพันธุ์ IBM Plex — รองรับไทย+ละติน อ่านง่าย ดูโปรเฟสชันแนล (ไม่ใช่ฟอนต์ default)
const sans = IBM_Plex_Sans_Thai({
  variable: "--font-app-sans",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
});

const mono = IBM_Plex_Mono({
  variable: "--font-app-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

// ฟอนต์หัวข้อ — Mitr กลมหนาแบบเกม รองรับไทยเต็ม (ใช้เฉพาะหัวข้อ ไม่ใช้กับเนื้อความ)
const display = Mitr({
  variable: "--font-app-display",
  subsets: ["thai", "latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "แพลนเอง (Peng)",
  description: "เครื่องมือวางแผนงานสไตล์ Jira",
};

const THEME_COOKIE = "peng_theme";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // อ่านธีมที่ผู้ใช้เลือกจาก cookie → เซ็ต data-theme ตั้งแต่ SSR (กันจอกระพริบ)
  const theme = (await cookies()).get(THEME_COOKIE)?.value;
  const dataTheme = theme === "dark" || theme === "light" ? theme : undefined;

  return (
    <html
      lang="th"
      data-theme={dataTheme}
      className={`${sans.variable} ${mono.variable} ${display.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}

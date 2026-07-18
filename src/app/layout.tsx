import type { Metadata } from "next";
import {
  IBM_Plex_Sans_Thai,
  IBM_Plex_Mono,
  Silkscreen,
} from "next/font/google";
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

// ฟอนต์พิกเซล — มีเฉพาะอักขระละติน ใช้กับชื่อแอป/รหัสงาน/ป้าย/ตัวเลขเท่านั้น
// ห้ามใช้กับข้อความไทย จะกลายเป็นกล่องสี่เหลี่ยมทั้งบรรทัด
const pixel = Silkscreen({
  variable: "--font-app-pixel",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "แพลนเอง (Peng)",
  description: "เครื่องมือวางแผนและติดตามงานของทีม ใช้ภาษาไทยทั้งระบบ",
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
      className={`${sans.variable} ${mono.variable} ${pixel.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}

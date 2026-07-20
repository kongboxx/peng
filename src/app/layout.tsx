import type { Metadata } from "next";
import { Chakra_Petch, IBM_Plex_Mono, Press_Start_2P } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { SplashCursorGate } from "@/components/effects/SplashCursorGate";

// Chakra Petch — ฟอนต์เหลี่ยมแนวเทคโน และเป็นตัวเดียวที่มี subset ไทย (U+0E01-0E5B)
// ข้อความไทยจึงได้บุคลิก 8-bit ไปด้วย ไม่ต้องจำกัดอยู่แค่ตัวอังกฤษเหมือนตอนใช้ Plex
const sans = Chakra_Petch({
  variable: "--font-app-sans",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
});

const mono = IBM_Plex_Mono({
  variable: "--font-app-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

// Press Start 2P — ฟอนต์พิกเซลของจริง มีเฉพาะอักขระละติน ตัวกว้างมาก
// ใช้กับป้ายสั้น ๆ รหัสงาน และตัวเลขเท่านั้น ห้ามใช้กับประโยคยาวหรือข้อความไทย
const pixel = Press_Start_2P({
  variable: "--font-app-pixel",
  subsets: ["latin"],
  weight: ["400"],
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
      {/* canvas อยู่ z-60 คือเหนือทุกชั้นของแอป (สูงสุดที่ใช้คือ z-50) เพื่อให้เอฟเฟกต์
          ต่อเนื่องทั้งจอรวมแถบเมนู — ไม่บังการคลิกเพราะตั้ง pointer-events: none */}
      <body className="flex min-h-full flex-col">
        <SplashCursorGate />
        {children}
      </body>
    </html>
  );
}

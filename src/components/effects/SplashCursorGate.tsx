"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

// โหลดตอนต้องใช้จริงเท่านั้น — ไฟล์ WebGL หนักพอตัว คนใช้ธีมสว่างไม่ควรต้องดาวน์โหลด
// ssr:false ได้เพราะไฟล์นี้เป็น client component (Next ไม่ยอมให้ใช้ใน server component)
const SplashCursor = dynamic(() => import("./SplashCursor"), { ssr: false });

/**
 * เปิดเอฟเฟกต์เคอร์เซอร์เฉพาะธีมมืด และเฉพาะเครื่องที่ไม่ได้ขอลดการเคลื่อนไหว
 * ธีมอ่านจาก data-theme บน <html> (ปุ่มสลับธีมเขียนตรงนั้น) ถ้าไม่มีค่อยดูค่าระบบ
 */
export function SplashCursorGate() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    function resolve() {
      const forced = root.dataset.theme;
      const dark = forced ? forced === "dark" : prefersDark.matches;
      setEnabled(dark && !reducedMotion.matches);
    }

    // sync ครั้งแรกกับ DOM/matchMedia ที่อยู่นอก React
    resolve();
    // ปุ่มสลับธีมเขียน attribute ใส่ <html> ตรง ๆ ไม่ผ่าน React จึงต้องเฝ้าเอง
    const observer = new MutationObserver(resolve);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    prefersDark.addEventListener("change", resolve);
    reducedMotion.addEventListener("change", resolve);

    return () => {
      observer.disconnect();
      prefersDark.removeEventListener("change", resolve);
      reducedMotion.removeEventListener("change", resolve);
    };
  }, []);

  if (!enabled) return null;

  // ค่าที่ปรับให้จางและสลายเร็วกว่าค่าปริยาย เพราะอันนี้ลอยอยู่ทั้งเว็บรวมหน้าทำงาน
  // ไม่ใช่แค่หน้า landing — สีค้างนานหรือ splat ใหญ่จะรบกวนการอ่านบอร์ด/ฟอร์ม
  // DYE_RESOLUTION 512 (ปริยาย 1440) — เท็กซ์เจอร์สีเล็กลงราว 8 เท่า ลดภาระ GPU
  return (
    <SplashCursor
      DYE_RESOLUTION={512}
      DENSITY_DISSIPATION={5}
      VELOCITY_DISSIPATION={2.5}
      PRESSURE={0.25}
      SPLAT_RADIUS={0.08}
      COLOR_UPDATE_SPEED={11}
      SHADING={false}
      RAINBOW_MODE
    />
  );
}

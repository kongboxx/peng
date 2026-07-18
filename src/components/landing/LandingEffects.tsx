"use client";

import { useEffect } from "react";

/**
 * ลูกเล่นของหน้าแรก — ไม่ render อะไร ทำงานกับ DOM ที่ server render มาแล้ว
 * 1) `.reveal` โผล่ขึ้นตอนเลื่อนถึง (IntersectionObserver)
 * 2) `[data-parallax]` เลื่อนตามการ scroll ตามค่าความเร็วที่กำหนด
 * ทั้งสองข้ามการทำงานเมื่อผู้ใช้ตั้ง prefers-reduced-motion
 */
export function LandingEffects() {
  useEffect(() => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const targets = Array.from(
      document.querySelectorAll<HTMLElement>(".reveal"),
    );
    if (reduced) {
      targets.forEach((el) => el.classList.add("is-in"));
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          // นอกจากตอนที่เห็นแล้ว ต้องนับกรณี "เลื่อนผ่านไปแล้ว" ด้วย
          // (top < 0 = อยู่เหนือจอ) ไม่งั้นถ้าผู้ใช้ scroll เร็ว ๆ ข้าม section ไป
          // callback จะรายงานว่าไม่เห็น แล้ว section นั้นค้างที่ opacity 0 ถาวร
          const passed = e.boundingClientRect.top < 0;
          if (!e.isIntersecting && !passed) continue;
          e.target.classList.add("is-in");
          io.unobserve(e.target); // โผล่แล้วโผล่เลย ไม่ต้องซ่อนซ้ำตอนเลื่อนกลับ
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    targets.forEach((el) => io.observe(el));

    const layers = Array.from(
      document.querySelectorAll<HTMLElement>("[data-parallax]"),
    );
    let frame = 0;
    function onScroll() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        for (const el of layers) {
          const speed = Number(el.dataset.parallax) || 0;
          el.style.transform = `translate3d(0, ${y * speed}px, 0)`;
        }
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}

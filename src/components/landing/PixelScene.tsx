"use client";

import { useEffect, useRef } from "react";

// type-only — ตัว three จริงโหลดแบบ dynamic ใน effect ไม่ติดมากับ bundle แรก
import type * as ThreeNS from "three";

/** สีประจำชนิดงาน — ค่าคงที่ ไม่ดึงจาก CSS variable เพราะ WebGL ต้องการเลขจริง */
const TYPE_TONES = [
  "#2b8de0", // ฟ้า
  "#e8413a", // แดง
  "#ffc83d", // เหลือง
  "#5bbf4a", // เขียว
  "#8a5cd8", // ม่วง
];

const CARD_FACE = "#f6f0e2"; // พื้นการ์ด (ครีมเดียวกับ --surface)
const CARD_BACK = "#ded5c2"; // หลังการ์ด — เข้มกว่าหน้าเล็กน้อยให้แยกออกตอนพลิก
const INK = "#21181b"; // หมึกดำ ใช้ทั้งขอบและตัวอักษร

/** การ์ดในฉาก — ข้อความจริงแบบเดียวกับที่เห็นบนบอร์ด ไม่ใช่ lorem */
const CARDS: { key: string; icon: string; lines: [number, number] }[] = [
  { key: "PENG-12", icon: "🐞", lines: [0.92, 0.5] },
  { key: "PENG-08", icon: "📗", lines: [0.78, 0.66] },
  { key: "PENG-21", icon: "✅", lines: [0.95, 0.34] },
  { key: "PENG-03", icon: "⚡", lines: [0.7, 0.58] },
  { key: "PENG-17", icon: "🐞", lines: [0.88, 0.44] },
  { key: "PENG-05", icon: "📗", lines: [0.82, 0.62] },
  { key: "PENG-30", icon: "✅", lines: [0.74, 0.4] },
];

/** ตำแหน่งการ์ดในฉาก — กระจายไม่ให้ทับกัน (การ์ดกว้างกว่าลูกบาศก์เดิม) */
const LAYOUT: [number, number, number][] = [
  [-2.0, 1.05, 0],
  [-0.1, 1.35, -0.7],
  [1.85, 0.9, 0.3],
  [-2.25, -0.5, 0.5],
  [-0.4, -0.25, 0.2],
  [1.5, -0.6, -0.4],
  [0.35, -1.45, 0.6],
];

/** ครึ่งขนาดที่การ์ดใบใหญ่สุดกินได้ตอนส่ายสุดมุม — เผื่อไว้กันโดนกรอบตัด */
const CARD_REACH = 1.15;
/** ขอบเขตที่ฉากต้องการ คำนวณจาก LAYOUT ตรง ๆ จะได้ไม่หลุดเวลาแก้ตำแหน่ง */
const NEED_X = Math.max(...LAYOUT.map(([x]) => Math.abs(x))) + CARD_REACH;
const NEED_Y = Math.max(...LAYOUT.map(([, y]) => Math.abs(y))) + CARD_REACH;

const FACE_W = 256;
const FACE_H = 160;

/**
 * วาดหน้าการ์ดลง canvas แล้วเอาไปเป็น texture — ใช้สี่เหลี่ยมทึบล้วน
 * ไม่มีไล่เฉด ไม่มีมุมโค้ง ให้ตรงกับภาษาภาพ 8-bit ของแอป
 */
function drawFace(
  card: (typeof CARDS)[number],
  tone: string,
): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = FACE_W;
  c.height = FACE_H;
  const g = c.getContext("2d")!;

  g.fillStyle = CARD_FACE;
  g.fillRect(0, 0, FACE_W, FACE_H);

  // แถบสีประจำชนิดงานที่ขอบซ้าย — อันเดียวกับที่การ์ดจริงบนบอร์ดใช้
  g.fillStyle = tone;
  g.fillRect(0, 0, 14, FACE_H);

  // บรรทัดหัวข้อ — แทนด้วยแท่งทึบ ความยาวต่างกันให้ดูเป็นข้อความจริง
  g.fillStyle = INK;
  g.fillRect(34, 30, (FACE_W - 68) * card.lines[0], 15);
  g.fillRect(34, 55, (FACE_W - 68) * card.lines[1], 15);

  // รหัสงาน — ตัวอักษรจริง อ่านออกตอนการ์ดหันเข้าหาคนดู
  g.fillStyle = INK;
  g.font = "bold 20px ui-monospace, 'Courier New', monospace";
  g.textBaseline = "middle";
  g.fillText(card.key, 34, 122);

  // ไอคอนชนิดงาน + วงกลมผู้รับผิดชอบ ที่แถวล่างขวา
  g.font = "20px system-ui, sans-serif";
  g.fillText(card.icon, FACE_W - 84, 122);
  g.fillStyle = tone;
  g.beginPath();
  g.arc(FACE_W - 40, 122, 13, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.stroke();

  return c;
}

/**
 * ฉาก 3D ของหน้าแรก — การ์ด issue ลอยหมุนช้า ๆ พร้อมขอบหมึกหนา
 * สื่อว่า "งานหลายใบอยู่ในระบบเดียว" ตรงกว่าลูกบาศก์เปล่า ๆ
 *
 * โหลด three แบบ dynamic ใน effect — ไม่ให้ไปอยู่ใน bundle แรกของหน้า
 * และไม่ทำงานเลยฝั่ง server
 */
export function PixelScene({ className }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let cleanup: (() => void) | undefined;

    void (async () => {
      const THREE = await import("three");
      if (disposed || !hostRef.current) return;

      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      host.appendChild(renderer.domElement);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";

      const scene = new THREE.Scene();
      // กล้อง orthographic — ไม่มี perspective distortion ให้ความรู้สึกไอโซเมตริก
      const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 100);
      camera.position.set(4.2, 3.4, 6);
      camera.lookAt(0, 0, 0);

      scene.add(new THREE.AmbientLight(0xffffff, 0.85));
      const key = new THREE.DirectionalLight(0xffffff, 0.8);
      key.position.set(3, 6, 4);
      scene.add(key);

      // กล่องแบน = การ์ด (กว้าง 1.6 สูง 1.0 หนา 0.1) geometry ใช้ร่วมกันทุกใบ
      const cardGeo = new THREE.BoxGeometry(1.6, 1, 0.1);
      const edgeGeo = new THREE.EdgesGeometry(cardGeo);
      const edgeMat = new THREE.LineBasicMaterial({ color: INK });

      const materials: ThreeNS.Material[] = [];
      const textures: ThreeNS.Texture[] = [];

      const blocks: {
        group: ThreeNS.Group;
        seed: number;
        spin: number;
        baseX: number;
        baseY: number;
      }[] = [];

      LAYOUT.forEach(([x, y, z], i) => {
        const card = CARDS[i];
        const tone = TYPE_TONES[i % TYPE_TONES.length];

        const tex = new THREE.CanvasTexture(drawFace(card, tone));
        // NearestFilter — ขอบคมแบบพิกเซล ไม่เบลอเวลาการ์ดเอียง
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.colorSpace = THREE.SRGBColorSpace;
        textures.push(tex);

        const side = new THREE.MeshLambertMaterial({ color: CARD_BACK });
        const face = new THREE.MeshLambertMaterial({ map: tex });
        const back = new THREE.MeshLambertMaterial({ color: CARD_BACK });
        materials.push(side, face, back);

        // เรียงตามแกน: +X, -X, +Y, -Y, +Z(หน้าการ์ด), -Z(หลังการ์ด)
        const mesh = new THREE.Mesh(cardGeo, [
          side,
          side,
          side,
          side,
          face,
          back,
        ]);

        const group = new THREE.Group();
        group.add(mesh);
        group.add(new THREE.LineSegments(edgeGeo, edgeMat));
        group.position.set(x, y, z);
        const s = 0.9 + (i % 3) * 0.12;
        group.scale.setScalar(s);
        // เอียงเริ่มต้นเล็กน้อย — หน้าการ์ดหันเข้าหากล้องเป็นหลัก
        const baseX = 0.1 + (i % 3) * 0.05;
        const baseY = -0.35 + (i % 4) * 0.22;
        group.rotation.set(baseX, baseY, 0);
        scene.add(group);
        blocks.push({
          group,
          seed: i * 1.7,
          spin: i % 2 === 0 ? 1 : -1,
          baseX,
          baseY,
        });
      });

      function resize() {
        const w = host!.clientWidth;
        const h = host!.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        // กรอบกล้องคำนวณจากขอบเขตจริงของฉาก ไม่ใช่ค่าคงที่ — ค่าคงที่ทำให้
        // การ์ดริมโดนตัดเมื่อกล่องเตี้ยหรือแคบกว่าที่เผื่อไว้
        const aspect = w / h;
        const halfH = Math.max(NEED_Y, NEED_X / aspect);
        camera.left = -halfH * aspect;
        camera.right = halfH * aspect;
        camera.top = halfH;
        camera.bottom = -halfH;
        camera.updateProjectionMatrix();
      }
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(host);

      // เมาส์ขยับ = ฉากเอียงตามเล็กน้อย (ไม่ใช่หมุนตาม) ให้รู้สึกมีความลึก
      let targetX = 0;
      let targetY = 0;
      function onMove(e: PointerEvent) {
        const r = host!.getBoundingClientRect();
        targetX = ((e.clientX - r.left) / r.width - 0.5) * 0.35;
        targetY = ((e.clientY - r.top) / r.height - 0.5) * 0.25;
      }
      if (!reduced) window.addEventListener("pointermove", onMove);

      let frame = 0;
      const start = performance.now();
      function tick() {
        const t = (performance.now() - start) / 1000;
        for (const b of blocks) {
          // ส่ายไปมาแทนหมุนรอบตัว — การ์ดเป็นแผ่นบาง ถ้าหมุนครบรอบจะตะแคง
          // จนมองไม่ออกว่าเป็นการ์ดครึ่งเวลา จังหวะช้า ๆ ลอย ๆ ยังเหมือนเดิม
          b.group.rotation.y =
            b.baseY + Math.sin(t * 0.5 + b.seed) * 0.5 * b.spin;
          b.group.rotation.x = b.baseX + Math.sin(t * 0.4 + b.seed) * 0.13;
          b.group.position.y += Math.sin(t * 1.1 + b.seed) * 0.0022;
        }
        scene.rotation.y += (targetX - scene.rotation.y) * 0.05;
        scene.rotation.x += (targetY - scene.rotation.x) * 0.05;
        renderer.render(scene, camera);
        frame = requestAnimationFrame(tick);
      }
      // ผู้ที่ตั้งค่าลดการเคลื่อนไหว ได้ภาพนิ่งเฟรมเดียว ไม่ใช่จอว่าง
      if (reduced) renderer.render(scene, camera);
      else frame = requestAnimationFrame(tick);

      cleanup = () => {
        if (frame) cancelAnimationFrame(frame);
        ro.disconnect();
        window.removeEventListener("pointermove", onMove);
        cardGeo.dispose();
        edgeGeo.dispose();
        edgeMat.dispose();
        materials.forEach((m) => m.dispose());
        textures.forEach((t) => t.dispose());
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, []);

  return <div ref={hostRef} aria-hidden className={className} />;
}

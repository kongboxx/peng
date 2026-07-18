"use client";

import { useEffect, useRef } from "react";

// type-only — ตัว three จริงโหลดแบบ dynamic ใน effect ไม่ติดมากับ bundle แรก
import type * as ThreeNS from "three";

/** สีของบล็อก — ค่าคงที่ ไม่ดึงจาก CSS variable เพราะ WebGL ต้องการเลขจริง */
const BLOCK_COLORS = [
  0x2b8de0, // ฟ้า
  0xe8413a, // แดง
  0xffc83d, // เหลือง
  0x5bbf4a, // เขียว
  0x8a5cd8, // ม่วง
];

/** ตำแหน่งบล็อกในฉาก — จัดเป็นกองซ้อนแบบกำแพงอิฐในเกมยุค 8-bit */
const LAYOUT: [number, number, number][] = [
  [-2.2, 0.9, 0],
  [-1.1, 1.5, -0.6],
  [0, 0.6, 0.4],
  [1.2, 1.4, -0.3],
  [2.3, 0.7, 0.2],
  [-1.6, -0.7, 0.5],
  [-0.4, -1.3, -0.4],
  [0.9, -0.6, 0.6],
  [2.0, -1.2, -0.5],
];

/**
 * ฉาก 3D ของหน้าแรก — ลูกบาศก์สีสดลอยหมุนช้า ๆ พร้อมขอบหมึกหนา
 * ให้เข้ากับภาษาภาพ 8-bit ของทั้งแอป (มุมฉาก ขอบดำ สีทึบไม่ไล่เฉด)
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

      scene.add(new THREE.AmbientLight(0xffffff, 0.75));
      const key = new THREE.DirectionalLight(0xffffff, 0.9);
      key.position.set(3, 6, 4);
      scene.add(key);

      // geometry ใช้ตัวเดียวร่วมกันทุกบล็อก — ประหยัดหน่วยความจำและตอน dispose
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      const edgeGeo = new THREE.EdgesGeometry(boxGeo);
      const edgeMat = new THREE.LineBasicMaterial({ color: 0x21181b });
      const materials: ThreeNS.MeshLambertMaterial[] = [];

      const blocks: {
        group: ThreeNS.Group;
        seed: number;
        spin: number;
      }[] = [];

      LAYOUT.forEach(([x, y, z], i) => {
        const mat = new THREE.MeshLambertMaterial({
          color: BLOCK_COLORS[i % BLOCK_COLORS.length],
        });
        materials.push(mat);

        const group = new THREE.Group();
        group.add(new THREE.Mesh(boxGeo, mat));
        group.add(new THREE.LineSegments(edgeGeo, edgeMat));
        group.position.set(x, y, z);
        const s = 0.75 + (i % 3) * 0.16;
        group.scale.setScalar(s);
        group.rotation.set(0.3 + i * 0.2, 0.5 + i * 0.35, 0);
        scene.add(group);
        blocks.push({ group, seed: i * 1.7, spin: i % 2 === 0 ? 1 : -1 });
      });

      function resize() {
        const w = host!.clientWidth;
        const h = host!.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        // คงสัดส่วนไม่ให้บล็อกยืด เมื่อกล่องเปลี่ยนอัตราส่วน
        const aspect = w / h;
        const halfH = 3;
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
          b.group.rotation.y += 0.0045 * b.spin;
          b.group.rotation.x += 0.0022 * b.spin;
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
        boxGeo.dispose();
        edgeGeo.dispose();
        edgeMat.dispose();
        materials.forEach((m) => m.dispose());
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

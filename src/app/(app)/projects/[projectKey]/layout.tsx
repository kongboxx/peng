/**
 * Layout ของหน้าโปรเจกต์ — เพิ่ม slot `@modal` (parallel route) ไว้ให้
 * intercepting route เปิดรายละเอียดงานเป็น slide-over ทับหน้าเดิม (บอร์ด/ลิสต์)
 * โดยไม่ออกจาก context. เนื้อหาหลักอยู่ใน children เหมือนเดิม.
 */
export default function ProjectLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <>
      {children}
      {modal}
    </>
  );
}

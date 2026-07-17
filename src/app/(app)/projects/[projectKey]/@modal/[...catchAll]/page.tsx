// ปิด slide-over เมื่อ soft-navigate ไปหน้าอื่นที่ไม่ใช่ issue (เช่น กดเมนูบอร์ด/backlog)
// parallel route จะคง slot เดิมไว้ถ้าไม่ match null — catch-all นี้คืน null เพื่อเคลียร์
export default function ModalCatchAll() {
  return null;
}

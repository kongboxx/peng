/**
 * พจนานุกรมภาษาไทย — source of truth (ไทยก่อน).
 * เฟส 2 ค่อยดึงสตริงที่เหลือทั้งแอปเข้ามาที่นี่.
 */
export const th = {
  app: {
    name: "แพลนเอง",
  },
  nav: {
    dashboard: "แดชบอร์ด",
    projects: "โปรเจกต์",
    allProjects: "โปรเจกต์ทั้งหมด",
    search: "ค้นหางาน",
    myProjects: "โปรเจกต์ของฉัน",
    overview: "ภาพรวม",
    roadmap: "Roadmap",
    board: "บอร์ด",
    backlog: "Backlog",
    reports: "รายงาน",
    settings: "ตั้งค่า",
    createIssue: "สร้างงาน",
    profile: "โปรไฟล์ของฉัน",
    logout: "ออกจากระบบ",
    openMenu: "เปิดเมนู",
    closeMenu: "ปิดเมนู",
  },
  notifications: {
    title: "การแจ้งเตือน",
    empty: "ไม่มีการแจ้งเตือน",
    markAll: "อ่านทั้งหมด",
    aria: "การแจ้งเตือน",
  },
  search: {
    placeholder: "ค้นหางาน…",
    aria: "ค้นหางาน",
    empty: "ไม่พบงานที่ตรงกับคำค้น",
    hint: "พิมพ์เพื่อค้นหาตามรหัสหรือหัวข้องาน",
    searching: "กำลังค้นหา…",
  },
  common: {
    loading: "กำลังโหลด...",
    save: "บันทึก",
    cancel: "ยกเลิก",
    language: "ภาษา",
  },
};

/** shape กลาง (ค่าเป็น string ทั่วไป) เพื่อให้ locale อื่น satisfies ได้ */
export type Dictionary = typeof th;

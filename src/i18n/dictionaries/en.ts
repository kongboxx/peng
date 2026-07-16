import type { Dictionary } from "./th";

/** English mirror — ต้องมี key ครบตาม th (satisfies บังคับ shape ตรงกัน) */
export const en = {
  app: {
    name: "Peng",
  },
  nav: {
    dashboard: "Dashboard",
    projects: "Projects",
    logout: "Sign out",
  },
  notifications: {
    title: "Notifications",
    empty: "No notifications",
    markAll: "Mark all read",
    aria: "Notifications",
  },
  common: {
    loading: "Loading...",
    save: "Save",
    cancel: "Cancel",
    language: "Language",
  },
} satisfies Dictionary;

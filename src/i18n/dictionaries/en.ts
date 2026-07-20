import type { Dictionary } from "./th";

/** English mirror — ต้องมี key ครบตาม th (satisfies บังคับ shape ตรงกัน) */
export const en = {
  app: {
    name: "Peng",
  },
  nav: {
    dashboard: "Dashboard",
    projects: "Projects",
    allProjects: "All projects",
    search: "Search issues",
    myProjects: "My projects",
    overview: "Overview",
    roadmap: "Roadmap",
    board: "Board",
    backlog: "Backlog",
    reports: "Reports",
    settings: "Settings",
    createIssue: "Create issue",
    profile: "My profile",
    logout: "Sign out",
    openMenu: "Open menu",
    closeMenu: "Close menu",
  },
  notifications: {
    title: "Notifications",
    empty: "No notifications",
    markAll: "Mark all read",
    aria: "Notifications",
  },
  search: {
    placeholder: "Search issues…",
    aria: "Search issues",
    empty: "No issues match your search",
    hint: "Type to search by key or summary",
    searching: "Searching…",
  },
  common: {
    loading: "Loading...",
    save: "Save",
    cancel: "Cancel",
    language: "Language",
  },
} satisfies Dictionary;

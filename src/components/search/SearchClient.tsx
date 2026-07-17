"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";

import { Avatar } from "@/components/ui/Avatar";
import { formatDate } from "@/i18n/format";
import { STATUS_CATEGORIES, PRIORITIES } from "@/lib/constants";
import type { Locale } from "@/i18n/config";
import type {
  AdvancedSearchFilters,
  AdvancedSearchResponse,
  SearchFilterOptions,
} from "@/server/services/search.service";

/** ต้องตรงกับ UNASSIGNED ใน search.service.ts (ฝั่ง client ห้าม import ค่า server) */
const UNASSIGNED = "unassigned";

const STATUS_LABEL: Record<string, string> = {
  TODO: "ยังไม่เริ่ม",
  IN_PROGRESS: "กำลังทำ",
  DONE: "เสร็จแล้ว",
};
const STATUS_DOT: Record<string, string> = {
  TODO: "bg-slate-400",
  IN_PROGRESS: "bg-sky-500",
  DONE: "bg-emerald-500",
};
const PRIORITY_COLOR: Record<string, string> = {
  Highest: "bg-red-500",
  High: "bg-orange-500",
  Medium: "bg-yellow-500",
  Low: "bg-sky-500",
  Lowest: "bg-slate-400",
};

/** สร้าง query string แบบ canonical (ค่าเรียงคงที่) ใช้ทั้งเขียน URL และเทียบ echo */
function canonicalParams(
  q: string,
  project: Set<string>,
  status: Set<string>,
  priority: Set<string>,
  assignee: Set<string>,
  label: Set<string>,
  cf: Map<string, Set<string>>,
): string {
  const p = new URLSearchParams();
  const t = q.trim();
  if (t) p.set("q", t);
  const add = (k: string, s: Set<string>) => {
    if (s.size) p.set(k, [...s].sort().join(","));
  };
  add("project", project);
  add("status", status);
  add("assignee", assignee);
  add("priority", priority);
  add("label", label);
  // custom fields — เรียง key คงที่เพื่อให้ canonical เทียบ echo ได้
  for (const id of [...cf.keys()].sort()) add(`cf_${id}`, cf.get(id)!);
  return p.toString();
}

/** สร้าง Map<fieldId, Set<values>> จาก initialFilters.customFieldFilters */
function cfMapFrom(
  src: Record<string, string[]> | undefined,
): Map<string, Set<string>> {
  return new Map(
    Object.entries(src ?? {}).map(([id, vals]) => [id, new Set(vals)]),
  );
}

/** Map → Record สำหรับส่งเทียบ/สร้าง filter */
function cfRecord(cf: Map<string, Set<string>>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [id, set] of cf) if (set.size) out[id] = [...set];
  return out;
}

interface Props {
  locale: Locale;
  options: SearchFilterOptions;
  initialFilters: AdvancedSearchFilters;
  response: AdvancedSearchResponse;
}

interface MenuOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

/** dropdown เลือกได้หลายค่า (popover + checklist) — สไตล์ตัวกรอง Jira */
function FilterMenu({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: MenuOption[];
  selected: Set<string>;
  onToggle: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const count = selected.size;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm transition-colors ${
          count > 0
            ? "border-accent bg-accent-soft text-accent"
            : "border-border hover:bg-surface-hover"
        }`}
      >
        <span>{label}</span>
        {count > 0 && (
          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
            {count}
          </span>
        )}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="h-3.5 w-3.5 text-muted"
        >
          <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute z-30 mt-1 max-h-72 w-56 overflow-y-auto rounded-lg border border-border bg-background p-1 shadow-lg"
        >
          {options.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted">ไม่มีตัวเลือก</p>
          ) : (
            options.map((o) => {
              const on = selected.has(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => onToggle(o.value)}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm transition-colors hover:bg-surface-hover"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      on
                        ? "border-accent bg-accent text-white"
                        : "border-border"
                    }`}
                  >
                    {on && (
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        className="h-3 w-3"
                      >
                        <path
                          d="m5 13 4 4L19 7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </span>
                  {o.icon}
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export function SearchClient({
  locale,
  options,
  initialFilters,
  response,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [q, setQ] = useState(initialFilters.q ?? "");
  const [project, setProject] = useState<Set<string>>(
    new Set(initialFilters.projectKeys),
  );
  const [status, setStatus] = useState<Set<string>>(
    new Set(initialFilters.statusCategories),
  );
  const [priority, setPriority] = useState<Set<string>>(
    new Set(initialFilters.priorities),
  );
  const [assignee, setAssignee] = useState<Set<string>>(
    new Set(initialFilters.assigneeIds),
  );
  const [label, setLabel] = useState<Set<string>>(
    new Set(initialFilters.labels),
  );
  const [cf, setCf] = useState<Map<string, Set<string>>>(
    cfMapFrom(initialFilters.customFieldFilters),
  );

  // URL = query ที่แชร์/บุ๊กมาร์ก/back-forward ได้ (สไตล์ JQL).
  // lastPushed ใช้แยกว่า props ที่เปลี่ยนมาจาก push ของเราเอง (echo) หรือภายนอก
  const lastPushed = useRef(
    canonicalParams(q, project, status, priority, assignee, label, cf),
  );

  // ผู้ใช้แก้ตัวกรอง → เขียนกลับ URL (debounce)
  useEffect(() => {
    const qs = canonicalParams(
      q,
      project,
      status,
      priority,
      assignee,
      label,
      cf,
    );
    if (qs === lastPushed.current) return;
    const t = setTimeout(() => {
      lastPushed.current = qs;
      startTransition(() => {
        router.push(qs ? `/search?${qs}` : "/search", { scroll: false });
      });
    }, 250);
    return () => clearTimeout(t);
  }, [q, project, status, priority, assignee, label, cf, router]);

  // URL เปลี่ยนจากภายนอก (ลิงก์ค้นหาขั้นสูง / back-forward) → รับค่าเข้า state
  useEffect(() => {
    const incomingCf = cfMapFrom(initialFilters.customFieldFilters);
    const incoming = canonicalParams(
      initialFilters.q ?? "",
      new Set(initialFilters.projectKeys),
      new Set(initialFilters.statusCategories),
      new Set(initialFilters.priorities),
      new Set(initialFilters.assigneeIds),
      new Set(initialFilters.labels),
      incomingCf,
    );
    if (incoming === lastPushed.current) return; // echo ของ push ตัวเอง — ไม่แตะ state
    lastPushed.current = incoming;
    setQ(initialFilters.q ?? "");
    setProject(new Set(initialFilters.projectKeys));
    setStatus(new Set(initialFilters.statusCategories));
    setPriority(new Set(initialFilters.priorities));
    setAssignee(new Set(initialFilters.assigneeIds));
    setLabel(new Set(initialFilters.labels));
    setCf(incomingCf);
  }, [initialFilters]);

  const toggle =
    (setter: React.Dispatch<React.SetStateAction<Set<string>>>) =>
    (value: string) =>
      setter((prev) => {
        const next = new Set(prev);
        if (next.has(value)) next.delete(value);
        else next.add(value);
        return next;
      });

  const toggleCf = (fieldId: string) => (value: string) =>
    setCf((prev) => {
      const next = new Map(prev);
      const set = new Set(next.get(fieldId));
      if (set.has(value)) set.delete(value);
      else set.add(value);
      if (set.size) next.set(fieldId, set);
      else next.delete(fieldId);
      return next;
    });

  const cfCount = [...cf.values()].reduce((n, s) => n + s.size, 0);
  const activeCount =
    project.size +
    status.size +
    priority.size +
    assignee.size +
    label.size +
    cfCount;
  const hasFilters = activeCount > 0 || q.trim().length > 0;

  function clearAll() {
    setQ("");
    setProject(new Set());
    setStatus(new Set());
    setPriority(new Set());
    setAssignee(new Set());
    setLabel(new Set());
    setCf(new Map());
  }

  const projectOptions = useMemo<MenuOption[]>(
    () => options.projects.map((p) => ({ value: p.key, label: p.name })),
    [options.projects],
  );
  const statusOptions = useMemo<MenuOption[]>(
    () =>
      STATUS_CATEGORIES.map((s) => ({ value: s, label: STATUS_LABEL[s] ?? s })),
    [],
  );
  const priorityOptions = useMemo<MenuOption[]>(
    () => PRIORITIES.map((p) => ({ value: p, label: p })),
    [],
  );
  const assigneeOptions = useMemo<MenuOption[]>(
    () => [
      { value: UNASSIGNED, label: "ไม่มีผู้รับผิดชอบ" },
      ...options.members.map((m) => ({
        value: m.id,
        label: m.name,
        icon: (
          <Avatar
            id={m.id}
            name={m.name}
            image={m.image}
            className="shrink-0"
          />
        ),
      })),
    ],
    [options.members],
  );
  const labelOptions = useMemo<MenuOption[]>(
    () => options.labels.map((l) => ({ value: l, label: l })),
    [options.labels],
  );

  const { rows, total, limited } = response;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">ค้นหางาน</h1>
        <p className="text-xs text-muted">
          ค้นหาข้ามทุกโปรเจกต์ที่คุณเป็นสมาชิก — กรองตามสถานะ ผู้รับผิดชอบ
          ความสำคัญ และป้าย
        </p>
      </div>

      {/* แถบตัวกรอง */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3">
        <div className="relative">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นตามรหัสหรือหัวข้องาน…"
            aria-label="คำค้น"
            className="w-full rounded-md border border-border bg-background py-2 pl-8 pr-3 text-sm outline-none transition-colors focus:border-accent"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterMenu
            label="โปรเจกต์"
            options={projectOptions}
            selected={project}
            onToggle={toggle(setProject)}
          />
          <FilterMenu
            label="สถานะ"
            options={statusOptions}
            selected={status}
            onToggle={toggle(setStatus)}
          />
          <FilterMenu
            label="ผู้รับผิดชอบ"
            options={assigneeOptions}
            selected={assignee}
            onToggle={toggle(setAssignee)}
          />
          <FilterMenu
            label="ความสำคัญ"
            options={priorityOptions}
            selected={priority}
            onToggle={toggle(setPriority)}
          />
          <FilterMenu
            label="ป้าย"
            options={labelOptions}
            selected={label}
            onToggle={toggle(setLabel)}
          />
          {options.customFields.map((f) => (
            <FilterMenu
              key={f.id}
              label={f.name}
              options={f.options.map((o) => ({
                value: o.value,
                label: o.label,
              }))}
              selected={cf.get(f.id) ?? new Set()}
              onToggle={toggleCf(f.id)}
            />
          ))}
          {hasFilters && (
            <button
              type="button"
              onClick={clearAll}
              className="ml-1 rounded-md px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>
      </div>

      {/* สรุปจำนวน + สถานะกำลังโหลด */}
      <div className="flex items-center gap-2 text-sm text-muted">
        <span>
          พบ <span className="font-semibold text-foreground">{total}</span> งาน
          {limited && ` (แสดง ${rows.length} รายการแรก)`}
        </span>
        {isPending && <span className="text-xs">· กำลังค้นหา…</span>}
      </div>

      {/* ตารางผลลัพธ์ */}
      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-4 py-12 text-center text-sm text-muted">
          {hasFilters
            ? "ไม่พบงานที่ตรงกับตัวกรอง — ลองปรับเงื่อนไข"
            : "เริ่มค้นหาด้วยคำค้นหรือเลือกตัวกรองด้านบน"}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-surface text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2 font-medium">งาน</th>
                <th className="px-3 py-2 font-medium">สถานะ</th>
                <th className="px-3 py-2 font-medium">ผู้รับผิดชอบ</th>
                <th className="px-3 py-2 font-medium">ความสำคัญ</th>
                <th className="px-3 py-2 font-medium">โปรเจกต์</th>
                <th className="px-3 py-2 font-medium">แก้ไขล่าสุด</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.key}
                  className="border-b border-border last:border-0 transition-colors hover:bg-surface-hover"
                >
                  <td className="max-w-md px-3 py-2">
                    <Link
                      href={`/projects/${r.projectKey}/issues/${r.key}`}
                      className="flex items-center gap-2"
                    >
                      <span className="shrink-0 text-base" title={r.typeName}>
                        {r.typeIcon}
                      </span>
                      <span className="min-w-0 truncate hover:text-accent hover:underline">
                        {r.summary}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-muted">
                        {r.key}
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-2">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          STATUS_DOT[r.statusCategory] ?? "bg-foreground/30"
                        }`}
                      />
                      <span className="text-xs">
                        {STATUS_LABEL[r.statusCategory] ?? r.statusCategory}
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    {r.assigneeId ? (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <Avatar
                          id={r.assigneeId}
                          name={r.assigneeName ?? r.assigneeId}
                          image={r.assigneeImage}
                        />
                        <span className="max-w-[10rem] truncate text-xs">
                          {r.assigneeName}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs"
                      title={`Priority: ${r.priority}`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          PRIORITY_COLOR[r.priority] ?? "bg-foreground/30"
                        }`}
                      />
                      {r.priority}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="whitespace-nowrap text-xs text-muted">
                      {r.projectKey}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="whitespace-nowrap text-xs text-muted">
                      {formatDate(r.updatedAt, locale)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

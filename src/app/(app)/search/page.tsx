import { requireUser } from "@/server/auth/session";
import { resolveLocale } from "@/i18n/request";
import {
  advancedSearchIssues,
  getSearchFilterOptions,
  type AdvancedSearchFilters,
} from "@/server/services/search.service";
import {
  STATUS_CATEGORIES,
  PRIORITIES,
  type StatusCategory,
  type Priority,
} from "@/lib/constants";
import { SearchClient } from "@/components/search/SearchClient";

interface Props {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

/** แยกค่า param เป็น array (รองรับทั้ง "a,b" และ ?x=a&x=b) */
function toList(v: string | string[] | undefined): string[] {
  if (!v) return [];
  const raw = Array.isArray(v) ? v : v.split(",");
  return raw.map((s) => s.trim()).filter(Boolean);
}

export const metadata = { title: "ค้นหางาน — แพลนเอง" };

export default async function SearchPage({ searchParams }: Props) {
  const [{ userId }, locale, sp] = await Promise.all([
    requireUser(),
    resolveLocale(),
    searchParams,
  ]);

  const statusSet = new Set<string>(STATUS_CATEGORIES);
  const prioritySet = new Set<string>(PRIORITIES);

  const customFieldFilters: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(sp)) {
    if (!k.startsWith("cf_")) continue;
    const vals = toList(v);
    if (vals.length) customFieldFilters[k.slice(3)] = vals;
  }

  const filters: AdvancedSearchFilters = {
    q: typeof sp.q === "string" ? sp.q : "",
    projectKeys: toList(sp.project),
    statusCategories: toList(sp.status).filter((s) =>
      statusSet.has(s),
    ) as StatusCategory[],
    priorities: toList(sp.priority).filter((p) =>
      prioritySet.has(p),
    ) as Priority[],
    assigneeIds: toList(sp.assignee),
    labels: toList(sp.label),
    customFieldFilters,
  };

  const [options, response] = await Promise.all([
    getSearchFilterOptions(userId),
    advancedSearchIssues(userId, filters),
  ]);

  return (
    <SearchClient
      locale={locale}
      options={options}
      initialFilters={filters}
      response={response}
    />
  );
}

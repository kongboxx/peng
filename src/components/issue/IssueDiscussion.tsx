"use client";

import { useRef, useState } from "react";

import type { CommentView } from "@/server/services/comment.service";
import type { ActivityView } from "@/server/services/activity.service";
import { formatDateTime } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import { REACTION_EMOJIS } from "@/lib/constants";

interface Member {
  id: string;
  name: string;
}

const ACTION_LABEL: Record<ActivityView["action"], string> = {
  created: "สร้างงานนี้",
  updated: "แก้ไข",
  transition: "เปลี่ยนสถานะ",
  commented: "แสดงความคิดเห็น",
  assigned: "มอบหมายงาน",
};

function activityText(a: ActivityView): string {
  if (a.action === "transition" || a.action === "updated") {
    const field = a.field ?? "";
    const from = a.from ?? "—";
    const to = a.to ?? "—";
    return `${ACTION_LABEL[a.action]} ${field}: ${from} → ${to}`;
  }
  return ACTION_LABEL[a.action];
}

export function IssueDiscussion({
  issueKey,
  currentUserId,
  canComment,
  members,
  initialComments,
  activity,
  locale = "th",
}: {
  issueKey: string;
  currentUserId: string;
  canComment: boolean;
  members: Member[];
  initialComments: CommentView[];
  activity: ActivityView[];
  locale?: Locale;
}) {
  const [tab, setTab] = useState<"comments" | "activity">("comments");
  const [comments, setComments] = useState(initialComments);
  const [body, setBody] = useState("");
  const [mentions, setMentions] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const memberName = (id: string) =>
    members.find((m) => m.id === id)?.name ?? "ผู้ใช้";

  function addMention(id: string) {
    if (!id) return;
    const name = memberName(id);
    setBody((b) => `${b}${b && !b.endsWith(" ") ? " " : ""}@${name} `);
    setMentions((m) => (m.includes(id) ? m : [...m, id]));
    taRef.current?.focus();
  }

  async function submit() {
    if (!body.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/issues/${issueKey}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: body.trim(), mentions }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data?.error?.message ?? "ส่งคอมเมนต์ไม่สำเร็จ");
      setComments((c) => [...c, data.comment as CommentView]);
      setBody("");
      setMentions([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(id: string) {
    if (!editBody.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/comments/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: editBody.trim(), mentions: [] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "แก้ไขไม่สำเร็จ");
      setComments((c) =>
        c.map((x) => (x._id === id ? (data.comment as CommentView) : x)),
      );
      setEditingId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  async function react(id: string, emoji: string) {
    setError(null);
    setPickerFor(null);
    try {
      const res = await fetch(`/api/comments/${id}/reactions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data?.error?.message ?? "กด reaction ไม่สำเร็จ");
      setComments((c) =>
        c.map((x) => (x._id === id ? (data.comment as CommentView) : x)),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    }
  }

  async function remove(id: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/comments/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data?.error?.message ?? "ลบไม่สำเร็จ");
      }
      setComments((c) => c.filter((x) => x._id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex gap-1 border-b border-foreground/15">
        <button
          type="button"
          onClick={() => setTab("comments")}
          className={`px-3 py-2 text-sm ${
            tab === "comments"
              ? "border-b-2 border-foreground font-medium"
              : "text-foreground/60"
          }`}
        >
          ความคิดเห็น ({comments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("activity")}
          className={`px-3 py-2 text-sm ${
            tab === "activity"
              ? "border-b-2 border-foreground font-medium"
              : "text-foreground/60"
          }`}
        >
          ประวัติ ({activity.length})
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {tab === "comments" ? (
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col gap-3">
            {comments.length === 0 && (
              <li className="text-sm text-foreground/50">
                ยังไม่มีความคิดเห็น
              </li>
            )}
            {comments.map((c) => (
              <li
                key={c._id}
                className="flex flex-col gap-1 rounded-md border border-foreground/10 px-3 py-2"
              >
                <div className="flex items-center gap-2 text-xs text-foreground/50">
                  <span className="font-medium text-foreground/80">
                    {c.authorName}
                  </span>
                  <span>{formatDateTime(c.createdAt, locale)}</span>
                  {c.edited && <span>(แก้ไขแล้ว)</span>}
                </div>
                {editingId === c._id ? (
                  <div className="flex flex-col gap-2">
                    <textarea
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      rows={3}
                      className="rounded-md border border-foreground/20 bg-transparent px-3 py-2 text-sm outline-none focus:border-foreground/50"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => saveEdit(c._id)}
                        disabled={busy}
                        className="rounded-md bg-foreground px-3 py-1 text-xs font-medium text-background disabled:opacity-60"
                      >
                        บันทึก
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-md border border-foreground/20 px-3 py-1 text-xs"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="whitespace-pre-wrap text-sm">{c.body}</p>

                    {/* reactions (T5.2) — ชิปนับต่ออีโมจิ + ปุ่มเพิ่ม */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {c.reactions.map((r) => (
                        <button
                          key={r.emoji}
                          type="button"
                          onClick={() => canComment && react(c._id, r.emoji)}
                          disabled={!canComment}
                          title={r.mine ? "ยกเลิก reaction" : "กด reaction"}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors ${
                            r.mine
                              ? "border-accent bg-accent-soft text-accent"
                              : "border-border hover:bg-surface-hover"
                          } ${canComment ? "" : "cursor-default"}`}
                        >
                          <span>{r.emoji}</span>
                          <span className="font-medium">{r.count}</span>
                        </button>
                      ))}
                      {canComment && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setPickerFor((p) => (p === c._id ? null : c._id))
                            }
                            aria-label="เพิ่ม reaction"
                            className="flex h-6 w-6 items-center justify-center rounded-full border border-border text-xs text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
                          >
                            +
                          </button>
                          {pickerFor === c._id && (
                            <div className="modal-panel absolute left-0 top-7 z-10 flex gap-1 rounded-full border border-border bg-background p-1 shadow-lg">
                              {REACTION_EMOJIS.map((e) => (
                                <button
                                  key={e}
                                  type="button"
                                  onClick={() => react(c._id, e)}
                                  className="flex h-7 w-7 items-center justify-center rounded-full text-base transition-transform hover:scale-125 motion-reduce:transition-none"
                                >
                                  {e}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {(c.canEdit || c.canDelete) && (
                      <div className="flex gap-3 text-xs text-foreground/50">
                        {c.canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(c._id);
                              setEditBody(c.body);
                            }}
                            className="hover:underline"
                          >
                            แก้ไข
                          </button>
                        )}
                        {c.canDelete && (
                          <button
                            type="button"
                            onClick={() => remove(c._id)}
                            className="hover:underline"
                          >
                            ลบ
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>

          {canComment ? (
            <div className="flex flex-col gap-2">
              <textarea
                ref={taRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={3}
                placeholder="เขียนความคิดเห็น…"
                className="rounded-md border border-foreground/20 bg-transparent px-3 py-2 text-sm outline-none focus:border-foreground/50"
              />
              <div className="flex items-center gap-2">
                <select
                  value=""
                  onChange={(e) => addMention(e.target.value)}
                  className="rounded-md border border-foreground/20 bg-transparent px-2 py-1 text-xs outline-none"
                >
                  <option value="">@ กล่าวถึง…</option>
                  {members
                    .filter((m) => m.id !== currentUserId)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={submit}
                  disabled={busy || !body.trim()}
                  className="rounded-md bg-foreground px-4 py-1.5 text-sm font-medium text-background disabled:opacity-60"
                >
                  {busy ? "กำลังส่ง…" : "ส่งความคิดเห็น"}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-foreground/50">
              คุณไม่มีสิทธิ์แสดงความคิดเห็นในโปรเจกต์นี้ (Viewer)
            </p>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {activity.length === 0 && (
            <li className="text-sm text-foreground/50">ยังไม่มีประวัติ</li>
          )}
          {activity.map((a) => (
            <li
              key={a._id}
              className="flex items-start gap-2 text-sm text-foreground/70"
            >
              <span className="mt-0.5 text-foreground/40">•</span>
              <div className="flex flex-col">
                <span>
                  <span className="font-medium text-foreground/90">
                    {a.actorName}
                  </span>{" "}
                  {activityText(a)}
                </span>
                <span className="text-xs text-foreground/40">
                  {formatDateTime(a.createdAt, locale)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

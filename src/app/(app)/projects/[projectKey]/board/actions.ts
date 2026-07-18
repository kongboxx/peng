"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/server/auth/session";
import {
  addBoardColumn,
  renameBoardColumn,
  deleteBoardColumn,
  moveBoardColumn,
  setBoardColumnWipLimit,
} from "@/server/services/board.service";
import { isAppError } from "@/server/errors/AppError";

type Result = { ok: true } | { error: string };

/** revalidate ทั้งบอร์ดและหน้าโปรเจกต์ (บอร์ดเป็นหน้าหลัก) */
function revalidateBoard(projectKey: string) {
  revalidatePath(`/projects/${projectKey}/board`);
  revalidatePath(`/projects/${projectKey}`);
}

function toResult(err: unknown, tag: string): Result {
  if (isAppError(err)) return { error: err.message };
  console.error(`[${tag}]`, err);
  return { error: "เกิดข้อผิดพลาด กรุณาลองใหม่" };
}

export async function addColumnAction(
  projectKey: string,
  input: { name: string; category: string },
): Promise<Result> {
  const { userId } = await requireUser();
  try {
    await addBoardColumn(projectKey, input, userId);
    revalidateBoard(projectKey);
    return { ok: true };
  } catch (err) {
    return toResult(err, "addColumnAction");
  }
}

export async function renameColumnAction(
  projectKey: string,
  columnId: string,
  name: string,
): Promise<Result> {
  const { userId } = await requireUser();
  try {
    await renameBoardColumn(projectKey, columnId, name, userId);
    revalidateBoard(projectKey);
    return { ok: true };
  } catch (err) {
    return toResult(err, "renameColumnAction");
  }
}

export async function deleteColumnAction(
  projectKey: string,
  columnId: string,
): Promise<Result> {
  const { userId } = await requireUser();
  try {
    await deleteBoardColumn(projectKey, columnId, userId);
    revalidateBoard(projectKey);
    return { ok: true };
  } catch (err) {
    return toResult(err, "deleteColumnAction");
  }
}

export async function moveColumnAction(
  projectKey: string,
  columnId: string,
  direction: "left" | "right",
): Promise<Result> {
  const { userId } = await requireUser();
  try {
    await moveBoardColumn(projectKey, columnId, direction, userId);
    revalidateBoard(projectKey);
    return { ok: true };
  } catch (err) {
    return toResult(err, "moveColumnAction");
  }
}

export async function setColumnWipLimitAction(
  projectKey: string,
  columnId: string,
  limit: number | null,
): Promise<Result> {
  const { userId } = await requireUser();
  try {
    await setBoardColumnWipLimit(projectKey, columnId, limit, userId);
    revalidateBoard(projectKey);
    return { ok: true };
  } catch (err) {
    return toResult(err, "setColumnWipLimitAction");
  }
}

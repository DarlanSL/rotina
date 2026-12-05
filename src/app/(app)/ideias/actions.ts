"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { firstError, ITEM_STATUSES, itemSchema } from "@/lib/validations";
import { failure, success, type ActionResult } from "@/lib/action-result";
import { isAttachmentPathFor, maxBytes, mediaKind } from "@/lib/attachments";
import { checkItemAcceptsAttachment } from "@/lib/queries/attachments";
import { deleteStoredFiles, storedSize } from "@/lib/storage";
import { editableItem, visibleProject } from "@/lib/queries/sharing";
import { notifyShare, projectMembers } from "@/lib/queries/share-notices";
import type { CurrentUser } from "@/lib/session";
import type { ItemStatus } from "@/generated/prisma/enums";

/** Projeto meu ou compartilhado comigo (sem projeto também vale). */
async function ownsProject(userId: string, projectId: string | undefined) {
  if (!projectId) return true;
  return Boolean(await db.project.findFirst({ where: { id: projectId, ...visibleProject(userId) }, select: { id: true } }));
}

/** Avisa os outros participantes quando algo muda num projeto compartilhado. */
async function notifyProject(user: CurrentUser, projectId: string | null | undefined, lines: string[]) {
  if (!projectId || !lines.length) return;
  const members = await projectMembers(projectId);
  if (!members || members.ids.length < 2) return;
  await notifyShare({
    actorId: user.id,
    recipients: members.ids,
    targetKey: `project:${projectId}`,
    title: `@${user.username} mudou o projeto ${members.name}`,
    lines,
    url: `/projetos/${projectId}`,
  });
}

const STATUS_VERB: Record<ItemStatus, string> = {
  OPEN: "Reabriu",
  IN_PROGRESS: "Em andamento",
  DONE: "Concluiu",
  DISCARDED: "Descartou",
};

export async function createItem(formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = itemSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return failure(firstError(parsed.error));
  const { remindAt, projectId, ...data } = parsed.data;
  if (!(await ownsProject(user.id, projectId))) return failure("Projeto inválido");

  const item = await db.item.create({
    data: { ...data, userId: user.id, projectId, remindAt: remindAt ? new Date(remindAt) : null },
    select: { id: true },
  });
  await notifyProject(user, projectId, [`Adicionou: ${data.title}`]);
  revalidatePath("/", "layout");
  return success("Salvo", item.id);
}

export async function updateItem(id: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = itemSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return failure(firstError(parsed.error));
  const { remindAt, projectId, content, notifyBefore, ...data } = parsed.data;
  if (!(await ownsProject(user.id, projectId))) return failure("Projeto inválido");

  const before = await db.item.findFirst({ where: { id, ...editableItem(user.id) }, select: { projectId: true } });
  if (!before) return failure("Item não encontrado");
  const { count } = await db.item.updateMany({
    where: { id, ...editableItem(user.id) },
    data: {
      ...data,
      content: content ?? null,
      projectId: projectId ?? null,
      remindAt: remindAt ? new Date(remindAt) : null,
      notifyBefore: notifyBefore ?? null,
    },
  });
  if (!count) return failure("Item não encontrado");
  await notifyProject(user, projectId ?? before.projectId, [`Editou: ${data.title}`]);
  revalidatePath("/", "layout");
  return success("Atualizado");
}

export async function setItemStatus(id: string, status: ItemStatus): Promise<ActionResult> {
  const user = await requireUser();
  if (!ITEM_STATUSES.includes(status)) return failure("Status inválido");

  const item = await db.item.findFirst({ where: { id, ...editableItem(user.id) }, select: { title: true, projectId: true } });
  if (!item) return failure("Item não encontrado");
  await db.item.update({ where: { id }, data: { status, completedAt: status === "DONE" ? new Date() : null } });
  await notifyProject(user, item.projectId, [`${STATUS_VERB[status]}: ${item.title}`]);
  revalidatePath("/", "layout");
  return success(status === "DONE" ? "Marcado como realizado" : "Status atualizado");
}

/** Transforma uma ideia/anotação em melhoria acompanhável de um projeto. */
export async function promoteToImprovement(id: string, projectId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!(await ownsProject(user.id, projectId))) return failure("Projeto inválido");

  const { count } = await db.item.updateMany({
    where: { id, ...editableItem(user.id) },
    data: { type: "IMPROVEMENT", projectId, status: "OPEN", completedAt: null },
  });
  if (!count) return failure("Item não encontrado");
  revalidatePath("/", "layout");
  return success("Promovida a melhoria");
}

export async function deleteItem(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const item = await db.item.findFirst({ where: { id, ...editableItem(user.id) }, select: { title: true, projectId: true } });
  if (!item) return failure("Item não encontrado");
  // anexos de qualquer participante que estejam neste item
  const files = await db.attachment.findMany({ where: { itemId: id }, select: { pathname: true } });
  await db.item.delete({ where: { id } });
  await deleteStoredFiles(files.map((f) => f.pathname));
  await notifyProject(user, item.projectId, [`Excluiu: ${item.title}`]);
  revalidatePath("/", "layout");
  return success("Excluído");
}

/** Registra uma foto/vídeo já enviado ao armazenamento. Tamanho é conferido no próprio arquivo guardado. */
export async function attachMedia(
  itemId: string,
  file: { pathname: string; name: string; contentType: string },
): Promise<ActionResult> {
  const user = await requireUser();
  const kind = mediaKind(file.contentType);
  if (!kind || !isAttachmentPathFor(itemId, file.pathname)) return failure("Anexo inválido");
  const problem = await checkItemAcceptsAttachment(user.id, itemId);
  if (problem) return failure(problem);

  const size = await storedSize(file.pathname);
  if (size === null) return failure("Arquivo não encontrado. Envie de novo.");
  if (size > maxBytes(kind)) {
    await deleteStoredFiles([file.pathname]);
    return failure("Arquivo grande demais");
  }

  await db.attachment.create({
    data: {
      userId: user.id,
      itemId,
      pathname: file.pathname,
      name: file.name.slice(0, 200) || "arquivo",
      contentType: file.contentType,
      size,
    },
  });
  revalidatePath("/", "layout");
  return success();
}

export async function deleteAttachment(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const attachment = await db.attachment.findFirst({
    where: { id, OR: [{ userId: user.id }, { item: editableItem(user.id) }] },
    select: { pathname: true },
  });
  if (!attachment) return failure("Anexo não encontrado");
  await db.attachment.delete({ where: { id } });
  await deleteStoredFiles([attachment.pathname]);
  revalidatePath("/", "layout");
  return success("Anexo excluído");
}

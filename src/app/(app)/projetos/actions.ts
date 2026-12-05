"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { firstError, groupNameSchema, projectSchema } from "@/lib/validations";
import { MAX_SHARES, resolveUsers, visibleProject } from "@/lib/queries/sharing";
import { notifyShare, projectMembers } from "@/lib/queries/share-notices";
import { failure, success, type ActionResult } from "@/lib/action-result";

function isDuplicateName(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** Grupo escolhido no formulário, se for do usuário ("" = sem grupo). */
async function ownGroupId(userId: string, groupId: string | undefined) {
  if (!groupId) return null;
  const group = await db.projectGroup.findFirst({ where: { id: groupId, userId }, select: { id: true } });
  return group?.id ?? null;
}

export async function createProject(formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = projectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return failure(firstError(parsed.error));
  const { groupId, ...data } = parsed.data;

  try {
    await db.project.create({ data: { ...data, groupId: await ownGroupId(user.id, groupId), userId: user.id } });
  } catch (error) {
    if (isDuplicateName(error)) return failure("Já existe um projeto com esse nome");
    throw error;
  }
  revalidatePath("/", "layout");
  return success("Projeto criado");
}

export async function updateProject(id: string, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = projectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return failure(firstError(parsed.error));
  const { description, color, name, groupId } = parsed.data;
  const project = await db.project.findFirst({ where: { id, ...visibleProject(user.id) }, select: { userId: true } });
  if (!project) return failure("Projeto não encontrado");
  const mine = project.userId === user.id;

  try {
    await db.project.update({
      where: { id },
      data: {
        name,
        description: description ?? null,
        color: color ?? null,
        // o grupo é só de quem criou
        ...(mine ? { groupId: await ownGroupId(user.id, groupId) } : {}),
      },
    });
  } catch (error) {
    if (isDuplicateName(error)) return failure("Já existe um projeto com esse nome");
    throw error;
  }
  revalidatePath("/", "layout");
  return success("Projeto atualizado");
}

export async function setProjectArchived(id: string, archived: boolean): Promise<ActionResult> {
  const user = await requireUser();
  const { count } = await db.project.updateMany({ where: { id, userId: user.id }, data: { archived } });
  if (!count) return failure("Projeto não encontrado");
  revalidatePath("/", "layout");
  return success(archived ? "Projeto arquivado" : "Projeto reativado");
}

// ---------- Compartilhar ----------

/** Dono compartilha o projeto com outro usuário: ele vê e edita os itens. */
export async function shareProject(projectId: string, username: string): Promise<ActionResult> {
  const user = await requireUser();
  const project = await db.project.findFirst({
    where: { id: projectId, userId: user.id },
    select: { name: true, shares: { select: { userId: true } } },
  });
  if (!project) return failure("Projeto não encontrado");
  const resolved = await resolveUsers(username, user.id);
  if (!resolved.ok) return failure(resolved.error);
  if (!resolved.ids.length) return failure("Informe o usuário de outra pessoa");
  const added = resolved.ids.filter((id) => !project.shares.some((s) => s.userId === id));
  if (project.shares.length + added.length > MAX_SHARES) return failure(`Compartilhe com até ${MAX_SHARES} pessoas`);

  await db.projectShare.createMany({ data: added.map((userId) => ({ projectId, userId })), skipDuplicates: true });
  if (added.length) {
    await notifyShare({
      actorId: user.id,
      recipients: added,
      targetKey: `project:${projectId}`,
      title: `@${user.username} compartilhou o projeto ${project.name} com você`,
      lines: ["Vocês podem ver e editar os itens juntos"],
      url: `/projetos/${projectId}`,
    });
  }
  revalidatePath("/", "layout");
  return success("Projeto compartilhado");
}

/** Dono tira alguém do projeto. */
export async function unshareProject(projectId: string, userId: string): Promise<ActionResult> {
  const user = await requireUser();
  const project = await db.project.findFirst({ where: { id: projectId, userId: user.id }, select: { name: true } });
  if (!project) return failure("Projeto não encontrado");
  const { count } = await db.projectShare.deleteMany({ where: { projectId, userId } });
  if (!count) return failure("Não encontrado");
  await notifyShare({
    actorId: user.id,
    recipients: [userId],
    targetKey: `project:${projectId}`,
    title: `@${user.username} tirou você do projeto ${project.name}`,
    lines: ["O projeto não aparece mais para você"],
    url: "/projetos",
  });
  revalidatePath("/", "layout");
  return success("Acesso removido");
}

/** Quem recebeu o projeto deixa de vê-lo (os itens que criou ficam no projeto). */
export async function leaveProject(projectId: string): Promise<ActionResult> {
  const user = await requireUser();
  const { count } = await db.projectShare.deleteMany({ where: { projectId, userId: user.id } });
  if (!count) return failure("Projeto não encontrado");
  const members = await projectMembers(projectId);
  if (members) {
    await notifyShare({
      actorId: user.id,
      recipients: members.ids,
      targetKey: `project:${projectId}`,
      title: `@${user.username} saiu do projeto ${members.name}`,
      lines: ["Não vê mais o projeto"],
      url: `/projetos/${projectId}`,
    });
  }
  revalidatePath("/", "layout");
  redirect("/projetos");
}

// ---------- Grupos de projetos ----------

export async function createProjectGroup(name: string): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = groupNameSchema.safeParse(name);
  if (!parsed.success) return failure(firstError(parsed.error));
  try {
    const group = await db.projectGroup.create({ data: { userId: user.id, name: parsed.data }, select: { id: true } });
    revalidatePath("/projetos", "layout");
    return success(`Grupo "${parsed.data}" criado`, group.id);
  } catch (error) {
    if (isDuplicateName(error)) return failure("Já existe um grupo com esse nome");
    throw error;
  }
}

export async function renameProjectGroup(id: string, name: string): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = groupNameSchema.safeParse(name);
  if (!parsed.success) return failure(firstError(parsed.error));
  try {
    const { count } = await db.projectGroup.updateMany({ where: { id, userId: user.id }, data: { name: parsed.data } });
    if (!count) return failure("Grupo não encontrado");
  } catch (error) {
    if (isDuplicateName(error)) return failure("Já existe um grupo com esse nome");
    throw error;
  }
  revalidatePath("/projetos", "layout");
  return success("Grupo renomeado");
}

/** Exclui o grupo; os projetos dele ficam "Sem grupo". */
export async function deleteProjectGroup(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const { count } = await db.projectGroup.deleteMany({ where: { id, userId: user.id } });
  if (!count) return failure("Grupo não encontrado");
  revalidatePath("/projetos", "layout");
  return success("Grupo excluído (os projetos ficaram sem grupo)");
}

/** Exclui o projeto; os itens ficam soltos (projectId = null). */
export async function deleteProject(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const { count } = await db.project.deleteMany({ where: { id, userId: user.id } });
  if (!count) return failure("Projeto não encontrado");
  revalidatePath("/", "layout");
  redirect("/projetos");
}

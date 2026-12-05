import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/session";
import { visibleProject } from "@/lib/queries/sharing";

const sharingInclude = {
  user: { select: { username: true } },
  shares: { select: { user: { select: { id: true, username: true } } }, orderBy: { createdAt: "asc" } },
} as const;

/** Progresso das melhorias: realizadas / (total - descartadas). */
export function improvementProgress(statuses: string[]) {
  const relevant = statuses.filter((s) => s !== "DISCARDED");
  const done = relevant.filter((s) => s === "DONE").length;
  return { done, total: relevant.length, percent: relevant.length ? Math.round((done / relevant.length) * 100) : 0 };
}

export async function listProjects(user: CurrentUser, includeArchived = false) {
  const projects = await db.project.findMany({
    where: { ...visibleProject(user.id), archived: includeArchived ? undefined : false },
    orderBy: [{ archived: "asc" }, { createdAt: "desc" }],
    include: { items: { select: { type: true, status: true } }, ...sharingInclude },
  });
  return projects.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    color: p.color,
    archived: p.archived,
    // o grupo é de quem criou: para quem recebeu, o projeto fica em "Compartilhados comigo"
    groupId: p.userId === user.id ? p.groupId : null,
    mine: p.userId === user.id,
    owner: p.user.username,
    sharedWith: p.shares.map((s) => s.user.username),
    progress: improvementProgress(p.items.filter((i) => i.type === "IMPROVEMENT").map((i) => i.status)),
    pendingItems: p.items.filter((i) => i.status === "OPEN" || i.status === "IN_PROGRESS").length,
  }));
}

export type ProjectSummary = Awaited<ReturnType<typeof listProjects>>[number];

/** Grupos do usuário (Pessoais, Trabalho, Viagem…), em ordem alfabética. */
export async function listProjectGroups(user: CurrentUser) {
  return db.projectGroup.findMany({
    where: { userId: user.id },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export type ProjectGroupOption = Awaited<ReturnType<typeof listProjectGroups>>[number];

export async function listProjectOptions(user: CurrentUser) {
  return db.project.findMany({
    where: { ...visibleProject(user.id), archived: false },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export async function getProject(user: CurrentUser, id: string) {
  const p = await db.project.findFirst({ where: { id, ...visibleProject(user.id) }, include: sharingInclude });
  if (!p) return null;
  return {
    ...p,
    mine: p.userId === user.id,
    owner: p.user.username,
    members: p.shares.map((s) => s.user),
  };
}

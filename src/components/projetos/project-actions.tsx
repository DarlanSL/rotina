"use client";

import { ArchiveIcon, ArchiveRestoreIcon, LogOutIcon, PencilIcon, UserPlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/confirm-delete";
import { useAction } from "@/components/use-action";
import { ProjectFormDialog } from "@/components/projetos/project-form";
import { deleteProject, leaveProject, setProjectArchived, shareProject, unshareProject } from "@/app/(app)/projetos/actions";
import { ConfirmAction } from "@/components/confirm-action";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useState } from "react";

type ProjectData = {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  archived: boolean;
  groupId: string | null;
};
type Member = { id: string; username: string };

export function ProjectActions({
  project,
  groups,
  mine,
  owner,
  members,
}: {
  project: ProjectData;
  groups: { id: string; name: string }[];
  /** Sou o dono? Só o dono compartilha, arquiva e exclui */
  mine: boolean;
  owner: string;
  members: Member[];
}) {
  const { pending, run } = useAction();

  if (!mine) {
    return (
      <>
        <ProjectFormDialog
          project={project}
          trigger={
            <Button variant="outline" size="sm">
              <PencilIcon /> Editar
            </Button>
          }
        />
        <ConfirmAction
          title={`Sair do projeto "${project.name}"?`}
          description={`Ele deixa de aparecer para você, mas continua para @${owner}. O que você criou nele fica no projeto.`}
          confirmLabel="Sair"
          action={() => leaveProject(project.id)}
          trigger={
            <Button variant="outline" size="sm">
              <LogOutIcon /> Sair do projeto
            </Button>
          }
        />
      </>
    );
  }

  return (
    <>
      <ShareProjectDialog projectId={project.id} members={members} />
      <ProjectFormDialog
        project={project}
        groups={groups}
        trigger={
          <Button variant="outline" size="sm">
            <PencilIcon /> Editar
          </Button>
        }
      />
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => run(() => setProjectArchived(project.id, !project.archived))}
      >
        {project.archived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
        {project.archived ? "Reativar" : "Arquivar"}
      </Button>
      <ConfirmDelete what="projeto (os itens serão mantidos sem projeto)" action={() => deleteProject(project.id)} />
    </>
  );
}

function ShareProjectDialog({ projectId, members }: { projectId: string; members: Member[] }) {
  const [username, setUsername] = useState("");
  const { pending, run } = useAction();

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <UserPlusIcon /> Compartilhar{members.length ? ` (${members.length})` : ""}
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Compartilhar projeto</DialogTitle>
          <DialogDescription>
            Quem receber vê o projeto e cria, edita e conclui os itens dele. Os avisos de mudança chegam para todos.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => shareProject(projectId, username),
              () => setUsername(""),
            );
          }}
        >
          <Input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="usuário (ex: ana)"
            aria-label="Usuário"
            required
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <Button type="submit" disabled={pending}>
            Compartilhar
          </Button>
        </form>
        {members.length > 0 && (
          <ul className="grid gap-1" aria-label="Pessoas com acesso">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between rounded-lg bg-muted/60 py-1 pr-1 pl-3 text-sm">
                @{m.username}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remover @${m.username}`}
                  disabled={pending}
                  onClick={() => run(() => unshareProject(projectId, m.id))}
                >
                  <XIcon />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

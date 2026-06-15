import { notFound, redirect } from "next/navigation";
import { materializeDoc } from "@thorneai/db";

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { BranchActions } from "@/components/curriculum/admin-docs/branch-actions";
import { BranchEditorClient } from "@/components/curriculum/admin-docs/BranchEditorClient";
import {
  AdminPage,
  AdminPageHeader,
} from "@/components/admin/layout/AdminPage";

export const dynamic = "force-dynamic";

export default async function CurriculumDocBranchEditorPage({
  params,
}: {
  params: Promise<{ docId: string; branchId: string }>;
}) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const { docId, branchId } = await params;

  const branch = await prisma.curriculumDocBranch.findUnique({
    where: { id: branchId },
    select: {
      id: true,
      docId: true,
      name: true,
      status: true,
      forkedAtVersion: true,
    },
  });

  if (!branch || branch.docId !== docId) {
    notFound();
  }

  if (branch.status !== "OPEN") {
    redirect(`/admin/curriculum/docs/${docId}`);
  }

  const [plate, forkedFromVersion] = await Promise.all([
    materializeDoc(docId, { branchId }),
    branch.forkedAtVersion
      ? prisma.curriculumDocVersion.findUnique({
          where: { id: branch.forkedAtVersion },
          select: { name: true },
        })
      : Promise.resolve(null),
  ]);

  return (
    <AdminPage>
      <AdminPageHeader
        title={
          <span className="font-mono text-base">{branch.name}</span>
        }
        description="Open branch"
        actions={
          <BranchActions
            docId={docId}
            branchId={branch.id}
            branchName={branch.name}
            status="OPEN"
          />
        }
      />

      <BranchEditorClient
        docId={docId}
        branchId={branch.id}
        branchName={branch.name}
        initialContent={plate as unknown[]}
        forkedFromVersionName={forkedFromVersion?.name ?? null}
      />
    </AdminPage>
  );
}

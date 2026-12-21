import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import EditarUsuarioForm from "./EditarUsuarioForm";

export default async function EditarUsuarioPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("SUPER");
  const { id } = await params;
  const usuario = await db.usuario.findUnique({
    where: { id: Number(id) },
    include: { missoes: true },
  });
  if (!usuario) notFound();
  const missoes = await db.missao.findMany({ orderBy: { id: "desc" } });
  const setores = (await db.setor.findMany({ orderBy: { nome: "asc" } })).map((s) => s.nome);

  return (
    <div className="max-w-2xl">
      <Link href="/configuracoes?aba=usuarios" className="btn-link text-sm">
        ← Configurações · Usuários
      </Link>
      <h1 className="page-title mt-2 mb-6">Editar usuário</h1>
      <EditarUsuarioForm
        usuario={{
          id: usuario.id,
          nome: usuario.nome,
          role: usuario.role,
          setor: usuario.setor,
          missaoIds: usuario.missoes.map((v) => v.missaoId),
        }}
        missoes={missoes}
        setores={setores}
      />
    </div>
  );
}

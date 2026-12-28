import Link from "next/link";

// botões no alto da tela de Camisetas dos Neocampistas: a lista por tribo (padrão) ou a visualização em etiquetas
export default function Visualizacao({ atual }: { atual: "lista" | "etiquetas" }) {
  const opcoes = [
    { id: "lista", nome: "Por tribo", href: "/camisetas-neocampistas" },
    { id: "etiquetas", nome: "Etiquetas", href: "/camisetas-neocampistas/etiquetas" },
  ] as const;
  return (
    <nav aria-label="Visualização" className="print:hidden inline-flex rounded-lg border border-[var(--line)] bg-white p-0.5 text-sm">
      {opcoes.map((o) => (
        <Link
          key={o.id}
          href={o.href}
          aria-current={o.id === atual ? "page" : undefined}
          className={`rounded-md px-3 py-1.5 ${o.id === atual ? "bg-[var(--ink)] font-medium text-white" : "text-[var(--ink-soft)] hover:text-[var(--ink)]"}`}
        >
          {o.nome}
        </Link>
      ))}
    </nav>
  );
}

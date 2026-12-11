// Selfie enviada na ficha online (só SUPER, ADMIN e secretaria chegam a esta tela; a rota confere de novo).
export default function SelfieFicha({ fichaOnlineId, nome, versao }: { fichaOnlineId: number; nome: string; versao: Date | null | undefined }) {
  if (!versao) {
    return <p className="text-sm text-[var(--ink-soft)]/80">Sem selfie (ficha enviada antes de a selfie ser obrigatória).</p>;
  }
  const src = `/api/fichas/online/${fichaOnlineId}/selfie?v=${versao.getTime()}`;
  return (
    <a href={src} target="_blank" rel="noopener" title="Abrir a selfie em tamanho real" className="inline-block">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagem protegida servida pela própria API */}
      <img src={src} alt={`Selfie de ${nome}`} className="h-36 w-36 rounded-xl object-cover ring-1 ring-black/10" />
    </a>
  );
}

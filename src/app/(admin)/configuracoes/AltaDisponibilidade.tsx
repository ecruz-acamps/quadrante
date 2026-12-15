"use client";

import { useActionState, useState, useTransition } from "react";
import { alternarServidorAction, configurarHaAction, desativarHaAction, type EstadoConfigHa } from "./actionsHa";
import type { InfoHa } from "@/lib/haConfig";
import type { ResumoHa } from "@/lib/haEstado";

export default function AltaDisponibilidade({
  info,
  resumo,
  hostname,
}: {
  info: InfoHa | null;
  resumo: ResumoHa | null;
  hostname: string | null;
}) {
  const [estado, acao, pendente] = useActionState<EstadoConfigHa | null, FormData>(configurarHaAction, null);
  const [papel, setPapel] = useState<string>(info?.papel ?? "");
  const [copiado, setCopiado] = useState(false);
  const [desativando, iniciarDesativar] = useTransition();
  const [msgDesativar, setMsgDesativar] = useState<EstadoConfigHa | null>(null);
  const [alternando, iniciarAlternar] = useTransition();
  const [msgAlternar, setMsgAlternar] = useState<EstadoConfigHa | null>(null);
  const [editando, setEditando] = useState(!info?.papel);
  const enviado = (k: string) => estado?.valores?.[k];
  const papelInicial = enviado("papel") ?? info?.papel ?? "";

  if (!info) {
    return (
      <div className="card p-4">
        <p className="text-sm text-[var(--ink-soft)]/80">
          As peças da alta disponibilidade não estão instaladas neste servidor. Rode o <code>install.sh</code> de novo para
          instalá-las (não liga nada sozinho).
        </p>
      </div>
    );
  }

  // o botão só aparece útil com a reserva respondendo e a réplica em dia (o script confere de novo)
  const podeAlternar = Boolean(resumo && resumo.avisos.length === 0 && resumo.outro.includes(": reserva"));

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(info.chavePublica);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // sem permissão para a área de transferência: a pessoa seleciona o texto
    }
  };

  return (
    <div className="card p-4 space-y-5 text-sm">
      <p className="text-[var(--ink-soft)]/80">
        Um segundo servidor, em outro local, recebe a cópia do banco a cada ~1 segundo pela VPN. Se este cair, chega um
        aviso no seu celular e o outro assume com um comando. Passo a passo em <code>docs/alta-disponibilidade.md</code>.
      </p>

      {resumo && (
        <div className="space-y-1">
          <p>{resumo.este}</p>
          <p>{resumo.outro}</p>
          <p className="text-[var(--ink-soft)]/70">{resumo.versoes}</p>
          {resumo.testemunha && <p className="text-[var(--ink-soft)]/70">{resumo.testemunha}</p>}
          {resumo.avisos.map((a) => (
            <p key={a} role="alert" className="mt-2 rounded-lg border border-[var(--signal)]/40 bg-[var(--signal)]/10 px-3 py-2 text-[var(--signal)]">
              ⚠ {a}
            </p>
          ))}
          {resumo.avisos.length === 0 && <p className="text-green-800">✓ Réplica em dia.</p>}
        </div>
      )}
      {info.papel && !resumo && <p className="text-[var(--ink-soft)]/80">Configurado como <strong>{info.papel}</strong>. A primeira checagem sai em até 1 minuto.</p>}

      <div>
        <p className="font-medium text-[var(--ink)] mb-1">Chave deste servidor</p>
        <p className="text-xs text-[var(--ink-soft)]/70 mb-2">Cole esta linha na tela do outro servidor, no campo “Chave do outro servidor”.</p>
        <div className="flex gap-2 items-start">
          <code className="block flex-1 break-all rounded border border-[var(--line)] bg-[var(--paper)] px-2 py-1 text-xs select-all">{info.chavePublica}</code>
          <button type="button" onClick={copiar} className="rounded border border-[var(--line)] px-3 py-1 text-xs whitespace-nowrap">
            {copiado ? "✓ Copiada" : "Copiar"}
          </button>
        </div>
      </div>

      {info.papel === "ativo" && !editando && (
        <div className="space-y-2">
          <p className="font-medium text-[var(--ink)]">Alternar servidor</p>
          <p className="text-xs text-[var(--ink-soft)]/70">
            Passa o sistema para {info.outroNome ?? "o outro servidor"} (por exemplo, para fazer manutenção neste). O sistema fica fora do ar
            por cerca de 1 minuto e volta no mesmo endereço; este servidor vira a reserva. Para voltar, use o mesmo botão na tela do outro.
          </p>
          {!podeAlternar && (
            <p className="text-xs text-[var(--ink-soft)]/70">Disponível quando {info.outroNome ?? "o outro servidor"} estiver como reserva e a réplica em dia.</p>
          )}
          <button
            type="button"
            disabled={!podeAlternar || alternando || Boolean(msgAlternar?.ok)}
            onClick={() => {
              if (!window.confirm(`Passar o sistema para ${info.outroNome ?? "o outro servidor"}? Ele fica fora do ar por cerca de 1 minuto, e este servidor vira a reserva.`)) return;
              iniciarAlternar(async () => setMsgAlternar(await alternarServidorAction()));
            }}
            className="rounded border border-[var(--line)] px-4 py-2 disabled:opacity-50"
          >
            {alternando ? "Pedindo…" : `Alternar para ${info.outroNome ?? "o outro servidor"}`}
          </button>
          {msgAlternar?.erro && <p className="text-[var(--signal)]">{msgAlternar.erro}</p>}
          {msgAlternar?.ok && <p className="text-green-700">{msgAlternar.ok}</p>}
        </div>
      )}

      {info.papel && !editando ? (
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => setEditando(true)} className="rounded border border-[var(--line)] px-4 py-2">
            Alterar configuração
          </button>
          <button
            type="button"
            disabled={desativando}
            onClick={() => {
              if (!window.confirm("Desativar a alta disponibilidade? A réplica para e este servidor volta a ser um servidor único.")) return;
              iniciarDesativar(async () => setMsgDesativar(await desativarHaAction()));
            }}
            className="rounded px-4 py-2 border border-[var(--signal)]/30 text-[var(--signal)]"
          >
            {desativando ? "Desativando…" : "Desativar alta disponibilidade"}
          </button>
        </div>
      ) : (
        <form
          action={acao}
          className="space-y-3"
          onSubmit={(e) => {
            if (papel === "reserva" && !window.confirm("Este servidor vai virar a RESERVA: em ~20 segundos o sistema aqui para e só volta se ele for promovido. Continuar?")) {
              e.preventDefault();
            }
          }}
        >
          <fieldset className="space-y-1">
            <legend className="font-medium text-[var(--ink)] mb-1">Este servidor é</legend>
            <label className="flex gap-2 items-start">
              {/* sem `checked` controlado: o React desmarca os rádios ao limpar o form depois de enviar */}
              <input type="radio" name="papel" value="ativo" defaultChecked={papelInicial === "ativo"} onChange={() => setPapel("ativo")} required />
              <span><strong>o ativo</strong>: o que está no ar hoje e atende o sistema</span>
            </label>
            <label className="flex gap-2 items-start">
              <input type="radio" name="papel" value="reserva" defaultChecked={papelInicial === "reserva"} onChange={() => setPapel("reserva")} />
              <span><strong>a reserva</strong>: fica parado, recebendo a cópia (configure-o por último)</span>
            </label>
          </fieldset>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-[var(--ink-soft)]/80">Nome deste servidor</span>
              <input name="esteNome" required maxLength={40} defaultValue={enviado("esteNome") ?? info.esteNome ?? ""} placeholder="Servidor 1" className="input" />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--ink-soft)]/80">Nome do outro servidor</span>
              <input name="outroNome" required maxLength={40} defaultValue={enviado("outroNome") ?? info.outroNome ?? ""} placeholder="Servidor 2" className="input" />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--ink-soft)]/80">IP do outro servidor na VPN</span>
              <input name="outroIp" required inputMode="decimal" defaultValue={enviado("outroIp") ?? info.outroIp ?? ""} placeholder="10.0.0.2" className="input" />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--ink-soft)]/80">Endereço público do sistema</span>
              <input name="endereco" defaultValue={enviado("endereco") ?? info.endereco ?? hostname ?? ""} placeholder="quadrante.movimentocampista.com.br" className="input" />
            </label>
          </div>

          <label className="block">
            <span className="text-xs text-[var(--ink-soft)]/80">
              Webhook do Discord para os avisos (um canal privado só seu, com as notificações do celular ligadas)
              {info.webhookConfigurado && " — em branco mantém o atual"}
            </span>
            <input
              name="webhook"
              type="password"
              autoComplete="off"
              required={!info.webhookConfigurado}
              defaultValue={enviado("webhook") ?? ""}
              placeholder="https://discord.com/api/webhooks/…"
              className="input"
            />
          </label>

          <label className="block">
            <span className="text-xs text-[var(--ink-soft)]/80">Chave do outro servidor (copie da tela dele: Configurações › Alta disponibilidade)</span>
            <textarea name="chaveOutro" required rows={2} defaultValue={enviado("chaveOutro") ?? ""} placeholder="ssh-ed25519 AAAA… quadrante-ha@…" className="input font-mono text-xs" />
          </label>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="trocaAutomatica"
              value="1"
              defaultChecked={enviado("trocaAutomatica") !== undefined ? enviado("trocaAutomatica") === "1" : (info.papel ? info.trocaAutomatica : true)}
              className="mt-1"
            />
            <span>
              Troca automática
              <span className="block text-xs text-[var(--ink-soft)]/70">
                Se o ativo sumir por 3 minutos (nem pela VPN nem pelo endereço público) e a reserva tiver internet, a reserva assume
                sozinha. O ativo que perde a VPN e o próprio endereço público se rebaixa em 1 minuto, para nunca haver dois no ar.
                Quem volta, volta como reserva. Precisa do endereço público.
              </span>
            </span>
          </label>

          <details className="text-xs text-[var(--ink-soft)]/70">
            <summary className="cursor-pointer">Avançado</summary>
            <label className="block mt-2">
              <span>Porta SSH do outro servidor</span>
              <input name="sshPorta" inputMode="numeric" defaultValue={enviado("sshPorta") ?? info.sshPorta ?? "22"} className="input" />
            </label>
          </details>

          {!info.litestreamInstalado && (
            <p className="text-[var(--signal)]">O Litestream não está instalado neste servidor: rode o <code>install.sh</code> de novo antes.</p>
          )}
          {estado?.erro && <p className="text-[var(--signal)]">{estado.erro}</p>}
          {estado?.ok && <p className="text-green-700">{estado.ok}</p>}

          <div className="flex gap-3">
            <button disabled={pendente || !info.litestreamInstalado} className="btn-primary px-4 py-2">
              {pendente ? "Configurando…" : "Salvar e ligar"}
            </button>
            {info.papel && (
              <button type="button" onClick={() => setEditando(false)} className="rounded border border-[var(--line)] px-4 py-2">
                Cancelar
              </button>
            )}
          </div>
        </form>
      )}

      {msgDesativar?.erro && <p className="text-[var(--signal)]">{msgDesativar.erro}</p>}
      {msgDesativar?.ok && <p className="text-green-700">{msgDesativar.ok}</p>}

      <p className="pt-1 text-xs text-[var(--ink-soft)]/60">
        Para manutenção, use “Alternar servidor” acima. Se o ativo cair, a troca automática assume; sem ela, a troca é feita no
        terminal da reserva (lá o sistema fica parado): <code>sudo quadrante-ha promover</code>.
      </p>
    </div>
  );
}

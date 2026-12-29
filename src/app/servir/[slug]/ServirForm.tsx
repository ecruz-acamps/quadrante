"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { unstable_isUnrecognizedActionError } from "next/navigation";
import { apagarFormularioGuardado, guardarFormulario, lerFormularioGuardado, preencherFormulario } from "@/lib/formularioGuardado";
import { enviarCandidatura } from "@/lib/actionsServir";
import { OUTRA, type PerguntaForm } from "@/lib/servirRespostas";

type Resultado = Awaited<ReturnType<typeof enviarCandidatura>> | null;

function Campo({ rotulo, erro, children }: { rotulo: string; erro?: string; children: React.ReactNode }) {
  return (
    <div className="text-sm">
      <span className="text-[var(--ink)] font-medium block">{rotulo}</span>
      {children}
      {erro && (
        <p role="alert" className="text-[var(--signal)] text-xs mt-1">
          {erro}
        </p>
      )}
    </div>
  );
}

function SimNao({ nome, obrigatorio, onChange }: { nome: string; obrigatorio?: boolean; onChange?: (v: string) => void }) {
  return (
    <div className="flex gap-4 mt-1">
      {["Sim", "Não"].map((v) => (
        <label key={v} className="flex items-center gap-2">
          <input type="radio" name={nome} value={v} required={obrigatorio} onChange={() => onChange?.(v)} />
          {v}
        </label>
      ))}
    </div>
  );
}

export function PerguntaCampo({ p, erro }: { p: PerguntaForm; erro?: string }) {
  const nome = `p_${p.id}`;
  const rotulo = p.titulo + (p.obrigatoria ? " *" : "");
  const escolha = p.tipo === "ESCOLHA_UMA" || p.tipo === "ESCOLHA_VARIAS";
  return (
    <Campo rotulo={rotulo} erro={erro}>
      {p.tipo === "TEXTO_CURTO" && <input name={nome} maxLength={200} className="input mt-1" />}
      {p.tipo === "TEXTO_LONGO" && <textarea name={nome} maxLength={2000} rows={4} className="input mt-1" />}
      {p.tipo === "NUMERO" && <input name={nome} inputMode="numeric" maxLength={12} className="input mt-1" />}
      {p.tipo === "DATA" && <input name={nome} type="date" className="input mt-1" />}
      {p.tipo === "SIM_NAO" && <SimNao nome={nome} />}
      {escolha && (
        <div className="mt-1 space-y-1 max-h-72 overflow-auto">
          {p.opcoes.map((o) => (
            <label key={o} className="flex items-start gap-2">
              <input type={p.tipo === "ESCOLHA_UMA" ? "radio" : "checkbox"} name={nome} value={o} className="mt-1" />
              <span>{o}</span>
            </label>
          ))}
          {p.permiteOutra && (
            <div className="flex items-center gap-2">
              <input type={p.tipo === "ESCOLHA_UMA" ? "radio" : "checkbox"} name={nome} value={OUTRA} />
              <input name={`${nome}_outra`} placeholder="Outra:" maxLength={200} className="input" />
            </div>
          )}
        </div>
      )}
    </Campo>
  );
}

export default function ServirForm({
  missaoId,
  missaoNome,
  datas,
  perguntas,
}: {
  missaoId: number;
  missaoNome: string;
  datas: string | null;
  perguntas: PerguntaForm[];
}) {
  const [estado, setEstado] = useState<Resultado>(null);
  const [casado, setCasado] = useState("");
  const [pending, startTransition] = useTransition();
  const [desatualizada, setDesatualizada] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const restaurar = useRef<[string, string][] | null>(null);
  const chave = `quadrante:servir:${missaoId}`;
  const erros: Record<string, string> = (estado && "erros" in estado && estado.erros) || {};

  // voltou de um recarregamento por atualização do sistema: devolve as respostas guardadas
  useEffect(() => {
    const guardado = lerFormularioGuardado(chave);
    if (!guardado || !formRef.current) return;
    apagarFormularioGuardado(chave);
    restaurar.current = guardado;
    // marca o "casado" como a pessoa faria (o onChange mostra os campos do cônjuge, preenchidos no efeito abaixo)
    const c = guardado.find(([k]) => k === "casado")?.[1];
    if (c) formRef.current.querySelector<HTMLInputElement>(`input[name="casado"][value="${c === "Sim" ? "Sim" : "Não"}"]`)?.click();
    preencherFormulario(formRef.current, guardado);
  }, [chave]);
  useEffect(() => {
    if (restaurar.current && formRef.current) preencherFormulario(formRef.current, restaurar.current);
  }, [casado]);

  // envio por onSubmit (e não por action=) para o React não limpar os campos quando há erro de validação
  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const dados = new FormData(form);
    startTransition(async () => {
      try {
        setEstado(await enviarCandidatura(null, dados));
      } catch (err) {
        // o sistema foi atualizado enquanto a pessoa preenchia: guarda as respostas e pede para recarregar
        if (!unstable_isUnrecognizedActionError(err)) throw err;
        guardarFormulario(chave, form);
        setDesatualizada(true);
      }
    });
  }

  if (estado && "ok" in estado) {
    return (
      <div className="card p-6 text-center space-y-2" role="status">
        <p className="text-[0.65rem] uppercase tracking-[0.3em] text-[var(--sky)]">Resposta recebida</p>
        <h2 className="font-[var(--font-spectral)] text-2xl text-[var(--ink)]">Obrigado por se disponibilizar!</h2>
        <p className="text-sm text-[var(--ink-soft)]/80">A coordenação entrará em contato. Responder não garante vaga na equipe.</p>
        {casado === "Sim" && (
          <p className="mt-3 rounded border border-[var(--amber)]/40 bg-[var(--amber-soft)] p-3 text-sm font-medium text-[var(--ink)]">
            <strong>Atenção: é necessário o cadastro dos dois.</strong> Esta ficha vale só para você. Agora seu cônjuge precisa
            preencher a ficha dele(a), com o próprio nome e CPF.
          </p>
        )}
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={enviar} className="card p-6 space-y-5">
      <input type="hidden" name="missaoId" value={missaoId} />

      <Campo rotulo="Nome completo *" erro={erros.nome}>
        <input name="nome" required maxLength={120} autoComplete="name" className="input mt-1" />
      </Campo>
      <Campo rotulo="CPF *" erro={erros.cpf}>
        <input name="cpf" required inputMode="numeric" maxLength={14} autoComplete="off" placeholder="000.000.000-00" className="input mt-1" />
      </Campo>
      <Campo rotulo="Telefone celular *" erro={erros.celular}>
        <input name="celular" required type="tel" maxLength={20} autoComplete="tel" placeholder="(48) 99999-0000" className="input mt-1" />
      </Campo>

      <Campo rotulo="Você é casado(a)? *" erro={erros.casado}>
        <SimNao nome="casado" obrigatorio onChange={setCasado} />
      </Campo>
      {casado === "Sim" && (
        <div className="space-y-5 border-l-2 border-[var(--sky)] pl-4">
          <Campo rotulo="Nome do cônjuge *" erro={erros.conjugeNome}>
            <input name="conjugeNome" required maxLength={120} className="input mt-1" />
          </Campo>
          <Campo rotulo="Celular do cônjuge *" erro={erros.conjugeCelular}>
            <input name="conjugeCelular" required type="tel" maxLength={20} placeholder="(48) 99999-0000" className="input mt-1" />
          </Campo>
          <Campo rotulo="O cônjuge é campista? *" erro={erros.conjugeCampista}>
            <SimNao nome="conjugeCampista" obrigatorio />
          </Campo>
          <p className="text-xs font-medium text-[var(--amber)]">
            Os dois precisam se cadastrar: depois de enviar esta ficha, seu cônjuge preenche a dele(a).
          </p>
        </div>
      )}

      {perguntas.map((p) => (
        <PerguntaCampo key={p.id} p={p} erro={erros[`p_${p.id}`]} />
      ))}

      <Campo rotulo={`Você pode servir no ${missaoNome}${datas ? ` - ${datas}` : ""}? *`} erro={erros.disponivel}>
        <SimNao nome="disponivel" obrigatorio />
      </Campo>

      <div className="text-xs text-[var(--ink-soft)]/80 space-y-2">
        <p>Responder não garante vaga na equipe.</p>
        <label className="flex items-start gap-2">
          <input type="checkbox" name="lgpd" required className="mt-0.5" />
          <span>
            Concordo que a Associação dos Campistas São Padre Pio guarde meus dados para formar equipes de servos em
            acampamentos futuros, sem compartilhá-los com terceiros.
          </span>
        </label>
        {erros.lgpd && (
          <p role="alert" className="text-[var(--signal)]">
            {erros.lgpd}
          </p>
        )}
      </div>

      {estado && "error" in estado && estado.error && (
        <p role="alert" className="text-[var(--signal)] text-sm">
          {estado.error}
        </p>
      )}

      {casado === "Sim" && (
        <p role="note" className="rounded border border-[var(--amber)]/40 bg-[var(--amber-soft)] p-3 text-sm font-medium text-[var(--ink)]">
          <strong>Atenção: é necessário o cadastro dos dois.</strong> Esta ficha vale só para você. Seu cônjuge também precisa
          preencher a ficha dele(a), com o próprio nome e CPF.
        </p>
      )}

      {desatualizada && (
        <div role="alert" className="rounded border border-[var(--sky)]/40 bg-[var(--sky-soft)] p-3 text-sm text-[var(--ink)] space-y-2">
          <p>
            Esta página foi atualizada enquanto você preenchia. Toque em <strong>Recarregar</strong>: suas respostas voltam
            preenchidas e é só enviar de novo.
          </p>
          <button type="button" onClick={() => window.location.reload()} className="btn-primary px-4 py-1.5">
            Recarregar
          </button>
        </div>
      )}

      <button disabled={pending} className="btn-primary w-full py-2.5">
        {pending ? "Enviando..." : "Enviar"}
      </button>
    </form>
  );
}

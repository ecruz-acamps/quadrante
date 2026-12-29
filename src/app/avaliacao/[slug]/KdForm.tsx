"use client";

import { useRef, useState, useTransition } from "react";
import { enviarKd, identificarServoKd, sugerirNomesKd } from "@/lib/actionsKd";
import { ENCERRAMENTO_CADEZAO, partesDoTitulo } from "@/lib/kdRegras";
import type { PerguntaForm } from "@/lib/servirRespostas";
import { PerguntaCampo } from "@/app/servir/[slug]/ServirForm";

type Identificado = { passe: string; nome: string; setor: string };

function Encerramento() {
  return (
    <div className="text-sm text-[var(--ink-soft)] space-y-1 text-center">
      <p className="font-medium text-[var(--ink)]">{ENCERRAMENTO_CADEZAO[0]}</p>
      {ENCERRAMENTO_CADEZAO.slice(1).map((p) => (
        <p key={p}>{p}</p>
      ))}
    </div>
  );
}

// "1. Preparação espiritual — Como você…": o tema em destaque e o texto da pergunta embaixo
function Pergunta({ p, erro }: { p: PerguntaForm; erro?: string }) {
  const { tema, texto } = partesDoTitulo(p.titulo);
  if (!tema) return <PerguntaCampo p={p} erro={erro} />;
  return (
    <div className="space-y-1">
      <h3 className="font-[var(--font-spectral)] text-lg text-[var(--ink)]">{tema}</h3>
      <PerguntaCampo p={{ ...p, titulo: texto }} erro={erro} />
    </div>
  );
}

function Erro({ texto }: { texto?: string | null }) {
  return texto ? (
    <p role="alert" className="text-[var(--signal)] text-sm">
      {texto}
    </p>
  ) : null;
}

export default function KdForm({ missaoId, missaoNome, perguntas }: { missaoId: number; missaoNome: string; perguntas: PerguntaForm[] }) {
  const [quem, setQuem] = useState<Identificado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviado, setEnviado] = useState(false);
  const [pending, startTransition] = useTransition();
  const [nome, setNome] = useState("");
  const [sugestoes, setSugestoes] = useState<string[]>([]);
  const [mostrarSugestoes, setMostrarSugestoes] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // sugestões como no Cerco: a pessoa digita e escolhe o nome como está no cadastro
  function mudarNome(valor: string) {
    setNome(valor);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const r = await sugerirNomesKd(missaoId, valor).catch(() => [] as string[]); // sugestão é só ajuda
      setSugestoes(r);
      setMostrarSugestoes(r.length > 0);
    }, 300);
  }

  function escolherNome(n: string) {
    setNome(n);
    setMostrarSugestoes(false);
    setSugestoes([]);
  }

  function identificar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await identificarServoKd(null, dados);
      if ("ok" in r && r.ok) {
        setErro(null);
        setQuem({ passe: r.passe, nome: r.nome, setor: r.setor });
      } else setErro(r.error ?? "Não foi possível continuar.");
    });
  }

  // envio por onSubmit (e não por action=) para o React não limpar os campos quando há erro de validação
  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await enviarKd(null, dados);
      if ("ok" in r && r.ok) setEnviado(true);
      else {
        setErro(r.error ?? "Não foi possível enviar.");
        setErros(("erros" in r && r.erros) || {});
      }
    });
  }

  if (enviado) {
    return (
      <div className="card p-6 text-center space-y-4" role="status">
        <p className="text-[0.65rem] uppercase tracking-[0.3em] text-[var(--sky)]">Resposta recebida</p>
        <h2 className="font-[var(--font-spectral)] text-2xl text-[var(--ink)]">Obrigado, {quem?.nome.split(" ")[0]}!</h2>
        <Encerramento />
      </div>
    );
  }

  if (!quem) {
    return (
      <form onSubmit={identificar} className="card p-6 space-y-5">
        <input type="hidden" name="missaoId" value={missaoId} />
        <label className="block text-sm">
          <span className="text-[var(--ink)] font-medium block">Seu nome completo *</span>
          <div className="relative">
            <input
              name="nome"
              required
              minLength={5}
              maxLength={120}
              value={nome}
              onChange={(e) => mudarNome(e.target.value)}
              onFocus={() => setMostrarSugestoes(sugestoes.length > 0)}
              onBlur={() => setTimeout(() => setMostrarSugestoes(false), 150)}
              placeholder="Digite seu nome completo"
              autoComplete="off"
              className="input mt-1"
            />
            {mostrarSugestoes && (
              <ul className="card absolute z-10 mt-1 w-full max-h-48 overflow-auto p-1">
                {sugestoes.map((n) => (
                  <li key={n}>
                    <button
                      type="button"
                      onMouseDown={() => escolherNome(n)}
                      className="w-full text-left px-3 py-2 rounded hover:bg-[var(--paper)] text-sm"
                    >
                      {n}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </label>
        <label className="block text-sm">
          <span className="text-[var(--ink)] font-medium block">Os 4 últimos números do seu celular *</span>
          <input
            name="final"
            required
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            autoComplete="off"
            placeholder="0000"
            className="input mt-1 w-28 tracking-[0.3em]"
          />
          <span className="text-xs text-[var(--ink-soft)]/70">
            O mesmo celular que você usou para servir nesta missão. Serve só para conferir que é você.
          </span>
        </label>
        <Erro texto={erro} />
        <button disabled={pending} className="btn-primary w-full py-2.5">
          {pending ? "Conferindo..." : "Continuar"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={enviar} className="card p-6 space-y-5">
      <input type="hidden" name="missaoId" value={missaoId} />
      <input type="hidden" name="passe" value={quem.passe} />
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm rounded bg-[var(--paper)] p-3">
        <dt className="text-[var(--ink-soft)]">Nome do servo:</dt>
        <dd className="font-medium text-[var(--ink)]">{quem.nome}</dd>
        <dt className="text-[var(--ink-soft)]">Missão:</dt>
        <dd className="text-[var(--ink)]">{missaoNome}</dd>
        <dt className="text-[var(--ink-soft)]">Setor em que serviu:</dt>
        <dd className="text-[var(--ink)]">{quem.setor}</dd>
      </dl>
      {perguntas.map((p) => (
        <Pergunta key={p.id} p={p} erro={erros[`p_${p.id}`]} />
      ))}
      <hr className="border-[var(--line)]" />
      <Encerramento />
      <Erro texto={erro} />
      <button disabled={pending} className="btn-primary w-full py-2.5">
        {pending ? "Enviando..." : "Enviar"}
      </button>
    </form>
  );
}

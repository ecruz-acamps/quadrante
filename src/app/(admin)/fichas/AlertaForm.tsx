"use client";

import { useId, useState } from "react";
import { filtrarOpcoes, type OpcaoAlerta } from "@/lib/buscaFichas";

const LIMITE = 30;

// Formulário "Adicionar alerta de parentesco/amizade": em vez de listas enormes,
// cada campo tem uma busca por nome (sem diferenciar acentos) ou pelo nº da ficha.

function CampoBusca({
  rotulo,
  name,
  opcoes,
  escolhido,
  onEscolher,
}: {
  rotulo: string;
  name: string;
  opcoes: OpcaoAlerta[];
  escolhido: OpcaoAlerta | null;
  onEscolher: (o: OpcaoAlerta | null) => void;
}) {
  const [texto, setTexto] = useState("");
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const idLista = useId();
  const achados = filtrarOpcoes(opcoes, texto);
  const visiveis = achados.slice(0, LIMITE);

  function escolher(o: OpcaoAlerta) {
    onEscolher(o);
    setTexto(o.rotulo);
    setAberto(false);
  }

  return (
    <label className="text-sm flex-1 min-w-[16rem] relative">
      {rotulo}
      <input type="hidden" name={name} value={escolhido?.valor ?? ""} />
      <input
        type="search"
        role="combobox"
        aria-expanded={aberto}
        aria-controls={idLista}
        autoComplete="off"
        className="w-full input mt-1"
        placeholder="Digite o nome ou o nº da ficha"
        value={escolhido ? escolhido.rotulo : texto}
        onFocus={() => setAberto(true)}
        onBlur={() => setTimeout(() => setAberto(false), 150)}
        onChange={(e) => {
          onEscolher(null);
          setTexto(e.target.value);
          setAtivo(0);
          setAberto(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAberto(true);
            setAtivo((i) => Math.min(i + 1, visiveis.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setAtivo((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && aberto && !escolhido) {
            // Enter escolhe a opção destacada em vez de enviar o formulário
            e.preventDefault();
            if (visiveis[ativo]) escolher(visiveis[ativo]);
          } else if (e.key === "Escape") {
            setAberto(false);
          }
        }}
      />
      {aberto && !escolhido && (
        <ul
          id={idLista}
          role="listbox"
          className="absolute z-20 left-0 right-0 mt-1 max-h-72 overflow-y-auto card p-1 shadow-lg bg-[var(--paper,white)]"
        >
          {visiveis.length === 0 && <li className="px-3 py-2 text-[var(--ink-soft)]/70">Nada encontrado para “{texto}”.</li>}
          {visiveis.map((o, i) => (
            <li key={o.valor}>
              {(i === 0 || visiveis[i - 1].grupo !== o.grupo) && (
                <div className="px-3 pt-2 pb-1 text-xs font-semibold text-[var(--ink-soft)]/70">{o.grupo}</div>
              )}
              <button
                type="button"
                role="option"
                aria-selected={i === ativo}
                className={`w-full text-left px-3 py-1.5 rounded ${i === ativo ? "bg-[var(--line)]" : "hover:bg-[var(--line)]"}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setAtivo(i)}
                onClick={() => escolher(o)}
              >
                {o.rotulo}
              </button>
            </li>
          ))}
          {achados.length > LIMITE && (
            <li className="px-3 py-2 text-xs text-[var(--ink-soft)]/70">
              Mostrando {LIMITE} de {achados.length}. Digite mais para filtrar.
            </li>
          )}
        </ul>
      )}
    </label>
  );
}

export default function AlertaForm({
  fichas,
  lideres,
  acao,
}: {
  fichas: { id: number; numero: number; nome: string }[];
  lideres: { id: number; nome: string }[];
  acao: (fd: FormData) => Promise<void>;
}) {
  const [origem, setOrigem] = useState<OpcaoAlerta | null>(null);
  const [alvo, setAlvo] = useState<OpcaoAlerta | null>(null);
  const [versao, setVersao] = useState(0);

  const opcoesFichas = (prefixo: string): OpcaoAlerta[] =>
    fichas.map((f) => ({
      valor: `${prefixo}${f.id}`,
      rotulo: `${f.numero} — ${f.nome}`,
      grupo: "Fichas (neocampistas)",
      nome: f.nome,
      numero: f.numero,
    }));
  const opcoesOrigem = opcoesFichas("");
  const opcoesAlvo = [
    ...opcoesFichas("ficha:").filter((o) => !origem || o.valor !== `ficha:${origem.valor}`),
    ...lideres.map((l) => ({
      valor: `lider:${l.id}`,
      rotulo: `Líder: ${l.nome}`,
      grupo: "Líderes (servos do setor LÍDERES)",
      nome: l.nome,
    })),
  ];

  return (
    <form
      key={versao}
      action={async (fd) => {
        await acao(fd);
        setOrigem(null);
        setAlvo(null);
        setVersao((v) => v + 1);
      }}
      className="card p-4 flex flex-wrap gap-3 items-end mb-6"
    >
      <CampoBusca rotulo="Ficha" name="origemId" opcoes={opcoesOrigem} escolhido={origem} onEscolher={setOrigem} />
      <CampoBusca
        rotulo="Não pode ficar na mesma tribo que"
        name="alvoId"
        opcoes={opcoesAlvo}
        escolhido={alvo}
        onEscolher={setAlvo}
      />
      <button className="btn-primary px-4 py-2 text-sm" disabled={!origem || !alvo}>
        Adicionar
      </button>
      {lideres.length === 0 && (
        <p className="w-full text-xs text-[var(--ink-soft)]/70">Líderes: nenhum servo no setor LÍDERES nesta missão.</p>
      )}
    </form>
  );
}

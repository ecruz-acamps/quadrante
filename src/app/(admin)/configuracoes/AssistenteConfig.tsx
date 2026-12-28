"use client";

import { useActionState, useState, useTransition } from "react";
import { desligarAssistenteAction, salvarAssistenteAction, type EstadoAssistente } from "./actionsAssistente";

export default function AssistenteConfig({ chave, modelo, enviaDados, modeloPadrao }: { chave: string | null; modelo: string; enviaDados: boolean; modeloPadrao: string }) {
  const [estado, salvar, salvando] = useActionState(salvarAssistenteAction, null);
  const [outro, setOutro] = useState<EstadoAssistente>(null);
  const [ocupado, iniciar] = useTransition();
  const [dados, setDados] = useState(enviaDados);
  const msg = outro ?? estado;

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-3 text-sm">
        <p className="text-[var(--ink)]">
          O <strong>Assistente (IA)</strong> responde perguntas sobre o banco usando o Gemini, do Google. Ele <strong>só consulta</strong>: as
          consultas rodam numa conexão do banco aberta só para leitura, sem acesso às contas, senhas, tokens e fotos. Só o SUPER usa.
        </p>
        <p className="text-[var(--ink-soft)]/80">
          Para pegar a chave: entre em <strong>aistudio.google.com</strong> com a conta do movimento, clique em <strong>Get API key</strong> e
          crie uma chave. Cole aqui.
        </p>
        <p>
          Situação:{" "}
          {chave ? (
            <span className="font-medium text-[var(--success)]">ligado ({chave}, modelo {modelo})</span>
          ) : (
            <span className="text-[var(--signal)]">desligado</span>
          )}
        </p>
      </div>

      <form
        action={(fd) => {
          setOutro(null);
          salvar(fd);
        }}
        className="card p-4 space-y-3 text-sm"
      >
        <label className="flex flex-col gap-1">
          Chave da API do Gemini
          <input name="chave" type="password" autoComplete="off" placeholder={chave ? "deixe em branco para manter a atual" : "AIza..."} className="input" />
        </label>
        <label className="flex flex-col gap-1">
          Modelo
          <input name="modelo" defaultValue={modelo} placeholder={modeloPadrao} className="input sm:w-72" />
          <span className="text-xs text-[var(--ink-soft)]/70">Um modelo “flash” é rápido e barato. Se o nome não existir mais, o teste mostra os disponíveis.</span>
        </label>
        <label className="flex items-start gap-2">
          <input name="enviaDados" type="checkbox" checked={dados} onChange={(e) => setDados(e.target.checked)} className="mt-1" />
          <span>
            <strong>Enviar os resultados das consultas para o Gemini</strong> escrever a resposta em português (nomes, telefones etc. do
            resultado vão para o Google).
            <span className="block text-xs text-[var(--signal)] mt-1">
              Marque só se o projeto desta chave tiver o <strong>faturamento do Google Cloud ativado</strong>. No plano gratuito, o Google pode
              usar e revisar o que é enviado. Desmarcado, o Gemini recebe só a pergunta e a estrutura das tabelas, e os dados aparecem só nas
              tabelas da tela.
            </span>
          </span>
        </label>
        <button className="btn-primary px-4 py-2" disabled={salvando}>
          {salvando ? "Testando..." : "Testar e salvar"}
        </button>
      </form>

      {chave && (
        <button
          type="button"
          className="btn-link text-sm text-[var(--signal)]"
          disabled={ocupado}
          onClick={() => {
            if (!window.confirm("Desligar o assistente e apagar a chave do servidor?")) return;
            iniciar(async () => setOutro(await desligarAssistenteAction()));
          }}
        >
          Desligar o assistente
        </button>
      )}
      {msg?.erro && <p className="text-sm text-[var(--signal)]">{msg.erro}</p>}
      {msg?.ok && <p className="text-sm text-[var(--success)]">{msg.ok}</p>}
    </div>
  );
}

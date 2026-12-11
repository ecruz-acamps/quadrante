import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { podeAcessarMissao } from "@/lib/autorizacao";
import { db } from "@/lib/db";
import { lerConferencia, lerDados, linkFichaOnline } from "@/lib/fichaOnline";
import { idadeEm, numeroFicha, ROTULO_STATUS_FICHA, textoConferencia, type StatusFichaOnline } from "@/lib/fichaOnlineRegras";
import { telefone } from "@/lib/format";
import ConferirFicha from "./ConferirFicha";

const dataHora = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");
const simNao = (b: boolean) => (b ? "Sim" : "Não");

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[11rem_1fr] gap-3 py-1.5 text-sm">
      <dt className="text-[var(--ink-soft)]/80">{rotulo}</dt>
      <dd className="whitespace-pre-wrap text-[var(--ink)]">{valor === null || valor === "" || valor === undefined ? "—" : valor}</dd>
    </div>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="mb-2 font-bold">{titulo}</h2>
      <dl className="divide-y divide-[var(--line)]">{children}</dl>
    </section>
  );
}

export default async function FichaOnlineDetalhe({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await requireUser();
  const { id } = await params;
  const ficha = await db.fichaOnline.findUnique({ where: { id: Number(id) }, include: { missao: true } });
  if (!ficha || !(await podeAcessarMissao(usuario, ficha.missaoId))) notFound();
  const d = lerDados(ficha.dados);
  const conf = textoConferencia(lerConferencia(ficha.prefichas), ficha.nome ?? "");
  const idade = d ? idadeEm(d.nascimento, new Date()) : null;

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">
          Ficha online nº {numeroFicha(ficha.numero)}
          {ficha.nome ? ` — ${ficha.nome}` : ""}
        </h1>
        <Link href="/fichas/online" className="qd-btn qd-btn-ghost text-sm">
          Voltar
        </Link>
      </div>

      <div className="card space-y-1 p-4 text-sm">
        <p>
          <strong>Situação:</strong> {ROTULO_STATUS_FICHA[ficha.status as StatusFichaOnline] ?? ficha.status}
          {ficha.confirmadaEm && ` em ${dataHora(ficha.confirmadaEm)} por ${ficha.confirmadaPor}`}
        </p>
        <p>
          <strong>Enviada em:</strong> {dataHora(ficha.enviadaEm)} · <strong>Núcleo:</strong> {ficha.nucleo ?? "—"}
        </p>
        <p className={conf.tom === "ok" ? "text-emerald-800" : "font-medium text-amber-800"}>
          {conf.tom === "ok" ? "✓ " : "⚠ "}
          {conf.texto}
        </p>
        {ficha.status === "DEVOLVIDA" && ficha.motivoDevolucao && (
          <p className="text-orange-900">
            <strong>Devolvida:</strong> {ficha.motivoDevolucao}
          </p>
        )}
        {ficha.neocampistaId && (
          <p>
            <Link href={`/fichas/${ficha.neocampistaId}`} className="btn-link">
              Abrir em Fichas (Neocampistas)
            </Link>
          </p>
        )}
      </div>

      <ConferirFicha
        id={ficha.id}
        status={ficha.status}
        nome={ficha.nome ?? ""}
        celular={ficha.celular}
        missaoNome={ficha.missao.nome}
        nucleo={ficha.nucleo}
        link={await linkFichaOnline(ficha.missao.cercoSlug)}
      />

      {d && (
        <>
          <Bloco titulo="Dados pessoais">
            <Linha rotulo="Nome" valor={d.nome} />
            <Linha rotulo="Rede social" valor={d.redeSocial ?? "Não"} />
            <Linha rotulo="Endereço" valor={`${d.endereco}, ${d.numeroEndereco} — ${d.bairro}, ${d.cidade}`} />
            <Linha rotulo="Celular" valor={telefone(d.celular)} />
            <Linha rotulo="Telefone fixo" valor={d.telefoneFixo ? telefone(d.telefoneFixo) : null} />
            <Linha rotulo="E-mail" valor={d.email} />
            <Linha rotulo="Nascimento" valor={`${d.nascimento.split("-").reverse().join("/")}${idade !== null ? ` (${idade} anos)` : ""}`} />
            <Linha rotulo="Altura / peso" valor={`${d.altura ? `${String(d.altura).replace(".", ",")} m` : "—"} / ${d.peso ? `${d.peso} kg` : "—"}`} />
            <Linha rotulo="Sexo" valor={d.sexo === "FEMININO" ? "Feminino" : "Masculino"} />
            <Linha rotulo="CPF / RG" valor={`${d.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")} / ${d.rg ?? "—"}`} />
          </Bloco>
          <Bloco titulo="Vida na Igreja">
            <Linha rotulo="Batizado" valor={simNao(d.batizado)} />
            <Linha rotulo="1ª comunhão" valor={simNao(d.primeiraComunhao)} />
            <Linha rotulo="Crismado" valor={simNao(d.crismado)} />
            <Linha rotulo="Casou na Igreja" valor={simNao(d.casouNaIgreja)} />
            <Linha rotulo="Segunda união" valor={simNao(d.segundaUniao)} />
            <Linha rotulo="Movimento / pastoral" valor={d.pastoral} />
          </Bloco>
          <Bloco titulo="Saúde">
            <Linha rotulo="Toma remédio" valor={simNao(d.tomaRemedio)} />
            {d.medicacao && (
              <>
                <Linha rotulo="Jejum" valor={d.medicacao.jejum} />
                <Linha rotulo="Manhã" valor={d.medicacao.manha} />
                <Linha rotulo="Meio-dia" valor={d.medicacao.meioDia} />
                <Linha rotulo="Noite" valor={d.medicacao.noite} />
              </>
            )}
            <Linha rotulo="Alergia a medicação" valor={d.alergiaMedicacao ?? "Não"} />
            <Linha rotulo="Restrição médica" valor={d.restricaoMedica} />
            <Linha rotulo="Vício" valor={d.vicio} />
          </Bloco>
          <Bloco titulo="Sobre o acampamento">
            <Linha rotulo="Parente ou amigo" valor={d.parenteAmigo} />
            <Linha rotulo="Quem convidou" valor={d.quemConvidou} />
            <Linha rotulo="Por que quer participar" valor={d.motivo} />
            <Linha rotulo="Camiseta" valor={d.camiseta} />
          </Bloco>
          <Bloco titulo="Responsáveis">
            {d.responsaveis.map((r, i) => (
              <Linha
                key={i}
                rotulo={`${r.nome} (${r.parentesco})`}
                valor={[telefone(r.telefone), [r.endereco, r.bairro].filter(Boolean).join(" — "), r.referencia && `Ref.: ${r.referencia}`].filter(Boolean).join("\n")}
              />
            ))}
          </Bloco>
          <Bloco titulo="Termos (aceite digital)">
            <Linha rotulo="Saúde, LGPD e imagem" valor="Aceitos" />
            <Linha rotulo="Assinatura" valor={d.assinatura} />
            <Linha rotulo="Data e hora" valor={dataHora(ficha.aceiteEm)} />
            <Linha rotulo="Endereço IP" valor={ficha.ipEnvio} />
          </Bloco>
        </>
      )}
    </div>
  );
}

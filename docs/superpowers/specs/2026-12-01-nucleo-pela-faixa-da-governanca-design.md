# Núcleo da ficha pela faixa de números da Governança

**Situação:** melhoria planejada, para tratar depois. Nada implementado.
**Pedido:** ao cadastrar a ficha do neocampista, digitar o **número da ficha** já preenche o **núcleo** a que aquela ficha pertence.

## De onde vem a informação

O sistema de governança (`ecruz-acamps/governanca_acampamento`, Next.js na Vercel + Postgres no Supabase) já divide as fichas da missão entre os núcleos em **Fichas por núcleo** e gera os PDFs com uma **faixa contínua de números** por núcleo:

- ordem: núcleos em ordem alfabética, depois a cortesia (Alfredo Wagner) e, por último, a reserva ("Reserva (emergência e padres)");
- começa no "número da primeira ficha" (`distribuicao_fichas.ficha_inicio`); núcleo com 0 fichas não recebe faixa;
- as faixas não ficam gravadas: são calculadas por `faixasFichas()` em `src/lib/fichas.ts` a partir da divisão atual;
- a distribuição pertence a uma missão da governança e guarda o número da missão usado nas fichas (`ficha_missao_numero`, ex.: "23").

## Desenho proposto

1. **Governança: API de leitura com chave** (mesmo padrão da API de pré-fichas que ela já usa):
   `GET /api/v1/faixas?missao=23` → `{ missao, inicio, faixas: [{ nucleo, de, ate, reserva }] }`, calculado com a mesma `faixasFichas()` das fichas em PDF.
2. **Quadrante: configuração** em Configurações (endereço + chave, "Testar e salvar", gravado no `.env`).
3. **Ligação das missões** pelo número da missão: `Missao.ano` do Quadrante (ex.: 23) = `ficha_missao_numero` da governança.
4. **Cadastro da ficha:** ao digitar o número, o campo Núcleo se preenche sozinho, com a indicação "núcleo pela faixa da governança". Continua editável, com aviso se não bater com a faixa.
5. **Sem conexão:** o Quadrante guarda as faixas da última consulta por missão e usa essas; sem nenhuma, o campo fica como hoje (lista para escolher).
6. **Opcional:** em Fichas › Controle por núcleo, preencher o "Recebeu" de cada núcleo com o tamanho da faixa.

## Decisões em aberto (perguntar antes de executar)

1. **Nomes diferentes nos dois sistemas.** Governança: "Anitápolis", "Alfredo Wagner"…; Quadrante: lista fixa em maiúsculas sem acento (`src/lib/nucleos.ts`). Proposta: casar ignorando acentos e maiúsculas e, o que não casar, escolher uma vez numa tela de correspondência. A governança tem **Santa Rosa**, que não está na lista do Quadrante: acrescentar?
2. **Reserva.** Uma faixa só na governança; dois núcleos no Quadrante (**EMERGENCIAS** e **EMERGENCIAS - PADRES**). Proposta: número na faixa da reserva restringe a escolha a esses dois.
3. **Divisão refeita depois de enviar as fichas** muda o núcleo de alguns números. Consultar sempre a divisão atual (a governança já orienta baixar os PDFs de novo) ou permitir "congelar" a divisão na governança depois do envio?
4. **"Recebeu" automático** no Controle por núcleo: sim ou não?

## Cuidados

- A governança está na internet (Vercel); a chave só fica no servidor do Quadrante e a API só lê.
- Mudança nos dois repositórios: abrir os PRs juntos e juntar primeiro o da governança.

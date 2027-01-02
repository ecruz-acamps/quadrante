# Quadrante — Movimento Campista

Sistema web interno para organizar os **acampamentos** (missões) do Movimento Campista: quem serve em cada
setor, quem são os neocampistas (fichas), pagamentos, camisetas, tribos, o "Cerco de Jericó" (escala de
oração 24h) e o histórico de cada pessoa ao longo das edições.

Produção: `https://quadrante.movimentocampista.com.br` (acesso restrito a quem tem conta).

> **Importante:** o código está neste repositório, mas **os dados não**. O banco (`prisma/quadrante.db`) e o
> arquivo `.env` ficam de fora do git de propósito. Para reinstalar o sistema você precisa dos dois — veja
> [Backup e recuperação](#backup-e-recuperação).

---

## Sumário

1. [Para que serve](#para-que-serve)
2. [Módulos do sistema](#módulos-do-sistema)
3. [Roteiro (o que vem por aí)](#roteiro-o-que-vem-por-aí)
4. [Tecnologias](#tecnologias)
5. [Estrutura do projeto](#estrutura-do-projeto)
6. [Instalação do zero](#instalação-do-zero) (um comando, restauração pela interface, túnel Cloudflare)
7. [Variáveis de ambiente (.env)](#variáveis-de-ambiente-env)
8. [Rodando em desenvolvimento](#rodando-em-desenvolvimento)
9. [Publicando em produção](#publicando-em-produção)
10. [Backup e recuperação](#backup-e-recuperação)
11. [Mudar de servidor / restaurar o servidor completo](#mudar-de-servidor--restaurar-o-servidor-completo)
12. [Alta disponibilidade (dois servidores)](#alta-disponibilidade-dois-servidores)
13. [Operação do dia a dia](#operação-do-dia-a-dia)
14. [Solução de problemas](#solução-de-problemas)

---

## Para que serve

Cada acampamento é uma **missão** (ex.: "23º Acampamento Sênior"). O sistema responde, para a missão ativa:

- **Quem está servindo e em qual setor** (Animação, Cantinho Mariano, Música, Teatro, Cozinha…), com função
  (Coordenador, Auxiliar, Apoio, Integrante), camiseta, horário do Cerco e se pagou.
- **Quem são os campistas novos** (neocampistas), com ficha, núcleo, cidade, pagamento e tribo.
- **Quanto foi arrecadado**, quem falta pagar, quem desistiu ou recusou e por quê.
- **Quantas vezes cada pessoa já serviu** e em quais setores (com alerta de servir muitas vezes seguidas no
  mesmo setor).
- **Quem cobre cada hora do Cerco de Jericó**, com inscrição pública por link.
- **Quem se disponibilizou para servir** na próxima missão, por formulário público (substitui o Google Forms), com triagem e aprovação para um setor.

O sistema guarda **todas as edições** num mesmo banco, então o histórico de uma pessoa (como campista e como
servo) atravessa os acampamentos.

## Módulos do sistema

Itens do menu lateral do painel administrativo:

| Módulo | O que faz |
|---|---|
| **Início** | Resumo da missão ativa: totais, pagamentos, vagas do Cerco e alertas. **Abrir pasta da missão** abre numa aba nova a pasta da missão no OneDrive (`Quadrante/<missão>`), criando-a se preciso; quem não é dono do OneDrive precisa que a pasta tenha sido compartilhada com ele. |
| **Quadrante de Servos** | Tela principal. Servos agrupados por setor em cards recolhíveis; edição inline de função, camiseta, cerco e pagamento; adicionar (**Adicionar servo** só aceita quem já está cadastrado — Pessoas ou ex-campistas —, escolhido na busca; nome digitado não cria cadastro novo), editar, excluir, marcar "disse não"/"desistiu"; filtros por nome e setor; exportação para Excel; **comparar com outra edição** (painel lateral com arrastar-e-soltar para trazer pessoas para um setor); **Chamar Evangelização**. |
| **Primeiro servir → Evangelização** | Quem nunca serviu em outra missão (nenhum registro Ativo; recusou ou desistiu não conta) é recomendado para a **Evangelização**. Ao adicionar o servo num setor diferente (modal **Adicionar servo** do Quadrante) ou ao aprovar a inscrição num setor diferente (triagem da **Inscrição de servos**), aparece o alerta “É o primeiro servir desta pessoa: recomendamos que ela sirva na Evangelização.”; não bloqueia. No Quadrante, quem é **1 servir** fora da Evangelização ganha o selo ⚠️ **recomendado: Evangelização**. |
| **Inscrição de servos** | Formulário público `/servir/<slug>` (mesmo apelido do Cerco, fechado até o SUPER abrir) para quem quer servir na missão. Nome, CPF, celular, estado civil (casado informa nome e celular do cônjuge e se o cônjuge é campista; aparece o aviso "é necessário o cadastro dos dois": cada um do casal preenche a própria ficha, com o próprio nome e CPF) e "você pode servir?" são fixos; as demais perguntas (nascimento, acampamentos feitos, setores já servidos, paróquia, pastoral…) são **editáveis** pelo SUPER: criar, reordenar, desativar, obrigatória ou opcional, 7 tipos (texto curto/longo, sim/não, escolha uma/várias, número, data) e opção "Outra". Um conjunto de perguntas vale para todas as missões. A triagem lista os candidatos com filtros, respostas, **cônjuges ligados** quando os dois se candidatam à mesma missão, pessoas parecidas já cadastradas e aprovação para um setor (cria o servo; respeita o bloqueio de missões próximas com o código de liberação). Quem responde **Não** em "Você fez algum acampamento?" envia a inscrição até o fim, mas na triagem aparece com o alerta vermelho **"Não fez acampamento: não pode servir"**, a resposta destacada e o Aprovar bloqueado (também no servidor); o topo conta quantos estão assim e o Excel tem a coluna PODE SERVIR. Exporta para Excel. |
| **Formação** | Presença nas formações e motivo de falta de cada servo. Só aparecem os servos que já disseram **Sim** (ATIVO e confirmado pelo coordenador do setor); quem ainda será chamado entra assim que confirmar. O Excel de quem faltou segue a mesma regra. |
| **Cerco de Jericó** | Dashboard das vagas por horário e inscrição pública por link (`/cerco/<slug>`), com alerta no Discord (canal Cerco de Jericó) a cada inscrição. A página pública funciona como PWA (com tela offline). |
| **Camisetas** | Contagem por tamanho para o pedido. |
| **Camisetas Neocampistas** | Neocampistas separados por tribo (e `SEM TRIBO`) com o tamanho da camiseta ao lado, contagem por tamanho de cada tribo e total geral; quem está sem tamanho aparece destacado. O botão **Etiquetas** no alto (ao lado de **Por tribo**, a visualização padrão) troca para a visualização em etiquetas (para colar nas camisetas da missa de encerramento) monta uma etiqueta por neocampista com nome, tamanho em destaque, tribo (com a cor na borda) e nº da ficha, por tribo e em ordem alfabética, nas medidas da folha adesiva escolhida (Pimaco A4263, A4256 ou 6180), com filtro por tribo e **Começar na etiqueta nº** para aproveitar folha já usada; imprimir sem margens e a 100%. **Exportar planilha (.xlsx)** traz Nome, Camiseta, Tribo e Nº na mesma ordem, para mala direta. |
| **Por Setor / Por Cidade** | Visões agregadas da missão. |
| **Fichas (Neocampistas)** | Cadastro dos campistas novos, com alertas de possíveis duplicatas entre fichas. O núcleo é escolhido numa lista fixa (`src/lib/nucleos.ts`). Pagamento **PIX** exige o comprovante (enviado na página da ficha, salvo no OneDrive em `<Missão>/Comprovantes PIX`): sem ele a ficha fica PENDENTE e não pode ser marcada **OK - PAGO**. Depois de cadastrar, **Fazer upload da ficha preenchida** junta as fotos (frente e verso) e PDFs num **PDF único** da ficha, uma foto por página A4, salvo no OneDrive como `012 - Nome.pdf`. **Desistiu** (na lista): abre uma janela para o motivo (obrigatório); a ficha é **apagada** (o número fica livre para quem o núcleo mandar no lugar e o Controle por núcleo volta a contar a falta) e a desistência fica registrada em **Desistências**, no fim da página, com núcleo, nome, tribo, motivo, data e quem marcou (base do relatório aos núcleos). **Busca** no alto da lista: nome (sem diferenciar acentos e maiúsculas), nº da ficha, CPF, telefone, núcleo ou tribo. **Controle por núcleo** (`/fichas/nucleos`): com o app dos núcleos na missão, **Recebeu** vem do app (quantas fichas foram cadastradas lá para cada núcleo, online ou de papel; nada é digitado aqui) e a tela mostra quantas estão **a conferir**, quantas já foram cadastradas e quantas faltam; missões antigas, sem o app, continuam com o número de fichas recebidas digitado; a tela inicial mostra o total que falta e os núcleos pendentes Botões **Todos / Masculino / Feminino** filtram a lista (somam com a busca), e **Imprimir nomes (M/F)** abre os nomes em ordem alfabética, masculino e feminino em folhas separadas (ou só um sexo), com o nº da ficha; quem está sem sexo na ficha sai numa folha à parte. |
| **Fichas online** | A ficha de inscrição pela internet (no lugar da ficha de papel) é feita no **app dos núcleos** (linha abaixo): lá se criam os números e as contra-senhas, o neocampista preenche (com a selfie e os termos) e o próprio núcleo confere e aprova. O endereço antigo daqui, `/ficha/<apelido-da-missão>`, **redireciona para o app** (`NUCLEOS_APP_URL`), para os cartões já impressos continuarem valendo. O acompanhamento dos números (com o núcleo, usados no papel, aprovadas) fica **só no app**: o Quadrante não tem mais a tela Fichas online. A ficha aprovada entra em Fichas (Neocampistas) com situação PENDENTE e o link **Ficha online** na coluna Ficha preenchida, com todos os dados, a selfie, os termos aceitos e quem aprovou. A **selfie** aparece para SUPER, ADMIN e secretaria e, pelo app, para o núcleo dono da ficha; o coordenador não vê e ela não vira a foto do servo. **Ficha de papel junto com a online** (ex.: pessoa idosa): cadastra-se em Fichas › Nova ficha. O nº de uma ficha online já preenchida **não pode** ser usado (o campo avisa na hora); o de uma ainda não preenchida pode, e o app deixa de aceitar aquele número na internet. Com o nº vazio, a ficha de papel recebe o próximo número depois das fichas cadastradas e das online criadas. **Depois da aprovação**, desistência e correção são em Fichas (**Desistiu** ou **Excluir**); os dados e a selfie são apagados e o número volta livre no app, com a mesma contra-senha. **PDF da ficha online**: quando a ficha aprovada chega, o Quadrante gera um PDF com todos os dados (nº, missão, núcleo, selfie, termos com assinatura, data/hora e IP) e envia ao OneDrive no mesmo padrão das fichas de upload (`<Missão>/Fichas/NNN - Nome.pdf`, parte “Ficha online nº NNN.pdf”, com a cópia na pasta da tribo depois do sorteio); **Baixar PDF da ficha** e **Enviar o PDF ao OneDrive** (se o envio falhou) ficam na página da ficha, em Fichas. Missão que ainda tem fichas online criadas aqui no Quadrante antigo: elas **não estão mais abertas ao público** até serem levadas para o app (**Missões › Trazer as fichas do Quadrante**, no app). |
| **App dos núcleos** | Sistema à parte (repositório `ecruz-acamps/fichas-online`, porta 4009), com **uma conta por pessoa** do núcleo, onde passa a morar a **ficha online**: o administrador do app cria os números de cada núcleo e as contra-senhas, a pessoa preenche no endereço do app e o **próprio núcleo confere, aprova ou devolve** (antes da aprovação, o núcleo também troca contra-senha e marca desistência). O Quadrante só **recebe**, pela API `/api/nucleos/v1` com a chave `NUCLEOS_API_CHAVE` (**Configurações › App dos núcleos**): **os números de cada núcleo**, sem contra-senha nem dados (servem ao Controle por núcleo e impedem a ficha de papel de usar um nº já preenchido), e **as fichas aprovadas**, que entram em Fichas com o mesmo nº, o núcleo e situação PENDENTE, com a selfie, a conferência do CPF nas pré-fichas e o PDF no OneDrive (aviso no Discord, Mudanças no Quadrante, com quem aprovou: “Fulano (app dos núcleos)”). O Quadrante recusa a ficha aprovada se o nº já é ficha de papel de outra pessoa ou se o CPF já está em outra ficha da missão; o app mostra o motivo. **Depois da aprovação**, desistência e correção são aqui, em Fichas: o nº fica livre e o app fica sabendo na sincronização seguinte (a cada 2 minutos), com o motivo da desistência, e libera o nº lá com a mesma contra-senha. A primeira sincronização marca a missão como **ficha online no app**. Missão que ainda tem fichas online criadas aqui (antes do app) precisa migrá-las para o app: no app, **Missões › Trazer as fichas do Quadrante** fecha a ficha online daqui, leva as fichas com as mesmas contra-senhas, os dados, as selfies e as desistências, e depois as contra-senhas e os dados das não confirmadas são apagados daqui (as confirmadas continuam em Fichas). |
| **Tribos** | Divisão dos neocampistas em tribos e seus líderes. Alertas de parentesco/amizade (cadastrados em Fichas, com busca pelo nome ou pelo nº da ficha nos dois campos) valem entre fichas e também entre uma ficha e um **líder** (servo do setor LÍDERES que conhece o neocampista): o sorteio e a troca manual nunca põem a ficha na tribo desse líder. Depois do sorteio (e a cada troca), a ficha preenchida ganha uma cópia na pasta da cor da tribo no OneDrive e o nome passa a trazer a cor (`012 - Nome - AZUL`); quem muda de tribo sai da pasta antiga. Ver [Fichas no OneDrive](#fichas-no-onedrive). **Núcleo pequeno** (até 8 fichas na missão, uma por tribo): é recomendado, não obrigatório, que as fichas dele fiquem em tribos diferentes; a tela avisa em amarelo quem está junto, o **Mover para…** indica a tribo com alguém do mesmo núcleo pequeno, e o sorteio evita juntar quando consegue sem desequilibrar o sexo das tribos. **Exportar tribos** baixa um Excel com uma folha por tribo: os **líderes** (nome e telefone) logo abaixo do título e os campistas (Nº, nome, telefone) em ordem alfabética. |
| **Geladeira** | Servo que fica um tempo sem poder servir. Na ficha da pessoa (Pessoas), **Colocar na geladeira** com a data final escolhida, o motivo e **quem solicitou** a inclusão (obrigatório; aparece na ficha, no histórico e na tela Geladeira): colocam o SUPER e o ADMIN da missão; só o SUPER tira antes do prazo (ou muda data e motivo). Quem é tirado antes do prazo **não fica no histórico** (o registro é apagado), e mudar data ou motivo troca o registro atual; só as geladeiras que terminaram no prazo ficam no histórico. Vale para todas as missões até a data (inclusive) e termina sozinha. Enquanto vale, adicionar, editar para Ativo ou aprovar a inscrição da pessoa pede o **código de liberação** do Discord (canal Liberação de servos, o mesmo do bloqueio de missões próximas, com 🧊 e o motivo na mensagem); Repescar e o "Disse sim" do coordenador são barrados. Só SUPER e ADMIN veem o motivo; os demais veem "Para adicionar este servo, consulte o diretor espiritual para ver o motivo da não permissão." Selo 🧊 em Pessoas e no Quadrante de servos, alerta na triagem da Inscrição de servos e aviso no Discord quando alguém da geladeira se inscreve. Menu **Geladeira** (SUPER e ADMIN) com quem está nela, até quando e o histórico. |
| **Líder na missão seguinte** | Quem foi **LÍDER** (setor LÍDERES, situação Ativo) numa missão não serve na **missão seguinte do mesmo tipo** (ex.: líder no 11º Sênior → 12º Sênior) sem a **liberação do padre** (até a missão em que foi líder ser encerrada no Início). Adicionar, editar para Ativo ou aprovar a inscrição pede o **código de liberação** do Discord (canal Liberação de servos, com ⛪ e "foi LÍDER em …" na mensagem; um código libera junto a geladeira e o conflito de missões próximas). A triagem da Inscrição de servos mostra o alerta ⛪. A ordem das missões segue a data (ano e mês) quando as duas têm; senão o número da edição no nome. |
| **Coordenação em outra missão** | Um **pop-up** avisa quando alguém vai para a coordenação e ainda é servo ativo em outra missão **em andamento** (não encerrada no Início): ao escolher a pessoa em **Adicionar servo** no setor COORDENADORES DA MISSÃO, e ao mudar a função para **COORDENADOR** (na lista do Quadrante de servos ou em Editar servo). Texto: “A messe é grande, mas os operários são poucos” (Lc 10,2)… recomendamos confiar esta coordenação a outro servo. Não bloqueia: dá para seguir (“Adicionar mesmo assim” / “Manter como coordenador”) ou voltar atrás (“Escolher outro servo” / “Desfazer”). |
| **Encerrar missão (pós-encontros)** | No **Início**, a missão mostra "Missão em andamento" e o botão **Encerrar missão** (aparece em toda missão com servos ou neocampistas) (SUPER e ADMIN da missão; só o SUPER reabre). Enquanto a missão não é encerrada (os 5 pós-encontros concluídos), quem foi **neocampista** nela (mesmo CPF ou, sem CPF, mesmo nome) **não pode servir** em nenhum acampamento: adicionar ao Quadrante, editar para Ativo, aprovar a inscrição e o próprio formulário público de Inscrição de servos dão erro, sem código de liberação; Chamar Evangelização pula essas pessoas. Encerrar também libera os **líderes** da missão: deixam de precisar da liberação do padre para servir na missão seguinte. Encerrar e reabrir avisam no Discord (canal Mudanças no Quadrante). Na atualização, as missões antigas com neocampistas ficam encerradas, menos a mais recente de cada tipo. Ao encerrar, os **servos ATIVO** da missão passam a contar como **serviu**; reabrir desfaz. Na atualização, as missões antigas **sem neocampistas** que ficaram abertas são encerradas quando já existe uma missão mais nova do mesmo tipo concluída (a mais recente de cada tipo não é tocada). |
| **Relatório de coordenação** | Quem já foi **coordenador, auxiliar ou apoio** em **todas as missões já cadastradas** (de qualquer tipo e ano, não só a vigente), em duas partes: **Coordenação da missão** (setor COORDENADORES DA MISSÃO) e **Coordenação de setores**. Uma linha por pessoa com o total de vezes, a contagem por função e cada missão · setor · função em ordem. Conta só quem serviu (situação Ativo). Filtros por tipo de missão, setor, função e nome; **Exportar Excel** com uma folha para cada parte. Menu **Relatório de coordenação** (só SUPER). |
| **Assistente (IA)** | Perguntas em português sobre o banco, respondidas pelo **Gemini** (Google). Ele **só consulta**: escreve consultas SQL de leitura, que o Quadrante confere (só `SELECT`/`WITH`, uma por vez, sem as tabelas de contas, senhas, tokens, fotos e do Cadezão) e roda numa conexão do SQLite aberta **só para leitura**, num processo à parte com 10 s de limite. Cada resposta mostra as consultas feitas e o resultado em tabela (com **Baixar CSV**); as últimas perguntas servem de contexto para a próxima. Configuração em **Configurações › Assistente (IA)**: chave da API do Google AI Studio, modelo (padrão `gemini-2.5-flash`) e **Enviar os resultados das consultas para o Gemini**: desligado, o Gemini recebe só a pergunta e a estrutura das tabelas (os dados ficam no servidor); ligado, recebe as linhas para escrever a resposta. Ligue só com o **faturamento do Google Cloud ativado** no projeto da chave: no plano gratuito o Google pode usar e revisar o que é enviado. Precisa do Node 22.13 ou mais novo (SQLite embutido) e acesso do servidor a `generativelanguage.googleapis.com`. Menu **Assistente (IA)** (só SUPER). |
| **Pré-fichas (fila de espera)** | Integração com o sistema de pré-fichas. Em **Configurações › Pré-fichas › A partir da missão** o SUPER escolhe de qual missão em diante a integração vale: entram essa missão e as cadastradas depois dela (as anteriores ficam **fora da integração**; sem escolha, nada é enviado). Cada missão da integração criada ou editada aqui cria ou atualiza lá o acampamento de mesmo número e modalidade (Missões mostra a situação e tem **Sincronizar**). O botão **QUADRANTE OK - Liberar Evangelização** (Tribos) também tira da fila de espera os neocampistas da missão, pelo **CPF**, com a tribo, e mostra o relatório (fichas sem CPF, tribos que não existem lá). Neocampista cujo CPF não tem pré-ficha (pré-fichas 2.41 ou mais nova): se lá houver pré-ficha com o **mesmo nome** e outro CPF, aparece em **"CPF não bate"** com a sugestão ("talvez seja Fulano (CPF)"): corrija o CPF na ficha e clique em **Reenviar**; se não houver, aparece em **"Sem pré-ficha"** e fica registrado no acampamento lá (só nome, CPF e tribo), e se um dia esse CPF preencher uma pré-ficha, as pré-fichas avisam que ele já fez o acampamento. **Reenviar às pré-fichas** atualiza trocas de tribo e devolve à fila quem saiu das fichas. Nas pré-fichas (2.34 ou mais nova), a integração é ligada por acampamento no **painel central** (coluna *Quadrante*); depois a chave é gerada em *Configurações → Integração com o Quadrante* e colada aqui, em **Configurações › Pré-fichas**. |
| **Evangelização** (v1.2) | Equipes de 3 (com carro) formadas pelas cidades dos servos (coordenadores, auxiliares e apoio ficam fora da sugestão; há botão para desfazer todas as equipes), sorteio de 3 a 4 casas de neocampistas por equipe sem nunca mandar a equipe à cidade de um membro, tela de cidades/vizinhança, fechar a distribuição (só o SUPER reabre) e folhas de impressão por equipe. A qualquer momento, **Imprimir lista das equipes** mostra todas as equipes com os integrantes (cidade, telefone, carro) numa folha, e **Exportar equipes (.xlsx)** baixa um Excel com a folha `Equipes` (integrantes) e a folha `Casas` (casas de cada equipe). **Baixar fichas por tribo (.zip)** (liberado só depois que a secretaria clica em **QUADRANTE OK - Liberar Evangelização**, na tela de Tribos) traz as fichas preenchidas do OneDrive numa pasta por cor de tribo (e `SEM TRIBO`); o zip é montado enquanto baixa, sem juntar tudo na memória, e o que não puder ser baixado vem listado num `LEIA-ME`. |
| **Financeiro** | Valores por categoria (interna, externa, campista), pagos e pendentes. |
| **Não / Desistências / Faltas** | Quem recusou, desistiu ou faltou, com motivo. |
| **Pessoas** | Cadastro único de pessoas e histórico de missões de cada uma. **Serviu** só conta quem ficou **ATIVO** numa missão **já encerrada** (Encerrar missão, no Início): ao encerrar, todos os servos ativos ganham a validação de que serviram. Quem **recusou** ou **desistiu** nunca conta, e ATIVO em missão aberta aparece como **Em andamento**. A ficha mostra missões e setores servidos, vezes líder de tribo e recusou/desistiu. A mesma regra vale para o alerta de "mais de 2 vezes no mesmo setor", o Relatório de coordenação e os Cruzamentos. |
| **Nunca serviram** | Quem foi campista e nunca serviu (ficou como servo até a missão ser encerrada), separado pelo acampamento em que foi campista, da edição mais nova para a mais antiga. Sênior por padrão, com troca para os outros tipos; filtro **Nunca chamados** / **Chamados, mas não serviram** (recusou, desistiu ou está servindo agora numa missão ainda aberta) e busca por nome ou núcleo. A pessoa da ficha é achada pelo CPF ou, sem CPF, pelo nome; mostra celular (com link do WhatsApp), núcleo, tribo e os selos de bloqueio e geladeira. |
| **Cadezão** | **Avaliação individual do servo**, respondida depois da missão, no lugar do Google Forms (antes chamada KD). O mesmo formulário para todos os servos, líderes inclusive, com o texto de orientações da Associação e 6 perguntas (preparação espiritual, autoavaliação, unidade e fraternidade, avaliação do setor, frutos espirituais, sugestões). As perguntas partem de um **modelo** (Configurações › Cadezão, só SUPER, com o mesmo editor da Inscrição de servos; o tema vem antes do travessão, ex.: “1. Preparação espiritual — Como você…”); ao abrir, a missão ganha uma cópia, que pode ser ajustada sem mexer no modelo nem nas outras missões. **Abrir o Cadezão** gera o link público `/avaliacao/<código>` (com botões para copiar o link e uma mensagem pronta para o grupo). O servo digita o **nome completo** (com sugestões dos nomes cadastrados enquanto digita, como no Cerco) **e os 4 últimos números do celular** cadastrado no Quadrante daquela missão (só servos ativos); nome, missão e setor aparecem preenchidos e cada um responde **uma vez**. As respostas são **identificadas e confidenciais**: vão para o **sistema de Governança** (o do estatuto), onde só o Presidente (Diretor Espiritual), o Coordenador da Associação e o superadmin leem. O Quadrante entrega cada resposta logo depois do envio e **apaga o texto** assim que a Governança confirma; fica só quem respondeu. Se a Governança estiver fora do ar, a resposta fica guardada e a tela mostra **Enviar agora**. A tela do menu **Cadezão** (SUPER e coordenador de missão) mostra quantos responderam por setor, **Quem falta** (com WhatsApp para cobrar), **Quem respondeu** e as perguntas da missão; não mostra respostas. Configuração em **Configurações › Cadezão**: endereço da Governança e o token (o mesmo `CADEZAO_API_TOKEN` de lá), testados antes de salvar. As respostas guardadas ficam fora do Assistente (IA). |
| **Cade dos líderes** | Avaliação dos campistas feita pelo **quarteto de líderes de cada tribo** depois do acampamento, no lugar da tabela em papel. Menu **Cade dos líderes** (SUPER e coordenador de missão): **Abrir** gera um **link por tribo** (`/cade/<código>`), com botões para copiar e mandar pelo WhatsApp a cada líder. O quarteto preenche junto pelo mesmo link (quem tem o link preenche; não pede identificação) e pode salvar e voltar para corrigir enquanto estiver aberto. Para cada campista: **quantos pós-encontros** participou (0 a 5), se **participa da comunidade** (pastorais e movimentos: Sim, Não ou Não sei), em quais **setores poderia servir** (Líder, Secretaria, Teatro/Animação, Música, Cozinha, Manutenção, Tropa, Cantinho, Farmácia, Ligação, Capela) e uma observação. A tela mostra o andamento e a tabela de cada tribo, com **Exportar (Excel)** (uma aba por tribo). Fica no Quadrante: os setores indicados aparecem em **Nunca serviram**, ao lado do campista, para ajudar a chamar servos. |
| **Fotos dos servos** | A **foto da conta** de cada pessoa no sistema de **pré-fichas** aparece no **Quadrante de Servos** (no lugar das iniciais; clique para ampliar), na **ficha da pessoa**, no **Meu setor** do coordenador e na busca do **Adicionar servo**. A pessoa é encontrada pelo **CPF**; sem CPF aqui, pelo **nome igual e o mesmo telefone**, e só quando uma única conta casa (a ficha da pessoa avisa quando veio pelo nome e telefone). As fotos ficam guardadas no Quadrante (JPEG de até 300 KB) e se atualizam sozinhas a cada 6 horas, em segundo plano, quando alguém abre o Quadrante de Servos; em **Configurações › Pré-fichas › Fotos dos servos** dá para **Atualizar fotos agora**. Quem troca a foto nas pré-fichas tem a nova baixada; quem tira, some daqui. O coordenador só vê as fotos do próprio setor. Precisa das **pré-fichas 2.44.0** ou mais nova. |
| **Estatísticas** | Números gerais e comparativos entre edições. |
| **Possíveis Duplicatas** | Detecta pessoas cadastradas duas vezes; permite ignorar falsos positivos. |
| **Missões** (aba de Configurações) | Cria e edita acampamentos (tipo, ano, valores, link do Cerco, mês). A lista começa na **ordem automática** (por tipo e da edição mais nova para a mais antiga; sem número no nome vai para o fim) e pode ser arrumada à mão com ⤒ ↑ ↓ ⤓; a mesma ordem vale para **Trocar missão**. Missões criadas depois aparecem no topo; **Voltar para a ordem automática** desfaz. |
| **Usuários** (aba de Configurações) | Contas do sistema e quais missões cada uma enxerga. |
| **Configurações** | Liga/desliga o Cerco público, configura os **canais do Discord** que recebem os alertas e concentra os **backups** (download do banco e conexão com o **OneDrive**, que guarda as fichas preenchidas e o backup diário). |

### Perfis de acesso

- **SUPER**: enxerga todas as missões; gerencia usuários, backup e configurações.
- **ADMIN**: enxerga apenas as missões liberadas para ele (tabela `UsuarioMissao`).

### Regras de negócio relevantes

- Uma pessoa não pode servir em missões muito próximas no calendário; o sistema bloqueia e permite pedir
  liberação por código de 6 dígitos, válido por 24 horas e de uso único (`LiberacaoConflitoServo`).
- Servir mais de 2 vezes seguidas no mesmo setor gera alerta (exceto Diretor Espiritual).
- O Cerco tem 24 faixas de uma hora (`HORARIOS_CERCO` em `src/lib/constants.ts`).
- Inscrição de servos: um candidato por (missão, CPF); reenviar o formulário com o mesmo CPF atualiza a resposta em vez de duplicar (candidato já aprovado continua aprovado). A página pública nunca devolve dados gravados e limita 10 envios por IP a cada 10 minutos. Excluir uma pergunta só a desativa, para preservar respostas antigas; o tipo não muda depois que há respostas.
- Casais na triagem: dois candidatos da mesma missão são ligados se o celular (ou o nome) do cônjuge informado por um bate com o do outro; celular repetido em dois candidatos não liga ninguém.

### Logo e cores

A logo oficial é a do **Acampamento São Padre Pio** (`public/logo.png`; os ícones do app em `public/icons/` e o `src/app/favicon.ico` saem dela). As cores do sistema vêm da logo e ficam em `src/app/globals.css`: azul-marinho das letras (`--ink`, menu e títulos), azul da barraca (`--sky`, links e foco) e amarelo do anel (`--brass`, botões principais). As **cores das tribos** (`COR_TRIBO_HEX` em `src/lib/constants.ts`) são as oito cores do anel, que também aparecem numa faixa no topo do menu e do login.

## Roteiro (o que vem por aí)

Nada desta lista está em produção. Cada item tem spec e/ou plano em `docs/superpowers/`. A **Inscrição de servos** já saiu da lista: está em produção desde 2026-10-24 (spec e plano em `docs/superpowers/`). A **alta disponibilidade** também saiu: está instalada e rodando nos dois servidores (veja [Alta disponibilidade](#alta-disponibilidade-dois-servidores)); dela só falta a testemunha (terceiro voto).

| Item | Situação |
|---|---|
| **v1.2: Evangelização** (equipes de visita e sorteio das casas dos neocampistas por cidade) | Implementada e testada, **ainda não publicada em produção** (a migração do banco já foi aplicada, é só acréscimo). Falta conferir a tabela de vizinhança entre cidades (rascunho em `scripts/seed-cidades.ts`). Equipes de 3 pessoas (com carro), 3 a 4 casas por equipe, e uma equipe nunca visita a cidade de um dos seus membros. |
| **Coordenador em `/meu-setor`** (login que só enxerga o próprio setor) | Adiado; spec e plano prontos. |
| **Testemunha da alta disponibilidade** (terceiro voto, para a troca automática ser mais rápida e segura mesmo com a VPN caída) | **Falta instalar.** Passo a passo em `docs/testemunha-oci.md`; falta decidir a rede (internet com mTLS, Tailscale ou pela VPN do FortiGate). |
| **Núcleo da ficha pela faixa da Governança** (digitar o número da ficha do neocampista preenche o núcleo, pelas faixas de números que o sistema de governança dá a cada núcleo) | **Melhoria planejada, para tratar depois.** Desenho e decisões em aberto em `docs/superpowers/specs/2026-12-01-nucleo-pela-faixa-da-governanca-design.md`. |
| **Agenda de servir em app Android** (CPF + lista de quem já fez o acampamento, agenda das próximas missões, Capacitor) e **inscrição para fazer o acampamento** integrada ao sistema de pré-fichas por API | Adiado; desenho guardado em `docs/superpowers/specs/2026-10-24-agenda-servir-app-ADIADO-design.md`. |

## Tecnologias

- **Next.js 16.5** (App Router, Server Components e Server Actions) + **React 19** + **TypeScript**
- **Tailwind CSS 4**
- **Prisma 6** com **SQLite** (um único arquivo de banco)
- **ExcelJS** para exportação de planilhas
- **bcryptjs** para senhas; sessão por cookie assinado (HMAC), invalidável via `Usuario.sessaoVersao`
- Login por senha **ou Microsoft** (Microsoft Entra ID, restrito ao tenant da organização)
- Microsoft Graph (OneDrive/SharePoint) para as fichas preenchidas e o backup; Discord (webhooks) para os alertas
- **PM2** para manter o processo no ar
- **Litestream** (réplica contínua do banco por SFTP) e **etcd** (testemunha, opcional) na alta disponibilidade

> Esta versão do Next.js tem mudanças em relação ao que muitos tutoriais mostram. Antes de alterar convenções
> do framework, leia a documentação em `node_modules/next/dist/docs/` (veja `AGENTS.md`).

## Estrutura do projeto

```
prisma/
  schema.prisma            modelo de dados
  migrations/              migrações versionadas (aplicar com migrate deploy)
  seed.ts                  cria o usuário administrador inicial
  quadrante.db             BANCO DE DADOS (fora do git)
scripts/                   importação de planilhas, normalização de nomes e backup para o OneDrive
src/
  app/
    login/                 tela de login
    (admin)/               painel autenticado (servos, fichas, tribos, financeiro, ...)
    cerco/[slug]/          inscrição pública do Cerco (PWA)
    servir/[slug]/         formulário público de inscrição de servos
    api/auth, api/onedrive login Microsoft e conexão com o OneDrive
    api/fichas             upload da ficha preenchida
  lib/
    actions.ts             Server Actions (toda a escrita no banco)
    actionsServir.ts       Server Actions da inscrição de servos (envio público, perguntas, triagem)
    servir*.ts, cpf.ts     regras da inscrição de servos (validação, perguntas, candidatos, cônjuges), com testes
    auth.ts                sessão, perfis e missão ativa
    db.ts                  cliente Prisma
    constants.ts           funções, camisetas, horários do Cerco, setores
docs/                      planos e notas de desenho
```

## Instalação do zero

### Servidor: um comando

Num **Debian 12** (ou Ubuntu) limpo, como administrador:

```bash
curl -fsSL https://raw.githubusercontent.com/ecruz-acamps/quadrante/main/install.sh | sudo bash
```

O instalador instala o que falta (Node 22, pm2, git, gpg, cron), cria o usuário `quadrante`, baixa o código em
`/opt/quadrante`, monta o `.env` mínimo, aplica as migrações, faz o build, sobe o sistema na **porta 4008** (volta
sozinho após reiniciar a máquina) e recria o agendamento dos backups. Também deixa o `cloudflared` e um auxiliar
prontos para o acesso pela internet, **sem ligar nenhum túnel**. No fim ele mostra o endereço
`http://<IP>:4008/restaurar` e um **código de restauração** (uso único).

**Rodar de novo atualiza** o sistema e pode ser feito com ele no ar: não troca `AUTH_SECRET`/`BACKUP_PASSPHRASE` nem
apaga o banco (antes de atualizar ele guarda uma cópia em `prisma/quadrante.db.bak-antes-deploy-AAAAMMDD`). Se a versão
baixada já é a que está no ar, ele só confere as migrações e **não recompila nem reinicia**; senão compila a versão nova
ao lado (`.next-novo`, duas tentativas) e só então troca as pastas, com poucos segundos fora do ar. Também instala ou
atualiza os componentes do servidor (auxiliar do túnel, regra do sudo e as peças da alta disponibilidade, sem ligar
nada). Variáveis opcionais: `QUADRANTE_DIR`, `QUADRANTE_REPO`, `QUADRANTE_BRANCH`.

### Primeiro acesso: restaurar o backup pela interface

1. Abra `http://<IP>:4008/restaurar` (rede local). Em sistema recém-instalado, o login leva para essa tela.
2. Baixe do OneDrive (pasta Backups) o `quadrante-backup-….tar.gz.gpg` mais recente (backups de antes da troca ficaram no Google Drive) e envie na tela, com o **código de restauração**
   e a **senha do backup** (`BACKUP_PASSPHRASE`, do seu cofre de senhas).
3. O sistema descriptografa, confere o banco, troca banco e `.env`, aplica as migrações e reinicia sozinho. Em qualquer
   erro (senha errada, arquivo danificado, banco reprovado, migração que falha) nada é substituído. Depois abre o login
   normal, com os mesmos usuários e logins.

Sem backup, o bloco **Começar do zero** cria o primeiro administrador. A tela `/restaurar` só existe enquanto não há
nenhum usuário cadastrado (depois responde 404) e erra o código no máximo 5 vezes em 15 minutos.

> Na rede local o acesso é por HTTP, então o instalador grava `COOKIE_SECURE="false"` no `.env` (sem isso o navegador
> descarta o cookie de login) e a restauração preserva essa linha. Ao ligar o túnel (abaixo) ela é removida.

### Acesso pela internet (túnel Cloudflare)

Depois de restaurar, entre como administrador (perfil SUPER) em **Configurações › Acesso pela internet**:

1. Crie na Cloudflare um **token de API** com as permissões *Conta › Cloudflare Tunnel › Editar*, *Zona › DNS › Editar*
   e *Zona › Zona › Leitura* (o token de conta `cfat_…` ou de usuário servem).
2. Cole o token e o **endereço público** (ex.: `quadrante.movimentocampista.com.br`) e clique em **Criar túnel**.
   O sistema cria o túnel, a rota para `localhost:4008` e o registro DNS, e liga o serviço `cloudflared`.
3. Se o endereço **já aponta para outro lugar** (o servidor antigo), a tela mostra o registro atual e pede confirmação
   antes de trocar: é essa troca que passa o acesso para o servidor novo.

O token da API é usado uma vez e **não é guardado** (nem em disco, `.env`, backup ou log); só o token do túnel
fica, em `/etc/quadrante/cloudflared.env` (modo 600, só root). Depois de ligar, use o endereço `https://`. **Desligar túnel**
para o serviço e volta a permitir HTTP na rede local. Abra o token numa rede em que você confie: na rede local ele
trafega por HTTP.

### Para desenvolvimento

```bash
git clone https://github.com/ecruz-acamps/quadrante.git
cd quadrante
npm ci
nano .env                       # veja a seção abaixo; copie o de um backup se tiver
npx prisma migrate deploy       # cria as tabelas (ou aplica as pendentes)
SEED_ADMIN_PASSWORD='uma-senha-forte' npx tsx prisma/seed.ts   # só em banco novo e vazio
npx prisma generate
npm run dev                     # http://localhost:3005
```

Em um banco novo, o usuário criado é `admin@quadrante.local` (perfil SUPER).

## Variáveis de ambiente (.env)

Crie `.env` na raiz do projeto. **Nunca o envie ao git** (já está no `.gitignore`).

| Variável | Obrigatória | Para que serve |
|---|---|---|
| `DATABASE_URL` | sim | `file:./quadrante.db` (caminho relativo à pasta `prisma/`). |
| `AUTH_SECRET` | sim | Segredo que assina os cookies de sessão. Gere com `openssl rand -hex 32`. **Se mudar, todos precisam logar de novo.** |
| `ENTRA_TENANT_ID` | para login Microsoft e OneDrive | ID do diretório (tenant) da organização no Microsoft Entra. Só contas desse tenant entram. |
| `ENTRA_CLIENT_ID` / `ENTRA_CLIENT_SECRET` | para login Microsoft e OneDrive | ID e segredo do aplicativo registrado no Entra (ver [Microsoft Entra e OneDrive](#microsoft-entra-e-onedrive)). |
| `ENTRA_REDIRECT_URI` | para login Microsoft | `https://SEU-DOMINIO/api/auth/microsoft/callback`. Idêntica à cadastrada no aplicativo. |
| `ONEDRIVE_REDIRECT_URI` | para fichas e backup | `https://SEU-DOMINIO/api/onedrive/callback`. Idêntica à cadastrada no aplicativo. |
| `NEXT_PUBLIC_SENTRY_DSN` | opcional | Projeto do Sentry que recebe os erros do sistema (servidor e navegador). |
| `PREFICHAS_URL` / `PREFICHAS_CHAVE` | opcional | Endereço do sistema de pré-fichas e a chave de integração gerada lá. Configure em **Configurações › Pré-fichas**, que testa antes de gravar. |
| `NUCLEOS_API_CHAVE` | opcional | Chave do **app dos núcleos** (repositório `ecruz-acamps/fichas-online`), que manda para cá os números de cada núcleo e as fichas aprovadas pela API `/api/nucleos/v1`. Gerada em **Configurações › App dos núcleos** (aparece uma vez, para colar no app). Sem ela, a API fica desligada. |
| `NUCLEOS_APP_URL` | opcional | Endereço público do app dos núcleos (ex.: `https://nucleos.movimentocampista.com.br`), salvo em **Configurações › App dos núcleos**. `/ficha/<apelido>` daqui redireciona para lá (sem ele, a página só avisa que a ficha mudou de endereço). |
| `NUCLEOS_DIR` | opcional | Pasta do app dos núcleos neste servidor, para o backup diário levá-lo junto (padrão `/opt/quadrante-nucleos`; sem a pasta, o backup só avisa no log que ele não está instalado). |
| `PREFICHAS_A_PARTIR_DE` | com as pré-fichas | Id da missão a partir da qual a integração vale (escolhida em **Configurações › Pré-fichas › A partir da missão**). Sem ela, nenhuma missão é enviada. |
| `DISCORD_WEBHOOK_URL` | opcional | Canal **Erros do sistema**: um alerta a cada erro (os mesmos que vão para o Sentry). O mesmo erro só é avisado uma vez a cada 10 minutos (as repetições aparecem contadas no aviso seguinte) e no máximo 30 avisos por hora. Funciona mesmo sem o Sentry configurado. |
| `DISCORD_WEBHOOK_LIBERACAO` | opcional | Canal **Liberação de servos**: pedido de liberação de quem já serve em outra missão, com o código de 6 dígitos. |
| `DISCORD_WEBHOOK_CERCO` | opcional | Canal **Cerco de Jericó**: cada inscrição no link público. |
| `DISCORD_WEBHOOK_QUADRANTE` | opcional | Canal **Mudanças no Quadrante**: servo adicionado, sim, não, desistiu, mudou de setor, excluído. |
| `DISCORD_WEBHOOK_OPERACAO` | opcional | Canal **Backup e operação**: backup que falhou ou atrasou. Também recebe os tipos sem canal próprio (e, sem ele, vão para o de erros). |

Os `DISCORD_WEBHOOK_*` são configurados em **Configurações › Alertas no Discord**, que testa cada link antes de gravar. `PUSHBIRD_WEBHOOK_URL` e `VAPID_*` de instalações antigas não são mais usadas e podem ser apagadas do `.env`.
| `COOKIE_SECURE` | opcional | `false` permite acessar por HTTP em rede local (o instalador grava; ligar o túnel remove). Padrão: seguro em produção. |
| `BACKUP_PASSPHRASE` | para backup | Senha do backup criptografado (16+ caracteres; `openssl rand -base64 33`). **Guarde no cofre de senhas, fora do servidor.** |
| `RESTAURACAO_CODIGO` | só na instalação | Código de uso único da tela `/restaurar`; o instalador gera e ele some depois de restaurar. |
| `TUNEL_HOSTNAME` | automática | Endereço público do túnel, preenchido ao ligar o túnel em Configurações. |
| `SEED_ADMIN_PASSWORD` | opcional | Senha do admin criado pelo seed (senão é gerada aleatoriamente). |

Se mudar de domínio, atualize os dois `*_REDIRECT_URI` **no `.env` e no aplicativo do Microsoft Entra**.

As variáveis `GOOGLE_*` e `GSUITE_DOMAIN` de instalações antigas não são mais usadas e podem ser apagadas do `.env`.

### Microsoft Entra e OneDrive

Um único registro de aplicativo no Entra serve para o login e para o OneDrive.

1. Em **entra.microsoft.com › Aplicativos › Registros de aplicativo › Novo registro**: nome `Quadrante`, tipo de conta
   **Somente contas deste diretório organizacional**, URI de redirecionamento **Web**
   `https://SEU-DOMINIO/api/auth/microsoft/callback`.
2. No aplicativo criado, em **Autenticação**, adicione o segundo URI Web: `https://SEU-DOMINIO/api/onedrive/callback`.
3. Em **Certificados e segredos › Novo segredo do cliente**, copie o **Valor** (só aparece uma vez). Anote a validade:
   quando vencer, gere outro e troque no `.env`.
4. Em **Permissões de API › Microsoft Graph › Permissões delegadas**, adicione `openid`, `profile`, `email`,
   `offline_access`, `User.Read` e `Files.ReadWrite.All`.
5. Em **Configurações › Microsoft**, cole o *ID do diretório (locatário)* e o *ID do aplicativo (cliente)* (da
   **Visão geral**) e o *Valor* do segredo, confira os dois URIs de retorno e clique em **Testar e salvar**: o sistema
   confere tudo com a Microsoft antes de gravar no `.env` e passa a valer na hora, sem reiniciar. (Também dá para
   escrever as variáveis `ENTRA_*` direto no `.env` e rodar `pm2 restart quadrante`.)
6. Em **Configurações › OneDrive**, clique em **Conectar OneDrive** com a conta Microsoft que vai guardar os arquivos.

O login com Microsoft só funciona pelo endereço `https://` (a Microsoft não aceita retorno em HTTP fora de `localhost`);
na rede local, entre com e-mail e senha. Usuário novo que entra pela Microsoft vira ADMIN sem missões, até um SUPER
liberar em **Configurações → Usuários**, como era com o Google.

### Fichas no OneDrive

Dentro da pasta do Quadrante (por padrão `Quadrante`, no OneDrive da conta conectada; em Configurações dá para colar o
link de outra pasta, inclusive de um site do SharePoint):

```
<Missão>/Fichas/012 - Maria da Silva - AZUL (1).pdf         todos os arquivos das fichas preenchidas
<Missão>/Fichas/012 - Maria da Silva - AZUL (2).jpg
<Missão>/Tribos/AZUL/012 - Maria da Silva - AZUL (1).pdf    cópias de quem está na tribo azul
<Missão>/Tribos/AZUL/012 - Maria da Silva - AZUL (2).jpg
Backups/quadrante-backup-AAAA-MM-DD-HHMM.tar.gz.gpg     backup diário
```

- **Um PDF por ficha**, pronto para imprimir: as fotos (frente e verso; JPG, PNG, HEIC do iPhone, WEBP) são endireitadas e
  reduzidas a 2000 px no navegador e cada uma vira uma página A4; PDFs enviados entram com todas as páginas. Novos envios
  entram no fim do mesmo PDF; a ficha lista de onde veio cada trecho e permite remover um deles. Nome: `número - nome`
  (com a cor, se já houver tribo). Arquivos soltos de antes são juntados no próximo envio.
- Sorteio e troca de tribo: as cópias vão para a pasta da cor nova e saem da antiga; os dois nomes passam a trazer a cor nova.
  Isso roda em segundo plano logo depois da ação.
- Mudou o nome ou o número na ficha: os arquivos são renomeados. Excluiu a ficha: os arquivos vão para a lixeira do OneDrive.
- Se o OneDrive falhar, a ficha mostra **⚠ Fora de ordem no OneDrive** com **Tentar de novo**; em Tribos,
  **Sincronizar com o OneDrive** confere todas as fichas da missão de uma vez. Rodar de novo não duplica nada.

## Rodando em desenvolvimento

```bash
npm run dev        # http://localhost:3005
npm run lint
npx tsc --noEmit   # checagem de tipos
```

**Cuidado:** o app usa o `DATABASE_URL` do `.env`. Para testar escrita (adicionar, excluir, arrastar),
trabalhe numa **cópia** do banco, nunca no de produção.

## Publicando em produção

Primeira vez (o `install.sh` já faz tudo isto; use só se preferir manual):

```bash
npm ci
npx prisma generate
node scripts/migrar-banco.mjs # aplica migrações pendentes (faça backup do banco antes!)
npm run build
pm2 start ecosystem.config.cjs                  # escuta na porta 4008
pm2 save && pm2 startup                          # volta sozinho após reiniciar a máquina
```

### Atualizações pela interface (recomendado)

O servidor de produção segue o branch `main`: o que for mesclado lá vira atualização disponível.

1. A cada 30 minutos o sistema confere o GitHub. Havendo versão nova, o item **Configurações** do menu ganha um selo
   com o número de alterações (só o perfil SUPER vê), e a seção **Atualização do sistema** lista os títulos.
   **Verificar agora** força a consulta.
2. **Atualizar agora** faz uma cópia do banco, baixa o código, roda as migrações e compila a versão nova em
   `.next-novo`, **com o sistema no ar** usando a `.next` atual. `npm ci` e `prisma generate` só rodam quando
   `package-lock.json`/`schema.prisma` mudaram. As migrações são aplicadas por `scripts/migrar-banco.mjs`, que
   funciona com o app e o Litestream usando o banco (o `prisma migrate deploy` exige o banco só para ele e daria
   "database is locked"); sem migração pendente, nada é tocado. O build é tentado duas vezes. O mesmo botão também
   instala os **componentes do servidor** na versão nova (alta disponibilidade e auxiliares de root, pelo
   `quadrante-sistema componentes`), sem precisar rodar o `install.sh` de novo.
3. No fim o próprio app troca as pastas (a anterior fica em `.next-antigo`) e reinicia pelo pm2: **cerca de 3 a 5
   segundos** fora do ar. A tela recarrega sozinha. Se a página estiver fechada, a troca acontece do mesmo jeito.
4. Se algo falhar (rede, migração, build), nada é trocado e o sistema segue na versão anterior; o registro aparece na
   tela (e em `logs/atualizacao.log`).
5. Com a alta disponibilidade ligada, atualize só o **ativo**: a **reserva se atualiza sozinha** para a mesma versão
   (no próximo sinal do ativo, normalmente em poucos minutos; o build leva alguns minutos), com as peças, e tenta de
   novo a cada hora se falhar. Enquanto isso a tela mostra "Versões diferentes".

Os builds feitos no servidor (botão, `install.sh`, reserva) usam `QUADRANTE_BUILD_SERVIDOR=1`, que desliga o lembrete
de atualização de segurança do Next (`experimental.agentUpgrade` em `next.config.ts`): sem ninguém para responder, ele
pararia o build. Em desenvolvimento o lembrete continua.

Cuidados: migrações rodam antes da troca, então a versão antiga atende alguns minutos com o banco já migrado
(acréscimos de colunas/tabelas não atrapalham; remoções e renomeações precisam ser feitas em duas versões). Quando
`package-lock.json` muda, o `npm ci` substitui `node_modules` com o sistema no ar e alguma tela pode falhar nesse
minuto. Para voltar à versão anterior manualmente: `mv .next .next-novo-ruim && mv .next-antigo .next && pm2 restart quadrante`.

### Atualizações pelo terminal

```bash
git pull
cp prisma/quadrante.db prisma/quadrante.db.bak-antes-deploy-$(date +%Y%m%d)
npm ci && npx prisma generate && node scripts/migrar-banco.mjs
QUADRANTE_BUILD_SERVIDOR=1 npm run build
pm2 restart quadrante
```

Aponte seu proxy reverso/túnel (Cloudflare Tunnel, Nginx, Caddy…) para `http://localhost:4008` com HTTPS.

## Backup e recuperação

O que **só existe no servidor** (não está no GitHub):

| Item | Por que importa |
|---|---|
| `prisma/quadrante.db` | Todos os dados: servos, pessoas, fichas, pagamentos, histórico. **Insubstituível.** |
| `.env` | Segredos. Sem `AUTH_SECRET` e as credenciais do Microsoft Entra, o login não funciona. |

### Backup manual

Em **Configurações** (como SUPER) há um link para baixar o banco (`/api/backup`), gerado como snapshot
consistente (`VACUUM INTO`) e verificado antes do download. Faça isso antes de mudanças grandes. O `.env`
**não** é mais baixável pela aplicação: ele segue dentro do backup criptografado do OneDrive e deve ter uma
cópia no seu cofre de senhas.

### Backup automático para o OneDrive (diário, criptografado)

O script `scripts/backup-to-drive.ts` roda **todo dia às 03:00** e:

1. tira um snapshot consistente do banco (`VACUUM INTO`) e confere `PRAGMA integrity_check`;
2. compacta o snapshot + `.env` e **criptografa com gpg (AES256)**; a senha é `BACKUP_PASSPHRASE`, no `.env`;
3. envia `quadrante-backup-AAAA-MM-DD-HHMM.tar.gz.gpg` à pasta **Backups** do OneDrive, confere o tamanho e mantém as **45 cópias mais recentes**;
4. grava `/var/log/quadrante/ultimo-backup-ok`. Se algo falhar, manda **alerta no Discord** (canal Backup e operação) e sai com erro.
5. se o **app dos núcleos** estiver instalado neste servidor (`/opt/quadrante-nucleos`, ou `NUCLEOS_DIR` no `.env`),
   faz o mesmo com o banco e o `.env` dele, num arquivo à parte: `nucleos-backup-AAAA-MM-DD-HHMM.tar.gz.gpg`, pasta
   **Backups/App dos nucleos**, mesma senha, 45 cópias. Uma falha aqui avisa no Discord, mas não desfaz o backup do
   Quadrante. O arquivo do Quadrante continua só com o banco e o `.env` dele (é o que a tela `/restaurar` aceita); a
   restauração do app está no README do repositório dele.

Sem `BACKUP_PASSPHRASE` o script se recusa a enviar (nunca sobe backup sem criptografia).

> ⚠️ **Guarde a `BACKUP_PASSPHRASE` no seu cofre de senhas, fora do servidor.** Sem ela, nenhum backup
> pode ser aberto, nem por você: se o servidor morrer, a senha que estava no `.env` morre junto.

Configuração:

1. Em **Configurações**, clique em **Conectar OneDrive** (o acesso fica guardado no banco e é renovado sozinho).
2. Garanta a senha no `.env` (`BACKUP_PASSPHRASE="..."`, 16+ caracteres; gere com `openssl rand -base64 33`).
3. Teste manualmente:
   ```bash
   npx tsx scripts/backup-to-drive.ts
   ```
4. **Agende.** O `install.sh` já cria este agendamento para o usuário `quadrante` (as linhas só agem depois que o `.env` tem a
   `BACKUP_PASSPHRASE`). Para fazer à mão, use `crontab -e`. O segundo item é o alarme de silêncio: avisa no celular se não há backup bom há mais de 26 h
   (cobre o caso de o cron ou o servidor nem rodarem o backup):
   ```cron
   0 3 * * * export PATH=/caminho/do/node/bin:/usr/bin:/bin; cd /caminho/para/quadrante && ./node_modules/.bin/tsx scripts/backup-to-drive.ts >> /var/log/quadrante/backup.log 2>&1
   0 9 * * * export PATH=/caminho/do/node/bin:/usr/bin:/bin; cd /caminho/para/quadrante && ./node_modules/.bin/tsx scripts/verificar-backup.ts >> /var/log/quadrante/backup.log 2>&1
   ```

**Teste de restauração** (antes de cada evento e a cada poucos meses): baixa o backup mais recente do OneDrive,
descriptografa, extrai numa pasta temporária e confere o banco, sem tocar na produção (e o do app dos núcleos, se houver):

```bash
npx tsx scripts/testar-restauracao.ts      # termina com "RESTAURAÇÃO OK."
```

> O agendamento (cron) vive no servidor, não no repositório: ao trocar de máquina, recrie-o. O cron não enxerga
> o `node` do nvm sem o `export PATH`.

## Mudar de servidor / restaurar o servidor completo

Roteiro para trocar de máquina (ou recuperar o sistema depois de perder o servidor, tendo o GitHub e o backup do OneDrive):

1. **No servidor antigo (se ainda existir):** rode um backup agora (`npx tsx scripts/backup-to-drive.ts`) e o teste de
   restauração (`npx tsx scripts/testar-restauracao.ts`, deve terminar com "RESTAURAÇÃO OK."). Confirme que a
   `BACKUP_PASSPHRASE` está no seu cofre de senhas.
2. **No servidor novo:** rode o `install.sh` (comando acima).
3. Abra `http://<IP>:4008/restaurar`, envie o backup mais recente do OneDrive e a senha (seção "Primeiro acesso").
4. **Confira pela rede local:** login, totais do Quadrante de Servos, e rode o backup manual uma vez
   (`cd /opt/quadrante && sudo -u quadrante ./node_modules/.bin/tsx scripts/backup-to-drive.ts`). Se o OneDrive pedir
   para reconectar, use Configurações › Conectar OneDrive.
5. **Ligue o acesso pela internet** em Configurações, no mesmo endereço de hoje, confirmando a troca do DNS que aponta
   para o servidor antigo (se o domínio mudar, atualize os `*_REDIRECT_URI` no `.env` e no aplicativo do Entra). Confira o acesso
   de fora da rede.
6. **Só então** desligue o servidor antigo.

O código do sistema vem do GitHub; **os dados** (`prisma/quadrante.db` e `.env`) vêm do backup. Sem backup do banco, o
código sobe, mas os dados estão perdidos. Cópias antigas (`prisma/quadrante.db.bak-*`) e as planilhas `.xlsx` das edições,
se ainda existirem, permitem reconstruir parte do histórico com os scripts de importação em `scripts/`
(`import-excel.ts`, `import-historico.ts`, …). Por isso o backup agendado é essencial.

### Testes do instalador (precisam de Docker)

```bash
bash scripts/teste-instalador.sh        # instala e restaura num debian:12 limpo (usa o que está commitado; ~10 min)
bash scripts/teste-quadrante-tunel.sh   # auxiliar root do túnel e regra do sudo
npx tsx scripts/gerar-backup-teste.ts /tmp/qd "senha-de-teste-123"   # backup SINTÉTICO para testar a restauração
```

## Alta disponibilidade (dois servidores)

Dois servidores em locais diferentes: o **ativo** atende e o **reserva** fica parado, recebendo pelo Litestream (SFTP
pela VPN) uma réplica contínua do banco. Nunca há dois ativos. Configuração e estado em **Configurações › Alta
disponibilidade** (só SUPER); guia completo em `docs/alta-disponibilidade.md`.

- **Troca automática:** se o ativo cair, a reserva assume em ~4 min (~1 min com a testemunha), com cerca de 1 s de
  perda de dados, e avisa no celular; quem caiu volta como reserva. O ativo que fica isolado se rebaixa sozinho.
  Pode ser desligada. Sem a testemunha (`docs/testemunha-oci.md`, ainda não instalada), a decisão é só entre os dois.
- **Alternar servidor:** no ativo, o botão **Alternar para <outro>** passa o sistema para a reserva de propósito
  (manutenção no servidor 1, ou voltar para ele depois). Só fica liberado sem avisos, com a outra máquina como
  reserva, sinal recente e réplica em dia. A reserva confere a réplica antes de assumir; se falhar depois que o ativo
  já se rebaixou, o antigo ativo **retoma sozinho** e chega um alerta. Pelo terminal: `sudo quadrante-ha alternar`.
- **Atualização:** atualize só o ativo; a reserva se atualiza sozinha (veja acima) e as peças vêm junto pelo botão.
- **Comandos úteis:** `sudo quadrante-ha estado` (papel, sinal do outro, réplica), `sudo quadrante-ha promover`
  (troca manual na reserva), `sudo quadrante-ha autorizar` (aceita a chave do outro servidor). Registro em
  `/var/log/quadrante/ha.log`.

## Operação do dia a dia

- **Nova missão:** Configurações → aba Missões → criar (tipo, ano, valores, link do Cerco). Depois troque a missão ativa no
  seletor do topo do menu lateral.
- **Montar o quadrante:** Quadrante de Servos → **+ Novo servo**, ou **Adicionar servo** em cada setor (só pessoas já cadastradas; alguém novo entra pela
  **Inscrição de servos**). O **+ Novo servo** (pessoa nova direto no quadrante) é só para os **padres** (DIRETOR ESPIRITUAL) e o
  **pregador** (CONDUÇÃO/PREGADOR); quem é cadastrado por ali fica marcado e **só pode ficar nesses dois setores** em qualquer missão (Editar servo, arrastar e Adicionar servo recusam outro setor; só o SUPER libera). Na atualização, quem já estava no Quadrante só como padre/pregador também fica marcado. Para
  reaproveitar a equipe anterior, use **Comparar com outra edição** e arraste os nomes para os setores.
- **Exportar:** **Exportar Excel** no Quadrante (missão ativa); o dashboard do Cerco também exporta a escala.
- **Usuários:** Configurações → aba Usuários; perfis ADMIN só veem as missões que você liberar.
- **Cerco público:** ligue/desligue em Configurações; o link é `/cerco/<slug da missão>`.
- **Manutenção num servidor:** Configurações › Alta disponibilidade › **Alternar servidor** passa o sistema para o
  outro; depois da manutenção, alterne de volta do mesmo jeito.

## Solução de problemas

| Sintoma | O que verificar |
|---|---|
| Ninguém consegue logar após restaurar | `AUTH_SECRET` diferente do original (todos precisam logar de novo; é normal) ou coluna `sessaoVersao` ausente: rode `node scripts/migrar-banco.mjs`. |
| Login Microsoft dá erro `AADSTS50011` (redirect URI) | `ENTRA_REDIRECT_URI`/`ONEDRIVE_REDIRECT_URI` no `.env` precisam ser idênticas às cadastradas no aplicativo do Entra. |
| Ficha com "⚠ Fora de ordem no OneDrive" | Passe o mouse para ver o motivo; "reconecte em Configurações" quer dizer que o acesso venceu ou foi revogado: **Reconectar OneDrive**. |
| Volta para o login sem erro (em HTTP) | O cookie é `secure` em produção; use HTTPS ou, só em rede local, `COOKIE_SECURE=false`. |
| Erro de coluna/tabela do Prisma | Falta `node scripts/migrar-banco.mjs` e/ou `npx prisma generate`. |
| Migração dá "database is locked" | O `prisma migrate deploy` não roda com o app e o Litestream usando o banco; use `node scripts/migrar-banco.mjs`. |
| Build para com "Permission denied" em `prisma/…promover-novo…` | Sobra de uma promoção da alta disponibilidade (arquivos do root): `sudo rm -f /opt/quadrante/prisma/*.promover-novo*` e atualize de novo (as versões novas já limpam sozinhas). |
| Build para no lembrete de segurança do Next ("o build não gerou a pasta esperada") | Rode o build com `QUADRANTE_BUILD_SERVIDOR=1` (o botão e os scripts já fazem isso) ou atualize o Next. |
| Réplica não sobe: "UNPROTECTED PRIVATE KEY FILE" ou, no outro servidor, "penalty: failed authentication" | A chave em `/etc/quadrante-ha` precisa ser do usuário `quadrante` com modo 600; depois `sudo systemctl restart ssh` no outro servidor para zerar a penalidade do OpenSSH. Se aparecer "contents do not match public", rode `sudo quadrante-ha autorizar` no outro com a chave nova. |
| "Versões diferentes" não some na alta disponibilidade | Na reserva: `grep atualiz /var/log/quadrante/ha.log \| tail` e `systemctl status quadrante-ha-atualizar-reserva`. |
| Página antiga após deploy | Rode `npm run build` antes do `pm2 restart quadrante`. |
| Porta ocupada | `ss -ltnp \| grep 4008` e `pm2 list`. |
| Logs | `pm2 logs quadrante`; atualizações em `logs/atualizacao.log`; alta disponibilidade em `/var/log/quadrante/ha.log`. |

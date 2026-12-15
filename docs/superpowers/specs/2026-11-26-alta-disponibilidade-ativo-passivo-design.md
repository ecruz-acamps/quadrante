# Alta disponibilidade ativo-passivo (etapa 1: troca assistida, depois automática sem testemunha)

Data: 2026-11-26 · Situação: **etapa 1 implementada em 2026-12-14** (`scripts/ha/`, guia em
`docs/alta-disponibilidade.md`); falta instalar nos dois servidores. Ver "Como ficou na implementação" no fim.

## Por que

Hoje o Quadrante roda num servidor só. Se ele cair (defeito, queda de luz ou de internet no local), o sistema fica
fora do ar por horas: é preciso reinstalar noutra máquina e restaurar o **backup diário**, perdendo até 24 h de dados.
Durante um acampamento isso é inaceitável.

O dono tem um **segundo servidor em outro local**, com outra internet. O servidor 1 (ativo) já está ligado por **VPN
(cliente FortiClient, que continua como está)** ao firewall do local do servidor 2, com **tráfego transparente nos dois
sentidos**.

Sucesso = se o servidor ativo cair, em **~5 minutos** o outro assume com **no máximo ~1 segundo** de dados perdidos,
sem reinstalar nada, e ninguém precisa entrar de novo no sistema.

## Objetivos

1. **Réplica contínua do banco** do ativo para a reserva, com atraso de ~1 s.
2. **Promoção da reserva em um comando** (`promover`): ela assume o banco, o sistema e o endereço público.
3. **Aviso no celular** quando o ativo parar de responder, com a instrução do que fazer.
4. **Nunca dois ativos ao mesmo tempo** ("cérebro dividido"), nem depois de uma queda de energia no meio da noite.
5. **Volta planejada** (`voltar`) para o servidor original, quando o dono quiser.
6. Os dois servidores sempre **na mesma versão** do sistema.
7. **Software aberto** em tudo o que for instalado para a alta disponibilidade.

## Não objetivos (desta etapa)

- **Troca automática** sem uma pessoa decidir: fica para a etapa 2, que exige um terceiro voto (seção "Etapa 2").
- Mexer na VPN: o **FortiClient permanece** e é mantido pelo dono; aqui ele é só uma premissa.
- Ativo-ativo (os dois atendendo ao mesmo tempo): o SQLite não foi feito para isso.
- Trocar o SQLite por outro banco.

## Premissas (conferir antes de implementar)

| Premissa | Situação |
|---|---|
| VPN do servidor 1 ao firewall do servidor 2 | **existe** (FortiClient) |
| Tráfego transparente nos dois sentidos pela VPN | **confirmado pelo dono** |
| Cada servidor alcança o outro sempre pelo **mesmo IP** | conferir (IP fixo do servidor 1 na VPN) |
| A VPN **reconecta sozinha** depois de queda de internet e de reinício do servidor 1, sem pedir código (MFA) | conferir |
| SSH (porta 22) aberto entre os dois pela VPN | conferir |
| Mesmo túnel Cloudflare usado pelos dois (o token fica em `/etc/quadrante/cloudflared.env`) | a configurar |

Se a VPN não reconectar sozinha, a réplica para enquanto ela estiver caída. **Os dados não se perdem**: o Litestream
retoma de onde parou. Mas a reserva fica desatualizada nesse intervalo, e o vigia (seção 5) avisa também disso.

## Visão geral

```
      usuários ──► quadrante.movimentocampista.com.br (Cloudflare)
                                    │
                    túnel: ligado SÓ no servidor ativo
                 ┌──────────────────┴───────────────────┐
         [SERVIDOR 1] papel = ativo             [SERVIDOR 2] papel = reserva
         Quadrante (pm2) + cloudflared          Quadrante parado, cloudflared parado
         Litestream ── SFTP pela VPN ────────►  réplica do banco (~1 s)
         backup diário (cron)                   vigia: testa o 1 a cada 30 s
                                                `promover` → assume em ~2 min
```

## Desenho

### 1. Papel de cada servidor

Arquivo `/etc/quadrante/papel`, com `ativo` ou `reserva`. É a fonte da verdade de cada máquina, e tudo o mais o
consulta:

- **ativo:** Quadrante no pm2, `cloudflared` ligado, Litestream replicando, backup diário e alarme de silêncio no cron.
- **reserva:** Quadrante **parado**, `cloudflared` **parado**, Litestream recebendo a réplica, vigia ligado.

### 2. Réplica do banco (Litestream, Apache 2.0)

- No ativo, `litestream replicate` acompanha `prisma/quadrante.db` e envia cada mudança por **SFTP**, pela VPN, para
  `/var/lib/quadrante/replica` na reserva. Intervalo de envio de 1 s (`sync-interval: 1s`).
- Usuário de sistema dedicado com chave SSH só para isso, restrito ao SFTP nessa pasta (`ForceCommand internal-sftp`
  e `ChrootDirectory`).
- Na promoção, a reserva faz `litestream restore` **da pasta local**. Os dados já estão na máquina que assume e não
  dependem do servidor que caiu.
- **Mudança no sistema:** o SQLite precisa ficar em **modo WAL**, que o Litestream exige, com `busy_timeout`. Hoje
  o banco usa o modo padrão (journal). A mudança é feita ao conectar, em `src/lib/db.ts` (`PRAGMA journal_mode=WAL`
  e `PRAGMA busy_timeout=5000`). O snapshot do backup (`VACUUM INTO`) e a restauração já lidam com WAL.

### 3. Endereço público (túnel Cloudflare)

- Os dois servidores têm o `cloudflared` instalado com o **mesmo token de túnel**. Só o ativo o mantém ligado.
- Promover = ligar o `cloudflared` da reserva. Em segundos a Cloudflare passa a mandar os acessos para ela. **Não muda
  DNS.**
- O serviço `quadrante-cloudflared` deixa de iniciar sozinho no boot e passa a ser ligado pelo script de papel
  (seção 6).

### 4. Comandos de troca

Scripts em `scripts/ha/`, rodando como root, que registram tudo em `/var/log/quadrante/ha.log`:

- **`promover`** (na reserva):
  1. confirma que o outro servidor **não responde** como ativo: pede o papel dele pela VPN e testa o endereço
     público. Se o outro ainda estiver ativo, **recusa**, salvo com `--forcar` e confirmação digitada;
  2. `litestream restore` da réplica local para `prisma/quadrante.db`;
  3. `prisma migrate deploy` (não faz nada se as versões batem);
  4. papel = `ativo`, sobe o Quadrante (pm2), liga o `cloudflared` e o Litestream (agora replicando **para o outro
     servidor**) e liga o cron;
  5. avisa no celular: "Servidor 2 assumiu às HH:MM."
- **`rebaixar`** (no ativo, para manutenção ou volta planejada): para o túnel, o Quadrante, o Litestream e o cron;
  papel = `reserva`.
- **`voltar`** (volta planejada, com os dois no ar): `rebaixar` no ativo atual, espera a réplica alcançar (o
  Litestream confirma a última posição) e `promover` no outro. Fica fora do ar ~1 min.

### 5. Vigia (na reserva)

Um timer do systemd a cada **30 s**:

- testa o ativo pela VPN (`/api/saude`) e pelo endereço público;
- **3 minutos** seguidos sem resposta: **aviso no celular** (Pushbird/web push que já existem): "Servidor 1 fora do ar
  há 3 min. Para assumir: rode `sudo promover` no servidor 2." Repete a cada 15 min;
- réplica parada há mais de 5 min (a VPN caiu, por exemplo) com o ativo no ar: aviso "réplica atrasada";
- **não promove sozinho** (etapa 1).

**Mudança no sistema:** nova rota `/api/saude`, sem login, que responde `{"ok": true}` se o banco responde. Não expõe
dados.

### 6. Regra de boot ("ninguém volta sozinho como ativo")

O boot de um servidor nunca liga túnel nem sistema às cegas. Um serviço `quadrante-papel` roda no boot e:

- **papel gravado = reserva:** fica reserva;
- **papel gravado = ativo:** pergunta pela VPN qual é o papel do outro servidor:
  - o outro responde **reserva**: volta como ativo, como depois de uma queda de luz rápida;
  - o outro responde **ativo**: alguém promoveu o outro enquanto este estava fora. Fica **reserva** e passa a receber
    a réplica;
  - o outro **não responde**: não dá para saber se ele foi promovido. Fica **reserva** e avisa no celular: "Servidor 1
    voltou, mas não alcança o servidor 2. Confira e rode `promover` no servidor certo."

Com isso, uma máquina que volta sozinha no meio da noite **nunca** cria dois ativos.

### 7. Cron e atualização do sistema

- O backup diário e o alarme de silêncio ficam no cron dos dois servidores, mas cada linha só age se
  `/etc/quadrante/papel` = `ativo`.
- **Atualizar o sistema** (o botão em Configurações, no ativo): ao terminar, dispara a mesma atualização na reserva pela
  VPN (`git pull` e `build`). Na reserva o script **não roda migrações**, porque o banco dela é a réplica. O selo de
  versão em Configurações mostra a versão **dos dois** e avisa se estiverem diferentes.

### 8. Segredos e configurações

- `AUTH_SECRET`, `BACKUP_PASSPHRASE` e `DATABASE_URL`: **iguais nos dois** `.env`, copiados uma vez na instalação da
  reserva. Com o mesmo `AUTH_SECRET`, **as sessões continuam válidas** depois da troca.
- **Configurações gravadas pela tela no `.env`** (a aba Microsoft: `ENTRA_*`): passam a ficar **no banco**, que é
  replicado. O `.env` continua aceito como valor inicial. Assim a reserva assume já com o segredo do Entra certo.
- `TUNEL_HOSTNAME` e `COOKIE_SECURE`: escritos pelo script de papel conforme o papel.
- Arquivos (fichas, comprovantes): já ficam **no OneDrive**, fora dos servidores. Nada a replicar.

### 9. Instalação da reserva

O `install.sh` ganha um modo `QUADRANTE_PAPEL=reserva`:

- instala o mesmo que hoje, mais Litestream, os scripts de `scripts/ha/` e os serviços `quadrante-papel` e
  `quadrante-vigia`;
- não sobe o sistema nem o túnel e grava o papel `reserva`;
- recebe por parâmetros o IP do outro servidor, a chave SSH da réplica e o `.env` copiado do ativo.

No ativo, um comando `ha-configurar` liga a réplica para o IP da reserva e grava o papel `ativo`. A primeira cópia do
banco é um snapshot completo, que o Litestream faz sozinho.

## Software

| Peça | Para quê | Licença |
|---|---|---|
| Litestream | réplica contínua do SQLite | Apache 2.0 |
| OpenSSH (SFTP) | transporte da réplica | BSD |
| systemd (timers e serviços) | vigia e papel no boot | LGPL |
| pm2 | manter o Quadrante no ar | MIT (já usado) |
| cloudflared | túnel do endereço público | Apache 2.0 (já usado) |
| FortiClient | VPN entre os locais | da Fortinet, **mantido pelo dono, fora do escopo** |

## Roteiro de testes de falha (antes de considerar pronto)

Tudo feito primeiro num par de máquinas de teste e depois nos servidores reais, fora de época de acampamento:

1. **Réplica:** gravar uma ficha no ativo e conferir que ela aparece na réplica em ≤ 2 s (`litestream restore` numa
   pasta temporária).
2. **Desligar o ativo da tomada:** chegar o aviso em ~3 min; `promover` na reserva; o sistema abrir pelo endereço
   público com a ficha do passo 1, **sem novo login**.
3. **Religar o antigo ativo:** ele fica como reserva sozinho (o outro responde "ativo") e passa a receber a réplica.
4. **`voltar`:** o servidor original reassume, sem perda.
5. **Cortar a VPN com os dois no ar:** a reserva avisa "réplica atrasada" e **não** há dois ativos. Ao religar a VPN, a
   réplica alcança.
6. **`promover` com o ativo ainda no ar:** o comando recusa.
7. **Queda de luz nos dois e volta só do antigo ativo, sem alcançar o outro:** fica reserva e avisa.
8. **Atualizar o sistema:** os dois ficam na mesma versão e a reserva não roda migração.

## Riscos

- **VPN instável:** atrasa a réplica. Mitigação: o aviso de réplica atrasada e o Litestream retomando sozinho.
- **Promover com réplica atrasada:** perde o que não chegou. Mitigação: o `promover` mostra a idade da última mudança
  recebida e pede confirmação se passar de 1 minuto.
- **Esquecer o servidor antigo ligado como ativo durante uma falha de VPN:** coberto pela recusa do `promover` (6) e
  pela regra de boot. O caso residual é a VPN cair **e** alguém usar `--forcar`, que exige confirmação explícita.
- **Modo WAL:** muda como o SQLite grava. Precisa testar backup, restauração e atualização com WAL antes de ligar em
  produção.

## Etapa 2 (depois): troca automática

Exige **um terceiro voto** num terceiro lugar (um Raspberry Pi ou a menor VPS), porque com dois locais um não
distingue "o outro caiu" de "a ligação entre nós caiu". Os três rodam o **etcd** (Apache 2.0), que elege o ativo por
maioria. Quem perde a maioria se rebaixa sozinho; a reserva com maioria se promove sozinha. O resto desta etapa (réplica,
papel, comandos, regra de boot) é reaproveitado.

## Decisões (respondidas em 2026-12-14)

1. **IPs fixos** pela VPN: informados na instalação (`quadrante-ha configurar --outro-ip`).
2. A **VPN reconecta sozinha** depois de reinício, sem MFA: **sim** (dono).
3. **Tempo para o aviso:** 3 min, repetindo a cada 15 min.
4. **Quem recebe os avisos:** **só o dono**, num canal privado do Discord dele (o app do Discord notifica o celular).

## Como ficou na implementação (diferenças do desenho acima)

- **Um comando só:** `quadrante-ha` (`scripts/ha/quadrante-ha`, instalado em `/usr/local/sbin`) com `estado`,
  `promover`, `rebaixar`, `voltar`, `configurar`, `autorizar`, `tick` (timer de 30 s) e `boot`.
- **Um canal só entre os servidores:** o SFTP do usuário `qdreplica`, preso em `/var/lib/quadrante/replica`. Por ele
  passam a réplica do Litestream, o papel de cada um (arquivo `papel` na raiz, só leitura), o batimento a cada 30 s,
  as cópias do `.env` e do token do túnel e o pedido de rebaixar do `voltar`. Nenhum serviço novo fica exposto.
- **Configuração pela tela** (Configurações › Alta disponibilidade): a tela chama `quadrante-ha info`,
  `configurar-app` (dados pelo stdin) e `desativar` por `sudo`, numa regra fixa como a do túnel
  (`scripts/quadrante-sudoers`). Valida em TypeScript (`src/lib/haConfig.ts`) e de novo no bash. A reserva para 20 s
  depois de salvar, para a tela receber a resposta.
- **Papel** em `/etc/quadrante-ha/papel` (legível pelo cron do usuário do app), não em `/etc/quadrante`.
- **Configurações gravadas no `.env`** (Microsoft, Discord, senha do backup…): em vez de passarem para o banco, o
  ativo **copia o `.env` inteiro** para a reserva sempre que ele muda, e o `promover` o instala. Cobre todos os
  segredos de uma vez, sem mudar o sistema.
- **Aviso:** webhook do Discord próprio da alta disponibilidade (`--aviso-webhook`), em vez de Pushbird/web push,
  que o Quadrante não tem.
- **Boot:** o servidor que era ativo espera até 5 min pela VPN antes de desistir e ficar como reserva.
- **Restauração de backup no ativo:** o tick percebe que o arquivo do banco foi trocado e reinicia o Litestream.
- **Modo WAL:** pedido pelo app ao conectar (`src/lib/db.ts`); as cópias do banco antes de atualizar passaram a usar
  `VACUUM INTO` (`scripts/copia-banco.ts`), porque um `cp` perderia o que está no `-wal`.
- **Testado** com dois servidores simulados na mesma máquina (SSH, Litestream e SQLite reais): réplica em ≤ 2 s,
  recusa do `promover` com o ativo no ar, aviso de queda, promoção com a última gravação, volta do antigo ativo como
  reserva, `voltar`, troca do arquivo do banco e boot sem alcançar o outro. Falta o teste nos servidores reais
  (roteiro acima), fora de época de acampamento.

## Troca automática sem testemunha (pedido de 2026-12-15)

O dono pediu que, quando o servidor 1 perder o contato com o servidor 2, um assuma e o outro volte sozinho, sem um
terceiro equipamento. Sem testemunha, o **endereço público** (a Cloudflare) faz o papel do terceiro voto: um ativo
saudável responde por ele, e um ativo isolado não alcança nem a reserva nem a si mesmo pela internet.

- **Autocerca do ativo:** sem a reserva (envio do batimento falhando) **e** sem o próprio `/api/saude` pelo endereço
  público por **60 s**, ele se rebaixa (para o túnel e o sistema) e avisa.
- **Reserva assume** depois de **180 s** sem o ativo pela VPN **e** pelo endereço público, se ela mesma tem internet
  (testa três endereços conhecidos) e se o último batimento recebido tinha **≤ 120 s** quando o ativo sumiu (réplica
  fresca). Promove com `promover --automatico` e manda um aviso só.
- **Ativo com o servidor de pé e o sistema caído:** o canal SFTP ainda responde e o papel dele é `ativo`; a reserva
  grava `pedido-rebaixar` na pasta dele, espera até 90 s ele virar `reserva` e então assume.
- **Dois ativos** (ex.: um voltou com a VPN caída e depois ela voltou): cada ativo grava `promovido-em` ao assumir;
  quem tem o mais antigo se rebaixa.
- **Não troca (só avisa):** só a VPN caída (o público responde), reserva sem internet, réplica parada.
- Desligável (`TROCA_AUTOMATICA=0`, pela tela ou `--troca-automatica 0`); exige o endereço público.
- **Risco aceito:** a Cloudflare fora do ar ao mesmo tempo que a VPN faria o ativo se rebaixar sem necessidade; a
  reserva assume em seguida (ela também não alcança o público, mas tem internet), então o efeito é uma troca, não uma
  queda longa. O etcd com testemunha continua como melhoria possível.
- **Testado** com os dois servidores simulados e uma Cloudflare falsa: só VPN cortada (não troca), reserva sem
  internet (não troca), ativo isolado (rebaixa em 1 min, reserva assume com os dados, antigo volta como reserva e
  recebe a réplica), sistema do ativo quebrado com o servidor de pé (pedido de rebaixar e troca), dois ativos (fica o
  mais novo), réplica parada (não troca e avisa).

## Testemunha na OCI e componentes pela atualização (pedido de 2026-12-15)

- **Terceiro voto com etcd** (3.6.17, sha256 fixo), sem PostgreSQL ainda: os dois servidores e uma VM pequena (OCI São
  Paulo). O ativo é quem segura `/quadrante/ativo` com prazo (lease) de 30 s, renovado pelo serviço
  `quadrante-ha-guarda` a cada 5 s. O mesmo etcd serve depois ao Patroni, se o banco virar PostgreSQL.
- **Regras:** o ativo sem renovar por 12 s se rebaixa (o túnel primeiro); a reserva assume com a chave livre por 20 s,
  a réplica fresca (≤ 120 s) e o outro sem se dizer ativo (se ele se diz ativo, recebe `pedido-rebaixar`); o sistema
  travado com o servidor de pé faz o ativo soltar a chave depois de 2,5 min, se a reserva está lá; o boot do antigo
  ativo só volta como ativo se pegar a chave. `promover` passa a exigir a chave (`--forcar` continua existindo).
- **"Armada":** até a chave ser vista funcionando, cada servidor segue no modo sem testemunha, para a instalação não
  provocar trocas.
- **Certificados** próprios (autoridade criada no `preparar` e apagada em seguida); `skip-client-san-verification`
  porque a VPN pode fazer NAT. etcd com tempos para WAN (batimento 250 ms, eleição 2,5 s).
- **Todo `etcdctl` com `timeout`:** o teste mostrou que o `keep-alive --once` espera para sempre com um membro
  travado, e o ativo isolado não se rebaixaria a tempo.
- **Risco aceito:** se os três ficarem sem se ver (a VPN inteira caída), ninguém tem maioria e o ativo se rebaixa: o
  sistema para até a rede voltar. Por isso o guia pede caminhos independentes (Tailscale/WireGuard quando o FortiGate
  fica no local de um dos servidores).
- **Testado** na simulação com três etcd reais e TLS: desligar o ativo (a reserva assumiu com os dados, o antigo voltou
  como reserva e recebeu a réplica), ativo isolado (rebaixou em ~20 s, a reserva assumiu aos ~58 s), testemunha fora
  (nada mudou, aviso e aviso de volta), sistema travado com o servidor de pé (troca), réplica parada (não assumiu e
  avisou).
- **Componentes pela atualização:** `scripts/instalar-componentes.sh` (usado pelo `install.sh`) e o auxiliar de root
  `quadrante-sistema componentes` (sudo fixo, commit pelo stdin), chamado ao fim do `atualizar.sh` e pela reserva
  depois de se atualizar. Ele instala a partir de `/var/lib/quadrante-componentes` (cópia do repositório só do root,
  endereço em `/etc/quadrante/repositorio`, gravado pelo `install.sh`), só com commits publicados lá: a pasta do app é
  do usuário do app e não pode virar caminho para root. Troca arquivos por rename e só reinicia o que já rodava.

# Alta disponibilidade: guia de instalação e de uso

Dois servidores em locais diferentes, ligados pela VPN (FortiClient). Um é o **ativo**: o sistema, o túnel da
Cloudflare e a réplica ficam ligados nele. O outro é a **reserva**: fica tudo parado, e ela recebe a réplica do
banco a cada ~1 segundo.

Se o ativo cair, a **reserva assume sozinha** em cerca de 4 minutos (3 de espera e ~1 para subir), e chega um aviso
no seu celular. Quando o servidor que caiu voltar, ele **volta como reserva sozinho**. Os dados perdidos ficam em
~1 segundo, e ninguém precisa entrar de novo no sistema. A configuração é pela tela. Se preferir decidir você mesmo,
desligue a "Troca automática": aí a troca é por um comando na reserva.

O desenho completo está em `docs/superpowers/specs/2026-11-26-alta-disponibilidade-ativo-passivo-design.md`.

## O que você precisa antes

- Os **dois servidores com o Quadrante instalado** pelo instalador de sempre (no servidor 2 é uma instalação nova; o
  banco dele não importa, porque ele recebe o do servidor 1).
- O **IP de cada servidor na VPN**, fixo (cada um precisa alcançar o outro sempre pelo mesmo IP).
- Pela VPN, cada servidor alcança o outro na **porta 22 (SSH)** e na **porta 4008 (Quadrante)**.
- Um **canal privado no Discord** só seu, com as notificações do celular ligadas para ele, e um webhook desse canal
  (Configurações do canal › Integrações › Webhooks › Novo webhook › Copiar URL). É por ele que chegam os avisos.

## Instalação (uma vez), pela tela

Tudo é feito em **Configurações › Alta disponibilidade**, em cada um dos dois servidores.

### 1. Atualizar os dois servidores

Em cada um, rode o instalador de novo (comando abaixo), de preferência fora do horário de uso. **Desta vez use o
instalador, não o botão**: o botão roda o script de atualização que já está no servidor, e o antigo não consegue aplicar
migrações do banco com o sistema no ar (o banco em modo WAL fica sempre aberto pelo app). O instalador compila a versão
nova ao lado, com o sistema funcionando, e só troca no fim (alguns segundos de reinício); também instala o Litestream,
o etcd e as peças da alta disponibilidade, sem ligar nada. Se falhar, o sistema segue no ar com a versão anterior.
É a **última vez** que o instalador é necessário: daí em diante o botão "Atualizar o sistema" mantém essas peças em dia
sozinho (e já aplica as migrações com o sistema no ar). Se a versão já estiver compilada e no ar, o instalador não
recompila nem reinicia nada.

```bash
curl -fsSL https://raw.githubusercontent.com/ecruz-acamps/quadrante/main/install.sh | sudo bash
```

### 2. Abrir a tela nos dois

- **Servidor 1** (o que está no ar hoje): entre no sistema normalmente e abra Configurações › Alta disponibilidade.
- **Servidor 2** (instalação nova, sem usuários): abra `http://IP-DO-SERVIDOR-2:4008/restaurar` na rede local e use
  **"Começar do zero"** para criar um administrador provisório. Entre com ele e abra Configurações › Alta
  disponibilidade. Os usuários e os dados de verdade chegam com a réplica; esse administrador provisório some quando
  o servidor 2 for promovido.

### 3. Trocar as chaves

Cada tela mostra a **"Chave deste servidor"**, com um botão **Copiar**. Cole a chave do servidor 1 no campo **"Chave do
outro servidor"** da tela do servidor 2, e a do servidor 2 na tela do servidor 1.

### 4. Salvar: primeiro o ativo, por último a reserva

- **Servidor 1:** marque **"o ativo"** e preencha:
  - os nomes (ex.: Servidor 1 e Servidor 2);
  - o **IP do servidor 2 na VPN**;
  - o endereço público;
  - o **webhook do Discord** (o seu canal privado);
  - deixe marcada a **Troca automática** (ela precisa do endereço público).
  
  Depois clique em **Salvar e ligar**.
- **Servidor 2:** marque **"a reserva"** e preencha o mesmo, com o **IP do servidor 1 na VPN**. Clique em **Salvar e
  ligar**. Em cerca de 20 segundos o sistema no servidor 2 para: daqui para frente ele só recebe a réplica.

### 5. Conferir

Em 1 a 2 minutos, a tela do servidor 1 mostra o servidor 2 como `reserva`, com o último sinal de poucos segundos, e
"✓ Réplica em dia".

Na tela também há **"Alterar configuração"** (trocar o webhook, o IP…) e **"Desativar alta disponibilidade"** (o
servidor volta a ser único).

### Pelo terminal (alternativa)

```bash
sudo quadrante-ha configurar --papel ativo --outro-ip 10.0.0.2 --este-nome "Servidor 1" --outro-nome "Servidor 2" --endereco quadrante.movimentocampista.com.br --aviso-webhook "https://discord.com/api/webhooks/…"
```

No servidor 2, use `--papel reserva` e o IP do servidor 1. Depois, em cada um, rode a linha `sudo quadrante-ha
autorizar "ssh-ed25519 …"` que o **outro** mostrou.

## No dia a dia

- **Nada muda para quem usa o sistema.**
- **Atualizar o sistema** continua pelo botão em Configurações (no ativo). Ele também instala as peças da alta
  disponibilidade da versão nova. A reserva se atualiza sozinha para a mesma versão em alguns minutos, com as peças.
- **Backup diário e alarme de silêncio** rodam só no ativo.
- **Restaurar um backup** pela tela funciona como antes. A réplica recomeça sozinha.

## Testemunha (terceiro voto, recomendado)

Com uma máquina pequena num terceiro lugar (por exemplo uma VM gratuita da OCI), quem decide qual servidor é o ativo
passa a ser a maioria de três votos, e não mais o endereço público. A troca fica mais rápida (~1 min) e segura mesmo
com a VPN entre os dois servidores caída. O passo a passo está em `docs/testemunha-oci.md`. Sem a testemunha, vale a
regra abaixo.

## Quando o servidor ativo cair (troca automática)

Cada servidor olha o outro a cada 30 segundos por dois caminhos: pela **VPN** e pelo **endereço público** (a
Cloudflare). A regra é:

| Situação | O que acontece |
|---|---|
| O ativo não alcança a reserva **nem** o próprio endereço público por **1 minuto** | o ativo se **rebaixa sozinho** (ficou isolado; desliga o túnel) |
| A reserva não vê o ativo **nem** pela VPN **nem** pelo endereço público por **3 minutos** | a reserva **assume sozinha** e avisa: "🔁 Troca automática…" |
| O servidor do ativo responde pela VPN, mas o sistema dele caiu | a reserva pede que ele se rebaixe, espera ele confirmar e assume |
| Os dois se acham ativos (ex.: um voltou de uma queda) | fica o que foi promovido por último; o outro vira reserva e avisa |
| Quem caiu volta | vê que o outro é o ativo e **fica como reserva**, recebendo a réplica |

Como o ativo isolado se rebaixa em 1 minuto e a reserva só assume depois de 3, nunca ficam dois no ar ao mesmo tempo.

Ela **não** troca sozinha (e só avisa) quando:

- **só a VPN caiu**: o sistema segue no ar pelo endereço público; chega o aviso de réplica parada;
- **a reserva está sem internet**: assumir não adiantaria, porque ninguém chegaria até ela;
- **a réplica já estava parada** quando o ativo sumiu (mais de 2 minutos): assumir perderia esses dados. Nesse caso o
  aviso diz isso, e você decide com `sudo quadrante-ha promover`.

### Troca pelo comando (com a troca automática desligada, ou nos casos acima)

1. Chega no Discord: "🚨 Servidor 1 está FORA DO AR há 3 min …". O aviso repete a cada 15 minutos.
2. Entre no **servidor 2** e rode:

   ```bash
   sudo quadrante-ha promover
   ```

   Ele confere se o servidor 1 está mesmo fora. Se o servidor 1 ainda estiver no ar como ativo, o comando **recusa**,
   para nunca haver dois ativos. Se o último sinal do servidor 1 for de mais de 1 minuto atrás, ele mostra a idade e
   pede que você digite `SIM`.
3. Em ~2 minutos o sistema volta pelo mesmo endereço, com as mesmas senhas e sessões.
4. Quando o servidor 1 voltar, ele vê que o servidor 2 é o ativo, **fica como reserva sozinho** e passa a receber a
   réplica. Chega um aviso dizendo isso.

> Se o servidor 1 voltar e **não** alcançar o servidor 2 (VPN caída), ele também fica como reserva e avisa. Assim uma
> máquina que liga sozinha no meio da noite nunca cria dois ativos.

## Alternar servidor (manutenção, ou voltar para o servidor 1)

Com os dois no ar, na tela do **ativo**: Configurações › Alta disponibilidade › **Alternar para …**. O botão só fica
disponível com o outro como reserva e a réplica em dia.

1. O ativo confere a reserva e o Litestream e pede a ela que assuma. Se algo não estiver em dia, recusa e nada muda.
2. Em até 30 s, a reserva confere a réplica e pede ao ativo que se rebaixe. O ativo para o sistema, manda a última
   parte da réplica e vira reserva; a reserva restaura o banco e assume.
3. O sistema fica fora do ar por cerca de 1 minuto e volta no mesmo endereço. Chega um aviso no celular.
4. **Se a reserva não conseguir assumir** depois que o ativo se rebaixou, ela pede, e o antigo ativo volta sozinho
   com o próprio banco (nada foi gravado em outro lugar nesse meio-tempo). Também chega um aviso.

Agora o servidor que saiu é a reserva: pode desligá-lo para a manutenção (o ativo avisa que a réplica parou e segue no
ar). Ao religar, ele volta como reserva. Para voltar ao servidor original, use o mesmo botão na tela do novo ativo.

Pelo terminal, o equivalente é `sudo quadrante-ha alternar` no ativo, ou `sudo quadrante-ha voltar` na reserva.

## Comandos

| Comando | Onde | O que faz |
|---|---|---|
| `sudo quadrante-ha estado` | qualquer um | papel dos dois, idade da réplica, serviços |
| `sudo quadrante-ha promover` | reserva | esta máquina assume (recusa se o outro ainda for o ativo) |
| `sudo quadrante-ha promover --forcar` | reserva | assume mesmo sem confirmar o outro (pede `FORCAR`; só com certeza de que o outro está desligado) |
| `sudo quadrante-ha configurar … --troca-automatica 0` | qualquer um | desliga a troca automática (também pela tela) |
| `sudo quadrante-ha alternar` | ativo | troca planejada pedida pelo ativo (o botão "Alternar servidor") |
| `sudo quadrante-ha voltar` | reserva | troca planejada: o outro se rebaixa e esta assume |
| `sudo quadrante-ha rebaixar` | ativo | esta máquina deixa de ser o ativo |
| `sudo quadrante-ha testemunha estado` | qualquer um | votos do etcd no ar e quem segura a chave do ativo |
| `sudo quadrante-ha testemunha preparar …` / `entrar` | ativo / reserva | liga a testemunha (veja `docs/testemunha-oci.md`) |

O registro de tudo fica em `/var/log/quadrante/ha.log`.

## Avisos que podem chegar

| Aviso | O que fazer |
|---|---|
| 🔁 Troca automática: … ASSUMIU | nada; quando o servidor que caiu voltar, ele vira reserva sozinho |
| ⚠ … se rebaixou sozinho (ficou isolado) | nada; confira a internet/VPN daquele servidor |
| 🚨 Servidor X está FORA DO AR | com a troca automática ligada, o aviso diz por que ela não assumiu; se quiser, `sudo quadrante-ha promover` no outro |
| ⚠ Réplica atrasada / não alcança pela VPN | o sistema segue no ar; confira a VPN (FortiClient) |
| ⚠ Servidor X voltou, mas não alcança o outro | confira qual deve ser o ativo e rode `promover` nele |
| ⚠ Não consegui atualizar a reserva | veja o `ha.log` na reserva |

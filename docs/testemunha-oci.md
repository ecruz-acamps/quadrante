# Testemunha da alta disponibilidade numa VM da OCI

A testemunha é o **terceiro voto** da alta disponibilidade. Com ela, os dois servidores e a testemunha rodam o
**etcd**, e quem é o servidor ativo passa a ser decidido por maioria (2 de 3). Assim a troca automática fica segura
mesmo quando a VPN entre os dois servidores cai: só quem alcança a maioria pode ser o ativo.

A testemunha **não guarda dados do sistema**: nada de fichas, nomes ou CPFs. O etcd dela guarda apenas qual servidor
é o ativo no momento.

Para o funcionamento da alta disponibilidade em geral, veja `docs/alta-disponibilidade.md`.

## Como fica com a testemunha

| Situação | O que acontece |
|---|---|
| O servidor ativo desliga (luz, defeito) | Em ~30 s a chave dele vence; 20 s depois a reserva assume. Total: ~1 min. |
| O ativo fica isolado (sem a testemunha e sem o outro) | Ele se rebaixa sozinho em ~15 a 20 s; a reserva assume em ~1 min. |
| O sistema trava no ativo, com o servidor de pé | O tick tenta religar; depois de 2,5 min o ativo solta a chave e a reserva assume. |
| Só a VPN entre os dois servidores cai | Nada muda: o ativo ainda alcança a testemunha e segue com a maioria. |
| A testemunha cai | Nada muda (2 de 3 votos). Depois de 5 min chega um aviso. |
| A réplica estava parada quando o ativo caiu | A reserva **não** assume e avisa, para não perder dados (você decide com `promover`). |
| Quem caiu volta | Fica como reserva e passa a receber a réplica. |

## Antes de começar: a rede

A testemunha só ajuda se o caminho até ela for **independente** do caminho entre os dois servidores. Responda antes:

> **Onde fica o FortiGate?**
>
> - **Num lugar à parte** (nem no local do servidor 1, nem no do servidor 2): pode usar a VPN de sempre para os três.
> - **No mesmo local de um dos servidores**: se aquele local cair, o outro servidor perde a VPN junto e não alcança a
>   testemunha. Ninguém fica com a maioria e o sistema para. Nesse caso use uma rede própria para os três, como o
>   **Tailscale** ou o **WireGuard**. Ela serve só para a alta disponibilidade, e o FortiClient continua para o resto.

O mesmo vale para a internet: se a VPN inteira cair (os três sem se ver), o ativo se rebaixa para não arriscar dois
ativos, e o sistema fica fora até a rede voltar. É o preço de nunca ter dois ativos. Por isso, quanto mais
independentes os caminhos, melhor.

## 1. A conta na OCI

1. Crie a conta em cloud.oracle.com e escolha **São Paulo** (`sa-saopaulo-1`) como região principal (home region). As
   máquinas gratuitas só existem na região principal, e ela não pode ser trocada depois.
2. **Converta para Pay As You Go**, em Billing & Cost Management › Upgrade and Manage Payment. A Oracle pode
   **recuperar (apagar) máquinas Always Free ociosas**, e uma testemunha fica ociosa quase o tempo todo. Com Pay As You
   Go as máquinas do plano gratuito continuam sem custo e deixam de ser recuperadas.
3. Crie um **alerta de orçamento** de 1 dólar (Billing › Budgets). Assim você fica sabendo se algo passar a ser cobrado.

## 2. A rede e a máquina

1. **Rede:** em Networking › Virtual Cloud Networks › Start VCN Wizard, escolha **Create VCN with Internet
   Connectivity** e aceite os valores padrão.
2. **Máquina:** em Compute › Instances › Create instance:
   - nome `quadrante-testemunha`;
   - imagem **Canonical Ubuntu 24.04**;
   - shape **VM.Standard.A1.Flex** com 1 OCPU e 2 a 6 GB, ou **VM.Standard.E2.1.Micro** se a A1 estiver sem
     capacidade. As duas são do plano gratuito, e o instalador aceita as duas;
   - a sub-rede pública da VCN acima;
   - a **sua chave SSH pública**, para entrar na máquina.
3. **Security List** da sub-rede (Networking › a VCN › Security Lists):
   - **SSH (22):** de preferência só do seu IP;
   - **etcd (TCP 2379 e 2380):** **só** dos IPs dos dois servidores na rede escolhida. **Nunca** de `0.0.0.0/0`.

   O instalador também libera essas portas no firewall da própria máquina, só para os dois servidores. As imagens
   Ubuntu da OCI vêm com o `iptables` bloqueando tudo menos o SSH.

## 3. Ligar a máquina à rede dos servidores

Escolha uma opção, conforme a seção "Antes de começar":

- **VPN site-a-site da OCI com o FortiGate** (Networking › Customer Connectivity › Site-to-Site VPN). Crie a CPE com o
  IP público do FortiGate (fabricante Fortinet), um DRG ligado à VCN e a rota da rede da VPN para o DRG. A OCI gera a
  configuração do lado do FortiGate. É a mais estável e não precisa de cliente na máquina.
- **FortiClient ou `openfortivpn` na máquina**, como nos servidores. Precisa reconectar sozinho depois de uma queda.
- **Tailscale** (ou WireGuard) **nos três**, se o FortiGate fica no local de um dos servidores. Cada par se liga
  direto, e a queda de um local não derruba a ligação entre os outros dois.

No fim, anote três IPs, que precisam ser **fixos**:
- o do servidor 1;
- o do servidor 2;
- o da testemunha.

Teste antes de seguir. De cada servidor, `ping IP-DA-TESTEMUNHA` precisa responder, e vice-versa.

## 4. Instalar

**No servidor ativo** (com a alta disponibilidade já configurada e o `install.sh` já rodado uma vez depois desta
versão):

```bash
sudo quadrante-ha testemunha preparar --ip-este IP-DO-SERVIDOR-1 --ip-outro IP-DO-SERVIDOR-2 --ip-testemunha IP-DA-TESTEMUNHA
```

Ele cria os certificados dos três, liga o etcd deste servidor, manda a parte do outro servidor pelo canal da réplica e
mostra um **pacote** para a testemunha. O pacote tem a chave da testemunha: não mande por e-mail nem cole em chat.

**No servidor reserva:**

```bash
sudo quadrante-ha testemunha entrar
```

**Na máquina da OCI** (por SSH):

```bash
curl -fsSL https://raw.githubusercontent.com/ecruz-acamps/quadrante/main/scripts/ha/testemunha/instalar-testemunha.sh -o instalar-testemunha.sh
```

```bash
sudo bash instalar-testemunha.sh
```

Cole o pacote quando ele pedir, da linha `-----INICIO…` até a linha `-----FIM…`. Ele instala o etcd (versão fixa,
conferida por sha256), libera o firewall só para os dois servidores e liga o serviço.

**Confira** em qualquer servidor (em ~1 min):

```bash
sudo quadrante-ha testemunha estado
```

O resultado esperado é 3 votos com ✓, "Chave do ativo: Servidor 1" e "Troca automática: decidida pela testemunha".
A tela de Configurações › Alta disponibilidade passa a mostrar "Troca automática pela testemunha: 3 de 3 votos no
ar".

Até a chave ser vista funcionando, cada servidor continua no modo anterior (sem testemunha). Assim ninguém troca por
engano enquanto os três sobem.

## Manutenção

- **A máquina da OCI sumiu ou vai mudar de IP:** o sistema segue no ar (2 de 3 votos) e chega um aviso. Crie a máquina
  nova e rode de novo o `preparar` no ativo, o `entrar` na reserva e o instalador na máquina nova.
- **Ver o pacote de novo** (ele fica guardado no servidor onde rodou o `preparar`): `sudo quadrante-ha testemunha
  pacote`.
- **Atualizar o etcd da testemunha:** rode o instalador de novo com o **mesmo** pacote. Os dados são mantidos.
- **Voltar ao modo sem testemunha:** `sudo quadrante-ha testemunha desligar` nos dois servidores e, na máquina da OCI,
  `sudo bash instalar-testemunha.sh --remover`.
- O Ubuntu da OCI já vem com as atualizações de segurança automáticas (`unattended-upgrades`) e com o relógio
  sincronizado. Deixe assim.

## Atualizações dos servidores

Depois de rodar o `install.sh` **uma vez** com esta versão, o botão **"Atualizar o sistema"** (Configurações) também
instala sozinho os componentes do servidor: `quadrante-ha`, Litestream, etcd, os serviços e a regra do sudo. A
reserva faz o mesmo quando se atualiza para a versão do ativo. Por segurança, esses componentes vêm de uma cópia do
repositório que só o root usa, e só de versões publicadas no GitHub.

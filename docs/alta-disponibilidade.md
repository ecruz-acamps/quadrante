# Alta disponibilidade: guia de instalação e de uso

Dois servidores em locais diferentes, ligados pela VPN (FortiClient). Um é o **ativo**: o sistema, o túnel da
Cloudflare e a réplica ficam ligados nele. O outro é a **reserva**: fica tudo parado, e ela recebe a réplica do
banco a cada ~1 segundo.

Se o ativo cair, chega um aviso no seu celular. Você entra na reserva e roda **um** comando, e ela assume em cerca
de 2 minutos. Os dados perdidos ficam em ~1 segundo, e ninguém precisa entrar de novo no sistema.

O desenho completo está em `docs/superpowers/specs/2026-11-26-alta-disponibilidade-ativo-passivo-design.md`.

## O que você precisa antes

- Os **dois servidores com o Quadrante instalado** pelo instalador de sempre (no servidor 2 é uma instalação nova; o
  banco dele não importa, porque ele recebe o do servidor 1).
- O **IP de cada servidor na VPN**, fixo (cada um precisa alcançar o outro sempre pelo mesmo IP).
- Pela VPN, cada servidor alcança o outro na **porta 22 (SSH)** e na **porta 4008 (Quadrante)**.
- Um **canal privado no Discord** só seu, com as notificações do celular ligadas para ele, e um webhook desse canal
  (Configurações do canal › Integrações › Webhooks › Novo webhook › Copiar URL). É por ele que chegam os avisos.

## Instalação (uma vez)

Nos comandos abaixo, `10.0.0.1` é o IP do servidor 1 na VPN e `10.0.0.2` o do servidor 2. Troque pelos de vocês.

### 1. Atualizar os dois servidores

Em cada um, rode o instalador de novo. Ele instala o Litestream e os comandos da alta disponibilidade, mas não liga
nada:

```bash
curl -fsSL https://raw.githubusercontent.com/ecruz-acamps/quadrante/main/install.sh | sudo bash
```

### 2. Servidor 1 (o que está no ar hoje) como ativo

```bash
sudo quadrante-ha configurar --papel ativo --outro-ip 10.0.0.2 --este-nome "Servidor 1" --outro-nome "Servidor 2" --endereco quadrante.movimentocampista.com.br --aviso-webhook "https://discord.com/api/webhooks/…"
```

No fim, ele mostra uma linha `sudo quadrante-ha autorizar "ssh-ed25519 …"`. Copie a linha inteira.

### 3. Servidor 2 como reserva

```bash
sudo quadrante-ha configurar --papel reserva --outro-ip 10.0.0.1 --este-nome "Servidor 2" --outro-nome "Servidor 1" --endereco quadrante.movimentocampista.com.br --aviso-webhook "https://discord.com/api/webhooks/…"
```

Depois, ainda no servidor 2, cole a linha que o servidor 1 mostrou (`sudo quadrante-ha autorizar "…"`). Por fim,
copie a linha `autorizar` que o servidor 2 mostrou e rode-a no **servidor 1**.

### 4. Conferir (1 a 2 minutos depois)

Em qualquer um dos dois:

```bash
sudo quadrante-ha estado
```

O servidor 2 deve mostrar o papel do outro como `ativo` e a "última mudança recebida" em poucos segundos. Em
Configurações › Alta disponibilidade (no sistema) aparece "✓ Réplica em dia".

## No dia a dia

- **Nada muda para quem usa o sistema.**
- **Atualizar o sistema** continua pelo botão em Configurações (no ativo). A reserva se atualiza sozinha para a mesma
  versão em alguns minutos.
- **Backup diário e alarme de silêncio** rodam só no ativo.
- **Restaurar um backup** pela tela funciona como antes. A réplica recomeça sozinha.

## Quando o servidor ativo cair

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

## Voltar para o servidor 1 (planejado)

Com os dois no ar, entre no **servidor 1** e rode:

```bash
sudo quadrante-ha voltar
```

Ele pede ao servidor 2 que se rebaixe, espera a última parte da réplica chegar e assume. O sistema fica fora do ar
por cerca de 1 minuto. Faça fora de horário de uso.

## Manutenção num servidor

Para tirar o ativo do ar de propósito, primeiro passe o papel para o outro com `voltar` (rodado no outro). Para
desligar a reserva, basta desligá-la: o ativo avisa que a réplica parou e segue no ar.

## Comandos

| Comando | Onde | O que faz |
|---|---|---|
| `sudo quadrante-ha estado` | qualquer um | papel dos dois, idade da réplica, serviços |
| `sudo quadrante-ha promover` | reserva | esta máquina assume (recusa se o outro ainda for o ativo) |
| `sudo quadrante-ha promover --forcar` | reserva | assume mesmo sem confirmar o outro (pede `FORCAR`; só com certeza de que o outro está desligado) |
| `sudo quadrante-ha voltar` | reserva | troca planejada: o outro se rebaixa e esta assume |
| `sudo quadrante-ha rebaixar` | ativo | esta máquina deixa de ser o ativo |

O registro de tudo fica em `/var/log/quadrante/ha.log`.

## Avisos que podem chegar

| Aviso | O que fazer |
|---|---|
| 🚨 Servidor X está FORA DO AR | `sudo quadrante-ha promover` no outro |
| ⚠ Réplica atrasada / não alcança pela VPN | o sistema segue no ar; confira a VPN (FortiClient) |
| ⚠ Servidor X voltou, mas não alcança o outro | confira qual deve ser o ativo e rode `promover` nele |
| ⚠ Não consegui atualizar a reserva | veja o `ha.log` na reserva |

<div align="center">

<img src="img/logo.svg" alt="VelozLog Transportes & Logística" height="64">

# VelozLog — Plataforma de Logística B2B

**Site institucional, cotação de frete, rastreio público e Portal B2B completo para uma transportadora rodoviária.**
Do pedido à entrega, com a operação lançando cada etapa e o cliente acompanhando tudo em tempo real.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Sem frameworks](https://img.shields.io/badge/sem%20build-zero%20depend%C3%AAncias-0e2a5c)

</div>

---

## ✨ O que é

A **VelozLog** é uma plataforma web para transportadoras B2B. Ela junta, num só lugar, o que normalmente fica espalhado entre planilhas, WhatsApp e sistemas diferentes:

- 🌐 **Site institucional** com cotação instantânea e rastreio público;
- 🧮 **Cotação de frete** (Express, Fracionada e Dedicado) com proposta comercial em PDF;
- 📦 **Portal do cliente** para acompanhar cargas, pedir coletas, abrir ocorrências e baixar faturas e canhotos;
- 🗼 **Torre de Controle** (equipe) lançando cada etapa da operação — NF-e, veículo, despacho, entrega;
- 🛠️ **Administração** com usuários, clientes, frota, motoristas, faturamento, relatórios e auditoria;
- 🔌 **API REST para o ERP do cliente**, que cria pedidos e sincroniza status automaticamente, com webhook assinado.

Tudo em **HTML, CSS e JavaScript puros** (sem build, sem framework) e **Supabase** (PostgreSQL + autenticação) com as regras de negócio e de segurança **dentro do banco**.

---

## 📸 Telas

<table>
  <tr>
    <td width="50%"><img src="docs/imagens/rastreio-pedido.png" alt="Rastreio de um pedido com linha do tempo e informações do transporte"></td>
    <td width="50%"><img src="docs/imagens/rastreio-ocorrencia.png" alt="Rastreio com ocorrência registrada e andamento lançado pela equipe"></td>
  </tr>
  <tr>
    <td align="center"><b>Rastreio do pedido</b><br><sub>Etapas, previsão pelo prazo da modalidade e histórico real</sub></td>
    <td align="center"><b>Ocorrência no rastreio</b><br><sub>O que a equipe lançou (veículo, NF-e…) e o problema registrado</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/imagens/cotacao-parametros.png" alt="Edição dos parâmetros da carga na cotação de frete"></td>
    <td width="50%"><img src="docs/imagens/portal-manifestos.png" alt="Portal B2B: Manifestos e Ocorrências registradas"></td>
  </tr>
  <tr>
    <td align="center"><b>Cotação de frete</b><br><sub>Cubagem por volume e recálculo instantâneo das tarifas</sub></td>
    <td align="center"><b>Portal B2B — Manifestos</b><br><sub>Busca por código, filtros, indicadores e ocorrências</sub></td>
  </tr>
</table>

---

## 🚚 Como a operação funciona

### Dois tipos de carga, cada um com o seu código

| Código | O que é | Caminho |
|---|---|---|
| **`VLZ-894021-SP`** | **Pedido de entrega** (novo) | Planta do cliente → CD → destinatário |
| **`COL-2026-8842`** | **Devolução** de um pedido já entregue | Destinatário → CD |

### Andamento lançado pela Torre de Controle

A equipe lança **só a próxima etapa válida** — o banco recusa qualquer etapa fora de ordem.

```
Pedido (VLZ)
Pedido registrado → NF-e emitida → Veículo selecionado → Em rota para coleta → Coletado →
Recebido no CD → Aguardando despacho → Despachado → Em trânsito → Chegada à base →
Saiu para entrega → Entregue (com comprovante)

Devolução (COL)
Devolução solicitada → NF de devolução emitida → Veículo selecionado → Em rota para coleta →
Mercadoria coletada → Em trânsito para o CD → Recebida no CD
```

Cada lançamento muda a situação da carga **na hora** em todo o sistema: rastreio público, portal do cliente, indicadores e telemetria.

### Regras de negócio que o sistema garante

- ⏱️ **Previsão de entrega** calculada pelas **mesmas regras da cotação** (modalidade + distância), a partir do despacho — e marcada como *em atraso* se passar.
- ⚠️ **Ocorrências por fase:** cada tipo só vale quando faz sentido (ex.: *Destinatário ausente* só depois de *Saiu para entrega*; reclamações pós-entrega até 7 dias).
- 🔁 **Devolução só de pedido entregue** da própria empresa, com o endereço vindo do banco (não da tela).
- 🧾 **Faturamento por quinzena:** uma fatura por cliente com as entregas do período; uma entrega nunca entra em duas faturas.
- 🧑‍✈️ **Tratar ocorrência é da equipe**; o cliente acompanha e só cancela a que abriu por engano.

---

## 👥 Perfis de acesso

| Perfil | Pode |
|---|---|
| **Cliente B2B** | Ver só a sua empresa: cargas, rastreio, coletas, faturas e canhotos · simular frete, gerar pedido, solicitar coleta e devolução, registrar ocorrência |
| **Atendente** e **Equipe de operação** | Ver as cargas de todos os clientes · lançar o andamento · tratar ocorrências |
| **Administrador** | Tudo da equipe + **Administração**: usuários e permissões, clientes, frota, motoristas, faturamento, relatórios e auditoria |

---

## 🧩 Funcionalidades

<details>
<summary><b>🌐 Site público</b></summary>

- Página inicial com **rastreio rápido** (código VLZ, número do CT-e ou protocolo COL) e cotação
- **Cotação de frete** com cubagem por volume, três modalidades, desconto PIX e **proposta comercial em PDF** (A4) ou WhatsApp/e-mail
- **Rastreio público** protegido: sem valores, contatos, nome do destinatário ou documento de quem recebeu; comprovante com nome abreviado e local aproximado
- Tabela de preços referencial, página institucional e contato via WhatsApp
</details>

<details>
<summary><b>📦 Portal B2B</b></summary>

- **Visão Geral:** indicadores, monitoramento em tempo real, mapa da frota e notificações
- **Manifestos & CT-es:** busca, filtros, comprovantes (POD), registro e tratamento de ocorrências, **Lançar ocorrência** (equipe)
- **Telemetria:** veículos rastreados, carga ligada a cada caminhão e últimas leituras (atualiza a cada 60 s)
- **Solicitar Coleta:** coleta para envio (gera o pedido VLZ) ou devolução (COL) · **importação do XML da NF-e** preenche chave, destinatário, volumes e peso
- **Simulação de Frete B2B:** gera o pedido direto no portal
- **Faturas & Canhotos:** faturas, boletos, conciliação EDI e repositório de canhotos
- Conta: **alterar minha senha** e saída automática após 30 min sem uso
</details>

<details>
<summary><b>🛠️ Administração</b></summary>

- **Usuários:** criação com senha inicial, papel explicado na hora de escolher, ativar/desativar, nova senha
- **Clientes B2B:** CNPJ validado, contato, **SLA contratado** e **tabela de frete** (aparecem na Visão Geral do cliente)
- **Frota e Motoristas:** placas, capacidades, rastreador, CNH com alerta de vencimento
- **Faturamento:** gerar faturas do período, dar baixa, reabrir ou cancelar
- **8 relatórios** em **PDF (A4, mesmo padrão da proposta comercial)** e **Excel (.xlsx)**:
  remessas do período · cumprimento de prazo (SLA) · ocorrências · devoluções · faturamento · frota e motoristas · usuários e acessos · auditoria de alterações
</details>

---

## 🔌 API de integração (ERP)

Clientes com ERP próprio (SAP, TOTVS, Bling, Omie…) integram direto com a VelozLog: **o pedido nasce no ERP e o status vai e volta sozinho**, sem ninguém digitar nada no portal.

```
                  POST /v1/pedidos  ·  POST /v1/pedidos/{codigo}/status
  ┌────────────┐  ──────────────────────────────────────────────────▶  ┌──────────────┐
  │    ERP     │   aguardando_nf · nf_emitida (+ NF-e) · cancelado      │   VelozLog   │
  │ do cliente │                                                       │  (Supabase)  │
  └────────────┘  ◀──────────────────────────────────────────────────  └──────────────┘
                  webhook assinado a cada etapa  ·  GET /v1/pedidos?desde=…
                  veículo · coletado · CD · despachado · em trânsito · entregue
```

**Base:** `https://<projeto>.supabase.co/functions/v1/api/v1` · **Autenticação:** cabeçalho `x-api-key: vlz_live_…`

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/conta` | Testa a chave (cliente, limite, webhook) |
| `GET` | `/status` | Dicionário de status e quem envia cada um |
| `POST` | `/pedidos` | Cria pedido VLZ. **Idempotente** por `pedido_erp` (reenvio não duplica) |
| `GET` | `/pedidos?desde=&situacao=&pagina=&limite=` | Lista o que mudou: sincronização por consulta |
| `GET` | `/pedidos/{codigo ou pedido_erp}` | Pedido com histórico completo |
| `POST` | `/pedidos/{codigo ou pedido_erp}/status` | Status do ERP: `aguardando_nf`, `nf_emitida`, `cancelado` |

**Regras da sincronização**
- O ERP envia **só os status que são dele**. As etapas do transporte são da VelozLog e chegam ao ERP pelo **webhook** ou pela consulta.
- Aceita os nomes usados pelos ERPs: `faturado` → `nf_emitida`, `"Em Separação"` → `aguardando_nf`, `cancelada` → `cancelado`.
- Reenvio do mesmo status, ou de um status que o pedido já passou, responde `200` com `"alterado": false`, sem erro e sem duplicar.
- O cancelamento só é aceito **antes da coleta**. Depois disso, responde `409` e o caso vira devolução com a Torre de Controle.
- Webhook com **HMAC-SHA256** (`X-VelozLog-Assinatura`). Limite de **120 requisições/min** por chave. Erros em JSON padronizado com `X-Request-Id`.
- A chave pertence a **um cliente**: só enxerga e altera os pedidos dele. No banco fica apenas o hash.

```bash
curl -X POST "https://<projeto>.supabase.co/functions/v1/api/v1/pedidos" \
  -H "x-api-key: vlz_live_..." -H "Content-Type: application/json" \
  -d '{ "pedido_erp": "PV-104233",
        "origem":  { "cidade": "Campinas", "uf": "SP" },
        "destino": { "destinatario": "Distribuidora Sulmetais Ltda", "cidade": "Curitiba", "uf": "PR" },
        "volumes": 12, "peso_kg": 480.5,
        "nota_fiscal": { "numero": "049305" } }'
```

📮 **Documentação completa no Postman:** importe [`docs/api/VelozLog-API.postman_collection.json`](docs/api/VelozLog-API.postman_collection.json) (*Import → File*), preencha a variável `api_key` e rode **Conta → Testar conexão**. Cada requisição traz descrição, regras e exemplos de resposta (sucesso e erro), e a pasta *Webhook* mostra como conferir a assinatura.

**Chaves e webhook:** o administrador gera em **Administração → Clientes → API**. A chave aparece uma vez só. Na mesma tela é possível revogar, configurar o webhook e enviar um teste.

---

## 🔒 Segurança

A tela esconde o que cada perfil não pode ver — mas **quem garante é o banco**:

- **RLS (Row Level Security)** em todas as tabelas: cada cliente só enxerga os dados da própria empresa
- Gravações sensíveis só por **funções do banco** que conferem perfil, empresa e ordem das etapas
- Ninguém altera o próprio papel pela API; cadastros não são apagados (são desativados)
- **Auditoria** de quem criou ou alterou usuários, clientes, frota, motoristas e faturas
- Validação de formato no banco contra injeção de HTML; todo texto exibido passa por *escape*
- **Limite de envios por hora** por empresa (pedidos, coletas e ocorrências)
- Login que **falha fechado**, sessão encerrada no servidor ao sair, bibliotecas externas com **SRI**

---

## 🗂️ Estrutura

```
velozlog/
├── index.html · frete.html · rastreio.html · sobre.html · tabela-precos.html   ← site público
├── login.html · portal*.html                                                    ← portal B2B
├── partials/          menu, rodapé e o topo/menu lateral do portal (incluídos pelo layout.js)
├── css/               estilos por tela (style.css + portal.css + um arquivo por módulo)
├── js/
│   ├── banco.js       conexão com o Supabase (login, sincronização, gravações)
│   ├── manifestos.js  fonte única dos dados das cargas (banco ou demonstração)
│   ├── precos.js      tabela de preços e prazos (cotação e previsão do rastreio)
│   ├── relatorios.js  relatórios em PDF A4 e Excel
│   └── …              um arquivo por tela (frete, rastreio, gestao, coleta, admin…)
├── img/               logo e ícones
├── docs/api/          coleção do Postman da API de integração (ERP)
└── docs/imagens/      imagens deste README
```

> Os scripts SQL do banco (`supabase/`) e os arquivos de teste (`testes/`) **não são versionados** — ficam guardados à parte.

---

## 🚀 Rodando localmente

O projeto é estático: basta servir a pasta por HTTP (os *partials* são carregados com `fetch`, então abrir o arquivo direto no navegador não funciona).

```bash
# qualquer servidor estático serve, por exemplo:
npx serve .
# ou a extensão "Live Server" do VS Code
```

Abra `http://localhost:3000`. Sem login, o site funciona com o rastreio público do banco; o portal precisa de um usuário ativo no Supabase.

**Banco de dados:** crie um projeto no [Supabase](https://supabase.com), rode os scripts SQL do projeto em ordem no *SQL Editor* e coloque a **chave pública** (`sb_publishable_…`) em `js/banco.js`. A chave secreta **nunca** vai para o site.

**API (ERP):** publique a Edge Function `api` (*Edge Functions → Deploy a new function → Via Editor*, ou `supabase functions deploy api --no-verify-jwt`) com **Verify JWT desligado**, porque o ERP se autentica pela chave de API e não pelo login. Para o webhook, ative a extensão **pg_net** em *Database → Extensions*.

---

## 🛣️ Próximos passos

- [ ] Boleto registrado via integração bancária
- [ ] Emissão oficial de CT-e / MDF-e (SEFAZ)
- [ ] Integração com o rastreador (a entrada `registrar_posicao` já existe)
- [ ] API: devoluções (COL) e ocorrências pelo ERP; reenvio automático de webhook que falhou
- [ ] Recuperação de senha por e-mail (SMTP próprio)
- [ ] Código de rastreio com parte aleatória (evita adivinhar códigos sequenciais)

---

<div align="center">
<sub>Desenvolvido por <b>LM Tech</b> · VelozLog Transportes & Logística é uma marca fictícia usada nesta aplicação.</sub>
</div>

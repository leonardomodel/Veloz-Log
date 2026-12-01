/* VelozLog — RELATÓRIOS (Administração › Relatórios) • só o ADMIN
   Cada relatório sai em:
     • PDF A4 (retrato ou paisagem) no MESMO padrão da proposta da cotação de frete: impressão do
       navegador ("Salvar como PDF"), cabeçalho com logo, filtros, resumo, tabela com o cabeçalho
       repetido em cada página, observações, rodapé da empresa e "Página X de Y";
     • Excel (.xlsx) com os mesmos dados: números e datas como valores de verdade (somam e filtram).
   Dados: lidos do banco na hora (VelozDB.admin.listarTodos — páginas de 1.000 linhas).
   Excel: biblioteca carregada só quando o admin pede o arquivo (versão fixa + verificação SRI). */
(() => {
  "use strict";

  const LIBS = {
    xlsx: {
      url: "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
      sri: "sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw",
      pronto: () => !!window.XLSX,
    },
  };
  const carregando = {};
  function carregar(nome) {
    const lib = LIBS[nome];
    if (lib.pronto()) return Promise.resolve();
    if (!carregando[nome])
      carregando[nome] = new Promise((ok, falha) => {
        const s = document.createElement("script");
        s.src = lib.url;
        s.integrity = lib.sri;
        s.crossOrigin = "anonymous";
        s.onload = ok;
        s.onerror = () => {
          carregando[nome] = null;
          falha(new Error("Não foi possível carregar o gerador de arquivos. Confira a internet e tente de novo."));
        };
        document.head.appendChild(s);
      });
    return carregando[nome];
  }

  /* ---------- formatos ---------- */
  const esc = (t) =>
    String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const dois = (n) => String(n).padStart(2, "0");
  const data = (iso) => {
    if (!iso) return "";
    const d = new Date(String(iso).length === 10 ? `${iso}T12:00:00` : iso);
    return isNaN(d) ? "" : `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
  };
  const dataHora = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    return isNaN(d) ? "" : `${data(iso)} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
  };
  const moeda = (n) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const numero = (n, casas = 0) => Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const pct = (a, b) => (b ? `${numero((a / b) * 100, 1)}%` : "—");
  // período: [de 00:00, até 23:59:59]
  const noPeriodo = (iso, f) => {
    if (!iso) return false;
    const t = Date.parse(iso);
    return t >= Date.parse(`${f.de}T00:00:00`) && t <= Date.parse(`${f.ate}T23:59:59`);
  };
  const doCliente = (empresaId, f) => !f.cliente || empresaId === f.cliente;

  const STATUS_REMESSA = {
    coleta: "Aguardando coleta",
    hub: "No CD",
    transito: "Em trânsito",
    entrega: "Saiu para entrega",
    ocorrencia: "Ocorrência",
    entregue: "Entregue",
  };
  const STATUS_DEVOLUCAO = { alocacao: "Solicitada", caminho: "Em rota para coleta", hub: "A caminho do CD", concluido: "Recebida no CD" };
  const PAPEL = { admin: "Administrador", equipe: "Equipe de operação", atendente: "Atendente", cliente: "Cliente B2B" };
  const TABELA = { perfis: "Usuário", empresas: "Cliente", veiculos: "Veículo", motoristas: "Motorista", faturas: "Fatura" };
  const ACAO = { INSERT: "Criação", UPDATE: "Alteração", DELETE: "Exclusão" };

  /* ---------- leitura (cache por geração: um clique, uma leitura) ---------- */
  function leitor() {
    const cache = {};
    const DB = window.VelozDB;
    return (tabela, colunas = "*", ordem = "criado_em") => {
      const chave = `${tabela}|${colunas}|${ordem}`;
      if (!cache[chave]) cache[chave] = DB.admin.listarTodos(tabela, colunas, ordem);
      return cache[chave];
    };
  }

  /* =========================================================
     RELATÓRIOS
     cada um: { id, titulo, descricao, orientacao, periodo, dados(f, ctx, ler) }
     dados() → { resumo: [[rótulo, valor]], colunas: [{ titulo, tipo, largura }], linhas, totais?, nota? }
     tipo: texto · moeda · numero · data
     ========================================================= */
  const RELATORIOS = [
    {
      id: "operacao",
      titulo: "Remessas do período",
      descricao: "Todos os pedidos criados no período: rota, modalidade, situação, datas e frete.",
      orientacao: "paisagem",
      periodo: true,
      async dados(f, ctx, ler) {
        const rem = (await ler("remessas")).filter((r) => noPeriodo(r.criado_em, f) && doCliente(r.empresa_id, f));
        const entregues = rem.filter((r) => r.status === "entregue").length;
        const frete = rem.reduce((s, r) => s + Number(r.valor_frete || 0), 0);
        return {
          resumo: [
            ["Pedidos", numero(rem.length)],
            ["Entregues", numero(entregues)],
            ["Em andamento", numero(rem.length - entregues)],
            ["Frete total", moeda(frete)],
          ],
          colunas: [
            { titulo: "Código", largura: 16 },
            { titulo: "Cliente", largura: 26 },
            { titulo: "Origem", largura: 20 },
            { titulo: "Destino", largura: 22 },
            { titulo: "Modalidade", largura: 18 },
            { titulo: "Situação", largura: 16 },
            { titulo: "Despacho", tipo: "data", largura: 12 },
            { titulo: "Entrega", tipo: "data", largura: 12 },
            { titulo: "Frete", tipo: "moeda", largura: 13 },
          ],
          linhas: rem.map((r) => [
            r.codigo_rastreio || `VLZ-${r.cte_numero}`,
            ctx.nomeCliente(r.empresa_id),
            `${r.cidade_origem}/${r.uf_origem}`,
            `${r.cidade_destino}/${r.uf_destino}`,
            r.modalidade,
            STATUS_REMESSA[r.status] || r.status,
            r.despachado_em,
            r.entregue_em,
            r.valor_frete == null ? null : Number(r.valor_frete),
          ]),
          totais: ["Total", "", "", "", "", "", "", "", frete],
        };
      },
    },
    {
      id: "sla",
      titulo: "Cumprimento de prazo (SLA)",
      descricao: "Entregas concluídas no período comparadas ao prazo prometido na cotação (mesma regra do rastreio).",
      orientacao: "paisagem",
      periodo: true,
      async dados(f, ctx, ler) {
        const [rem, and] = await Promise.all([ler("remessas"), ler("andamentos", "remessa_id, etapa, ocorrido_em", "ocorrido_em")]);
        const coletadoEm = new Map();
        and.forEach((a) => a.remessa_id && a.etapa === "coletado" && coletadoEm.set(a.remessa_id, a.ocorrido_em));
        const VM = window.VelozManifestos;
        const linhas = [];
        let noPrazo = 0;
        let somaAtraso = 0;
        rem
          .filter((r) => r.status === "entregue" && noPeriodo(r.entregue_em, f) && doCliente(r.empresa_id, f))
          .forEach((r) => {
            const coleta = coletadoEm.get(r.id) || r.despachado_em || r.criado_em;
            const prometido = r.previsao_entrega
              ? new Date(r.previsao_entrega)
              : VM && VM.prazoPrometido
                ? VM.prazoPrometido(r, coleta)
                : null;
            const entregue = new Date(r.entregue_em);
            let resultado = "Sem prazo";
            if (prometido) {
              const atraso = Math.ceil((entregue - prometido) / 86400000);
              if (entregue <= prometido) {
                resultado = "No prazo";
                noPrazo++;
              } else {
                resultado = `Atrasada (+${Math.max(1, atraso)} dia${atraso > 1 ? "s" : ""})`;
                somaAtraso += Math.max(1, atraso);
              }
            }
            linhas.push([
              r.codigo_rastreio || `VLZ-${r.cte_numero}`,
              ctx.nomeCliente(r.empresa_id),
              `${r.cidade_destino}/${r.uf_destino}`,
              r.modalidade,
              coleta,
              prometido ? prometido.toISOString() : null,
              r.entregue_em,
              resultado,
            ]);
          });
        const atrasadas = linhas.length - noPrazo;
        return {
          resumo: [
            ["Entregas", numero(linhas.length)],
            ["No prazo", `${numero(noPrazo)} (${pct(noPrazo, linhas.length)})`],
            ["Atrasadas", numero(atrasadas)],
            ["Atraso médio", atrasadas ? `${numero(somaAtraso / atrasadas, 1)} dia(s)` : "—"],
          ],
          colunas: [
            { titulo: "Código", largura: 16 },
            { titulo: "Cliente", largura: 26 },
            { titulo: "Destino", largura: 22 },
            { titulo: "Modalidade", largura: 18 },
            { titulo: "Coletado em", tipo: "data", largura: 12 },
            { titulo: "Prazo prometido", tipo: "data", largura: 14 },
            { titulo: "Entregue em", tipo: "data", largura: 12 },
            { titulo: "Resultado", largura: 20 },
          ],
          linhas,
          nota: "Prazo prometido: o gravado na carga ou, sem ele, o calculado pelas regras da cotação (modalidade e distância), contado da coleta.",
        };
      },
    },
    {
      id: "ocorrencias",
      titulo: "Ocorrências",
      descricao: "Ocorrências abertas no período, situação atual e tempo até a solução.",
      orientacao: "paisagem",
      periodo: true,
      async dados(f, ctx, ler) {
        const VM = window.VelozManifestos;
        const ESTADOS = (VM && VM.ESTADOS_OC) || {};
        const oc = (await ler("ocorrencias")).filter((o) => noPeriodo(o.criado_em, f) && doCliente(o.empresa_id, f));
        const porTipo = {};
        let resolvidas = 0;
        let somaHoras = 0;
        const linhas = oc.map((o) => {
          porTipo[o.tipo] = (porTipo[o.tipo] || 0) + 1;
          const est = ESTADOS[o.estado] || { rotulo: o.estado, fase: "" };
          const ultimo = (o.historico || [])[o.historico.length - 1];
          const encerrada = est.fase === "encerrada" && ultimo ? new Date(Number(ultimo.ts)).toISOString() : null;
          let horas = null;
          if (encerrada && o.estado !== "cancelada") {
            horas = (Date.parse(encerrada) - Date.parse(o.criado_em)) / 3600000;
            resolvidas++;
            somaHoras += horas;
          }
          return [o.protocolo, ctx.nomeCliente(o.empresa_id), o.codigo, o.tipo, o.criado_em, est.rotulo, encerrada, horas == null ? null : Math.round(horas * 10) / 10];
        });
        const top = Object.entries(porTipo)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 2)
          .map(([t, n]) => `${t} (${n})`)
          .join(" • ");
        return {
          resumo: [
            ["Ocorrências", numero(oc.length)],
            ["Em aberto", numero(oc.filter((o) => (ESTADOS[o.estado] || {}).fase !== "encerrada").length)],
            ["Tempo médio de solução", resolvidas ? `${numero(somaHoras / resolvidas, 1)} h` : "—"],
            ["Mais frequentes", top || "—"],
          ],
          colunas: [
            { titulo: "Protocolo", largura: 16 },
            { titulo: "Cliente", largura: 24 },
            { titulo: "Carga", largura: 16 },
            { titulo: "Tipo", largura: 28 },
            { titulo: "Aberta em", tipo: "data", largura: 12 },
            { titulo: "Situação", largura: 26 },
            { titulo: "Encerrada em", tipo: "data", largura: 13 },
            { titulo: "Solução (h)", tipo: "numero", largura: 11 },
          ],
          linhas,
        };
      },
    },
    {
      id: "devolucoes",
      titulo: "Devoluções (coletas COL)",
      descricao: "Mercadorias coletadas no destinatário e devolvidas ao CD: pedido de origem e situação.",
      orientacao: "paisagem",
      periodo: true,
      async dados(f, ctx, ler) {
        const [col, and] = await Promise.all([ler("coletas"), ler("andamentos", "coleta_id, etapa, ocorrido_em", "ocorrido_em")]);
        const recebida = new Map();
        and.forEach((a) => a.coleta_id && a.etapa === "recebido_cd" && recebida.set(a.coleta_id, a.ocorrido_em));
        const dev = col.filter((c) => c.tipo === "devolucao" && noPeriodo(c.criado_em, f) && doCliente(c.empresa_id, f));
        const concluidas = dev.filter((c) => c.status === "concluido").length;
        return {
          resumo: [
            ["Devoluções", numero(dev.length)],
            ["Recebidas no CD", numero(concluidas)],
            ["Em andamento", numero(dev.length - concluidas)],
            ["Peso devolvido", `${numero(dev.reduce((s, c) => s + Number(c.peso_kg || 0), 0))} kg`],
          ],
          colunas: [
            { titulo: "Protocolo", largura: 16 },
            { titulo: "Cliente", largura: 24 },
            { titulo: "Pedido devolvido", largura: 16 },
            { titulo: "Coleta no destinatário", largura: 32 },
            { titulo: "Volumes", largura: 12 },
            { titulo: "Peso (kg)", tipo: "numero", largura: 10 },
            { titulo: "Situação", largura: 16 },
            { titulo: "Solicitada em", tipo: "data", largura: 13 },
            { titulo: "Recebida no CD", tipo: "data", largura: 14 },
          ],
          linhas: dev.map((c) => [
            c.protocolo,
            ctx.nomeCliente(c.empresa_id),
            c.referencia || "",
            c.origem,
            c.volumes_texto || "",
            Number(c.peso_kg || 0),
            STATUS_DEVOLUCAO[c.status] || c.status,
            c.criado_em,
            recebida.get(c.id) || null,
          ]),
        };
      },
    },
    {
      id: "faturamento",
      titulo: "Faturamento",
      descricao: "Faturas com período de apuração dentro das datas: valores, IRRF, vencimento e situação.",
      orientacao: "paisagem",
      periodo: true,
      async dados(f, ctx, ler) {
        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0);
        const fat = (await ler("faturas", "*", "periodo_inicio")).filter(
          (x) => x.periodo_inicio <= f.ate && x.periodo_fim >= f.de && doCliente(x.empresa_id, f),
        );
        const situacao = (x) =>
          x.status === "liquidada" ? "Liquidada" : x.status === "cancelada" ? "Cancelada" : new Date(`${x.vencimento}T23:59:59`) < hoje ? "Vencida" : "Em aberto";
        const validas = fat.filter((x) => x.status !== "cancelada");
        const soma = (l, campo) => l.reduce((s, x) => s + Number(x[campo] || 0), 0);
        const liquido = (l) => soma(l, "valor") - soma(l, "irrf");
        return {
          resumo: [
            ["Faturado (líquido)", moeda(liquido(validas))],
            ["Recebido", moeda(liquido(validas.filter((x) => x.status === "liquidada")))],
            ["Em aberto", moeda(liquido(validas.filter((x) => situacao(x) === "Em aberto")))],
            ["Vencido", moeda(liquido(validas.filter((x) => situacao(x) === "Vencida")))],
          ],
          colunas: [
            { titulo: "Fatura", largura: 13 },
            { titulo: "Cliente", largura: 28 },
            { titulo: "Período", largura: 24 },
            { titulo: "Vencimento", tipo: "data", largura: 12 },
            { titulo: "Valor bruto", tipo: "moeda", largura: 14 },
            { titulo: "IRRF", tipo: "moeda", largura: 12 },
            { titulo: "Líquido", tipo: "moeda", largura: 14 },
            { titulo: "Situação", largura: 12 },
          ],
          linhas: fat.map((x) => [
            `FAT-${x.numero}`,
            ctx.nomeCliente(x.empresa_id),
            `${data(x.periodo_inicio)} a ${data(x.periodo_fim)}`,
            x.vencimento,
            Number(x.valor),
            Number(x.irrf),
            Number(x.valor) - Number(x.irrf),
            situacao(x),
          ]),
          totais: ["Total (sem canceladas)", "", "", "", soma(validas, "valor"), soma(validas, "irrf"), liquido(validas), ""],
        };
      },
    },
    {
      id: "frota",
      titulo: "Frota e motoristas",
      descricao: "Veículos cadastrados, motorista habitual e validade da CNH (vencidas e a vencer em 30 dias).",
      orientacao: "paisagem",
      periodo: false,
      async dados(f, ctx) {
        const hoje = Date.now();
        const cnh = (m) => {
          if (!m || !m.cnh_validade) return "—";
          const dias = Math.round((Date.parse(`${m.cnh_validade}T12:00:00`) - hoje) / 86400000);
          return dias < 0 ? `VENCIDA (${data(m.cnh_validade)})` : dias <= 30 ? `Vence em ${dias} dia(s)` : data(m.cnh_validade);
        };
        const ativos = ctx.frota.filter((v) => v.ativo);
        const alertas = ctx.motoristas.filter((m) => m.ativo && m.cnh_validade && Date.parse(`${m.cnh_validade}T12:00:00`) - hoje <= 30 * 86400000);
        return {
          resumo: [
            ["Veículos ativos", numero(ativos.length)],
            ["Capacidade total", `${numero(ativos.reduce((s, v) => s + Number(v.capacidade_kg || 0), 0) / 1000)} t`],
            ["Motoristas ativos", numero(ctx.motoristas.filter((m) => m.ativo).length)],
            ["CNH vencida / a vencer", numero(alertas.length)],
          ],
          colunas: [
            { titulo: "Placa", largura: 11 },
            { titulo: "Tipo", largura: 12 },
            { titulo: "Modelo", largura: 24 },
            { titulo: "Ano", tipo: "numero", largura: 7 },
            { titulo: "Capacidade (kg)", tipo: "numero", largura: 14 },
            { titulo: "Motorista habitual", largura: 26 },
            { titulo: "CNH", largura: 8 },
            { titulo: "Validade da CNH", largura: 22 },
            { titulo: "Situação", largura: 10 },
          ],
          linhas: ctx.frota.map((v) => {
            const m = ctx.motoristas.find((x) => x.veiculo_id === v.id && x.ativo);
            return [v.placa, v.tipo, v.modelo || "", v.ano || null, v.capacidade_kg == null ? null : Number(v.capacidade_kg), m ? m.nome : "Sem motorista fixo", m ? m.cnh_categoria || "" : "", cnh(m), v.ativo ? "Ativo" : "Inativo"];
          }),
        };
      },
    },
    {
      id: "usuarios",
      titulo: "Usuários e acessos",
      descricao: "Quem tem acesso ao portal, com que papel, de qual empresa e quando entrou pela última vez.",
      orientacao: "retrato",
      periodo: false,
      async dados(f, ctx) {
        const us = ctx.usuarios.filter((u) => !f.cliente || u.empresa_id === f.cliente);
        const semAcesso30 = us.filter((u) => u.ativo && (!u.ultimo_acesso || Date.now() - Date.parse(u.ultimo_acesso) > 30 * 86400000)).length;
        return {
          resumo: [
            ["Usuários", numero(us.length)],
            ["Ativos", numero(us.filter((u) => u.ativo).length)],
            ["Administradores", numero(us.filter((u) => u.papel === "admin" && u.ativo).length)],
            ["Ativos sem acesso há 30 dias", numero(semAcesso30)],
          ],
          colunas: [
            { titulo: "Nome", largura: 26 },
            { titulo: "E-mail", largura: 30 },
            { titulo: "Papel", largura: 18 },
            { titulo: "Empresa", largura: 24 },
            { titulo: "Situação", largura: 10 },
            { titulo: "Último acesso", tipo: "data", largura: 14 },
          ],
          linhas: us.map((u) => [u.nome, u.email, PAPEL[u.papel] || u.papel, u.papel === "cliente" ? u.empresa || "—" : "VelozLog", u.ativo ? "Ativo" : "Inativo", u.ultimo_acesso]),
          nota: "Revise periodicamente: desative quem saiu da empresa e acessos ativos sem uso há muito tempo.",
        };
      },
    },
    {
      id: "auditoria",
      titulo: "Auditoria de alterações",
      descricao: "Quem criou ou alterou usuários, clientes, veículos, motoristas e faturas, e o que mudou.",
      orientacao: "paisagem",
      periodo: true,
      async dados(f, ctx, ler) {
        const emails = new Map(ctx.usuarios.map((u) => [u.id, u.email]));
        const IGNORAR = new Set(["atualizado_em", "criado_em"]);
        const nomeDo = (j) => (j ? j.nome || j.razao_social || j.placa || (j.numero ? `FAT-${j.numero}` : "") || "" : "");
        const reg = (await ler("auditoria", "*", "em")).filter((a) => noPeriodo(a.em, f));
        const linhas = reg.map((a) => {
          let campos = "";
          if (a.acao === "UPDATE" && a.antes && a.depois)
            campos = Object.keys(a.depois)
              .filter((k) => !IGNORAR.has(k) && JSON.stringify(a.antes[k]) !== JSON.stringify(a.depois[k]))
              .map((k) => (k === "encrypted_password" ? "senha" : `${k}: ${a.antes[k] ?? "—"} → ${a.depois[k] ?? "—"}`))
              .join("; ");
          return [a.em, a.por ? emails.get(a.por) || "usuário removido" : "Sistema / SQL", TABELA[a.tabela] || a.tabela, ACAO[a.acao] || a.acao, nomeDo(a.depois || a.antes), campos];
        });
        return {
          resumo: [
            ["Registros", numero(reg.length)],
            ["Criações", numero(reg.filter((a) => a.acao === "INSERT").length)],
            ["Alterações", numero(reg.filter((a) => a.acao === "UPDATE").length)],
            ["Exclusões", numero(reg.filter((a) => a.acao === "DELETE").length)],
          ],
          colunas: [
            { titulo: "Data e hora", tipo: "data", largura: 16 },
            { titulo: "Feito por", largura: 28 },
            { titulo: "Cadastro", largura: 11 },
            { titulo: "Ação", largura: 11 },
            { titulo: "Registro", largura: 26 },
            { titulo: "O que mudou", largura: 60 },
          ],
          linhas,
          comHora: true,
        };
      },
    },
  ];

  /* =========================================================
     SAÍDAS
     ========================================================= */
  const nomeArquivo = (rel, f, ext) => `velozlog-${rel.id}-${rel.periodo ? `${f.de}_a_${f.ate}` : new Date().toISOString().slice(0, 10)}.${ext}`;
  const textoCelula = (valor, col, comHora) => {
    if (valor == null || valor === "") return "";
    if (col.tipo === "moeda") return moeda(valor);
    if (col.tipo === "numero") return numero(valor, Number.isInteger(valor) ? 0 : 1);
    if (col.tipo === "data") return comHora ? dataHora(valor) : data(valor);
    return String(valor);
  };
  const filtrosTexto = (rel, f, ctx) =>
    [rel.periodo ? `Período: ${data(f.de)} a ${data(f.ate)}` : "Cadastro atual", `Cliente: ${f.cliente ? ctx.nomeCliente(f.cliente) : "todos"}`].join("  •  ");

  // ---------- PDF A4: mesmo padrão da proposta de frete ----------
  // Monta o documento em #relatorio-print e abre a impressão do navegador ("Salvar como PDF"):
  // texto nítido, quebra de página correta, cabeçalho da tabela repetido em cada página
  // e "Página X de Y" no rodapé (o mesmo método da proposta comercial da cotação).
  function htmlDoPdf(rel, r, f, ctx) {
    const agora = dataHora(new Date().toISOString());
    const dir = (col) => (col.tipo === "moeda" || col.tipo === "numero" ? ' class="pp-dir"' : "");
    const cab = r.colunas.map((c) => `<th${dir(c)}>${esc(c.titulo)}</th>`).join("");
    const corpo = r.linhas.length
      ? r.linhas.map((l) => `<tr>${l.map((v, i) => `<td${dir(r.colunas[i])}>${esc(textoCelula(v, r.colunas[i], r.comHora))}</td>`).join("")}</tr>`).join("")
      : `<tr><td colspan="${r.colunas.length}" class="pp-vazio">Nenhum registro para os filtros escolhidos.</td></tr>`;
    const totais = r.totais
      ? `<tfoot><tr>${r.totais.map((v, i) => `<td${dir(r.colunas[i])}>${esc(typeof v === "number" ? textoCelula(v, r.colunas[i]) : v)}</td>`).join("")}</tr></tfoot>`
      : "";
    return `
      <header class="pp-topo">
        <img src="/img/logo.svg" alt="VelozLog Transportes &amp; Logística">
        <div class="pp-doc">
          <h1>${esc(rel.titulo)}</h1>
          <div class="pp-num">${esc(rel.periodo ? `${data(f.de)} a ${data(f.ate)}` : "Cadastro atual")}</div>
          <p>Emitido em ${esc(agora)} · por ${esc(ctx.emissor)}</p>
        </div>
      </header>

      <section class="pp-secao">
        <h2>Filtros</h2>
        <div class="pp-grade">
          <div><small>Período</small><strong>${esc(rel.periodo ? `${data(f.de)} a ${data(f.ate)}` : "Cadastro atual")}</strong></div>
          <div><small>Cliente</small><strong>${esc(f.cliente ? ctx.nomeCliente(f.cliente) : "Todos os clientes")}</strong></div>
          <div><small>Registros</small><strong>${esc(numero(r.linhas.length))}</strong></div>
        </div>
      </section>

      <section class="pp-secao">
        <h2>Resumo</h2>
        <div class="pp-grade pp-grade-4">
          ${r.resumo.map(([k, v]) => `<div><small>${esc(k)}</small><strong>${esc(v)}</strong></div>`).join("")}
        </div>
      </section>

      <section class="pp-secao pp-secao-tabela">
        <h2>Detalhamento</h2>
        <table class="pp-tabela">
          <thead><tr>${cab}</tr></thead>
          <tbody>${corpo}</tbody>
          ${totais}
        </table>
      </section>

      <section class="pp-secao">
        <h2>Observações</h2>
        <ul class="pp-notas">
          <li>${esc(rel.descricao)}</li>
          ${r.nota ? `<li>${esc(r.nota)}</li>` : ""}
          <li>Dados lidos do sistema no momento da emissão (${esc(agora)}).</li>
        </ul>
      </section>

      <footer class="pp-rodape">
        <div><strong>VelozLog Transportes e Logística Ltda.</strong>CNPJ: 14.890.342/0001-90</div>
        <div><strong>Matriz &amp; Suporte</strong>Rodovia Presidente Dutra, KM 218 – Cumbica<br>Guarulhos – SP, CEP 07178-580</div>
        <div><strong>Contato</strong>Central 24h: 0800 700 8900<br>atendimento@velozlog.com.br</div>
      </footer>`;
  }

  async function gerarPdf(rel, r, f, ctx) {
    let doc = document.getElementById("relatorio-print");
    if (!doc) {
      doc = document.createElement("section");
      doc.id = "relatorio-print";
      doc.className = "pp";
      doc.setAttribute("aria-hidden", "true");
      document.body.appendChild(doc);
    }
    doc.innerHTML = htmlDoPdf(rel, r, f, ctx);
    doc.classList.toggle("pp-paisagem", rel.orientacao === "paisagem");

    // folha A4 na orientação do relatório (tabelas largas em paisagem)
    let pagina = document.getElementById("relatorio-pagina");
    if (!pagina) {
      pagina = document.createElement("style");
      pagina.id = "relatorio-pagina";
      document.head.appendChild(pagina);
    }
    pagina.textContent = `@page { size: A4 ${rel.orientacao === "paisagem" ? "landscape" : "portrait"}; margin: 10mm 12mm 14mm; }`;

    // nome sugerido do arquivo = título da página no momento da impressão
    const tituloOriginal = document.title;
    document.title = nomeArquivo(rel, f, "pdf").replace(/\.pdf$/, "");
    const restaurar = () => {
      document.title = tituloOriginal;
      window.removeEventListener("afterprint", restaurar);
    };
    window.addEventListener("afterprint", restaurar);

    // espera o logo carregar para ele sair no PDF
    const logo = doc.querySelector("img");
    if (logo && !logo.complete)
      await new Promise((ok) => {
        logo.onload = logo.onerror = ok;
        setTimeout(ok, 1500);
      });
    window.print();
  }

  // ---------- Excel (.xlsx) ----------
  async function gerarXlsx(rel, r, f, ctx) {
    await carregar("xlsx");
    const X = window.XLSX;
    const paraCelula = (v, col) => {
      if (v == null || v === "") return null;
      if (col.tipo === "data") {
        const d = new Date(String(v).length === 10 ? `${v}T12:00:00` : v);
        return isNaN(d) ? String(v) : d;
      }
      return v;
    };
    const linhas = [
      [`VelozLog • ${rel.titulo}`],
      [filtrosTexto(rel, f, ctx)],
      [`Emitido em ${dataHora(new Date().toISOString())} por ${ctx.emissor}`],
      [],
      ...r.resumo.map(([k, v]) => [k, v]),
      [],
      r.colunas.map((c) => c.titulo),
      ...r.linhas.map((l) => l.map((v, i) => paraCelula(v, r.colunas[i]))),
    ];
    if (r.totais) linhas.push(r.totais.map((v) => (v === "" ? null : v)));
    const ws = X.utils.aoa_to_sheet(linhas, { cellDates: true });
    ws["!cols"] = r.colunas.map((c) => ({ wch: c.largura || 14 }));
    ws["!merges"] = [0, 1, 2].map((lin) => ({ s: { r: lin, c: 0 }, e: { r: lin, c: Math.max(0, r.colunas.length - 1) } }));
    // formatos: moeda, número e data (o Excel soma e filtra de verdade)
    // linhas: 0–2 título/filtros/emissão · 3 vazia · resumo · 1 vazia · cabeçalho (0-based)
    const inicio = 4 + r.resumo.length + 1;
    const fim = inicio + r.linhas.length + (r.totais ? 1 : 0);
    r.colunas.forEach((c, ci) => {
      const formato = c.tipo === "moeda" ? '"R$" #,##0.00' : c.tipo === "numero" ? "#,##0.##" : c.tipo === "data" ? (r.comHora ? "dd/mm/yyyy hh:mm" : "dd/mm/yyyy") : null;
      if (!formato) return;
      for (let ri = inicio + 1; ri <= fim; ri++) {
        const cel = ws[X.utils.encode_cell({ r: ri, c: ci })];
        if (cel && (cel.t === "n" || cel.t === "d")) cel.z = formato;
      }
    });
    ws["!autofilter"] = { ref: X.utils.encode_range({ s: { r: inicio, c: 0 }, e: { r: inicio + r.linhas.length, c: r.colunas.length - 1 } }) };
    const wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, ws, rel.titulo.slice(0, 31));
    X.writeFile(wb, nomeArquivo(rel, f, "xlsx"), { cellDates: true });
  }

  /* ---------- API ---------- */
  async function gerar(id, formato, filtros, ctx) {
    const rel = RELATORIOS.find((x) => x.id === id);
    if (!rel) throw new Error("Relatório desconhecido");
    if (rel.periodo && (!filtros.de || !filtros.ate || filtros.de > filtros.ate)) throw new Error("Informe um período válido (data inicial até a final).");
    const r = await rel.dados(filtros, ctx, leitor());
    if (formato === "pdf") await gerarPdf(rel, r, filtros, ctx);
    else await gerarXlsx(rel, r, filtros, ctx);
    return r.linhas.length;
  }

  window.VelozRelatorios = Object.freeze({
    lista: RELATORIOS.map(({ id, titulo, descricao, periodo }) => ({ id, titulo, descricao, periodo })),
    gerar,
  });
})();

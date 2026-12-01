/* VelozLog — manifestos do Portal B2B (dados de DEMONSTRAÇÃO, FONTE ÚNICA)
   Usado pela home (card de rastreio), pelo rastreio (rastreio.js), e por todas as telas
   do portal: Visão Geral (portal.js), Manifestos (gestao.js), Telemetria e Faturas.
   Todos os números do portal (em trânsito, entregas, ocorrências, canhotos…) são
   CONTADOS a partir desta lista — assim uma tela nunca contradiz a outra.
   Quando houver API, troque estas listas pela resposta do servidor.

   CÓDIGO DE RASTREIO:  VLZ-{número do CT-e}-{UF de origem}   ex.: VLZ-894012-SP
   Para usar a UF de DESTINO, troque UF_DO_CODIGO para "destino".

   DATAS: são relativas a HOJE (dia(-3) = três dias atrás), então a demonstração
   nunca fica com datas antigas.

   status: coleta | hub | transito | entrega | ocorrencia | entregue
   grupo (filtros e totais): coleta | transito (hub, transito, entrega) | ocorrencia | entregue */
(() => {
  "use strict";

  const UF_DO_CODIGO = "origem"; // "origem" | "destino"

  /* ---------- datas relativas a hoje ---------- */
  const HOJE = new Date();
  HOJE.setHours(0, 0, 0, 0);
  const MES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const dia = (n) => {
    const d = new Date(HOJE);
    d.setDate(d.getDate() + n);
    return d;
  };
  const dois = (v) => String(v).padStart(2, "0");
  const ddmm = (n) => `${dois(dia(n).getDate())}/${dois(dia(n).getMonth() + 1)}`; // 19/05
  const dataNum = (n) => `${ddmm(n)}/${dia(n).getFullYear()}`; // 19/05/2026
  const curta = (n) => `${dois(dia(n).getDate())} ${MES[dia(n).getMonth()]}`; // 19 Mai
  const longa = (n) => `${curta(n)} ${dia(n).getFullYear()}`; // 19 Mai 2026

  // hubs de saída (origem) — sem hub informado, sai da planta + Hub SP-01 em Campinas
  const HUBS = {
    "Hub SP-01": { nome: "Campinas (Hub SP-01)", sub: "Ind. ABC • Campinas • SP", uf: "SP" },
    "Hub Campinas": { nome: "Campinas (Hub Campinas)", sub: "Ind. ABC • Campinas • SP", uf: "SP" },
    "Hub Paulínia": { nome: "Paulínia (Hub Paulínia)", sub: "Ind. ABC • Paulínia • SP", uf: "SP" },
  };
  const ORIGEM_PADRAO = { nome: "Campinas (Hub SP-01)", sub: "Ind. ABC • Campinas • SP", uf: "SP" };

  const origem = (m) => m.origemInfo || HUBS[m.hub] || ORIGEM_PADRAO; // coleta: a planta

  // código de rastreio do pedido: VLZ-{CT-e}-{UF}
  const codigo = (m) =>
    m.codigoRastreio || `VLZ-${m.cte}-${UF_DO_CODIGO === "destino" ? m.uf : origem(m).uf}`; // coleta: COL-ANO-NNNN

  // situação por status: etiqueta, % do trajeto e etapa atual
  // (0 coleta · 1 hub · 2 trânsito · 3 entregue · 4 concluído) — home e rastreio
  const SITUACOES = {
    coleta: { tag: "Aguardando Coleta", progresso: 8, etapa: 0 },
    hub: { tag: "No Centro de Distribuição", progresso: 38, etapa: 1 },
    transito: { tag: "Em Trânsito", progresso: 65, etapa: 2 },
    entrega: { tag: "Saiu para Entrega", progresso: 90, etapa: 2 },
    ocorrencia: { tag: "Ocorrência na Entrega", progresso: 85, etapa: 2 },
    entregue: { tag: "Entregue", progresso: 100, etapa: 4 },
    cancelado: { tag: "Pedido cancelado", progresso: 0, etapa: 0 }, // cancelado pelo cliente (ERP via API), antes da coleta
  };
  // m.tag: etiqueta própria (ex.: "Pendência solucionada", vinda do tratamento da ocorrência)
  const situacao = (m) => {
    if (m.situacaoPropria) return m.situacaoPropria; // coleta: etapas próprias
    const s = SITUACOES[m.status] || SITUACOES.transito;
    return m.tag ? { ...s, tag: m.tag } : s;
  };

  // grupo usado nos filtros e nos totais (hub e "saiu p/ entrega" ainda estão em rota)
  const grupo = (m) =>
    m.status === "entregue" || m.status === "coleta" || m.status === "ocorrencia" || m.status === "cancelado" ? m.status : "transito";

  const tipoDaModalidade = (mod) =>
    /express/i.test(mod) ? "expresso" : /fracion/i.test(mod) ? "fracionada" : "lotacao";

  // coordenadas aproximadas do destino (comprovante gerado na nova tentativa)
  const COORD = {
    "Curitiba": [-25.4284, -49.2733], "Porto Alegre": [-30.0346, -51.2177], "Belo Horizonte": [-19.9167, -43.9345],
    "Joinville": [-26.3045, -48.8487], "Caxias do Sul": [-29.1678, -51.1794], "Florianópolis": [-27.5954, -48.548],
    "Ribeirão Preto": [-21.1775, -47.8103], "Londrina": [-23.3045, -51.1696], "Rio de Janeiro": [-22.9068, -43.1729],
    "Uberlândia": [-18.9186, -48.2772], "Blumenau": [-26.9194, -49.0661], "São José dos Campos": [-23.1791, -45.8872],
    "Maringá": [-23.4205, -51.9333], "Pelotas": [-31.7654, -52.3376], "Juiz de Fora": [-21.7642, -43.3503],
    "Chapecó": [-27.1004, -52.6152], "Santos": [-23.9608, -46.3336], "Ponta Grossa": [-25.095, -50.1619],
    "Campinas": [-22.9056, -47.0608], "São Paulo": [-23.5505, -46.6333], "Belém": [-1.4558, -48.4902],
  };

  /* ---------- PREVISÃO CALCULADA (mesmas regras de prazo do calculador de frete) ----------
     Prazos: /js/precos.js (VelozPrecos.PRAZO). Sem ele carregado, os mesmos números padrão.
     Distância: linha reta entre as cidades × 1,3 (≈ estrada). Cidade fora da lista: capital da UF. */
  const MAIS_COORD = {
    Vinhedo: [-23.0302, -46.9833], "Sumaré": [-22.8219, -47.2669], "Jundiaí": [-23.1857, -46.8978], "Paulínia": [-22.7542, -47.1488],
    "S. José do Rio Preto": [-20.8113, -49.3758], "São José do Rio Preto": [-20.8113, -49.3758], Toledo: [-24.7246, -53.7412],
    "Marechal Cândido Rondon": [-24.5566, -54.0566], Cascavel: [-24.9555, -53.4552], Bauru: [-22.3246, -49.0871], Sorocaba: [-23.5015, -47.4526],
  };
  const CAPITAL_UF = {
    AC: [-9.9747, -67.81], AL: [-9.6658, -35.735], AP: [0.0349, -51.0694], AM: [-3.119, -60.0217], BA: [-12.9714, -38.5014],
    CE: [-3.7319, -38.5267], DF: [-15.7939, -47.8828], ES: [-20.3155, -40.3128], GO: [-16.6869, -49.2648], MA: [-2.5307, -44.3068],
    MT: [-15.601, -56.0974], MS: [-20.4697, -54.6201], MG: [-19.9167, -43.9345], PA: [-1.4558, -48.4902], PB: [-7.1195, -34.845],
    PR: [-25.4284, -49.2733], PE: [-8.0476, -34.877], PI: [-5.0892, -42.8019], RJ: [-22.9068, -43.1729], RN: [-5.7945, -35.211],
    RS: [-30.0346, -51.2177], RO: [-8.7612, -63.9004], RR: [2.8235, -60.6758], SC: [-27.5954, -48.548], SP: [-23.5505, -46.6333],
    SE: [-10.9472, -37.0731], TO: [-10.184, -48.3336],
  };
  const coordDe = (cidade, uf) => COORD[cidade] || MAIS_COORD[cidade] || CAPITAL_UF[String(uf || "").toUpperCase()] || COORD["São Paulo"];
  function kmEntre(cidadeA, ufA, cidadeB, ufB) {
    const [a, b] = [coordDe(cidadeA, ufA), coordDe(cidadeB, ufB)];
    const rad = (g) => (g * Math.PI) / 180;
    const h = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
    return Math.max(15, 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3);
  }
  // modalidade → regra de prazo do calculador
  const regraDaModalidade = (mod) =>
    /express/i.test(mod || "") && !/dedicad/i.test(mod || "") ? "express" : /dedicad|lota[çc]|pesada/i.test(mod || "") ? "dedicado" : "fracionada";
  const ehDiaUtil = (d) => d.getDay() !== 0 && d.getDay() !== 6;
  function somarDiasUteis(data, n) {
    const d = new Date(data);
    let falta = n;
    while (falta > 0) {
      d.setDate(d.getDate() + 1);
      if (ehDiaUtil(d)) falta--;
    }
    return d;
  }
  // data/hora limite: a partir da coleta, pelos mesmos prazos da cotação
  function prazoLimite(regra, km, coletadoEm) {
    const P = (window.VelozPrecos && window.VelozPrecos.PRAZO) || { fracionadaKmDia: 500, expressKmDia: 700, dedicadoMesmoDiaKm: 350, dedicadoKmDia: 650 };
    const base = new Date(coletadoEm);
    let fim;
    if (regra === "express") fim = somarDiasUteis(base, Math.max(1, Math.ceil(km / P.expressKmDia)));
    else if (regra === "dedicado") {
      if (km <= P.dedicadoMesmoDiaKm) {
        fim = new Date(base);
        fim.setHours(22, 0, 0, 0);
        return fim;
      }
      fim = new Date(base);
      fim.setDate(fim.getDate() + Math.ceil(km / P.dedicadoKmDia)); // dias corridos (o caminhão não para)
      if (!ehDiaUtil(fim)) fim = somarDiasUteis(fim, 1); // o destinatário não recebe no fim de semana
    } else fim = somarDiasUteis(base, 1 + Math.ceil(km / P.fracionadaKmDia) + 1); // "X a X+1 dias": vale o limite
    fim.setHours(18, 0, 0, 0);
    return fim;
  }
  // "Hoje, até 18:00" · "Amanhã, até 18:00" · "Qui 04/12, até 18:00" (+ "em atraso" se já passou)
  function textoLimite(fim) {
    const SEM = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    const d0 = new Date();
    d0.setHours(0, 0, 0, 0);
    const d1 = new Date(fim);
    d1.setHours(0, 0, 0, 0);
    const n = Math.round((d1 - d0) / 86400000);
    const hm = `${String(fim.getHours()).padStart(2, "0")}:${String(fim.getMinutes()).padStart(2, "0")}`;
    const dia = n === 0 ? "Hoje" : n === 1 ? "Amanhã" : `${SEM[fim.getDay()]} ${String(fim.getDate()).padStart(2, "0")}/${String(fim.getMonth() + 1).padStart(2, "0")}`;
    return `${dia}, até ${hm}${fim < new Date() ? " (em atraso)" : ""}`;
  }
  const NOME_REGRA = { express: "Express", fracionada: "Fracionada", dedicado: "Dedicado" };

  /* ---------- 1) cargas em movimento (monitoramento, telemetria) ---------- */
  const LISTA = [
    { cte: "894012", nf: "049.201", cidade: "Curitiba", uf: "PR", mod: "Express 24h", status: "entrega", rotulo: "Saiu p/ Entrega", eta: "Hoje, 15:45", hoje: true, obs: "Rota Urbana PR-01", local: "Rota Urbana PR-01 • Curitiba", dest: "Distribuidora Sulmetais Ltda", bairro: "Polo CIC", vols: 32, kg: 1180, dias: -1 },
    { cte: "894008", nf: "049.198", cidade: "Porto Alegre", uf: "RS", mod: "Fracionada B2B", status: "transito", rotulo: "Em Trânsito BR-101", eta: "Amanhã, 09:00", obs: "Posto Fiscal Garuva OK", local: "BR-101 KM 12 • Garuva (SC)", dest: "Gaúcha Chapas e Perfis", bairro: "Navegantes", vols: 54, kg: 2240, dias: -1 },
    { cte: "893985", nf: "049.176", cidade: "Belo Horizonte", uf: "MG", mod: "Lotação Fechada", status: "hub", rotulo: "Transferência HUB SP", eta: "Hoje, 22:30", obs: "Cross-docking Ativo", local: "HUB SP-01 • Cross-docking", dest: "Estruturas Minas Gerais S.A.", bairro: "Cidade Industrial", vols: 180, kg: 9600, dias: -1 },
    { cte: "893970", nf: "049.162", cidade: "Joinville", uf: "SC", mod: "Fracionada B2B", status: "entrega", rotulo: "Saiu p/ Entrega", eta: "Hoje, 17:10", hoje: true, obs: "Motorista: Carlos E.", local: "Distrito Industrial • Joinville", dest: "Compressores Joinville Ltda", bairro: "Distrito Industrial", vols: 26, kg: 870, dias: -1 },
    { cte: "893910", nf: "049.140", cidade: "Caxias do Sul", uf: "RS", mod: "Carga Pesada", status: "transito", rotulo: "Em Trânsito BR-116", eta: "Amanhã, 14:00", obs: "Sem retenções", local: "BR-116 KM 84 • Campina Grande do Sul (PR)", dest: "Serra Gaúcha Implementos", bairro: "Distrito Industrial", vols: 140, kg: 11200, dias: -1 },
    { cte: "893892", nf: "049.133", cidade: "Florianópolis", uf: "SC", mod: "Express 24h", status: "transito", rotulo: "Em Trânsito BR-101", eta: "Hoje, 19:20", hoje: true, obs: "Pedágio Palhoça OK", local: "BR-101 KM 216 • Palhoça (SC)", dest: "Hidráulica Floripa Comércio", bairro: "Saco Grande", vols: 18, kg: 460, dias: -1 },
    { cte: "893877", nf: "049.127", cidade: "Ribeirão Preto", uf: "SP", mod: "Fracionada B2B", status: "entrega", rotulo: "Saiu p/ Entrega", eta: "Hoje, 16:05", hoje: true, obs: "Motorista: Ana P.", local: "Av. Pres. Vargas • Ribeirão Preto", dest: "Agroindustrial Mogiana", bairro: "Jardim Califórnia", vols: 40, kg: 1520, dias: -1 },
    { cte: "893861", nf: "049.120", cidade: "Londrina", uf: "PR", mod: "Lotação Fechada", status: "transito", rotulo: "Em Trânsito BR-369", eta: "Amanhã, 08:30", obs: "Sem retenções", local: "BR-369 KM 140 • Ourinhos (SP)", dest: "Agro Peças Londrina Ltda", bairro: "Gleba Palhano", vols: 210, kg: 12400, dias: -1 },
    { cte: "893850", nf: "049.114", cidade: "Rio de Janeiro", uf: "RJ", mod: "Express 24h", status: "hub", rotulo: "Transferência HUB RJ", eta: "Amanhã, 10:15", obs: "Cross-docking Ativo", local: "HUB RJ-02 • Cross-docking", dest: "Fluminense Válvulas Industriais", bairro: "Caju", vols: 22, kg: 690, dias: -1 },
    { cte: "893842", nf: "049.109", cidade: "Uberlândia", uf: "MG", mod: "Carga Pesada", status: "transito", rotulo: "Em Trânsito BR-050", eta: "Amanhã, 16:40", obs: "Escolta liberada", local: "BR-050 KM 32 • Delta (MG)", dest: "Triângulo Siderurgia", bairro: "Distrito Industrial", vols: 96, kg: 14800, dias: -2 },
    { cte: "893831", nf: "049.101", cidade: "Blumenau", uf: "SC", mod: "Fracionada B2B", status: "transito", rotulo: "Em Trânsito BR-470", eta: "Amanhã, 11:20", obs: "Sem retenções", local: "BR-470 KM 18 • Navegantes (SC)", dest: "Têxtil Vale do Itajaí", bairro: "Itoupava", vols: 64, kg: 2980, dias: -1 },
    { cte: "893825", nf: "049.098", cidade: "São José dos Campos", uf: "SP", mod: "Express 24h", status: "entrega", rotulo: "Saiu p/ Entrega", eta: "Hoje, 14:50", hoje: true, obs: "Motorista: Rafael T.", local: "Via Dutra KM 147 • São José dos Campos", dest: "Aeroparts Vale do Paraíba", bairro: "Eugênio de Melo", vols: 12, kg: 340, dias: -1 },
    { cte: "893818", nf: "049.092", cidade: "Maringá", uf: "PR", mod: "Fracionada B2B", status: "coleta", rotulo: "Aguardando Coleta", eta: "Amanhã, 18:00", obs: "Janela 13:00–15:00", local: "Planta Ind. ABC • Campinas (SP)", dest: "Ortomed Distribuidora", bairro: "Zona 7", vols: 10, kg: 260, dias: 0 },
    { cte: "893806", nf: "049.087", cidade: "Pelotas", uf: "RS", mod: "Lotação Fechada", status: "transito", rotulo: "Em Trânsito BR-116", eta: "Em 2 dias, 09:30", obs: "Sem retenções", local: "BR-116 KM 230 • Mafra (SC)", dest: "Pelotas Máquinas Agrícolas", bairro: "Fragata", vols: 150, kg: 10200, dias: -2 },
    { cte: "893799", nf: "049.081", cidade: "Juiz de Fora", uf: "MG", mod: "Fracionada B2B", status: "hub", rotulo: "Transferência HUB SP", eta: "Amanhã, 20:10", obs: "Cross-docking Ativo", local: "HUB SP-01 • Cross-docking", dest: "Mantiqueira Ferragens", bairro: "Benfica", vols: 30, kg: 1100, dias: -1 },
    { cte: "893785", nf: "049.074", cidade: "Chapecó", uf: "SC", mod: "Carga Pesada", status: "transito", rotulo: "Em Trânsito BR-282", eta: "Em 2 dias, 13:00", obs: "Balança Lages OK", local: "BR-282 KM 221 • Lages (SC)", dest: "Oeste Catarinense Agroindústria", bairro: "Efapi", vols: 120, kg: 13500, dias: -2 },
    { cte: "893771", nf: "049.066", cidade: "Santos", uf: "SP", mod: "Express 24h", status: "entrega", rotulo: "Saiu p/ Entrega", eta: "Hoje, 18:25", hoje: true, obs: "Motorista: Diego M.", local: "Av. Portuária • Santos", dest: "Construtora Atlântica S.A.", bairro: "Alemoa", vols: 20, kg: 780, dias: -1 },
    { cte: "893760", nf: "049.059", cidade: "Ponta Grossa", uf: "PR", mod: "Fracionada B2B", status: "transito", rotulo: "Em Trânsito BR-376", eta: "Amanhã, 12:45", obs: "Sem retenções", local: "BR-376 KM 503 • Tibagi (PR)", dest: "Metalúrgica Paraná Aços", bairro: "Distrito Industrial", vols: 44, kg: 1960, dias: -1 },
  ];

  // completa os campos que a tela de Manifestos usa (série, chave, pedido, despacho…)
  LISTA.forEach((m, i) => {
    m.serie = "Série 1";
    m.chave = `3524 ${dois(dia(m.dias).getMonth() + 1)}11 ${m.cte.slice(0, 4)} ${m.cte.slice(2)}`.slice(0, 19);
    m.pedido = `#ORD-${m.cte.slice(1)}-${m.uf}`;
    m.hub = i % 3 === 2 ? "Hub Campinas" : "Hub SP-01";
    m.despacho = m.dias === 0 ? "Hoje" : longa(m.dias);
    m.despachoHora = m.status === "coleta" ? m.obs : `${dois(6 + (i % 12))}:${i % 2 ? "30" : "10"} (${m.hub})`;
    m.modTipo = tipoDaModalidade(m.mod);
    m.prev = m.eta;
    m.prevNota = m.obs;
  });

  /* ---------- 2) cargas da gestão (entregues, ocorrências, coletas…) ---------- */
  const CARGAS = [
    {
      cte: "0089241", serie: "Série 1", chave: "5224 0419 8831 0029", nf: "457891", vols: 48, kg: 1420,
      dest: "Distribuidora Sulmetais Ltda", cidade: "Curitiba", uf: "PR", bairro: "Polo CIC", pedido: "#ORD-99120-PR",
      dias: -4, despacho: longa(-4), despachoHora: "06:40 (Hub SP-01)", hub: "Hub SP-01",
      mod: "Lotação Dedicada", modTipo: "lotacao", status: "entregue", rotulo: "Entregue c/ POD",
      prev: longa(-3), prevNota: "Entregue 14:28", eta: `Entregue em ${ddmm(-3)}, 14:28`, obs: "Comprovante digital (POD) autenticado", local: "Polo CIC • Doca 03",
      pod: { recebedor: "Marcos Vinícius de Abreu", doc: "28.199.304-X", carimbo: `${dataNum(-3)} às 14:28:11`, lat: -25.502941, lng: -49.32481, raio: 4, local: "Curitiba / PR • Polo CIC - Doca 03", registro: "#VL-772910", entregador: "Roberto Silva", conferente: "Carlos Mendes" },
    },
    {
      cte: "0089304", serie: "Série 1", chave: "3524 0511 7720 0019", nf: "458012", vols: 120, kg: 4890,
      dest: "Eletromecânica Joinville S.A.", cidade: "Joinville", uf: "SC", bairro: "Distrito Industrial", pedido: "#ORD-99155-SC",
      dias: -3, despacho: longa(-3), despachoHora: "19:15 (Hub SP-01)", hub: "Hub SP-01",
      mod: "Carga Fracionada", modTipo: "fracionada", status: "transito", rotulo: "Em Trânsito (BR-101)",
      prev: "Hoje, 17:40", prevNota: "Previsão de chegada", eta: "Hoje, 17:40", obs: "Posto Fiscal Garuva OK", local: "BR-101 KM 34 • Garuva (SC)",
    },
    {
      cte: "0089115", serie: "Série 2", chave: "4124 0519 2200 4821", nf: "457640", vols: 14, kg: 620,
      dest: "Montagens Industriais Rio Preto", cidade: "S. José do Rio Preto", uf: "SP", bairro: "Distrito Industrial", pedido: "#ORD-98842-RP",
      dias: -5, despacho: longa(-5), despachoHora: "10:00 (Hub Campinas)", hub: "Hub Campinas",
      mod: "Expresso Rodoviário", modTipo: "expresso", status: "ocorrencia", rotulo: "Doca Fechada (Reentrega)",
      prev: "Reentrega amanhã", prevNota: `1ª tentativa ${curta(-1)}`, eta: "Reentrega amanhã", obs: `Doca fechada na 1ª tentativa (${curta(-1)})`, local: "Base Rio Preto • Doca 2",
    },
    {
      cte: "0088990", serie: "Série 1", chave: "3524 0501 9912 3445", nf: "456988", vols: 320, kg: 8100,
      dest: "Usimetal S/A Mineração", cidade: "Belo Horizonte", uf: "MG", bairro: "Hub Contagem", pedido: "#ORD-97551-MG",
      dias: -7, despacho: longa(-7), despachoHora: "21:00 (Hub Paulínia)", hub: "Hub Paulínia",
      mod: "Lotação Dedicada", modTipo: "lotacao", status: "entregue", rotulo: "Entregue c/ POD",
      prev: longa(-5), prevNota: "Entregue 09:12", eta: `Entregue em ${ddmm(-5)}, 09:12`, obs: "Comprovante digital (POD) autenticado", local: "CD Usimetal • Doca 07",
      pod: { recebedor: "Juliana Costa Ramos", doc: "MG-14.552.870", carimbo: `${dataNum(-5)} às 09:12:47`, lat: -19.9317, lng: -44.0536, raio: 6, local: "Contagem / MG • CD Usimetal - Doca 07", registro: "#VL-771844", entregador: "Anderson Lima", conferente: "Juliana Ramos" },
    },
    {
      cte: "0089332", serie: "Minuta", chave: "3524 0520 9011 8832", nf: "458105", vols: 60, kg: 2100,
      dest: "TecnoSteel Equipamentos Brasil", cidade: "Porto Alegre", uf: "RS", bairro: "4º Distrito", pedido: "#ORD-99210-RS",
      dias: 0, despacho: "Hoje", despachoHora: "Janela das 14h às 18h", hub: "Hub SP-01",
      mod: "Lotação Dedicada", modTipo: "lotacao", status: "coleta", rotulo: "Aguardando Coleta",
      prev: longa(3), prevNota: "SLA 72h", eta: longa(3), obs: "Janela de coleta 14h–18h", local: "Planta Ind. ABC • Campinas (SP)",
    },
    {
      cte: "0089287", serie: "Série 1", chave: "3524 0510 4410 7765", nf: "457902", vols: 36, kg: 940,
      dest: "Agro Peças Londrina Ltda", cidade: "Londrina", uf: "PR", bairro: "Gleba Palhano", pedido: "#ORD-99133-PR",
      dias: -4, despacho: longa(-4), despachoHora: "14:10 (Hub SP-01)", hub: "Hub SP-01",
      mod: "Carga Fracionada", modTipo: "fracionada", status: "entregue", rotulo: "Entregue c/ POD",
      prev: longa(-2), prevNota: "Entregue 10:05", eta: `Entregue em ${ddmm(-2)}, 10:05`, obs: "Comprovante digital (POD) autenticado", local: "Gleba Palhano • Portaria 1",
      pod: { recebedor: "Paulo Henrique Duarte", doc: "34.118.902-7", carimbo: `${dataNum(-2)} às 10:05:33`, lat: -23.3045, lng: -51.1696, raio: 5, local: "Londrina / PR • Gleba Palhano - Portaria 1", registro: "#VL-772233", entregador: "Marcelo Souza", conferente: "Paulo Duarte" },
    },
    {
      cte: "0089298", serie: "Série 1", chave: "3524 0512 6620 1180", nf: "457955", vols: 210, kg: 6350,
      dest: "Vale Sul Laminados S.A.", cidade: "Caxias do Sul", uf: "RS", bairro: "Distrito Industrial", pedido: "#ORD-99148-RS",
      dias: -3, despacho: longa(-3), despachoHora: "08:30 (Hub Paulínia)", hub: "Hub Paulínia",
      mod: "Lotação Dedicada", modTipo: "lotacao", status: "transito", rotulo: "Em Trânsito (BR-116)",
      prev: "Amanhã, 11:00", prevNota: "Previsão de chegada", eta: "Amanhã, 11:00", obs: "Sem retenções", local: "BR-116 KM 84 • Campina Grande do Sul (PR)",
    },
    {
      cte: "0089250", serie: "Série 1", chave: "3524 0509 1180 2241", nf: "457866", vols: 22, kg: 410,
      dest: "Hidráulica Floripa Comércio", cidade: "Florianópolis", uf: "SC", bairro: "Saco Grande", pedido: "#ORD-99126-SC",
      dias: -4, despacho: longa(-4), despachoHora: "11:45 (Hub SP-01)", hub: "Hub SP-01",
      mod: "Expresso Rodoviário", modTipo: "expresso", status: "entregue", rotulo: "Entregue c/ POD",
      prev: longa(-3), prevNota: "Entregue 16:52", eta: `Entregue em ${ddmm(-3)}, 16:52`, obs: "Comprovante digital (POD) autenticado", local: "Saco Grande • Recebimento",
      pod: { recebedor: "Fernanda Lopes Martins", doc: "6.552.019", carimbo: `${dataNum(-3)} às 16:52:08`, lat: -27.5536, lng: -48.4981, raio: 3, local: "Florianópolis / SC • Saco Grande - Recebimento", registro: "#VL-772871", entregador: "Thiago Ramos", conferente: "Fernanda Martins" },
    },
    {
      cte: "0089266", serie: "Série 2", chave: "4124 0511 3307 9954", nf: "457881", vols: 8, kg: 180,
      dest: "Ortomed Distribuidora", cidade: "Maringá", uf: "PR", bairro: "Zona 7", pedido: "#ORD-99131-PR",
      dias: -4, despacho: longa(-4), despachoHora: "16:20 (Hub Campinas)", hub: "Hub Campinas",
      mod: "Expresso Rodoviário", modTipo: "expresso", status: "ocorrencia", rotulo: "Destinatário Ausente",
      prev: "Reentrega amanhã", prevNota: "Agendada c/ cliente", eta: "Reentrega amanhã", obs: "Destinatário ausente na 1ª tentativa", local: "Base Maringá • Doca 1",
    },
    {
      cte: "0089319", serie: "Série 1", chave: "3524 0518 8890 4410", nf: "458077", vols: 75, kg: 2980,
      dest: "Metalúrgica Paraná Aços", cidade: "Ponta Grossa", uf: "PR", bairro: "Distrito Industrial", pedido: "#ORD-99188-PR",
      dias: -2, despacho: longa(-2), despachoHora: "07:15 (Hub SP-01)", hub: "Hub SP-01",
      mod: "Carga Fracionada", modTipo: "fracionada", status: "transito", rotulo: "Em Trânsito (BR-376)",
      prev: "Hoje, 19:30", prevNota: "Previsão de chegada", eta: "Hoje, 19:30", obs: "Sem retenções", local: "BR-376 KM 503 • Tibagi (PR)",
    },
    {
      cte: "0089201", serie: "Série 1", chave: "3524 0505 7712 0036", nf: "457712", vols: 140, kg: 5220,
      dest: "Construtora Atlântica S.A.", cidade: "Santos", uf: "SP", bairro: "Alemoa", pedido: "#ORD-99098-SP",
      dias: -5, despacho: longa(-5), despachoHora: "05:50 (Hub SP-01)", hub: "Hub SP-01",
      mod: "Lotação Dedicada", modTipo: "lotacao", status: "entregue", rotulo: "Entregue c/ POD",
      prev: longa(-5), prevNota: "Entregue 15:40", eta: `Entregue em ${ddmm(-5)}, 15:40`, obs: "Comprovante digital (POD) autenticado", local: "Alemoa • Pátio 4",
      pod: { recebedor: "Ricardo Almeida Prado", doc: "41.220.775-2", carimbo: `${dataNum(-5)} às 15:40:19`, lat: -23.9318, lng: -46.3505, raio: 8, local: "Santos / SP • Alemoa - Pátio 4", registro: "#VL-771992", entregador: "Diego Moraes", conferente: "Ricardo Prado" },
    },
    {
      cte: "0089340", serie: "Minuta", chave: "3524 0521 2219 6604", nf: "458130", vols: 18, kg: 540,
      dest: "Química Fina Paulínia", cidade: "Paulínia", uf: "SP", bairro: "Polo Petroquímico", pedido: "#ORD-99230-SP",
      dias: 0, despacho: "Hoje", despachoHora: "Janela das 9h às 12h", hub: "Hub Campinas",
      mod: "Carga Fracionada", modTipo: "fracionada", status: "coleta", rotulo: "Aguardando Coleta",
      prev: longa(2), prevNota: "SLA 48h", eta: longa(2), obs: "Janela de coleta 9h–12h", local: "Planta Ind. ABC • Campinas (SP)",
    },
    {
      // viagem longa com várias ocorrências — mostra o histórico em rolagem (rastreio)
      cte: "0089377", serie: "Série 1", chave: "3524 0522 4471 9908", nf: "458201", vols: 96, kg: 7340,
      dest: "Norte Atacadista de Ferragens", cidade: "Belém", uf: "PA", bairro: "Distrito de Icoaraci", pedido: "#ORD-99251-PA",
      dias: -8, despacho: longa(-8), despachoHora: "22:10 (Hub Paulínia)", hub: "Hub Paulínia",
      mod: "Lotação Dedicada", modTipo: "lotacao", status: "ocorrencia", rotulo: "Recebimento Fechado",
      prev: `Reentrega ${curta(1)}`, prevNota: "3ª tentativa agendada", eta: `Reentrega ${curta(1)}, 08:00`,
      obs: "Recebimento fechado na 2ª tentativa", local: "Base Belém • Doca 5",
      // histórico próprio (mais recente primeiro). tipo "ocorrencia" = ícone de alerta
      eventos: [
        { titulo: "Ocorrência: Recebimento fechado (2ª tentativa)", local: "Base Belém • Doca 5 (PA)", texto: `Portaria informou expediente encerrado. 3ª tentativa agendada com o cliente para ${ddmm(1)} às 08:00.`, quando: `${ddmm(0)} 17:40`, tipo: "ocorrencia" },
        { titulo: "Saiu para entrega (2ª tentativa)", local: "Base Belém (PA)", texto: "Carga roteirizada com prioridade e motorista dedicado.", quando: `${ddmm(0)} 13:15` },
        { titulo: "Ocorrência: Divergência de endereço na NF-e", local: "Distrito de Icoaraci • Belém (PA)", texto: "Número do galpão divergente na NF-e. Endereço correto confirmado com o cliente por telefone.", quando: `${ddmm(-1)} 16:05`, tipo: "ocorrencia" },
        { titulo: "Saiu para entrega (1ª tentativa)", local: "Base Belém (PA)", texto: "Motorista: Jefferson A. • Placa QTA-4G21.", quando: `${ddmm(-1)} 09:30` },
        { titulo: "Chegada à base de destino", local: "Belém (PA)", texto: "Carga conferida, sem avarias, e roteirizada para a entrega final.", quando: `${ddmm(-2)} 22:48` },
        { titulo: "Ocorrência: Retenção na barreira fiscal", local: "Posto Fiscal de Imperatriz (MA)", texto: "Conferência documental da SEFAZ-MA. Carga liberada após 3h40 sem pendências.", quando: `${ddmm(-3)} 14:20`, tipo: "ocorrencia" },
        { titulo: "Em trânsito", local: "BR-010 KM 1.256 • Imperatriz (MA)", texto: "Telemetria normal, velocidade média de 72 km/h.", quando: `${ddmm(-3)} 06:10` },
        { titulo: "Ocorrência: Desvio por obras na pista", local: "BR-153 KM 412 • Uruaçu (GO)", texto: "Pista interditada pelo DNIT. Rota alternativa autorizada pela torre de controle (+46 km).", quando: `${ddmm(-4)} 11:35`, tipo: "ocorrencia" },
        { titulo: "Parada obrigatória de descanso", local: "Anápolis (GO)", texto: "Descanso do motorista conforme a Lei 13.103 (11h). Carga monitorada no pátio.", quando: `${ddmm(-5)} 21:00` },
        { titulo: "Em trânsito", local: "BR-050 KM 32 • Delta (MG)", texto: "Sem retenções. Telemetria e sensores de baú normais.", quando: `${ddmm(-5)} 08:45` },
        { titulo: "Saída do centro de distribuição", local: "Paulínia (Hub Paulínia)", texto: "Carga lacrada (lacre nº 448210) e liberada para a viagem.", quando: `${ddmm(-7)} 05:30` },
        { titulo: "Carga recebida no hub", local: "Paulínia (Hub Paulínia)", texto: "Conferência de peso e cubagem finalizada no centro de distribuição.", quando: `${ddmm(-8)} 23:15` },
        { titulo: "Coleta realizada", local: "Ind. ABC • Paulínia • SP", texto: "Mercadoria da NF 458201 coletada e integrada à operação.", quando: `${ddmm(-8)} 18:40` },
      ],
    },
  ];

  /* ---------- 3) entregas anteriores do período (todas com canhoto/POD) ----------
     São os mesmos canhotos do "Repositório de Canhotos" da tela de Faturas. */
  const HISTORICO = [
    { cte: "0088402", nf: "456402", dest: "Mendes Usinagem de Precisão", cidade: "Campinas", uf: "SP", bairro: "Techno Park", mod: "Carga Fracionada", vols: 16, kg: 520, d: -6, hora: "14:38:12", recebedor: "Carlos Eduardo Mendes de Oliveira", doc: "RG 28.910.442-X SP", lat: -22.9056, lng: -47.0608 },
    { cte: "0088398", nf: "456398", dest: "Paulista Componentes Elétricos", cidade: "São Paulo", uf: "SP", bairro: "Barra Funda", mod: "Expresso Rodoviário", vols: 9, kg: 210, d: -7, hora: "11:15:40", recebedor: "Mariana Fagundes Guimarães", doc: "CPF ***.482.908-**", lat: -23.5505, lng: -46.6333 },
    { cte: "0088370", nf: "456370", dest: "Jundiaí Embalagens Industriais", cidade: "Jundiaí", uf: "SP", bairro: "Distrito Industrial", mod: "Carga Fracionada", vols: 34, kg: 1240, d: -8, hora: "16:52:03", recebedor: "Roberto Alencar (Almoxarifado)", doc: "Matrícula Funcional nº 4491", lat: -23.1857, lng: -46.8978 },
    { cte: "0088355", nf: "456355", dest: "Distribuidora Sulmetais Ltda", cidade: "Curitiba", uf: "PR", bairro: "Polo CIC", mod: "Lotação Dedicada", vols: 88, kg: 6100, d: -9, hora: "10:04:51", recebedor: "Juliana Prado Siqueira", doc: "RG 41.220.118-3 SP", lat: -25.4284, lng: -49.2733 },
    { cte: "0088341", nf: "456341", dest: "Compressores Joinville Ltda", cidade: "Joinville", uf: "SC", bairro: "Distrito Industrial", mod: "Carga Fracionada", vols: 28, kg: 960, d: -10, hora: "15:27:09", recebedor: "Anderson Luiz Tavares", doc: "CPF ***.117.640-**", lat: -26.3045, lng: -48.8487 },
    { cte: "0088322", nf: "456322", dest: "Agroindustrial Mogiana", cidade: "Ribeirão Preto", uf: "SP", bairro: "Jardim Califórnia", mod: "Expresso Rodoviário", vols: 12, kg: 380, d: -13, hora: "09:41:33", recebedor: "Patrícia Nogueira (Recebimento)", doc: "Matrícula Funcional nº 1187", lat: -21.1775, lng: -47.8103 },
    { cte: "0088317", nf: "456317", dest: "Aeroparts Vale do Paraíba", cidade: "São José dos Campos", uf: "SP", bairro: "Eugênio de Melo", mod: "Expresso Rodoviário", vols: 6, kg: 150, d: -14, hora: "13:12:45", recebedor: "Fábio Henrique Costa", doc: "RG 19.554.301-7 SP", lat: -23.1791, lng: -45.8872 },
    { cte: "0088304", nf: "456304", dest: "Gaúcha Chapas e Perfis", cidade: "Porto Alegre", uf: "RS", bairro: "Navegantes", mod: "Lotação Dedicada", vols: 110, kg: 8800, d: -15, hora: "17:55:20", recebedor: "Sandra Regina Lopes", doc: "CPF ***.903.215-**", lat: -30.0346, lng: -51.2177 },
    { cte: "0088296", nf: "456296", dest: "Estruturas Minas Gerais S.A.", cidade: "Belo Horizonte", uf: "MG", bairro: "Cidade Industrial", mod: "Lotação Dedicada", vols: 140, kg: 9900, d: -16, hora: "08:47:16", recebedor: "Marcelo Antunes Ribeiro", doc: "Matrícula Funcional nº 2210", lat: -19.9167, lng: -43.9345 },
  ].map((h, i) => {
    const hm = h.hora.slice(0, 5);
    return {
      cte: h.cte, serie: "Série 1", chave: `3524 ${dois(dia(h.d).getMonth() + 1)}${dois(dia(h.d).getDate())} ${h.cte.slice(0, 4)} ${h.cte.slice(3)}`.slice(0, 19),
      nf: h.nf, vols: h.vols, kg: h.kg, dest: h.dest, cidade: h.cidade, uf: h.uf, bairro: h.bairro, pedido: `#ORD-${h.cte.slice(2)}-${h.uf}`,
      dias: h.d - 1, despacho: longa(h.d - 1), despachoHora: `${dois(6 + (i % 4))}:20 (Hub SP-01)`, hub: "Hub SP-01",
      mod: h.mod, modTipo: tipoDaModalidade(h.mod), status: "entregue", rotulo: "Entregue c/ POD",
      prev: longa(h.d), prevNota: `Entregue ${hm}`, eta: `Entregue em ${ddmm(h.d)}, ${hm}`, obs: "Comprovante digital (POD) autenticado", local: `${h.bairro} • Recebimento`,
      pod: { recebedor: h.recebedor, doc: h.doc, carimbo: `${dataNum(h.d)} às ${h.hora}`, lat: h.lat, lng: h.lng, raio: 3 + (i % 5), local: `${h.cidade} / ${h.uf} • ${h.bairro}`, registro: `#VL-${h.cte.slice(1)}`, entregador: "Equipe VelozLog", conferente: h.recebedor.split(" (")[0] },
    };
  });

  /* ---------- 4) pedidos de entrega gerados pelo cliente na "Simulação de Frete B2B" ----------
     Guardados no navegador. Viram remessas normais (código VLZ-{CT-e}-{UF}), aguardando coleta. */
  const CHAVE_PEDIDOS = "velozlog:pedidos";
  function lerPedidos() {
    try {
      const l = JSON.parse(localStorage.getItem(CHAVE_PEDIDOS) || "[]");
      return Array.isArray(l) ? l : [];
    } catch {
      return [];
    }
  }
  function pedidoParaManifesto(p) {
    const d = Math.round((new Date(p.criada).setHours(0, 0, 0, 0) - HOJE.getTime()) / 86400000);
    return {
      cte: p.cte, nf: "A vincular", serie: "Minuta", chave: "Aguardando emissão do CT-e",
      pedido: `#ORD-${p.cte.slice(1)}-${p.destino.uf}`,
      cidade: p.destino.cidade, uf: p.destino.uf, bairro: `CEP ${p.destino.cep}`, dest: "Destinatário da simulação",
      vols: p.vols, kg: p.kg, dias: d, despacho: d === 0 ? "Hoje" : longa(d), despachoHora: "Coleta em alocação", hub: "Hub SP-01",
      origemInfo: { nome: `${p.origem.cidade} (${p.origem.uf})`, sub: `Ind. ABC • ${p.origem.cidade} • ${p.origem.uf}`, uf: p.origem.uf },
      mod: p.modalidade, modTipo: p.modTipo || tipoDaModalidade(p.modalidade),
      status: "coleta", rotulo: "Aguardando Coleta",
      eta: p.prazo, prev: p.prazo, prevNota: "Prazo simulado",
      obs: "Pedido gerado na simulação B2B", local: `Coleta em ${p.origem.cidade} (${p.origem.uf})`,
      doPortal: true, // gerado pelo cliente (não entra nas faturas já fechadas)
      simulacao: { cotacao: p.cotacao, valor: p.valor, pagamento: p.pagamento, veiculo: p.veiculo },
    };
  }
  const PEDIDOS = lerPedidos().map(pedidoParaManifesto);

  // próximo número de CT-e livre: remessas, pedidos da simulação e coletas para envio (VLZ-…)
  function proximoCte() {
    const numeros = [
      ...LISTA.map((x) => x.cte),
      ...lerPedidos().map((x) => x.cte),
      ...coletasSolicitadas().filter((c) => /^VLZ/.test(c.protocolo)).map((c) => c.protocolo.split("-")[1]),
    ];
    return String(numeros.reduce((m, n) => Math.max(m, parseInt(n, 10) || 0), 0) + 1);
  }
  // coleta para envio: código de rastreio VLZ-{CT-e}-{UF da planta}
  const novoCodigoColeta = (uf = "SP") => `VLZ-${proximoCte()}-${uf}`;

  /* ---------- 5) MODO BANCO (Supabase) ----------
     Logado pelo banco: as listas vêm da cópia que o /js/banco.js guarda na sessão
     ("velozlog:banco"). Sem ela (visitante ou demonstração), valem as listas acima. */
  const BANCO = (() => {
    try {
      const sessao = JSON.parse(sessionStorage.getItem("velozlog:sessao") || "null");
      if (!sessao) return null;
      const c = JSON.parse(sessionStorage.getItem("velozlog:banco") || "null");
      if (c && c.dados && Array.isArray(c.dados.remessas)) return c.dados;
      // logado pelo banco, mas os dados ainda não chegaram: portal VAZIO (o banco.js tenta de
      // novo e recarrega) — nunca as cargas de demonstração como se fossem do cliente
      if (sessao.perfil)
        return { perfil: sessao.perfil, empresa: null, remessas: [], coletas: [], eventos: [], comprovantes: [], ocorrencias: [], andamentos: [], veiculos: [], motoristas: [] };
      return null;
    } catch {
      return null;
    }
  })();
  const MODO_BANCO = !!BANCO;

  const ROTULOS = {
    coleta: "Aguardando Coleta",
    hub: "No Hub (cross-docking)",
    transito: "Em Trânsito",
    entrega: "Saiu p/ Entrega",
    ocorrencia: "Ocorrência na Entrega",
    entregue: "Entregue",
    cancelado: "Cancelado",
  };
  const horaMin = (d) => `${dois(d.getHours())}:${dois(d.getMinutes())}`;
  const diasDeHoje = (d) => Math.round((new Date(d).setHours(0, 0, 0, 0) - HOJE.getTime()) / 86400000);
  // "Hoje, 15:45" · "Amanhã, 09:00" · "Ontem, 10:10" · "03/12, 18:00"
  function quandoTexto(iso) {
    const d = new Date(iso);
    const n = diasDeHoje(d);
    const dia = n === 0 ? "Hoje" : n === 1 ? "Amanhã" : n === -1 ? "Ontem" : `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
    return `${dia}, ${horaMin(d)}`;
  }

  /* ---------- ANDAMENTO DAS CARGAS (lançado pela equipe VelozLog) ----------
     Mesmas etapas e mesma ordem do banco (supabase/06-andamento-das-cargas.sql).
     campos: o que a janela "Lançar ocorrência" pede em cada etapa. */
  const ETAPAS = {
    pedido: {
      pedido_registrado: { titulo: "Pedido registrado", proximas: ["aguardando_nf", "nf_emitida"] },
      aguardando_nf: { titulo: "Aguardando NF-e", proximas: ["nf_emitida"] },
      nf_emitida: { titulo: "NF-e emitida", proximas: ["veiculo_selecionado"], campos: ["nf"] },
      veiculo_selecionado: { titulo: "Veículo selecionado", proximas: ["em_rota_coleta"], campos: ["veiculo", "motorista"] },
      em_rota_coleta: { titulo: "Em rota para coleta", proximas: ["coletado"] },
      coletado: { titulo: "Coletado", proximas: ["recebido_cd"] },
      recebido_cd: { titulo: "Recebido no CD", proximas: ["aguardando_despacho"] },
      aguardando_despacho: { titulo: "Aguardando despacho", proximas: ["despachado"] },
      despachado: { titulo: "Despachado", proximas: ["em_transito"] },
      em_transito: { titulo: "Em trânsito", proximas: ["chegada_base"] },
      chegada_base: { titulo: "Chegada à base de destino", proximas: ["saiu_entrega"] },
      saiu_entrega: { titulo: "Saiu para entrega", proximas: ["entregue"] },
      entregue: { titulo: "Entregue", proximas: [], campos: ["recebedor", "doc"] },
      cancelado: { titulo: "Pedido cancelado", proximas: [] }, // enviado pelo ERP do cliente (API)
    },
    devolucao: {
      devolucao_solicitada: { titulo: "Devolução solicitada", proximas: ["aguardando_nf_dev", "nf_dev_emitida"] },
      aguardando_nf_dev: { titulo: "Aguardando NF de devolução", proximas: ["nf_dev_emitida"] },
      nf_dev_emitida: { titulo: "NF de devolução emitida", proximas: ["veiculo_selecionado"], campos: ["nf"] },
      veiculo_selecionado: { titulo: "Veículo selecionado", proximas: ["em_rota_coleta"], campos: ["veiculo", "motorista"] },
      em_rota_coleta: { titulo: "Em rota para coleta", proximas: ["coletado"] },
      coletado: { titulo: "Mercadoria coletada", proximas: ["em_transito_cd"] },
      em_transito_cd: { titulo: "Em trânsito para o CD", proximas: ["recebido_cd"] },
      recebido_cd: { titulo: "Recebida no CD", proximas: [] },
    },
  };
  // andamento do banco → evento da linha do tempo do rastreio (horário real)
  function eventoDoAndamento(a) {
    const d = new Date(a.ocorrido_em);
    return { titulo: a.titulo, local: a.local || "", texto: a.obs || "", quando: `${dois(d.getDate())}/${dois(d.getMonth() + 1)} ${horaMin(d)}`, ts: d.getTime(), etapa: a.etapa };
  }
  // linha do tempo: o andamento lançado + as ocorrências (problemas) registradas na carga
  function linhaDoTempo(andamentos, eventos) {
    const ocorrencias = (eventos || []).filter((e) => e.tipo === "ocorrencia" || !andamentos.length);
    return [
      ...andamentos.map(eventoDoAndamento),
      ...ocorrencias.map((e) => {
        const d = new Date(e.ocorrido_em);
        return { titulo: e.titulo, local: e.local || "", texto: e.texto || "", quando: `${dois(d.getDate())}/${dois(d.getMonth() + 1)} ${horaMin(d)}`, ts: d.getTime(), ...(e.tipo === "ocorrencia" ? { tipo: "ocorrencia" } : {}) };
      }),
    ].sort((a, b) => b.ts - a.ts);
  }

  function extrasDoCache(r) {
    if (!BANCO) return {};
    return {
      andamentos: (BANCO.andamentos || []).filter((a) => a.remessa_id === r.id),
      eventos: (BANCO.eventos || []).filter((e) => e.remessa_id === r.id),
      comprovante: (BANCO.comprovantes || []).find((c) => c.remessa_id === r.id) || null,
      empresa: BANCO.empresa ? BANCO.empresa.nome_fantasia || BANCO.empresa.razao_social : "",
    };
  }
  // linha da tabela remessas → carga no formato do site.
  // x: { eventos, comprovante, empresa } — do cache do portal ou do rastreio público
  function remessaDoBanco(r, x = extrasDoCache(r)) {
    const base = r.despachado_em || r.criado_em;
    const dias = diasDeHoje(new Date(base));
    const entregue = r.status === "entregue";
    const comp = entregue ? x.comprovante : null;
    const andamentos = (x.andamentos || []).slice().sort((a, b) => Date.parse(b.ocorrido_em) - Date.parse(a.ocorrido_em));
    const eventos = linhaDoTempo(andamentos, x.eventos);
    const empresa = x.empresa || "";
    const eta = entregue && r.entregue_em
      ? `Entregue em ${quandoTexto(r.entregue_em)}`
      : r.previsao_entrega
        ? quandoTexto(r.previsao_entrega)
        : r.prazo_texto || "A definir";
    const m = {
      id: r.id,
      cte: r.cte_numero,
      serie: /^\d+$/.test(r.cte_serie || "") ? `Série ${r.cte_serie}` : r.cte_serie || "Série 1",
      chave: r.nf_numero ? `NF ${r.nf_numero}` : "Aguardando emissão",
      nf: r.nf_numero || "A vincular",
      pedido: r.pedido || "—",
      cidade: r.cidade_destino,
      uf: r.uf_destino,
      bairro: r.bairro_destino || "",
      dest: r.destinatario,
      vols: r.volumes,
      kg: Number(r.peso_kg),
      dias,
      despacho: r.despachado_em ? (dias === 0 ? "Hoje" : longa(dias)) : "Aguardando coleta",
      despachoHora: r.despachado_em ? `${horaMin(new Date(r.despachado_em))} (Hub SP-01)` : r.observacao || "Coleta em alocação",
      hub: "Hub SP-01",
      origemInfo: { nome: `${r.cidade_origem} (${r.uf_origem})`, sub: [empresa, r.cidade_origem, r.uf_origem].filter(Boolean).join(" • "), uf: r.uf_origem },
      codigoRastreio: r.codigo_rastreio || null,
      mod: r.modalidade,
      modTipo: tipoDaModalidade(r.modalidade),
      status: r.status,
      rotulo: ROTULOS[r.status] || r.status,
      eta,
      prev: entregue && r.entregue_em ? quandoTexto(r.entregue_em) : eta,
      prevNota: r.observacao || (r.prazo_texto ? "Prazo simulado" : ""),
      obs: r.observacao || "",
      local: r.local_atual || "",
      hoje: !entregue && !!r.previsao_entrega && diasDeHoje(new Date(r.previsao_entrega)) === 0,
      doPortal: !entregue, // ainda não faturada (as faturas só listam CT-es entregues)
    };
    if (eventos.length) m.eventos = eventos;
    // andamento: tipo e etapa atual (a janela "Lançar ocorrência" oferece a próxima)
    m.tipoAndamento = "pedido";
    m.etapaAtual = andamentos.length ? andamentos[0].etapa : "pedido_registrado";

    // despachado (e ainda não entregue): previsão de entrega pelos prazos do calculador de frete,
    // contada da coleta. Uma previsão gravada no banco (previsao_entrega) tem prioridade.
    const despachado = andamentos.find((a) => a.etapa === "despachado");
    // antes do despacho NÃO há previsão de entrega (ela nasce no despacho, pelo prazo da modalidade)
    if (!despachado && !entregue && andamentos.length) {
      m.eta = m.prev = "Definida no despacho";
      m.prevNota = (ETAPAS.pedido[m.etapaAtual] || {}).titulo || "Aguardando despacho";
      m.hoje = false;
    }
    if (despachado && !entregue && !r.previsao_entrega) {
      const coletado = andamentos.find((a) => a.etapa === "coletado");
      const regra = regraDaModalidade(r.modalidade);
      const km = kmEntre(r.cidade_origem, r.uf_origem, r.cidade_destino, r.uf_destino);
      const fim = prazoLimite(regra, km, (coletado || despachado).ocorrido_em);
      m.previsaoCalculada = fim.getTime();
      m.eta = m.prev = textoLimite(fim);
      m.prevNota = `Prazo ${NOME_REGRA[regra]} • ~${Math.round(km)} km`;
      m.hoje = diasDeHoje(fim) === 0;
    }
    // cancelado pelo ERP do cliente (antes da coleta): sem previsão e fora do faturamento
    if (r.status === "cancelado") {
      m.eta = m.prev = "Cancelado";
      m.prevNota = "Pedido cancelado pelo cliente";
      m.hoje = false;
      m.doPortal = false;
    }
    m.canal = r.canal || null;
    m.criadoEm = r.criado_em || null;
    m.veiculoId = r.veiculo_id || null; // caminhão ligado (telemetria / histórico do veículo)
    m.entregueEm = r.entregue_em || null; // ocorrências pós-entrega: até 7 dias
    if (comp && comp.recebedor_nome) {
      const d = new Date(comp.recebido_em);
      const coord = comp.latitude != null ? [Number(comp.latitude), Number(comp.longitude)] : COORD[r.cidade_destino] || COORD["São Paulo"];
      m.pod = {
        recebedor: comp.recebedor_nome,
        doc: "Documento protegido (LGPD)",
        carimbo: `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} às ${horaMin(d)}:${dois(d.getSeconds())}`,
        lat: coord[0],
        lng: coord[1],
        raio: 5,
        local: `${r.cidade_destino} / ${r.uf_destino}${r.bairro_destino ? ` • ${r.bairro_destino}` : ""}`,
        registro: `#VL-${r.cte_numero}`,
        entregador: "Equipe VelozLog",
        conferente: comp.recebedor_nome,
      };
    }
    return m;
  }

  // registra um pedido novo e devolve o código de rastreio (próximo CT-e livre da sequência)
  // modo banco: grava pela função solicitar_remessa e devolve uma Promise com o código
  function registrarPedido(dados) {
    if (MODO_BANCO && window.VelozDB && window.VelozDB.configurado)
      return window.VelozDB.solicitarRemessa({
        cidade_origem: dados.origem.cidade,
        uf_origem: dados.origem.uf,
        cidade_destino: dados.destino.cidade,
        uf_destino: dados.destino.uf,
        bairro_destino: dados.destino.cep ? `CEP ${dados.destino.cep}` : null,
        // "Dedicado Expresso / Same-Day" é o mesmo serviço: grava o nome base (lista do banco)
        modalidade: String(dados.modalidade || "").replace(/\s*\/\s*Same-Day$/i, ""),
        volumes: dados.vols,
        peso_kg: dados.kg,
        valor_frete: dados.valorNumero,
        prazo_texto: dados.prazo,
        pedido: dados.cotacao,
        observacao: `Simulação B2B • ${dados.pagamento || "pagamento a definir"}`,
      });
    const salvos = lerPedidos();
    const p = { ...dados, cte: proximoCte(), criada: Date.now() };
    try {
      localStorage.setItem(CHAVE_PEDIDOS, JSON.stringify([p, ...salvos].slice(0, 30)));
    } catch {
      /* sem armazenamento: o pedido vale só nesta visita */
    }
    return codigo(pedidoParaManifesto(p));
  }

  /* ---------- lista única e totais ---------- */
  const TODOS = MODO_BANCO ? BANCO.remessas.map((r) => remessaDoBanco(r)) : [...PEDIDOS, ...LISTA, ...CARGAS, ...HISTORICO];

  // totais de uma lista (padrão: todos). A tela de Manifestos recalcula pelo período.
  function totais(lista = TODOS) {
    const conta = (g) => lista.filter((m) => grupo(m) === g).length;
    const entregas = conta("entregue");
    const comPod = lista.filter((m) => grupo(m) === "entregue" && m.pod).length;
    return {
      envios: lista.length,
      novos: lista.filter((m) => m.dias >= -1).length, // despachados nas últimas 24h
      emRota: conta("transito"),
      entregas,
      pctPod: entregas ? `${Math.round((comPod / entregas) * 100)}%` : "—",
      ocorrencias: conta("ocorrencia"),
      coletas: conta("coleta"),
      saiuEntrega: lista.filter((m) => m.status === "entrega").length,
    };
  }

  // coletas agendadas pelo cliente na tela "Solicitar Coleta" (guardadas no navegador)
  const CHAVE_COLETAS = "velozlog:coletas";
  function coletasSolicitadas() {
    // modo banco: as coletas da empresa (tabela coletas)
    if (MODO_BANCO)
      return (BANCO.coletas || []).map((c) => ({
        protocolo: c.protocolo,
        tipo: c.tipo,
        criada: Date.parse(c.criado_em),
        origem: c.origem,
        doca: c.doca || "—",
        veiculo: c.veiculo || "A definir",
        motorista: c.motorista,
        vol: c.volumes_texto || "—",
        kg: Number(c.peso_kg),
        status: c.status,
        referencia: c.referencia || null,
        destinatario: c.destinatario || null,
        cidadeDestino: c.cidade_destino || null,
        ufDestino: c.uf_destino || null,
        notas: c.notas || null,
        andamentos: (BANCO.andamentos || []).filter((a) => a.coleta_id === c.id),
      }));
    try {
      const lista = JSON.parse(localStorage.getItem(CHAVE_COLETAS) || "[]");
      return Array.isArray(lista) ? lista : [];
    } catch {
      return [];
    }
  }
  // pedidos da simulação B2B gravados antes como coleta (COL-…): agora são remessas VLZ, saem da lista
  try {
    const coletas = coletasSolicitadas();
    const soColetas = coletas.filter((c) => !c.cotacao);
    if (soColetas.length !== coletas.length) localStorage.setItem(CHAVE_COLETAS, JSON.stringify(soColetas));
  } catch {
    /* ignora */
  }

  /* =========================================================
     OCORRÊNCIAS DO CLIENTE (Manifestos & CTEs → Registrar / Tratar)
     Ciclo: análise → (aguardando cliente) → pendência solucionada → nova tentativa:
     despacho → em rota → saiu para entrega → entregue. Desvios: devolução ou cancelamento.
     Cada etapa muda a SITUAÇÃO da carga (ver efetivo()), e com ela o rastreio,
     o card da home, a tabela de Manifestos e a Visão Geral.
     ========================================================= */
  const ESTADOS_OC = {
    analise: { rotulo: "Em análise pela Torre", fase: "aberta", proximos: ["aguardando", "solucionada", "despacho", "devolucao", "cancelada"] },
    aguardando: { rotulo: "Aguardando retorno do cliente", fase: "aberta", proximos: ["solucionada", "devolucao", "cancelada"] },
    solucionada: { rotulo: "Pendência solucionada", fase: "andamento", proximos: ["despacho", "devolucao"] },
    despacho: { rotulo: "Nova tentativa: em despacho", fase: "andamento", proximos: ["rota"] },
    rota: { rotulo: "Nova tentativa: em rota", fase: "andamento", proximos: ["saiu"] },
    saiu: { rotulo: "Nova tentativa: saiu para entrega", fase: "andamento", proximos: ["entregue", "analise"] },
    entregue: { rotulo: "Resolvida • Entregue", fase: "encerrada", proximos: [] },
    devolucao: { rotulo: "Em devolução ao remetente", fase: "andamento", proximos: ["devolvido"] },
    devolvido: { rotulo: "Resolvida • Devolvido ao remetente", fase: "encerrada", proximos: [] },
    cancelada: { rotulo: "Cancelada", fase: "encerrada", proximos: [] },
  };
  // texto de cada ação na janela "Tratar Ocorrência"
  const ACOES_OC = {
    analise: "Nova tentativa sem sucesso (reabrir ocorrência)",
    aguardando: "Aguardar retorno do cliente (pendência com o cliente)",
    solucionada: "Marcar pendência como solucionada",
    despacho: "Colocar para despacho (nova tentativa de entrega)",
    rota: "Carga em rota (nova tentativa)",
    saiu: "Saiu para entrega (nova tentativa)",
    entregue: "Confirmar entrega",
    devolucao: "Devolver ao remetente",
    devolvido: "Confirmar devolução recebida",
    cancelada: "Cancelar ocorrência (registrada por engano)",
  };
  // título do evento no histórico do rastreio
  const EVENTOS_OC = {
    analise: "Ocorrência reaberta: nova tentativa sem sucesso",
    aguardando: "Ocorrência: aguardando retorno do cliente",
    solucionada: "Pendência solucionada",
    despacho: "Nova tentativa: carga em despacho",
    rota: "Nova tentativa: em rota para o destino",
    saiu: "Nova tentativa: saiu para entrega",
    entregue: "Entrega realizada (nova tentativa)",
    devolucao: "Carga em devolução ao remetente",
    devolvido: "Devolvido ao remetente",
    cancelada: "Ocorrência cancelada",
  };

  const CHAVE_OCORRENCIAS = "velozlog:ocorrencias";
  // completa ocorrências antigas (antes do tratamento existir)
  const normalizar = (o) => {
    const estado = ESTADOS_OC[o.estado] ? o.estado : "analise";
    return { ...o, estado, status: ESTADOS_OC[estado].rotulo, historico: Array.isArray(o.historico) ? o.historico : [] };
  };
  // linha da tabela ocorrencias (banco) → ocorrência no formato do site
  const ocorrenciaDoBanco = (r) => ({
    protocolo: r.protocolo,
    cte: r.cte,
    codigo: r.codigo,
    cidade: r.cidade || "",
    uf: r.uf || "",
    tipo: r.tipo,
    quando: r.ocorrido_em,
    volumes: r.volumes,
    descricao: r.descricao || "",
    contato: r.contato || "",
    fotos: r.fotos || 0,
    estado: r.estado,
    historico: Array.isArray(r.historico) ? r.historico : [],
    criada: Date.parse(r.criado_em || r.criada) || Date.now(),
  });
  // modo banco: ocorrências da empresa (cópia da sessão, atualizada a cada gravação)
  const OC_BANCO = MODO_BANCO ? (BANCO.ocorrencias || []).slice() : null;
  // rastreio público: ocorrência vigente da carga consultada (só etapa e horários)
  const OC_PUBLICAS = [];
  function guardarOcBanco() {
    try {
      const c = JSON.parse(sessionStorage.getItem("velozlog:banco") || "null");
      if (c && c.dados) {
        c.dados.ocorrencias = OC_BANCO;
        sessionStorage.setItem("velozlog:banco", JSON.stringify(c));
      }
    } catch {
      /* ignora: vale nesta tela */
    }
  }

  // mais recentes primeiro · cte: só as daquela carga
  function ocorrenciasCliente(cte) {
    let todas;
    if (MODO_BANCO) todas = OC_BANCO.map(ocorrenciaDoBanco).map(normalizar);
    else {
      try {
        const lista = JSON.parse(localStorage.getItem(CHAVE_OCORRENCIAS) || "[]");
        todas = Array.isArray(lista) ? lista.map(normalizar) : [];
      } catch {
        todas = [];
      }
    }
    todas = [...todas, ...OC_PUBLICAS].sort((a, b) => b.criada - a.criada);
    return cte ? todas.filter((o) => o.cte === cte) : todas;
  }
  function gravar(lista, detalhe) {
    localStorage.setItem(CHAVE_OCORRENCIAS, JSON.stringify(lista.slice(0, 50)));
    document.dispatchEvent(new CustomEvent("vl:ocorrencias", { detail: detalhe }));
  }
  // modo banco: troca/insere a linha devolvida pelo banco e avisa as telas
  function aplicarDoBanco(linha) {
    const i = OC_BANCO.findIndex((x) => x.protocolo === linha.protocolo);
    if (i >= 0) OC_BANCO[i] = linha;
    else OC_BANCO.unshift(linha);
    guardarOcBanco();
    const o = normalizar(ocorrenciaDoBanco(linha));
    document.dispatchEvent(new CustomEvent("vl:ocorrencias", { detail: o }));
    return o;
  }
  // registra · modo banco: Promise com a ocorrência (o banco gera o protocolo OCR-…)
  function salvarOcorrencia(o) {
    if (MODO_BANCO && window.VelozDB && window.VelozDB.configurado)
      return window.VelozDB.registrarOcorrencia({
        cte: o.cte,
        codigo: o.codigo,
        cidade: o.cidade,
        uf: o.uf,
        tipo: o.tipo,
        quando: o.quando,
        volumes: o.volumes,
        descricao: o.descricao,
        contato: o.contato,
        fotos: o.fotos,
      }).then(aplicarDoBanco);
    const nova = normalizar({ ...o, estado: "analise", historico: [] });
    gravar([nova, ...ocorrenciasCliente()], nova);
    return nova;
  }
  // tratamento: muda a etapa e guarda no andamento (quem/quando/o quê)
  // modo banco: Promise (o banco só aceita as etapas permitidas)
  function atualizarOcorrencia(protocolo, estado, extra = {}) {
    if (!ESTADOS_OC[estado]) throw new Error("estado inválido: " + estado);
    if (MODO_BANCO && window.VelozDB && window.VelozDB.configurado)
      return window.VelozDB.tratarOcorrencia(protocolo, estado, extra).then(aplicarDoBanco);
    const lista = ocorrenciasCliente();
    const o = lista.find((x) => x.protocolo === protocolo);
    if (!o) throw new Error("ocorrência não encontrada: " + protocolo);
    o.historico.push({ estado, ts: Date.now(), ...extra });
    o.estado = estado;
    o.status = ESTADOS_OC[estado].rotulo;
    gravar(lista, o);
    return o;
  }
  // ocorrência que manda na situação da carga: a mais recente que não foi cancelada
  const ocorrenciaVigente = (cte) => ocorrenciasCliente(cte).find((o) => o.estado !== "cancelada") || null;
  // ainda aberta (em análise / aguardando cliente)?
  const ocorrenciaAberta = (cte) => {
    const o = ocorrenciaVigente(cte);
    return o && ESTADOS_OC[o.estado].fase === "aberta" ? o : null;
  };

  const doisD = (n) => String(n).padStart(2, "0");

  // prazo aproximado da devolução: distância destino → hub de Campinas
  // (linha reta × 1,3 ≈ estrada; ~600 km por dia de viagem + 1 dia de manuseio no hub)
  function prazoDevolucao(m, desde) {
    const [a, b] = [COORD[m.cidade] || COORD["São Paulo"], COORD["Campinas"]];
    const rad = (g) => (g * Math.PI) / 180;
    const h = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
    const km = 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3;
    const dias = 1 + Math.ceil(km / 600);
    const data = new Date(desde);
    data.setDate(data.getDate() + dias);
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const alvo = new Date(data);
    alvo.setHours(0, 0, 0, 0);
    const dif = Math.round((alvo - hoje) / 86400000);
    const ddmmA = `${doisD(data.getDate())}/${doisD(data.getMonth() + 1)}`;
    return dif <= 0 ? "Hoje, até 18:00" : dif === 1 ? "Amanhã, até 18:00" : `Até ${ddmmA}, 18:00`;
  }

  // SITUAÇÃO ATUAL da carga com a ocorrência aplicada (sem ocorrência, a própria carga).
  // .original guarda a carga como veio da operação (o rastreio usa para o histórico).
  function efetivo(m) {
    if (!m || m.original) return m;
    const o = ocorrenciaVigente(m.cte);
    if (!o || ESTADOS_OC[o.estado].fase === "aberta") return m;
    const ult = o.historico[o.historico.length - 1] || {};
    const quando = new Date(ult.ts || o.criada);
    const hm = `${doisD(quando.getHours())}:${doisD(quando.getMinutes())}`;
    const ddmmQ = `${doisD(quando.getDate())}/${doisD(quando.getMonth() + 1)}`;
    const base = { ...m, original: m, ocorrencia: o };
    const podDe = (local, coord) => ({
      recebedor: ult.recebedor || "Recebedor no destino",
      doc: ult.doc || "—",
      carimbo: `${ddmmQ}/${quando.getFullYear()} às ${hm}:${doisD(quando.getSeconds())}`,
      lat: coord[0],
      lng: coord[1],
      raio: 5,
      local,
      registro: `#VL-${m.cte.slice(-6)}R`,
      entregador: "Equipe VelozLog",
      conferente: (ult.recebedor || "").split(" (")[0],
    });
    switch (o.estado) {
      case "solucionada":
        return { ...base, status: "hub", tag: "Pendência solucionada", rotulo: "Pendência solucionada", etapaNome: "Pendência solucionada",
          eta: "Pendência solucionada", prev: "Nova tentativa", prevNota: "Pendência solucionada", obs: "", emTratamento: true };
      case "despacho":
        return { ...base, status: "hub", tag: "Nova tentativa: em despacho", rotulo: "Em despacho (nova tentativa)", etapaNome: "Em despacho (nova tentativa)",
          eta: "Despacho", prev: "Nova tentativa", prevNota: "Em despacho", obs: "", emTratamento: true };
      case "rota":
        return { ...base, status: "transito", tag: "Em rota (nova tentativa)", rotulo: "Em rota (nova tentativa)", etapaNome: "Em rota (nova tentativa)",
          eta: "Nova tentativa de entrega", prev: "Amanhã, até 18:00", prevNota: "Nova tentativa", obs: "", emTratamento: true };
      case "saiu":
        return { ...base, status: "entrega", tag: "Saiu para entrega (nova tentativa)", rotulo: "Saiu p/ Entrega (nova tentativa)", etapaNome: "Saiu para entrega (nova tentativa)",
          eta: "Saiu para entrega", prev: "Hoje, até 18:00", prevNota: "Nova tentativa", obs: "", emTratamento: true, hoje: true };
      case "devolucao": {
        const retorno = prazoDevolucao(m, quando);
        return { ...base, status: "transito", tag: "Em devolução ao remetente", rotulo: "Em devolução", etapaNome: "Em devolução ao remetente",
          eta: retorno, prev: retorno, prevNota: "Retorno ao remetente", rotuloCurto: "Retorno: ", obs: "", emTratamento: true };
      }
      case "entregue":
        return { ...base, status: "entregue", tag: "Entregue", rotulo: "Entregue c/ POD (nova tentativa)",
          eta: `Entregue em ${ddmmQ}, ${hm}`, prev: `${ddmmQ}/${quando.getFullYear()}`, prevNota: `Entregue ${hm}`,
          obs: "Comprovante digital (POD) autenticado", local: `${m.bairro || m.cidade} • Recebimento`,
          pod: podDe(`${m.cidade} / ${m.uf} • ${m.bairro || "Recebimento"}`, COORD[m.cidade] || COORD["São Paulo"]) };
      case "devolvido": {
        const org = origem(m);
        return { ...base, status: "entregue", tag: "Devolvido ao remetente", rotulo: "Devolvido ao remetente", devolvido: true,
          eta: `Devolvido em ${ddmmQ}, ${hm}`, prev: `${ddmmQ}/${quando.getFullYear()}`, prevNota: `Devolvido ${hm}`,
          obs: "Devolução recebida pelo remetente", local: org.nome,
          pod: podDe(`${org.sub}`, COORD["Campinas"]) };
      }
      default:
        return m;
    }
  }

  /* =========================================================
     FROTA E CORREDORES (mapa da Visão Geral + Telemetria de Rota)
     Última posição GPS de cada carreta: a Telemetria usa estas mesmas posições.
     atualizado: minutos desde a última leitura do GPS.
     ========================================================= */
  const FROTA_MAPA = [
    { placa: "GHR-9102", regiao: "sul", pos: [-24.78, -48.33], motorista: "Marcos Vinicius", de: "São Paulo (SP)", para: "Curitiba (PR)", vel: 78, alerta: true, atualizado: 2 },
    { placa: "BRA-4E29", regiao: "sul", pos: [-25.98, -48.86], motorista: "Carlos Eduardo S.", de: "Curitiba (PR)", para: "Porto Alegre (RS)", vel: 82, atualizado: 1 },
    { placa: "OLT-8812", regiao: "sul", pos: [-23.08, -46.6], motorista: "Roberto Alcantara", de: "Campinas (SP)", para: "Belo Horizonte (MG)", vel: 74, atualizado: 3 },
    { placa: "KLD-5530", regiao: "sul", pos: [-23.86, -46.47], motorista: "Fernando Dias Prado", de: "Santos (SP)", para: "Paulínia (SP)", vel: 68, atualizado: 4 },
    { placa: "MTX-4417", regiao: "centro", pos: [-17.35, -52.4], motorista: "Juliano Ferraz", de: "Rondonópolis (MT)", para: "Uberlândia (MG)", vel: 79, atualizado: 2 },
    { placa: "GOB-2290", regiao: "centro", pos: [-16.12, -48.6], motorista: "Patrícia Moura", de: "Anápolis (GO)", para: "Brasília (DF)", vel: 76, atualizado: 5 },
    { placa: "PRN-7730", regiao: "portos", pos: [-25.55, -48.82], motorista: "Diego Matsumoto", de: "Curitiba (PR)", para: "Paranaguá (PR)", vel: 71, atualizado: 1 },
    { placa: "SNT-1184", regiao: "portos", pos: [-23.92, -46.38], motorista: "Wagner Lopes", de: "Paulínia (SP)", para: "Santos (SP)", vel: 64, atualizado: 3 },
    { placa: "ITJ-6602", regiao: "portos", pos: [-26.72, -48.68], motorista: "Lucas Bernardi", de: "Joinville (SC)", para: "Itajaí (SC)", vel: 80, atualizado: 2 },
  ];

  /* ---------- FROTA DO BANCO (modo banco): mapa da Visão Geral e Telemetria ----------
     Vem de telemetria_frota(): veículos cadastrados, carga ligada e últimas posições do rastreador.
     Veículo sem nenhuma posição registrada não aparece no mapa (não há onde desenhar). */
  const UF_SUL_SUDESTE = ["PR", "SC", "RS", "SP", "RJ", "MG", "ES"];
  function regiaoDaTelemetria(t) {
    const c = t.carga;
    if (c && /santos|paranagu|itaja/i.test(c.destino || "")) return "portos";
    if (c && c.uf_destino) return UF_SUL_SUDESTE.includes(c.uf_destino) ? "sul" : "centro";
    const p = (t.posicoes || [])[0];
    return p && Number(p.lat) > -20.5 ? "centro" : "sul";
  }
  const minutosDesde = (iso) => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  const FROTA_BANCO = MODO_BANCO
    ? (BANCO.telemetria || [])
        .filter((t) => t.posicoes && t.posicoes.length)
        .map((t) => {
          const p = t.posicoes[0];
          const vel = Math.round(Number(p.vel) || 0);
          const min = minutosDesde(p.em);
          return {
            placa: t.placa,
            regiao: regiaoDaTelemetria(t),
            pos: [Number(p.lat), Number(p.lng)],
            motorista: t.motorista ? t.motorista.nome : "Sem motorista vinculado",
            de: t.carga ? t.carga.origem : "CD Campinas (Hub SP-01)",
            para: t.carga ? t.carga.destino : "Sem carga vinculada",
            vel,
            alerta: vel > 90 || min > 30, // acima do limite ou sem sinal há mais de 30 min
            atualizado: min,
          };
        })
    : null;

  // corredores do carrossel da Visão Geral (mesmas regiões da Telemetria)
  const CORREDORES = [
    {
      regiao: "sul",
      titulo: "Corredor Sul-Sudeste",
      vias: "BR-116 / BR-101",
      rotas: [
        [[-22.9056, -47.0608], [-23.18, -46.89], [-23.5505, -46.6333], [-23.7, -46.85], [-24.05, -47.25], [-24.4917, -47.8437], [-24.8, -48.3], [-25.1, -48.9], [-25.4284, -49.2733], [-25.62, -49.05], [-26.0318, -48.8533], [-26.3045, -48.8487]],
        [[-23.5505, -46.6333], [-23.12, -46.55], [-22.85, -46.32]],
        [[-23.96, -46.33], [-23.86, -46.47], [-23.5505, -46.6333]],
      ],
      cidades: [["São Paulo", [-23.5505, -46.6333]], ["Curitiba (CIC)", [-25.4284, -49.2733]], ["Joinville", [-26.3045, -48.8487]]],
      posto: { nome: "Posto Fiscal Garuva (SC)", situacao: "Liberado", fila: "Sem Fila", pos: [-26.0318, -48.8533] },
      proxima: "Curitiba (CIC) às 15:45",
      malha: "Lentidão em Registro (SP)",
    },
    {
      regiao: "centro",
      titulo: "Corredor Centro-Oeste",
      vias: "BR-364 / BR-060",
      rotas: [
        [[-16.47, -54.64], [-17.2, -53.2], [-17.57, -52.55], [-17.88, -51.72], [-17.79, -50.92], [-18.42, -49.21], [-18.92, -48.28]],
        [[-16.68, -49.25], [-16.33, -48.95], [-16.12, -48.6], [-15.79, -47.88]],
      ],
      cidades: [["Rondonópolis", [-16.47, -54.64]], ["Uberlândia", [-18.92, -48.28]], ["Brasília", [-15.79, -47.88]]],
      posto: { nome: "Balança de Mineiros (GO)", situacao: "Operando", fila: "Fila 11 min", pos: [-17.57, -52.55] },
      proxima: "CD Brasília (DF) em 55 min",
      malha: "Tráfego Normal",
    },
    {
      regiao: "portos",
      titulo: "Corredor Portos",
      vias: "Imigrantes / BR-277",
      rotas: [
        [[-22.76, -47.15], [-23.5505, -46.6333], [-23.92, -46.38], [-23.96, -46.33]],
        [[-25.4284, -49.2733], [-25.55, -48.82], [-25.52, -48.51]],
        [[-26.3045, -48.8487], [-26.72, -48.68], [-26.91, -48.66]],
      ],
      cidades: [["Porto de Santos", [-23.96, -46.33]], ["Paranaguá", [-25.52, -48.51]], ["Itajaí", [-26.91, -48.66]]],
      posto: { nome: "Terminal Santos Brasil (SP)", situacao: "Janela confirmada", fila: "Triagem 18 min", pos: [-23.93, -46.31] },
      proxima: "Terminal Santos Brasil em 25 min",
      malha: "Fluxo intenso no porto",
    },
  ];

  /* =========================================================
     COLETAS (tela "Solicitar Coleta" + rastreio pelo protocolo COL-ANO-NNNN)
     Base de demonstração + as coletas confirmadas pelo cliente neste navegador.
     ========================================================= */
  const ANO_ATUAL = HOJE.getFullYear();
  const momento = (n, h, min) => {
    const d = dia(n);
    d.setHours(h, min, 0, 0);
    return d.getTime();
  };
  const COLETAS_BASE = [
    { protocolo: `COL-${ANO_ATUAL}-8841`, tipo: "devolucao", referencia: "VLZ-0089241-SP", criada: momento(0, 10, 15), origem: "Distribuidora Sulmetais Ltda - Curitiba/PR", doca: "Recebimento do destinatário", veiculo: "VUC Sider (PL-9921)", motorista: "Edson Carvalho (Buonny OK)", vol: "6 Paletes", kg: 2100, status: "caminho" },
    { protocolo: `COL-${ANO_ATUAL}-8790`, tipo: "devolucao", referencia: "VLZ-0089287-SP", criada: momento(-1, 16, 40), origem: "Agro Peças Londrina Ltda - Londrina/PR", doca: "Recebimento do destinatário", veiculo: "Truck 6x2 (EZ-4402)", motorista: "Claudio M. Bastos", vol: "14 Paletes", kg: 7800, status: "hub" },
    { protocolo: `COL-${ANO_ATUAL}-8702`, tipo: "devolucao", referencia: "VLZ-0089201-SP", criada: momento(-6, 9, 0), origem: "Construtora Atlântica S.A. - Santos/SP", doca: "Recebimento do destinatário", veiculo: "Toco Baú (BR-1180)", motorista: "Rogério Antunes", vol: "4 Paletes", kg: 1250, status: "concluido" },
  ];
  // "Hoje, 10:15" · "Ontem, 16:40" · "21/11/2026"
  function dataColeta(ms) {
    const d = new Date(ms);
    const hm = `${doisD(d.getHours())}:${doisD(d.getMinutes())}`;
    const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - HOJE.getTime()) / 86400000);
    if (diff === 0) return `Hoje, ${hm}`;
    if (diff === -1) return `Ontem, ${hm}`;
    return d.toLocaleDateString("pt-BR");
  }
  // todas as coletas: as confirmadas pelo cliente (mais recentes) + a base
  function coletas() {
    const salvas = coletasSolicitadas().map((c) => ({ ...c, criada: c.criada || Date.now() }));
    return [...salvas, ...(MODO_BANCO ? [] : COLETAS_BASE)].map((c) => ({ ...c, data: dataColeta(c.criada) }));
  }

  // coleta no formato que o rastreio e o card da home já sabem mostrar
  const ETAPAS_COLETA = ["Solicitação registrada", "Veículo alocado", "Motorista a caminho", "Coletado no hub"];
  // devolução (COL): só termina quando a mercadoria é RECEBIDA NO CD
  const ETAPAS_DEVOLUCAO = ["Devolução solicitada", "Mercadoria coletada", "Em trânsito para o CD", "Recebida no CD"];
  // etapa lançada → posição na régua (etapa 4 = concluída: barra cheia), % e situação
  const REGUA_DEVOLUCAO = {
    devolucao_solicitada: { etapa: 0, progresso: 10, status: "coleta" },
    aguardando_nf_dev: { etapa: 0, progresso: 12, status: "coleta" },
    nf_dev_emitida: { etapa: 0, progresso: 18, status: "coleta" },
    veiculo_selecionado: { etapa: 0, progresso: 25, status: "coleta" },
    em_rota_coleta: { etapa: 0, progresso: 35, status: "transito" },
    coletado: { etapa: 1, progresso: 55, status: "transito" },
    em_transito_cd: { etapa: 2, progresso: 80, status: "transito" },
    recebido_cd: { etapa: 4, progresso: 100, status: "entregue" },
  };
  // sem andamento lançado (dados antigos): pela situação da coleta
  const DEVOLUCAO_POR_STATUS = { alocacao: "devolucao_solicitada", caminho: "em_rota_coleta", hub: "em_transito_cd", concluido: "recebido_cd" };
  const TITULO_DEVOLUCAO = {
    devolucao_solicitada: "Devolução solicitada", aguardando_nf_dev: "Aguardando NF de devolução", nf_dev_emitida: "NF de devolução emitida",
    veiculo_selecionado: "Veículo selecionado", em_rota_coleta: "Em rota para coleta", coletado: "Mercadoria coletada",
    em_transito_cd: "Em trânsito para o CD", recebido_cd: "Recebida no CD",
  };
  const SITUACAO_COLETA = {
    alocacao: { tag: "Aguardando alocação", progresso: 15, etapa: 0, status: "coleta" },
    caminho: { tag: "Motorista a caminho", progresso: 60, etapa: 2, status: "transito" },
    hub: { tag: "Coletado e no Hub SP-01", progresso: 100, etapa: 4, status: "hub" },
    concluido: { tag: "Concluída com canhoto", progresso: 100, etapa: 4, status: "entregue" },
  };
  function coletaParaRastreio(c) {
    const s = SITUACAO_COLETA[c.status] || SITUACAO_COLETA.alocacao;
    const t0 = c.criada;
    const hm = (ms) => {
      const d = new Date(ms);
      return `${doisD(d.getDate())}/${doisD(d.getMonth() + 1)} ${doisD(d.getHours())}:${doisD(d.getMinutes())}`;
    };
    const min = (n) => t0 + n * 60000;
    const cidadePlanta = /vinhedo/i.test(c.origem) ? "Vinhedo" : /sumar/i.test(c.origem) ? "Sumaré" : /jundia/i.test(c.origem) ? "Jundiaí" : "Campinas";
    // COL = devolução: busca no destinatário um pedido JÁ ENTREGUE e leva de volta ao CD
    // VLZ = coleta para envio: pedido NOVO, da planta até o destinatário da NF-e
    const devolucao = c.tipo === "devolucao" || /^COL/.test(c.protocolo);
    // "Distribuidora X - Curitiba/PR" → cidade e UF do ponto de coleta (devolução)
    const [, cidadeColeta, ufColeta] = /-\s*([^-/]+)\/([A-Z]{2})\s*$/.exec(c.origem || "") || [];
    const CD = "CD Campinas (Hub SP-01)";
    const temDestino = !devolucao && c.cidadeDestino && c.ufDestino;
    const destinoFinal = temDestino ? `${c.destinatario ? c.destinatario + " • " : ""}${c.cidadeDestino}/${c.ufDestino}` : "Destinatário da NF-e";
    const notasTexto = c.notas ? `NF-e ${c.notas}` : "";

    /* ocorrências da coleta (da mais antiga à mais recente), até a situação atual:
       registrada → NF-e vinculada → veículo alocado → em trânsito para coleta → coleta realizada →
       envio:     recebida no CD → aguardando despacho → despacho realizado (a caminho do destinatário)
       devolução: em trânsito para o CD → devolução recebida no CD */
    const linha = [
      {
        titulo: devolucao ? "Coleta de devolução registrada" : "Pedido de coleta registrado",
        local: `${c.origem} • ${c.doca}`,
        texto: `${c.vol} • ${Number(c.kg).toLocaleString("pt-BR")} kg. Protocolo ${c.protocolo}${devolucao && c.referencia ? ` • pedido devolvido ${c.referencia}` : ""}${temDestino ? ` • entrega em ${destinoFinal}` : ""}.`,
        quando: hm(t0),
      },
    ];
    if (notasTexto)
      linha.push({
        titulo: devolucao ? "NF-e de devolução vinculada" : "NF-e emitida e vinculada",
        local: "Portal B2B VelozLog",
        texto: `${notasTexto} conferida${c.notas.includes(",") ? "s" : ""} e vinculada${c.notas.includes(",") ? "s" : ""} à coleta.`,
        quando: hm(min(5)),
      });
    if (s.etapa >= 1)
      linha.push({ titulo: "Veículo alocado", local: "Torre de Controle VelozLog", texto: `${c.veiculo} • motorista ${c.motorista}.`, quando: hm(min(25)) });
    if (s.etapa >= 2)
      linha.push({
        titulo: "Em trânsito para coleta",
        local: `A caminho de ${c.origem}`,
        texto: devolucao ? "Motorista a caminho do destinatário para retirar a mercadoria." : "Motorista a caminho da planta, dentro da janela agendada.",
        quando: hm(min(50)),
      });
    if (s.etapa >= 4) {
      linha.push({
        titulo: devolucao ? "Mercadoria coletada no destinatário" : "Coleta realizada",
        local: `${c.origem}`,
        texto: `${c.vol} • ${Number(c.kg).toLocaleString("pt-BR")} kg conferidos no carregamento.`,
        quando: hm(min(180)),
      });
      if (devolucao) {
        linha.push(
          c.status === "concluido"
            ? { titulo: "Devolução recebida no CD", local: CD, texto: "Conferência da mercadoria devolvida e reintegração ao estoque.", quando: hm(min(360)) }
            : { titulo: "Em trânsito para o CD", local: `A caminho do ${CD}`, texto: "Mercadoria devolvida em viagem de retorno ao centro de distribuição.", quando: hm(min(200)) },
        );
      } else {
        linha.push({ titulo: "Carga recebida no CD", local: CD, texto: "Conferência de peso, cubagem e volumes finalizada.", quando: hm(min(240)) });
        linha.push(
          c.status === "concluido"
            ? { titulo: "Despacho realizado", local: CD, texto: `CT-e e MDF-e emitidos. Carga liberada para ${destinoFinal}.`, quando: hm(min(360)) }
            : { titulo: "Aguardando despacho", local: CD, texto: `Carga em triagem e roteirização para ${destinoFinal}.`, quando: hm(min(250)) },
        );
      }
    }
    // andamento lançado pela equipe (banco): a linha do tempo real substitui a estimada
    const lancados = (c.andamentos || []).slice().sort((a, b) => Date.parse(b.ocorrido_em) - Date.parse(a.ocorrido_em));
    const passos = lancados.length ? lancados.map(eventoDoAndamento) : linha.reverse(); // mais recente primeiro
    // devolução coletada (e ainda não recebida no CD): chegada ao CD pelo prazo Fracionada
    let chegadaCd = null;
    const coletouDev = devolucao && lancados.find((a) => a.etapa === "coletado");
    if (coletouDev && !lancados.some((a) => a.etapa === "recebido_cd")) {
      const km = kmEntre(cidadeColeta, ufColeta, "Campinas", "SP");
      chegadaCd = { fim: prazoLimite("fracionada", km, coletouDev.ocorrido_em), km };
    }

    const eta = devolucao
      ? c.status === "concluido" ? "Devolução recebida no CD" : s.etapa >= 4 ? "A caminho do CD" : c.status === "alocacao" ? "Alocando veículo" : "Chegada na janela agendada"
      : c.status === "concluido" ? "Despachado ao destinatário" : s.etapa >= 4 ? "Aguardando despacho" : c.status === "alocacao" ? "Alocando veículo" : "Chegada na janela agendada";

    return {
      ehColeta: true,
      cte: c.protocolo, // chave das ocorrências / busca
      codigoRastreio: c.protocolo,
      nf: c.notas || "—",
      // destino mostrado: devolução volta ao CD; envio vai para o destinatário da NF-e
      cidade: temDestino ? c.cidadeDestino : "Campinas",
      uf: temDestino ? c.ufDestino : "SP",
      bairro: temDestino ? "" : "Hub SP-01",
      dest: devolucao ? "CD Campinas (retorno)" : c.destinatario || "Hub SP-01 (triagem)",
      mod: `Coleta • ${c.veiculo}`,
      status: s.status,
      tag: s.tag,
      situacaoPropria: { tag: s.tag, progresso: s.progresso, etapa: s.etapa },
      etapas: ETAPAS_COLETA,
      rotulo: s.tag,
      eta,
      rotuloPrevisao: "Situação da coleta",
      rotuloCurto: "Situação: ",
      obs: "",
      local: s.etapa >= 4 ? CD : `${c.veiculo} • ${c.motorista}`,
      origemInfo: devolucao
        ? { nome: c.origem, sub: `Destinatário • ${cidadeColeta || "cliente"}${ufColeta ? ` • ${ufColeta}` : ""}`, uf: ufColeta || "SP" }
        : { nome: c.origem, sub: `Ind. ABC • ${cidadePlanta} • SP`, uf: "SP" },
      eventos: passos,
      info: [
        ["Serviço", devolucao ? "Coleta de devolução de mercadoria" : "Coleta para envio (novo pedido)"],
        ["Protocolo", c.protocolo],
        ...(devolucao && c.referencia ? [["Pedido devolvido", c.referencia]] : []),
        ...(notasTexto ? [["Notas fiscais", notasTexto]] : []),
        ["Veículo", c.veiculo],
        ["Motorista", c.motorista],
        ["Volumes e peso", `${c.vol} • ${Number(c.kg).toLocaleString("pt-BR")} kg`],
        ["Ponto de coleta", `${c.origem} • ${c.doca}`],
        ["Destino", devolucao ? CD : temDestino ? `${destinoFinal} (via ${CD})` : CD],
      ],
      dias: 0,
      // previsão de chegada ao CD (devolução já coletada)
      // devolução: régua própria (Recebida no CD = concluída)
      ...(devolucao
        ? (() => {
            const etapaDev = lancados.length ? lancados[0].etapa : DEVOLUCAO_POR_STATUS[c.status] || "devolucao_solicitada";
            const r = REGUA_DEVOLUCAO[etapaDev] || REGUA_DEVOLUCAO.devolucao_solicitada;
            const tag = TITULO_DEVOLUCAO[etapaDev] || s.tag;
            return {
              status: r.status,
              tag,
              rotulo: tag,
              situacaoPropria: { tag, progresso: r.progresso, etapa: r.etapa },
              etapas: ETAPAS_DEVOLUCAO,
              ...(etapaDev === "recebido_cd"
                ? { eta: "Recebida no CD", prev: "Concluída", prevNota: "Devolução finalizada no CD" }
                : r.etapa === 0
                  ? { eta: "Aguardando coleta no destinatário", prev: "Aguardando coleta", prevNota: tag }
                  : {}), // coletada: a previsão de chegada ao CD (abaixo) assume
            };
          })()
        : {}),
      ...(chegadaCd
        ? { eta: `Chegada ao CD: ${textoLimite(chegadaCd.fim)}`, prev: textoLimite(chegadaCd.fim), prevNota: `Prazo Fracionada • ~${Math.round(chegadaCd.km)} km`, previsaoCalculada: chegadaCd.fim.getTime() }
        : {}),
      tipoAndamento: "devolucao",
      etapaAtual: lancados.length ? lancados[0].etapa : "devolucao_solicitada",
    };
  }
  // "COL-2026-8841", "col 2026 8841" ou "COL20268841"
  function buscarColeta(texto) {
    const t = String(texto || "").toUpperCase().replace(/\s+/g, "");
    // coleta para envio: código VLZ-{CT-e}-{UF} (também pelo número do CT-e)
    if (!/^COL/.test(t)) {
      const n = t.replace(/\D/g, "");
      const envio = n && coletas().find((x) => /^VLZ/.test(x.protocolo) && x.protocolo.replace(/\D/g, "") === n);
      return envio ? coletaParaRastreio(envio) : null;
    }
    const num = t.replace(/\D/g, "");
    const c = coletas().find((x) => x.protocolo.replace(/\D/g, "") === num || x.protocolo.replace(/\D/g, "").endsWith(num));
    return c ? coletaParaRastreio(c) : null;
  }

  // aceita o código de rastreio "VLZ-894012-SP" e também "CTE-894012" ou só "894012"
  // — e o protocolo de coleta "COL-2026-8841"
  function buscar(texto) {
    // já consultado no banco pelo rastreio público (buscarNoBanco)
    const chave = String(texto || "").toUpperCase().replace(/s+/g, "");
    if (PUBLICOS.has(chave)) return PUBLICOS.get(chave);
    const coleta = buscarColeta(texto);
    if (coleta) return coleta;
    const numero = String(texto || "").replace(/\D/g, "");
    if (!numero) return null;
    // situação atual (com a ocorrência tratada aplicada)
    return efetivo(TODOS.find((m) => m.cte === numero) || null);
  }

  /* ---------- RASTREIO PÚBLICO (visitante sem login, banco ligado) ----------
     A página inicial e a de rastreio consultam a função rastreio_publico do banco.
     O resultado fica guardado aqui: depois disso buscar(codigo) já encontra a carga. */
  const PUBLICOS = new Map();
  function cargaPublica(j) {
    if (!j) return null;
    if (j.tipo === "coleta" && j.coleta) {
      const c = j.coleta;
      return coletaParaRastreio({
        protocolo: c.protocolo,
        tipo: c.tipo,
        criada: Date.parse(c.criado_em),
        origem: c.origem,
        doca: c.doca || "—",
        veiculo: c.veiculo || "A definir",
        motorista: "Motorista designado",
        vol: c.volumes_texto || "—",
        kg: Number(c.peso_kg),
        status: c.status,
        referencia: c.referencia || null,
        destinatario: c.destinatario || null,
        cidadeDestino: c.cidade_destino || null,
        ufDestino: c.uf_destino || null,
        notas: c.notas || null,
        andamentos: j.andamentos || [],
      });
    }
    if (j.tipo !== "remessa" || !j.remessa) return null;
    const r = j.remessa;
    // entregue: o comprovante vem do banco já protegido (nome abreviado, sem documento,
    // local aproximado). Logado no portal, o cliente vê o nome completo.
    const m = remessaDoBanco(r, { andamentos: j.andamentos || [], eventos: j.eventos || [], comprovante: j.comprovante || null, empresa: "" });
    m.dest = `Destinatário em ${r.cidade_destino} (${r.uf_destino})`; // o nome não é público
    m.pedido = "—";
    if (m.pod) {
      m.pod.doc = "Verificado na entrega (protegido pela LGPD)";
      m.pod.raio = 100; // coordenadas aproximadas (≈ 100 m)
    }
    // ocorrência vigente: entra na lista para o efetivo() aplicar a situação certa
    const oc = j.ocorrencia;
    if (oc && !OC_PUBLICAS.some((x) => x.cte === oc.cte))
      OC_PUBLICAS.push(
        normalizar({
          protocolo: oc.protocolo || "em tratamento",
          cte: oc.cte,
          codigo: oc.codigo,
          cidade: oc.cidade || r.cidade_destino,
          uf: oc.uf || r.uf_destino,
          tipo: oc.tipo,
          descricao: "",
          contato: "",
          fotos: 0,
          volumes: null,
          estado: oc.estado,
          historico: oc.historico || [],
          criada: Date.parse(oc.criado_em) || Date.now(),
        }),
      );
    return m;
  }
  // Promise com a carga. Logado (ou sem banco): a busca local de sempre.
  // Sem login com o banco ligado: consulta o banco; se o banco não responder, usa a demonstração.
  async function buscarNoBanco(texto) {
    const DB = window.VelozDB;
    if (MODO_BANCO || !DB || !DB.configurado) return buscar(texto);
    const chave = String(texto || "").toUpperCase().replace(/s+/g, "");
    if (PUBLICOS.has(chave)) return PUBLICOS.get(chave);
    try {
      const m = cargaPublica(await DB.rastreioPublico(chave));
      if (m) {
        PUBLICOS.set(chave, m);
        PUBLICOS.set(codigo(m).toUpperCase(), m);
      }
      return m;
    } catch (e) {
      // banco fora do ar: avisa "indisponível" (nunca mostra a demonstração como se fosse a carga real)
      console.warn("[VelozDB] rastreio pelo banco indisponível:", e.message || e);
      const falha = new Error("Rastreio indisponível no momento");
      falha.indisponivel = true;
      throw falha;
    }
  }

  window.VelozManifestos = Object.freeze({
    lista: MODO_BANCO ? TODOS.filter((m) => m.status !== "entregue") : LISTA, // cargas em movimento
    cargas: TODOS, // tudo: a tela de Manifestos mostra esta
    todos: TODOS,
    totais: totais(TODOS.map(efetivo)),
    calcularTotais: totais,
    coletasSolicitadas,
    registrarPedido,
    novoCodigoColeta,
    // modo banco: dados vêm do Supabase; conta = perfil e empresa do usuário logado
    modoBanco: MODO_BANCO,
    ETAPAS, // andamento das cargas (pedido VLZ e devolução COL)
    // frota e motoristas cadastrados pelo admin (só a equipe recebe; cliente: listas vazias)
    veiculosCadastrados: MODO_BANCO ? BANCO.veiculos || [] : [],
    motoristasCadastrados: MODO_BANCO ? BANCO.motoristas || [] : [],
    // equipe VelozLog (lança o andamento). Quem decide de verdade é o banco (private.eh_equipe)
    ehEquipe: !!(MODO_BANCO && BANCO.perfil && BANCO.perfil.papel && BANCO.perfil.papel !== "cliente"),
    lancarAndamento: (codigo, etapa, extra) =>
      MODO_BANCO && window.VelozDB && window.VelozDB.configurado
        ? window.VelozDB.lancarAndamento(codigo, etapa, extra)
        : Promise.reject(new Error("Lançar andamento precisa do banco conectado")),
    // pedidos VLZ criados pela tela "Solicitar Coleta" (aparecem no histórico de coletas)
    pedidosDeColeta: () => (MODO_BANCO ? TODOS.filter((m) => m.canal === "coleta") : []),
    buscarNoBanco, // Promise: rastreio público pelo banco (sem login)
    conta: MODO_BANCO ? { perfil: BANCO.perfil, empresa: BANCO.empresa } : null,
    // agenda coleta no banco (Promise com o protocolo) · fora do modo banco: null
    solicitarColeta: (p) => (MODO_BANCO && window.VelozDB && window.VelozDB.configurado ? window.VelozDB.solicitarColeta(p) : null),
    coletas,
    // modo banco: posições reais do rastreador; demonstração: frota de exemplo
    frota: FROTA_BANCO || FROTA_MAPA,
    telemetria: MODO_BANCO ? BANCO.telemetria || [] : null, // veículos + carga + posições (Telemetria)
    regiaoDaTelemetria,
    // prazo prometido pela cotação (mesma regra do rastreio) — relatório de cumprimento de prazo
    prazoPrometido: (r, coletadoEm) =>
      prazoLimite(regraDaModalidade(r.modalidade), kmEntre(r.cidade_origem, r.uf_origem, r.cidade_destino, r.uf_destino), coletadoEm),
    faturasBanco: MODO_BANCO ? { faturas: BANCO.faturas || [], itens: BANCO.faturaItens || [] } : null,
    corredores: CORREDORES,
    buscarColeta,
    CHAVE_COLETAS,
    ocorrenciasCliente,
    salvarOcorrencia,
    atualizarOcorrencia,
    ocorrenciaVigente,
    ocorrenciaAberta,
    efetivo,
    ESTADOS_OC,
    ACOES_OC,
    EVENTOS_OC,
    grupo,
    datas: { dia, ddmm, dataNum, curta, longa },
    buscar,
    codigo,
    origem,
    situacao,
  });
})();

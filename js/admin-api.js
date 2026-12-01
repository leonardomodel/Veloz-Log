/* VelozLog — Administração → Clientes → "API"
   Chaves de API e webhook do ERP de cada cliente (supabase/12-api-integracao-erp.sql).
   A chave e o segredo aparecem UMA vez (no banco fica só o hash da chave). */
(() => {
  "use strict";

  const DB = window.VelozDB;
  const janela = document.getElementById("ad-api");
  if (!janela || !DB || !DB.configurado) return;

  const $ = (s) => janela.querySelector(s);
  const esc = (t) =>
    String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const avisar = (t, m) => window.VelozPortal && window.VelozPortal.avisar(t, m);
  const quando = (d) =>
    d ? new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "nunca";
  const mensagem = (erro) => (DB.mensagem ? DB.mensagem(erro) : (erro && erro.message) || String(erro));

  let cliente = null;
  const erro = $("#ad-api-erro");
  const mostrarErro = (falha) => {
    erro.hidden = !falha;
    erro.textContent = falha ? mensagem(falha) : "";
  };

  function mostrar(dados) {
    const chaves = dados.chaves || [];
    $("#ad-api-chaves").innerHTML = chaves.length
      ? chaves
          .map(
            (k) => `<div class="ad-api-chave${k.ativo ? "" : " ad-inativa"}">
          <div>
            <strong>${esc(k.nome)}</strong>
            <small><span class="ad-mono">${esc(k.prefixo)}…</span> • criada em ${esc(quando(k.criado_em))} • último uso: ${esc(quando(k.ultimo_uso))}</small>
          </div>
          ${
            k.ativo
              ? `<span class="gs-status gs-status-entregue">Ativa</span>
                 <button type="button" class="gs-acao" data-api-revogar="${esc(k.id)}">Revogar</button>`
              : `<span class="gs-status gs-status-ocorrencia">Revogada ${esc(quando(k.revogada_em))}</span>`
          }
        </div>`,
          )
          .join("")
      : '<p class="ad-api-vazio">Nenhuma chave ainda. Gere uma para o ERP deste cliente.</p>';

    const w = dados.webhook || {};
    $("#ad-api-webhook-url").value = w.url || "";
    $("#ad-api-webhook-ativo").checked = !!w.ativo;
    $("#ad-api-testar").disabled = !w.ativo;
    $("#ad-api-novo-segredo").disabled = !w.tem_segredo;
    $("#ad-api-webhook-info").textContent = w.url
      ? `${w.ativo ? "Enviando avisos" : "Avisos desligados"} • alterado em ${quando(w.atualizado_em)} • ${dados.pedidos_api || 0} pedido(s) recebidos pela API`
      : `${dados.pedidos_api || 0} pedido(s) recebidos pela API. Sem webhook, o ERP consulta GET /v1/pedidos?desde=…`;
  }

  async function recarregar() {
    try {
      mostrar(await DB.admin.api.listar(cliente.id));
      mostrarErro(null);
    } catch (falha) {
      $("#ad-api-chaves").innerHTML = "";
      mostrarErro(/admin_api_listar/.test(String(falha && falha.message)) ? new Error("Rode o SQL 12 (supabase/12-api-integracao-erp.sql) no Supabase.") : falha);
    }
  }

  function abrir(c) {
    if (!c) return;
    cliente = c;
    $("#ad-api-sub").textContent = c.nome_fantasia || c.razao_social;
    $("#ad-api-url").textContent = DB.URL_API || "—";
    $("#ad-api-nova").hidden = true;
    $("#ad-api-segredo").hidden = true;
    $("#ad-api-nome").value = "";
    mostrarErro(null);
    $("#ad-api-chaves").innerHTML = '<p class="ad-api-vazio">Carregando…</p>';
    if (typeof janela.showModal === "function") janela.showModal();
    else janela.setAttribute("open", "");
    recarregar();
  }
  const fechar = () => {
    // a chave e o segredo somem da tela ao fechar
    $("#ad-api-nova-chave").textContent = "";
    $("#ad-api-segredo-valor").textContent = "";
    if (typeof janela.close === "function") janela.close();
    else janela.removeAttribute("open");
  };

  // ocupado: evita clique duplo enquanto o banco responde
  async function enquanto(botao, texto, tarefa) {
    const antes = botao.textContent;
    botao.disabled = true;
    botao.textContent = texto;
    try {
      await tarefa();
      mostrarErro(null);
    } catch (falha) {
      mostrarErro(falha);
    } finally {
      botao.disabled = false;
      botao.textContent = antes;
    }
  }

  // gerar chave
  $("#ad-api-form-chave").addEventListener("submit", (e) => {
    e.preventDefault();
    const botao = e.submitter || $("#ad-api-form-chave button");
    enquanto(botao, "Gerando…", async () => {
      const r = await DB.admin.api.gerarChave(cliente.id, $("#ad-api-nome").value.trim() || "ERP");
      $("#ad-api-nova-chave").textContent = r.chave;
      $("#ad-api-nova").hidden = false;
      $("#ad-api-nome").value = "";
      await recarregar();
      avisar("Chave de API gerada", "Copie agora: depois ela não aparece mais.");
    });
  });

  // webhook: salvar / novo segredo / testar
  const salvarWebhook = (botao, novoSegredo) =>
    enquanto(botao, "Salvando…", async () => {
      const r = await DB.admin.api.webhook(cliente.id, $("#ad-api-webhook-url").value.trim(), $("#ad-api-webhook-ativo").checked, novoSegredo);
      if (r && r.segredo) {
        $("#ad-api-segredo-valor").textContent = r.segredo;
        $("#ad-api-segredo").hidden = false;
      }
      await recarregar();
      avisar("Webhook salvo", r && r.segredo ? "Copie o segredo e configure no ERP para conferir a assinatura." : "Configuração atualizada.");
    });
  $("#ad-api-form-webhook").addEventListener("submit", (e) => {
    e.preventDefault();
    salvarWebhook(e.submitter || $("#ad-api-form-webhook button[type=submit]"), false);
  });
  $("#ad-api-novo-segredo").addEventListener("click", (e) => {
    const b = e.currentTarget;
    // confirmação em dois cliques: o segredo antigo para de valer na hora
    if (b.dataset.confirmar !== "1") {
      b.dataset.confirmar = "1";
      b.textContent = "Confirmar: o antigo deixa de valer";
      setTimeout(() => {
        b.dataset.confirmar = "";
        b.textContent = "Gerar novo segredo";
      }, 5000);
      return;
    }
    b.dataset.confirmar = "";
    b.textContent = "Gerar novo segredo";
    salvarWebhook(b, true);
  });
  $("#ad-api-testar").addEventListener("click", (e) =>
    enquanto(e.currentTarget, "Enviando…", async () => {
      const foi = await DB.admin.api.testarWebhook(cliente.id);
      avisar(foi ? "Teste enviado" : "Teste não enviado", foi ? "O ERP deve receber o evento \"ping\" em instantes." : "Confira se a extensão pg_net está ativa no Supabase.");
    }),
  );

  // revogar (dois cliques) e copiar
  janela.addEventListener("click", (e) => {
    if (e.target === janela || e.target.closest("[data-api-fechar]")) return fechar();
    const copiar = e.target.closest("[data-api-copiar]");
    if (copiar) {
      const texto = document.getElementById(copiar.dataset.apiCopiar).textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(texto).then(() => avisar("Copiado", "Cole no ERP ou envie por um canal seguro."));
      return;
    }
    const revogar = e.target.closest("[data-api-revogar]");
    if (!revogar) return;
    if (revogar.dataset.confirmar !== "1") {
      revogar.dataset.confirmar = "1";
      revogar.textContent = "Confirmar revogação";
      setTimeout(() => {
        if (revogar.isConnected) {
          revogar.dataset.confirmar = "";
          revogar.textContent = "Revogar";
        }
      }, 5000);
      return;
    }
    enquanto(revogar, "Revogando…", async () => {
      await DB.admin.api.revogar(revogar.dataset.apiRevogar);
      await recarregar();
      avisar("Chave revogada", "O ERP que usava essa chave passa a receber 401.");
    });
  });

  window.VelozAdminApi = { abrir };
})();

<header class="pt-topo">
  <!-- só no celular (css/mobile/portal.css): logo no lugar do menu lateral -->
  <a class="pt-topo-logo" href="portal.html" aria-label="Portal B2B VelozLog – visão geral">
    <img src="img/logo.svg" alt="VelozLog" width="129" height="40">
  </a>
  <span class="pt-hub">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.5" /><circle cx="12" cy="3.5" r="1.8" /><circle cx="12" cy="20.5" r="1.8" /><circle cx="3.5" cy="12" r="1.8" /><circle cx="20.5" cy="12" r="1.8" /><path d="M12 5.3v4.2M12 14.5v4.2M5.3 12h4.2M14.5 12h4.2" /></svg>
    Hub Central: Campinas SP (SP-01)
  </span>

  <div class="pt-topo-direita">
    <!-- só no celular: abre o menu do portal (js/layout.js) -->
    <button type="button" class="pt-topo-menu" aria-label="Menu do portal" aria-haspopup="dialog">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
    </button>
    <a class="pt-topo-suporte" href="tel:08007008900,9099" aria-label="Ligar para a Torre de Controle">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="14" width="4" height="6" rx="1.5" /><rect x="17" y="14" width="4" height="6" rx="1.5" /><path d="M19 20a3 3 0 0 1-3 2h-2" /></svg>
    </a>
    <button type="button" class="pt-sino" id="pt-sino" aria-label="Notificações" aria-haspopup="true" aria-expanded="false" aria-controls="pt-notificacoes">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></svg>
      <i aria-hidden="true"></i>
    </button>

    <div class="pt-conta">
      <button type="button" class="pt-conta-botao" id="pt-conta-botao" aria-haspopup="true" aria-expanded="false" aria-controls="pt-conta-menu">
        <span class="pt-conta-texto">
          <strong>Indústrias Metalúrgicas ABC</strong>
          <small>Conta B2B Premium</small>
        </span>
        <span class="pt-avatar">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
        </span>
      </button>
      <div class="pt-conta-menu" id="pt-conta-menu" hidden>
        <a href="index.html">Ir para o site</a>
        <button type="button" id="pt-minha-senha">Alterar minha senha</button>
        <button type="button" id="pt-sair">Sair do portal</button>
      </div>
    </div>
  </div>
</header>

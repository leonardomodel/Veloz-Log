/* VelozLog — Área do Cliente (login.html)
   • CNPJ ou e-mail: o CNPJ ganha máscara automática e tem os dígitos verificadores conferidos
   • Senha: botão do "olho" mostra/oculta
   • "Lembrar este terminal": guarda SÓ o CNPJ/e-mail neste navegador (nunca a senha)
   • Autenticação pelo Supabase (/js/banco.js): e-mail + senha, só com perfil ativo.
     Sem o banco disponível, o login não abre o portal (falha fechado). */
(() => {
  "use strict";

  const CHAVE_LEMBRAR = "velozlog:login-usuario";
  const TELEFONE = "0800 700 8900";

  const $ = (s) => document.querySelector(s);
  const escHtml = (t) =>
    String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const form = $("#lg-form");
  if (!form) return;

  const usuario = $("#lg-usuario");
  const senha = $("#lg-senha");
  const olho = $("#lg-olho");
  const lembrar = $("#lg-lembrar");
  const botao = $("#lg-entrar");
  const rotuloBotao = botao.querySelector("[data-rotulo]");
  const aviso = $("#lg-aviso");

  /* ---------- CNPJ / e-mail ---------- */
  const soDigitos = (t) => t.replace(/\D/g, "");
  const pareceCnpj = (t) => t !== "" && /^[\d.\-/\s]+$/.test(t);
  const emailValido = (t) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t);

  function formatarCnpj(d) {
    d = d.slice(0, 14);
    return d
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  }

  function cnpjValido(d) {
    if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
    const digito = (base) => {
      let soma = 0;
      let peso = base.length - 7;
      for (const n of base) {
        soma += Number(n) * peso--;
        if (peso < 2) peso = 9;
      }
      const resto = soma % 11;
      return resto < 2 ? 0 : 11 - resto;
    };
    const d1 = digito(d.slice(0, 12));
    const d2 = digito(d.slice(0, 12) + d1);
    return d.endsWith(`${d1}${d2}`);
  }

  usuario.addEventListener("input", () => {
    limparErro(usuario);
    esconderAviso();
    const v = usuario.value;
    if (pareceCnpj(v)) usuario.value = formatarCnpj(soDigitos(v));
  });

  senha.addEventListener("input", () => {
    limparErro(senha);
    esconderAviso();
  });

  /* ---------- mostrar / ocultar senha ---------- */
  olho.addEventListener("click", () => {
    const mostrar = senha.type === "password";
    senha.type = mostrar ? "text" : "password";
    olho.setAttribute("aria-pressed", String(mostrar));
    olho.setAttribute("aria-label", mostrar ? "Ocultar senha" : "Mostrar senha");
    senha.focus();
  });

  /* ---------- lembrar terminal ---------- */
  try {
    const salvo = localStorage.getItem(CHAVE_LEMBRAR);
    if (salvo) {
      usuario.value = salvo;
      lembrar.checked = true;
    }
  } catch {
    /* navegador sem armazenamento: só não lembra */
  }

  function guardarUsuario() {
    try {
      if (lembrar.checked) localStorage.setItem(CHAVE_LEMBRAR, usuario.value.trim());
      else localStorage.removeItem(CHAVE_LEMBRAR);
    } catch {
      /* ignora */
    }
  }

  /* ---------- erros e avisos ---------- */
  function marcarErro(campo, mensagem) {
    const bloco = campo.closest(".lg-campo");
    bloco.classList.remove("tem-erro");
    void bloco.offsetWidth; // reinicia a animação de "tremer"
    bloco.classList.add("tem-erro");
    campo.setAttribute("aria-invalid", "true");
    $(`#${campo.getAttribute("aria-describedby")}`).textContent = mensagem;
  }

  function limparErro(campo) {
    campo.closest(".lg-campo").classList.remove("tem-erro");
    campo.removeAttribute("aria-invalid");
    $(`#${campo.getAttribute("aria-describedby")}`).textContent = "";
  }

  function mostrarAviso(html) {
    aviso.innerHTML = html;
    aviso.hidden = false;
  }

  function esconderAviso() {
    aviso.hidden = true;
  }

  const avisoContato = (inicio) =>
    `${inicio} Fale com a Mesa de Operações B2B: <a href="tel:${soDigitos(TELEFONE)}">${TELEFONE}</a>.`;

  function validar() {
    const u = usuario.value.trim();
    let primeiroErro = null;

    if (!u) {
      marcarErro(usuario, "Informe o CNPJ ou o e-mail cadastrado.");
      primeiroErro = usuario;
    } else if (pareceCnpj(u)) {
      if (!cnpjValido(soDigitos(u))) {
        marcarErro(usuario, "CNPJ inválido. Confira os 14 números.");
        primeiroErro = usuario;
      }
    } else if (!emailValido(u)) {
      marcarErro(usuario, "E-mail inválido. Ex.: embarcador@empresa.com.br");
      primeiroErro = usuario;
    }

    if (!senha.value) {
      marcarErro(senha, "Informe a chave de acesso.");
      primeiroErro = primeiroErro || senha;
    } else if (senha.value.length < 6) {
      marcarErro(senha, "A chave de acesso tem no mínimo 6 caracteres.");
      primeiroErro = primeiroErro || senha;
    }

    if (primeiroErro) primeiroErro.focus();
    return !primeiroErro;
  }

  /* ---------- autenticação (Supabase, /js/banco.js) ----------
     E-mail + senha no Supabase Auth, e só entra quem tem perfil ATIVO (liberado por um admin).
     Sem o banco (biblioteca não carregou, sem internet…) o login FALHA FECHADO:
     nunca abre o portal sem conferir a senha. */
  const DB = window.VelozDB || { configurado: false };
  // saiu sozinho por inatividade: avisa uma vez
  try {
    if (sessionStorage.getItem("velozlog:motivo-saida") === "inatividade") {
      sessionStorage.removeItem("velozlog:motivo-saida");
      setTimeout(() => mostrarAviso("<strong>Sessão encerrada por inatividade.</strong> Por segurança, o portal sai sozinho depois de 30 minutos sem uso. Entre de novo."), 0);
    }
  } catch {
    /* ignora */
  }
  const PAGINA_PORTAL = "/portal.html";

  async function autenticar(login, chave) {
    if (!DB.configurado) return { liberado: false, motivo: "rede" };
    // o Supabase entra por e-mail: CNPJ ainda não serve de login
    if (pareceCnpj(login)) return { liberado: false, motivo: "cnpj" };
    const r = await DB.entrar(login, chave);
    if (!r.ok) return { liberado: false, motivo: r.motivo, detalhe: r.detalhe };
    // já traz os dados do portal (remessas, coletas…) antes de abrir a primeira tela
    try {
      await DB.sincronizar();
    } catch (e) {
      // o portal abre vazio e tenta de novo em segundo plano (nunca com dados de exemplo)
      console.warn("[VelozDB] dados do portal não carregaram no login:", e.message || e);
    }
    return { liberado: true, login, perfil: r.perfil };
  }

  function abrirPortal(login, perfil) {
    try {
      // o portal só abre com esta marca de sessão (some ao fechar o navegador)
      sessionStorage.setItem(
        "velozlog:sessao",
        JSON.stringify({ login, desde: Date.now(), perfil: perfil || null }),
      );
      // novo login: o contador de inatividade começa agora (não herda o da sessão anterior)
      sessionStorage.setItem("velozlog:ultimo-uso", String(Date.now()));
    } catch {
      /* sem sessionStorage: o portal abre mesmo assim */
    }
    location.href = PAGINA_PORTAL;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    esconderAviso();
    if (!validar()) return;

    guardarUsuario();
    botao.disabled = true;
    botao.classList.add("carregando");
    rotuloBotao.textContent = "Validando credenciais…";

    const resposta = await autenticar(usuario.value.trim(), senha.value);

    if (resposta.liberado) {
      rotuloBotao.textContent = "Acesso liberado…";
      abrirPortal(resposta.login, resposta.perfil);
      return;
    }

    botao.disabled = false;
    botao.classList.remove("carregando");
    rotuloBotao.textContent = "Acessar Área do Cliente";

    switch (resposta.motivo) {
      case "cnpj":
        marcarErro(usuario, "Por enquanto, entre com o e-mail cadastrado.");
        usuario.focus();
        break;
      case "credenciais":
        marcarErro(senha, "E-mail ou chave de acesso incorretos.");
        senha.select();
        break;
      case "confirmar":
        mostrarAviso("<strong>Confirme o seu e-mail.</strong> Abra o link que enviamos para a sua caixa de entrada e tente de novo.");
        break;
      case "rede":
        mostrarAviso(avisoContato("<strong>Não foi possível conectar ao servidor.</strong> Verifique a internet e tente de novo."));
        break;
      case "perfil-erro":
        mostrarAviso(
          avisoContato(
          `<strong>Não foi possível ler o perfil desta conta.</strong> Detalhe técnico: ${escHtml(resposta.detalhe || "sem detalhe")}.`,
          ),
        );
        break;
      case "sem-perfil":
        mostrarAviso(avisoContato("<strong>Esta conta ainda não tem perfil no portal.</strong> Um administrador precisa cadastrá-la e liberar o acesso."));
        break;
      default: // "inativo": conta existe, mas um admin ainda não liberou
        mostrarAviso(
          avisoContato("<strong>Acesso ainda não liberado para este cadastro.</strong> Um administrador precisa ativar a sua conta."),
        );
    }
  });

  /* ---------- certificado digital ---------- */
  $("#lg-certificado").addEventListener("click", () => {
    mostrarAviso(
      avisoContato(
        "<strong>Login por certificado digital (A1 ou A3) em breve.</strong> Por enquanto, use CNPJ ou e-mail e a chave de acesso.",
      ),
    );
  });
})();

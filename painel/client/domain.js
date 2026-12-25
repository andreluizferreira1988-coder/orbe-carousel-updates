// PixelOrbit — camada de dominio (identificador interno ORBE_DOMAIN mantido) (pura, sem DOM, sem host, sem rede).
// Preparacao UXP: as regras abaixo nao conhecem CEP/After Effects e podem
// ser reaproveitadas num painel UXP. A camada de host (main.js no painel,
// hostscript.jsx no ExtendScript) so traduz entrada/saida.
// Testavel fora do host: tests/test-domain.js carrega este arquivo no Node.
(function (global) {
  "use strict";

  var MAX_CARDS = 12;
  var EXT_FOTO = ["png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff"];
  var EXT_VIDEO = ["mp4", "mov", "m4v", "avi", "mpg", "mpeg", "wmv"];
  var TAMANHO_MAX_MIDIA = 2 * 1024 * 1024 * 1024; // 2 GB por arquivo

  // Mapa unico painel x host: alias da galeria -> modo que o motor cria.
  // A previa usa o mesmo mapa (antes graderadial/grademorph/gradeesfera/
  // screenwall/sequenciador/textcarousel caiam no desenho generico).
  var MAPA_MODOS = { coverflow: "linear", curvedwall: "cilindro",
    orbit: "circular2d", stack: "slides", esfera: "circular2d",
    cccylinder: "cilindro", graderadial: "circular2d",
    grademorph: "slides", gradeesfera: "circular2d",
    screenwall: "grade", sequenciador: "slides",
    textcarousel: "texto3d" };
  function modoCanonico(modo) { return MAPA_MODOS[modo] || modo; }
  // Anel (3D ou plano) com 2 cards nao e anel: minimo 3 em todo alias
  // que vira cilindro/hexagono/texto3d/circular2d, nao so nos nomes
  // que o painel lembrava. Fileira/grade/slides/caminho aceitam 2.
  function minimoCards(modo) {
    var m = modoCanonico(modo);
    return (m === "cilindro" || m === "hexagono" || m === "texto3d" ||
            m === "circular2d") ? 3 : 2;
  }
  function tamanhoCard(W, H, aspecto) {
    aspecto = aspecto || 0.8;
    var cardH = (W > H ? H * 0.58 : H * 0.5);
    var cardW = cardH * aspecto;
    if (cardW > W * 0.54) { cardW = W * 0.54; cardH = cardW / aspecto; }
    return { w: Math.round(cardW), h: Math.round(cardH) };
  }
  // Geometria do circular2d que CABE na comp em qualquer formato:
  // raio + meia-diagonal do card escalado <= metade do menor lado
  // (com margem). Antes raio=min*0,34 com card de ~0,58H cortava em
  // 16:9, 4:5, 9:16 e 1:1. Escala devolvida e a do slider
  // EscalaGlobal padrao (100% do painel = esta escala que cabe).
  function geometriaCircular(W, H, cardW, cardH, espacamento) {
    var menor = Math.min(W, H);
    var disponivel = menor / 2 - menor * 0.02;
    var meiaDiagonal = Math.sqrt(cardW * cardW + cardH * cardH) / 2;
    var raio = menor * 0.30 * (1 + (espacamento || 0));
    raio = Math.max(disponivel * 0.25, Math.min(disponivel * 0.68, raio));
    var escala = (disponivel - raio) / meiaDiagonal;
    escala = Math.max(0.12, Math.min(1, escala));
    return { raio: Math.round(raio), escala: escala,
             escalaPct: Math.round(escala * 1000) / 10,
             alcance: raio + meiaDiagonal * escala,
             disponivel: disponivel };
  }
  // Atualizador: lista de arquivos do canal (mecanismo p/ arquivo novo
  // futuro sem trocar o painel antes). So caminho relativo seguro de
  // extensao conhecida, sem "..", teto de 30 arquivos.
  var EXT_ATUALIZACAO = ["js", "css", "html", "xml", "jsx", "png", "svg", "json"];
  function arquivoAtualizacaoValido(rel) {
    var r = String(rel || "");
    if (!/^[A-Za-z0-9_\-\.]+(\/[A-Za-z0-9_\-\.]+)*$/.test(r)) return false;
    if (r.indexOf("..") >= 0) return false;
    var ext = r.split(".").pop().toLowerCase();
    return EXT_ATUALIZACAO.indexOf(ext) >= 0;
  }
  function listaArquivosAtualizacao(base, declarados) {
    var saida = [], vistos = {};
    (base || []).concat(declarados || []).forEach(function (rel) {
      if (arquivoAtualizacaoValido(rel) && !vistos[rel] && saida.length < 30) {
        vistos[rel] = 1; saida.push(rel);
      }
    });
    return saida;
  }

  // Contrato de erro do pack: todo erro tem codigo estavel + mensagem pt-BR
  // dizendo o que aconteceu e o que fazer. Resposta crua nunca chega aqui.
  var ERROS = {
    HOST_SEM_RESPOSTA: "O programa não respondeu. Confira se ele está aberto e tente de novo.",
    HOST_RESPOSTA_INVALIDA: "O programa devolveu uma resposta inesperada. Feche e abra o painel e tente de novo.",
    HOST_INDISPONIVEL: "Não consegui falar com o programa. Feche e abra o painel dentro do After Effects.",
    HOST_TIMEOUT: "O programa demorou demais para responder. Confira o projeto antes de repetir: a operação pode ter terminado.",
    HOST_ERRO: "Algo falhou no programa. Copie o diagnóstico na aba Atualizações e tente de novo.",
    SEM_CARDS: "Preencha pelo menos 2 cards.",
    SEM_COMP_ATIVA: "Abra uma composição e selecione as camadas do carrossel.",
    SEM_SELECAO: "Selecione pelo menos 2 camadas na comp ativa (Ctrl+clique).",
    SEM_COMP: "Crie o carrossel antes de continuar.",
    SEM_PROJETO: "Abra um projeto antes de continuar.",
    VERIFICACAO_FALHOU: "Não confirmei o resultado no projeto. Nada foi mantido; tente de novo.",
    CRIAR_FALHOU: "Falhou ao criar o carrossel. O que tinha sido criado foi removido.",
    ATUALIZAR_FALHOU: "Falhou ao atualizar as mídias dos cards.",
    NENHUMA_MIDIA_TROCADA: "Nenhuma mídia foi trocada. Confira os caminhos dos arquivos.",
    RENDER_FALHOU: "Falhou ao adicionar à fila de render.",
    PREVIEW_FALHOU: "Falhou ao gerar o preview animado.",
    EXPORTAR_FALHOU: "Falhou ao exportar a ponte 3D.",
    SELECAO_FALHOU: "Não consegui ler a seleção da comp ativa.",
    HOST_SEM_RECURSO: "Esta versão do programa não tem o recurso necessário. Atualize o programa e tente de novo.",
    HOST_VERSAO_ANTIGA: "O PixelOrbit precisa do After Effects 2022 ou mais novo. Atualize o programa para criar carrosséis.",
    DADOS_INVALIDOS: "Dados inválidos vindos do painel. Feche e abra o painel.",
    CANCELADO: "Cancelado.",
    NAO_ENCONTRADO: "Não encontrei o carrossel criado neste projeto. Ele pode já ter sido removido.",
    REMOVER_FALHOU: "Falhou ao remover o carrossel. Confira o projeto e tente de novo.",
    PRESET_INVALIDO: "Este preset não é válido. Confira o arquivo/texto importado e tente de novo.",
    TRIAL_EXPIRADO: "Período de teste encerrado.",
    EXPRESSAO_INVALIDA: "Uma expressão do carrossel quebrou e nada foi dado como pronto. Copie o diagnóstico e tente de novo.",
    CAMADA_SEM_FONTE: "Camada selecionada sem foto/vídeo. Desmarque texto, forma, câmera, luz e nulo e tente de novo.",
    SEM_PERMISSAO_ESCRITA: "O programa está sem permissão para script gravar arquivo. Ligue em Preferências > Scripting e Expressões e tente de novo.",
    EXPORTAR_SEM_PERMISSAO: "Não consegui gravar na pasta escolhida. Confira se ela aceita gravação e tente de novo.",
    EXPORTAR_VERIFICACAO_FALHOU: "A leitura de volta do arquivo exportado não conferiu; o original foi mantido.",
    RENDER_VERIFICACAO_FALHOU: "Não confirmei o arquivo de saída na fila de render. Confira a fila antes de renderizar.",
    CONTATO_NAO_CONFIGURADO: "Canal de contato ainda não configurado nesta versão.",
    LINK_INVALIDO: "O link está inválido nesta versão.",
    LINK_NAO_ABRIU: "Não consegui abrir o link no navegador. Tente de novo; se persistir, copie o diagnóstico.",
    UPDATE_VARIANTE_DIVERGENTE: "A atualização do canal é de outra variante do PixelOrbit e foi recusada sem alterar nada.",
    MIDIA_NAO_ENCONTRADA: "Uma mídia não foi encontrada no disco e o card não foi criado com número no lugar da foto. Confira o caminho e tente de novo.",
    MIDIA_SEM_DIMENSAO: "Uma mídia não tem imagem (áudio ou arquivo inválido) e não pode virar card. Troque por foto ou vídeo.",
    UPDATE_SEM_MARCADOR_VARIANTE: "Não confirmei a variante nos arquivos baixados; atualização recusada sem alterar nada."
  };
  function mensagemErro(codigo) {
    return ERROS[codigo] || ERROS.HOST_ERRO;
  }
  // Normaliza qualquer resposta do host para o contrato {ok, code, message}.
  function normalizarResposta(out) {
    if (!out || typeof out !== "object") {
      return { ok: false, code: "HOST_SEM_RESPOSTA", message: ERROS.HOST_SEM_RESPOSTA };
    }
    if (!out.ok) {
      if (!out.code) out.code = "HOST_ERRO";
      if (!out.message) out.message = mensagemErro(out.code);
    }
    return out;
  }

  // Midia arrastada pode vir como URI file:///C:/...%20foto.jpg (CEF):
  // guardar a URI fazia o host nao achar o arquivo e o card nascer sem
  // foto. Normaliza p/ caminho de sistema; caminho comum passa intacto
  // (sem decode, p/ nao corromper pasta com % literal no nome).
  function normalizarCaminhoMidia(bruto) {
    var caminho = String(bruto == null ? "" : bruto);
    if (!/^file:/i.test(caminho)) return caminho;
    caminho = caminho.replace(/^file:/i, "").replace(/\\/g, "/");
    if (/^\/\/localhost(?=\/|$)/i.test(caminho))
      caminho = caminho.replace(/^\/\/localhost/i, "");
    else if (/^\/\/\//.test(caminho))
      caminho = caminho.replace(/^\/+/, "/");
    try { caminho = decodeURIComponent(caminho); }
    catch (e) {
      try { caminho = decodeURI(caminho); } catch (e2) { /* mantem cru */ }
    }
    return caminho.replace(/^\/+([A-Za-z]:\/)/, "$1");
  }
  function extensaoMidia(caminho) {
    var m = String(caminho || "").toLowerCase().match(/\.([a-z0-9]+)(?:\?.*)?$/);
    return m ? m[1] : "";
  }
  function classificarMidia(caminho) {
    var ext = extensaoMidia(caminho);
    if (EXT_FOTO.indexOf(ext) >= 0) return "foto";
    if (EXT_VIDEO.indexOf(ext) >= 0) return "video";
    return "";
  }
  function nomeArquivo(caminho) {
    return String(caminho || "").replace(/\\/g, "/").split("/").pop() || "";
  }
  function validarMidias(arquivos) {
    var validas = [], invalidas = [];
    (arquivos || []).forEach(function (a) {
      var caminho = normalizarCaminhoMidia(
        typeof a === "string" ? a : (a && (a.path || a.caminho || "")));
      var nome = (a && a.name) || nomeArquivo(caminho) || "arquivo";
      var tamanho = a && typeof a.size === "number" ? a.size : null;
      if (!caminho) { invalidas.push(nome + " (sem caminho; use o botão Buscar)"); return; }
      if (!classificarMidia(caminho)) {
        invalidas.push(nome + " (formato não aceito; use foto " + EXT_FOTO.join("/") +
                       " ou vídeo " + EXT_VIDEO.join("/") + ")");
        return;
      }
      if (tamanho !== null && tamanho <= 0) { invalidas.push(nome + " (arquivo vazio)"); return; }
      if (tamanho !== null && tamanho > TAMANHO_MAX_MIDIA) {
        invalidas.push(nome + " (maior que 2 GB)"); return;
      }
      validas.push(caminho);
    });
    return { validas: validas, invalidas: invalidas };
  }
  function novoSlide(d) {
    d = d || {};
    var imagem = normalizarCaminhoMidia(d.imagem || "");
    return { kicker: d.kicker || "", headline: d.headline || "", sub: d.sub || "",
             tag: d.tag || "", imagem: imagem,
             tipoMidia: imagem ? classificarMidia(imagem) : "" };
  }
  // Quantidade automatica: a quantidade de arquivos define a de cards.
  // Puro: recebe os slides atuais e devolve {slides, resultado} sem mutar
  // a lista de entrada (o painel troca o estado pelo retorno).
  function aplicarMidias(slidesAtuais, arquivos, indiceAlvo, modoConjunto) {
    var slides = (slidesAtuais || []).map(novoSlide);
    function qtd() {
      return slides.filter(function (s) { return s.imagem && s.imagem.trim(); }).length;
    }
    var v = validarMidias(arquivos);
    var resultado = { aplicadas: 0, invalidas: v.invalidas, removidos: 0,
                      excedentes: 0, totalCards: slides.length, qtdMidias: qtd() };
    if (!v.validas.length) return { slides: slides, resultado: resultado };
    var lista = v.validas;
    if (lista.length > MAX_CARDS) {
      resultado.excedentes = lista.length - MAX_CARDS;
      lista = lista.slice(0, MAX_CARDS);
    }
    function porMidia(slide, caminho) {
      slide.imagem = caminho;
      slide.tipoMidia = classificarMidia(caminho);
      if (/^Foto \d+$/.test(slide.headline || "")) slide.headline = "";
    }
    if (modoConjunto) {
      var antigos = slides;
      slides = lista.map(function (caminho, i) {
        var s = novoSlide(antigos[i] || {});
        porMidia(s, caminho);
        return s;
      });
      if (slides.length < 2) slides.push(novoSlide());
      resultado.removidos = Math.max(0, antigos.length - lista.length);
      resultado.aplicadas = lista.length;
    } else {
      var inicio = Math.max(0, Math.min(indiceAlvo || 0, slides.length));
      lista.forEach(function (caminho, k) {
        var pos = inicio + k;
        if (pos >= MAX_CARDS) { resultado.excedentes++; return; }
        if (pos >= slides.length) slides.push(novoSlide());
        porMidia(slides[pos], caminho);
        resultado.aplicadas++;
      });
    }
    resultado.totalCards = slides.length;
    resultado.qtdMidias = qtd();
    return { slides: slides, resultado: resultado };
  }
  function reordenar(slidesAtuais, de, para) {
    var slides = (slidesAtuais || []).map(novoSlide);
    if (de === para || de < 0 || para < 0 || de >= slides.length || para >= slides.length) {
      return { slides: slides, moveu: false };
    }
    var item = slides.splice(de, 1)[0];
    slides.splice(para, 0, item);
    return { slides: slides, moveu: true };
  }

  // Identidade da operacao (idempotencia): mesmo conteudo = mesmo id.
  // FNV-1a 32 bits sobre JSON canonico (chaves ordenadas). O host
  // ExtendScript tem a mesma funcao (ORBE_DOMAIN no hostscript.jsx);
  // tests/test-domain.js confere a paridade painel x host.
  function canonico(v) {
    if (v === null || v === undefined) return "null";
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    if (typeof v === "string") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]";
    var chaves = Object.keys(v).filter(function (k) {
      return k !== "operacaoId" && k.charAt(0) !== "_" && v[k] !== undefined;
    }).sort();
    return "{" + chaves.map(function (k) {
      return JSON.stringify(k) + ":" + canonico(v[k]);
    }).join(",") + "}";
  }
  function operacaoId(cfg) {
    var s = canonico(cfg || {});
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i) & 0xff;
      h = (h * 0x01000193) >>> 0;
      var alto = (s.charCodeAt(i) >> 8) & 0xff;
      if (alto) { h ^= alto; h = (h * 0x01000193) >>> 0; }
    }
    return "orbe-" + ("0000000" + h.toString(16)).slice(-8);
  }

  function versaoMaior(a, b) {
    var pa = String(a || "0").split("."), pb = String(b || "0").split("."), i;
    for (i = 0; i < 3; i++) {
      var na = parseInt(pa[i] || "0", 10), nb = parseInt(pb[i] || "0", 10);
      if (na > nb) return true;
      if (na < nb) return false;
    }
    return false;
  }

  // Canais de atualizacao: beta so entra com opt-in explicito do usuario.
  var CANAIS = {
    estavel: { arquivo: "version.json", rotulo: "Estável" },
    beta: { arquivo: "version-beta.json", rotulo: "Beta (teste)" }
  };
  function canalAtual(optInBeta) { return optInBeta ? "beta" : "estavel"; }

  // Variantes do pack. O canal de atualizacao serve os arquivos do painel
  // (hoje os da variante oficial em painel/); gravar esses bytes por cima
  // de uma instalacao TESTE/BETATESTER converteria a variante e derrubaria
  // o trial de 90 dias (furo corrigido na Alpha 0.52). Por isso o
  // atualizador confere o hash dos bytes baixados e depois reaplica, de
  // forma deterministica, a identidade da variante INSTALADA (VARIANTE no
  // main.js, bundle/menu no manifest, rotulo no index.html) antes de
  // gravar. Marcador ausente = recusa sem tocar na instalacao.
  var VARIANTES = {
    oficial: { sufixoBundle: "", rotulo: "" },
    teste: { sufixoBundle: ".teste", rotulo: " TESTE" },
    betatester: { sufixoBundle: ".betatester", rotulo: " BETATESTER" }
  };
  function varianteValida(v) {
    return Object.prototype.hasOwnProperty.call(VARIANTES, String(v || ""));
  }
  // Se o version.json declarar a variante que serve e ela nao for a
  // instalada, o canal esta servindo a variante errada: recusar, nunca
  // converter. Sem declaracao, vale a preservacao local abaixo.
  function varianteCanalCompativel(info, varianteInstalada) {
    if (!info || typeof info !== "object") return true;
    var declarada = info.variante || info.variant || "";
    if (!declarada) return true;
    return String(declarada).toLowerCase() === String(varianteInstalada || "");
  }
  function preservarVariante(arquivos, varianteInstalada) {
    var v = String(varianteInstalada || "");
    if (!varianteValida(v) || !arquivos) {
      return { ok: false, code: "UPDATE_SEM_MARCADOR_VARIANTE",
               message: ERROS.UPDATE_SEM_MARCADOR_VARIANTE };
    }
    var meta = VARIANTES[v];
    var saida = {};
    Object.keys(arquivos).forEach(function (rel) { saida[rel] = arquivos[rel]; });
    var main = String(saida["client/main.js"] || "");
    // Marcador atual: VARIANTE_EMPACOTADA (0.52+). O antigo (<=0.51,
    // var VARIANTE) tambem e aceito p/ canal servindo arquivo velho.
    var marcadorMain = /var VARIANTE(?:_EMPACOTADA)? = "(oficial|teste|betatester)";/g;
    var achadosMain = main.match(marcadorMain) || [];
    if (achadosMain.length !== 1) {
      return { ok: false, code: "UPDATE_SEM_MARCADOR_VARIANTE",
               message: ERROS.UPDATE_SEM_MARCADOR_VARIANTE };
    }
    saida["client/main.js"] = main.replace(marcadorMain, function (trecho) {
      return trecho.indexOf("_EMPACOTADA") >= 0
        ? 'var VARIANTE_EMPACOTADA = "' + v + '";'
        : 'var VARIANTE = "' + v + '";';
    });
    var manifest = String(saida["CSXS/manifest.xml"] || "");
    var bundle = "com.andreferreira.carrosselae" + meta.sufixoBundle;
    var manifestNovo = manifest
      .replace(/com\.andreferreira\.carrosselae(?:\.teste|\.betatester)?\.panel/g,
               bundle + ".panel")
      .replace(/ExtensionBundleId="com\.andreferreira\.carrosselae(?:\.teste|\.betatester)?"/g,
               'ExtensionBundleId="' + bundle + '"')
      .replace(/<Menu>(?:ORBE|PixelOrbit) — Carousel Studio(?: TESTE| BETATESTER)?<\/Menu>/g,
               "<Menu>PixelOrbit — Carousel Studio" + meta.rotulo + "</Menu>")
      .replace(/ExtensionBundleName="(?:ORBE|PixelOrbit) Carousel Studio(?: TESTE| BETATESTER)?"/g,
               'ExtensionBundleName="PixelOrbit Carousel Studio' + meta.rotulo + '"');
    if (manifestNovo.indexOf('ExtensionBundleId="' + bundle + '"') < 0 ||
        manifestNovo.indexOf(bundle + ".panel") < 0 ||
        /\.(teste|betatester)(\.panel|")/.test(
          manifestNovo.replace(new RegExp(bundle.replace(/\./g, "\\."), "g"), ""))) {
      return { ok: false, code: "UPDATE_SEM_MARCADOR_VARIANTE",
               message: ERROS.UPDATE_SEM_MARCADOR_VARIANTE };
    }
    saida["CSXS/manifest.xml"] = manifestNovo;
    // Rotulo no cabecalho do painel: melhor esforco (identidade de verdade
    // e VARIANTE + bundle acima); se o padrao mudar, nao barra a update.
    if (typeof saida["client/index.html"] === "string") {
      saida["client/index.html"] = saida["client/index.html"].replace(
        /(Alpha [\d.]+)(?: TESTE| BETATESTER)?( · nome provisório)?/,
        "$1" + meta.rotulo);
    }
    return { ok: true, arquivos: saida, variante: v };
  }

  // Onboarding completo da primeira execucao (Alpha 0.53): passos na
  // ordem real do fluxo, PT/EN, puros (sem DOM/host) p/ testar fora do
  // AE. O painel (main.js) so desenha spotlight/coach mark e navega as
  // abas; alvo e um seletor do painel real. Trial so e explicado na
  // variante betatester (oficial/teste nao veem texto de trial/venda).
  function tourIdioma(locale) {
    var loc = String(locale || "");
    if (!loc) return "pt"; // sem locale do host, o painel e pt-BR
    return /^pt/i.test(loc) ? "pt" : "en";
  }
  var TOUR_TEXTOS = {
    pt: {
      progresso: "Passo {n} de {total}", voltar: "Voltar", proximo: "Próximo",
      comecar: "Começar", concluir: "Concluir", pular: "Pular tour",
      exemplo: "Usar o exemplo", fechar: "Fechar tour", idioma: "EN",
      idiomaRotulo: "Ver o tour em inglês"
    },
    en: {
      progresso: "Step {n} of {total}", voltar: "Back", proximo: "Next",
      comecar: "Start", concluir: "Finish", pular: "Skip tour",
      exemplo: "Use the example", fechar: "Close tour", idioma: "PT",
      idiomaRotulo: "Ver o tour em português"
    }
  };
  function tourPassos(variante, idioma) {
    var en = idioma === "en";
    var beta = variante === "betatester";
    function p(id, aba, alvo, pt, enT, acao) {
      var t = en ? enT : pt;
      return { id: id, aba: aba, alvo: alvo, titulo: t[0], texto: t[1],
               dica: t[2] || "", acao: acao || "" };
    }
    return [
      p("boas-vindas", "criar", "#stage",
        ["Bem-vindo ao PixelOrbit",
         "Em cerca de 1 minuto você sai daqui com o primeiro carrossel criado na sua comp. Nada muda no After Effects até você clicar em criar — e dá para pular este tour quando quiser." +
           (beta ? " Esta é a versão de teste de 90 dias; o último passo explica como funciona." : ""),
         "Use Próximo/Voltar, as setas do teclado ou Pular tour. Esc também pula."],
        ["Welcome to PixelOrbit",
         "In about a minute you will have your first carousel created in your comp. Nothing changes in After Effects until you click create — and you can skip this tour at any time." +
           (beta ? " This is the 90-day trial version; the last step explains how it works." : ""),
         "Use Next/Back, the arrow keys, or Skip tour. Esc skips too."]),
      p("midias", "cards", "#dropMidia",
        ["1 · Traga suas fotos e vídeos",
         "Na aba Cards, arraste fotos e vídeos para esta área — vários de uma vez, foto e vídeo misturados. Sem arrastar, clique em Buscar fotos/vídeos e selecione os arquivos.",
         "Pelo teclado: foque esta área e aperte Enter para abrir o Buscar."],
        ["1 · Bring your photos and videos",
         "In the Cards tab, drag photos and videos into this area — several at once, photos and videos mixed. Or click Browse photos/videos and pick the files.",
         "Keyboard: focus this area and press Enter to open the file picker."]),
      p("quantidade", "cards", "#qtdMidias",
        ["2 · A quantidade de cards é automática",
         "A quantidade de arquivos vira a quantidade de cards, sozinha (de 2 a 12). Soltar um conjunto novo substitui o anterior; soltar sobre um card troca aquele card e os extras entram no fim.",
         "Reordene arrastando pela alça ↕ de cada card."],
        ["2 · Card count is automatic",
         "The number of files becomes the number of cards, automatically (2 to 12). Dropping a new set replaces the previous one; dropping onto a card swaps that card and extras are appended.",
         "Reorder by dragging each card's ↕ handle."]),
      p("previa", "criar", "#stage",
        ["3 · Confira na prévia",
         "A prévia central anima o carrossel do jeito que ele vai nascer: modo, formato, cores e material. Troque o modo na galeria abaixo dela. É só prévia — nada muda no After Effects ainda.",
         "Pausar congela a prévia; Modo leve alivia painéis mais fracos."],
        ["3 · Check the preview",
         "The central preview animates the carousel exactly as it will be created: mode, format, colors and material. Switch modes in the gallery below it. It is only a preview — nothing changes in After Effects yet.",
         "Pause freezes the preview; Light mode helps weaker machines."]),
      p("headline", "cards", "#slides textarea[data-campo=\"headline\"]",
        ["4 · Headline é opcional",
         "Cada card pode ter kicker, headline e texto de apoio — mas nenhum é obrigatório. Sem headline, o card é só a foto/vídeo, limpo. Preencha só o que fizer sentido.",
         "Sem mídia e sem texto, o card usa número gigante e forma de destaque."],
        ["4 · Headline is optional",
         "Each card can have a kicker, headline and supporting text — but none of them is required. With no headline, the card is just the photo/video, clean. Fill in only what makes sense.",
         "With no media and no text, the card uses a giant number and accent shape."]),
      p("exemplo", "cards", "#btnExemplo",
        ["5 · Sem mídia perfeita? Use o exemplo",
         "O botão Exemplo preenche 5 cards prontos para criar e testar agora, sem precisar das fotos finais. Se você já trouxe mídias, elas são preservadas — o exemplo só completa os textos vazios.",
         "Depois é só trocar as mídias e clicar em criar de novo."],
        ["5 · No perfect media yet? Use the example",
         "The Example button fills 5 ready-made cards so you can create and test right now, without the final photos. If you already added media, it is preserved — the example only fills empty text.",
         "Later, just swap the media and click create again."], "exemplo"),
      p("criar", "criar", "#btnCriar",
        ["6 · Criar o carrossel na sua comp",
         "Criar carrossel monta uma comp exclusiva dentro do seu projeto, com as mídias guardadas e tudo editável na camada CONTROLE. Sua comp e seus arquivos originais não são alterados, e nada é renderizado sem você mandar.",
         "O PixelOrbit vive só no After Effects: é aqui que o carrossel nasce e fica editável."],
        ["6 · Create the carousel in your comp",
         "Create carousel builds an exclusive comp inside your project, with your media stored and everything editable on the CONTROLE layer. Your comp and original files are untouched, and nothing renders unless you ask.",
         "PixelOrbit lives in After Effects only: this is where the carousel is created and stays editable."]),
      p("desfazer", "criar", "#maisAcoes",
        ["7 · Desfazer é um Ctrl+Z só",
         "A criação inteira entra num grupo de desfazer só: um Ctrl+Z (Cmd+Z no Mac) desfaz tudo. Para tirar só o carrossel depois, abra esta área acima do Criar e use Remover carrossel criado — o resto do projeto fica.",
         "Render, ponte 3D e atualizar mídias também moram aqui."],
        ["7 · Undo is a single Ctrl+Z",
         "The whole creation is one undo group: a single Ctrl+Z (Cmd+Z on Mac) undoes everything. To remove only the carousel later, open this area above Create and use Remove created carousel — the rest of the project stays.",
         "Render, 3D bridge and media update also live here."]),
      p("presets", "criar", "#presetsCard",
        ["8 · Presets guardam seu estilo",
         "Meus presets, na aba Carrossel, salva modo, estilo e textos para reaplicar depois — e exporta/importa em JSON para levar a outro computador. Caminhos das suas mídias nunca entram no preset exportado.",
         "Ao aplicar um preset, as mídias atuais ficam onde estão."],
        ["8 · Presets keep your style",
         "My presets, in the Carousel tab, saves mode, style and text to reapply later — and exports/imports JSON to take to another computer. Your media paths never go into an exported preset.",
         "Applying a preset keeps your current media in place."]),
      p("ajuda", "atualizacoes", "#atualizacoesCard",
        ["9 · Atualizações, diagnóstico e ajuda",
         "A aba Atualizações (trilho à esquerda) confere versão nova sozinha e guarda as novidades. Copiar diagnóstico copia versão do PixelOrbit e do programa, sem nome de comp ou clipe, para colar onde for pedir ajuda — nada é enviado automaticamente.",
         "É aqui, em Ajuda, que fica o botão para ver este tour de novo."],
        ["9 · Updates, diagnostics and help",
         "The Updates tab (left rail) checks for new versions by itself and keeps the changelog. Copy diagnostics copies the PixelOrbit and host versions, with no comp or clip names, to paste wherever you ask for help — nothing is sent automatically.",
         "This is also where Help keeps the button to watch this tour again."]),
      beta
        ? p("trial", "atualizacoes", "#atualizacoesCard",
          ["10 · Seu período de teste: 90 dias",
           "O teste começa na primeira abertura e dura 90 dias, com tudo liberado. Atualizar o PixelOrbit não zera o prazo. Quando terminar, o botão Criar bloqueia e aparece um botão para falar com a gente e continuar usando — sem chave para digitar.",
           "Seu trabalho e seus presets continuam no seu computador."],
          ["10 · Your trial: 90 days",
           "The trial starts on first open and lasts 90 days, with everything unlocked. Updating PixelOrbit does not reset the clock. When it ends, the Create button locks and a button appears to talk to us and keep using it — no key to type.",
           "Your work and presets stay on your computer."])
        : p("pronto", "criar", "#btnCriar",
          ["10 · Pronto: é só criar",
           "Arraste as mídias na aba Cards, confira a prévia e clique em Criar carrossel. Este tour não aparece de novo — se quiser rever, ele fica em Atualizações > Ajuda.",
           "Bom carrossel!"],
          ["10 · Ready: just create",
           "Drag your media in the Cards tab, check the preview and click Create carousel. This tour will not show again — to watch it later, it lives in Updates > Help.",
           "Happy carousel!"])
    ];
  }

  // Changelog local (aba Atualizacoes). O canal pode mandar o dele em
  // info.changelog (lista de textos); aqui fica o da versao instalada.
  var CHANGELOG = [
    { versao: "Alpha 0.63", notas: [
      "Botao de contato abre de verdade (API certa do CEP).",
      "Atualizador le com teto durante o download e nao declara restaurado sem conferir.",
      "Texto com caractere quebrado nao mata o clique; aviso de reiniciar dispensado nao volta."] },
    { versao: "Alpha 0.62", notas: [
      "Sucesso só com conferência de verdade: cards criados contados contra os pedidos em todo modo (anel, selecionadas e reaplicar), mídia que sumiu do disco barra a criação nomeando o arquivo em vez de virar card numerado, e render/atualizar mídias parcial aparece como parcial, nunca como pronto.",
      "Circular 2D agora cabe na comp em 16:9, 4:5, 9:16 e 1:1; a prévia usa o mesmo mapa de modos, formato, escala, espaçamento e verso do motor, e o preview animado deixa escolher qual comp ver (slides um a um).",
      "Camadas selecionadas preservam trim, transform, máscara, efeitos e time-remap viáveis, nomeando o que não deu para preservar; Remover não apaga reaproveitamento seu fora do carrossel.",
      "Modo leve de verdade: desliga o visual premium pesado no motor e a prévia animada/miniaturas/base64 no painel (o padrão continua premium; ligue o leve em PC fraco). Atualizador inclui o ícone, aceita arquivo novo declarado no canal, limita download, poda backups e confere o rollback no disco. Token do GitHub removido: canal público, sem chave guardada no painel."
    ] },
    { versao: "Alpha 0.61", notas: [
      "Onboarding restaurado: o tour de primeira abertura volta a aparecer (X, Pular tour e Começar, em português ou inglês, no tema grafite + verde-limão). Quem já usava também vê uma vez nesta versão — antes, ter sessão/presets salvos marcava o tour como visto sem ele nunca ter aparecido.",
      "Concluir, pular ou fechar no X grava e o tour não repete; para rever, Atualizações > Ajuda > Ver o tour de novo. Funções e variantes iguais às da 0.60."
    ] },
    { versao: "Alpha 0.60", notas: [
      "Correção da criação 3D: a escala dos cards no anel, no linear e no texto 3D usava 2 valores numa camada 3D, a expressão quebrava e a criação inteira era desfeita. Agora usa 3 valores e o carrossel nasce.",
      "Carrossel de texto: a palavra entra mesmo com \"Textos nos cards\" desligado, e o preview animado abre sozinho depois de criar, igual ao carrossel de foto.",
      "Preview animado menor e mais leve (16 frames), com erro visível se os frames não saírem — nada de espera muda ou infinita.",
      "Foto arrastada como endereço file:// importa pelo caminho real; painel compacto (320–400 px), prévia menor e tour com botão X."
    ] },
    { versao: "Alpha 0.58", notas: [
      "Correção do caminho da extensão: o painel lia o endereço da própria pasta no formato file:///... e a detecção de variante, a atualização e a criação podiam não achar a pasta instalada (principalmente com espaço ou acento no nome do usuário). Agora normaliza igual à Adobe. Nada mudou nas funções."
    ] },
    { versao: "Alpha 0.57", notas: [
      "Correção de host: o PixelOrbit é só do After Effects e não aparece mais no menu Extensões do Premiere, onde ele não funciona. Nada mudou nas funções do After Effects."
    ] },
    { versao: "Alpha 0.56", notas: [
      "Mega revisão: atualização à prova de falha — estados claros (verificando/baixando/conferindo/gravando), sucesso só depois de conferir a versão gravada no disco, aviso de reiniciar persistente mesmo sem internet e diagnóstico com estado da atualização.",
      "Instalador alternativo confere a versão instalada no disco antes de declarar sucesso; falha restaura a anterior."
    ] },
    { versao: "Alpha 0.55", notas: [
      "Nova identidade visual do pack Pixel: grafite com verde-limão neon no painel, logo e onboarding. Só o visual mudou — funções, variantes e configurações continuam os mesmos."
    ] },
    { versao: "Alpha 0.54", notas: [
      "Novo nome: PixelOrbit (antes ORBE). Só a exibição mudou — funções, variantes, configurações, prazo de teste e atualizações continuam os mesmos."
    ] },
    { versao: "Alpha 0.53", notas: [
      "Onboarding completo na primeira abertura: tour guiado com spotlight na ordem real do fluxo (mídias, quantidade automática, prévia, headline opcional, exemplo, criar, desfazer, presets, atualizações/diagnóstico), em português ou inglês, pulável sempre e sem repetir depois.",
      "Quem já usava o PixelOrbit não é interrompido: o tour novo só aparece na primeira execução; para rever, Atualizações > Ajuda > Ver o tour de novo.",
      "Exemplo preserva as mídias já trazidas e só completa textos vazios."
    ] },
    { versao: "Alpha 0.52", notas: [
      "Atualização preserva a variante instalada (TESTE/BETATESTER não viram oficial; trial de 90 dias intacto).",
      "Modos da galeria que faltavam no seletor voltaram a funcionar (Grade Radial/Morph/Esfera, Screen Wall, Sequenciador, Carrossel de Texto).",
      "Trial resiste a relógio voltado e a dado corrompido; sessões e backups separados por variante.",
      "Preflight de dados no host, render sem sobrescrever arquivo e preview sem travar a resolução da comp."
    ] },
    { versao: "Alpha 0.51", notas: [
      "Redesign visual completo: painel minimalista, prévia do carrossel como peça central.",
      "Zona de arrastar fotos/vídeos mais clara, miniaturas maiores e barra de criar limpa.",
      "Contraste, foco de teclado e painel estreito conferidos; nenhuma função mudou."
    ] },
    { versao: "Alpha 0.50", notas: [
      "Botão de contato/chave abre o link de verdade; sem link, avisa claro.",
      "Exportar JSON não apaga arquivo existente: permissão, confirmação e troca conferida.",
      "Carrossel entra na sua comp no tempo zero, não na agulha.",
      "Expressão quebrada barra o Pronto com código e rollback.",
      "Render confere o módulo de saída por comp; camada sem foto/vídeo é recusada antes."
    ] },
    { versao: "Alpha 0.49", notas: [
      "Presets do usuário com importar/exportar.",
      "Tour de primeiro uso (pulável) e modo leve.",
      "Cache de prévia, changelog e canal beta opcional.",
      "Remover carrossel criado e reaplicar sem duplicar.",
      "Diagnóstico completo em 1 clique, sem dado pessoal e sem envio automático."
    ] },
    { versao: "Alpha 0.48", notas: [
      "Arrastar fotos/vídeos, botão Buscar múltiplo e quantidade automática de cards (máx. 12)."
    ] },
    { versao: "Alpha 0.47", notas: [
      "Correções da auditoria: painel abre, erros com código, leitura de volta e rollback."
    ] }
  ];

  // Presets do usuario: estilo/modo/textos. Caminhos de midia NAO entram no
  // preset exportado (dado pessoal do PC); ao aplicar, as midias atuais sao
  // preservadas por posicao.
  var MODOS = ["coverflow", "curvedwall", "orbit", "stack", "esfera",
    "cccylinder", "cilindro", "hexagono", "linear", "texto3d",
    "circular2d", "exponencial", "caminho", "grade", "slides",
    "graderadial", "grademorph", "gradeesfera", "screenwall",
    "sequenciador", "textcarousel"];
  function textoLimpo(v, max) {
    return String(v == null ? "" : v).slice(0, max || 300);
  }
  function montarPreset(nome, cfg) {
    cfg = cfg || {};
    return {
      tipo: "orbe-preset", versaoPreset: 1,
      nome: textoLimpo(nome || "Meu preset", 60),
      config: {
        titulo: textoLimpo(cfg.titulo, 120), modo: cfg.modo || "cilindro",
        orientacao: cfg.orientacao || "horizontal",
        fonteItens: "painel", caminhoForma: cfg.caminhoForma || "s",
        pausa: cfg.pausa, espacamento: cfg.espacamento,
        largura: cfg.largura, altura: cfg.altura, duracao: cfg.duracao,
        animacao: cfg.animacao, giro: cfg.giro, cardAspecto: cfg.cardAspecto,
        estilo: cfg.estilo, cores: cfg.cores || {},
        handle: textoLimpo(cfg.handle, 60), fonte: cfg.fonte,
        opcoes: cfg.opcoes || {}, premium: cfg.premium || {},
        avancado: cfg.avancado || {}, midiaOpcoes: cfg.midiaOpcoes || {},
        slides: (cfg.slides || []).slice(0, MAX_CARDS).map(function (s) {
          return { kicker: textoLimpo(s.kicker, 80),
                   headline: textoLimpo(s.headline, 200),
                   sub: textoLimpo(s.sub, 300), tag: textoLimpo(s.tag, 60),
                   imagem: "" };
        })
      }
    };
  }
  function validarPreset(obj) {
    if (!obj || typeof obj !== "object" || obj.tipo !== "orbe-preset" ||
        !obj.config || typeof obj.config !== "object") {
      return { ok: false, code: "PRESET_INVALIDO", message: ERROS.PRESET_INVALIDO };
    }
    var cfg = obj.config;
    if (MODOS.indexOf(cfg.modo) < 0) {
      return { ok: false, code: "PRESET_INVALIDO",
               message: "Preset com modo desconhecido (" + textoLimpo(cfg.modo, 40) + ")." };
    }
    // Re-monta para limpar campos estranhos e limitar tamanhos.
    var limpo = montarPreset(obj.nome, cfg);
    if (limpo.config.slides.length < 2) {
      return { ok: false, code: "PRESET_INVALIDO",
               message: "Preset precisa de pelo menos 2 cards de texto." };
    }
    return { ok: true, preset: limpo };
  }

  // Diagnostico sem dado pessoal: tira caminhos de arquivo e nomes entre
  // aspas (comp/clipe/camada) de qualquer texto que va para o relatorio.
  function sanitizarDiagnostico(texto) {
    return String(texto == null ? "" : texto)
      .replace(/\b(?:github_pat_|ghp_|gho_|ghu_|ghs_|ghr_)[A-Za-z0-9_]+/g, "[chave]")
      .replace(/[A-Za-z]:\\[^\s"']+/g, "[caminho]")
      .replace(/\/(?:Users|home|Volumes|tmp|var)\/[^\s"']+/g, "[caminho]")
      .replace(/'[^']{2,80}'/g, "'[nome]'")
      .replace(/"[^"]{2,80}"/g, '"[nome]"')
      .slice(0, 4000);
  }

  // Cache LRU simples p/ previa (imagens do Stage / frames do preview).
  function criarCache(maxItens) {
    var mapa = {}, ordem = [];
    return {
      get: function (chave) {
        if (!(chave in mapa)) return undefined;
        ordem = ordem.filter(function (c) { return c !== chave; });
        ordem.push(chave);
        return mapa[chave];
      },
      set: function (chave, valor) {
        if (chave in mapa) ordem = ordem.filter(function (c) { return c !== chave; });
        mapa[chave] = valor; ordem.push(chave);
        while (ordem.length > (maxItens || 12)) delete mapa[ordem.shift()];
      },
      limpar: function () { mapa = {}; ordem = []; },
      tamanho: function () { return ordem.length; }
    };
  }


  // Script painel->host seguro (0.63): surrogate solto fazia
  // encodeURIComponent lancar URIError e matar o clique sem status.
  function montarScriptHost(fn, payload) {
    var json = JSON.stringify(payload || {})
      .replace(/\\ud[89ab][0-9a-f]{2}\\ud[c-f][0-9a-f]{2}/gi,
               function (m) { return "\u0001" + m.slice(1); })
      .replace(/\\ud[89ab][0-9a-f]{2}/gi, "\\ufffd")
      .replace(/\\ud[c-f][0-9a-f]{2}/gi, "\\ufffd")
      .replace(/\u0001/g, "\\");
    return String(fn).replace(/[^A-Za-z0-9_]/g, "") +
      '(decodeURIComponent("' + encodeURIComponent(json) + '"))';
  }

  global.ORBE_DOMAIN = {
    montarScriptHost: montarScriptHost,
    MAX_CARDS: MAX_CARDS, EXT_FOTO: EXT_FOTO, EXT_VIDEO: EXT_VIDEO,
    TAMANHO_MAX_MIDIA: TAMANHO_MAX_MIDIA, ERROS: ERROS,
    mensagemErro: mensagemErro, normalizarResposta: normalizarResposta,
    normalizarCaminhoMidia: normalizarCaminhoMidia,
    extensaoMidia: extensaoMidia, classificarMidia: classificarMidia,
    nomeArquivo: nomeArquivo, validarMidias: validarMidias,
    novoSlide: novoSlide, aplicarMidias: aplicarMidias, reordenar: reordenar,
    canonico: canonico, operacaoId: operacaoId, versaoMaior: versaoMaior,
    CANAIS: CANAIS, canalAtual: canalAtual, CHANGELOG: CHANGELOG,
    VARIANTES: VARIANTES, varianteValida: varianteValida,
    varianteCanalCompativel: varianteCanalCompativel,
    preservarVariante: preservarVariante,
    MODOS: MODOS, montarPreset: montarPreset, validarPreset: validarPreset,
    sanitizarDiagnostico: sanitizarDiagnostico, criarCache: criarCache,
    tourIdioma: tourIdioma, TOUR_TEXTOS: TOUR_TEXTOS, tourPassos: tourPassos,
    MAPA_MODOS: MAPA_MODOS, modoCanonico: modoCanonico,
    minimoCards: minimoCards, tamanhoCard: tamanhoCard,
    geometriaCircular: geometriaCircular,
    arquivoAtualizacaoValido: arquivoAtualizacaoValido,
    listaArquivosAtualizacao: listaArquivosAtualizacao
  };
})(typeof window !== "undefined" ? window : this);

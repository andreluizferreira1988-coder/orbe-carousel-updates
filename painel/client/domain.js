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
  function numeroFinito(v, padrao) {
    var n = Number(v);
    return isFinite(n) ? n : padrao;
  }
  function tamanhoCard(W, H, aspecto) {
    // Entrada corrompida (sessao/preset) nunca vira card NaN/negativo:
    // dimensao/aspecto invalidos voltam ao formato padrao do painel.
    W = Math.max(64, Math.min(7680, numeroFinito(W, 1080)));
    H = Math.max(64, Math.min(7680, numeroFinito(H, 1350)));
    aspecto = numeroFinito(aspecto, 0.8);
    if (aspecto <= 0) aspecto = 0.8;
    aspecto = Math.max(0.1, Math.min(4, aspecto));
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
    W = Math.max(64, Math.min(7680, numeroFinito(W, 1080)));
    H = Math.max(64, Math.min(7680, numeroFinito(H, 1080)));
    cardW = Math.max(1, Math.min(7680, numeroFinito(cardW, 1)));
    cardH = Math.max(1, Math.min(7680, numeroFinito(cardH, 1)));
    espacamento = Math.max(-0.4, Math.min(1.2, numeroFinito(espacamento, 0)));
    var menor = Math.min(W, H);
    var disponivel = menor / 2 - menor * 0.02;
    var meiaDiagonal = Math.sqrt(cardW * cardW + cardH * cardH) / 2;
    var raio = menor * 0.30 * (1 + espacamento);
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
  // extensao conhecida, sem "..", teto de 80 arquivos (biblioteca de assets da 0.64 entra).
  var EXT_ATUALIZACAO = ["js", "css", "html", "xml", "jsx", "png", "svg", "json", "ttf", "txt"];
  function arquivoAtualizacaoValido(rel) {
    var r = String(rel || "");
    if (!/^[A-Za-z0-9_\-\.]+(\/[A-Za-z0-9_\-\.]+)*$/.test(r)) return false;
    if (r.indexOf("..") >= 0) return false;
    // ".js" / "client/.js" nao e arquivo do painel: basename precisa
    // ter nome antes da extensao (dotfile nao entra pelo canal).
    var baseNome = r.split("/").pop();
    if (baseNome.charAt(0) === "." || baseNome.indexOf(".") <= 0) return false;
    var ext = r.split(".").pop().toLowerCase();
    return EXT_ATUALIZACAO.indexOf(ext) >= 0;
  }
  function listaArquivosAtualizacao(base, declarados) {
    var saida = [], vistos = {};
    // version.json corrompido: so lista de verdade entra; string/objeto/
    // numero no lugar da lista e ignorado, nunca lanca nem vira arquivo.
    (Array.isArray(base) ? base : [])
      .concat(Array.isArray(declarados) ? declarados : [])
      .forEach(function (rel) {
      /* duplicado por caixa (Client/Main.js) sobrescreveria no
         Windows: dedupe case-insensitive, fica o primeiro. */
      var chave = String(rel).toLowerCase();
      if (arquivoAtualizacaoValido(rel) && !vistos[chave] && saida.length < 80) {
        vistos[chave] = 1; saida.push(rel);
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
    UPDATE_SEM_MARCADOR_VARIANTE: "Não confirmei a variante nos arquivos baixados; atualização recusada sem alterar nada.",
    AUTOTESTE_FALHOU: "O autoteste do painel achou um problema. Veja a causa e o conserto abaixo e copie o diagnóstico.",
    ESTADO_RECUPERADO: "Um estado salvo estava corrompido e foi recuperado sem apagar o que dava para aproveitar.",
    OPERACAO_CANCELADA: "Operação cancelada antes de começar. Nada foi alterado no projeto."
  };
  function mensagemErro(codigo) {
    return ERROS[codigo] || ERROS.HOST_ERRO;
  }
  // Normaliza qualquer resposta do host para o contrato {ok, code, message}.
  function normalizarResposta(out) {
    if (!out || typeof out !== "object" || Array.isArray(out)) {
      return { ok: false, code: "HOST_SEM_RESPOSTA", message: ERROS.HOST_SEM_RESPOSTA };
    }
    // Sucesso so com ok === true (booleano do host). ok "sim"/1/{} de
    // resposta corrompida/misturada e falha nomeada, nunca Pronto.
    if (out.ok !== true) {
      if (out.ok !== false) {
        // ok "sim"/1/{}: resposta invalida; a mensagem dela nao e
        // confiavel (podia dizer "Pronto") — falha nomeada generica.
        return { ok: false, code: "HOST_SEM_RESPOSTA",
          message: ERROS.HOST_SEM_RESPOSTA };
      }
      out.ok = false;
      if (!out.code || typeof out.code !== "string") out.code = "HOST_ERRO";
      if (!out.message || typeof out.message !== "string")
        out.message = mensagemErro(out.code);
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
    (Array.isArray(arquivos) ? arquivos : []).forEach(function (a) {
      var caminho = normalizarCaminhoMidia(
        typeof a === "string" ? a : (a && (a.path || a.caminho || "")));
      var nome = (a && a.name) || nomeArquivo(caminho) || "arquivo";
      var tamanho = a && typeof a.size === "number" && isFinite(a.size)
        ? a.size : null;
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
    if (!d || typeof d !== "object" || Array.isArray(d)) d = {};
    function txt(v) {
      return (typeof v === "string" || typeof v === "number") ? String(v) : "";
    }
    var imagem = normalizarCaminhoMidia(
      typeof d.imagem === "string" ? d.imagem : "");
    return { kicker: txt(d.kicker), headline: txt(d.headline), sub: txt(d.sub),
             tag: txt(d.tag), imagem: imagem,
             tipoMidia: imagem ? classificarMidia(imagem) : "" };
  }
  // Quantidade automatica: a quantidade de arquivos define a de cards.
  // Puro: recebe os slides atuais e devolve {slides, resultado} sem mutar
  // a lista de entrada (o painel troca o estado pelo retorno).
  function aplicarMidias(slidesAtuais, arquivos, indiceAlvo, modoConjunto) {
    var slides = (Array.isArray(slidesAtuais) ? slidesAtuais : [])
      .slice(0, MAX_CARDS).map(novoSlide);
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
      var inicio = Math.max(0, Math.min(
        Math.floor(numeroFinito(indiceAlvo, 0)), slides.length));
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
    var slides = (Array.isArray(slidesAtuais) ? slidesAtuais : [])
      .map(novoSlide);
    if (!isFinite(de) || !isFinite(para) ||
        Math.floor(de) !== de || Math.floor(para) !== para ||
        de === para || de < 0 || para < 0 ||
        de >= slides.length || para >= slides.length) {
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
    // Versao do canal fora do formato x[.y[.z]] numerico nao oferece
    // atualizacao (fail-closed), em vez de comparar NaN e fingir nova.
    var va = String(a == null ? "" : a).trim();
    var vb = String(b == null ? "" : b).trim();
    if (!/^\d+(\.\d+){0,2}$/.test(va) || !/^\d+(\.\d+){0,2}$/.test(vb))
      return false;
    var pa = va.split("."), pb = vb.split("."), i;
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
    var loc = String(locale || "").trim();
    if (!loc) return "pt"; // sem locale do host, o painel e pt-BR
    return /^pt(?:[-_]|$)/i.test(loc) ? "pt" : "en";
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
         "Na tela principal, arraste fotos e vídeos para esta área — vários de uma vez, foto e vídeo misturados. Sem arrastar, clique em Buscar fotos/vídeos e selecione os arquivos.",
         "Pelo teclado: foque esta área e aperte Enter para abrir o Buscar."],
        ["1 · Bring your photos and videos",
         "On the main screen, drag photos and videos into this area — several at once, photos and videos mixed. Or click Browse photos/videos and pick the files.",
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
         "A prévia central anima o carrossel do jeito que ele vai nascer: modo, formato, cores e material. O modo e o formato ficam logo abaixo; o resto está no Ajuste fino recolhido. É só prévia — nada muda no After Effects ainda.",
         "Pausar congela a prévia; Modo leve alivia painéis mais fracos."],
        ["3 · Check the preview",
         "The central preview animates the carousel exactly as it will be created: mode, format, colors and material. Mode and format sit right below; everything else is in the collapsed Fine tuning. It is only a preview — nothing changes in After Effects yet.",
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
      p("presets", "criar", "#ajusteFino",
        ["8 · Presets guardam seu estilo",
         "Meus presets, dentro do Ajuste fino recolhido, salva modo, estilo e textos para reaplicar depois — e exporta/importa em JSON para levar a outro computador. Caminhos das suas mídias nunca entram no preset exportado.",
         "Ao aplicar um preset, as mídias atuais ficam onde estão."],
        ["8 · Presets keep your style",
         "My presets, inside the collapsed Fine tuning, saves mode, style and text to reapply later — and exports/imports JSON to take to another computer. Your media paths never go into an exported preset.",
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
           "Escolha as imagens na tela principal, confira a prévia e clique em Criar carrossel. Este tour não aparece de novo — se quiser rever, ele fica em Atualizações > Ajuda.",
           "Bom carrossel!"],
          ["10 · Ready: just create",
           "Pick your images on the main screen, check the preview and click Create carousel. This tour will not show again — to watch it later, it lives in Updates > Help.",
           "Happy carousel!"])
    ];
  }


  // Biblioteca propria (0.64): fundos/reflexos/sombras/estilos de card,
  // fontes livres, icones e presets proprios dentro do instalador.
  // Assets procedurais proprios (SVG gerado p/ o PixelOrbit) + fontes
  // livres com licenca ao lado em client/assets/fontes/. O motor cria
  // camadas nativas editaveis (nao importa SVG: mais rapido e editavel);
  // os SVG sao a referencia visual fiel da previa/biblioteca.
  var BIBLIOTECA = {
    fundos: [
      { id: "transparente", nome: "Transparente (padrão)" },
      { id: "solido", nome: "Sólido" },
      { id: "degrade", nome: "Degradê" },
      { id: "aurora", nome: "Aurora" },
      { id: "grade", nome: "Grade" },
      { id: "vinheta", nome: "Vinheta" }
    ],
    reflexos: [
      { id: "nenhum", nome: "Nenhum (padrão limpo)" },
      { id: "chao-suave", nome: "Chão suave" },
      { id: "espelho", nome: "Espelho" },
      { id: "brilho", nome: "Brilho" }
    ],
    sombras: [
      { id: "nenhuma", nome: "Nenhuma" },
      { id: "suave", nome: "Suave (padrão)" },
      { id: "contato", nome: "Contato" },
      { id: "dramatica", nome: "Dramática" }
    ],
    estilosCard: [
      { id: "fosco", nome: "Fosco premium" },
      { id: "vidro", nome: "Vidro (liquid glass)" },
      { id: "metal", nome: "Metal dourado" },
      { id: "neon", nome: "Neon" },
      { id: "papel", nome: "Papel editorial" },
      { id: "contorno", nome: "Contorno" }
    ],
    fontes: [
      { id: "LiberationSans-Bold", nome: "Liberation Sans Bold (embutida, OFL)",
        arquivo: "assets/fontes/LiberationSans-Bold.ttf",
        familiaPrevia: "PixelOrbit Liberation Sans" },
      { id: "LiberationSerif-Bold", nome: "Liberation Serif Bold (embutida, OFL)",
        arquivo: "assets/fontes/LiberationSerif-Bold.ttf",
        familiaPrevia: "PixelOrbit Liberation Serif" },
      { id: "DejaVuSans-Bold", nome: "DejaVu Sans Bold (embutida, livre)",
        arquivo: "assets/fontes/DejaVuSans-Bold.ttf",
        familiaPrevia: "PixelOrbit DejaVu Sans" }
    ],
    icones: ["carrossel", "cards", "texto", "finalizar", "atualizar",
             "correcoes", "fundo", "reflexo", "sombra", "estilo", "fonte",
             "preset"],
    presets: [
      { id: "transparente-limpo", nome: "Transparente limpo",
        biblioteca: { fundo: "transparente", reflexo: "nenhum",
                      sombra: "suave", card: "fosco" },
        estilo: "apple-escuro", fonte: "Arial-BoldMT" },
      { id: "transparente-neon", nome: "Transparente neon",
        biblioteca: { fundo: "transparente", reflexo: "brilho",
                      sombra: "contato", card: "neon" },
        estilo: "grafite", fonte: "LiberationSans-Bold" },
      { id: "vidro-limpo", nome: "Vidro limpo",
        biblioteca: { fundo: "degrade", reflexo: "chao-suave",
                      sombra: "suave", card: "vidro" },
        estilo: "apple-escuro", fonte: "LiberationSans-Bold" },
      { id: "metal-dourado", nome: "Metal dourado",
        biblioteca: { fundo: "vinheta", reflexo: "espelho",
                      sombra: "dramatica", card: "metal" },
        estilo: "areia", fonte: "LiberationSerif-Bold" },
      { id: "papel-editorial", nome: "Papel editorial",
        biblioteca: { fundo: "solido", reflexo: "nenhum",
                      sombra: "contato", card: "papel" },
        estilo: "areia", fonte: "LiberationSerif-Bold" },
      { id: "oceano-profundo", nome: "Oceano profundo",
        biblioteca: { fundo: "aurora", reflexo: "chao-suave",
                      sombra: "suave", card: "vidro" },
        estilo: "oceano", fonte: "DejaVuSans-Bold" },
      { id: "grade-lima", nome: "Grade lima",
        biblioteca: { fundo: "grade", reflexo: "brilho",
                      sombra: "contato", card: "contorno" },
        estilo: "lima", fonte: "DejaVuSans-Bold" }
    ]
  };
  function idBiblioteca(lista, valor, padrao) {
    for (var i = 0; i < lista.length; i++)
      if (lista[i].id === valor) return valor;
    return padrao;
  }
  // Normaliza a biblioteca de qualquer origem (painel, preset, sessao
  // antiga): id desconhecido volta ao padrao, fundo transparente e o
  // padrao e fundoComp/reflexo/sombra derivam daqui (uma fonte so).
  function normalizarBiblioteca(bruto, legado) {
    var b = bruto || {}, l = legado || {};
    var fundo = idBiblioteca(BIBLIOTECA.fundos, b.fundo,
      boolEstado(l.fundoComp, false) ? "solido" : "transparente");
    var reflexo = idBiblioteca(BIBLIOTECA.reflexos, b.reflexo,
      l.reflexo === true ? "chao-suave" : "nenhum");
    var sombra = idBiblioteca(BIBLIOTECA.sombras, b.sombra,
      l.sombra === false ? "nenhuma" : "suave");
    var card = idBiblioteca(BIBLIOTECA.estilosCard, b.card,
      idBiblioteca(BIBLIOTECA.estilosCard, l.material, "fosco"));
    return { fundo: fundo, reflexo: reflexo, sombra: sombra, card: card,
             fundoComp: fundo !== "transparente",
             temReflexo: reflexo !== "nenhum",
             temSombra: sombra !== "nenhuma" };
  }
  function inventarioAssets() {
    return { fundos: BIBLIOTECA.fundos.length,
             reflexos: BIBLIOTECA.reflexos.length,
             sombras: BIBLIOTECA.sombras.length,
             estilosCard: BIBLIOTECA.estilosCard.length,
             fontes: BIBLIOTECA.fontes.length,
             icones: BIBLIOTECA.icones.length,
             presets: BIBLIOTECA.presets.length };
  }
  // Conferencia item a item (regra pura; o host le o projeto e alimenta
  // aqui o espelho da mesma regra): contagem, texto igual, fonte
  // aplicada, legivel (tamanho/opacidade) e sem espelho (escala
  // negativa). Item faltando = falha nomeada, nunca sucesso.
  function avaliarConferencia(itens, esperado) {
    var falhas = [], textos = 0, fontes = [];
    // Entrada corrompida (nao-lista) vira conferencia vazia/falha
    // nomeada, nunca excecao que derruba quem chamou.
    itens = Array.isArray(itens) ? itens : [];
    if (itens.length !== esperado)
      falhas.push("cards " + itens.length + " de " + esperado);
    itens.forEach(function (it, i) {
      var rotulo = "card " + (i + 1);
      if (!it || !it.temConteudo) { falhas.push(rotulo + " sem conteudo"); return; }
      if (it.escalaX < 0 || it.escalaY < 0)
        falhas.push(rotulo + " espelhado (escala negativa)");
      else if (!isFinite(it.escalaX) || !isFinite(it.escalaY))
        falhas.push(rotulo + " escala nao conferida");
      if (it.textoEsperado) {
        textos++;
        if (it.texto !== it.textoEsperado)
          falhas.push(rotulo + " texto diferente do pedido");
        if (!it.fonteAplicada) falhas.push(rotulo + " sem fonte aplicada");
        else if (fontes.indexOf(it.fonteAplicada) < 0)
          fontes.push(it.fonteAplicada);
        if (!(it.tamanhoFonte >= 14))
          falhas.push(rotulo + " texto pequeno demais p/ ler");
        if (!(it.opacidadeTexto > 0))
          falhas.push(rotulo + " texto invisivel");
      }
    });
    return { ok: falhas.length === 0, falhas: falhas,
             cards: itens.length, textosConferidos: textos,
             fontesAplicadas: fontes, semEspelho: !falhas.some(function (f) {
               return f.indexOf("espelhado") >= 0; }) };
  }

  // Changelog local (aba Atualizacoes). O canal pode mandar o dele em
  // info.changelog (lista de textos); aqui fica o da versao instalada.
  var CHANGELOG = [
    { versao: "Alpha 0.69", notas: [
      "Auditoria com as skills novas: preset/sessão com \"false\" não liga mais opção ao contrário (contador, fundo, premium e afins respeitam o desligado), e seção de preset importado só aceita chave conhecida com tipo conferido — chave estranha ou perigosa fica fora.",
      "Nenhuma função removida nem mudada: tela simples de 3 passos, motor e variantes oficial/TESTE/BETATESTER iguais aos da 0.68, sem converter na atualização. Só After Effects, PT/EN; prova no After do André pendente."] },
    { versao: "Alpha 0.68", notas: [
      "Correções de robustez: changelog do canal em texto (não lista) não esconde mais o banner de atualização nem finge erro de internet; conferência com registro corrompido vira falha nomeada em vez de exceção, e exportar relatório de erro com registro corrompido não derruba o painel.",
      "Nenhuma função removida nem mudada: tela simples, motor e variantes oficial/TESTE/BETATESTER iguais aos da 0.67, sem converter na atualização."] },
    { versao: "Alpha 0.67", notas: [
      "Correções dos testes profundos fora do After (Jest/fuzz): cache sem loop infinito, preset corrompido não derruba o painel, sucesso só quando o After confirma de verdade (resposta parcial ou estranha aparece como falha/parcial, nunca como pronto), exportar 3D aceito e diagnóstico sem vazar e-mail/caminho.",
      "Atualizador mais duro contra pacote adulterado (arquivo duplicado só mudando maiúsculas é recusado) e prévia/remover conferidos antes de dizer que deu certo. Tela simples da 0.66 mantida, nenhuma função removida; variantes TESTE/BETATESTER preservadas na atualização, sem converter."] },
    { versao: "Alpha 0.66", notas: [
      "Tela simples: escolher imagens ou textos, ver a prévia e clicar em Criar carrossel. Biblioteca, fundos, reflexos, sombras, estilos, presets e fonte foram para o Ajuste fino recolhido, sem poluir a tela — as funções continuam todas lá dentro, com o padrão limpo de sempre (fundo transparente, sem reflexo).",
      "Abas principais são Carrossel, Cards e Texto 3D; Finalizar, Atualizações e Correções ficam menores embaixo. Nada mudou no motor: mesmo carrossel, mesma conferência item a item."] },
    { versao: "Alpha 0.65", notas: [
      "Agilidade sem fingir: cache de prévia/resultado com estatísticas (resultado em cache sempre reconfere no After antes do Pronto), fila de operações com progresso real e tempo decorrido — cancelar só o que ainda aguarda, porque o After não aceita cancelar no meio; download da atualização em paralelo com cancelar e continuar de onde parou; espera de frames do preview cancelável e continuável sem renderizar de novo.",
      "Menos problema: todo erro mostra causa provável e conserto com botão de copiar diagnóstico, autoteste na primeira abertura desta versão (e manual em Atualizações), recuperação de estado corrompido aproveitando o que dá (sessão com backup da última boa, presets válidos preservados) e rollback da criação conferido item a item antes de dizer que removeu.",
      "Qualidade: prévia fiel também no giro/velocidade, preset aprendendo seu estilo só neste computador (só escolhas de modo/formato/estilo, sem mídia nem texto) aplicado em um clique depois de 3 criações, e atalhos de teclado listados em Atualizações > Ajuda."] },
    { versao: "Alpha 0.64", notas: [
      "Biblioteca propria dentro do instalador: 6 fundos (transparente e o padrao), 4 reflexos, 4 sombras, 6 estilos de card, 3 fontes livres embutidas, 12 icones e 7 presets proprios de um clique.",
      "Previa fiel a biblioteca (mesmo fundo/reflexo/sombra/estilo/fonte do motor) e boot leve: galeria, biblioteca, changelog e checagem de atualizacao so carregam quando visiveis/ociosos.",
      "Sucesso conferido item a item: contagem de cards, texto igual ao pedido, fonte aplicada de verdade, texto legivel e sem espelho; diagnostico completo no painel."] },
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
  /* Booleano de preset/sessao importado ou corrompido: "false"/0/false
     e falso, "true"/1/true e verdadeiro, resto cai no padrao. Sem isto
     a string "false" (truthy) ligava opcoes/premium ao contrario
     (variante do bug corrigido na PixelMatrix 0.35). */
  function boolEstado(v, padrao) {
    if (v === true || v === 1 || v === "true") return true;
    if (v === false || v === 0 || v === "false") return false;
    return padrao;
  }
  /* Secao de preset (opcoes/premium/avancado/midiaOpcoes/cores): so
     chave conhecida entra, com tipo conferido. Antes a secao crua do
     JSON importado passava inteira (chave estranha/__proto__, texto
     gigante, "false" ligando checkbox no aplicarConfig). */
  function secaoPreset(bruto, bools, textos, numeros) {
    var b = (bruto && typeof bruto === "object" && !Array.isArray(bruto))
      ? bruto : {};
    var out = {};
    (bools || []).forEach(function (k) {
      if (b[k] !== undefined) out[k] = boolEstado(b[k], false);
    });
    (textos || []).forEach(function (k) {
      if (typeof b[k] === "string") out[k] = b[k].slice(0, 60);
    });
    (numeros || []).forEach(function (k) {
      var n = Number(b[k]);
      if (b[k] !== undefined && isFinite(n)) out[k] = n;
    });
    return out;
  }
  function textoLimpo(v, max) {
    // Objeto/array de estado corrompido nao vira "[object Object]" na tela.
    if (typeof v !== "string" && typeof v !== "number" &&
        typeof v !== "boolean") return "";
    return String(v).slice(0, max || 300);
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
        estilo: cfg.estilo,
        cores: secaoPreset(cfg.cores, [], ["fundo", "texto", "destaque"]),
        handle: textoLimpo(cfg.handle, 60), fonte: cfg.fonte,
        opcoes: secaoPreset(cfg.opcoes,
          ["contador", "progresso", "arrasta", "loop", "verso", "nulls",
           "alinharCentro", "textos", "fundoComp", "moldura"]),
        premium: secaoPreset(cfg.premium,
          ["ativo", "sombra", "reflexo", "dof", "motionBlur", "espessura",
           "cameraViva", "grao"],
          ["material", "render3d"], ["curvatura"]),
        biblioteca: normalizarBiblioteca(cfg.biblioteca,
          { fundoComp: cfg.opcoes && cfg.opcoes.fundoComp,
            reflexo: cfg.premium && cfg.premium.reflexo,
            sombra: cfg.premium && cfg.premium.sombra,
            material: cfg.premium && cfg.premium.material }),
        avancado: secaoPreset(cfg.avancado, [], [],
          ["escalaGlobal", "escalaFundo", "opacidadeFundo", "inclinacao",
           "inicioPct", "fimPct"]),
        midiaOpcoes: secaoPreset(cfg.midiaOpcoes, ["audioVideo"], [],
          ["videoDuracao"]),
        slides: (Array.isArray(cfg.slides) ? cfg.slides : [])
          .slice(0, MAX_CARDS).map(function (s) {
          if (!s || typeof s !== "object" || Array.isArray(s)) s = {};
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
    return String(texto == null ? "" : texto).slice(0, 20000)
      .replace(/[\w.+-]{1,64}@[\w-]{1,63}\.[\w.]{1,63}/g, "[email]")
      .replace(/\b(?:github_pat_|ghp_|gho_|ghu_|ghs_|ghr_)[A-Za-z0-9_]+/g, "[chave]")
      .replace(/\bBearer\s+[A-Za-z0-9._\-]+/gi, "Bearer [chave]")
      .replace(/\b(token|api[_-]?key|senha|password)\s*[:=]\s*[^\s"']+/gi, "$1=[chave]")
      .replace(/[A-Za-z]:\\[^\s"']+/g, "[caminho]")
      .replace(/\/(?:Users|home|Volumes|tmp|var)\/[^\s"']+/g, "[caminho]")
      .replace(/'[^']{2,80}'/g, "'[nome]'")
      .replace(/"[^"]{2,80}"/g, '"[nome]"')
      .slice(0, 4000);
  }

  // Cache LRU p/ previa/resultado (0.65: estatisticas reais de
  // acerto/erro p/ diagnostico; API get/set/limpar/tamanho intacta).
  function criarCache(maxItens) {
    // Teto invalido (negativo/fracionario/NaN) nao trava o painel em
    // loop de expulsao nem expulsa tudo: inteiro >= 1, padrao 12.
    // Mapa sem prototipo: chave "toString"/"__proto__" (caminho de
    // midia corrompido) nao finge acerto herdado de Object.
    maxItens = Math.floor(numeroFinito(maxItens, 12));
    if (maxItens < 1) maxItens = 12;
    var mapa = Object.create(null), ordem = [], acertos = 0, erros = 0,
        expulsos = 0;
    return {
      get: function (chave) {
        if (!(chave in mapa)) { erros++; return undefined; }
        acertos++;
        ordem = ordem.filter(function (c) { return c !== chave; });
        ordem.push(chave);
        return mapa[chave];
      },
      has: function (chave) { return chave in mapa; },
      set: function (chave, valor) {
        if (chave in mapa) ordem = ordem.filter(function (c) { return c !== chave; });
        mapa[chave] = valor; ordem.push(chave);
        while (ordem.length > maxItens) {
          delete mapa[ordem.shift()]; expulsos++;
        }
      },
      limpar: function () { mapa = Object.create(null); ordem = []; },
      tamanho: function () { return ordem.length; },
      stats: function () {
        return { itens: ordem.length, maxItens: maxItens,
                 acertos: acertos, erros: erros, expulsos: expulsos };
      }
    };
  }




  // Assinatura de binario do atualizador por extensao (0.65 corrige a
  // 0.64: ela exigia assinatura PNG tambem das fontes .ttf e o
  // download da atualizacao falhava no primeiro .ttf).
  function assinaturaBinarioValida(rel, bytes) {
    if (!bytes || bytes.length < 4) return false;
    var ext = String(rel || "").split(".").pop().toLowerCase();
    if (ext === "png")
      return bytes[0] === 0x89 && bytes[1] === 0x50 &&
             bytes[2] === 0x4e && bytes[3] === 0x47;
    if (ext === "ttf") {
      var cabeca = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
      return (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 &&
              bytes[3] === 0) || cabeca === "OTTO" || cabeca === "true" ||
             cabeca === "ttcf";
    }
    return false;
  }

  // ---------- 0.65: causa+conserto, recuperacao, fila, estilo, atalhos ----------
  // Todo codigo de ERROS tem causa provavel + conserto concreto. O
  // painel mostra os dois junto do erro e no diagnostico copiado;
  // nada aqui inventa sucesso: conserto e o proximo passo real.
  var CAUSAS = {
    HOST_SEM_RESPOSTA: ["O After Effects nao respondeu ao painel (ocupado, modal aberto ou painel fora do AE).",
      "Feche qualquer janela modal no AE, clique na comp e tente de novo; se repetir, feche e abra o painel."],
    HOST_RESPOSTA_INVALIDA: ["O motor devolveu algo que o painel nao entende (versao misturada painel/motor).",
      "Reinstale a mesma versao por cima ou atualize; nao misture arquivos de versoes diferentes."],
    HOST_INDISPONIVEL: ["O painel nao conseguiu falar com o After Effects.",
      "Abra o painel dentro do AE (Janela > Extensoes > PixelOrbit) e tente de novo."],
    HOST_TIMEOUT: ["A operacao passou do prazo de espera; ela pode ter terminado no AE mesmo sem resposta.",
      "Confira o projeto/comp antes de repetir, para nao duplicar o carrossel."],
    HOST_ERRO: ["Algo falhou no motor sem codigo especifico.",
      "Copie o diagnostico (causa, versoes e log vao junto) e tente de novo uma vez."],
    SEM_CARDS: ["Faltam cards preenchidos para o modo escolhido (anel precisa de pelo menos 3).",
      "Arraste midias na aba Cards ou use o Exemplo; headline e opcional, midia ou texto conta."],
    SEM_COMP_ATIVA: ["Nenhuma composicao ativa para receber/ler o carrossel.",
      "Abra ou crie uma comp no AE e tente de novo."],
    SEM_SELECAO: ["Camadas selecionadas insuficientes na comp ativa.",
      "Selecione pelo menos 2 camadas (3 em modo anel) com Ctrl+clique e tente de novo."],
    SEM_COMP: ["Ainda nao existe carrossel criado nesta sessao do painel.",
      "Clique em Criar carrossel primeiro; preview/render/remover nascem dele."],
    SEM_PROJETO: ["Nenhum projeto aberto no After Effects.",
      "Abra ou crie um projeto (Ctrl+N) e tente de novo."],
    VERIFICACAO_FALHOU: ["A leitura de volta nao confirmou o resultado item a item.",
      "Nada foi dado como pronto. Tente de novo; se repetir, copie o diagnostico."],
    CRIAR_FALHOU: ["A criacao falhou no meio e o rollback foi executado.",
      "Confira a mensagem: ela diz se o rollback conferiu. Corrija a causa nomeada e tente de novo."],
    ATUALIZAR_FALHOU: ["Trocar as midias dos cards falhou; o rollback restaura as fontes anteriores.",
      "Confira os caminhos das midias e tente de novo; a mensagem diz se o rollback conferiu."],
    NENHUMA_MIDIA_TROCADA: ["Nenhum caminho de midia novo foi aplicado.",
      "Confira se os arquivos existem nos caminhos dos cards e tente de novo."],
    RENDER_FALHOU: ["Adicionar as comps a fila de render falhou.",
      "Confira a fila de render do AE e tente de novo; nada e renderizado sem voce mandar."],
    PREVIEW_FALHOU: ["Os frames reais do preview nao sairam ou nao puderam ser lidos.",
      "Confira Preferencias > Scripting e Expressoes (permitir gravar arquivos) e use Continuar/Gerar preview de novo."],
    EXPORTAR_FALHOU: ["Exportar a ponte 3D falhou.",
      "Confira a pasta de destino e a permissao de escrita, depois tente de novo."],
    SELECAO_FALHOU: ["Nao deu para ler a selecao da comp ativa.",
      "Clique na comp, selecione as camadas e tente de novo."],
    HOST_SEM_RECURSO: ["Esta versao do After Effects nao tem um recurso que o PixelOrbit usa.",
      "Atualize o After Effects (2022 ou mais novo) e tente de novo."],
    HOST_VERSAO_ANTIGA: ["After Effects anterior ao 2022.",
      "Atualize o After Effects para 2022 ou mais novo; o painel nao cria em versao antiga."],
    DADOS_INVALIDOS: ["Dados fora do aceito chegaram ao motor (formato, duracao ou cards demais).",
      "Confira formato/duracao/quantidade de cards (max. 12) e tente de novo."],
    CANCELADO: ["Voce cancelou no seletor ou na fila antes de comecar.",
      "Nada foi alterado; e so repetir quando quiser."],
    NAO_ENCONTRADO: ["A pasta do carrossel criado nao esta mais neste projeto.",
      "Crie o carrossel de novo neste projeto antes de atualizar/remover."],
    REMOVER_FALHOU: ["Remover o carrossel criado falhou no meio.",
      "Confira o projeto (pasta do carrossel) e tente de novo; Ctrl+Z no AE desfaz o ultimo passo."],
    PRESET_INVALIDO: ["O preset importado/salvo nao passou na validacao (modo ou cards).",
      "Exporte de novo de um preset bom ou cole o JSON completo; presets validos vizinhos sao preservados."],
    TRIAL_EXPIRADO: ["O periodo de teste de 90 dias desta variante terminou ou o dado do prazo esta corrompido.",
      "Use o botao Falar com a gente; o prazo nao reinicia apagando estado."],
    EXPRESSAO_INVALIDA: ["Uma expressao do carrossel quebrou na conferencia e o Pronto foi barrado.",
      "Tente de novo; se repetir no mesmo modo, copie o diagnostico nomeando o modo."],
    CAMADA_SEM_FONTE: ["Camada selecionada sem foto/video (texto, forma, camera, luz ou nulo).",
      "Desmarque essas camadas e selecione so camadas com foto, video ou comp."],
    SEM_PERMISSAO_ESCRITA: ["Script sem permissao para gravar arquivo no AE.",
      "Ligue em Preferencias > Scripting e Expressoes e tente de novo."],
    EXPORTAR_SEM_PERMISSAO: ["A pasta escolhida nao aceita gravacao.",
      "Escolha outra pasta (ex.: Documentos) e tente de novo."],
    EXPORTAR_VERIFICACAO_FALHOU: ["A leitura de volta do arquivo exportado nao conferiu; o original foi mantido.",
      "Tente de novo; se repetir, copie o diagnostico."],
    RENDER_VERIFICACAO_FALHOU: ["O arquivo de saida nao foi confirmado na fila de render.",
      "Confira a fila de render do AE antes de renderizar."],
    CONTATO_NAO_CONFIGURADO: ["O link de contato ainda nao foi configurado nesta versao.",
      "Nada para fazer no painel; o botao passa a funcionar quando o link entrar numa atualizacao."],
    LINK_INVALIDO: ["O link configurado nao e um endereco https valido.",
      "Atualize o PixelOrbit; se persistir, copie o diagnostico."],
    LINK_NAO_ABRIU: ["O navegador padrao nao abriu o link.",
      "Tente de novo; se persistir, copie o diagnostico."],
    UPDATE_VARIANTE_DIVERGENTE: ["O canal serve outra variante (oficial/teste/betatester) e foi recusado sem alterar nada.",
      "Instale o pacote da sua variante; a atualizacao nunca converte a variante instalada."],
    MIDIA_NAO_ENCONTRADA: ["Uma midia nao esta mais no caminho salvo do card.",
      "Recoloque o arquivo ou troque a midia do card (Buscar) e tente de novo; card numerado nao substitui foto."],
    MIDIA_SEM_DIMENSAO: ["Uma midia nao tem imagem (audio ou arquivo invalido).",
      "Troque por foto ou video de verdade e tente de novo."],
    UPDATE_SEM_MARCADOR_VARIANTE: ["Nao confirmei a variante nos arquivos baixados; nada foi gravado.",
      "Tente atualizar de novo; se repetir, instale o .zxp da sua variante por cima."],
    AUTOTESTE_FALHOU: ["Uma checagem interna do painel falhou (detalhe no autoteste em Atualizacoes).",
      "Copie o diagnostico e reinstale a mesma versao por cima; suas configuracoes ficam."],
    ESTADO_RECUPERADO: ["Um estado salvo (sessao/presets/log) estava corrompido.",
      "Ja recuperei o que dava e guardei copia do corrompido; confira cards/presets e siga usando."],
    OPERACAO_CANCELADA: ["A operacao foi cancelada enquanto ainda aguardava na fila.",
      "Nada comecou e nada foi alterado; clique de novo quando quiser."],
    UPDATE_SEM_CANAL: ["Sem internet ou canal de atualizacao fora do ar.",
      "Confira a internet e tente de novo; nada foi alterado."]
  };
  function diagnosticarErro(codigo) {
    var c = (typeof codigo === "string" && /^[A-Z][A-Z0-9_]*$/.test(codigo))
      ? codigo : "HOST_ERRO";
    var par = CAUSAS[c] || CAUSAS.HOST_ERRO;
    return { codigo: c, causa: par[0], conserto: par[1],
             mensagem: mensagemErro(c) };
  }

  // Recuperacao de estado corrompido (0.65): aproveita o que valida,
  // descarta nomeando o resto. Nunca lanca, nunca apaga o bruto
  // (quem grava a copia do corrompido e o painel).
  function corValida(v) { return /^#[0-9a-fA-F]{6}$/.test(String(v || "")); }
  function numeroEntre(v, min, max, padrao) {
    var n = Number(v);
    if (!isFinite(n)) return padrao;
    return Math.max(min, Math.min(max, n));
  }
  function recuperarSessao(bruto) {
    var descartados = [];
    if (bruto === null || bruto === undefined || bruto === "")
      return { ok: false, recuperado: false, config: null,
               descartados: ["sessao vazia"] };
    var d = bruto;
    if (typeof bruto === "string") {
      try { d = JSON.parse(bruto); }
      catch (e) {
        return { ok: false, recuperado: false, config: null,
                 descartados: ["sessao nao e JSON valido"] };
      }
    }
    if (!d || typeof d !== "object" || Array.isArray(d))
      return { ok: false, recuperado: false, config: null,
               descartados: ["sessao nao e um objeto"] };
    var cfg = {};
    Object.keys(d).forEach(function (k) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") {
        descartados.push("chave perigosa " + k); return;
      }
      cfg[k] = d[k];
    });
    if (MODOS.indexOf(cfg.modo) < 0) {
      if (cfg.modo !== undefined) descartados.push("modo desconhecido");
      cfg.modo = "coverflow";
    }
    cfg.titulo = textoLimpo(cfg.titulo || "Carrossel animado", 120);
    cfg.duracao = numeroEntre(cfg.duracao, 1, 120, 8);
    cfg.largura = Math.round(numeroEntre(cfg.largura, 64, 7680, 1080));
    cfg.altura = Math.round(numeroEntre(cfg.altura, 64, 7680, 1350));
    var cores = (cfg.cores && typeof cfg.cores === "object" &&
                 !Array.isArray(cfg.cores)) ? cfg.cores : {};
    ["fundo", "texto", "destaque"].forEach(function (k) {
      if (!corValida(cores[k])) {
        if (cores[k] !== undefined) descartados.push("cor " + k + " invalida");
        cores[k] = k === "fundo" ? "#161617" : (k === "texto" ? "#f5f5f7" : "#2997ff");
      }
    });
    cfg.cores = cores;
    if (!Array.isArray(cfg.slides)) {
      if (cfg.slides !== undefined) descartados.push("cards nao eram lista");
      cfg.slides = [];
    }
    var slidesBons = [];
    cfg.slides.slice(0, MAX_CARDS).forEach(function (s, i) {
      if (!s || typeof s !== "object") {
        descartados.push("card " + (i + 1) + " invalido"); return;
      }
      slidesBons.push(novoSlide({
        kicker: textoLimpo(s.kicker, 80), headline: textoLimpo(s.headline, 200),
        sub: textoLimpo(s.sub, 300), tag: textoLimpo(s.tag, 60),
        imagem: typeof s.imagem === "string" ? s.imagem : "" }));
    });
    if (cfg.slides.length > MAX_CARDS)
      descartados.push((cfg.slides.length - MAX_CARDS) + " card(s) acima do maximo");
    cfg.slides = slidesBons;
    if (cfg.cards !== undefined) {
      descartados.push("campo cards desconhecido");
      delete cfg.cards;
    }
    cfg.biblioteca = normalizarBiblioteca(cfg.biblioteca,
      { fundoComp: cfg.opcoes && cfg.opcoes.fundoComp,
        reflexo: cfg.premium && cfg.premium.reflexo,
        sombra: cfg.premium && cfg.premium.sombra,
        material: cfg.premium && cfg.premium.material });
    return { ok: true, recuperado: descartados.length > 0, config: cfg,
             descartados: descartados };
  }
  function recuperarPresets(bruto) {
    var descartados = 0, lista = bruto;
    if (typeof bruto === "string") {
      if (!bruto) return { presets: [], descartados: 0, corrompido: false };
      try { lista = JSON.parse(bruto); }
      catch (e) { return { presets: [], descartados: 0, corrompido: true }; }
    }
    if (!Array.isArray(lista))
      return { presets: [], descartados: 0,
               corrompido: bruto !== null && bruto !== undefined && bruto !== "" };
    var bons = [];
    lista.forEach(function (pr) {
      // Preset salvo pelo painel tem tipo/config; valido entra limpo,
      // invalido sai sem derrubar os vizinhos.
      var v = validarPreset(pr);
      if (v.ok) bons.push(v.preset); else descartados++;
    });
    return { presets: bons, descartados: descartados, corrompido: false };
  }
  function recuperarLog(bruto) {
    if (typeof bruto !== "string" || !bruto) return { log: [], corrompido: false };
    try {
      var lista = JSON.parse(bruto);
      if (!Array.isArray(lista)) return { log: [], corrompido: true };
      return { log: lista.filter(function (x) { return typeof x === "string"; })
                         .slice(-40), corrompido: false };
    } catch (e) { return { log: [], corrompido: true }; }
  }

  // Fila de operacoes (0.65): o motor do AE e sincrono, entao a fila
  // serializa de verdade e cancelar so vale p/ quem ainda aguarda.
  // Progresso = contagem real (feitas/aguardando/executando), nunca %.
  // inventado de operacao que nao reporta etapas.
  function criarFilaOperacoes() {
    var itens = [], feitas = 0, canceladas = 0, seq = 0;
    function achar(id) {
      for (var i = 0; i < itens.length; i++)
        if (itens[i].id === id) return itens[i];
      return null;
    }
    return {
      enfileirar: function (rotulo) {
        var item = { id: ++seq, rotulo: String(rotulo || "Operacao"),
                     estado: "aguardando" };
        itens.push(item);
        return item;
      },
      proxima: function () {
        for (var i = 0; i < itens.length; i++) {
          if (itens[i].estado === "executando") return null;
        }
        for (var j = 0; j < itens.length; j++) {
          if (itens[j].estado === "aguardando") {
            itens[j].estado = "executando";
            return itens[j];
          }
        }
        return null;
      },
      concluir: function (id) {
        var item = achar(id);
        if (!item || item.estado !== "executando") return false;
        item.estado = "concluida"; feitas++;
        itens = itens.filter(function (x) { return x.estado !== "concluida"; });
        return true;
      },
      cancelar: function (id) {
        var item = achar(id);
        // Executando no AE nao cancela: fingir que cancelou e proibido.
        if (!item || item.estado !== "aguardando") return false;
        item.estado = "cancelada"; canceladas++;
        itens = itens.filter(function (x) { return x.id !== id; });
        return true;
      },
      estado: function () {
        var aguardando = itens.filter(function (x) {
          return x.estado === "aguardando"; });
        var executando = itens.filter(function (x) {
          return x.estado === "executando"; })[0] || null;
        return { executando: executando, aguardando: aguardando,
                 feitas: feitas, canceladas: canceladas,
                 total: feitas + canceladas + itens.length };
      }
    };
  }

  // Estilo aprendido local (0.65): so escolhas enumeradas (modo,
  // formato, estilo, biblioteca, fonte, animacao), nunca midia, texto
  // ou caminho. Aprende de criacao conferida; sugere apos 3.
  var CAMPOS_ESTILO = ["modo", "formato", "estilo", "animacao", "fonte",
                       "fundo", "reflexo", "sombra", "card"];
  function estiloDeConfig(cfg) {
    cfg = cfg || {};
    var bib = normalizarBiblioteca(cfg.biblioteca,
      { fundoComp: cfg.opcoes && cfg.opcoes.fundoComp,
        reflexo: cfg.premium && cfg.premium.reflexo,
        sombra: cfg.premium && cfg.premium.sombra,
        material: cfg.premium && cfg.premium.material });
    return {
      modo: MODOS.indexOf(cfg.modo) >= 0 ? cfg.modo : "coverflow",
      formato: (cfg.largura && cfg.altura)
        ? cfg.largura + "x" + cfg.altura : (cfg.formato || "1080x1350"),
      estilo: textoLimpo(cfg.estilo || "apple-escuro", 40),
      animacao: textoLimpo(cfg.animacao || "continuo", 40),
      fonte: textoLimpo(cfg.fonte || "Arial-BoldMT", 60),
      fundo: bib.fundo, reflexo: bib.reflexo, sombra: bib.sombra,
      card: bib.card
    };
  }
  function historicoEstiloLimpo(historico) {
    // Estado corrompido (contagens como string, total texto, contagem
    // negativa) e reconstruido limpo; aprender nunca lanca.
    var limpo = { total: 0, contagens: {} };
    if (!historico || typeof historico !== "object" ||
        Array.isArray(historico)) return limpo;
    var total = Math.floor(numeroFinito(historico.total, 0));
    limpo.total = total > 0 ? total : 0;
    var contagens = (historico.contagens &&
      typeof historico.contagens === "object" &&
      !Array.isArray(historico.contagens)) ? historico.contagens : {};
    CAMPOS_ESTILO.forEach(function (campo) {
      var bruto = contagens[campo];
      if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return;
      var campoLimpo = {};
      Object.keys(bruto).slice(0, 40).forEach(function (valor) {
        var n = Math.floor(numeroFinito(bruto[valor], 0));
        if (valor && valor.length <= 80 && n > 0) campoLimpo[valor] = n;
      });
      if (Object.keys(campoLimpo).length) limpo.contagens[campo] = campoLimpo;
    });
    return limpo;
  }
  function aprenderEstilo(historico, cfg) {
    var h = historicoEstiloLimpo(historico);
    var escolha = estiloDeConfig(cfg);
    CAMPOS_ESTILO.forEach(function (campo) {
      if (!h.contagens[campo]) h.contagens[campo] = {};
      var valor = escolha[campo];
      h.contagens[campo][valor] = (h.contagens[campo][valor] || 0) + 1;
    });
    h.total += 1;
    return h;
  }
  function sugerirEstilo(historico) {
    var h = historicoEstiloLimpo(historico);
    if (h.total < 3) return null;
    // Sugestao incompleta (campo sem vencedor por estado corrompido)
    // nao habilita "Meu estilo" com modo/formato nulos.
    for (var ci = 0; ci < CAMPOS_ESTILO.length; ci++) {
      if (!h.contagens[CAMPOS_ESTILO[ci]]) return null;
    }
    historico = h;
    var sugestao = { total: historico.total };
    CAMPOS_ESTILO.forEach(function (campo) {
      var contagens = historico.contagens[campo] || {};
      var melhor = null, melhorN = 0;
      Object.keys(contagens).sort().forEach(function (valor) {
        if (contagens[valor] > melhorN) {
          melhor = valor; melhorN = contagens[valor];
        }
      });
      sugestao[campo] = melhor;
      sugestao[campo + "Vezes"] = melhorN;
    });
    return sugestao;
  }

  // Atalhos (0.65): resolver puro; digitando em campo nao rouba tecla,
  // exceto Ctrl/Cmd+Enter (criar) e Ctrl/Cmd+S (salvar preset).
  var ATALHOS = [
    { teclas: "Ctrl+Enter", acao: "criar", rotulo: "Criar carrossel" },
    { teclas: "Ctrl+Shift+Enter", acao: "criar-texto", rotulo: "Criar carrossel de texto" },
    { teclas: "Alt+1 a Alt+6", acao: "aba", rotulo: "Trocar de aba (Carrossel, Cards, Texto 3D, Finalizar, Atualizacoes, Correcoes)" },
    { teclas: "Ctrl+S", acao: "salvar-preset", rotulo: "Salvar preset com o estilo atual" },
    { teclas: "Ctrl+Shift+D", acao: "diagnostico", rotulo: "Copiar diagnostico (causa + conserto)" },
    { teclas: "Ctrl+Shift+P", acao: "preview", rotulo: "Gerar preview animado (ou do cache)" },
    { teclas: "P", acao: "play-pause", rotulo: "Tocar/pausar a previa (fora de campo de texto)" }
  ];
  var ABAS_ATALHO = ["criar", "cards", "texto", "finalizar",
                     "atualizacoes", "correcoes"];
  function resolverAtalho(ev, digitando) {
    if (!ev || !ev.key) return null;
    var tecla = String(ev.key);
    var ctrl = !!(ev.ctrlKey || ev.metaKey);
    if (ctrl && tecla === "Enter")
      return { acao: ev.shiftKey ? "criar-texto" : "criar" };
    if (ctrl && !ev.shiftKey && tecla.toLowerCase() === "s")
      return { acao: "salvar-preset" };
    if (digitando) return null;
    if (ctrl && ev.shiftKey && tecla.toLowerCase() === "d")
      return { acao: "diagnostico" };
    if (ctrl && ev.shiftKey && tecla.toLowerCase() === "p")
      return { acao: "preview" };
    if (ev.altKey && /^[1-6]$/.test(tecla))
      return { acao: "aba", aba: ABAS_ATALHO[Number(tecla) - 1] };
    if (!ctrl && !ev.altKey && !ev.shiftKey && tecla.toLowerCase() === "p")
      return { acao: "play-pause" };
    return null;
  }

  // Autoteste puro do dominio (0.65): roda na primeira abertura da
  // versao e manual; o painel soma storage/host/assets ao resultado.
  function autotesteDominio() {
    var checks = [];
    function checar(id, ok, detalhe) {
      checks.push({ id: id, ok: !!ok, detalhe: detalhe || "" });
    }
    var inv = inventarioAssets();
    checar("biblioteca", inv.fundos === 6 && inv.presets === 7 &&
           inv.fontes === 3, inv.fundos + " fundos, " + inv.presets + " presets");
    checar("padrao-transparente",
           normalizarBiblioteca({}).fundo === "transparente");
    var cache = criarCache(2);
    cache.set("a", 1); cache.set("b", 2); cache.get("a"); cache.set("c", 3);
    checar("cache-lru", cache.get("b") === undefined &&
           cache.get("a") === 1 && cache.stats().expulsos === 1);
    var fila = criarFilaOperacoes();
    var i1 = fila.enfileirar("um"), i2 = fila.enfileirar("dois");
    var exec = fila.proxima();
    checar("fila-cancelar-so-aguardando",
           exec.id === i1.id && fila.cancelar(i1.id) === false &&
           fila.cancelar(i2.id) === true && fila.concluir(i1.id) === true);
    var preset = montarPreset("Autoteste", {
      modo: "coverflow", slides: [{ headline: "A" }, { headline: "B" }] });
    checar("preset-roundtrip", validarPreset(preset).ok === true);
    checar("operacao-id",
           operacaoId({ modo: "grade" }) === operacaoId({ modo: "grade" }) &&
           operacaoId({ modo: "grade" }) !== operacaoId({ modo: "slides" }));
    var rec = recuperarSessao('{"modo":"inventado","slides":[{"headline":"Oi"},7]}');
    checar("recuperacao-sessao", rec.ok && rec.config.modo === "coverflow" &&
           rec.config.slides.length === 1 && rec.descartados.length >= 2);
    checar("causa-conserto-todos-codigos",
           Object.keys(ERROS).every(function (codigo) {
             var d = diagnosticarErro(codigo);
             return d.causa.length > 10 && d.conserto.length > 10;
           }), Object.keys(ERROS).length + " codigos");
    var hist = null;
    for (var n = 0; n < 3; n++)
      hist = aprenderEstilo(hist, { modo: "orbit", largura: 1080,
        altura: 1080, biblioteca: { fundo: "transparente" } });
    var sug = sugerirEstilo(hist);
    checar("estilo-aprendido", !!sug && sug.modo === "orbit" &&
           sug.formato === "1080x1080" && sug.total === 3);
    checar("atalhos", resolverAtalho({ key: "Enter", ctrlKey: true }, true)
             .acao === "criar" &&
           resolverAtalho({ key: "p" }, true) === null &&
           resolverAtalho({ key: "3", altKey: true }, false).aba === "texto");
    checar("assinatura-binario",
           assinaturaBinarioValida("a.png", [0x89, 0x50, 0x4e, 0x47]) &&
           assinaturaBinarioValida("f.ttf", [0, 1, 0, 0]) &&
           !assinaturaBinarioValida("f.ttf", [0x89, 0x50, 0x4e, 0x47]) &&
           !assinaturaBinarioValida("a.png", [0, 1, 0, 0]));
    var relatorio = montarRelatorioErro(
      { versao: "Alpha 0.65", variante: "oficial", host: "AEFT 25.0 pt_BR",
        quando: "2026-12-25T00:00:00.000Z" },
      [{ quando: "2026-12-25T00:00:00.000Z", versao: "0.65.0",
         variante: "oficial", host: "AEFT 25.0", operacao: "Criar carrossel",
         etapa: "CARROSSEL_criar", codigo: "PREVIEW_FALHOU",
         mensagem: "falhou em C:\\Users\\andre\\comp 'Segredo'" }],
      [{ quando: "2026-12-25T00:00:00.000Z", operacao: "Criar carrossel",
         ok: false, codigo: "PREVIEW_FALHOU", duracaoMs: 1200 }], "");
    checar("relatorio-erro-sanitizado",
           relatorio.indexOf("andre") < 0 &&
           relatorio.indexOf("Segredo") < 0 &&
           relatorio.indexOf("Causa provavel") >= 0 &&
           relatorio.indexOf("Proximo passo") >= 0 &&
           relatorio.indexOf("Historico") >= 0);
    var filaDiag = entradaFilaDiagnostico({ codigo: "HOST_ERRO",
      mensagem: "x", operacao: "Criar", etapa: "host",
      nomeComp: "Segredo", caminho: "C:\\Users\\andre\\a.aep" });
    checar("optin-diagnostico",
           deveEnfileirarDiagnostico("sim") === true &&
           deveEnfileirarDiagnostico("nao") === false &&
           deveEnfileirarDiagnostico("") === false &&
           !("nomeComp" in filaDiag) && !("caminho" in filaDiag) &&
           filaDiag.estadoEnvio === "aguardando-servidor" &&
           DIAG_OPTIN_TEXTOS.pt.aceitar === "Aceitar" &&
           DIAG_OPTIN_TEXTOS.en.recusar === "Refuse");
    var payloadDiag = montarPayloadDiagnostico(
      [{ codigo: "HOST_ERRO", mensagem: "x", operacao: "Criar",
         etapa: "host", nomePessoal: "Segredo" },
       { codigo: "HOST_ERRO", mensagem: "y", operacao: "Criar",
         etapa: "host" }],
      { versao: "0.65.0", variante: "oficial", host: "AEFT 25.0",
        instalacaoId: "anon-teste", quando: "2026-12-25T00:00:00.000Z" });
    checar("payload-diagnostico-anonimizado",
           payloadDiag.contagens.erros === 2 &&
           payloadDiag.contagens.porCodigo.HOST_ERRO === 2 &&
           JSON.stringify(payloadDiag).indexOf("Segredo") < 0 &&
           validarEndpointDiagnostico("").ok === false &&
           validarEndpointDiagnostico("http://exemplo.invalid/x").ok === false &&
           validarEndpointDiagnostico("https://exemplo.invalid/x").ok === true &&
           esperaRetryDiagnostico(0) === 15000 &&
           esperaRetryDiagnostico(99) === 15 * 60 * 1000);
    checar("minimo-anel", minimoCards("cilindro") === 3 &&
           minimoCards("grade") === 2);
    var falhas = checks.filter(function (c) { return !c.ok; });
    return { ok: falhas.length === 0, checks: checks,
             falhas: falhas.map(function (c) { return c.id; }) };
  }


  // Registro de erros p/ trazer depois (0.65): relatorio em texto
  // puro, sanitizado (sem caminho, sem nome de comp/clipe/camada,
  // sem conteudo do projeto). Quem grava/copia e o painel, so com
  // clique da pessoa; nada e enviado automaticamente.
  function entradaErro(bruta) {
    bruta = bruta || {};
    var diag = diagnosticarErro(bruta.codigo);
    return {
      quando: textoLimpo(bruta.quando, 40),
      versao: textoLimpo(bruta.versao, 20),
      variante: textoLimpo(bruta.variante, 20),
      host: textoLimpo(bruta.host, 60),
      operacao: textoLimpo(bruta.operacao || "-", 60),
      etapa: textoLimpo(bruta.etapa || "-", 60),
      codigo: diag.codigo,
      mensagem: sanitizarDiagnostico(bruta.mensagem || diag.mensagem),
      causa: diag.causa, conserto: diag.conserto
    };
  }
  function montarRelatorioErro(meta, erros, historico, diagnostico) {
    meta = meta || {};
    // Registro corrompido (nao-lista) nao derruba o Exportar.
    erros = Array.isArray(erros) ? erros : [];
    historico = Array.isArray(historico) ? historico : [];
    var linhas = [
      "PixelOrbit - relatorio de erro (gerado so com clique em Exportar)",
      "Versao: " + textoLimpo(meta.versao, 30) +
        " | Variante: " + textoLimpo(meta.variante, 20),
      "Programa: " + textoLimpo(meta.host, 80),
      "Gerado em: " + textoLimpo(meta.quando, 40),
      "Sem dados pessoais, sem nomes de comp/clipe/camada, sem caminhos, sem conteudo do projeto.",
      "",
      "Historico das ultimas operacoes (sucesso/falha):"
    ];
    (historico || []).slice(-20).forEach(function (op) {
      linhas.push("- " + textoLimpo(op.quando, 40) + " | " +
        textoLimpo(op.operacao, 60) + " | " + (op.ok ? "sucesso" : "falha") +
        (op.codigo ? " [" + textoLimpo(op.codigo, 40) + "]" : "") +
        (op.duracaoMs >= 0 ? " | " + Math.round(op.duracaoMs / 100) / 10 + "s" : ""));
    });
    if (!(historico || []).length) linhas.push("- nenhuma operacao registrada");
    linhas.push("", "Erros registrados (mais recentes por ultimo):");
    (erros || []).slice(-30).forEach(function (bruta, i) {
      var e = entradaErro(bruta);
      linhas.push("", (i + 1) + ") " + e.quando + " [" + e.codigo + "]",
        "   Versao/variante: " + e.versao + " / " + e.variante +
          " | Programa: " + e.host,
        "   Operacao: " + e.operacao + " | Etapa: " + e.etapa,
        "   Erro: " + e.mensagem,
        "   Causa provavel: " + e.causa,
        "   Proximo passo: " + e.conserto);
    });
    if (!(erros || []).length) linhas.push("- nenhum erro registrado");
    if (diagnostico) {
      linhas.push("", "Diagnostico completo:",
                  sanitizarDiagnostico(diagnostico));
    }
    return sanitizarDiagnostico(linhas.join("\n")).slice(0, 60000);
  }


  // Autorizacao de diagnostico (0.65): opt-in claro PT/EN, recusar
  // nao trava nada, revogavel. Sem servidor nosso ainda: a fila e
  // local/offline e o envio e so preparado, nunca fingido. So dado
  // tecnico do erro entra na fila (plugin, versao, host, operacao,
  // etapa, erro sanitizado); nunca conteudo do projeto, midia, nome
  // pessoal ou dado pessoal.
  var DIAG_OPTIN_TEXTOS = {
    pt: {
      titulo: "Autorizar diagnostico tecnico?",
      texto: "Se algo falhar, o PixelOrbit pode guardar numa fila " +
        "local (offline, neste computador) so o dado tecnico do erro: " +
        "plugin, versao, programa, operacao, etapa e a mensagem do " +
        "erro. Nunca conteudo do projeto, midia, nome de comp/clipe/" +
        "camada nem dado pessoal. Nesta versao o endpoint de envio " +
        "ainda nao esta configurado, entao nada e enviado. Se ele " +
        "for ativado numa atualizacao, so esse dado tecnico sai " +
        "automaticamente da fila. Voce pode copiar/exportar " +
        "quando quiser e revogar em Atualizacoes. Recusar nao trava " +
        "nenhuma funcao.",
      aceitar: "Aceitar", recusar: "Recusar", idioma: "EN",
      revogavel: "Autorizacao revogavel em Atualizacoes > Diagnostico."
    },
    en: {
      titulo: "Allow technical diagnostics?",
      texto: "If something fails, PixelOrbit can keep in a local " +
        "offline queue (on this computer) only the technical error " +
        "data: plugin, version, host app, operation, stage and the " +
        "error message. Never project content, media, comp/clip/layer " +
        "names or personal data. In this version the sending endpoint " +
        "is not configured yet, so nothing is sent. If it is enabled " +
        "in an update, only this technical data leaves the queue " +
        "automatically. You can copy/export whenever " +
        "you want and revoke in Updates. Refusing blocks nothing.",
      aceitar: "Accept", recusar: "Refuse", idioma: "PT",
      revogavel: "Revocable in Updates > Diagnostics."
    }
  };
  function diagOptinValido(v) { return v === "sim" || v === "nao"; }
  function deveEnfileirarDiagnostico(optin) { return optin === "sim"; }
  // Entrada da fila de envio: whitelist de campos tecnicos. Qualquer
  // campo extra (nome, caminho, conteudo) e descartado aqui.
  function entradaFilaDiagnostico(bruta) {
    var e = entradaErro(bruta);
    return { plugin: "PixelOrbit", quando: e.quando, versao: e.versao,
             variante: e.variante, host: e.host, operacao: e.operacao,
             etapa: e.etapa, codigo: e.codigo, mensagem: e.mensagem,
             causa: e.causa, conserto: e.conserto,
             estadoEnvio: "aguardando-servidor" };
  }


  // Payload de envio opt-in (0.65): so tecnico anonimizado + contagens
  // + ID anonimo de instalacao (gerado no aparelho, sem nome/conta).
  // Endpoint e constante unica no painel (DIAG_ENDPOINT), vazia ate
  // ativacao; destino simulado nos testes prova payload/fila/retry.
  function validarEndpointDiagnostico(url) {
    var u = String(url || "").trim();
    if (!u) return { ok: false, motivo: "endpoint nao configurado" };
    if (!/^https:\/\/[^\s]+$/i.test(u))
      return { ok: false, motivo: "endpoint precisa ser https" };
    if (/^https:\/\/[^\/]*@/i.test(u))
      return { ok: false, motivo: "endpoint nao pode levar credencial na URL" };
    return { ok: true, url: u };
  }
  function montarPayloadDiagnostico(fila, meta) {
    meta = meta || {};
    var erros = (fila || []).slice(-20).map(entradaFilaDiagnostico);
    var porCodigo = {};
    erros.forEach(function (e) {
      porCodigo[e.codigo] = (porCodigo[e.codigo] || 0) + 1;
    });
    return {
      tipo: "pixelorbit-diagnostico", versaoPayload: 1,
      plugin: "PixelOrbit",
      versao: textoLimpo(meta.versao, 20),
      variante: textoLimpo(meta.variante, 20),
      host: textoLimpo(meta.host, 60),
      instalacaoId: textoLimpo(meta.instalacaoId, 64),
      geradoEm: textoLimpo(meta.quando, 40),
      contagens: { erros: erros.length, porCodigo: porCodigo },
      erros: erros
    };
  }
  // Retry com espera crescente e teto (fila offline nao martela rede).
  function esperaRetryDiagnostico(tentativas) {
    var n = Math.max(0, Math.min(6,
      Math.floor(numeroFinito(tentativas, 0))));
    return Math.min(15 * 60 * 1000, 15000 * Math.pow(2, n));
  }

  // Script painel->host seguro (0.63): surrogate solto fazia
  // encodeURIComponent lancar URIError e matar o clique sem status.
  function montarScriptHost(fn, payload) {
    // So funcao CARROSSEL_* conhecida do motor; nome invalido lanca aqui
    // e o painel traduz p/ HOST_INDISPONIVEL, sem mandar script quebrado
    // (nem nome concatenado) pro evalScript.
    if (!/^CARROSSEL_[A-Za-z0-9]+$/.test(String(fn || "")))
      throw new Error("funcao de host invalida: " + String(fn || ""));
    var json = JSON.stringify(payload || {})
      .replace(/\\ud[89ab][0-9a-f]{2}\\ud[c-f][0-9a-f]{2}/gi,
               function (m) { return "\u0001" + m.slice(1); })
      .replace(/\\ud[89ab][0-9a-f]{2}/gi, "\\ufffd")
      .replace(/\\ud[c-f][0-9a-f]{2}/gi, "\\ufffd")
      .replace(/\u0001/g, "\\");
    return String(fn) +
      '(decodeURIComponent("' + encodeURIComponent(json) + '"))';
  }

  global.ORBE_DOMAIN = {
    montarScriptHost: montarScriptHost,
    BIBLIOTECA: BIBLIOTECA, normalizarBiblioteca: normalizarBiblioteca,
    inventarioAssets: inventarioAssets,
    avaliarConferencia: avaliarConferencia,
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
    boolEstado: boolEstado,
    sanitizarDiagnostico: sanitizarDiagnostico, criarCache: criarCache,
    tourIdioma: tourIdioma, TOUR_TEXTOS: TOUR_TEXTOS, tourPassos: tourPassos,
    MAPA_MODOS: MAPA_MODOS, modoCanonico: modoCanonico,
    minimoCards: minimoCards, tamanhoCard: tamanhoCard,
    geometriaCircular: geometriaCircular,
    arquivoAtualizacaoValido: arquivoAtualizacaoValido,
    listaArquivosAtualizacao: listaArquivosAtualizacao,
    diagnosticarErro: diagnosticarErro,
    recuperarSessao: recuperarSessao, recuperarPresets: recuperarPresets,
    recuperarLog: recuperarLog, criarFilaOperacoes: criarFilaOperacoes,
    estiloDeConfig: estiloDeConfig, aprenderEstilo: aprenderEstilo,
    sugerirEstilo: sugerirEstilo, ATALHOS: ATALHOS,
    resolverAtalho: resolverAtalho, autotesteDominio: autotesteDominio,
    assinaturaBinarioValida: assinaturaBinarioValida,
    entradaErro: entradaErro, montarRelatorioErro: montarRelatorioErro,
    DIAG_OPTIN_TEXTOS: DIAG_OPTIN_TEXTOS,
    diagOptinValido: diagOptinValido,
    deveEnfileirarDiagnostico: deveEnfileirarDiagnostico,
    entradaFilaDiagnostico: entradaFilaDiagnostico,
    validarEndpointDiagnostico: validarEndpointDiagnostico,
    montarPayloadDiagnostico: montarPayloadDiagnostico,
    esperaRetryDiagnostico: esperaRetryDiagnostico
  };
})(typeof window !== "undefined" ? window : this);

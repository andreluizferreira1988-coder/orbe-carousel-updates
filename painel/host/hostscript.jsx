// PixelOrbit Carousel Studio Alpha 0.69 (identificadores internos ORBE_* mantidos) - motor ExtendScript (ES3)
// Plugin separado do PixelFlow. Modos: cilindro, hexagono, linear (Apple),
// texto3d e slides. Expressoes universais (indice, nao nome localizado).
// Referencias de comportamento estudadas: tutoriais publicos de carrossel 3D /
// Apple-style e a pagina publica do Carousel Pro (modos/orientacao/smart update).
// Codigo proprio, sem copiar template, preset ou arte de terceiros.

var CARROSSEL = (function () {
    function erro(code, message) {
        var e = new Error(message);
        e.code = code;
        return e;
    }
    function parse(s) {
        s = String(s || "{}").replace(/^\s+|\s+$/g, "")
            .replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
        if (s.charAt(0) !== "{") throw erro("DADOS_INVALIDOS", "Dados invalidos vindos do painel. Feche e abra o painel.");
        try { return eval("(" + s + ")"); }
        catch (eParse) { throw erro("DADOS_INVALIDOS", "Dados invalidos vindos do painel. Feche e abra o painel."); }
    }
    function q(s) {
        return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"')
            .replace(/\n/g, "\\n").replace(/\r/g, "\\r")
            .replace(/\t/g, "\\t")
            .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, " ") + '"';
    }
    function stringify(v) {
        if (v === null || v === undefined) return "null";
        if (typeof v === "number") return isFinite(v) ? String(v) : "null";
        if (typeof v === "boolean") return String(v);
        if (typeof v === "string") return q(v);
        var out = [], i;
        if (Object.prototype.toString.call(v) === "[object Array]") {
            for (i = 0; i < v.length; i++) out.push(stringify(v[i]));
            return "[" + out.join(",") + "]";
        }
        for (var k in v) if (v.hasOwnProperty(k) && v[k] !== undefined) {
            out.push(q(k) + ":" + stringify(v[k]));
        }
        return "{" + out.join(",") + "}";
    }
    function hex(h) {
        h = String(h || "#888888").replace("#", "");
        return [parseInt(h.substring(0, 2), 16) / 255,
                parseInt(h.substring(2, 4), 16) / 255,
                parseInt(h.substring(4, 6), 16) / 255];
    }
    function mix(a, b, t) {
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function slug(s) {
        return String(s || "carrossel").replace(/[\\\/:*?"<>|]/g, "-").substring(0, 60);
    }
    // ---- Camada de dominio pura (ES3, sem app.*): preparacao UXP ----
    // Mesmas regras do domain.js do painel onde precisam coincidir
    // (operacaoId). O resto do arquivo e camada de host: traduz o dominio
    // para comps/camadas/expressoes do After Effects.
    var ORBE_DOMAIN = {
        mapaModos: { coverflow: "linear", curvedwall: "cilindro",
            orbit: "circular2d", stack: "slides", esfera: "circular2d",
            cccylinder: "cilindro", graderadial: "circular2d",
            grademorph: "slides", gradeesfera: "circular2d",
            screenwall: "grade", sequenciador: "slides",
            textcarousel: "texto3d" },
        minimoCards: function (modo) {
            var m = ORBE_DOMAIN.mapaModos[modo] || modo;
            return (m === "cilindro" || m === "hexagono" ||
                    m === "texto3d" || m === "circular2d") ? 3 : 2;
        },
        geometriaCircular: function (W, H, cardW, cardH, espacamento) {
            // Mesmo saneamento do domain.js: entrada corrompida nao
            // vira raio/escala NaN nem espacamento que inverte o anel.
            W = isFinite(W) ? Math.max(64, Math.min(7680, W)) : 1080;
            H = isFinite(H) ? Math.max(64, Math.min(7680, H)) : 1080;
            cardW = isFinite(cardW) && cardW > 0 ? Math.min(7680, cardW) : 1;
            cardH = isFinite(cardH) && cardH > 0 ? Math.min(7680, cardH) : 1;
            espacamento = isFinite(espacamento)
                ? Math.max(-0.4, Math.min(1.2, espacamento)) : 0;
            var menor = Math.min(W, H);
            var disponivel = menor / 2 - menor * 0.02;
            var meiaDiagonal = Math.sqrt(cardW * cardW + cardH * cardH) / 2;
            var raio = menor * 0.30 * (1 + espacamento);
            raio = Math.max(disponivel * 0.25,
                            Math.min(disponivel * 0.68, raio));
            var escala = (disponivel - raio) / meiaDiagonal;
            escala = Math.max(0.12, Math.min(1, escala));
            return { raio: Math.round(raio), escala: escala,
                     escalaPct: Math.round(escala * 1000) / 10 };
        },
        tamanhoCard: function (W, H, aspecto) {
            W = isFinite(W) ? Math.max(64, Math.min(7680, W)) : 1080;
            H = isFinite(H) ? Math.max(64, Math.min(7680, H)) : 1350;
            aspecto = isFinite(aspecto) && aspecto > 0 ? aspecto : 0.8;
            aspecto = Math.max(0.1, Math.min(4, aspecto));
            var cardH = (W > H ? H * 0.58 : H * 0.5);
            var cardW = cardH * aspecto;
            if (cardW > W * 0.54) { cardW = W * 0.54; cardH = cardW / aspecto; }
            return { w: Math.round(cardW), h: Math.round(cardH) };
        },
        canonico: function (v) {
            var i, chaves, partes;
            if (v === null || v === undefined) return "null";
            if (typeof v === "number" || typeof v === "boolean") return String(v);
            if (typeof v === "string") return q(v);
            if (Object.prototype.toString.call(v) === "[object Array]") {
                partes = [];
                for (i = 0; i < v.length; i++) partes.push(ORBE_DOMAIN.canonico(v[i]));
                return "[" + partes.join(",") + "]";
            }
            chaves = [];
            for (var k in v) {
                if (v.hasOwnProperty(k) && k !== "operacaoId" &&
                    k.charAt(0) !== "_" && v[k] !== undefined) chaves.push(k);
            }
            chaves.sort();
            partes = [];
            for (i = 0; i < chaves.length; i++) {
                partes.push(q(chaves[i]) + ":" + ORBE_DOMAIN.canonico(v[chaves[i]]));
            }
            return "{" + partes.join(",") + "}";
        },
        operacaoId: function (cfg) {
            var texto = ORBE_DOMAIN.canonico(cfg || {});
            var h = 0x811c9dc5, i, codigo;
            for (i = 0; i < texto.length; i++) {
                codigo = texto.charCodeAt(i);
                h ^= codigo & 0xff;
                h = (h * 0x01000193) >>> 0;
                if ((codigo >> 8) & 0xff) {
                    h ^= (codigo >> 8) & 0xff;
                    h = (h * 0x01000193) >>> 0;
                }
            }
            var hexId = h.toString(16);
            while (hexId.length < 8) hexId = "0" + hexId;
            return "orbe-" + hexId;
        }
    };
    function nomeUnico(base) {
        var nome = base, i = 2, existe = true;
        while (existe) {
            existe = false;
            for (var j = 1; j <= app.project.numItems; j++) {
                if (app.project.item(j).name === nome) { existe = true; break; }
            }
            if (existe) { nome = base + " " + i; i++; }
        }
        return nome;
    }
    function acharItem(nome) {
        for (var i = 1; i <= app.project.numItems; i++) {
            if (app.project.item(i).name === nome) return app.project.item(i);
        }
        return null;
    }
    function acharNaPasta(pasta, nome) {
        if (!pasta) return acharItem(nome);
        for (var i = 1; i <= pasta.numItems; i++) {
            if (pasta.item(i).name === nome) return pasta.item(i);
        }
        return null;
    }
    function tr(layer) { return layer.property("ADBE Transform Group"); }
    function prop(layer, nome) { return tr(layer).property(nome); }
    // Expressao invalida NAO lanca no After Effects: entra "com sucesso" e
    // o cliente descobre pelo aviso amarelo. Por isso toda expressao do
    // ORBE passa por aqui: confere canSetExpression antes, le
    // expressionError de volta depois e registra a falha mesmo quando o
    // chamador esta num try/catch de enfeite opcional -- a leitura de
    // volta final (conferirExpressoes) barra o "Pronto" e o rollback
    // desfaz a criacao. Nada de sucesso mentiroso.
    var expressoesAplicadas = [];
    var expressoesFalhas = [];
    function registrarFalhaExpressao(rotulo, detalhe) {
        expressoesFalhas.push({ rotulo: rotulo || "expressao",
                                detalhe: String(detalhe || "") });
        return erro("EXPRESSAO_INVALIDA",
            "Expressao quebrada em " + (rotulo || "expressao") +
            (detalhe ? " (" + detalhe + ")" : "") +
            ". Copie o diagnostico e mande para o suporte.");
    }
    function setExpression(propObj, expressao, rotulo) {
        if (!propObj) throw registrarFalhaExpressao(rotulo, "propriedade nao encontrada");
        var pode = true;
        try { pode = propObj.canSetExpression !== false; } catch (ePode) { pode = true; }
        if (!pode) {
            throw registrarFalhaExpressao(rotulo,
                "esta propriedade nao aceita expressao nesta versao do After Effects");
        }
        propObj.expression = expressao;
        var erroExpr = "";
        try { erroExpr = String(propObj.expressionError || ""); } catch (eErro) {}
        if (erroExpr) {
            // Tira a expressao quebrada da camada antes de barrar: ela nao
            // fica no projeto nem se o chamador engolir a excecao.
            try { propObj.expression = ""; } catch (eLimpa) {}
            try { propObj.expressionEnabled = false; } catch (eDesliga) {}
            throw registrarFalhaExpressao(rotulo, erroExpr);
        }
        expressoesAplicadas.push({ prop: propObj, rotulo: rotulo || "expressao" });
        return propObj;
    }
    function reiniciarExpressoes() {
        expressoesAplicadas = [];
        expressoesFalhas = [];
    }
    // Leitura de volta final: confere de novo cada expressao aplicada
    // (alguma pode quebrar depois que o resto da comp entra) e qualquer
    // falha registrada no caminho. Quebrou = erro com codigo, sem Pronto.
    function conferirExpressoes() {
        var i, erroExpr;
        for (i = 0; i < expressoesAplicadas.length; i++) {
            erroExpr = "";
            try {
                erroExpr = String(expressoesAplicadas[i].prop.expressionError || "");
            } catch (eConf) {}
            if (erroExpr) {
                registrarFalhaExpressao(expressoesAplicadas[i].rotulo, erroExpr);
            }
        }
        if (expressoesFalhas.length) {
            var primeira = expressoesFalhas[0];
            throw erro("EXPRESSAO_INVALIDA",
                expressoesFalhas.length + " expressao(oes) quebrada(s), primeira em " +
                primeira.rotulo +
                (primeira.detalhe ? " (" + primeira.detalhe + ")" : "") +
                ". Copie o diagnostico e mande para o suporte.");
        }
        return expressoesAplicadas.length;
    }
    // Varredura de leitura de volta numa comp ja existente (reaplicar sem
    // duplicar): expressao quebrada antiga nao volta como "conferido".
    function varrerExpressoes(propObj, falhas, profundidade) {
        if (!propObj || profundidade > 6) return;
        try {
            if (propObj.expressionEnabled && propObj.expressionError) {
                falhas.push(String(propObj.expressionError));
            }
        } catch (eVarre) {}
        var n = 0, i;
        try { n = propObj.numProperties || 0; } catch (eNum) {}
        for (i = 1; i <= n; i++) {
            try { varrerExpressoes(propObj.property(i), falhas, profundidade + 1); }
            catch (eFilho) {}
        }
    }
    function conferirExpressoesDaComp(comp) {
        var falhas = [], li;
        if (!comp || !comp.numLayers) return 0;
        for (li = 1; li <= comp.numLayers; li++) {
            varrerExpressoes(comp.layer(li), falhas, 0);
        }
        if (falhas.length) {
            throw erro("EXPRESSAO_INVALIDA",
                "A comp '" + comp.name + "' ja existia com " + falhas.length +
                " expressao(oes) quebrada(s) (" + falhas[0] + "). Remova esse " +
                "carrossel e crie de novo; nao dei como pronto.");
        }
        return falhas.length;
    }
    function ease(propObj, influencia) {
        try {
            var e = new KeyframeEase(0, influencia || 75);
            for (var i = 1; i <= propObj.numKeys; i++) {
                var feito = false, tentativas = [[e], [e, e], [e, e, e]], t;
                for (t = 0; t < tentativas.length && !feito; t++) {
                    try { propObj.setTemporalEaseAtKey(i, tentativas[t]); feito = true; } catch (err) {}
                }
            }
        } catch (err2) {}
    }
    function animarEntrada(layer, preset, atraso, dur, loop) {
        var pos = prop(layer, "ADBE Position"), opa = prop(layer, "ADBE Opacity");
        var base = pos.value, fim = Math.min(dur, atraso + 0.85);
        var dx = 0, dy = 80;
        if (preset === "mascara") dy = 150;
        if (preset === "parallax") { dx = 60; dy = 0; }
        if (preset === "slam") { dx = 0; dy = 0; }
        if (preset === "continuo" || preset === "paradas") { dy = 46; }
        pos.setValueAtTime(atraso, [base[0] + dx, base[1] + dy].concat(base.length > 2 ? [base[2]] : []));
        pos.setValueAtTime(fim, base);
        opa.setValueAtTime(atraso, 0);
        opa.setValueAtTime(Math.min(dur, atraso + 0.45), 100);
        if (preset === "slam") {
            var esc = prop(layer, "ADBE Scale");
            esc.setValueAtTime(atraso, [62, 62]);
            esc.setValueAtTime(atraso + 0.38, [106, 106]);
            esc.setValueAtTime(atraso + 0.62, [100, 100]);
            ease(esc, 80);
        }
        if (loop && dur > 1.2) {
            opa.setValueAtTime(dur - 0.35, 100);
            opa.setValueAtTime(dur, 0);
        }
        ease(pos, 78); ease(opa, 70);
    }
    // Forma (retangulo/elipse) centrada em (cx,cy) nas coordenadas da comp.
    function forma(comp, nome, tipo, w, h, raio, cor, opacidade, cx, cy) {
        var layer = comp.layers.addShape();
        layer.name = nome;
        var grupo = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        var conteudo = grupo.property("ADBE Vectors Group");
        var shape;
        if (tipo === "elipse") {
            shape = conteudo.addProperty("ADBE Vector Shape - Ellipse");
            shape.property("ADBE Vector Ellipse Size").setValue([w, h]);
        } else {
            shape = conteudo.addProperty("ADBE Vector Shape - Rect");
            shape.property("ADBE Vector Rect Size").setValue([w, h]);
            try { shape.property("ADBE Vector Rect Roundness").setValue(raio || 0); } catch (e) {}
        }
        var fill = conteudo.addProperty("ADBE Vector Graphic - Fill");
        fill.property("ADBE Vector Fill Color").setValue(cor);
        fill.property("ADBE Vector Fill Opacity").setValue(opacidade == null ? 100 : opacidade);
        grupo.property("ADBE Vector Transform Group")
             .property("ADBE Vector Position").setValue([cx - comp.width / 2, cy - comp.height / 2]);
        return { layer: layer, grupo: grupo, shape: shape };
    }
    var fontesAplicadas = [];
    function registrarFonte(cfg, doc) {
        var pedida = (cfg && cfg.fonte) || "Arial-BoldMT";
        var aplicada = "";
        try { aplicada = String(doc.font || ""); } catch (eF) {}
        fontesAplicadas.push({ pedida: pedida, aplicada: aplicada });
        return aplicada;
    }
    function estiloTexto(doc, cfg, tamanho, cor, alinhamento) {
        doc.fontSize = tamanho;
        doc.fillColor = cor;
        doc.applyFill = true;
        doc.leading = tamanho * 1.04;
        doc.tracking = 0;
        doc.justification = alinhamento;
        try { doc.font = cfg.fonte || "Arial-BoldMT"; } catch (e) {
            try { doc.font = "Arial-BoldMT"; } catch (e2) {}
        }
        return doc;
    }
    function textoCaixa(comp, nome, texto, x, y, w, h, cfg, tamanho, cor, alinhamento) {
        var layer = comp.layers.addBoxText([w, h], texto);
        layer.name = nome;
        var sp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        sp.setValue(estiloTexto(sp.value, cfg, tamanho, cor, alinhamento));
        registrarFonte(cfg, sp.value);
        var r = layer.sourceRectAtTime(0, false);
        var p = prop(layer, "ADBE Position").value;
        prop(layer, "ADBE Position").setValue([p[0] + (x - (p[0] + r.left)), p[1] + (y - (p[1] + r.top))]);
        return layer;
    }
    function textoPonto(comp, nome, texto, x, y, cfg, tamanho, cor, alinhamento) {
        var layer = comp.layers.addText(texto);
        layer.name = nome;
        var sp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        sp.setValue(estiloTexto(sp.value, cfg, tamanho, cor, alinhamento));
        registrarFonte(cfg, sp.value);
        prop(layer, "ADBE Position").setValue([x, y]);
        return layer;
    }
    var cacheMidia = {};
    // Midia arrastada pode chegar como URI file:///C:/...%20foto.jpg:
    // File(URI) nao acha o arquivo e o card nascia sem a foto, calado
    // (so aviso). Normaliza igual ao caminho da extensao (0.58).
    function caminhoMidiaSistema(bruto) {
        var caminho = String(bruto == null ? "" : bruto);
        if (!/^file:/i.test(caminho)) return caminho;
        caminho = caminho.replace(/^file:/i, "").replace(/\\/g, "/");
        if (/^\/\/localhost(?=\/|$)/i.test(caminho))
            caminho = caminho.replace(/^\/\/localhost/i, "");
        else if (/^\/\/\//.test(caminho))
            caminho = caminho.replace(/^\/+/, "/");
        try { caminho = decodeURIComponent(caminho); }
        catch (eDec) {
            try { caminho = decodeURI(caminho); } catch (eDec2) {}
        }
        caminho = caminho.replace(/^\/+([A-Za-z]:\/)/, "$1");
        return caminho;
    }
    function importar(caminho, pasta, avisos) {
        caminho = caminhoMidiaSistema(caminho);
        if (!caminho) return null;
        if (cacheMidia[caminho]) return cacheMidia[caminho];
        var arquivo = new File(caminho);
        if (!arquivo.exists) { avisos.push("Midia nao encontrada: " + caminho); return null; }
        // Reaproveita footage do mesmo arquivo ja importado: atualizar de
        // novo nao duplica itens no projeto (idempotente).
        for (var ri = 1; ri <= app.project.numItems; ri++) {
            var existente = app.project.item(ri);
            try {
                if (existente.file &&
                    String(existente.file.fsName).replace(/\\/g, "/").toLowerCase() ===
                    String(caminho).replace(/\\/g, "/").toLowerCase()) {
                    cacheMidia[caminho] = existente;
                    return existente;
                }
            } catch (eReuso) {}
        }
        try {
            var io = new ImportOptions(arquivo);
            if (io.canImportAs(ImportAsType.FOOTAGE)) io.importAs = ImportAsType.FOOTAGE;
            var item = app.project.importFile(io);
            if (pasta) item.parentFolder = pasta;
            cacheMidia[caminho] = item;
            return item;
        } catch (e) {
            avisos.push("Nao consegui importar: " + caminho);
            return null;
        }
    }
    // Video: corta no tempo do carrossel; mais curto segue a opcao do painel
    // (loop padrao / congelar no ultimo frame / cortar sem repetir).
    // Audio mudo por padrao, liga so se o painel pedir.
    function encaixar(layer, item, w, h, cx, cy, dur, cfg) {
        if (!item.width || !item.height) {
            throw erro("MIDIA_SEM_DIMENSAO",
                "Uma midia nao tem imagem (audio ou arquivo invalido) e nao " +
                "pode virar card. Troque por foto ou video. Nada foi mantido.");
        }
        var escala = Math.max(w / item.width, h / item.height) * 100;
        prop(layer, "ADBE Scale").setValue([escala, escala]);
        prop(layer, "ADBE Position").setValue([cx, cy]);
        layer.startTime = 0;
        var op = (cfg && cfg.midiaOpcoes) || {};
        var ehVideo = false;
        try { ehVideo = !!item.hasVideo; } catch (eV) {}
        if (!ehVideo && item.duration && item.duration > 0) ehVideo = true;
        try {
            if (item.hasAudio) layer.audioEnabled = op.audioVideo === true;
        } catch (eA) {}
        var durFonte = item.duration || 0;
        if (ehVideo && durFonte > 0 && durFonte < dur && op.videoDuracao !== "cortar") {
            try {
                layer.timeRemapEnabled = true;
                setExpression(layer.property("ADBE Time Remapping"), op.videoDuracao === "congelar"
                        ? "Math.min(time, Math.max(0, thisLayer.source.duration - thisComp.frameDuration))"
                        : "loopOut('cycle')", "repeticao do video");
            } catch (e2) {}
            try { layer.outPoint = dur; } catch (e3) {}
        } else if (ehVideo && durFonte > 0 && durFonte < dur) {
            try { layer.outPoint = durFonte; } catch (e4) {}
        } else {
            try { layer.outPoint = dur; } catch (e5) {}
        }
    }
    // Precomp de midia do card: e aqui que o "atualizar midias" troca o arquivo.
    function criarMidia(cfg, slide, i, w, h, dur, pasta, avisos) {
        var comp = app.project.items.addComp("Midia " + pad(i + 1), Math.round(w), Math.round(h), 1, dur, 30);
        comp.parentFolder = pasta;
        var cores = cfg._cores;
        var item = importar(slide.imagem, pasta, avisos);
        if (slide.imagem && !item) {
            throw erro("MIDIA_NAO_ENCONTRADA",
                "Midia do card " + pad(i + 1) + " nao encontrada no disco: " +
                caminhoMidiaSistema(slide.imagem) +
                ". Confira o caminho/troque o arquivo e crie de novo. " +
                "Nao criei card numerado no lugar da foto; nada foi mantido.");
        }
        if (item) {
            var layer = comp.layers.add(item);
            layer.name = "MIDIA";
            encaixar(layer, item, w, h, w / 2, h / 2, dur, cfg);
        } else {
            forma(comp, "Fundo midia", "retangulo", w, h, 0, mix([1, 1, 1], cores.destaque, 0.16), 100, w / 2, h / 2);
            forma(comp, "Circulo", "elipse", w * 0.95, w * 0.95, 0, cores.destaque, 18, w * 0.82, h * 0.2);
            textoPonto(comp, "Numero", pad(i + 1), w / 2, h * 0.58, cfg, w * 0.42, cores.destaque,
                       ParagraphJustification.CENTER_JUSTIFY);
        }
        return comp;
    }
    function criarCard(cfg, slide, i, n, w, h, dur, pasta, avisos, op) {
        op = op || {};
        var cores = cfg._cores, margem = w * 0.085;
        var comp = app.project.items.addComp(
            "Card " + pad(i + 1) + " - " + slug(slide.headline || ("slide " + (i + 1))),
            Math.round(w), Math.round(h), 1, dur, 30);
        comp.parentFolder = pasta;
        var temMidia = !!slide.imagem;
        // Card claro nao ignora cores.fundo: a base e o fundo escolhido
        // (claro ou escuro) com um toque do destaque, alternando leve.
        var corFundoCard = mix(cores.fundo, cores.destaque, i % 2 ? 0.14 : 0.07);
        var estiloCardBib = biblioteca(cfg).card;
        if (estiloCardBib === "papel" && !temMidia) corFundoCard = [0.97, 0.945, 0.9];
        if (estiloCardBib === "neon" && !temMidia) corFundoCard = [0.06, 0.07, 0.08];
        if (estiloCardBib === "metal" && !temMidia) corFundoCard = [0.79, 0.59, 0.18];
        var lumCard = 0.2126 * corFundoCard[0] + 0.7152 * corFundoCard[1] +
                      0.0722 * corFundoCard[2];
        var corTexto = temMidia ? [1, 1, 1] :
            (lumCard > 0.6 ? [0.11, 0.11, 0.12] : [0.98, 0.98, 0.98]);
        if (!op.transparente) {
            forma(comp, "Fundo card", "retangulo", w, h, Math.min(42, w * 0.06),
                  corFundoCard, 100, w / 2, h / 2);
            var midia = criarMidia(cfg, slide, i, w, h, dur, pasta, avisos);
            var camadaMidia = comp.layers.add(midia);
            camadaMidia.name = "Midia do card";
            prop(camadaMidia, "ADBE Position").setValue([w / 2, h / 2]);
            if (!temMidia) prop(camadaMidia, "ADBE Opacity").setValue(55);
            var matte = forma(comp, "Matte arredondado", "retangulo", w, h, Math.min(42, w * 0.06),
                              [1, 1, 1], 100, w / 2, h / 2);
            try { camadaMidia.trackMatteType = TrackMatteType.ALPHA; } catch (e) {}
            if (temMidia && !(cfg.opcoes && cfg.opcoes.textos === false)) {
                forma(comp, "Sombra texto", "retangulo", w, h * 0.62, 0, [0, 0, 0], 48, w / 2, h * 0.72);
            }
            forma(comp, "Barra destaque", "retangulo", w * 0.16, Math.max(8, h * 0.012), 99,
                  cores.destaque, 100, margem + w * 0.08, h * 0.1);
            if (premium(cfg).ativo) { try {
                var mat = premium(cfg).material;
                // Degrade de luz vindo do topo (material vidro/metal/fosco)
                var luz = forma(comp, "Luz do material", "retangulo", w, h,
                                Math.min(42, w * 0.06), [1, 1, 1], 100, w / 2, h / 2);
                var ramp = efeito(luz.layer, "ADBE Ramp");
                if (ramp) tentar(function () {
                    ramp.property(1).setValue([w / 2, 0]);
                    ramp.property(2).setValue(mat === "metal" ? [1, 0.93, 0.75] : [1, 1, 1]);
                    ramp.property(3).setValue([w / 2, h]);
                    ramp.property(4).setValue([0, 0, 0]);
                    ramp.property(5).setValue(1);
                });
                tentar(function () { luz.layer.blendingMode = BlendingMode.OVERLAY; });
                prop(luz.layer, "ADBE Opacity").setValue(mat === "vidro" ? 42 : (mat === "metal" ? 36 : (mat === "neon" ? 16 : 22)));
                // Brilho especular diagonal (vidro/metal/neon)
                if (mat !== "fosco" && mat !== "papel" && mat !== "contorno") {
                    var gloss = forma(comp, "Brilho vidro", "elipse", w * 1.15, h * 0.42, 0,
                                      [1, 1, 1], mat === "vidro" ? 20 : 14, w * 0.28, h * 0.1);
                    var gb = efeito(gloss.layer, "ADBE Gaussian Blur 2");
                    if (gb) tentar(function () { gb.property(1).setValue(70); });
                    tentar(function () { gloss.layer.blendingMode = BlendingMode.ADD; });
                    tentar(function () { prop(gloss.layer, "ADBE Rotate Z").setValue(-18); });
                }
                // Borda interna luminosa
                var borda = forma(comp, "Borda card", "retangulo", w - 4, h - 4,
                                  Math.min(40, w * 0.055), [1, 1, 1], 0, w / 2, h / 2);
                tentar(function () {
                    var conteudo = borda.grupo.property("ADBE Vectors Group");
                    var stroke = conteudo.addProperty("ADBE Vector Graphic - Stroke");
                    stroke.property("ADBE Vector Stroke Color").setValue(
                        mat === "metal" ? [1, 0.85, 0.45] : cores.destaque);
                    stroke.property("ADBE Vector Stroke Opacity").setValue(
                        mat === "neon" || mat === "contorno" ? 96 : (mat === "fosco" ? 38 : 70));
                    stroke.property("ADBE Vector Stroke Width").setValue(
                        mat === "neon" || mat === "contorno" ? 6 : 3);
                });
            } catch (eCard) {} }
        }
        // Card transparente = texto 3D: a palavra E o card. Se o usuario
        // desligou "Textos nos cards" p/ foto, o anel de texto nao pode
        // nascer invisivel (bug 0.58): aqui texto sempre entra.
        var comTextos = !!op.transparente ||
            !(cfg.opcoes && cfg.opcoes.textos === false);
        var baseY = op.transparente ? h * 0.3 : h * 0.52;
        if (comTextos && slide.kicker) {
            var kick = textoPonto(comp, "Kicker", String(slide.kicker).toUpperCase(),
                op.transparente ? w / 2 : margem, baseY, cfg, Math.max(22, w * 0.038), cores.destaque,
                op.transparente ? ParagraphJustification.CENTER_JUSTIFY : ParagraphJustification.LEFT_JUSTIFY);
            if (op.animar) animarEntrada(kick, cfg.animacao, 0.05, dur, false);
        }
        var tamHead = clamp(w * 0.16 - String(slide.headline || "").length * w * 0.0016, w * 0.07, w * 0.17);
        if (op.transparente) {
            // Palavra longa encolhe p/ caber na caixa (0,62 ~ largura
            // media do glifo bold); curta mantem o tamanho de impacto.
            var lenPalavra = Math.max(1, String(slide.headline || "").length);
            tamHead = clamp((w - margem * 2) / (lenPalavra * 0.62),
                            w * 0.045, w * 0.15);
        }
        var head = comTextos && slide.headline ? textoCaixa(comp, "Headline", slide.headline || "", margem, baseY + h * 0.035,
            w - margem * 2, h * 0.3, cfg, tamHead, corTexto,
            op.transparente ? ParagraphJustification.CENTER_JUSTIFY : ParagraphJustification.LEFT_JUSTIFY) : null;
        if (head && op.animar) animarEntrada(head, cfg.animacao, 0.18, dur, false);
        if (comTextos && slide.sub) {
            var sub = textoCaixa(comp, "Apoio", slide.sub, margem, h * 0.8, w - margem * 2, h * 0.14,
                cfg, Math.max(24, w * 0.042), corTexto, ParagraphJustification.LEFT_JUSTIFY);
            prop(sub, "ADBE Opacity").setValue(88);
            if (op.animar) animarEntrada(sub, cfg.animacao, 0.34, dur, false);
        }
        if (comTextos && slide.tag && !op.transparente) {
            var tagW = Math.max(w * 0.24, String(slide.tag).length * w * 0.032);
            forma(comp, "Fundo tag", "retangulo", tagW, h * 0.055, 99, cores.destaque, 100,
                  margem + tagW / 2, h * 0.935);
            textoPonto(comp, "Tag", String(slide.tag).toUpperCase(), margem + tagW / 2, h * 0.948,
                cfg, Math.max(20, w * 0.034), mix(cores.destaque, [0, 0, 0], 0.72),
                ParagraphJustification.CENTER_JUSTIFY);
        }
        if (comTextos && cfg.opcoes && cfg.opcoes.contador && !op.transparente) {
            textoPonto(comp, "Contador", (i + 1) + "/" + n, w - margem, h * 0.075, cfg,
                Math.max(22, w * 0.04), corTexto, ParagraphJustification.RIGHT_JUSTIFY);
        }
        return comp;
    }
    function criarVerso(cfg, w, h, dur, pasta) {
        var cores = cfg._cores;
        var comp = app.project.items.addComp("Verso dos cards", Math.round(w), Math.round(h), 1, dur, 30);
        comp.parentFolder = pasta;
        forma(comp, "Fundo verso", "retangulo", w, h, Math.min(42, w * 0.06),
              mix([1, 1, 1], cores.destaque, 0.12), 100, w / 2, h / 2);
        forma(comp, "Anel verso", "elipse", w * 0.62, w * 0.62, 0, cores.destaque, 26, w / 2, h / 2);
        forma(comp, "Anel verso 2", "elipse", w * 0.4, w * 0.4, 0, cores.destaque, 30, w / 2, h / 2);
        textoPonto(comp, "Handle verso", cfg.handle || cfg.titulo || "", w / 2, h * 0.53, cfg,
            Math.max(26, w * 0.055), cores.texto, ParagraphJustification.CENTER_JUSTIFY);
        return comp;
    }
    function fundoPrincipal(cfg, comp) {
        var cores = cfg._cores, W = comp.width, H = comp.height;
        var bib = biblioteca(cfg);
        // Transparente e o padrao (0.60, mantido na biblioteca 0.64):
        // sem solido/brilho/grade/vinheta/grao sobre o alfa. Reflexo e
        // sombra da biblioteca vivem em camadas proprias com alfa.
        if (bib.fundo === "transparente") {
            if (cfg.handle) {
                textoPonto(comp, "Handle", cfg.handle, W / 2, H * 0.055, cfg,
                    Math.max(26, W * 0.032), cores.texto, ParagraphJustification.CENTER_JUSTIFY);
            }
            return null;
        }
        var solid = comp.layers.addSolid(cores.fundo, "Fundo " + bib.fundo, W, H, 1, comp.duration);
        if (bib.fundo === "degrade" || bib.fundo === "aurora") {
            var rampFundo = efeito(solid, "ADBE Ramp");
            if (rampFundo) tentar(function () {
                rampFundo.property(1).setValue([0, 0]);
                rampFundo.property(2).setValue(mix(cores.fundo, cores.destaque, bib.fundo === "aurora" ? 0.42 : 0.3));
                rampFundo.property(3).setValue([W, H]);
                rampFundo.property(4).setValue(cores.fundo);
                rampFundo.property(5).setValue(1);
            });
        }
        if (bib.fundo === "grade" && !cfg.modoLeve) {
            var passoGrade = Math.round(Math.min(W, H) / 12), gi;
            for (gi = passoGrade; gi < W; gi += passoGrade)
                forma(comp, "Grade vertical", "retangulo", 2, H, 0, cores.destaque, 16, gi, H / 2);
            for (gi = passoGrade; gi < H; gi += passoGrade)
                forma(comp, "Grade horizontal", "retangulo", W, 2, 0, cores.destaque, 16, W / 2, gi);
        }
        var glow = forma(comp, "Brilho destaque", "elipse", W * 1.15, W * 1.15, 0,
                         cores.destaque, 20, W * 0.85, H * 0.08);
        if (!cfg.modoLeve) try {
            var blur = glow.layer.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2");
            blur.property(1).setValue(180);
        } catch (e) {}
        var glow2 = forma(comp, "Brilho 2", "elipse", W * 0.9, W * 0.9, 0,
                          mix(cores.destaque, cores.fundo, 0.4), 16, W * 0.05, H * 0.95);
        if (!cfg.modoLeve) try {
            var blur2 = glow2.layer.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2");
            blur2.property(1).setValue(200);
        } catch (e2) {}
        if (premium(cfg).ativo && (bib.fundo === "aurora" || bib.fundo === "vinheta" || bib.fundo === "degrade")) { try {
            // Mesh gradient: 2 blobs extras de cor + vinheta + grao de filme
            var blob = forma(comp, "Mesh 1", "elipse", W * 0.8, W * 0.8, 0,
                             mix(cores.destaque, [0.35, 0.2, 0.9], 0.45), 15, W * 0.12, H * 0.3);
            var bb = efeito(blob.layer, "ADBE Gaussian Blur 2");
            if (bb) tentar(function () { bb.property(1).setValue(220); });
            var blob2 = forma(comp, "Mesh 2", "elipse", W * 0.7, W * 0.7, 0,
                              mix(cores.destaque, [1, 0.45, 0.2], 0.4), 11, W * 0.9, H * 0.78);
            var bb2 = efeito(blob2.layer, "ADBE Gaussian Blur 2");
            if (bb2) tentar(function () { bb2.property(1).setValue(240); });
            var vin = forma(comp, "Vinheta", "elipse", W * 1.9, H * 1.9, 0, [0, 0, 0], 0, W / 2, H / 2);
            tentar(function () {
                var conteudo = vin.grupo.property("ADBE Vectors Group");
                var stroke = conteudo.addProperty("ADBE Vector Graphic - Stroke");
                stroke.property("ADBE Vector Stroke Color").setValue([0, 0, 0]);
                stroke.property("ADBE Vector Stroke Opacity").setValue(46);
                stroke.property("ADBE Vector Stroke Width").setValue(Math.min(W, H) * 0.34);
            });
            var vb = efeito(vin.layer, "ADBE Gaussian Blur 2");
            if (vb) tentar(function () { vb.property(1).setValue(160); });
            if (premium(cfg).grao && !cfg.modoLeve) {
                var graoL = comp.layers.addSolid([0.5, 0.5, 0.5], "Grao de filme", W, H, 1, comp.duration);
                var noise = efeito(graoL, "ADBE Noise");
                if (noise) tentar(function () { noise.property(1).setValue(9); });
                tentar(function () { graoL.blendingMode = BlendingMode.OVERLAY; });
                prop(graoL, "ADBE Opacity").setValue(16);
            }
        } catch (eFundo) {} }
        if (cfg.handle) {
            textoPonto(comp, "Handle", cfg.handle, W / 2, H * 0.055, cfg,
                Math.max(26, W * 0.032), cores.texto, ParagraphJustification.CENTER_JUSTIFY);
        }
        return solid;
    }
    function slider(controle, nome, valor) {
        var fx = controle.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
        fx.name = nome;
        // addProperty invalida referencias anteriores: readquirir pelo nome
        var fx2 = controle.property("ADBE Effect Parade").property(nome);
        fx2.property(1).setValue(valor);
        return fx2.property(1);
    }

    // Biblioteca propria (0.64), mesma regra do domain.js: id
    // desconhecido volta ao padrao, transparente e o padrao de fundo,
    // reflexo padrao nenhum (limpo) e sombra padrao suave. Legado
    // (fundoComp/reflexo/sombra/material) so entra sem biblioteca.
    function biblioteca(cfg) {
        var b = (cfg && cfg.biblioteca) || {};
        var op = (cfg && cfg.opcoes) || {};
        var pr = (cfg && cfg.premium) || {};
        function valido(lista, valor, padrao) {
            for (var i = 0; i < lista.length; i++)
                if (lista[i] === valor) return valor;
            return padrao;
        }
        var fundo = valido(["transparente", "solido", "degrade", "aurora",
                            "grade", "vinheta"], b.fundo,
                           op.fundoComp ? "solido" : "transparente");
        var reflexo = valido(["nenhum", "chao-suave", "espelho", "brilho"],
                             b.reflexo, pr.reflexo === true ? "chao-suave" : "nenhum");
        var sombra = valido(["nenhuma", "suave", "contato", "dramatica"],
                            b.sombra, pr.sombra === false ? "nenhuma" : "suave");
        var card = valido(["fosco", "vidro", "metal", "neon", "papel",
                           "contorno"], b.card,
                          valido(["fosco", "vidro", "metal", "neon", "papel",
                                  "contorno"], pr.material, "fosco"));
        return { fundo: fundo, reflexo: reflexo, sombra: sombra, card: card,
                 fundoComp: fundo !== "transparente",
                 temReflexo: reflexo !== "nenhum",
                 temSombra: sombra !== "nenhuma" };
    }
    // ---------- Alpha 0.3: visual premium ----------
    function premium(cfg) {
        var p = (cfg && cfg.premium) || {};
        // Modo leve de verdade (0.62): premium inteiro fora do motor
        // (material/luz/sombra/reflexo/DOF/motion blur/grao/espessura/
        // camera viva/entrada), nao so grao/camera/blur. O padrao do
        // painel continua premium; leve e escolha p/ PC fraco.
        if (cfg && cfg.modoLeve) {
            return { ativo: false, material: p.material || "fosco",
                render3d: "classico", sombra: false, reflexo: false,
                dof: false, motionBlur: false, grao: false,
                curvatura: 0, espessura: false, cameraViva: false,
                entrada: false };
        }
        var bib = biblioteca(cfg);
        return {
            ativo: p.ativo !== false, material: bib.card,
            biblioteca: bib,
            render3d: p.render3d || "classico",
            sombra: bib.temSombra, reflexo: bib.temReflexo,
            dof: p.dof !== false, motionBlur: p.motionBlur !== false,
            grao: p.grao !== false, curvatura: p.curvatura == null ? 0 : p.curvatura,
            espessura: p.espessura !== false, cameraViva: p.cameraViva !== false,
            entrada: p.entrada !== false
        };
    }
    function tentar(fn) { try { return fn(); } catch (e) { return null; } }
    function efeito(layer, matchName) {
        return tentar(function () { return layer.property("ADBE Effect Parade").addProperty(matchName); });
    }
    function material3D(layer, cfg) {
        var p = premium(cfg), mat = p.material;
        tentar(function () {
            var g = layer.property("ADBE Material Options Group");
            function set(nome, v) { tentar(function () { g.property(nome).setValue(v); }); }
            set("ADBE Casts Shadows", p.sombra ? 1 : 0);
            set("ADBE Accepts Shadows", 1);
            set("ADBE Accepts Lights", 1);
            set("ADBE Ambient Coefficient", mat === "metal" ? 18 : 32);
            set("ADBE Diffuse Coefficient", mat === "vidro" ? 55 : 82);
            set("ADBE Specular Intensity", mat === "metal" ? 95 : (mat === "vidro" ? 80 : 38));
            set("ADBE Shininess", mat === "fosco" ? 12 : 55);
            set("ADBE Metal Coefficient", mat === "metal" ? 85 : 0);
        });
        if (p.motionBlur) tentar(function () { layer.motionBlur = true; });
        // Sombra suave projetada (funciona mesmo sem luz) + brilho de borda
        if (p.sombra) {
            var ds = efeito(layer, "ADBE Drop Shadow");
            var sombraEstilo = biblioteca(cfg).sombra;
            if (ds) {
                tentar(function () { ds.property(2).setValue(sombraEstilo === "dramatica" ? 190 : (sombraEstilo === "contato" ? 165 : 120)); });
                tentar(function () { ds.property(3).setValue(135); });  // direcao
                tentar(function () { ds.property(4).setValue(sombraEstilo === "dramatica" ? 64 : (sombraEstilo === "contato" ? 14 : 38)); });
                tentar(function () { ds.property(5).setValue(sombraEstilo === "dramatica" ? 80 : (sombraEstilo === "contato" ? 22 : 55)); });
            }
        }
        if (p.curvatura > 0) {
            var cc = efeito(layer, "CC Cylinder");
            if (cc) tentar(function () {
                // Radius por indice/matchName (displayName muda com o idioma):
                // quanto maior, menos curva. Slider 0-100 -> raio 4000..700
                var raioProp = null, pi;
                for (pi = 1; pi <= cc.numProperties; pi++) {
                    var cand = cc.property(pi);
                    if (cand && (cand.matchName === "CC Cylinder-0001" || pi === 1)) { raioProp = cand; break; }
                }
                if (raioProp) raioProp.setValue(4000 - p.curvatura * 33);
            });
        }
    }
    function luzesPremium(cfg, comp, W, H, dur, raio) {
        var p = premium(cfg); if (!p.ativo) return;
        if (p.render3d === "advanced") {
            tentar(function () { comp.renderer = "ADBE Calder"; });
            var amb = tentar(function () { return comp.layers.addLight("Luz Ambiente", [W / 2, H / 2]); });
            if (amb) tentar(function () {
                amb.lightType = LightType.ENVIRONMENT;
                amb.property("ADBE Light Options Group").property("ADBE Light Intensity").setValue(85);
            });
        } else {
            tentar(function () { comp.renderer = "ADBE Advanced 3d"; }); // Classic 3D
        }
        var key = tentar(function () { return comp.layers.addLight("Luz Principal", [W * 0.72, H * 0.18]); });
        if (key) {
            tentar(function () { key.lightType = LightType.SPOT; });
            tentar(function () { prop(key, "ADBE Position").setValue([W * 0.75, H * 0.05, -(raio + H * 1.1)]); });
            tentar(function () {
                var g = key.property("ADBE Light Options Group");
                g.property("ADBE Light Intensity").setValue(115);
                tentar(function () { g.property("ADBE Light Cone Angle").setValue(58); });
                tentar(function () { g.property("ADBE Light Cone Feather").setValue(65); });
                tentar(function () { g.property("ADBE Light Shadow Darkness").setValue(55); });
                tentar(function () { g.property("ADBE Light Shadow Diffusion").setValue(38); });
            });
            tentar(function () { key.property("ADBE Light Options Group").property("ADBE Light Casts Shadows").setValue(1); });
        }
        var fill = tentar(function () { return comp.layers.addLight("Luz Preenchimento", [W * 0.2, H * 0.7]); });
        if (fill) {
            tentar(function () { fill.lightType = LightType.POINT; });
            tentar(function () { prop(fill, "ADBE Position").setValue([W * 0.12, H * 0.85, -(raio + H * 0.7)]); });
            tentar(function () {
                fill.property("ADBE Light Options Group").property("ADBE Light Intensity").setValue(38);
            });
        }
        if (p.motionBlur) tentar(function () {
            comp.motionBlur = true; comp.shutterAngle = 180; comp.shutterPhase = -90;
        });
    }
    function chaoReflexo(cfg, comp, W, H, dur, yChao) {
        var p = premium(cfg); if (!p.ativo || !p.reflexo) return;
        var bib = biblioteca(cfg);
        var cores = cfg._cores;
        // Reflexo escolhido na biblioteca entra tambem sobre fundo
        // transparente (alfa), p/ compor por cima de outro video.
        var chao = comp.layers.addSolid(mix(cores.fundo, cores.destaque, 0.08),
                                        "Reflexo " + bib.reflexo, W, H, 1, dur);
        chao.threeDLayer = true;
        prop(chao, "ADBE Position").setValue([W / 2, yChao, 0]);
        tentar(function () { prop(chao, "ADBE Rotate X").setValue(-90); });
        prop(chao, "ADBE Scale").setValue([260, 260, 100]);
        tentar(function () {
            var g = chao.property("ADBE Material Options Group");
            tentar(function () { g.property("ADBE Accepts Shadows").setValue(2); }); // so sombra
            tentar(function () { g.property("ADBE Accepts Lights").setValue(1); });
        });
        var ramp = efeito(chao, "ADBE Ramp");
        if (ramp) tentar(function () {
            ramp.property(2).setValue(mix(cores.destaque, cores.fundo, 0.55));
            ramp.property(4).setValue(cores.fundo);
            ramp.property(5).setValue(1);
        });
        prop(chao, "ADBE Opacity").setValue(
            bib.reflexo === "espelho" ? 88 : (bib.reflexo === "brilho" ? 58 : 66));
        // Brilho especular no chao, sob o carrossel
        var brilho = forma(comp, "Brilho no chao", "elipse", W * 0.72, H * 0.1, 0, cores.destaque,
                           bib.reflexo === "brilho" ? 42 : (bib.reflexo === "espelho" ? 34 : 26),
                           W / 2, yChao + H * 0.015);
        var blur = efeito(brilho.layer, "ADBE Gaussian Blur 2");
        if (blur) tentar(function () { blur.property(1).setValue(90); });
        tentar(function () { brilho.layer.blendingMode = BlendingMode.ADD; });
    }
    function cameraPremium(cfg, camera, W, H, foco) {
        var p = premium(cfg); if (!p.ativo) return;
        if (p.dof) tentar(function () {
            var g = camera.property("ADBE Camera Options Group");
            g.property("ADBE Camera Depth of Field").setValue(1);
            tentar(function () { g.property("ADBE Camera Focus Distance").setValue(Math.abs(foco)); });
            tentar(function () { g.property("ADBE Camera Aperture").setValue(38); });
            tentar(function () { g.property("ADBE Camera Blur Level").setValue(72); });
        });
        if (p.cameraViva && !cfg.modoLeve) {
            var pos = prop(camera, "ADBE Position").value;
            setExpression(prop(camera, "ADBE Position"), "var t=time;[" + pos[0] + "+Math.sin(t*0.45)*" + Math.round(W * 0.012) + "," +
                pos[1] + "+Math.cos(t*0.32)*" + Math.round(H * 0.008) + "," +
                pos[2] + "+Math.sin(t*0.26)*" + Math.round(H * 0.05) + "];", "posicao da camera");
        }
    }
    function entradaExpr(cfg, i) {
        if (!premium(cfg).entrada) return "";
        var atraso = (i * 0.11).toFixed(2);
        return "var e=clamp((time-" + atraso + ")/0.85,0,1);" +
               "var sp=1-Math.pow(1-e,3)+Math.sin(e*Math.PI)*0.07*(1-e);";
    }
    function blurVelocidade(cfg, rig, sliderNome, divisor) {
        // .velocity e a expressao mais cara do ORBE: modo leve desliga.
        if (!premium(cfg).ativo || cfg.modoLeve) return;
        var blur = efeito(rig, "ADBE Gaussian Blur 2");
        if (!blur) return;
        tentar(function () {
            setExpression(blur.property(1), "var v=Math.abs(thisComp.layer('CONTROLE').effect('" + sliderNome + "')(1).velocity);" +
                "clamp(v/" + divisor + ",0,14);", "desfoque por velocidade");
        });
    }
    function tamanhoCard(cfg) {
        return ORBE_DOMAIN.tamanhoCard(cfg.largura, cfg.altura, cfg.cardAspecto);
    }
    function controlesComuns(controle, cfg, escalaPadrao) {
        var av = cfg.avancado || {};
        // escalaPadrao: 100% do painel vira a escala que cabe (circular);
        // usuario em 50% fica com metade dela, em 150% com 1,5x.
        slider(controle, "EscalaGlobal",
               (av.escalaGlobal == null ? 100 : av.escalaGlobal) *
               (escalaPadrao == null ? 1 : escalaPadrao / 100));
        slider(controle, "EscalaFundo", av.escalaFundo == null ? 90 : av.escalaFundo);
        slider(controle, "OpacidadeFundo", av.opacidadeFundo == null ? 35 : av.opacidadeFundo);
        slider(controle, "Expoente", 1);
        slider(controle, "DeslocamentoInicial", 0);
    }
    function camadaRig(comp, item, nome, threeD, cfg, dur) {
        var base = item.layer ? item.layer : comp.layers.add(item.comp);
        if (!item.layer) base.name = nome;
        var rig = base;
        if (cfg.opcoes && cfg.opcoes.nulls) {
            rig = comp.layers.addNull(dur);
            rig.name = "Rig " + nome;
            base.parent = rig;
            try { prop(base, "ADBE Position").setValue(threeD ? [0, 0, 0] : [0, 0]); } catch (e) {}
            try { prop(base, "ADBE Rotate Z").setValue(0); } catch (e2) {}
        }
        try { rig.threeDLayer = !!threeD; } catch (e3) {}
        try {
            var fx = rig.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
            fx.name = "Offset";
            fx.property(1).setValue(0);
        } catch (eFx) {}
        return rig;
    }
    function compAlvo(cfg, pasta, compExistente) {
        if (compExistente) return compExistente;
        var comp = app.project.items.addComp(nomeUnico("CARROSSEL - " + slug(cfg.titulo)),
                                             cfg.largura, cfg.altura, 1, cfg.duracao, 30);
        comp.parentFolder = pasta;
        fundoPrincipal(cfg, comp);
        return comp;
    }
    function duracaoAlvo(cfg, comp, compExistente) {
        return compExistente ? Math.min(cfg.duracao, comp.duration || cfg.duracao) : cfg.duracao;
    }
    function keyframesGiro(cfg, propriedade, dur, n, total, sinal) {
        var giro = cfg.giro || 1, pausa = cfg.pausa == null ? 0.55 : cfg.pausa, i;
        if (cfg.animacao === "paradas") {
            var seg = dur / n, passo = total / n;
            for (i = 0; i <= n; i++) {
                var valor = sinal * passo * i * (giro < 0 ? -1 : 1);
                propriedade.setValueAtTime(i * seg, valor);
                if (i < n) {
                    propriedade.setValueAtTime(i * seg + seg * pausa, valor);
                    // Spring: passa um pouco do ponto e assenta (overshoot)
                    var prox = sinal * passo * (i + 1) * (giro < 0 ? -1 : 1);
                    propriedade.setValueAtTime(i * seg + seg * 0.9, valor + (prox - valor) * 1.045);
                }
            }
            ease(propriedade, 82);
        } else {
            propriedade.setValueAtTime(0, 0);
            propriedade.setValueAtTime(dur, sinal * total * giro);
        }
    }
    // CAUSA 0.60: escala de camada 3D tem dimensao 3. Expressao [s,s]
    // no anel/linear/texto3d gerava expressionError em todo card, o
    // conferirExpressoes barrava o Pronto e o rollback apagava a
    // criacao inteira ("nao criou de nenhuma forma"). 3D = [s,s,s];
    // circular2d/caminho/grade sao 2D e seguem [s,s].
    function criarAnel(cfg, itens, verso, pasta, avisos, compExistente) {
        var comp = compAlvo(cfg, pasta, compExistente);
        var W = comp.width, H = comp.height, dur = duracaoAlvo(cfg, comp, compExistente);
        var n = itens.length, vertical = cfg.orientacao === "vertical";
        var tam = tamanhoCard(cfg), raio;
        if (cfg.modo === "hexagono") {
            var lado = vertical ? tam.h : tam.w;
            raio = (lado / 2) / Math.tan(Math.PI / Math.max(3, n));
        } else {
            raio = Math.max((vertical ? tam.h : tam.w) * 0.78,
                            (vertical ? tam.h : tam.w) * n / (2 * Math.PI) * 1.1);
        }
        raio *= (1 + (cfg.espacamento || 0));
        passoAtual = 'camada CONTROLE';
        var controle = comp.layers.addNull(dur);
        controle.name = "CONTROLE";
        controle.threeDLayer = true;
        prop(controle, "ADBE Position").setValue([W / 2, H / 2, 0]);
        slider(controle, "Raio", Math.round(raio));
        var pRot = slider(controle, "Rotacao", 0);
        slider(controle, "Inclinacao", cfg.avancado && cfg.avancado.inclinacao != null
               ? cfg.avancado.inclinacao : (vertical ? 0 : -6));
        controlesComuns(controle, cfg);
        passoAtual = 'camera do anel';
        var camera = comp.layers.addCamera("Camera Carrossel", [W / 2, H / 2]);
        tentar(function () { camera.position.setValue([W / 2, H / 2 - H * 0.03,
                                                -(raio + Math.max(W, H) * 1.02)]); });
        try { prop(camera, "ADBE Anchor Point").setValue([W / 2, H / 2, 0]); } catch (e) {}
        tentar(function () { camera.property("ADBE Camera Options Group")
            .property("ADBE Camera Zoom").setValue(Math.max(W, H) * 1.25); });
        if (!compExistente) {
            tentar(function () { luzesPremium(cfg, comp, W, H, dur, raio); });
            tentar(function () { chaoReflexo(cfg, comp, W, H, dur, H / 2 + tam.h * 0.62); });
        }
        tentar(function () { cameraPremium(cfg, camera, W, H, raio + Math.max(W, H) * 1.02); });
        var passo = 360 / n, i, v;
        passoAtual = 'rig dos cards no anel';
        for (i = 0; i < n; i++) {
            var camadas = [{ item: itens[i], verso: false }];
            if (verso) camadas.push({ item: { comp: verso }, verso: true });
            for (v = 0; v < camadas.length; v++) {
                var rig;
                try { rig = camadaRig(comp, camadas[v].item,
                    (camadas[v].verso ? "Verso " : "Card ") + pad(i + 1), true, cfg, dur); }
                catch (eRig) {
                    throw erro("CRIAR_FALHOU",
                        "Falhou ao montar o card " + pad(i + 1) + " de " + n +
                        " no anel (" + String(eRig && eRig.message || eRig) +
                        "). Nada foi mantido; tente de novo.");
                }
                if (premium(cfg).ativo) {
                    tentar(function () { material3D(rig, cfg); });
                    tentar(function () { blurVelocidade(cfg, rig, "Rotacao", 26); });
                    // Espessura: copia escura atras do card (borda fisica)
                    if (premium(cfg).espessura && camadas[v].item.comp && !camadas[v].verso) { try {
                        var borda3d = comp.layers.add(camadas[v].item.comp);
                        borda3d.name = "Espessura " + pad(i + 1);
                        borda3d.threeDLayer = true;
                        borda3d.parent = rig;
                        tentar(function () { prop(borda3d, "ADBE Position").setValue([0, 0, 14]); });
                        var tint = efeito(borda3d, "ADBE Tint");
                        if (tint) tentar(function () {
                            tint.property(2).setValue(mix(cfg._cores.fundo, cfg._cores.destaque, 0.35));
                            tint.property(3).setValue(88);
                        });
                        prop(borda3d, "ADBE Opacity").setValue(96);
                        tentar(function () { setExpression(prop(borda3d, "ADBE Opacity"),
                            "var c=thisComp.layer('CONTROLE');var rot=c.effect('Rotacao')(1)+" +
                            "c.effect('DeslocamentoInicial')(1);var a=degreesToRadians(rot+" +
                            (i * passo) + ");96*clamp(linear(Math.cos(a),0.05,0.45,0,1),0,1);",
                            "opacidade da espessura"); });
                    } catch (eEsp) {} }
                }
                var extra = camadas[v].verso ? 180 : 0;
                var base = "var c=thisComp.layer('CONTROLE');var r=c.effect('Raio')(1);" +
                    "var rot=c.effect('Rotacao')(1)+c.effect('DeslocamentoInicial')(1)+effect('Offset')(1);" +
                    "var inc=c.effect('Inclinacao')(1);" +
                    "var a=degreesToRadians(rot+" + (i * passo + extra) + ");";
                if (vertical) {
                    try { setExpression(prop(rig, "ADBE Position"), base +
                        "[thisComp.width/2,thisComp.height/2+Math.sin(a)*r,-Math.cos(a)*r];", "posicao do card");
                    setExpression(prop(rig, "ADBE Rotate X"), base + "-(rot+" + (i * passo + extra) + ");", "rotacao X do card"); } catch (ePos) {}
                } else {
                    try { setExpression(prop(rig, "ADBE Position"), base +
                        "[thisComp.width/2+Math.sin(a)*r,thisComp.height/2+inc*4,-Math.cos(a)*r];", "posicao do card");
                    setExpression(prop(rig, "ADBE Rotate Y"), base + "-(rot+" + (i * passo + extra) + ");", "rotacao Y do card"); } catch (ePos2) {}
                }
                try { setExpression(prop(rig, "ADBE Scale"), base + entradaExpr(cfg, i) +
                    "var f=(Math.cos(a)+1)/2;var eg=c.effect('EscalaGlobal')(1);" +
                    "var ef=c.effect('EscalaFundo')(1);var ex=c.effect('Expoente')(1);" +
                    "var s=eg*(ef+(100-ef)*Math.pow(f,ex))/100" +
                    (premium(cfg).entrada ? "*sp" : "") + ";[s,s,s];", "escala do card"); } catch (eEsc) {}
                // 0.60: frente some antes de virar de costas (texto
                // espelhado do print); verso so aparece ja de costas,
                // legivel. Antes o teste era o objeto verso (truthy p/
                // todas as camadas) e a espessura nao tinha fade.
                try { setExpression(prop(rig, "ADBE Opacity"), base +
                    "clamp(linear(Math.cos(a),0.05,0.45,0,100),0,100);",
                    "opacidade do card"); } catch (eOp) {}
            }
        }
        try { pRot = controle.property('ADBE Effect Parade').property('Rotacao').property(1); } catch (eR) {}
        keyframesGiro(cfg, pRot, dur, n, 360, -1);
        conferirCards(comp, n, "anel");
        try { comp.openInViewer(); } catch (e2) {}
        return comp;
    }
    function criarLinear(cfg, itens, pasta, compExistente, exponencial) {
        var comp = compAlvo(cfg, pasta, compExistente);
        var W = comp.width, H = comp.height, dur = duracaoAlvo(cfg, comp, compExistente);
        var n = itens.length, vertical = cfg.orientacao === "vertical";
        var tam = tamanhoCard(cfg);
        var passoBase = (vertical ? tam.h : tam.w) * 1.14 * (1 + (cfg.espacamento || 0));
        var eixo = vertical ? H : W, lado = vertical ? tam.h : tam.w;
        var passo = Math.max(passoBase, (eixo + lado * 1.2) / n);
        var total = passo * n;
        var controle = comp.layers.addNull(dur);
        controle.name = "CONTROLE";
        var pDesl = slider(controle, "Deslocamento", 0);
        slider(controle, "Espacamento", Math.round(passo));
        controlesComuns(controle, cfg);
        var camera = comp.layers.addCamera("Camera Carrossel", [W / 2, H / 2]);
        prop(camera, "ADBE Position").setValue([W / 2, H / 2, -Math.max(W, H) * 1.9]);
        tentar(function () { camera.property("ADBE Camera Options Group")
            .property("ADBE Camera Zoom").setValue(Math.max(W, H) * 1.25); });
        try { prop(camera, "ADBE Anchor Point").setValue([W / 2, H / 2, 0]); } catch (e) {}
        if (!compExistente) {
            tentar(function () { luzesPremium(cfg, comp, W, H, dur, Math.max(W, H) * 0.4); });
            tentar(function () { chaoReflexo(cfg, comp, W, H, dur, H / 2 + tam.h * 0.62); });
        }
        tentar(function () { cameraPremium(cfg, camera, W, H, Math.max(W, H) * 1.9); });
        for (var i = 0; i < n; i++) {
            var rig = camadaRig(comp, itens[i], "Card " + pad(i + 1), true, cfg, dur);
            if (premium(cfg).ativo) { tentar(function () { material3D(rig, cfg); });
                tentar(function () { blurVelocidade(cfg, rig, "Deslocamento", 90); }); }
            var base = "var c=thisComp.layer('CONTROLE');" +
                "var d=c.effect('Deslocamento')(1)+c.effect('DeslocamentoInicial')(1)+effect('Offset')(1);" +
                "var total=" + total + ";var x=((" + (i * passo) + "+d+total/2)%total+total)%total-total/2;";
            var eixoExpr = vertical ? "thisComp.height" : "thisComp.width";
            if (vertical) {
                try { setExpression(prop(rig, "ADBE Position"), base +
                    "[thisComp.width/2,thisComp.height/2+x,-Math.abs(x)*0.22];", "posicao do card");
                setExpression(prop(rig, "ADBE Rotate X"), "clamp(linear(position[1]-thisComp.height/2,-thisComp.height/2,thisComp.height/2,-26,26),-26,26);", "rotacao X do card"); } catch (eLin) {}
            } else {
                try { setExpression(prop(rig, "ADBE Position"), base +
                    "[thisComp.width/2+x,thisComp.height/2,-Math.abs(x)*0.22];", "posicao do card");
                setExpression(prop(rig, "ADBE Rotate Y"), "clamp(linear(position[0]-thisComp.width/2,-thisComp.width/2,thisComp.width/2,26,-26),-26,26);", "rotacao Y do card"); } catch (eLin2) {}
            }
            if (exponencial) {
                setExpression(prop(rig, "ADBE Scale"), base +
                    "var eg=c.effect('EscalaGlobal')(1);" +
                    "var s=clamp(eg*Math.pow(1.85,x/" + passo + "),14,210);[s,s,s];", "escala do card");
                setExpression(prop(rig, "ADBE Opacity"), base +
                    "var of=c.effect('OpacidadeFundo')(1);" +
                    "clamp(linear(Math.abs(x),0," + eixo + "*0.62,100,of),of,100);", "opacidade do card");
            } else {
                setExpression(prop(rig, "ADBE Scale"), base +
                    "var eg=c.effect('EscalaGlobal')(1);var ef=c.effect('EscalaFundo')(1);" +
                    "var ex=c.effect('Expoente')(1);" +
                    "var f=clamp(1-Math.abs(x)/(" + eixoExpr + "*0.55),0,1);" +
                    "var s=eg*(ef+(100-ef)*Math.pow(f,ex))/100;[s,s,s];", "escala do card");
                setExpression(prop(rig, "ADBE Opacity"), base +
                    "var of=c.effect('OpacidadeFundo')(1);" +
                    "clamp(linear(Math.abs(x),0," + eixoExpr + "*0.6,100,of),of,100);", "opacidade do card");
            }
        }
        try { pDesl = controle.property("ADBE Effect Parade").property("Deslocamento").property(1); } catch (eR3) {}
        keyframesGiro(cfg, pDesl, dur, n, total, -1);
        conferirCards(comp, n, "linear");
        try { comp.openInViewer(); } catch (e2) {}
        return comp;
    }
    function criarCircular2D(cfg, itens, pasta, compExistente) {
        var comp = compAlvo(cfg, pasta, compExistente);
        var W = comp.width, H = comp.height, dur = duracaoAlvo(cfg, comp, compExistente);
        var n = itens.length;
        var tamCirc = tamanhoCard(cfg);
        var geoCirc = ORBE_DOMAIN.geometriaCircular(
            W, H, tamCirc.w, tamCirc.h, cfg.espacamento || 0);
        var raio = geoCirc.raio;
        var av = cfg.avancado || {};
        var inicio = av.inicioPct == null ? 0 : av.inicioPct;
        var fim = av.fimPct == null ? 100 : av.fimPct;
        var controle = comp.layers.addNull(dur);
        controle.name = "CONTROLE";
        prop(controle, "ADBE Position").setValue([W / 2, H / 2]);
        slider(controle, "Raio", Math.round(raio));
        var pRot = slider(controle, "Rotacao", 0);
        slider(controle, "Inicio", inicio);
        slider(controle, "Fim", fim);
        controlesComuns(controle, cfg, geoCirc.escalaPct);
        var denom = (fim - inicio >= 99) ? n : Math.max(1, n - 1);
        for (var i = 0; i < n; i++) {
            var rig = camadaRig(comp, itens[i], "Card " + pad(i + 1), false, cfg, dur);
            var base = "var c=thisComp.layer('CONTROLE');var r=c.effect('Raio')(1);" +
                "var ini=c.effect('Inicio')(1)/100*360;var fim=c.effect('Fim')(1)/100*360;" +
                "var ang=c.effect('Rotacao')(1)+c.effect('DeslocamentoInicial')(1)+effect('Offset')(1)" +
                "+ini+(fim-ini)*" + i + "/" + denom + ";var a=degreesToRadians(ang);";
            setExpression(prop(rig, "ADBE Position"), base +
                "[thisComp.width/2+Math.sin(a)*r,thisComp.height/2-Math.cos(a)*r];", "posicao do card");
            if (cfg.opcoes && cfg.opcoes.alinharCentro) {
                setExpression(prop(rig, "ADBE Rotate Z"), base + "ang;", "rotacao do card");
            }
            setExpression(prop(rig, "ADBE Scale"), (cfg.modoLeve ? "posterizeTime(0);" : "") +
                "var s=thisComp.layer('CONTROLE').effect('EscalaGlobal')(1);[s,s];", "escala do card");
        }
        try { pRot = controle.property('ADBE Effect Parade').property('Rotacao').property(1); } catch (eR2) {}
        keyframesGiro(cfg, pRot, dur, n, 360, 1);
        conferirCards(comp, n, "circular 2D");
        try { comp.openInViewer(); } catch (e) {}
        return comp;
    }
    function criarCaminho(cfg, itens, pasta, compExistente) {
        var comp = compAlvo(cfg, pasta, compExistente);
        var W = comp.width, H = comp.height, dur = duracaoAlvo(cfg, comp, compExistente);
        var n = itens.length, formaCaminho = cfg.caminhoForma || "s";
        var controle = comp.layers.addNull(dur);
        controle.name = "CONTROLE";
        prop(controle, "ADBE Position").setValue([W / 2, H / 2]);
        var pProg = slider(controle, "Progresso", 0);
        slider(controle, "Amplitude", Math.round(H * 0.16));
        controlesComuns(controle, cfg);
        var rx = W * 0.36 * (1 + (cfg.espacamento || 0));
        var ry = formaCaminho === "circulo" ? Math.min(rx, H * 0.36) : H * 0.32;
        var hw = W * 0.34, hh = H * 0.3;
        var per = 2 * (2 * hw + 2 * hh);
        var f1 = (2 * hw) / per, f2 = f1 + (2 * hh) / per, f3 = f2 + (2 * hw) / per;
        for (var i = 0; i < n; i++) {
            var rig = camadaRig(comp, itens[i], "Card " + pad(i + 1), false, cfg, dur);
            var base = "var c=thisComp.layer('CONTROLE');" +
                "var u=((" + (i / n) + "+c.effect('Progresso')(1)" +
                "+c.effect('DeslocamentoInicial')(1)/360+effect('Offset')(1)/360)%1+1)%1;";
            if (formaCaminho === "s") {
                setExpression(prop(rig, "ADBE Position"), base +
                    "var amp=c.effect('Amplitude')(1);" +
                    "[-" + Math.round(W * 0.18) + "+u*(thisComp.width+" + Math.round(W * 0.36) + ")," +
                    "thisComp.height/2+Math.sin(u*Math.PI*4)*amp];", "posicao do card");
                setExpression(prop(rig, "ADBE Rotate Z"), base +
                    "var amp=c.effect('Amplitude')(1);" +
                    "radiansToDegrees(Math.atan(Math.cos(u*Math.PI*4)*amp*Math.PI*4/thisComp.width));", "rotacao do card");
                setExpression(prop(rig, "ADBE Opacity"), base +
                    "clamp(linear(Math.min(u,1-u),0,0.08,0,100),0,100);", "opacidade do card");
            } else if (formaCaminho === "quadrado") {
                setExpression(prop(rig, "ADBE Position"), base +
                    "var hw=" + hw + ";var hh=" + hh + ";var cx=thisComp.width/2;var cy=thisComp.height/2;" +
                    "var x,y;" +
                    "if(u<" + f1 + "){x=cx-hw+u/" + f1 + "*2*hw;y=cy-hh;}" +
                    "else if(u<" + f2 + "){x=cx+hw;y=cy-hh+(u-" + f1 + ")/" + (f2 - f1) + "*2*hh;}" +
                    "else if(u<" + f3 + "){x=cx+hw-(u-" + f2 + ")/" + (f3 - f2) + "*2*hw;y=cy+hh;}" +
                    "else{x=cx-hw;y=cy+hh-(u-" + f3 + ")/" + (1 - f3) + "*2*hh;}[x,y];", "posicao do card");
                setExpression(prop(rig, "ADBE Rotate Z"), base +
                    "u<" + f1 + "?0:(u<" + f2 + "?90:(u<" + f3 + "?180:270));", "rotacao do card");
            } else {
                setExpression(prop(rig, "ADBE Position"), base +
                    "var a=u*Math.PI*2;" +
                    "[thisComp.width/2+Math.sin(a)*" + rx + ",thisComp.height/2-Math.cos(a)*" + ry + "];", "posicao do card");
                setExpression(prop(rig, "ADBE Rotate Z"), base +
                    "var a=u*Math.PI*2;" +
                    "radiansToDegrees(Math.atan2(Math.sin(a)*" + ry + ",Math.cos(a)*" + rx + "));", "rotacao do card");
            }
            setExpression(prop(rig, "ADBE Scale"), (cfg.modoLeve ? "posterizeTime(0);" : "") +
                "var s=thisComp.layer('CONTROLE').effect('EscalaGlobal')(1);[s,s];", "escala do card");
        }
        try { pProg = controle.property("ADBE Effect Parade").property("Progresso").property(1); } catch (eR4) {}
        keyframesGiro(cfg, pProg, dur, n, 1, 1);
        conferirCards(comp, n, "caminho");
        try { comp.openInViewer(); } catch (e) {}
        return comp;
    }

    // Modo Grade (inspirado no comportamento do Slides & Grids): fotos em
    // grade com entrada escalonada e flutuacao suave, controles no CONTROLE.
    function criarGrade(cfg, itens, pasta, compExistente) {
        var comp = compAlvo(cfg, pasta, compExistente);
        var W = comp.width, H = comp.height, dur = duracaoAlvo(cfg, comp, compExistente);
        var n = itens.length;
        var cols = Math.ceil(Math.sqrt(n * W / H));
        var rows = Math.ceil(n / cols);
        var margem = Math.min(W, H) * 0.07, gap = Math.min(W, H) * 0.025;
        var cellW = (W - margem * 2 - gap * (cols - 1)) / cols;
        var cellH = (H - margem * 2 - gap * (rows - 1)) / rows;
        var controle = comp.layers.addNull(dur);
        controle.name = "CONTROLE";
        slider(controle, "EscalaGlobal", 100);
        slider(controle, "Flutuacao", 8);
        slider(controle, "AtrasoEntrada", 12);
        for (var i = 0; i < n; i++) {
            var rig = camadaRig(comp, itens[i], "Card " + pad(i + 1), false, cfg, dur);
            var col = i % cols, row = Math.floor(i / cols);
            var cx = margem + col * (cellW + gap) + cellW / 2;
            var cy = margem + row * (cellH + gap) + cellH / 2;
            var tam = tamanhoCard(cfg);
            var escBase = Math.min(cellW / tam.w, cellH / tam.h) * 100;
            setExpression(prop(rig, "ADBE Position"), "var c=thisComp.layer('CONTROLE');var f=c.effect('Flutuacao')(1);" +
                "[" + cx + "," + cy + "+Math.sin(time*1.4+" + (i * 0.7).toFixed(2) + ")*f];", "posicao do card");
            setExpression(prop(rig, "ADBE Scale"), "var c=thisComp.layer('CONTROLE');" +
                "var atraso=" + i + "*c.effect('AtrasoEntrada')(1)/100;" +
                "var e=clamp((time-atraso)/0.7,0,1);" +
                "var sp=1-Math.pow(1-e,3)+Math.sin(e*Math.PI)*0.06*(1-e);" +
                "var s=" + escBase.toFixed(2) + "*c.effect('EscalaGlobal')(1)/100*sp;[s,s];", "escala do card");
            setExpression(prop(rig, "ADBE Opacity"), "var atraso=" + i + "*thisComp.layer('CONTROLE').effect('AtrasoEntrada')(1)/100;" +
                "clamp((time-atraso)/0.45,0,1)*100;", "opacidade do card");
            if (premium(cfg).ativo) tentar(function () { material3D(rig, cfg); });
        }
        conferirCards(comp, n, "grade");
        try { comp.openInViewer(); } catch (e) {}
        return comp;
    }
    // Camadas selecionadas: precompa cada uma num card do tamanho certo
    // (encaixe cover) e monta o carrossel numa comp nova. Evita rigar camada
    // crua gigante (foto HEIC 4K) na comp ativa, que quebrava no AE novo.
    // Selecionada nao e so a fonte crua: trim/transform/mascara/efeitos/
    // time-remap da camada dele entram no card quando viavel; o que nao
    // der e NOMEADO no aviso, nunca perdido calado. cfg entra no encaixar
    // (audio do video e cortar/loop/congelar valem igual ao painel).
    function preservarSelecionada(origem, nova, cfg, compAtiva, avisos) {
        var preservados = [], naoPreservados = [];
        function tentarPreservar(rotulo, fn) {
            try { if (fn() !== false) preservados.push(rotulo); }
            catch (eP) { naoPreservados.push(rotulo); }
        }
        // Trim: frame da fonte no inPoint vira o tempo zero do card.
        tentarPreservar("trim (in/out)", function () {
            var durTrim = (origem.outPoint || 0) - (origem.inPoint || 0);
            nova.startTime = (origem.startTime || 0) - (origem.inPoint || 0);
            nova.inPoint = 0;
            nova.outPoint = durTrim > 0 ? Math.min(cfg.duracao, durTrim)
                                        : cfg.duracao;
        });
        // Transform relativo: escala/rotacao/opacidade da camada dele
        // multiplicam o encaixe cover; posicao desloca do centro na
        // mesma proporcao comp dele -> card.
        tentarPreservar("transform", function () {
            var tam = tamanhoCard(cfg);
            var escAtual = prop(nova, "ADBE Scale").value;
            var escOrigem = prop(origem, "ADBE Scale").value;
            prop(nova, "ADBE Scale").setValue([
                escAtual[0] * (escOrigem[0] == null ? 100 : escOrigem[0]) / 100,
                escAtual[1] * (escOrigem[1] == null ? 100 : escOrigem[1]) / 100]);
            var posOrigem = prop(origem, "ADBE Position").value;
            var fx = compAtiva && compAtiva.width ? tam.w / compAtiva.width : 1;
            var fy = compAtiva && compAtiva.height ? tam.h / compAtiva.height : 1;
            prop(nova, "ADBE Position").setValue([
                tam.w / 2 + (posOrigem[0] - (compAtiva ? compAtiva.width / 2 : posOrigem[0])) * fx,
                tam.h / 2 + (posOrigem[1] - (compAtiva ? compAtiva.height / 2 : posOrigem[1])) * fy]);
            try { prop(nova, "ADBE Rotate Z").setValue(
                prop(origem, "ADBE Rotate Z").value || 0); } catch (eRz) {}
            try { prop(nova, "ADBE Opacity").setValue(
                prop(origem, "ADBE Opacity").value); } catch (eOp) {}
            try { nova.blendingMode = origem.blendingMode; } catch (eBl) {}
            // Expressoes de transform copiadas quando existem.
            var nomesExpr = ["ADBE Position", "ADBE Scale", "ADBE Rotate Z",
                             "ADBE Opacity"];
            for (var ei = 0; ei < nomesExpr.length; ei++) {
                try {
                    var po = prop(origem, nomesExpr[ei]);
                    if (po.expressionEnabled && po.expression) {
                        setExpression(prop(nova, nomesExpr[ei]), po.expression,
                                      "expressao copiada de " + origem.name);
                    }
                } catch (eExpr) { naoPreservados.push("expressao " + nomesExpr[ei]); }
            }
        });
        // Mascara(s): caminho/feather/opacidade/modo por indice.
        tentarPreservar("mascara", function () {
            var parade = origem.property("ADBE Mask Parade");
            var total = parade ? (parade.numProperties || 0) : 0;
            if (!total) return false;
            for (var mi = 1; mi <= total; mi++) {
                var mascara = parade.property(mi);
                var novaMascara = nova.property("ADBE Mask Parade")
                                      .addProperty("ADBE Mask Atom");
                try { novaMascara.name = mascara.name; } catch (eNm) {}
                var campos = ["ADBE Mask Shape", "ADBE Mask Feather",
                              "ADBE Mask Opacity", "ADBE Mask Expansion"];
                for (var ci = 0; ci < campos.length; ci++) {
                    try { novaMascara.property(campos[ci])
                        .setValue(mascara.property(campos[ci]).value); }
                    catch (eCampo) {}
                }
                try { novaMascara.maskMode = mascara.maskMode; } catch (eMm) {}
                try { novaMascara.inverted = mascara.inverted; } catch (eInv) {}
            }
        });
        // Efeitos: matchName + valores estaticos (keyframe/expressao de
        // efeito nao copiam: nomeado).
        tentarPreservar("efeitos", function () {
            var paradeFx = origem.property("ADBE Effect Parade");
            var totalFx = paradeFx ? (paradeFx.numProperties || 0) : 0;
            var copiados = 0;
            for (var fi = 1; fi <= totalFx; fi++) {
                var efeitoOrigem = paradeFx.property(fi);
                if (!efeitoOrigem || !efeitoOrigem.matchName) continue;
                var efeitoNovo = nova.property("ADBE Effect Parade")
                                     .addProperty(efeitoOrigem.matchName);
                try { efeitoNovo.name = efeitoOrigem.name; } catch (eFn) {}
                for (var pi = 1; pi <= (efeitoOrigem.numProperties || 0); pi++) {
                    try {
                        var propOrigem = efeitoOrigem.property(pi);
                        if (propOrigem && propOrigem.value !== undefined &&
                            !propOrigem.numKeys) {
                            efeitoNovo.property(pi).setValue(propOrigem.value);
                        } else if (propOrigem && propOrigem.numKeys) {
                            naoPreservados.push("keyframes do efeito " +
                                                efeitoOrigem.name);
                        }
                    } catch (ePropFx) {}
                }
                copiados++;
            }
            if (!copiados) return false;
        });
        // Time-remap: expressao copiada; keyframes copiados tempo/valor.
        tentarPreservar("time-remap", function () {
            if (!origem.timeRemapEnabled) return false;
            nova.timeRemapEnabled = true;
            var remapOrigem = origem.property("ADBE Time Remapping");
            var remapNovo = nova.property("ADBE Time Remapping");
            if (remapOrigem.expressionEnabled && remapOrigem.expression) {
                setExpression(remapNovo, remapOrigem.expression,
                              "time-remap de " + origem.name);
            }
            for (var ki = 1; ki <= (remapOrigem.numKeys || 0); ki++) {
                remapNovo.setValueAtTime(
                    Math.max(0, remapOrigem.keyTime(ki) - (origem.inPoint || 0)),
                    remapOrigem.keyValue(ki));
            }
        });
        try { if (origem.parent) naoPreservados.push("parent (camada pai)"); }
        catch (ePar) {}
        try { if (origem.trackMatteType) naoPreservados.push("track matte"); }
        catch (eTm) {}
        try { if (origem.adjustmentLayer) naoPreservados.push("camada de ajuste"); }
        catch (eAdj) {}
        if (preservados.length || naoPreservados.length) {
            avisos.push("Camada '" + origem.name + "': preservei " +
                (preservados.join(", ") || "a fonte") +
                (naoPreservados.length
                    ? "; nao preservei: " + naoPreservados.join(", ") : "") + ".");
        }
    }
    function precompSelecionadas(cfg, sel, pasta, avisos, compAtiva) {
        var tam = tamanhoCard(cfg), itens = [];
        for (var i = 0; i < sel.length; i++) {
            var camada = sel[i];
            var comp = app.project.items.addComp(
                "Card " + pad(i + 1) + " - " + slug(camada.name),
                tam.w, tam.h, 1, cfg.duracao, 30);
            if (pasta) comp.parentFolder = pasta;
            if (camada.source) {
                var nova = comp.layers.add(camada.source);
                nova.name = camada.name;
                encaixar(nova, camada.source, tam.w, tam.h, tam.w / 2, tam.h / 2, cfg.duracao, cfg);
                preservarSelecionada(camada, nova, cfg, compAtiva, avisos);
            } else {
                // O preflight em criar() ja recusa; aqui e defesa em
                // profundidade, nunca card de cor fingindo ser foto.
                throw erro("CAMADA_SEM_FONTE",
                    "Camada '" + camada.name + "' sem foto/video (texto, forma, " +
                    "camera, luz ou nulo). Desmarque e selecione so camadas " +
                    "com foto, video ou comp. Nada foi mantido.");
            }
            if (premium(cfg).ativo && cfg.opcoes && cfg.opcoes.moldura !== false) {
                var borda = forma(comp, "Moldura", "retangulo", tam.w - 4, tam.h - 4, 22,
                                  [1, 1, 1], 0, tam.w / 2, tam.h / 2);
                tentar(function () {
                    var conteudo = borda.grupo.property("ADBE Vectors Group");
                    var stroke = conteudo.addProperty("ADBE Vector Graphic - Stroke");
                    stroke.property("ADBE Vector Stroke Color").setValue(cfg._cores.destaque);
                    stroke.property("ADBE Vector Stroke Opacity").setValue(65);
                    stroke.property("ADBE Vector Stroke Width").setValue(3);
                });
            }
            itens.push({ comp: comp });
        }
        return itens;
    }
    function criarSlides(cfg, pasta, avisos) {
        var W = cfg.largura, H = cfg.altura;
        var durSlide = cfg.duracao >= 6 ? 4 : cfg.duracao;
        var comps = [], n = cfg.slides.length;
        for (var i = 0; i < n; i++) {
            var comp = criarCard(cfg, cfg.slides[i], i, n, W, H, durSlide, pasta, avisos, { animar: true });
            comp.name = nomeUnico("Slide " + pad(i + 1) + " - " + slug(cfg.slides[i].headline || ""));
            if (cfg.handle) {
                textoPonto(comp, "Handle", cfg.handle, W * 0.085, H * 0.055, cfg,
                    Math.max(26, W * 0.034), cfg._cores.texto, ParagraphJustification.LEFT_JUSTIFY);
            }
            if (cfg.opcoes.arrasta && i < n - 1) {
                var arr = textoPonto(comp, "Arrasta", "arrasta →", W * 0.915, H * 0.055, cfg,
                    Math.max(26, W * 0.034), cfg._cores.destaque, ParagraphJustification.RIGHT_JUSTIFY);
                prop(arr, "ADBE Opacity").setValueAtTime(0, 0);
                prop(arr, "ADBE Opacity").setValueAtTime(durSlide * 0.72, 0);
                prop(arr, "ADBE Opacity").setValueAtTime(durSlide * 0.82, 100);
            }
            if (cfg.opcoes.progresso) {
                var margem = W * 0.085, largura = W - margem * 2;
                var barra = forma(comp, "Progresso", "retangulo", largura, 8, 99,
                                  cfg._cores.destaque, 100, margem + largura / 2, H - 26);
                var rect = barra.shape.property("ADBE Vector Rect Size");
                var posGrupo = barra.grupo.property("ADBE Vector Transform Group")
                                          .property("ADBE Vector Position");
                var yRel = (H - 26) - H / 2;
                rect.setValueAtTime(0, [4, 8]);
                rect.setValueAtTime(durSlide, [largura, 8]);
                posGrupo.setValueAtTime(0, [margem + 2 - W / 2, yRel]);
                posGrupo.setValueAtTime(durSlide, [margem + largura / 2 - W / 2, yRel]);
            }
            comps.push(comp);
        }
        var master = app.project.items.addComp(nomeUnico("CARROSSEL - " + slug(cfg.titulo)),
                                               W, H, 1, durSlide * n, 30);
        master.parentFolder = pasta;
        for (var j = 0; j < n; j++) {
            var layer = master.layers.add(comps[j]);
            layer.name = "Slide " + pad(j + 1);
            layer.startTime = j * durSlide;
        }
        try { master.openInViewer(); } catch (e) {}
        return { master: master, slides: comps };
    }
    var passoAtual = "inicio";
    // Marcador de identidade na pasta criada: reaplicar o mesmo conteudo
    // nao duplica; Remover acha exatamente o que esta operacao criou.
    function marcador(operacaoId, renderComps, cards) {
        return "ORBE_ID=" + operacaoId + ";ORBE_COMPS=" +
            (renderComps || []).join("|") +
            (cards ? ";ORBE_CARDS=" + cards : "");
    }
    function acharPorOperacao(operacaoId) {
        if (!operacaoId) return null;
        for (var i = 1; i <= app.project.numItems; i++) {
            var item = app.project.item(i);
            var comentario = "";
            try { comentario = item.comment || ""; } catch (e) {}
            if (comentario.indexOf("ORBE_ID=" + operacaoId) === 0) return item;
        }
        return null;
    }
    function compsDoMarcador(pasta) {
        var comentario = "";
        try { comentario = pasta.comment || ""; } catch (e) {}
        var m = comentario.match(/ORBE_COMPS=([^;]*)/);
        if (!m || !m[1]) return [];
        return m[1].split("|");
    }
    function descendentes(pasta, saida) {
        saida = saida || [];
        if (!pasta || !pasta.numItems) return saida;
        for (var i = 1; i <= pasta.numItems; i++) {
            var item = pasta.item(i);
            saida.push(item);
            descendentes(item, saida);
        }
        return saida;
    }
    function contarCards(comp) {
        var total = 0, li;
        if (!comp || !comp.numLayers) return 0;
        for (li = 1; li <= comp.numLayers; li++) {
            if (/^Card \d/.test(comp.layer(li).name)) total++;
        }
        return total;
    }
    // Contrato de saida: cards criados == cards pedidos, nomeado.
    // Comp com camada qualquer (CONTROLE/camera) nao e sucesso.
    function conferirCards(comp, esperado, contexto) {
        var criados = contarCards(comp);
        if (criados !== esperado) {
            throw erro("VERIFICACAO_FALHOU",
                "Conferencia falhou em " + contexto + ": pedi " + esperado +
                " card(s) e confirmei " + criados + " na comp '" +
                (comp && comp.name) + "'. Nada foi dado como pronto.");
        }
        return criados;
    }

    // Conferencia item a item (0.64): contagem de cards, texto igual ao
    // pedido, fonte aplicada lida de volta, texto legivel (tamanho e
    // opacidade) e sem espelho (escala negativa no rig/card). Falha
    // nomeada barra o Pronto e o rollback desfaz; camada vazia ou
    // contagem certa sozinha nunca e sucesso.
    function lerTextoCamada(comp, nome) {
        for (var li = 1; li <= comp.numLayers; li++) {
            var camada = comp.layer(li);
            if (camada.name !== nome) continue;
            var doc = null;
            try {
                doc = camada.property("ADBE Text Properties")
                            .property("ADBE Text Document").value;
            } catch (eDoc) {}
            var opacidade = 100;
            try { opacidade = prop(camada, "ADBE Opacity").value; } catch (eOp) {}
            return { texto: doc ? String(doc.text || "") : "",
                     fonte: doc ? String(doc.font || "") : "",
                     tamanho: doc ? Number(doc.fontSize || 0) : 0,
                     opacidade: Number(opacidade) };
        }
        return null;
    }
    function escalaCamada(camada) {
        try {
            var v = prop(camada, "ADBE Scale").value;
            return { x: Number(v[0]), y: Number(v[1]) };
        } catch (eEsc) { return { x: 0, y: 0 }; }
    }
    function conferirItemAItem(pasta, cfg, renderComps, cardsPedidos, selecionadas) {
        var falhas = [], textos = 0, fontes = [], i, li;
        var modo = ORBE_DOMAIN.mapaModos[cfg.modoOriginal || cfg.modo] || cfg.modo;
        var compPrincipal = renderComps.length
            ? acharNaPastaRecursivo(pasta, renderComps[0]) : null;
        if (modo === "slides") {
            if (renderComps.length !== cardsPedidos)
                falhas.push("slides " + renderComps.length + " de " + cardsPedidos);
        } else if (compPrincipal) {
            var criados = contarCards(compPrincipal);
            if (criados !== cardsPedidos)
                falhas.push("cards " + criados + " de " + cardsPedidos);
            for (li = 1; li <= compPrincipal.numLayers; li++) {
                var camadaRig = compPrincipal.layer(li);
                if (!/^(Rig )?Card \d/.test(camadaRig.name)) continue;
                var esc = escalaCamada(camadaRig);
                if (esc.x < 0 || esc.y < 0)
                    falhas.push(camadaRig.name + " espelhado (escala negativa)");
                // Rig em null nao tem source: conteudo e o card filho.
                var temConteudo = !!camadaRig.source &&
                    !(camadaRig.source instanceof CompItem &&
                      !camadaRig.source.numLayers);
                if (!temConteudo && camadaRig.name.indexOf("Rig ") === 0) {
                    for (var fi2 = 1; fi2 <= compPrincipal.numLayers; fi2++) {
                        var filho = compPrincipal.layer(fi2);
                        if (filho.parent === camadaRig && filho.source &&
                            !(filho.source instanceof CompItem &&
                              !filho.source.numLayers)) temConteudo = true;
                    }
                }
                if (!temConteudo)
                    falhas.push(camadaRig.name + " sem conteudo");
            }
        } else {
            falhas.push("comp principal nao encontrada p/ conferir");
        }
        // Texto/fonte/legibilidade por card (painel; selecionadas nao
        // tem headline pedida, so contagem/fonte/conteudo acima).
        if (!selecionadas && cfg.slides &&
            !(cfg.opcoes && cfg.opcoes.textos === false && modo !== "texto3d")) {
            for (i = 0; i < cfg.slides.length; i++) {
                var slide = cfg.slides[i];
                if (!slide.headline) continue;
                var compCard = null;
                if (modo === "slides") {
                    compCard = acharNaPastaRecursivo(pasta, renderComps[i]);
                } else {
                    var todos = descendentes(pasta, []);
                    for (var ti = 0; ti < todos.length; ti++) {
                        if (todos[ti] instanceof CompItem &&
                            todos[ti].name.indexOf("Card " + pad(i + 1) + " - ") === 0) {
                            compCard = todos[ti]; break;
                        }
                    }
                }
                if (!compCard) {
                    falhas.push("card " + (i + 1) + " nao encontrado p/ conferir texto");
                    continue;
                }
                var lido = lerTextoCamada(compCard, "Headline");
                textos++;
                if (!lido) {
                    falhas.push("card " + (i + 1) + " sem camada Headline");
                    continue;
                }
                if (lido.texto !== String(slide.headline))
                    falhas.push("card " + (i + 1) + " texto diferente do pedido");
                if (!lido.fonte)
                    falhas.push("card " + (i + 1) + " sem fonte aplicada");
                else {
                    var jaFonte = false;
                    for (var fi = 0; fi < fontes.length; fi++)
                        if (fontes[fi] === lido.fonte) jaFonte = true;
                    if (!jaFonte) fontes.push(lido.fonte);
                }
                if (!(lido.tamanho >= 14))
                    falhas.push("card " + (i + 1) + " texto pequeno demais p/ ler");
                if (!(lido.opacidade > 0))
                    falhas.push("card " + (i + 1) + " texto invisivel");
            }
        }
        if (falhas.length) {
            throw erro("VERIFICACAO_FALHOU",
                "Conferencia item a item falhou: " + falhas.join("; ") +
                ". Nada foi dado como pronto.");
        }
        return { cards: cardsPedidos, textosConferidos: textos,
                 fontesAplicadas: fontes, semEspelho: true,
                 biblioteca: biblioteca(cfg) };
    }
    function acharNaPastaRecursivo(pasta, nome) {
        var todos = descendentes(pasta, []), i;
        for (i = 0; i < todos.length; i++) {
            if (todos[i].name === nome) return todos[i];
        }
        return null;
    }
    // Reaplicar "conferido" confere o conteudo, nao so expressao/camada
    // qualquer: comp de render dentro da pasta, contagem de cards,
    // fonte de cada card e midia pedida presente com arquivo no disco.
    function conferirExistente(pasta, cfg, compsMarcador) {
        var modo = ORBE_DOMAIN.mapaModos[cfg.modo] || cfg.modo;
        var esperado = 0;
        var mCards = String(pasta.comment || "").match(/ORBE_CARDS=(\d+)/);
        if (mCards) esperado = parseInt(mCards[1], 10);
        else if (cfg.slides && cfg.slides.length) esperado = cfg.slides.length;
        var falhas = [], ci, comp;
        if (!compsMarcador.length) falhas.push("marcador sem comp de render");
        for (ci = 0; ci < compsMarcador.length; ci++) {
            comp = acharNaPastaRecursivo(pasta, compsMarcador[ci]);
            if (!comp || !(comp instanceof CompItem)) {
                falhas.push("comp '" + compsMarcador[ci] + "' nao esta na pasta do carrossel");
                continue;
            }
            if (!comp.numLayers) falhas.push("comp '" + comp.name + "' vazia");
            conferirExpressoesDaComp(comp);
            if (modo !== "slides" && ci === 0 && esperado > 0) {
                var criados = contarCards(comp);
                if (criados !== esperado) {
                    falhas.push("cards " + criados + " de " + esperado +
                                " na comp '" + comp.name + "'");
                }
                for (var li = 1; li <= comp.numLayers; li++) {
                    var camada = comp.layer(li);
                    if (/^Card \d/.test(camada.name) &&
                        (!camada.source ||
                         (camada.source instanceof CompItem &&
                          !camada.source.numLayers))) {
                        falhas.push("card '" + camada.name + "' sem conteudo");
                    }
                }
            }
        }
        if (modo === "slides" && esperado > 0 &&
            compsMarcador.length !== esperado) {
            falhas.push("slides " + compsMarcador.length + " de " + esperado);
        }
        // Midia pedida no painel tem de existir na comp Midia NN com
        // arquivo presente; card numerado no lugar nao confere.
        if (cfg.fonteItens !== "selecionadas" && modo !== "texto3d" &&
            cfg.slides) {
            for (var si = 0; si < cfg.slides.length; si++) {
                if (!cfg.slides[si].imagem) continue;
                var midia = acharNaPastaRecursivo(pasta, "Midia " + pad(si + 1));
                if (!midia || !(midia instanceof CompItem) || !midia.numLayers) {
                    falhas.push("Midia " + pad(si + 1) + " ausente/vazia");
                    continue;
                }
                var achouFonte = false;
                for (var mi = 1; mi <= midia.numLayers; mi++) {
                    var camadaMidia = midia.layer(mi);
                    if (camadaMidia.name === "MIDIA" && camadaMidia.source) {
                        achouFonte = true;
                        try {
                            if (camadaMidia.source.file &&
                                camadaMidia.source.file.exists === false) {
                                falhas.push("arquivo da Midia " + pad(si + 1) +
                                            " sumiu do disco");
                            }
                        } catch (eArquivo) {}
                    }
                }
                if (!achouFonte) {
                    falhas.push("Midia " + pad(si + 1) + " sem camada MIDIA com fonte");
                }
            }
        }
        if (falhas.length) {
            throw erro("VERIFICACAO_FALHOU",
                "Esse carrossel ja existia, mas nao conferiu: " +
                falhas.join("; ") + ". Remova o carrossel criado e crie " +
                "de novo; nao dei como pronto.");
        }
        var conferenciaExistente = null;
        if (esperado > 0 && compsMarcador.length) {
            conferenciaExistente = conferirItemAItem(
                pasta, cfg, compsMarcador, esperado,
                cfg.fonteItens === "selecionadas");
        }
        return { conferidas: compsMarcador.length, cards: esperado,
                 conferencia: conferenciaExistente };
    }
    function remover(json) {
        var dados = parse(json);
        // operacaoId manda: com id, nunca cair no nome da pasta (homonima
        // de outro carrossel nao pode ser apagada no lugar).
        var pasta = dados.operacaoId ? acharPorOperacao(dados.operacaoId)
                                     : (dados.pasta ? acharItem(dados.pasta) : null);
        if (!pasta) {
            throw erro("NAO_ENCONTRADO",
                "Nao encontrei o carrossel criado neste projeto. Ele pode ja ter sido removido.");
        }
        var itens = descendentes(pasta, []);
        var conjunto = [], i, j, k;
        for (i = 0; i < itens.length; i++) conjunto.push(itens[i]);
        conjunto.push(pasta);
        function estaNoConjunto(item) {
            for (var ci = 0; ci < conjunto.length; ci++) {
                if (conjunto[ci] === item) return true;
            }
            return false;
        }
        // Reaproveitamento do usuario fora do carrossel nao some junto:
        // camada dele (nome diferente do "ORBE - ..." que o plugin pos
        // na comp dele) apontando p/ comp do carrossel BLOQUEIA a
        // remocao nomeando onde esta; footage importada reusada fica
        // no projeto (sai da pasta) e o resto e removido.
        var reusosComp = [], footageReusada = [];
        for (i = 1; i <= app.project.numItems; i++) {
            var compExt = app.project.item(i);
            if (!(compExt instanceof CompItem) || estaNoConjunto(compExt)) continue;
            for (j = 1; j <= compExt.numLayers; j++) {
                var camadaExt = compExt.layer(j);
                if (!camadaExt.source || !estaNoConjunto(camadaExt.source)) continue;
                if (String(camadaExt.name).indexOf("ORBE - ") === 0) continue;
                if (camadaExt.source instanceof CompItem) {
                    reusosComp.push("'" + camadaExt.name + "' na comp '" +
                                    compExt.name + "'");
                } else {
                    var jaListada = false;
                    for (k = 0; k < footageReusada.length; k++) {
                        if (footageReusada[k] === camadaExt.source) jaListada = true;
                    }
                    if (!jaListada) footageReusada.push(camadaExt.source);
                }
            }
        }
        if (reusosComp.length) {
            throw erro("REMOVER_REUSO_USUARIO",
                "Nao removi nada: voce reaproveitou comp(s) deste carrossel " +
                "fora dele em " + reusosComp.join(", ") + ". Apague ou " +
                "precomponha essas camadas primeiro e remova de novo; " +
                "seu reaproveitamento nao foi tocado.");
        }
        app.beginUndoGroup("PixelOrbit: Remover carrossel");
        try {
            // So a camada que o plugin pos na comp dele sai junto.
            for (i = 1; i <= app.project.numItems; i++) {
                var comp = app.project.item(i);
                if (!(comp instanceof CompItem) || estaNoConjunto(comp)) continue;
                for (j = comp.numLayers; j >= 1; j--) {
                    var camada = comp.layer(j);
                    if (camada.source && estaNoConjunto(camada.source) &&
                        String(camada.name).indexOf("ORBE - ") === 0) {
                        try { camada.remove(); } catch (eCam) {}
                    }
                }
            }
            // Footage reusada sai da pasta e fica no projeto.
            for (i = 0; i < footageReusada.length; i++) {
                try { footageReusada[i].parentFolder = app.project.rootFolder; }
                catch (eMove) {
                    try { footageReusada[i].parentFolder = null; } catch (eMove2) {}
                }
            }
            var removidos = 0;
            for (i = itens.length - 1; i >= 0; i--) {
                var manter = false;
                for (k = 0; k < footageReusada.length; k++) {
                    if (footageReusada[k] === itens[i]) manter = true;
                }
                if (manter) continue;
                try { if (itens[i].remove) { itens[i].remove(); removidos++; } }
                catch (eItem) {}
            }
            try { if (pasta.remove) { pasta.remove(); removidos++; } }
            catch (ePasta) {}
            app.endUndoGroup();
            var msgRemover = "Carrossel removido (" + removidos +
                " itens). Um Ctrl+Z desfaz a remocao.";
            if (footageReusada.length) {
                msgRemover += " Mantive " + footageReusada.length +
                    " midia(s) importada(s) que voce reusou fora do carrossel.";
            }
            // Leitura de volta por identidade (vale tambem removendo
            // pelo nome, sem operacaoId): item que nao saiu do projeto
            // nao vira "removido" fingido.
            var restou = [];
            for (i = 1; i <= app.project.numItems; i++) {
                var itemRestou = app.project.item(i);
                if (!estaNoConjunto(itemRestou)) continue;
                var ehMantida = false;
                for (j = 0; j < footageReusada.length; j++) {
                    if (footageReusada[j] === itemRestou) ehMantida = true;
                }
                if (!ehMantida) restou.push(itemRestou.name);
            }
            if (restou.length) {
                throw erro("VERIFICACAO_FALHOU",
                    "Tentei remover, mas ainda achei no projeto: " +
                    restou.join(", ") + ". Confira e tente de novo; " +
                    "nao dei a remocao como pronta.");
            }
            return stringify({ ok: true, removidos: removidos,
                mantidas: footageReusada.length, message: msgRemover });
        } catch (e) {
            try { app.endUndoGroup(); } catch (e2) {}
            if (e && e.code) throw e;
            throw erro("REMOVER_FALHOU", "Falhou ao remover: " + String(e && e.message || e));
        }
    }
    function criar(json) {
        reiniciarExpressoes();
        fontesAplicadas = [];
        var cfg = parse(json), avisos = [];
        var operacaoId = cfg.operacaoId || ORBE_DOMAIN.operacaoId(cfg);
        var jaExiste = acharPorOperacao(operacaoId);
        if (jaExiste) {
            var compsExistentes = compsDoMarcador(jaExiste);
            var conferencia = conferirExistente(jaExiste, cfg, compsExistentes);
            return stringify({ ok: true, jaExistia: true,
                operacaoId: operacaoId, pasta: jaExiste.name,
                renderComps: compsExistentes,
                conferidas: conferencia.conferidas,
                cardsCriados: conferencia.cards,
                conferencia: conferencia.conferencia,
                temMidiasAtualizaveis:
                    cfg.fonteItens !== "selecionadas" &&
                    (ORBE_DOMAIN.mapaModos[cfg.modo] || cfg.modo) !== "texto3d",
                message: "Pronto: esse carrossel ja estava criado e foi conferido " +
                         "no projeto (cards e midias), sem duplicar. Mude algo e crie de novo, ou use Remover." });
        }
        var MAPA_MODOS = ORBE_DOMAIN.mapaModos;
        if (MAPA_MODOS[cfg.modo]) {
            if (cfg.modo === "cccylinder") { cfg.opcoes = cfg.opcoes || {}; cfg.opcoes.curvatura = 100; }
            cfg.modoOriginal = cfg.modo; cfg.modo = MAPA_MODOS[cfg.modo];
        }
        if (cfg.modo === "texto3d") {
            cfg.opcoes = cfg.opcoes || {}; cfg.opcoes.textos = true;
        }
        passoAtual = "preparar dados";
        // Preflight: dado invalido vira codigo claro, nunca excecao crua
        // do AE no meio da criacao (dimensao/duracao/cores/modo/cards).
        var MODOS_OK = { cilindro: 1, hexagono: 1, linear: 1, exponencial: 1,
            texto3d: 1, circular2d: 1, caminho: 1, grade: 1, slides: 1 };
        if (!MODOS_OK[cfg.modo]) {
            throw erro("DADOS_INVALIDOS",
                "Modo desconhecido (" + String(cfg.modo || "") + "). " +
                "Escolha um modo na galeria e crie de novo. Nada foi criado.");
        }
        if (!(cfg.largura >= 64 && cfg.largura <= 7680) ||
            !(cfg.altura >= 64 && cfg.altura <= 7680) ||
            !(cfg.duracao >= 1 && cfg.duracao <= 120)) {
            throw erro("DADOS_INVALIDOS",
                "Formato ou duracao fora do aceito. Confira formato e " +
                "duracao no painel. Nada foi criado.");
        }
        if (!cfg.cores || !cfg.cores.fundo || !cfg.cores.texto ||
            !cfg.cores.destaque) {
            throw erro("DADOS_INVALIDOS",
                "Cores nao chegaram do painel. Feche e abra o painel. " +
                "Nada foi criado.");
        }
        if (cfg.slides && cfg.slides.length > 12) {
            throw erro("DADOS_INVALIDOS",
                "Maximo de 12 cards nesta versao (vieram " +
                cfg.slides.length + "). Nada foi criado.");
        }
        // Estrutura/numeros corrompidos (sessao/preset) recusam ou
        // voltam a faixa do painel ANTES de criar: slide nulo, cor nao
        // hex, espacamento que inverte o anel e slider NaN nao nascem
        // como carrossel quebrado dado como pronto.
        if (!cfg.opcoes || typeof cfg.opcoes !== "object") cfg.opcoes = {};
        if (!cfg.premium || typeof cfg.premium !== "object") cfg.premium = {};
        if (!cfg.avancado || typeof cfg.avancado !== "object") cfg.avancado = {};
        if (cfg.slides) {
            for (var sli = 0; sli < cfg.slides.length; sli++) {
                if (!cfg.slides[sli] || typeof cfg.slides[sli] !== "object") {
                    throw erro("DADOS_INVALIDOS",
                        "Card " + (sli + 1) + " chegou invalido do painel. " +
                        "Feche e abra o painel. Nada foi criado.");
                }
            }
        }
        var corOk = /^#[0-9a-fA-F]{6}$/;
        if (!corOk.test(String(cfg.cores.fundo)) ||
            !corOk.test(String(cfg.cores.texto)) ||
            !corOk.test(String(cfg.cores.destaque))) {
            throw erro("DADOS_INVALIDOS",
                "Cores fora do formato #rrggbb. Confira o estilo no " +
                "painel. Nada foi criado.");
        }
        cfg.cardAspecto = isFinite(cfg.cardAspecto) && cfg.cardAspecto > 0
            ? Math.max(0.1, Math.min(4, cfg.cardAspecto)) : 0.8;
        cfg.espacamento = isFinite(cfg.espacamento)
            ? Math.max(-0.4, Math.min(1.2, cfg.espacamento)) : 0;
        cfg.pausa = isFinite(cfg.pausa)
            ? Math.max(0, Math.min(0.95, cfg.pausa)) : 0.55;
        cfg.giro = isFinite(cfg.giro) && cfg.giro !== 0
            ? Math.max(-4, Math.min(4, cfg.giro)) : 1;
        var camposAvancado = ["escalaGlobal", "escalaFundo",
            "opacidadeFundo", "inclinacao", "inicioPct", "fimPct"];
        for (var cai = 0; cai < camposAvancado.length; cai++) {
            var campoAv = camposAvancado[cai];
            if (cfg.avancado[campoAv] != null &&
                !isFinite(cfg.avancado[campoAv])) {
                delete cfg.avancado[campoAv];
            }
        }
        cacheMidia = {};
        cfg._cores = { fundo: hex(cfg.cores.fundo), texto: hex(cfg.cores.texto),
                       destaque: hex(cfg.cores.destaque) };
        var selecionadas = cfg.fonteItens === "selecionadas" && cfg.modo !== "slides";
        var minimo = ORBE_DOMAIN.minimoCards(cfg.modoOriginal || cfg.modo);
        if (!selecionadas && (!cfg.slides || cfg.slides.length < minimo)) {
            throw erro("SEM_CARDS",
                "Este modo precisa de pelo menos " + minimo + " cards" +
                (minimo === 3 ? " (anel com 2 nao fecha)" : "") +
                "; vieram " + (cfg.slides ? cfg.slides.length : 0) +
                ". Nada foi criado.");
        }
        // Snapshot p/ rollback: se falhar no meio, remove o que foi criado
        // nesta chamada (nada do que ja existia no projeto e tocado).
        var itensAntes = [], qi;
        for (qi = 1; qi <= app.project.numItems; qi++) itensAntes.push(app.project.item(qi));
        var camadaNaCompDele = null;
        app.beginUndoGroup("PixelOrbit: Criar carrossel");
        try {
            var renderComps = [], mensagem = "", pastaNome = "", pastaCriada = null;
            if (selecionadas) {
                passoAtual = "ler camadas selecionadas";
                var compAtiva = app.project.activeItem;
                if (!compAtiva || !(compAtiva instanceof CompItem)) {
                    throw erro("SEM_COMP_ATIVA", "Abra uma composicao e selecione as camadas do carrossel.");
                }
                var sel = compAtiva.selectedLayers || [];
                if (sel.length < minimo) {
                    throw erro("SEM_SELECAO",
                        "Selecione pelo menos " + minimo + " camadas na comp " +
                        "ativa (Ctrl+clique)" +
                        (minimo === 3 ? "; anel com 2 nao fecha" : "") +
                        ". Nada foi criado.");
                }
                if (sel.length > 12) {
                    throw erro("DADOS_INVALIDOS",
                        "Maximo de 12 cards nesta versao: " + sel.length +
                        " camadas selecionadas. Desmarque o excedente. " +
                        "Nada foi criado.");
                }
                // Preflight: camada sem source (texto, forma, camera, luz,
                // nulo) nao vira card de cor disfarcado de foto. Recusa
                // antes de criar qualquer pasta/card, nomeando as camadas.
                var semFonte = [], si;
                for (si = 0; si < sel.length; si++) {
                    if (!sel[si].source) semFonte.push(sel[si].name);
                }
                if (semFonte.length) {
                    throw erro("CAMADA_SEM_FONTE",
                        semFonte.length + " camada(s) selecionada(s) sem foto/video " +
                        "(texto, forma, camera, luz ou nulo): " + semFonte.join(", ") +
                        ". Desmarque essas camadas e selecione so camadas com " +
                        "foto, video ou comp. Nada foi criado.");
                }
                var pastaSel = app.project.items.addFolder(nomeUnico("Carrossel - " + slug(cfg.titulo)));
                pastaNome = pastaSel.name; pastaCriada = pastaSel;
                passoAtual = "precompar camadas selecionadas";
                var pastaCardsSel = app.project.items.addFolder("Cards e midias");
                pastaCardsSel.parentFolder = pastaSel;
                var itensSel = precompSelecionadas(cfg, sel, pastaCardsSel, avisos, compAtiva);
                passoAtual = "montar carrossel (" + cfg.modo + ")";
                var mainSel;
                if (cfg.modo === "grade") {
                    mainSel = criarGrade(cfg, itensSel, pastaSel, null);
                } else if (cfg.modo === "linear" || cfg.modo === "exponencial") {
                    mainSel = criarLinear(cfg, itensSel, pastaSel, null, cfg.modo === "exponencial");
                } else if (cfg.modo === "circular2d") {
                    mainSel = criarCircular2D(cfg, itensSel, pastaSel, null);
                } else if (cfg.modo === "caminho") {
                    mainSel = criarCaminho(cfg, itensSel, pastaSel, null);
                } else {
                    var versoSel = (cfg.opcoes.verso && cfg.modo !== "texto3d")
                        ? criarVerso(cfg, tamanhoCard(cfg).w, tamanhoCard(cfg).h, cfg.duracao, pastaSel) : null;
                    mainSel = criarAnel(cfg, itensSel, versoSel, pastaSel, avisos, null);
                }
                renderComps.push(mainSel.name);
                passoAtual = "adicionar carrossel na sua composicao";
                tentar(function () {
                    var camadaCarrossel = compAtiva.layers.add(mainSel);
                    camadaCarrossel.name = "ORBE - " + mainSel.name;
                    // Sem zerar, a camada nasce na agulha (CTI) conforme a
                    // preferencia do AE e o carrossel comeca deslocado.
                    camadaCarrossel.startTime = 0;
                    try { camadaCarrossel.inPoint = 0; } catch (eIn) {}
                    try {
                        camadaCarrossel.outPoint = Math.min(mainSel.duration,
                                                             compAtiva.duration);
                    } catch (eOut) {}
                    var esc = Math.min(compAtiva.width / mainSel.width,
                                       compAtiva.height / mainSel.height) * 100;
                    camadaCarrossel.property("ADBE Transform Group")
                        .property("ADBE Scale").setValue([esc, esc]);
                    camadaCarrossel.property("ADBE Transform Group")
                        .property("ADBE Position").setValue([compAtiva.width / 2, compAtiva.height / 2]);
                    camadaCarrossel.moveToBeginning();
                    camadaNaCompDele = camadaCarrossel;
                });
                // Leitura de volta: cards reais == camadas selecionadas.
                var cardsReais = conferirCards(mainSel, sel.length,
                                               "camadas selecionadas");
                if (!acharNaPastaRecursivo(pastaSel, mainSel.name)) {
                    throw erro("VERIFICACAO_FALHOU", "Criei a comp mas nao confirmei ela na pasta do carrossel. Nada foi mantido; tente de novo.");
                }
                mensagem = "Pronto: " + sel.length + " camada(s) selecionada(s) viraram " +
                    cardsReais + " cards conferidos na comp exclusiva '" +
                    mainSel.name + "'.";
                if (camadaNaCompDele && camadaNaCompDele.containingComp === compAtiva &&
                    Math.abs(camadaNaCompDele.startTime || 0) < 0.001) {
                    mensagem += " Ele entrou na sua composicao como camada no topo, comecando no tempo zero, e as midias ficaram guardadas em Cards e midias.";
                } else if (camadaNaCompDele && camadaNaCompDele.containingComp === compAtiva) {
                    avisos.push("O carrossel entrou na sua composicao, mas nao confirmei o inicio no tempo zero (startTime=" +
                                camadaNaCompDele.startTime + "s); confira a camada na timeline.");
                } else {
                    avisos.push("Nao consegui adicionar o carrossel na sua composicao; arraste a comp '" +
                                mainSel.name + "' pra dentro dela.");
                }
            } else {
                passoAtual = "criar pastas";
                var pasta = app.project.items.addFolder(nomeUnico("Carrossel - " + slug(cfg.titulo)));
                pastaNome = pasta.name; pastaCriada = pasta;
                var pastaCards = app.project.items.addFolder("Cards e midias");
                pastaCards.parentFolder = pasta;
                if (cfg.modo === "slides") {
                    var r = criarSlides(cfg, pasta, avisos);
                    for (var s = 0; s < r.slides.length; s++) renderComps.push(r.slides[s].name);
                    mensagem = "Pronto: " + r.slides.length + " slides animados + comp master '" +
                               r.master.name + "'. Renderize os slides em ordem para postar o carrossel.";
                } else {
                    var tam = tamanhoCard(cfg), itens = [];
                    passoAtual = "criar cards";
                    for (var i = 0; i < cfg.slides.length; i++) {
                        itens.push({ comp: criarCard(cfg, cfg.slides[i], i, cfg.slides.length,
                            tam.w, tam.h, cfg.duracao, pastaCards, avisos,
                            { transparente: cfg.modo === "texto3d", animar: false }) });
                    }
                    var main;
                    passoAtual = "montar carrossel (" + cfg.modo + ")";
                    if (cfg.modo === "grade") {
                        main = criarGrade(cfg, itens, pasta, null);
                    } else if (cfg.modo === "linear" || cfg.modo === "exponencial") {
                        main = criarLinear(cfg, itens, pasta, null, cfg.modo === "exponencial");
                    } else if (cfg.modo === "circular2d") {
                        main = criarCircular2D(cfg, itens, pasta, null);
                    } else if (cfg.modo === "caminho") {
                        main = criarCaminho(cfg, itens, pasta, null);
                    } else {
                        var verso = (cfg.opcoes.verso && cfg.modo !== "texto3d")
                            ? criarVerso(cfg, tam.w, tam.h, cfg.duracao, pastaCards) : null;
                        main = criarAnel(cfg, itens, verso, pasta, avisos, null);
                    }
                    renderComps.push(main.name);
                    mensagem = "Pronto: comp '" + main.name + "' com " + itens.length +
                        " cards. Ajuste ao vivo na camada CONTROLE e troque imagens nas " +
                        "comps 'Midia 01...' ou pelo botao Atualizar midias.";
                }
            }
            // Leitura de volta geral: expressoes sem erro e comp(s) de
            // render existem de verdade? Expressao quebrada barra aqui e
            // o rollback abaixo remove tudo que foi criado.
            passoAtual = "conferir resultado";
            conferirExpressoes();
            var cardsPedidos = selecionadas ? sel.length : cfg.slides.length;
            var conferidas = 0, ci;
            for (ci = 0; ci < renderComps.length; ci++) {
                var compConf = pastaCriada
                    ? acharNaPastaRecursivo(pastaCriada, renderComps[ci])
                    : acharItem(renderComps[ci]);
                if (compConf && compConf instanceof CompItem &&
                    compConf.numLayers > 0) conferidas++;
            }
            if (!renderComps.length || conferidas < renderComps.length) {
                throw erro("VERIFICACAO_FALHOU", "Nao confirmei a comp criada no projeto. Nada foi mantido; tente de novo.");
            }
            if (cfg.modo === "slides") {
                if (renderComps.length !== cardsPedidos) {
                    throw erro("VERIFICACAO_FALHOU",
                        "Conferencia falhou nos slides: pedi " + cardsPedidos +
                        " e confirmei " + renderComps.length +
                        ". Nada foi mantido; tente de novo.");
                }
            } else {
                var compPrincipal = acharNaPastaRecursivo(pastaCriada,
                                                          renderComps[0]);
                conferirCards(compPrincipal, cardsPedidos, "comp principal");
            }
            var conferencia = conferirItemAItem(pastaCriada, cfg, renderComps,
                                                cardsPedidos, selecionadas);
            if (pastaCriada) {
                try { pastaCriada.comment = marcador(operacaoId, renderComps,
                                                     cardsPedidos); }
                catch (eMarc) {}
            }
            app.endUndoGroup();
            if (avisos.length) mensagem += "\nAvisos: " + avisos.join(" | ");
            mensagem += " Conferido item a item: " + conferencia.cards +
                " cards, " + conferencia.textosConferidos + " textos" +
                (conferencia.fontesAplicadas.length
                    ? ", fonte " + conferencia.fontesAplicadas.join("/") : "") +
                ", sem espelho.";
            return stringify({ ok: true, message: mensagem, pasta: pastaNome,
                               operacaoId: operacaoId,
                               renderComps: renderComps, conferidas: conferidas,
                               cardsCriados: cardsPedidos,
                               conferencia: conferencia,
                               temMidiasAtualizaveis:
                                   !selecionadas && cfg.modo !== "texto3d" });
        } catch (e) {
            // Rollback conferido (0.65): remove camada na comp dele e
            // itens criados nesta chamada (contando p/ tras, ES3), e
            // RELE o projeto: so diz removido se nenhum item novo
            // restar. Residuo e nomeado, nunca sucesso fingido.
            var camadaRestou = false;
            if (camadaNaCompDele) {
                try { camadaNaCompDele.remove(); } catch (eCam) {}
                try {
                    camadaRestou = !!(camadaNaCompDele.containingComp);
                } catch (eCam2) { camadaRestou = false; }
            }
            var novos = [], ni, jaExistia;
            try {
                for (ni = 1; ni <= app.project.numItems; ni++) {
                    var itemNovo = app.project.item(ni);
                    jaExistia = false;
                    for (var oi = 0; oi < itensAntes.length; oi++) {
                        if (itensAntes[oi] === itemNovo) { jaExistia = true; break; }
                    }
                    if (!jaExistia) novos.push(itemNovo);
                }
                for (ni = novos.length - 1; ni >= 0; ni--) {
                    try { if (novos[ni].remove) novos[ni].remove(); } catch (eRem) {}
                }
            } catch (eRb) {}
            var residuos = [];
            try {
                for (ni = 1; ni <= app.project.numItems; ni++) {
                    var itemRestou = app.project.item(ni);
                    for (var ri = 0; ri < novos.length; ri++) {
                        if (novos[ri] === itemRestou) {
                            residuos.push(itemRestou.name);
                            break;
                        }
                    }
                }
            } catch (eConf) { residuos.push("conferencia do rollback falhou"); }
            if (camadaRestou) residuos.push("camada na sua comp");
            try { app.endUndoGroup(); } catch (e2) {}
            var notaRollback = residuos.length
                ? " Rollback NAO conferiu: restou " + residuos.join(", ") +
                  " no projeto; apague manualmente ou use Ctrl+Z."
                : " O que tinha sido criado foi removido (rollback conferido).";
            if (e && e.code === "EXPRESSAO_INVALIDA") {
                throw erro(e.code, e.message + notaRollback);
            }
            if (e && e.code) throw erro(e.code, e.message + notaRollback);
            throw erro("CRIAR_FALHOU", "Falhou em '" + passoAtual + "': " +
                       String(e && e.message || e) + notaRollback);
        }
    }
    function atualizarMidias(json) {
        reiniciarExpressoes();
        var dados = parse(json), avisos = [];
        cacheMidia = {};
        if (!dados.slides || !dados.slides.length) {
            throw erro("DADOS_INVALIDOS",
                "Nenhum card chegou do painel p/ atualizar. Nada foi alterado.");
        }
        var pasta = dados.operacaoId ? acharPorOperacao(dados.operacaoId)
                                     : acharItem(dados.pasta);
        if (!pasta) {
            throw erro("NAO_ENCONTRADO",
                "Nao encontrei a pasta do carrossel neste projeto. " +
                "Crie o carrossel de novo antes de atualizar as midias.");
        }
        // Preflight de TUDO antes de trocar qualquer fonte: comp Midia
        // NN (busca recursiva, slides inclusos), arquivo no disco e
        // dimensao. Falha aqui nao toca em card nenhum.
        var plano = [], falhas = [], solicitadas = 0, i;
        for (i = 0; i < dados.slides.length; i++) {
            var caminho = dados.slides[i].imagem;
            if (!caminho) continue;
            solicitadas++;
            var comp = acharNaPastaRecursivo(pasta, "Midia " + pad(i + 1));
            if (!comp || !(comp instanceof CompItem)) {
                falhas.push("Midia " + pad(i + 1) +
                    " nao existe neste carrossel (modo sem comps de midia, " +
                    "como selecionadas/texto, nao atualiza por aqui)");
                continue;
            }
            var item = importar(caminho, comp.parentFolder || pasta, avisos);
            if (!item) {
                falhas.push("Midia " + pad(i + 1) + ": arquivo nao encontrado: " +
                            caminhoMidiaSistema(caminho));
                continue;
            }
            if (!item.width || !item.height) {
                falhas.push("Midia " + pad(i + 1) +
                    " sem imagem (audio ou arquivo invalido)");
                continue;
            }
            var camada = null;
            for (var j = 1; j <= comp.numLayers; j++) {
                if (comp.layer(j).name === "MIDIA") { camada = comp.layer(j); break; }
            }
            plano.push({ indice: i, comp: comp, item: item, camada: camada,
                         fonteAntiga: camada ? camada.source : null });
        }
        if (!solicitadas) {
            throw erro("DADOS_INVALIDOS",
                "Nenhum card com midia chegou do painel. Nada foi alterado.");
        }
        if (falhas.length && !plano.length) {
            throw erro("ATUALIZAR_FALHOU",
                "Nenhuma midia foi trocada. " + falhas.join("; ") + ".");
        }
        // Aplica com snapshot p/ rollback: se encaixar falhar no meio,
        // fonte e transform antigos voltam e a leitura de volta confere.
        var aplicadas = [];
        app.beginUndoGroup("PixelOrbit: Atualizar midias");
        try {
            for (i = 0; i < plano.length; i++) {
                var passo = plano[i];
                var camadaAlvo = passo.camada;
                if (camadaAlvo && camadaAlvo.source) {
                    passo.escalaAntiga = prop(camadaAlvo, "ADBE Scale").value;
                    passo.posAntiga = prop(camadaAlvo, "ADBE Position").value;
                    passo.audioAntigo = camadaAlvo.audioEnabled;
                    passo.inAntigo = camadaAlvo.inPoint;
                    passo.outAntigo = camadaAlvo.outPoint;
                    camadaAlvo.replaceSource(passo.item, false);
                } else {
                    camadaAlvo = passo.comp.layers.add(passo.item);
                    camadaAlvo.name = "MIDIA";
                    passo.criada = camadaAlvo;
                }
                passo.camadaFinal = camadaAlvo;
                aplicadas.push(passo);
                encaixar(camadaAlvo, passo.item, passo.comp.width,
                         passo.comp.height, passo.comp.width / 2,
                         passo.comp.height / 2, passo.comp.duration, dados);
                if (camadaAlvo.source !== passo.item) {
                    throw erro("VERIFICACAO_FALHOU",
                        "Midia " + pad(passo.indice + 1) +
                        " nao confirmou a troca na leitura de volta.");
                }
            }
            conferirExpressoes();
            app.endUndoGroup();
        } catch (e) {
            var rollbackFalhas = [];
            for (i = aplicadas.length - 1; i >= 0; i--) {
                var passoRb = aplicadas[i];
                try {
                    if (passoRb.criada) {
                        passoRb.criada.remove();
                    } else if (passoRb.camadaFinal && passoRb.fonteAntiga) {
                        passoRb.camadaFinal.replaceSource(passoRb.fonteAntiga, false);
                        if (passoRb.escalaAntiga) prop(passoRb.camadaFinal, "ADBE Scale").setValue(passoRb.escalaAntiga);
                        if (passoRb.posAntiga) prop(passoRb.camadaFinal, "ADBE Position").setValue(passoRb.posAntiga);
                        try { passoRb.camadaFinal.audioEnabled = passoRb.audioAntigo; } catch (eAud) {}
                        try { passoRb.camadaFinal.inPoint = passoRb.inAntigo; } catch (eIn) {}
                        try { passoRb.camadaFinal.outPoint = passoRb.outAntigo; } catch (eOut) {}
                        if (passoRb.camadaFinal.source !== passoRb.fonteAntiga) {
                            rollbackFalhas.push("Midia " + pad(passoRb.indice + 1));
                        }
                    }
                } catch (eRb) {
                    rollbackFalhas.push("Midia " + pad(passoRb.indice + 1));
                }
            }
            try { app.endUndoGroup(); } catch (e2) {}
            var detalhe = String(e && e.message || e);
            throw erro((e && e.code) || "ATUALIZAR_FALHOU",
                "Atualizacao interrompida: " + detalhe +
                (rollbackFalhas.length
                    ? " Rollback NAO conferiu em: " + rollbackFalhas.join(", ") +
                      " - confira esses cards (um Ctrl+Z desfaz a atualizacao)."
                    : " As midias ja trocadas nesta chamada voltaram ao " +
                      "arquivo anterior (rollback conferido)."));
        }
        var trocadas = aplicadas.length;
        var parcial = falhas.length > 0 || trocadas !== solicitadas;
        var msg = trocadas + " de " + solicitadas +
            " midia(s) atualizada(s) e conferida(s) nos cards, sem refazer o carrossel.";
        if (falhas.length) {
            msg += " Nao troquei: " + falhas.join("; ") +
                ". As trocadas acima FICARAM trocadas; as que falharam " +
                "mantiveram o arquivo anterior.";
        }
        if (avisos.length) msg += "\nAvisos: " + avisos.join(" | ");
        return stringify({ ok: !parcial && trocadas > 0,
            code: parcial ? "ATUALIZAR_PARCIAL"
                          : (trocadas > 0 ? undefined : "NENHUMA_MIDIA_TROCADA"),
            trocadas: trocadas, solicitadas: solicitadas, falhas: falhas,
            message: msg });
    }
    function render(json) {
        var dados = parse(json);
        if (!dados.comps || !dados.comps.length) throw erro("SEM_COMP", "Crie o carrossel antes de renderizar.");
        var pastaSaida = Folder.selectDialog("Escolha a pasta para salvar os videos do carrossel");
        if (!pastaSaida) return stringify({ ok: false, cancelado: true, code: "CANCELADO", message: "Render cancelado: nenhuma pasta escolhida." });
        // Templates PT/EN: tenta os nomes conhecidos nos dois idiomas e,
        // se nenhum existir nesta instalacao, degrada com aviso claro
        // (fila com o padrao do AE) em vez de falhar calado.
        var templates = ["H.264 - Match Render Settings - 15 Mbps",
                         "H.264 - Match Render Settings - 40 Mbps", "H.264",
                         "H.264 - Corresponder as configuracoes de renderizacao - 15 Mbps",
                         "H.264 - Corresponder às configurações de renderização - 15 Mbps",
                         "H.264 - Corresponder às configurações de renderização - 40 Mbps"];
        // Por comp, nao so a ultima: quem ficou sem H.264 e quem nao foi
        // achada entra no aviso com nome. O objeto outputModule fica
        // stale depois de applyTemplate: reler com outputModule(1) antes
        // de gravar o arquivo e conferir de volta o que ficou na fila.
        var adicionadas = 0, semH264 = [], faltantes = [], naoConferidas = [];
        // Duplicada na entrada nao entra duas vezes na fila nem mira o
        // mesmo arquivo de saida; homonima resolve dentro da pasta do
        // carrossel antes do projeto inteiro.
        var pastaRender = dados.operacaoId
            ? acharPorOperacao(dados.operacaoId) : null;
        var nomesVistos = {}, compsUnicas = [], duplicadas = [];
        for (var di2 = 0; di2 < dados.comps.length; di2++) {
            if (nomesVistos[dados.comps[di2]]) {
                duplicadas.push(String(dados.comps[di2]));
            } else {
                nomesVistos[dados.comps[di2]] = 1;
                compsUnicas.push(dados.comps[di2]);
            }
        }
        var arquivosUsados = {};
        for (var i = 0; i < compsUnicas.length; i++) {
            var comp = (pastaRender
                ? acharNaPastaRecursivo(pastaRender, compsUnicas[i]) : null) ||
                acharItem(compsUnicas[i]);
            if (!comp || !(comp instanceof CompItem)) {
                faltantes.push(String(compsUnicas[i]));
                continue;
            }
            var item = app.project.renderQueue.items.add(comp);
            var saida = item.outputModule(1);
            var usouH264 = false;
            var disponiveis = null;
            try { disponiveis = saida.templates; } catch (eTpls) {}
            for (var t = 0; t < templates.length && !usouH264; t++) {
                if (disponiveis && disponiveis.length) {
                    var existe = false, di;
                    for (di = 0; di < disponiveis.length; di++) {
                        if (disponiveis[di] === templates[t]) { existe = true; break; }
                    }
                    if (!existe) continue;
                }
                try { saida.applyTemplate(templates[t]); usouH264 = true; } catch (e) {}
                // applyTemplate invalida a referencia, tenha dado certo ou nao.
                try { saida = item.outputModule(1); } catch (eRele) {}
            }
            if (!usouH264) semH264.push(comp.name);
            var baseSaida = slug(comp.name), extSaida = usouH264 ? ".mp4" : ".mov";
            var arquivoSaida = new File(pastaSaida.fsName + "/" + baseSaida + extSaida);
            var sufixoSaida = 2;
            while ((arquivoSaida.exists || arquivosUsados[arquivoSaida.fsName]) &&
                   sufixoSaida <= 999) {
                arquivoSaida = new File(pastaSaida.fsName + "/" + baseSaida +
                                        "-" + sufixoSaida + extSaida);
                sufixoSaida++;
            }
            if (arquivoSaida.exists) {
                arquivoSaida = new File(pastaSaida.fsName + "/" + baseSaida +
                    "-" + new Date().getTime() + extSaida);
            }
            arquivosUsados[arquivoSaida.fsName] = 1;
            saida.file = arquivoSaida;
            // Leitura de volta: o modulo relido tem de apontar pro arquivo.
            var conferida = false;
            try {
                var relida = item.outputModule(1);
                conferida = !!(relida.file && relida.file.fsName === arquivoSaida.fsName);
            } catch (eConf) {}
            if (!conferida) naoConferidas.push(comp.name);
            adicionadas++;
        }
        var avisosRender = [];
        if (semH264.length) {
            avisosRender.push("sem template H.264 nesta instalacao (PT/EN), " +
                "entrou o padrao do After Effects (.mov) em: " + semH264.join(", ") +
                " - confira o modulo de saida dessas na fila");
        }
        if (faltantes.length) {
            avisosRender.push("comp(s) nao encontrada(s) no projeto, fora da fila: " +
                              faltantes.join(", "));
        }
        if (naoConferidas.length) {
            avisosRender.push("nao confirmei o arquivo de saida na fila em: " +
                              naoConferidas.join(", ") + " - confira antes de renderizar");
        }
        if (duplicadas.length) {
            avisosRender.push("comp(s) repetida(s) na lista entraram uma " +
                "vez so na fila: " + duplicadas.join(", "));
        }
        // Parcial nao e sucesso: faltante/sem H.264/nao conferida barra
        // o ok mesmo com comp na fila (a fila parcial fica, nomeada).
        var tudoOk = adicionadas === compsUnicas.length &&
                     !faltantes.length && !semH264.length &&
                     !naoConferidas.length;
        return stringify({ ok: tudoOk,
            code: tudoOk ? undefined :
                  (adicionadas > 0 ? "RENDER_PARCIAL" : "SEM_COMP"),
            adicionadas: adicionadas, solicitadas: compsUnicas.length,
            semH264: semH264, faltantes: faltantes,
            message: (tudoOk ? "" : "Parcial: ") + adicionadas + " de " +
                     compsUnicas.length + " comp(s) na fila de render, saida em " +
                     pastaSaida.fsName +
                     ". Confira a fila (Ctrl+Alt+0) e clique em Renderizar." +
                     (avisosRender.length ? " Avisos: " + avisosRender.join(" | ") + "." : "") });
    }
    // Preview animado REAL: renderiza N frames da comp em PNG (saveFrameToPng,
    // assincrono) numa pasta temporaria; o painel le os arquivos e anima.
    function preview(json) {
        var dados = parse(json);
        var comp = acharItem(dados.comp);
        if (!comp || !(comp instanceof CompItem)) {
            throw erro("SEM_COMP", "Crie o carrossel antes do preview.");
        }
        if (permissaoEscrita() === false) {
            throw erro("SEM_PERMISSAO_ESCRITA",
                "O After Effects esta sem permissao para script gravar " +
                "arquivo, entao o preview animado nao sai. Ligue em " +
                "Preferencias > Scripting e Expressoes > Permitir que " +
                "scripts gravem arquivos e acessem a rede.");
        }
        if (typeof comp.saveFrameToPng !== "function") {
            throw erro("HOST_SEM_RECURSO", "Esta versao do After Effects nao tem saveFrameToPng (precisa AE 2022+ atualizado).");
        }
        var frames = Math.max(8, Math.min(32, dados.frames || 16));
        var pasta = new Folder(Folder.temp.fsName + "/carrossel-preview-" + new Date().getTime());
        if (!pasta.exists) {
            var criou = false;
            try { criou = pasta.create(); } catch (ePasta) {}
            if (!criou && !pasta.exists) {
                throw erro("PREVIEW_FALHOU",
                    "Nao consegui criar a pasta temporaria do preview em " +
                    Folder.temp.fsName + ". Confira permissao de escrita e tente de novo.");
            }
        }
        var arquivos = [], i, enfileirados = 0, ultimoErro = "";
        var fatorAnterior = null;
        // Preview menor e mais leve: 1/3 da resolucao, 16 frames.
        tentar(function () { fatorAnterior = comp.resolutionFactor; comp.resolutionFactor = [3, 3]; });
        try {
            for (i = 0; i < frames; i++) {
                var t = comp.duration * i / frames;
                var arquivo = new File(pasta.fsName + "/frame-" + pad(i) + ".png");
                try {
                    comp.saveFrameToPng(t, arquivo);
                    arquivos.push(arquivo.fsName);
                    enfileirados++;
                } catch (eFrame) {
                    ultimoErro = String(eFrame && eFrame.message || eFrame);
                }
            }
        } catch (eFrames) {
            ultimoErro = String(eFrames && eFrames.message || eFrames);
        }
        // saveFrameToPng e assincrono: restaurar o resolutionFactor aqui
        // mudava a resolucao dos frames ainda renderizando. Quem restaura
        // e o painel (CARROSSEL_previewRestaurar) quando os PNGs prontos
        // chegam, ou no timeout/erro da espera. fatorAnterior volta na
        // resposta p/ isso; sem painel, a comp fica em 1/3 nomeado abaixo.
        if (!enfileirados) {
            throw erro("PREVIEW_FALHOU",
                "O After Effects nao aceitou renderizar os frames do preview" +
                (ultimoErro ? " (" + ultimoErro + ")" : "") +
                ". Confira Preferencias > Scripting e tente de novo.");
        }
        return stringify({ ok: true, pasta: pasta.fsName, arquivos: arquivos,
                           duracao: comp.duration, frames: enfileirados,
                           comp: comp.name, fatorAnterior: fatorAnterior,
                           message: "Renderizando " + enfileirados + " frames do preview..." });
    }

    // Exportar JSON sem truncar arquivo de ninguem: open("w") apaga o
    // conteudo ANTES de a escrita poder falhar (sem a preferencia de
    // script, apaga e o write lanca Permission denied). Ordem segura:
    // 1) confere a permissao antes de qualquer open("w");
    // 2) arquivo existente so substitui com confirmacao;
    // 3) grava em temporario na mesma pasta, le de volta e confere;
    // 4) troca com backup do original e rollback se a troca falhar.
    function permissaoEscrita() {
        try {
            return app.preferences.getPrefAsLong(
                "Main Pref Section", "Pref_SCRIPTING_FILE_NETWORK_SECURITY") === 1;
        } catch (ePref) { return null; }
    }
    function lerArquivoTexto(arquivo) {
        arquivo.encoding = "UTF-8";
        if (!arquivo.open("r")) return null;
        var conteudo = arquivo.read();
        arquivo.close();
        return conteudo;
    }
    function exportar3D() {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) {
            throw erro("SEM_COMP_ATIVA", "Abra a comp do carrossel.");
        }
        if (permissaoEscrita() === false) {
            throw erro("SEM_PERMISSAO_ESCRITA",
                "O After Effects esta sem permissao para script gravar arquivo. " +
                "Ligue em Preferencias > Scripting e Expressoes > Permitir que " +
                "scripts gravem arquivos e acessem a rede, e exporte de novo. " +
                "Nada foi gravado nem apagado.");
        }
        var dados = { comp: comp.name, largura: comp.width, altura: comp.height,
                      duracao: comp.duration, camadas: [] };
        for (var i = 1; i <= comp.numLayers; i++) {
            var l = comp.layer(i);
            var item = { nome: l.name,
                         tipo: (typeof CameraLayer !== "undefined" &&
                                l instanceof CameraLayer) ? "camera" :
                               (l.threeDLayer ? "3d" : "2d") };
            try { item.posicao = l.transform.position.value; } catch (e) {}
            try { item.rotacao = [l.transform.xRotation.value,
                                  l.transform.yRotation.value,
                                  l.transform.zRotation.value]; } catch (e2) {}
            dados.camadas.push(item);
        }
        var conteudo = stringify(dados);
        var f = File.saveDialog("Exportar ponte 3D (JSON)", "*.json");
        if (!f) {
            return stringify({ ok: false, cancelado: true, code: "CANCELADO",
                               message: "Exportacao cancelada. Nada foi alterado." });
        }
        var existia = !!f.exists;
        if (existia && f.readonly) {
            throw erro("SEM_PERMISSAO_ESCRITA",
                "O arquivo escolhido esta como somente leitura e nao pode ser " +
                "substituido. Escolha outro nome ou tire o somente leitura. " +
                "Nada foi alterado.");
        }
        if (existia && !confirm("O arquivo '" + f.name + "' ja existe. " +
                                "Substituir pelo JSON exportado?")) {
            return stringify({ ok: false, cancelado: true, code: "CANCELADO",
                message: "Exportacao cancelada: o arquivo existente foi mantido." });
        }
        // rename() muda o nome do objeto File: guardar o nome original
        // antes da troca, senao o temporario tenta virar o nome do backup.
        var nomeOriginal = f.name;
        var pasta = f.parent ? f.parent.fsName : "";
        var carimbo = String(new Date().getTime());
        var temporario = new File(pasta + "/" + f.name + ".orbe-tmp-" + carimbo);
        var backup = new File(pasta + "/" + f.name + ".orbe-backup-" + carimbo);
        try {
            temporario.encoding = "UTF-8";
            if (!temporario.open("w")) {
                throw erro("EXPORTAR_SEM_PERMISSAO",
                    "Nao consegui criar o arquivo temporario na pasta escolhida. " +
                    "Confira se a pasta aceita gravacao. Nada foi alterado.");
            }
            var escreveu = temporario.write(conteudo);
            var fechou = temporario.close();
            if (!escreveu || !fechou) {
                throw erro("EXPORTAR_FALHOU",
                    "A gravacao do JSON nao confirmou. Nada foi alterado; " +
                    "tente outra pasta.");
            }
            if (lerArquivoTexto(temporario) !== conteudo) {
                throw erro("EXPORTAR_VERIFICACAO_FALHOU",
                    "Gravei o temporario mas a leitura de volta nao conferiu. " +
                    "O arquivo original foi mantido.");
            }
            if (existia) {
                if (!f.rename(backup.name)) {
                    throw erro("EXPORTAR_FALHOU",
                        "Nao consegui guardar o arquivo atual antes de substituir. " +
                        "Nada foi alterado.");
                }
                if (!temporario.rename(nomeOriginal)) {
                    // Rollback: original volta pro lugar.
                    try { backup.rename(nomeOriginal); } catch (eRb) {}
                    throw erro("EXPORTAR_FALHOU",
                        "Nao consegui concluir a substituicao; o arquivo " +
                        "original foi restaurado.");
                }
                var arquivoFinal = new File(pasta + "/" + nomeOriginal);
                if (lerArquivoTexto(arquivoFinal) !== conteudo) {
                    try { arquivoFinal.remove(); } catch (eRm) {}
                    try { backup.rename(nomeOriginal); } catch (eRb2) {}
                    throw erro("EXPORTAR_VERIFICACAO_FALHOU",
                        "A leitura de volta do arquivo final nao conferiu; " +
                        "o original foi restaurado.");
                }
                try { backup.remove(); } catch (eLimpaBackup) {}
            } else if (!temporario.rename(nomeOriginal)) {
                throw erro("EXPORTAR_FALHOU",
                    "Nao consegui mover o JSON para o nome escolhido. " +
                    "Nada foi alterado.");
            }
        } catch (eExp) {
            try { if (temporario.exists) temporario.remove(); } catch (eLimpaTmp) {}
            if (eExp && eExp.code) throw eExp;
            throw erro("EXPORTAR_FALHOU",
                "Erro ao exportar: " + String(eExp && eExp.message || eExp) +
                " O arquivo original nao foi truncado.");
        }
        return stringify({ ok: true, arquivo: f.fsName,
                           camadas: dados.camadas.length, substituido: existia,
                           message: "Ponte 3D exportada: " + dados.camadas.length +
                                    " camadas em " + f.name + "." });
    }
    function previewRestaurar(json) {
        var dados = parse(json);
        var comp = acharItem(dados.comp);
        if (!comp || !(comp instanceof CompItem)) {
            throw erro("SEM_COMP",
                "Nao achei a comp do preview p/ restaurar a resolucao.");
        }
        var fator = dados.fatorAnterior;
        if (!fator || !isFinite(fator[0]) || !isFinite(fator[1]) ||
            fator[0] <= 0 || fator[1] <= 0) {
            throw erro("DADOS_INVALIDOS",
                "Fator de resolucao invalido p/ restaurar o preview.");
        }
        comp.resolutionFactor = [fator[0], fator[1]];
        var lido = null;
        try { lido = comp.resolutionFactor; } catch (eLido) {}
        if (!lido || lido[0] !== fator[0] || lido[1] !== fator[1]) {
            throw erro("VERIFICACAO_FALHOU",
                "Nao confirmei a resolucao restaurada da comp do preview.");
        }
        return stringify({ ok: true, message: "Resolucao da comp restaurada." });
    }
    return { criar: criar, atualizarMidias: atualizarMidias, render: render,
             exportar3D: exportar3D, previewRestaurar: previewRestaurar,
             preview: preview, remover: remover, stringify: stringify,
             erro: erro, dominio: ORBE_DOMAIN, setExpression: setExpression,
             conferirExpressoes: conferirExpressoes,
             reiniciarExpressoes: reiniciarExpressoes };
})();

function CARROSSEL_ping() {
    // Capability probing: painel decide o que mostrar/desligar sem quebrar.
    try {
        var idioma = "", recursos = {};
        try { idioma = app.isoLanguage || ""; } catch (e) {}
        try { recursos.projetoAberto = !!app.project; } catch (e2) { recursos.projetoAberto = false; }
        try { recursos.compAtiva = !!(app.project && app.project.activeItem &&
              app.project.activeItem instanceof CompItem); } catch (e3) { recursos.compAtiva = false; }
        try { recursos.filaRender = !!app.project.renderQueue; } catch (e4) { recursos.filaRender = false; }
        try {
            var ativa = app.project && app.project.activeItem;
            recursos.saveFrameToPng = (ativa && ativa instanceof CompItem)
                ? typeof ativa.saveFrameToPng === "function" : null;
        } catch (e5) { recursos.saveFrameToPng = null; }
        try { recursos.undoGroup = typeof app.beginUndoGroup === "function"; } catch (e6) {}
        try { recursos.motorExpressoes = String(app.project.expressionEngine || ""); }
        catch (e7) { recursos.motorExpressoes = ""; }
        var sistema = "";
        try { sistema = String($.os || ""); } catch (e8) {}
        var maior = parseInt(String(app.version || "0").split(".")[0], 10);
        return CARROSSEL.stringify({ ok: true, versaoAE: app.version,
            versaoMaior: maior, idioma: idioma, sistema: sistema,
            recursos: recursos });
    } catch (ePing) {
        return CARROSSEL.stringify({ ok: false, code: "HOST_INDISPONIVEL",
            message: "Nao consegui falar com o After Effects." });
    }
}
function carrosselErro(e, codePadrao, prefixo) {
    return CARROSSEL.stringify({ ok: false,
        code: (e && e.code) || codePadrao,
        message: prefixo + String(e && e.message || e) });
}
var CARROSSEL_FILTRO_MIDIA =
    "Fotos e videos:*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp;*.tif;*.tiff;*.mp4;*.mov;*.m4v;*.avi;*.mpg;*.mpeg;*.wmv";
function CARROSSEL_escolherMidias() {
  try {
    // Selecao multipla: a quantidade escolhida define a quantidade de cards.
    var arquivos = File.openDialog("Escolha as fotos e videos do carrossel (pode selecionar varios)",
        CARROSSEL_FILTRO_MIDIA, true);
    if (!arquivos || !arquivos.length) {
        return CARROSSEL.stringify({ ok: false, cancelado: true, code: "CANCELADO", message: "Cancelado." });
    }
    var caminhos = [];
    for (var i = 0; i < arquivos.length; i++) caminhos.push(arquivos[i].fsName);
    return CARROSSEL.stringify({ ok: true, caminhos: caminhos, caminho: caminhos[0] });
  } catch (eEscolha) {
    return carrosselErro(eEscolha, "HOST_ERRO", "Erro ao escolher midias: ");
  }
}
function CARROSSEL_remover(json) {
    try { return CARROSSEL.remover(json); }
    catch (e) { return carrosselErro(e, "REMOVER_FALHOU", "Erro ao remover: "); }
}
function CARROSSEL_escolherMidia() { return CARROSSEL_escolherMidias(); }
function CARROSSEL_criar(json) {
    try { return CARROSSEL.criar(json); }
    catch (e) { return carrosselErro(e, "CRIAR_FALHOU", "Erro ao criar: "); }
}
function CARROSSEL_atualizarMidias(json) {
    try { return CARROSSEL.atualizarMidias(json); }
    catch (e) { return carrosselErro(e, "ATUALIZAR_FALHOU", "Erro ao atualizar: "); }
}
function CARROSSEL_render(json) {
    try { return CARROSSEL.render(json); }
    catch (e) { return carrosselErro(e, "RENDER_FALHOU", "Erro no render: "); }
}

function CARROSSEL_exportar3D(json) {
    try { return CARROSSEL.exportar3D(); }
    catch (eExp) {
        return carrosselErro(eExp, "EXPORTAR_FALHOU", "Erro ao exportar: ");
    }
}
function CARROSSEL_preview(json) {
    try { return CARROSSEL.preview(json); }
    catch (e) { return carrosselErro(e, "PREVIEW_FALHOU", "Erro no preview: "); }
}
function CARROSSEL_previewRestaurar(json) {
    try { return CARROSSEL.previewRestaurar(json); }
    catch (e) { return carrosselErro(e, "PREVIEW_FALHOU", "Erro ao restaurar resolucao: "); }
}

function CARROSSEL_selecao() {
    try {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) return CARROSSEL.stringify({ ok: true, total: 0, nomes: [] });
        var sel = comp.selectedLayers || [], nomes = [];
        for (var i = 0; i < sel.length; i++) nomes.push(sel[i].name);
        return CARROSSEL.stringify({ ok: true, total: sel.length, nomes: nomes, comp: comp.name });
    } catch (e) { return CARROSSEL.stringify({ ok: false, code: "SELECAO_FALHOU", total: 0, nomes: [] }); }
}

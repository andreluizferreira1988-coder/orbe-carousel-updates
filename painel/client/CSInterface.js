/**
 * CSInterface - Adobe CEP Communication Layer
 * Carrossel Animado AE (nome provisorio)
 */
function CSInterface() {}

CSInterface.prototype.hostEnvironment = null;

CSInterface.prototype.getHostEnvironment = function () {
    if (window.__adobe_cep__) {
        try {
            this.hostEnvironment = JSON.parse(window.__adobe_cep__.getHostEnvironment());
        } catch (e) {
            this.hostEnvironment = null;
        }
    }
    return this.hostEnvironment;
};

CSInterface.prototype.evalScript = function (script, callback) {
    if (window.__adobe_cep__) {
        window.__adobe_cep__.evalScript(script, function (res) {
            if (typeof callback === "function") {
                callback(res);
            }
        });
    } else {
        if (typeof callback === "function") {
            callback(JSON.stringify({
                ok: false,
                offline: true,
                message: "Abra este painel no After Effects (Janela > Extensoes)."
            }));
        }
    }
};

/* getSystemPath do CEP devolve URI (file:///C:/...%20...), nao caminho
   de sistema: a CSInterface oficial da Adobe normaliza com decodeURI +
   strip do file:/// no Windows (file:// no Mac). A enxuta daqui devolvia
   cru e todo uso em FS (ffmpeg, updater, manifest) mirava pasta
   inexistente. Decode seguro: URI invalida nao derruba o painel.
   Caminho ja normalizado (sem esquema file:) passa intacto, sem decode,
   p/ nao corromper pasta com % literal no nome. */
function normalizarCaminhoSistema(bruto) {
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
    caminho = caminho.replace(/^\/+([A-Za-z]:\/)/, "$1");
    return caminho;
}
CSInterface.normalizarCaminhoSistema = normalizarCaminhoSistema;
CSInterface.prototype.getSystemPath = function (pathType) {
    if (window.__adobe_cep__) {
        return normalizarCaminhoSistema(
            window.__adobe_cep__.getSystemPath(pathType));
    }
    return "";
};

// Abre o link no navegador padrao do sistema. Sem este metodo o botao de
// contato/chave era morto por construcao, mesmo com o link preenchido
// (achado do veredito 2026-12-20). Devolve true so se o CEP aceitou;
// link invalido ou fora do host devolve false p/ o painel avisar.
CSInterface.prototype.openURLInDefaultBrowser = function (url) {
    if (!url || !/^https?:\/\//i.test(String(url))) return false;
    // 0.63: a API mora em window.cep.util (o __adobe_cep__ nao tem o
    // metodo no CEP real: o botao devolvia false sempre).
    try {
        if (typeof window !== "undefined" && window.cep && window.cep.util &&
            typeof window.cep.util.openURLInDefaultBrowser === "function") {
            var res = window.cep.util.openURLInDefaultBrowser(String(url));
            return !(res && res.err);
        }
    } catch (e) { return false; }
    if (window.__adobe_cep__ &&
        typeof window.__adobe_cep__.openURLInDefaultBrowser === "function") {
        window.__adobe_cep__.openURLInDefaultBrowser(String(url));
        return true;
    }
    return false;
};

CSInterface.prototype.addEventListener = function (type, listener, obj) {
    if (window.__adobe_cep__) {
        window.__adobe_cep__.addEventListener(type, listener, obj);
    }
};

var SystemPath = {
    USER_DATA: "userData",
    COMMON_FILES: "commonFiles",
    MY_DOCUMENTS: "myDocuments",
    APPLICATION: "application",
    EXTENSION: "extension",
    HOST_APPLICATION: "hostApplication"
};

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

CSInterface.prototype.getSystemPath = function (pathType) {
    if (window.__adobe_cep__) {
        return window.__adobe_cep__.getSystemPath(pathType);
    }
    return "";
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

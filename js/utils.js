// Arquivo: js/utils.js

/**
 * Normaliza textos removendo acentos e convertendo para minúsculo.
 * Essencial para que a busca funcione com "Évora" ou "evora".
 */
export function normalizeText(text) {
    if (!text) return '';
    return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Transforma textos em "slugs" (ex: "Veado de Cauda Branca" -> "veado_de_cauda_branca")
 */
export function slugify(texto) {
    if (!texto) return '';
    return texto.toLowerCase().replace(/[-\s]+/g, '_').replace(/'/g, '');
}

/**
 * Exibe a notificação flutuante (Toast) na tela.
 */
export function showToast(message) {
    let toast = document.getElementById('toast-notification');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toast-notification';
        document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.className = "show";
    setTimeout(() => { 
        toast.className = toast.className.replace("show", ""); 
    }, 3000);
}

// ---------------------------------------------------------------
// FUNDO ANIMADO: troca sozinho a cada ~25 s (e ao entrar nas abas), com transição suave.
//  - sorteia em "sacola": só repete uma imagem depois de passar por todas as outras;
//  - carrega a próxima imagem ANTES de mostrar (sem piscar / sem tela vazia);
//  - duas camadas empilhadas fazem o "fade" entre as imagens;
//  - o brilho pode ser ajustado nas Configurações (--bg-brightness).
// ---------------------------------------------------------------
const BG_TOTAL = 51;   // fundos background_1..51 (webp)
const BG_EVERY_MS = 25000;       // troca automática
const BG_MIN_GAP_MS = 4000;      // mínimo entre duas trocas (evita trocar a cada clique rápido)
const bgUrl = (n) => `background/background_${n}.webp`;   // webp (~330 KB) em vez de png (~4 MB): site abre bem mais rápido
let bgBag = [], bgLast = null, bgA = null, bgB = null, bgFront = null, bgBusy = false, bgStamp = 0, bgTimer = null;

function bgNextNumber() {
    if (!bgBag.length) {
        bgBag = Array.from({ length: BG_TOTAL }, (_, i) => i + 1);
        for (let i = bgBag.length - 1; i > 0; i--) {                    // embaralha (Fisher-Yates)
            const j = Math.floor(Math.random() * (i + 1));
            [bgBag[i], bgBag[j]] = [bgBag[j], bgBag[i]];
        }
        if (bgBag[bgBag.length - 1] === bgLast) [bgBag[0], bgBag[bgBag.length - 1]] = [bgBag[bgBag.length - 1], bgBag[0]];
    }
    return bgBag.pop();
}

function bgPreload(url) {
    return new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => { (im.decode ? im.decode() : Promise.resolve()).then(resolve, resolve); };
        im.onerror = reject;
        im.src = url;
    });
}

function bgEnsureLayers() {
    if (bgA) return;
    const mk = () => {
        const d = document.createElement('div');
        d.className = 'hc-bg-layer';
        d.style.cssText = 'position:fixed;inset:0;z-index:-2;background-size:cover;background-position:center;opacity:0;pointer-events:none;'
            + 'transition:opacity 1.4s ease-in-out;will-change:opacity;filter:brightness(var(--bg-brightness,1));';
        document.body.prepend(d);
        return d;
    };
    bgA = mk(); bgB = mk(); bgFront = bgB;
}

/** Brilho do fundo (0.4 a 1.2). Guarda a escolha e aplica na hora. */
export function setBackgroundBrightness(v, save = true) {
    const n = Math.min(1.2, Math.max(0.4, Number(v) || 1));
    document.documentElement.style.setProperty('--bg-brightness', String(n));
    if (save) { try { localStorage.setItem('bgBrightness', String(n)); } catch (e) { /* ignore */ } }
    return n;
}
export function getBackgroundBrightness() {
    try { return Number(localStorage.getItem('bgBrightness')) || 1; } catch (e) { return 1; }
}

/** Troca a imagem de fundo agora (com fade). force=true ignora o intervalo mínimo. */
export async function rotateBackground({ force = false } = {}) {
    if (typeof document === 'undefined' || !document.body) return false;
    if (bgBusy) return false;
    if (!force && Date.now() - bgStamp < BG_MIN_GAP_MS) return false;
    bgBusy = true;
    try {
        bgEnsureLayers();
        for (let tries = 0; tries < 4; tries++) {                       // imagem que falhar: pula para a próxima
            const n = bgNextNumber();
            try { await bgPreload(bgUrl(n)); } catch (e) { continue; }
            const incoming = bgFront === bgA ? bgB : bgA, outgoing = bgFront;
            incoming.style.backgroundImage = `url('${bgUrl(n)}')`;
            incoming.style.zIndex = '-1';
            outgoing.style.zIndex = '-2';
            incoming.style.opacity = '1';
            setTimeout(() => { if (bgFront === incoming) outgoing.style.opacity = '0'; }, 1500);
            bgFront = incoming; bgLast = n; bgStamp = Date.now();
            try { localStorage.setItem('lastBg', String(n)); } catch (e) { /* ignore */ }
            return true;
        }
        return false;
    } finally { bgBusy = false; }
}

/** Liga o fundo animado (chamar uma vez ao abrir o app). */
export function initBackground() {
    if (typeof document === 'undefined') return;
    try { bgLast = Number(localStorage.getItem('lastBg')) || null; } catch (e) { /* ignore */ }
    setBackgroundBrightness(getBackgroundBrightness(), false);
    rotateBackground({ force: true });
    if (bgTimer) clearInterval(bgTimer);
    bgTimer = setInterval(() => { if (!document.hidden) rotateBackground({ force: true }); }, BG_EVERY_MS);
}

/** Botão "Trocar agora" das Configurações (nome antigo mantido). */
export function setRandomBackground() { return rotateBackground({ force: true }); }

/**
 * Verifica intervalos de tempo.
 */
export function isTimeInRanges(searchTime, rangesStr) {
    if (!searchTime || !rangesStr) return true;
    const cleanRanges = rangesStr.toUpperCase().trim();
    if (cleanRanges === "O DIA TODO" || cleanRanges === "ANY TIME") return true;
    const [h, m] = searchTime.split(':').map(Number);
    const searchMinutes = h * 60 + m;
    const ranges = cleanRanges.split(',').map(r => r.trim());
    for (const range of ranges) {
        const parts = range.split('-').map(p => p.trim());
        if (parts.length !== 2) continue;
        const [startH, startM] = parts[0].split(':').map(Number);
        const [endH, endM] = parts[1].split(':').map(Number);
        const startTotal = startH * 60 + startM;
        const endTotal = endH * 60 + endM;
        if (startTotal <= endTotal) {
            if (searchMinutes >= startTotal && searchMinutes <= endTotal) return true;
        } else {
            if (searchMinutes >= startTotal || searchMinutes <= endTotal) return true;
        }
    }
    return false;
}

/**
 * Evita múltiplas execuções seguidas (Debounce).
 */
export function debounce(func, wait) {
    let timeout;
    return function(...args) {
        const context = this;
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(context, args), wait);
    };
}

/**
 * Gera tag <img> com fallback.
 */
export function createSafeImgTag(primaryPath, fallbackPath, placeholderPath, altText, className = '') {
    const safePrimary = primaryPath.replace(/'/g, "\\'");
    const safeFallback = fallbackPath ? fallbackPath.replace(/'/g, "\\'") : '';
    const safePlaceholder = placeholderPath ? placeholderPath.replace(/'/g, "\\'") : '';
    let onErrorLogic = `this.onerror=null; `;
    if (safeFallback) {
        onErrorLogic += `if (this.src !== '${safeFallback}') { this.src = '${safeFallback}'; } else { this.src = '${safePlaceholder}'; }`;
    } else {
        onErrorLogic += `this.src = '${safePlaceholder}';`;
    }
    return `<img src="${safePrimary}" alt="${altText}" class="${className}" loading="lazy" onerror="${onErrorLogic}">`;
}
/**
 * Abre o visualizador de imagem em tela cheia.
 */
export function openImageViewer(imageUrl) {
    const modal = document.getElementById('image-viewer-modal');
    if (!modal) return;
    
    modal.innerHTML = `
        <span class="modal-close">&times;</span>
        <img class="modal-content-viewer" src="${imageUrl}" alt="Imagem em tela cheia">
    `;
    
    const closeBtn = modal.querySelector('.modal-close');
    if (closeBtn) {
        closeBtn.onclick = () => {
            modal.style.display = "none";
            const img = modal.querySelector('img');
            if(img) img.src = '';
        };
    }
    
    const modalImg = modal.querySelector('.modal-content-viewer');
    if (modalImg) {
        modalImg.style.maxWidth = '90%';
        modalImg.style.maxHeight = '90%';
        modalImg.style.objectFit = 'contain';
    }
    modal.style.display = "flex";
}
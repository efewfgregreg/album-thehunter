import { db } from '../firebase.js';
import { debounce } from '../utils.js';

// =================================================================
// =================== LÓGICA DE DADOS (STORAGE) ===================
// =================================================================
// Como funciona a sincronização entre computadores:
//  - Tudo fica guardado na nuvem, no documento da CONTA (uid). Mesmo email = mesmos dados em qualquer PC.
//  - Cada gravação leva um carimbo (_savedAt). Ao abrir, vale o estado MAIS NOVO (nuvem, navegador ou arquivo do app).
//  - Enquanto o app está aberto, ele "escuta" a nuvem: se outro PC salvar algo mais novo, este PC atualiza sozinho.
//  - Se a nuvem não responder ao abrir, o app NÃO grava na nuvem até conseguir ler (assim nunca apaga dados por engano).
//  - Ao fechar a janela, o que estiver esperando para ser enviado é enviado na hora.

export function getDefaultDataStructure() {
    return {
        pelagens: {},
        diamantes: {},
        greats: {},
        super_raros: {},
        grindSessions: []
    };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (d) => JSON.parse(JSON.stringify(d));

let pendingCloud = null;     // { currentUser, data } esperando para ir à nuvem
let cloudBlocked = false;    // true = não conseguimos ler a nuvem ao abrir; não gravar nela até conseguir
let baseKnown = true;        // false = começamos do zero sem saber o que a nuvem tem
let lastStamp = 0;           // maior carimbo (_savedAt) que este PC já viu/gravou
let unsub = null;
let remoteCb = null;
let bannerEl = null;
let uidNow = null;

function showBanner(msg) {
    try {
        if (!bannerEl) {
            bannerEl = document.createElement('div');
            bannerEl.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:100000;background:#3a2a00;color:#ffd54f;border:1px solid #ffb300;border-radius:10px;padding:10px 16px;font:600 13px sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.5)';
            document.body.appendChild(bannerEl);
        }
        bannerEl.textContent = msg;
    } catch (e) { /* ignore */ }
}
function hideBanner() { try { if (bannerEl) { bannerEl.remove(); bannerEl = null; } } catch (e) { /* ignore */ } }

function stamp(data) {
    lastStamp = Math.max(Date.now(), lastStamp + 1);
    data._savedAt = lastStamp;
    return lastStamp;
}

function writeCloud(currentUser, data) {
    if (cloudBlocked) return Promise.resolve();
    try {
        const sanitizedData = clone(data);
        return db.collection('usuarios').doc(currentUser.uid).set(sanitizedData, { merge: true })
            .then(() => {
                console.log("☁️ Salvo no Firebase (Sincronizado)");
                import('./rankingService.js').then((m) => m.publishIfOptedIn(currentUser, sanitizedData)).catch(() => {});
            })
            .catch((error) => { console.error("Erro ao salvar no Firebase: ", error); });
    } catch (e) {
        console.error("Erro na sanitização dos dados:", e);
        return Promise.resolve();
    }
}

const saveToCloudDebounced = debounce((currentUser, data) => {
    if (!currentUser || !data) return;
    if (!pendingCloud || pendingCloud.data !== data) return;   // substituído por dado novo (de outro PC) ou já enviado
    pendingCloud = null;
    writeCloud(currentUser, data);
}, 1000);

/** Envia agora o que estiver esperando (usado ao fechar a janela). Devolve uma promessa. */
export function flushCloudNow() {
    if (!pendingCloud) return Promise.resolve();
    const { currentUser, data } = pendingCloud; pendingCloud = null;
    return writeCloud(currentUser, data);
}

async function getCloudDoc(ref) {
    for (let i = 0; i < 3; i++) {
        try {
            const doc = await ref.get();
            const d = doc.exists ? doc.data() : null;
            return { ok: true, data: d && Object.keys(d).length > 0 ? d : null };
        } catch (error) {
            console.error("Erro ao carregar do Firestore (tentativa " + (i + 1) + "):", error);
            await sleep(700 * (i + 1));
        }
    }
    return { ok: false, data: null };
}

/**
 * Carrega os dados do usuário. Candidatos: nuvem, backup do navegador (mesma conta) e arquivo do app de PC.
 * O MAIS NOVO (campo _savedAt) vence.
 */
export async function loadDataFromFirestore(currentUser) {
    let finalData = getDefaultDataStructure();

    let localData = null;
    try {
        const localStr = localStorage.getItem('hunter_backup_local');
        if (localStr) localData = JSON.parse(localStr);
    } catch (e) {
        console.warn("Sem backup local legível ou corrompido.");
    }

    if (!currentUser) {
        return localData ? { ...finalData, ...localData } : finalData;
    }

    const userDocRef = db.collection('usuarios').doc(currentUser.uid);
    const cloud = await getCloudDoc(userDocRef);
    const cloudData = cloud.data, cloudFailed = !cloud.ok;

    let localUid = null;
    try { localUid = localStorage.getItem('hunter_backup_uid'); } catch (e) { /* ignore */ }
    // Backup sem etiqueta de conta (versão antiga) só vale se a nuvem não tem nada.
    const localOk = localData && (localUid === currentUser.uid || (!localUid && !cloudData));
    let fileData = null;
    try {
        const bk = window.hunterDesktop && window.hunterDesktop.backup;
        if (bk) { const env = await bk.latest(); if (env && env.uid === currentUser.uid && env.data) fileData = env.data; }
    } catch (e) { /* ignore */ }

    const cands = [];
    if (cloudData) cands.push({ src: 'nuvem', d: cloudData, t: Number(cloudData._savedAt) || 0 });
    if (localOk) cands.push({ src: 'navegador', d: localData, t: Number(localData._savedAt) || 0 });
    if (fileData) cands.push({ src: 'arquivo', d: fileData, t: Number(fileData._savedAt) || 0 });
    let best = null;
    for (const c of cands) if (!best || c.t > best.t) best = c;   // empate: a nuvem (primeira da lista) fica

    lastStamp = Math.max(lastStamp, ...cands.map((c) => c.t), 0);

    if (cloudFailed) {
        // Sem resposta da nuvem: usa o que tiver aqui, mas NÃO grava na nuvem até conseguir ler (evita apagar dados).
        cloudBlocked = true;
        baseKnown = !!best;
        showBanner('☁️ Sem conexão com a nuvem — seus dados serão sincronizados assim que voltar.');
    } else {
        cloudBlocked = false;
        baseKnown = true;
    }

    if (best) {
        finalData = { ...finalData, ...best.d };
        console.log("Dados carregados de: " + best.src);
        if (best.src !== 'nuvem' && !cloudFailed) {
            console.warn("Dado local mais novo que a nuvem — enviando para a nuvem.");
            try { await userDocRef.set(clone(finalData), { merge: true }); } catch (e) { console.error("Não consegui enviar à nuvem:", e); }
        }
        try {
            localStorage.setItem('hunter_backup_local', JSON.stringify(finalData));
            localStorage.setItem('hunter_backup_uid', currentUser.uid);
        } catch (e) { /* ignore */ }
    }

    return finalData;
}

/**
 * Escuta a nuvem enquanto o app está aberto. Se outro PC salvar algo mais novo, chama onRemote(novosDados).
 * onRemote pode devolver false para recusar (ex.: contagem automática rodando neste PC).
 */
export function startRemoteSync(currentUser, onRemote) {
    stopRemoteSync();
    if (!currentUser) return;
    remoteCb = onRemote; uidNow = currentUser.uid;
    const ref = db.collection('usuarios').doc(currentUser.uid);
    unsub = ref.onSnapshot((snap) => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;   // eco da nossa própria gravação
        if (!snap.exists) return;
        const cloud = snap.data();
        const t = Number(cloud._savedAt) || 0;

        if (cloudBlocked) {                                    // primeira vez que a nuvem responde depois de uma falha
            cloudBlocked = false; hideBanner();
            if (!baseKnown || t >= lastStamp) { applyRemote(cloud, t); baseKnown = true; }
            else if (pendingCloud) { const p = pendingCloud; pendingCloud = null; writeCloud(p.currentUser, p.data); }
            else { console.warn("Dado local mais novo — enviando para a nuvem."); }
            return;
        }
        if (t > lastStamp) applyRemote(cloud, t);
    }, (err) => console.error("Escuta da nuvem falhou:", err));
}

export function stopRemoteSync() {
    if (unsub) { try { unsub(); } catch (e) { /* ignore */ } unsub = null; }
    remoteCb = null; hideBanner();
}

function applyRemote(cloud, t) {
    const merged = { ...getDefaultDataStructure(), ...cloud };
    if (remoteCb && remoteCb(merged) === false) return;      // recusado: este PC manda por enquanto
    lastStamp = Math.max(lastStamp, t);
    pendingCloud = null;                                      // o que estava esperando é mais velho que o da nuvem
    try {
        localStorage.setItem('hunter_backup_local', JSON.stringify(merged));
        localStorage.setItem('hunter_backup_time', String(t));
        if (uidNow) localStorage.setItem('hunter_backup_uid', uidNow);
    } catch (e) { /* ignore */ }
    try {
        const bk = window.hunterDesktop && window.hunterDesktop.backup;
        if (bk) bk.write(uidNow, JSON.stringify(merged));
    } catch (e) { /* ignore */ }
}

/**
 * Salva os dados no LocalStorage imediatamente e agenda o salvamento na nuvem.
 */
export async function persistData(currentUser, data) {
    if (!data) {
        console.error("Tentativa de salvar dados nulos ou indefinidos abortada.");
        return;
    }

    stamp(data);   // carimbo: diz qual cópia é a mais nova

    try {
        localStorage.setItem('hunter_backup_local', JSON.stringify(data));
        localStorage.setItem('hunter_backup_time', String(data._savedAt));
        if (currentUser) localStorage.setItem('hunter_backup_uid', currentUser.uid);
    } catch (e) {
        console.warn("Erro ao escrever no LocalStorage:", e);
    }

    // Arquivo no disco (app de PC): sobrevive a queda de energia e a limpeza do navegador
    try {
        const bk = window.hunterDesktop && window.hunterDesktop.backup;
        if (bk) bk.write(currentUser ? currentUser.uid : null, JSON.stringify(data));
    } catch (e) { /* ignore */ }

    if (currentUser) {
        pendingCloud = { currentUser, data };
        saveToCloudDebounced(currentUser, data);
    }
}

// Fechou/escondeu a janela com envio pendente: manda na hora.
if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushCloudNow);
    window.addEventListener('beforeunload', flushCloudNow);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushCloudNow(); });
    // App de PC: antes de fechar, o app pede para enviar e espera (até ~4 s) a confirmação.
    try {
        const d = window.hunterDesktop;
        if (d && d.onBeforeClose) d.onBeforeClose(async () => {
            try { await Promise.race([flushCloudNow(), sleep(3500)]); } catch (e) { /* ignore */ }
            try { d.closeReady(); } catch (e) { /* ignore */ }
        });
    } catch (e) { /* ignore */ }
}

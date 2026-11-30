// Arquivo: js/services/feedbackService.js
// Feedback e reports de erro dos usuários (Firestore).
//  - "feedback":        o texto do relato (fica guardado).
//  - "feedback_anexos": as imagens (reduzidas, em base64). Cada uma tem "expiresAt" = 7 dias. Como a política TTL do
//                       Firestore exige faturamento, a limpeza é feita pelo app: quando o administrador abre a aba
//                       Feedback, purgeExpired() apaga as imagens vencidas (ver regras-firestore-feedback.txt).
import { db, auth } from '../firebase.js';

export const COL = 'feedback';
export const COL_IMG = 'feedback_anexos';
export const IMG_DAYS = 7;
export const MAX_IMAGES = 3;
export const MAX_TEXT = 3000;
// Coloque aqui o(s) seu(s) ID(s) de usuário (aparece na própria aba de Feedback) para ver a caixa de entrada.
// Tem que ser o mesmo ID que está nas regras do Firestore (isAdmin).
export const ADMIN_UIDS = ['P5T7QO4K48gPrsDCMydw4uOi8WT2'];

export const TYPES = {
    bug: { label: 'Erro / bug', icon: 'fa-bug', color: '#ff5252' },
    sugestao: { label: 'Sugestão', icon: 'fa-lightbulb', color: '#ffd740' },
    duvida: { label: 'Dúvida', icon: 'fa-circle-question', color: '#40c4ff' },
    elogio: { label: 'Elogio', icon: 'fa-heart', color: '#69f0ae' },
};
export const STATUS = { novo: 'Novo', lido: 'Visto', resolvido: 'Resolvido' };

export const isAdmin = (user) => !!(user && ADMIN_UIDS.includes(user.uid));

/** Lê uma imagem do PC e devolve um JPEG pequeno (data URL) que cabe num documento do Firestore (~350 KB no máximo). */
export function shrinkImage(file, maxSide = 1280, maxBytes = 350000) {
    return new Promise((resolve, reject) => {
        if (!file || !/^image\//.test(file.type)) return reject(new Error('Não é uma imagem.'));
        const fr = new FileReader();
        fr.onerror = () => reject(new Error('Não consegui ler a imagem.'));
        fr.onload = () => {
            const im = new Image();
            im.onerror = () => reject(new Error('Imagem inválida.'));
            im.onload = () => {
                let side = maxSide, q = 0.8, out = '';
                for (let i = 0; i < 8; i++) {
                    const k = Math.min(1, side / Math.max(im.width, im.height));
                    const c = document.createElement('canvas');
                    c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
                    const g = c.getContext('2d');
                    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);   // PNG transparente vira fundo branco no JPEG
                    g.drawImage(im, 0, 0, c.width, c.height);
                    out = c.toDataURL('image/jpeg', q);
                    if (out.length * 0.75 <= maxBytes) return resolve(out);
                    q = Math.max(0.5, q - 0.1); side = Math.round(side * 0.82);
                }
                out.length * 0.75 <= maxBytes * 1.4 ? resolve(out) : reject(new Error('Imagem grande demais.'));
            };
            im.src = fr.result;
        };
        fr.readAsDataURL(file);
    });
}

function context() {
    const d = typeof window !== 'undefined' ? window.hunterDesktop : null;
    return { app: d && d.isDesktop ? 'desktop' : 'web', ua: String(navigator.userAgent || '').slice(0, 180), tela: `${screen.width}x${screen.height}` };
}

/** Envia o relato + imagens. images = array de data URLs (já reduzidas). Devolve o id do relato. */
export async function sendFeedback(user, { type, title, text, images = [] }) {
    if (!user) throw new Error('Entre na sua conta para enviar.');
    const t = String(text || '').trim().slice(0, MAX_TEXT);
    if (t.length < 5) throw new Error('Descreva o que aconteceu (mínimo 5 letras).');
    const nick = String(user.displayName || (user.email || '').split('@')[0] || 'Caçador').slice(0, 30);
    const ref = db.collection(COL).doc();
    const imgs = images.slice(0, MAX_IMAGES);
    await ref.set({
        uid: user.uid, nick, type: TYPES[type] ? type : 'bug', title: String(title || '').trim().slice(0, 90),
        text: t, status: 'novo', imgs: imgs.length, ctx: context(), createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    const expiresAt = firebase.firestore.Timestamp.fromMillis(Date.now() + IMG_DAYS * 86400000);
    for (let i = 0; i < imgs.length; i++) {
        await db.collection(COL_IMG).doc(`${ref.id}_${i}`).set({
            fid: ref.id, uid: user.uid, idx: i, dataUrl: imgs[i], createdAt: firebase.firestore.FieldValue.serverTimestamp(), expiresAt,
        });
    }
    return ref.id;
}

const docs = (snap) => { const a = []; snap.forEach((d) => a.push({ id: d.id, ...d.data() })); return a; };
const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : 0);

/** Meus relatos (mais novos primeiro). Ordena aqui para não exigir índice no Firestore. */
export async function myFeedback(user) {
    const snap = await db.collection(COL).where('uid', '==', user.uid).limit(40).get();
    return docs(snap).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
}
/** Caixa de entrada do administrador. */
export async function inbox(limit = 60) {
    const snap = await db.collection(COL).orderBy('createdAt', 'desc').limit(limit).get();
    return docs(snap);
}
/** Imagens de um relato que ainda não expiraram. */
export async function attachments(fid) {
    // as regras só deixam cada pessoa ler as próprias imagens (o administrador lê todas): a consulta precisa dizer isso
    let q = db.collection(COL_IMG).where('fid', '==', fid);
    const u = auth.currentUser;
    if (u && !isAdmin(u)) q = q.where('uid', '==', u.uid);
    const snap = await q.get();
    const now = Date.now();
    return docs(snap).filter((a) => !a.expiresAt || ms(a.expiresAt) > now).sort((a, b) => a.idx - b.idx);
}
/** Apaga as imagens vencidas (só o administrador tem permissão). Devolve quantas apagou. */
export async function purgeExpired(max = 100) {
    const snap = await db.collection(COL_IMG).where('expiresAt', '<', firebase.firestore.Timestamp.fromMillis(Date.now())).limit(max).get();
    let n = 0;
    const jobs = [];
    snap.forEach((d) => { n++; jobs.push(d.ref.delete()); });
    await Promise.all(jobs);
    return n;
}
export const setStatus = (id, status) => db.collection(COL).doc(id).update({ status });
export async function removeFeedback(id, imgCount = 3) {
    await db.collection(COL).doc(id).delete();
    for (let i = 0; i < Math.max(imgCount, MAX_IMAGES); i++) { try { await db.collection(COL_IMG).doc(`${id}_${i}`).delete(); } catch { /* já expirou */ } }
}
export const currentUser = () => auth.currentUser;
export { ms };

// Arquivo: js/services/rankingService.js
// Ranking global de caçadores (Firestore, coleção "ranking_publico"). Participação OPCIONAL (opt-in).
// Só vai para a nuvem um resumo público: apelido, pontuação, contagens e a lista de troféus (sem e-mail).
import { db, auth } from '../firebase.js';
import { computeScore, buildPublicProfile } from '../scoring/scoreEngine.js';
import { analyzeGrindData, getAllGreatOnesUnified } from '../scoring/careerStats.js';
import { buildContext, buildAchievements, achievementPoints } from '../scoring/achievements.js';

const COL = 'ranking_publico';
let cache = { at: 0, rows: null };

export const isOptedIn = (savedData) => !!(savedData && savedData.ranking && savedData.ranking.optIn);
export const getNick = (savedData) => (savedData && savedData.ranking && savedData.ranking.nick) || '';

export function defaultNick(user) {
    const base = (user && (user.displayName || (user.email || '').split('@')[0])) || 'Caçador';
    return String(base).replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 20) || 'Caçador';
}

/** Monta o documento público completo (inclui conquistas). */
export function buildDoc(savedData, nick) {
    const score = computeScore(savedData);
    const grind = analyzeGrindData(savedData.grindSessions);
    const gos = getAllGreatOnesUnified(savedData);
    const ctx = buildContext(savedData, score, grind, gos, { joined: true });
    const ach = buildAchievements(ctx);
    const doc = buildPublicProfile(savedData, nick, score);
    doc.ach = ach.filter((a) => a.done).length;
    doc.achTotal = ach.length;
    doc.achPts = achievementPoints(ach);
    return doc;
}

export async function publishProfile(user, savedData) {
    if (!user || !isOptedIn(savedData)) return false;
    const nick = getNick(savedData) || defaultNick(user);
    const doc = buildDoc(savedData, nick);
    await db.collection(COL).doc(user.uid).set(doc);
    cache = { at: 0, rows: null };
    return doc;
}

/** Chamado a cada salvamento na nuvem (storageService). Nunca lança erro. */
export function publishIfOptedIn(user, savedData) {
    try {
        if (!user || !isOptedIn(savedData)) return;
        publishProfile(user, savedData).catch((e) => console.warn('[Ranking] não foi possível publicar:', e && e.code ? e.code : e));
    } catch (e) { console.warn('[Ranking]', e); }
}

export async function leaveRanking(user) {
    if (!user) return;
    await db.collection(COL).doc(user.uid).delete();
    cache = { at: 0, rows: null };
}

/** Busca os melhores perfis (cache de 60 s). Os filtros são feitos no navegador. */
export async function fetchRanking(force = false) {
    if (!force && cache.rows && Date.now() - cache.at < 60000) return cache.rows;
    const snap = await db.collection(COL).orderBy('score', 'desc').limit(300).get();
    const rows = [];
    snap.forEach((d) => { const v = d.data(); rows.push({ uid: d.id, ...v }); });
    cache = { at: Date.now(), rows };
    return rows;
}

export async function fetchProfile(uid) {
    const d = await db.collection(COL).doc(uid).get();
    if (!d.exists) return null;
    const v = d.data();
    let album = {};
    try { album = JSON.parse(v.albumJson || '{}'); } catch { album = {}; }
    return { uid, ...v, album };
}

export async function myPosition(user) {
    if (!user) return 0;
    try {
        const rows = await fetchRanking();
        const i = rows.findIndex((r) => r.uid === user.uid);
        return i >= 0 ? i + 1 : 0;
    } catch { return 0; }
}

export const currentUser = () => auth.currentUser;

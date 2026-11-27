// Arquivo: js/scoring/careerStats.js
// Estatísticas de carreira (sem DOM): grinds, Great Ones unificados (manual + grind + jogo) e imagens com fallback.
import { items, reservesData } from '../../data/gameData.js';
import { slugify } from '../utils.js';
import { animalName, difficultyMult, listGreatTrophies, BASE_POINTS } from './scoreEngine.js';

const clean = (s) => (s ? String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '') : '');
const CANON = new Map(items.map((n) => [clean(n), slugify(n)]));
/** 'veado-mula' / 'veado_mula' / 'Veado-Mula' -> 'veado_mula' (o slug oficial do álbum). */
export function canonSlug(s) { return CANON.get(clean(s)) || s; }

// ---------------------------------------------------------------- imagens com fallback (.webp -> .png -> ...)
export function animalImgSrcs(slug) {
    const us = canonSlug(slug);
    const plain = us.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return [`animais/${us}.webp`, `animais/${us}.png`, `animais/${plain}.webp`, `animais/${plain}.png`, `animais/${String(slug).replace(/_/g, '-')}.webp`, 'animais/placeholder.webp', 'animais/placeholder.png'];
}
export function furImgSrcs(slug, fur) {
    const us = canonSlug(slug), f = slugify(fur || '');
    return [`animais/pelagens/great_${us}_${f}.webp`, `animais/pelagens/great_${us}_${f}.png`, ...animalImgSrcs(slug)];
}
let chainInstalled = false;
export function installImgChain() {
    if (chainInstalled || typeof document === 'undefined') return;
    chainInstalled = true;
    document.addEventListener('error', (e) => {
        const img = e.target;
        if (!img || img.tagName !== 'IMG' || !img.dataset || !img.dataset.chain) return;
        const list = img.dataset.chain.split('|');
        const i = (parseInt(img.dataset.ci || '0', 10) || 0) + 1;
        if (i >= list.length) { img.removeAttribute('data-chain'); img.style.visibility = 'hidden'; return; }
        img.dataset.ci = String(i);
        img.src = list[i];
    }, true);
}
export function chainImg(srcs, cls = '', alt = '') {
    installImgChain();
    return `<img class="${cls}" alt="${alt.replace(/"/g, '&quot;')}" src="${srcs[0]}" data-chain="${srcs.join('|')}" data-ci="0" loading="lazy">`;
}

// ---------------------------------------------------------------- grinds
export function getGrindDifficulty(kills) {
    if (!kills) return { label: 'INDEFINIDO', class: 'manual' };
    if (kills < 500) return { label: 'MILAGRE', class: 'miracle' };
    if (kills < 1500) return { label: 'SORTE RÁPIDA', class: 'standard' };
    if (kills < 3000) return { label: 'PADRÃO', class: 'standard' };
    return { label: 'PESADELO', class: 'nightmare' };
}

export function calculateGrindRank(kills, diamonds, go) {
    if (go > 0) return 'S';
    if (kills < 50) return 'C';
    const ratio = (diamonds / kills) * 100;
    if (ratio > 1.5) return 'S';
    if (ratio > 1.0) return 'A';
    if (ratio > 0.5) return 'B';
    return 'C';
}

const toTime = (raw) => {
    if (!raw) return 0;
    const n = Number(raw);
    const dt = !isNaN(n) && n > 1e11 ? new Date(n) : new Date(raw);
    return isNaN(dt.getTime()) ? 0 : dt.getTime();
};
export const fmtDate = (t) => (t ? new Date(t).toLocaleDateString('pt-BR') : '—');

export function analyzeGrindData(sessions) {
    const stats = {
        mostKills: { count: 0, animal: '---' }, mostDiamonds: { count: 0, animal: '---' }, mostRares: { count: 0, animal: '---' },
        bestRate: { val: 0, animal: '---' }, totalGrindKills: 0, totalDiamonds: 0, totalRares: 0, totalSupers: 0, totalTrolls: 0, totalGreats: 0,
        allSessions: [], byReserve: {}, rankCount: { S: 0, A: 0, B: 0, C: 0 },
    };
    (sessions || []).forEach((s) => {
        const slug = canonSlug(s.animalSlug);
        const name = animalName(slug);
        const c = s.counts || {};
        const kills = c.total || 0, dias = c.diamonds?.length || 0, rares = c.rares?.length || 0, gos = c.great_ones?.length || 0;
        const supers = c.super_raros?.length || 0, trolls = c.trolls?.length || 0;
        const t = toTime(s.lastUpdate || s.startDate || s.timestamp || s.id);
        const rank = calculateGrindRank(kills, dias, gos);
        const rk = reservesData[s.reserveKey];
        const row = {
            id: s.id, animalName: name, animalSlug: slug, reserveKey: s.reserveKey, reserveName: rk?.name || 'Desconhecida',
            kills, dias, rares, gos, supers, trolls, rank, time: t, date: fmtDate(t), timestamp: s.id,
            rate: kills ? (dias / kills) * 100 : 0, killsPerDiamond: dias ? Math.round(kills / dias) : 0, mult: difficultyMult(slug),
        };
        stats.allSessions.push(row);
        stats.totalGrindKills += kills; stats.totalDiamonds += dias; stats.totalRares += rares; stats.totalSupers += supers; stats.totalTrolls += trolls; stats.totalGreats += gos;
        stats.rankCount[rank]++;
        const br = (stats.byReserve[s.reserveKey] ||= { name: row.reserveName, grinds: 0, kills: 0, dias: 0, gos: 0 });
        br.grinds++; br.kills += kills; br.dias += dias; br.gos += gos;
        if (kills > stats.mostKills.count) stats.mostKills = { count: kills, animal: name };
        if (dias > stats.mostDiamonds.count) stats.mostDiamonds = { count: dias, animal: name };
        if (rares > stats.mostRares.count) stats.mostRares = { count: rares, animal: name };
        if (kills > 50) { const r = (dias / kills) * 100; if (r > stats.bestRate.val) stats.bestRate = { val: r, animal: name }; }
    });
    stats.allSessions.sort((a, b) => b.kills - a.kills);
    return stats;
}

// ---------------------------------------------------------------- Great Ones (manual + grind + dados do jogo)
export function getAllGreatOnesUnified(savedData) {
    const grindMap = new Map();
    (savedData?.grindSessions || []).forEach((s) => {
        (s.counts?.great_ones || []).forEach((go) => {
            grindMap.set(`${canonSlug(s.animalSlug)}_${go.id}`, {
                kills: s.counts.total || 0, diamonds: s.counts.diamonds?.length || 0, rares: s.counts.rares?.length || 0,
                supers: s.counts.super_raros?.length || 0, trolls: s.counts.trolls?.length || 0, reserveKey: s.reserveKey,
            });
        });
    });

    const list = [];
    listGreatTrophies(savedData).forEach(({ slug: rawSlug, fur, trophy }) => {
        const slug = canonSlug(rawSlug);
        const g = grindMap.get(`${slug}_${trophy.id}`);
        const st = trophy.stats || {};
        const manual = (k) => parseInt(st[k], 10) || 0;
        const time = toTime(trophy.date) || (Number(trophy.id) > 1e12 ? toTime(trophy.id) : 0);
        const kills = g ? g.kills : manual('kills');
        // reserva: do grind; senão, só se o animal existir numa única reserva
        let reserveKey = g?.reserveKey || null;
        if (!reserveKey) {
            const rs = Object.entries(reservesData).filter(([, r]) => (r.animals || []).includes(slug)).map(([k]) => k);
            if (rs.length === 1) reserveKey = rs[0];
        }
        const mult = difficultyMult(slug);
        list.push({
            id: trophy.id, animalSlug: slug, animalName: animalName(slug), fur, variation: trophy.variation || '',
            time, date: fmtDate(time),
            source: g ? 'grind' : trophy.fromGame ? 'jogo' : 'manual',
            reserveKey, reserveName: reserveKey ? reservesData[reserveKey]?.name : null, reserveGuess: !g && !!reserveKey,
            kills, diamonds: g ? g.diamonds : manual('diamonds'), rares: g ? g.rares : manual('rares'),
            supers: g ? g.supers : 0, trolls: g ? g.trolls : manual('trolls'),
            gameScore: Number(trophy.gameScore) || 0, gameWeight: Number(trophy.gameWeight) || 0,
            difficulty: getGrindDifficulty(kills), mult, points: Math.round(BASE_POINTS.great * mult),
        });
    });
    return list.sort((a, b) => b.time - a.time || String(b.id).localeCompare(String(a.id)));
}

/** Resumo do Arquivo da Lenda. */
export function summarizeGreats(gos) {
    const valid = gos.filter((g) => g.kills > 0);
    const sorted = [...valid].sort((a, b) => a.kills - b.kills);
    const totalKills = valid.reduce((s, g) => s + g.kills, 0);
    const bySpecies = {}, byReserve = {};
    gos.forEach((g) => {
        bySpecies[g.animalSlug] = (bySpecies[g.animalSlug] || 0) + 1;
        if (g.reserveName) byReserve[g.reserveName] = (byReserve[g.reserveName] || 0) + 1;
    });
    const times = gos.map((g) => g.time).filter(Boolean).sort((a, b) => a - b);
    const topSp = Object.entries(bySpecies).sort((a, b) => b[1] - a[1])[0];
    return {
        total: gos.length, species: Object.keys(bySpecies).length, validCount: valid.length,
        fastest: sorted[0] || null, longest: sorted[sorted.length - 1] || null,
        avg: valid.length ? Math.round(totalKills / valid.length) : 0,
        median: sorted.length ? sorted[Math.floor(sorted.length / 2)].kills : 0,
        totalKills, diamondsOnTheWay: valid.reduce((s, g) => s + g.diamonds, 0), raresOnTheWay: valid.reduce((s, g) => s + g.rares, 0),
        first: times[0] || 0, last: times[times.length - 1] || 0,
        topSpecies: topSp ? { slug: topSp[0], name: animalName(topSp[0]), n: topSp[1] } : null,
        topReserve: Object.entries(byReserve).sort((a, b) => b[1] - a[1])[0] || null,
        points: gos.reduce((s, g) => s + g.points, 0),
        buckets: [
            { label: 'Milagre (< 150)', n: valid.filter((g) => g.kills < 150).length },
            { label: 'Rápido (150–499)', n: valid.filter((g) => g.kills >= 150 && g.kills < 500).length },
            { label: 'Padrão (500–1.499)', n: valid.filter((g) => g.kills >= 500 && g.kills < 1500).length },
            { label: 'Longo (1.500–2.999)', n: valid.filter((g) => g.kills >= 1500 && g.kills < 3000).length },
            { label: 'Pesadelo (3.000+)', n: valid.filter((g) => g.kills >= 3000).length },
        ],
    };
}

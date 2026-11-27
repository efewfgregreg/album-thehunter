// Arquivo: js/scoring/scoreEngine.js
// Motor de pontuação do Álbum (sem DOM). Tudo que está no álbum vale pontos, e cada animal tem um
// MULTIPLICADOR DE DIFICULDADE calculado com os dados reais do jogo (população nas reservas, nível, nº de reservas)
// + um pequeno ajuste manual para os animais que a comunidade sabe que são os mais difíceis de grindar.
import { rareFursData, diamondFursData, greatsFursData, animalHotspotData, reservesData, items } from '../../data/gameData.js';
import { slugify } from '../utils.js';

// ---------------------------------------------------------------- valores base (antes da dificuldade)
export const BASE_POINTS = {
    diamond: 10,      // cada tipo de diamante (1ª vez)
    rare: 40,         // cada pelagem rara
    great: 150,       // cada variação de Great One
    super: 300,       // cada Super Raro (raro + diamante)
};
export const REPEAT_FACTOR = { diamond: 0.2, great: 0.25 };   // troféu repetido do mesmo tipo vale menos
export const GRIND_POINT_PER_KILL = 0.05;                     // esforço de grind (× dificuldade)
export const SPECIES_BONUS = { diamond: 30, rare: 60, great: 400, super: 150 };      // espécie 100% (× dificuldade)
export const RESERVE_BONUS = { diamond: 80, rare: 150, great: 300, super: 250 };     // reserva 100% (fixo)

// Ajuste manual (somado ao multiplicador) – animais famosos por serem os mais difíceis de achar/grindar.
export const HARD_OVERRIDES = {
    'leopardo_das_neves': 0.35,
    'tigre_de_bengala': 0.30,
    'onça_pintada': 0.30,
    'leão': 0.10,
    'jaguatirica': 0.10,
    'urso_de_óculos': 0.10,
    'iaque_selvagem': 0.05,
    'lince_pardo_do_méxico': 0.05,
    'lince_pardo': 0.05,
    'jacaré_açu': 0.05,
};

// ---------------------------------------------------------------- nomes
const NAMES = new Map(items.map((n) => [slugify(n), n]));
export function animalName(slug) {
    return NAMES.get(slug) || String(slug || '').replace(/[_-]/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
}

// ---------------------------------------------------------------- dificuldade
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const diffCache = new Map();
export const DIFFICULTY_INFO = {};

function buildDifficulty(slug) {
    let best = 0, lvl = 0, maxScore = 0, cls = 0, reserves = 0;
    Object.values(animalHotspotData).forEach((r) => {
        const d = r[slug];
        if (!d) return;
        reserves++;
        best = Math.max(best, d.population?.total || 0);
        lvl = Math.max(lvl, parseInt(d.maxLevel, 10) || 0);
        cls = Math.max(cls, parseInt(d.animalClass, 10) || 0);
        maxScore = Math.max(maxScore, parseFloat(d.maxScore) || 0);
    });
    if (!reserves) reserves = Object.values(reservesData).filter((r) => (r.animals || []).includes(slug)).length;
    // 1) população: quanto menor a MAIOR população em qualquer reserva, mais difícil
    const popScore = best ? clamp((420 - best) / 420, 0, 1) : 0.25;
    let m = 1 + 1.4 * Math.pow(popScore, 1.3);
    // 2) nível do animal (mais perspicaz/perigoso)
    m += 0.04 * clamp((lvl - 3) / 3, 0, 2);
    // 3) onde aparece
    if (reserves === 1) m += 0.05;
    else if (reserves >= 5) m -= 0.05;
    // 4) ajuste da comunidade
    m += HARD_OVERRIDES[slug] || 0;
    m = Math.round(clamp(m, 1, 3) * 100) / 100;
    const label = m >= 2.5 ? 'Lendário' : m >= 1.9 ? 'Muito difícil' : m >= 1.5 ? 'Difícil' : m >= 1.2 ? 'Moderado' : 'Comum';
    return { slug, mult: m, label, population: best, level: lvl, cls, reserves, maxScore };
}

export function difficultyOf(slug) {
    let d = diffCache.get(slug);
    if (!d) { d = buildDifficulty(slug); diffCache.set(slug, d); DIFFICULTY_INFO[slug] = d; }
    return d;
}
export const difficultyMult = (slug) => difficultyOf(slug).mult;

/** Lista de todos os animais com a dificuldade (para a tabela de valores). */
export function allDifficulties() {
    return items.map((n) => {
        const slug = slugify(n);
        const d = difficultyOf(slug);
        const maleR = rareFursData[slug]?.macho?.length || 0, femR = rareFursData[slug]?.femea?.length || 0;
        return {
            ...d, name: n,
            rares: maleR + femR,
            diamonds: (diamondFursData[slug]?.macho?.length || 0) + (diamondFursData[slug]?.femea?.length || 0),
            greats: greatsFursData[slug]?.length || 0,
            supers: superTotal(slug),
            pts: {
                diamond: Math.round(BASE_POINTS.diamond * d.mult), rare: Math.round(BASE_POINTS.rare * d.mult),
                great: Math.round(BASE_POINTS.great * d.mult), super: Math.round(BASE_POINTS.super * d.mult),
            },
        };
    }).sort((a, b) => b.mult - a.mult || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------- patentes
export const RANKS = [
    { key: 'novato',   title: 'Novato',         icon: 'fa-shoe-prints', color: '#99aab5', frac: 0 },
    { key: 'rastr',    title: 'Rastreador',     icon: 'fa-compass',     color: '#CD7F32', frac: 0.004 },
    { key: 'pro',      title: 'Caçador Pro',    icon: 'fa-crosshairs',  color: '#C0C0C0', frac: 0.015 },
    { key: 'mestre',   title: 'Mestre da Caça', icon: 'fa-crown',       color: '#FFD700', frac: 0.04 },
    { key: 'lenda',    title: 'Lenda Viva',     icon: 'fa-dragon',      color: '#E040FB', frac: 0.09 },
    { key: 'apex',     title: 'Predador Apex',  icon: 'fa-skull',       color: '#FF5252', frac: 0.18 },
    { key: 'imortal',  title: 'Imortal',        icon: 'fa-infinity',    color: '#00E5FF', frac: 0.32 },
];

export function rankInfo(score, maxPossible) {
    const at = (r) => Math.round((maxPossible || 0) * r.frac);
    let idx = 0;
    RANKS.forEach((r, i) => { if (score >= at(r)) idx = i; });
    const current = { ...RANKS[idx], min: at(RANKS[idx]) };
    const nextR = RANKS[idx + 1];
    const next = nextR ? { ...nextR, min: at(nextR) } : null;
    const pct = next ? clamp((score - current.min) / Math.max(1, next.min - current.min), 0, 1) * 100 : 100;
    return { index: idx, current, next, pct, ladder: RANKS.map((r, i) => ({ ...r, min: at(r), reached: i <= idx })) };
}

// ---------------------------------------------------------------- leitura do álbum
function superTotal(slug) {
    const r = rareFursData[slug], d = diamondFursData[slug];
    if (!r || !d) return 0;
    let t = 0;
    if (r.macho && (d.macho?.length || 0) > 0) t += r.macho.length;
    if (r.femea && (d.femea?.length || 0) > 0) t += r.femea.length;
    return t;
}

/** Quantas vezes cada variação de Great One foi registrada (aceita os dois formatos que o álbum já usou). */
export function greatTrophyMap(savedData, slug) {
    const node = savedData?.greats?.[slug];
    const map = {};
    if (!node) return map;
    if (node.furs) Object.entries(node.furs).forEach(([fur, f]) => { const n = f?.trophies?.length || 0; if (n) map[fur] = (map[fur] || 0) + n; });
    if (Array.isArray(node.trophies)) node.trophies.forEach((t) => { const k = t.furName || t.fur || 'Great One'; map[k] = (map[k] || 0) + 1; });
    return map;
}

/** Todos os Great Ones registrados (lista de troféus), nos dois formatos. */
export function listGreatTrophies(savedData) {
    const out = [];
    Object.entries(savedData?.greats || {}).forEach(([slug, node]) => {
        if (node?.furs) Object.entries(node.furs).forEach(([fur, f]) => (f?.trophies || []).forEach((t) => out.push({ slug, fur, trophy: t })));
        if (Array.isArray(node?.trophies)) node.trophies.forEach((t) => out.push({ slug, fur: t.furName || 'Great One', trophy: t }));
    });
    return out;
}

function diamondQuality(slug, score) {
    const max = difficultyOf(slug).maxScore;
    if (!max || !score) return 0;
    return clamp((score / max - 0.85) / 0.15, 0, 1);   // 0..1 – só os troféus perto do máximo ganham o extra
}

const num = (n) => (Number.isFinite(n) ? n : 0);

// ---------------------------------------------------------------- cálculo principal
export function computeScore(savedData) {
    const d = savedData || {};
    const res = {
        total: 0, maxPossible: 0,
        parts: {
            rares: { n: 0, pts: 0 }, diamonds: { n: 0, dups: 0, pts: 0 }, greats: { n: 0, dups: 0, pts: 0 },
            supers: { n: 0, pts: 0 }, bonus: { pts: 0, list: [] }, grind: { kills: 0, pts: 0 },
        },
        totals: { rares: 0, diamonds: 0, greats: 0, supers: 0 },
        perAnimal: [], speciesDone: { rares: 0, diamonds: 0, greats: 0, supers: 0 }, reservesDone: { rares: 0, diamonds: 0, greats: 0, supers: 0 },
        hardCount: 0, speciesWithTrophy: 0,
    };
    const per = {};
    const slugs = items.map(slugify);
    const resTally = {};   // reserveKey -> {cat:{c,t}}

    slugs.forEach((slug) => {
        const dif = difficultyOf(slug);
        const m = dif.mult;
        const a = { slug, name: animalName(slug), mult: m, label: dif.label, rares: 0, diamonds: 0, greats: 0, supers: 0, pts: 0,
                    tot: { rares: 0, diamonds: 0, greats: 0, supers: 0 } };

        // --- raras
        const rf = rareFursData[slug];
        if (rf) {
            const all = [...(rf.macho || []).map((f) => `Macho ${f}`), ...(rf.femea || []).map((f) => `Fêmea ${f}`)];
            a.tot.rares = all.length;
            const saved = d.pelagens?.[slug] || {};
            a.rares = all.filter((k) => saved[k]).length;
        }
        // --- diamantes
        const df = diamondFursData[slug];
        const dTotal = (df?.macho?.length || 0) + (df?.femea?.length || 0);
        a.tot.diamonds = dTotal;
        const dList = d.diamantes?.[slug] || [];
        const byType = new Map();
        dList.forEach((t) => { const k = t.type; const prev = byType.get(k); if (!prev || num(+t.score) > num(+prev.score)) byType.set(k, t); });
        a.diamonds = Math.min(byType.size, dTotal || byType.size);
        const dDups = Math.max(0, dList.length - byType.size);
        let dQuality = 0;
        byType.forEach((t) => { dQuality += diamondQuality(slug, +t.score); });
        // --- great ones
        const gTotal = greatsFursData[slug]?.length || 0;
        a.tot.greats = gTotal;
        const gMap = greatTrophyMap(d, slug);
        const gKeys = Object.keys(gMap);
        a.greats = gKeys.length;
        const gDups = Object.values(gMap).reduce((s, n) => s + Math.max(0, n - 1), 0);
        // --- super raros
        a.tot.supers = superTotal(slug);
        a.supers = Object.values(d.super_raros?.[slug] || {}).filter(Boolean).length;

        // pontos
        const pD = (a.diamonds * BASE_POINTS.diamond + dDups * BASE_POINTS.diamond * REPEAT_FACTOR.diamond + dQuality * BASE_POINTS.diamond * 0.5) * m;
        const pR = a.rares * BASE_POINTS.rare * m;
        const pG = (a.greats * BASE_POINTS.great + gDups * BASE_POINTS.great * REPEAT_FACTOR.great) * m;
        const pS = a.supers * BASE_POINTS.super * m;
        res.parts.diamonds.n += a.diamonds; res.parts.diamonds.dups += dDups; res.parts.diamonds.pts += pD;
        res.parts.rares.n += a.rares; res.parts.rares.pts += pR;
        res.parts.greats.n += a.greats; res.parts.greats.dups += gDups; res.parts.greats.pts += pG;
        res.parts.supers.n += a.supers; res.parts.supers.pts += pS;
        a.pts = pD + pR + pG + pS;

        // totais possíveis (sem repetições)
        res.totals.rares += a.tot.rares; res.totals.diamonds += dTotal; res.totals.greats += gTotal; res.totals.supers += a.tot.supers;
        res.maxPossible += (dTotal * BASE_POINTS.diamond + a.tot.rares * BASE_POINTS.rare + gTotal * BASE_POINTS.great + a.tot.supers * BASE_POINTS.super) * m;

        // bônus de espécie 100%
        const sp = [['rares', 'rare', 'Raras'], ['diamonds', 'diamond', 'Diamantes'], ['greats', 'great', 'Great Ones'], ['supers', 'super', 'Super Raros']];
        sp.forEach(([k, bk, label]) => {
            if (!a.tot[k]) return;
            const b = SPECIES_BONUS[bk] * m;
            res.maxPossible += b;
            if (a[k] >= a.tot[k]) {
                res.parts.bonus.pts += b; res.speciesDone[k]++;
                res.parts.bonus.list.push({ kind: 'especie', cat: k, label: `${a.name} · ${label} 100%`, pts: Math.round(b) });
            }
        });

        if (a.rares + a.diamonds + a.greats + a.supers > 0) res.speciesWithTrophy++;
        if (m >= 1.9 && a.rares + a.diamonds + a.greats + a.supers > 0) res.hardCount++;
        per[slug] = a;
    });

    // --- bônus de reserva 100%
    Object.entries(reservesData).forEach(([rk, r]) => {
        const t = { rares: [0, 0], diamonds: [0, 0], greats: [0, 0], supers: [0, 0] };
        (r.animals || []).forEach((slug) => {
            const a = per[slug]; if (!a) return;
            ['rares', 'diamonds', 'greats', 'supers'].forEach((k) => { t[k][0] += a[k]; t[k][1] += a.tot[k]; });
        });
        resTally[rk] = t;
        [['rares', 'rare', 'Raras'], ['diamonds', 'diamond', 'Diamantes'], ['greats', 'great', 'Great Ones'], ['supers', 'super', 'Super Raros']].forEach(([k, bk, label]) => {
            if (!t[k][1]) return;
            res.maxPossible += RESERVE_BONUS[bk];
            if (t[k][0] >= t[k][1]) {
                res.parts.bonus.pts += RESERVE_BONUS[bk]; res.reservesDone[k]++;
                res.parts.bonus.list.push({ kind: 'reserva', cat: k, label: `${r.name} · ${label} 100%`, pts: RESERVE_BONUS[bk] });
            }
        });
    });

    // --- esforço de grind
    (d.grindSessions || []).forEach((s) => {
        const kills = s.counts?.total || 0;
        const m = difficultyMult(s.animalSlug);
        res.parts.grind.kills += kills;
        res.parts.grind.pts += kills * GRIND_POINT_PER_KILL * m;
    });

    res.total = Math.round(res.parts.rares.pts + res.parts.diamonds.pts + res.parts.greats.pts + res.parts.supers.pts + res.parts.bonus.pts + res.parts.grind.pts);
    res.maxPossible = Math.round(res.maxPossible);
    Object.keys(res.parts).forEach((k) => { res.parts[k].pts = Math.round(res.parts[k].pts); });
    res.perAnimal = Object.values(per).map((a) => ({ ...a, pts: Math.round(a.pts) })).sort((x, y) => y.pts - x.pts);
    res.byReserve = resTally;
    res.rank = rankInfo(res.total, res.maxPossible);
    res.pctOfMax = res.maxPossible ? (res.total / res.maxPossible) * 100 : 0;
    return res;
}

// ---------------------------------------------------------------- perfil público (ranking global)
/** Resumo compacto que vai para o Firestore (ranking_publico/{uid}). Não contém e-mail nem dados pessoais. */
export function buildPublicProfile(savedData, nick, score = computeScore(savedData)) {
    const d = savedData || {};
    const album = { d: {}, r: {}, s: {}, g: {}, go: [] };
    Object.entries(d.diamantes || {}).forEach(([slug, list]) => {
        const best = {};
        (list || []).forEach((t) => { if (!best[t.type] || (+t.score || 0) > best[t.type]) best[t.type] = +t.score || 0; });
        const keys = Object.keys(best);
        if (keys.length) album.d[slug] = keys.map((k) => [k, Math.round(best[k] * 100) / 100]);
    });
    Object.entries(d.pelagens || {}).forEach(([slug, o]) => { const k = Object.keys(o || {}).filter((x) => o[x]); if (k.length) album.r[slug] = k; });
    Object.entries(d.super_raros || {}).forEach(([slug, o]) => { const k = Object.keys(o || {}).filter((x) => o[x]); if (k.length) album.s[slug] = k; });
    Object.keys(d.greats || {}).forEach((slug) => { const m = greatTrophyMap(d, slug); if (Object.keys(m).length) album.g[slug] = m; });
    listGreatTrophies(d).forEach(({ slug, fur, trophy }) => {
        album.go.push([slug, fur, trophy.variation || '', num(+trophy.stats?.kills), String(trophy.date || (trophy.id ? new Date(+trophy.id).toISOString() : '')).slice(0, 10)]);
    });
    album.go = album.go.slice(0, 120);

    const p = score.parts;
    const kills = p.grind.kills;
    const t = score.totals;
    return {
        v: 2,
        name: String(nick || 'Caçador').slice(0, 24),
        score: score.total,
        rank: score.rank.current.key,
        pct: Math.round(score.pctOfMax * 10) / 10,
        greats: p.greats.n, supers: p.supers.n, rares: p.rares.n, diamonds: p.diamonds.n,
        diamondsAll: p.diamonds.n + p.diamonds.dups,
        kills, grinds: (d.grindSessions || []).length,
        species: score.speciesWithTrophy, hard: score.hardCount,
        doneDiamonds: t.diamonds > 0 && p.diamonds.n >= t.diamonds,
        doneRares: t.rares > 0 && p.rares.n >= t.rares,
        doneSupers: t.supers > 0 && p.supers.n >= t.supers,
        doneGreats: t.greats > 0 && p.greats.n >= t.greats,
        totD: t.diamonds, totR: t.rares, totS: t.supers, totG: t.greats,
        albumJson: JSON.stringify(album),
        updatedAt: Date.now(),
    };
}

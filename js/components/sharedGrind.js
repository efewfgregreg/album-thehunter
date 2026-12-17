// Grind compartilhado (multi-grind): zonas de necessidade do jogo usadas por 2+ espécies NO MESMO PONTO.
//
// Como o jogo guarda (lido no save, 17/12/2026): cada espécie tem as suas zonas (NeedZoneId próprio), mas
// todas são colocadas sobre os mesmos pontos de comida/bebida/descanso da reserva. Duas espécies bebem no
// mesmo lugar quando as zonas delas têm EXATAMENTE a mesma posição (X/Z em metros) e o mesmo tipo.
// Nada de distância aproximada: pontos vizinhos (ex.: 128 m) aparecem só como "perto, mas outro ponto".
//
// Entrada: `zones` = data.zones de hunterDesktop.needZones(reserva) (o mesmo que o mapa já usa):
//   { gameId, x, z, type, species, start, end, groupList: [{ id, n, m, f, a: [[sexo 1/2, nível, great]] }] }
// Nada aqui lê o save nem altera os dados recebidos.

export const NEAR_M = 150;                 // "perto, mas outro ponto": só informação
const KEY_DEC = 2;                         // posição comparada ao centímetro

export const pointKey = (z) => `${z.type}|${Number(z.x).toFixed(KEY_DEC)}|${Number(z.z).toFixed(KEY_DEC)}`;

/* horas em que a zona é usada: [início, fim) em horas inteiras, atravessando a meia-noite se fim < início */
export function hoursOf(start, end) {
    const s = Number(start), e = Number(end), out = new Set();
    if (!Number.isFinite(s) || !Number.isFinite(e) || s === e) { for (let h = 0; h < 24; h++) out.add(h); return out; }
    for (let h = s; h !== e; h = (h + 1) % 24) { out.add(((h % 24) + 24) % 24); if (out.size > 24) break; }
    return out;
}
export function hoursText(set) {
    const hs = [...set].sort((a, b) => a - b);
    if (!hs.length) return '';
    if (hs.length === 24) return '24h';
    // junta em faixas contínuas (inclusive atravessando a meia-noite)
    const runs = []; let a = hs[0], b = hs[0];
    for (let i = 1; i < hs.length; i++) { if (hs[i] === b + 1) b = hs[i]; else { runs.push([a, b]); a = b = hs[i]; } }
    runs.push([a, b]);
    if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === 23) { const l = runs.pop(); runs[0] = [l[0], runs[0][1]]; }
    return runs.map(([x, y]) => `${String(x).padStart(2, '0')}h–${String((y + 1) % 24).padStart(2, '0')}h`).join(', ');
}

/* tudo o que interessa de UMA espécie num ponto (pode haver mais de uma zona dela no mesmo ponto) */
export function speciesAt(zs) {
    const groups = new Map();
    zs.forEach((z) => (z.groupList || []).forEach((g) => { if (!groups.has(g.id)) groups.set(g.id, g); }));
    const list = [...groups.values()];
    const animals = list.flatMap((g) => (g.a || []).map((a) => ({ sex: a[0] === 1 ? 'm' : 'f', lv: a[1] || 0, great: !!a[2] })));
    // quando o save não trouxe os animais um a um (versão antiga), usa as contagens do grupo
    const m = list.reduce((s, g) => s + (g.m || 0), 0), f = list.reduce((s, g) => s + (g.f || 0), 0);
    const tally = (sex) => { const t = {}; animals.filter((x) => x.sex === sex).forEach((x) => { const k = x.great ? 10 : x.lv; t[k] = (t[k] || 0) + 1; }); return t; };
    const solos = list.filter((g) => g.n === 1);
    const herds = list.filter((g) => g.n >= 2).sort((a, b) => b.n - a.n);
    const hours = new Set(); zs.forEach((z) => hoursOf(z.start, z.end).forEach((h) => hours.add(h)));
    const greatM = animals.filter((x) => x.sex === 'm' && x.great).length;
    const malesHuntable = m - greatM;                      // Great One não conta como macho para abater
    const bestM = animals.filter((x) => x.sex === 'm' && !x.great).reduce((b, x) => Math.max(b, x.lv), 0);
    return {
        zones: zs, groups: list, total: m + f, m, f, malesHuntable, greatM, bestM,
        lvM: tally('m'), lvF: tally('f'),
        solosM: solos.filter((g) => g.m).length, solosF: solos.filter((g) => !g.m).length,
        herds: herds.map((g) => ({ n: g.n, m: g.m, f: g.f })),
        hours, onlyFemales: m === 0 && f > 0, oneSoloMale: m === 1 && solos.some((g) => g.m),
        hasLevels: animals.length > 0,
    };
}

/* índice: ponto exato -> espécies que usam o ponto. Feito uma vez por leitura do save. */
export function buildIndex(zones, canon) {
    const byKey = new Map();
    for (const z of zones || []) {
        if (!z || !z.species || z.x == null || z.z == null) continue;      // zona sem grupo vivo: sem espécie
        const sp = canon ? canon(z.species) : z.species;
        const k = pointKey(z);
        let p = byKey.get(k);
        if (!p) { p = { key: k, type: z.type, x: z.x, z: z.z, ref: z, bySp: new Map() }; byKey.set(k, p); }
        if (!p.bySp.has(sp)) p.bySp.set(sp, []);
        p.bySp.get(sp).push(z);
    }
    return byKey;
}

/* espécies (com zonas daquele tipo) e em quantos pontos cada uma divide com a principal */
export function speciesOverview(index, main, type = 'drink') {
    const out = new Map();
    for (const p of index.values()) {
        if (p.type !== type) continue;
        for (const sp of p.bySp.keys()) {
            const o = out.get(sp) || { slug: sp, points: 0, withMain: 0 };
            o.points++; if (sp !== main && p.bySp.has(main)) o.withMain++;
            out.set(sp, o);
        }
    }
    return [...out.values()];
}

/* classificação com critérios à mostra (nada é inventado: só machos, sexos, níveis e horários do save) */
export const RATING = {
    excellent: { label: 'Excelente oportunidade', short: 'Excelente', color: '#2ecc71' },
    good: { label: 'Boa oportunidade', short: 'Boa', color: '#9ccc65' },
    limited: { label: 'Oportunidade limitada', short: 'Limitada', color: '#ffb02e' },
    no: { label: 'Não recomendada para grind', short: 'Não recomendada', color: '#ff6b6b' },
};
export const RATING_RULES = [
    'Excelente: 2 ou mais espécies com 2+ machos (sem contar Great One) e horários que se cruzam.',
    'Boa: 2 ou mais espécies com 2+ machos em horários diferentes, ou 1 espécie com 2+ machos e outra com 1 macho no mesmo horário.',
    'Limitada: pelo menos 2 espécies têm macho, mas pouco (1 macho) ou sem horário em comum.',
    'Não recomendada: só uma espécie (ou nenhuma) tem macho aqui.',
];
export function rate(info) {
    const sps = [...info.values()];
    const strong = sps.filter((s) => s.malesHuntable >= 2), weak = sps.filter((s) => s.malesHuntable === 1);
    const withM = strong.concat(weak);
    const common = (list) => list.reduce((acc, s) => acc == null ? new Set(s.hours) : new Set([...acc].filter((h) => s.hours.has(h))), null) || new Set();
    const strongCommon = common(strong), allCommon = common(withM);
    const reasons = [];
    sps.forEach((s) => {
        if (s.onlyFemales) reasons.push({ sp: s, t: 'só fêmeas aqui' });
        else if (s.oneSoloMale) reasons.push({ sp: s, t: 'só 1 macho solo' });
        else if (s.malesHuntable === 1) reasons.push({ sp: s, t: 'só 1 macho' });
        else if (s.malesHuntable === 0 && s.greatM) reasons.push({ sp: s, t: 'o único macho é Great One' });
    });
    let level;
    if (strong.length >= 2 && strongCommon.size) level = 'excellent';
    else if (strong.length >= 2 || (strong.length >= 1 && weak.length >= 1 && allCommon.size)) level = 'good';
    else if (withM.length >= 2) level = 'limited';
    else level = 'no';
    return { level, strong: strong.length, weak: weak.length, withMales: withM.length, common: allCommon, strongCommon, reasons };
}

/* pontos compartilhados entre a principal e as espécies ligadas */
export function sharedPoints(index, main, extras, type = 'drink') {
    const on = new Set([main, ...extras]);
    const out = [];
    for (const p of index.values()) {
        if (p.type !== type || !p.bySp.has(main)) continue;
        const sp = [...p.bySp.keys()].filter((s) => on.has(s));
        if (sp.length < 2) continue;
        const info = new Map(sp.map((s) => [s, speciesAt(p.bySp.get(s))]));
        const total = [...info.values()].reduce((a, s) => a + s.total, 0);
        out.push({ key: p.key, x: p.x, z: p.z, ref: p.ref, n: sp.length, species: sp, info, total, rating: rate(info) });
    }
    return out;
}

/* pontos de outras espécies ligadas perto deste (não é o mesmo ponto) */
export function nearOthers(index, point, species, type = 'drink', maxM = NEAR_M) {
    const out = [];
    for (const p of index.values()) {
        if (p.type !== type || p.key === point.key) continue;
        const d = Math.hypot(p.x - point.x, p.z - point.z);
        if (d > maxM) continue;
        for (const sp of p.bySp.keys()) if (species.includes(sp)) out.push({ sp, d: Math.round(d) });
    }
    const best = new Map();
    out.forEach((o) => { if (!best.has(o.sp) || best.get(o.sp) > o.d) best.set(o.sp, o.d); });
    return [...best.entries()].map(([sp, d]) => ({ sp, d })).sort((a, b) => a.d - b.d);
}

/* filtros (todos juntos). Não mexe nos pontos. */
export function filterPoints(points, f) {
    const ord = { excellent: 0, good: 1, limited: 2, no: 3 };
    let out = points.filter((p) => {
        if (p.n === 2 && f.d2 === false) return false;
        if (p.n === 3 && f.d3 === false) return false;
        if (p.n >= 4 && f.d4 === false) return false;
        if (f.must && !p.species.includes(f.must)) return false;
        if (f.males && [...p.info.values()].some((s) => s.malesHuntable === 0)) return false;
        if (f.lv && [...p.info.values()].filter((s) => s.bestM >= f.lv).length < 2) return false;
        if (f.minAnimals && p.total < f.minAnimals) return false;
        if (f.hideBad && p.rating.level === 'no') return false;
        return true;
    });
    out = out.slice().sort(f.sort === 'animals'
        ? (a, b) => b.total - a.total || b.n - a.n
        : (a, b) => ord[a.rating.level] - ord[b.rating.level] || b.n - a.n || b.total - a.total);
    return out;
}

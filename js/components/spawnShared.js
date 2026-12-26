// =================================================================
// Áreas de spawn (spawn trap): dados e desenho compartilhados entre
// o Mapa Tático (TacticalMap.js) e a aba "Hotspot e Spawn Trap" (reservas).
// =================================================================

// Mapa oficial do jogo: cobre uma célula de 16384 m do mundo. [X, Z] do canto superior esquerdo de cada reserva (índice do save).
export const GAME_CELL = 16384;
// Peru (21): ainda sem mapa oficial; a imagem do álbum (mapas/intisuyu_peru_mapa.jpg, 800x600) foi alinhada ao mundo do jogo por correspondência de imagem.
export const PERU_XFORM = (x, z) => ({ x: (0.0739 * (x - 2450) - 23.04) / 8, y: (0.0739 * (z + 13500) - 92.31) / 6 });
export const GAME_ORIGIN = { 0: [-16384, 0], 1: [0, 0], 2: [-16384, -16384], 3: [0, -16384], 4: [-16384, 0], 6: [-16384, -16384], 8: [-16384, 0], 9: [-13002, -17170], 10: [0, 0], 11: [-16384, 0], 12: [0, 0], 13: [-16384, 0], 14: [0, 0], 16: [-16384, -16384], 17: [-16384, -4096], 18: [0, -16384], 19: [0, 0], 20: [0, -16384], 22: [-16384, 0] };   // 22 = Texas (conferido 08/12 com os pontos de água)
// chave da reserva no álbum -> índice da reserva no save do jogo
export const GAME_RESERVE_INDEX = { hirschfelden: 0, layton_lake: 1, medved_taiga: 2, vurhonga_savanna: 3, parque_fernando: 4, yukon_valley: 6, cuatro_colinas: 8, silver_ridge_peaks: 9, te_awaroa: 10, rancho_del_arroyo: 11, mississippi_acres: 12, revontuli_coast: 13, new_england_mountains: 14, emerald_coast: 16, sundarpatan: 17, salzwiesen: 18, askiy_ridge: 19, torr_nan_sithean: 20, intisuyu_peru: 21, goodnight_ranch: 22 };

// pontos onde as zonas podem nascer (comida / bebida / descanso)
export const SP_PTS = { f: { label: 'Comida', col: '#4caf50' }, d: { label: 'Bebida', col: '#00bcd4' }, r: { label: 'Descanso', col: '#ff9800' } };
// cor de cada área (pelo número da área): a mesma em todo o app
export const spColor = (n) => `hsl(${(n * 47) % 360},85%,58%)`;

const _cache = new Map();
/** Lê data/spawn/reserve_N.json (áreas e regras do jogo). Guarda em memória. */
export async function loadSpawnStatic(idx) {
    if (idx == null) return null;
    if (_cache.has(idx)) return _cache.get(idx);
    const p = fetch(`data/spawn/reserve_${idx}.json`, { cache: 'force-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    _cache.set(idx, p);
    return p;
}

/** Posição em % na imagem do mapa: mapa oficial (todas) ou mapa do álbum (Peru). */
export function worldToMapPct(idx, useGameMap) {
    const go = GAME_ORIGIN[idx];
    if (useGameMap && go) return (x, z) => ({ x: (x - go[0]) / GAME_CELL * 100, y: (z - go[1]) / GAME_CELL * 100 });
    if (idx === 21) return (x, z) => PERU_XFORM(x, z);
    return null;
}

/**
 * Desenha as áreas de uma espécie num canvas 1024x1024 que cobre a grade do arquivo (st.origin, st.tile * st.grid).
 * opts: { areas: bool (cores + contorno), alpha: 0..1, pts: {f,d,r} (pontos exatos), traps: [k...], ring: bool, selected: k }
 * Devolve o mapa de dono de cada célula (para clique dentro de uma área).
 */
export function paintSpawnAreas(g, st, s, opts = {}) {
    const T = 4, own = new Int16Array(256 * 256).fill(-1);
    s.areas.forEach((ar, i) => ar.runs.forEach(([y, x0, x1]) => { for (let x = x0; x <= x1; x++) own[y * 256 + x] = i; }));
    const edges = (test, w, col) => {
        g.fillStyle = col;
        for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
            const v = own[y * 256 + x]; if (v < 0 || !test(v)) continue;
            if (x === 255 || own[y * 256 + x + 1] !== v) g.fillRect(x * T + T - w, y * T, w, T);
            if (x === 0 || own[y * 256 + x - 1] !== v) g.fillRect(x * T, y * T, w, T);
            if (y === 255 || own[(y + 1) * 256 + x] !== v) g.fillRect(x * T, y * T + T - w, T, w);
            if (y === 0 || own[(y - 1) * 256 + x] !== v) g.fillRect(x * T, y * T, T, w);
        }
    };
    if (opts.areas !== false) {
        g.globalAlpha = opts.alpha != null ? opts.alpha : 0.3;
        s.areas.forEach((ar) => { g.fillStyle = spColor(ar.n); ar.runs.forEach(([y, x0, x1]) => g.fillRect(x0 * T, y * T, (x1 - x0 + 1) * T, T)); });
        g.globalAlpha = 0.95; edges(() => true, 1, '#0b0d10');
    }
    // pontos exatos de comida / bebida / descanso do jogo
    const o = st.origin, px = (wx) => (wx - o[0]) / st.tile * T, pz = (wz) => (wz - o[1]) / st.tile * T, pts = opts.pts || {};
    g.globalAlpha = 1;
    [['pr', 'r'], ['pf', 'f'], ['pd', 'd']].forEach(([k, t]) => {
        if (!pts[t]) return;
        g.fillStyle = SP_PTS[t].col; g.strokeStyle = '#0b0d10'; g.lineWidth = 1;
        s.areas.forEach((ar) => (ar[k] || []).forEach(([wx, wz]) => { g.beginPath(); g.arc(px(wx), pz(wz), t === 'd' ? 3.2 : 2.2, 0, 6.2832); g.fill(); g.stroke(); }));
    });
    // spawn trap escolhida: contorno dourado + círculo de 512 m (dentro dele o jogo não repõe a área)
    const TR = opts.areas !== false ? (opts.traps || []) : [];
    if (TR.length) {
        const ti = new Set(s.areas.map((a, i) => (TR.includes(a.k) ? i : -1)).filter((i) => i >= 0));
        g.globalAlpha = 1; edges((v) => ti.has(v), 2, '#ffd24a');
        if (opts.ring !== false) {
            const R = 512 / st.tile * T;
            g.setLineDash([6, 4]); g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,210,74,.95)'; g.fillStyle = 'rgba(255,210,74,.06)';
            s.areas.filter((a) => TR.includes(a.k)).forEach((a) => { g.beginPath(); g.arc(px(a.c[0]), pz(a.c[1]), R, 0, 6.2832); g.fill(); g.stroke(); });
            g.setLineDash([]);
        }
    }
    return own;
}

/**
 * REGRA DE CONTAGEM (a mesma em todo o app):
 *   rebanho = grupo do jogo com 2 ou mais animais  -> conta como 1 grupo
 *   solo    = grupo do jogo com 1 animal           -> conta como 1 solo, NUNCA como grupo
 * gs: lista de grupos do save no formato [tamanho, machos, fêmeas] (leitura das áreas de spawn).
 */
export function herdSolo(gs) {
    // 4º valor (app 1.0.17+): 1 = o grupo já foi localizado (tem pelo menos 1 zona descoberta). Sem ele: known = false.
    const r = { herds: 0, solos: 0, herdM: 0, herdF: 0, soloM: 0, soloF: 0, herdsFound: 0, solosFound: 0, known: false };
    (gs || []).forEach(([n, m, f, seen]) => {
        if (seen !== undefined) r.known = true;
        if (n >= 2) { r.herds++; r.herdM += m || 0; r.herdF += f || 0; if (seen) r.herdsFound++; }
        else if (n === 1) { r.solos++; r.soloM += m || 0; r.soloF += f || 0; if (seen) r.solosFound++; }
    });
    r.allFound = r.known && r.herds + r.solos > 0 && r.herdsFound === r.herds && r.solosFound === r.solos;
    return r;
}
/** Texto "reb · solos" de uma área. Com a informação de localizados: "3/4 reb · 1/3 solos" e ✓ quando achou tudo. */
export function herdSoloLabel(hs, bold) {
    const B = (x) => (bold ? `<b>${x}</b>` : `${x}`);
    const sl = (n) => `solo${n === 1 ? '' : 's'}`;
    if (!hs.known) return `${B(hs.herds)} reb · ${B(hs.solos)} ${sl(hs.solos)}`;
    const part = (f, t) => `<span class="${f >= t ? 'hf-ok' : 'hf-no'}">${B(f)}/${t}</span>`;
    return `${part(hs.herdsFound, hs.herds)} reb · ${part(hs.solosFound, hs.solos)} ${sl(hs.solos)}`
        + (hs.allFound ? ` <span class="hf-all" title="Todos os rebanhos e solos desta área já foram localizados">✓</span>` : '');
}
/** Mesma regra para o resumo por tamanho do save (needZones: bySize[n] = {groups, complete, partial, none}). */
export function herdSoloFromSizes(bySize) {
    const r = { herds: 0, herdsFound: 0, solos: 0, solosFound: 0 };
    Object.entries(bySize || {}).forEach(([n, b]) => { const found = (b.complete || 0) + (b.partial || 0); if (+n >= 2) { r.herds += b.groups || 0; r.herdsFound += found; } else { r.solos += b.groups || 0; r.solosFound += found; } });
    return r;
}

/** Número da área como etiqueta (HTML) — mesmo visual no Mapa Tático e na aba de reservas. */
export const spNumBadge = (ar, extraCls = '') => `<span class="sp-num${extraCls ? ' ' + extraCls : ''}" style="--c:${spColor(ar.n)}">${ar.n}</span>`;
/** Número da área + rebanhos e solos dela (quando há leitura do save). pos = {x, y} em %. */
export const spAreaTag = (ar, pos, gs) => {
    const hs = gs ? herdSolo(gs) : null;
    return `<div class="sp-tag" style="left:${pos.x}%;top:${pos.y}%;--c:${spColor(ar.n)}"><span class="sp-num">${ar.n}</span>${hs ? `<span class="sp-hs" title="${hs.known ? 'localizados / total' : ''}">${herdSoloLabel(hs, true)}</span>` : ''}</div>`;
};
export const SP_NUM_CSS = `.sp-num{position:absolute;transform:translate(-50%,-50%);min-width:22px;height:22px;padding:0 5px;border-radius:11px;display:inline-flex;align-items:center;justify-content:center;
    font:800 .72rem/1 Montserrat,Arial,sans-serif;color:#0b0d10;background:var(--c);border:2px solid rgba(11,13,16,.9);box-shadow:0 1px 4px rgba(0,0,0,.6);pointer-events:none;white-space:nowrap;z-index:3}
    .sp-tag{position:absolute;transform:translate(-50%,-50%) scale(var(--inv,1));display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none;z-index:3}
    .sp-tag .sp-num{position:static;transform:none}
    .sp-hs{font:700 .62rem/1 Montserrat,Arial,sans-serif;color:#fff;background:rgba(11,13,16,.85);border:1px solid var(--c);border-radius:6px;padding:3px 5px;white-space:nowrap}
    .sp-hs b{color:var(--c);font-weight:800}
    .hf-ok,.hf-ok b{color:#7dffb0!important}
    .hf-no{color:#ffb3b3}
    .hf-run{color:#ffb86b;font-weight:800;margin-left:2px}
    .hf-all{display:inline-flex;align-items:center;justify-content:center;min-width:14px;height:14px;padding:0 3px;border-radius:7px;background:#2ecc71;color:#0b0d10;font-weight:900;font-size:.62rem;line-height:1}`;

// =================================================================
// ARQUIVO: js/components/SpawnTrapGallery.js
// Aba "Spawn Traps" dentro de cada reserva (seção Hotspot e Spawn Trap):
// escolhe o animal, vê as áreas de spawn numeradas no mapa oficial e a lista das áreas.
// Os dados são os mesmos do Mapa Tático (data/spawn/reserve_N.json) e o desenho é o mesmo (spawnShared.js).
// =================================================================
import { items } from '../../data/gameData.js';
import { slugify } from '../utils.js';
import { GAME_RESERVE_INDEX, GAME_ORIGIN, SP_PTS, spColor, loadSpawnStatic, worldToMapPct, paintSpawnAreas, spAreaTag, herdSolo, SP_NUM_CSS } from './spawnShared.js';

const cl = (s) => (s ? String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '') : '');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nameOfSlug = (slug) => items.find((it) => cl(slugify(it)) === cl(slug)) || String(slug || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const num = (v) => String(v).replace('.', ',');

function injectStyles() {
    if (document.getElementById('stg-styles')) return;
    const st = document.createElement('style'); st.id = 'stg-styles';
    st.textContent = `
    .stg{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;align-items:start}
    @media(max-width:980px){.stg{grid-template-columns:minmax(0,1fr)}}
    .stg-sp{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}
    .stg-sp button{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:20px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#cfd6dd;font:700 .78rem Montserrat,sans-serif;cursor:pointer}
    .stg-sp button.on{background:rgba(0,188,212,.18);border-color:#00bcd4;color:#fff}
    .stg-sp button .go{font:800 .58rem/1 Montserrat,sans-serif;padding:3px 5px;border-radius:5px;background:#ffd24a;color:#1a1a1a}
    .stg-map{position:relative;border-radius:14px;overflow:hidden;background:#0b0d10;border:1px solid rgba(255,255,255,.1);touch-action:none;cursor:grab;user-select:none}
    .stg-map.drag{cursor:grabbing}
    .stg-in{position:absolute;left:0;top:0;width:100%;transform-origin:0 0}
    .stg-in img{display:block;width:100%;height:auto;pointer-events:none}
    .stg-in canvas{position:absolute;image-rendering:pixelated;pointer-events:none}
    .stg-lb{position:absolute;inset:0;pointer-events:none}
    ${SP_NUM_CSS}
    .stg-lb .sp-tag{transform:translate(-50%,-50%) scale(var(--inv,1))}
    .stg-zoom{position:absolute;right:10px;bottom:10px;display:flex;flex-direction:column;gap:6px;z-index:5}
    .stg-zoom button{width:34px;height:34px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:rgba(10,12,16,.85);color:#fff;font-size:1.1rem;cursor:pointer}
    .stg-side{display:flex;flex-direction:column;gap:12px}
    .stg-card{background:#121519;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:14px}
    .stg-card h4{margin:0 0 10px;font:800 .78rem Montserrat,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#cfd6dd;display:flex;align-items:center;gap:8px}
    .stg-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
    .stg-tiles div{background:rgba(255,255,255,.05);border-radius:10px;padding:8px;text-align:center}
    .stg-tiles b{display:block;font:800 1.15rem/1.1 Montserrat,sans-serif;color:#fff}.stg-tiles span{font:700 .6rem Montserrat,sans-serif;color:#8b94a0;text-transform:uppercase}
    .stg-sws{display:flex;flex-wrap:wrap;gap:6px}
    .stg-sws button{flex:1 1 auto;padding:7px 8px;border-radius:9px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#8b94a0;font:700 .72rem Montserrat,sans-serif;cursor:pointer}
    .stg-sws button.on{color:#fff;border-color:var(--c,#00bcd4);background:color-mix(in srgb,var(--c,#00bcd4) 18%,transparent)}
    .stg-lbl{font:800 .62rem Montserrat,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#7f8a96;margin:10px 0 6px;display:flex;justify-content:space-between}
    .stg-tab{width:100%;border-collapse:collapse;font:600 .76rem Montserrat,sans-serif;color:#cfd6dd}
    .stg-tab th{font:800 .6rem Montserrat,sans-serif;color:#7f8a96;text-transform:uppercase;text-align:right;padding:4px}.stg-tab th:first-child{text-align:left}
    .stg-tab td{padding:5px 4px;border-top:1px solid rgba(255,255,255,.06);text-align:right}.stg-tab td:first-child{text-align:left}
    .stg-tab tr{cursor:pointer}.stg-tab tr.on td{background:rgba(0,188,212,.12)}
    .stg-tab .n{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:20px;border-radius:10px;font:800 .68rem/1 Montserrat,sans-serif;color:#0b0d10}
    .stg-note{font:500 .72rem/1.45 Montserrat,sans-serif;color:#8b94a0;margin-top:8px}
    .stg-empty{padding:28px;text-align:center;color:#8b94a0;font:600 .85rem Montserrat,sans-serif}`;
    document.head.appendChild(st);
}

/**
 * @param {HTMLElement} container
 * @param {string} reserveKey  chave da reserva no álbum (ex.: goodnight_ranch)
 * @param {string} [startSlug] animal que abre selecionado
 */
export async function renderSpawnTraps(container, reserveKey, startSlug) {
    injectStyles();
    const idx = GAME_RESERVE_INDEX[reserveKey];
    container.innerHTML = '<div class="stg-empty">Carregando áreas de spawn…</div>';
    const st = await loadSpawnStatic(idx);
    // no app de PC: lê o save para saber rebanhos e solos de cada área agora (no site só há os dados fixos do jogo)
    let live = null;
    try { const d = window.hunterDesktop; if (d && typeof d.spawnAreas === 'function') { const r = await d.spawnAreas(idx, { static: false }); live = r && r.ok !== false ? r.live : null; } } catch (e) { live = null; }
    if (!container.isConnected) return;
    const nowOf = (s, ar) => { const L = live && live.species && live.species[s.key]; return L ? (L.areas[String(ar.k | 0)] || { a: 0, m: 0, f: 0, gs: [] }) : null; };
    const species = (st && Array.isArray(st.species) ? st.species : []).filter((s) => s.def && s.def.total > 0 && s.used !== false && s.areas && s.areas.length)
        .map((s) => ({ s, name: nameOfSlug(s.slug || s.key) })).sort((a, b) => a.name.localeCompare(b.name, 'pt'));
    if (!species.length) { container.innerHTML = '<div class="stg-empty">Ainda não há áreas de spawn para esta reserva.</div>'; return; }

    const useGame = !!GAME_ORIGIN[idx];
    const xf = worldToMapPct(idx, useGame);
    const mapUrl = useGame ? `mapas/oficial/map_reserve_${idx}.jpg` : `mapas/${String(reserveKey).toLowerCase().replace(/[\s-]/g, '_')}_mapa.jpg`;
    const S = { cur: (species.find((x) => cl(x.s.slug) === cl(startSlug) || cl(x.s.key) === cl(startSlug)) || species[0]), areas: true, pts: { f: false, d: false, r: false }, alpha: 0.35, sel: null, z: 1, x: 0, y: 0 };

    container.innerHTML = `<div class="stg">
        <div class="stg-sp">${species.map((x, i) => `<button data-i="${i}" class="${x === S.cur ? 'on' : ''}">${esc(x.name)}${x.s.def.great_ones_limit ? '<span class="go">GO</span>' : ''}</button>`).join('')}</div>
        <div class="stg-map"><div class="stg-in"><img src="${mapUrl}" alt="Mapa"><canvas width="1024" height="1024"></canvas><div class="stg-lb"></div></div>
          <div class="stg-zoom"><button data-z="1" title="Aproximar">+</button><button data-z="-1" title="Afastar">−</button><button data-z="0" title="Enquadrar as áreas">⤢</button></div></div>
        <div class="stg-side"></div></div>`;
    const mapEl = container.querySelector('.stg-map'), inner = container.querySelector('.stg-in'), img = inner.querySelector('img'), cv = inner.querySelector('canvas'), lb = inner.querySelector('.stg-lb'), side = container.querySelector('.stg-side');

    // ---- zoom e arrasto: tudo dentro de .stg-in se move junto (o número fica preso à área)
    const zMin = () => Math.min(1, mapEl.clientHeight / Math.max(1, inner.offsetHeight));
    const apply = () => {
        const w = mapEl.clientWidth, h = mapEl.clientHeight, iw = w * S.z, ih = inner.offsetHeight * S.z;
        // mapa menor que a janela: centraliza; maior: não deixa sair da borda
        S.x = iw <= w ? (w - iw) / 2 : Math.min(0, Math.max(w - iw, S.x));
        S.y = ih <= h ? (h - ih) / 2 : Math.min(0, Math.max(h - ih, S.y));
        inner.style.transform = `translate(${S.x}px,${S.y}px) scale(${S.z})`; lb.style.setProperty('--inv', 1 / S.z);
    };
    const zoomAt = (f, cx, cy) => { const nz = Math.min(8, Math.max(zMin(), S.z * f)); S.x = cx - (cx - S.x) * (nz / S.z); S.y = cy - (cy - S.y) * (nz / S.z); S.z = nz; apply(); };
    const sizeMap = () => { mapEl.style.height = Math.round(Math.min(mapEl.clientWidth * (img.naturalHeight / Math.max(1, img.naturalWidth) || 1), Math.max(340, window.innerHeight - 240))) + 'px'; };
    const fitAll = () => { S.z = zMin(); S.x = 0; S.y = 0; apply(); };
    // abre já enquadrado nas áreas do animal escolhido
    const fitAreas = () => {
        if (!xf || !inner.offsetHeight) return fitAll();
        const o = st.origin; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        S.cur.s.areas.forEach((ar) => ar.runs.forEach(([y, a, b]) => [[a, y], [b + 1, y + 1]].forEach(([gx, gy]) => { const p = xf(o[0] + gx * st.tile, o[1] + gy * st.tile); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); })));
        const W = mapEl.clientWidth, H = mapEl.clientHeight, IW = W, IH = inner.offsetHeight;
        const bw = (x1 - x0) / 100 * IW, bh = (y1 - y0) / 100 * IH, cx = (x0 + x1) / 200 * IW, cy = (y0 + y1) / 200 * IH;
        S.z = Math.min(8, Math.max(zMin(), Math.min(W / (bw * 1.15), H / (bh * 1.15))));
        S.x = W / 2 - cx * S.z; S.y = H / 2 - cy * S.z; apply();
    };
    const onImg = () => { sizeMap(); fitAreas(); };
    img.onload = onImg; if (img.complete && img.naturalWidth) onImg();
    mapEl.addEventListener('wheel', (e) => { e.preventDefault(); const r = mapEl.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    let drag = null;
    mapEl.addEventListener('pointerdown', (e) => { if (e.target.closest('.stg-zoom')) return; drag = { x: e.clientX - S.x, y: e.clientY - S.y }; mapEl.classList.add('drag'); mapEl.setPointerCapture(e.pointerId); });
    mapEl.addEventListener('pointermove', (e) => { if (!drag) return; S.x = e.clientX - drag.x; S.y = e.clientY - drag.y; apply(); });
    const end = () => { drag = null; mapEl.classList.remove('drag'); };
    mapEl.addEventListener('pointerup', end); mapEl.addEventListener('pointercancel', end);
    container.querySelector('.stg-zoom').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const z = +b.dataset.z; if (!z) return fitAreas(); zoomAt(z > 0 ? 1.4 : 1 / 1.4, mapEl.clientWidth / 2, mapEl.clientHeight / 2); });

    const draw = () => {
        const s = S.cur.s, g = cv.getContext('2d'); g.clearRect(0, 0, 1024, 1024); lb.innerHTML = '';
        if (!xf) { cv.style.display = 'none'; return; }
        const o = st.origin, side_ = st.tile * st.grid, p0 = xf(o[0], o[1]), p1 = xf(o[0] + side_, o[1] + side_);
        Object.assign(cv.style, { display: 'block', left: p0.x + '%', top: p0.y + '%', width: (p1.x - p0.x) + '%', height: (p1.y - p0.y) + '%' });
        paintSpawnAreas(g, st, s, { areas: S.areas, alpha: S.alpha, pts: S.pts, traps: S.sel != null ? [S.sel] : [], ring: false });
        if (S.areas) lb.innerHTML = s.areas.map((ar) => { const n = nowOf(s, ar); return spAreaTag(ar, xf(ar.c[0], ar.c[1]), n ? n.gs : null); }).join('');
    };
    const renderSide = () => {
        const s = S.cur.s, df = s.def, G = df.grupos || [], multi = G.filter((g) => g.max > 1);
        const perArea = Math.round(df.total / s.areas.length);
        const hasLive = !!(live && live.species && live.species[s.key]);
        const tot = hasLive ? herdSolo(s.areas.flatMap((ar) => nowOf(s, ar).gs || [])) : null;
        const sw = (k, on, label, c) => `<button class="${on ? 'on' : ''}" data-sw="${k}" style="--c:${c || '#00bcd4'}">${label}</button>`;
        side.innerHTML = `<div class="stg-card"><h4>${esc(S.cur.name)}${df.great_ones_limit ? '<span style="font:800 .58rem/1 Montserrat;padding:3px 6px;border-radius:5px;background:#ffd24a;color:#1a1a1a">GREAT ONE</span>' : ''}</h4>
            <div class="stg-tiles"><div><b>${s.areas.length}</b><span>áreas</span></div><div><b>${df.total}</b><span>animais no jogo</span></div><div><b>~${perArea}</b><span>por área</span></div></div>
            ${tot ? `<div class="stg-tiles" style="grid-template-columns:1fr 1fr;margin-top:6px"><div><b style="color:#7dffb0">${tot.herds}</b><span>rebanhos agora</span></div><div><b style="color:#9ecbff">${tot.solos}</b><span>solos agora</span></div></div>` : ''}
            <div class="stg-note">${multi.length ? `Vive em bandos (até ${Math.max(...multi.map((g) => g.max))}) e solitários.` : 'Só solitários: grind por spawn trap.'} A reposição vai para a área com <b>menos animais</b> da espécie, a mais de 512 m de você.</div>
            <div class="stg-lbl">Mostrar no mapa</div>
            <div class="stg-sws">${sw('areas', S.areas, 'Áreas numeradas')}${Object.keys(SP_PTS).map((t) => sw('pt-' + t, S.pts[t], SP_PTS[t].label, SP_PTS[t].col)).join('')}</div>
            <div class="stg-lbl"><span>Cor das áreas</span><b style="color:#e6ebf0">${Math.round(S.alpha * 100)}%</b></div>
            <input type="range" min="0.05" max="0.8" step="0.05" value="${S.alpha}" data-alpha="1" style="width:100%"${S.areas ? '' : ' disabled'}></div>
          <div class="stg-card"><h4>Áreas (${s.areas.length})</h4>
            <table class="stg-tab"><tr><th>Área</th>${hasLive ? '<th title="Grupos de 2 ou mais animais">Reb.</th><th title="Animais sozinhos">Solos</th>' : ''}<th>km²</th><th title="Pontos onde as zonas podem nascer">Comida</th><th>Bebida</th><th>Desc.</th></tr>
            ${s.areas.slice().sort((a, b) => a.n - b.n).map((ar) => `<tr data-k="${ar.k}" class="${S.sel === ar.k ? 'on' : ''}"><td><span class="n" style="background:${spColor(ar.n)}">${ar.n}</span></td>${hasLive ? (() => { const r = herdSolo(nowOf(s, ar).gs); return `<td><b>${r.herds}</b></td><td>${r.solos}</td>`; })() : ''}<td>${num((+ar.km2).toFixed(1))}</td><td>${(ar.pf || []).length}</td><td>${(ar.pd || []).length}</td><td>${(ar.pr || []).length}</td></tr>`).join('')}</table>
            <div class="stg-note">${hasLive ? 'Rebanho = grupo de 2 ou mais animais; solo = animal sozinho. Lido do seu save agora.' : 'Rebanhos e solos de cada área aparecem no app de PC (lidos do save).'} Clique numa área para destacar no mapa.</div></div>`;
    };
    const refresh = () => { renderSide(); draw(); };
    container.querySelector('.stg-sp').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-i]'); if (!b) return;
        S.cur = species[+b.dataset.i]; S.sel = null;
        container.querySelectorAll('.stg-sp button').forEach((x) => x.classList.toggle('on', x === b));
        refresh(); fitAreas();
    });
    side.addEventListener('click', (e) => {
        const b = e.target.closest('[data-sw]');
        if (b) { const k = b.dataset.sw; if (k === 'areas') S.areas = !S.areas; else { const t = k.slice(3); S.pts[t] = !S.pts[t]; } refresh(); return; }
        const tr = e.target.closest('tr[data-k]');
        if (tr) { const k = +tr.dataset.k; S.sel = S.sel === k ? null : k; refresh(); }
    });
    side.addEventListener('input', (e) => { if (e.target.dataset.alpha) { S.alpha = parseFloat(e.target.value); const l = side.querySelectorAll('.stg-lbl b'); if (l[0]) l[0].textContent = Math.round(S.alpha * 100) + '%'; draw(); } });
    refresh();
}

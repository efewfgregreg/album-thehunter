// Arquivo: js/components/HotspotViews.js
// Aba "Mapas de Hotspot" V2: galeria com filtros + tela de detalhe (mapa, rotina de 24h, população e leitura do save no app de PC).
import { items, animalHotspotData } from '../../data/gameData.js';
import { slugify } from '../utils.js';

// ------------------------------------------------------------------ utilidades
const clean = (s) => (s ? String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '') : '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nameOf = (slug) => items.find((i) => slugify(i) === slug) || String(slug).replace(/[_-]/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
// mapas de hotspot gerados dos dados do jogo (hotspots_jogo/); se faltar, usa o antigo (hotspots/)
const HS_NEW = 'hotspots_jogo/', HS_OLD = 'hotspots/';
const mapPath = (reserve, slug) => `${HS_NEW}${slugify(reserve.name).normalize('NFD').replace(/[̀-ͯ]/g, '')}_${slug}_hotspot.jpg`;
const liveApi = () => (typeof window !== 'undefined' && window.hunterDesktop && window.hunterDesktop.population && typeof window.hcReserveLive === 'function') ? window.hcReserveLive : null;

const TYPE = {
    drink: { label: 'Bebe água', color: '#00bcd4', icon: 'fa-droplet' },
    eat: { label: 'Se alimenta', color: '#66bb6a', icon: 'fa-leaf' },
    rest: { label: 'Descansa', color: '#5b6aa8', icon: 'fa-moon' },
};
const typeOf = (t) => TYPE[t === 'feed' ? 'eat' : t] || TYPE.rest;

function toMin(hhmm) { const [h, m] = String(hhmm).trim().split(':').map(Number); return (h || 0) * 60 + (m || 0); }
function parseWindows(info) {
    return ((info && info.schedules) || []).map((s) => {
        const [a, b] = String(s.time || '').split('-');
        if (!b) return null;
        const start = toMin(a); let end = toMin(b); if (end <= start) end += 1440;
        return { type: s.type === 'feed' ? 'eat' : s.type, start, end, time: String(s.time).replace(/\s+/g, ' ').trim() };
    }).filter(Boolean);
}
const parseLevel = (v) => { const m = String(v || '').match(/^\s*(\d+)\s*(?:\((.*)\))?/); return m ? { n: m[1], label: m[2] || '' } : { n: '', label: String(v || '') }; };
const popOf = (info) => {
    const p = (info && info.population) || {};
    return { total: p.total || 0, males: p.machos || 0, females: p.femeas || 0, solos: p.solos || 0, zones: p.zonasGrupo ?? p.zonas ?? 0 };
};

// ------------------------------------------------------------------ imagem do mapa (recorta bordas lisas sem distorcer)
function mapCanvas(src, alt, cls) {
    const cv = document.createElement('canvas');
    cv.className = cls || '';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', alt);
    const img = new Image();
    img.onload = () => {
        const W = img.naturalWidth, H = img.naturalHeight;
        let l = 0, r = 0, t = 0, b = 0;
        try {
            const sw = Math.min(160, W), sh = Math.round(H * (sw / W));
            const probe = document.createElement('canvas'); probe.width = sw; probe.height = sh;
            const pc = probe.getContext('2d'); pc.drawImage(img, 0, 0, sw, sh);
            const d = pc.getImageData(0, 0, sw, sh).data;
            const lum = (x, y) => { const i = (y * sw + x) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
            const flat = (idx, len, get) => { let mn = 255, mx = 0; for (let k = 0; k < len; k += 2) { const v = get(idx, k); if (v < mn) mn = v; if (v > mx) mx = v; } return (mx - mn) < 22; };
            const colFlat = (x) => flat(x, sh, (xx, k) => lum(xx, k));
            const rowFlat = (y) => flat(y, sw, (yy, k) => lum(k, yy));
            const cap = 0.3;
            while (l < sw * cap && colFlat(l)) l++;
            while (r < sw * cap && colFlat(sw - 1 - r)) r++;
            while (t < sh * cap && rowFlat(t)) t++;
            while (b < sh * cap && rowFlat(sh - 1 - b)) b++;
            const k = W / sw;
            l = l ? (l + 1) * k : 0; r = r ? (r + 1) * k : 0; t = t ? (t + 1) * k : 0; b = b ? (b + 1) * k : 0;
        } catch { l = r = t = b = 0; }
        const cw = Math.max(10, W - l - r), ch = Math.max(10, H - t - b);
        cv.width = Math.round(cw); cv.height = Math.round(ch);
        cv.getContext('2d').drawImage(img, l, t, cw, ch, 0, 0, cv.width, cv.height);
    };
    img.onerror = () => { if (!img.dataset.fb && img.src.includes(HS_NEW)) { img.dataset.fb = '1'; img.src = src.replace(HS_NEW, HS_OLD); return; } cv.classList.add('hs-broken'); cv.width = 4; cv.height = 4; };
    img.src = src;
    return cv;
}

// ícone do animal (.webp -> .png -> some)
function emblem(slug, cls) {
    const im = document.createElement('img');
    im.className = cls; im.alt = ''; im.loading = 'lazy';
    const base = `animais/${String(slug).replace(/-/g, '_')}`;
    let step = 0; const chain = [`${base}.png`];
    im.addEventListener('error', () => { if (step < chain.length) im.src = chain[step++]; else im.style.display = 'none'; });
    im.src = `${base}.webp`;
    return im;
}

// ------------------------------------------------------------------ estilos
function injectStyles() {
    if (document.getElementById('hotspot-v2-styles')) return;
    const st = document.createElement('style');
    st.id = 'hotspot-v2-styles';
    st.textContent = `
    .hs-bar { display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:12px 14px; margin-bottom:18px; border-radius:14px; background:rgba(14,16,19,.82); border:1px solid rgba(255,255,255,.08); backdrop-filter:blur(10px); }
    .hs-bar .hs-count { margin-right:auto; font-size:.62rem; font-weight:800; letter-spacing:1.4px; text-transform:uppercase; color:#8b929a; }
    .hs-bar .hs-count b { font-family:'Bebas Neue',cursive; font-size:1.6rem; color:#fff; letter-spacing:.5px; margin-right:6px; vertical-align:-2px; }
    .hs-in, .hs-sel { height:38px; border-radius:9px; border:1px solid rgba(255,255,255,.1); background:rgba(0,0,0,.45); color:#e6e6e6; padding:0 12px; font-size:.8rem; outline:none; }
    .hs-in { width:190px; } .hs-in:focus, .hs-sel:focus { border-color:var(--primary-color,#00bcd4); } .hs-sel option { background:#15181c; }
    .hs-toggle { height:38px; padding:0 14px; border-radius:9px; cursor:pointer; user-select:none; display:inline-flex; align-items:center; gap:7px; font-size:.72rem; font-weight:800; letter-spacing:.8px; text-transform:uppercase;
        color:#98a0a8; background:rgba(0,0,0,.45); border:1px solid rgba(255,255,255,.1); transition:.2s; }
    .hs-toggle.on { color:#00e5ff; border-color:rgba(0,188,212,.6); background:rgba(0,188,212,.12); }

    .hs-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:16px; }
    .hs-card { position:relative; border-radius:14px; overflow:hidden; cursor:pointer; background:linear-gradient(160deg,#181b1f,#101214); border:1px solid rgba(255,255,255,.09); box-shadow:0 8px 22px rgba(0,0,0,.5);
        transition:transform .3s cubic-bezier(.165,.84,.44,1), border-color .3s, box-shadow .3s; display:flex; flex-direction:column; }
    .hs-card:hover { transform:translateY(-5px); border-color:var(--primary-color,#00bcd4); box-shadow:0 14px 30px rgba(0,0,0,.65), 0 0 18px rgba(var(--primary-rgb,0,188,212),.2); }
    .hs-thumb { position:relative; aspect-ratio:1/1; background:#0b0d0f; overflow:hidden; }
    .hs-thumb canvas { width:100%; height:100%; object-fit:cover; display:block; transition:transform .5s ease; }
    .hs-card:hover .hs-thumb canvas { transform:scale(1.06); }
    .hs-thumb::after { content:''; position:absolute; inset:0; background:linear-gradient(180deg, rgba(0,0,0,.35) 0%, rgba(0,0,0,0) 28%, rgba(0,0,0,0) 70%, rgba(11,13,15,.7) 100%); pointer-events:none; }
    .hs-class { position:absolute; top:9px; left:9px; z-index:2; padding:3px 9px; border-radius:12px; font-size:.6rem; font-weight:800; letter-spacing:1px; color:#fff; background:rgba(0,0,0,.62); border:1px solid rgba(255,255,255,.2); }
    .hs-drop { position:absolute; top:9px; right:9px; z-index:2; width:24px; height:24px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:.7rem; color:#00e5ff; background:rgba(0,0,0,.62); border:1px solid rgba(0,188,212,.55); }
    .hs-emblem { width:40px; height:40px; flex-shrink:0; border-radius:50%; padding:6px; object-fit:contain; background:#e9e9e9; border:2px solid rgba(255,255,255,.15); box-shadow:0 3px 10px rgba(0,0,0,.5); }
    .hs-meta { padding:12px; display:flex; align-items:center; gap:10px; }
    .hs-meta .hs-txt { min-width:0; display:flex; flex-direction:column; gap:5px; flex:1; }
    .hs-name { font-family:'Bebas Neue',cursive; font-size:1.2rem; letter-spacing:.8px; line-height:1.05; color:#fff; min-height:2.1em; display:flex; align-items:center; }
    .hs-sub { display:flex; flex-wrap:wrap; gap:4px 12px; font-size:.64rem; font-weight:700; letter-spacing:.5px; color:#98a0a8; }
    .hs-sub i { margin-right:4px; color:#6c737b; } .hs-sub .tr i { color:#ffd700; }
    .hs-empty { padding:50px 10px; text-align:center; color:#7b838b; grid-column:1/-1; }

    /* ---------- detalhe ---------- */
    .hs-detail { display:grid; grid-template-columns:minmax(0,1.55fr) minmax(330px,1fr); gap:0; height:clamp(540px, 80vh, 860px); border-radius:16px; overflow:hidden; background:#101214; border:1px solid rgba(255,255,255,.09); width:100%; }
    .hs-mapcol { position:relative; background:radial-gradient(circle at 50% 40%, #1b1f23, #090a0c); display:flex; align-items:center; justify-content:center; padding:18px; min-height:0; }
    .hs-mapcol canvas.hs-map { max-width:100%; max-height:100%; width:auto; height:auto; object-fit:contain; border-radius:10px; box-shadow:0 10px 40px rgba(0,0,0,.7); }
    .hs-mapcol canvas.hs-broken { display:none; }
    .hs-mapmsg { position:absolute; text-align:center; color:#5d646b; font-size:.85rem; display:none; }
    .hs-back, .hs-navbtn { position:absolute; z-index:5; top:14px; border:1px solid rgba(255,255,255,.25); background:rgba(0,0,0,.65); color:#fff; border-radius:20px; cursor:pointer; font-weight:700; font-size:.8rem; transition:.2s; backdrop-filter:blur(4px); }
    .hs-back { left:14px; padding:8px 16px; } .hs-back:hover, .hs-navbtn:hover:not(:disabled) { background:var(--primary-color,#00bcd4); color:#000; border-color:var(--primary-color,#00bcd4); }
    .hs-navbtn { width:36px; height:36px; padding:0; } .hs-navbtn:disabled { opacity:.35; cursor:default; }
    .hs-nav { position:absolute; z-index:5; top:14px; right:14px; display:flex; gap:8px; } .hs-nav .hs-navbtn { position:static; }
    .hs-cap { position:absolute; left:50%; bottom:12px; transform:translateX(-50%); z-index:4; padding:4px 12px; border-radius:14px; font-size:.62rem; font-weight:700; letter-spacing:.8px; color:#cbd2d8; background:rgba(0,0,0,.6); white-space:nowrap; }
    .hs-cap i { color:#ff5252; margin-right:6px; }

    .hs-info { border-left:2px solid var(--primary-color,#00bcd4); overflow-y:auto; padding:22px 22px 26px; display:flex; flex-direction:column; gap:20px; background:linear-gradient(180deg,#171a1e,#101214); min-height:0; }
    .hs-head { display:flex; align-items:center; gap:14px; }
    .hs-head .hs-emblem { position:static; width:64px; height:64px; padding:9px; flex-shrink:0; }
    .hs-title { font-family:'Bebas Neue',cursive; font-size:2.1rem; letter-spacing:1px; color:#fff; line-height:1; margin:0; text-transform:uppercase; }
    .hs-where { margin-top:5px; font-size:.68rem; font-weight:700; letter-spacing:1.3px; text-transform:uppercase; color:#8b929a; } .hs-where i { color:var(--primary-color,#00bcd4); margin-right:5px; }
    .hs-stats { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
    .hs-stat { padding:11px 13px; border-radius:12px; background:rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.07); }
    .hs-stat span { display:flex; align-items:center; gap:7px; font-size:.58rem; font-weight:800; letter-spacing:1.3px; text-transform:uppercase; color:#8b929a; }
    .hs-stat span i { color:var(--c,var(--primary-color,#00bcd4)); font-size:.75rem; }
    .hs-stat b { display:block; margin-top:5px; font-family:'Bebas Neue',cursive; font-size:1.55rem; line-height:1; color:#fff; letter-spacing:.5px; }
    .hs-stat b small { font-size:.8rem; color:#8b929a; margin-left:4px; letter-spacing:.3px; }
    .hs-sec { display:flex; flex-direction:column; gap:10px; }
    .hs-sec h4 { margin:0; display:flex; align-items:center; gap:8px; font-size:.64rem; font-weight:800; letter-spacing:1.6px; text-transform:uppercase; color:#98a0a8; }
    .hs-sec h4::after { content:''; flex:1; height:1px; background:linear-gradient(90deg, rgba(255,255,255,.12), transparent); }
    .hs-sec h4 em { font-style:normal; font-weight:700; letter-spacing:.5px; color:#5f666d; text-transform:none; }

    .hs-tl { display:flex; height:16px; border-radius:8px; overflow:hidden; background:#0a0b0d; box-shadow:inset 0 1px 3px rgba(0,0,0,.6); }
    .hs-tl i { display:block; height:100%; background:var(--c); border-right:1px solid rgba(0,0,0,.45); }
    .hs-tl i:last-child { border-right:none; }
    .hs-ticks { display:flex; justify-content:space-between; font-size:.56rem; font-weight:700; color:#5f666d; margin-top:-4px; letter-spacing:.5px; }
    .hs-win { display:grid; grid-template-columns:22px 1fr; gap:2px 8px; align-items:start; padding:8px 11px; border-radius:10px; background:rgba(255,255,255,.03); border-left:3px solid var(--c); }
    .hs-win i { color:var(--c); margin-top:2px; font-size:.85rem; text-align:center; }
    .hs-win .k { font-size:.62rem; font-weight:800; letter-spacing:1.2px; text-transform:uppercase; color:var(--c); }
    .hs-win .t { grid-column:2; font-family:'Bebas Neue',cursive; font-size:1.2rem; letter-spacing:.8px; color:#fff; line-height:1.15; }
    .hs-win.none .t { font-family:inherit; font-size:.78rem; font-weight:600; color:#8b929a; letter-spacing:0; }

    .hs-split { display:flex; height:10px; border-radius:6px; overflow:hidden; background:#0a0b0d; }
    .hs-split i { display:block; height:100%; } .hs-split .m { background:#42a5f5; } .hs-split .f { background:#ec407a; }
    .hs-splitl { display:flex; justify-content:space-between; font-size:.7rem; font-weight:700; color:#cfd4d9; }
    .hs-splitl .m b { color:#42a5f5; } .hs-splitl .f b { color:#ec407a; }
    .hs-pop { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
    .hs-pop div { padding:9px 6px; border-radius:10px; text-align:center; background:rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.07); }
    .hs-pop b { display:block; font-family:'Bebas Neue',cursive; font-size:1.45rem; color:#fff; line-height:1; letter-spacing:.5px; }
    .hs-pop span { font-size:.54rem; font-weight:800; letter-spacing:1.1px; text-transform:uppercase; color:#8b929a; }
    .hs-groups { display:flex; flex-wrap:wrap; gap:6px; } .hs-groups span { padding:3px 10px; border-radius:12px; font-size:.68rem; font-weight:800; color:#d8e6d9; background:rgba(76,175,80,.14); border:1px solid rgba(76,175,80,.4); }
    .hs-live { padding:14px; border-radius:14px; background:rgba(76,175,80,.07); border:1px solid rgba(76,175,80,.35); gap:10px; }
    .hs-live h4 { color:#7dde82; }
    .hs-live .hs-note { font-size:.66rem; color:#8aa08b; } .hs-live button { align-self:flex-start; background:none; border:none; padding:0; cursor:pointer; font-size:.64rem; font-weight:800; letter-spacing:1px; text-transform:uppercase; color:#7dde82; }
    .hs-live button:hover { text-decoration:underline; }
    @media (max-width:900px){ .hs-detail{ grid-template-columns:1fr; height:auto; } .hs-mapcol{ height:56vh; } .hs-info{ border-left:none; border-top:2px solid var(--primary-color,#00bcd4);} }
    `;
    document.head.appendChild(st);
}

// ------------------------------------------------------------------ GALERIA
export function renderHotspotGallery(container, reserveKey, reserve) {
    injectStyles();
    container.innerHTML = '';

    const all = (reserve.animals || [])
        .filter((slug) => animalHotspotData[reserveKey]?.[slug])
        .map((slug) => {
            const info = animalHotspotData[reserveKey][slug];
            const w = parseWindows(info);
            return { slug, name: nameOf(slug), info, cls: parseInt(info.animalClass, 10) || 0, score: parseFloat(info.maxScore) || 0, drinks: w.some((x) => x.type === 'drink') };
        });

    if (!all.length) { container.innerHTML = '<p class="no-data-message">Nenhum mapa disponível para esta reserva.</p>'; return; }

    const classes = [...new Set(all.map((a) => a.cls).filter(Boolean))].sort((a, b) => a - b);
    const bar = document.createElement('div');
    bar.className = 'hs-bar';
    bar.innerHTML = `
        <div class="hs-count"><b>${all.length}</b>mapas</div>
        <input class="hs-in" type="search" placeholder="Buscar animal…">
        <select class="hs-sel" id="hs-class"><option value="">Todas as classes</option>${classes.map((c) => `<option value="${c}">Classe ${c}</option>`).join('')}</select>
        <select class="hs-sel" id="hs-sort"><option value="az">Ordem A–Z</option><option value="cls">Classe (maior)</option><option value="score">Troféu (maior)</option></select>
        <div class="hs-toggle" id="hs-drink"><i class="fa-solid fa-droplet"></i> Bebem água</div>`;
    container.appendChild(bar);

    const grid = document.createElement('div');
    grid.className = 'hs-grid';
    container.appendChild(grid);

    let onlyDrink = false;
    const render = () => {
        const q = bar.querySelector('.hs-in').value.trim().toLowerCase();
        const cls = bar.querySelector('#hs-class').value;
        const sort = bar.querySelector('#hs-sort').value;
        const list = all.filter((a) => (!q || a.name.toLowerCase().includes(q)) && (!cls || String(a.cls) === cls) && (!onlyDrink || a.drinks));
        list.sort((a, b) => sort === 'cls' ? (b.cls - a.cls || a.name.localeCompare(b.name)) : sort === 'score' ? (b.score - a.score || a.name.localeCompare(b.name)) : a.name.localeCompare(b.name));
        bar.querySelector('.hs-count').innerHTML = `<b>${list.length}</b>${list.length === 1 ? 'mapa' : 'mapas'}`;
        grid.innerHTML = '';
        if (!list.length) { grid.innerHTML = '<div class="hs-empty">Nenhum animal com esses filtros.</div>'; return; }
        const order = list.map((a) => a.slug);
        list.forEach((a) => {
            const lv = parseLevel(a.info.maxLevel);
            const card = document.createElement('div');
            card.className = 'hs-card';
            card.innerHTML = `
                <div class="hs-thumb">
                    ${a.cls ? `<span class="hs-class">CLASSE ${a.cls}</span>` : ''}
                    ${a.drinks ? '<span class="hs-drop" title="Bebe água"><i class="fa-solid fa-droplet"></i></span>' : ''}
                </div>
                <div class="hs-meta">
                  <div class="hs-txt">
                    <div class="hs-name">${esc(a.name)}</div>
                    <div class="hs-sub">
                        ${a.info.maxScore ? `<span class="tr"><i class="fa-solid fa-trophy"></i>${esc(a.info.maxScore)}</span>` : ''}
                        ${a.info.maxWeightEstimate ? `<span><i class="fa-solid fa-weight-hanging"></i>${esc(a.info.maxWeightEstimate)}</span>` : ''}
                    </div>
                  </div>
                </div>`;
            const thumb = card.querySelector('.hs-thumb');
            thumb.insertBefore(mapCanvas(mapPath(reserve, a.slug), `Mapa de hotspot de ${a.name}`), thumb.firstChild);
            card.querySelector('.hs-meta').insertBefore(emblem(a.slug, 'hs-emblem'), card.querySelector('.hs-txt'));
            card.addEventListener('click', () => renderHotspotDetail(container, reserveKey, a.slug, reserve, {
                list: order,
                onBack: () => renderHotspotGallery(container, reserveKey, reserve),
            }));
            grid.appendChild(card);
        });
    };
    bar.querySelector('.hs-in').addEventListener('input', render);
    bar.querySelector('#hs-class').addEventListener('change', render);
    bar.querySelector('#hs-sort').addEventListener('change', render);
    bar.querySelector('#hs-drink').addEventListener('click', (e) => { onlyDrink = !onlyDrink; e.currentTarget.classList.toggle('on', onlyDrink); render(); });
    render();
}

// ------------------------------------------------------------------ DETALHE
const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
const pctOf = (a, t) => (t > 0 ? Math.round((a / t) * 100) : 0);

function splitBlock(males, females) {
    const t = males + females;
    const pm = pctOf(males, t);
    return `<div class="hs-split"><i class="m" style="width:${pm}%"></i><i class="f" style="width:${t ? 100 - pm : 0}%"></i></div>
        <div class="hs-splitl"><span class="m"><b>♂ ${fmt(males)}</b> machos · ${pm}%</span><span class="f"><b>♀ ${fmt(females)}</b> fêmeas · ${t ? 100 - pm : 0}%</span></div>`;
}

/**
 * Tela de detalhe de um animal (mapa + informações).
 * opts: { onBack, list } — o primeiro <button> do container é sempre o botão voltar/fechar.
 */
export function renderHotspotDetail(container, reserveKey, animalSlug, reserve, opts = {}) {
    injectStyles();
    const info = animalHotspotData[reserveKey]?.[animalSlug] || {};
    const name = nameOf(animalSlug);
    const wins = parseWindows(info);
    const lv = parseLevel(info.maxLevel);
    const pop = popOf(info);
    const list = opts.list || [];
    const idx = list.indexOf(animalSlug);
    const go = (slug) => renderHotspotDetail(container, reserveKey, slug, reserve, opts);

    // timeline 24h
    const tl = wins.slice().sort((a, b) => a.start - b.start).map((w) => {
        const c = typeOf(w.type).color; const span = Math.min(w.end, 1440) - w.start;
        return `<i style="flex:${Math.max(span, 1)};--c:${c}" title="${typeOf(w.type).label}: ${esc(w.time)}"></i>`;
    }).join('');
    const group = (type) => wins.filter((w) => w.type === type).sort((a, b) => a.start - b.start).map((w) => w.time);
    const winRow = (type, extraNone) => {
        const t = typeOf(type); const times = group(type);
        if (!times.length) return extraNone ? `<div class="hs-win none" style="--c:${t.color}"><i class="fa-solid ${t.icon}"></i><span class="k">${t.label}</span><span class="t">${extraNone}</span></div>` : '';
        return `<div class="hs-win" style="--c:${t.color}"><i class="fa-solid ${t.icon}"></i><span class="k">${t.label}</span><span class="t">${times.join('  ·  ')}</span></div>`;
    };

    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'hs-detail';
    root.innerHTML = `
        <div class="hs-mapcol">
            <button class="hs-back"><i class="fa-solid fa-arrow-left"></i> Voltar</button>
            ${list.length > 1 ? `<div class="hs-nav"><button class="hs-navbtn" id="hs-prev" ${idx <= 0 ? 'disabled' : ''} title="Animal anterior"><i class="fa-solid fa-chevron-left"></i></button><button class="hs-navbtn" id="hs-next" ${idx >= list.length - 1 ? 'disabled' : ''} title="Próximo animal"><i class="fa-solid fa-chevron-right"></i></button></div>` : ''}
            <div class="hs-mapmsg"><i class="fa-solid fa-map-location-dot" style="font-size:2.4rem;display:block;margin-bottom:8px"></i>Mapa não disponível</div>
            <div class="hs-cap"><i class="fa-solid fa-circle"></i>Áreas em vermelho = hotspots do animal</div>
        </div>
        <div class="hs-info">
            <div class="hs-head">
                <div>
                    <h2 class="hs-title">${esc(name)}</h2>
                    <div class="hs-where"><i class="fa-solid fa-location-dot"></i>${esc(reserve.name)}</div>
                </div>
            </div>
            <div class="hs-stats">
                <div class="hs-stat"><span><i class="fa-solid fa-crosshairs"></i>Classe</span><b>${esc(info.animalClass || '—')}</b></div>
                <div class="hs-stat"><span><i class="fa-solid fa-signal"></i>Nível máx.</span><b>${esc(lv.n || '—')}${lv.label ? `<small>${esc(lv.label)}</small>` : ''}</b></div>
                <div class="hs-stat"><span><i class="fa-solid fa-weight-hanging"></i>Peso máximo</span><b>${esc(info.maxWeightEstimate || '—')}</b></div>
                <div class="hs-stat" style="--c:#ffd700"><span><i class="fa-solid fa-trophy"></i>Troféu máximo</span><b>${esc(info.maxScore || '—')}</b></div>
            </div>
            ${wins.length ? `
            <div class="hs-sec">
                <h4>Rotina de 24 horas</h4>
                <div class="hs-tl">${tl}</div>
                <div class="hs-ticks"><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>24h</span></div>
                ${winRow('drink', 'Este animal não bebe água')}
                ${winRow('eat')}
                ${winRow('rest')}
            </div>` : ''}
            ${pop.total ? `
            <div class="hs-sec">
                <h4>População no mapa <em>estimativa base</em></h4>
                ${splitBlock(pop.males, pop.females)}
                <div class="hs-pop"><div><b>${fmt(pop.total)}</b><span>Total</span></div><div><b>${fmt(pop.solos)}</b><span>Solos</span></div><div title="Rebanhos = grupos de 2 ou mais animais (solos ficam à parte). Número de referência do álbum: no seu save ele varia um pouco."><b>${pop.zones ? fmt(pop.zones) : '—'}</b><span>Rebanhos</span></div></div>
            </div>` : ''}
            <div class="hs-sec hs-live" id="hs-live" style="display:none"></div>
        </div>`;
    container.appendChild(root);

    // emblema e mapa
    root.querySelector('.hs-head').insertBefore(emblem(animalSlug, 'hs-emblem'), root.querySelector('.hs-head').firstChild);
    const mapcol = root.querySelector('.hs-mapcol');
    const cv = mapCanvas(mapPath(reserve, animalSlug), `Mapa de hotspot de ${name}`, 'hs-map');
    mapcol.insertBefore(cv, mapcol.querySelector('.hs-mapmsg'));
    const probe = new Image();
    probe.onerror = () => { if (!probe.dataset.fb) { probe.dataset.fb = '1'; probe.src = mapPath(reserve, animalSlug).replace(HS_NEW, HS_OLD); return; } mapcol.querySelector('.hs-mapmsg').style.display = 'block'; mapcol.querySelector('.hs-cap').style.display = 'none'; };
    probe.src = mapPath(reserve, animalSlug);

    // botões
    root.querySelector('.hs-back').onclick = () => { if (opts.onBack) opts.onBack(); };
    root.querySelector('#hs-prev')?.addEventListener('click', () => { if (idx > 0) go(list[idx - 1]); });
    root.querySelector('#hs-next')?.addEventListener('click', () => { if (idx < list.length - 1) go(list[idx + 1]); });

    // leitura do save (só no app de PC)
    const api = liveApi();
    if (api) {
        const box = root.querySelector('#hs-live');
        box.style.display = 'flex';
        box.innerHTML = '<h4>No seu save agora</h4><div class="hs-note">Lendo o save…</div>';
        const run = async () => {
            if (!container.isConnected) return;
            box.innerHTML = '<h4>No seu save agora</h4><div class="hs-note">Lendo o save…</div>';
            let data = null;
            try { data = await api(reserveKey, [animalSlug]); } catch { data = null; }
            if (!container.isConnected) return;
            const p = data && data[clean(animalSlug)];
            if (!p) { box.innerHTML = '<h4>No seu save agora</h4><div class="hs-note">Sem leitura. Vincule a pasta do save em Ajustes e abra o jogo nesta reserva.</div><button>Tentar de novo</button>'; box.querySelector('button').onclick = run; return; }
            // rebanho = grupo de 2 ou mais; solos (grupo de 1) já têm o quadro deles
            const herdSizes = Object.entries(p.groups || {}).filter(([n]) => +n >= 2);
            const herds = herdSizes.length ? herdSizes.reduce((t, [, c]) => t + (+c || 0), 0) : p.zones;
            const groups = herdSizes.sort((a, b) => b[0] - a[0]).map(([n, c]) => `<span>${c}× rebanho de ${n}</span>`).join('');
            box.innerHTML = `
                <h4>No seu save agora</h4>
                ${splitBlock(p.males, p.females)}
                <div class="hs-pop"><div><b>${fmt(p.total)}</b><span>Total</span></div><div><b>${fmt(p.solos)}</b><span>Solos</span></div><div title="Grupos de 2 ou mais animais, lidos do seu save"><b>${fmt(herds)}</b><span>Rebanhos</span></div></div>
                ${p.solos ? `<div class="hs-note">Solos: ♂ ${fmt(p.solo_males)} · ♀ ${fmt(p.solo_females)}</div>` : ''}
                ${groups ? `<div class="hs-groups">${groups}</div>` : ''}
                ${p.great ? `<div class="hs-groups"><span style="color:#ffd700;border-color:rgba(255,215,0,.6);background:rgba(255,215,0,.1)">★ ${p.great} Great One no mapa</span></div>` : ''}
                <button>Atualizar</button>`;
            box.querySelector('button').onclick = run;
        };
        run();
    }
}

// Arquivo: js/components/CareerOverview.js
// "Visão Geral da Carreira" V2 — aba Progresso Geral.
// Usa só o que o álbum já guarda (savedData) e, no app de PC, os troféus lidos do save do jogo (window.hcSaveTrophies).
import { items, reservesData } from '../../data/gameData.js';
import { slugify } from '../utils.js';
import { calcularProgressoDetalhado, calcularReserveProgress, getAnimalCardStatus, getAnimalAttributes } from '../progressLogic.js';
import { overallPercent, RESERVE_CATEGORIES } from './ReserveCard.js';

const clean = (s) => (s ? String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '') : '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
const pct = (a, t) => (t > 0 ? Math.round((Math.min(a, t) / t) * 100) : 0);
const nameOf = (slug) => items.find((i) => slugify(i) === slug || clean(i) === clean(slug)) || String(slug || '').replace(/[_-]/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());

const CATS = {
    rares: { label: 'Pelagens Raras', short: 'Rara', icon: 'icones/pata_icon.png', color: '#ffb300', tab: 'pelagens' },
    diamonds: { label: 'Diamantes', short: 'Diamante', icon: 'icones/diamante_icon.png', color: '#00bcd4', tab: 'diamantes' },
    greats: { label: 'Great Ones', short: 'Great One', icon: 'icones/greatone_icon.png', color: '#ffd700', tab: 'greats' },
    supers: { label: 'Super Raros', short: 'Super Raro', icon: 'icones/coroa_icon.png', color: '#d500f9', tab: 'super_raros' },
};
const RANK_TITLES = [[5, 'Novato'], [15, 'Aprendiz'], [30, 'Caçador'], [50, 'Veterano'], [75, 'Mestre'], [101, 'Lenda']];
const MEDAL = { 1: { n: 'Diamante', c: '#4dd0e1' }, 2: { n: 'Ouro', c: '#ffd54f' }, 3: { n: 'Prata', c: '#cfd8dc' }, 4: { n: 'Bronze', c: '#d08a55' } };

// ------------------------------------------------------------------ estilos
function injectStyles() {
    if (document.getElementById('career-v2-styles')) return;
    const st = document.createElement('style');
    st.id = 'career-v2-styles';
    st.textContent = `
    .cv { display:flex; flex-direction:column; gap:22px; animation:fadeIn .5s ease; }
    .cv-sec-title { display:flex; align-items:center; gap:10px; margin:0 0 14px; font-size:.68rem; font-weight:800; letter-spacing:2px; text-transform:uppercase; color:#8b929a; }
    .cv-sec-title::after { content:''; flex:1; height:1px; background:linear-gradient(90deg, rgba(255,255,255,.14), transparent); }
    .cv-sec-title em { font-style:normal; letter-spacing:.5px; text-transform:none; font-weight:700; color:#5f666d; }
    .cv-panel { padding:20px; border-radius:16px; background:linear-gradient(160deg,rgba(24,27,31,.94),rgba(15,17,19,.94)); border:1px solid rgba(255,255,255,.08); backdrop-filter:blur(8px); }

    /* ---- herói ---- */
    .cv-hero { display:grid; grid-template-columns:auto 1fr; gap:28px; align-items:center; }
    .cv-ring-wrap { position:relative; width:170px; height:170px; }
    .cv-ring-wrap::before { content:''; position:absolute; inset:0; border-radius:50%; background:conic-gradient(var(--primary-color,#00bcd4) calc(var(--p)*1%), rgba(255,255,255,.08) 0);
        -webkit-mask:radial-gradient(farthest-side, transparent calc(100% - 12px), #000 calc(100% - 11px)); mask:radial-gradient(farthest-side, transparent calc(100% - 12px), #000 calc(100% - 11px)); filter:drop-shadow(0 0 10px rgba(var(--primary-rgb,0,188,212),.5)); }
    .cv-ring-in { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; }
    .cv-ring-in b { font-family:'Bebas Neue',cursive; font-size:3.4rem; line-height:1; color:#fff; letter-spacing:1px; }
    .cv-ring-in span { margin-top:2px; font-size:.58rem; font-weight:800; letter-spacing:1.6px; text-transform:uppercase; color:#8b929a; }
    .cv-rank { display:inline-block; margin-bottom:6px; padding:3px 12px; border-radius:14px; font-size:.64rem; font-weight:800; letter-spacing:1.4px; text-transform:uppercase; color:var(--primary-color,#00bcd4); background:rgba(var(--primary-rgb,0,188,212),.12); border:1px solid rgba(var(--primary-rgb,0,188,212),.4); }
    .cv-hero h3 { margin:0 0 4px; font-family:'Bebas Neue',cursive; font-size:2.2rem; letter-spacing:1.2px; color:#fff; line-height:1; }
    .cv-hero p { margin:0 0 16px; color:#8b929a; font-size:.82rem; }
    .cv-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:10px; }
    .cv-kpi { padding:10px 12px; border-radius:12px; background:rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.07); }
    .cv-kpi b { display:block; font-family:'Bebas Neue',cursive; font-size:1.7rem; line-height:1; color:#fff; letter-spacing:.5px; }
    .cv-kpi span { display:block; margin-top:3px; font-size:.56rem; font-weight:800; letter-spacing:1.3px; text-transform:uppercase; color:#8b929a; }
    .cv-kpi small { display:block; margin-top:2px; font-size:.6rem; color:#5f666d; }
    .cv-luck { margin-top:12px; display:flex; flex-wrap:wrap; gap:8px; }
    .cv-luck span { padding:4px 12px; border-radius:14px; font-size:.68rem; font-weight:700; color:#cfd4d9; background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.08); }
    .cv-luck span b { color:var(--c,#fff); }

    /* ---- cards de coleção ---- */
    .cv-cats { display:grid; grid-template-columns:repeat(auto-fit,minmax(230px,1fr)); gap:14px; }
    .cv-cat { position:relative; padding:16px 16px 14px; border-radius:16px; cursor:pointer; overflow:hidden; background:linear-gradient(160deg,#191c20,#101214); border:1px solid rgba(255,255,255,.08); transition:.3s; }
    .cv-cat::before { content:''; position:absolute; inset:0 0 auto 0; height:3px; background:var(--c); box-shadow:0 0 14px var(--c); }
    .cv-cat:hover { transform:translateY(-4px); border-color:var(--c); box-shadow:0 12px 28px rgba(0,0,0,.55), 0 0 18px color-mix(in srgb, var(--c) 25%, transparent); }
    .cv-cat-top { display:flex; align-items:center; gap:10px; }
    .cv-cat-top img { width:30px; height:30px; object-fit:contain; }
    .cv-cat-top span { font-size:.64rem; font-weight:800; letter-spacing:1.5px; text-transform:uppercase; color:#a3aab2; flex:1; }
    .cv-cat-top b { font-family:'Bebas Neue',cursive; font-size:1.9rem; line-height:1; color:var(--c); }
    .cv-cat-val { margin:10px 0 8px; font-family:'Bebas Neue',cursive; font-size:2.3rem; line-height:1; color:#fff; letter-spacing:.5px; }
    .cv-cat-val small { font-size:1.1rem; color:#6c737b; margin-left:5px; }
    .cv-bar { height:6px; border-radius:4px; background:rgba(255,255,255,.08); overflow:hidden; }
    .cv-bar i { display:block; height:100%; background:var(--c); border-radius:4px; box-shadow:0 0 8px var(--c); }
    .cv-cat-sub { margin-top:9px; display:flex; justify-content:space-between; font-size:.66rem; font-weight:700; color:#8b929a; }
    .cv-cat-sub b { color:#d4d9de; }

    .cv-two { display:grid; grid-template-columns:minmax(0,1.2fr) minmax(0,1fr); gap:18px; }
    .cv-list { display:flex; flex-direction:column; gap:9px; }
    .cv-row { display:grid; grid-template-columns:42px 1fr auto; align-items:center; gap:12px; padding:9px 12px; border-radius:12px; cursor:pointer; background:rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.06); border-left:3px solid var(--c,#555); transition:.2s; }
    .cv-row:hover { background:rgba(255,255,255,.07); transform:translateX(3px); }
    .cv-row img.em { width:42px; height:42px; padding:5px; border-radius:50%; object-fit:contain; background:#e6e6e6; border:2px solid rgba(255,255,255,.12); }
    .cv-row .nm { font-family:'Bebas Neue',cursive; font-size:1.2rem; letter-spacing:.8px; color:#fff; line-height:1.1; }
    .cv-row .sb { font-size:.64rem; font-weight:700; letter-spacing:.4px; color:#8b929a; display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
    .cv-row .sb img { width:13px; height:13px; object-fit:contain; }
    .cv-row .sb b { color:var(--c); }
    .cv-row .rt { text-align:right; font-family:'Bebas Neue',cursive; font-size:1.5rem; color:var(--c,#fff); line-height:1; }
    .cv-row .rt small { display:block; font-family:Montserrat,sans-serif; font-size:.54rem; font-weight:800; letter-spacing:1px; text-transform:uppercase; color:#6c737b; margin-top:2px; }
    .cv-row .mini { grid-column:2 / -1; height:4px; border-radius:3px; background:rgba(255,255,255,.07); overflow:hidden; margin-top:2px; }
    .cv-row .mini i { display:block; height:100%; background:var(--c); }
    .cv-empty { padding:24px 10px; text-align:center; color:#6c737b; font-size:.82rem; }

    .cv-res { display:grid; grid-template-columns:repeat(auto-fit,minmax(340px,1fr)); gap:10px 18px; }
    .cv-res-row { display:grid; grid-template-columns:46px 1fr 46px; gap:12px; align-items:center; padding:8px 10px; border-radius:12px; cursor:pointer; background:rgba(255,255,255,.03); border:1px solid rgba(255,255,255,.06); transition:.2s; }
    .cv-res-row:hover { background:rgba(255,255,255,.07); border-color:var(--primary-color,#00bcd4); }
    .cv-res-row .th { width:46px; height:46px; border-radius:10px; background-size:cover; background-position:center; border:1px solid rgba(255,255,255,.12); }
    .cv-res-row .nm { font-size:.78rem; font-weight:800; letter-spacing:.6px; text-transform:uppercase; color:#e6e6e6; margin-bottom:6px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .cv-res-row .segs { display:grid; grid-template-columns:repeat(4,1fr); gap:4px; }
    .cv-res-row .segs i { display:block; height:5px; border-radius:3px; background:rgba(255,255,255,.08); position:relative; overflow:hidden; }
    .cv-res-row .segs i::after { content:''; position:absolute; inset:0; width:var(--w); background:var(--c); }
    .cv-res-row .pc { text-align:right; font-family:'Bebas Neue',cursive; font-size:1.5rem; color:#fff; }
    .cv-more { align-self:center; margin-top:12px; padding:8px 20px; border-radius:20px; cursor:pointer; font-size:.68rem; font-weight:800; letter-spacing:1.3px; text-transform:uppercase; color:#98a0a8; background:rgba(255,255,255,.04); border:1px solid rgba(255,255,255,.1); }
    .cv-more:hover { color:#fff; border-color:var(--primary-color,#00bcd4); }
    .cv-legend { display:flex; flex-wrap:wrap; gap:12px; margin-bottom:12px; font-size:.6rem; font-weight:800; letter-spacing:1px; text-transform:uppercase; color:#8b929a; }
    .cv-legend span::before { content:''; display:inline-block; width:9px; height:9px; border-radius:2px; background:var(--c); margin-right:6px; vertical-align:-1px; }

    .cv-cls { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:10px 22px; }
    .cv-cls div span { display:flex; justify-content:space-between; margin-bottom:5px; font-size:.68rem; font-weight:800; letter-spacing:.8px; text-transform:uppercase; color:#a3aab2; }
    .cv-cls div span b { color:#fff; font-family:'Bebas Neue',cursive; font-size:1rem; letter-spacing:.5px; }

    .cv-save { border-color:rgba(76,175,80,.35); background:linear-gradient(160deg,rgba(18,32,22,.92),rgba(13,18,15,.92)); }
    .cv-save .cv-sec-title { color:#7dde82; }
    .cv-medals { display:grid; grid-template-columns:repeat(auto-fit,minmax(110px,1fr)); gap:10px; margin-bottom:16px; }
    .cv-medal { padding:10px; border-radius:12px; text-align:center; background:rgba(0,0,0,.3); border:1px solid color-mix(in srgb, var(--c) 45%, transparent); }
    .cv-medal b { display:block; font-family:'Bebas Neue',cursive; font-size:1.9rem; line-height:1; color:var(--c); }
    .cv-medal span { font-size:.56rem; font-weight:800; letter-spacing:1.3px; text-transform:uppercase; color:#8b929a; }
    .cv-tbl { width:100%; border-collapse:collapse; font-size:.78rem; }
    .cv-tbl th { text-align:left; padding:6px 8px; font-size:.56rem; font-weight:800; letter-spacing:1.3px; text-transform:uppercase; color:#6f8a71; }
    .cv-tbl td { padding:8px; border-top:1px solid rgba(255,255,255,.06); color:#dfe4e0; }
    .cv-tbl td.nm { font-family:'Bebas Neue',cursive; font-size:1.05rem; letter-spacing:.7px; color:#fff; }
    .cv-chip { display:inline-block; padding:2px 9px; border-radius:11px; font-size:.6rem; font-weight:800; letter-spacing:.8px; text-transform:uppercase; color:var(--c); border:1px solid var(--c); }
    .cv-note { margin-top:10px; font-size:.68rem; color:#6f8a71; }

    @media (max-width:900px){ .cv-hero{grid-template-columns:1fr; justify-items:center; text-align:center;} .cv-two{grid-template-columns:1fr;} .cv-res{grid-template-columns:1fr;} }
    `;
    document.head.appendChild(st);
}

// ------------------------------------------------------------------ ícone do animal (.webp -> .png)
function emblemTag(slug, cls = 'em') {
    const base = `animais/${String(slug).replace(/-/g, '_')}`;
    return `<img class="${cls}" alt="" loading="lazy" src="${base}.webp" onerror="this.onerror=function(){this.style.display='none'};this.src='${base}.png'">`;
}

// ------------------------------------------------------------------ dados
function gatherGrinds(savedData) {
    const sessions = savedData.grindSessions || [];
    const sum = { kills: 0, diamonds: 0, rares: 0, supers: 0, greats: 0, trolls: 0 };
    sessions.forEach((s) => {
        const c = s.counts || {};
        sum.kills += c.total || 0;
        sum.diamonds += (c.diamonds || []).length;
        sum.rares += (c.rares || []).length;
        sum.supers += (c.super_raros || []).length;
        sum.greats += (c.great_ones || []).length;
        sum.trolls += (c.trolls || []).length;
    });
    return { sessions, sum };
}

function gatherNext(savedData) {
    const out = [];
    const tabs = [['rares', 'pelagens'], ['diamonds', 'diamantes'], ['greats', 'greats'], ['supers', 'super_raros']];
    items.forEach((name) => {
        const slug = slugify(name);
        tabs.forEach(([cat, tab]) => {
            const st = getAnimalCardStatus(slug, tab, savedData);
            if (!st.total || st.collected >= st.total) return;
            const missing = st.total - st.collected;
            const p = pct(st.collected, st.total);
            if (p >= 50 || missing <= 2) out.push({ name, slug, cat, tab, missing, p, collected: st.collected, total: st.total });
        });
    });
    out.sort((a, b) => a.missing - b.missing || b.p - a.p);
    const per = {}; const res = [];
    out.forEach((o) => { per[o.slug] = (per[o.slug] || 0) + 1; if (per[o.slug] <= 2 && res.length < 6) res.push(o); });
    return res;
}

// ------------------------------------------------------------------ navegação (import dinâmico evita dependência circular)
async function goDetail(name, tab) { try { (await import('../views/detailView.js')).showDetailView(name, tab); } catch (e) { console.error(e); } }
async function goReserve(key) { try { (await import('../views/reserveView.js')).showReserveDetailView(key, 'progresso'); } catch (e) { console.error(e); } }
async function goTab(tab) { try { (await import('../main.js')).renderMainView(tab); } catch (e) { console.error(e); } }

// ------------------------------------------------------------------ seções
function heroHtml(progress, grinds, savedData) {
    const cats = [progress.rares, progress.diamonds, progress.greats, progress.super_raros];
    const col = cats.reduce((n, c) => n + Math.min(c.collected, c.total), 0);
    const tot = cats.reduce((n, c) => n + c.total, 0);
    const overall = pct(col, tot);
    const rank = RANK_TITLES.find(([lim]) => overall < lim)[1];

    let touched = 0;
    Object.keys(reservesData).forEach((k) => { const p = calcularReserveProgress(k, savedData); if (RESERVE_CATEGORIES.some((c) => (p[c.col] || 0) > 0)) touched++; });
    const g = grinds.sum;
    const dropTotal = g.diamonds + g.rares + g.supers + g.greats;
    const luck = [];
    if (g.diamonds) luck.push(`<span style="--c:#00bcd4">1 diamante a cada <b>${fmt(Math.round(g.kills / g.diamonds))}</b> abates</span>`);
    if (g.rares) luck.push(`<span style="--c:#ffb300">1 raro a cada <b>${fmt(Math.round(g.kills / g.rares))}</b> abates</span>`);
    if (g.greats) luck.push(`<span style="--c:#ffd700">1 Great One a cada <b>${fmt(Math.round(g.kills / g.greats))}</b> abates</span>`);

    return `<div class="cv-panel cv-hero">
        <div class="cv-ring-wrap" style="--p:${overall}"><div class="cv-ring-in"><b>${overall}%</b><span>da coleção</span></div></div>
        <div>
            <span class="cv-rank"><i class="fa-solid fa-medal"></i> ${rank}</span>
            <h3>Visão Geral da Carreira</h3>
            <p>${fmt(col)} de ${fmt(tot)} itens do álbum completos · ${touched} de ${Object.keys(reservesData).length} reservas com progresso</p>
            <div class="cv-kpis">
                <div class="cv-kpi"><b>${fmt(g.kills)}</b><span>Abates em grind</span></div>
                <div class="cv-kpi"><b>${fmt(grinds.sessions.length)}</b><span>Grinds iniciados</span></div>
                <div class="cv-kpi"><b>${fmt(dropTotal)}</b><span>Troféus nos grinds</span><small>${g.diamonds} diam. · ${g.rares} raros · ${g.greats} great</small></div>
                <div class="cv-kpi"><b>${fmt(progress.diamonds.speciesCollected)}</b><span>Espécies c/ diamante</span><small>de ${progress.diamonds.speciesTotal}</small></div>
            </div>
            ${luck.length ? `<div class="cv-luck">${luck.join('')}</div>` : ''}
        </div>
    </div>`;
}

function catsHtml(progress) {
    const speciesFull = Object.values(progress.greats.byAnimal).filter((a) => a.total > 0 && a.collected >= a.total).length;
    const greatsStarted = Object.values(progress.greats.byAnimal).filter((a) => a.collected > 0).length;
    const defs = [
        ['rares', progress.rares, `<b>${progress.rares.speciesCollected}</b> de ${progress.rares.speciesTotal} espécies completas`, `♂ ${progress.rares.maleCollected}/${progress.rares.maleTotal} · ♀ ${progress.rares.femaleCollected}/${progress.rares.femaleTotal}`],
        ['diamonds', progress.diamonds, `<b>${progress.diamonds.speciesCollected}</b> de ${progress.diamonds.speciesTotal} espécies`, 'c/ ao menos 1 diamante'],
        ['greats', progress.greats, `<b>${greatsStarted}</b> animais iniciados`, `${speciesFull} completos`],
        ['supers', progress.super_raros, 'Raro + Diamante', `faltam ${fmt(Math.max(0, progress.super_raros.total - progress.super_raros.collected))}`],
    ];
    return `<div class="cv-cats">${defs.map(([k, d, l, r]) => {
        const c = CATS[k]; const p = pct(d.collected, d.total);
        return `<div class="cv-cat" data-go="${c.tab}" style="--c:${c.color}">
            <div class="cv-cat-top"><img src="${c.icon}" alt=""><span>${c.label}</span><b>${p}%</b></div>
            <div class="cv-cat-val">${fmt(Math.min(d.collected, d.total))}<small>/ ${fmt(d.total)}</small></div>
            <div class="cv-bar"><i style="width:${p}%"></i></div>
            <div class="cv-cat-sub"><span>${l}</span><span>${r}</span></div>
        </div>`;
    }).join('')}</div>`;
}

function nextHtml(next) {
    if (!next.length) return '<div class="cv-empty">Nenhuma coleção perto de fechar ainda. Continue caçando!</div>';
    return `<div class="cv-list">${next.map((n, i) => {
        const c = CATS[n.cat];
        return `<div class="cv-row" data-next="${i}" style="--c:${c.color}">
            ${emblemTag(n.slug)}
            <div><div class="nm">${esc(n.name)}</div><div class="sb"><img src="${c.icon}" alt=""><b>${c.short}</b> · ${n.collected}/${n.total}</div></div>
            <div class="rt">${n.missing === 1 ? 'falta 1' : `faltam ${n.missing}`}<small>${n.p}%</small></div>
            <div class="mini"><i style="width:${n.p}%"></i></div>
        </div>`;
    }).join('')}</div>`;
}

function grindsHtml(sessions) {
    const top = [...sessions].sort((a, b) => (b.counts?.total || 0) - (a.counts?.total || 0)).slice(0, 6);
    if (!top.length) return '<div class="cv-empty">Você ainda não iniciou nenhum grind.</div>';
    return `<div class="cv-list">${top.map((s) => {
        const c = s.counts || {};
        const drops = [(c.diamonds || []).length && `<b style="--c:#00bcd4">${(c.diamonds || []).length}</b> diam.`, (c.rares || []).length && `<b style="--c:#ffb300">${(c.rares || []).length}</b> ${(c.rares || []).length === 1 ? 'raro' : 'raros'}`, (c.great_ones || []).length && `<b style="--c:#ffd700">${(c.great_ones || []).length}</b> great`].filter(Boolean).join(' · ');
        return `<div class="cv-row" style="--c:#d500f9;cursor:default">
            ${emblemTag(s.animalSlug)}
            <div><div class="nm">${esc(nameOf(s.animalSlug))}</div><div class="sb">${esc((reservesData[s.reserveKey] || {}).name || '')}${drops ? ' · ' + drops : ''}</div></div>
            <div class="rt">${fmt(c.total || 0)}<small>abates</small></div>
        </div>`;
    }).join('')}</div>`;
}

function reservesHtml(savedData) {
    const rows = Object.entries(reservesData).map(([key, r]) => {
        const p = calcularReserveProgress(key, savedData);
        return { key, r, p, o: overallPercent(p) };
    }).sort((a, b) => b.o - a.o || a.r.name.localeCompare(b.r.name));
    return rows.map((x, i) => `<div class="cv-res-row" data-res="${x.key}" ${i >= 8 ? 'data-extra="1" style="display:none"' : ''}>
        <div class="th" style="background-image:url('${x.r.image}')"></div>
        <div><div class="nm">${esc(x.r.name)}</div>
            <div class="segs">${RESERVE_CATEGORIES.map((c) => `<i title="${c.label}: ${Math.min(x.p[c.col] || 0, x.p[c.tot] || 0)}/${x.p[c.tot] || 0}" style="--c:${c.color};--w:${pct(x.p[c.col] || 0, x.p[c.tot] || 0)}%"></i>`).join('')}</div></div>
        <div class="pc">${x.o}%</div>
    </div>`).join('');
}

function classesHtml(savedData) {
    const byClass = {};
    items.forEach((name) => {
        const slug = slugify(name);
        const st = getAnimalCardStatus(slug, 'pelagens', savedData);
        const cl = (getAnimalAttributes(slug).classes || [])[0];
        if (!cl || !st.total) return;
        (byClass[cl] = byClass[cl] || { c: 0, t: 0 });
        byClass[cl].c += st.collected; byClass[cl].t += st.total;
    });
    return Object.keys(byClass).sort((a, b) => parseInt(a) - parseInt(b)).map((k) => {
        const d = byClass[k]; const p = pct(d.c, d.t);
        return `<div><span>Classe ${k}<b>${p}%</b></span><div class="cv-bar" style="--c:#ffb300"><i style="width:${p}%"></i></div></div>`;
    }).join('');
}

function saveHtml(list) {
    const medals = { 1: 0, 2: 0, 3: 0, 4: 0 }; let males = 0, females = 0, greats = 0;
    list.forEach((t) => { if (medals[t.rank] !== undefined) medals[t.rank]++; if (t.sex === 'male') males++; else if (t.sex === 'female') females++; if (t.great) greats++; });
    const top = [...list].sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 6);
    const heavy = [...list].sort((a, b) => (b.weight || 0) - (a.weight || 0))[0];
    const last = [...list].sort((a, b) => (b.ts || 0) - (a.ts || 0))[0];
    const date = (ts) => { if (!ts) return '—'; const d = new Date(ts < 1e12 ? ts * 1000 : ts); return isNaN(d) ? '—' : d.toLocaleDateString('pt-BR'); };
    return `<div class="cv-sec-title"><i class="fa-solid fa-satellite-dish"></i> Do seu save do jogo <em>troféus taxidermizados</em></div>
        <div class="cv-medals">
            <div class="cv-medal" style="--c:#fff"><b>${fmt(list.length)}</b><span>Troféus</span></div>
            ${[1, 2, 3, 4].map((r) => `<div class="cv-medal" style="--c:${MEDAL[r].c}"><b>${medals[r]}</b><span>${MEDAL[r].n}</span></div>`).join('')}
            <div class="cv-medal" style="--c:#ffd700"><b>${greats}</b><span>Great Ones</span></div>
            <div class="cv-medal" style="--c:#42a5f5"><b>${males}<small style="font-size:1rem;color:#8b929a"> ♂</small> ${females}<small style="font-size:1rem;color:#8b929a"> ♀</small></b><span>Machos / fêmeas</span></div>
        </div>
        <table class="cv-tbl"><thead><tr><th>Maiores pontuações</th><th>Medalha</th><th>Pontos</th><th>Peso</th><th>Data</th></tr></thead><tbody>
        ${top.map((t) => `<tr><td class="nm">${esc(nameOf(t.slug || t.species))}${t.great ? ' ★' : ''}</td><td><span class="cv-chip" style="--c:${(MEDAL[t.rank] || { c: '#888' }).c}">${(MEDAL[t.rank] || { n: '—' }).n}</span></td><td>${(t.score || 0).toFixed(2)}</td><td>${t.weight ? t.weight + ' kg' : '—'}</td><td>${date(t.ts)}</td></tr>`).join('')}
        </tbody></table>
        <div class="cv-note">${heavy ? `Mais pesado: <b>${esc(nameOf(heavy.slug || heavy.species))}</b> (${heavy.weight} kg) · ` : ''}${last ? `Último troféu: <b>${esc(nameOf(last.slug || last.species))}</b> em ${date(last.ts)}` : ''}</div>`;
}

// ------------------------------------------------------------------ render
export function renderCareerOverview(container, savedData) {
    injectStyles();
    container.innerHTML = '';
    const progress = calcularProgressoDetalhado(savedData);
    const grinds = gatherGrinds(savedData);
    const next = gatherNext(savedData);

    const root = document.createElement('div');
    root.className = 'cv';
    root.innerHTML = `
        ${heroHtml(progress, grinds, savedData)}
        <div><div class="cv-sec-title">Coleções</div>${catsHtml(progress)}</div>
        <div class="cv-two">
            <div class="cv-panel"><div class="cv-sec-title">Próximas conquistas <em>quase lá</em></div>${nextHtml(next)}</div>
            <div class="cv-panel"><div class="cv-sec-title">Seus maiores grinds</div>${grindsHtml(grinds.sessions)}</div>
        </div>
        <div class="cv-panel">
            <div class="cv-sec-title">Domínio das reservas <em>clique para abrir</em></div>
            <div class="cv-legend">${RESERVE_CATEGORIES.map((c) => `<span style="--c:${c.color}">${c.label}</span>`).join('')}</div>
            <div class="cv-res" id="cv-res">${reservesHtml(savedData)}</div>
            ${Object.keys(reservesData).length > 8 ? '<button class="cv-more" id="cv-more">Ver todas as reservas</button>' : ''}
        </div>
        <div class="cv-panel"><div class="cv-sec-title">Proficiência por classe <em>pelagens raras</em></div><div class="cv-cls">${classesHtml(savedData)}</div></div>
        <div class="cv-panel cv-save" id="cv-save" style="display:none"></div>`;
    container.appendChild(root);

    // cliques
    root.querySelectorAll('[data-go]').forEach((el) => el.addEventListener('click', () => goTab(el.dataset.go)));
    root.querySelectorAll('[data-next]').forEach((el) => el.addEventListener('click', () => { const n = next[+el.dataset.next]; goDetail(n.name, n.tab); }));
    root.querySelectorAll('[data-res]').forEach((el) => el.addEventListener('click', () => goReserve(el.dataset.res)));
    const more = root.querySelector('#cv-more');
    if (more) more.addEventListener('click', () => {
        const open = more.dataset.open === '1';
        root.querySelectorAll('[data-extra]').forEach((e) => { e.style.display = open ? 'none' : ''; });
        more.dataset.open = open ? '0' : '1';
        more.textContent = open ? 'Ver todas as reservas' : 'Mostrar menos';
    });

    // troféus lidos do save (só no app de PC)
    const box = root.querySelector('#cv-save');
    const paint = () => {
        if (!box.isConnected) { window.removeEventListener('hc-save-trophies', paint); return; }
        const list = typeof window.hcSaveTrophies === 'function' ? window.hcSaveTrophies() : [];
        if (!list || !list.length) { box.style.display = 'none'; return; }
        box.style.display = '';
        box.innerHTML = saveHtml(list);
    };
    paint();
    window.addEventListener('hc-save-trophies', paint);
}

import { items, reservesData, greatsFursData } from '../../data/gameData.js';
import { slugify } from '../utils.js';
import { TABS } from '../constants.js';
import { calcularProgressoDetalhado } from '../progressLogic.js';

/**
 * Dashboard V69 - "Sem menu lateral"
 * - Nome do app centralizado no topo; seções "Principal", "Coleções" e "Ferramentas" em cards; Grind Ativo em destaque.
 * - Removidos: menu lateral, card "Status de coleção" e atalhos de Overlays.
 */
const SALES_URL = 'https://hunter-companion-site.netlify.app/';                        // página de vendas / download do app
const RELEASES_API = 'https://api.github.com/repos/efewfgregreg/hunter-companion/releases/latest';
const RELEASES_PAGE = 'https://github.com/efewfgregreg/hunter-companion/releases/latest';  // no app de PC: baixa direto a versão mais nova
const verParts = (v) => { const m = String(v || '').match(/(\d+)\.(\d+)(?:\.(\d+))?/); return m ? [+m[1], +m[2], +(m[3] || 0)] : null; };
const isNewer = (a, b) => { const x = verParts(a), y = verParts(b); if (!x || !y) return false; for (let i = 0; i < 3; i++) { if (x[i] !== y[i]) return x[i] > y[i]; } return false; };
// última versão publicada (guarda por 6 h para não consultar o GitHub toda hora)
async function latestAppVersion() {
    const KEY = 'hcLatestRelease';
    try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c && Date.now() - c.t < 6 * 3600 * 1000) return c.tag; } catch (e) {}
    try {
        const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 6000);
        const r = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' }, signal: ctl.signal }); clearTimeout(to);
        if (!r.ok) return null;
        const j = await r.json(); const tag = j && (j.tag_name || j.name) || null;
        try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), tag })); } catch (e) {}
        return tag;
    } catch (e) { return null; }
}

export function renderDashboardView(container, savedData, navigateCallback) {
    container.innerHTML = '';

    // 1. LÓGICA DE DADOS
    const activeGrind = getMostRecentGrind(savedData);
    const stats = getCollectionStats(savedData);
    const pendCount = activeGrind && window.hcPending ? window.hcPending.list(activeGrind.id).length : 0;

    const bgKey = activeGrind?.reserveKey?.toLowerCase().replace(/\s+/g, '_') || 'main';
    const bgImage = `backgrounds/${bgKey}.jpg`;

    // 2. CSS SCOPED
    const style = document.createElement('style');
    style.textContent = `
        .app-layout {
            display: flex; height: 100vh; background: #000; color: #e0e0e0;
            font-family: 'Montserrat', sans-serif; overflow: hidden;
            --cyan: #00bcd4; --magenta: #d500f9; --yellow: #ffd700; --orange: #ff9800; --green: #4caf50;
            --card-bg: rgba(20, 22, 25, 0.88); --border: 1px solid rgba(255, 255, 255, 0.08);
            --glass: blur(14px);
        }

        /* ---------- TOPO ---------- */
        .top-brand { grid-column: 1 / -1; display: flex; flex-direction: column; align-items: center; padding: 2px 0 6px; }
        .top-brand h1 { font-family: 'Bebas Neue', cursive; font-size: 3.2rem; margin: 0; line-height: 1; color: #fff; letter-spacing: 3px; text-align: center; }
        .top-brand h1 span { color: var(--cyan); }
        .brand-line { width: 56px; height: 3px; background: var(--cyan); border-radius: 2px; margin: 12px 0 0; box-shadow: 0 0 12px rgba(0,188,212,.6); }

        /* ---------- ÁREA PRINCIPAL ---------- */
        .content-area { flex: 1; overflow-y: auto; position: relative; background-size: cover; background-position: center; }
        .content-overlay { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,.82), rgba(0,0,0,.94)); pointer-events: none; }
        .dash-inner { position: relative; z-index: 1; max-width: 1240px; margin: 0 auto; padding: 34px 44px 48px; display: grid; grid-template-columns: minmax(0, 1fr) 340px; column-gap: 32px; row-gap: 26px; }

        .dash-left { min-width: 0; display: flex; flex-direction: column; gap: 26px; }
        .as-pend { margin-top: 10px; align-self: center; font-size: .72rem; font-weight: 800; letter-spacing: .5px; color: #241800; background: #ffb300; border-radius: 999px; padding: 5px 12px; position: relative; z-index: 2; }
        .upd-badge { position: absolute; top: 10px; right: 38px; background: #ffd54f; color: #241800; font-size: .58rem; font-weight: 900; padding: 3px 8px; border-radius: 999px; letter-spacing: 1px; animation: updPulse 1.8s ease-in-out infinite; }
        @keyframes updPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(255,213,79,.55); } 50% { box-shadow: 0 0 0 6px rgba(255,213,79,0); } }
        .trophy-card-big.has-update { border-color: rgba(255,213,79,.55); }
        .dash-right { display: flex; flex-direction: column; gap: 0; position: sticky; top: 24px; align-self: start; }
        .side-card { margin-top: 18px; background: linear-gradient(160deg, rgba(255,255,255,.045), rgba(255,255,255,.015)); border: 1px solid rgba(255,255,255,.09); border-radius: 16px; padding: 16px 16px 14px; }
        .sc-title { display: flex; align-items: center; gap: 8px; font-size: .68rem; font-weight: 800; letter-spacing: 2px; text-transform: uppercase; color: #8a9096; margin-bottom: 10px; }
        .sc-title i { color: var(--primary-color, #00bcd4); }
        .rt-list { display: flex; flex-direction: column; gap: 7px; }
        .rt-item { display: flex; align-items: center; gap: 10px; background: rgba(0,0,0,.28); border: 1px solid rgba(255,255,255,.06); border-radius: 10px; padding: 7px 10px; min-width: 0; }
        .rt-item img { width: 26px; height: 26px; object-fit: contain; flex: 0 0 26px; }
        .rt-tx { display: flex; flex-direction: column; line-height: 1.15; min-width: 0; flex: 1; }
        .rt-tx b { font-size: .86rem; color: #fff; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .rt-tx em { font-style: normal; font-size: .66rem; color: #8b94a0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .rt-when { font-size: .66rem; color: #9fb3bd; white-space: nowrap; font-weight: 700; }
        .rt-empty { font-size: .78rem; color: #8b94a0; line-height: 1.45; }
        .sc-sep { height: 1px; background: rgba(255,255,255,.08); margin: 12px 0; }
        .gs-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
        .gs-box { background: rgba(0,0,0,.28); border: 1px solid rgba(255,255,255,.06); border-radius: 10px; padding: 7px 4px; text-align: center; }
        .gs-box img { width: 20px; height: 20px; object-fit: contain; display: block; margin: 0 auto 3px; }
        .gs-box b { display: block; font-size: 1.05rem; color: #fff; line-height: 1; }
        .gs-avg { margin-top: 8px; font-size: .72rem; color: #9fb3bd; display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
        .gs-avg b { color: #fff; }
        #info-card { --ic: #00bcd4; position: relative; overflow: hidden; padding: 14px 14px 12px; border-color: color-mix(in srgb, var(--ic) 35%, rgba(255,255,255,.08)); background: radial-gradient(120% 90% at 100% 0%, color-mix(in srgb, var(--ic) 16%, transparent), transparent 60%), linear-gradient(160deg, rgba(255,255,255,.045), rgba(255,255,255,.012)); transition: border-color .5s, background .5s; }
        .ic-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
        .ic-head .sc-title { margin: 0; color: #cfd6dd; }
        .ic-head .sc-title i { color: var(--ic); transition: color .5s; }
        .ic-dots { display: flex; gap: 5px; }
        .ic-dots button { width: 6px; height: 6px; padding: 0; border-radius: 50%; border: none; background: rgba(255,255,255,.22); cursor: pointer; transition: all .25s; }
        .ic-dots button.on { background: var(--ic); width: 16px; border-radius: 99px; box-shadow: 0 0 8px var(--ic); }
        .ic-stage { display: grid; height: 236px; }
        .ic-slide { grid-area: 1 / 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; opacity: 0; visibility: hidden; transform: translateX(10px); transition: opacity .45s, transform .45s, visibility .45s; }
        .ic-slide.on { opacity: 1; visibility: visible; transform: none; }
        .ic-slide > * { min-width: 0; }
        .rt-item { border-left: 3px solid var(--k, #00bcd4); }
        .ic-hero { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 2px; }
        .ic-hero .hero-ic { width: 66px; height: 66px; object-fit: contain; filter: drop-shadow(0 0 14px var(--ic)); animation: icFloat 3.2s ease-in-out infinite; }
        @keyframes icFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        .ic-hero .hero-n { font-family: 'Bebas Neue', cursive; font-size: 3.1rem; line-height: 1; color: #fff; letter-spacing: 1px; text-shadow: 0 0 22px var(--ic); }
        .ic-hero .hero-l { font-size: .66rem; letter-spacing: 2px; text-transform: uppercase; color: var(--ic); font-weight: 800; }
        .ic-hero .hero-a { font-size: 1.05rem; font-weight: 800; color: #fff; margin-top: 4px; }
        .ic-hero .hero-s { font-size: .74rem; color: #9fb3bd; }
        .ic-chips { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; margin-top: 8px; }
        .ic-chip { font-size: .66rem; background: rgba(0,0,0,.35); border: 1px solid rgba(255,255,255,.1); border-radius: 99px; padding: 3px 9px; color: #cfd6dd; white-space: nowrap; }
        .ic-chip b { color: #fff; }
        .rings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 8px; }
        .ring { display: flex; align-items: center; gap: 9px; min-width: 0; }
        .ring svg { flex: 0 0 56px; width: 56px; height: 56px; transform: rotate(-90deg); }
        .ring circle { fill: none; stroke-width: 6; }
        .ring .bg { stroke: rgba(255,255,255,.08); }
        .ring .fg { stroke: var(--c); stroke-linecap: round; filter: drop-shadow(0 0 4px var(--c)); transition: stroke-dashoffset 1s ease; }
        .ring .rt { display: flex; flex-direction: column; line-height: 1.15; min-width: 0; }
        .ring .rt b { font-size: 1.05rem; color: #fff; }
        .ring .rt em { font-style: normal; font-size: .62rem; color: #8b94a0; letter-spacing: .6px; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .ring .rt span { font-size: .66rem; color: var(--c); font-weight: 800; }
        .wk { display: flex; align-items: flex-end; justify-content: space-between; gap: 6px; height: 92px; padding: 0 2px; }
        .wk > div { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; gap: 4px; min-width: 0; }
        .wk i { display: block; width: 100%; max-width: 22px; border-radius: 5px 5px 2px 2px; background: linear-gradient(180deg, var(--ic), color-mix(in srgb, var(--ic) 35%, transparent)); min-height: 3px; }
        .wk span { font-size: .56rem; color: #8b94a0; }
        .wk em { font-style: normal; font-size: .64rem; color: #fff; font-weight: 800; }
        .rank { display: flex; flex-direction: column; gap: 8px; }
        .rank-row { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto; gap: 9px; align-items: center; }
        .rank-n { width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: .8rem; font-weight: 900; color: #241800; background: var(--m, #888); box-shadow: 0 0 10px var(--m, transparent); }
        .rank-t { min-width: 0; }
        .rank-t b { display: block; font-size: .84rem; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .rank-t div { height: 5px; border-radius: 99px; background: rgba(0,0,0,.4); margin-top: 4px; overflow: hidden; }
        .rank-t i { display: block; height: 100%; background: linear-gradient(90deg, var(--ic), #fff3); border-radius: 99px; }
        .rank-c { font-size: 1rem; font-weight: 900; color: #fff; }
        .rank-c small { font-size: .58rem; color: #8b94a0; font-weight: 700; display: block; text-align: right; letter-spacing: .5px; }
        .goal { display: flex; flex-direction: column; gap: 11px; }
        .goal-row { min-width: 0; }
        .goal-top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: .78rem; color: #cfd6dd; margin-bottom: 5px; }
        .goal-top b { color: #fff; font-size: .95rem; }
        .goal-top span { white-space: nowrap; color: var(--c); font-weight: 800; font-size: .72rem; }
        .goal-bar { height: 9px; border-radius: 99px; background: rgba(0,0,0,.45); overflow: hidden; }
        .goal-bar i { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--c), color-mix(in srgb, var(--c) 55%, #fff)); box-shadow: 0 0 10px var(--c); }
        .ic-foot { margin-top: 10px; text-align: center; font-size: .7rem; color: #8b94a0; }
        .ic-foot b { color: #fff; }
        .support-card { text-align: center; }
        .support-card .sc-title { justify-content: center; color: var(--primary-color, #00bcd4); font-family: 'Bebas Neue', cursive; font-size: 1.25rem; letter-spacing: 1px; text-transform: none; }
        .support-desc { font-size: .72rem; color: #8b94a0; line-height: 1.4; margin: 0 0 12px; }
        .pix-qr-box { background: #fff; padding: 8px; border-radius: 10px; width: 132px; height: 132px; margin: 0 auto 12px; box-shadow: 0 0 20px rgba(0,0,0,.5); }
        .pix-qr-box img { width: 100%; height: 100%; object-fit: contain; display: block; }
        .pix-copy { background: rgba(0,0,0,.3); border: 1px solid rgba(255,255,255,.1); border-radius: 8px; padding: 7px 10px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .pix-copy span { font-size: .62rem; color: #aaa; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-family: monospace; }
        .pix-copy button { background: transparent; border: none; color: var(--primary-color, #00bcd4); cursor: pointer; font-size: .9rem; }

        .sec-title { display: flex; align-items: center; gap: 12px; font-size: .7rem; font-weight: 800; letter-spacing: 3px; color: #8a9096; text-transform: uppercase; margin: 0 0 12px; }
        .sec-title::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(255,255,255,.14), transparent); }

        .card-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
        .card-grid .wide { grid-column: 1 / -1; }

        /* Card padrão */
        .trophy-card-big {
            position: relative; overflow: hidden; display: flex; align-items: center; gap: 16px; padding: 18px 20px; min-height: 96px;
            background: linear-gradient(135deg, color-mix(in srgb, var(--c) 9%, transparent), transparent 60%), var(--card-bg);
            border: var(--border); border-radius: 14px; cursor: pointer; backdrop-filter: var(--glass);
            transition: transform .3s cubic-bezier(.165,.84,.44,1), border-color .3s, box-shadow .3s;
        }
        .trophy-card-big::before { content: ''; position: absolute; left: 0; top: 14px; bottom: 14px; width: 3px; border-radius: 0 3px 3px 0; background: var(--c); box-shadow: 0 0 12px var(--c); }
        .trophy-card-big:hover { transform: translateY(-4px); border-color: color-mix(in srgb, var(--c) 55%, transparent); box-shadow: 0 12px 28px rgba(0,0,0,.55), 0 0 0 1px color-mix(in srgb, var(--c) 25%, transparent); }
        .tc-icon-box { width: 54px; height: 54px; border-radius: 14px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--c) 14%, #0b0c0d); border: 1px solid color-mix(in srgb, var(--c) 35%, transparent); }
        .tc-icon-box img { width: 40px; height: 40px; object-fit: contain; }
        .tc-icon-box i { font-size: 1.4rem; color: var(--c); }
        .tc-info { display: flex; flex-direction: column; justify-content: center; min-width: 0; flex: 1; }
        .tc-name { font-family: 'Bebas Neue', cursive; font-size: 1.65rem; color: #fff; line-height: 1; letter-spacing: .5px; }
        .tc-sub { font-size: .62rem; color: #7d848a; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; margin-top: 5px; }
        .tc-sub b { color: var(--c); font-weight: 900; }
        .tc-arrow { color: #4a5056; font-size: .8rem; transition: .3s; }
        .trophy-card-big:hover .tc-arrow { color: var(--c); transform: translateX(4px); }

        /* ---------- COLUNA DIREITA ---------- */
        .active-session-card {
            background: #111; border: var(--border); border-radius: 15px; width: 100%; height: 206px;
            display: flex; flex-direction: column; align-items: center; justify-content: center;
            position: relative; overflow: hidden; backdrop-filter: var(--glass);
            border-bottom: 4px solid var(--magenta); cursor: pointer;
            transition: all 0.4s cubic-bezier(0.165, 0.84, 0.44, 1); box-shadow: 0 10px 30px rgba(0,0,0,0.7);
        }
        .active-session-card:hover { transform: translateY(-8px); border-color: var(--magenta); }
        .as-full-bg { position: absolute; inset: 0; opacity: 0.15; z-index: 0; background-size: contain; background-position: center; background-repeat: no-repeat; filter: grayscale(1); }
        .as-header { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; margin-bottom: 5px; }
        .as-status-tag { background: var(--magenta); color: #fff; font-size: 0.55rem; font-weight: 900; padding: 2px 8px; border-radius: 2px; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 3px; }
        .as-reserve-name { color: var(--cyan); font-size: 0.75rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; }
        .as-animal-name { font-family: 'Bebas Neue', cursive; font-size: 1.8rem; line-height: 1.05; color: #fff; position: relative; z-index: 2; text-transform: uppercase; letter-spacing: 1.5px; margin-top: 3px;
            box-sizing: border-box; width: 100%; max-width: 100%; padding: 0 16px; text-align: center; overflow-wrap: anywhere;
            display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
        .as-animal-name.as-long { font-size: 1.45rem; letter-spacing: 1px; }
        .as-animal-name.as-xlong { font-size: 1.2rem; letter-spacing: .5px; }
        .as-reserve-name { max-width: 100%; padding: 0 16px; box-sizing: border-box; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .as-divider { width: 25%; height: 1px; background: linear-gradient(90deg, transparent, var(--magenta), transparent); margin: 7px 0; position: relative; z-index: 2; }
        .as-kills-value { font-family: 'Bebas Neue', cursive; font-size: 4.4rem; color: #fff; line-height: 0.8; position: relative; z-index: 2; text-shadow: 0 0 25px rgba(213, 0, 249, 0.3); }
        .as-label { font-size: 0.65rem; color: #888; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px; position: relative; z-index: 2; margin-top: 5px; }
        .as-cta { margin-top: 14px; font-size: .68rem; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; color: #fff; background: rgba(0,188,212,.2); border: 1px solid rgba(0,188,212,.5); padding: 8px 16px; border-radius: 8px; }
        .no-grind { border-bottom-color: var(--cyan); background: radial-gradient(circle at 50% 0%, rgba(0,188,212,.14), transparent 60%), #0f1012; }
        .no-grind .as-cta { background: rgba(0,188,212,.2); border-color: rgba(0,188,212,.5); }
        .no-grind:hover .as-cta { background: var(--cyan); color: #001014; }


        /* ---------- CELULAR / TELAS ESTREITAS ---------- */
        @media (max-width: 1100px) {
            .dash-inner { grid-template-columns: minmax(0, 1fr); padding: 24px 18px 40px; }
            .dash-right { order: -1; position: static; }
            .active-session-card { height: 220px !important; }
        }
        @media (max-width: 720px) {
            .app-layout { height: auto; min-height: 100vh; flex-direction: column; overflow: visible; }
            .top-brand h1 { font-size: 2.2rem; letter-spacing: 2px; }
            .content-area { overflow: visible; }
            .card-grid { grid-template-columns: minmax(0, 1fr); }
        }
    `;
    container.appendChild(style);

    const card = (id, color, icon, name, sub, cls = '') => `
        <div class="trophy-card-big ${cls}" id="${id}" style="--c: ${color}">
            <div class="tc-icon-box">${icon}</div>
            <div class="tc-info"><span class="tc-name">${name}</span><span class="tc-sub">${sub}</span></div>
            <i class="fas fa-chevron-right tc-arrow"></i>
        </div>`;
    const img = (f, fb) => `<img src="icones/${f}" alt=""${fb ? ` onerror="this.onerror=null;this.src='icones/${fb}'"` : ''}>`;

    const isDesk = !!(window.hunterDesktop && window.hunterDesktop.isDesktop);
    const recent = getRecentTrophies(savedData, 4);
    const facts = getAlbumFacts(savedData, stats);
    const sImg = (f, fb) => `<img src="icones/${f}" alt=""${fb ? ` onerror="this.onerror=null;this.src='icones/${fb}'"` : ''}>`;
    const PIX_CODE = '00020126360014BR.GOV.BCB.PIX0114+55629967649425204000053039865802BR5901N6001C62070503***6304B306';
    const dashElement = document.createElement('div');
    dashElement.className = 'app-layout';
    dashElement.innerHTML = `
        <main class="content-area" style="background-image: url('${bgImage}');">
            <div class="content-overlay"></div>
            <div class="dash-inner">
                <div class="top-brand"><h1>HUNTER <span>COMPANION</span></h1><div class="brand-line"></div></div>

                <div class="dash-left">
                    <section>
                        <h3 class="sec-title">Principal</h3>
                        <div class="card-grid" id="grid-principal">
                            ${card('nav-reserves', '#26c6da', '<i class="fas fa-map"></i>', 'Hotspot e Spawn Trap', 'Mapas, animais &amp; traps')}
                            ${card('nav-grind', '#e040fb', '<i class="fas fa-list"></i>', 'Grinds', 'Contador de abates')}
                            ${card('nav-progresso', '#66bb6a', '<i class="fas fa-chart-line"></i>', 'Progresso', 'Seu avanço no álbum')}
                            ${card('nav-settings', '#9aa3ab', '<i class="fas fa-cog"></i>', 'Ajustes', 'Conta &amp; jogo')}
                        </div>
                    </section>
                    <section>
                        <h3 class="sec-title">Coleções</h3>
                        <div class="card-grid">
                            ${card('nav-greats', 'var(--yellow)', img('greatone_save_icon.png', 'greatone_icon.png'), 'Great Ones', `Lendas · <b>${stats.greats}</b> de ${stats.greatsTotal}`)}
                            ${card('nav-diamonds', 'var(--cyan)', img('diamante_save_icon.png', 'diamante_icon.png'), 'Diamantes', `Elite · <b>${stats.diamonds}</b> de ${stats.diamondsTotal}`)}
                            ${card('nav-rares', 'var(--orange)', img('raro_save_icon.png', 'pata_icon.png'), 'Pelagens Raras', `Raros · <b>${stats.rares}</b> de ${stats.raresTotal}`)}
                            ${card('nav-super', 'var(--magenta)', img('superaro_save_icon.png', 'coroa_icon.png'), 'Super Raros', `Únicos · <b>${stats.supers}</b> de ${stats.supersTotal}`)}
                        </div>
                    </section>
                    <section>
                        <h3 class="sec-title">Ferramentas</h3>
                        <div class="card-grid">
                            ${card('nav-roulette', '#ba68c8', '<i class="fas fa-dice"></i>', 'Roleta Tática', 'Sorteio de caça')}
                            ${card('nav-routine', 'var(--green)', '<i class="fas fa-clock"></i>', 'Rotina Tática', 'População &amp; horários')}
                            ${card('nav-feeders', 'var(--primary-color, #00bcd4)', '<i class="fas fa-utensils"></i>', 'Tratadores', 'Guia de iscas')}
                            ${card('nav-mounts', '#9aa3ab', '<i class="fas fa-shapes"></i>', 'Montagens', 'Taxidermia')}
                            ${card('nav-feedback', '#ff8a65', '<i class="fas fa-comment-dots"></i>', 'Feedback', 'Erros &amp; sugestões')}
                            ${card('nav-app', '#ffd54f', isDesk ? '<i class="fas fa-rocket"></i>' : '<i class="fas fa-download"></i>', isDesk ? 'Hunter Companion' : 'Baixar o App', isDesk ? 'Versão <b id="app-ver-txt">…</b>' : 'Overlay, contador automático &amp; mais')}
                        </div>
                    </section>
                </div>

                <aside class="dash-right">
                    <h3 class="sec-title">Grind ativo</h3>
                    ${activeGrind ? `
                    <div class="active-session-card" id="btn-resume-grind">
                        <div class="as-full-bg"></div>
                        <div class="as-header">
                            <span class="as-status-tag">Ativa</span>
                            <span class="as-reserve-name">${activeGrind.reserveName}</span>
                        </div>
                        <span class="as-animal-name${String(activeGrind.name || '').length > 24 ? ' as-xlong' : String(activeGrind.name || '').length > 16 ? ' as-long' : ''}" title="${activeGrind.name}">${activeGrind.name}</span>
                        <div class="as-divider"></div>
                        <span class="as-kills-value">${activeGrind.kills}</span>
                        <span class="as-label">Abates</span>
                        ${pendCount ? `<span class="as-pend"><i class="fas fa-bell"></i> ${pendCount} escolha${pendCount > 1 ? 's' : ''} pendente${pendCount > 1 ? 's' : ''}</span>` : ''}
                    </div>` : `
                    <div class="active-session-card no-grind" id="nav-grind-empty">
                        <span class="as-status-tag" style="color:#7fe9f7;border-color:rgba(0,188,212,.5);background:rgba(0,188,212,.12);">Sem grind ativo</span>
                        <span class="as-animal-name" style="margin-top:14px;">Comece um grind</span>
                        <span class="as-label" style="margin-top:8px;">Conte seus abates e raros</span>
                        <span class="as-cta">Novo grind <i class="fas fa-arrow-right"></i></span>
                    </div>`}
                    <div class="side-card" id="info-card">
                        <div class="ic-head"><div class="sc-title" id="ic-title"></div><div class="ic-dots" id="ic-dots"></div></div>
                        <div class="ic-stage" id="ic-stage">
                            <div class="ic-slide" data-ic="#00bcd4" data-title="<i class='fas fa-clock-rotate-left'></i> Últimos troféus">
                                ${recent.length ? `<div class="rt-list">${recent.map((t) => `
                                <div class="rt-item" style="--k:${t.color}">${sImg(t.icon, t.iconFb)}<div class="rt-tx"><b>${t.name}</b><em>${t.kind}${t.fur && t.fur !== t.kind ? ' · ' + t.fur : ''}${t.score ? ' · ' + t.score : ''}</em></div><span class="rt-when">${t.when}</span></div>`).join('')}</div>`
                                    : `<div class="rt-empty">Quando o app ler os troféus do seu save, os mais recentes aparecem aqui.</div>`}
                            </div>
                            <div class="ic-slide" data-ic="#ffd54f" data-title="<i class='fas fa-chart-pie'></i> Suas coleções">
                                <div class="rings">${facts.coll.map((c) => { const pct = Math.min(100, c.done / Math.max(1, c.total) * 100), C = 2 * Math.PI * 22; return `
                                    <div class="ring" style="--c:${c.color}"><svg viewBox="0 0 56 56"><circle class="bg" cx="28" cy="28" r="22"/><circle class="fg" cx="28" cy="28" r="22" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct / 100)).toFixed(1)}"/></svg>
                                    <div class="rt"><span>${pct < 10 && c.done ? pct.toFixed(1) : Math.round(pct)}%</span><b>${c.done}<small style="font-size:.62rem;color:#8b94a0;font-weight:600"> / ${c.total}</small></b><em>${c.label}</em></div></div>`; }).join('')}</div>
                                <div class="ic-foot">Total no álbum: <b>${facts.totalAll}</b> troféus marcados</div>
                            </div>
                            ${facts.bestDia ? `<div class="ic-slide" data-ic="#00e5ff" data-title="<i class='fas fa-gem'></i> Maior diamante">
                                <div class="ic-hero">${sImg('diamante_save_icon.png', 'diamante_icon.png').replace('<img', '<img class="hero-ic"')}
                                    <div class="hero-n">${facts.bestDia.score}</div><div class="hero-l">pontos</div>
                                    <div class="hero-a">${facts.bestDia.name}</div><div class="hero-s">${facts.bestDia.fur ? facts.bestDia.fur + ' · ' : ''}${facts.bestDia.when}</div>
                                    ${facts.diaTop.length ? `<div class="ic-chips">${facts.diaTop.map((d) => `<span class="ic-chip">${d.name} <b>${d.score}</b></span>`).join('')}</div>` : ''}
                                </div>
                            </div>` : ''}
                            ${facts.lastGreat ? `<div class="ic-slide" data-ic="#ffd54f" data-title="<i class='fas fa-dragon'></i> Último Great One">
                                <div class="ic-hero">${sImg('greatone_save_icon.png', 'greatone_icon.png').replace('<img', '<img class="hero-ic"')}
                                    <div class="hero-l">Lenda abatida</div>
                                    <div class="hero-a" style="font-size:1.35rem">${facts.lastGreat.name}</div>
                                    <div class="hero-s">${facts.lastGreat.fur || 'Great One'}</div>
                                    <div class="ic-chips"><span class="ic-chip"><b>${facts.lastGreat.when}</b></span><span class="ic-chip"><b>${facts.greatCount}</b> no total</span></div>
                                </div>
                            </div>` : ''}
                            ${facts.weeks ? `<div class="ic-slide" data-ic="#66bb6a" data-title="<i class='fas fa-chart-column'></i> Seu ritmo">
                                <div class="wk">${facts.weeks.bars.map((w) => `<div><em>${w.n || ''}</em><i style="height:${Math.max(3, Math.round(w.n / Math.max(1, facts.weeks.max) * 100))}%"></i><span>${w.label}</span></div>`).join('')}</div>
                                <div class="ic-chips"><span class="ic-chip"><b>${facts.weeks.last30}</b> em 30 dias</span><span class="ic-chip">último: <b>${facts.weeks.sinceLast}</b></span></div>
                            </div>` : ''}
                            ${facts.topAnimals.length ? `<div class="ic-slide" data-ic="#ff9800" data-title="<i class='fas fa-ranking-star'></i> Animais campeões">
                                <div class="rank">${facts.topAnimals.map((a, i) => `<div class="rank-row" style="--m:${['#ffd54f', '#cfd6dd', '#cd8b4a'][i]}"><span class="rank-n">${i + 1}</span><div class="rank-t"><b>${a.name}</b><div><i style="width:${Math.round(a.n / facts.topAnimals[0].n * 100)}%"></i></div></div><span class="rank-c">${a.n}<small>TROFÉUS</small></span></div>`).join('')}</div>
                            </div>` : ''}
                            ${facts.topFurs.length ? `<div class="ic-slide" data-ic="#e040fb" data-title="<i class='fas fa-paw'></i> Pelagens mais comuns">
                                <div class="rank">${facts.topFurs.map((a, i) => `<div class="rank-row" style="--m:${['#e040fb', '#ba68c8', '#9575cd', '#7986cb'][i]}"><span class="rank-n" style="color:#fff">${i + 1}</span><div class="rank-t"><b>${a.name}</b><div><i style="width:${Math.round(a.n / facts.topFurs[0].n * 100)}%"></i></div></div><span class="rank-c">${a.n}<small>ANIMAIS</small></span></div>`).join('')}</div>
                            </div>` : ''}
                            <div class="ic-slide" data-ic="#26c6da" data-title="<i class='fas fa-bullseye'></i> Quase lá">
                                <div class="goal">${facts.near.map((c) => `<div class="goal-row" style="--c:${c.color}"><div class="goal-top"><div>${c.label} <b>${c.done}</b> / ${c.total}</div><span>faltam ${c.left}</span></div><div class="goal-bar"><i style="width:${Math.max(3, Math.round(c.done / c.total * 100))}%"></i></div></div>`).join('')}</div>
                            </div>
                        </div>
                    </div>

                    <div class="side-card support-card">
                        <div class="sc-title"><i class="fas fa-heart"></i> Apoie o criador</div>
                        <p class="support-desc">Ajude a manter as atualizações e os servidores do Hunter Companion ativos.</p>
                        <div class="pix-qr-box"><img src="icones/pix_qr.png" alt="PIX QR Code" onerror="this.onerror=null;this.src='https://api.qrserver.com/v1/create-qr-code/?size=150x150&data='+encodeURIComponent(window.__hcPix||'')"></div>
                        <div class="pix-copy"><span id="pix-key-value"></span><button id="copy-pix-btn" title="Copiar chave PIX"><i class="fa-solid fa-copy"></i></button></div>
                    </div>
                </aside>
            </div>
        </main>
    `;
    container.appendChild(dashElement);

    const bind = (id, tab) => {
        const el = dashElement.querySelector(`#${id}`);
        if(el) el.onclick = () => navigateCallback(tab);
    };

    bind('nav-reserves', TABS.RESERVAS);
    bind('nav-grind', TABS.GRIND);
    bind('nav-grind-empty', TABS.GRIND);
    bind('nav-progresso', TABS.PROGRESSO);
    bind('nav-settings', TABS.CONFIGURACOES);
    bind('nav-greats', TABS.GREATS);
    bind('nav-diamonds', TABS.DIAMANTES);
    bind('nav-rares', TABS.PELAGENS);
    bind('nav-super', TABS.SUPER_RAROS);
    bind('nav-mounts', TABS.MONTAGENS);
    bind('nav-feeders', 'TRATADORES');
    bind('nav-roulette', 'ROLETA');
    bind('nav-routine', TABS.ROTINA);
    bind('nav-feedback', 'FEEDBACK');

    // Card do app: abre a página de vendas/download; no app de PC também avisa quando há versão nova
    const appCard = dashElement.querySelector('#nav-app');
    if (appCard) {
        appCard.onclick = () => window.open(isDesk ? RELEASES_PAGE : SALES_URL, '_blank', 'noopener');
        if (isDesk && window.hunterDesktop.version) {
            Promise.resolve(window.hunterDesktop.version()).then(async (cur) => {
                const sub = appCard.querySelector('.tc-sub'), name = appCard.querySelector('.tc-name');
                if (!appCard.isConnected) return;
                const tag = await latestAppVersion();
                if (!appCard.isConnected || !tag) return;
                if (isNewer(tag, cur)) {
                    appCard.classList.add('has-update');
                    name.textContent = 'Nova versão disponível';
                    sub.innerHTML = `Você tem <b>${cur}</b> · nova <b>${String(tag).replace(/^v/i, '')}</b> · clique para baixar`;
                    const bd = document.createElement('span'); bd.className = 'upd-badge'; bd.textContent = 'NOVO'; appCard.appendChild(bd);
                } else sub.innerHTML = `Versão <b>${cur}</b> · atualizado ✓`;
            }).catch(() => {});
            Promise.resolve(window.hunterDesktop.version()).then((cur) => { const t = appCard.querySelector('#app-ver-txt'); if (t && cur) t.textContent = cur; }).catch(() => {});
        }
    }

    // O card do grind ativo tem a mesma altura (e começa na mesma linha) dos 4 cards de "Principal"
    const syncH = () => {
        if (!dashElement.isConnected) { window.removeEventListener('resize', syncH); return; }
        const g = dashElement.querySelector('#grid-principal'), c = dashElement.querySelector('.active-session-card');
        if (!g || !c) return;
        c.style.height = window.innerWidth > 1100 ? g.offsetHeight + 'px' : '';
    };
    window.addEventListener('resize', syncH); requestAnimationFrame(syncH); setTimeout(syncH, 400);

    // Emblema do animal: tenta .webp e .png (a pasta animais/ pode ter qualquer um)
    const emblem = dashElement.querySelector('.as-full-bg');
    if (emblem && activeGrind) {
        const us = String(activeGrind.slug || '').normalize('NFC').replace(/-/g, '_');
        const tries = [`icone_animais/${us}.png`, `icone_animais/${us.replace(/'/g, '')}.png`, `animais/${us}.webp`, `animais/${us}.png`, `animais/${String(activeGrind.slug)}.webp`, `animais/${String(activeGrind.slug)}.png`];
        const next = (i) => {
            if (i >= tries.length) return;
            const im = new Image();
            im.onload = () => { emblem.style.backgroundImage = `url('${tries[i]}')`; };
            im.onerror = () => next(i + 1);
            im.src = tries[i];
        };
        next(0);
    }

    // Card de informações: troca sozinho entre os painéis (pausa com o mouse em cima; clique nas bolinhas para escolher)
    (() => {
        const stage = dashElement.querySelector('#ic-stage'); if (!stage) return;
        const slides = [...stage.querySelectorAll('.ic-slide')], dots = dashElement.querySelector('#ic-dots'), title = dashElement.querySelector('#ic-title');
        let cur = 0, timer = null, hover = false;
        slides.forEach((sl, i) => { const b = document.createElement('button'); b.title = sl.dataset.title.replace(/<[^>]+>/g, ''); b.onclick = () => { show(i); restart(); }; dots.appendChild(b); });
        const show = (i) => {
            cur = (i + slides.length) % slides.length;
            slides.forEach((sl, k) => sl.classList.toggle('on', k === cur));
            [...dots.children].forEach((d, k) => d.classList.toggle('on', k === cur));
            title.innerHTML = slides[cur].dataset.title;
            const card = dashElement.querySelector('#info-card'); if (card && slides[cur].dataset.ic) card.style.setProperty('--ic', slides[cur].dataset.ic);
        };
        const restart = () => { clearInterval(timer); if (slides.length > 1) timer = setInterval(() => { if (!dashElement.isConnected) return clearInterval(timer); if (!hover && !document.hidden) show(cur + 1); }, 7000); };
        const card = dashElement.querySelector('#info-card'); card.onmouseenter = () => { hover = true; }; card.onmouseleave = () => { hover = false; };
        show(0); restart();
    })();

    // Apoie o criador: chave PIX (copia e cola)
    window.__hcPix = PIX_CODE;
    const pixTxt = dashElement.querySelector('#pix-key-value'); if (pixTxt) pixTxt.textContent = PIX_CODE;
    const pixBtn = dashElement.querySelector('#copy-pix-btn');
    if (pixBtn) pixBtn.onclick = async () => {
        try { await navigator.clipboard.writeText(PIX_CODE); } catch (e) { const t = document.createElement('textarea'); t.value = PIX_CODE; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) {} t.remove(); }
        const ic = pixBtn.querySelector('i'); ic.className = 'fa-solid fa-check'; setTimeout(() => { if (ic) ic.className = 'fa-solid fa-copy'; }, 1500);
    };

    const resumeBtn = dashElement.querySelector('#btn-resume-grind');
    if (resumeBtn && activeGrind) {
        resumeBtn.onclick = () => {
             const event = new CustomEvent('resume-grind', { detail: { sessionId: activeGrind.id } });
             document.dispatchEvent(event);
        };
    }
}

// Quantos itens o usuário já marcou em cada coleção (mesma conta da tela de Progresso)
function getCollectionStats(data) {
    const prog = calcularProgressoDetalhado(data || {});
    // Great Ones: mesma conta da tela de Progresso (marcados / total de combinações do jogo)
    return {
        greats: prog.greats.collected, greatsTotal: prog.greats.total,
        diamonds: prog.diamonds.collected, diamondsTotal: prog.diamonds.total,
        rares: prog.rares.collected, raresTotal: prog.rares.total,
        supers: prog.super_raros.collected, supersTotal: prog.super_raros.total,
    };
}

// Ícones desenhados em icones/xxx_icon.png (animal do grind -> arquivo)
const ANIMAL_ICON = { alce: 'alce', 'corça': 'corça', 'faisão_de_pescoço_anelado': 'faisão', gamo: 'gamo', javali: 'javali', lobo_cinzento: 'lobo',
    'onça_pintada': 'onça', raposa_vermelha: 'raposa_vermelha', tahr: 'tahr', taruca: 'taruca', 'tigre-de-bengala': 'tigre', tigre_de_bengala: 'tigre',
    veado_de_cauda_branca: 'cauda_branca', 'veado-mula': 'mula', veado_mula: 'mula', veado_vermelho: 'veado_vermelho', urso_pardo: 'urso' };
function animalIconSources(slug) {
    const k = String(slug || '').normalize('NFC');
    const mine = ANIMAL_ICON[k] ? [`icones/${ANIMAL_ICON[k]}_icon.png`] : [];
    const us = k.replace(/-/g, '_');
    return [...mine, `icon/${us}.png`, `animais/${us}.png`];
}

// FUNÇÃO AUXILIAR: Normalização robusta preventiva para nomes compostos e fallbacks cleans
function getAnimalPresentationName(slug, itemsList) {
    if (!slug) return 'Animal Desconhecido';
    
    // Remove acentos, padroniza caixa baixa e converte hífens/underscores em espaços comuns
    const normalize = (str) => str.toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[-_]/g, " ")
        .trim();

    const normalizedSlug = normalize(slug);
    const found = itemsList.find(item => normalize(item) === normalizedSlug);
    
    if (found) return found;

    // Fallback de segurança: limpa o slug técnico transformando-o em formato de exibição limpo
    return slug
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, l => l.toUpperCase());
}

// Troféus mais recentes (lidos do save ou marcados à mão): percorre great ones, super raros, diamantes e pelagens
function collectTrophies(data) {
    const CATS = [
        ['greats', 'Great One', 'greatone_save_icon.png', 'greatone_icon.png'],
        ['super_raros', 'Super raro', 'superaro_save_icon.png', 'coroa_icon.png'],
        ['diamantes', 'Diamante', 'diamante_save_icon.png', 'diamante_icon.png'],
        ['pelagens', 'Pelagem rara', 'raro_save_icon.png', 'pata_icon.png'],
    ];
    const seen = new Set(), out = [];
    const add = (t, slug, fur, cat) => {
        if (!t || typeof t !== 'object' || !t.date) return;
        const ts = new Date(t.date).getTime(); if (isNaN(ts)) return;
        const key = cat[0] + '|' + String(slug).toLowerCase().replace(/-/g, '_') + '|' + ts;     // evita contar duas vezes o mesmo (slug com - e com _)
        if (seen.has(key)) return; seen.add(key);
        out.push({ ts, slug, fur: t.furName || fur || '', scoreNum: Number(t.score) || 0, score: t.score ? Number(t.score).toFixed(2) : '', cat, midnight: /T00:00:00(\.0+)?Z$/.test(String(t.date)) });
    };
    const walk = (node, slug, fur, cat, depth) => {
        if (!node || depth > 4) return;
        if (Array.isArray(node)) { node.forEach((x) => { if (x && typeof x === 'object' && x.date) add(x, slug, fur, cat); else walk(x, slug, fur, cat, depth + 1); }); return; }
        if (typeof node !== 'object') return;
        Object.entries(node).forEach(([k, v]) => {
            if (k === 'trophies' || Array.isArray(v) || (v && typeof v === 'object')) walk(v, slug, k === 'trophies' || k === 'furs' ? fur : k, cat, depth + 1);
        });
    };
    CATS.forEach((cat) => Object.entries((data && data[cat[0]]) || {}).forEach(([slug, node]) => walk(node, slug, '', cat, 0)));
    return out;
}
const timeAgo = (o) => {
    const now = Date.now();
    if (o.midnight) return new Date(o.ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    const m = Math.round((now - o.ts) / 60000);
    if (m < 2) return 'agora'; if (m < 60) return `há ${m} min`; if (m < 1440) return `há ${Math.round(m / 60)} h`; if (m < 2880) return 'ontem';
    return new Date(o.ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};
function getRecentTrophies(data, max) {
    const now = Date.now();
    return collectTrophies(data).filter((o) => o.ts <= now + 86400000).sort((a, b) => b.ts - a.ts).slice(0, max)
        .map((o) => ({ name: getAnimalPresentationName(String(o.slug), items), kind: o.cat[1], fur: o.fur, score: o.score, icon: o.cat[2], iconFb: o.cat[3], when: timeAgo(o), color: ({ greats: '#ffd54f', super_raros: '#e040fb', diamantes: '#00e5ff', pelagens: '#ff9800' })[o.cat[0]] }));
}

// Curiosidades do álbum (alimentam o carrossel do card de informações)
function getAlbumFacts(data, stats) {
    const nsl = (k) => String(k).toLowerCase().replace(/-/g, '_');       // "onça-pintada" e "onça_pintada" são o mesmo animal
    const now = Date.now();
    const valid = collectTrophies(data).filter((o) => o.ts <= now + 86400000);

    const greatsTotal = Object.values(greatsFursData || {}).reduce((a, v) => a + (Array.isArray(v) ? v.length : 0), 0);
    const coll = [
        { label: 'Great Ones', done: stats.greats, total: stats.greatsTotal || greatsTotal, color: '#ffd54f' },
        { label: 'Diamantes', done: stats.diamonds, total: stats.diamondsTotal, color: '#00e5ff' },
        { label: 'Pelagens', done: stats.rares, total: stats.raresTotal, color: '#ff9800' },
        { label: 'Super raros', done: stats.supers, total: stats.supersTotal, color: '#e040fb' },
    ].filter((c) => c.total > 0);
    const totalAll = stats.greats + stats.diamonds + stats.rares + stats.supers;

    // maior diamante
    const dias = valid.filter((o) => o.cat[0] === 'diamantes' && o.scoreNum > 0).sort((a, b) => b.scoreNum - a.scoreNum);
    const bestDia = dias[0] ? { score: dias[0].scoreNum.toFixed(2), name: getAnimalPresentationName(String(dias[0].slug), items), fur: dias[0].fur, when: timeAgo(dias[0]) } : null;
    const diaTop = dias.slice(1, 3).map((o) => ({ name: getAnimalPresentationName(String(o.slug), items), score: o.scoreNum.toFixed(1) }));

    // último great one
    const gr = valid.filter((o) => o.cat[0] === 'greats').sort((a, b) => b.ts - a.ts);
    const lastGreat = gr[0] ? { name: getAnimalPresentationName(String(gr[0].slug), items), fur: gr[0].fur, when: timeAgo(gr[0]) } : null;

    // ritmo: troféus por semana nas últimas 8 semanas
    let weeks = null;
    if (valid.length) {
        const W = 7 * 86400000, bars = [];
        for (let i = 7; i >= 0; i--) {
            const to = now - i * W, from = to - W;
            const n = valid.filter((o) => o.ts > from && o.ts <= to).length;
            bars.push({ n, label: i === 0 ? 'esta' : '-' + i + 's' });
        }
        const last = [...valid].sort((a, b) => b.ts - a.ts)[0], days = Math.floor((now - last.ts) / 86400000);
        weeks = { bars, max: Math.max(...bars.map((b) => b.n), 1), last30: valid.filter((o) => now - o.ts <= 30 * 86400000).length, sinceLast: days <= 0 ? 'hoje' : days === 1 ? 'ontem' : days + ' dias' };
        if (!bars.some((b) => b.n)) weeks = null;
    }

    // animais campeões e pelagens mais comuns (conta cada animal/pelagem uma vez, mesmo guardado com "-" e "_")
    const seenFur = new Set();
    const tmp = {};
    const add = (slug, n) => { const key = nsl(slug); tmp[key] = Math.max(tmp[key] || 0, n); };
    Object.entries((data && data.diamantes) || {}).forEach(([sl, arr]) => add(sl + '|d', Array.isArray(arr) ? arr.length : 0));
    const sum = {};
    Object.keys(tmp).forEach((k) => { const [sl] = k.split('|'); sum[sl] = (sum[sl] || 0) + tmp[k]; });
    const fcount = {};
    ['pelagens', 'super_raros'].forEach((cat) => Object.entries((data && data[cat]) || {}).forEach(([sl, o]) => Object.entries(o || {}).forEach(([fur, v]) => {
        if (v !== true) return; const key = cat + '|' + nsl(sl) + '|' + fur; if (seenFur.has(key)) return; seenFur.add(key);
        sum[nsl(sl)] = (sum[nsl(sl)] || 0) + 1;
        if (cat === 'pelagens') { const f = String(fur).replace(/^(macho|fêmea|femea)\s/i, '').trim(); fcount[f] = (fcount[f] || 0) + 1; }
    })));
    valid.filter((o) => o.cat[0] === 'greats').forEach((o) => { sum[nsl(o.slug)] = (sum[nsl(o.slug)] || 0) + 1; });
    const topAnimals = Object.entries(sum).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([sl, n]) => ({ name: getAnimalPresentationName(sl, items), n }));
    const topFurs = Object.entries(fcount).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, n]) => ({ name, n }));

    // quase lá
    const goalOf = (n) => [10, 25, 50, 100, 150, 200, 250, 300, 400, 500, 750, 1000].find((g) => g > n) || n + 100;
    const near = [
        { label: 'Diamantes', done: stats.diamonds, color: '#00e5ff' }, { label: 'Pelagens', done: stats.rares, color: '#ff9800' },
        { label: 'Super raros', done: stats.supers, color: '#e040fb' }, { label: 'Great Ones', done: stats.greats, color: '#ffd54f' },
    ].map((c) => { const goal = goalOf(c.done); return { ...c, total: goal, left: goal - c.done, ratio: c.done / goal }; })
     .sort((a, b) => b.ratio - a.ratio).slice(0, 3);

    return { coll, totalAll, bestDia, diaTop, lastGreat, greatCount: gr.length || stats.greats, weeks, topAnimals, topFurs, near };
}

function getMostRecentGrind(data) {
    if (!data || !data.grindSessions || data.grindSessions.length === 0) return null;
    
    const sorted = [...data.grindSessions].sort((a, b) => {
        const dateA = new Date(a.lastUpdate || a.timestamp || a.id || 0).getTime();
        const dateB = new Date(b.lastUpdate || b.timestamp || b.id || 0).getTime();
        
        const valA = isNaN(dateA) ? 0 : dateA;
        const valB = isNaN(dateB) ? 0 : dateB;

        return valB - valA;
    });

    const last = sorted[0];
    const name = getAnimalPresentationName(last.animalSlug, items);
    const reserve = reservesData[last.reserveKey];
    
    return { 
        id: last.id, 
        name, 
        slug: last.animalSlug, 
        reserveName: reserve ? reserve.name : 'Desconhecida', 
        reserveKey: last.reserveKey, 
        kills: last.counts?.total || 0 
    };
}
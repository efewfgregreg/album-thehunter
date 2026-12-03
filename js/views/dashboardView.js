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
        .ic-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
        .ic-head .sc-title { margin: 0; }
        .ic-dots { display: flex; gap: 5px; }
        .ic-dots button { width: 7px; height: 7px; padding: 0; border-radius: 50%; border: none; background: rgba(255,255,255,.22); cursor: pointer; transition: all .25s; }
        .ic-dots button.on { background: var(--primary-color, #00bcd4); width: 18px; border-radius: 99px; }
        .ic-stage { display: grid; }
        .ic-slide { grid-area: 1 / 1; opacity: 0; visibility: hidden; transform: translateY(6px); transition: opacity .45s, transform .45s, visibility .45s; }
        .ic-slide.on { opacity: 1; visibility: visible; transform: none; }
        .ic-big { text-align: center; padding: 6px 0 2px; }
        .ic-big b { display: block; font-family: 'Bebas Neue', cursive; font-size: 2.6rem; line-height: 1; color: #fff; letter-spacing: 1px; }
        .ic-big span { font-size: .7rem; color: #8b94a0; letter-spacing: 1.5px; text-transform: uppercase; }
        .ic-note { margin-top: 8px; font-size: .74rem; color: #9fb3bd; text-align: center; line-height: 1.4; }
        .ic-note b { color: #fff; }
        .pg-row { margin-bottom: 9px; }
        .pg-row:last-child { margin-bottom: 0; }
        .pg-top { display: flex; justify-content: space-between; font-size: .74rem; color: #cfd6dd; margin-bottom: 4px; }
        .pg-top b { color: #fff; }
        .pg-bar { height: 7px; border-radius: 99px; background: rgba(0,0,0,.4); overflow: hidden; }
        .pg-bar i { display: block; height: 100%; border-radius: 99px; background: var(--c, #00bcd4); }
        .ic-kv { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
        .ic-kv > div { background: rgba(0,0,0,.28); border: 1px solid rgba(255,255,255,.06); border-radius: 10px; padding: 8px 6px; text-align: center; }
        .ic-kv b { display: block; font-size: 1.15rem; color: #fff; line-height: 1.1; }
        .ic-kv span { font-size: .62rem; color: #8b94a0; letter-spacing: .8px; text-transform: uppercase; }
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
        .as-animal-name { font-family: 'Bebas Neue', cursive; font-size: 1.8rem; color: #fff; position: relative; z-index: 2; text-transform: uppercase; letter-spacing: 1.5px; margin-top: 3px; }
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
    const gsStats = (() => {
        if (!activeGrind) return null;
        const ss = (savedData.grindSessions || []).find((x) => x.id === activeGrind.id); const c = (ss && ss.counts) || {};
        const n = (v) => (Array.isArray(v) ? v.length : Number(v) || 0);
        const dia = n(c.diamonds), rare = n(c.rares), troll = n(c.trolls), go = n(c.great_ones), tot = Number(c.total) || 0;
        const avg = (k) => (k > 0 ? '1 a cada ' + Math.round(tot / k).toLocaleString('pt-BR') : '—');
        return { dia, rare, troll, go, avgDia: avg(dia + troll), avgRare: avg(rare) };
    })();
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
                            ${card('nav-reserves', '#26c6da', '<i class="fas fa-map"></i>', 'Reservas', 'Mapas &amp; animais')}
                            ${card('nav-grind', '#e040fb', '<i class="fas fa-list"></i>', 'Grinds', 'Contador de abates')}
                            ${card('nav-progresso', '#66bb6a', '<i class="fas fa-chart-line"></i>', 'Progresso', 'Seu avanço no álbum')}
                            ${card('nav-settings', '#9aa3ab', '<i class="fas fa-cog"></i>', 'Ajustes', 'Conta &amp; jogo')}
                        </div>
                    </section>
                    <section>
                        <h3 class="sec-title">Coleções</h3>
                        <div class="card-grid">
                            ${card('nav-greats', 'var(--yellow)', img('greatone_save_icon.png', 'greatone_icon.png'), 'Great Ones', `Lendas · <b>${stats.greats}</b> marcados`)}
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
                        <span class="as-animal-name">${activeGrind.name}</span>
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
                            <div class="ic-slide" data-title="<i class='fas fa-clock-rotate-left'></i> Últimos troféus">
                                ${recent.length ? `<div class="rt-list">${recent.map((t) => `
                                <div class="rt-item">${sImg(t.icon, t.iconFb)}<div class="rt-tx"><b>${t.name}</b><em>${t.kind}${t.fur && t.fur !== t.kind ? ' · ' + t.fur : ''}${t.score ? ' · ' + t.score : ''}</em></div><span class="rt-when">${t.when}</span></div>`).join('')}</div>`
                                    : `<div class="rt-empty">Quando o app ler os troféus do seu save, os mais recentes aparecem aqui.</div>`}
                            </div>
                            ${gsStats ? `<div class="ic-slide" data-title="<i class='fas fa-bolt'></i> Neste grind">
                                <div class="gs-row">
                                    <div class="gs-box">${sImg('diamante_save_icon.png', 'diamante_icon.png')}<b>${gsStats.dia}</b></div>
                                    <div class="gs-box">${sImg('raro_save_icon.png', 'pata_icon.png')}<b>${gsStats.rare}</b></div>
                                    <div class="gs-box">${sImg('greatone_save_icon.png', 'greatone_icon.png')}<b>${gsStats.go}</b></div>
                                    <div class="gs-box">${sImg('troll_save_icon.png', 'fantasma_icon.png')}<b>${gsStats.troll}</b></div>
                                </div>
                                <div class="gs-avg"><span>Média diamante <b>${gsStats.avgDia}</b></span><span>Média raros <b>${gsStats.avgRare}</b></span></div>
                                <div class="ic-note"><b>${activeGrind.kills.toLocaleString('pt-BR')}</b> abates em ${activeGrind.name}</div>
                            </div>` : ''}
                            <div class="ic-slide" data-title="<i class='fas fa-chart-pie'></i> Suas coleções">
                                ${facts.coll.map((c) => `<div class="pg-row" style="--c:${c.color}"><div class="pg-top"><span>${c.label}</span><span><b>${c.done}</b> / ${c.total}</span></div><div class="pg-bar"><i style="width:${Math.max(c.done ? 2 : 0, Math.round(c.done / Math.max(1, c.total) * 100))}%"></i></div></div>`).join('')}
                            </div>
                            ${facts.grinds ? `<div class="ic-slide" data-title="<i class='fas fa-crosshairs'></i> Seus grinds">
                                <div class="ic-big"><b>${facts.grinds.kills.toLocaleString('pt-BR')}</b><span>abates contados em ${facts.grinds.count} grind${facts.grinds.count > 1 ? 's' : ''}</span></div>
                                <div class="ic-kv" style="margin-top:10px">
                                    <div><b>${facts.grinds.dia}</b><span>Diamantes</span></div>
                                    <div><b>${facts.grinds.rare}</b><span>Raros</span></div>
                                    <div><b>${facts.grinds.go}</b><span>Great Ones</span></div>
                                    <div><b>${facts.grinds.troll}</b><span>Trolls</span></div>
                                </div>
                                <div class="ic-note">Mais caçado: <b>${facts.grinds.topName}</b> (${facts.grinds.topKills.toLocaleString('pt-BR')} abates)</div>
                            </div>` : ''}
                            ${facts.bestDia ? `<div class="ic-slide" data-title="<i class='fas fa-gem'></i> Maior diamante">
                                <div class="ic-big"><b>${facts.bestDia.score}</b><span>pontos · ${facts.bestDia.name}</span></div>
                                <div class="ic-note">${facts.bestDia.fur ? facts.bestDia.fur + ' · ' : ''}${facts.bestDia.when}${facts.diaTop3 ? '<br>Seguintes: ' + facts.diaTop3 : ''}</div>
                            </div>` : ''}
                            ${facts.month ? `<div class="ic-slide" data-title="<i class='fas fa-calendar-check'></i> Seu ritmo">
                                <div class="ic-kv">
                                    <div><b>${facts.month.last30}</b><span>Troféus em 30 dias</span></div>
                                    <div><b>${facts.month.total}</b><span>Troféus no álbum</span></div>
                                    <div><b>${facts.month.sinceLast}</b><span>Último troféu</span></div>
                                    <div><b>${facts.month.topKind}</b><span>Mais comum</span></div>
                                </div>
                            </div>` : ''}
                            ${facts.near.length ? `<div class="ic-slide" data-title="<i class='fas fa-bullseye'></i> Quase lá">
                                ${facts.near.map((c) => `<div class="pg-row" style="--c:${c.color}"><div class="pg-top"><span>${c.label}</span><span>faltam <b>${c.left}</b></span></div><div class="pg-bar"><i style="width:${Math.round(c.done / Math.max(1, c.total) * 100)}%"></i></div></div>`).join('')}
                                <div class="ic-note">Para chegar a ${facts.nearGoal}</div>
                            </div>` : ''}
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
        appCard.onclick = () => window.open(SALES_URL + (appCard.classList.contains('has-update') ? '#baixar' : ''), '_blank', 'noopener');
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
    // Great Ones ficam guardados em savedData.greatOnes[animal] (lista) — duplicados por "slug" e "slug_com_underscore"; conta cada um uma vez
    const seen = new Map();
    Object.entries((data && data.greatOnes) || {}).forEach(([k, v]) => {
        const key = String(k).toLowerCase().replace(/-/g, '_');
        const set = seen.get(key) || new Set();
        const list = Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.entries(v).filter(([, x]) => x).map(([n]) => n) : []);
        list.forEach((x) => set.add(typeof x === 'string' ? x : JSON.stringify(x)));
        seen.set(key, set);
    });
    let greats = 0; seen.forEach((set) => { greats += set.size; });
    return {
        greats,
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
        .map((o) => ({ name: getAnimalPresentationName(String(o.slug), items), kind: o.cat[1], fur: o.fur, score: o.score, icon: o.cat[2], iconFb: o.cat[3], when: timeAgo(o) }));
}

// Curiosidades do álbum (alimentam o carrossel do card de informações)
function getAlbumFacts(data, stats) {
    const nm = (v) => (Array.isArray(v) ? v.length : Number(v) || 0);
    const greatsTotal = Object.values(greatsFursData || {}).reduce((a, v) => a + (Array.isArray(v) ? v.length : 0), 0);
    const coll = [
        { label: 'Great Ones', done: stats.greats, total: Math.max(greatsTotal, stats.greats), color: '#ffd54f' },
        { label: 'Diamantes', done: stats.diamonds, total: stats.diamondsTotal, color: '#00e5ff' },
        { label: 'Pelagens raras', done: stats.rares, total: stats.raresTotal, color: '#ff9800' },
        { label: 'Super raros', done: stats.supers, total: stats.supersTotal, color: '#e040fb' },
    ].filter((c) => c.total > 0);
    const ss = (data && data.grindSessions) || [];
    let grinds = null;
    if (ss.length) {
        const g = { count: ss.length, kills: 0, dia: 0, rare: 0, go: 0, troll: 0, topKills: 0, topName: '' };
        ss.forEach((x) => {
            const c = x.counts || {}; const k = Number(c.total) || 0;
            g.kills += k; g.dia += nm(c.diamonds); g.rare += nm(c.rares); g.go += nm(c.great_ones); g.troll += nm(c.trolls);
            if (k > g.topKills) { g.topKills = k; g.topName = getAnimalPresentationName(x.animalSlug, items); }
        });
        if (g.kills > 0) grinds = g;
    }
    const now = Date.now();
    const valid = collectTrophies(data).filter((o) => o.ts <= now + 86400000);
    const dias = valid.filter((o) => o.cat[0] === 'diamantes' && o.scoreNum > 0).sort((a, b) => b.scoreNum - a.scoreNum);
    const bestDia = dias[0] ? { score: dias[0].scoreNum.toFixed(2), name: getAnimalPresentationName(String(dias[0].slug), items), fur: dias[0].fur, when: timeAgo(dias[0]) } : null;
    const diaTop3 = dias.slice(1, 3).map((o) => `${getAnimalPresentationName(String(o.slug), items)} ${o.scoreNum.toFixed(1)}`).join(' · ');
    let month = null;
    if (valid.length) {
        const last = [...valid].sort((a, b) => b.ts - a.ts)[0];
        const days = Math.floor((now - last.ts) / 86400000);
        const kinds = {}; valid.forEach((o) => { kinds[o.cat[1]] = (kinds[o.cat[1]] || 0) + 1; });
        const top = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0];
        month = { last30: valid.filter((o) => now - o.ts <= 30 * 86400000).length, total: valid.length, sinceLast: days <= 0 ? 'hoje' : days === 1 ? 'ontem' : days + ' dias', topKind: top ? top[0] : '—' };
    }
    const goalOf = (n) => [10, 25, 50, 100, 150, 200, 250, 300, 400, 500, 750, 1000].find((g) => g > n) || n + 100;
    const near = [
        { label: 'Diamantes', done: stats.diamonds, color: '#00e5ff' }, { label: 'Pelagens raras', done: stats.rares, color: '#ff9800' },
        { label: 'Super raros', done: stats.supers, color: '#e040fb' }, { label: 'Great Ones', done: stats.greats, color: '#ffd54f' },
    ].map((c) => { const goal = goalOf(c.done); return { ...c, total: goal, left: goal - c.done, ratio: c.done / goal }; })
     .sort((a, b) => b.ratio - a.ratio).slice(0, 3);
    return { coll, grinds, bestDia, diaTop3, month, near, nearGoal: near.map((c) => `${c.total} ${c.label.toLowerCase()}`).join(', ') };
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
import { createCardElement } from '../components/AnimalCard.js';
import { normalizeText, debounce, slugify, showToast, createSafeImgTag } from '../utils.js';
import { renderMainView, renderNavigationHub, savedData, saveData, closeModal, showCustomAlert } from '../main.js';
import { renderHotspotDetailModal } from './reserveView.js'; 
import { items, reservesData, animalHotspotData, rareFursData, diamondFursData, greatsFursData } from '../../data/gameData.js';
import { renderZoneManager, setActiveToolMode } from '../components/ZoneManager.js';
import { createGrindCard } from '../components/GrindCard.js'; 

// =================================================================
// ==================== LÓGICA DO CONTADOR DE GRIND ================
// =================================================================

function openTacticalModal(title, contentHtml) {
    // Injeção de estilos para o Design Premium HUD (Atualizado)
    if (!document.getElementById('tactical-modal-styles')) {
        const style = document.createElement('style');
        style.id = 'tactical-modal-styles';
        style.innerHTML = `
            .tactical-modal-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 15px; }
            .tactical-stat-card { background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.1); padding: 15px; border-radius: 8px; display: flex; flex-direction: column; align-items: center; transition: 0.3s; }
            .tactical-stat-card:hover { border-color: var(--primary-color); background: rgba(0, 188, 212, 0.05); }
            .tactical-stat-card i { color: var(--primary-color); font-size: 1.2rem; margin-bottom: 8px; filter: drop-shadow(0 0 5px var(--primary-color)); }
            .tactical-stat-label { font-family: var(--font-headings); font-size: 0.7rem; color: #aaa; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 5px; }
            .tactical-stat-value { font-size: 1.8rem; font-weight: 800; color: #fff; line-height: 1; }
            
            /* Estilo Otimizado para Listas (Zonas) */
            .zone-list-container { display: flex; flex-direction: column; gap: 8px; }
            .zone-list-item { 
                display: flex; justify-content: space-between; align-items: center; 
                padding: 12px 15px; background: rgba(255,255,255,0.03); 
                border-left: 3px solid var(--primary-color); border-radius: 4px;
                font-size: 0.95rem; transition: 0.2s;
            }
            .zone-list-item:hover { background: rgba(0, 188, 212, 0.1); }
            .zone-time { font-weight: bold; color: var(--primary-color); font-family: monospace; }
            .zone-icon { font-size: 1.1rem; color: #fff; opacity: 0.8; }
        `;
        document.head.appendChild(style);
    }

    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); backdrop-filter:blur(8px); z-index:9999; display:flex; align-items:center; justify-content:center; padding: 20px;';
    
    modal.innerHTML = `
        <div class="modal-content" style="background:linear-gradient(145deg, #1a1a1a, #111); border:1px solid rgba(0, 188, 212, 0.3); padding:25px; border-radius:12px; width:100%; max-width:400px; color:#fff; position:relative; box-shadow:0 15px 40px rgba(0,0,0,0.8);">
            <h3 style="color:var(--primary-color); margin-top:0; margin-bottom:20px; text-transform:uppercase; letter-spacing:2px; font-family:Bebas Neue, sans-serif; text-align:center; border-bottom:1px solid rgba(0, 188, 212, 0.2); padding-bottom:10px;">${title}</h3>
            <div class="zone-list-container" style="font-size:1rem; line-height:1.6;">${contentHtml}</div>
            <button id="close-modal-btn" style="margin-top:25px; width:100%; padding:12px; background:transparent; border:1px solid var(--primary-color); color:var(--primary-color); font-weight:bold; cursor:pointer; text-transform:uppercase; border-radius:4px; transition:0.3s;">Fechar</button>
        </div>
    `;

    modal.querySelector('#close-modal-btn').onmouseover = (e) => { e.target.style.background = 'var(--primary-color)'; e.target.style.color = '#000'; };
    modal.querySelector('#close-modal-btn').onmouseout = (e) => { e.target.style.background = 'transparent'; e.target.style.color = 'var(--primary-color)'; };
    modal.querySelector('#close-modal-btn').onclick = () => document.body.removeChild(modal);
    modal.onclick = (e) => { if(e.target === modal) document.body.removeChild(modal); };
    document.body.appendChild(modal);
}

// ---- HUB DE GRINDS: nível 1 = reservas | nível 2 = grinds da reserva ----
let hubSelectedReserve = null;

function injectGrindHubStyles() {
    if (document.getElementById('grind-hub-v2-styles')) return;
    const st = document.createElement('style');
    st.id = 'grind-hub-v2-styles';
    st.textContent = `
        .gh-top { display:flex; align-items:center; gap:16px; flex-wrap:wrap; padding:6px 0 18px; margin-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.06); }
        .gh-top .gh-spacer { flex:1; }
        .gh-summary { display:flex; gap:22px; color:#9aa; font-size:.7rem; font-weight:700; text-transform:uppercase; letter-spacing:1.2px; }
        .gh-summary b { display:block; font-family:'Bebas Neue',cursive; font-size:1.7rem; color:#fff; letter-spacing:1px; line-height:1; margin-bottom:2px; }
        .gh-section-label { display:flex; align-items:center; gap:12px; margin:22px 0 16px; font-size:.7rem; font-weight:800; letter-spacing:2px; color:#7d8590; text-transform:uppercase; }
        .gh-section-label::after { content:''; flex:1; height:1px; background:linear-gradient(90deg, rgba(255,255,255,.12), transparent); }

        .gh-reserve-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(300px, 1fr)); gap:18px; }
        .gh-reserve-card { position:relative; height:230px; border-radius:14px; overflow:hidden; cursor:pointer; border:1px solid rgba(255,255,255,.1);
            background:#111; box-shadow:0 10px 28px rgba(0,0,0,.55); transition:transform .35s cubic-bezier(.165,.84,.44,1), border-color .3s, box-shadow .3s; }
        .gh-reserve-card:hover { transform:translateY(-6px); border-color:var(--primary-color); box-shadow:0 14px 34px rgba(0,0,0,.7), 0 0 22px rgba(var(--primary-rgb,0,188,212), .25); }
        .gh-rc-bg { position:absolute; inset:0; background-size:cover; background-position:center; transition:transform .6s ease; }
        .gh-reserve-card .gh-rc-bg { background-size:cover; background-position:center 42%; }
        .gh-reserve-card:hover .gh-rc-bg { transform:scale(1.05); }
        .gh-rc-shade { position:absolute; inset:0; background:linear-gradient(180deg, rgba(0,0,0,0) 60%, rgba(0,0,0,.45) 100%); }
        .gh-rc-body { position:absolute; left:0; right:0; bottom:0; }
        .gh-rc-bar { display:grid; grid-template-columns:1fr 1px 1fr; align-items:center; padding:9px 8px; background:rgba(8,10,14,.72); backdrop-filter:blur(6px); border-top:1px solid rgba(255,255,255,.08); }
        .gh-rc-sep { width:1px; height:26px; background:rgba(255,255,255,.14); }
        .gh-rc-stat { text-align:center; }
        .gh-rc-stat b { display:block; font-family:'Bebas Neue',cursive; font-size:1.6rem; line-height:1; color:#fff; letter-spacing:.5px; }
        .gh-rc-stat span { display:block; margin-top:3px; font-size:.58rem; font-weight:800; letter-spacing:1.6px; text-transform:uppercase; color:var(--primary-color); }
        .gh-rc-go { position:absolute; top:14px; right:14px; width:30px; height:30px; border-radius:50%; display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,.55); color:#fff; font-size:.8rem; opacity:0; transform:translateX(-6px); transition:.3s; }
        .gh-reserve-card:hover .gh-rc-go { opacity:1; transform:none; }

        .gh-reserve-hero { position:relative; border-radius:14px; overflow:hidden; height:120px; margin-bottom:6px; border:1px solid rgba(255,255,255,.1); }
        .gh-reserve-hero .gh-rc-bg { filter:brightness(.7); }
        .gh-hero-body { position:absolute; inset:0; padding:0 24px; display:flex; align-items:center; gap:18px; background:linear-gradient(90deg, rgba(0,0,0,.85), rgba(0,0,0,.25)); }
        .gh-hero-back { width:38px; height:38px; border-radius:50%; border:1px solid rgba(255,255,255,.25); background:rgba(0,0,0,.5); color:#fff; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:.25s; flex-shrink:0; }
        .gh-hero-back:hover { background:var(--primary-color); color:#000; border-color:var(--primary-color); }
        .gh-hero-title { font-family:'Bebas Neue',cursive; font-size:2.4rem; letter-spacing:2px; color:#fff; line-height:1; margin:0; }
        .gh-hero-sub { font-size:.68rem; font-weight:800; letter-spacing:1.6px; text-transform:uppercase; color:var(--primary-color); margin-top:4px; }
        @media (max-width:600px) { .gh-reserve-grid { grid-template-columns:1fr; } .gh-summary { display:none; } }
    `;
    document.head.appendChild(st);
}

export function renderGrindHubView(container) {
    injectGrindHubStyles();
    const sessions = savedData.grindSessions || [];

    const grindsByReserve = sessions.reduce((acc, session) => {
        const key = session.reserveKey;
        if (!reservesData[key]) return acc;
        (acc[key] = acc[key] || []).push(session);
        return acc;
    }, {});
    if (hubSelectedReserve && !grindsByReserve[hubSelectedReserve]) hubSelectedReserve = null;
    const inReserve = !!hubSelectedReserve;

    const mainContent = container.closest('.main-content');
    if (mainContent) {
        clearGrindHeader(mainContent);
        const headerTitle = mainContent.querySelector('.page-header h2');
        const backButton = mainContent.querySelector('.page-header .back-button');
        if (headerTitle) headerTitle.textContent = 'MEUS GRINDS';
        if (backButton) {
            backButton.innerHTML = `<i class="fas fa-arrow-left"></i>`;
            backButton.title = inReserve ? 'Voltar às reservas' : 'Voltar ao Menu Principal';
            backButton.onclick = () => {
                if (hubSelectedReserve) { hubSelectedReserve = null; renderGrindHubView(container); }
                else renderNavigationHub();
            };
        }
    }

    const ts = (s) => { const t = new Date(s.lastUpdate || s.lastActivity || 0).getTime(); return isNaN(t) ? 0 : t; };
    const killsOf = (list) => list.reduce((n, s) => n + (s.counts?.total || 0), 0);

    container.innerHTML = `
        <div class="grind-hub-container">
            <div class="gh-top">
                <button class="action-btn-primary" id="btn-new-grind"><i class="fas fa-plus"></i> NOVO GRIND</button>
                <div class="gh-spacer"></div>
                <div class="gh-summary">
                    <div><b>${Object.keys(grindsByReserve).length}</b>Reservas</div>
                    <div><b>${sessions.length}</b>Grinds</div>
                    <div><b>${killsOf(sessions).toLocaleString('pt-BR')}</b>Abates</div>
                </div>
            </div>
            <div id="active-grinds-list" class="hub-list-area"></div>
        </div>
    `;
    const listArea = container.querySelector('#active-grinds-list');
    container.querySelector('#btn-new-grind').onclick = () => renderNewGrindAnimalSelection(container);

    if (sessions.length === 0 || Object.keys(grindsByReserve).length === 0) {
        listArea.innerHTML = `
            <div class="empty-state-container">
                <div class="empty-icon-circle"><i class="fas fa-crosshairs"></i></div>
                <h3 class="empty-state-title">Nenhum Grind Ativo</h3>
                <p class="empty-state-message">Inicie um novo projeto de caça para rastrear seus abates e troféus.</p>
            </div>`;
        return;
    }

    // ---------- NÍVEL 2: grinds de uma reserva ----------
    if (inReserve) {
        const key = hubSelectedReserve;
        const list = grindsByReserve[key];

        const grid = document.createElement('div');
        grid.className = 'grinds-grid';
        const clean = (str) => str ? str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '') : '';
        [...list].sort((a, b) => ts(b) - ts(a)).forEach(session => {
            const target = clean(session.animalSlug);
            const animalName = items.find(item => clean(item) === target || clean(slugify(item)) === target);
            grid.appendChild(createGrindCard(session, animalName, () => renderGrindCounterView(session.id)));
        });
        listArea.appendChild(grid);
        return;
    }

    // ---------- NÍVEL 1: cards de reservas ----------
    const label = document.createElement('div');
    label.className = 'gh-section-label';
    label.textContent = 'Suas reservas';
    listArea.appendChild(label);

    const grid = document.createElement('div');
    grid.className = 'gh-reserve-grid';
    Object.keys(grindsByReserve)
        .sort((a, b) => Math.max(...grindsByReserve[b].map(ts)) - Math.max(...grindsByReserve[a].map(ts)))
        .forEach(key => {
            const reserve = reservesData[key];
            const list = grindsByReserve[key];
            const card = document.createElement('div');
            card.className = 'gh-reserve-card';
            card.title = reserve.name;
            card.innerHTML = `
                <div class="gh-rc-bg" style="background-image:url('${reserve.image}')"></div>
                <div class="gh-rc-shade"></div>
                <div class="gh-rc-go"><i class="fas fa-chevron-right"></i></div>
                <div class="gh-rc-body">
                    <div class="gh-rc-bar">
                        <div class="gh-rc-stat"><b>${list.length}</b><span>${list.length === 1 ? 'Grind' : 'Grinds'}</span></div>
                        <div class="gh-rc-sep"></div>
                        <div class="gh-rc-stat"><b>${killsOf(list).toLocaleString('pt-BR')}</b><span>Abates</span></div>
                    </div>
                </div>`;
            card.onclick = () => { hubSelectedReserve = key; renderGrindHubView(container); };
            grid.appendChild(card);
        });
    listArea.appendChild(grid);
}

function renderNewGrindAnimalSelection(container) {
    const mainContent = container.closest('.main-content');
    clearGrindHeader(mainContent);
    const header = mainContent.querySelector('.page-header h2');
    const backButton = mainContent.querySelector('.page-header .back-button');

    if (header) header.textContent = 'SELECIONE UM ANIMAL';
    if (backButton) {
        backButton.innerHTML = '<i class="fas fa-arrow-left"></i> Voltar para o Hub';
        backButton.onclick = () => renderMainView('grind');
    }

    container.innerHTML = ''; 

    const style = document.createElement('style');
    style.textContent = `
        .search-wrapper { position: relative; margin: 0 auto 30px auto; max-width: 800px; width: 95%; }
        .search-wrapper input { width: 100%; padding: 15px 45px 15px 45px; background: #222; border: 2px solid #333; border-radius: 50px; color: white; font-size: 1rem; outline: none; }
        .animal-card.hidden-card { display: none !important; }
    `;
    container.appendChild(style);

    const searchWrapper = document.createElement('div');
    searchWrapper.className = 'search-wrapper';
    searchWrapper.innerHTML = `
        <i class="fas fa-search search-icon" style="position:absolute; left:15px; top:50%; transform:translateY(-50%); color:#00bcd4;"></i>
        <input type="text" placeholder="Buscar por nome..." id="animal-search-input">
        <i class="fas fa-times clear-btn" style="position:absolute; right:15px; top:50%; transform:translateY(-50%); color:#666; cursor:pointer; display:none;"></i>
    `;
    container.appendChild(searchWrapper);

    const grid = document.createElement('div');
    grid.className = 'album-grid selection-mode';
    container.appendChild(grid);

    const grindableAnimals = items.filter(animal => {
        const slug = slugify(animal);
        let animalData = null;
        for (const reserveKey in animalHotspotData) {
            if (animalHotspotData[reserveKey][slug]) { animalData = animalHotspotData[reserveKey][slug]; break; }
        }
        return !!animalData;
    });

    grindableAnimals.sort().forEach(animalName => {
        const slug = slugify(animalName);
        const card = createCardElement(animalName);
        card.classList.add('animal-card');
        card.setAttribute('data-name', normalizeText(animalName) || animalName.toLowerCase());
        card.addEventListener('click', () => renderReserveSelectionForGrind(container, slug));
        grid.appendChild(card);
    });

    const filterInput = searchWrapper.querySelector('input');
    const iconClear = searchWrapper.querySelector('.clear-btn');
    
    filterInput.addEventListener('input', () => {
        const term = normalizeText(filterInput.value) || filterInput.value.toLowerCase();
        iconClear.style.display = term.length > 0 ? 'block' : 'none';
        grid.querySelectorAll('.animal-card').forEach(card => {
            card.classList.toggle('hidden-card', !(card.getAttribute('data-name') || '').includes(term));
        });
    });
}

async function renderReserveSelectionForGrind(container, animalSlug) {
    const mainContent = container.closest('.main-content');
    clearGrindHeader(mainContent);
    const header = mainContent.querySelector('.page-header h2');
    const animalName = items.find(item => slugify(item) === animalSlug);

    header.textContent = `Selecione a Reserva para ${animalName}`;
    mainContent.querySelector('.page-header .back-button').onclick = () => renderNewGrindAnimalSelection(container);

    container.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'reserves-grid';
    container.appendChild(grid);

    Object.entries(reservesData).filter(([_, data]) => data.animals.includes(animalSlug)).sort((a, b) => a[1].name.localeCompare(b[1].name)).forEach(([reserveKey, reserve]) => {
        const card = document.createElement('div');
        card.className = 'reserve-card';
        card.innerHTML = `<img src="${reserve.image}"><h3>${reserve.name}</h3>`;
        card.addEventListener('click', async () => {
            const newSession = { id: Date.now(), animalSlug, reserveKey, startDate: new Date().toISOString(), counts: { total: 0, diamonds: [], rares: [], super_raros: [], trolls: [], great_ones: [] }, zones: [] };
            if (!savedData.grindSessions) savedData.grindSessions = [];
            savedData.grindSessions.push(newSession);
            saveData(savedData);
            await showCustomAlert(`Grind de ${animalName} iniciado!`, 'Sucesso');
            renderGrindCounterView(newSession.id);
        });
        grid.appendChild(card);
    });
}

// ------------------------------------------------------------------ cabeçalho do Grind Ativo
// [← MEUS GRINDS]      GRIND ATIVO      (animal · reserva embaixo do título). O botão voltar era criado vazio e por isso não aparecia.
function injectGrindHeaderStyles() {
    if (document.getElementById('ga-header-styles')) return;
    const st = document.createElement('style'); st.id = 'ga-header-styles';
    st.textContent = `
        .page-header.ga-header{display:grid!important;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)!important;align-items:center!important;height:auto!important;min-height:66px;padding:10px 20px!important;margin:0 0 16px!important;
            border-bottom:1px solid rgba(0,188,212,.35)!important;background:none!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;position:relative!important}
        .page-header.ga-header h2{grid-column:2!important;grid-row:1!important;justify-self:center!important;display:flex!important;flex-direction:column;align-items:center;gap:4px;margin:0!important;text-align:center;line-height:1!important;font-size:1.55rem!important;letter-spacing:2px}
        .ga-header .ga-title{text-transform:uppercase}
        .ga-header .ga-sub{font:600 .68rem Montserrat,sans-serif;letter-spacing:1.4px;color:#8fa3ad;text-transform:uppercase;max-width:46vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .page-header.ga-header .back-button{grid-column:1!important;grid-row:1!important;justify-self:start!important;align-self:center!important;position:static!important;display:inline-flex!important;align-items:center;gap:9px;
            padding:9px 16px!important;border-radius:22px!important;background:rgba(0,188,212,.12)!important;border:1px solid rgba(0,188,212,.5)!important;color:#7fe9f8!important;box-shadow:none!important;
            font:700 .78rem Montserrat,sans-serif!important;letter-spacing:1px;text-transform:uppercase;cursor:pointer;white-space:nowrap;transform:none!important}
        .page-header.ga-header .back-button:hover{background:var(--primary-color,#00bcd4)!important;color:#001417!important;border-color:var(--primary-color,#00bcd4)!important}
        .page-header.ga-header .back-button:focus-visible{outline:2px solid #fff;outline-offset:2px}
        @media(max-width:560px){.page-header.ga-header{padding:8px 12px!important}.ga-header .back-button span{display:none}.page-header.ga-header .back-button{padding:11px 14px!important}.ga-header .ga-sub{max-width:52vw}.page-header.ga-header h2{font-size:1.25rem!important}}
    `;
    document.head.appendChild(st);
}
function setGrindHeader(mainContent, { title, sub, back, backTitle, onBack }) {
    const ph = mainContent && mainContent.querySelector('.page-header'); if (!ph) return;
    injectGrindHeaderStyles();
    const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    ph.classList.add('ga-header');
    const h2 = ph.querySelector('h2'); if (h2) h2.innerHTML = `<span class="ga-title">${esc(title)}</span>${sub ? `<span class="ga-sub">${esc(sub)}</span>` : ''}`;
    const btn = ph.querySelector('.back-button');
    if (btn) { btn.innerHTML = `<i class="fas fa-arrow-left"></i><span>${esc(back)}</span>`; btn.title = backTitle || back; btn.setAttribute('aria-label', backTitle || back); btn.onclick = onBack; }
}
/** As outras telas do grind usam o mesmo cabeçalho do jeito antigo: tira o visual novo ao sair do Grind Ativo. */
function clearGrindHeader(mainContent) {
    const ph = mainContent && mainContent.querySelector('.page-header'); if (!ph || !ph.classList.contains('ga-header')) return;
    ph.classList.remove('ga-header');
    const h2 = ph.querySelector('h2'); if (h2) h2.textContent = h2.textContent;
}


// ---------------------------------------------------------------- modo mini (janela pequena, sempre visível)
const MINI_CSS = `
@media (max-width:760px){
  .grind-v3-card .gv-stats,.grind-v3-card .gv-actions{display:none!important}
  .grind-v3-card .gv-top{padding:10px 12px!important}
  .grind-v3-card .gv-name{font-size:1.5rem!important}
  .grind-v3-card .gv-thumb{width:40px!important;height:40px!important;flex-basis:40px!important}
  .grind-v3-card .v3-counter-deck{margin:8px!important;padding:10px!important}
  .grind-v3-card #v3-kill-input{font-size:2rem!important}
  .grind-v3-card #specials-grid-container{grid-template-columns:1fr 1fr 1fr!important;gap:8px!important;padding:0 8px 8px!important}
  .grind-v3-card .v5-control-tile{padding:8px!important}
  .grind-v3-card .gv-reset-row{margin:0 8px 8px!important}
}
@media (max-width:480px){
  .grind-v3-card #specials-grid-container{grid-template-columns:1fr 1fr!important}
}
body.hc-mini .grind-v3-card .gv-stats,body.hc-mini .grind-v3-card .gv-actions,body.hc-mini #hc-auto-panel,body.hc-mini .ga-header,body.hc-mini .gv-more{display:none!important}
body.hc-mini .grind-container{padding:0!important;margin:0!important;max-width:none!important}
body.hc-mini .grind-v3-card{border-radius:0!important;margin:0!important;max-width:none!important;width:100%!important}
body.hc-mini .grind-v3-card .gv-top{padding:6px 10px!important}
body.hc-mini .grind-v3-card .gv-name{font-size:1.25rem!important}
body.hc-mini .grind-v3-card .gv-chip{display:none!important}
body.hc-mini .grind-v3-card .gv-thumb{width:32px!important;height:32px!important;flex-basis:32px!important}
body.hc-mini .grind-v3-card .v3-counter-deck{margin:6px!important;padding:8px!important}
body.hc-mini .grind-v3-card #v3-kill-input{font-size:1.8rem!important}
body.hc-mini .grind-v3-card .gv-reset-row{margin:0 6px 6px!important}
body.hc-mini .grind-v3-card .gv-reset-row button{padding:6px 8px!important;font-size:.66rem!important}
body.hc-mini .grind-v3-card #specials-grid-container{grid-template-columns:1fr 1fr!important;gap:6px!important;padding:0 6px 6px!important}
body.hc-mini .grind-v3-card .v5-control-tile{padding:6px!important}
body.hc-mini .grind-v3-card .tile-avg{grid-column:auto!important;align-self:stretch;display:flex;flex-direction:column;justify-content:center;padding:6px 8px!important}   /* as médias ocupam o espaço ao lado do Troll */
.gv-mini-btn{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.18);color:#cfd8dc;border-radius:10px;padding:7px 10px;font-weight:800;font-size:.72rem;cursor:pointer;white-space:nowrap}
.gv-mini-btn:hover{border-color:var(--primary-color,#00bcd4);color:#fff}
`;
const miniPref = () => { try { return localStorage.getItem('hcMini') === '1'; } catch (e) { return false; } };
const setMiniPref = (v) => { try { localStorage.setItem('hcMini', v ? '1' : '0'); } catch (e) {} };
let miniApplied = false, miniTimer = null;
function miniSync() {
    const onCounter = !!document.getElementById('gv-menu');         // só vale na tela do contador do grind
    const want = miniPref() && onCounter;
    const lbl = document.getElementById('gv-mini-btn');
    if (lbl) lbl.innerHTML = miniPref() ? '<i class="fas fa-up-right-and-down-left-from-center"></i> Tela cheia' : '<i class="fas fa-down-left-and-up-right-to-center"></i> Mini';
    if (want === miniApplied) return;
    miniApplied = want;
    document.body.classList.toggle('hc-mini', want);
    try { const d = window.hunterDesktop; if (d && d.win && d.win.mini) d.win.mini(want); } catch (e) {}
}
function setupMini() {
    if (!document.getElementById('hc-mini-styles')) { const st = document.createElement('style'); st.id = 'hc-mini-styles'; st.textContent = MINI_CSS; document.head.appendChild(st); }
    const top = document.querySelector('.grind-v3-card .gv-top');
    if (top && !document.getElementById('gv-mini-btn')) {
        const b = document.createElement('button'); b.id = 'gv-mini-btn'; b.className = 'gv-mini-btn'; b.type = 'button'; b.title = 'Alternar entre tela cheia e janela mini (sempre visível). Duplo clique no topo também alterna.';
        b.onclick = (e) => { e.stopPropagation(); setMiniPref(!miniPref()); miniSync(); };
        top.insertBefore(b, top.querySelector('.gv-more'));
        top.ondblclick = () => { setMiniPref(!miniPref()); miniSync(); };
    }
    miniSync();
    if (!miniTimer) miniTimer = setInterval(miniSync, 1200);      // saiu da tela do contador: a janela volta ao normal sozinha
}

function injectGvStyles(){
    if (document.getElementById('gv-styles')) return;
    const st = document.createElement('style'); st.id = 'gv-styles';
    st.textContent = `
    .grind-v3-card .gv-top{display:flex!important;align-items:center;gap:14px;padding:16px 18px;background:#14161b!important;border-bottom:1px solid rgba(255,255,255,.06);position:relative;border-radius:14px 14px 0 0}
    .grind-v3-card .gv-thumb{width:52px;height:52px;flex:0 0 52px;border-radius:12px;background-size:cover;background-position:center;border:1px solid rgba(255,255,255,.12)}
    .grind-v3-card .gv-id{flex:1;min-width:0}
    .grind-v3-card .gv-name{margin:0!important;font-family:'Bebas Neue',sans-serif;font-size:2rem!important;letter-spacing:1.5px;line-height:1.05;color:#fff!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:none!important}
    .grind-v3-card .gv-chip{display:inline-flex;align-items:center;gap:6px;margin-top:4px;font-size:.72rem;color:#9aa3ad;background:rgba(255,255,255,.06);padding:2px 10px;border-radius:99px}
    .grind-v3-card .gv-more{position:relative}
    .grind-v3-card .gv-more-btn{width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,.1);background:transparent;color:#9aa3ad;cursor:pointer}
    .grind-v3-card .gv-more-btn:hover{color:#fff;background:rgba(255,255,255,.08)}
    .grind-v3-card .gv-menu{position:absolute;right:0;top:42px;z-index:20;background:#1d2026;border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:4px;min-width:160px;box-shadow:0 8px 24px rgba(0,0,0,.5)}
    .grind-v3-card .gv-menu[hidden]{display:none!important}
    .grind-v3-card .gv-menu button{width:100%;text-align:left;background:transparent;border:none;color:#ff6b6b;padding:10px 12px;border-radius:8px;cursor:pointer;font-weight:600}
    .grind-v3-card .gv-menu button:hover{background:rgba(255,82,82,.12)}
    .grind-v3-card .gv-menu button.gv-mn-neutral{color:#dfe7ec}
    .grind-v3-card .gv-menu button.gv-mn-neutral:hover{background:rgba(0,188,212,.14)}
    .grind-v3-card .gv-menu{min-width:220px}
    .grind-v3-card .gv-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:12px 16px 0}
    .grind-v3-card .gv-stats span{display:flex;flex-direction:column;gap:2px;background:rgba(255,255,255,.04);border-radius:10px;padding:8px 6px;text-align:center}
    .grind-v3-card .gv-stats em{font-style:normal;font-size:.6rem;text-transform:uppercase;letter-spacing:1px;color:#8b94a0}
    .grind-v3-card .gv-stats b{font-size:.95rem;color:#fff}
    .grind-v3-card .tile-avg{display:flex!important;flex-direction:column;justify-content:center;gap:8px;padding:12px 14px!important}
    .grind-v3-card .tile-avg .av-row{display:flex;align-items:center;gap:10px}
    .grind-v3-card .tile-avg .av-row+.av-row{border-top:1px solid rgba(255,255,255,.06);padding-top:8px}
    .grind-v3-card .tile-avg .av-ic{width:30px;height:30px;object-fit:contain;flex:0 0 30px}
    .grind-v3-card .tile-avg .av-tx{display:flex;flex-direction:column;line-height:1.15;min-width:0}
    .grind-v3-card .tile-avg .av-tx em{font-style:normal;font-size:.62rem;letter-spacing:1px;text-transform:uppercase;color:#8b94a0}
    .grind-v3-card .tile-avg .av-tx b{font-size:1.05rem;color:#fff;font-weight:700}
    .grind-v3-card .gv-actions{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:0 15px 8px}
    .grind-v3-card .gv-actions button{padding:12px 6px;background:#1d2026;border:1px solid rgba(255,255,255,.1);color:var(--primary-color);font-weight:700;border-radius:10px;cursor:pointer;font-size:.82rem;text-transform:uppercase;letter-spacing:.5px}
    .grind-v3-card .gv-actions button:hover{border-color:var(--primary-color);background:rgba(0,188,212,.1)}
    @media(max-width:520px){.grind-v3-card .gv-stats{grid-template-columns:repeat(2,1fr)}.grind-v3-card .gv-actions{grid-template-columns:1fr}}
    `;
    document.head.appendChild(st);
}

// =================================================================
// ===== PENDÊNCIAS (Great One / pelagem rara com variação a escolher depois) + ZERAR CONTADORES =====
// =================================================================
const pendList = () => { if (!Array.isArray(savedData.pendingPicks)) savedData.pendingPicks = []; return savedData.pendingPicks; };
const pendChanged = () => { try { window.dispatchEvent(new Event('hc-pending-changed')); } catch (e) {} };
export function listPending(sessionId) {
    const l = Array.isArray(savedData.pendingPicks) ? savedData.pendingPicks : [];
    return sessionId == null ? l.slice() : l.filter(p => String(p.sessionId) === String(sessionId));
}
export function addPending(p) {
    const l = pendList();
    if (p.entryId != null && l.some(x => x.kind === p.kind && x.entryId === p.entryId)) return;
    l.push({ id: Date.now() * 100 + Math.floor(Math.random() * 100), at: Date.now(), ...p });
    saveData(savedData); pendChanged();
}
function dropPending(id) {
    const l = pendList(), i = l.findIndex(x => x.id === id);
    if (i >= 0) l.splice(i, 1);
    pendChanged();
}
export function dropPendingByEntry(entryId) {
    const l = pendList(); let n = 0;
    for (let i = l.length - 1; i >= 0; i--) if (l[i].entryId === entryId) { l.splice(i, 1); n++; }
    if (n) { saveData(savedData); pendChanged(); }
}
const hcTouch = (s) => { try { window.dispatchEvent(new CustomEvent('hc-session-changed', { detail: { id: s.id } })); } catch (e) {} };
const redrawIfCounter = (sessionId) => { if (document.getElementById('gv-menu')) renderGrindCounterView(sessionId); };

function openRarePendingPicker(p, session, onDone) {
    const sl = session.animalSlug, gk = p.sx === 'Macho' ? 'macho' : 'femea';
    const animalName = items.find(i => String(i).toLowerCase().replace(/[^a-z0-9]/g, '') === String(sl).toLowerCase().replace(/[^a-z0-9]/g, '')) || String(sl).replace(/[-_]/g, ' ');
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.78);z-index:100000;display:flex;align-items:center;justify-content:center;padding:12px;';
    const card = document.createElement('div');
    card.style.cssText = 'width:min(760px,100%);max-height:90vh;overflow:auto;background:#161b20;border:1px solid rgba(0,188,212,.4);border-radius:16px;padding:18px;color:#fff;';
    card.innerHTML = `<h3 style="margin:0 0 4px;color:var(--primary-color);letter-spacing:1px;">QUAL VARIAÇÃO? — ${String(animalName).toUpperCase()} (${p.list === 'super_raros' ? 'SUPER RARO' : 'RARO'})</h3>
        <p style="margin:0 0 12px;color:#9fb3bd;font-size:.8rem;">Escolha o card igual ao animal que você abateu (${p.sx}).</p>
        <div class="fur-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;"></div>
        <div style="text-align:right;margin-top:14px;"><button class="btn-action" id="pp-later" style="cursor:pointer;">DECIDIR DEPOIS</button></div>`;
    wrap.appendChild(card); document.body.appendChild(wrap);
    card.querySelector('#pp-later').onclick = () => wrap.remove();
    const grid = card.querySelector('.fur-grid');
    (p.cands || []).forEach((name) => {
        const fs = slugify(name);
        const b = document.createElement('div');
        b.className = 'fur-card incomplete'; b.style.cursor = 'pointer';
        b.innerHTML = createSafeImgTag(`animais/pelagens/${sl}_${fs}_${gk}.png`, `animais/pelagens/${sl}_${fs}.png`, `animais/${sl}.png`, name) + `<div class="fur-name" style="font-weight:700;text-align:center;margin-top:6px;text-transform:uppercase;font-size:.8rem;">${p.sx} ${name}</div>`;
        b.onclick = () => {
            const furName = `${p.sx} ${name}`;
            const e = (session.counts[p.list] || []).find(x => x.id === p.entryId);
            if (e) e.furName = furName;
            const bag = p.list === 'rares' ? 'pelagens' : 'super_raros';
            if (!savedData[bag]) savedData[bag] = {};
            if (!savedData[bag][sl]) savedData[bag][sl] = {};
            savedData[bag][sl][furName] = true;
            dropPending(p.id); saveData(savedData);
            wrap.remove(); showToast(`Marcado: ${furName}`);
            window.dispatchEvent(new CustomEvent('hc-session-changed', { detail: { id: session.id } }));
            redrawIfCounter(session.id);
            if (onDone) onDone();
        };
        grid.appendChild(b);
    });
}
export function resolvePending(id, onDone) {
    const p = pendList().find(x => x.id === id); if (!p) { if (onDone) onDone(); return; }
    const s = (savedData.grindSessions || []).find(x => String(x.id) === String(p.sessionId));
    if (!s) { dropPending(id); saveData(savedData); if (onDone) onDone(); return; }      // o grind foi excluído
    if (p.kind === 'great') openGrindDetailModal(s.id, 'great_ones', 0, { pendingId: id, onDone });
    else openRarePendingPicker(p, s, onDone);
}
// abre uma pendência atrás da outra; para quando a pessoa fecha uma janela sem escolher
export function resolveNextPending(sessionId) {
    const p = listPending(sessionId)[0]; if (!p) return;
    resolvePending(p.id, () => setTimeout(() => resolveNextPending(sessionId), 250));
}
function hcChoiceModal({ title, text, note, buttons }) {
    return new Promise((resolve) => {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.78);z-index:100001;display:flex;align-items:center;justify-content:center;padding:14px;';
        const card = document.createElement('div');
        card.style.cssText = 'width:min(460px,100%);background:#161b20;border:1px solid rgba(0,188,212,.4);border-radius:16px;padding:20px;color:#fff;';
        card.innerHTML = `<h3 style="margin:0 0 8px;color:var(--primary-color);letter-spacing:1px;font-size:1.05rem;">${title}</h3>
            <p style="margin:0 0 6px;font-size:.92rem;line-height:1.4;">${text}</p>
            ${note ? `<p style="margin:0 0 14px;font-size:.76rem;line-height:1.35;color:#9fb3bd;">${note}</p>` : '<div style="height:10px"></div>'}
            <div class="hc-ch-btns" style="display:flex;flex-direction:column;gap:8px;"></div>`;
        wrap.appendChild(card); document.body.appendChild(wrap);
        const box = card.querySelector('.hc-ch-btns');
        buttons.forEach((b) => {
            const el = document.createElement('button');
            el.className = 'btn-action';
            el.style.cssText = 'cursor:pointer;padding:11px 14px;font-weight:700;' + (b.primary ? 'border-color:var(--primary-color);color:var(--primary-color);background:rgba(0,188,212,.15);' : '');
            el.textContent = b.label;
            el.onclick = () => { wrap.remove(); resolve(b.value); };
            box.appendChild(el);
        });
    });
}
// depois de registrar um Great One: continuar com os mesmos números ou zerar o contador
async function afterGreatRegistered(session, onDone) {
    const ch = await hcChoiceModal({
        title: 'GREAT ONE REGISTRADO!',
        text: 'O que fazer com o contador deste grind?',
        note: 'Os números do Great já ficaram guardados no histórico. Zerar mantém os Great Ones e dá para desfazer depois.',
        buttons: [{ label: 'Continuar com os mesmos números', value: 'keep' }, { label: 'Zerar o contador', value: 'reset', primary: true }]
    });
    if (ch === 'reset') { resetSessionCounters(session.id); redrawIfCounter(session.id); showToast('Contadores zerados.'); }
    if (onDone) onDone();
}

export function resetSessionCounters(sessionId) {
    const s = (savedData.grindSessions || []).find(x => x.id === sessionId); if (!s) return;
    const c = s.counts, arr = (k) => Array.isArray(c[k]) ? c[k] : [];
    s.lastReset = { at: Date.now(), total: c.total || 0, diamonds: arr('diamonds'), trolls: arr('trolls'), rares: arr('rares'), super_raros: arr('super_raros') };
    s.resets = [...(s.resets || []), { at: s.lastReset.at, total: s.lastReset.total, diamonds: s.lastReset.diamonds.length, trolls: s.lastReset.trolls.length, rares: s.lastReset.rares.length, super_raros: s.lastReset.super_raros.length }].slice(-30);
    c.total = 0; c.diamonds = []; c.trolls = []; c.rares = []; c.super_raros = [];      // Great One e as marcações do álbum ficam
    if (s.auto) s.auto.startedAt = Date.now();
    saveData(savedData);
    window.dispatchEvent(new CustomEvent('hc-session-changed', { detail: { id: s.id } }));
}
export function undoResetCounters(sessionId) {
    const s = (savedData.grindSessions || []).find(x => x.id === sessionId); if (!s || !s.lastReset) return false;
    const r = s.lastReset, c = s.counts, arr = (k) => Array.isArray(c[k]) ? c[k] : [];
    c.total = (r.total || 0) + (c.total || 0);
    ['diamonds', 'trolls', 'rares', 'super_raros'].forEach(k => { c[k] = [...(r[k] || []), ...arr(k)]; });
    s.lastReset = null; saveData(savedData);
    window.dispatchEvent(new CustomEvent('hc-session-changed', { detail: { id: s.id } }));
    return true;
}
function drawPendingBanner(sessionId) {
    const old = document.getElementById('gv-pending'); if (old) old.remove();
    const host = document.querySelector('.grind-v3-card .gv-actions'); if (!host) return;
    const list = listPending(sessionId); if (!list.length) return;
    if (!document.getElementById('gv-pend-style')) {
        const st = document.createElement('style'); st.id = 'gv-pend-style';
        st.textContent = `.gv-pending{margin:0 15px 10px;padding:10px 12px;border-radius:12px;background:rgba(255,179,0,.10);border:1px solid rgba(255,179,0,.45);display:flex;align-items:center;gap:10px;flex-wrap:wrap}
        .gv-pending .gp-tx{flex:1;min-width:180px;font-size:.82rem;color:#ffd47a;line-height:1.3}.gv-pending .gp-tx b{color:#fff}
        .gv-pending .gp-btn{background:#ffb300;color:#241800;border:0;border-radius:8px;padding:9px 14px;font-weight:800;letter-spacing:.5px;cursor:pointer}`;
        document.head.appendChild(st);
    }
    const g = list.filter(p => p.kind === 'great').length, r = list.length - g;
    const parts = []; if (g) parts.push(`<b>${g}</b> Great One${g > 1 ? 's' : ''} sem pelagem`); if (r) parts.push(`<b>${r}</b> pelagem${r > 1 ? 's' : ''} rara${r > 1 ? 's' : ''} sem variação`);
    const box = document.createElement('div'); box.id = 'gv-pending'; box.className = 'gv-pending';
    box.innerHTML = `<i class="fas fa-bell" style="color:#ffb300"></i><div class="gp-tx">Falta escolher: ${parts.join(' · ')}.</div><button class="gp-btn">ESCOLHER AGORA</button>`;
    box.querySelector('.gp-btn').onclick = () => resolveNextPending(sessionId);
    host.parentNode.insertBefore(box, host);
}
if (typeof window !== 'undefined') {
    window.hcPending = { list: listPending, add: addPending, drop: dropPending, dropByEntry: dropPendingByEntry, resolve: resolvePending, resolveNext: resolveNextPending };
}

export async function renderGrindCounterView(sessionId) {
    const session = savedData.grindSessions.find(s => s.id === sessionId);
    if (!session) return renderMainView('grind');

    session.lastUpdate = new Date().toISOString();
    saveData(savedData); 

    const { animalSlug, reserveKey } = session;
    
    // Função de higienização para garantir correspondência idêntica e tolerante a hífens/sublinhados
    const cleanString = (str) => {
        return str ? str.toLowerCase()
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "")
                        .replace(/[^a-z0-9]/g, "")
                        .trim() : "";
    };

    const targetSlugClean = cleanString(animalSlug);

    // Encontra o nome do animal mapeado na lista oficial de forma flexível
    const animalName = items.find(item => 
        cleanString(item) === targetSlugClean || 
        cleanString(slugify(item)) === targetSlugClean
    ) || (animalSlug ? animalSlug.charAt(0).toUpperCase() + animalSlug.slice(1).replace(/[-_]/g, ' ') : "Animal Desconhecido");

    const reserveName = reservesData[reserveKey]?.name || "Reserva Desconhecida";

    // Realiza a busca tolerante dentro do animalHotspotData da reserva
    let hotspotInfo = {};
    let verifiedHotspotKey = animalSlug;
    
    if (animalHotspotData[reserveKey]) {
        const matchingKey = Object.keys(animalHotspotData[reserveKey]).find(key => cleanString(key) === targetSlugClean);
        if (matchingKey) {
            hotspotInfo = animalHotspotData[reserveKey][matchingKey];
            verifiedHotspotKey = matchingKey; // Preserva a chave correta para o modal do mapa
        }
    }
    
    const mainContent = document.querySelector('.main-content');
    const container = mainContent.querySelector('.content-container');
    setGrindHeader(mainContent, { title: 'Grind ativo', sub: '', back: 'Meus grinds', backTitle: 'Voltar para Meus Grinds', onBack: () => renderMainView('grind') });

    container.innerHTML = '';
    injectGvStyles();
    const totalKills = session.counts.total || 0;
    const percentage = Math.min((totalKills / 3000) * 100, 100);

    // Preparação dos Modais
    const pop = hotspotInfo.population || { machos: 0, femeas: 0, zonasGrupo: 0, solos: 0 };
    // Define o tipo prioritário: 'drink' primeiro, senão 'eat'
    const hasDrink = hotspotInfo.schedules?.some(s => s.type === 'drink');
    const priorityType = hasDrink ? 'drink' : 'eat';

    const schedulesList = hotspotInfo.schedules ? hotspotInfo.schedules.map(s => {
        const isPriority = s.type === priorityType;
        return `
            <div class="zone-list-item ${isPriority ? 'zone-highlight' : ''}" style="${isPriority ? 'border-left: 4px solid var(--primary-color); background: rgba(0, 188, 212, 0.15); box-shadow: 0 0 10px rgba(0, 188, 212, 0.2);' : ''}">
                <span class="${isPriority ? 'zone-time-highlight' : ''}" style="${isPriority ? 'font-weight: 800; color: #fff; text-shadow: 0 0 8px rgba(255,255,255,0.5);' : ''}">${s.time}</span>
                <i class="fas fa-${s.type === 'drink' ? 'water' : s.type === 'eat' ? 'leaf' : 'bed'}"></i>
            </div>
        `;
    }).join('') : '<span>Sem dados</span>';

    const grindContainer = document.createElement('div');
    grindContainer.className = 'grind-container';
    grindContainer.innerHTML = `
        <div class="grind-v3-card">
            <div class="gv-top">
                <div class="gv-thumb" style="background-image:url('animais/${animalSlug.replace(/-/g, '_')}.webp');"></div>
                <div class="gv-id">
                    <h2 class="gv-name">${animalName}</h2>
                    <span class="gv-chip"><i class="fas fa-map-marker-alt"></i> ${reserveName}</span>
                </div>
                <div class="gv-more">
                    <button class="gv-more-btn" id="btn-more" title="Mais opções" aria-label="Mais opções"><i class="fas fa-ellipsis-h"></i></button>
                    <div class="gv-menu" id="gv-menu" hidden>
                        <button id="btn-delete-grind"><i class="fas fa-trash"></i> Excluir grind</button>
                    </div>
                </div>
            </div>
            <div class="gv-stats">
                <span><em>Classe</em><b>${hotspotInfo.animalClass || '?'}</b></span>
                <span><em>Peso máx.</em><b>${hotspotInfo.maxWeightEstimate || '?'}</b></span>
                <span><em>Troféu máx.</em><b>${hotspotInfo.maxScore || '?'}</b></span>
                <span><em>População</em><b>${pop.machos + pop.femeas}</b></span>
            </div>

            <div class="v3-counter-deck" style="margin: 15px; padding: 20px; background: rgba(255, 255, 255, 0.03); backdrop-filter: blur(15px); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 16px; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 4px 15px rgba(0,0,0,0.3);">
                <button class="btn-circle-action act-minus" id="btn-dec-main" style="width: 45px; height: 45px; border-radius: 50%; background: rgba(0, 188, 212, 0.1); border: 1px solid var(--primary-color); color: var(--primary-color); cursor: pointer;"><i class="fas fa-minus"></i></button>
                
                <div class="v3-display-box" style="text-align: center; flex: 1;">
                    <div class="v3-sub-label" style="font-size: 0.6rem; color: #888; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 5px;">Total de Abates</div>
                    <input type="number" class="v3-input-number" id="v3-kill-input" value="${totalKills}" style="background: transparent; border: none; color: #fff; font-size: 2.5rem; font-weight: 700; width: 100%; text-align: center; font-family: 'Bebas Neue', sans-serif;">
                </div>
                
                <button class="btn-circle-action act-plus" id="btn-inc-main" style="width: 45px; height: 45px; border-radius: 50%; background: var(--primary-color); border: none; color: #000; cursor: pointer; font-weight: bold;"><i class="fas fa-plus"></i></button>
            </div>
            <div class="gv-reset-row" style="display:flex;gap:10px;flex-wrap:wrap;margin:0 15px 12px;">
                <button id="btn-reset-counters" style="flex:1;min-width:190px;padding:11px 14px;border-radius:12px;background:rgba(255,82,82,.10);border:1px solid rgba(255,82,82,.55);color:#ff8a80;font-weight:800;letter-spacing:1px;text-transform:uppercase;font-size:.78rem;cursor:pointer;"><i class="fas fa-rotate-left"></i> Zerar contadores</button>
                ${session.lastReset ? '<button id="btn-undo-reset" style="flex:0 1 auto;padding:11px 14px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.2);color:#cfd8dc;font-weight:700;font-size:.78rem;cursor:pointer;"><i class="fas fa-clock-rotate-left"></i> Desfazer zeragem</button>' : ''}
            </div>
            <div class="gv-actions">
                <button id="btn-open-pop"><i class="fas fa-users"></i> População</button>
                <button id="btn-view-map" class="hotspot-button"><i class="fas fa-fire"></i> Hotspots</button>
                <button id="btn-open-tactical"><i class="fa-solid fa-map-location-dot"></i> Mapa tático</button>
            </div>
            <div class="v5-specials-grid" id="specials-grid-container"></div>
        </div>
    `;
    
    container.appendChild(grindContainer);

    grindContainer.querySelector('#btn-open-pop').onclick = () => openTacticalModal('População', `
        <div class="tactical-modal-grid">
            <div class="tactical-stat-card"><i class="fas fa-mars" style="color:#42a5f5; filter: drop-shadow(0 0 5px rgba(66, 165, 245, 0.6));"></i><span class="tactical-stat-label">Machos</span><span class="tactical-stat-value" style="color:#42a5f5;">${pop.machos}</span></div>
            <div class="tactical-stat-card"><i class="fas fa-venus" style="color:#ec407a; filter: drop-shadow(0 0 5px rgba(236, 64, 122, 0.6));"></i><span class="tactical-stat-label">Fêmeas</span><span class="tactical-stat-value" style="color:#ec407a;">${pop.femeas}</span></div>
            <div class="tactical-stat-card"><i class="fas fa-map-marked-alt" style="color:var(--primary-color); filter: drop-shadow(0 0 5px rgba(var(--primary-rgb), 0.6));"></i><span class="tactical-stat-label">Zonas</span><span class="tactical-stat-value">${pop.zonasGrupo}</span></div>
            <div class="tactical-stat-card"><i class="fas fa-dot-circle" style="color:var(--primary-color); filter: drop-shadow(0 0 5px rgba(var(--primary-rgb), 0.6));"></i><span class="tactical-stat-label">Solos</span><span class="tactical-stat-value">${pop.solos}</span></div>
        </div>
    `);

    // Grid de Especiais (Diamante, Raros, etc)
    const updateMainDisplay = () => { const input = document.getElementById('v3-kill-input'); if(input) input.value = session.counts.total; hcTouch(session); };
    const FB = {};
    const createControlTile = (type, label, iconPath, cssClass, useModal = false) => {
        if (!Array.isArray(session.counts[type])) session.counts[type] = [];
        const count = session.counts[type].length;
        const tile = document.createElement('div');
        tile.className = `v5-control-tile ${cssClass}`;
       tile.innerHTML = `
            <div class="v5-tile-header">
                <img src="${iconPath}" class="v5-icon-img" onerror="this.onerror=null;this.src='${FB[iconPath]||''}'">
                <span class="v5-label">${label.toUpperCase()}</span>
            </div>
            <div class="v5-tile-controls">
                <button class="btn-tile minus" id="btn-dec-${type}"><i class="fas fa-minus"></i></button>
                <input type="number" class="input-tile" id="input-${type}" value="${count}">
                <button class="btn-tile plus" id="btn-inc-${type}"><i class="fas fa-plus"></i></button>
            </div>
        `;
        tile.querySelector(`#btn-inc-${type}`).onclick = () => { if(useModal) openGrindDetailModal(sessionId, type, session.counts.total + 1); else { session.counts[type].push({id:Date.now()}); session.counts.total++; saveData(savedData); tile.querySelector(`#input-${type}`).value = session.counts[type].length; updateMainDisplay(); }};
        tile.querySelector(`#btn-dec-${type}`).onclick = () => { if(session.counts[type].length>0){ session.counts[type].pop(); if(session.counts.total>0) session.counts.total--; saveData(savedData); tile.querySelector(`#input-${type}`).value = session.counts[type].length; updateMainDisplay(); }};
        // digitar o número direto na caixa: soma ou tira a diferença (e ajusta o total de abates junto, igual aos botões + e −)
        tile.querySelector(`#input-${type}`).onchange = (e) => {
            const want = Math.max(0, parseInt(e.target.value, 10) || 0), have = session.counts[type].length, diff = want - have;
            if (diff > 0) { for (let i = 0; i < diff; i++) session.counts[type].push({ id: Date.now() + i }); session.counts.total = (session.counts.total || 0) + diff; }
            else if (diff < 0) { session.counts[type].splice(want, -diff); session.counts.total = Math.max(0, (session.counts.total || 0) + diff); }
            saveData(savedData); e.target.value = session.counts[type].length; updateMainDisplay(); hcTouch(session);
        };
        return tile;
    };

    const gridContainer = document.getElementById('specials-grid-container');
    gridContainer.style.display = 'grid';
    gridContainer.style.gridTemplateColumns = '1fr 1fr'; // Fixa em 2 colunas
    gridContainer.style.gap = '12px';

    const specials = [
        { type: 'diamonds', label: 'Diamante', icon: 'icones/diamante_save_icon.png', fb: 'icones/diamante_icon.png', css: 'tile-dia' },
        { type: 'rares', label: 'Raro', icon: 'icones/raro_save_icon.png', fb: 'icones/pata_icon.png', css: 'tile-rare', modal: true },
        { type: 'great_ones', label: 'Great One', icon: 'icones/greatone_save_icon.png', fb: 'icones/greatone_icon.png', css: 'tile-go', modal: true },
        { type: 'super_raros', label: 'Super Raro', icon: 'icones/superaro_save_icon.png', fb: 'icones/coroa_icon.png', css: 'tile-super', modal: true },
        { type: 'trolls', label: 'Troll', icon: 'icones/troll_save_icon.png', fb: 'icones/fantasma_icon.png', css: 'tile-troll' }
    ];

    specials.forEach(s => { FB[s.icon] = s.fb; });
    specials.forEach(s => gridContainer.appendChild(createControlTile(s.type, s.label, s.icon, s.css, !!s.modal)));

    // Card de médias (preenche o espaço ao lado do Troll)
    const avgTile = document.createElement('div');
    avgTile.className = 'v5-control-tile tile-avg';
    avgTile.innerHTML = `
        <div class="av-row"><img src="icones/diamante_save_icon.png" class="av-ic" alt="" onerror="this.onerror=null;this.src='icones/diamante_icon.png'"><div class="av-tx"><em>Média diamante</em><b id="gv-avg-dia">—</b></div></div>
        <div class="av-row"><img src="icones/raro_save_icon.png" class="av-ic" alt="" onerror="this.onerror=null;this.src='icones/pata_icon.png'"><div class="av-tx"><em>Média raros</em><b id="gv-avg-rare">—</b></div></div>
    `;
    gridContainer.appendChild(avgTile);



// Referência ao input de contagem
    const killInput = document.getElementById('v3-kill-input');

    // Garante que o session.counts.total seja atualizado caso o usuário digite manualmente
    killInput.onchange = () => {
        session.counts.total = parseInt(killInput.value) || 0;
        saveData(savedData); hcTouch(session);
    };

    // Botão DECREMENTAR (Lê o valor atual do DOM e subtrai)
    document.getElementById('btn-dec-main').onclick = () => {
        let currentVal = parseInt(killInput.value) || 0;
        if (currentVal > 0) {
            currentVal--;
            killInput.value = currentVal;
            session.counts.total = currentVal;
            saveData(savedData); hcTouch(session);
        }
    };

    // Botão INCREMENTAR (Lê o valor atual do DOM e soma)
    document.getElementById('btn-inc-main').onclick = () => {
        let currentVal = parseInt(killInput.value) || 0;
        currentVal++;
        killInput.value = currentVal;
        session.counts.total = currentVal;
        saveData(savedData); hcTouch(session);
    };

    // Vincular o novo Dossiê Tático V2 ao botão do mapa
    document.getElementById('btn-view-map').onclick = () => renderPremiumHotspotModal(reserveKey, animalSlug, hotspotInfo, session);
    document.getElementById('btn-open-tactical').onclick = () => renderTacticalMapDedicatedView(sessionId);
    setupMini();
    {
        const menu = document.getElementById('gv-menu');
        const moreBtn = document.getElementById('btn-more');
        moreBtn.onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; };
        const closeMenu = (e) => {
            if (!document.body.contains(menu)) { document.removeEventListener('click', closeMenu); return; }
            if (!menu.contains(e.target)) menu.hidden = true;
        };
        document.addEventListener('click', closeMenu);
        const elDia = document.getElementById('gv-avg-dia'), elRare = document.getElementById('gv-avg-rare');
        const fmt = (n) => n.toLocaleString('pt-BR');
        const upd = () => {
            if (!document.body.contains(elDia)) { clearInterval(tm); return; }
            const len = (k) => Array.isArray(session.counts[k]) ? session.counts[k].length : 0;
            const tot = parseInt(session.counts.total) || 0;
            const dt = len('diamonds') + len('trolls'), r = len('rares');
            elDia.textContent = dt > 0 ? `1 a cada ${fmt(Math.round(tot / dt))}` : '—';
            elRare.textContent = r > 0 ? `1 a cada ${fmt(Math.round(tot / r))}` : '—';
        };
        const tm = setInterval(upd, 700);
        upd();
    }
    drawPendingBanner(sessionId);
    {
        const onPend = () => { if (!document.getElementById('gv-menu')) { window.removeEventListener('hc-pending-changed', onPend); return; } drawPendingBanner(sessionId); };
        window.addEventListener('hc-pending-changed', onPend);
        document.getElementById('btn-reset-counters').onclick = async () => {
            document.getElementById('gv-menu').hidden = true;
            const doReset = () => { resetSessionCounters(sessionId); renderGrindCounterView(sessionId); showToast('Contadores zerados.'); };
            const ch = await hcChoiceModal({
                title: 'ZERAR CONTADORES',
                text: 'Você encontrou um Great One neste grind?',
                note: 'Zera abates, diamantes, trolls, raros, super raros e as médias. Great One, pendências e o que já está marcado no álbum continuam. Dá para desfazer depois.',
                buttons: [
                    { label: 'Só zerar (não encontrei Great)', value: 'reset' },
                    { label: 'Sim, encontrei e deixei no mapa', value: 'great', primary: true },
                    { label: 'Cancelar', value: 'cancel' }
                ]
            });
            if (ch === 'reset') doReset();
            else if (ch === 'great') openGrindDetailModal(sessionId, 'great_ones', 0, { leftInField: true, onDone: doReset });
        };
        const ub = document.getElementById('btn-undo-reset');
        if (ub) ub.onclick = () => { if (undoResetCounters(sessionId)) { renderGrindCounterView(sessionId); showToast('Zeragem desfeita.'); } };
    }
    document.getElementById('btn-delete-grind').onclick = async () => { if(await showCustomAlert("Excluir?", "Confirmar", true)) { savedData.grindSessions.splice(savedData.grindSessions.findIndex(s=>s.id===sessionId), 1); saveData(savedData); renderMainView('grind'); }};
}

/**
 * Dossiê do animal (botão MAPA HOTSPOT do contador): mapa de hotspots com zoom e arrastar + ficha do animal.
 * Lado esquerdo: mapa (roda do mouse / pinça = zoom, arrastar = mover, duplo clique = aproximar/voltar, Esc = fechar).
 * Lado direito: seu grind, ciclo de 24 h do animal (descanso / comida / bebida), ficha e população.
 */
function renderPremiumHotspotModal(reserveKey, animalSlug, hotspotInfo, session) {
    document.querySelector('.dz-overlay')?.remove();
    const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const reserveName = reservesData[reserveKey]?.name || 'Reserva desconhecida';
    const clean = (str) => (str ? String(str).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '') : '');
    const target = clean(animalSlug);
    const animalName = items.find((i) => clean(i) === target || clean(slugify(i)) === target) || String(animalSlug).replace(/[-_]/g, ' ');
    const info = hotspotInfo || {};
    const pop = info.population || {};
    const machos = +pop.machos || 0, femeas = +pop.femeas || 0, totalPop = machos + femeas;
    const pctM = totalPop ? Math.round((machos / totalPop) * 100) : 0;

    // arquivos do mapa
    const fname = (s) => String(s || '').toLowerCase().replace(/[\s-]/g, '_').trim();
    const mapSrc = `hotspots/${fname(reserveName)}_${fname(animalName)}_hotspot.jpg`;
    const fallbackSrc = `mapas/${fname(reserveName)}_mapa.jpg`;
    const thumbSrc = `animais/${String(animalSlug).replace(/-/g, '_')}.webp`;

    // ---- ciclo de 24 h
    const TYPES = { drink: { label: 'Bebida', color: '#00e5ff', icon: 'fa-tint' }, eat: { label: 'Alimentação', color: '#81c784', icon: 'fa-leaf' }, feed: { label: 'Alimentação', color: '#81c784', icon: 'fa-leaf' }, rest: { label: 'Descanso', color: '#6b7782', icon: 'fa-bed' } };
    const T = (t) => TYPES[t] || TYPES.rest;
    const parse = (str) => { const m = String(str || '').match(/(\d{1,2})(?::(\d{2}))?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?/); if (!m) return null; const a = +m[1] + (+m[2] || 0) / 60; let b = +m[3] + (+m[4] || 0) / 60; if (b <= a) b += 24; return { a, b }; };
    const sched = (info.schedules || []).map((s) => ({ ...s, p: parse(s.time) })).filter((s) => s.time);
    const timed = sched.filter((s) => s.p).sort((x, y) => x.p.a - y.p.a);
    const hasDrink = sched.some((s) => s.type === 'drink');
    const prio = hasDrink ? 'drink' : 'eat';
    const bar = timed.map((s) => `<div class="dz-seg" style="flex:${(s.p.b - s.p.a).toFixed(3)};background:${T(s.type).color};opacity:${s.type === 'rest' ? .35 : 1};" title="${esc(T(s.type).label)}: ${esc(s.time)}"></div>`).join('');
    const ticks = timed.length ? [0, 4, 8, 12, 16, 20, 24].map((h) => `<span style="left:${(h / 24) * 100}%">${String(h).padStart(2, '0')}h</span>`).join('') : '';
    const windows = ['drink', 'eat', 'feed'].flatMap((t) => sched.filter((s) => s.type === t));
    const windowsHtml = windows.length ? windows.map((s, i) => `
        <div class="dz-row ${s.type === prio ? 'main' : ''}" style="--c:${T(s.type).color}">
            <i class="fas ${T(s.type).icon}"></i><span class="dz-row-l">${T(s.type).label}${s.type === prio ? ' <em>principal</em>' : ''}</span><b>${esc(s.time)}</b>
        </div>`).join('') : '<div class="dz-empty">Horários ainda não cadastrados para este animal.</div>';

    // ---- seu grind (se o modal foi aberto de dentro de um grind)
    const cnt = session && session.counts ? session.counts : null;
    const len = (k) => (cnt && Array.isArray(cnt[k]) ? cnt[k].length : 0);
    const grindHtml = cnt ? `
        <div class="dz-sec">Seu grind</div>
        <div class="dz-mini">
            <div><b>${(+cnt.total || 0).toLocaleString('pt-BR')}</b><span>Abates</span></div>
            <div><b style="color:#00e5ff">${len('diamonds')}</b><span>Diamantes</span></div>
            <div><b style="color:#ff9800">${len('rares')}</b><span>Raros</span></div>
            <div><b style="color:#b0bec5">${len('trolls')}</b><span>Trolls</span></div>
        </div>` : '';

    const wt = String(info.maxWeightEstimate || '').replace(/\s*kg\s*$/i, '').trim();
    const level = info.maxLevel ? String(info.maxLevel) : '';
    const levelNum = (level.match(/^\s*(\d+)/) || [])[1] || '';
    const levelTxt = level.replace(/^\s*\d+\s*/, '').replace(/[()]/g, '').trim();

    document.getElementById('premium-dossier-v2-styles')?.remove();
    document.getElementById('dz-styles')?.remove();
    const style = document.createElement('style'); style.id = 'dz-styles';
    style.textContent = `
        .dz-overlay{position:fixed;inset:0;background:rgba(3,4,6,.92);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);z-index:99999;display:flex;align-items:center;justify-content:center;padding:18px;animation:dzin .18s ease-out}
        @keyframes dzin{from{opacity:0;transform:scale(.985)}to{opacity:1;transform:none}}
        .dz-wrap{display:grid;grid-template-columns:minmax(0,1fr) 400px;width:min(1400px,97vw);height:min(90vh,860px);min-height:520px;background:#0d0f13;border:1px solid rgba(0,188,212,.28);border-radius:18px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.9)}
        .dz-map{position:relative;background:radial-gradient(ellipse at center,#10151b 0%,#050608 75%);min-width:0;border-right:1px solid rgba(255,255,255,.06)}
        .dz-vp{position:absolute;inset:0;overflow:hidden;touch-action:none;cursor:grab;user-select:none}
        .dz-vp.drag{cursor:grabbing}
        .dz-pan{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
        .dz-pan img{display:block;width:100%;height:100%;border-radius:10px;box-shadow:0 0 50px rgba(0,0,0,.85);pointer-events:none;-webkit-user-drag:none;opacity:0;transition:opacity .25s}
        .dz-pan img.ok{opacity:1}
        .dz-close{position:absolute;top:16px;left:16px;z-index:5;display:flex;align-items:center;gap:8px;background:rgba(14,16,21,.88);border:1px solid rgba(0,188,212,.4);color:#fff;padding:9px 18px;border-radius:30px;font:700 .8rem Montserrat,sans-serif;letter-spacing:1px;cursor:pointer;transition:.2s}
        .dz-close:hover{background:#c62828;border-color:#ff5252}
        .dz-tag{position:absolute;top:16px;right:16px;z-index:5;max-width:55%;background:rgba(14,16,21,.8);border:1px solid rgba(255,255,255,.08);color:#9fb3bd;padding:8px 14px;border-radius:30px;font:600 .72rem Montserrat,sans-serif;letter-spacing:.8px;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .dz-tools{position:absolute;right:16px;bottom:16px;z-index:5;display:flex;align-items:center;gap:6px;background:rgba(14,16,21,.88);border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:6px}
        .dz-tools button,.dz-tools a{all:unset;box-sizing:border-box;width:36px;height:36px;display:grid;place-items:center;border-radius:9px;color:#cfe9ee;cursor:pointer;font-size:.95rem}
        .dz-tools button:hover,.dz-tools a:hover{background:rgba(0,188,212,.2);color:#fff}
        .dz-zoom{min-width:48px;text-align:center;font:700 .78rem Montserrat,sans-serif;color:#9fb3bd}
        .dz-hint{position:absolute;left:16px;bottom:22px;max-width:calc(100% - 250px);overflow:hidden;text-overflow:ellipsis;z-index:4;background:rgba(14,16,21,.8);border:1px solid rgba(255,255,255,.07);color:#9fb3bd;padding:7px 14px;border-radius:20px;font:600 .72rem Montserrat,sans-serif;transition:opacity .5s;pointer-events:none;white-space:nowrap}
        .dz-hint.off{opacity:0}
        .dz-state{position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#9fb3bd;font:600 .9rem Montserrat,sans-serif;text-align:center;padding:30px}
        .dz-state i{font-size:2rem;color:#00bcd4}
        .dz-note{position:absolute;left:50%;top:62px;transform:translateX(-50%);z-index:4;background:rgba(255,152,0,.12);border:1px solid rgba(255,152,0,.4);color:#ffcc80;padding:6px 14px;border-radius:20px;font:600 .72rem Montserrat,sans-serif;white-space:nowrap;max-width:90%;overflow:hidden;text-overflow:ellipsis}
        .dz-panel{display:flex;flex-direction:column;min-height:0;overflow-y:auto;padding:24px 22px 18px;background:linear-gradient(180deg,#14171c 0%,#0b0c0f 100%)}
        .dz-panel>*{flex-shrink:0}
        .dz-panel::-webkit-scrollbar{width:6px}.dz-panel::-webkit-scrollbar-thumb{background:rgba(0,188,212,.25);border-radius:3px}
        .dz-head{height:auto;margin:0;background:none;position:static;display:flex;gap:14px;align-items:center;padding-bottom:16px;border-bottom:2px solid var(--primary-color,#00bcd4)}
        .dz-thumb{width:64px;height:64px;flex:none;border-radius:12px;background:#0a0c10 center/cover no-repeat;border:1px solid rgba(255,255,255,.08)}
        .dz-title{font-family:var(--font-headings,'Bebas Neue',sans-serif);font-size:2.1rem;line-height:1.05;color:#fff;text-transform:uppercase;letter-spacing:1px;margin:0;overflow-wrap:anywhere}
        .dz-loc{margin-top:5px;font:600 .74rem Montserrat,sans-serif;color:#8a96a0;text-transform:uppercase;letter-spacing:1.2px;display:flex;gap:6px;align-items:center}
        .dz-loc i{color:var(--primary-color,#00bcd4)}
        .dz-sec{font-family:var(--font-headings,sans-serif);font-size:1rem;letter-spacing:1.6px;text-transform:uppercase;color:#6d7882;margin:20px 0 9px;display:flex;align-items:center;gap:10px}
        .dz-sec::after{content:"";flex:1;height:1px;background:rgba(255,255,255,.06)}
        .dz-mini{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
        .dz-mini div{background:rgba(255,255,255,.025);border:1px solid rgba(255,255,255,.05);border-radius:10px;padding:9px 6px;text-align:center}
        .dz-mini b{display:block;font-family:var(--font-headings,sans-serif);font-size:1.35rem;color:#fff;line-height:1.1}
        .dz-mini span{font:600 .58rem Montserrat,sans-serif;color:#7b8691;text-transform:uppercase;letter-spacing:.7px}
        .dz-bar{display:flex;height:16px;border-radius:8px;overflow:hidden;gap:2px;background:#0a0c10}
        .dz-seg{min-width:2px}
        .dz-ticks{position:relative;height:16px;margin-top:5px;font:600 .6rem Montserrat,sans-serif;color:#6d7882}
        .dz-ticks span{position:absolute;transform:translateX(-50%)}.dz-ticks span:first-child{transform:none}.dz-ticks span:last-child{transform:translateX(-100%)}
        .dz-legend{display:flex;gap:14px;margin:6px 0 10px;font:600 .68rem Montserrat,sans-serif;color:#8a96a0}
        .dz-legend i{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:5px;vertical-align:-1px}
        .dz-row{display:flex;align-items:center;gap:11px;padding:10px 13px;margin-top:7px;background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.05);border-left:3px solid var(--c);border-radius:10px}
        .dz-row.main{background:color-mix(in srgb,var(--c) 10%,transparent)}
        .dz-row i{color:var(--c);width:18px;text-align:center}
        .dz-row-l{flex:1;font:600 .78rem Montserrat,sans-serif;color:#b7c1c9}.dz-row-l em{font-style:normal;color:var(--c);font-size:.62rem;letter-spacing:.8px;text-transform:uppercase;margin-left:6px}
        .dz-row b{font-family:var(--font-headings,sans-serif);font-size:1.3rem;color:#fff;letter-spacing:.5px;font-weight:400}
        .dz-empty{color:#7b8691;font:600 .8rem Montserrat,sans-serif;padding:8px 2px}
        .dz-tiles{display:grid;grid-template-columns:1fr 1fr;gap:9px}
        .dz-tile{background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.05);border-radius:11px;padding:11px 13px}
        .dz-tile span{display:flex;gap:7px;align-items:center;font:700 .6rem Montserrat,sans-serif;color:#7b8691;text-transform:uppercase;letter-spacing:.8px}
        .dz-tile b{display:block;margin-top:4px;font-family:var(--font-headings,sans-serif);font-size:1.5rem;color:#fff;font-weight:400;line-height:1.1}
        .dz-tile small{font:600 .62rem Montserrat,sans-serif;color:#7b8691;margin-left:5px;letter-spacing:.5px}
        .dz-pop-top{display:flex;align-items:baseline;gap:10px;margin-bottom:8px}
        .dz-pop-top b{font-family:var(--font-headings,sans-serif);font-size:1.9rem;color:#fff;font-weight:400}
        .dz-pop-top span{font:600 .72rem Montserrat,sans-serif;color:#7b8691}
        .dz-sx{display:flex;height:12px;border-radius:6px;overflow:hidden;background:#0a0c10}
        .dz-sx div:first-child{background:#42a5f5}.dz-sx div:last-child{background:#ec407a}
        .dz-sxl{display:flex;justify-content:space-between;margin-top:6px;font:700 .7rem Montserrat,sans-serif}
        .dz-chips{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
        .dz-chip{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);border-radius:20px;padding:5px 12px;font:600 .7rem Montserrat,sans-serif;color:#b7c1c9}
        .dz-chip b{color:#fff;margin-left:4px}
        @media(max-width:900px){.dz-wrap{grid-template-columns:1fr;grid-template-rows:46% 1fr;height:94vh}.dz-map{border-right:0;border-bottom:1px solid rgba(255,255,255,.06)}.dz-tag,.dz-hint{display:none}.dz-title{font-size:1.7rem}}
    `;
    document.head.appendChild(style);

    const tile = (icon, label, value, small, color) => `<div class="dz-tile"><span><i class="fas ${icon}" style="color:${color || '#9fb3bd'}"></i>${label}</span><b>${value}${small ? `<small>${small}</small>` : ''}</b></div>`;
    const modal = document.createElement('div');
    modal.className = 'dz-overlay'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', `Mapa de hotspots: ${animalName}`);
    modal.innerHTML = `
      <div class="dz-wrap">
        <div class="dz-map">
          <div class="dz-vp"><div class="dz-pan"><img alt="Mapa de hotspots de ${esc(animalName)}" draggable="false"></div></div>
          <div class="dz-state" id="dz-load"><i class="fas fa-circle-notch fa-spin"></i>Carregando o mapa…</div>
          <button class="dz-close" id="dz-close" type="button"><i class="fas fa-times"></i> FECHAR</button>
          <div class="dz-tag"><i class="fas fa-crosshairs"></i> Mapa de hotspots · ${esc(String(animalName).replace(/-/g, ' '))}</div>
          <div class="dz-hint" id="dz-hint">Role para ampliar · arraste para mover · duplo clique aproxima</div>
          <div class="dz-tools">
            <button id="dz-out" type="button" title="Diminuir (−)"><i class="fas fa-minus"></i></button>
            <span class="dz-zoom" id="dz-zoom">100%</span>
            <button id="dz-in" type="button" title="Ampliar (+)"><i class="fas fa-plus"></i></button>
            <button id="dz-fit" type="button" title="Ajustar à tela (0)"><i class="fas fa-expand"></i></button>
            <a id="dz-open" href="#" target="_blank" rel="noopener" title="Abrir a imagem em outra aba"><i class="fas fa-arrow-up-right-from-square"></i></a>
          </div>
        </div>
        <aside class="dz-panel">
          <div class="dz-head">
            <div class="dz-thumb" style="background-image:url('${esc(thumbSrc)}')"></div>
            <div><div class="dz-title" role="heading" aria-level="2">${esc(String(animalName).replace(/-/g, ' '))}</div><div class="dz-loc"><i class="fas fa-map-marker-alt"></i> ${esc(reserveName)}</div></div>
          </div>
          ${grindHtml}
          <div class="dz-sec">Ciclo do dia (24 h)</div>
          ${timed.length ? `<div class="dz-bar">${bar}</div><div class="dz-ticks">${ticks}</div>
          <div class="dz-legend"><span><i style="background:#00e5ff"></i>Bebida</span><span><i style="background:#81c784"></i>Alimentação</span><span><i style="background:#6b7782;opacity:.5"></i>Descanso</span></div>` : ''}
          ${windowsHtml}
          <div class="dz-sec">Ficha do animal</div>
          <div class="dz-tiles">
            ${tile('fa-shield-alt', 'Classe', esc(info.animalClass || '?'), '', '#e0e0e0')}
            ${tile('fa-weight-hanging', 'Peso máximo', esc(wt || '??'), 'KG', '#e0e0e0')}
            ${tile('fa-trophy', 'Troféu máximo', esc(info.maxScore || '0.00'), 'RATING', '#ffd700')}
            ${tile('fa-signal', 'Nível', esc(levelNum || '?'), esc(levelTxt), '#ff9800')}
          </div>
          <div class="dz-sec">População na reserva</div>
          <div class="dz-pop-top"><b>${totalPop.toLocaleString('pt-BR')}</b><span>animais estimados</span></div>
          <div class="dz-sx" title="Machos e fêmeas"><div style="width:${pctM}%"></div><div style="width:${totalPop ? 100 - pctM : 0}%"></div></div>
          <div class="dz-sxl"><span style="color:#42a5f5"><i class="fas fa-mars"></i> Machos ${machos} (${pctM}%)</span><span style="color:#ec407a">Fêmeas ${femeas} (${totalPop ? 100 - pctM : 0}%) <i class="fas fa-venus"></i></span></div>
          ${pop.zonasGrupo || pop.solos ? `<div class="dz-chips"><span class="dz-chip">Grupos<b>${+pop.zonasGrupo || 0}</b></span><span class="dz-chip">Solos<b>${+pop.solos || 0}</b></span></div>` : ''}
        </aside>
      </div>`;

    // ---------------- mapa: zoom e arrastar
    const vp = modal.querySelector('.dz-vp'), pan = modal.querySelector('.dz-pan'), img = pan.querySelector('img');
    const $ = (id) => modal.querySelector('#' + id);
    let nw = 0, nh = 0, bw = 0, bh = 0, s = 1, x = 0, y = 0, usedFallback = false, failed = false;
    const MAX = 8;
    const box = () => vp.getBoundingClientRect();
    const clampXY = () => { const r = box(), W = bw * s, H = bh * s; x = W <= r.width ? (r.width - W) / 2 : Math.min(0, Math.max(r.width - W, x)); y = H <= r.height ? (r.height - H) / 2 : Math.min(0, Math.max(r.height - H, y)); };
    const apply = () => { if (!bw) return; clampXY(); pan.style.transform = `translate(${x}px,${y}px) scale(${s})`; $('dz-zoom').textContent = Math.round(s * 100) + '%'; };
    const fit = () => { if (!nw) return; const r = box(), pad = 22; const f = Math.min((r.width - pad * 2) / nw, (r.height - pad * 2) / nh); bw = Math.max(50, nw * f); bh = Math.max(50, nh * f); pan.style.width = bw + 'px'; pan.style.height = bh + 'px'; s = 1; apply(); };
    const zoomAt = (px, py, ns) => { ns = Math.min(MAX, Math.max(1, ns)); const k = ns / s; x = px - (px - x) * k; y = py - (py - y) * k; s = ns; apply(); hint(); };
    const zoomCenter = (f) => { const r = box(); zoomAt(r.width / 2, r.height / 2, s * f); };
    const hint = () => $('dz-hint').classList.add('off');
    img.onload = () => { nw = img.naturalWidth; nh = img.naturalHeight; $('dz-load').style.display = 'none'; img.classList.add('ok'); fit(); setTimeout(hint, 5000); };
    img.onerror = () => {
        if (!usedFallback) { usedFallback = true; img.src = fallbackSrc; $('dz-open').href = fallbackSrc; const n = document.createElement('div'); n.className = 'dz-note'; n.textContent = 'Ainda não há mapa específico deste animal: mostrando o mapa geral da reserva'; $('dz-load').after(n); return; }
        failed = true; modal.querySelector('.dz-note')?.remove(); $('dz-hint').style.display = 'none'; modal.querySelector('.dz-tools').style.display = 'none';
        const st = $('dz-load'); st.style.display = 'flex'; st.innerHTML = '<i class="fas fa-map-location-dot"></i>Mapa ainda não disponível para este animal.<br><small style="font-weight:500">As informações ao lado continuam valendo.</small>';
    };
    img.src = mapSrc; $('dz-open').href = mapSrc;
    vp.addEventListener('wheel', (e) => { e.preventDefault(); const r = box(); zoomAt(e.clientX - r.left, e.clientY - r.top, s * (e.deltaY < 0 ? 1.18 : 1 / 1.18)); }, { passive: false });
    const ptr = new Map(); let last = null, pinch = 0;
    vp.addEventListener('pointerdown', (e) => { vp.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = { x: e.clientX, y: e.clientY }; vp.classList.add('drag'); if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
    vp.addEventListener('pointermove', (e) => {
        if (!ptr.has(e.pointerId)) return; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptr.size === 2) { const [a, b] = [...ptr.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) { const r = box(); zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, s * d / pinch); } pinch = d; return; }
        if (last && s > 1) { x += e.clientX - last.x; y += e.clientY - last.y; apply(); hint(); }
        last = { x: e.clientX, y: e.clientY };
    });
    const up = (e) => { ptr.delete(e.pointerId); pinch = 0; last = ptr.size ? { ...[...ptr.values()][0] } : null; if (!ptr.size) vp.classList.remove('drag'); };
    vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
    vp.addEventListener('dblclick', (e) => { const r = box(); if (s > 1.05) { s = 1; apply(); } else zoomAt(e.clientX - r.left, e.clientY - r.top, 2.6); });
    $('dz-in').onclick = () => zoomCenter(1.4); $('dz-out').onclick = () => zoomCenter(1 / 1.4); $('dz-fit').onclick = () => fit();

    // ---------------- fechar (botão, clique fora, Esc) e teclas
    const prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const onKey = (e) => {
        if (e.key === 'Escape') { close(); return; }
        if (e.key === '+' || e.key === '=') zoomCenter(1.3); else if (e.key === '-' || e.key === '_') zoomCenter(1 / 1.3); else if (e.key === '0') fit();
    };
    const onResize = () => fit();
    function close() { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); document.body.style.overflow = prevOverflow; modal.remove(); }
    window.addEventListener('keydown', onKey); window.addEventListener('resize', onResize);
    $('dz-close').onclick = close;
    modal.addEventListener('pointerdown', (e) => { if (e.target === modal) modal.dataset.out = '1'; else delete modal.dataset.out; });
    modal.addEventListener('click', (e) => { if (e.target === modal && modal.dataset.out) close(); });
    document.body.appendChild(modal);
    $('dz-close').focus({ preventScroll: true });
}

export function renderTacticalMapDedicatedView(sessionId) {
    const session = savedData.grindSessions.find(s => s.id === sessionId);
    if (!session) return renderGrindCounterView(sessionId);

    const mainContent = document.querySelector('.main-content');
    clearGrindHeader(mainContent);
    const container = mainContent.querySelector('.content-container');
    
    // Header
    mainContent.querySelector('.page-header h2').textContent = `MAPA TÁTICO: ${session.animalSlug.toUpperCase()}`;
    const backButton = mainContent.querySelector('.page-header .back-button');
    backButton.onclick = () => {
        mainContent.classList.remove('full-screen-mode');
        renderGrindCounterView(sessionId);
    };
    mainContent.classList.add('full-screen-mode');
    container.innerHTML = '';

    // Layout
    const layoutContainer = document.createElement('div');
    layoutContainer.className = 'tactical-fullscreen-layout';

    // 1. SIDEBAR ESQUERDA (EDIÇÃO)
    const leftSidebar = document.createElement('aside');
    leftSidebar.className = 'tactical-sidebar-left';
    leftSidebar.innerHTML = `
        <div class="sidebar-header">
            <h3 id="left-sb-title">Editar</h3>
            <button class="sidebar-close-btn" id="close-left-sb"><i class="fas fa-times"></i></button>
        </div>
        <div class="edit-form-container" id="pin-edit-form"></div>
    `;

    // 2. ÁREA DO MAPA
    const mapArea = document.createElement('div');
    mapArea.className = 'tactical-map-area';
    
    const zoneManagerContainer = document.createElement('div');
    zoneManagerContainer.style.width = '100%';
    zoneManagerContainer.style.height = '100%';
    
    // FAB (REMOVIDO BOTÃO DE FILTRO)
    const fabContainer = document.createElement('div');
    fabContainer.className = 'map-fab-container';
    fabContainer.innerHTML = `
        <div class="fab-options">
            <button class="fab-opt-btn" id="btn-add-pin" data-tooltip="Adicionar Pino"><i class="fas fa-location-dot"></i></button>
            <button class="fab-opt-btn" id="btn-add-shape" data-tooltip="Adicionar Forma"><i class="fas fa-shapes"></i></button>
            <button class="fab-opt-btn" id="btn-add-text" data-tooltip="Adicionar Texto"><i class="fas fa-font"></i></button>
        </div>
        <button class="fab-main-btn" id="btn-fab-main"><i class="fas fa-plus"></i></button>
    `;

    const btnReopen = document.createElement('button');
    btnReopen.className = 'btn-reopen-tips';
    btnReopen.id = 'btn-reopen-tips';
    btnReopen.title = 'Mostrar Dicas';
    btnReopen.innerHTML = '<i class="fas fa-info"></i>';

    mapArea.appendChild(zoneManagerContainer);
    mapArea.appendChild(fabContainer);
    mapArea.appendChild(btnReopen);
    
    // 3. SIDEBAR DIREITA (DICAS) - CORRIGIDO: Layout de botões e dica de navegação restaurada
    const rightSidebar = document.createElement('aside');
    rightSidebar.className = 'tactical-sidebar';
    rightSidebar.innerHTML = `
        <div class="sidebar-header">
            <h3>Dicas do Mapa</h3>
            <button class="sidebar-close-btn" id="hide-right-sb" title="Ocultar Dicas"><i class="fas fa-chevron-right"></i></button>
        </div>
        <div class="sidebar-content">
            <div class="accordion-item">
                <div class="accordion-header"><span><i class="fas fa-arrows-alt"></i> Navegação</span><i class="fas fa-chevron-down"></i></div>
                <div class="accordion-content">
                    <div class="sig-text" style="padding:10px 0;">Arraste para mover o mapa. <strong>Roda do mouse</strong> (ou pinça no celular) dá zoom no ponto onde você está. <strong>Duplo clique</strong> aproxima. Tecla <strong>0</strong> ajusta o mapa à tela. <strong>Ctrl+Z / Ctrl+Y</strong> desfaz e refaz, <strong>Delete</strong> exclui o item selecionado.</div>
                </div>
            </div>
            <div class="accordion-item"><div class="accordion-header"><span><i class="fas fa-map-marker-alt"></i> Novo Pino</span><i class="fas fa-chevron-down"></i></div><div class="accordion-content"><div class="sig-text" style="padding:10px 0;">Clique com o <strong>botão direito</strong> em qualquer área do mapa, aperte <strong>P</strong>, use o botão <strong>(+)</strong> ou, no celular, <strong>segure o dedo</strong> no mapa.</div></div></div>
            <div class="accordion-item"><div class="accordion-header"><span><i class="fas fa-shapes"></i> Formas</span><i class="fas fa-chevron-down"></i></div><div class="accordion-content"><div class="sig-text" style="padding:10px 0;">Use o menu (+) para adicionar formas. Arraste para posicionar.</div></div></div>
            <div class="accordion-item"><div class="accordion-header"><span><i class="fas fa-font"></i> Modo Texto</span><i class="fas fa-chevron-down"></i></div><div class="accordion-content"><div class="sig-text" style="padding:10px 0;">Use o botão flutuante <strong>(+)</strong>.</div></div></div>
            <div class="accordion-item"><div class="accordion-header"><span><i class="fas fa-mouse-pointer"></i> Edição</span><i class="fas fa-chevron-down"></i></div><div class="accordion-content"><div class="sig-text" style="padding:10px 0;">Clique com o <strong>botão esquerdo</strong> em um pino para editar.</div></div></div>
            <div class="accordion-item">
                <div class="accordion-header" id="acc-list-h"><span><i class="fas fa-list-ul"></i> Marcações <b id="mk-count" style="color:var(--primary-color);margin-left:6px;font-size:.8rem"></b></span><i class="fas fa-chevron-down"></i></div>
                <div class="accordion-content" id="acc-list-c">
                    <div style="padding:8px 0 4px"><input id="mk-search" class="edit-input" placeholder="Buscar marcação..." style="width:100%"></div>
                    <div id="mk-sum" style="font-size:.74rem;color:#9fb3bd;padding:2px 0 8px"></div>
                    <div id="mk-list" style="max-height:260px;overflow:auto;display:flex;flex-direction:column;gap:5px"></div>
                </div>
            </div>
            <div class="accordion-item">
                <div class="accordion-header" id="acc-sch-h"><span><i class="fas fa-clock"></i> Horários da espécie</span><i class="fas fa-chevron-down"></i></div>
                <div class="accordion-content" id="acc-sch-c"><div id="sch-body" style="padding:8px 0"></div></div>
            </div>
            <div class="accordion-item">
                <div class="accordion-header"><span><i class="fas fa-file-export"></i> Dados</span><i class="fas fa-chevron-down"></i></div>
                <div class="accordion-content">
                    <div class="sig-text" style="padding:10px 0; display: flex; gap: 8px;">
                        <button id="btn-export-data" class="rp-btn" style="flex: 1; background: var(--primary-color); color: #000; border: none; padding: 10px 0; border-radius: 4px; font-weight: 800; cursor: pointer; text-transform: uppercase; font-size: 0.75rem;">Exportar</button>
                        <button id="btn-import-data" class="rp-btn" style="flex: 1; background: #222; color: #fff; border: 1px solid #444; padding: 10px 0; border-radius: 4px; font-weight: 800; cursor: pointer; text-transform: uppercase; font-size: 0.75rem;">Importar</button>
                    </div>
                </div>
            </div>
        </div>
    `;

    // --- CALLBACKS ---

    // Callback 1: Seleção de Pino (COM SLIDER DE TAMANHO RESTAURADO)
    const handlePinSelection = (pinIndex, zoneData) => {
        leftSidebar.querySelector('#left-sb-title').textContent = 'Editar Marcação';
        const formContainer = leftSidebar.querySelector('#pin-edit-form');
        leftSidebar.classList.add('open');
        if (pinIndex === null || !zoneData) { leftSidebar.classList.remove('open'); return; }

        const safeZone = { 
            name: zoneData.name||'', type: zoneData.type||'drink', priority: zoneData.priority||'main', 
            herdType: zoneData.herdType||'solo', males: zoneData.males||0, females: zoneData.females||0, 
            time: zoneData.time||'', scale: zoneData.scale||1, notes: zoneData.notes||'' 
        };

        formContainer.innerHTML = `
            <div><span class="edit-label">Nome</span><input id="input-name" class="edit-input" value="${safeZone.name}"></div>
            <div><span class="edit-label">Tipo</span><div class="type-selector-group">
                <div class="type-btn t-drink ${safeZone.type==='drink'?'active':''}" data-val="drink"><i class="fas fa-tint"></i></div>
                <div class="type-btn t-feed ${safeZone.type==='feed'?'active':''}" data-val="feed"><i class="fas fa-leaf"></i></div>
                <div class="type-btn t-rest ${safeZone.type==='rest'?'active':''}" data-val="rest"><i class="fas fa-bed"></i></div>
            </div></div>
            <div><span class="edit-label">Prioridade</span><div class="toggle-group"><div class="toggle-opt ${safeZone.priority==='main'?'active':''}" data-val="main">Principal</div><div class="toggle-opt ${safeZone.priority==='secondary'?'active':''}" data-val="secondary">Secundária</div></div></div>
            <div><span class="edit-label">Composição</span><div class="toggle-group"><div class="toggle-opt ${safeZone.herdType==='solo'?'active':''}" data-herd="solo">Solo</div><div class="toggle-opt ${safeZone.herdType==='casal'?'active':''}" data-herd="casal">Casal</div><div class="toggle-opt ${safeZone.herdType==='rebanho'?'active':''}" data-herd="rebanho">Rebanho</div></div></div>
            <div class="form-row-grid"><div><span class="edit-label">Machos</span><input type="number" class="edit-input" id="input-males" value="${safeZone.males}"></div><div><span class="edit-label">Fêmeas</span><input type="number" class="edit-input" id="input-females" value="${safeZone.females}"></div></div>
            <div><span class="edit-label">Horário</span><input class="edit-input" id="input-time" value="${safeZone.time}"></div>
            
            <div><span class="edit-label">Tamanho do Ícone</span><div class="range-container"><input type="range" class="range-input" id="input-scale" min="0.1" max="2.0" step="0.1" value="${safeZone.scale}"><span class="range-value" id="lbl-scale">${safeZone.scale}x</span></div></div>
            
            <div><span class="edit-label">Anotações</span><textarea class="edit-textarea" id="input-notes">${safeZone.notes}</textarea></div>
            <div class="action-buttons-container"><button class="btn-save-pin" id="btn-save">Salvar</button><button class="btn-delete-icon" id="btn-delete"><i class="fas fa-trash"></i></button></div>
        `;

        // Event Listeners
        formContainer.querySelector('#input-name').oninput = (e) => { session.zones[pinIndex].name = e.target.value; document.dispatchEvent(new CustomEvent('map-data-changed')); };
        formContainer.querySelectorAll('.type-btn').forEach(b => b.onclick = () => { session.zones[pinIndex].type = b.dataset.val; handlePinSelection(pinIndex, session.zones[pinIndex]); document.dispatchEvent(new CustomEvent('map-data-changed')); });
        formContainer.querySelectorAll('.toggle-opt[data-val]').forEach(b => b.onclick = () => { session.zones[pinIndex].priority = b.dataset.val; handlePinSelection(pinIndex, session.zones[pinIndex]); document.dispatchEvent(new CustomEvent('map-data-changed')); });
        formContainer.querySelectorAll('.toggle-opt[data-herd]').forEach(b => b.onclick = () => { session.zones[pinIndex].herdType = b.dataset.herd; handlePinSelection(pinIndex, session.zones[pinIndex]); });
        formContainer.querySelector('#input-males').oninput = (e) => session.zones[pinIndex].males = parseInt(e.target.value)||0;
        formContainer.querySelector('#input-females').oninput = (e) => session.zones[pinIndex].females = parseInt(e.target.value)||0;
        formContainer.querySelector('#input-time').onchange = (e) => session.zones[pinIndex].time = e.target.value;
        formContainer.querySelector('#input-notes').oninput = (e) => session.zones[pinIndex].notes = e.target.value;
        
        // Lógica do Slider
        const rangeInp = formContainer.querySelector('#input-scale');
        const rangeLbl = formContainer.querySelector('#lbl-scale');
        rangeInp.oninput = (e) => {
            const val = parseFloat(e.target.value);
            rangeLbl.textContent = val + 'x';
            session.zones[pinIndex].scale = val;
            document.dispatchEvent(new CustomEvent('map-data-changed'));
        };

        formContainer.querySelector('#btn-save').onclick = () => { saveData(savedData); leftSidebar.classList.remove('open'); };
        formContainer.querySelector('#btn-delete').onclick = async () => { if(await showCustomAlert("Excluir?", "Sim", true)) { session.zones.splice(pinIndex, 1); saveData(savedData); leftSidebar.classList.remove('open'); document.dispatchEvent(new CustomEvent('map-data-changed')); }};
    };

    // Callback 2: Texto
    const handleTextSelection = (textIndex, textData) => {
        leftSidebar.querySelector('#left-sb-title').textContent = 'Editar Texto';
        const formContainer = leftSidebar.querySelector('#pin-edit-form');
        leftSidebar.classList.add('open');
        if (textIndex === null || !textData) { leftSidebar.classList.remove('open'); return; }
        const safeText = { content: textData.content || 'Novo Texto', color: textData.color || '#ffffff', fontSize: textData.fontSize || 24 };
        const colors = ['#ffffff', '#00bcd4', '#4caf50', '#ff9800', '#f44336', '#ffd700', '#9c27b0', '#000000'];
        formContainer.innerHTML = `<div><span class="edit-label">Conteúdo</span><input type="text" class="edit-input" id="txt-content" value="${safeText.content}"></div><div><span class="edit-label">Tamanho</span><input type="range" class="range-input" id="txt-size" min="8" max="72" value="${safeText.fontSize}"></div><div><span class="edit-label">Cor</span><div class="color-picker-grid">${colors.map(c => `<div class="color-dot ${c===safeText.color?'active':''}" style="background-color:${c}" data-color="${c}"></div>`).join('')}</div></div><div class="action-buttons-container"><button class="btn-save-pin" id="btn-save-txt">Salvar</button><button class="btn-delete-icon" id="btn-delete-txt"><i class="fas fa-trash-alt"></i></button></div>`;
        formContainer.querySelector('#txt-content').oninput = e => { session.texts[textIndex].content = e.target.value; document.dispatchEvent(new CustomEvent('map-data-changed')); };
        formContainer.querySelector('#txt-size').oninput = e => { session.texts[textIndex].fontSize = parseInt(e.target.value); document.dispatchEvent(new CustomEvent('map-data-changed')); };
        formContainer.querySelectorAll('.color-dot').forEach(d => d.onclick = () => { session.texts[textIndex].color = d.dataset.color; document.dispatchEvent(new CustomEvent('map-data-changed')); handleTextSelection(textIndex, session.texts[textIndex]); });
        formContainer.querySelector('#btn-save-txt').onclick = () => { saveData(savedData); leftSidebar.classList.remove('open'); };
        formContainer.querySelector('#btn-delete-txt').onclick = async () => { if(await showCustomAlert("Excluir?","Sim",true)){ session.texts.splice(textIndex,1); saveData(savedData); leftSidebar.classList.remove('open'); document.dispatchEvent(new CustomEvent('map-data-changed')); }};
    };

    // Callback 3: Forma (Com Ícones e Slider de Espessura Ajustado)
    const handleShapeSelection = (shapeIndex, shapeData) => {
        leftSidebar.querySelector('#left-sb-title').textContent = 'Editar Forma';
        const formContainer = leftSidebar.querySelector('#pin-edit-form');
        leftSidebar.classList.add('open');
        if (shapeIndex === null || !shapeData) { leftSidebar.classList.remove('open'); return; }
        
        const safeShape = { 
            type: shapeData.type || 'circle', 
            scale: shapeData.scale || 5, 
            color: shapeData.color || '#ffa500',
            strokeWidth: shapeData.strokeWidth || 0.2 
        };
        
        const colors = ['#ffa500', '#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000', '#ffff00', '#ff00ff'];
        
        formContainer.innerHTML = `
            <div>
                <span class="edit-label">Tipo de Forma</span>
                <div class="shape-btn-group">
                    <div class="shape-btn ${safeShape.type==='circle'?'active':''}" data-type="circle"><i class="far fa-circle"></i></div>
                    <div class="shape-btn ${safeShape.type==='square'?'active':''}" data-type="square"><i class="far fa-square"></i></div>
                    <div class="shape-btn ${safeShape.type==='triangle'?'active':''}" data-type="triangle"><i class="fas fa-play" style="transform: rotate(-90deg); font-size: 0.9rem;"></i></div>
                    <div class="shape-btn ${safeShape.type==='x'?'active':''}" data-type="x"><i class="fas fa-times"></i></div>
                </div>
            </div>
            
            <div>
                <span class="edit-label">Tamanho</span>
                <div class="range-container">
                    <input type="range" class="range-input" id="shape-scale" min="1" max="20" step="0.5" value="${safeShape.scale}">
                </div>
            </div>

            <div>
                <span class="edit-label">Espessura da Linha</span>
                <div class="range-container">
                    <input type="range" class="range-input" id="shape-thickness" min="0.1" max="2.0" step="0.1" value="${safeShape.strokeWidth}">
                </div>
            </div>

            <div><span class="edit-label">Cor</span><div class="color-picker-grid">${colors.map(c => `<div class="color-dot ${c===safeShape.color?'active':''}" style="background-color:${c}" data-color="${c}"></div>`).join('')}</div></div>
            <div class="action-buttons-container"><button class="btn-save-pin" id="btn-save-shape">Salvar</button><button class="btn-delete-icon" id="btn-delete-shape"><i class="fas fa-trash-alt"></i></button></div>
        `;

        formContainer.querySelectorAll('.shape-btn').forEach(btn => { 
            btn.onclick = () => { 
                formContainer.querySelectorAll('.shape-btn').forEach(b => b.classList.remove('active')); 
                btn.classList.add('active'); 
                session.shapes[shapeIndex].type = btn.dataset.type; 
                document.dispatchEvent(new CustomEvent('map-data-changed')); 
            }; 
        });
        
        formContainer.querySelector('#shape-scale').oninput = e => { 
            session.shapes[shapeIndex].scale = parseFloat(e.target.value); 
            document.dispatchEvent(new CustomEvent('map-data-changed')); 
        };

        formContainer.querySelector('#shape-thickness').oninput = e => { 
            session.shapes[shapeIndex].strokeWidth = parseFloat(e.target.value); 
            document.dispatchEvent(new CustomEvent('map-data-changed')); 
        };

        formContainer.querySelectorAll('.color-dot').forEach(d => { d.onclick = () => { formContainer.querySelectorAll('.color-dot').forEach(x => x.classList.remove('active')); d.classList.add('active'); session.shapes[shapeIndex].color = d.dataset.color; document.dispatchEvent(new CustomEvent('map-data-changed')); }; });
        formContainer.querySelector('#btn-save-shape').onclick = () => { saveData(savedData); leftSidebar.classList.remove('open'); };
        formContainer.querySelector('#btn-delete-shape').onclick = async () => { if(await showCustomAlert("Apagar esta forma?", "Confirmar", true)) { session.shapes.splice(shapeIndex, 1); saveData(savedData); leftSidebar.classList.remove('open'); document.dispatchEvent(new CustomEvent('map-data-changed')); }};
    };
    // Montagem Final
    layoutContainer.appendChild(leftSidebar);
    layoutContainer.appendChild(mapArea);
    layoutContainer.appendChild(rightSidebar);
    container.appendChild(layoutContainer);

    const btnFabMain = fabContainer.querySelector('#btn-fab-main');
    btnFabMain.onclick = () => { fabContainer.classList.toggle('open'); btnFabMain.classList.toggle('active'); };
    fabContainer.querySelector('#btn-add-pin').onclick = () => { fabContainer.classList.remove('open'); btnFabMain.classList.remove('active'); document.dispatchEvent(new CustomEvent('zm-create-pin')); };
    fabContainer.querySelector('#btn-add-shape').onclick = () => { fabContainer.classList.remove('open'); btnFabMain.classList.remove('active'); document.dispatchEvent(new CustomEvent('zm-create-shape')); };
    fabContainer.querySelector('#btn-add-text').onclick = () => { setActiveToolMode('pan'); fabContainer.classList.remove('open'); btnFabMain.classList.remove('active'); document.dispatchEvent(new CustomEvent('zm-create-text')); };
    
    // Accordion Logic
    rightSidebar.querySelectorAll('.accordion-header').forEach(h => h.onclick = () => { h.classList.toggle('active'); const c = h.nextElementSibling; if(h.classList.contains('active')){c.style.maxHeight=c.scrollHeight+"px";c.classList.add('open')}else{c.style.maxHeight=null;c.classList.remove('open')} });
    // ---- Painel "Marcações": lista tudo o que está no mapa; clicar centraliza e seleciona
    const mkList = rightSidebar.querySelector('#mk-list'), mkSearch = rightSidebar.querySelector('#mk-search');
    const escH = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const TL = { drink: ['Bebida', 'fa-tint', '#00bcd4'], feed: ['Comida', 'fa-leaf', '#4caf50'], rest: ['Descanso', 'fa-bed', '#ff9800'] };
    const refreshList = () => {
        if (!rightSidebar.isConnected) return;
        const q = (mkSearch.value || '').toLowerCase().trim();
        const rows = [];
        (session.zones || []).forEach((z, i) => { const t = TL[z.type || 'drink']; rows.push({ type: 'pin', i, ic: t[1], col: t[2], name: z.name || `${t[0]} sem nome`, sub: [z.priority === 'secondary' ? 'Secundária' : 'Principal', (z.males || z.females) ? `♂${z.males || 0} ♀${z.females || 0}` : '', z.time || ''].filter(Boolean).join(' · '), hay: [z.name, z.notes, t[0]].join(' ').toLowerCase() }); });
        (session.shapes || []).forEach((sh, i) => rows.push({ type: 'shape', i, ic: 'fa-shapes', col: sh.color || '#ffa500', name: 'Forma', sub: { circle: 'Círculo', square: 'Quadrado', triangle: 'Triângulo', x: 'X' }[sh.type] || '', hay: 'forma ' + (sh.type || '') }));
        (session.texts || []).forEach((t, i) => rows.push({ type: 'text', i, ic: 'fa-font', col: t.color || '#fff', name: t.content || 'Texto', sub: 'Texto', hay: String(t.content || '').toLowerCase() }));
        const shown = rows.filter((r) => !q || r.hay.includes(q) || r.name.toLowerCase().includes(q));
        mkList.innerHTML = shown.length ? shown.map((r) => `<div class="mk-row" data-t="${r.type}" data-i="${r.i}" style="display:flex;gap:9px;align-items:center;padding:7px 9px;border-radius:8px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);cursor:pointer"><i class="fas ${r.ic}" style="color:${r.col};width:16px;text-align:center"></i><div style="min-width:0;flex:1"><div style="font-size:.82rem;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escH(r.name)}</div><div style="font-size:.68rem;color:#8b94a0">${escH(r.sub)}</div></div></div>`).join('') : `<div style="font-size:.78rem;color:#8b94a0;padding:6px 0">${rows.length ? 'Nada encontrado.' : 'Nenhuma marcação ainda. Clique com o botão direito no mapa para criar um pino.'}</div>`;
        mkList.querySelectorAll('.mk-row').forEach((el) => el.onclick = () => document.dispatchEvent(new CustomEvent('zm-focus', { detail: { type: el.dataset.t, index: +el.dataset.i } })));
        const z = session.zones || [], M = z.reduce((a, x) => a + (+x.males || 0), 0), F = z.reduce((a, x) => a + (+x.females || 0), 0);
        const by = (t) => z.filter((x) => (x.type || 'drink') === t).length;
        rightSidebar.querySelector('#mk-count').textContent = rows.length ? `(${rows.length})` : '';
        rightSidebar.querySelector('#mk-sum').innerHTML = z.length ? `<i class="fas fa-tint" style="color:#00bcd4"></i> ${by('drink')} &nbsp; <i class="fas fa-leaf" style="color:#4caf50"></i> ${by('feed')} &nbsp; <i class="fas fa-bed" style="color:#ff9800"></i> ${by('rest')} &nbsp;·&nbsp; ♂ ${M} &nbsp; ♀ ${F}` : '';
        const c = rightSidebar.querySelector('#acc-list-c'); if (c.classList.contains('open')) c.style.maxHeight = c.scrollHeight + 'px';
    };
    mkSearch.oninput = refreshList;
    document.addEventListener('zm-changed', refreshList);
    refreshList();

    // ---- Painel "Horários da espécie": o que o animal faz agora e ao longo do dia
    (() => {
        const cl = (str) => (str ? String(str).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '') : '');
        const tgt = cl(session.animalSlug); const hs = animalHotspotData[session.reserveKey] || {};
        const key = Object.keys(hs).find((k) => cl(k) === tgt); const info = key ? hs[key] : null;
        const body = rightSidebar.querySelector('#sch-body');
        const sched = (info && info.schedules) || [];
        if (!sched.length) { body.innerHTML = '<div style="font-size:.78rem;color:#8b94a0">Horários ainda não cadastrados para este animal.</div>'; return; }
        const KIND = { drink: ['Bebida', 'fa-tint', '#00e5ff'], eat: ['Comida', 'fa-leaf', '#81c784'], feed: ['Comida', 'fa-leaf', '#81c784'], rest: ['Descanso', 'fa-bed', '#ffb74d'] };
        const parse = (str) => { const m = String(str || '').match(/(\d{1,2})(?::(\d{2}))?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?/); if (!m) return null; return { a: +m[1] + (+m[2] || 0) / 60, b: +m[3] + (+m[4] || 0) / 60 }; };
        const inside = (p, h) => (p.a <= p.b ? h >= p.a && h < p.b : h >= p.a || h < p.b);
        const draw = () => {
            const now = new Date(), h = now.getHours() + now.getMinutes() / 60;
            const act = sched.map((x) => ({ ...x, p: parse(x.time) })).filter((x) => x.p && inside(x.p, h)).map((x) => (KIND[x.type] || KIND.rest)[0]);
            body.innerHTML = `<div style="font-size:.74rem;color:#9fb3bd;margin-bottom:8px">Agora (${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}): <b style="color:#fff">${act.length ? [...new Set(act)].join(' / ') : 'sem atividade marcada'}</b></div>` +
                sched.map((x) => { const k = KIND[x.type] || KIND.rest; const p = parse(x.time); const on = p && inside(p, h); return `<div style="display:flex;align-items:center;gap:9px;padding:6px 9px;margin-bottom:4px;border-radius:8px;background:${on ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.04)'};border:1px solid ${on ? k[2] : 'rgba(255,255,255,.07)'}"><i class="fas ${k[1]}" style="color:${k[2]};width:16px;text-align:center"></i><span style="flex:1;font-size:.8rem;color:#fff">${k[0]}</span><b style="font-size:.8rem;color:${k[2]}">${escH(x.time)}</b></div>`; }).join('');
            const c = rightSidebar.querySelector('#acc-sch-c'); if (c.classList.contains('open')) c.style.maxHeight = c.scrollHeight + 'px';
        };
        draw(); const iv = setInterval(() => { if (!rightSidebar.isConnected) clearInterval(iv); else draw(); }, 60000);
    })();

    rightSidebar.querySelector('#hide-right-sb').onclick = () => { rightSidebar.classList.add('collapsed'); btnReopen.classList.add('visible'); };
    btnReopen.onclick = () => { rightSidebar.classList.remove('collapsed'); btnReopen.classList.remove('visible'); };
    leftSidebar.querySelector('#close-left-sb').onclick = () => leftSidebar.classList.remove('open');

    /* ==========================================================================
       LÓGICA DE EXPORTAÇÃO E IMPORTAÇÃO (APENAS MAPA ATUAL)
       ========================================================================== */
    const btnExport = rightSidebar.querySelector('#btn-export-data');
    const btnImport = rightSidebar.querySelector('#btn-import-data');

    if (btnExport) {
        btnExport.onclick = async (e) => {
            e.preventDefault();
            e.stopPropagation();

            const animalName = items.find(item => slugify(item) === session.animalSlug) || 'animal';
            const reserveName = reservesData[session.reserveKey]?.name || 'reserva';
            const fileNameBase = `Grind_${slugify(animalName)}_${slugify(reserveName)}`;

            // 1. Exportar JSON (Apenas os dados deste mapa)
            const dataStr = JSON.stringify(session, null, 2);
            const jsonBlob = new Blob([dataStr], { type: "application/json" });
            const jsonUrl = URL.createObjectURL(jsonBlob);
            const linkJson = document.createElement('a');
            linkJson.href = jsonUrl;
            linkJson.download = `${fileNameBase}.json`;
            linkJson.click();
            URL.revokeObjectURL(jsonUrl);

            // 2. Exportar Imagem (Snapshot tático)
            const imgElement = document.getElementById('zm-map-img');
            if (imgElement) {
                const { generateMapSnapshot } = await import('../components/ZoneManager.js');
                const imgData = await generateMapSnapshot(session, imgElement);
                const linkImg = document.createElement('a');
                linkImg.href = imgData;
                linkImg.download = `${fileNameBase}_Snapshot.png`;
                linkImg.click();
            }

            showToast("Exportação concluída!");
        };
    }

   /* ==========================================================================
   ARQUIVO: grindView.js
   CONTEXTO: Lógica de Importação dentro de renderTacticalMapDedicatedView
   ========================================================================== */

    if (btnImport) {
        btnImport.onclick = (e) => {
            e.preventDefault();
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json';
            input.onchange = e => {
                const file = e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = async event => {
                    try {
                        const importedSession = JSON.parse(event.target.result);
                        
                        // 1. Validação de Compatibilidade
                        const isSameAnimal = importedSession.animalSlug === session.animalSlug;
                        const isSameReserve = importedSession.reserveKey === session.reserveKey;

                        if (!isSameAnimal || !isSameReserve) {
                            const confirmMixed = await showCustomAlert(
                                `Atenção: Este arquivo pertence a outro mapa (${importedSession.animalSlug} em ${importedSession.reserveKey}). Deseja importar os pinos mesmo assim?`,
                                "Importar", 
                                true
                            );
                            if (!confirmMixed) return;
                        }

                        // 2. Injeção de Dados (Mantendo a referência do objeto original)
                        // Isso resolve o erro dos pinos não aparecerem após a importação
                        session.zones = importedSession.zones || [];
                        session.texts = importedSession.texts || [];
                        session.shapes = importedSession.shapes || [];
                        
                        // Opcional: Importar também os contadores de abates/diamantes
                        if (importedSession.counts) {
                            session.counts = importedSession.counts;
                        }

                        // 3. Persistência e Atualização da UI
                        saveData(savedData);
                        showToast("Dados do mapa carregados com sucesso!");

                        // Dispara o evento que o ZoneManager.js está ouvindo para redesenhar a tela
                        document.dispatchEvent(new CustomEvent('zm-update-view'));
                        document.dispatchEvent(new CustomEvent('map-data-changed'));

                    } catch (err) {
                        console.error("Erro na importação:", err);
                        showToast("Erro ao ler o arquivo JSON.");
                    }
                };
                reader.readAsText(file);
            };
            input.click();
        };
    }
    // Inicializa Mapa
    const reserveFilename = session.reserveKey.toLowerCase().replace(/[\s-]/g, '_');
    renderZoneManager(zoneManagerContainer, session, true, () => saveData(savedData), `mapas/${reserveFilename}_mapa.jpg`, handlePinSelection, handleTextSelection, handleShapeSelection);
}
// FIM DO ARQUIVO
function openGrindDetailModal(sessionId, type, killCount, opts = {}) {
    const session = savedData.grindSessions.find(s => s.id === sessionId);
    if (!session) return;
    const saved = { v: false };

    const { animalSlug } = session;
    
    // Função de higienização resiliente idêntica à do renderGrindCounterView
    const cleanString = (str) => {
        return str ? str.toLowerCase()
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "")
                        .replace(/[^a-z0-9]/g, "")
                        .trim() : "";
    };
    const targetSlugClean = cleanString(animalSlug);

    // Encontra o nome do animal mapeado na lista oficial de forma flexível para evitar 'undefined'
    const animalName = items.find(item => 
        cleanString(item) === targetSlugClean || 
        cleanString(slugify(item)) === targetSlugClean
    ) || (animalSlug ? animalSlug.charAt(0).toUpperCase() + animalSlug.slice(1).replace(/[-_]/g, ' ') : "Animal Desconhecido");

    // Motor de busca flexível para as bases de dados de pelagens (evita falhas por hífens/underlines)
    const getSpeciesDataFlexibly = (dataSource, currentSlug) => {
        if (!dataSource) return null;
        if (dataSource[currentSlug]) return dataSource[currentSlug];
        const target = cleanString(currentSlug);
        const matchKey = Object.keys(dataSource).find(k => cleanString(k) === target);
        return matchKey ? dataSource[matchKey] : null;
    };

    let potentialFurs = [];
    let title = '';

    switch (type) {
        case 'rares':
            title = 'Selecione a Pelagem Rara';
            const rareData = getSpeciesDataFlexibly(rareFursData, animalSlug);
            if (rareData?.macho) potentialFurs.push(...rareData.macho.map(f => ({ displayName: `Macho ${f}`, originalName: f, gender: 'macho' })));
            if (rareData?.femea) potentialFurs.push(...rareData.femea.map(f => ({ displayName: `Fêmea ${f}`, originalName: f, gender: 'femea' })));
            break;
        case 'super_raros':
            title = 'Selecione a Pelagem Super Rara';
            const srRareData = getSpeciesDataFlexibly(rareFursData, animalSlug);
            const srDiamondData = getSpeciesDataFlexibly(diamondFursData, animalSlug);
            if (srRareData?.macho && srDiamondData?.macho?.length > 0) potentialFurs.push(...srRareData.macho.map(f => ({ displayName: `Macho ${f}`, originalName: f, gender: 'macho' })));
            if (srRareData?.femea && srDiamondData?.femea?.length > 0) potentialFurs.push(...srRareData.femea.map(f => ({ displayName: `Fêmea ${f}`, originalName: f, gender: 'femea' })));
            break;
        case 'great_ones':
            title = 'Selecione a Pelagem Great One';
            const greatData = getSpeciesDataFlexibly(greatsFursData, animalSlug);
            if (greatData) {
                // Filtra para pegar apenas as pelagens únicas e limpas para exibição inicial no grid
                const uniqueFurs = [];
                greatData.forEach(f => {
                    const name = typeof f === 'string' ? f : (f.pelagem || '');
                    if (name && !uniqueFurs.includes(name)) uniqueFurs.push(name);
                });
                potentialFurs = uniqueFurs.map(f => ({ displayName: f, originalName: f, gender: 'macho' }));
            }
            break;
    }

    if (potentialFurs.length === 0) {
        showCustomAlert(`Nenhuma pelagem detalhada encontrada para ${animalName} nesta categoria.`, 'Aviso');
        return;
    }

    const modal = document.getElementById('form-modal');
    modal.innerHTML = '';
    modal.className = 'modal-overlay form-modal';

    const modalContent = document.createElement('div');
    modalContent.className = 'modal-content-box';
    modalContent.style.cssText = `max-width: 900px; width: 95%; background: #120e1a; border: 2px solid #a333c8; border-radius: 16px; display: flex; flex-direction: column; max-height: 90vh; overflow: hidden; position: relative; box-shadow: 0 0 35px rgba(163,51,200,0.4);`;
    
    modalContent.innerHTML = `
        <div class="modal-header-simple" style="padding: 20px; flex-shrink: 0; text-align: center; border-bottom: 1px solid rgba(163,51,200,0.25);">
            <h3 id="grind-modal-title" style="color: #fff; margin: 0; font-family: 'Bebas Neue', sans-serif; font-size: 2rem; letter-spacing: 1.5px;">${title.toUpperCase()}</h3>
            <p style="color: #a333c8; margin: 3px 0 0 0; font-family: 'Bebas Neue', sans-serif; font-size: 1.2rem; letter-spacing: 1px;">${animalName.toUpperCase()}</p>
        </div>
        <div class="grind-select-grid" style="flex: 1; overflow-y: auto; padding: 20px; display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 15px; box-sizing: border-box;"></div>
        <div class="modal-buttons" style="padding: 15px 20px; border-top: 1px solid rgba(163,51,200,0.2); display: flex; justify-content: center; background: rgba(10,8,16,0.95); flex-shrink: 0; box-sizing: border-box;">
            <button id="btn-cancel-select" class="back-button" style="width: 100%; max-width: 300px; padding: 12px; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.1); color: #ccc; border-radius: 8px; font-family: 'Bebas Neue', sans-serif; font-size: 1.2rem; cursor: pointer; letter-spacing: 1px; transition: all 0.2s;">CANCELAR</button>
        </div>
    `;

    const gridContainer = modalContent.querySelector('.grind-select-grid');

    potentialFurs.forEach((fur) => {
        const animalSlugFixed = slugify(animalName).replace(/-/g, '_'); 
        const furSlug = slugify(fur.originalName).replace(/-/g, '_');
        const genderPart = fur.gender === 'macho' ? '_macho' : (fur.gender === 'femea' ? '_femea' : '');

        let fileName = type === 'great_ones' ? `great_${animalSlugFixed}_${furSlug}` : `${animalSlugFixed}_${furSlug}${genderPart}`;
        const imgUrl = `animais/pelagens/${fileName}.webp`;

        const card = document.createElement('div');
        card.className = 'grind-option-card';
        card.style.cssText = `display: flex; flex-direction: column; align-items: center; padding: 12px; background: rgba(255,255,255,0.01); border: 1px solid rgba(255,255,255,0.06); border-radius: 10px; cursor: pointer; transition: all 0.2s; min-height: 140px; box-sizing: border-box;`;

        const imgContainer = document.createElement('div');
        imgContainer.style.cssText = "width:100%; height:100px; display:flex; align-items:center; justify-content:center; overflow:hidden; margin-bottom:8px; background: rgba(0,0,0,0.4); border-radius: 6px; border: 1px solid rgba(255,255,255,0.03);";
        
        const img = new Image();
        img.src = imgUrl;
        img.onerror = () => { img.src = `animais/${animalSlugFixed}.webp`; };
        img.style.cssText = "max-width:100%; max-height:100%; object-fit:contain; filter: drop-shadow(0 4px 8px rgba(0,0,0,0.5));";
        imgContainer.appendChild(img);

        const nameDiv = document.createElement('div');
        nameDiv.style.cssText = "font-size: 1rem; color: #fff; text-align: center; font-family: 'Bebas Neue', sans-serif; letter-spacing: 0.5px; text-transform: uppercase;";
        nameDiv.textContent = fur.displayName;

        card.appendChild(imgContainer);
        card.appendChild(nameDiv);

        // Feedback Visual de seleção HUD
        card.onmouseenter = () => { card.style.borderColor = '#a333c8'; card.style.background = 'rgba(163,51,200,0.05)'; };
        card.onmouseleave = () => { card.style.borderColor = 'rgba(255,255,255,0.06)'; card.style.background = 'rgba(255,255,255,0.01)'; };

       // Executa a lógica de persistência e sincronização de dados unificados
        card.onclick = () => {
            const baseFurName = fur.displayName.split(' - ')[0].split(' (')[0].trim();

            if (type === 'great_ones') {
                // UX Avançada: Escaneia se existem variações (Combos) para esta pelagem específica utilizando busca flexível
                const rawFursData = getSpeciesDataFlexibly(greatsFursData, animalSlug) || [];
                const variations = [];
                const normalize = (str) => str ? str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim() : "";
                const targetNormalized = normalize(baseFurName);

                rawFursData.forEach(item => {
                    if (item && typeof item === 'object') {
                        const itemPelagem = item.pelagem ? normalize(item.pelagem) : (item.combo ? normalize(item.combo.split('-')[0]) : "");
                        if (itemPelagem === targetNormalized || itemPelagem.includes(targetNormalized)) {
                            const varName = item.variacao ? item.variacao.trim() : (item.combo && item.combo.includes('-') ? item.combo.split('-')[1].trim() : null);
                            if (varName && !variations.includes(varName)) variations.push(varName);
                        }
                    }
                });

                // Função interna isolada para consolidar o salvamento do Great One compartilhado
                const finalizeGreatOneSave = (selectedVariation) => {
                    if (!savedData.greats) savedData.greats = {};
                    if (!savedData.greats[animalSlug]) savedData.greats[animalSlug] = {};
                    if (!savedData.greats[animalSlug].trophies) savedData.greats[animalSlug].trophies = [];

                    // Cria o log preenchendo automaticamente as informações do Grind atual!
                    // (pendência: usa o dia e os números do momento em que o Great foi pego)
                    const pend = opts.pendingId ? pendList().find(x => x.id === opts.pendingId) : null;
                    const nowStats = {
                        kills: session.counts.total || 0,
                        diamonds: session.counts.diamonds?.length || 0,
                        trolls: session.counts.trolls?.length || 0,
                        rares: session.counts.rares?.length || 0,
                        super_raros: session.counts.super_raros?.length || 0
                    };
                    const newTrophyEntry = {
                        id: Date.now(),
                        date: pend ? new Date(pend.at).toISOString() : new Date().toISOString(),
                        furName: baseFurName,
                        variation: selectedVariation || null,
                        fromGrind: true,                              // veio do contador (aparece como "Do contador")
                        ...(opts.leftInField ? { leftInField: true } : {}),   // achou e deixou no mapa: o primeiro Great do jogo da mesma pelagem assume este registro
                        reserve: session.reserveKey || null,
                        startedAt: session.startDate || null,         // início do grind: o histórico mostra a duração
                        grindId: session.id,
                        stats: pend && pend.snapshot ? pend.snapshot : nowStats
                    };
                    savedData.greats[animalSlug].trophies.push(newTrophyEntry);

                    // Sincroniza e concede as conclusões nas abas correspondentes
                    if (!savedData.greatOnes) savedData.greatOnes = {};
                    if (!savedData.greatOnes[animalSlug]) savedData.greatOnes[animalSlug] = [];
                    
                    if (!savedData.greatOnes[animalSlug].includes(baseFurName)) {
                        savedData.greatOnes[animalSlug].push(baseFurName);
                    }

                    if (selectedVariation) {
                        const matchCombo = rawFursData.find(c => {
                            if (typeof c !== 'object') return false;
                            const cPelagem = c.pelagem ? normalize(c.pelagem) : (c.combo ? normalize(c.combo.split('-')[0]) : "");
                            const cVariacao = c.variacao ? normalize(c.variacao) : (c.combo && c.combo.includes('-') ? normalize(c.combo.split('-')[1]) : "");
                            return cPelagem === targetNormalized && cVariacao === normalize(selectedVariation);
                        });
                        const targetComboId = matchCombo && matchCombo.combo ? matchCombo.combo : `${baseFurName} - ${selectedVariation}`;
                        if (!savedData.greatOnes[animalSlug].includes(targetComboId)) {
                            savedData.greatOnes[animalSlug].push(targetComboId);
                        }
                    }

                    // Incrementa o contador local do grind ativo
                    const pendEntry = pend ? session.counts.great_ones.find(e => e.id === pend.entryId) : null;
                    if (pendEntry) { pendEntry.furName = baseFurName; pendEntry.variation = selectedVariation || null; delete pendEntry.pending; }   // já estava contado: só completa
                    else {
                        session.counts.great_ones.push({ id: Date.now(), furName: baseFurName, variation: selectedVariation || null });
                        if (!pend && !opts.leftInField) session.counts.total++;   // deixado no mapa: não houve abate
                    }
                    if (pend) dropPending(pend.id);
                    saved.v = true;

                    saveData(savedData);
                    closeModal('form-modal');
                    window.dispatchEvent(new CustomEvent('hc-session-changed', { detail: { id: session.id } }));
                    redrawIfCounter(sessionId);
                    showToast(`GREAT ONE: ${baseFurName.toUpperCase()} REGISTRADO!`, 'success');
                    if (opts.leftInField) { if (opts.onDone) opts.onDone(); }
                    else afterGreatRegistered(session, opts.onDone);
                };

                // Se houver combos, apresenta o menu tático de botões imediatos
                if (variations.length > 0) {
                    modalContent.querySelector('#grind-modal-title').textContent = "SELECIONE A GALHADA / PRESA";
                    gridContainer.innerHTML = '';
                    gridContainer.style.gridTemplateColumns = '1fr';
                    gridContainer.style.display = 'flex';
                    gridContainer.style.flexDirection = 'column';
                    gridContainer.style.gap = '10px';

                    variations.forEach(v => {
                        const btnVar = document.createElement('button');
                        btnVar.style.cssText = "width: 100%; padding: 14px; background: rgba(255,193,7,0.03); border: 1px solid rgba(255,193,7,0.2); color: #ffc107; border-radius: 8px; font-family: 'Bebas Neue', sans-serif; font-size: 1.3rem; letter-spacing: 1px; cursor: pointer; transition: all 0.2s; text-transform: uppercase;";
                        btnVar.innerHTML = `<i class="fas fa-crown"></i> MODELO: ${v}`;
                        btnVar.onmouseenter = () => { btnVar.style.background = 'rgba(255,193,7,0.1)'; btnVar.style.boxShadow = '0 0 10px rgba(255,193,7,0.2)'; };
                        btnVar.onmouseleave = () => { btnVar.style.background = 'rgba(255,193,7,0.03)'; btnVar.style.boxShadow = 'none'; };
                        btnVar.onclick = () => finalizeGreatOneSave(v);
                        gridContainer.appendChild(btnVar);
                    });

                    const btnSkip = document.createElement('button');
                    btnSkip.style.cssText = "width: 100%; padding: 12px; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.08); color: #888; border-radius: 8px; font-family: 'Bebas Neue', sans-serif; font-size: 1.15rem; letter-spacing: 1px; cursor: pointer; margin-top: 5px; text-transform: uppercase;";
                    btnSkip.textContent = "APENAS PELAGEM (NÃO ESPECIFICAR GALHADA)";
                    btnSkip.onclick = () => finalizeGreatOneSave(null);
                    gridContainer.appendChild(btnSkip);
                    return;
                }

                // Se não houver variações, salva diretamente
                finalizeGreatOneSave(null);

            } else {
                // Fluxo de Persistência Convencional para Raros e Super Raros normais
                if (type === 'rares') {
                    if (!savedData.pelagens) savedData.pelagens = {};
                    if (!savedData.pelagens[animalSlug]) savedData.pelagens[animalSlug] = {};
                    savedData.pelagens[animalSlug][fur.displayName] = true;
                    session.counts.rares.push({ id: Date.now(), furName: fur.displayName });
                } else if (type === 'super_raros') {
                    if (!savedData.super_raros) savedData.super_raros = {};
                    if (!savedData.super_raros[animalSlug]) savedData.super_raros[animalSlug] = {};
                    savedData.super_raros[animalSlug][fur.displayName] = true;
                    session.counts.super_raros.push({ id: Date.now(), furName: fur.displayName });
                }
                
                session.counts.total++;
                saveData(savedData);
                closeModal('form-modal');
                renderGrindCounterView(sessionId);
                showToast(`${fur.displayName.toUpperCase()} SALVO COM SUCESSO!`);
            }
        };

        gridContainer.appendChild(card);
    });

    modal.appendChild(modalContent);
    modalContent.querySelector('#btn-cancel-select').onclick = () => closeModal('form-modal');
    modal.style.display = 'flex';
    if (opts.onCancel) {           // janela fechada sem escolher: quem abriu decide o que fazer (ex.: deixar pendente)
        const w = setInterval(() => { if (!document.body.contains(modalContent) || modal.style.display === 'none' || !modal.contains(modalContent)) { clearInterval(w); if (!saved.v) opts.onCancel(); } }, 400);
    }
}

function renderGreatOneHistoryView(container, animalName, slug, furName, originReserveKey) {
    if (!savedData.greats) savedData.greats = {};
    if (!savedData.greats[slug]) savedData.greats[slug] = {};
    if (!savedData.greats[slug].furs) savedData.greats[slug].furs = {};
    if (!savedData.greats[slug].furs[furName]) savedData.greats[slug].furs[furName] = { trophies: [] };

    const trophies = savedData.greats[slug].furs[furName].trophies;
    container.innerHTML = '';
    const historyContainer = document.createElement('div');
    historyContainer.className = 'go-history-view-container'; 

    const globalBackButton = document.querySelector('.page-header .back-button');
    if (globalBackButton) {
        const newBackButton = globalBackButton.cloneNode(true);
        globalBackButton.parentNode.replaceChild(newBackButton, globalBackButton);
        newBackButton.innerHTML = `<i class="fas fa-arrow-left"></i> Voltar ao Dossiê`;
        newBackButton.onclick = () => {
            const headerTitle = document.querySelector('.page-header h2');
            if (headerTitle) headerTitle.textContent = animalName.toUpperCase();
            if (originReserveKey && reservesData[originReserveKey]) {
                newBackButton.innerHTML = `<i class="fas fa-arrow-left"></i> Voltar para ${reservesData[originReserveKey].name}`;
                newBackButton.onclick = () => showReserveDetailView(originReserveKey);
            } else {
                newBackButton.innerHTML = `<i class="fas fa-arrow-left"></i> Voltar para Great Ones`;
                newBackButton.onclick = () => renderMainView('greats');
            }
            renderGreatsDetailView(container, animalName, slug, originReserveKey, 'all');
        };
    }
    
    const headerHtml = `
        <div class="go-history-header centered-layout">
            <div class="go-header-details">
                <h2>${animalName}</h2>
                <div class="go-fur-tag"><i class="fas fa-crown"></i> ${furName}</div>
            </div>
            <div class="go-header-stats-row"><div class="go-stat-badge"><span class="lbl">REGISTROS</span><span class="val">${trophies.length}</span></div></div>
        </div>
        <div class="go-controls-bar centered-controls">
            <button id="btn-add-entry" class="action-btn-primary"><i class="fas fa-plus"></i> NOVO REGISTRO</button>
            <p class="info-text-centered"><i class="fas fa-info-circle"></i> Gerencie seus abates individuais abaixo.</p>
        </div>
    `;
    
    const gridContainer = document.createElement('div');
    gridContainer.className = 'go-history-grid';

    if (trophies.length === 0) {
        gridContainer.innerHTML = `<div class="empty-state-container"><div class="empty-icon-circle"><i class="fas fa-folder-open"></i></div><h3 class="empty-state-title">Histórico Vazio</h3><p class="empty-state-message">Adicione seu primeiro registro de grind para esta pelagem.</p></div>`;
    } else {
        const sortedTrophies = [...trophies].sort((a, b) => new Date(b.date) - new Date(a.date));
        sortedTrophies.forEach((t) => {
            const originalIndex = trophies.indexOf(t);
            const stats = t.stats || { kills: 0, diamonds: 0, trolls: 0, rares: 0 };
            const dateStr = t.date ? new Date(t.date).toLocaleDateString() : '--/--';
            
            const cardElement = document.createElement('div');
            cardElement.className = 'go-history-item-card v2';
            cardElement.innerHTML = `
                <div class="card-top-bar"><div class="card-date"><i class="far fa-calendar-alt"></i> ${dateStr}</div><button class="btn-delete-item" title="Excluir"><i class="fas fa-trash-alt"></i></button></div>
                <div class="card-main-stat"><span class="stat-value-big">${stats.kills}</span><span class="stat-label-big">ABATES</span></div>
                <div class="card-footer-grid">
                    <div class="stat-pill dia ${stats.diamonds > 0 ? 'active' : ''}"><i class="fas fa-gem"></i> <span>${stats.diamonds}</span></div>
                    <div class="stat-pill rare ${stats.rares > 0 ? 'active' : ''}"><i class="fas fa-paw"></i> <span>${stats.rares}</span></div>
                    <div class="stat-pill troll ${stats.trolls > 0 ? 'active' : ''}"><i class="fas fa-ghost"></i> <span>${stats.trolls}</span></div>
                </div>
            `;
            
            const deleteBtn = cardElement.querySelector('.btn-delete-item');
            if (deleteBtn) {
                deleteBtn.onclick = async () => {
                    if (await showCustomAlert('Excluir este registro?', 'Confirmar', true)) {
                        trophies.splice(originalIndex, 1);
                        saveData(savedData);
                        checkAndSetGreatOneCompletion(slug, savedData.greats[slug]);
                        renderGreatOneHistoryView(container, animalName, slug, furName, originReserveKey);
                    }
                };
            }
            gridContainer.appendChild(cardElement);
        });
    }

    historyContainer.innerHTML = headerHtml;
    historyContainer.appendChild(gridContainer);
    container.appendChild(historyContainer);

    const btnAdd = historyContainer.querySelector('#btn-add-entry');
    if (btnAdd) {
        btnAdd.onclick = () => {
            openAddEntryModal(animalName, furName, (newEntry) => {
                trophies.push(newEntry);
                saveData(savedData);
                checkAndSetGreatOneCompletion(slug, savedData.greats[slug]);
                renderGreatOneHistoryView(container, animalName, slug, furName, originReserveKey);
            });
        };
    }
}

function openAddEntryModal(animalName, furName, onSave) {
    const modal = document.getElementById('form-modal');
    modal.className = 'modal-overlay form-modal'; 
    const today = new Date().toISOString().split('T')[0];

    modal.innerHTML = `
        <div class="modal-content-box go-dossier-modal input-mode">
            <div class="go-modal-header centered"><span class="dossier-label">NOVO REGISTRO TÁTICO</span><h3>${animalName}</h3><div class="go-fur-tag"><i class="fas fa-crown"></i> ${furName}</div></div>
            <div class="go-form-body">
                <div class="date-section"><label>DATA DA CAPTURA</label><input type="date" id="input-date" value="${today}" class="tactical-date-input"></div>
                <div class="tactical-input-grid">
                    <div class="stat-input-cell kills"><div class="cell-icon"><i class="fas fa-skull"></i></div><label>ABATES</label><input type="number" id="input-kills" placeholder="0" min="0"></div>
                    <div class="stat-input-cell diamonds"><div class="cell-icon"><i class="fas fa-gem"></i></div><label>DIAMANTES</label><input type="number" id="input-diamonds" placeholder="0" min="0"></div>
                    <div class="stat-input-cell rares"><div class="cell-icon"><i class="fas fa-paw"></i></div><label>RAROS</label><input type="number" id="input-rares" placeholder="0" min="0"></div>
                    <div class="stat-input-cell trolls"><div class="cell-icon"><i class="fas fa-ghost"></i></div><label>TROLLS</label><input type="number" id="input-trolls" placeholder="0" min="0"></div>
                </div>
            </div>
            <div class="go-btn-group"><button id="btn-cancel-add" class="go-btn go-btn-secondary">CANCELAR</button><button id="btn-confirm-add" class="go-btn go-btn-primary">SALVAR REGISTRO</button></div>
        </div>`;

    modal.style.display = 'flex';
    setTimeout(() => document.getElementById('input-kills').focus(), 100);
    // --- CÓDIGO DE SUBSTITUIÇÃO PARA O BOTÃO SALVAR ---
    modal.querySelector('#btn-confirm-add').onclick = () => {
        const selectedDate = document.getElementById('input-date').value;
        
        // Validação simples
        if (!selectedDate) { 
            alert("Por favor, selecione uma data."); 
            return; 
        }

        // Cria a nova entrada de registro
        const newEntry = {
            date: selectedDate ? new Date(selectedDate).toISOString() : new Date().toISOString(),
            stats: {
                kills: parseInt(document.getElementById('input-kills').value) || 0,
                diamonds: parseInt(document.getElementById('input-diamonds').value) || 0,
                trolls: parseInt(document.getElementById('input-trolls').value) || 0,
                rares: parseInt(document.getElementById('input-rares').value) || 0
            }
        };

        // Garante que o array de logs existe
        if (!state.currentSession.logs) state.currentSession.logs = [];
        state.currentSession.logs.unshift(newEntry);

        // Garante que o objeto de contadores existe
        if (!state.currentSession.counts) state.currentSession.counts = { total: 0, diamonds: 0, greatOnes: 0, rares: 0, trolls: 0 };
        
        // Atualiza os totais matemáticos
        state.currentSession.counts.total += newEntry.stats.kills;
        state.currentSession.counts.diamonds += newEntry.stats.diamonds;
        state.currentSession.counts.rares += newEntry.stats.rares;
        state.currentSession.counts.trolls += newEntry.stats.trolls;

        // =================================================================
        // ★ A CORREÇÃO ESTÁ AQUI: Atualiza o carimbo de tempo (Timestamp)
        // Isso avisa o Dashboard que este grind acabou de ser mexido!
        // =================================================================
        // 1. Atualiza o timestamp com precisão de milissegundos
        state.currentSession.lastUpdate = new Date().toISOString(); 
        
        // 2. Sincroniza o estado global explicitamente antes do salvamento
        const sessionIndex = savedData.grindSessions.findIndex(s => s.id === state.currentSession.id);
        if (sessionIndex !== -1) {
            savedData.grindSessions[sessionIndex] = { ...state.currentSession };
        }

        // 3. Persistência imediata para evitar perda em navegação rápida no mobile
        saveData(savedData);
        closeModal('form-modal');
        renderStatsPanel(); 
        renderLogsList();
        showToast('REGISTRO ADICIONADO!', 'success');
  };
}
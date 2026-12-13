// =================================================================
// ARQUIVO: js/components/ReservesHub.js
// =================================================================
import { items, diamondFursData, animalHotspotData } from '../../data/gameData.js';
import { slugify } from '../utils.js';
import { calcularReserveProgress } from '../progressLogic.js';
import { createReserveCard, overallPercent, reserveGrindInfo, injectReserveStyles } from './ReserveCard.js';
import { renderReserveAnimals } from './ReserveDetail.js';
import { renderHotspotGallery as renderHotspotGalleryV2 } from './HotspotViews.js';
import { createHotspotCard } from './HotspotCard.js';
import { closeModal, showCustomAlert } from '../auth.js';
import { renderSpawnTraps } from './SpawnTrapGallery.js';

console.log("🚀 ReservesHub.js CARREGADO - Versão V14 (Split View + No 404)");

/**
 * RENDERIZA A LISTA DE RESERVAS
 */
export function renderReservesHub(container, reservesData, savedData, onReserveClick) {
    injectReserveStyles();
    container.innerHTML = '';

    const entries = Object.entries(reservesData).map(([key, reserve]) => {
        const progress = calcularReserveProgress(key, savedData);
        return { key, reserve, progress, pct: overallPercent(progress), grind: reserveGrindInfo(key, savedData) };
    });
    const totalGrinds = entries.reduce((n, e) => n + e.grind.grinds, 0);
    const avgPct = entries.length ? Math.round(entries.reduce((n, e) => n + e.pct, 0) / entries.length) : 0;
    const withGrind = entries.filter((e) => e.grind.grinds > 0).length;

    const bar = document.createElement('div');
    bar.className = 'rh-toolbar';
    bar.innerHTML = `
        <div class="rh-sum">
            <div><b>${entries.length}</b>Reservas</div>
            <div><b class="cy">${avgPct}%</b>Progresso médio</div>
            <div><b>${withGrind}</b>Com grind</div>
            <div><b>${totalGrinds}</b>Grinds ativos</div>
        </div>
        <input class="rh-search" type="search" placeholder="Buscar reserva…">
        <select class="rh-sort">
            <option value="az">Ordem A–Z</option>
            <option value="mais">Mais completas</option>
            <option value="menos">Menos completas</option>
            <option value="grind">Com grind primeiro</option>
        </select>`;
    container.appendChild(bar);

    const grid = document.createElement('div');
    grid.className = 'reserves-grid';
    container.appendChild(grid);

    const render = () => {
        const q = bar.querySelector('.rh-search').value.trim().toLowerCase();
        const mode = bar.querySelector('.rh-sort').value;
        const list = entries.filter((e) => !q || e.reserve.name.toLowerCase().includes(q));
        list.sort((a, b) => {
            if (mode === 'mais') return b.pct - a.pct || a.reserve.name.localeCompare(b.reserve.name);
            if (mode === 'menos') return a.pct - b.pct || a.reserve.name.localeCompare(b.reserve.name);
            if (mode === 'grind') return (b.grind.last - a.grind.last) || a.reserve.name.localeCompare(b.reserve.name);
            return a.reserve.name.localeCompare(b.reserve.name);
        });
        grid.innerHTML = '';
        list.forEach((e) => {
            grid.appendChild(createReserveCard(e.reserve, e.progress, () => { if (onReserveClick) onReserveClick(e.key); }, { grinds: e.grind.grinds }));
        });
        if (!list.length) grid.innerHTML = '<p class="no-data-message">Nenhuma reserva encontrada.</p>';
    };
    bar.querySelector('.rh-search').addEventListener('input', render);
    bar.querySelector('.rh-sort').addEventListener('change', render);
    render();
}

/**
 * RENDERIZA OS DETALHES DA RESERVA (Abas de Animais e Hotspots)
 */
export function renderReserveDetails(container, reserveKey, reserve, savedData, onBack, onAnimalClick) {
    container.className = 'content-container reserve-detail-view';
    container.innerHTML = '';

    // Header Config
    const pageHeader = document.querySelector('.page-header');
    if (pageHeader) {
        const titleEl = pageHeader.querySelector('h2');
        if (titleEl) titleEl.textContent = reserve.name.toUpperCase();

        const backBtn = pageHeader.querySelector('.back-button');
        if (backBtn) {
            backBtn.innerHTML = `<i class="fa-solid fa-chevron-left"></i> <span class="rh-bktxt">VOLTAR AO HUB</span>`;
            if (!document.getElementById('rh-bk-style')) { const st = document.createElement('style'); st.id = 'rh-bk-style'; st.textContent = '@media(max-width:640px){.rh-bktxt{display:none}}'; document.head.appendChild(st); }
            const newBtn = backBtn.cloneNode(true);
            backBtn.parentNode.replaceChild(newBtn, backBtn);
            newBtn.onclick = onBack;
        }
    }

    // Área de Conteúdo
    const viewArea = document.createElement('div');
    viewArea.className = 'reserve-view-area';
    
    // Botões de Aba
    const toggleButtons = document.createElement('div');
    toggleButtons.className = 'reserve-view-toggle';
    
    const btnAnimals = document.createElement('button');
    btnAnimals.textContent = 'Animais da Reserva';
    btnAnimals.className = 'toggle-button active';
    
    const btnHotspots = document.createElement('button');
    btnHotspots.textContent = 'Hotspots';
    btnHotspots.className = 'toggle-button';

    const btnSpawn = document.createElement('button');
    btnSpawn.textContent = 'Spawn Traps';
    btnSpawn.className = 'toggle-button';

    const tabs = [
        [btnAnimals, () => renderAnimalList(viewArea, reserveKey, reserve, savedData, onAnimalClick)],
        [btnHotspots, () => renderHotspotGallery(viewArea, reserveKey, reserve)],
        [btnSpawn, () => renderSpawnTraps(viewArea, reserveKey)],
    ];
    tabs.forEach(([btn, show]) => {
        btn.onclick = () => { tabs.forEach(([b]) => b.classList.toggle('active', b === btn)); show(); };
        toggleButtons.appendChild(btn);
    });

    container.appendChild(toggleButtons);
    container.appendChild(viewArea);

    renderAnimalList(viewArea, reserveKey, reserve, savedData, onAnimalClick);
}

// --- ABA 1: ANIMAIS (V2: resumo + cards com anel, ver ReserveDetail.js) ---
function renderAnimalList(container, reserveKey, reserve, savedData, onAnimalClick) {
    renderReserveAnimals(container, reserveKey, reserve, savedData, onAnimalClick);
}

// --- ABA 2: MAPAS DE HOTSPOT (V2, ver HotspotViews.js) ---
function renderHotspotGallery(container, reserveKey, reserve) {
    renderHotspotGalleryV2(container, reserveKey, reserve);
}

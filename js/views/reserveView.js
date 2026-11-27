// =================================================================
// ARQUIVO: js/views/reserveView.js
// =================================================================
import { savedData, renderMainView } from '../main.js';
import { categorias } from '../constants.js';
import { showCustomAlert, closeModal } from '../auth.js';
import { showDetailView } from './detailView.js'; // Importação circular necessária
import { items, reservesData, diamondFursData, animalHotspotData } from '../../data/gameData.js';
import { slugify } from '../utils.js';
import { calcularReserveProgress } from '../progressLogic.js';
import { createReserveCard, reserveGrindInfo } from '../components/ReserveCard.js';
import { renderReserveAnimals } from '../components/ReserveDetail.js';
import { renderHotspotGallery as renderHotspotGalleryV2, renderHotspotDetail } from '../components/HotspotViews.js';
import { createHotspotCard } from '../components/HotspotCard.js';

console.log("🚀 reserveView.js ATUALIZADO - Versão V15 (Export Fix)");

// =================================================================
// =================== LÓGICA DE RENDERIZAÇÃO ======================
// =================================================================

export function renderReservesList(container) {
    container.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'reserves-grid';
    container.appendChild(grid);

    const sortedReserves = Object.entries(reservesData).sort(([, a], [, b]) => a.name.localeCompare(b.name));

    for (const [reserveKey, reserve] of sortedReserves) {
        const progress = calcularReserveProgress(reserveKey, savedData);
        const card = createReserveCard(reserve, progress, () => showReserveDetailView(reserveKey), { grinds: reserveGrindInfo(reserveKey, savedData).grinds });
        grid.appendChild(card);
    }
}

export function showReserveDetailView(reserveKey, originPage = 'reservas') { 
    const mainContent = document.querySelector('.main-content');
    let contentContainer = mainContent.querySelector('.content-container');
    
    if (!contentContainer) {
        contentContainer = document.createElement('div');
        contentContainer.className = 'content-container';
        mainContent.appendChild(contentContainer);
    }
    
    contentContainer.className = 'content-container reserve-detail-view';
    contentContainer.innerHTML = '';

    const reserve = reservesData[reserveKey];
    if (!reserve) return;

    const headerTitle = mainContent.querySelector('.page-header h2');
    if (headerTitle) headerTitle.textContent = reserve.name.toUpperCase();

    const backButton = mainContent.querySelector('.page-header .back-button');
    if (backButton) {
        backButton.innerHTML = `<i class="fa-solid fa-chevron-left"></i> VOLTAR AO HUB`; 
        const newBtn = backButton.cloneNode(true);
        backButton.parentNode.replaceChild(newBtn, backButton);
        newBtn.onclick = () => renderMainView('reservas');
    }

    const viewArea = document.createElement('div');
    viewArea.className = 'reserve-view-area';
    
    const toggleButtons = document.createElement('div');
    toggleButtons.className = 'reserve-view-toggle';
    
    const btnAnimals = document.createElement('button');
    btnAnimals.textContent = 'Animais da Reserva';
    btnAnimals.className = 'toggle-button active';
    
    const btnHotspots = document.createElement('button');
    btnHotspots.textContent = 'Mapas de Hotspot';
    btnHotspots.className = 'toggle-button';

    btnAnimals.onclick = () => {
        btnAnimals.classList.add('active');
        btnHotspots.classList.remove('active');
        renderAnimalChecklist(viewArea, reserveKey);
    };

    btnHotspots.onclick = () => {
        btnHotspots.classList.add('active');
        btnAnimals.classList.remove('active');
        renderHotspotGalleryView(viewArea, reserveKey);
    };

    toggleButtons.appendChild(btnAnimals);
    toggleButtons.appendChild(btnHotspots);

    contentContainer.appendChild(toggleButtons);
    contentContainer.appendChild(viewArea);

    renderAnimalChecklist(viewArea, reserveKey);
}

// =================================================================
// FUNÇÕES AUXILIARES (TÁTICAS / CORREÇÃO DE IMAGEM)
// =================================================================

function renderAnimalChecklist(container, reserveKey) {
    renderReserveAnimals(container, reserveKey, reservesData[reserveKey], savedData, (slug) => showDetailView(slug, 'reservas', reserveKey));
}

function renderHotspotGalleryView(container, reserveKey) {
    renderHotspotGalleryV2(container, reserveKey, reservesData[reserveKey]);
}

// Mantido por compatibilidade (modal e galeria): usa a tela V2
function renderHotspotSplitView(container, reserveKey, animalSlug, reserveName, fullReserveData) {
    renderHotspotDetail(container, reserveKey, animalSlug, fullReserveData, {
        onBack: () => renderHotspotGalleryView(container, reserveKey),
    });
}

export function renderHotspotDetailModal(reserveKey, animalSlug) {
    // Tenta encontrar o container do modal global
    const modal = document.getElementById('image-viewer-modal');
    const reserve = reservesData[reserveKey];
    
    // Renderiza a nova Split View dentro do modal (simulando uma visualização de tela cheia mas com o layout novo)
    // Isso satisfaz o detailView.js que espera chamar esta função, mas entrega o visual novo que você quer.
    renderHotspotSplitView(modal, reserveKey, animalSlug, reserve.name, reserve);
    
    // Força o estilo do modal para parecer uma tela cheia
    modal.style.display = 'flex';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
    modal.style.padding = '40px';
    modal.style.backgroundColor = 'rgba(0,0,0,0.95)';
    
    // Ajuste no botão de voltar para FECHAR o modal neste caso específico
    const backBtn = modal.querySelector('button');
    if(backBtn) {
        backBtn.innerHTML = '<i class="fa-solid fa-xmark"></i> FECHAR';
        backBtn.onclick = () => closeModal('image-viewer-modal');
    }
}
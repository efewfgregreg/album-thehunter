// =================================================================
// ARQUIVO: js/views/detailView.js
// =================================================================
import { slugify, createSafeImgTag } from '../utils.js';
import { closeModal } from '../auth.js'; 
import { rareFursData, greatsFursData, diamondFursData, items, animalHotspotData, reservesData } from '../../data/gameData.js';
import { categorias } from '../constants.js';
import { renderRoutineDetailView } from './routineView.js';
import { createGreatComboCard } from '../components/GreatComboCard.js';
// Importações do Maestre (main.js)
import { 
    savedData, 
    saveData, 
    showCustomAlert, 
    tabScrollPositions, 
    renderMainView,
    openImageViewer 
} from '../main.js';

// Importação do Motor de Histórico
import { pushHistory } from '../router.js';

// Importações de Lógica e outras Views
import { checkAndSetGreatOneCompletion, getAnimalCardStatus } from '../progressLogic.js';
import { showReserveDetailView } from './reserveView.js';

console.log("🚀 detailView.js CARREGADO - Versão V17 (Universal Migration Engine)");

let hasRunGlobalMigration = false;

/**
 * Normaliza, limpa e cura de forma robusta os dados de backups antigos.
 * Corrige erros de caixa alta/baixa, espaçamentos, digitação e unifica hífens/underlines globais.
 */
function normalizeAnimalLegacyData(currentSlug) {
    if (!savedData) return;

    const toCleanSlug = (str) => {
        return str ? str.toLowerCase()
                        .replace(/_/g, '-')
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "")
                        .trim() : "";
    };

    const healString = (val) => {
        if (typeof val !== 'string') return val;
        let clean = val.trim().replace(/\s+/g, ' ');
        // Correção cirúrgica de falhas gramaticais e de digitação identificadas no backup legado
        clean = clean.replace(/Mariação/g, 'Variação');
        clean = clean.replace(/Macho amarelado/g, 'Macho Amarelado');
        clean = clean.replace(/Fêmea rosa/g, 'Fêmea Rosa');
        clean = clean.replace(/preto e dourado/g, 'Preto e Dourado');
        return clean;
    };

    const categoriasSaves = ['pelagens', 'diamantes', 'super_raros', 'greats', 'greatOnes'];

    // Tira repetidos de uma lista (mesmo id, ou mesmo conteúdo quando não há id).
    // Antes, a junção das versões com hífen e com sublinhado SOMAVA as listas a cada abertura
    // e os troféus dobravam (encontrado 08/12/2026: 10021 diamantes salvos, 167 diferentes).
    const uniqItems = (arr) => {
        const seen = new Set(); const out = [];
        for (const item of arr) {
            const key = item && typeof item === 'object'
                ? (item.id != null ? 'id:' + item.id : 'o:' + JSON.stringify(item))
                : 'v:' + item;
            if (!seen.has(key)) { seen.add(key); out.push(item); }
        }
        return out;
    };

    // Varrimento preventivo completo efetuado na inicialização para erradicar o problema do Lazy Load
    if (!hasRunGlobalMigration) {
        hasRunGlobalMigration = true;
        categoriasSaves.forEach(category => {
            if (savedData[category] && typeof savedData[category] === 'object' && !Array.isArray(savedData[category])) {
                const newCategoryNode = {};
                
                Object.entries(savedData[category]).forEach(([oldKey, oldVal]) => {
                    const standardizedKey = toCleanSlug(oldKey);
                    
                    let curedVal = oldVal;
                    if (oldVal && typeof oldVal === 'object' && !Array.isArray(oldVal)) {
                        curedVal = {};
                        Object.entries(oldVal).forEach(([innerKey, innerVal]) => {
                            curedVal[healString(innerKey)] = innerVal;
                        });
                    } else if (Array.isArray(oldVal)) {
                        curedVal = uniqItems(oldVal.map(item => {
                            if (item && typeof item === 'object' && item.type) {
                                return { ...item, type: healString(item.type) };
                            }
                            return typeof item === 'string' ? healString(item) : item;
                        }));
                    }

                    if (!newCategoryNode[standardizedKey]) {
                        newCategoryNode[standardizedKey] = curedVal;
                    } else {
                        if (Array.isArray(curedVal) && Array.isArray(newCategoryNode[standardizedKey])) {
                            newCategoryNode[standardizedKey] = uniqItems([...newCategoryNode[standardizedKey], ...curedVal]);
                        } else if (typeof curedVal === 'object') {
                            newCategoryNode[standardizedKey] = { ...newCategoryNode[standardizedKey], ...curedVal };
                        }
                    }
                });

                // Consolida e espelha bidirecionalmente (hífen e underline) todas as coleções migradas
                Object.entries(newCategoryNode).forEach(([cleanKey, cleanVal]) => {
                    savedData[category][cleanKey] = cleanVal;
                    const underscoreKey = cleanKey.replace(/-/g, '_');
                    savedData[category][underscoreKey] = JSON.parse(JSON.stringify(cleanVal));
                });
                // Chaves antigas (ex.: com acento) também perdem os repetidos
                Object.keys(savedData[category]).forEach((k) => {
                    if (Array.isArray(savedData[category][k])) savedData[category][k] = uniqItems(savedData[category][k]);
                });
            }
        });

        if (Array.isArray(savedData.grindSessions)) {
            savedData.grindSessions.forEach(session => {
                if (session.animalSlug) {
                    session.animalSlug = toCleanSlug(session.animalSlug);
                }
            });
        }
    }

    // Garante a integridade e sincronismo no ciclo de vida atual da visualização ativa
    const targetSlug = toCleanSlug(currentSlug);
    if (!targetSlug) return;
    const legacySlug = targetSlug.replace(/-/g, '_'); 

    categoriasSaves.forEach(category => {
        if (savedData[category] && savedData[category][targetSlug]) {
            savedData[category][legacySlug] = JSON.parse(JSON.stringify(savedData[category][targetSlug]));
        }
    });
}

// =================================================================
// =================== LÓGICA DE NAVEGAÇÃO =========================
// =================================================================

export function showDetailView(name, tabKey, originReserveKey = null, addToHistory = true) {
    const slug = slugify(name);
    
    // Executa a higienização de chaves antigas antes de renderizar qualquer componente visual
    normalizeAnimalLegacyData(slug);

    if (typeof tabScrollPositions !== 'undefined') {
        tabScrollPositions[tabKey] = window.scrollY;
    }

    if (addToHistory) {
        pushHistory({ view: 'detail', name: name, tabKey: tabKey, originReserve: originReserveKey });
    }
    
    if (originReserveKey) {
        renderAnimalDossier(name, originReserveKey);
    } else {
        renderSimpleDetailView(name, tabKey);
    }
}

/**
 * Renderiza a visualização de detalhes simples (acesso direto pelo menu)
 */
function renderSimpleDetailView(name, tabKey) {
    const mainContent = document.querySelector('.main-content');
    const slug = slugify(name);
    const contentContainer = mainContent.querySelector('.content-container');
    
    contentContainer.className = `content-container detail-view ${tabKey}-detail-view`;
    contentContainer.innerHTML = '';
    
    mainContent.querySelector('.page-header h2').textContent = name;
    const backButton = mainContent.querySelector('.page-header .back-button');
    backButton.innerHTML = `&larr; Voltar para ${categorias[tabKey].title}`;
    backButton.onclick = () => renderMainView(tabKey);

    // Gerenciamento de Filtros
    const oldFilterContainer = mainContent.querySelector('.filter-toggle-container');
    if (oldFilterContainer) oldFilterContainer.remove();

    const filterContainer = document.createElement('div');
    filterContainer.className = 'filter-toggle-container';
    
    const btnShowAll = document.createElement('button');
    btnShowAll.className = 'filter-toggle-btn active';
    btnShowAll.textContent = 'Mostrar Todos';
    
    const btnShowMissing = document.createElement('button');
    btnShowMissing.className = 'filter-toggle-btn';
    btnShowMissing.textContent = 'Mostrar Faltantes';
    
    filterContainer.appendChild(btnShowAll);
    filterContainer.appendChild(btnShowMissing);
    mainContent.querySelector('.page-header').insertAdjacentElement('afterend', filterContainer);

    const renderFunctionMap = {
        'pelagens': renderRareFursDetailView,
        'diamantes': renderDiamondsDetailView,
        'super_raros': renderSuperRareDetailView,
        'greats': renderGreatsDetailView,
        'rotina': renderRoutineDetailView
    };

    const setActiveButton = (activeButton) => {
        btnShowAll.classList.remove('active');
        btnShowMissing.classList.remove('active');
        activeButton.classList.add('active');
    };
    
    const renderContent = (filter) => {
        const renderFunc = renderFunctionMap[tabKey];
        if (renderFunc) {
            renderFunc(contentContainer, name, slug, null, filter);
        }
    };

    btnShowAll.addEventListener('click', () => {
        setActiveButton(btnShowAll);
        renderContent('all');
    });
    
    btnShowMissing.addEventListener('click', () => {
        setActiveButton(btnShowMissing);
        renderContent('missing');
    });
    
    renderContent('all');
}

// =================================================================
// =================== LÓGICA DE NAVEGAÇÃO =========================
// =================================================================

/**
 * Renderiza o dossiê completo de um animal (acesso via reserva)
 * Versão V3: Header Limpo e Sem Hotspots
 */
function renderAnimalDossier(animalName, originReserveKey) {
    const mainContent = document.querySelector('.main-content');
    const slug = slugify(animalName);
    const contentContainer = mainContent.querySelector('.content-container');
    
    contentContainer.className = 'content-container dossier-view';
    contentContainer.innerHTML = '';
    
    mainContent.querySelector('.page-header h2').textContent = `${animalName.toUpperCase()}`;

    const backButton = mainContent.querySelector('.page-header .back-button');
    const isRoutineFlow = document.querySelector('.routine-population-container');

    if (isRoutineFlow) {
        backButton.innerHTML = `&larr; Voltar para Animais`;
        backButton.onclick = () => {
            import('./routineHubView.js').then(module => {
                module.renderAnimalSelector(contentContainer, originReserveKey, null);
            });
        };
    } else {
        backButton.innerHTML = `&larr; Voltar para ${reservesData[originReserveKey]?.name || 'Reservas'}`;
        backButton.onclick = () => showReserveDetailView(originReserveKey);
    }

    const filterContainer = document.createElement('div');
    filterContainer.className = 'filter-toggle-container';
    
    const btnShowAll = document.createElement('button');
    btnShowAll.className = 'filter-toggle-btn active';
    btnShowAll.innerHTML = '<i class="fas fa-th-large"></i> Mostrar Todos';
    
    const btnShowMissing = document.createElement('button');
    btnShowMissing.className = 'filter-toggle-btn';
    btnShowMissing.innerHTML = '<i class="fas fa-eye-slash"></i> Mostrar Faltantes';
    
    filterContainer.appendChild(btnShowAll);
    filterContainer.appendChild(btnShowMissing);
    
    const dossierTabs = document.createElement('div');
    dossierTabs.className = 'dossier-tabs';
    
    const dossierContent = document.createElement('div');
    dossierContent.className = 'dossier-content';
    
    contentContainer.appendChild(filterContainer);
    contentContainer.appendChild(dossierTabs);
    contentContainer.appendChild(dossierContent);
    
    const tabs = {
        pelagens: { title: 'Pelagens Raras', renderFunc: renderRareFursDetailView },
        diamantes: { title: 'Diamantes', renderFunc: renderDiamondsDetailView },
        super_raros: { title: 'Super Raros', renderFunc: renderSuperRareDetailView },
        rotina: { title: '<i class="fas fa-clock"></i> Rotina & População', renderFunc: renderRoutineDetailView }
    };

    if (greatsFursData[slug]) {
        tabs.greats = { title: '<img src="icones/greatone_icon.png" class="custom-icon"> Great Ones', renderFunc: renderGreatsDetailView };
    }

    Object.entries(tabs).forEach(([key, value]) => {
        const tab = document.createElement('div');
        tab.className = 'dossier-tab';
        tab.innerHTML = value.title;
        tab.dataset.key = key;
        dossierTabs.appendChild(tab);
    });
    
    const reRenderActiveTab = (filter) => {
        const activeTab = dossierTabs.querySelector('.dossier-tab.active');
        if (activeTab) {
            const tabKey = activeTab.dataset.key;
            const renderFunc = tabs[tabKey]?.renderFunc;
            if (renderFunc) {
                renderFunc(dossierContent, animalName, slug, originReserveKey, filter);
            }
        }
    };
    
    dossierTabs.addEventListener('click', e => {
        const tab = e.target.closest('.dossier-tab');
        if(!tab) return;
        dossierTabs.querySelectorAll('.dossier-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const currentFilter = btnShowAll.classList.contains('active') ? 'all' : 'missing';
        filterContainer.style.display = 'flex'; 
        reRenderActiveTab(currentFilter);
    });

    btnShowAll.onclick = () => {
        btnShowAll.classList.add('active');
        btnShowMissing.classList.remove('active');
        reRenderActiveTab('all');
    };

    btnShowMissing.onclick = () => {
        btnShowMissing.classList.add('active');
        btnShowAll.classList.remove('active');
        reRenderActiveTab('missing');
    };

    dossierTabs.querySelector('.dossier-tab').click();
}

// =================================================================
// ============ LÓGICA DE CARDS E ATUALIZAÇÃO VISUAL ==============
// =================================================================

export function updateCardAppearance(card, slug, tabKey) {
    if (!card) return;

    card.classList.remove('completed', 'inprogress', 'incomplete', 'is-completed');
    const progressBar = card.querySelector('.progress-bar');
    
    const stats = getAnimalCardStatus(slug, tabKey, savedData);
    
    // Intercepção tática para manter o brilho e progresso de Great Ones vindos de backups legados
    if (tabKey === 'greats' && stats.collected === 0) {
        const targetSlug = slug.toLowerCase().replace(/_/g, '-');
        const legacySlug = slug.toLowerCase().replace(/-/g, '_');
        const trophiesCount = savedData.greats?.[targetSlug]?.trophies?.length || savedData.greats?.[legacySlug]?.trophies?.length || 0;
        
        if (trophiesCount > 0) {
            stats.collected = trophiesCount;
            stats.status = 'inprogress';
        }
    }

    card.classList.add(stats.status);

    if (stats.total > 0) {
        const displayCollected = Math.min(stats.collected, stats.total);
        const percentage = (displayCollected / stats.total) * 100;
        
        if (progressBar) {
            progressBar.style.width = `${percentage}%`;
        }

        // Card V2: contador (ex.: 5 / 12)
        const countEl = card.querySelector('.ac-count');
        if (countEl) countEl.textContent = percentage >= 100 ? 'COMPLETO' : `${displayCollected} / ${stats.total}`;

        if (percentage >= 100) {
            card.classList.add('is-completed');
        }
    }
}

// =================================================================
// ============ RENDERIZADORES DE CONTEÚDO ESPECÍFICO =============
// =================================================================

function renderRareFursDetailView(container, name, slug, originReserveKey = null, filter = 'all') {
    container.innerHTML = '';
    const speciesData = rareFursData[slug];

    if (!speciesData) {
        container.innerHTML = '<p class="no-data-message">Nenhuma pelagem rara listada.</p>';
        return;
    }

    const renderSection = (genderKey, label) => {
        const furs = speciesData[genderKey] || [];
        if (furs.length === 0) return;

        const processedFurs = furs.map(fur => {
            const displayName = `${label} ${fur}`;
            return {
                displayName,
                originalName: fur,
                gender: genderKey,
                isCompleted: savedData.pelagens?.[slug]?.[displayName] === true
            };
        });

        const filteredFurs = filter === 'missing' ? processedFurs.filter(f => !f.isCompleted) : processedFurs;
        if (filteredFurs.length === 0 && filter === 'missing') return;

        const collectedCount = processedFurs.filter(f => f.isCompleted).length;
        const totalCount = processedFurs.length;
        const percentage = (collectedCount / totalCount) * 100;

        const sectionHeader = document.createElement('div');
        sectionHeader.className = 'gender-section-header';
        sectionHeader.innerHTML = `
            <div class="header-info">
                <h3>${label}s</h3>
                <span class="count-badge">${collectedCount}/${totalCount}</span>
            </div>
            <div class="mini-progress-track">
                <div class="mini-progress-fill" style="width: ${percentage}%"></div>
            </div>
        `;
        container.appendChild(sectionHeader);

        const furGrid = document.createElement('div');
        furGrid.className = 'fur-grid';
        container.appendChild(furGrid);

        filteredFurs.forEach(furInfo => {
            const furSlug = slugify(furInfo.originalName);
            const imgTag = createSafeImgTag(
                `animais/pelagens/${slug}_${furSlug}_${genderKey}.webp`,
                `animais/pelagens/${slug}_${furSlug}.webp`,
                `animais/${slug}.webp`,
                furInfo.displayName
            );

            const card = document.createElement('div');
            card.className = `fur-card ${furInfo.isCompleted ? 'completed' : 'incomplete'}`;
            card.innerHTML = `
                <div class="card-image-wrapper">${imgTag}</div>
                <div class="info-header">
                    <div class="info">${furInfo.originalName}</div>
                </div>
                <button class="fullscreen-btn" title="Ver em tela cheia">⛶</button>
                ${furInfo.isCompleted ? '<div class="check-badge"><i class="fas fa-check"></i></div>' : ''}
            `;

            card.addEventListener('click', () => {
                if (!savedData.pelagens) savedData.pelagens = {};
                if (!savedData.pelagens[slug]) savedData.pelagens[slug] = {};
                
                savedData.pelagens[slug][furInfo.displayName] = !furInfo.isCompleted;
                saveData(savedData);
                
                if (originReserveKey) reRenderActiveDossierTab(originReserveKey, name, slug);
                else renderRareFursDetailView(container, name, slug, null, filter);
            });

            card.querySelector('.fullscreen-btn').onclick = (e) => {
                e.stopPropagation();
                const imgUrl = card.querySelector('img').src;
                openImageViewer(imgUrl, `${name}: ${furInfo.originalName}`);
            };

            furGrid.appendChild(card);
        });
    };

    renderSection('macho', 'Macho');
    renderSection('femea', 'Fêmea');
}

// =================================================================
// ============ RENDERIZADORES: ABA DIAMANTES (V2) ================
// =================================================================

function renderDiamondsDetailView(container, name, slug, originReserveKey = null, filter = 'all') {
    container.innerHTML = '';
    const speciesDiamondFurs = diamondFursData[slug];

    if (!speciesDiamondFurs) {
        container.innerHTML = '<p class="no-data-message">Nenhum diamante listado para esta espécie.</p>';
        return;
    }

    const renderDiamondSection = (genderKey, label) => {
        const furs = speciesDiamondFurs[genderKey] || [];
        if (furs.length === 0) return;

        const processedFurs = furs.map(fur => {
            const fullTrophyName = `${label} ${fur}`;
            const highestTrophy = (savedData.diamantes?.[slug] || [])
                .filter(t => t.type === fullTrophyName)
                .reduce((max, t) => t.score > max.score ? t : max, { score: -1 });

            return {
                displayName: fur,
                fullTrophyName: fullTrophyName,
                originalName: fur,
                gender: genderKey,
                isCompleted: highestTrophy.score !== -1,
                score: highestTrophy.score
            };
        });

        const filteredFurs = filter === 'missing' ? processedFurs.filter(f => !f.isCompleted) : processedFurs;
        if (filteredFurs.length === 0 && filter === 'missing') return;

        const collectedCount = processedFurs.filter(f => f.isCompleted).length;
        const totalCount = processedFurs.length;
        const percentage = (collectedCount / totalCount) * 100;

        const sectionHeader = document.createElement('div');
        sectionHeader.className = 'gender-section-header diamond-theme';
        sectionHeader.innerHTML = `
            <div class="header-info">
                <h3>${label}s Diamante</h3>
                <span class="count-badge">${collectedCount}/${totalCount}</span>
            </div>
            <div class="mini-progress-track">
                <div class="mini-progress-fill" style="width: ${percentage}%"></div>
            </div>
        `;
        container.appendChild(sectionHeader);

        const furGrid = document.createElement('div');
        furGrid.className = 'fur-grid';
        container.appendChild(furGrid);

        filteredFurs.forEach(furInfo => {
            const furSlug = slugify(furInfo.originalName);
            const imgTag = createSafeImgTag(
                `animais/pelagens/${slug}_${furSlug}_${genderKey}.webp`,
                `animais/pelagens/${slug}_${furSlug}.webp`,
                `animais/${slug}.webp`,
                furInfo.displayName
            );

            const card = document.createElement('div');
            card.className = `fur-card diamond-card ${furInfo.isCompleted ? 'completed' : 'incomplete'}`;
            card.innerHTML = `
                <div class="card-image-wrapper">${imgTag}</div>
                <div class="info-header">
                    <div class="info">${furInfo.displayName}</div>
                </div>
                <div class="score-container">
                    ${furInfo.isCompleted 
                        ? `<span class="score-display"><i class="fas fa-gem"></i> ${furInfo.score}</span>` 
                        : '<span class="score-add-btn">Add Score</span>'}
                </div>
                <button class="fullscreen-btn" title="Ver em tela cheia">⛶</button>
                ${furInfo.isCompleted ? '<div class="check-badge diamond"><i class="fas fa-check"></i></div>' : ''}
            `;

            card.querySelector('.score-container').onclick = (e) => {
                e.stopPropagation();
                const scoreBox = card.querySelector('.score-container');
                if (scoreBox.querySelector('input')) return;
                
                scoreBox.innerHTML = `<input type="number" class="score-input" value="${furInfo.isCompleted ? furInfo.score : ''}" placeholder="0.0" step="0.1">`;
                const input = scoreBox.querySelector('.score-input');
                input.focus();
                
                const saveScore = () => {
                    const val = parseFloat(input.value);
                    if (!savedData.diamantes) savedData.diamantes = {};
                    if (!savedData.diamantes[slug]) savedData.diamantes[slug] = [];
                    
                    savedData.diamantes[slug] = savedData.diamantes[slug].filter(t => t.type !== furInfo.fullTrophyName);
                    if (!isNaN(val) && val > 0) {
                        savedData.diamantes[slug].push({ id: Date.now(), type: furInfo.fullTrophyName, score: val });
                    }
                    
                    saveData(savedData);
                    if (originReserveKey) reRenderActiveDossierTab(originReserveKey, name, slug);
                    else renderDiamondsDetailView(container, name, slug, null, filter);
                };
                
                input.onblur = saveScore;
                input.onkeydown = (ev) => { if(ev.key === 'Enter') saveScore(); };
            };

            card.querySelector('.fullscreen-btn').onclick = (e) => {
                e.stopPropagation();
                openImageViewer(card.querySelector('img').src, `${name}: ${furInfo.displayName} (Diamante)`);
            };

            furGrid.appendChild(card);
        });
    };

    renderDiamondSection('macho', 'Macho');
    renderDiamondSection('femea', 'Fêmea');
}

function renderSuperRareDetailView(container, name, slug, originReserveKey = null, filter = 'all') {
    container.innerHTML = '';
    const furGrid = document.createElement('div');
    furGrid.className = 'fur-grid';
    container.appendChild(furGrid);

    const speciesRareFurs = rareFursData[slug];
    const speciesDiamondData = diamondFursData[slug];
    const fursToDisplay = [];

    if (speciesRareFurs?.macho && (speciesDiamondData?.macho?.length || 0) > 0) {
        speciesRareFurs.macho.forEach(fur => fursToDisplay.push({ displayName: `Macho ${fur}`, originalName: fur, gender: 'macho' }));
    }
    if (speciesRareFurs?.femea && (speciesDiamondData?.femea?.length || 0) > 0) {
        speciesRareFurs.femea.forEach(fur => fursToDisplay.push({ displayName: `Fêmea ${fur}`, originalName: fur, gender: 'femea' }));
    }

    if (fursToDisplay.length === 0) {
        furGrid.innerHTML = '<p class="no-data-message">Nenhuma pelagem Super Rara para este animal.</p>';
        return;
    }

    fursToDisplay.sort((a, b) => a.displayName.localeCompare(b.displayName)).forEach(furInfo => {
        const isCompleted = savedData.super_raros?.[slug]?.[furInfo.displayName] === true;
        if (filter === 'missing' && isCompleted) return;

        const animalSlug = slugify(name);
        const furSlug = slugify(furInfo.originalName);
        const genderKey = furInfo.gender.toLowerCase();

        const imgTag = createSafeImgTag(
            `animais/pelagens/${animalSlug}_${furSlug}_${genderKey}.webp`,
            `animais/pelagens/${animalSlug}_${furSlug}.webp`,
            `animais/${animalSlug}.webp`,
            furInfo.displayName
        );

        const card = document.createElement('div');
        card.className = `fur-card super-rare-card ${isCompleted ? 'completed' : 'incomplete'}`;
        card.innerHTML = `
            ${imgTag}
            <div class="info-header"><div class="info">${furInfo.displayName}</div></div>
            <button class="fullscreen-btn" title="Ver em tela cheia">⛶</button>
        `;

        card.addEventListener('click', () => {
            if (!savedData.super_raros) savedData.super_raros = {};
            if (!savedData.super_raros[slug]) savedData.super_raros[slug] = {};
            const newState = !savedData.super_raros[slug][furInfo.displayName];
            savedData.super_raros[slug][furInfo.displayName] = newState;
            saveData(savedData);
            if (originReserveKey) reRenderActiveDossierTab(originReserveKey, name, slug);
            else card.classList.toggle('completed');
        });

        card.querySelector('.fullscreen-btn').onclick = (e) => {
            e.stopPropagation();
            openImageViewer(card.querySelector('img').src);
        };

        furGrid.appendChild(card);
    });
}

// =================================================================
// ============ ARQUITETURA DE MIGRAÇÃO DE SAVES ANTIGOS ===========
// =================================================================

/**
 * Motor de Migração Refinado - Garantia de Integridade para Registros Legados
 * Processa a transição de arquivos antigos para o formato unificado de troféus.
 */
// Junta o troféu do jogo (data exata do save) ao registro manual / do contador da mesma pelagem. A data do jogo vence.
function linkGameDates(node, norm) {
    const T = node.trophies || [];
    const midnight = (d) => /T00:00:00(\.0+)?Z$/.test(String(d || ''));
    const zero = (t) => !['kills', 'diamonds', 'rares', 'trolls', 'super_raros'].some(k => Number(t.stats && t.stats[k]) > 0);
    // registro "do jogo": marcado pelo app, ou (versões antigas) sem abates, sem anotação e com horário real (manual é sempre meia-noite)
    const isGame = (t) => t.fromGame || (!t.fromGrind && t.source !== 'manual' && !t.dateFromGame && zero(t) && !t.notes && !midnight(t.date));
    const ts = (t) => new Date(t.date).getTime() || 0;
    const games = T.filter(t => isGame(t) && !t.dateFromGame).sort((a, b) => ts(a) - ts(b));
    const used = new Set();
    let changed = false;
    for (const g of games) {
        const cands = T.filter(m => m !== g && !isGame(m) && !m.dateFromGame && !used.has(m)
            && norm(m.furName) === norm(g.furName)
            && (!m.leftInField || ts(g) >= ts(m) - 43200000)      // Great deixado no mapa só pode ser confirmado por um Great do jogo de depois
            && (!g.variation || !m.variation || norm(m.variation) === norm(g.variation)));
        if (!cands.length) continue;
        const gt = ts(g);
        cands.sort((a, b) => (b.leftInField ? 1 : 0) - (a.leftInField ? 1 : 0) || Math.abs(ts(a) - gt) - Math.abs(ts(b) - gt));   // o "deixado no mapa" tem prioridade
        const m = cands[0];
        used.add(m);
        m.manualDate = m.date;               // guarda a data que você tinha (dá para voltar editando o registro)
        m.date = g.date;
        m.dateFromGame = true;
        delete m.leftInField;                // confirmado pelo jogo
        if (g.gameScore && !m.gameScore) m.gameScore = g.gameScore;
        if (g.gameWeight && !m.gameWeight) m.gameWeight = g.gameWeight;
        if (g.variation && !m.variation) m.variation = g.variation;
        m.gameId = g.id;
        T.splice(T.indexOf(g), 1);
        changed = true;
    }
    return changed;
}

export function migrateGreatOnesSaveData(slug) {
    if (!savedData || !savedData.greats) return;
    
    const slugWithUnderscore = slug.replace(/-/g, '_');
    const slugWithHyphen = slug.replace(/_/g, '-');
    const targetSlug = slugWithHyphen; 
    
    let speciesNode = savedData.greats[targetSlug] || 
                      savedData.greats[slugWithUnderscore];

    if (!speciesNode) {
        savedData.greats[targetSlug] = { trophies: [] };
        savedData.greats[slugWithUnderscore] = { trophies: [] };
        return;
    }

    if (!speciesNode.trophies) speciesNode.trophies = [];

    const getSpeciesDataFlexibly = (dataSource, currentSlug) => {
        if (!dataSource) return [];
        if (dataSource[currentSlug]) return dataSource[currentSlug];
        const clean = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
        const target = clean(currentSlug);
        const matchKey = Object.keys(dataSource).find(k => clean(k) === target);
        return matchKey ? dataSource[matchKey] : [];
    };

    const officialFursList = getSpeciesDataFlexibly(greatsFursData, targetSlug);
    
    const normalizeForMatch = (str) => {
        if (!str) return "";
        return str.toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/\s*[Ll]endári[oa]\s*/g, "")
            .replace(/[^a-z0-9]/g, "")
            .trim();
    };

    const findOfficialFurName = (legacyName) => {
        if (!legacyName) return legacyName;
        const normalizedLegacy = normalizeForMatch(legacyName);
        
        // 1ª Passada: Busca estrita e exata pela pelagem pura oficial
        for (const item of officialFursList) {
            if (typeof item === 'string') {
                if (normalizeForMatch(item) === normalizedLegacy) return item;
            } else if (item && typeof item === 'object' && item.pelagem) {
                if (normalizeForMatch(item.pelagem) === normalizedLegacy) return item.pelagem;
            }
        }
        
        // 2ª Passada: Fallback tático executado APENAS se o registro legado contiver marcas de combo
        if (legacyName.includes('-') || legacyName.includes('(')) {
            for (const item of officialFursList) {
                if (item && typeof item === 'object' && item.combo) {
                    if (normalizeForMatch(item.combo) === normalizedLegacy || normalizeForMatch(item.combo).includes(normalizedLegacy)) {
                        return item.pelagem;
                    }
                }
            }
        }
        return legacyName;
    };

    // 1. Identificar com precisão cirúrgica quais pelagens realmente possuem registros de troféus legítimos
    const trulyRegisteredFurs = new Set();
    
    if (speciesNode.trophies && Array.isArray(speciesNode.trophies)) {
        speciesNode.trophies.forEach(t => {
            if (t.furName) trulyRegisteredFurs.add(normalizeForMatch(t.furName));
        });
    }

    if (speciesNode.furs) {
        Object.entries(speciesNode.furs).forEach(([rawFurName, furData]) => {
            if (furData && Array.isArray(furData.trophies) && furData.trophies.length > 0) {
                let officialFurName = findOfficialFurName(rawFurName);
                trulyRegisteredFurs.add(normalizeForMatch(officialFurName));
            }
        });
    }

    // 2. Processamento de Furs Legadas (Auto-cura e extração seletiva de Grind)
    if (speciesNode.furs) {
        Object.entries(speciesNode.furs).forEach(([rawFurName, furData]) => {
            if (furData && Array.isArray(furData.trophies)) {
                let officialFurName = findOfficialFurName(rawFurName);
                
                furData.trophies.forEach(oldTrophy => {
                    const isDuplicate = speciesNode.trophies.some(t => 
                        t.date === (oldTrophy.date || '') && 
                        (t.stats?.kills === (parseInt(oldTrophy.stats?.kills || oldTrophy.abates || 0)))
                    );

                    if (!isDuplicate) {
                        speciesNode.trophies.push({
                            ...oldTrophy,                                  // mantém fromGame, pontuação e peso lidos do save
                            id: oldTrophy.id || Date.now() + Math.random(),
                            date: oldTrophy.date || new Date().toISOString(),
                            furName: officialFurName,
                            variation: oldTrophy.variation || oldTrophy.variacao || null,
                            stats: {
                                kills: parseInt(oldTrophy.stats?.kills || oldTrophy.abates || 0),
                                diamonds: parseInt(oldTrophy.stats?.diamonds || oldTrophy.diamantes || 0),
                                rares: parseInt(oldTrophy.stats?.rares || oldTrophy.pelesRaras || 0),
                                trolls: parseInt(oldTrophy.stats?.trolls || 0),
                                super_raros: parseInt(oldTrophy.stats?.super_raros || 0)
                            }
                        });
                    }
                });
            }
        });
        delete speciesNode.furs;
    }

    // 2b. DATA DO JOGO MANDA: o troféu lido do save (com a data real) se junta ao registro que você digitou/contou
    //     do mesmo Great One e passa a valer a data do jogo. Os abates e anotações do seu registro ficam.
    linkGameDates(speciesNode, normalizeForMatch);

    // 3. ENGENHARIA DE SINCRONIZAÇÃO DO CHECKLIST COM PURGA ABSOLUTA DE COMBOS FANTASMAS
    if (!savedData.greatOnes) savedData.greatOnes = {};
    
    const checklistItems = [
        ...(savedData.greatOnes[targetSlug] || []),
        ...(savedData.greatOnes[slugWithUnderscore] || [])
    ];
    
    const consolidatedItems = [];
    
    // Filtra o checklist legado mantendo APENAS pelagens puras validadas com troféus existentes
    checklistItems.forEach(item => {
        if (typeof item === 'string') {
            // Expuga imediatamente qualquer combo corrompido herdado de migrações anteriores
            if (item.includes(' - ') || item.includes(' (')) return;
            
            const officialName = findOfficialFurName(item);
            if (trulyRegisteredFurs.has(normalizeForMatch(officialName))) {
                if (!consolidatedItems.includes(officialName)) {
                    consolidatedItems.push(officialName);
                }
            }
        }
    });

    // Sincroniza os troféus legítimos ativos para alimentar o checklist e os combos reais
    speciesNode.trophies.forEach(t => {
        const officialName = findOfficialFurName(t.furName);
        if (trulyRegisteredFurs.has(normalizeForMatch(officialName))) {
            if (!consolidatedItems.includes(officialName)) {
                consolidatedItems.push(officialName);
            }
        }
        
        // Só reconstrói e marca o ID de combo se o troféu possuir uma variação explícita (cadastrada na nova versão)
        if (t.variation) {
            const matchCombo = officialFursList.find(c => 
                typeof c === 'object' && 
                normalizeForMatch(c.pelagem) === normalizeForMatch(officialName) && 
                normalizeForMatch(c.variacao) === normalizeForMatch(t.variation)
            );
            const targetComboId = matchCombo && matchCombo.combo ? matchCombo.combo : `${officialName} - ${t.variation}`;
            if (!consolidatedItems.includes(targetComboId)) {
                consolidatedItems.push(targetComboId);
            }
        }
    });

    const uniqueConsolidated = [...new Set(consolidatedItems)];
    
    savedData.greatOnes[targetSlug] = uniqueConsolidated;
    savedData.greatOnes[slugWithUnderscore] = uniqueConsolidated;

    savedData.greats[targetSlug] = speciesNode;
    savedData.greats[slugWithUnderscore] = JSON.parse(JSON.stringify(speciesNode));

    saveData(savedData);
}

// =================================================================
// ============ HISTÓRICO / ARQUIVO TÁTICO DE ABATES ==============
// =================================================================


// ---------- Great One: histórico (V2) — helpers visuais ----------
const GO_ICON = {
    great:  ['greatone_save_icon.png', 'greatone_icon.png'],
    dia:    ['diamante_save_icon.png', 'diamante_icon.png'],
    rare:   ['raro_save_icon.png', 'pata_icon.png'],
    super:  ['superaro_save_icon.png', 'coroa_icon.png'],
    troll:  ['troll_save_icon.png', 'fantasma_icon.png'],
};
const goImg = (k, cls = 'go3-ic') => `<img class="${cls}" src="icones/${GO_ICON[k][0]}" alt="" onerror="this.onerror=null;this.src='icones/${GO_ICON[k][1]}'">`;
const goNum = (n) => (Number(n) || 0).toLocaleString('pt-BR');
const goAvg = (kills, n) => (kills > 0 && n > 0) ? `1 a cada ${goNum(Math.round(kills / n))}` : '—';
// Média de diamante: abates totais ÷ diamantes (trolls NÃO entram), com 2 casas decimais
const goAvgDia = (kills, n) => (kills > 0 && n > 0) ? `1 a cada ${(kills / n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—';
const goEsc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Datas salvas só com o dia (meia-noite UTC) não podem "voltar um dia" no Brasil: mostra em UTC. Com horário: mostra local.
function goFmtDate(iso) {
    if (!iso) return '--/--/----';
    const d = new Date(iso);
    if (isNaN(d)) return '--/--/----';
    const dayOnly = /T00:00:00(\.0+)?Z$/.test(String(iso));
    return d.toLocaleDateString('pt-BR', dayOnly ? { timeZone: 'UTC' } : undefined);
}
function goFmtDuration(ms) {
    if (!ms || ms < 60000) return null;
    const min = Math.floor(ms / 60000), d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${String(m).padStart(2, '0')}min`;
    return `${m}min`;
}
function goInputDate(iso) {
    if (!iso) return new Date().toISOString().split('T')[0];
    if (/T00:00:00(\.0+)?Z$/.test(String(iso))) return String(iso).split('T')[0];
    const d = new Date(iso); if (isNaN(d)) return String(iso).split('T')[0];
    const z = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
function goReserveName(key) { return key && reservesData[key] ? reservesData[key].name : null; }

function injectGoStyles() {
    if (document.getElementById('go3-styles')) return;
    const st = document.createElement('style'); st.id = 'go3-styles';
    st.textContent = `
    .go-history-view-container .go3-hero{display:flex;flex-direction:column;align-items:center;gap:10px;margin:6px 0 4px}
    .go-history-view-container .go3-hero .go3-great{width:64px;height:64px;object-fit:contain;filter:drop-shadow(0 0 12px rgba(255,193,7,.45))}
    .go-history-view-container .go3-sum{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;width:100%;max-width:760px;margin:14px auto 0}
    .go-history-view-container .go3-sum>div{background:rgba(20,14,28,.75);border:1px solid rgba(163,51,200,.28);border-radius:12px;padding:10px 8px;text-align:center}
    .go-history-view-container .go3-sum em{display:block;font-style:normal;font-size:.62rem;letter-spacing:1.4px;text-transform:uppercase;color:#9b8fa8;margin-bottom:3px}
    .go-history-view-container .go3-sum b{font-family:'Bebas Neue',sans-serif;font-size:1.7rem;color:#fff;letter-spacing:.5px;font-weight:400;line-height:1}
    .go-history-view-container .go3-sum small{display:block;font-size:.62rem;color:#7d7390;margin-top:2px}
    .go-history-view-container .go-history-grid{display:grid!important;grid-template-columns:repeat(auto-fill,minmax(290px,1fr))!important;gap:18px!important;align-items:start}
    .go3-card{position:relative;display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:16px;background:linear-gradient(160deg,rgba(32,20,44,.92),rgba(14,10,20,.96));border:1px solid rgba(163,51,200,.4);box-shadow:0 8px 24px rgba(0,0,0,.45);overflow:hidden}
    .go3-card::before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;background:linear-gradient(#ffc107,#a333c8)}
    .go3-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .go3-date{display:flex;align-items:center;gap:7px;font-size:.78rem;color:#b8aec6;letter-spacing:.4px}
    .go3-src{font-size:.58rem;font-weight:800;letter-spacing:1px;text-transform:uppercase;padding:2px 7px;border-radius:99px;border:1px solid rgba(255,255,255,.14);color:#c9c0d6;background:rgba(255,255,255,.04)}
    .go3-src.game{color:#7fe3f2;border-color:rgba(0,188,212,.45);background:rgba(0,188,212,.08)}
    .go3-src.grind{color:#e6a8ff;border-color:rgba(163,51,200,.55);background:rgba(163,51,200,.12)}
    .go3-acts{display:flex;gap:6px}
    .go3-acts button{width:30px;height:30px;border-radius:8px;cursor:pointer;display:flex;align-items:center;justify-content:center}
    .go3-edit{background:rgba(255,193,7,.1);border:1px solid rgba(255,193,7,.3);color:#ffc107}
    .go3-del{background:rgba(255,82,82,.1);border:1px solid rgba(255,82,82,.3);color:#ff5252}
    .go3-kills{text-align:center;line-height:1}
    .go3-kills b{display:block;font-family:'Bebas Neue',sans-serif;font-size:3.6rem;color:#fff;font-weight:400;letter-spacing:1px;text-shadow:0 0 22px rgba(163,51,200,.45)}
    .go3-kills span{font-size:.64rem;letter-spacing:2px;color:#8f84a0;text-transform:uppercase}
    .go3-var{display:flex;align-items:center;justify-content:center;gap:8px;font-family:'Bebas Neue',sans-serif;font-size:1rem;letter-spacing:.8px;color:#ffc107;background:rgba(255,193,7,.07);border:1px solid rgba(255,193,7,.2);border-radius:8px;padding:5px 8px;text-align:center}
    .go3-var.none{color:#8f84a0;background:rgba(255,255,255,.02);border:1px dashed rgba(255,255,255,.12)}
    .go3-var img{width:20px;height:20px;object-fit:contain}
    .go3-pills{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
    .go3-pill{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px;border-radius:10px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);opacity:.55}
    .go3-pill.on{opacity:1;background:rgba(163,51,200,.1);border-color:rgba(163,51,200,.35)}
    .go3-pill .go3-ic{width:26px;height:26px;object-fit:contain}
    .go3-pill span{font-size:.95rem;font-weight:700;color:#fff}
    .go3-avgs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .go3-avgs div{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:9px;background:rgba(0,0,0,.28);border:1px solid rgba(255,255,255,.05)}
    .go3-avgs .go3-ic{width:22px;height:22px;object-fit:contain;flex:0 0 22px}
    .go3-avgs em{display:block;font-style:normal;font-size:.55rem;letter-spacing:1.2px;text-transform:uppercase;color:#8f84a0}
    .go3-avgs b{font-size:.82rem;color:#fff;white-space:nowrap}
    .go3-meta{display:flex;flex-wrap:wrap;gap:6px}
    .go3-meta span{display:inline-flex;align-items:center;gap:6px;font-size:.72rem;color:#cfc6dc;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);border-radius:99px;padding:3px 10px}
    .go3-meta i{color:#a333c8}
    .go3-note{font-size:.78rem;line-height:1.4;color:#b8aec6;font-style:italic;border-left:2px solid rgba(255,193,7,.4);padding-left:10px;white-space:pre-wrap;word-break:break-word}
    @media(max-width:560px){.go-history-view-container .go3-sum{grid-template-columns:repeat(2,minmax(0,1fr))}}

    /* ---------- modal de registro ---------- */
    .gm3 .gm3-sec{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:12px;background:rgba(255,255,255,.025);border:1px solid rgba(255,255,255,.06)}
    .gm3 .gm3-sec>h4{margin:0;font-family:'Bebas Neue',sans-serif;font-size:1rem;letter-spacing:1.6px;color:#c9a8e6;font-weight:400;display:flex;align-items:center;gap:8px}
    .gm3 .gm3-sec>h4 img{width:20px;height:20px;object-fit:contain}
    .gm3 .gm3-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .gm3 .gm3-f{display:flex;flex-direction:column;gap:5px;min-width:0}
    .gm3 .gm3-f label{font-size:.66rem;letter-spacing:1.2px;text-transform:uppercase;color:#8f84a0}
    .gm3 .gm3-in{width:100%!important;box-sizing:border-box!important;min-width:0!important;background:rgba(10,7,15,.85)!important;border:1px solid rgba(163,51,200,.35)!important;color:#fff!important;border-radius:9px!important;padding:10px 12px!important;font-size:.95rem!important;outline:none!important;font-family:inherit}
    .gm3 select.gm3-in{appearance:auto;-webkit-appearance:auto;text-overflow:ellipsis;cursor:pointer}
    .gm3 .gm3-in:focus{border-color:#a333c8!important;box-shadow:0 0 0 2px rgba(163,51,200,.25)}
    .gm3 textarea.gm3-in{resize:vertical;min-height:62px}
    .gm3 .gm3-prev{display:flex;justify-content:center;align-items:center;height:110px;border-radius:12px;background:rgba(5,5,5,.55);border:1px solid rgba(163,51,200,.2);box-shadow:inset 0 0 25px rgba(0,0,0,.9)}
    .gm3 .gm3-stats{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
    .gm3 .gm3-st{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px;border-radius:11px;background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.06)}
    .gm3 .gm3-st.wide{grid-column:1/-1;flex-direction:row;justify-content:center;gap:14px}
    .gm3 .gm3-st .lab{display:flex;align-items:center;gap:7px;font-size:.66rem;letter-spacing:1.3px;text-transform:uppercase;color:#b8aec6}
    .gm3 .gm3-st .lab img{width:24px;height:24px;object-fit:contain}
    .gm3 .gm3-step{display:flex;align-items:center;gap:8px;width:100%;justify-content:center}
    .gm3,.gm3 *{box-sizing:border-box}
    .gm3{overflow-x:hidden!important}
    .gm3 .gm3-step button{width:32px!important;min-width:32px!important;max-width:32px!important;height:32px!important;padding:0!important;margin:0!important;flex:0 0 32px;border-radius:50%!important;border:1px solid rgba(163,51,200,.6)!important;background:rgba(163,51,200,.12)!important;color:#e6a8ff!important;font-size:1.1rem!important;cursor:pointer;line-height:1;display:flex;align-items:center;justify-content:center}
    .gm3 .gm3-step button:hover{background:#a333c8;color:#fff}
    .gm3 .gm3-step input{width:64px!important;min-width:0!important;background:transparent;border:none;border-bottom:2px solid rgba(163,51,200,.45);color:#fff;text-align:center;font-family:'Bebas Neue',sans-serif;font-size:1.8rem;outline:none;padding:0}
    .gm3 .gm3-step input::-webkit-outer-spin-button,.gm3 .gm3-step input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
    .gm3 .gm3-step input{-moz-appearance:textfield}
    .gm3 .gm3-calc{display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:.78rem;color:#cfc6dc}
    .gm3 .gm3-calc div{background:rgba(0,0,0,.3);border:1px solid rgba(255,255,255,.06);border-radius:9px;padding:7px 10px;display:flex;align-items:center;gap:8px}
    .gm3 .gm3-calc img{width:20px;height:20px;object-fit:contain}
    .gm3 .gm3-calc b{color:#fff}
    `;
    document.head.appendChild(st);
}


export function renderGreatOneHistoryView(container, animalName, slug, furName, originReserveKey) {
    migrateGreatOnesSaveData(slug);

    const slugWithUnderscore = slug.replace(/-/g, '_');
    const slugWithHyphen = slug.replace(/_/g, '-');

    if (!savedData.greats) savedData.greats = {};
    const speciesNode = savedData.greats[slugWithHyphen] || savedData.greats[slugWithUnderscore] || { trophies: [] };

    // Sincronização profilática preventiva bidirecional de nós de histórico
    savedData.greats[slugWithHyphen] = speciesNode;
    savedData.greats[slugWithUnderscore] = speciesNode;

    if (!speciesNode.trophies) speciesNode.trophies = [];

    const normalizeMatch = (s) => s ? s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "").trim() : "";
    
    // Algoritmo Fuzzy Resolutor de Nomes Curtos de Combos vs Pelagens Longas (Caso Veado-Mula / Veado-Vermelho)
    const officialFursList = greatsFursData[slugWithUnderscore] || greatsFursData[slugWithHyphen] || [];
    let targetOfficialFur = furName.split(' - ')[0].split(' (')[0].trim();
    const normInput = normalizeMatch(targetOfficialFur);

    for (const item of officialFursList) {
        if (typeof item === 'string' && (normalizeMatch(item).includes(normInput) || normInput.includes(normalizeMatch(item)))) {
            targetOfficialFur = item;
            break;
        } else if (item && typeof item === 'object') {
            if (normalizeMatch(item.pelagem).includes(normInput) || normInput.includes(normalizeMatch(item.pelagem)) || normalizeMatch(item.combo).includes(normInput) || normInput.includes(normalizeMatch(item.combo))) {
                targetOfficialFur = item.pelagem;
                break;
            }
        }
    }

    const allTrophies = speciesNode.trophies;
    const trophies = allTrophies.filter(t => normalizeMatch(t.furName) === normalizeMatch(targetOfficialFur));
    
    // Declaração de aliasing para manter a integridade referencial dos templates HTML e modais filhos
    const baseFurName = targetOfficialFur;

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
    
    injectGoStyles();
    const goKillsList = trophies.map(t => Number(t.stats && t.stats.kills) || 0);
    const goTotalKills = goKillsList.reduce((a, b) => a + b, 0);
    const goWithKills = goKillsList.filter(k => k > 0);
    const goAvgKills = goWithKills.length ? Math.round(goWithKills.reduce((a, b) => a + b, 0) / goWithKills.length) : 0;
    const goBest = goWithKills.length ? Math.min(...goWithKills) : 0;
    const goTotDia = trophies.reduce((n, t) => n + (Number(t.stats && t.stats.diamonds) || 0) + (Number(t.stats && t.stats.trolls) || 0), 0);

    const headerHtml = `
        <div class="go-history-header centered-layout">
            <div class="go3-hero">
                ${goImg('great', 'go3-great')}
                <div class="go-header-details">
                    <h2>${animalName}</h2>
                    <div class="go-fur-tag" style="background: rgba(163, 51, 200, 0.15) !important; border: 1px solid #a333c8 !important; color: #fff !important;">${goEsc(baseFurName.toUpperCase())}</div>
                </div>
            </div>
            <div class="go3-sum">
                <div><em>Registros</em><b>${trophies.length}</b></div>
                <div><em>Abates somados</em><b>${goNum(goTotalKills)}</b></div>
                <div><em>Média por Great</em><b>${goAvgKills ? goNum(goAvgKills) : '—'}</b><small>abates</small></div>
                <div><em>Mais rápido</em><b>${goBest ? goNum(goBest) : '—'}</b><small>abates</small></div>
            </div>
        </div>
        
        <div class="go-controls-bar centered-controls">
            <button id="btn-add-entry" class="action-btn-primary" style="background: #a333c8 !important; border-color: #a333c8 !important; box-shadow: 0 0 15px rgba(163,51,200,0.4) !important;">
                <i class="fas fa-plus"></i> NOVO REGISTRO
            </button>
            <p class="info-text-centered"><i class="fas fa-info-circle"></i> Registros feitos pelo contador entram aqui sozinhos. Você também pode adicionar à mão.</p>
        </div>
    `;
    
    const gridContainer = document.createElement('div');
    gridContainer.className = 'go-history-grid';

    if (trophies.length === 0) {
        gridContainer.innerHTML = `
            <div class="empty-state-container">
                <div class="empty-icon-circle"><i class="fas fa-folder-open"></i></div>
                <h3 class="empty-state-title">Histórico Vazio</h3>
                <p class="empty-state-message">Adicione seu primeiro registro de grind para esta pelagem.</p>
            </div>`;
    } else {
        const sortedTrophies = [...trophies].sort((a, b) => new Date(b.date) - new Date(a.date));
        
        sortedTrophies.forEach((t) => {
            const globalIndex = allTrophies.indexOf(t);
            const stats = t.stats || { kills: 0, diamonds: 0, trolls: 0, rares: 0 };
            const kills = Number(stats.kills) || 0, nDia = Number(stats.diamonds) || 0, nRare = Number(stats.rares) || 0,
                  nSuper = Number(stats.super_raros) || 0, nTroll = Number(stats.trolls) || 0;
            const srcKind = (t.dateFromGame || t.fromGame) ? 'game' : (t.fromGrind ? 'grind' : 'manual');
            const srcLabel = t.leftInField ? 'Deixado no mapa' : t.dateFromGame ? 'Data do jogo' : { game: 'Do jogo', grind: 'Do contador', manual: 'Manual' }[srcKind];
            const reserveName = goReserveName(t.reserve);
            const dur = (t.startedAt && t.date) ? goFmtDuration(new Date(t.date) - new Date(t.startedAt)) : null;
            const metaBits = [
                t.gameScore ? `<span><i class="fas fa-ranking-star"></i> ${goNum(Math.round(t.gameScore * 100) / 100)} pts</span>` : '',
                t.gameWeight ? `<span><i class="fas fa-weight-hanging"></i> ${goNum(Math.round(t.gameWeight * 10) / 10)} kg</span>` : '',
                reserveName ? `<span><i class="fas fa-map-marker-alt"></i> ${goEsc(reserveName)}</span>` : '',
                dur ? `<span><i class="far fa-clock"></i> ${dur}</span>` : '',
            ].filter(Boolean).join('');

            const cardElement = document.createElement('div');
            cardElement.className = 'go3-card';

            cardElement.innerHTML = `
                <div class="go3-top">
                    <div class="go3-date"><i class="far fa-calendar-alt"></i> ${goFmtDate(t.date)} <span class="go3-src ${srcKind}">${srcLabel}</span></div>
                    <div class="go3-acts">
                        <button class="btn-edit-item go3-edit" title="Editar registro"><i class="fas fa-edit"></i></button>
                        <button class="btn-delete-item go3-del" title="Excluir"><i class="fas fa-trash-alt"></i></button>
                    </div>
                </div>

                <div class="go3-kills"><b>${goNum(kills)}</b><span>abates</span></div>

                ${t.variation
                    ? `<div class="go3-var">${goImg('great', 'go3-ic')} ${goEsc(t.variation.toUpperCase())}</div>`
                    : `<div class="go3-var none"><i class="fas fa-exclamation-triangle"></i> GALHADA NÃO INFORMADA</div>`}

                <div class="go3-pills">
                    <div class="go3-pill ${nDia > 0 ? 'on' : ''}" title="Diamantes">${goImg('dia')}<span>${nDia}</span></div>
                    <div class="go3-pill ${nRare > 0 ? 'on' : ''}" title="Raros">${goImg('rare')}<span>${nRare}</span></div>
                    <div class="go3-pill ${nSuper > 0 ? 'on' : ''}" title="Super raros">${goImg('super')}<span>${nSuper}</span></div>
                    <div class="go3-pill ${nTroll > 0 ? 'on' : ''}" title="Trolls">${goImg('troll')}<span>${nTroll}</span></div>
                </div>

                ${kills > 0 ? `
                <div class="go3-avgs">
                    <div>${goImg('dia')}<span><em>Média diamante</em><b>${goAvgDia(kills, nDia)}</b></span></div>
                    <div>${goImg('rare')}<span><em>Média raros</em><b>${goAvg(kills, nRare)}</b></span></div>
                </div>` : ''}

                ${metaBits ? `<div class="go3-meta">${metaBits}</div>` : ''}
                ${t.notes ? `<div class="go3-note">${goEsc(t.notes)}</div>` : ''}
            `;
            
            // Evento de Clique para Editar o Registro Existente
            cardElement.querySelector('.btn-edit-item').onclick = () => {
                openAddEntryModal(animalName, baseFurName, (updatedData) => {
                    // Mescla as atualizações de forma cirúrgica na referência original da memória
                    Object.assign(t, updatedData);

                    // Atualização Cruzada Inteligente: Sincroniza retroativamente os cards das abas
                    if (t.variation) {
                        const rawFursData = greatsFursData[slug] || [];
                        const normalize = (str) => str ? str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim() : "";
                        const matchCombo = rawFursData.find(c => {
                            if (typeof c !== 'object') return false;
                            const cPelagem = c.pelagem ? normalize(c.pelagem) : (c.combo ? normalize(c.combo.split('-')[0]) : "");
                            const cVariacao = c.variacao ? normalize(c.variacao) : (c.combo && c.combo.includes('-') ? normalize(c.combo.split('-')[1]) : "");
                            return cPelagem === normalize(baseFurName) && cVariacao === normalize(t.variation);
                        });
                        const targetComboId = matchCombo && matchCombo.combo ? matchCombo.combo : `${baseFurName} - ${t.variation}`;
                        if (!savedData.greatOnes[slug].includes(targetComboId)) {
                            savedData.greatOnes[slug].push(targetComboId);
                        }
                    }

                    saveData(savedData);
                    checkAndSetGreatOneCompletion(slug, savedData.greatOnes[slug]);
                    renderGreatOneHistoryView(container, animalName, slug, furName, originReserveKey);
                }, t); // <-- Injeta a referência do troféu para ativar o Modo de Edição
            };

            const deleteBtn = cardElement.querySelector('.btn-delete-item');
            if (deleteBtn) {
                deleteBtn.onclick = async () => {
                    if (await showCustomAlert('Excluir este registro?', 'Confirmar', true)) {
                        allTrophies.splice(globalIndex, 1);
                        saveData(savedData);
                        if (savedData.greatOnes?.[slug]) checkAndSetGreatOneCompletion(slug, savedData.greatOnes[slug]);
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
            openAddEntryModal(animalName, baseFurName, (newEntry) => {
                newEntry.id = Date.now();
                newEntry.furName = baseFurName;
                allTrophies.push(newEntry);
                
                if (!savedData.greatOnes) savedData.greatOnes = {};
                if (!savedData.greatOnes[slug]) savedData.greatOnes[slug] = [];
                
                if (!savedData.greatOnes[slug].includes(baseFurName)) {
                    savedData.greatOnes[slug].push(baseFurName);
                }
                
                if (newEntry.variation) {
                    const normalize = (str) => str ? str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim() : "";
                    const matchCombo = (greatsFursData[slug] || []).find(c => {
                        if (typeof c !== 'object') return false;
                        const cPelagem = c.pelagem ? normalize(c.pelagem) : (c.combo ? normalize(c.combo.split('-')[0]) : "");
                        const cVariacao = c.variacao ? normalize(c.variacao) : (c.combo && c.combo.includes('-') ? normalize(c.combo.split('-')[1]) : "");
                        return cPelagem === normalize(baseFurName) && cVariacao === normalize(newEntry.variation);
                    });
                    
                    const targetComboId = matchCombo && matchCombo.combo ? matchCombo.combo : `${baseFurName} - ${newEntry.variation}`;
                    
                    if (!savedData.greatOnes[slug].includes(targetComboId)) {
                        savedData.greatOnes[slug].push(targetComboId);
                    }
                }
                
                saveData(savedData);
                checkAndSetGreatOneCompletion(slug, savedData.greatOnes[slug]);
                renderGreatOneHistoryView(container, animalName, slug, furName, originReserveKey);
            });
        };
    }
}

/**
 * Modal para inserção ou Edição de dados (Input/Edit Mode)
 * Versão AAA HUD Premium - Polimórfica com suporte a Retrocompatibilidade
 */
function openAddEntryModal(animalName, furName, onSave, trophyToEdit = null) {
    injectGoStyles();
    const modal = document.getElementById('form-modal');
    modal.className = 'modal-overlay form-modal'; 
    const slug = slugify(animalName);
    const baseFurName = furName.split(' - ')[0].split(' (')[0].trim();
    const editing = !!trophyToEdit;
    const ts = (trophyToEdit && trophyToEdit.stats) || {};

    // Valores padrão ou herdados do objeto em edição
    const initialDate = goInputDate(trophyToEdit && trophyToEdit.date);
    const initial = {
        kills: Number(ts.kills) || 0, diamonds: Number(ts.diamonds) || 0, rares: Number(ts.rares) || 0,
        supers: Number(ts.super_raros) || 0, trolls: Number(ts.trolls) || 0,
    };
    const initialVariation = trophyToEdit ? trophyToEdit.variation : '';
    const initialReserve = trophyToEdit ? (trophyToEdit.reserve || '') : '';
    const initialScore = trophyToEdit && trophyToEdit.gameScore ? trophyToEdit.gameScore : '';
    const initialWeight = trophyToEdit && trophyToEdit.gameWeight ? trophyToEdit.gameWeight : '';
    const initialNotes = trophyToEdit && trophyToEdit.notes ? trophyToEdit.notes : '';

    const getSpeciesDataFlexibly = (dataSource, currentSlug) => {
        if (!dataSource) return [];
        if (dataSource[currentSlug]) return dataSource[currentSlug];
        const clean = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
        const target = clean(currentSlug);
        const matchKey = Object.keys(dataSource).find(k => clean(k) === target);
        return matchKey ? dataSource[matchKey] : [];
    };
    const rawFursData = getSpeciesDataFlexibly(greatsFursData, slug);
    const variations = [];
    
    const normalize = (str) => str ? str.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim() : "";
    const targetNormalized = normalize(baseFurName);

    rawFursData.forEach(item => {
        if (item && typeof item === 'object') {
            const itemPelagem = item.pelagem ? normalize(item.pelagem) : (item.combo ? normalize(item.combo.split('-')[0]) : "");
            if (itemPelagem === targetNormalized || itemPelagem.includes(targetNormalized)) {
                const variacao = item.variacao ? item.variacao.trim() : (item.combo && item.combo.includes('-') ? item.combo.split('-')[1].trim() : null);
                if (variacao && !variations.includes(variacao)) {
                    variations.push(variacao);
                }
            }
        }
    });

    const furSlug = slugify(baseFurName);
    const primaryPath = `animais/pelagens/great_${slug}_${furSlug}.webp`;
    const placeholderPath = `animais/${slug}.webp`;
    const imgTag = createSafeImgTag(primaryPath, '', placeholderPath, baseFurName);

    const accent = editing ? '#ffc107' : '#a333c8';
    const reserveOptions = Object.entries(reservesData || {})
        .map(([k, r]) => ({ k, n: (r && r.name) || k })).sort((a, b) => a.n.localeCompare(b.n, 'pt-BR'))
        .map(o => `<option value="${goEsc(o.k)}" ${o.k === initialReserve ? 'selected' : ''}>${goEsc(o.n)}</option>`).join('');

    const variationHtml = variations.length > 0 ? `
        <div class="gm3-f">
            <label>Modelo de galhada / presa</label>
            <select id="input-variation" class="gm3-in">
                <option value="">Só a pelagem (sem galhada)</option>
                ${variations.map(v => `<option value="${goEsc(v)}" ${normalize(v) === normalize(initialVariation) ? 'selected' : ''}>${goEsc(v.toUpperCase())}</option>`).join('')}
            </select>
        </div>` : '';

    const stat = (id, key, label, val, wide = false) => `
        <div class="gm3-st ${wide ? 'wide' : ''}">
            <div class="lab">${key === 'skull' ? '<i class="fas fa-skull" style="color:#ff4d4d;font-size:1.2rem"></i>' : goImg(key, '')} ${label}</div>
            <div class="gm3-step">
                <button type="button" data-t="${id}" data-d="-1" aria-label="menos">−</button>
                <input type="number" id="${id}" min="0" placeholder="0" value="${val || ''}">
                <button type="button" data-t="${id}" data-d="1" aria-label="mais">+</button>
            </div>
        </div>`;

    modal.innerHTML = `
        <div class="modal-content-box go-dossier-modal gm3 input-mode" style="max-width: 500px; width: 94%; max-height: 92vh; overflow-y: auto; background: rgba(14, 10, 20, 0.98); border: 2px solid ${accent}; box-shadow: 0 0 40px ${editing ? 'rgba(255,193,7,0.35)' : 'rgba(163,51,200,0.45)'}, inset 0 0 20px rgba(0,0,0,0.6); border-radius: 16px; padding: 26px 22px !important; backdrop-filter: blur(30px); position: relative; box-sizing: border-box; display: flex; flex-direction: column; gap: 14px;">

            <div class="go-modal-header centered" style="text-align: center; border-bottom: 1px solid rgba(163, 51, 200, 0.25); padding-bottom: 12px; width: 100%; box-sizing: border-box;">
                <span class="dossier-label" style="font-family:'Bebas Neue', sans-serif; font-size: 0.85rem; color: ${accent}; letter-spacing: 2px; font-weight: bold; display: block; margin-bottom: 3px;">${editing ? 'ATUALIZAR REGISTRO' : 'NOVO REGISTRO MANUAL'}</span>
                <h3 style="font-family:'Bebas Neue', sans-serif; font-size: 2.4rem; color: #fff; letter-spacing: 1px; margin: 0; text-transform: uppercase; line-height: 1.1;">${goEsc(animalName)}</h3>
                <div style="display: inline-flex; align-items: center; gap: 8px; background: rgba(163, 51, 200, 0.15); border: 1px solid #a333c8; color: #fff; padding: 4px 16px 4px 10px; border-radius: 20px; font-family:'Bebas Neue', sans-serif; font-size: 1.1rem; letter-spacing: 0.5px; margin-top: 8px;">${goImg('great', 'go3-ic').replace('class="go3-ic"', 'style="width:22px;height:22px;object-fit:contain"')} ${goEsc(baseFurName.toUpperCase())}</div>
            </div>

            <section class="gm3-sec">
                <h4>${goImg('great', '').replace('<img', '<img style="width:20px;height:20px"')} TROFÉU</h4>
                <div class="gm3-prev">
                    ${imgTag.replace('<img', '<img style="max-width: 90%; max-height: 92px; object-fit: contain !important; filter: drop-shadow(0 0 10px rgba(163,51,200,0.5));"' )}
                </div>
                ${variationHtml}
                <div class="gm3-row">
                    <div class="gm3-f"><label>Pontuação (opcional)</label><input type="number" step="0.01" min="0" id="input-score" class="gm3-in" placeholder="ex.: 212.4" value="${initialScore}"></div>
                    <div class="gm3-f"><label>Peso em kg (opcional)</label><input type="number" step="0.1" min="0" id="input-weight" class="gm3-in" placeholder="ex.: 540" value="${initialWeight}"></div>
                </div>
            </section>

            <section class="gm3-sec">
                <h4><i class="far fa-calendar-alt"></i> QUANDO E ONDE</h4>
                <div class="gm3-row">
                    <div class="gm3-f"><label>Data da captura</label><input type="date" id="input-date" value="${initialDate}" class="gm3-in"></div>
                    <div class="gm3-f"><label>Reserva (opcional)</label>
                        <select id="input-reserve" class="gm3-in"><option value="">Não informada</option>${reserveOptions}</select>
                    </div>
                </div>
            </section>

            <section class="gm3-sec">
                <h4><i class="fas fa-chart-bar"></i> MÉTRICAS DO GRIND</h4>
                <div class="gm3-stats">
                    ${stat('input-kills', 'skull', 'Abates', initial.kills, true)}
                    ${stat('input-diamonds', 'dia', 'Diamantes', initial.diamonds)}
                    ${stat('input-rares', 'rare', 'Raros', initial.rares)}
                    ${stat('input-supers', 'super', 'Super raros', initial.supers)}
                    ${stat('input-trolls', 'troll', 'Trolls', initial.trolls)}
                </div>
                <div class="gm3-calc">
                    <div>${goImg('dia', '')}<span>Média diamante<br><b id="calc-dia">—</b></span></div>
                    <div>${goImg('rare', '')}<span>Média raros<br><b id="calc-rare">—</b></span></div>
                </div>
            </section>

            <section class="gm3-sec">
                <h4><i class="far fa-sticky-note"></i> ANOTAÇÃO (OPCIONAL)</h4>
                <textarea id="input-notes" class="gm3-in" maxlength="400" placeholder="Ex.: encontrado no fim da tarde, perto do lago...">${goEsc(initialNotes)}</textarea>
            </section>

            <div class="go-btn-group" style="display: flex; gap: 14px; border-top: 1px solid rgba(163, 51, 200, 0.25); padding-top: 16px; width: 100%; box-sizing: border-box;">
                <button id="btn-cancel-add" class="go-btn go-btn-secondary" style="flex: 1; padding: 13px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); color: #bbb; border-radius: 8px; font-family:'Bebas Neue', sans-serif; font-size: 1.25rem; letter-spacing: 1.2px; cursor: pointer; box-sizing: border-box;">CANCELAR</button>
                <button id="btn-confirm-add" class="go-btn go-btn-primary" style="flex: 1; padding: 13px; background: ${accent}; border: 1px solid ${accent}; color: ${editing ? '#111' : '#fff'}; border-radius: 8px; font-family:'Bebas Neue', sans-serif; font-size: 1.25rem; letter-spacing: 1.2px; cursor: pointer; box-shadow: 0 4px 15px rgba(163,51,200,0.4); font-weight: bold; box-sizing: border-box;">${editing ? 'SALVAR ALTERAÇÕES' : 'SALVAR REGISTRO'}</button>
            </div>
        </div>`;

    const styleId = 'go-modal-scrollbar-style';
    if (!document.getElementById(styleId)) {
        const styleTag = document.createElement('style');
        styleTag.id = styleId;
        styleTag.innerHTML = `
            .go-dossier-modal::-webkit-scrollbar { width: 6px; }
            .go-dossier-modal::-webkit-scrollbar-track { background: transparent; }
            .go-dossier-modal::-webkit-scrollbar-thumb { background: rgba(163, 51, 200, 0.4); border-radius: 4px; }
            .go-dossier-modal::-webkit-scrollbar-thumb:hover { background: rgba(163, 51, 200, 0.7); }
        `;
        document.head.appendChild(styleTag);
    }

    const num = (id) => Math.max(0, parseInt(modal.querySelector('#' + id).value, 10) || 0);
    const recalc = () => {
        const k = num('input-kills');
        modal.querySelector('#calc-dia').textContent = goAvgDia(k, num('input-diamonds'));
        modal.querySelector('#calc-rare').textContent = goAvg(k, num('input-rares'));
    };
    modal.querySelectorAll('.gm3-step button').forEach(b => {
        b.onclick = () => {
            const inp = modal.querySelector('#' + b.dataset.t);
            inp.value = Math.max(0, (parseInt(inp.value, 10) || 0) + Number(b.dataset.d));
            recalc();
        };
    });
    modal.querySelectorAll('.gm3-step input').forEach(i => i.addEventListener('input', recalc));
    recalc();

    modal.style.display = 'flex';
    setTimeout(() => modal.querySelector('#input-kills').focus(), 100);

    modal.querySelector('#btn-cancel-add').onclick = () => closeModal('form-modal');
    
    modal.querySelector('#btn-confirm-add').onclick = () => {
        const selectedDate = modal.querySelector('#input-date').value;
        const selectedVariation = modal.querySelector('#input-variation')?.value || null;
        
        if (!selectedDate) {
            alert("Por favor, selecione uma data.");
            return;
        }

        const payloadData = {
            // data não mexida na edição: mantém o horário original (ex.: data lida do jogo)
            date: (editing && selectedDate === initialDate) ? trophyToEdit.date : new Date(selectedDate).toISOString(),
            variation: selectedVariation,
            stats: {
                kills: num('input-kills'),
                diamonds: num('input-diamonds'),
                trolls: num('input-trolls'),
                rares: num('input-rares'),
                super_raros: num('input-supers')
            },
            reserve: modal.querySelector('#input-reserve').value || null,
            notes: modal.querySelector('#input-notes').value.trim() || null,
        };
        const sc = parseFloat(modal.querySelector('#input-score').value), wt = parseFloat(modal.querySelector('#input-weight').value);
        if (sc > 0) payloadData.gameScore = sc; else if (editing) payloadData.gameScore = null;
        if (wt > 0) payloadData.gameWeight = wt; else if (editing) payloadData.gameWeight = null;
        if (!editing) payloadData.source = 'manual';
        if (editing && selectedDate !== initialDate) payloadData.dateFromGame = false;   // você mudou a data à mão
        
        closeModal('form-modal');
        if (onSave) onSave(payloadData);
    };
}


// =================================================================
// ============ RENDERIZADOR COMPLETO DA ABA GREAT ONES ============
// =================================================================

function renderGreatsDetailView(container, animalName, slug, originReserveKey = null, filter = 'all') {
    // Dispara preventivamente o ecossistema de migração e auditoria para curar o backup legado
    migrateGreatOnesSaveData(slug);

   container.innerHTML = '';
    const getSpeciesDataFlexibly = (dataSource, currentSlug) => {
        if (!dataSource) return null;
        if (dataSource[currentSlug]) return dataSource[currentSlug];
        const clean = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
        const target = clean(currentSlug);
        const matchKey = Object.keys(dataSource).find(k => clean(k) === target);
        return matchKey ? dataSource[matchKey] : null;
    };
    const rawFursData = getSpeciesDataFlexibly(greatsFursData, slug);
    if (!rawFursData) return;
    // Great One pego pelo contador e ainda sem pelagem: avisa e deixa escolher aqui mesmo
    {
        const pl = (window.hcPending ? window.hcPending.list() : []).filter(p => p.kind === 'great' && String(p.slug || '').toLowerCase().replace(/[^a-z0-9]/g, '') === String(slug || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
        if (pl.length) {
            const bn = document.createElement('div');
            bn.style.cssText = 'margin:0 0 14px;padding:12px 14px;border-radius:12px;background:rgba(255,179,0,.10);border:1px solid rgba(255,179,0,.45);display:flex;align-items:center;gap:12px;flex-wrap:wrap;';
            bn.innerHTML = `<i class="fas fa-bell" style="color:#ffb300"></i><div style="flex:1;min-width:200px;color:#ffd47a;font-size:.85rem;line-height:1.3;"><b style="color:#fff">${pl.length}</b> Great One${pl.length > 1 ? 's' : ''} pego${pl.length > 1 ? 's' : ''} no contador, ainda sem pelagem. Escolha a pelagem para entrar no histórico.</div><button style="background:#ffb300;color:#241800;border:0;border-radius:8px;padding:9px 14px;font-weight:800;cursor:pointer;">ESCOLHER AGORA</button>`;
            const again = () => renderGreatsDetailView(container, animalName, slug, originReserveKey, filter);
            const step = (list) => { if (!list.length) return again(); window.hcPending.resolve(list[0].id, () => setTimeout(() => step(list.slice(1)), 250)); };
            bn.querySelector('button').onclick = () => step(pl);
            container.appendChild(bn);
        }
    }

    const globalFilters = document.querySelector('.main-content > .filter-toggle-container');
    if (globalFilters) globalFilters.style.display = 'none';

    // Avalia eletronicamente se a espécie atual possui combos mapeados na camada de dados
    const hasValidCombos = Array.isArray(rawFursData) && rawFursData.some(item => item && typeof item === 'object' && item.combo);
    
    // Se o animal não possuir combos, força a interface a permanecer sempre no modo de pelagens puras
    let isComboMode = hasValidCombos && localStorage.getItem('greatOnes_viewMode') === 'combo';

    const hudControlsHeader = document.createElement('div');
    hudControlsHeader.className = 'filters-container-v2';
    hudControlsHeader.style.cssText = `
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 20px;
        width: 100%;
        padding: 15px 25px;
        margin-bottom: 35px;
        background: rgba(15, 15, 15, 0.85);
        border: 1px solid rgba(255, 193, 7, 0.25);
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
    `;

    hudControlsHeader.innerHTML = `
        <div class="mode-switch-row" style="display: flex; gap: 12px; justify-content: flex-start; align-items: center; flex-wrap: nowrap;">
            <button class="filter-toggle-btn ${!isComboMode ? 'active' : ''}" id="btn-mode-pelagem" style="font-family:'Bebas Neue', sans-serif; font-size:1.1rem; letter-spacing:1px; padding:10px 22px; border-radius:6px; text-transform:uppercase; white-space: nowrap; cursor:pointer; transition:all 0.25s; background:${!isComboMode ? '#a333c8' : 'rgba(30,30,30,0.75)'} !important; color:${!isComboMode ? '#ffffff' : '#888888'} !important; border:1px solid ${!isComboMode ? '#a333c8' : 'rgba(255,255,255,0.1)'} !important; font-weight:${!isComboMode ? 'bold' : 'normal'} !important; box-shadow:${!isComboMode ? '0 0 15px rgba(163,51,200,0.5)' : 'none'} !important;">Foco em Pelagens</button>
            <button class="filter-toggle-btn ${isComboMode ? 'active' : ''}" id="btn-mode-combo" style="font-family:'Bebas Neue', sans-serif; font-size:1.1rem; letter-spacing:1px; padding:10px 22px; border-radius:6px; text-transform:uppercase; white-space: nowrap; cursor:pointer; display:${hasValidCombos ? 'flex' : 'none'}; align-items:center; gap:8px; transition:all 0.25s; background:${isComboMode ? '#a333c8' : 'rgba(30,30,30,0.75)'} !important; color:${isComboMode ? '#ffffff' : '#888888'} !important; border:1px solid ${isComboMode ? '#a333c8' : 'rgba(255,255,255,0.1)'} !important; font-weight:${isComboMode ? 'bold' : 'normal'} !important; box-shadow:${isComboMode ? '0 0 15px rgba(163,51,200,0.5)' : 'none'} !important;"><i class="fas fa-crown"></i> Coleção de Combos</button>
        </div>
        <div class="filter-toggle-container" style="display: flex; gap: 10px; justify-content: flex-end; align-items: center; margin: 0; flex-wrap: nowrap;">
            <span style="font-size: 0.8rem; color: #666; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; margin-right: 5px; white-space: nowrap;">Filtrar Dossiê:</span>
            <button class="filter-toggle-btn ${filter === 'all' ? 'active' : ''}" id="btn-filter-all" style="font-family:'Bebas Neue', sans-serif; font-size: 1rem; padding: 8px 18px; text-transform: uppercase; letter-spacing: 1px; white-space: nowrap;">Mostrar Todos</button>
            <button class="filter-toggle-btn ${filter === 'missing' ? 'active' : ''}" id="btn-filter-missing" style="font-family:'Bebas Neue', sans-serif; font-size: 1rem; padding: 8px 18px; text-transform: uppercase; letter-spacing: 1px; white-space: nowrap;">Faltantes</button>
        </div>
    `;
    container.appendChild(hudControlsHeader);

    hudControlsHeader.querySelector('#btn-mode-pelagem').onclick = () => {
        localStorage.setItem('greatOnes_viewMode', 'pelagem');
        renderGreatsDetailView(container, animalName, slug, originReserveKey, filter);
    };
    
    if (hasValidCombos) {
        hudControlsHeader.querySelector('#btn-mode-combo').onclick = () => {
            localStorage.setItem('greatOnes_viewMode', 'combo');
            renderGreatsDetailView(container, animalName, slug, originReserveKey, filter);
        };
    }
    hudControlsHeader.querySelector('#btn-filter-all').onclick = () => {
        renderGreatsDetailView(container, animalName, slug, originReserveKey, 'all');
    };
    hudControlsHeader.querySelector('#btn-filter-missing').onclick = () => {
        renderGreatsDetailView(container, animalName, slug, originReserveKey, 'missing');
    };

    const completedList = [];
    const missingList = [];
    const userGreats = savedData?.greatOnes?.[slug] || [];

   if (isComboMode) {
        rawFursData.forEach(item => {
            if (typeof item === 'object' && item.combo) {
                // Restringe a validação estritamente ao combo: impede que a posse da pelagem marque galhadas não confirmadas
                const isCompleted = userGreats.includes(item.combo);
                const payload = { furName: item.pelagem, combos: [item], isCompleted };
                if (isCompleted) completedList.push(payload);
                else missingList.push(payload);
            } else if (typeof item === 'string') {
                const isCompleted = userGreats.includes(item);
                const payload = { furName: item, combos: null, isCompleted };
                if (isCompleted) completedList.push(payload);
                else missingList.push(payload);
            }
        });
    } else {
        const uniqueFurs = [];
        rawFursData.forEach(item => {
            if (typeof item === 'string') {
                if (!uniqueFurs.includes(item)) uniqueFurs.push(item);
            } else if (item && item.pelagem) {
                if (!uniqueFurs.includes(item.pelagem)) uniqueFurs.push(item.pelagem);
            }
        });

        uniqueFurs.forEach(furName => {
            const associatedCombos = Array.isArray(rawFursData) 
                ? rawFursData.filter(c => typeof c === 'object' && c.pelagem === furName)
                : [];

            let isCompleted = false;
            if (associatedCombos.length > 0) {
                const completedCount = associatedCombos.filter(c => userGreats.includes(c.combo)).length;
                // FALLBACK: Garante que pelagens legadas puras marquem o card principal de foco em pelagem como conquistado
                isCompleted = completedCount > 0 || userGreats.includes(furName);
            } else {
                isCompleted = userGreats.includes(furName);
            }

            const payload = { furName, combos: associatedCombos, isCompleted };
            if (isCompleted) completedList.push(payload);
            else missingList.push(payload);
        });
    }

    const renderSectionGrid = (list, titleLabel, sectionClass) => {
        if (list.length === 0) return;

        const isCompletedSection = sectionClass.includes('completed');
        const themeColor = isCompletedSection ? '#4CAF50' : '#ffc107';
        const themeIcon = isCompletedSection ? 'fa-check-circle' : 'fa-crosshairs';

        const sectionHeader = document.createElement('div');
        sectionHeader.className = `gender-section-header greats-theme ${sectionClass}`;
        sectionHeader.style.cssText = `
            display: flex;
            flex-direction: column;
            gap: 8px;
            margin: 25px 0 15px 0;
            width: 100%;
            border-bottom: 1px solid rgba(255,255,255,0.05);
            padding-bottom: 10px;
        `;

        sectionHeader.innerHTML = `
            <div class="header-info" style="display: flex; align-items: center; justify-content: space-between; width: 100%;">
                <h3 style="font-family: 'Bebas Neue', sans-serif; font-size: 1.8rem; color: #fff; letter-spacing: 1.5px; display: flex; align-items: center; gap: 10px; margin: 0;">
                    <i class="fas ${themeIcon}" style="color: ${themeColor}; font-size: 1.3rem;"></i> 
                    ${titleLabel.toUpperCase()}
                </h3>
                <span class="count-badge" style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); padding: 4px 14px; border-radius: 20px; font-family: 'Bebas Neue', sans-serif; font-size: 1.1rem; color: ${themeColor}; letter-spacing: 1px;">
                    ${list.length} ${isComboMode ? 'Combos Ativos' : 'Pelagens'}
                </span>
            </div>
            <div class="mini-progress-track" style="width: 100%; height: 2px; background: rgba(255,255,255,0.03); border-radius: 1px; overflow: hidden;">
                <div class="mini-progress-fill" style="width: 100%; height: 100%; background: linear-gradient(90deg, ${themeColor}, transparent);"></div>
            </div>
        `;
        container.appendChild(sectionHeader);

        if (isComboMode) {
                // Mapeamento Arquitetural: Organiza os elementos dinamicamente por Pelagem Base
                const groups = {};
                list.forEach(item => {
                    if (!groups[item.furName]) groups[item.furName] = [];
                    groups[item.furName].push(item);
                });

                // Renderiza cada grupo de pelagem de forma isolada e organizada na tela
                Object.entries(groups).forEach(([furGroup, groupItems]) => {
                    const subHeader = document.createElement('div');
                    subHeader.className = 'fur-group-subheader';
                    subHeader.style.cssText = `
                        font-family: 'Bebas Neue', sans-serif;
                        font-size: 1.15rem;
                        color: #777;
                        letter-spacing: 1.5px;
                        margin: 25px 0 12px 6px;
                        display: flex;
                        align-items: center;
                        gap: 10px;
                        text-transform: uppercase;
                        width: 100%;
                    `;
                    subHeader.innerHTML = `
                        <i class="fas fa-fingerprint" style="color: #a333c8; font-size: 0.95rem;"></i> 
                        GRUPO DE PELAGEM: <span style="color: #fff; font-weight: bold; background: rgba(163, 51, 200, 0.1); padding: 2px 10px; border-radius: 4px; border: 1px solid rgba(163, 51, 200, 0.2); margin-left: 4px;">${furGroup}</span>
                    `;
                    container.appendChild(subHeader);

                    const furGrid = document.createElement('div');
                    furGrid.className = 'fur-grid greats-grid';
                    container.appendChild(furGrid);

                    groupItems.forEach(item => {
                        const cardElement = createGreatComboCard({
                            animalSlug: slug,
                            furName: item.furName,
                            combos: item.combos,
                            isComboMode: isComboMode,
                            savedData: savedData,
                            onToggle: (animal, targetId, status) => {
                                if (!savedData.greatOnes) savedData.greatOnes = {};
                                if (!savedData.greatOnes[animal]) savedData.greatOnes[animal] = [];

                                if (status) {
                                    if (!savedData.greatOnes[animal].includes(targetId)) {
                                        savedData.greatOnes[animal].push(targetId);
                                    }
                                } else {
                                    savedData.greatOnes[animal] = savedData.greatOnes[animal].filter(id => id !== targetId);
                                }
                                
                                saveData(savedData);
                                checkAndSetGreatOneCompletion(slug, savedData.greatOnes[animal]);
                                renderGreatsDetailView(container, animalName, slug, originReserveKey, filter);
                            },
                            onFullscreen: (imgUrl) => {
                                openImageViewer(imgUrl, `${animalName}: ${item.furName}`);
                            }
                        });

                        if (cardElement && cardElement instanceof HTMLElement) {
                            const btnFull = cardElement.querySelector('.fullscreen-btn');
                            if (btnFull) {
                                btnFull.style.cssText = "position: absolute !important; top: 12px !important; right: 12px !important; background: rgba(14, 10, 20, 0.9) !important; border: 1px solid #a333c8 !important; color: #ffffff !important; border-radius: 6px !important; padding: 6px 10px !important; cursor: pointer !important; z-index: 999 !important; font-size: 1rem !important; line-height: 1 !important; box-shadow: 0 0 12px rgba(163, 51, 200, 0.6) !important; opacity: 0 !important; visibility: hidden !important; transition: opacity 0.2s ease-in-out, visibility 0.2s ease-in-out !important;";
                                btnFull.onclick = (e) => {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    const cardImg = cardElement.querySelector('img');
                                    if (cardImg) {
                                        openImageViewer(cardImg.src, `${animalName}: ${item.furName}`);
                                    }
                                };
                                cardElement.addEventListener('mouseenter', () => {
                                    btnFull.style.setProperty('opacity', '1', 'important');
                                    btnFull.style.setProperty('visibility', 'visible', 'important');
                                });
                                cardElement.addEventListener('mouseleave', () => {
                                    btnFull.style.setProperty('opacity', '0', 'important');
                                    btnFull.style.setProperty('visibility', 'hidden', 'important');
                                });
                                cardElement.addEventListener('touchstart', () => {
                                    btnFull.style.setProperty('opacity', '1', 'important');
                                    btnFull.style.setProperty('visibility', 'visible', 'important');
                                }, { passive: true });
                            }
                            furGrid.appendChild(cardElement);
                        }
                    });
                });
            } else {
                // Mantém o layout plano limpo original intacto para o modo de foco em pelagens simples
                const furGrid = document.createElement('div');
                furGrid.className = 'fur-grid greats-grid';
                container.appendChild(furGrid);

                list.forEach(item => {
                    const cardElement = createGreatComboCard({
                        animalSlug: slug,
                        furName: item.furName,
                        combos: item.combos,
                        isComboMode: isComboMode,
                        savedData: savedData,
                        onToggle: (animal, targetId, status) => {
                            if (!savedData.greatOnes) savedData.greatOnes = {};
                            if (!savedData.greatOnes[animal]) savedData.greatOnes[animal] = [];

                            if (status) {
                                if (!savedData.greatOnes[animal].includes(targetId)) {
                                    savedData.greatOnes[animal].push(targetId);
                                }
                            } else {
                                savedData.greatOnes[animal] = savedData.greatOnes[animal].filter(id => id !== targetId);
                            }
                            
                            saveData(savedData);
                            checkAndSetGreatOneCompletion(slug, savedData.greatOnes[animal]);
                            renderGreatsDetailView(container, animalName, slug, originReserveKey, filter);
                        },
                        onFullscreen: (imgUrl) => {
                            openImageViewer(imgUrl, `${animalName}: ${item.furName}`);
                        }
                    });

                    if (cardElement && cardElement instanceof HTMLElement) {
                        const btnFull = cardElement.querySelector('.fullscreen-btn');
                        if (btnFull) {
                            btnFull.style.cssText = "position: absolute !important; top: 12px !important; right: 12px !important; background: rgba(14, 10, 20, 0.9) !important; border: 1px solid #a333c8 !important; color: #ffffff !important; border-radius: 6px !important; padding: 6px 10px !important; cursor: pointer !important; z-index: 999 !important; font-size: 1rem !important; line-height: 1 !important; box-shadow: 0 0 12px rgba(163, 51, 200, 0.6) !important; opacity: 0 !important; visibility: hidden !important; transition: opacity 0.2s ease-in-out, visibility 0.2s ease-in-out !important;";
                            btnFull.onclick = (e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                const cardImg = cardElement.querySelector('img');
                                if (cardImg) {
                                    openImageViewer(cardImg.src, `${animalName}: ${item.furName}`);
                                }
                            };
                            cardElement.addEventListener('mouseenter', () => {
                                btnFull.style.setProperty('opacity', '1', 'important');
                                btnFull.style.setProperty('visibility', 'visible', 'important');
                            });
                            cardElement.addEventListener('mouseleave', () => {
                                btnFull.style.setProperty('opacity', '0', 'important');
                                btnFull.style.setProperty('visibility', 'hidden', 'important');
                            });
                            cardElement.addEventListener('touchstart', () => {
                                btnFull.style.setProperty('opacity', '1', 'important');
                                btnFull.style.setProperty('visibility', 'visible', 'important');
                            }, { passive: true });
                        }
                        furGrid.appendChild(cardElement);
                    }
                });
            }
    }; // <- ESSA CHAVE E PONTO E VÍRGULA FECHAM CORRETAMENTE O renderSectionGrid!

    if (filter === 'all') renderSectionGrid(completedList, "Lendas Conquistadas", "completed-section");
    renderSectionGrid(missingList, "Em Busca da Lenda", "missing-section");
} // Fechamento correto do renderGreatsDetailView
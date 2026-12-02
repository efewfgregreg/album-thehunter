import { items, reservesData } from '../../data/gameData.js';
import { slugify } from '../utils.js';
import { TABS } from '../constants.js';
import { calcularProgressoDetalhado } from '../progressLogic.js';

/**
 * Dashboard V69 - "Sem menu lateral"
 * - Nome do app centralizado no topo; seções "Principal", "Coleções" e "Ferramentas" em cards; Grind Ativo em destaque.
 * - Removidos: menu lateral, card "Status de coleção" e atalhos de Overlays.
 */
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
        .dash-right { display: flex; flex-direction: column; gap: 20px; position: sticky; top: 24px; align-self: start; }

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
            background: #111; border: var(--border); border-radius: 15px; width: 100%; height: 260px;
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
        .as-animal-name { font-family: 'Bebas Neue', cursive; font-size: 2rem; color: #fff; position: relative; z-index: 2; text-transform: uppercase; letter-spacing: 1.5px; margin-top: 5px; }
        .as-divider { width: 25%; height: 1px; background: linear-gradient(90deg, transparent, var(--magenta), transparent); margin: 10px 0; position: relative; z-index: 2; }
        .as-kills-value { font-family: 'Bebas Neue', cursive; font-size: 5.5rem; color: #fff; line-height: 0.8; position: relative; z-index: 2; text-shadow: 0 0 25px rgba(213, 0, 249, 0.3); }
        .as-label { font-size: 0.65rem; color: #888; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px; position: relative; z-index: 2; margin-top: 5px; }
        .as-cta { margin-top: 14px; font-size: .68rem; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; color: #fff; background: rgba(0,188,212,.2); border: 1px solid rgba(0,188,212,.5); padding: 8px 16px; border-radius: 8px; }
        .no-grind { border-bottom-color: var(--cyan); background: radial-gradient(circle at 50% 0%, rgba(0,188,212,.14), transparent 60%), #0f1012; }
        .no-grind .as-cta { background: rgba(0,188,212,.2); border-color: rgba(0,188,212,.5); }
        .no-grind:hover .as-cta { background: var(--cyan); color: #001014; }


        /* ---------- CELULAR / TELAS ESTREITAS ---------- */
        @media (max-width: 1100px) {
            .dash-inner { grid-template-columns: minmax(0, 1fr); padding: 24px 18px 40px; }
            .dash-right { order: -1; position: static; }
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
                        <div class="card-grid">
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
                            ${card('nav-feedback', '#ff8a65', '<i class="fas fa-comment-dots"></i>', 'Feedback', 'Erros &amp; sugestões', 'wide')}
                        </div>
                    </section>
                </div>

                <aside class="dash-right">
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

    // Emblema do animal: tenta .webp e .png (a pasta animais/ pode ter qualquer um)
    const emblem = dashElement.querySelector('.as-full-bg');
    if (emblem && activeGrind) {
        const us = String(activeGrind.slug || '').normalize('NFC').replace(/-/g, '_');
        const tries = [`animais/${us}.webp`, `animais/${us}.png`, `animais/${String(activeGrind.slug)}.webp`, `animais/${String(activeGrind.slug)}.png`];
        const next = (i) => {
            if (i >= tries.length) return;
            const im = new Image();
            im.onload = () => { emblem.style.backgroundImage = `url('${tries[i]}')`; };
            im.onerror = () => next(i + 1);
            im.src = tries[i];
        };
        next(0);
    }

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
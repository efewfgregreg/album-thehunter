import { items, reservesData, rareFursData } from '../../data/gameData.js';
import { slugify } from '../utils.js';
import { TABS } from '../constants.js';
import { calcularProgressoDetalhado } from '../progressLogic.js';

/**
 * Dashboard V68 - "Painel organizado"
 * - Cabeçalho com resumo da coleção, seções "Coleções" e "Ferramentas" e Grind Ativo em destaque.
 * - Mesmos ids e navegação de antes (nada muda no funcionamento).
 */
export function renderDashboardView(container, savedData, navigateCallback) {
    container.innerHTML = '';

    // 1. LÓGICA DE DADOS
    const activeGrind = getMostRecentGrind(savedData);
    const collectionGoal = findSmartCollectionGoal(savedData);
    const stats = getCollectionStats(savedData);

    const bgKey = activeGrind?.reserveKey?.toLowerCase().replace(/\s+/g, '_') || 'main';
    const bgImage = `backgrounds/${bgKey}.jpg`;

    // 2. CSS SCOPED
    const style = document.createElement('style');
    style.textContent = `
        .app-layout {
            display: flex; height: 100vh; background: #000; color: #e0e0e0;
            font-family: 'Montserrat', sans-serif; overflow: hidden;
            --sidebar-w: 250px; --cyan: #00bcd4; --magenta: #d500f9; --yellow: #ffd700; --orange: #ff9800; --green: #4caf50;
            --card-bg: rgba(20, 22, 25, 0.88); --border: 1px solid rgba(255, 255, 255, 0.08);
            --glass: blur(14px);
        }

        /* ---------- MENU LATERAL ---------- */
        .sidebar { width: var(--sidebar-w); flex-shrink: 0; background: linear-gradient(180deg, #0d0f11, #080909); border-right: var(--border); display: flex; flex-direction: column; padding: 34px 22px 24px; z-index: 20; }
        .brand h1 { font-family: 'Bebas Neue', cursive; font-size: 2.7rem; margin: 0; line-height: 0.88; color: #fff; letter-spacing: 1px; }
        .brand h1 span { color: var(--cyan); }
        .brand-line { width: 44px; height: 3px; background: var(--cyan); border-radius: 2px; margin: 14px 0 0; box-shadow: 0 0 12px rgba(0,188,212,.6); }
        .nav-list { display: flex; flex-direction: column; gap: 6px; margin-top: 34px; }
        .nav-item { display: flex; align-items: center; gap: 14px; padding: 11px 14px; border-radius: 10px; color: #8a9096; cursor: pointer; transition: .25s ease; font-size: 0.8rem; font-weight: 700; text-transform: uppercase; letter-spacing: .6px; border: 1px solid transparent; }
        .nav-item i { width: 18px; text-align: center; font-size: .95rem; }
        .nav-item:hover { background: rgba(255,255,255,0.04); color: #fff; }
        .nav-item.active { background: rgba(0, 188, 212, 0.1); color: #fff; border-color: rgba(0,188,212,.35); box-shadow: inset 3px 0 0 var(--cyan); }
        .nav-item.active i { color: var(--cyan); }
        .side-foot { margin-top: auto; font-size: .62rem; color: #50565c; letter-spacing: 1px; text-transform: uppercase; font-weight: 700; }

        /* ---------- ÁREA PRINCIPAL ---------- */
        .content-area { flex: 1; overflow-y: auto; position: relative; background-size: cover; background-position: center; }
        .content-overlay { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,.82), rgba(0,0,0,.94)); pointer-events: none; }
        .dash-inner { position: relative; z-index: 1; max-width: 1240px; margin: 0 auto; padding: 34px 44px 48px; display: grid; grid-template-columns: minmax(0, 1fr) 340px; column-gap: 32px; row-gap: 26px; }

        .dash-left { min-width: 0; display: flex; flex-direction: column; gap: 26px; }
        .dash-right { display: flex; flex-direction: column; gap: 20px; }

        .sec-title { display: flex; align-items: center; gap: 12px; font-size: .7rem; font-weight: 800; letter-spacing: 3px; color: #8a9096; text-transform: uppercase; margin: 0 0 12px; }
        .sec-title::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(255,255,255,.14), transparent); }

        .card-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }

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

        .goal-box { background: var(--card-bg); border: var(--border); border-radius: 16px; padding: 22px; border-top: 3px solid var(--accent); backdrop-filter: var(--glass); }
        .gb-label { font-size: .64rem; font-weight: 800; color: var(--accent); text-transform: uppercase; letter-spacing: 2px; margin-bottom: 8px; display: block; }
        .gb-target-name { font-family: 'Bebas Neue', cursive; font-size: 1.55rem; color: #fff; line-height: 1.05; margin-bottom: 10px; display: block; }
        .gb-pct { font-family: 'Bebas Neue', cursive; font-size: 3.8rem; color: #fff; line-height: 1; margin-bottom: 8px; display: block; }
        .gb-bar { width: 100%; height: 7px; background: rgba(255,255,255,0.09); border-radius: 4px; overflow: hidden; margin-bottom: 12px; }
        .gb-fill { height: 100%; background: var(--accent); box-shadow: 0 0 14px var(--accent); transition: width 1s ease; border-radius: 4px; }
        .gb-desc { font-size: .82rem; color: #a9afb5; line-height: 1.4; margin: 0; }

        /* ---------- CELULAR / TELAS ESTREITAS ---------- */
        @media (max-width: 1100px) {
            .dash-inner { grid-template-columns: minmax(0, 1fr); padding: 24px 18px 40px; }
            .dash-right { order: -1; }
        }
        @media (max-width: 720px) {
            .app-layout { height: auto; min-height: 100vh; flex-direction: column; overflow: visible; }
            .sidebar { width: 100%; flex-direction: row; align-items: center; padding: 12px 14px; overflow-x: auto; gap: 10px; border-right: 0; border-bottom: var(--border); }
            .brand h1 { font-size: 1.5rem; } .brand h1 br, .brand-line, .side-foot { display: none; }
            .nav-list { flex-direction: row; margin: 0 0 0 8px; gap: 4px; }
            .nav-item { padding: 9px 11px; white-space: nowrap; font-size: .7rem; }
            .nav-item i { margin-right: -6px; }
            .content-area { overflow: visible; }
            .card-grid { grid-template-columns: minmax(0, 1fr); }
        }
    `;
    container.appendChild(style);

    const card = (id, color, icon, name, sub) => `
        <div class="trophy-card-big" id="${id}" style="--c: ${color}">
            <div class="tc-icon-box">${icon}</div>
            <div class="tc-info"><span class="tc-name">${name}</span><span class="tc-sub">${sub}</span></div>
            <i class="fas fa-chevron-right tc-arrow"></i>
        </div>`;
    const img = (f, fb) => `<img src="icones/${f}" alt=""${fb ? ` onerror="this.onerror=null;this.src='icones/${fb}'"` : ''}>`;

    // Overlays salvos: só existe no app de PC (Hunter Companion)
    const isDesktopApp = !!(typeof window !== 'undefined' && window.hunterDesktop && window.hunterDesktop.isDesktop);

    const dashElement = document.createElement('div');
    dashElement.className = 'app-layout';
    dashElement.innerHTML = `
        <aside class="sidebar">
            <div class="brand"><h1>HUNTER<br><span>COMPANION</span></h1><div class="brand-line"></div></div>
            <nav class="nav-list">
                <div class="nav-item active"><i class="fas fa-home"></i> Início</div>
                <div class="nav-item" id="nav-reserves"><i class="fas fa-map"></i> Reservas</div>
                <div class="nav-item" id="nav-grind"><i class="fas fa-list"></i> Grinds</div>
                <div class="nav-item" id="nav-progresso"><i class="fas fa-chart-line"></i> Progresso</div>
                ${isDesktopApp ? '<div class="nav-item" id="nav-overlays"><i class="fas fa-layer-group"></i> Overlays</div>' : ''}
                <div class="nav-item" id="nav-settings"><i class="fas fa-cog"></i> Ajustes</div>
            </nav>
            <div class="side-foot">theHunter · Call of the Wild</div>
        </aside>
        <main class="content-area" style="background-image: url('${bgImage}');">
            <div class="content-overlay"></div>
            <div class="dash-inner">

                <div class="dash-left">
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
                            ${isDesktopApp ? card('nav-overlays-card', '#26c6da', '<i class="fas fa-layer-group"></i>', 'Meus Overlays', 'Salvar &amp; jogar direto') : ''}
                            ${card('nav-roulette', '#ba68c8', '<i class="fas fa-dice"></i>', 'Roleta Tática', 'Sorteio de caça')}
                            ${card('nav-routine', 'var(--green)', '<i class="fas fa-clock"></i>', 'Rotina Tática', 'População &amp; horários')}
                            ${card('nav-feeders', 'var(--primary-color, #00bcd4)', '<i class="fas fa-utensils"></i>', 'Tratadores', 'Guia de iscas')}
                            ${card('nav-mounts', '#9aa3ab', '<i class="fas fa-shapes"></i>', 'Montagens', 'Taxidermia')}
                            ${card('nav-feedback', '#ff8a65', '<i class="fas fa-comment-dots"></i>', 'Feedback', 'Erros &amp; sugestões')}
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
                    </div>` : `
                    <div class="active-session-card no-grind" id="nav-grind-empty">
                        <span class="as-status-tag" style="color:#7fe9f7;border-color:rgba(0,188,212,.5);background:rgba(0,188,212,.12);">Sem grind ativo</span>
                        <span class="as-animal-name" style="margin-top:14px;">Comece um grind</span>
                        <span class="as-label" style="margin-top:8px;">Conte seus abates e raros</span>
                        <span class="as-cta">Novo grind <i class="fas fa-arrow-right"></i></span>
                    </div>`}
                    <div class="goal-box" style="--accent: ${collectionGoal.color}">
                        <span class="gb-label">Status de coleção</span>
                        <span class="gb-target-name">${collectionGoal.name}</span>
                        <span class="gb-pct">${collectionGoal.percent}%</span>
                        <div class="gb-bar"><div class="gb-fill" style="width:${collectionGoal.percent}%"></div></div>
                        <p class="gb-desc">${collectionGoal.text}</p>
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
    bind('nav-overlays', 'OVERLAYS');
    bind('nav-overlays-card', 'OVERLAYS');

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

function findSmartCollectionGoal(data) {
    let goals = [];
    if (data.diamantes) {
        Object.entries(data.diamantes).forEach(([slug, list]) => {
            const current = Array.isArray(list) ? list.length : 0;
            const target = rareFursData[slug] ? (Array.isArray(rareFursData[slug]) ? rareFursData[slug].length : Object.keys(rareFursData[slug]).length) : 5;
            if (current > 0 && current < target) {
                const animalName = getAnimalPresentationName(slug, items);
                goals.push({ name: `${animalName} Diamante`, percent: Math.round((current/target)*100), text: `Faltam <strong>${target - current}</strong> para completar o álbum.`, color: '#00bcd4' });
            }
        });
    }
    if (data.pelagens) {
        Object.entries(data.pelagens).forEach(([slug, userRares]) => {
            const current = Object.keys(userRares).length;
            const target = rareFursData[slug] ? (Array.isArray(rareFursData[slug]) ? rareFursData[slug].length : Object.keys(rareFursData[slug]).length) : 5;
            if (current > 0 && current < target) {
                const animalName = getAnimalPresentationName(slug, items);
                goals.push({ name: `${animalName} Raros`, percent: Math.round((current/target)*100), text: `Falta <strong>${target - current}</strong> variação para fechar a coleção.`, color: '#ff9800' });
            }
        });
    }
    if (goals.length === 0) return { name: "Nova Jornada", percent: 0, text: "Comece a coletar!", color: '#ffd700' };
    const randomIndex = Math.floor(Math.random() * goals.length);
    return goals[randomIndex];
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
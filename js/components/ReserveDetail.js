// Arquivo: js/components/ReserveDetail.js
// Aba "Animais da Reserva" V2: resumo da reserva, seletor de coleção, cards no padrão V2 e (no app de PC) população real do save.
import { items } from '../../data/gameData.js';
import { slugify } from '../utils.js';
import { createCardElement } from './AnimalCard.js';
import { calcularReserveProgress, getAnimalCardStatus } from '../progressLogic.js';
import { RESERVE_CATEGORIES, overallPercent, reserveGrindInfo, injectReserveStyles } from './ReserveCard.js';

function injectDetailStyles() {
    if (document.getElementById('reserve-detail-v2-styles')) return;
    const st = document.createElement('style');
    st.id = 'reserve-detail-v2-styles';
    st.textContent = `
    .rd-summary { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:12px; margin-bottom:14px; }
    .rd-tile { position:relative; padding:12px 14px 12px; border-radius:14px; cursor:pointer; background:linear-gradient(160deg,#181b1f,#111315); border:1px solid rgba(255,255,255,.08);
        transition:.25s; overflow:hidden; }
    .rd-tile:hover { transform:translateY(-3px); border-color:var(--c); }
    .rd-tile.on { border-color:var(--c); box-shadow:0 0 0 1px var(--c) inset, 0 0 18px color-mix(in srgb, var(--c) 28%, transparent); }
    .rd-tile-top { display:flex; align-items:center; gap:8px; font-size:.6rem; font-weight:800; letter-spacing:1.4px; text-transform:uppercase; color:#98a0a8; }
    .rd-tile-top img { width:20px; height:20px; object-fit:contain; }
    .rd-tile-val { margin:6px 0 8px; font-family:'Bebas Neue',cursive; font-size:2rem; line-height:1; color:#fff; letter-spacing:.5px; }
    .rd-tile-val small { font-size:1rem; color:#6c737b; margin-left:4px; }
    .rd-tile-bar { height:4px; border-radius:3px; background:rgba(255,255,255,.08); overflow:hidden; }
    .rd-tile-bar i { display:block; height:100%; background:var(--c); box-shadow:0 0 8px var(--c); border-radius:3px; }
    .rd-tile.live { cursor:default; --c:#4CAF50; }
    .rd-tile.live:hover { transform:none; }
    .rd-live-btn { margin-top:2px; font-size:.62rem; font-weight:800; letter-spacing:1px; text-transform:uppercase; color:#7dde82; background:none; border:none; padding:0; cursor:pointer; }
    .rd-live-btn:hover { text-decoration:underline; }
    .rd-sub { font-size:.62rem; color:#7b838b; letter-spacing:.4px; min-height:1em; }

    .rd-legend { display:flex; align-items:center; gap:10px; margin:6px 2px 14px; font-size:.66rem; font-weight:800; letter-spacing:1.5px; text-transform:uppercase; color:#8b929a; }
    .rd-legend::after { content:''; flex:1; height:1px; background:linear-gradient(90deg, rgba(255,255,255,.12), transparent); }
    .rd-legend b { color:var(--c,#fff); }

    .animal-card.ac2 .rd-live { position:absolute; top:9px; left:9px; z-index:4; display:flex; gap:4px; }
    .rd-live span { display:inline-flex; align-items:center; gap:4px; padding:2px 7px; border-radius:12px; font-size:.6rem; font-weight:800; letter-spacing:.5px; color:#cfe8d0;
        background:rgba(0,0,0,.6); border:1px solid rgba(76,175,80,.5); }
    .rd-live span.go { color:#ffd700; border-color:rgba(255,215,0,.65); background:rgba(60,48,0,.7); }
    .animal-card.ac2.ac-na { opacity:.72; }
    .animal-card.ac2.ac-na .ac-ring-wrap::before { background:rgba(255,255,255,.05); }
    `;
    document.head.appendChild(st);
}

const clean = (s) => (s ? String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '') : '');
const liveApi = () => (typeof window !== 'undefined' && window.hunterDesktop && window.hunterDesktop.population && typeof window.hcReserveLive === 'function') ? window.hcReserveLive : null;

function paintCard(card, slug, cat, savedData) {
    const bar = card.querySelector('.progress-bar');
    const count = card.querySelector('.ac-count');
    card.classList.remove('completed', 'inprogress', 'incomplete', 'is-completed', 'ac-na');
    const st = getAnimalCardStatus(slug, cat.tab, savedData);
    if (!st.total) {
        card.classList.add('incomplete', 'ac-na');
        card.style.setProperty('--pct', 0);
        if (bar) bar.style.width = '0%';
        if (count) count.textContent = '—';
        return;
    }
    const c = Math.min(st.collected, st.total);
    const pct = (c / st.total) * 100;
    if (bar) bar.style.width = `${pct}%`;
    card.style.setProperty('--pct', pct);
    card.classList.add(c === 0 ? 'incomplete' : pct >= 100 ? 'completed' : 'inprogress');
    if (pct >= 100) card.classList.add('is-completed');
    if (count) count.textContent = pct >= 100 ? 'COMPLETO' : `${c} / ${st.total}`;
}

/**
 * Renderiza a aba de animais de uma reserva dentro de `container`.
 */
export function renderReserveAnimals(container, reserveKey, reserve, savedData, onAnimalClick) {
    injectReserveStyles();
    injectDetailStyles();
    container.innerHTML = '';

    const progress = calcularReserveProgress(reserveKey, savedData);
    const grind = reserveGrindInfo(reserveKey, savedData);
    const cats = RESERVE_CATEGORIES.filter((k) => (progress[k.tot] || 0) > 0);
    let current = cats[0] || RESERVE_CATEGORIES[0];

    // ---- resumo (também serve de seletor da coleção mostrada nos anéis) ----
    const summary = document.createElement('div');
    summary.className = 'rd-summary';
    const pct = overallPercent(progress);
    summary.innerHTML = cats.map((k) => {
        const c = Math.min(progress[k.col] || 0, progress[k.tot]);
        const t = progress[k.tot];
        return `<div class="rd-tile ${k === current ? 'on' : ''}" data-cat="${k.key}" style="--c:${k.color}">
            <div class="rd-tile-top"><img src="${k.icon}" alt=""> ${k.label}</div>
            <div class="rd-tile-val">${c}<small>/ ${t}</small></div>
            <div class="rd-tile-bar"><i style="width:${Math.round((c / t) * 100)}%"></i></div>
        </div>`;
    }).join('') + `
        <div class="rd-tile" style="--c:#00bcd4;cursor:default">
            <div class="rd-tile-top"><i class="fa-solid fa-chart-pie" style="color:#00bcd4"></i> Progresso geral</div>
            <div class="rd-tile-val">${pct}<small>%</small></div>
            <div class="rd-tile-bar"><i style="width:${pct}%"></i></div>
        </div>` + (grind.grinds ? `
        <div class="rd-tile" style="--c:#d500f9;cursor:default">
            <div class="rd-tile-top"><i class="fa-solid fa-crosshairs" style="color:#d500f9"></i> Grinds ativos</div>
            <div class="rd-tile-val">${grind.grinds}<small>${grind.kills.toLocaleString('pt-BR')} abates</small></div>
        </div>` : '') + (liveApi() ? `
        <div class="rd-tile live">
            <div class="rd-tile-top"><i class="fa-solid fa-satellite-dish" style="color:#4CAF50"></i> No mapa agora</div>
            <div class="rd-tile-val" id="rd-live-total">—</div>
            <div class="rd-sub" id="rd-live-sub">Lendo o save…</div>
            <button class="rd-live-btn" id="rd-live-refresh">Atualizar</button>
        </div>` : '');
    container.appendChild(summary);

    const legend = document.createElement('div');
    legend.className = 'rd-legend';
    container.appendChild(legend);

    const grid = document.createElement('div');
    grid.className = 'album-grid';
    container.appendChild(grid);

    const animals = (reserve.animals || []).map((slug) => {
        let name = items.find((i) => slugify(i) === slug);
        if (!name) name = slug.replace(/[_-]/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
        return { slug, name };
    }).sort((a, b) => a.name.localeCompare(b.name));

    const cards = animals.map((a) => {
        const card = createCardElement(a.name);
        card.dataset.slug = a.slug;
        card.addEventListener('click', () => { if (onAnimalClick) onAnimalClick(a.slug); });
        grid.appendChild(card);
        return { card, slug: a.slug };
    });

    const repaint = () => {
        legend.style.setProperty('--c', current.color);
        legend.innerHTML = `Mostrando <b>${current.label}</b> · clique num resumo acima para trocar`;
        cards.forEach(({ card, slug }) => paintCard(card, slug, current, savedData));
        summary.querySelectorAll('.rd-tile[data-cat]').forEach((t) => t.classList.toggle('on', t.dataset.cat === current.key));
    };
    summary.querySelectorAll('.rd-tile[data-cat]').forEach((t) => {
        t.addEventListener('click', () => { current = cats.find((k) => k.key === t.dataset.cat) || current; repaint(); });
    });
    repaint();

    // ---- população real do save (só no app de PC) ----
    const api = liveApi();
    if (api) {
        const totalEl = summary.querySelector('#rd-live-total');
        const subEl = summary.querySelector('#rd-live-sub');
        const btn = summary.querySelector('#rd-live-refresh');
        let busy = false;
        const run = async () => {
            if (busy || !container.isConnected) return;
            busy = true; btn.disabled = true; subEl.textContent = 'Lendo o save…';
            let data = null;
            try { data = await api(reserveKey, animals.map((a) => a.slug)); } catch { data = null; }
            busy = false; btn.disabled = false;
            if (!container.isConnected) return;
            if (!data || !Object.keys(data).length) {
                totalEl.textContent = '—';
                subEl.textContent = 'Save não encontrado. Vincule a pasta em Ajustes.';
                return;
            }
            let total = 0, great = 0;
            cards.forEach(({ card, slug }) => {
                card.querySelector('.rd-live')?.remove();
                const p = data[clean(slug)];
                if (!p) return;
                total += p.total; great += p.great;
                const el = document.createElement('div');
                el.className = 'rd-live';
                el.title = `${p.total} no mapa · ${p.males} machos · ${p.females} fêmeas`;
                el.innerHTML = `<span><i class="fa-solid fa-paw"></i> ${p.total}</span>${p.great ? `<span class="go">★ ${p.great}</span>` : ''}`;
                card.appendChild(el);
            });
            totalEl.innerHTML = `${total.toLocaleString('pt-BR')}${great ? `<small>★ ${great} Great</small>` : ''}`;
            subEl.textContent = 'Lido do save agora';
        };
        btn.addEventListener('click', (e) => { e.stopPropagation(); run(); });
        run();
    }
}

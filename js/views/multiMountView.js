import { slugify } from '../utils.js';
import { items, multiMountsData } from '../../data/gameData.js';
import { multiMountsExtra } from '../../data/multiMountsExtra.js';
import { savedData, closeModal } from '../main.js';
import { createMultiMountCard, animalIcon } from '../components/MultiMountCard.js';

const ALL_MOUNTS = () => ({ ...multiMountsData, ...multiMountsExtra });
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const animalName = (slug) => items.find(i => slugify(i) === slug) || String(slug).replace(/_/g, ' ');

// Modos: que tipo de troféu pode preencher cada vaga
const MODES = [
    { id: 'any',     label: 'Qualquer troféu',  icon: 'fa-layer-group', type: null },
    { id: 'diamond', label: 'Só Diamantes',     icon: 'fa-gem',         type: 'Diamante' },
    { id: 'rare',    label: 'Só Pelagens Raras', icon: 'fa-paw',        type: 'Pelagem Rara' },
    { id: 'super',   label: 'Só Super Raros',   icon: 'fa-crown',       type: 'Super Raro' },
    { id: 'great',   label: 'Só Great Ones',    icon: 'fa-dragon',      type: 'Grande' },
];
const UI = { mode: 'any', fur: '', filter: 'all', sort: 'name', q: '' };   // lembra a escolha enquanto o app está aberto

function getCompleteTrophyInventory() {
    const inventory = [];
    const sd = savedData || {};
    const gen = (n) => (String(n).toLowerCase().startsWith('macho') ? 'macho' : 'femea');
    const pure = (n) => String(n).replace(/^(macho|fêmea|femea)\s/i, '').trim();

    for (const slug in (sd.pelagens || {})) for (const fur in sd.pelagens[slug]) if (sd.pelagens[slug][fur] === true)
        inventory.push({ slug, gender: gen(fur), type: 'Pelagem Rara', fur: pure(fur), detail: pure(fur) });

    for (const slug in (sd.diamantes || {})) (sd.diamantes[slug] || []).forEach(t =>
        inventory.push({ slug, gender: gen(t.type || ''), type: 'Diamante', fur: '', detail: `Pontuação ${t.score}` }));

    for (const slug in (sd.super_raros || {})) for (const fur in sd.super_raros[slug]) if (sd.super_raros[slug][fur] === true)
        inventory.push({ slug, gender: gen(fur), type: 'Super Raro', fur: pure(fur), detail: pure(fur) });

    for (const slug in (sd.greats || {})) {
        const g = sd.greats[slug] || {};
        for (const fur in (g.furs || {})) (g.furs[fur].trophies || []).forEach(() =>
            inventory.push({ slug, gender: 'macho', type: 'Grande', fur: fur, detail: fur }));
    }
    return inventory;
}

function modeAccepts(t, mode, fur) {
    const m = MODES.find(x => x.id === mode);
    if (!m || !m.type) return true;
    if (t.type !== m.type) return false;
    if (fur && (mode === 'rare' || mode === 'super' || mode === 'great')) return norm(t.fur).includes(norm(fur));
    return true;
}

// Verifica os requisitos de uma montagem múltipla (mode = quais troféus valem; fur = pelagem específica)
export function checkMountRequirements(requiredAnimals, mode = 'any', fur = '', inv = null) {
    const available = (inv || getCompleteTrophyInventory()).filter(t => modeAccepts(t, mode, fur));
    const fulfillmentRequirements = [];
    let isComplete = true;
    for (const requirement of requiredAnimals) {
        const idx = available.findIndex(t => t.slug === requirement.slug && t.gender === requirement.gender);
        let trophy = null;
        if (idx !== -1) { trophy = available[idx]; available.splice(idx, 1); } else isComplete = false;
        fulfillmentRequirements.push({ met: !!trophy, requirement, trophy });
    }
    return { isComplete, fulfillmentRequirements };
}

function injectStyle() {
    if (document.getElementById('mm-style')) return;
    const st = document.createElement('style'); st.id = 'mm-style';
    st.textContent = `
    .mm-wrap { display:flex; flex-direction:column; gap:18px; }
    .mm-hero { background: linear-gradient(135deg, rgba(0,188,212,.14), rgba(224,64,251,.10)); border:1px solid rgba(255,255,255,.1); border-radius:14px; padding:18px 20px; display:flex; flex-wrap:wrap; gap:18px; align-items:center; }
    .mm-hero-main { flex:1 1 280px; min-width:0; }
    .mm-hero h2 { margin:0 0 4px; font-family:var(--font-headings); font-size:1.5rem; letter-spacing:1px; }
    .mm-hero p { margin:0 0 10px; color:var(--text-color-muted,#9aa3ab); font-size:.85rem; }
    .mm-big-bar { height:12px; border-radius:99px; background:rgba(0,0,0,.35); overflow:hidden; }
    .mm-big-bar i { display:block; height:100%; border-radius:99px; background:linear-gradient(90deg,#00bcd4,#66bb6a); transition:width .5s; }
    .mm-stats { display:flex; gap:10px; flex-wrap:wrap; }
    .mm-stat { background:rgba(0,0,0,.3); border:1px solid rgba(255,255,255,.08); border-radius:10px; padding:8px 14px; text-align:center; min-width:84px; }
    .mm-stat b { display:block; font-size:1.4rem; line-height:1.1; color:#fff; }
    .mm-stat span { font-size:.62rem; letter-spacing:1px; text-transform:uppercase; color:#8b94a0; }
    .mm-bar-ctl { display:flex; flex-direction:column; gap:10px; }
    .mm-row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
    .mm-lbl { font-size:.65rem; letter-spacing:2px; text-transform:uppercase; color:#8a9096; font-weight:800; margin-right:4px; }
    .mm-chip { background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.12); color:#cfd6dd; border-radius:999px; padding:6px 13px; font-size:.8rem; cursor:pointer; display:inline-flex; gap:7px; align-items:center; transition:all .15s; font-family:inherit; }
    .mm-chip:hover { border-color:var(--primary-color,#00bcd4); color:#fff; }
    .mm-chip.on { background:var(--primary-color,#00bcd4); border-color:var(--primary-color,#00bcd4); color:#04141a; font-weight:800; }
    .mm-chip em { font-style:normal; opacity:.75; font-size:.72rem; }
    .mm-search, .mm-sort { background:rgba(0,0,0,.35); border:1px solid rgba(255,255,255,.12); color:#fff; border-radius:8px; padding:7px 11px; font-size:.82rem; font-family:inherit; }
    .mm-search { flex:1 1 180px; min-width:140px; }
    .mm-hint { font-size:.76rem; color:#9fb3bd; background:rgba(0,188,212,.08); border:1px solid rgba(0,188,212,.25); border-radius:8px; padding:8px 12px; }
    .mm-card { gap:10px !important; }
    .mm-card.empty { opacity:.9; }
    .mm-card.partial { border-color:rgba(255,193,7,.4); }
    .mm-card.almost { border-color:rgba(255,152,0,.75); box-shadow:0 0 0 1px rgba(255,152,0,.25), 0 4px 18px rgba(255,152,0,.12); }
    .mm-card.completed { background:linear-gradient(160deg, rgba(102,187,106,.12), transparent 60%), var(--surface-color); box-shadow:0 0 18px rgba(102,187,106,.18); }
    .mm-tags { display:flex; gap:6px; flex-wrap:wrap; }
    .mm-tag { font-size:.62rem; letter-spacing:.8px; text-transform:uppercase; background:rgba(255,255,255,.07); color:#9aa3ab; border-radius:99px; padding:2px 9px; font-weight:700; }
    .mm-tag.mm-new { background:#ffd54f; color:#241800; }
    .mm-tag.mm-almost { background:rgba(255,152,0,.2); color:#ffb74d; }
    .mm-slots { display:flex; gap:10px; flex-wrap:wrap; justify-content:center; background:rgba(0,0,0,.18); border-radius:10px; padding:12px 8px; }
    .mm-slot { position:relative; width:54px; height:54px; border-radius:50%; border:2px solid rgba(255,255,255,.18); background:rgba(0,0,0,.35); display:flex; align-items:center; justify-content:center; }
    .mm-slot img { width:38px; height:38px; object-fit:contain; filter:grayscale(1) brightness(.7) opacity(.5); }
    .mm-slot.met { border-color:#66bb6a; box-shadow:0 0 10px rgba(102,187,106,.45); }
    .mm-slot.met img { filter:none; }
    .mm-slot .mm-g { position:absolute; left:-4px; bottom:-3px; font-size:.62rem; background:#15181c; border-radius:50%; width:18px; height:18px; display:flex; align-items:center; justify-content:center; border:1px solid rgba(255,255,255,.15); }
    .mm-slot .fa-mars { color:#6495ED; } .mm-slot .fa-venus { color:#FF69B4; }
    .mm-slot .mm-ck { position:absolute; right:-4px; top:-4px; color:#66bb6a; background:#15181c; border-radius:50%; font-size:.95rem; }
    .mm-bar { height:6px; border-radius:99px; background:rgba(0,0,0,.35); overflow:hidden; }
    .mm-bar i { display:block; height:100%; background:linear-gradient(90deg,#ffb300,#66bb6a); border-radius:99px; }
    .mm-empty { text-align:center; color:#8b94a0; padding:40px 10px; grid-column:1/-1; }
    .mm-dt { display:flex; align-items:center; gap:12px; }
    .mm-dt img { width:38px; height:38px; object-fit:contain; background:rgba(0,0,0,.3); border-radius:50%; padding:3px; }
    .mm-dt .miss img { filter:grayscale(1) opacity(.5); }
    `;
    document.head.appendChild(st);
}

/// Renderiza a visualização de montagens múltiplas
export function renderMultiMountsView(container) {
    injectStyle();
    container.innerHTML = '';
    const wrap = document.createElement('div'); wrap.className = 'mm-wrap';
    container.appendChild(wrap);

    const mounts = Object.entries(ALL_MOUNTS());
    if (mounts.length === 0) {
        wrap.innerHTML = `<div class="empty-state-container"><i class="fas fa-trophy empty-state-icon"></i><h3 class="empty-state-title">Nenhuma Montagem Disponível</h3><p class="empty-state-message">Os dados das montagens múltiplas não foram carregados.</p></div>`;
        return;
    }
    const inv = getCompleteTrophyInventory();

    const draw = () => {
        // pelagens que o usuário tem (para o seletor de pelagem), com contagem
        const m = MODES.find(x => x.id === UI.mode);
        const furCount = {};
        if (UI.mode === 'rare' || UI.mode === 'super' || UI.mode === 'great') inv.filter(t => t.type === m.type && t.fur).forEach(t => { furCount[t.fur] = (furCount[t.fur] || 0) + 1; });
        if (UI.fur && !(UI.mode === 'rare' || UI.mode === 'super' || UI.mode === 'great')) UI.fur = '';

        const rows = mounts.map(([key, mount]) => {
            const st = checkMountRequirements(mount.animals, UI.mode, UI.fur, inv);
            const met = st.fulfillmentRequirements.filter(r => r.met).length;
            return { key, mount, st, met, total: mount.animals.length };
        });
        const done = rows.filter(r => r.st.isComplete).length;
        const almost = rows.filter(r => !r.st.isComplete && r.total - r.met === 1).length;
        const slotsMet = rows.reduce((a, r) => a + r.met, 0), slotsAll = rows.reduce((a, r) => a + r.total, 0);
        const modeTxt = UI.mode === 'any' ? '' : ` · ${m.label.toLowerCase()}${UI.fur ? ' (' + UI.fur + ')' : ''}`;

        const q = norm(UI.q);
        let list = rows.filter(r => {
            if (q && !(norm(r.mount.name).includes(q) || r.mount.animals.some(a => norm(animalName(a.slug)).includes(q)))) return false;
            if (UI.filter === 'done') return r.st.isComplete;
            if (UI.filter === 'progress') return !r.st.isComplete && r.met > 0;
            if (UI.filter === 'almost') return !r.st.isComplete && r.total - r.met === 1;
            if (UI.filter === 'todo') return !r.st.isComplete;
            if (UI.filter === 'new') return !!r.mount.isNew;
            return true;
        });
        list.sort((a, b) => {
            if (UI.sort === 'progress') return (b.met / b.total) - (a.met / a.total) || a.mount.name.localeCompare(b.mount.name);
            if (UI.sort === 'missing') return (a.total - a.met) - (b.total - b.met) || a.mount.name.localeCompare(b.mount.name);
            if (UI.sort === 'size') return b.total - a.total || a.mount.name.localeCompare(b.mount.name);
            return a.mount.name.localeCompare(b.mount.name);
        });

        const chip = (cls, on, attrs, html) => `<button class="mm-chip ${on ? 'on' : ''}" ${attrs}>${html}</button>`;
        wrap.innerHTML = `
        <div class="mm-hero">
            <div class="mm-hero-main">
                <h2><i class="fas fa-trophy"></i> Montagens Múltiplas</h2>
                <p>${done} de ${rows.length} montagens completas${modeTxt}. Cada animal só vale para uma vaga.</p>
                <div class="mm-big-bar"><i style="width:${Math.round(slotsMet / Math.max(1, slotsAll) * 100)}%"></i></div>
            </div>
            <div class="mm-stats">
                <div class="mm-stat"><b>${done}</b><span>Completas</span></div>
                <div class="mm-stat"><b>${almost}</b><span>Falta só 1</span></div>
                <div class="mm-stat"><b>${rows.length - done}</b><span>Faltando</span></div>
            </div>
        </div>
        <div class="mm-bar-ctl">
            <div class="mm-row"><span class="mm-lbl">Montar com</span>${MODES.map(x => chip('', UI.mode === x.id, `data-mode="${x.id}"`, `<i class="fas ${x.icon}"></i> ${x.label}`)).join('')}</div>
            ${Object.keys(furCount).length ? `<div class="mm-row"><span class="mm-lbl">Pelagem</span>${chip('', !UI.fur, 'data-fur=""', 'Qualquer')}${Object.entries(furCount).sort((a, b) => b[1] - a[1]).map(([f, c]) => chip('', UI.fur === f, `data-fur="${f.replace(/"/g, '&quot;')}"`, `${f} <em>×${c}</em>`)).join('')}</div>` : ''}
            ${UI.mode !== 'any' ? `<div class="mm-hint"><i class="fas fa-circle-info"></i> Neste modo só contam troféus do tipo escolhido${UI.fur ? ` com a pelagem <b>${UI.fur}</b>` : ''}. Ex.: montagem de 3 animais só fecha se você tiver 3 desses troféus dos animais certos.</div>` : ''}
            <div class="mm-row">
                <span class="mm-lbl">Mostrar</span>
                ${[['all', 'Todas'], ['done', 'Completas'], ['progress', 'Em andamento'], ['almost', 'Falta só 1'], ['todo', 'Faltando'], ['new', 'Novas']].map(([id, l]) => chip('', UI.filter === id, `data-filter="${id}"`, l)).join('')}
            </div>
            <div class="mm-row">
                <input class="mm-search" id="mm-q" placeholder="Buscar montagem ou animal..." value="${UI.q.replace(/"/g, '&quot;')}">
                <select class="mm-sort" id="mm-sort">
                    ${[['name', 'Ordem A-Z'], ['progress', 'Mais completas'], ['missing', 'Menos faltando'], ['size', 'Mais animais']].map(([id, l]) => `<option value="${id}" ${UI.sort === id ? 'selected' : ''}>${l}</option>`).join('')}
                </select>
            </div>
        </div>
        <div class="mounts-grid" id="mm-grid"></div>`;

        const grid = wrap.querySelector('#mm-grid');
        if (!list.length) grid.innerHTML = '<div class="mm-empty"><i class="fas fa-magnifying-glass"></i><br>Nenhuma montagem com esse filtro.</div>';
        list.forEach(r => grid.appendChild(createMultiMountCard(r.mount, r.st, () => renderMultiMountDetailModal(r.key), { nameOf: animalName })));

        wrap.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { UI.mode = b.dataset.mode; UI.fur = ''; draw(); });
        wrap.querySelectorAll('[data-fur]').forEach(b => b.onclick = () => { UI.fur = b.dataset.fur; draw(); });
        wrap.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { UI.filter = b.dataset.filter; draw(); });
        wrap.querySelector('#mm-sort').onchange = (e) => { UI.sort = e.target.value; draw(); };
        const qi = wrap.querySelector('#mm-q');
        qi.oninput = () => { UI.q = qi.value; const pos = qi.selectionStart; draw(); const n = wrap.querySelector('#mm-q'); n.focus(); n.setSelectionRange(pos, pos); };
    };
    draw();
}

// Detalhes de uma montagem (respeita o modo escolhido)
function renderMultiMountDetailModal(mountKey) {
    const mount = ALL_MOUNTS()[mountKey];
    if (!mount) return;
    const status = checkMountRequirements(mount.animals, UI.mode, UI.fur);
    const anyStatus = UI.mode === 'any' ? status : checkMountRequirements(mount.animals, 'any', '');
    const m = MODES.find(x => x.id === UI.mode);

    const modal = document.getElementById('form-modal');
    modal.innerHTML = '';
    modal.className = 'modal-overlay form-modal';
    const box = document.createElement('div'); box.className = 'modal-content-box';
    const met = status.fulfillmentRequirements.filter(r => r.met).length;
    box.innerHTML = `<h3><i class="fas fa-trophy"></i> ${mount.name}${mount.isNew ? ' <span class="mm-tag mm-new">Novo</span>' : ''}</h3>
        <p style="margin:0 0 12px;color:#9aa3ab;font-size:.85rem">${status.isComplete ? 'Completa!' : `${met} de ${mount.animals.length} vagas`}${UI.mode !== 'any' ? ` · modo: ${m.label}${UI.fur ? ' (' + UI.fur + ')' : ''}` : ''}</p>`;

    const ul = document.createElement('ul'); ul.className = 'mount-detail-list';
    status.fulfillmentRequirements.forEach((f, i) => {
        const req = f.requirement, tr = f.trophy;
        const li = document.createElement('li'); li.className = 'mount-detail-item';
        const row = document.createElement('div'); row.className = 'mm-dt ' + (f.met ? 'met' : 'miss');
        row.appendChild(animalIcon(req.slug));
        const body = document.createElement('div'); body.style.flex = '1';
        let extra;
        if (f.met) extra = `<div class="detail-item-body"><i class="fas fa-check-circle" style="color:#66bb6a"></i> Obtido com: <strong>${tr.type}</strong> (${tr.detail})</div>`;
        else {
            const other = anyStatus.fulfillmentRequirements[i];
            extra = `<div class="detail-item-body"><i class="fas fa-times-circle" style="color:#ef5350"></i> Pendente${UI.mode !== 'any' ? ` — precisa de ${m.label.replace('Só ', '').toLowerCase()}` : ''}${UI.mode !== 'any' && other && other.met ? ` <span style="color:#9aa3ab">(você tem ${other.trophy.type.toLowerCase()} desse animal)</span>` : ''}</div>`;
        }
        body.innerHTML = `<div class="detail-item-header" style="margin-bottom:4px"><i class="fas ${req.gender === 'macho' ? 'fa-mars' : 'fa-venus'}"></i><span>${animalName(req.slug)} (${req.gender === 'macho' ? 'macho' : 'fêmea'})</span></div>${extra}`;
        row.appendChild(body); li.appendChild(row); ul.appendChild(li);
    });
    box.appendChild(ul);

    const bd = document.createElement('div'); bd.className = 'modal-buttons';
    const cb = document.createElement('button'); cb.className = 'back-button'; cb.textContent = 'Fechar';
    cb.onclick = () => closeModal('form-modal');
    bd.appendChild(cb); box.appendChild(bd); modal.appendChild(box);
    modal.style.display = 'flex';
}

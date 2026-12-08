import { slugify } from '../utils.js';
import { items, reservesData } from '../../data/gameData.js';
import { multiMountsGame } from '../../data/multiMountsGame.js';
import { savedData, closeModal } from '../main.js';
import { createMultiMountCard, animalIcon, money } from '../components/MultiMountCard.js';
import { injectGoalStyle, goalsStripHTML, openGoalEditor, getGoals } from '../components/MountGoals.js';

// As 57 montagens vêm dos arquivos do jogo (data/multiMountsGame.js).
const ALL_MOUNTS = () => multiMountsGame;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const animalName = (slug) => items.find(i => slugify(i) === slug) || String(slug).replace(/_/g, ' ');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dateBR = (ts) => ts ? new Date(ts * 1000).toLocaleDateString('pt-BR') : '';

// Medalha gravada no save (ScoreRank). 0–4 conferidos pela pontuação dos troféus; 5 aparece em Great Ones (provável).
const RANKS = {
    0: { t: 'Diamante', c: '#7fe3ff', i: 'fa-gem' }, 1: { t: 'Ouro', c: '#ffd54f', i: 'fa-medal' }, 2: { t: 'Prata', c: '#cfd8dc', i: 'fa-medal' },
    3: { t: 'Bronze', c: '#d7965a', i: 'fa-medal' }, 4: { t: 'Sem medalha', c: '#8b94a0', i: 'fa-circle' }, 5: { t: 'Great One (provável)', c: '#e040fb', i: 'fa-dragon' },
};
const rankOf = (r) => RANKS[r] || { t: 'Outro', c: '#8b94a0', i: 'fa-circle' };

// Fonte "Meu álbum": o que você marcou no álbum
const MODES_ALBUM = [
    { id: 'any',     label: 'Qualquer troféu',  icon: 'fa-layer-group', type: null },
    { id: 'diamond', label: 'Só Diamantes',     icon: 'fa-gem',         type: 'Diamante' },
    { id: 'rare',    label: 'Só Pelagens Raras', icon: 'fa-paw',        type: 'Pelagem Rara' },
    { id: 'super',   label: 'Só Super Raros',   icon: 'fa-crown',       type: 'Super Raro' },
    { id: 'great',   label: 'Só Great Ones',    icon: 'fa-dragon',      type: 'Grande' },
];
// Fonte "Cabana do jogo": troféus taxidermizados lidos do save
const MODES_SAVE = [
    { id: 'any',     label: 'Qualquer troféu', icon: 'fa-layer-group', max: 99 },
    { id: 'diamond', label: 'Só Diamantes',    icon: 'fa-gem',         max: 0 },
    { id: 'gold',    label: 'Ouro ou melhor',  icon: 'fa-medal',       max: 1 },
];
const UI = { src: null, mode: 'any', fur: '', filter: 'all', sort: 'name', q: '' };   // lembra a escolha enquanto o app está aberto
const SAVE = { data: null, loading: false, err: null, at: 0 };
let REDRAW = () => {};
const saveDia = () => (useSave() ? saveInventory() : null);   // troféus do save (diamantes e comuns) para as metas
const hasBridge = () => !!(typeof window !== 'undefined' && window.hunterDesktop && typeof window.hunterDesktop.lodges === 'function');

// ------------------------------------------------------------------ inventários
function albumInventory() {
    const inventory = [];
    const sd = savedData || {};
    const gen = (n) => (String(n).toLowerCase().startsWith('macho') ? 'macho' : 'femea');
    const pure = (n) => String(n).replace(/^(macho|fêmea|femea)\s/i, '').trim();
    for (const slug in (sd.pelagens || {})) for (const fur in sd.pelagens[slug]) if (sd.pelagens[slug][fur] === true)
        inventory.push({ slug, gender: gen(fur), type: 'Pelagem Rara', fur: pure(fur), detail: pure(fur) });
    for (const slug in (sd.diamantes || {})) (sd.diamantes[slug] || []).forEach(t =>
        inventory.push({ slug, gender: gen(t.type || ''), type: 'Diamante', fur: '', detail: `Pontuação ${t.score}`, rank: 0, score: Number(t.score) || 0 }));
    for (const slug in (sd.super_raros || {})) for (const fur in sd.super_raros[slug]) if (sd.super_raros[slug][fur] === true)
        inventory.push({ slug, gender: gen(fur), type: 'Super Raro', fur: pure(fur), detail: pure(fur), rank: 0 });
    for (const slug in (sd.greats || {})) {
        const g = sd.greats[slug] || {};
        for (const fur in (g.furs || {})) (g.furs[fur].trophies || []).forEach(() =>
            inventory.push({ slug, gender: 'macho', type: 'Grande', fur: fur, detail: fur }));
    }
    return inventory;
}
function saveInventory() {
    const d = SAVE.data; if (!d || !d.trophies) return [];
    return d.trophies.filter(t => t.sp).map(t => ({ sp: t.sp, gender: t.male ? 'macho' : 'femea', rank: t.rank, score: t.score, weight: t.weight,
        reserveName: t.reserveName, lodgeName: t.lodgeName, ts: t.ts, id: t.id, type: 'Cabana' }));
}
const useSave = () => UI.src === 'save' && SAVE.data;
const modes = () => (useSave() ? MODES_SAVE : MODES_ALBUM);
const inventory = () => (useSave() ? saveInventory() : albumInventory());

function accepts(t, mode, fur) {
    if (useSave()) { const m = MODES_SAVE.find(x => x.id === mode) || MODES_SAVE[0]; return t.rank <= m.max; }
    const m = MODES_ALBUM.find(x => x.id === mode);
    if (!m || !m.type) return true;
    if (t.type !== m.type) return false;
    if (fur && (mode === 'rare' || mode === 'super' || mode === 'great')) return norm(t.fur).includes(norm(fur));
    return true;
}
const same = (t, req) => (t.sp ? t.sp === req.sp : t.slug === req.slug) && t.gender === req.gender;
// melhor troféu primeiro (medalha mais alta, depois maior pontuação)
const better = (a, b) => ((a.rank ?? 9) - (b.rank ?? 9)) || ((b.score || 0) - (a.score || 0));

// Verifica os requisitos de uma montagem (cada troféu só vale para uma vaga)
export function checkMountRequirements(requiredAnimals, mode = 'any', fur = '', inv = null) {
    const available = (inv || inventory()).filter(t => accepts(t, mode, fur)).sort(better);
    const fulfillmentRequirements = [];
    let isComplete = true;
    for (const requirement of requiredAnimals) {
        const idx = available.findIndex(t => same(t, requirement));
        let trophy = null;
        if (idx !== -1) { trophy = available[idx]; available.splice(idx, 1); } else isComplete = false;
        fulfillmentRequirements.push({ met: !!trophy, requirement, trophy });
    }
    return { isComplete, fulfillmentRequirements };
}

const builtOf = (mount) => (SAVE.data && SAVE.data.hybrids ? SAVE.data.hybrids.filter(h => (h.nameHash >>> 0) === (mount.hash >>> 0)) : []);
const reservesOf = (slug) => Object.values(reservesData || {}).filter(r => (r.animals || []).includes(slug)).map(r => r.name);

async function loadSave(force) {
    if (!hasBridge() || SAVE.loading) return;
    if (SAVE.data && !force) return;
    SAVE.loading = true; SAVE.err = null;
    try {
        const r = await window.hunterDesktop.lodges();
        if (r && r.ok) { SAVE.data = r; SAVE.at = Date.now(); } else SAVE.err = (r && r.error) || 'erro';
    } catch (e) { SAVE.err = String((e && e.message) || e); }
    SAVE.loading = false;
}

function injectStyle() {
    if (document.getElementById('mm-style2')) return;
    const st = document.createElement('style'); st.id = 'mm-style2';
    st.textContent = `
    .mm-wrap { display:flex; flex-direction:column; gap:16px; }
    .mm-hero { background: linear-gradient(135deg, rgba(0,188,212,.14), rgba(224,64,251,.10)); border:1px solid rgba(255,255,255,.1); border-radius:14px; padding:18px 20px; display:flex; flex-wrap:wrap; gap:18px; align-items:center; }
    .mm-hero-main { flex:1 1 280px; min-width:0; }
    .mm-hero h2 { margin:0 0 4px; font-family:var(--font-headings); font-size:1.5rem; letter-spacing:1px; }
    .mm-hero p { margin:0 0 10px; color:var(--text-color-muted,#9aa3ab); font-size:.85rem; }
    .mm-big-bar { height:12px; border-radius:99px; background:rgba(0,0,0,.35); overflow:hidden; }
    .mm-big-bar i { display:block; height:100%; border-radius:99px; background:linear-gradient(90deg,#00bcd4,#66bb6a); transition:width .5s; }
    .mm-stats { display:flex; gap:10px; flex-wrap:wrap; }
    .mm-stat { background:rgba(0,0,0,.3); border:1px solid rgba(255,255,255,.08); border-radius:10px; padding:8px 14px; text-align:center; min-width:84px; cursor:pointer; transition:border-color .15s; }
    .mm-stat:hover { border-color:var(--primary-color,#00bcd4); }
    .mm-stat b { display:block; font-size:1.4rem; line-height:1.1; color:#fff; }
    .mm-stat span { font-size:.62rem; letter-spacing:1px; text-transform:uppercase; color:#8b94a0; }
    .mm-stat.ready b { color:#ffb74d; } .mm-stat.built b { color:#66bb6a; }
    .mm-src { display:flex; flex-wrap:wrap; gap:10px; align-items:center; background:rgba(0,0,0,.22); border:1px solid rgba(255,255,255,.08); border-radius:12px; padding:10px 12px; }
    .mm-src .mm-seg { display:inline-flex; background:rgba(0,0,0,.35); border-radius:10px; padding:3px; gap:3px; }
    .mm-src .mm-seg button { background:none; border:0; color:#cfd6dd; padding:7px 12px; border-radius:8px; cursor:pointer; font:inherit; font-size:.82rem; display:inline-flex; gap:7px; align-items:center; }
    .mm-src .mm-seg button.on { background:var(--primary-color,#00bcd4); color:#04141a; font-weight:800; }
    .mm-src .mm-info { font-size:.76rem; color:#9fb3bd; flex:1 1 220px; }
    .mm-src .mm-info b { color:#fff; }
    .mm-btn { background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.14); color:#e6edf3; border-radius:8px; padding:6px 11px; cursor:pointer; font:inherit; font-size:.78rem; display:inline-flex; gap:6px; align-items:center; }
    .mm-btn:hover { border-color:var(--primary-color,#00bcd4); }
    .mm-bar-ctl { display:flex; flex-direction:column; gap:10px; }
    .mm-row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
    .mm-lbl { font-size:.65rem; letter-spacing:2px; text-transform:uppercase; color:#8a9096; font-weight:800; margin-right:4px; min-width:84px; }
    .mm-chip { background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.12); color:#cfd6dd; border-radius:999px; padding:6px 13px; font-size:.8rem; cursor:pointer; display:inline-flex; gap:7px; align-items:center; transition:all .15s; font-family:inherit; }
    .mm-chip:hover { border-color:var(--primary-color,#00bcd4); color:#fff; }
    .mm-chip.on { background:var(--primary-color,#00bcd4); border-color:var(--primary-color,#00bcd4); color:#04141a; font-weight:800; }
    .mm-chip em { font-style:normal; opacity:.75; font-size:.72rem; }
    .mm-search, .mm-sort { background:rgba(0,0,0,.35); border:1px solid rgba(255,255,255,.12); color:#fff; border-radius:8px; padding:7px 11px; font-size:.82rem; font-family:inherit; }
    .mm-search { flex:1 1 180px; min-width:140px; }
    .mm-hint { font-size:.76rem; color:#9fb3bd; background:rgba(0,188,212,.08); border:1px solid rgba(0,188,212,.25); border-radius:8px; padding:8px 12px; }
    .mm-card { gap:10px !important; padding-top:0 !important; overflow:hidden; }
    .mm-card.partial { border-color:rgba(255,193,7,.4); }
    .mm-card.almost { border-color:rgba(255,152,0,.75); box-shadow:0 0 0 1px rgba(255,152,0,.25), 0 4px 18px rgba(255,152,0,.12); }
    .mm-card.completed { background:linear-gradient(160deg, rgba(102,187,106,.12), transparent 60%), var(--surface-color); box-shadow:0 0 18px rgba(102,187,106,.18); }
    .mm-card.built { border-color:rgba(102,187,106,.7); }
    .mm-pic { position:relative; margin:0 -15px; aspect-ratio: 688 / 400; background:#0d1013 center/cover; overflow:hidden; border-bottom:1px solid rgba(255,255,255,.08); }
    .mm-pic img { width:100%; height:100%; object-fit:cover; display:block; transition:transform .4s; }
    .mm-card:hover .mm-pic img { transform:scale(1.04); }
    .mm-pic.noimg { display:none; }
    .mm-pic-badges { position:absolute; left:8px; top:8px; display:flex; gap:6px; flex-wrap:wrap; }
    .mm-b { font-size:.64rem; letter-spacing:.6px; text-transform:uppercase; font-weight:800; border-radius:99px; padding:3px 9px; backdrop-filter:blur(4px); }
    .mm-b.built { background:rgba(46,125,50,.92); color:#fff; } .mm-b.ready { background:rgba(255,152,0,.95); color:#1b0f00; }
    .mm-b.almost { background:rgba(0,0,0,.65); color:#ffb74d; border:1px solid rgba(255,152,0,.6); } .mm-b.new { background:#ffd54f; color:#241800; } .mm-b.goal { background:rgba(124,77,255,.92); color:#fff; }
    .mm-price { position:absolute; right:8px; bottom:8px; background:rgba(0,0,0,.7); color:#ffe082; font-weight:800; font-size:.75rem; border-radius:8px; padding:3px 8px; }
    .mm-card .mount-card-header { display:flex; justify-content:space-between; align-items:flex-start; gap:10px; }
    .mm-card .mount-progress { flex:none; font-weight:800; font-size:.8rem; }
    .mm-tt { min-width:0; } .mm-tt h3 { margin:0; } .mm-tt small { display:block; color:#7f8a94; font-size:.7rem; margin-top:1px; }
    .mm-slots { display:flex; gap:10px; flex-wrap:wrap; justify-content:center; background:rgba(0,0,0,.18); border-radius:10px; padding:12px 8px; }
    .mm-slot { position:relative; width:52px; height:52px; border-radius:50%; border:2px solid rgba(255,255,255,.18); background:rgba(0,0,0,.35); display:flex; align-items:center; justify-content:center; }
    .mm-slot img { width:36px; height:36px; object-fit:contain; filter:grayscale(1) brightness(.7) opacity(.5); }
    .mm-slot.met { border-color:#66bb6a; box-shadow:0 0 10px rgba(102,187,106,.45); }
    .mm-slot.met img { filter:none; }
    .mm-slot .mm-g { position:absolute; left:-4px; bottom:-3px; font-size:.62rem; background:#15181c; border-radius:50%; width:18px; height:18px; display:flex; align-items:center; justify-content:center; border:1px solid rgba(255,255,255,.15); }
    .mm-slot .fa-mars { color:#6495ED; } .mm-slot .fa-venus { color:#FF69B4; }
    .mm-slot .mm-ck { position:absolute; right:-4px; top:-4px; color:#66bb6a; background:#15181c; border-radius:50%; font-size:.95rem; }
    .mm-slot .mm-ck.dia { color:#7fe3ff; font-size:.8rem; padding:2px; }
    .mm-bar { height:6px; border-radius:99px; background:rgba(0,0,0,.35); overflow:hidden; }
    .mm-bar i { display:block; height:100%; background:linear-gradient(90deg,#ffb300,#66bb6a); border-radius:99px; }
    .mm-empty { text-align:center; color:#8b94a0; padding:40px 10px; grid-column:1/-1; }
    /* detalhe */
    .mm-modal { max-width:760px !important; width:min(760px, 94vw); padding:0 !important; overflow:hidden; }
    .mm-modal .mm-mhead { position:relative; }
    .mm-modal .mm-mhead img { width:100%; display:block; max-height:340px; object-fit:cover; }
    .mm-modal .mm-mhead .mm-mt { text-align:left; position:absolute; left:0; right:0; bottom:0; padding:30px 18px 12px; background:linear-gradient(transparent, rgba(0,0,0,.88)); }
    .mm-modal .mm-mhead h3 { margin:0; font-size:1.35rem; }
    .mm-modal .mm-mhead small { color:#c2ccd4; }
    .mm-mbody { text-align:left; padding:14px 18px 16px; display:flex; flex-direction:column; gap:12px; max-height:56vh; overflow:auto; }
    .mm-facts { display:flex; flex-wrap:wrap; gap:8px; }
    .mm-fact { background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.1); border-radius:9px; padding:6px 10px; font-size:.78rem; color:#cfd6dd; }
    .mm-fact b { color:#fff; }
    .mm-note { font-size:.76rem; border-radius:9px; padding:8px 11px; }
    .mm-note.ok { background:rgba(102,187,106,.12); border:1px solid rgba(102,187,106,.4); color:#c8e6c9; }
    .mm-note.warn { background:rgba(255,193,7,.08); border:1px solid rgba(255,193,7,.35); color:#ffe082; }
    .mm-note.fix { background:rgba(0,188,212,.08); border:1px solid rgba(0,188,212,.3); color:#b2ebf2; }
    .mm-dts { display:flex; flex-direction:column; gap:8px; }
    .mm-dt { display:flex; gap:12px; align-items:flex-start; background:rgba(0,0,0,.22); border:1px solid rgba(255,255,255,.07); border-radius:10px; padding:9px 11px; }
    .mm-dt.met { border-color:rgba(102,187,106,.45); }
    .mm-dt > img { width:42px; height:42px; object-fit:contain; background:rgba(0,0,0,.3); border-radius:50%; padding:3px; flex:none; }
    .mm-dt.miss > img { filter:grayscale(1) opacity(.55); }
    .mm-dt .mm-dn { font-weight:700; color:#fff; display:flex; gap:7px; align-items:center; }
    .mm-dt .mm-dn .fa-mars { color:#6495ED; } .mm-dt .mm-dn .fa-venus { color:#FF69B4; }
    .mm-dt .mm-dd { font-size:.78rem; color:#a9b4bd; margin-top:3px; line-height:1.45; }
    .mm-medal { display:inline-flex; gap:5px; align-items:center; font-weight:800; }
    .mm-rs { display:flex; flex-wrap:wrap; gap:5px; margin-top:5px; }
    .mm-rs span { font-size:.68rem; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.1); border-radius:99px; padding:2px 8px; color:#cfd6dd; }
    `;
    document.head.appendChild(st);
}

// ------------------------------------------------------------------ tela principal
export function renderMultiMountsView(container) {
    injectStyle(); injectGoalStyle();
    container.innerHTML = '';
    const wrap = document.createElement('div'); wrap.className = 'mm-wrap';
    container.appendChild(wrap);
    if (UI.src == null) UI.src = hasBridge() ? 'save' : 'album';
    if (!hasBridge()) UI.src = 'album';

    const mounts = Object.entries(ALL_MOUNTS());

    const draw = () => {
        if (!wrap.isConnected) return;
        const MD = modes();
        if (!MD.find(x => x.id === UI.mode)) UI.mode = 'any';
        const m = MD.find(x => x.id === UI.mode);
        const inv = inventory();
        const furCount = {};
        const furModes = ['rare', 'super', 'great'];
        if (!useSave() && furModes.includes(UI.mode)) inv.filter(t => t.type === m.type && t.fur).forEach(t => { furCount[t.fur] = (furCount[t.fur] || 0) + 1; });
        if (UI.fur && (useSave() || !furModes.includes(UI.mode))) UI.fur = '';

        const rows = mounts.map(([key, mount]) => {
            const st = checkMountRequirements(mount.animals, UI.mode, UI.fur, inv);
            const met = st.fulfillmentRequirements.filter(r => r.met).length;
            const built = builtOf(mount);
            return { key, mount, st, met, total: mount.animals.length, built, ready: st.isComplete && !built.length };
        });
        const done = rows.filter(r => r.st.isComplete).length;
        const almost = rows.filter(r => !r.st.isComplete && r.total - r.met === 1).length;
        const ready = rows.filter(r => r.ready);
        const builtN = rows.filter(r => r.built.length).length;
        const readyCost = ready.reduce((a, r) => a + (r.mount.price || 0), 0);
        const slotsMet = rows.reduce((a, r) => a + r.met, 0), slotsAll = rows.reduce((a, r) => a + r.total, 0);
        const modeTxt = UI.mode === 'any' ? '' : ` · ${m.label.toLowerCase()}${UI.fur ? ' (' + esc(UI.fur) + ')' : ''}`;

        const q = norm(UI.q);
        let list = rows.filter(r => {
            if (q && !(norm(r.mount.name).includes(q) || norm(r.mount.en).includes(q) || r.mount.animals.some(a => norm(animalName(a.slug)).includes(q)))) return false;
            if (UI.filter === 'done') return r.st.isComplete;
            if (UI.filter === 'ready') return r.ready;
            if (UI.filter === 'built') return r.built.length > 0;
            if (UI.filter === 'progress') return !r.st.isComplete && r.met > 0;
            if (UI.filter === 'almost') return !r.st.isComplete && r.total - r.met === 1;
            if (UI.filter === 'todo') return !r.st.isComplete;
            if (UI.filter === 'new') return !!r.mount.isNew;
            if (UI.filter === 'fixed') return !!r.mount.fixed;
            if (UI.filter === 'goal') return getGoals().some(g => g.mount === r.key);
            return true;
        });
        const byName = (a, b) => a.mount.name.localeCompare(b.mount.name);
        list.sort((a, b) => {
            if (UI.sort === 'progress') return (b.met / b.total) - (a.met / a.total) || byName(a, b);
            if (UI.sort === 'missing') return (a.total - a.met) - (b.total - b.met) || byName(a, b);
            if (UI.sort === 'size') return b.total - a.total || byName(a, b);
            if (UI.sort === 'price_hi') return (b.mount.price || 0) - (a.mount.price || 0) || byName(a, b);
            if (UI.sort === 'price_lo') return (a.mount.price || 0) - (b.mount.price || 0) || byName(a, b);
            return byName(a, b);
        });

        // faixa da fonte dos troféus
        let srcHTML = '';
        if (hasBridge()) {
            const d = SAVE.data;
            let info;
            if (UI.src === 'save') {
                if (SAVE.loading) info = '<i class="fas fa-spinner fa-spin"></i> Lendo as cabanas do save...';
                else if (SAVE.err) info = `<i class="fas fa-triangle-exclamation" style="color:#ffb74d"></i> Não consegui ler o save (${esc(SAVE.err === 'no-folder' ? 'pasta do save não configurada' : SAVE.err === 'no-file' ? 'arquivo trophy_lodges_adf não encontrado' : SAVE.err)}). Usando o álbum.`;
                else if (d) info = `Lido do jogo: <b>${d.trophies.length}</b> troféus em <b>${d.lodges.length}</b> cabanas · <b>${d.hybrids.length}</b> montagens já montadas · ${new Date(SAVE.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
                else info = '...';
            } else info = 'Usando o que você marcou no álbum (pelagens raras, diamantes, super raros e Great Ones).';
            srcHTML = `<div class="mm-src">
                <span class="mm-lbl">Troféus de</span>
                <span class="mm-seg"><button data-src="save" class="${UI.src === 'save' ? 'on' : ''}"><i class="fas fa-house-chimney"></i> Cabanas do jogo</button><button data-src="album" class="${UI.src === 'album' ? 'on' : ''}"><i class="fas fa-book"></i> Meu álbum</button></span>
                <span class="mm-info">${info}</span>
                ${UI.src === 'save' ? '<button class="mm-btn" data-reload><i class="fas fa-rotate"></i> Atualizar</button>' : ''}
            </div>`;
        }

        const chip = (on, attrs, html) => `<button class="mm-chip ${on ? 'on' : ''}" ${attrs}>${html}</button>`;
        const filters = [['all', 'Todas'], ['ready', 'Prontas p/ montar'], ...(useSave() ? [['built', 'Montadas no jogo']] : []), ['almost', 'Falta só 1'], ['progress', 'Em andamento'], ['todo', 'Faltando'], ['goal', '🎯 Com meta'], ['new', 'Novas'], ['fixed', 'Corrigidas']];
        wrap.innerHTML = `
        <div class="mm-hero">
            <div class="mm-hero-main">
                <h2><i class="fas fa-trophy"></i> Montagens Múltiplas</h2>
                <p>${done} de ${rows.length} montagens com todos os animais${modeTxt}. Cada troféu só vale para uma vaga.${useSave() ? ` · ${builtN} já montadas na cabana.` : ''}${ready.length ? ` Montar as ${ready.length} prontas custa ${money(readyCost)}.` : ''}</p>
                <div class="mm-big-bar"><i style="width:${Math.round(slotsMet / Math.max(1, slotsAll) * 100)}%"></i></div>
            </div>
            <div class="mm-stats">
                <div class="mm-stat ready" data-filter="ready"><b>${ready.length}</b><span>Prontas</span></div>
                ${useSave() ? `<div class="mm-stat built" data-filter="built"><b>${builtN}</b><span>Montadas</span></div>` : ''}
                <div class="mm-stat" data-filter="almost"><b>${almost}</b><span>Falta só 1</span></div>
                <div class="mm-stat" data-filter="todo"><b>${rows.length - done}</b><span>Faltando</span></div>
            </div>
        </div>
        ${srcHTML}
        ${goalsStripHTML(saveDia())}
        <div class="mm-bar-ctl">
            <div class="mm-row"><span class="mm-lbl">Montar com</span>${MD.map(x => chip(UI.mode === x.id, `data-mode="${x.id}"`, `<i class="fas ${x.icon}"></i> ${x.label}`)).join('')}</div>
            ${Object.keys(furCount).length ? `<div class="mm-row"><span class="mm-lbl">Pelagem</span>${chip(!UI.fur, 'data-fur=""', 'Qualquer')}${Object.entries(furCount).sort((a, b) => b[1] - a[1]).map(([f, c]) => chip(UI.fur === f, `data-fur="${esc(f)}"`, `${esc(f)} <em>×${c}</em>`)).join('')}</div>` : ''}
            ${UI.mode !== 'any' ? `<div class="mm-hint"><i class="fas fa-circle-info"></i> Neste modo só contam troféus ${useSave() ? (UI.mode === 'diamond' ? 'com medalha de diamante' : 'com medalha de ouro ou diamante') : 'do tipo escolhido'}${UI.fur ? ` com a pelagem <b>${esc(UI.fur)}</b>` : ''}. Uma montagem de 3 animais só fecha com 3 desses troféus dos animais e sexos certos.</div>` : ''}
            <div class="mm-row"><span class="mm-lbl">Mostrar</span>${filters.map(([id, l]) => chip(UI.filter === id, `data-filter="${id}"`, l)).join('')}</div>
            <div class="mm-row">
                <input class="mm-search" id="mm-q" placeholder="Buscar montagem ou animal..." value="${esc(UI.q)}">
                <select class="mm-sort" id="mm-sort">
                    ${[['name', 'Ordem A-Z'], ['progress', 'Mais completas'], ['missing', 'Menos faltando'], ['size', 'Mais animais'], ['price_hi', 'Mais caras'], ['price_lo', 'Mais baratas']].map(([id, l]) => `<option value="${id}" ${UI.sort === id ? 'selected' : ''}>${l}</option>`).join('')}
                </select>
            </div>
        </div>
        <div class="mounts-grid" id="mm-grid"></div>`;

        const grid = wrap.querySelector('#mm-grid');
        if (!list.length) grid.innerHTML = '<div class="mm-empty"><i class="fas fa-magnifying-glass"></i><br>Nenhuma montagem com esse filtro.</div>';
        list.forEach(r => grid.appendChild(createMultiMountCard(r.mount, r.st, () => renderMultiMountDetailModal(r.key), {
            nameOf: animalName, built: r.built, goal: (getGoals().find(g => g.mount === r.key) || {}).label,
            slotTitle: (f) => (f.met ? 'Já tem: ' : 'Falta: ') + animalName(f.requirement.slug) + (f.requirement.gender === 'macho' ? ' (macho)' : ' (fêmea)') + (f.met && f.trophy && f.trophy.score ? ` · ${rankOf(f.trophy.rank).t} ${f.trophy.score}` : ''),
        })));

        wrap.querySelectorAll('[data-src]').forEach(b => b.onclick = async () => { UI.src = b.dataset.src; UI.mode = 'any'; UI.fur = ''; if (UI.filter === 'built') UI.filter = 'all'; draw(); if (UI.src === 'save' && !SAVE.data) { await loadSave(); draw(); } });
        const rl = wrap.querySelector('[data-reload]'); if (rl) rl.onclick = async () => { const p = loadSave(true); draw(); await p; draw(); };
        wrap.querySelectorAll('[data-goal]').forEach(c => c.onclick = () => { const g = getGoals().find(x => x.id === c.dataset.goal); if (g) openGoalEditor(g.mount, g.id, saveDia(), draw); });
        wrap.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { UI.mode = b.dataset.mode; UI.fur = ''; draw(); });
        wrap.querySelectorAll('[data-fur]').forEach(b => b.onclick = () => { UI.fur = b.dataset.fur; draw(); });
        wrap.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { UI.filter = b.dataset.filter; draw(); });
        wrap.querySelector('#mm-sort').onchange = (e) => { UI.sort = e.target.value; draw(); };
        const qi = wrap.querySelector('#mm-q');
        qi.oninput = () => { UI.q = qi.value; const pos = qi.selectionStart; draw(); const n = wrap.querySelector('#mm-q'); n.focus(); n.setSelectionRange(pos, pos); };
    };
    REDRAW = draw;
    draw();
    if (UI.src === 'save' && !SAVE.data) { const p = loadSave(); draw(); p.then(draw); }
}

// ------------------------------------------------------------------ detalhe de uma montagem
function trophyLine(t) {
    if (!t) return '';
    if (t.type === 'Cabana') {
        const rk = rankOf(t.rank);
        const bits = [`<span class="mm-medal" style="color:${rk.c}"><i class="fas ${rk.i}"></i> ${rk.t}</span>`];
        if (t.score) bits.push(`pontuação <b>${t.score}</b>`);
        if (t.weight) bits.push(`${t.weight} kg`);
        if (t.reserveName) bits.push(esc(t.reserveName));
        if (t.lodgeName) bits.push(`cabana “${esc(t.lodgeName)}”`);
        if (t.ts) bits.push(dateBR(t.ts));
        return bits.join(' · ');
    }
    return `<b>${esc(t.type)}</b> · ${esc(t.detail)}`;
}

function renderMultiMountDetailModal(mountKey) {
    const mount = ALL_MOUNTS()[mountKey];
    if (!mount) return;
    const inv = inventory();
    const status = checkMountRequirements(mount.animals, UI.mode, UI.fur, inv);
    const anyStatus = UI.mode === 'any' ? status : checkMountRequirements(mount.animals, 'any', '', inv);
    const m = modes().find(x => x.id === UI.mode) || modes()[0];
    const built = builtOf(mount);
    const met = status.fulfillmentRequirements.filter(r => r.met).length;

    const modal = document.getElementById('form-modal');
    modal.innerHTML = '';
    modal.className = 'modal-overlay form-modal';
    const box = document.createElement('div'); box.className = 'modal-content-box mm-modal';

    const facts = [
        `<span class="mm-fact"><i class="fas fa-coins"></i> Preço no jogo: <b>${money(mount.price)}</b></span>`,
        `<span class="mm-fact"><i class="fas fa-paw"></i> <b>${mount.animals.length}</b> animais</span>`,
        `<span class="mm-fact"><i class="fas fa-list-check"></i> <b>${met}/${mount.animals.length}</b> ${status.isComplete ? '— completa' : 'vagas'}${UI.mode !== 'any' ? ` (${esc(m.label.toLowerCase())})` : ''}</span>`,
    ];
    let notes = '';
    if (built.length) notes += built.map(h => `<div class="mm-note ok"><i class="fas fa-house-chimney"></i> Já montada no jogo${h.lodgeName ? ` na cabana <b>“${esc(h.lodgeName)}”</b>` : ''}${h.ts ? ` em ${dateBR(h.ts)}` : ''}. Animais usados: ${h.animals.map(a => `${esc(animalName((mount.animals.find(x => x.sp === a.sp) || {}).slug || a.sp))} ${a.male ? '♂' : '♀'} <span style="color:${rankOf(a.rank).c}">${rankOf(a.rank).t}</span>${a.score ? ' ' + a.score : ''}`).join(' · ')}</div>`).join('');
    else if (status.isComplete) notes += `<div class="mm-note ok"><i class="fas fa-hammer"></i> Você já tem todos os troféus. Para montar no jogo: cabana de troféus → espaço vazio de montagem múltipla → escolha “${esc(mount.en)}” (custa ${money(mount.price)}).</div>`;
    if (mount.fixed) notes += `<div class="mm-note fix"><i class="fas fa-screwdriver-wrench"></i> Corrigido pelos arquivos do jogo: ${esc(mount.fixed)}.</div>`;
    if (mount.ptProvisorio) notes += `<div class="mm-note warn"><i class="fas fa-language"></i> Nome em português provisório (o jogo em inglês chama de “${esc(mount.en)}”). Se no seu jogo aparecer outro nome, me avise.</div>`;

    box.innerHTML = `
        <div class="mm-mhead">${mount.img ? `<img src="${mount.img}" alt="" onerror="this.remove()">` : ''}
            <div class="mm-mt"><h3><i class="fas fa-trophy"></i> ${esc(mount.name)}${mount.isNew ? ' <span class="mm-b new">Novo</span>' : ''}</h3><small>${esc(mount.en)}</small></div></div>
        <div class="mm-mbody">
            <div class="mm-facts">${facts.join('')}</div>
            ${notes}
            <div class="mm-dts"></div>
        </div>`;
    const dts = box.querySelector('.mm-dts');
    status.fulfillmentRequirements.forEach((f, i) => {
        const req = f.requirement, tr = f.trophy;
        const row = document.createElement('div'); row.className = 'mm-dt ' + (f.met ? 'met' : 'miss');
        row.appendChild(animalIcon(req.slug));
        const body = document.createElement('div'); body.style.flex = '1';
        const sexTxt = req.gender === 'macho' ? 'macho' : 'fêmea';
        let extra;
        if (f.met) extra = `<i class="fas fa-check-circle" style="color:#66bb6a"></i> ${trophyLine(tr)}`;
        else {
            const other = anyStatus.fulfillmentRequirements[i];
            const owned = inv.filter(t => same(t, req)).length;
            const otherSex = inv.filter(t => (t.sp ? t.sp === req.sp : t.slug === req.slug) && t.gender !== req.gender).length;
            const parts = [`<i class="fas fa-times-circle" style="color:#ef5350"></i> Falta${UI.mode !== 'any' ? ` — precisa de ${esc(m.label.replace('Só ', '').toLowerCase())}` : ''}`];
            if (UI.mode !== 'any' && other && other.met) parts.push(`<span style="color:#9aa3ab">(você tem esse animal: ${trophyLine(other.trophy)})</span>`);
            else if (owned && UI.mode === 'any') parts.push(`<span style="color:#9aa3ab">(seus ${owned} troféus desse já estão nas outras vagas)</span>`);
            else if (otherSex) parts.push(`<span style="color:#9aa3ab">(você tem ${otherSex} ${req.gender === 'macho' ? 'fêmea(s)' : 'macho(s)'} desse animal — precisa de ${sexTxt})</span>`);
            const rs = reservesOf(req.slug);
            extra = parts.join(' ') + (rs.length ? `<div class="mm-rs"><span style="background:none;border:0;padding:2px 0;color:#8b94a0">Onde caçar:</span>${rs.map(r => `<span>${esc(r)}</span>`).join('')}</div>` : '');
        }
        body.innerHTML = `<div class="mm-dn"><i class="fas ${req.gender === 'macho' ? 'fa-mars' : 'fa-venus'}"></i>${esc(animalName(req.slug))} <span style="font-weight:400;color:#9aa3ab">(${sexTxt})</span></div><div class="mm-dd">${extra}</div>`;
        row.appendChild(body); dts.appendChild(row);
    });

    const bd = document.createElement('div'); bd.className = 'modal-buttons'; bd.style.padding = '0 18px 16px';
    const cb = document.createElement('button'); cb.className = 'back-button'; cb.textContent = 'Fechar';
    cb.onclick = () => closeModal('form-modal');
    const gb = document.createElement('button'); gb.className = 'mg-add';
    const myGoal = getGoals().find(g => g.mount === mountKey);
    gb.innerHTML = myGoal ? '🎯 Ver minha meta' : '🎯 Criar meta (ex.: só albinos)';
    gb.onclick = () => openGoalEditor(mountKey, myGoal ? myGoal.id : null, saveDia(), () => REDRAW());
    bd.style.display = 'flex'; bd.style.gap = '8px'; bd.style.justifyContent = 'space-between';
    bd.appendChild(cb); bd.appendChild(gb); box.appendChild(bd); modal.appendChild(box);
    modal.style.display = 'flex';
}

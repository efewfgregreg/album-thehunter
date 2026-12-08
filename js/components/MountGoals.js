// METAS de montagem: a pessoa escolhe uma montagem e um "tema" (só diamantes, uma pelagem rara, super raros...)
// e acompanha o que já tem e o que falta. A dificuldade vem das chances de pelagem do jogo.
import { multiMountsGame } from '../../data/multiMountsGame.js';
import { mountFurOdds } from '../../data/mountFurOdds.js';
import { savedData, saveData, closeModal } from '../main.js';
import { animalIcon } from './MultiMountCard.js';
import { slugify } from '../utils.js';
import { items } from '../../data/gameData.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const animalName = (slug) => items.find(i => slugify(i) === slug) || String(slug).replace(/_/g, ' ');
const SX = (g) => (g === 'macho' ? 'm' : 'f');
const SXL = (g) => (g === 'macho' ? 'Macho' : 'Fêmea');
const fmtN = (n) => Math.round(n).toLocaleString('pt-BR');

// ------------------------------------------------------------------ chances
const oddsOf = (req) => mountFurOdds[req.sp] || null;
function fursFor(req) {                      // pelagens raras possíveis para essa espécie + sexo
    const o = oddsOf(req); if (!o) return [];
    return o.furs.filter(f => f[SX(req.gender)]).map(f => ({ k: f.k, pt: f[SX(req.gender)].pt, p: f[SX(req.gender)].p }));
}
export function goFor(req) { const o = oddsOf(req); return req.gender === 'macho' && o && o.go ? o.go : []; }
function diaFor(req) { const o = oddsOf(req); return o ? o.dia[SX(req.gender)] : { ok: false, p: 0 }; }

/** chance de UM abate do animal/sexo certo servir para a vaga */
export function slotChance(req, slot) {
    if (slot.go) return goFor(req).length && (slot.go === 'any' || goFor(req).includes(slot.go)) ? null : 0;
    let p = 1;
    if (slot.fur === 'any') p = fursFor(req).reduce((a, f) => a + f.p, 0);
    else if (slot.fur) { const f = fursFor(req).find(x => x.k === slot.fur); p = f ? f.p : 0; }
    if (slot.dia) { const d = diaFor(req); p *= d.ok ? d.p : 0; }
    return p;
}
export function slotLabel(req, slot) {
    if (slot.go) return slot.go === 'any' ? 'Great One (qualquer pelagem)' : `Great One ${slot.go}`;
    const parts = [];
    if (slot.fur === 'any') parts.push('qualquer pelagem rara');
    else if (slot.fur) { const f = fursFor(req).find(x => x.k === slot.fur); parts.push(f ? f.pt : slot.fur); }
    if (slot.dia) parts.push('diamante');
    return parts.length ? parts.join(' + ') : 'qualquer troféu';
}
export const LEVELS = [
    { max: 300, t: 'Fácil', c: '#66bb6a' }, { max: 1500, t: 'Médio', c: '#ffd54f' }, { max: 6000, t: 'Difícil', c: '#ffa726' },
    { max: 25000, t: 'Muito difícil', c: '#ef5350' }, { max: Infinity, t: 'Lendária', c: '#e040fb' },
];
export const levelOf = (kills) => LEVELS.find(l => kills <= l.max);

// ------------------------------------------------------------------ o que a pessoa já tem
// pelagens raras e super raros vêm do álbum; diamantes do save (se a aba estiver lendo as cabanas) ou do álbum
function units(saveDia) {
    const sd = savedData || {}; const U = [];
    const split = (k) => { const m = String(k).match(/^(Macho|Fêmea|Femea)\s+(.*)$/i); return m ? { g: /^m/i.test(m[1]) ? 'macho' : 'femea', fur: m[2].trim() } : null; };
    for (const slug in (sd.pelagens || {})) for (const k in sd.pelagens[slug]) if (sd.pelagens[slug][k] === true) { const s = split(k); if (s) U.push({ slug, g: s.g, fur: s.fur, rare: true, dia: false, src: 'Pelagem rara' }); }
    for (const slug in (sd.super_raros || {})) for (const k in sd.super_raros[slug]) if (sd.super_raros[slug][k] === true) { const s = split(k); if (s) U.push({ slug, g: s.g, fur: s.fur, rare: true, dia: true, src: 'Super raro' }); }
    for (const slug in (sd.greats || {})) {
        const G = sd.greats[slug] || {}; const seen = new Set(); const byFur = {};
        const add = (t, fur) => { const id = t && t.id; if (id && seen.has(id)) return; if (id) seen.add(id); byFur[fur] = (byFur[fur] || 0) + 1; U.push({ slug, g: 'macho', fur, go: true, rare: false, dia: false, src: 'Great One' }); };
        for (const fur in (G.furs || {})) ((G.furs[fur] || {}).trophies || []).forEach(t => add(t, fur));
        (G.trophies || []).forEach(t => add(t, t.furName || ''));
        ((sd.greatOnes || {})[slug] || []).forEach(fur => { if (!byFur[fur]) add(null, fur); });
    }
    if (saveDia) saveDia.forEach(t => U.push({ sp: t.sp, g: t.gender, fur: '', rare: false, dia: t.rank === 0, src: t.rank === 0 ? `Diamante no save (${t.score})` : `Troféu no save (${t.score})` }));
    else for (const slug in (sd.diamantes || {})) (sd.diamantes[slug] || []).forEach(t => { const s = split(t.type || ''); U.push({ slug, g: s ? s.g : 'macho', fur: s ? s.fur : '', rare: false, dia: true, src: `Diamante (${t.score})` }); });
    return U;
}
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
function fits(u, req, slot) {
    if (u.g !== req.gender) return false;
    const plain = !slot.go && !slot.dia && !slot.fur;
    if (!plain && !!slot.go !== !!u.go) return false;
    if (slot.go) return u.go && u.slug === req.slug && (slot.go === 'any' || norm(u.fur) === norm(slot.go));
    if (u.sp ? u.sp !== req.sp : u.slug !== req.slug) return false;
    if (slot.dia && !u.dia) return false;
    if (slot.fur === 'any' && !u.rare) return false;
    if (slot.fur && slot.fur !== 'any') { const f = fursFor(req).find(x => x.k === slot.fur); if (!f || norm(u.fur) !== norm(f.pt)) return false; }
    return true;
}

/** avalia uma meta: cada troféu só vale uma vez; vagas mais exigentes são preenchidas primeiro */
export function evalGoal(goal, saveDia) {
    const mount = multiMountsGame[goal.mount]; if (!mount) return null;
    const pool = units(saveDia);
    const rows = mount.animals.map((req, i) => { const slot = goal.slots[i] || { fur: null, dia: false }; return { i, req, slot, p: slotChance(req, slot), met: false, unit: null }; });
    const order = [...rows].sort((a, b) => (a.p === null ? -1 : a.p) - (b.p === null ? -1 : b.p));
    for (const r of order) { const k = pool.findIndex(u => fits(u, r.req, r.slot)); if (k >= 0) { r.met = true; r.unit = pool[k]; pool.splice(k, 1); } }
    const impossible = rows.filter(r => r.p !== null && r.p <= 0);
    const kills = rows.filter(r => !r.met && r.p > 0).reduce((a, r) => a + 1 / r.p, 0);
    const killsAll = rows.filter(r => r.p > 0).reduce((a, r) => a + 1 / r.p, 0);
    const goSlots = rows.filter(r => r.p === null), goMiss = goSlots.filter(r => !r.met).length;
    const level = goSlots.length ? LEVELS[LEVELS.length - 1] : levelOf(killsAll);
    return { mount, rows, met: rows.filter(r => r.met).length, total: rows.length, impossible, kills, killsAll, goSlots: goSlots.length, goMiss, level, done: rows.every(r => r.met) };
}

// ------------------------------------------------------------------ guardar
export const getGoals = () => (Array.isArray(savedData && savedData.metasMontagens) ? savedData.metasMontagens : []);
async function putGoals(list) {
    const nd = { ...(savedData || {}), metasMontagens: list };
    try { await saveData(nd); } catch (e) { console.error(e); }
    if (savedData) savedData.metasMontagens = list;           // se não estiver logado, fica pelo menos nesta sessão
}

// ------------------------------------------------------------------ temas prontos
export function themeOptions(mount) {
    const cnt = {};
    mount.animals.forEach(req => fursFor(req).forEach(f => { cnt[f.k] = cnt[f.k] || { k: f.k, pt: f.pt, n: 0 }; cnt[f.k].n++; }));
    return Object.values(cnt).sort((a, b) => b.n - a.n || a.pt.localeCompare(b.pt));
}
export function applyTheme(mount, theme, fur) {
    return mount.animals.map(req => {
        const has = fur && fursFor(req).some(f => f.k === fur);
        const dOk = diaFor(req).ok;
        if (theme === 'go') return goFor(req).length ? { fur: null, dia: false, go: 'any' } : { fur: null, dia: false };
        if (theme === 'dia') return { fur: null, dia: dOk };
        if (theme === 'any') return { fur: 'any', dia: false };
        if (theme === 'fur') return { fur: has ? fur : 'any', dia: false };
        if (theme === 'super') return { fur: has ? fur : 'any', dia: dOk };
        return { fur: null, dia: false };
    });
}

// ------------------------------------------------------------------ estilos
export function injectGoalStyle() {
    if (document.getElementById('mg-style')) return;
    const st = document.createElement('style'); st.id = 'mg-style';
    st.textContent = `
    .mg-strip { display:flex; flex-direction:column; gap:10px; background:linear-gradient(135deg, rgba(224,64,251,.08), rgba(255,193,7,.06)); border:1px solid rgba(224,64,251,.25); border-radius:14px; padding:14px; }
    .mg-strip h3 { margin:0; font-size:1rem; letter-spacing:1px; display:flex; gap:8px; align-items:center; }
    .mg-strip h3 small { font-weight:400; color:#9aa3ab; font-size:.75rem; letter-spacing:0; }
    .mg-list { display:grid; grid-template-columns:repeat(auto-fill, minmax(300px, 1fr)); gap:10px; }
    .mg-card { display:flex; gap:10px; background:rgba(0,0,0,.3); border:1px solid rgba(255,255,255,.08); border-radius:12px; padding:8px; cursor:pointer; transition:border-color .15s; text-align:left; }
    .mg-card:hover { border-color:#e040fb; }
    .mg-card.done { border-color:rgba(102,187,106,.6); }
    .mg-card > img { width:92px; height:64px; object-fit:cover; border-radius:8px; flex:none; }
    .mg-card .mg-b { flex:1; min-width:0; display:flex; flex-direction:column; gap:4px; }
    .mg-card b { color:#fff; font-size:.88rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .mg-card .mg-th { font-size:.72rem; color:#cfa8ff; }
    .mg-lv { font-size:.62rem; font-weight:800; letter-spacing:.6px; text-transform:uppercase; border-radius:99px; padding:2px 8px; border:1px solid currentColor; display:inline-block; }
    .mg-dots { display:flex; gap:4px; flex-wrap:wrap; }
    .mg-dot { width:24px; height:24px; border-radius:50%; background:rgba(0,0,0,.4); border:2px solid rgba(255,255,255,.15); display:flex; align-items:center; justify-content:center; }
    .mg-dot img { width:17px; height:17px; object-fit:contain; filter:grayscale(1) opacity(.45); }
    .mg-dot.met { border-color:#66bb6a; } .mg-dot.met img { filter:none; } .mg-dot.imp { border-color:#ef5350; }
    .mg-add { background:linear-gradient(135deg,#e040fb,#7c4dff); color:#fff; border:0; border-radius:9px; padding:9px 14px; font:inherit; font-weight:800; cursor:pointer; display:inline-flex; gap:8px; align-items:center; }
    .mg-ed { display:flex; flex-direction:column; gap:10px; }
    .mg-ed .mg-themes { display:flex; flex-wrap:wrap; gap:7px; }
    .mg-ed select { background:rgba(0,0,0,.4); border:1px solid rgba(255,255,255,.15); color:#fff; border-radius:8px; padding:6px 9px; font:inherit; font-size:.8rem; }
    .mg-ed label.mg-ck { display:inline-flex; gap:6px; align-items:center; font-size:.78rem; color:#cfd6dd; cursor:pointer; }
    .mg-sl { display:flex; gap:10px; align-items:center; background:rgba(0,0,0,.22); border:1px solid rgba(255,255,255,.07); border-radius:10px; padding:8px 10px; }
    .mg-sl.met { border-color:rgba(102,187,106,.5); } .mg-sl.imp { border-color:rgba(239,83,80,.6); }
    .mg-sl > img { width:38px; height:38px; object-fit:contain; background:rgba(0,0,0,.3); border-radius:50%; padding:3px; flex:none; }
    .mg-sl.miss > img { filter:grayscale(1) opacity(.6); }
    .mg-sl .mg-sb { flex:1; min-width:0; }
    .mg-sl .mg-sn { font-weight:700; color:#fff; font-size:.85rem; }
    .mg-sl .mg-sd { font-size:.74rem; color:#a9b4bd; margin-top:2px; }
    .mg-sl .mg-ctl { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
    .mg-sum { display:flex; flex-wrap:wrap; gap:8px; align-items:center; font-size:.8rem; color:#cfd6dd; }
    .mg-sum .mm-fact { font-size:.76rem; }
    `;
    document.head.appendChild(st);
}

// ------------------------------------------------------------------ faixa "Minhas metas" (na tela principal)
export function goalsStripHTML(saveDia) {
    const goals = getGoals();
    const cards = goals.map(g => {
        const e = evalGoal(g, saveDia); if (!e) return '';
        const lv = e.level;
        return `<div class="mg-card ${e.done ? 'done' : ''}" data-goal="${esc(g.id)}">
            <img src="${esc(e.mount.img)}" alt="" onerror="this.style.display='none'">
            <div class="mg-b"><b>${esc(e.mount.name)}</b>
                <span class="mg-th">${esc(g.label || '')}</span>
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span class="mg-lv" style="color:${lv.c}">${lv.t}</span><span style="font-size:.74rem;color:#cfd6dd">${e.done ? '✔ completa' : `${e.met}/${e.total}${e.kills ? ` · faltam ≈ ${fmtN(e.kills)} abates` : ''}${e.goMiss ? ` · ${e.goMiss} Great One` : ''}`}</span></div>
                <div class="mg-dots">${e.rows.map(r => `<span class="mg-dot ${r.met ? 'met' : (r.p <= 0 ? 'imp' : '')}" title="${esc(animalName(r.req.slug))} ${r.req.gender === 'macho' ? '♂' : '♀'} — ${esc(slotLabel(r.req, r.slot))}"><img src="animais/${esc(r.req.slug)}.webp" onerror="this.onerror=null;this.src='animais/${esc(r.req.slug)}.png'"></span>`).join('')}</div>
            </div></div>`;
    }).join('');
    return `<div class="mg-strip"><h3>🎯 Minhas metas <small>${goals.length ? 'Clique numa meta para ver o que falta ou editar.' : 'Abra uma montagem e toque em “Criar meta” — ex.: Ganha-pão só de albinos.'}</small></h3>${goals.length ? `<div class="mg-list">${cards}</div>` : ''}</div>`;
}

// ------------------------------------------------------------------ editor de meta (modal)
export function openGoalEditor(mountKey, goalId, saveDia, onDone) {
    injectGoalStyle();
    const mount = multiMountsGame[mountKey]; if (!mount) return;
    const old = goalId ? getGoals().find(g => g.id === goalId) : null;
    const themes = themeOptions(mount);
    const st = old ? { theme: old.theme || 'custom', fur: old.fur || '', slots: old.slots.map(s => ({ ...s })) }
                   : { theme: 'fur', fur: themes[0] ? themes[0].k : '', slots: null };
    if (!st.slots) st.slots = applyTheme(mount, themes.length ? 'fur' : 'dia', st.fur);
    if (!themes.length && !old) st.theme = 'dia';

    const modal = document.getElementById('form-modal');
    modal.className = 'modal-overlay form-modal';
    const box = document.createElement('div'); box.className = 'modal-content-box mm-modal';
    modal.innerHTML = ''; modal.appendChild(box); modal.style.display = 'flex';

    const label = () => {
        const f = themes.find(t => t.k === st.fur);
        if (st.theme === 'go') return 'Great Ones';
        if (st.theme === 'dia') return 'Só diamantes';
        if (st.theme === 'any') return 'Qualquer pelagem rara';
        if (st.theme === 'fur') return `Tema ${f ? f.pt : ''}`.trim();
        if (st.theme === 'super') return `Super raros ${f ? f.pt : ''}`.trim();
        return 'Personalizada';
    };
    const draw = () => {
        const goal = { mount: mountKey, slots: st.slots };
        const e = evalGoal(goal, saveDia);
        const lv = e.level;
        const chip = (id, txt) => `<button class="mm-chip ${st.theme === id ? 'on' : ''}" data-th="${id}">${txt}</button>`;
        box.innerHTML = `
        <div class="mm-mhead"><img src="${esc(mount.img)}" alt="" onerror="this.remove()" style="max-height:200px">
            <div class="mm-mt"><h3>🎯 Meta: ${esc(mount.name)}</h3><small>${esc(mount.en)}</small></div></div>
        <div class="mm-mbody mg-ed">
            <div class="mm-row"><span class="mm-lbl">Tema</span>
                ${themes.length ? chip('fur', 'Uma pelagem rara') : ''}${chip('dia', 'Só diamantes')}${themes.length ? chip('super', 'Super raros (rara + diamante)') + chip('any', 'Qualquer rara') : ''}${mount.animals.some(r => goFor(r).length) ? chip('go', '👑 Great Ones') : ''}${chip('custom', 'Personalizada')}</div>
            ${(st.theme === 'fur' || st.theme === 'super') && themes.length ? `<div class="mm-row"><span class="mm-lbl">Pelagem</span><select data-fur>${themes.map(t => `<option value="${esc(t.k)}" ${t.k === st.fur ? 'selected' : ''}>${esc(t.pt)}${t.n < mount.animals.length ? ` (existe em ${t.n} de ${mount.animals.length})` : ''}</option>`).join('')}</select></div>` : ''}
            <div class="mg-sum">
                <span class="mg-lv" style="color:${lv.c};font-size:.75rem;padding:4px 10px">${lv.t}</span>
                ${e.killsAll ? `<span class="mm-fact">≈ <b>${fmtN(e.killsAll)}</b> abates no total</span>` : ''}
                ${e.goSlots ? `<span class="mm-fact">👑 <b>${e.goSlots}</b> Great One${e.goSlots > 1 ? 's' : ''} (sem chance fixa: depende do grind)</span>` : ''}
                <span class="mm-fact">Você tem <b>${e.met}/${e.total}</b>${e.done ? ' — completa!' : `${e.kills ? ` · faltam ≈ <b>${fmtN(e.kills)}</b> abates` : ''}${e.goMiss ? ` · faltam <b>${e.goMiss}</b> Great One` : ''}`}</span>
            </div>
            ${e.impossible.length ? `<div class="mm-note warn">⚠ ${e.impossible.length} vaga(s) impossível(is) assim: ${e.impossible.map(r => `${esc(animalName(r.req.slug))} ${r.req.gender === 'macho' ? '♂' : '♀'} — ${r.slot.go ? 'não existe Great One dessa pelagem/animal/sexo' : (r.slot.dia && !diaFor(r.req).ok ? 'esse sexo não chega a diamante' : 'essa pelagem não existe para esse animal/sexo')}`).join('; ')}. Ajuste a vaga abaixo.</div>` : ''}
            <div class="mg-slots"></div>
            <div class="mm-note fix" style="font-size:.72rem">“≈ abates” = quantos animais <b>daquela espécie e sexo</b> você precisa abater, em média, para sair um assim (chance de pelagem do jogo). Great One não tem chance fixa (depende do grind e do abate de animais do nível certo). A parte de diamante é uma <b>estimativa</b> (não achei no jogo a chance exata de nascer diamante). Pelagens, super raros e Great Ones contam pelo que está marcado no álbum; diamantes pelo save quando a aba está lendo as cabanas.</div>
            <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
                ${old ? '<button class="mm-btn" data-del style="border-color:rgba(239,83,80,.6);color:#ef9a9a">Excluir meta</button>' : ''}
                <button class="mm-btn" data-cancel>Cancelar</button>
                <button class="mg-add" data-save>${old ? 'Salvar meta' : 'Criar meta'}</button>
            </div>
        </div>`;
        const list = box.querySelector('.mg-slots'); list.style.cssText = 'display:flex;flex-direction:column;gap:7px';
        e.rows.forEach(r => {
            const fs = fursFor(r.req), d = diaFor(r.req);
            const el = document.createElement('div');
            el.className = 'mg-sl ' + (r.met ? 'met' : (r.p <= 0 ? 'imp' : 'miss'));
            el.appendChild(animalIcon(r.req.slug));
            const b = document.createElement('div'); b.className = 'mg-sb';
            const odds = r.p === null ? 'Great One (depende do grind)' : (r.p > 0 ? `1 em ${fmtN(1 / r.p)}` : 'impossível');
            const gos = goFor(r.req);
            b.innerHTML = `<div class="mg-sn">${esc(animalName(r.req.slug))} <span style="color:${r.req.gender === 'macho' ? '#6495ED' : '#FF69B4'}">${r.req.gender === 'macho' ? '♂ macho' : '♀ fêmea'}</span></div>
                <div class="mg-sd">${r.met ? `✔ Você tem: ${esc(r.unit.src)}${r.unit.fur ? ' — ' + esc(r.unit.fur) : ''}` : `✖ Falta: ${esc(slotLabel(r.req, r.slot))}${e.rows.some(o => o !== r && o.met && o.req.sp === r.req.sp && o.req.gender === r.req.gender && o.slot.fur === r.slot.fur && o.slot.fur && o.slot.fur !== 'any') ? ' (o álbum marca só 1 por pelagem — o 2º confira no jogo)' : ''}${!r.slot.go && !r.slot.dia && !r.slot.fur && !saveDia ? ' (o álbum não guarda troféus comuns — no app, use “Cabanas do jogo”)' : ''}`} · chance ${odds}</div>
                <div class="mg-ctl" style="margin-top:5px">
                    ${gos.length ? `<select data-sg="${r.i}"><option value="">Sem Great One</option><option value="any" ${r.slot.go === 'any' ? 'selected' : ''}>👑 Great One (qualquer)</option>${gos.map(g => `<option value="${esc(g)}" ${r.slot.go === g ? 'selected' : ''}>👑 ${esc(g)}</option>`).join('')}</select>` : ''}
                    <select data-sf="${r.i}" ${r.slot.go ? 'disabled' : ''}><option value="">Qualquer pelagem</option>${fs.length ? `<option value="any" ${r.slot.fur === 'any' ? 'selected' : ''}>Qualquer rara</option>` : ''}${fs.map(f => `<option value="${esc(f.k)}" ${r.slot.fur === f.k ? 'selected' : ''}>${esc(f.pt)} (1 em ${fmtN(1 / f.p)})</option>`).join('')}</select>
                    <label class="mg-ck" title="${d.ok ? '' : 'esse sexo não chega a diamante neste animal'}"><input type="checkbox" data-sd="${r.i}" ${r.slot.dia ? 'checked' : ''} ${(!d.ok && !r.slot.dia) || r.slot.go ? 'disabled' : ''}> Diamante${d.ok ? '' : ' (não existe)'}</label>
                </div>`;
            el.appendChild(b); list.appendChild(el);
        });
        box.querySelectorAll('[data-th]').forEach(x => x.onclick = () => { st.theme = x.dataset.th; if (st.theme !== 'custom') st.slots = applyTheme(mount, st.theme, st.fur); draw(); });
        const fsel = box.querySelector('[data-fur]'); if (fsel) fsel.onchange = () => { st.fur = fsel.value; st.slots = applyTheme(mount, st.theme, st.fur); draw(); };
        box.querySelectorAll('[data-sf]').forEach(x => x.onchange = () => { st.slots[+x.dataset.sf].fur = x.value || null; st.theme = 'custom'; draw(); });
        box.querySelectorAll('[data-sg]').forEach(x => x.onchange = () => { const sl = st.slots[+x.dataset.sg]; sl.go = x.value || null; if (sl.go) { sl.fur = null; sl.dia = false; } st.theme = 'custom'; draw(); });
        box.querySelectorAll('[data-sd]').forEach(x => x.onchange = () => { st.slots[+x.dataset.sd].dia = x.checked; st.theme = 'custom'; draw(); });
        box.querySelector('[data-cancel]').onclick = () => closeModal('form-modal');
        const del = box.querySelector('[data-del]');
        if (del) del.onclick = async () => { await putGoals(getGoals().filter(g => g.id !== goalId)); closeModal('form-modal'); onDone && onDone(); };
        box.querySelector('[data-save]').onclick = async () => {
            const g = { id: old ? old.id : 'm' + Date.now().toString(36), mount: mountKey, theme: st.theme, fur: st.fur, label: label(), slots: st.slots.map(s => ({ fur: s.fur || null, dia: !!s.dia, go: s.go || null })), ts: old ? old.ts : Date.now() };
            const list2 = getGoals().filter(x => x.id !== g.id); list2.unshift(g);
            await putGoals(list2); closeModal('form-modal'); onDone && onDone();
        };
    };
    draw();
}

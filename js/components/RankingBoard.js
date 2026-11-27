// Arquivo: js/components/RankingBoard.js
// Ranking Global de caçadores: participação opcional, filtros (pontuação, great, super, raras, diamantes, conquistas, completistas)
// e perfil público clicável (o que a pessoa tem marcado no álbum).
import { RANKS, animalName } from '../scoring/scoreEngine.js';
import { chainImg, animalImgSrcs, furImgSrcs } from '../scoring/careerStats.js';
import { injectRankStyles } from '../views/rankStyles.js';
import { fetchRanking, fetchProfile, publishProfile, leaveRanking, isOptedIn, getNick, defaultNick } from '../services/rankingService.js';

const RK = Object.fromEntries(RANKS.map((r) => [r.key, r]));
const fmt = (n) => (Number(n) || 0).toLocaleString('pt-BR');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SORTS = [
    { key: 'score',   label: 'Pontuação',   icon: 'fa-ranking-star', val: (r) => r.score,   unit: 'pts' },
    { key: 'greats',  label: 'Great Ones',  icon: 'fa-dragon',       val: (r) => r.greats,  unit: 'great ones' },
    { key: 'supers',  label: 'Super Raros', icon: 'fa-crown',        val: (r) => r.supers,  unit: 'super raros' },
    { key: 'rares',   label: 'Raras',       icon: 'fa-paw',          val: (r) => r.rares,   unit: 'raras' },
    { key: 'diamonds',label: 'Diamantes',   icon: 'fa-gem',          val: (r) => r.diamonds,unit: 'diamantes' },
    { key: 'ach',     label: 'Conquistas',  icon: 'fa-medal',        val: (r) => r.ach,     unit: 'conquistas' },
    { key: 'kills',   label: 'Abates',      icon: 'fa-crosshairs',   val: (r) => r.kills,   unit: 'abates' },
];
const DONE = [
    { key: 'doneDiamonds', label: '100% Diamantes' },
    { key: 'doneRares',    label: '100% Raras' },
    { key: 'doneSupers',   label: '100% Super Raros' },
    { key: 'doneGreats',   label: '100% Great Ones' },
];

export function renderRankingBoard(container, { savedData, saveData, user }) {
    injectRankStyles();
    container.innerHTML = '';
    const state = { sort: 'score', done: null, q: '', rows: null, busy: false };

    const join = document.createElement('div');
    join.className = 'rk-glass rb-join';
    container.appendChild(join);
    const filters = document.createElement('div');
    filters.className = 'rb-filters';
    container.appendChild(filters);
    const list = document.createElement('div');
    list.className = 'rb-list';
    container.appendChild(list);
    const foot = document.createElement('p');
    foot.className = 'rb-note';
    foot.textContent = 'O ranking mostra só o que o jogador escolheu publicar: apelido, pontuação e os troféus marcados no álbum. E-mail nunca é exibido.';
    container.appendChild(foot);

    // ---------- entrar / sair / apelido
    const drawJoin = () => {
        if (isOptedIn(savedData)) {
            join.innerHTML = `
                <div class="rb-me"><i class="fa-solid fa-circle-check" style="color:#4caf50;font-size:1.4rem"></i>
                    <div><b>Você está no ranking como “${esc(getNick(savedData))}”</b><br><span>Sua pontuação é atualizada sozinha a cada vez que o álbum salva.</span></div></div>
                <div class="act">
                    <button class="rb-btn ghost" id="rb-nick">Mudar apelido</button>
                    <button class="rb-btn ghost" id="rb-sync">Atualizar agora</button>
                    <button class="rb-btn danger" id="rb-leave">Sair do ranking</button>
                </div>`;
        } else {
            join.innerHTML = `
                <div><h3><i class="fa-solid fa-ranking-star" style="color:var(--primary-color,#00bcd4);margin-right:8px"></i>Entre no Ranking Global</h3>
                    <p>Compare sua coleção com a de outros caçadores. Os outros jogadores poderão ver sua pontuação e o que você tem no álbum (Great Ones, raros, super raros e diamantes). Você pode sair a qualquer momento.</p></div>
                <div class="act"><input class="rk-search" id="rb-nick-in" maxlength="20" placeholder="Seu apelido" value="${esc(defaultNick(user))}" style="width:180px">
                    <button class="rb-btn" id="rb-join">Participar</button></div>`;
        }
    };

    const askNick = (current) => {
        const v = window.prompt('Escolha seu apelido no ranking (até 20 caracteres):', current || '');
        return v == null ? null : v.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 20);
    };
    const setBusy = (b) => join.querySelectorAll('button').forEach((x) => { x.disabled = b; });
    const commit = async (patch) => {
        const next = { ...savedData, ranking: { ...(savedData.ranking || {}), ...patch } };
        await saveData(next);
        Object.assign(savedData, next);
    };
    const handle = async (fn, okMsg) => {
        setBusy(true);
        try { await fn(); if (okMsg) toast(okMsg); }
        catch (e) {
            console.error('[Ranking]', e);
            const perm = e && (e.code === 'permission-denied');
            toast(perm ? 'O Firebase recusou a gravação. Falta publicar as regras do ranking (veja o passo a passo).' : 'Não foi possível falar com o ranking agora. Tente de novo.');
        }
        setBusy(false);
    };

    join.addEventListener('click', (e) => {
        const id = e.target.closest('button')?.id;
        if (!id) return;
        if (id === 'rb-join') {
            const nick = (join.querySelector('#rb-nick-in').value || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 20);
            if (nick.length < 2) { toast('Escolha um apelido com pelo menos 2 letras.'); return; }
            handle(async () => {
                await commit({ optIn: true, nick });
                await publishProfile(user, savedData);
                drawJoin(); await load(true);
            }, 'Você entrou no ranking!');
        } else if (id === 'rb-nick') {
            const nick = askNick(getNick(savedData));
            if (!nick || nick.length < 2) return;
            handle(async () => { await commit({ nick }); await publishProfile(user, savedData); drawJoin(); await load(true); }, 'Apelido atualizado.');
        } else if (id === 'rb-sync') {
            handle(async () => { await publishProfile(user, savedData); await load(true); }, 'Pontuação atualizada.');
        } else if (id === 'rb-leave') {
            if (!window.confirm('Sair do ranking? Seu perfil público será apagado (o álbum continua intacto).')) return;
            handle(async () => { await leaveRanking(user); await commit({ optIn: false }); drawJoin(); await load(true); }, 'Você saiu do ranking.');
        }
    });

    // ---------- filtros
    const drawFilters = () => {
        filters.innerHTML = `<span class="lab">Ordenar por</span>` + SORTS.map((s) =>
            `<button class="rk-fc ${state.sort === s.key && !state.done ? 'on' : ''}" data-sort="${s.key}"><i class="fa-solid ${s.icon}"></i>${s.label}</button>`).join('')
            + `<span class="sep"></span><span class="lab">Completistas</span>` + DONE.map((s) =>
            `<button class="rk-fc ${state.done === s.key ? 'on' : ''}" data-done="${s.key}">${s.label}</button>`).join('')
            + `<input class="rk-search" id="rb-q" placeholder="Buscar caçador…" style="margin-left:auto;width:190px" value="${esc(state.q)}">`;
    };
    filters.addEventListener('click', (e) => {
        const b = e.target.closest('.rk-fc'); if (!b) return;
        if (b.dataset.sort) { state.sort = b.dataset.sort; state.done = null; }
        else if (b.dataset.done) { state.done = state.done === b.dataset.done ? null : b.dataset.done; if (state.done) state.sort = 'score'; }
        drawFilters(); drawList();
    });
    filters.addEventListener('input', (e) => { if (e.target.id === 'rb-q') { state.q = e.target.value; drawList(); } });

    // ---------- lista
    const drawList = () => {
        if (state.rows === null) { list.innerHTML = '<div class="rk-empty"><i class="fa-solid fa-spinner fa-spin"></i> Carregando ranking…</div>'; return; }
        if (state.rows === false) { list.innerHTML = '<div class="rk-empty">Não foi possível carregar o ranking. Verifique a conexão e as regras do Firebase.</div>'; return; }
        const sort = SORTS.find((s) => s.key === state.sort) || SORTS[0];
        let rows = state.rows.filter((r) => !state.done || r[state.done]);
        rows = [...rows].sort((a, b) => sort.val(b) - sort.val(a) || b.score - a.score);
        const withPos = rows.map((r, i) => ({ ...r, pos: i + 1 }));
        const q = state.q.trim().toLowerCase();
        const shown = q ? withPos.filter((r) => (r.name || '').toLowerCase().includes(q)) : withPos;
        if (!shown.length) { list.innerHTML = '<div class="rk-empty">Ninguém por aqui ainda. Seja o primeiro!</div>'; return; }
        list.innerHTML = shown.map((r) => {
            const rk = RK[r.rank] || RANKS[0];
            const me = user && r.uid === user.uid;
            const medal = r.pos <= 3 ? ` p${r.pos}` : '';
            const medalIcon = r.pos === 1 ? '<i class="fa-solid fa-crown"></i>' : r.pos;
            return `<div class="rb-row${me ? ' me' : ''}${medal}" data-uid="${esc(r.uid)}" style="--rc:${rk.color}">
                <div class="rb-pos">${medalIcon}</div>
                <div class="rb-em"><i class="fa-solid ${rk.icon}"></i></div>
                <div><div class="rb-nm">${esc(r.name)}${me ? '<span class="you">VOCÊ</span>' : ''}</div>
                    <div class="rb-rk">${rk.title}</div>
                    <div class="rb-mini">
                        <span style="--c:#ffd700"><i class="fa-solid fa-dragon"></i>${fmt(r.greats)}</span>
                        <span style="--c:#d500f9"><i class="fa-solid fa-crown"></i>${fmt(r.supers)}</span>
                        <span style="--c:#ff9800"><i class="fa-solid fa-paw"></i>${fmt(r.rares)}</span>
                        <span style="--c:#00bcd4"><i class="fa-solid fa-gem"></i>${fmt(r.diamonds)}</span>
                        <span style="--c:#ffb300"><i class="fa-solid fa-medal"></i>${fmt(r.ach)}</span>
                    </div></div>
                <div class="rb-val"><b>${fmt(sort.val(r))}</b><small>${sort.unit}</small>
                    <div class="rb-badges">${r.doneDiamonds ? '<i class="fa-solid fa-gem" style="color:#00bcd4" title="Todos os diamantes"></i>' : ''}${r.doneRares ? '<i class="fa-solid fa-paw" style="color:#ff9800" title="Todas as raras"></i>' : ''}${r.doneSupers ? '<i class="fa-solid fa-crown" style="color:#d500f9" title="Todos os super raros"></i>' : ''}${r.doneGreats ? '<i class="fa-solid fa-dragon" style="color:#ffd700" title="Todos os Great Ones"></i>' : ''}</div></div>
            </div>`;
        }).join('');
    };
    list.addEventListener('click', (e) => {
        const row = e.target.closest('.rb-row'); if (!row) return;
        openProfile(row.dataset.uid, savedData, user);
    });

    const load = async (force) => {
        try { state.rows = await fetchRanking(force); }
        catch (e) { console.warn('[Ranking] leitura falhou', e); state.rows = false; }
        drawList();
    };

    drawJoin(); drawFilters(); drawList(); load(false);
}

// ---------------------------------------------------------------------------------------- perfil público
function toast(msg) {
    const t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:30px;transform:translateX(-50%);z-index:100001;background:#15181c;color:#fff;padding:12px 20px;border-radius:12px;border:1px solid rgba(255,255,255,.15);box-shadow:0 10px 30px rgba(0,0,0,.6);font:700 .85rem Nunito,sans-serif;max-width:90vw;text-align:center';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3800);
}

export async function openProfile(uid, myData, user) {
    injectRankStyles();
    const ov = document.createElement('div');
    ov.className = 'rb-ov';
    ov.innerHTML = '<div class="rb-md"><button class="rb-x" aria-label="Fechar"><i class="fa-solid fa-xmark"></i></button><div class="rk-empty" style="padding:60px"><i class="fa-solid fa-spinner fa-spin"></i> Abrindo perfil…</div></div>';
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('.rb-x')) close(); });

    let p = null;
    try { p = await fetchProfile(uid); } catch (e) { console.warn(e); }
    const md = ov.querySelector('.rb-md');
    if (!p) { md.innerHTML = '<button class="rb-x"><i class="fa-solid fa-xmark"></i></button><div class="rk-empty" style="padding:60px">Perfil indisponível.</div>'; return; }

    const rk = RK[p.rank] || RANKS[0];
    const A = p.album || { d: {}, r: {}, s: {}, g: {}, go: [] };
    const me = user && uid === user.uid;
    const prog = [
        ['Diamantes', p.diamonds, p.totD, '#00bcd4'], ['Raras', p.rares, p.totR, '#ff9800'],
        ['Great Ones', p.greats, p.totG, '#ffd700'], ['Super Raros', p.supers, p.totS, '#d500f9'],
    ];
    md.innerHTML = `
        <button class="rb-x" aria-label="Fechar"><i class="fa-solid fa-xmark"></i></button>
        <div class="rb-mh" style="--rc:${rk.color}">
            <div class="rb-em"><i class="fa-solid ${rk.icon}"></i></div>
            <div style="position:relative"><h2>${esc(p.name)}${me ? ' <span class="rb-nm"><span class="you">VOCÊ</span></span>' : ''}</h2>
                <div class="rb-rk" style="font-size:.78rem">${rk.title} · ${p.pct}% do álbum</div>
                <div class="rk-score" style="--rc:${rk.color}"><b>${fmt(p.score)}</b><span>PONTOS</span></div></div>
        </div>
        <div class="rb-body" style="--rc:${rk.color}">
            <div class="rb-stats">
                ${[['Great Ones', p.greats, 'fa-dragon', '#ffd700'], ['Super Raros', p.supers, 'fa-crown', '#d500f9'], ['Raras', p.rares, 'fa-paw', '#ff9800'], ['Diamantes', p.diamonds, 'fa-gem', '#00bcd4'],
                    ['Conquistas', `${p.ach || 0}`, 'fa-medal', '#ffb300', p.achTotal ? `/ ${p.achTotal}` : ''], ['Abates', fmt(p.kills), 'fa-crosshairs', '#78909c'], ['Espécies', p.species, 'fa-paw', '#4caf50']]
                    .map(([l, v, ic, c, s]) => `<div class="rk-kpi" style="--c:${c}"><div class="l"><i class="fa-solid ${ic}"></i>${l}</div><div class="v">${v}${s ? `<small>${s}</small>` : ''}</div></div>`).join('')}
            </div>
            <div class="rb-prog">${prog.map(([l, c, t, col]) => {
                const pc = t ? Math.min(100, Math.round((c / t) * 100)) : 0;
                return `<div class="rb-pg ${t && c >= t ? 'full' : ''}" style="--c:${col}"><div class="t"><span>${l}</span><b>${c} / ${t} · ${pc}%</b></div><div class="bar"><i style="width:${pc}%"></i></div></div>`;
            }).join('')}</div>
            <div class="rb-albumbar" id="rb-tabs">
                <button class="rk-fc on" data-t="g"><i class="fa-solid fa-dragon"></i>Great Ones</button>
                <button class="rk-fc" data-t="s"><i class="fa-solid fa-crown"></i>Super Raros</button>
                <button class="rk-fc" data-t="r"><i class="fa-solid fa-paw"></i>Raras</button>
                <button class="rk-fc" data-t="d"><i class="fa-solid fa-gem"></i>Diamantes</button>
                <input class="rk-search" id="rb-aq" placeholder="Filtrar animal…" style="margin-left:auto;width:170px">
            </div>
            <div id="rb-album"></div>
        </div>`;

    const album = md.querySelector('#rb-album');
    const mine = {
        d: new Set(Object.keys(myData?.diamantes || {})), r: new Set(Object.keys(myData?.pelagens || {})),
        s: new Set(Object.keys(myData?.super_raros || {})), g: new Set(Object.keys(myData?.greats || {})),
    };
    let tab = 'g', q = '';
    const draw = () => {
        const term = q.trim().toLowerCase();
        if (tab === 'g') {
            const gos = (A.go || []).filter((g) => !term || animalName(g[0]).toLowerCase().includes(term) || String(g[1]).toLowerCase().includes(term));
            if (!gos.length) { album.innerHTML = '<div class="rk-empty">Nenhum Great One registrado.</div>'; return; }
            album.innerHTML = `<div class="rb-golist">${gos.map(([slug, fur, vari, kills, date]) => `
                <div class="rb-g">${chainImg(furImgSrcs(slug, fur), '', animalName(slug))}
                    <div><b>${esc(animalName(slug))}</b><span>${esc(fur)}${vari ? ' · ' + esc(vari) : ''}${date ? ' · ' + esc(date.split('-').reverse().join('/')) : ''}</span></div>
                    <em>${kills > 0 ? fmt(kills) + ' abates' : ''}</em></div>`).join('')}</div>`;
            return;
        }
        const src = A[tab] || {};
        const entries = Object.entries(src).map(([slug, v]) => ({ slug, name: animalName(slug), v }))
            .filter((e) => !term || e.name.toLowerCase().includes(term)).sort((a, b) => a.name.localeCompare(b.name));
        if (!entries.length) { album.innerHTML = '<div class="rk-empty">Nada marcado nesta coleção.</div>'; return; }
        album.innerHTML = `<div class="rb-grid">${entries.map((e) => {
            let n, lines;
            if (tab === 'd') { n = e.v.length; lines = e.v.slice(0, 6).map(([t, s]) => esc(t.replace(/^Macho |^Fêmea /, (m) => m[0] + '. ')) + (s ? ` (${s})` : '')).join(' · ') + (e.v.length > 6 ? ' …' : ''); }
            else if (tab === 'g') { n = Object.keys(e.v).length; lines = ''; }
            else { n = e.v.length; lines = e.v.slice(0, 6).map((t) => esc(t.replace(/^Macho |^Fêmea /, (m) => m[0] + '. '))).join(' · ') + (e.v.length > 6 ? ' …' : ''); }
            const has = mine[tab].has(e.slug);
            return `<div class="rb-an ${has ? 'mine' : ''}" title="${has ? 'Você também tem' : ''}">${chainImg(animalImgSrcs(e.slug), '', e.name)}<div><b>${esc(e.name)} <span style="display:inline;color:#ffd700">×${n}</span></b><span>${lines}</span></div></div>`;
        }).join('')}</div>`;
    };
    md.querySelector('#rb-tabs').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-t]'); if (!b) return;
        tab = b.dataset.t; md.querySelectorAll('#rb-tabs .rk-fc').forEach((x) => x.classList.toggle('on', x === b)); draw();
    });
    md.querySelector('#rb-aq').addEventListener('input', (e) => { q = e.target.value; draw(); });
    draw();
}

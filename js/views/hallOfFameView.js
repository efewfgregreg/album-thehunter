// Arquivo: js/views/hallOfFameView.js
// "Ver Classificação de Caça" V2: Minha Carreira (patente + composição da pontuação + Arquivo da Lenda + Registro de Operações +
// Caminho do Predador) e Ranking Global de caçadores.
import { greatsFursData } from '../../data/gameData.js';
import { savedData, saveData, currentUser } from '../main.js';
import { computeScore, allDifficulties, difficultyOf, BASE_POINTS, REPEAT_FACTOR, SPECIES_BONUS, RESERVE_BONUS, GRIND_POINT_PER_KILL, animalName } from '../scoring/scoreEngine.js';
import { analyzeGrindData, getAllGreatOnesUnified, summarizeGreats, chainImg, animalImgSrcs, furImgSrcs, fmtDate } from '../scoring/careerStats.js';
import { buildContext, buildAchievements, achievementPoints, TIERS, ACH_CATS } from '../scoring/achievements.js';
import { injectRankStyles } from './rankStyles.js';
import { renderRankingBoard } from '../components/RankingBoard.js';
import { isOptedIn, myPosition } from '../services/rankingService.js';

const fmt = (n) => (Number(n) || 0).toLocaleString('pt-BR');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const multColor = (m) => (m >= 2.5 ? '#ff5252' : m >= 1.9 ? '#ff9800' : m >= 1.5 ? '#ffd700' : m >= 1.2 ? '#8bc34a' : '#90a4ae');
const multChip = (m) => `<span class="rk-mult" style="--mc:${multColor(m)}" title="Multiplicador de dificuldade">${m.toFixed(2).replace('.', ',')}×</span>`;
const SEC = (icon, title, meta = '', hc = '') => `<div class="rk-h" ${hc ? `style="--hc:${hc}"` : ''}><h3><i class="fa-solid ${icon}"></i>${title}</h3><div class="meta">${meta}</div></div>`;

let lastTab = 'career';

export function renderHuntingRankingView(container) {
    injectRankStyles();
    container.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'rk-wrap';
    wrap.innerHTML = `
        <div class="rk-tabs">
            <button class="rk-tab" data-t="career"><i class="fa-solid fa-id-card"></i>Minha Carreira</button>
            <button class="rk-tab" data-t="board"><i class="fa-solid fa-ranking-star"></i>Ranking Global</button>
        </div>
        <div id="rk-body"></div>`;
    container.appendChild(wrap);
    const body = wrap.querySelector('#rk-body');

    const show = (t) => {
        lastTab = t;
        wrap.querySelectorAll('.rk-tab').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
        body.innerHTML = '';
        try {
            if (t === 'board') renderRankingBoard(body, { savedData, saveData, user: currentUser });
            else renderCareer(body, () => show('board'));
        } catch (err) {
            console.error('[Classificação] erro ao desenhar:', err);
            body.innerHTML = `<div class="rk-glass rk-empty">Algo deu errado ao montar esta tela. Abra o Console (F12) e envie a linha “[Classificação]”.<br><small>${esc(err && err.message)}</small></div>`;
        }
    };
    wrap.querySelector('.rk-tabs').addEventListener('click', (e) => { const b = e.target.closest('.rk-tab'); if (b) show(b.dataset.t); });
    show(lastTab);
}

// ================================================================================== MINHA CARREIRA
function renderCareer(root, goBoard) {
    const score = computeScore(savedData);
    const grind = analyzeGrindData(savedData.grindSessions);
    const gos = getAllGreatOnesUnified(savedData);
    const gsum = summarizeGreats(gos);
    const opted = isOptedIn(savedData);

    const secHero = document.createElement('div');
    const secComp = document.createElement('div'); secComp.className = 'rk-sec';
    const secLegend = document.createElement('div'); secLegend.className = 'rk-sec rk-legend-sec';
    const secReg = document.createElement('div'); secReg.className = 'rk-sec';
    const secPath = document.createElement('div'); secPath.className = 'rk-sec rk-path';
    root.append(secHero, secComp, secLegend, secReg, secPath);

    // posição global é assíncrona; as conquistas "Top 10/Pódio" dependem dela
    let ctxExtra = { joined: opted, rankPos: 0 };
    const drawAch = () => {
        const ctx = buildContext(savedData, score, grind, gos, ctxExtra);
        renderAchievements(secPath, buildAchievements(ctx));
    };

    renderHero(secHero, score, grind, opted, goBoard);
    renderComposition(secComp, score);
    renderLegend(secLegend, gos, gsum, score);
    renderRegistry(secReg, grind);
    drawAch();

    if (opted && currentUser) {
        myPosition(currentUser).then((pos) => {
            const el = secHero.querySelector('#rk-pos-val');
            if (!el) return;
            if (pos) { el.textContent = `#${pos}`; ctxExtra = { joined: true, rankPos: pos }; drawAch(); }
            else el.textContent = 'sincronizando…';
        }).catch(() => {});
    }
}

// ---------------------------------------------------------------------------------- HERO
function renderHero(host, s, grind, opted, goBoard) {
    const r = s.rank;
    const cur = r.current;
    const left = r.next ? Math.max(0, r.next.min - s.total) : 0;
    const kpi = (label, icon, c, v, t) => `<div class="rk-kpi" style="--c:${c}"><div class="l"><i class="fa-solid ${icon}"></i>${label}</div>
        <div class="v">${fmt(v)}${t ? `<small>/ ${fmt(t)}</small>` : ''}</div>${t ? `<div class="b"><i style="width:${Math.min(100, (v / t) * 100)}%"></i></div>` : ''}</div>`;
    host.className = 'rk-glass rk-hero';
    host.style.setProperty('--rc', cur.color);
    host.style.setProperty('--p', r.pct.toFixed(1));
    host.innerHTML = `
        <div class="rk-emblem" style="--rc:${cur.color};--p:${r.pct.toFixed(1)}"><i class="fa-solid ${cur.icon}"></i><small>${r.pct >= 100 ? 'NÍVEL MÁXIMO' : Math.floor(r.pct) + '% ATÉ O PRÓXIMO'}</small></div>
        <div class="rk-id">
            <h2>${cur.title}</h2>
            <p>Licença de Caça Oficial</p>
            <div class="rk-score"><b>${fmt(s.total)}</b><span>PONTOS</span><em>${s.pctOfMax.toFixed(1).replace('.', ',')}% do álbum completo (${fmt(s.maxPossible)} pts)</em></div>
            <div class="rk-pos" id="rk-pos" title="Abrir o Ranking Global"><i class="fa-solid fa-ranking-star"></i>${opted ? 'Posição no ranking global: <b id="rk-pos-val">…</b>' : 'Entrar no Ranking Global'}</div>
        </div>
        <div class="rk-next">
            <div class="bar"><i style="width:${r.pct.toFixed(1)}%"></i></div>
            <div class="t"><span>${cur.title}</span><span>${r.next ? `Faltam <b style="color:#fff">${fmt(left)}</b> pts para ${r.next.title}` : 'Você chegou ao topo!'}</span><span>${r.next ? r.next.title : '★'}</span></div>
        </div>
        <div class="rk-ladder">${r.ladder.map((l, i) => `<div class="rk-step ${l.reached ? 'reached' : ''} ${i === r.index ? 'now' : ''}" style="--c:${l.color}" title="${fmt(l.min)} pts"><i class="fa-solid ${l.icon}"></i><b>${l.title}</b><span>${fmt(l.min)} pts</span></div>`).join('')}</div>
        <div class="rk-kpis">
            ${kpi('Great Ones', 'fa-dragon', '#ffd700', s.parts.greats.n, s.totals.greats)}
            ${kpi('Super Raros', 'fa-crown', '#d500f9', s.parts.supers.n, s.totals.supers)}
            ${kpi('Raras', 'fa-paw', '#ff9800', s.parts.rares.n, s.totals.rares)}
            ${kpi('Diamantes', 'fa-gem', '#00bcd4', s.parts.diamonds.n, s.totals.diamonds)}
            ${kpi('Abates no Grind', 'fa-crosshairs', '#78909c', grind.totalGrindKills)}
            ${kpi('Espécies', 'fa-paw', '#4caf50', s.speciesWithTrophy)}
        </div>`;
    host.querySelector('#rk-pos').addEventListener('click', goBoard);
}

// ---------------------------------------------------------------------------------- COMPOSIÇÃO / TABELA
function renderComposition(host, s) {
    const P = s.parts;
    const rows = [
        ['Super Raros', P.supers.pts, '#d500f9', `${P.supers.n} marcados`],
        ['Great Ones', P.greats.pts, '#ffd700', `${P.greats.n} variações${P.greats.dups ? ` + ${P.greats.dups} repetidos` : ''}`],
        ['Raras', P.rares.pts, '#ff9800', `${P.rares.n} pelagens`],
        ['Diamantes', P.diamonds.pts, '#00bcd4', `${P.diamonds.n} tipos${P.diamonds.dups ? ` + ${P.diamonds.dups} repetidos` : ''}`],
        ['Bônus de coleção', P.bonus.pts, '#4caf50', `${P.bonus.list.length} completos`],
        ['Esforço de grind', P.grind.pts, '#78909c', `${fmt(P.grind.kills)} abates`],
    ];
    const sum = Math.max(1, rows.reduce((a, r) => a + r[1], 0));
    const hard = s.perAnimal.filter((a) => a.mult >= 1.9);
    host.innerHTML = SEC('fa-scale-balanced', 'Como sua pontuação é feita', `${fmt(s.total)} pts no total`, 'var(--primary-color,#00bcd4)') + `
    <div class="rk-glass rk-comp">
        <div class="rk-stack">${rows.map((r) => `<i style="--c:${r[2]};width:${(r[1] / sum) * 100}%" title="${r[0]}: ${fmt(r[1])} pts"></i>`).join('')}</div>
        <div class="rk-legend">${rows.map((r) => `<div class="rk-lg" style="--c:${r[2]}"><span class="dot"></span><div><b>${r[0]}</b><div style="font-size:.66rem;color:#8b929a">${r[3]}</div></div><span>${fmt(r[1])} pts</span></div>`).join('')}</div>
        <div class="rk-rules">
            <div class="rk-rule" style="--c:#00bcd4"><div>Diamante</div><b>${BASE_POINTS.diamond}<small>pts base</small></b><p>Cada tipo de diamante. Repetido vale ${REPEAT_FACTOR.diamond * 100}%. Troféu com pontuação ≥ 95% do máximo da espécie ganha um extra.</p></div>
            <div class="rk-rule" style="--c:#ff9800"><div>Pelagem Rara</div><b>${BASE_POINTS.rare}<small>pts base</small></b><p>Cada pelagem rara marcada, macho ou fêmea.</p></div>
            <div class="rk-rule" style="--c:#ffd700"><div>Great One</div><b>${BASE_POINTS.great}<small>pts base</small></b><p>Cada variação diferente. Repetida vale ${REPEAT_FACTOR.great * 100}%.</p></div>
            <div class="rk-rule" style="--c:#d500f9"><div>Super Raro</div><b>${BASE_POINTS.super}<small>pts base</small></b><p>Raro + diamante no mesmo animal: o mais difícil de todos.</p></div>
        </div>
        <p class="rk-note"><b>Dificuldade por animal:</b> todo valor acima é multiplicado por um fator de <b>1,0× a 3,0×</b> calculado com os dados reais do jogo
            (população máxima do animal nas reservas, nível do animal e em quantas reservas ele aparece) mais um ajuste para os famosos por serem os piores de grindar
            (Leopardo-das-neves, Tigre-de-bengala, Onça-pintada, Leão…). Um Super Raro de Alce vale ${Math.round(BASE_POINTS.super * difficultyOf('alce').mult)} pts; um de Leopardo-das-neves vale ${Math.round(BASE_POINTS.super * difficultyOf('leopardo_das_neves').mult)} pts.
            Completar uma espécie dá um bônus (Diamantes +${SPECIES_BONUS.diamond}, Raras +${SPECIES_BONUS.rare}, Super +${SPECIES_BONUS.super}, Great +${SPECIES_BONUS.great}, × dificuldade) e completar uma reserva dá +${RESERVE_BONUS.diamond}/${RESERVE_BONUS.rare}/${RESERVE_BONUS.super}/${RESERVE_BONUS.great} pts.
            Cada abate registrado no Grind rende ${GRIND_POINT_PER_KILL} pt × dificuldade.</p>
        <div class="rk-two">
            <div class="rk-box"><h4>Seus animais mais valiosos${hard.length ? ` · ${hard.length} difíceis` : ''}</h4>
                <div class="rk-top">${s.perAnimal.filter((a) => a.pts > 0).slice(0, 8).map((a, i) => `
                    <div class="rk-toprow"><span class="n">${i + 1}</span>${chainImg(animalImgSrcs(a.slug), '', a.name)}
                        <div class="nm">${esc(a.name)}${multChip(a.mult)}<small>${a.greats ? `${a.greats} great · ` : ''}${a.supers ? `${a.supers} super · ` : ''}${a.rares} raras · ${a.diamonds} diamantes</small></div>
                        <span class="pt">${fmt(a.pts)}</span></div>`).join('') || '<div class="rk-empty">Marque troféus no álbum para ver seus animais aqui.</div>'}</div></div>
            <div class="rk-box"><h4>Bônus de coleção conquistados</h4>
                <div class="rk-bonus">${s.parts.bonus.list.sort((a, b) => b.pts - a.pts).map((b) => `<div><span>${esc(b.label)}</span><b>+${fmt(b.pts)}</b></div>`).join('') || '<div class="rk-empty">Complete todas as pelagens de uma espécie (ou todas de uma reserva) para ganhar bônus.</div>'}</div></div>
        </div>
        <details class="rk-det"><summary><i class="fa-solid fa-table-list"></i> Tabela de dificuldade de todos os animais <span style="color:#6c737b;font-weight:700">(${allDifficulties().length})</span></summary>
            <div class="rk-det-body"><div class="rk-toolbar" style="margin-top:0"><input class="rk-search grow" id="rk-dq" placeholder="Buscar animal…"></div>
                <div class="rk-tbl-wrap"><table class="rk-tbl"><thead><tr>
                    <th data-k="name">Animal</th><th data-k="mult" class="on">Dificuldade</th><th data-k="population">Pop. máx.</th><th data-k="d">Diamante</th><th data-k="r">Rara</th><th data-k="g">Great</th><th data-k="s">Super</th></tr></thead>
                    <tbody id="rk-dbody"></tbody></table></div></div></details>
    </div>`;

    const all = allDifficulties();
    let key = 'mult', asc = false, term = '';
    const val = (a, k) => (k === 'd' || k === 'r' || k === 'g' || k === 's' ? a.pts[{ d: 'diamond', r: 'rare', g: 'great', s: 'super' }[k]] : a[k]);
    const tb = host.querySelector('#rk-dbody');
    const drawT = () => {
        const list = all.filter((a) => !term || a.name.toLowerCase().includes(term)).sort((x, y) => {
            const A = val(x, key), B = val(y, key);
            const c = typeof A === 'string' ? A.localeCompare(B) : A - B;
            return asc ? c : -c;
        });
        tb.innerHTML = list.map((a) => `<tr><td><div class="rk-gt">${chainImg(animalImgSrcs(a.slug), '', a.name)}<div><b>${esc(a.name)}</b><small>${a.label} · ${a.reserves} reserva${a.reserves === 1 ? '' : 's'}</small></div></div></td>
            <td>${multChip(a.mult)}</td><td class="num">${a.population ? fmt(a.population) : '—'}</td>
            <td class="num">${a.diamonds ? a.pts.diamond : '—'}</td><td class="num">${a.rares ? a.pts.rare : '—'}</td><td class="num">${a.greats ? a.pts.great : '—'}</td><td class="num">${a.supers ? a.pts.super : '—'}</td></tr>`).join('');
    };
    host.querySelector('thead').addEventListener('click', (e) => {
        const th = e.target.closest('th'); if (!th) return;
        asc = th.dataset.k === key ? !asc : th.dataset.k === 'name'; key = th.dataset.k;
        host.querySelectorAll('thead th').forEach((x) => x.classList.toggle('on', x === th));
        drawT();
    });
    host.querySelector('#rk-dq').addEventListener('input', (e) => { term = e.target.value.trim().toLowerCase(); drawT(); });
    host.querySelector('details').addEventListener('toggle', (e) => { if (e.target.open && !tb.children.length) drawT(); });
}

// ---------------------------------------------------------------------------------- ARQUIVO DA LENDA
const DIFF_COLOR = { miracle: '#00e676', standard: '#ffd600', nightmare: '#ff5252', manual: '#78909c' };
const SRC = { grind: ['Grind', '#4caf50'], manual: ['Manual', '#90a4ae'], jogo: ['Save do jogo', '#00bcd4'] };

function renderLegend(host, gos, gsum, score) {
    if (!gos.length) {
        host.innerHTML = SEC('fa-dragon', 'Arquivos da Lenda', '0 capturados', 'var(--c-great)') + `<div class="rk-glass rk-empty" style="padding:34px">Nenhum Great One registrado ainda. Quando você marcar um na aba de Great Ones (ou o app do PC importar do seu save) ele aparece aqui com o histórico completo do grind.</div>`;
        return;
    }
    const days = gsum.last ? Math.floor((Date.now() - gsum.last) / 86400000) : null;
    const tile = (ic, c, l, v, sub) => `<div class="rk-tile" style="--c:${c}"><div class="ic"><i class="fa-solid ${ic}"></i></div><div><div class="l">${l}</div><div class="v">${v}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div></div>`;
    const maxB = Math.max(1, ...gsum.buckets.map((b) => b.n));
    const species = Object.keys(greatsFursData);
    const bySlug = Object.fromEntries(score.perAnimal.map((a) => [a.slug, a]));
    const speciesGo = {};
    gos.forEach((g) => { speciesGo[g.animalSlug] = (speciesGo[g.animalSlug] || 0) + 1; });

    host.innerHTML = SEC('fa-dragon', 'Arquivos da Lenda', `${gos.length} capturados · ${gsum.species} espécies`, 'var(--c-great)') + `
        <div class="rk-tiles">
            ${tile('fa-bolt', '#00e5ff', 'Recorde rápido', `${fmt(gsum.fastest?.kills || 0)} <small>abates</small>`, gsum.fastest ? gsum.fastest.animalName : '')}
            ${tile('fa-hourglass-half', '#ff9800', 'Mais longo', `${fmt(gsum.longest?.kills || 0)} <small>abates</small>`, gsum.longest ? gsum.longest.animalName : '')}
            ${tile('fa-chart-simple', '#b0bec5', 'Média · Mediana', `${fmt(gsum.avg)} <small>· ${fmt(gsum.median)}</small>`, 'abates por Great One')}
            ${tile('fa-crosshairs', '#78909c', 'Abates até aqui', `${fmt(gsum.totalKills)}`, `${gsum.validCount} great com grind registrado`)}
            ${tile('fa-gem', '#00bcd4', 'Diamantes no caminho', `${fmt(gsum.diamondsOnTheWay)}`, `+ ${fmt(gsum.raresOnTheWay)} raras de brinde`)}
            ${tile('fa-star', '#ffd700', 'Pontos de Lenda', `${fmt(gsum.points)}`, `${(gsum.points / Math.max(1, score.total) * 100).toFixed(0)}% da sua pontuação`)}
            ${tile('fa-trophy', '#e040fb', 'Espécie favorita', gsum.topSpecies ? `${gsum.topSpecies.n}×` : '—', gsum.topSpecies ? gsum.topSpecies.name : '')}
            ${tile('fa-calendar-check', '#4caf50', 'Último Great One', gsum.last ? fmtDate(gsum.last) : '—', days != null ? (days === 0 ? 'hoje' : `há ${days} dia${days === 1 ? '' : 's'}`) : 'sem data registrada')}
        </div>
        <div class="rk-two" style="margin-top:0">
            <div class="rk-glass rk-box"><h4>Quantos abates até o Great One?</h4><div class="rk-buckets">${gsum.buckets.map((b) => `<div class="rk-bucket"><span>${b.label}</span><div class="bar"><i style="width:${(b.n / maxB) * 100}%"></i></div><b>${b.n}</b></div>`).join('')}</div></div>
            <div class="rk-glass rk-box"><h4>Cobertura por espécie (variações de Great One)</h4><div class="rk-cover">${species.map((sl) => {
                const a = bySlug[sl]; const c = a ? a.greats : 0; const t = greatsFursData[sl].length;
                return `<div class="rk-cv ${c ? 'has' : ''} ${c >= t ? 'full' : ''}">${'<div class="top">' + chainImg(animalImgSrcs(sl), '', animalName(sl)) + `<div class="nm">${esc(animalName(sl))}</div></div>`}<div class="bar"><i style="width:${(c / t) * 100}%"></i></div><div class="t"><span>${c} / ${t}</span><span>${speciesGo[sl] ? speciesGo[sl] + ' troféu' + (speciesGo[sl] > 1 ? 's' : '') : '—'}</span></div></div>`;
            }).join('')}</div></div>
        </div>
        <div class="rk-toolbar">
            <input class="rk-search grow" id="go-q" placeholder="Buscar Great One…">
            <select class="rk-search" id="go-sp"><option value="">Todas as espécies</option>${[...new Set(gos.map((g) => g.animalSlug))].sort().map((s) => `<option value="${esc(s)}">${esc(animalName(s))}</option>`).join('')}</select>
            <select class="rk-search" id="go-so"><option value="recent">Mais recentes</option><option value="fast">Menos abates</option><option value="slow">Mais abates</option><option value="pts">Mais pontos</option></select>
        </div>
        <div class="rk-dos" id="go-list"></div>
        <button class="rk-more" id="go-more" style="display:none"></button>`;

    let limit = 4;
    const drawList = () => {
        const q = host.querySelector('#go-q').value.trim().toLowerCase();
        const sp = host.querySelector('#go-sp').value;
        const so = host.querySelector('#go-so').value;
        let list = gos.filter((g) => (!sp || g.animalSlug === sp) && (!q || `${g.animalName} ${g.fur} ${g.variation} ${g.reserveName || ''}`.toLowerCase().includes(q)));
        if (so === 'fast') list.sort((a, b) => (a.kills || 1e9) - (b.kills || 1e9));
        else if (so === 'slow') list.sort((a, b) => b.kills - a.kills);
        else if (so === 'pts') list.sort((a, b) => b.points - a.points || b.time - a.time);
        else list.sort((a, b) => b.time - a.time);
        const shown = list.slice(0, limit);
        host.querySelector('#go-list').innerHTML = shown.map((g) => {
            const src = SRC[g.source] || SRC.manual;
            const dc = DIFF_COLOR[g.difficulty.class] || '#78909c';
            const rate = g.diamonds > 0 && g.kills > 0 ? `1 diamante a cada ${fmt(Math.round(g.kills / g.diamonds))} abates` : '';
            const game = (g.gameScore || g.gameWeight) ? `<i class="fa-solid fa-gamepad"></i>${g.gameScore ? `Pontuação ${g.gameScore}` : ''}${g.gameScore && g.gameWeight ? ' · ' : ''}${g.gameWeight ? `${g.gameWeight} kg` : ''}` : '';
            return `<div class="rk-go" style="--sc:${dc}">
                <div class="vis">${chainImg(furImgSrcs(g.animalSlug, g.fur), '', g.animalName)}<em>${esc(g.fur)}</em></div>
                <div class="inf">
                    <div class="hd"><h4>${esc(g.animalName)}</h4>${multChip(g.mult)}<span class="rk-chip" style="--cc:${src[1]}">${src[0]}</span>
                        ${g.kills ? `<span class="rk-chip" style="--cc:${dc}">${g.difficulty.label}</span>` : ''}</div>
                    <div class="sub"><i class="fa-solid fa-location-dot"></i>${g.reserveName ? esc(g.reserveName) + (g.reserveGuess ? ' (única reserva do animal)' : '') : 'Reserva não registrada'}${g.variation ? ` · <i class="fa-solid fa-code-branch" style="margin-left:6px"></i>${esc(g.variation)}` : ''}</div>
                    <div class="stats">
                        <div class="st"><span>Abates</span><b>${g.kills ? fmt(g.kills) : '—'}</b></div>
                        <div class="st"><span>Diamantes</span><b class="dia">${g.diamonds || '—'}</b></div>
                        <div class="st"><span>Raras</span><b class="rare">${g.rares || '—'}</b></div>
                        <div class="st"><span>Super</span><b class="sup">${g.supers || '—'}</b></div>
                        ${g.trolls ? `<div class="st"><span>Trolls</span><b>${g.trolls}</b></div>` : ''}
                        <div class="st"><span>Data</span><b class="dt">${g.date}</b></div>
                    </div>
                    ${rate || game ? `<div class="sub" style="margin-top:8px">${rate ? `<i class="fa-solid fa-chart-line"></i>${rate}` : ''}${rate && game ? ' &nbsp;·&nbsp; ' : ''}${game}</div>` : ''}
                </div>
                <div class="pts">+${fmt(g.points)} pts</div>
            </div>`;
        }).join('') || '<div class="rk-empty">Nenhum resultado.</div>';
        const more = host.querySelector('#go-more');
        more.style.display = list.length > limit ? '' : 'none';
        more.innerHTML = `<i class="fa-solid fa-chevron-down"></i> Acessar arquivo completo (${list.length - limit})`;
    };
    host.querySelector('#go-more').addEventListener('click', () => { limit += 8; drawList(); });
    ['#go-q', '#go-sp', '#go-so'].forEach((s) => host.querySelector(s).addEventListener('input', () => { limit = 4; drawList(); }));
    drawList();
}

// ---------------------------------------------------------------------------------- REGISTRO DE OPERAÇÕES
function renderRegistry(host, grind) {
    const rows = grind.allSessions;
    const reserves = [...new Set(rows.map((r) => r.reserveName))].sort();
    const bestRes = Object.values(grind.byReserve).sort((a, b) => b.kills - a.kills).slice(0, 6);
    const maxRes = Math.max(1, ...bestRes.map((r) => r.kills));
    const totalKills = grind.totalGrindKills;
    host.innerHTML = SEC('fa-list-check', `Registro de Operações`, `${rows.length} grinds`, 'var(--primary-color,#00bcd4)') + `
        <div class="rk-reg-tiles">
            <div class="rk-mini"><div class="l">Grinds</div><div class="v">${rows.length}</div></div>
            <div class="rk-mini"><div class="l">Abates</div><div class="v">${fmt(totalKills)}</div></div>
            <div class="rk-mini"><div class="l">Diamantes</div><div class="v" style="color:var(--c-dia)">${fmt(grind.totalDiamonds)}</div></div>
            <div class="rk-mini"><div class="l">Taxa de diamante</div><div class="v">${totalKills ? (grind.totalDiamonds / totalKills * 100).toFixed(2).replace('.', ',') : '0'}<small>%</small></div></div>
            <div class="rk-mini"><div class="l">Raras</div><div class="v" style="color:var(--c-rare)">${fmt(grind.totalRares)}</div></div>
            <div class="rk-mini"><div class="l">Great Ones</div><div class="v" style="color:var(--c-great)">${fmt(grind.totalGreats)}</div></div>
            <div class="rk-mini"><div class="l">Ranks S · A · B · C</div><div class="v" style="font-size:1.25rem">${grind.rankCount.S} · ${grind.rankCount.A} · ${grind.rankCount.B} · ${grind.rankCount.C}</div></div>
        </div>
        ${bestRes.length ? `<div class="rk-glass rk-box" style="margin-bottom:14px"><h4>Onde você mais caçou</h4><div class="rk-resbars">${bestRes.map((r) => `<div class="rk-rb"><div class="t"><span>${esc(r.name)}</span><b>${fmt(r.kills)}</b></div><div class="bar"><i style="width:${(r.kills / maxRes) * 100}%"></i></div></div>`).join('')}</div></div>` : ''}
        <div class="rk-glass" style="padding:14px 16px">
            <div class="rk-toolbar" style="margin-top:0">
                <input class="rk-search grow" id="gr-q" placeholder="Buscar grind…">
                <select class="rk-search" id="gr-res"><option value="">Todas as reservas</option>${reserves.map((r) => `<option>${esc(r)}</option>`).join('')}</select>
                <select class="rk-search" id="gr-rk"><option value="">Todos os ranks</option><option>S</option><option>A</option><option>B</option><option>C</option></select>
                <select class="rk-search" id="gr-loot"><option value="">Qualquer saque</option><option value="go">Com Great One</option><option value="dia">Com diamante</option><option value="rare">Com rara</option><option value="none">Sem saque raro</option></select>
            </div>
            <div class="rk-tbl-wrap" style="max-height:520px"><table class="rk-tbl" style="min-width:860px"><thead><tr>
                <th data-k="animalName">Animal</th><th data-k="reserveName">Reserva</th><th data-k="kills" class="on">Abates</th><th>Saque</th><th data-k="rate">Taxa diamante</th><th data-k="rank">Rank</th><th data-k="time">Última atividade</th></tr></thead>
                <tbody id="gr-body"></tbody></table></div>
        </div>`;

    let key = 'kills', asc = false;
    const maxK = Math.max(1, ...rows.map((r) => r.kills));
    const body = host.querySelector('#gr-body');
    const ORDER = { S: 4, A: 3, B: 2, C: 1 };
    const draw = () => {
        const q = host.querySelector('#gr-q').value.trim().toLowerCase();
        const res = host.querySelector('#gr-res').value, rk = host.querySelector('#gr-rk').value, lo = host.querySelector('#gr-loot').value;
        const list = rows.filter((r) => (!q || `${r.animalName} ${r.reserveName}`.toLowerCase().includes(q)) && (!res || r.reserveName === res) && (!rk || r.rank === rk)
            && (!lo || (lo === 'go' ? r.gos > 0 : lo === 'dia' ? r.dias > 0 : lo === 'rare' ? r.rares > 0 : !(r.gos || r.dias || r.rares || r.supers))))
            .sort((a, b) => {
                const A = key === 'rank' ? ORDER[a.rank] : a[key], B = key === 'rank' ? ORDER[b.rank] : b[key];
                const c = typeof A === 'string' ? A.localeCompare(B) : A - B;
                return asc ? c : -c;
            });
        body.innerHTML = list.map((g) => `<tr>
            <td><div class="rk-gt">${chainImg(animalImgSrcs(g.animalSlug), '', g.animalName)}<div><b>${esc(g.animalName)}</b><small>${g.mult.toFixed(2).replace('.', ',')}× dificuldade</small></div></div></td>
            <td>${esc(g.reserveName)}</td>
            <td><div class="rk-kb"><b>${fmt(g.kills)}</b><div class="bar"><i style="width:${(g.kills / maxK) * 100}%"></i></div></div></td>
            <td><div class="rk-pills">
                <span class="rk-pill ${g.gos ? '' : 'off'}" style="--c:#ffd700" title="Great Ones"><i class="fa-solid fa-dragon"></i>${g.gos}</span>
                <span class="rk-pill ${g.supers ? '' : 'off'}" style="--c:#d500f9" title="Super Raros"><i class="fa-solid fa-crown"></i>${g.supers}</span>
                <span class="rk-pill ${g.rares ? '' : 'off'}" style="--c:#ff9800" title="Raras"><i class="fa-solid fa-paw"></i>${g.rares}</span>
                <span class="rk-pill ${g.dias ? '' : 'off'}" style="--c:#00bcd4" title="Diamantes"><i class="fa-solid fa-gem"></i>${g.dias}</span></div></td>
            <td><div class="rk-rate">${g.kills ? g.rate.toFixed(2).replace('.', ',') + '%' : '—'}<small>${g.dias ? `1 a cada ${fmt(g.killsPerDiamond)}` : 'sem diamante'}</small></div></td>
            <td><span class="rk-rank ${g.rank}" title="S: Great One ou >1,5% · A: >1% · B: >0,5%">${g.rank}</span></td>
            <td class="num" style="color:#9aa3ab;font-weight:600">${g.date}</td></tr>`).join('')
            || '<tr><td colspan="7"><div class="rk-empty">Nenhum grind encontrado.</div></td></tr>';
    };
    host.querySelector('thead').addEventListener('click', (e) => {
        const th = e.target.closest('th[data-k]'); if (!th) return;
        asc = th.dataset.k === key ? !asc : th.dataset.k === 'animalName' || th.dataset.k === 'reserveName'; key = th.dataset.k;
        host.querySelectorAll('thead th').forEach((x) => x.classList.toggle('on', x === th));
        draw();
    });
    ['#gr-q', '#gr-res', '#gr-rk', '#gr-loot'].forEach((s) => host.querySelector(s).addEventListener('input', draw));
    draw();
}

// ---------------------------------------------------------------------------------- CAMINHO DO PREDADOR
let achState = { cat: 'all', status: 'all', q: '' };
function renderAchievements(host, list) {
    const done = list.filter((a) => a.done).length;
    const xp = achievementPoints(list);
    const near = list.filter((a) => !a.done && a.pct >= 35).sort((a, b) => b.pct - a.pct).slice(0, 4);
    const tiers = TIERS.map((t) => { const l = list.filter((a) => a.tier === t.key); return { ...t, total: l.length, done: l.filter((a) => a.done).length }; });
    const card = (a, nearCls = '') => {
        const t = TIERS.find((x) => x.key === a.tier);
        const prog = a.done ? '' : `<div class="pg"><div class="bar"><i style="width:${a.pct}%"></i></div><span>${fmt(Math.floor(a.raw))} / ${fmt(a.goal)}</span></div>`;
        return `<div class="rk-ac ${a.done ? 'done' : ''} ${nearCls}" style="--c:${t.color};--p:${a.done ? 100 : a.pct}" title="${esc(a.desc)}">
            <div class="ring"><i class="fa-solid ${a.icon}"></i></div>
            <div class="tx"><div class="nm">${esc(a.name)}</div><div class="ds">${esc(a.desc)}</div>${prog}</div>
            ${a.done ? '<i class="fa-solid fa-circle-check ok"></i>' : ''}</div>`;
    };

    host.innerHTML = SEC('fa-medal', `Caminho do Predador`, `${done} / ${list.length} conquistas`, '#ffb300') + `
        <div class="rk-glass rk-pathhead">
            <div class="rk-pathtop"><div class="big">${done}<small> / ${list.length}</small></div>
                <div style="flex:1;min-width:180px"><div style="height:10px;border-radius:6px;background:rgba(255,255,255,.1);overflow:hidden"><div style="height:100%;width:${(done / list.length) * 100}%;background:linear-gradient(90deg,#b8860b,#ffb300);box-shadow:0 0 12px #ffb300"></div></div></div>
                <div class="xp">Pontos de conquista<b>${fmt(xp)}</b></div></div>
            <div class="rk-seg">${tiers.map((t) => `<div class="rk-sg" style="--c:${t.color}"><div class="t"><span>${t.label}</span><b>${t.done}/${t.total}</b></div><div class="bar"><i style="width:${(t.done / t.total) * 100}%"></i></div></div>`).join('')}</div>
            ${near.length ? `<div class="rk-nearh"><i class="fa-solid fa-bullseye" style="color:#ffb300;margin-right:8px"></i>Quase lá</div><div class="rk-near">${near.map((a) => card(a, 'near')).join('')}</div>` : ''}
        </div>
        <div class="rk-chips" id="ac-cats">${ACH_CATS.map((c) => { const n = c.key === 'all' ? list.length : list.filter((a) => a.cat === c.key).length; const d = c.key === 'all' ? done : list.filter((a) => a.cat === c.key && a.done).length;
            return `<button class="rk-fc ${achState.cat === c.key ? 'on' : ''}" data-c="${c.key}"><i class="fa-solid ${c.icon}"></i>${c.label}<em>${d}/${n}</em></button>`; }).join('')}</div>
        <div class="rk-chips" style="margin-top:2px" id="ac-st">
            ${[['all', 'Todas'], ['done', 'Conquistadas'], ['prog', 'Em andamento'], ['lock', 'Bloqueadas']].map(([k, l]) => `<button class="rk-fc ${achState.status === k ? 'on' : ''}" data-s="${k}">${l}</button>`).join('')}
            <input class="rk-search" id="ac-q" placeholder="Buscar conquista…" style="margin-left:auto;width:200px" value="${esc(achState.q)}"></div>
        <div id="ac-body"></div>`;

    const bodyEl = host.querySelector('#ac-body');
    const draw = () => {
        const q = achState.q.trim().toLowerCase();
        const filt = list.filter((a) => (achState.cat === 'all' || a.cat === achState.cat)
            && (achState.status === 'all' || (achState.status === 'done' ? a.done : achState.status === 'prog' ? !a.done && a.cur > 0 : !a.done && a.cur <= 0))
            && (!q || `${a.name} ${a.desc}`.toLowerCase().includes(q)));
        bodyEl.innerHTML = TIERS.map((t) => {
            const g = filt.filter((a) => a.tier === t.key);
            if (!g.length) return '';
            g.sort((a, b) => Number(b.done) - Number(a.done) || b.pct - a.pct);
            return `<div class="rk-tier" style="--c:${t.color}"><h5>Nível ${t.label}<span>${g.filter((a) => a.done).length}/${g.length} · ${t.pts} pts cada</span></h5><div class="rk-ag">${g.map((a) => card(a)).join('')}</div></div>`;
        }).join('') || '<div class="rk-empty">Nenhuma conquista com esses filtros.</div>';
    };
    host.querySelector('#ac-cats').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; achState.cat = b.dataset.c; host.querySelectorAll('#ac-cats .rk-fc').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    host.querySelector('#ac-st').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b) return; achState.status = b.dataset.s; host.querySelectorAll('#ac-st [data-s]').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    host.querySelector('#ac-q').addEventListener('input', (e) => { achState.q = e.target.value; draw(); });
    draw();
}

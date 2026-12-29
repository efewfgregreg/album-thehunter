import { GAME_CELL, GAME_ORIGIN, PERU_XFORM, SP_PTS, spColor, paintSpawnAreas, worldToMapPct, spNumBadge, spAreaTag, herdSolo, herdSoloLabel, herdSoloFromSizes, SP_NUM_CSS } from './spawnShared.js';
import * as MG from './sharedGrind.js';
/* ==========================================================================
   MAPA TÁTICO v4 — tela completa reorganizada (estilo planejador de pinos)
   - v7 (só versão avançada, como toda a aba Spawn): aba Spawn: card "Vagas de fujão" (bandos de fora que ainda aceitam macho, fêmeas para fechar, chance
     do fujão cair fora da trap), trap detectada pelo save (áreas só com machos) e aviso dos Great Ones de
     fevereiro (alce-de-roosevelt, veado das montanhas rochosas, cervo canadense).
   - v6: planejador de grind na aba Spawn: "Como grindar" (regras do respawn por espécie), spawn trap (★,
         contorno dourado, círculo de 512 m, próxima área a receber, capacidade e áreas de fuga), lagos por área,
         comparação da espécie entre reservas
   - v5: registro de respawn (app v1.0.7+): abates e reposições por área, retorno, fujões, tempo
   - v4: camada "Áreas de spawn" (versão avançada, app v1.0.6+): contorno real das áreas de cada espécie,
         animais/grupos ao vivo do save, mínimo e máximo por área, pontos de comida/bebida/descanso do jogo
   - Barra de ferramentas à esquerda (selecionar, zona, pino livre, forma, texto)
   - Escolha do animal que aparece / que está sendo marcado
   - Zona: tipo (bebida/comida/descanso) = forma + ícone
           grupo (solo ♂, solo ♀, casal, rebanho) = cor
           prioridade (principal/secundária) = anel
           manejo: abates por zona, último abate, anotações
   - Pinos livres (ícone, cor, nome) e formas/textos
   - Painel direito: Editar · Zonas · Manejo · Dados
   Autocontido: não depende do grind.css (CSS injetado com prefixo tm-).
   ========================================================================== */

const COMP = {
    solo_m: { label: 'Solo macho', short: 'Solo ♂', color: '#3b9eff', sym: '♂' },
    solo_f: { label: 'Solo fêmea', short: 'Solo ♀', color: '#ff5fa2', sym: '♀' },
    solo_u: { label: 'Solo (sexo não anotado)', short: 'Solo ?', color: '#94a3b8', sym: '' },
    casal: { label: 'Casal', short: 'Casal', color: '#b36bff', sym: '♂♀' },
    rebanho: { label: 'Rebanho', short: 'Rebanho', color: '#ff7a2f', sym: '' },
};
const TYPES = {
    drink: { label: 'Bebida', icon: 'fa-tint', sched: ['drink'] },
    feed: { label: 'Comida', icon: 'fa-leaf', sched: ['eat', 'feed'] },
    rest: { label: 'Descanso', icon: 'fa-bed', sched: ['rest'] },
};
const MARKER_PRESETS = [
    { icon: 'fa-location-dot', name: 'Ponto' }, { icon: 'fa-campground', name: 'Barraca / Tenda' },
    { icon: 'fa-eye', name: 'Esconderijo / Torre' }, { icon: 'fa-bullseye', name: 'Alimentador' },
    { icon: 'fa-crosshairs', name: 'Ponto de tiro' }, { icon: 'fa-binoculars', name: 'Avistamento' },
    { icon: 'fa-star', name: 'Great One' }, { icon: 'fa-skull', name: 'Perigo' },
    { icon: 'fa-car', name: 'Fast travel / Veículo' }, { icon: 'fa-house', name: 'Cabana' },
    { icon: 'fa-tree', name: 'Árvore' }, { icon: 'fa-mountain', name: 'Referência' },
    { icon: 'fa-paw', name: 'Rastro' }, { icon: 'fa-fire', name: 'Acampamento' },
    { icon: 'fa-flag', name: 'Marco' }, { icon: 'fa-triangle-exclamation', name: 'Atenção' },
];
const TEXT_FONTS = { sans: ['Padrão', 'inherit'], serif: ['Serifa', 'Georgia,"Times New Roman",serif'], mono: ['Mono', '"Courier New",monospace'], display: ['Destaque', 'Impact,"Arial Black",sans-serif'], hand: ['Manuscrito', '"Comic Sans MS","Segoe Print",cursive'] };
const PALETTE = ['#f5a020', '#ff5252', '#ffd54a', '#4caf50', '#00bcd4', '#3b9eff', '#b36bff', '#ff5fa2', '#ffffff', '#222222'];
const SHAPE_TYPES = [['circle', 'far fa-circle', 'Círculo'], ['square', 'far fa-square', 'Quadrado'], ['triangle', 'fas fa-play', 'Triângulo'], ['x', 'fas fa-times', 'X']];

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cl = (s) => (s ? String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '') : '');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lsGet = (k, d) => { try { return Object.assign({}, d, JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return Object.assign({}, d); } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem storage */ } };

/* ---------- regras de dados (compatível com pinos antigos) ---------- */
export function compKey(z) {
    const h = z.herdType || 'solo';
    if (h === 'casal') return 'casal';
    if (h === 'rebanho') return 'rebanho';
    const m = +z.males > 0, f = +z.females > 0;
    const s = z.sex || (m && !f ? 'male' : (f && !m ? 'female' : ''));
    return s === 'male' ? 'solo_m' : (s === 'female' ? 'solo_f' : 'solo_u');
}
export function zoneCounts(z) {
    const h = z.herdType || 'solo';
    // zona lida do jogo: a verdade são os grupos que passam por ela (vale também quando é um grupo só)
    if (Array.isArray(z.gameGroups) && z.gameGroups.length) return z.gameGroups.reduce((t, g) => ({ m: t.m + (+g.m || 0), f: t.f + (+g.f || 0), u: 0 }), { m: 0, f: 0, u: 0 });
    if (h === 'casal') return { m: 1, f: 1, u: 0 };
    if (h === 'rebanho') return { m: +z.males || 0, f: +z.females || 0, u: 0 };
    const k = compKey(z);
    return { m: k === 'solo_m' ? 1 : 0, f: k === 'solo_f' ? 1 : 0, u: k === 'solo_u' ? 1 : 0 };
}
export const groupKey = (sp, g) => (g && g.id != null) ? `${sp}#${g.id}` : `${sp}|${JSON.stringify([g.n, g.m, g.f, g.a || [], g.zp || []])}`;
// Soma os animais de vários grupos contando cada grupo uma vez. Com o id do grupo (app 1.0.14+) é exato.
// Sem id (zonas lidas por versões antigas): grupos iguais são separados pelo nº de zonas encontradas da rota de cada um (zp).
export function uniqueGroupTotals(list) {
    const by = new Map();
    list.forEach(({ sp, g }) => { const k = groupKey(sp, g); const e = by.get(k) || { g, occ: 0, exact: g && g.id != null }; e.occ++; by.set(k, e); });
    let m = 0, f = 0, n = 0; const out = [];
    by.forEach((e) => { const nz = Math.max(1, (e.g.zp || []).filter((x) => x).length); const c = e.exact ? 1 : Math.max(1, Math.ceil(e.occ / nz)); m += c * (+e.g.m || 0); f += c * (+e.g.f || 0); n += c; out.push({ g: e.g, c }); });
    return { m, f, groups: n, list: out };
}
const totalOf = (z) => { const c = zoneCounts(z); return c.m + c.f + c.u; };
const groupsText = (z) => (Array.isArray(z.gameGroups) && z.gameGroups.length > 1) ? z.gameGroups.map((g) => g.n).join(' + ') : '';
/* ---------- níveis dos animais (lidos do save pelo app) ---------- */
const LV_NAMES = { 1: 'Trivial', 2: 'Insignificante', 3: 'Muito fácil', 4: 'Fácil', 5: 'Médio', 6: 'Difícil', 7: 'Muito difícil', 8: 'Mítico', 9: 'Lendário', 10: 'Great One' };
const LV_COL = { 1: '#8aa0b4', 2: '#64b5f6', 3: '#4db6ac', 4: '#9ccc65', 5: '#ffd54a', 6: '#ffa726', 7: '#ff7043', 8: '#ef5350', 9: '#d32f2f', 10: '#ffd700' };
let ADV_ON = false;   // versão avançada (código liberado no app): só ela mostra Great One e zonas do jogo
const getShowGreat = () => ADV_ON && !!lsGet('tmShowGreat', { on: false }).on;
// Great One só aparece (nível 10) se o jogador escolheu ver. Senão é exibido como o nível máximo normal da espécie: indistinguível de um animal comum de nível máximo.
const lvShown = (z, a, showGreat) => (a[2] && !showGreat) ? Math.max(1, +z.gameLmax || 5) : (a[2] ? 10 : a[1]);
const zoneHasLv = (z) => Array.isArray(z.gameGroups) && z.gameGroups.some((g) => Array.isArray(g.a) && g.a.length);
const zoneGreat = (z) => ADV_ON && Array.isArray(z.gameGroups) && z.gameGroups.some((g) => (g.a || []).some((x) => x[2]));
function groupRows(z, showGreat) {
    const out = [];
    (Array.isArray(z.gameGroups) ? z.gameGroups : []).forEach((g) => {
        let an;
        if (Array.isArray(g.a) && g.a.length) an = g.a.map((x) => ({ sex: x[0] === 1 ? 'm' : 'f', lv: lvShown(z, x, showGreat), great: !!x[2] && showGreat })).sort((p, q) => q.lv - p.lv || (p.sex < q.sex ? 1 : -1));
        else { an = []; for (let i = 0; i < (+g.m || 0); i++) an.push({ sex: 'm', lv: 0 }); for (let i = 0; i < (+g.f || 0); i++) an.push({ sex: 'f', lv: 0 }); }
        out.push({ n: g.n, m: g.m, f: g.f, pills: an, zp: Array.isArray(g.zp) && g.zp.length ? g.zp : null });
    });
    return out.sort((a, b) => b.n - a.n);
}
// "2 rebanhos de 4 · 4 solos" (em vez de 4 + 4 + 1 + 1 + 1 + 1)
function groupSummary(z) {
    const gs = Array.isArray(z.gameGroups) ? z.gameGroups : []; if (!gs.length) return '';
    const by = {}; gs.forEach((g) => { by[g.n] = (by[g.n] || 0) + 1; });
    return Object.keys(by).map(Number).sort((a, b) => b - a).map((n) => { const c = by[n]; return n >= 3 ? (c > 1 ? `${c} rebanhos de ${n}` : `rebanho de ${n}`) : n === 2 ? (c > 1 ? `${c} casais` : 'casal') : (c > 1 ? `${c} solos` : 'solo'); }).join(' · ');
}
function lvTally(zs, showGreat) {
    const t = {}; zs.forEach((z) => (z.gameGroups || []).forEach((g) => (g.a || []).forEach((x) => { const l = lvShown(z, x, showGreat); t[l] = (t[l] || 0) + 1; })));
    return t;
}
const pillHTML = (p) => p.lv ? `<span class="tm-lv${p.great ? ' g' : ''}" style="--c:${LV_COL[p.lv] || '#8aa0b4'}"><em style="font-style:normal;color:${p.sex === 'm' ? '#3b9eff' : '#ff5fa2'}">${p.sex === 'm' ? '♂' : '♀'}</em> Nv <b>${p.lv}</b></span>` : `<span class="tm-lv" style="--c:${p.sex === 'm' ? '#3b9eff' : '#ff5fa2'}">${p.sex === 'm' ? '♂' : '♀'}</span>`;
const PIN_DEF = 0.6;
// Importação de zonas do jogo: pronta, mas desligada até a próxima atualização (mude para true para ativar)
const GAME_IMPORT = true;   // só aparece no app com leitura do save (ctx.gameZones)
// Mapa oficial do jogo: cobre uma célula de 16384 m do mundo. [X, Z] do canto superior esquerdo de cada reserva (índice do save).
// Posição na imagem (em %) = (X - Xo) / 16384 * 100 e (Z - Zo) / 16384 * 100. Valores validados com as zonas reais de cada reserva.
const isMarker = (z) => z.kind === 'marker';
/* ---------- horário de comida (filtro) ---------- */
// "04h–07h", "04:00 - 07:00", "4-7" -> { key:'4-7', label:'04h–07h' }; vazio/ilegível -> null
const slotOf = (txt) => {
    const m = String(txt || '').match(/(\d{1,2})(?::\d{2})?\s*h?\s*[-–]\s*(\d{1,2})(?::\d{2})?\s*h?/i);
    if (!m) return null;
    const a = +m[1], b = +m[2], pad = (n) => String(n).padStart(2, '0');
    return { key: a + '-' + b, label: pad(a) + 'h–' + pad(b) + 'h', a, b };
};
/* ---------- zonas encontradas (trajeto de cada grupo: 6-7 zonas) ---------- */
const ZP_COL = { 0: '#3a424b', 1: '#4caf50', 2: '#00bcd4', 3: '#ff9800' };
const ZP_NAME = { 0: 'não encontrada', 1: 'comida', 2: 'bebida', 3: 'descanso' };
const zpDots = (zp) => `<span class="tm-zp">${zp.map((t) => `<i style="background:${ZP_COL[t] || ZP_COL[0]}" title="${ZP_NAME[t] || ZP_NAME[0]}"></i>`).join('')}</span>`;
const glyphColor = (hex) => {
    const n = parseInt(String(hex).replace('#', ''), 16); if (isNaN(n)) return '#fff';
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#14110a' : '#ffffff';
};
const ago = (iso) => {
    if (!iso) return '';
    const d = (Date.now() - new Date(iso).getTime()) / 864e5; if (isNaN(d)) return '';
    if (d < 0.04) return 'agora há pouco'; if (d < 1) return `há ${Math.round(d * 24)} h`;
    if (d < 2) return 'ontem'; return `há ${Math.floor(d)} dias`;
};

/* ---------- forma do pino (SVG) ---------- */
function bodySVG(type, color, main, glow) {
    let body;
    if (type === 'feed') body = `<rect x="10" y="10" width="28" height="28" rx="8" fill="${color}" stroke="#0b0d10" stroke-width="2.2"/>`;
    else if (type === 'rest') body = `<polygon points="24,6.5 39.2,15.25 39.2,32.75 24,41.5 8.8,32.75 8.8,15.25" fill="${color}" stroke="#0b0d10" stroke-width="2.2" stroke-linejoin="round"/>`;
    else body = `<circle cx="24" cy="24" r="16" fill="${color}" stroke="#0b0d10" stroke-width="2.2"/>`;
    const ring = main
        ? '<circle cx="24" cy="24" r="23" fill="rgba(255,210,74,.2)" stroke="#ffd24a" stroke-width="4"/>'
        : '';
    return `<svg viewBox="0 0 48 48" class="tm-pin-svg${glow ? ' glow' : ''}">${ring}${body}</svg>`;
}

/* ==========================================================================
   CSS
   ========================================================================== */
function injectStyle() {
    if (document.getElementById('tm-style')) return;
    const st = document.createElement('style'); st.id = 'tm-style';
    st.textContent = `
    .tm-root{--tm-f:system-ui,'Segoe UI',Roboto,Arial,sans-serif;position:relative;display:grid;grid-template-columns:minmax(0,1fr) 350px;grid-template-rows:minmax(0,1fr) 30px;width:100%;height:100%;background:#0b0d10;color:#e6e9ee;font-family:inherit;overflow:hidden}
    .tm-root.panel-closed{grid-template-columns:minmax(0,1fr) 0}
    .tm-stage{position:relative;grid-column:1;grid-row:1;overflow:hidden;background:#07080a}
    .tm-vp{position:absolute;inset:0;overflow:hidden;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
    .tm-root.tool-place .tm-vp{cursor:crosshair}
    .tm-content{position:absolute;top:0;left:0;transform-origin:0 0}
    .tm-img{display:block;max-width:none;pointer-events:none}
    .tm-svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:50}
    .tm-pins,.tm-texts{position:absolute;inset:0;pointer-events:none}
    .tm-pins{z-index:100}.tm-texts{z-index:150}
    .tm-shape{cursor:pointer}.tm-shape.sel{filter:drop-shadow(0 0 3px #fff)}
    .tm-pin{position:absolute;width:34px;height:34px;pointer-events:auto;cursor:pointer;transform:translate(-50%,-50%) scale(calc(var(--inv,1) * var(--ps,1) * var(--pm,1)));touch-action:none}
    .tm-pin.main{--pm:1.28;z-index:3}.tm-pin.sec{--pm:.8;opacity:.82}.tm-pin.sec:hover{opacity:1}
    .tm-bdg.st{left:50%;top:-11px;transform:translateX(-50%);background:#ffd24a;color:#1a1a1a;font-size:9px}
    .tm-bdg.mm{right:-8px;bottom:-4px;background:#0f1a2a;color:#8fcaff;border-color:#3b9eff}
    .tm-bdg.lv{left:-6px;top:-5px;color:#111;font-size:9px}.tm-pin.sec .tm-bdg.lv,.tm-pin.sec .tm-bdg.mm{display:none}
    .tm-bdg.vo{left:-8px;bottom:-4px;background:#13261a;color:#7dffb0;border-color:#2ecc71}.tm-bdg.vc{left:-8px;bottom:-4px;background:#1e2329;color:#cfd6dd;border-color:#6b7480}
    .tm-lvb{position:absolute;left:50%;top:calc(100% + 3px);transform:translateX(-50%);width:20px;height:4px;border-radius:3px;border:1px solid #0b0d10;pointer-events:none}
    .tm-pin:hover{z-index:5}
    .tm-pin-svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 2px 3px rgba(0,0,0,.65))}
    .tm-pin.sel .tm-pin-svg{filter:drop-shadow(0 0 5px #fff) drop-shadow(0 0 9px var(--c,#fff))}
    .tm-pin.sel{z-index:20}
    .tm-zp{display:inline-flex;gap:3px;vertical-align:middle;margin-left:4px}.tm-zp i{width:9px;height:9px;border-radius:50%;display:inline-block;border:1px solid #0008}
    .tm-zfull{color:#7dffb0;font-weight:800}
    .tm-bar2{height:8px;border-radius:6px;background:#2a3038;overflow:hidden;margin:6px 0}.tm-bar2 i{display:block;height:100%;background:linear-gradient(90deg,#4caf50,#9ccc65)}
    .tm-pin.gone{opacity:.5}
    .tm-pin.gone .tm-pin-svg{filter:grayscale(1) drop-shadow(0 2px 3px rgba(0,0,0,.65))}
    .tm-pin.gone::after{content:'excluída';position:absolute;left:50%;top:100%;transform:translateX(-50%);font-size:9px;font-weight:700;color:#ffb199;background:#000a;padding:1px 4px;border-radius:4px;white-space:nowrap}
    .tm-g{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:13px;pointer-events:none;line-height:1}
    .tm-bdg{position:absolute;min-width:15px;height:15px;padding:0 3px;border-radius:99px;background:#fff;color:#0b0d10;font:800 9.5px/15px var(--tm-f);text-align:center;border:1.5px solid #0b0d10;pointer-events:none;box-sizing:border-box}
    .tm-calib{position:absolute;left:50%;top:64px;transform:translateX(-50%);z-index:1100;display:none;align-items:center;gap:10px;background:rgba(10,12,16,.96);border:1px solid #00bcd4;border-radius:12px;padding:8px 12px;font:600 .8rem var(--tm-f);color:#e6ebf0;max-width:92%}
    .tm-bdg.bl{left:-6px;bottom:-4px;background:#7dd3fc}.tm-pin .tm-pl{top:calc(100% + 8px)}.tm-bdg.br{right:-5px;bottom:-4px}.tm-bdg.tr{right:-6px;top:-5px;background:#2a1416;color:#ff9a9a;border-color:#ff6b6b}.tm-bdg.tr.hot{background:#ff3d3d;color:#fff;border-color:#0b0d10}
    .tm-pl{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:1px;white-space:nowrap;font:700 10.5px/1.1 var(--tm-f);color:#fff;text-shadow:0 0 3px #000,0 0 3px #000,0 1px 2px #000;pointer-events:none}
    .tm-text{position:absolute;pointer-events:auto;cursor:pointer;white-space:pre;font-weight:800;text-shadow:0 0 3px #000,0 0 3px #000;transform:translate(var(--tx,0%),-50%) scale(var(--inv,1)) rotate(var(--rot,0deg));transform-origin:var(--to,0%) 50%;touch-action:none;line-height:1.2}
    .tm-text.sel{outline:1.5px dashed #fff;outline-offset:3px}
    .tm-spawn{position:absolute;inset:0;pointer-events:none;z-index:30}
    .tm-spawn canvas{position:absolute;image-rendering:pixelated;image-rendering:crisp-edges}
    .tm-spawn-lb{position:absolute;inset:0;pointer-events:none}
    .tm-poi{position:absolute;inset:0;pointer-events:none;z-index:40}
    .tm-fuj{position:absolute;inset:0;pointer-events:none;z-index:45}
    .tm-fj-lines{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
    .tm-fj-lines polyline{fill:none;stroke:#ff8a3d;stroke-width:2px;vector-effect:non-scaling-stroke;stroke-dasharray:6 5;opacity:.85}
    .tm-fj{position:absolute;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:2px solid #ff8a3d;background:rgba(255,138,61,.22);transform:scale(var(--inv,1));pointer-events:auto;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;box-shadow:0 0 0 0 rgba(255,138,61,.7);animation:tmfj 1.8s infinite}
    .tm-fj>span{position:absolute;left:22px;top:-3px;white-space:nowrap;padding:1px 6px;border-radius:6px;background:rgba(12,14,18,.9);border:1px solid #ff8a3d;color:#ffcf9e;font:800 10.5px/16px var(--tm-f)}
    .tm-fj.ar{border-style:dashed;width:26px;height:26px;margin:-13px 0 0 -13px}
    .tm-fj.flash{animation:tmfj .7s infinite;border-color:#fff;background:rgba(255,138,61,.6)}
    @keyframes tmfj{0%{box-shadow:0 0 0 0 rgba(255,138,61,.75)}70%{box-shadow:0 0 0 12px rgba(255,138,61,0)}100%{box-shadow:0 0 0 0 rgba(255,138,61,0)}}
    .tm-fuj-btn.hot{border-color:#ff8a3d !important;color:#ffcf9e !important;box-shadow:0 0 0 1px rgba(255,138,61,.5)}
    .tm-fuj-btn b{margin-left:4px}
    .tm-fj-row{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 4px;border-bottom:1px solid rgba(255,255,255,.07);font:600 12px/1.4 var(--tm-f);color:#e6ebf0}
    .tm-fj-row small{color:#9aa3ad}.tm-fj-act{display:flex;gap:4px;flex-shrink:0}
    .tm-po{position:absolute;transform:translate(-50%,-50%) scale(var(--inv,1));pointer-events:auto;display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 2px 3px rgba(0,0,0,.65))}
    .tm-po>i{display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:rgba(12,14,18,.92);border:2px solid var(--c);color:var(--c);font-size:11.5px}
    .tm-po.fx>i{width:28px;height:28px;border-radius:8px;transform:rotate(45deg);font-size:12px;background:linear-gradient(145deg,rgba(40,32,12,.96),rgba(12,14,18,.96));box-shadow:0 0 0 2px rgba(244,183,64,.25)}
    .tm-po.fx>i::before{transform:rotate(-45deg)}
    .tm-po.fx.st>i{border-radius:50%;transform:none}.tm-po.fx.st>i::before{transform:none}
    .tm-po>span{margin-top:3px;padding:0 5px;border-radius:6px;background:rgba(12,14,18,.88);color:#fff;font:800 10px/15px var(--tm-f);white-space:nowrap;border:1px solid rgba(255,255,255,.14)}
    .tm-po.fx>span{color:var(--c)}
    .tm-po.eq>i{width:22px;height:22px;font-size:10.5px}
    .tm-po.gh{opacity:.95;pointer-events:none}.tm-po.gh>i{background:rgba(12,14,18,.55);border-style:dashed;width:22px;height:22px;font-size:10.5px;box-shadow:0 0 0 3px rgba(255,255,255,.18)}
    .tm-po-arrows{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
    .tm-po-arrows line{stroke-width:.25;stroke-dasharray:.8 .5;vector-effect:non-scaling-stroke;stroke-width:2px}
    .tm-po-note{margin:6px 4px;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,.05);color:#cfd6dd;font:600 11.5px/1.35 var(--tm-f)}.tm-po-note.warn{background:rgba(255,170,60,.12);color:#ffcf8a}
    .tm-po-row{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}
    .tm-po-cn{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:99px;border:1px solid var(--c);color:#fff;font:700 12px/18px var(--tm-f)}.tm-po-cn i{color:var(--c)}
    .tm-po-save{display:flex;gap:6px}.tm-po-save input{flex:1;min-width:0;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.16);border-radius:8px;color:#fff;padding:6px 8px;font:600 12.5px var(--tm-f)}
    .tm-po-prof{border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:8px;margin:6px 0;background:rgba(255,255,255,.03)}.tm-po-prof.on{border-color:#3fd17a;box-shadow:0 0 0 1px rgba(63,209,122,.35)}
    .tm-po-prof .hd{display:flex;align-items:baseline;gap:8px}.tm-po-prof .hd small{margin-left:auto;color:#8a939e}
    .tm-po-plan{margin:6px 0;padding:6px 8px;border-radius:8px;background:rgba(63,209,122,.08);font:600 12px/1.4 var(--tm-f);color:#dfe6ec}.tm-po-plan .warn{color:#ffcf8a;margin-top:3px}.tm-po-plan .muted{color:#9aa3ad;margin-top:3px}
    .tm-po-ol{margin:4px 0 6px 18px;padding:0;font:600 12px/1.5 var(--tm-f);color:#dfe6ec}
    .tm-muted{color:#9aa3ad;font:600 12px/1.45 var(--tm-f);margin:4px 0}
    .tm-arow .hs{text-align:center;white-space:nowrap;font-weight:800;color:#e6ebf0}.tm-arow .hs i{color:#6b7480;font-style:normal;margin:0 1px}
    ${SP_NUM_CSS}
    .tm-spawn-lb > .sp-num{transform:translate(-50%,-50%) scale(var(--inv,1));opacity:.95}
    .tm-spawn-lb .sp-tag .sp-num{min-width:30px;height:30px;padding:0 7px;border-radius:15px;font-size:1rem;border-width:2.5px}
    .tm-sa{position:absolute;transform:translate(-50%,-50%) scale(var(--inv,1));pointer-events:auto;cursor:pointer;background:rgba(10,12,16,.82);border:1.5px solid var(--c,#fff);border-radius:9px;padding:2px 7px 3px;font:800 12px/1.15 var(--tm-f);color:#fff;text-align:center;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.5)}
    .tm-sa b{font-size:14px;color:var(--c,#fff)}.tm-sa small{display:block;font:700 10px/1.2 var(--tm-f);color:#cfd6dd}
    .tm-sa.on{outline:2px solid #fff;z-index:5}
    .tm-spawn-lb.compact .tm-sa small,.tm-spawn-lb.compact .tm-sa .sx{display:none}.tm-spawn-lb.compact .tm-sa{padding:1px 5px;font-size:11px}
    .tm-sa.empty{opacity:.55}
    .tm-sa.trap{border-width:2.5px;border-color:#ffd24a;box-shadow:0 0 0 2px rgba(255,210,74,.35),0 2px 6px rgba(0,0,0,.5)}
    .tm-sa .nx{display:block;font:800 9.5px/1.2 var(--tm-f);color:#7dffb0;letter-spacing:.02em}
.tm-spctl h4{display:flex;align-items:center;gap:7px}.tm-ico{margin-left:auto;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#cfd6dd;border-radius:8px;width:28px;height:26px;cursor:pointer}.tm-ico:hover{color:#fff;border-color:rgba(255,255,255,.3)}
    .tm-sp-live{font-size:.72rem;color:#8b94a0;display:flex;gap:6px;align-items:baseline;line-height:1.4}.tm-sp-live i{font-size:7px}.tm-sp-live i.ok{color:#2ecc71}.tm-sp-live i.bad{color:#ff6b6b}
    .tm-spsel{width:100%;font-weight:700;padding:9px 10px;border-radius:10px}.tm-spsel optgroup{font-weight:800;color:#ffd24a;background:#14181d}.tm-spsel option{color:#e6ebf0;font-weight:600}
    .tm-sws{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:6px}.tm-sw{min-width:0;display:flex;align-items:center;gap:6px;padding:7px 8px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#aab3bd;font:700 .76rem var(--tm-f);cursor:pointer}
    .tm-sw span{flex:1;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tm-sw em{width:24px;height:13px;border-radius:9px;background:rgba(255,255,255,.15);position:relative;flex:0 0 auto}.tm-sw em:after{content:'';position:absolute;left:2px;top:2px;width:9px;height:9px;border-radius:50%;background:#8b94a0;transition:.15s}
    .tm-sw.pt{justify-content:center}.tm-sw.pt span{flex:0 1 auto}.tm-sw.pt.on{border-color:var(--pc);background:color-mix(in srgb,var(--pc) 16%,transparent)}.tm-sw.pt:not(.on){opacity:.6}
    .tm-sw.on{color:#fff;border-color:rgba(255,255,255,.28);background:rgba(255,255,255,.08)}.tm-sw.on em{background:#2ecc71}.tm-sw.on em:after{left:13px;background:#fff}
    .tm-tiles b small{font-size:.72rem;color:#8b94a0;font-weight:700}
    .tm-comp{width:100%;border-collapse:collapse;font-size:.78rem}.tm-comp th{font:800 .6rem var(--tm-f);color:#7f8a96;text-transform:uppercase;letter-spacing:.8px;text-align:right;padding:2px 4px}.tm-comp td{padding:4px;border-bottom:1px solid rgba(255,255,255,.06)}.tm-comp td:nth-child(n+2){text-align:right;font-weight:800;width:52px}
    .tm-comp td.up{color:#ffd24a}.tm-comp td.dn{color:#7dffb0}.tm-comp tr.sub td{color:#7f8a96;font-size:.68rem;text-align:left !important;font-weight:600;border:none;padding-top:2px}
    .tm-hbar{position:relative;height:12px;border-radius:6px;overflow:hidden;background:rgba(255,255,255,.06)}.tm-hbar i{position:absolute;top:0;bottom:0;opacity:.85;border-right:1px solid rgba(0,0,0,.35)}
    .tm-hax{display:flex;justify-content:space-between;font-size:.6rem;color:#7f8a96;margin-top:2px}
    .tm-trhead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 6px}.tm-trhead>span{font-size:.76rem;color:#aab3bd}.tm-trhead .tm-achip{background:rgba(255,210,74,.14);color:#ffe08a;margin:0 0 0 4px}
    .tm-achip small{font-weight:700;color:#cfd6dd;margin-left:2px}
    .tm-todo>div{display:flex;gap:9px;padding:8px 9px;border-radius:9px;margin:5px 0;background:rgba(255,255,255,.04);font-size:.76rem;line-height:1.45;color:#cfd6dd}
    .tm-todo>div>i{margin-top:3px;width:14px;text-align:center}.tm-todo .x{margin-top:5px}.tm-todo .x .tm-b{width:100%}
    .tm-todo .go{background:rgba(46,204,113,.09)}.tm-todo .go>i{color:#2ecc71}.tm-todo .no>i{color:#ff8a8a}.tm-todo .lock>i{color:#8b94a0}.tm-todo .plus>i{color:#ffd24a}
    .tm-more summary{cursor:pointer;color:#8b94a0;font-size:.7rem;margin-bottom:4px}
    .tm-arow{display:grid;grid-template-columns:10px 22px 28px 40px 1fr 30px auto 22px;align-items:center;gap:6px;padding:5px 4px;border-radius:7px;cursor:pointer;font-size:.78rem}
    .tm-arow:hover{background:rgba(255,255,255,.05)}.tm-arow .sw{width:10px;height:10px;border-radius:3px;display:block}.tm-arow b{font-size:.82rem}.tm-arow .n{font-weight:800;text-align:right}
    .tm-arow .sx{font-size:.7rem;white-space:nowrap}.tm-arow .sx i{font-style:normal;font-weight:700}.tm-arow .lk{text-align:center;color:#aab3bd;font-size:.72rem}.tm-arow .sit{text-align:right;white-space:nowrap}.tm-arow .sit .tm-badge{margin:0}
    .tm-arow .st{border:none;background:none;color:#5b636c;cursor:pointer;font-size:.95rem;padding:0}.tm-arow .st.on{color:#ffd24a}
    .tm-arow.tr{background:rgba(255,210,74,.07)}.tm-arow.hd{cursor:default;font:800 .58rem var(--tm-f);text-transform:uppercase;letter-spacing:.7px;color:#7f8a96;padding-bottom:2px}.tm-arow.hd:hover{background:none}.tm-arow.hd>*{font-size:.58rem !important;color:#7f8a96 !important}
    .tm-zc-ic.main{box-shadow:0 0 0 2.5px #ffd24a}
    .tm-zc-pr{flex:0 0 auto;font:800 .6rem/1 var(--tm-f);padding:5px 7px;border-radius:20px;background:#ffd24a;color:#1a1a1a;letter-spacing:.4px}.tm-zc-pr.sec{background:transparent;color:#aab3bd;border:1px dashed #6b7480}
    .tm-zst{display:flex;gap:8px;padding:7px 9px;border-radius:9px;font-size:.74rem;line-height:1.4;margin:7px 0 2px}.tm-zst i{margin-top:2px}
    .tm-zst.ok{background:rgba(46,204,113,.12);color:#b8f5cf}.tm-zst.warn{background:rgba(255,210,74,.12);color:#ffe9a6}.tm-zst.lock{background:rgba(255,255,255,.05);color:#cfd6dd}
    .tm-zg{border:1px solid rgba(255,255,255,.08);border-radius:9px;padding:6px 8px;margin-top:6px}.tm-zg .h{display:flex;justify-content:space-between;font-size:.74rem}.tm-zg .p{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
    .tm-zc-zf{font-size:.68rem;color:#aab3bd;margin-top:2px}
    .tm-zp2{font:800 .68rem var(--tm-f);padding:2px 6px;border-radius:6px;border:1px solid var(--c);color:var(--c);background:color-mix(in srgb,var(--c) 13%,transparent)}.tm-zp2.m{box-shadow:inset 0 -2px 0 #3b9eff}.tm-zp2.f{opacity:.55}.tm-zp2.g{border-color:#ffd700;color:#ffd700}
    .tm-prio2{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:0 0 10px}.tm-prio2 .tm-b{justify-content:center;padding:11px;font-size:.86rem;font-weight:800}
    .tm-prio2 .tm-b.on:not(.sec){background:#ffd24a;color:#1a1a1a;border-color:#ffd24a}.tm-prio2 .tm-b.sec{border-style:dashed}.tm-prio2 .tm-b.sec.on{background:rgba(255,255,255,.12);color:#fff;border-color:#aab3bd}
    .tm-killbox{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.045);margin:0 0 10px}.tm-killbox b{font-size:.86rem}.tm-killbox small{display:block;color:#8b94a0;font-size:.7rem;margin-top:2px}.tm-killbox a{color:#7fd8ff;cursor:pointer;text-decoration:underline}
    .tm-step.big b{font-size:1.4rem;min-width:28px;text-align:center}
    .tm-fl2{display:flex;gap:5px;flex-wrap:wrap}.tm-fchip2{display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border-radius:20px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#aab3bd;font:700 .74rem var(--tm-f);cursor:pointer}
    .tm-fchip2 i{color:var(--fc)}.tm-fchip2 b{color:#e6ebf0}.tm-fchip2.on{border-color:var(--fc);background:color-mix(in srgb,var(--fc) 16%,transparent);color:#fff}
    .tm-sugg{width:100%;justify-content:center;margin:8px 0 2px;border-color:rgba(255,210,74,.4);color:#ffe08a}
    .tm-sechd2{display:flex;justify-content:space-between;align-items:center;margin:12px 2px 6px;font:800 .66rem var(--tm-f);letter-spacing:1px;text-transform:uppercase;color:#8b94a0;cursor:default}.tm-sechd2[data-act]{cursor:pointer}.tm-sechd2.gold{color:#ffd24a}.tm-sechd2 b{background:rgba(255,255,255,.08);color:#e6ebf0;border-radius:20px;padding:2px 7px}
    .tm-zrow{display:grid !important;grid-template-columns:34px 1fr auto;gap:9px;align-items:center}.tm-zrow.main{background:linear-gradient(90deg,rgba(255,210,74,.12),rgba(255,255,255,.03));border-color:rgba(255,210,74,.35)}
    .tm-zrow:not(.main){opacity:.86}.tm-zrow:not(.main):hover{opacity:1}
    .tm-mpin{position:relative;width:32px;height:32px;display:block}.tm-mpin svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}.tm-mpin i{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:11px}.tm-mpin:not(.main){transform:scale(.82)}
    .tm-qk{display:flex;align-items:center;gap:3px}.tm-qk button{width:22px;height:22px;border-radius:7px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);color:#cfd6dd;cursor:pointer;font-weight:800;padding:0}.tm-qk b{min-width:16px;text-align:center;color:#6b7480}.tm-qk b.some{color:#ffb02e}.tm-qk b.hot{color:#ff6b6b}
        .tm-sa .tr{display:block;font:800 9.5px/1.2 var(--tm-f);color:#ffd24a}
    .tm-sa .sx{font:700 10px/1 var(--tm-f);margin-left:4px}.tm-sa .sx i{font-style:normal}
    .tm-sa .st{display:block;font:800 10px/1.25 var(--tm-f);margin-top:1px}
    .tm-sa.sob{border-color:#2ecc71;box-shadow:0 0 0 2px rgba(46,204,113,.35),0 2px 6px rgba(0,0,0,.5)}.tm-sa.sob .st{color:#7dffb0}
    .tm-sa.lim{opacity:.62;border-style:dashed}.tm-sa.lim .st{color:#aab3bd}
    .tm-sa.trap .st{color:#ffe08a}
    .tm-gp{border:1px solid rgba(255,210,74,.28);background:linear-gradient(180deg,rgba(255,210,74,.07),rgba(255,210,74,.02))}
    .tm-gp h4 i{color:#ffd24a}
    .tm-st{display:flex;gap:9px;align-items:flex-start;padding:8px 9px;border-radius:9px;font-size:.78rem;line-height:1.45;margin:6px 0}
    .tm-st.ok{background:rgba(46,204,113,.12);border:1px solid rgba(46,204,113,.35)}.tm-st.warn{background:rgba(241,196,15,.12);border:1px solid rgba(241,196,15,.35)}.tm-st.bad{background:rgba(231,76,60,.13);border:1px solid rgba(231,76,60,.38)}.tm-st.info{background:rgba(52,152,219,.11);border:1px solid rgba(52,152,219,.3)}
    .tm-st>i{margin-top:2px}.tm-st.ok>i{color:#2ecc71}.tm-st.warn>i{color:#f1c40f}.tm-st.bad>i{color:#e74c3c}.tm-st.info>i{color:#5dade2}
    .tm-tips{margin:4px 0 0;padding-left:17px;font-size:.76rem;line-height:1.55;color:#cfd6dd}.tm-tips li{margin:2px 0}.tm-tips b{color:#fff}
    .tm-badge{display:inline-block;font:800 9.5px/1 var(--tm-f);padding:3px 6px;border-radius:20px;margin-left:5px;vertical-align:1px}
    .tm-badge.t{background:#ffd24a;color:#1a1a1a}.tm-badge.s{background:#7c4dff;color:#fff}.tm-badge.m{background:#3b9eff;color:#06223f}.tm-badge.n{background:#2ecc71;color:#0b2a17}.tm-badge.b{background:rgba(255,255,255,.12);color:#e6ebf0}
    .tm-sp-row>b{white-space:nowrap;flex:0 0 auto}.tm-sp-row .tm-badge{white-space:nowrap;flex:0 0 auto}
    .tm-sp-row .st{border:none;background:transparent;color:#5b6570;cursor:pointer;font-size:.95rem;padding:0 2px}.tm-sp-row .st.on{color:#ffd24a}
    .tm-cmp{width:100%;border-collapse:collapse;font-size:.74rem}.tm-cmp th{color:#8b94a0;font-weight:700;text-align:right;padding:4px 3px;border-bottom:1px solid rgba(255,255,255,.1)}.tm-cmp th:first-child,.tm-cmp td:first-child{text-align:left}
    .tm-cmp td{padding:4px 3px;text-align:right;border-bottom:1px solid rgba(255,255,255,.05)}.tm-cmp tr.cur td{color:#ffd24a;font-weight:800}
    .tm-tiles{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:6px 0}.tm-tiles>div{background:rgba(255,255,255,.05);border-radius:9px;padding:7px 9px}.tm-tiles b{display:block;font-size:1.35rem;line-height:1.1}.tm-tiles span{font-size:.68rem;color:#8b94a0}.tm-tiles .gold b{color:#ffd24a}
    .tm-blk{border-top:1px solid rgba(255,255,255,.07);margin-top:8px;padding-top:7px}.tm-blk h6{margin:0 0 4px;font-size:.74rem;display:flex;align-items:center;gap:6px}.tm-blk p{margin:2px 0 5px;font-size:.72rem;color:#aab3bd;line-height:1.4}
    .tm-achip{display:inline-flex;align-items:center;gap:4px;font-size:.7rem;font-weight:800;padding:2px 7px;border-radius:20px;background:rgba(255,255,255,.07);margin:0 4px 4px 0;cursor:pointer}.tm-achip i{width:8px;height:8px;border-radius:2px;display:inline-block}.tm-achip.more{cursor:default;color:#8b94a0}
    .tm-meter{height:7px;border-radius:5px;background:rgba(255,255,255,.08);overflow:hidden;margin:3px 0 6px}.tm-meter i{display:block;height:100%;background:linear-gradient(90deg,#2ecc71,#ffd24a)}
    .tm-scard{position:absolute;z-index:820;background:rgba(10,12,16,.97);border:1px solid rgba(255,255,255,.16);border-radius:12px;padding:12px 13px;width:300px;font-size:.78rem;box-shadow:0 8px 24px rgba(0,0,0,.5);color:#e6ebf0;display:flex;flex-direction:column;max-height:calc(100% - 16px);box-sizing:border-box}
    .tm-scard .bd{flex:1 1 auto;min-height:0;overflow-y:auto;margin-right:-6px;padding-right:6px;scrollbar-width:thin}
    .tm-scard .ft{flex:none;margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,.08)}
    .tm-scard h5{margin:0 0 2px;font-size:.92rem}.tm-scard .s{color:#8b94a0;font-size:.72rem;margin-bottom:8px}
    .tm-scard .kv{display:flex;justify-content:space-between;gap:10px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.06)}.tm-scard .kv span{color:#aab3bd}.tm-scard .kv b{text-align:right}
    .tm-scard .x{position:absolute;right:8px;top:6px;border:none;background:transparent;color:#8b94a0;cursor:pointer;font-size:1rem}
    .tm-scard .sec{margin:10px 0 3px;font:800 .64rem/1 var(--tm-f);letter-spacing:1.2px;text-transform:uppercase;color:#7f8a96}
    .tm-scard .big{display:flex;align-items:baseline;gap:8px;margin:2px 0 4px}.tm-scard .big b{font-size:1.35rem;line-height:1}.tm-scard .big span{color:#aab3bd}
    .tm-scard .tag{display:inline-block;font:800 .62rem/1 var(--tm-f);padding:3px 6px;border-radius:20px;margin-left:6px;vertical-align:2px}
    .tm-scard .tag.trap{background:#ffd24a;color:#1a1a1a}
    .tm-scard .nx{display:flex;gap:8px;align-items:flex-start;padding:7px 8px;border-radius:8px;margin:3px 0 2px;line-height:1.35}
    .tm-scard .nx i{margin-top:2px}.tm-scard .nx.ok{background:rgba(46,204,113,.12);color:#b8f5cf}.tm-scard .nx.mid{background:rgba(255,210,74,.12);color:#ffe9a6}.tm-scard .nx.no{background:rgba(255,255,255,.05);color:#c9d1d9}
    .tm-scard .kv small{display:block;color:#7f8a96;font-weight:400;font-size:.68rem}
    .tm-sp-row{display:flex;align-items:center;gap:8px;padding:6px 6px;border-radius:7px;cursor:pointer;font-size:.8rem}
    .tm-sp-row:hover{background:rgba(255,255,255,.06)}.tm-sp-row i.sw{width:12px;height:12px;border-radius:3px;flex:0 0 12px}
    .tm-sp-row em{margin-left:auto;font-style:normal;color:#aab3bd;font-size:.74rem;text-align:right}
    .tm-sp-kv{display:flex;justify-content:space-between;gap:8px;font-size:.78rem;padding:3px 0;color:#cfd6dd}.tm-sp-kv b{color:#fff}
    .tm-sp-note{font-size:.72rem;color:#8b94a0;line-height:1.5;margin-top:6px}

    .tm-top{position:absolute;top:10px;left:62px;right:10px;z-index:600;display:flex;gap:8px;align-items:flex-start;pointer-events:none;flex-wrap:wrap}
    .tm-top>*{pointer-events:auto}
    .tm-box{background:rgba(16,19,24,.93);border:1px solid rgba(255,255,255,.1);border-radius:11px;backdrop-filter:blur(8px);box-shadow:0 6px 20px rgba(0,0,0,.4)}
    .tm-chipbtn{display:flex;align-items:center;gap:8px;padding:8px 12px;color:#fff;font:700 .82rem var(--tm-f);cursor:pointer;border:none;background:transparent;border-radius:11px}.tm-chipbtn.on{background:rgba(255,210,74,.18);color:#ffe08a;box-shadow:inset 0 0 0 1.5px #ffd24a}
    .tm-chipbtn:hover{background:rgba(255,255,255,.07)}
    .tm-chipbtn small{color:#8b94a0;font-weight:600}
    .tm-ctx{display:flex;align-items:center;gap:3px;padding:4px;flex-wrap:wrap;min-height:36px;max-width:calc(100% - 330px)}
    .tm-ctx .tm-b{height:30px;padding:0 8px;gap:5px;min-width:30px}
    .tm-ctx.hide{display:none}
    .tm-ctx .tm-sep{width:1px;height:20px;background:rgba(255,255,255,.12);margin:0 3px}
    .tm-ctx .tm-cap{font-size:.64rem;color:#8b94a0;text-transform:uppercase;letter-spacing:.4px;margin:0 2px 0 5px;font-weight:700}

    .tm-gi{position:absolute;inset:0;z-index:1200;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:12px}
    .tm-gi-box{width:min(420px,100%);max-height:100%;overflow:auto;background:#161a20;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:16px;color:#e6ebf0;font-family:var(--tm-f)}
    .tm-gi-box h3{margin:0 0 4px;font-size:1rem}
    .tm-gi-sub{font-size:.76rem;color:#8b94a0;line-height:1.5;margin:4px 0}
    .tm-gi-warn{font-size:.78rem;color:#ffd27a;background:rgba(255,190,60,.1);border-radius:8px;padding:8px;margin:8px 0}
    .tm-gi-h{font-size:.7rem;color:#8b94a0;text-transform:uppercase;letter-spacing:.5px;margin:12px 0 6px}
    .tm-gi-list{max-height:240px;overflow:auto}
    .tm-gi-row{display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:.84rem;cursor:pointer;border-radius:6px}
    .tm-gi-row:hover{background:rgba(255,255,255,.05)}
    .tm-gi-row em{margin-left:auto;font-style:normal;color:#8b94a0;font-size:.74rem}
    .tm-gi-row.off{opacity:.45}
    .tm-gi-off{display:flex;gap:10px}
    .tm-gi-off label{display:flex;align-items:center;gap:6px;font-size:.8rem;color:#cfd6dd}
    .tm-gi-off input{width:80px;background:#0f1216;border:1px solid rgba(255,255,255,.12);border-radius:6px;color:#fff;padding:5px}
    .tm-b{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:32px;height:32px;padding:0 10px;border-radius:8px;border:1px solid transparent;background:rgba(255,255,255,.05);color:#cfd6dd;font:700 .76rem var(--tm-f);cursor:pointer;white-space:nowrap}
    .tm-b:hover{background:rgba(255,255,255,.12);color:#fff}
    .tm-b.on{background:var(--primary-color,#00bcd4);color:#001a1f;border-color:rgba(255,255,255,.25)}
    .tm-b .sw{width:11px;height:11px;border-radius:50%;border:1.5px solid rgba(0,0,0,.55);flex-shrink:0}
    .tm-b.ic{width:32px;padding:0}
    .tm-b:disabled{opacity:.3;cursor:default}

    .tm-rail{position:absolute;top:10px;left:10px;z-index:600;display:flex;flex-direction:column;gap:3px;padding:5px}
    .tm-rail .tm-b{width:38px;height:38px;padding:0;font-size:.95rem;position:relative;border-radius:9px}
    .tm-rail .hr{height:1px;background:rgba(255,255,255,.12);margin:3px 2px}
    .tm-rail .tm-b[data-tip]:hover::after,.tm-zoom .tm-b[data-tip]:hover::after{content:attr(data-tip);position:absolute;left:46px;top:50%;transform:translateY(-50%);background:#000;color:#fff;border:1px solid rgba(255,255,255,.15);font-size:.72rem;font-weight:600;padding:5px 9px;border-radius:6px;white-space:nowrap;pointer-events:none;z-index:9}
    .tm-zoom{position:absolute;right:12px;bottom:14px;z-index:600;display:flex;flex-direction:column;gap:3px;padding:5px}
    .tm-zoom .tm-b{width:38px;height:38px;padding:0;font-size:1rem}
    .tm-zoom .tm-b[data-tip]:hover::after{left:auto;right:46px}
    .tm-zoom .lbl{font-size:.66rem;color:#8b94a0;text-align:center;padding:2px 0 0}
    .tm-hint{position:absolute;bottom:16px;left:50%;transform:translateX(-50%);z-index:700;background:rgba(14,16,21,.95);border:1px solid rgba(255,255,255,.16);border-radius:99px;padding:8px 18px;font-size:.8rem;opacity:0;transition:opacity .25s;pointer-events:none;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis}
    .tm-hint.show{opacity:1}
    .tm-tip{position:absolute;z-index:800;pointer-events:none;background:rgba(10,12,16,.97);border:1px solid rgba(255,255,255,.16);border-radius:12px;padding:12px 13px;min-width:230px;max-width:310px;font-size:.78rem;display:none;box-shadow:0 8px 24px rgba(0,0,0,.5)}
    .tm-tip b{display:block;font-size:.88rem;margin-bottom:4px}
    .tm-tip .r{display:flex;justify-content:space-between;gap:12px;color:#aeb8c2;padding:1px 0}.tm-tip .r span:last-child{color:#fff;font-weight:700}
    .tm-pop{position:absolute;z-index:900;min-width:250px;max-width:330px;padding:8px;display:none;max-height:70%;overflow:auto}
    .tm-pop.open{display:block}
    .tm-pop h5{margin:6px 6px 8px;font-size:.7rem;color:#8b94a0;text-transform:uppercase;letter-spacing:.5px}
    .tm-sp{display:flex;align-items:center;gap:9px;padding:7px 8px;border-radius:8px;cursor:pointer;font-size:.84rem}
    .tm-sp:hover{background:rgba(255,255,255,.07)}
    .tm-sp .rad{width:15px;height:15px;border-radius:50%;border:2px solid #5b6672;flex-shrink:0}
    .tm-sp.act .rad{border-color:var(--primary-color,#00bcd4);background:radial-gradient(var(--primary-color,#00bcd4) 45%,transparent 50%)}
    .tm-sp .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tm-sp .n{font-size:.72rem;color:#8b94a0}
    .tm-sp .eye{width:28px;height:26px;border-radius:6px;border:none;background:transparent;color:#5b6672;cursor:pointer}
    .tm-sp .eye.on{color:#fff}.tm-sp .eye:hover{background:rgba(255,255,255,.1)}
    .tm-fchips{display:flex;flex-wrap:wrap;gap:5px;padding:0 4px 6px}

    .tm-legend{position:absolute;left:10px;bottom:14px;z-index:600;font-size:.74rem}
    .tm-legend summary{list-style:none;cursor:pointer;padding:7px 12px;font-weight:700;color:#cfd6dd;display:flex;align-items:center;gap:7px}
    .tm-legend summary::-webkit-details-marker{display:none}
    .tm-legend .lg{padding:2px 12px 11px;display:grid;gap:7px;min-width:210px}
    .tm-legend .row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .tm-legend .row>span.t{color:#8b94a0;width:62px;font-size:.68rem;text-transform:uppercase;letter-spacing:.4px}
    .tm-legend .it{display:flex;align-items:center;gap:5px;color:#e6e9ee}
    .tm-legend svg{width:22px;height:22px}
    .tm-legend .sw{width:12px;height:12px;border-radius:50%;border:1.5px solid rgba(0,0,0,.6)}

    .tm-panel{grid-column:2;grid-row:1;display:flex;flex-direction:column;background:#14171c;border-left:1px solid rgba(255,255,255,.09);min-width:0;overflow:hidden;z-index:700}
    .tm-root.panel-closed .tm-panel{display:none}
    .tm-tabs{display:flex;align-items:center;gap:2px;padding:8px 8px 0;border-bottom:1px solid rgba(255,255,255,.08);flex-shrink:0}
    .tm-tab{flex:1;padding:9px 4px 10px;border:none;background:transparent;color:#8b94a0;font:800 .72rem var(--tm-f);text-transform:uppercase;letter-spacing:.4px;cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px;display:flex;flex-direction:column;align-items:center;gap:4px}
    .tm-tab i{font-size:.95rem}
    .tm-tab:hover{color:#fff}.tm-tab.on{color:var(--primary-color,#00bcd4);border-bottom-color:var(--primary-color,#00bcd4)}
    .tm-tabs .x{flex:0 0 32px;border:none;background:transparent;color:#8b94a0;cursor:pointer;height:34px;border-radius:8px;margin-bottom:6px}
    .tm-tabs .x:hover{background:rgba(255,255,255,.08);color:#fff}
    .tm-body{flex:1;overflow:auto;padding:14px 14px 22px;min-height:0}
    .tm-sec{margin-bottom:15px}
    .tm-lbl{display:block;font-size:.68rem;color:#8b94a0;text-transform:uppercase;letter-spacing:.5px;font-weight:800;margin-bottom:6px}
    .tm-in{width:100%;box-sizing:border-box;background:#0d0f13;border:1px solid rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:9px 11px;font:600 .88rem var(--tm-f);outline:none}
    .tm-in:focus{border-color:var(--primary-color,#00bcd4)}
    textarea.tm-in{min-height:78px;resize:vertical}
    .tm-seg{display:grid;gap:5px}
    .tm-seg.c2{grid-template-columns:1fr 1fr}.tm-seg.c3{grid-template-columns:repeat(3,1fr)}.tm-seg.c4{grid-template-columns:repeat(4,1fr)}
    .tm-seg .tm-b{height:auto;min-height:38px;padding:7px 6px;flex-direction:column;gap:3px;font-size:.72rem;line-height:1.1}
    .tm-seg.row .tm-b{flex-direction:row}
    .tm-seg .tm-b i{font-size:1rem}
    .tm-step{display:flex;align-items:center;gap:8px}
    .tm-step b{min-width:30px;text-align:center;font-size:1.05rem}
    .tm-step .tm-b{width:34px;height:34px;padding:0;font-size:1.05rem}
    .tm-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .tm-rng{display:flex;align-items:center;gap:10px}.tm-rng input{flex:1}.tm-rng span{min-width:38px;text-align:right;font-size:.8rem;color:#cfd6dd}
    .tm-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
    .tm-chip{padding:4px 9px;border-radius:99px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);color:#cfd6dd;font:700 .72rem var(--tm-f);cursor:pointer}
    .tm-chip:hover{background:rgba(255,255,255,.14);color:#fff}
    .tm-icons{display:grid;grid-template-columns:repeat(8,1fr);gap:4px}
    .tm-icons .tm-b{width:100%;height:34px;padding:0;font-size:.9rem}
    .tm-cols{display:flex;gap:6px;flex-wrap:wrap}
    .tm-cols .dot{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.2);cursor:pointer;padding:0}
    .tm-cols .dot.on{border-color:#fff;box-shadow:0 0 0 2px rgba(255,255,255,.35)}
    .tm-actions{display:flex;gap:7px;margin-top:6px}
    .tm-actions .tm-b{flex:1;height:38px}
    .tm-danger{background:rgba(255,61,61,.12)!important;color:#ff8a8a!important}
    .tm-danger:hover{background:rgba(255,61,61,.25)!important}
    .tm-card{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:11px;padding:11px 12px;margin-bottom:10px}
    .tm-card h4{margin:0 0 8px;font-size:.74rem;color:#8b94a0;text-transform:uppercase;letter-spacing:.5px}
    .tm-fold>h4{cursor:pointer;user-select:none;display:flex;align-items:center;gap:6px}.tm-fold>h4:hover{color:#cfd6dd}.tm-fold>h4 .tm-chev{margin-left:auto;font-size:.7rem;transition:transform .15s;opacity:.7}
    .tm-fold.shut>*:not(h4){display:none !important}.tm-fold.shut>h4{margin:0}.tm-fold.shut>h4 .tm-chev{transform:rotate(-90deg)}.tm-fold.shut{padding-top:10px;padding-bottom:10px}
    .tm-spctl>h4 .tm-ico{margin-left:auto}.tm-spctl>h4 .tm-chev{margin-left:6px}
    .tm-foldbar{display:flex;gap:6px;margin:0 0 8px}.tm-foldbar button{flex:1;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#aab3bd;border-radius:9px;padding:6px 8px;font:700 .72rem var(--tm-f);cursor:pointer}.tm-foldbar button:hover{color:#fff;border-color:rgba(255,255,255,.28)}
    .tm-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-bottom:10px}
    .tm-stat{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:9px 6px;text-align:center}
    .tm-stat b{display:block;font-size:1.25rem;color:#fff}.tm-stat span{font-size:.64rem;color:#8b94a0;text-transform:uppercase;letter-spacing:.3px}
    .tm-bar{display:flex;align-items:center;gap:8px;font-size:.78rem;margin:5px 0}
    .tm-bar .nm{width:92px;color:#cfd6dd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tm-bar .tr{flex:1;height:8px;background:rgba(255,255,255,.08);border-radius:9px;overflow:hidden}
    .tm-bar .tr i{display:block;height:100%;border-radius:9px}
    .tm-bar .v{width:26px;text-align:right;font-weight:800}
    .tm-row{display:flex;gap:10px;align-items:center;padding:8px 9px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);cursor:pointer;margin-bottom:5px}
    .tm-row:hover{background:rgba(255,255,255,.09)}.tm-row.sel{border-color:var(--primary-color,#00bcd4)}
    .tm-row .dot{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:.8rem;flex-shrink:0;border:2px solid rgba(0,0,0,.45)}
    .tm-row .tx{min-width:0;flex:1}.tm-row .tx b{display:block;font-size:.84rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tm-row .tx small{color:#8b94a0;font-size:.7rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}.tm-row .tx small b{display:inline;font-size:inherit}
    .tm-zp2 b,.tm-zst b{display:inline !important;font-size:inherit}
    .tm-row .kl{font-size:.7rem;font-weight:800;padding:2px 7px;border-radius:99px;background:#ffb02e;color:#14110a}.tm-row .kl.hot{background:#ff3d3d;color:#fff}
    .tm-empty{text-align:center;color:#8b94a0;font-size:.84rem;padding:18px 8px;line-height:1.5}
    .tm-empty i{font-size:1.7rem;display:block;margin-bottom:8px;color:#4b5560}
    .tm-keys{display:grid;grid-template-columns:auto 1fr;gap:6px 10px;font-size:.78rem;color:#aeb8c2;text-align:left;margin-top:12px}
    .tm-keys kbd{background:#0d0f13;border:1px solid rgba(255,255,255,.18);border-radius:5px;padding:1px 7px;font:700 .72rem monospace;color:#fff;text-align:center}
    .tm-zc{display:flex;flex-direction:column;gap:9px}
    .tm-rl{display:flex!important;flex-wrap:wrap;align-items:center;gap:4px;margin-top:3px}.tm-rl .tm-sxc{padding:2px 5px}
    .tm-rbest{font:800 .66rem/1 var(--tm-f);padding:3px 6px;border-radius:6px;background:rgba(255,255,255,.07)}
    .tm-rv{font:800 .64rem/1 var(--tm-f);padding:3px 5px;border-radius:6px}.tm-rv.o{color:#ffe9a6;background:rgba(255,210,74,.12)}.tm-rv.c{background:rgba(46,204,113,.12)}
    .tm-rt{font:600 .64rem/1 var(--tm-f);color:#8b94a0}
    .tm-typehd{display:flex;align-items:center;gap:6px;margin:10px 2px 4px;font:800 .68rem/1 var(--tm-f);letter-spacing:.6px;text-transform:uppercase;color:var(--tc)}
    .tm-typehd em{font-style:normal;color:#c9d1d9;letter-spacing:0}.tm-typehd b{margin-left:auto;color:#8b94a0;font-weight:700}
    .tm-zcnt{display:flex;gap:6px}.tm-zcnt>div{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 4px;border-radius:9px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}
    .tm-zcnt b{display:block!important;font:800 1.05rem/1 var(--tm-f)!important;margin:0!important;color:#fff}.tm-zcnt span{font:700 .62rem/1.1 var(--tm-f);color:#9aa4ae;text-transform:uppercase;letter-spacing:.3px;white-space:nowrap}
    .tm-zcnt .m{border-color:rgba(59,158,255,.45);background:rgba(59,158,255,.1)}.tm-zcnt .m b,.tm-zcnt .m span{color:#6db7ff}
    .tm-zcnt .f{border-color:rgba(255,95,162,.45);background:rgba(255,95,162,.1)}.tm-zcnt .f b,.tm-zcnt .f span{color:#ff8cbc}
    .tm-sxw{display:inline-flex;gap:4px}.tm-sxc{font:800 .66rem/1 var(--tm-f);padding:3px 6px;border-radius:6px}.tm-sxc.m{color:#6db7ff;background:rgba(59,158,255,.14)}.tm-sxc.f{color:#ff8cbc;background:rgba(255,95,162,.14)}
    .tm-zp2 .sx{font-style:normal}.tm-zp2.m .sx{color:#6db7ff}.tm-zp2.f .sx{color:#ff8cbc}.tm-zp2 b{display:inline!important;font-size:inherit!important;margin:0!important}
    .tm-zmulti-h{font:800 .64rem/1 var(--tm-f);letter-spacing:1.2px;text-transform:uppercase;color:#7f8a96;margin-bottom:8px}
    .tm-zmulti+.tm-zmulti{margin-top:10px;padding-top:10px;border-top:1px dashed rgba(255,255,255,.16)}
    .tm-zc-foot{margin-top:8px;opacity:.7}
    .tm-zc-h{display:flex;align-items:center;gap:10px}
    .tm-zc-ic{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;border:2px solid rgba(0,0,0,.4);font-size:.9rem}
    .tm-zc-t{font-weight:800;font-size:.92rem;line-height:1.15}.tm-zc-s{font-size:.72rem;color:#9aa5b0;margin-top:2px}
    .tm-zc .tm-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:0}
    .tm-zc .tm-chip{cursor:default;display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:99px;font-size:.72rem;font-weight:700;background:rgba(255,255,255,.07);color:#dfe5ea;border:1px solid rgba(255,255,255,.08)}
    .tm-zc .tm-chip.gold{background:rgba(255,215,0,.14);border-color:rgba(255,215,0,.5);color:#ffe27a}
    .tm-zsec{font-size:.64rem;letter-spacing:.8px;text-transform:uppercase;color:#7f8a96;font-weight:800;margin-bottom:4px}
    .tm-gr{display:flex;align-items:center;gap:8px;padding:5px 0;border-top:1px solid rgba(255,255,255,.06)}
    .tm-gr:first-of-type{border-top:none}
    .tm-gr .gn{min-width:96px;font-size:.74rem;font-weight:700;color:#cfd6dd}.tm-gr .gn i{font-style:normal;color:#8b94a0;font-weight:600}
    .tm-gr .gp{display:flex;flex-wrap:wrap;gap:4px}
    .tm-lv{display:inline-flex;align-items:center;gap:3px;padding:1px 6px 1px 5px;border-radius:7px;font-size:.7rem;font-weight:800;color:var(--c);background:color-mix(in srgb,var(--c) 16%,transparent);border:1px solid color-mix(in srgb,var(--c) 55%,transparent)}
    .tm-lv b{font-weight:900;color:#fff}.tm-lv.g{box-shadow:0 0 8px rgba(255,215,0,.45)}
    .tm-gb{background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:7px 9px;margin-top:6px}
    .tm-gbh{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;font-size:.76rem;font-weight:800;color:#e6ebf0}.tm-gbh i{color:#9fb3bd;margin-right:3px}.tm-gbh small{font-size:.68rem;color:#9aa5b0;font-weight:700}
    .tm-gb .gp{display:flex;flex-wrap:wrap;gap:4px}
    .tm-lvbar{display:flex;height:11px;border-radius:6px;overflow:hidden;background:rgba(255,255,255,.07)}
    .tm-lvbar i{display:block;height:100%}
    .tm-lvleg{display:flex;flex-wrap:wrap;gap:3px 9px;margin-top:5px;font-size:.68rem;color:#aab3bd}.tm-lvleg span{display:inline-flex;align-items:center;gap:4px}.tm-lvleg em{width:8px;height:8px;border-radius:2px;display:inline-block}
    .tm-sechd{display:flex;align-items:center;gap:8px;margin:12px 2px 6px;font-size:.7rem;letter-spacing:.7px;text-transform:uppercase;font-weight:800;color:#9fb3bd}.tm-sechd span{margin-left:auto;background:rgba(255,255,255,.08);border-radius:99px;padding:1px 8px;color:#fff}
    .tm-fl{display:flex;gap:4px;margin-bottom:8px;flex-wrap:wrap}.tm-fl .tm-b{flex:1;min-width:0;padding:0 8px;min-height:34px;gap:5px}
    .tm-tile{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:10px 8px;text-align:center}.tm-tile b{display:block;font-size:1.25rem;line-height:1.1}.tm-tile span{font-size:.66rem;color:#9aa5b0;text-transform:uppercase;letter-spacing:.5px}
    .tm-tilegrid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:10px}
    .tm-stbadge{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:99px;background:rgba(255,255,255,.07)}
    .tm-text.bgd{padding:2px 8px;border-radius:6px}
    .tm-tips{font-size:.8rem;color:#c3ccd4;line-height:1.5;margin:0;padding-left:17px}.tm-tips li{margin-bottom:6px}
    .tm-status{grid-column:1/3;grid-row:2;display:flex;align-items:center;gap:16px;padding:0 14px;background:#101318;border-top:1px solid rgba(255,255,255,.08);font-size:.74rem;color:#9aa5b0;overflow-x:auto;overflow-y:hidden;white-space:nowrap;scrollbar-width:none}
    .tm-status b{color:#fff}.tm-status .sp{flex:1}.tm-status .ok{color:#4caf50}
    .tm-reopen{position:absolute;top:10px;right:10px;z-index:650;display:none;width:42px;height:42px;padding:0}
    .tm-root.panel-closed .tm-reopen{display:flex}
    @media (max-width:860px){
      .tm-root,.tm-root.panel-closed{grid-template-columns:minmax(0,1fr)}
      .tm-panel{position:absolute;left:0;right:0;bottom:30px;top:auto;height:55%;grid-column:1;border-left:none;border-top:1px solid rgba(255,255,255,.15);box-shadow:0 -10px 30px rgba(0,0,0,.5);border-radius:16px 16px 0 0}
      .tm-status{grid-column:1}
      .tm-top{left:58px}
      .tm-legend{display:none}
      .tm-zoom{bottom:auto;top:96px}
      .tm-hint{bottom:66px}
    }`;
    st.textContent += `
    .tm-mg{position:absolute;inset:0;pointer-events:none;z-index:120}
    .tm-mgm{position:absolute;transform:translate(-50%,-50%) scale(var(--inv,1));pointer-events:auto;cursor:pointer;width:26px;height:26px;border-radius:50%;
      display:flex;align-items:center;justify-content:center;font:900 .78rem var(--tm-f,sans-serif);color:#111;background:var(--c);border:2px solid #fff;box-shadow:0 0 0 3px rgba(0,0,0,.45),0 2px 8px rgba(0,0,0,.6)}
    .tm-mgm::after{content:'';position:absolute;right:-4px;top:-4px;width:10px;height:10px;border-radius:50%;background:var(--r);border:2px solid #111}
    .tm-mgm.sel{outline:3px solid #fff;outline-offset:3px}
    .tm-mgm:hover{filter:brightness(1.15)}
    .tm-mg-sp{display:flex;align-items:center;gap:8px;padding:6px 4px;border-bottom:1px solid rgba(255,255,255,.06);font-size:.8rem;cursor:pointer}
    .tm-mg-sp input{accent-color:var(--primary-color,#00bcd4)}
    .tm-mg-sp em{margin-left:auto;font-style:normal;color:#8b94a0;font-size:.72rem}
    .tm-mg-sp.main{cursor:default;color:#ffd24a}
    .tm-mg-row{display:flex;align-items:center;gap:8px;padding:7px 6px;border-radius:8px;cursor:pointer;font-size:.78rem;border:1px solid transparent}
    .tm-mg-row:hover{background:rgba(255,255,255,.05)}.tm-mg-row.on{border-color:var(--primary-color,#00bcd4);background:rgba(0,188,212,.08)}
    .tm-mg-n{flex:0 0 24px;width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:900;color:#111;background:var(--c)}
    .tm-mg-tag{display:inline-block;padding:2px 8px;border-radius:999px;font-size:.7rem;font-weight:800;color:#111;background:var(--r);white-space:nowrap}
    .tm-mg-spc{border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:8px 10px;margin:8px 0;background:rgba(255,255,255,.02)}
    .tm-mg-spc h5{margin:0 0 6px;font-size:.84rem;display:flex;align-items:center;gap:6px}
    .tm-mg-g{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:4px 0 6px}
    .tm-mg-g div{background:rgba(255,255,255,.04);border-radius:6px;padding:4px;text-align:center;font-size:.68rem;color:#aab3bd}
    .tm-mg-g b{display:block;font-size:.95rem;color:#fff}
    .tm-mg-l{font-size:.74rem;color:#c3ccd4;margin:3px 0;line-height:1.5}
    .tm-mg-warn{font-size:.74rem;color:#ffb02e;margin-top:4px}
    .tm-mg-f{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0}
    .tm-mg-f label{font-size:.74rem;color:#c3ccd4;display:flex;align-items:center;gap:4px}
    .tm-mg-f select{background:#1b2027;color:#fff;border:1px solid rgba(255,255,255,.15);border-radius:6px;padding:3px 6px;font-size:.74rem}
    .tm-mg-leg{display:flex;flex-wrap:wrap;gap:10px;font-size:.72rem;color:#aab3bd;margin-top:8px}
    .tm-mg-leg span{display:flex;align-items:center;gap:4px}.tm-mg-leg i{width:12px;height:12px;border-radius:50%;display:inline-block;background:var(--c)}
    `;
    document.head.appendChild(st);
}

/* ==========================================================================
   TELA
   ctx = { save(), toast(msg), confirm(msg, okLabel) -> Promise<bool>, mapUrl,
           reserveName, animalName, animals:[{slug,name}], getInfo(slug) -> info|null, fileBase }
   ========================================================================== */
let ctl = null;

export function renderTacticalMap(host, session, ctx) {
    if (!session) return;
    session.zones = session.zones || []; session.texts = session.texts || []; session.shapes = session.shapes || [];
    session.mapPrefs = session.mapPrefs || {};
    if (ctl) ctl.abort();
    ctl = new AbortController();
    const signal = ctl.signal;
    injectStyle();

    const prefs = session.mapPrefs;
    // fundo do mapa: 'album' (imagem antiga) ou 'game' (mapa oficial do jogo). Mapas já marcados continuam no antigo para as marcações não saírem do lugar.
    ADV_ON = !!(ctx.advanced && ctx.advanced());
    const hasGameMap = !!ctx.gameMapUrl;   // mapa oficial do jogo: liberado para todos (as áreas de spawn precisam dele)
    const mapIsEmpty = !session.zones.length && !session.texts.length && !session.shapes.length;
    if (!prefs.mapSrc) prefs.mapSrc = (hasGameMap && mapIsEmpty) ? 'game' : 'album';
    if (prefs.mapSrc === 'game' && !hasGameMap) prefs.mapSrc = 'album';
    const mapIsEmptyNow = () => !session.zones.length && !session.texts.length && !session.shapes.length;
    const curMapUrl = () => (prefs.mapSrc === 'game' && hasGameMap) ? ctx.gameMapUrl : ctx.mapUrl;
    const animals = (ctx.animals || []).slice();
    const canon = (slug) => { const k = cl(slug); const a = animals.find((x) => cl(x.slug) === k); return a ? a.slug : slug; };
    if (!animals.some((a) => cl(a.slug) === cl(session.animalSlug))) animals.unshift({ slug: session.animalSlug, name: ctx.animalName || session.animalSlug });
    const baseSlug = canon(session.animalSlug);
    const nameOf = (slug) => { const a = animals.find((x) => cl(x.slug) === cl(slug)); return a ? a.name : (slug || ''); };
    const zSp = (z) => canon(z.species || session.animalSlug);
    prefs.active = canon(prefs.active || baseSlug);
    if (!Array.isArray(prefs.visible)) prefs.visible = Array.from(new Set([baseSlug, ...session.zones.filter((z) => !isMarker(z)).map(zSp)]));
    const isVisSp = (slug) => prefs.visible.some((v) => cl(v) === cl(slug));

    // preferências deste navegador
    const presets = lsGet('tmPresets', { type: 'drink', comp: 'rebanho', prio: 'main', icon: 'fa-location-dot', mname: 'Ponto', color: '#f5a020', shape: 'circle', scolor: '#ffa500', tcolor: '#ffffff' });
    const filters = lsGet('tmFilters', { drink: true, feed: true, rest: true, solo_m: true, solo_f: true, solo_u: true, casal: true, rebanho: true, main: true, secondary: true, markers: true, shapes: true, texts: true, pressure: false });
    const savePresets = () => lsSet('tmPresets', presets);
    const saveFilters = () => lsSet('tmFilters', filters);

    /* ---------- estado ---------- */
    let tool = 'select';          // select | zone | marker | shape | text
    let sel = null;               // { k:'z'|'t'|'s', i }
    let tab = 'edit';
    let panelOpen = true;
    let savedAt = null;
    const view = { s: 1, x: 0, y: 0, fit: 1, moved: false };

    /* ---------- estrutura ---------- */
    host.innerHTML = `
    <div class="tm-root" id="tm-root">
      <div class="tm-stage" id="tm-stage">
        <div class="tm-vp" id="tm-vp">
          <div class="tm-content" id="tm-content">
            <img class="tm-img" id="tm-img" draggable="false" alt="">
            <div class="tm-spawn" id="tm-spawn"><canvas id="tm-spawn-cv" width="1024" height="1024"></canvas><div class="tm-spawn-lb" id="tm-spawn-lb"></div></div>
            <div class="tm-poi" id="tm-poi"></div>
            <div class="tm-fuj" id="tm-fuj"></div>
            <svg class="tm-svg" id="tm-svg" viewBox="0 0 100 100" preserveAspectRatio="none"></svg>
            <div class="tm-pins" id="tm-pins"></div>
            <div class="tm-mg" id="tm-mg"></div>
            <div class="tm-texts" id="tm-texts"></div>
          </div>
        </div>

        <div class="tm-rail tm-box" id="tm-rail">
          <button class="tm-b" data-tool="select" data-tip="Selecionar / mover  (V)"><i class="fas fa-arrow-pointer"></i></button>
          <button class="tm-b" data-tool="zone" data-tip="Marcar zona de animal  (P)"><i class="fas fa-location-dot"></i></button>
          <button class="tm-b" data-tool="marker" data-tip="Pino livre (barraca, torre...)  (M)"><i class="fas fa-flag"></i></button>
          <button class="tm-b" data-tool="shape" data-tip="Forma  (S)"><i class="fas fa-shapes"></i></button>
          <button class="tm-b" data-tool="text" data-tip="Texto  (T)"><i class="fas fa-font"></i></button>
          <div class="hr"></div>
          <button class="tm-b" id="tm-undo" data-tip="Desfazer  (Ctrl+Z)"><i class="fas fa-rotate-left"></i></button>
          <button class="tm-b" id="tm-redo" data-tip="Refazer  (Ctrl+Y)"><i class="fas fa-rotate-right"></i></button>
          <button class="tm-b" id="tm-fit" data-tip="Ajustar à tela  (0)"><i class="fas fa-expand"></i></button>
        </div>

        <div class="tm-top" id="tm-top">
          <div class="tm-box"><button class="tm-chipbtn" id="tm-sp-btn"></button></div>
          <div class="tm-box tm-ctx hide" id="tm-ctx"></div>
          <div class="tm-box"><button class="tm-chipbtn" id="tm-f-btn"><i class="fas fa-filter"></i> Filtros <small id="tm-f-n"></small></button></div>
          <div class="tm-box"><button class="tm-chipbtn" id="tm-ly-btn" title="Mostrar ou ocultar postos avançados, barracas e estruturas"><i class="fas fa-layer-group"></i> Camadas</button></div>
          <div class="tm-box"><button class="tm-chipbtn tm-fuj-btn" id="tm-fuj-btn" style="display:none" title="Onde os fujões foram parar"><i class="fas fa-person-running"></i> Fujões <b>0</b></button></div>
          <div class="tm-box"><button class="tm-chipbtn" id="tm-main-btn" title="Mostrar só as zonas principais"><i class="fas fa-star" style="color:#ffd24a"></i> <span>Só principais</span></button></div>
        </div>
        <div class="tm-box tm-pop" id="tm-pop"></div>

        <details class="tm-box tm-legend" id="tm-legend"><summary><i class="fas fa-circle-info"></i> Legenda</summary><div class="lg" id="tm-lg"></div></details>

        <div class="tm-zoom tm-box">
          <button class="tm-b" id="tm-zin" data-tip="Aproximar (+)"><i class="fas fa-plus"></i></button>
          <button class="tm-b" id="tm-zout" data-tip="Afastar (-)"><i class="fas fa-minus"></i></button>
          <div class="lbl" id="tm-zlbl">100%</div>
        </div>
        <button class="tm-b tm-box tm-reopen" id="tm-reopen" title="Abrir painel"><i class="fas fa-sliders"></i></button>
        <div class="tm-hint" id="tm-hint"></div>
        <div class="tm-tip" id="tm-tip"></div>
      </div>

      <aside class="tm-panel" id="tm-panel">
        <div class="tm-tabs" id="tm-tabs">
          <button class="tm-tab" data-tab="edit"><i class="fas fa-pen"></i>Editar</button>
          <button class="tm-tab" data-tab="list"><i class="fas fa-list-ul"></i>Zonas</button>
          <button class="tm-tab" data-tab="manage"><i class="fas fa-chart-pie"></i>Manejo</button>
          <button class="tm-tab" data-tab="data"><i class="fas fa-file-export"></i>Dados</button>
          <button class="tm-tab" data-tab="camp" id="tm-tab-camp" title="Gerenciador de Barracas: perfis de posicionamento"><i class="fas fa-campground"></i>Barracas</button>
          <button class="tm-tab" data-tab="spawn" id="tm-tab-spawn" style="display:none"><i class="fas fa-draw-polygon"></i>Spawn</button>
          <button class="tm-tab" data-tab="multi" id="tm-tab-multi" style="display:none" title="Grinds compartilhados"><i class="fas fa-layer-group"></i>Multi</button>
          <button class="x" id="tm-close" title="Recolher painel"><i class="fas fa-chevron-right"></i></button>
        </div>
        <div class="tm-body" id="tm-body"></div>
      </aside>

      <div class="tm-status" id="tm-status"></div>
    </div>`;

    const $ = (id) => host.querySelector('#' + id);
    const root = $('tm-root'), stage = $('tm-stage'), vp = $('tm-vp'), content = $('tm-content'), img = $('tm-img');
    const svg = $('tm-svg'), pinsLayer = $('tm-pins'), textLayer = $('tm-texts'), spawnCv = $('tm-spawn-cv'), spawnLb = $('tm-spawn-lb');
    const body = $('tm-body'), ctxBar = $('tm-ctx'), pop = $('tm-pop'), tip = $('tm-tip'), hintEl = $('tm-hint');

    let hintT = null;
    const hint = (m) => { hintEl.textContent = m; hintEl.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => hintEl.classList.remove('show'), 2400); };

    /* ---------- salvar / histórico ---------- */
    let saveT = null;
    const scheduleSave = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { ctx.save(); savedAt = new Date(); } catch (e) { console.error(e); } renderStatus(); }, 600); };
    const snap = () => JSON.stringify({ z: session.zones, t: session.texts, s: session.shapes });
    let hist = [snap()], hi = 0, commitT = null;
    const syncHist = () => { $('tm-undo').disabled = hi <= 0; $('tm-redo').disabled = hi >= hist.length - 1; };
    const commit = () => { clearTimeout(commitT); const cur = snap(); if (cur === hist[hi]) return; hist = hist.slice(0, hi + 1); hist.push(cur); if (hist.length > 80) hist.shift(); hi = hist.length - 1; syncHist(); };
    const commitSoon = () => { clearTimeout(commitT); commitT = setTimeout(commit, 600); };
    const restore = (n) => { hi = n; const o = JSON.parse(hist[hi]); session.zones = o.z; session.texts = o.t; session.shapes = o.s; sel = null; renderAll(); scheduleSave(); syncHist(); };
    const undo = () => { commit(); if (hi > 0) { restore(hi - 1); hint('Desfeito'); } };
    const redo = () => { if (hi < hist.length - 1) { restore(hi + 1); hint('Refeito'); } };
    $('tm-undo').onclick = undo; $('tm-redo').onclick = redo;

    /* ---------- visão (zoom / mover) ---------- */
    const apply = () => {
        content.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.s})`;
        const inv = 1 / view.s; pinsLayer.style.setProperty('--inv', inv); { const ml = host.querySelector('#tm-mg'); if (ml) ml.style.setProperty('--inv', inv); } textLayer.style.setProperty('--inv', inv); spawnLb.style.setProperty('--inv', inv); { const pl = host.querySelector('#tm-poi'); if (pl) pl.style.setProperty('--inv', inv); const fl = host.querySelector('#tm-fuj'); if (fl) fl.style.setProperty('--inv', inv); } spawnLb.classList.toggle('compact', view.s < (view.fit || 1) * 1.7);
        $('tm-zlbl').textContent = Math.round(view.s / (view.fit || 1) * 100) + '%';
        renderStatus();
    };
    const doFit = () => {
        const w = img.naturalWidth, h = img.naturalHeight, cw = vp.clientWidth, ch = vp.clientHeight; if (!w || !h || !cw || !ch) return;
        view.fit = Math.min(cw / w, ch / h); view.s = view.fit; view.x = (cw - w * view.s) / 2; view.y = (ch - h * view.s) / 2; view.moved = false; apply();
    };
    const minS = () => (view.fit || 1) * 0.4, maxS = () => Math.max(8, (view.fit || 1) * 8);
    const zoomAt = (f, cx, cy) => { const s2 = clamp(view.s * f, minS(), maxS()), k = s2 / view.s; view.x = cx - (cx - view.x) * k; view.y = cy - (cy - view.y) * k; view.s = s2; view.moved = true; apply(); };
    const zoomCenter = (f) => zoomAt(f, vp.clientWidth / 2, vp.clientHeight / 2);
    $('tm-zin').onclick = () => zoomCenter(1.25); $('tm-zout').onclick = () => zoomCenter(1 / 1.25); $('tm-fit').onclick = doFit;
    vp.addEventListener('wheel', (e) => { e.preventDefault(); const r = vp.getBoundingClientRect(); zoomAt(e.deltaY > 0 ? 1 / 1.15 : 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false, signal });
    vp.addEventListener('dblclick', (e) => { if (tool !== 'select' || e.target.closest('.tm-pin,.tm-text,.tm-shape')) return; const r = vp.getBoundingClientRect(); zoomAt(1.8, e.clientX - r.left, e.clientY - r.top); }, { signal });
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!view.moved) doFit(); }); ro.observe(vp); signal.addEventListener('abort', () => ro.disconnect()); }
    const toPct = (cx, cy) => { const r = content.getBoundingClientRect(); return { x: clamp((cx - r.left) / r.width * 100, 0, 100), y: clamp((cy - r.top) / r.height * 100, 0, 100) }; };
    const centerPct = () => { const r = vp.getBoundingClientRect(); return toPct(r.left + r.width / 2, r.top + r.height / 2); };

    /* ---------- horário de comida e zonas encontradas ---------- */
    const foodSlots = (slug) => {
        const m = new Map();
        session.zones.forEach((z) => { if (isMarker(z) || (z.type || 'drink') !== 'feed' || cl(zSp(z)) !== cl(slug)) return; const sl = slotOf(z.time); if (sl) { const e = m.get(sl.key) || { ...sl, n: 0, an: 0 }; e.n++; const c = zoneCounts(z); e.an += c.m + c.f + c.u; m.set(sl.key, e); } });
        if (!m.size) ((ctx.getInfo && ctx.getInfo(slug) && ctx.getInfo(slug).schedules) || []).filter((x) => x.type === 'eat' || x.type === 'feed').forEach((x) => { const sl = slotOf(x.time); if (sl && !m.has(sl.key)) m.set(sl.key, { ...sl, n: 0, an: 0 }); });
        return [...m.values()].sort((a, b) => a.a - b.a);
    };
    const foodWant = (slug) => (prefs.foodSlot || {})[slug] || '';
    const statOf = (slug) => { const g = prefs.gameStats || {}; const k = Object.keys(g).find((x) => cl(x) === cl(slug)); return k ? g[k] : null; };
    const slotChips = (slug, act) => { const sl = foodSlots(slug), want = foodWant(slug); return `<button class="tm-chip${want ? '' : ' on'}" data-act="${act}" data-v=""${want ? '' : ' style="color:#7dffb0"'}>Todos</button>` + sl.map((x) => `<button class="tm-chip" data-act="${act}" data-v="${x.key}"${want === x.key ? ' style="color:#7dffb0;border-color:#7dffb0"' : ''}>${x.label}${x.n ? ` · ${x.n}` : ''}</button>`).join(''); };

    /* ---------- visibilidade (animal + filtros) ---------- */
    const zoneVisible = (z) => {
        if (isMarker(z)) return filters.markers !== false;
        if (!isVisSp(zSp(z))) return false;
        if (filters[z.type || 'drink'] === false) return false;
        if ((z.type || 'drink') === 'feed') { const want = (prefs.foodSlot || {})[zSp(z)]; if (want) { const sl = slotOf(z.time); if (sl && sl.key !== want) return false; } }
        if (filters[compKey(z)] === false) return false;
        if (filters[(z.priority || 'main') === 'main' ? 'main' : 'secondary'] === false) return false;
        if (filters.pressure && !((+z.kills || 0) >= 3)) return false;
        return true;
    };

    /* ---------- desenho do mapa ---------- */
    // ---- zonas: vagas de macho (pelos tipos de bando que o jogo define) e melhor macho
    const zDefOf = (slug) => { try { const st = SPW.st; if (!st) return null; const x = st.species.find((s_) => s_.def && (cl(s_.slug || '') === cl(slug) || cl(s_.key) === cl(slug) || (s_.slug && cl(canon(s_.slug)) === cl(slug)))); return x ? x.def : null; } catch (e) { return null; } };
    const zVac = (z) => {
        if (!ADV_ON || isMarker(z)) return null;
        const def = zDefOf(zSp(z)); if (!def) return null;
        const TY = (def.grupos || []).filter((g) => g.max > 1).map((g) => ({ max: g.max, M: g.max_m != null ? g.max_m : (g.machos ? g.max : 0), F: g.max_f != null ? g.max_f : (g.femeas ? g.max : 0) }));
        if (!TY.length) return null;
        let open = 0, groups = 0, closed = 0, maxM = 0;
        (z.gameGroups || []).forEach((g) => {
            const n = +g.n || 0, m = +g.m || 0, f = +g.f || 0; if (n < 2) return;
            const C = TY.filter((t) => n <= t.max && m <= t.M && f <= t.F); if (!C.length) return;
            groups++; maxM = Math.max(maxM, ...C.map((t) => t.M));
            const r = Math.max(0, ...C.map((t) => Math.min(t.max - n, t.M - m)));
            if (r > 0) open += r; else closed++;
        });
        return groups ? { open, groups, closed, maxM } : null;
    };
    const zBestM = (z, sg) => { let b = 0; (z.gameGroups || []).forEach((g) => (g.a || []).forEach((x) => { if (x[0] === 1) b = Math.max(b, lvShown(z, x, sg)); })); return b; };
    const zPrio = (z) => (z.priority || 'main') === 'main';
    let pinEls = [];
    const pinHTML = (z) => {
        if (isMarker(z)) {
            const c = z.color || '#f5a020';
            return `<svg viewBox="0 0 48 48" class="tm-pin-svg"><circle cx="24" cy="24" r="17" fill="${c}" stroke="#fff" stroke-width="2.6"/></svg><i class="fas ${esc(z.icon || 'fa-location-dot')} tm-g" style="color:${glyphColor(c)}"></i>`;
        }
        const k = compKey(z), c = COMP[k].color, t = z.type || 'drink', main = (z.priority || 'main') === 'main';
        const cnt = zoneCounts(z);
        let badge = '';
        if (k === 'rebanho' || k === 'casal') badge += `<span class="tm-bdg mm">♂${cnt.m}</span>`;
        else if (COMP[k].sym) badge += `<span class="tm-bdg br">${COMP[k].sym}</span>`;
        const v = zVac(z);
        if (v && v.open) badge += `<span class="tm-bdg vo" title="Aceita mais ${v.open} macho(s)">+${v.open}</span>`; else if (v) badge += '<span class="tm-bdg vc" title="Fechada para macho">🔒</span>';
        const kills = +z.kills || 0;
        const kb = kills > 0 ? `<span class="tm-bdg tr${kills >= 3 ? ' hot' : ''}" title="Abates nesta zona">✕${kills}</span>` : '';
        const bl = zBestM(z, getShowGreat());
        const lvb = bl ? `<span class="tm-bdg lv" style="background:${LV_COL[bl]}" title="Melhor macho: nível ${bl}">${bl === 10 ? '★' : bl}</span>` : '';
        return `${bodySVG(t, c, main)}<i class="fas ${TYPES[t].icon} tm-g" style="color:${glyphColor(c)}"></i>${badge}${kb}${lvb}`;
    };
    const multiSp = () => prefs.visible.length > 1;
    const labelOf = (z) => z.name || (isMarker(z) ? '' : (multiSp() ? nameOf(zSp(z)) : ''));

    const renderPins = () => {
        pinsLayer.innerHTML = ''; pinEls = [];
        session.zones.forEach((z, i) => {
            if (!zoneVisible(z)) return;
            const d = document.createElement('div');
            d.className = 'tm-pin' + (isMarker(z) ? '' : (z.priority || 'main') === 'main' ? ' main' : ' sec') + (sel && sel.k === 'z' && sel.i === i ? ' sel' : '') + (z.goneFromGame ? ' gone' : '');
            d.style.left = z.x + '%'; d.style.top = z.y + '%'; d.style.setProperty('--ps', (parseFloat(z.scale) || 1) * (prefs.pinScale || PIN_DEF));
            d.style.setProperty('--c', isMarker(z) ? (z.color || '#f5a020') : COMP[compKey(z)].color);
            d.innerHTML = pinHTML(z) + (labelOf(z) ? `<div class="tm-pl">${esc(labelOf(z))}</div>` : '');
            d.addEventListener('pointerdown', (e) => startDrag(e, 'z', i));
            d.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !drag) showTip(z, d); });
            d.addEventListener('pointerleave', () => { tip.style.display = 'none'; });
            pinsLayer.appendChild(d); pinEls[i] = d;
        });
        renderMG();
    };
    /* ---------- card de informações da zona (balão e painel) ---------- */
    const zoneCardHTML = (z, inPanel) => {
        const k = compKey(z), c = zoneCounts(z), t = z.type || 'drink', sg = getShowGreat(), tot = c.m + c.f + c.u, main = zPrio(z);
        // sem nome do animal (já está no topo do mapa) e sem horário (fica no painel da zona)
        const title = z.name || `Zona de ${TYPES[t].label.toLowerCase()}`;
        const sub = groupSummary(z) ? esc(groupSummary(z)) : COMP[k].label;
        const hasLv = zoneHasLv(z), rows = groupRows(z, sg), bm = zBestM(z, sg), kills = +z.kills || 0, v = zVac(z);
        const zfound = (zp) => { if (!zp || !inPanel) return ''; const f = zp.filter((x) => x).length, all = f === zp.length; return `<div class="tm-zc-zf">${all ? '<span class="tm-zfull">✓ Todas as zonas do grupo encontradas</span>' : `Zonas do grupo encontradas: <b>${f} de ${zp.length}</b>`}</div>`; };
        // cada animal: símbolo do sexo na cor do sexo + "Nv" (para não confundir nível com quantidade)
        const pill = (p_) => `<span class="tm-zp2 ${p_.sex}${p_.great ? ' g' : ''}" style="--c:${p_.lv ? LV_COL[p_.lv] : '#6b7480'}" title="${p_.sex === 'm' ? 'Macho' : 'Fêmea'}${p_.lv ? ' · nível ' + p_.lv : ''}"><i class="sx">${p_.sex === 'm' ? '♂' : '♀'}</i>${p_.lv ? ` <b>${p_.great ? '★' : 'Nv' + p_.lv}</b>` : ''}</span>`;
        const sexCnt = (m, f) => `<span class="tm-sxc m">♂ ${m}</span><span class="tm-sxc f">♀ ${f}</span>`;
        const grp = (r, lab) => `<div class="tm-zg"><div class="h"><b>${lab}</b><span class="tm-sxw">${sexCnt(r.m, r.f)}</span></div>${zfound(r.zp)}<div class="p">${r.pills.map(pill).join('')}</div></div>`;
        const herds = rows.filter((r) => r.n >= 2), solos = rows.filter((r) => r.n < 2);
        const herdsH = herds.slice(0, inPanel ? 20 : 4).map((r) => grp(r, r.n === 2 ? (r.m === 1 && r.f === 1 ? 'Casal' : 'Dupla') : `Rebanho · ${r.n}`)).join('') + (!inPanel && herds.length > 4 ? `<div class="tm-zc-s">+ ${herds.length - 4} grupo(s): clique para ver</div>` : '');
        const soloP = solos.flatMap((r) => r.pills).sort((a, b) => b.lv - a.lv);
        const solosH = soloP.length ? `<div class="tm-zg"><div class="h"><b>Solitário${soloP.length > 1 ? 's' : ''}</b><span class="tm-sxw">${sexCnt(soloP.filter((x) => x.sex === 'm').length, soloP.filter((x) => x.sex === 'f').length)}</span></div><div class="p">${soloP.map(pill).join('')}</div></div>` : '';
        const vacH = v && !inPanel ? `<div class="tm-zst ${v.open ? (main ? 'ok' : 'warn') : 'lock'}"><i class="fas ${v.open ? 'fa-arrow-right-to-bracket' : 'fa-lock'}"></i><div><b>${v.open ? `Aceita +${v.open} ♂` : 'Fechada para macho'}</b></div></div>` : v ? (v.open
            ? (main ? `<div class="tm-zst ok"><i class="fas fa-arrow-right-to-bracket"></i><div><b>Aceita +${v.open} ♂.</b> Machos abatidos nas outras zonas podem vir completar estes bandos: bom numa principal.</div></div>`
                    : `<div class="tm-zst warn"><i class="fas fa-triangle-exclamation"></i><div><b>Aceita +${v.open} ♂</b> (máx. ${v.maxM} por bando). Machos abatidos nas principais podem vir para cá. Para fechar, deixe os machos daqui vivos.</div></div>`)
            : `<div class="tm-zst lock"><i class="fas fa-lock"></i><div><b>Fechada para macho.</b> ${main ? 'Fujão não cai aqui.' : 'Fujão das principais não vem para cá.'}</div></div>`) : '';
        const lvOnly = hasLv && inPanel ? lvTally([z], sg) : null;
        const chipsH = (bm || kills || (ADV_ON && z.greatMark)) ? `<div class="tm-chips">${bm ? `<span class="tm-chip" style="color:${LV_COL[bm]}">Melhor macho: ${bm === 10 ? '★ Great One' : 'Nv ' + bm}</span>` : ''}${kills ? `<span class="tm-chip" style="color:${kills >= 3 ? '#ff6b6b' : '#ffb02e'}">${kills} abate${kills > 1 ? 's' : ''}</span>` : ''}${ADV_ON && z.greatMark ? '<span class="tm-chip gold">★ Great One (sua marcação)</span>' : ''}</div>` : '';
        return `<div class="tm-zc">
          <div class="tm-zc-h"><span class="tm-zc-ic${main ? ' main' : ''}" style="background:${COMP[k].color};color:${glyphColor(COMP[k].color)}"><i class="fas ${TYPES[t].icon}"></i></span>
            <div style="flex:1;min-width:0"><div class="tm-zc-t">${esc(title)}</div><div class="tm-zc-s">${sub}</div></div>
            <span class="tm-zc-pr${main ? '' : ' sec'}">${main ? '★ PRINCIPAL' : 'SECUNDÁRIA'}</span></div>
          <div class="tm-zcnt"><div class="m"><b>${c.m}</b><span>♂ ${c.m === 1 ? 'macho' : 'machos'}</span></div><div class="f"><b>${c.f}</b><span>♀ ${c.f === 1 ? 'fêmea' : 'fêmeas'}</span></div>${c.u ? `<div class="u"><b>${c.u}</b><span>? sem sexo</span></div>` : ''}<div class="t"><b>${tot}</b><span>${tot === 1 ? 'animal' : 'animais'}</span></div></div>
          ${chipsH}
          ${vacH}
          ${rows.length ? herdsH + solosH : ''}
          ${rows.length && !hasLv ? '<div class="tm-zc-s" style="font-style:italic">Níveis indisponíveis: sincronize as zonas de novo.</div>' : ''}
          ${lvOnly && Object.keys(lvOnly).length ? `<div class="tm-zsec" style="margin-top:6px">Resumo de níveis</div><div class="tm-chips">${Object.keys(lvOnly).map(Number).sort((a, b) => b - a).map((l) => `<span class="tm-lv${l === 10 ? ' g' : ''}" style="--c:${LV_COL[l]}"><b>${l === 10 ? '★10' : 'Nv ' + l}</b>×${lvOnly[l]}</span>`).join('')}</div>` : ''}
          ${z.notes ? `<div class="tm-zc-s" style="color:#c3ccd4;margin-top:6px">${esc(String(z.notes).slice(0, inPanel ? 400 : 110))}</div>` : ''}
        </div>`;
    };
    // zonas no mesmo lugar (ex.: bebida e comida juntas): cada tipo vira uma seção separada no balão
    const TYPE_ORDER = { drink: 0, feed: 1, rest: 2 };
    const sameSpot = (z) => session.zones.filter((o) => o === z || (!isMarker(o) && zoneVisible(o) && cl(zSp(o)) === cl(zSp(z)) && Math.abs(o.x - z.x) < 0.45 && Math.abs(o.y - z.y) < 0.45))
        .sort((a, b) => (a === z ? -1 : b === z ? 1 : 0) || (TYPE_ORDER[a.type || 'drink'] - TYPE_ORDER[b.type || 'drink']));
    const showTip = (z, d) => {
        const r = d.getBoundingClientRect(), sr = stage.getBoundingClientRect();
        let h;
        if (isMarker(z)) h = `<b>${esc(z.name || 'Pino livre')}</b>${z.notes ? `<div class="r"><span>${esc(String(z.notes).slice(0, 120))}</span></div>` : ''}`;
        else {
            const here = sameSpot(z);
            h = here.length > 1
                ? `<div class="tm-zmulti-h">${here.length} zonas neste local</div>` + here.map((o) => `<div class="tm-zmulti">${zoneCardHTML(o, false)}</div>`).join('') + '<div class="tm-zc-s tm-zc-foot">Clique na zona para editar</div>'
                : zoneCardHTML(z, false) + '<div class="tm-zc-s tm-zc-foot">Clique na zona para editar</div>';
        }
        tip.innerHTML = h; tip.style.display = 'block';
        let left = r.right - sr.left + 10, top = r.top - sr.top - 6;
        if (left + 320 > sr.width) left = r.left - sr.left - tip.offsetWidth - 10;
        if (top + tip.offsetHeight > sr.height - 10) top = sr.height - tip.offsetHeight - 10;
        tip.style.left = Math.max(8, left) + 'px'; tip.style.top = Math.max(8, top) + 'px';
    };

    const renderShapes = () => {
        svg.innerHTML = '';
        if (filters.shapes === false) return;
        const NS = 'http://www.w3.org/2000/svg';
        session.shapes.forEach((sh, i) => {
            if (sh.x === undefined) return;
            const size = (parseFloat(sh.scale) || 3) * 1.5, th = parseFloat(sh.strokeWidth) || 0.3, col = sh.color || '#ffa500';
            const mk = () => {
                let e;
                if (sh.type === 'square') { e = document.createElementNS(NS, 'rect'); e.setAttribute('x', sh.x - size / 2); e.setAttribute('y', sh.y - size / 2); e.setAttribute('width', size); e.setAttribute('height', size); }
                else if (sh.type === 'triangle') { e = document.createElementNS(NS, 'polygon'); const h = size * 0.866; e.setAttribute('points', `${sh.x},${sh.y - h / 2} ${sh.x - size / 2},${sh.y + h / 2} ${sh.x + size / 2},${sh.y + h / 2}`); }
                else if (sh.type === 'x') { e = document.createElementNS(NS, 'path'); const s2 = size / 2; e.setAttribute('d', `M ${sh.x - s2} ${sh.y - s2} L ${sh.x + s2} ${sh.y + s2} M ${sh.x - s2} ${sh.y + s2} L ${sh.x + s2} ${sh.y - s2}`); }
                else { e = document.createElementNS(NS, 'circle'); e.setAttribute('cx', sh.x); e.setAttribute('cy', sh.y); e.setAttribute('r', size / 2); }
                return e;
            };
            const vis = mk(); vis.setAttribute('fill', sh.fill && sh.type !== 'x' ? col : 'none'); vis.setAttribute('fill-opacity', '.2');
            vis.setAttribute('stroke', col); vis.setAttribute('stroke-width', th); vis.setAttribute('stroke-linejoin', 'round');
            vis.setAttribute('class', 'tm-shape' + (sel && sel.k === 's' && sel.i === i ? ' sel' : ''));
            svg.appendChild(vis);
            const hit = mk(); hit.setAttribute('fill', 'none'); hit.setAttribute('stroke', 'transparent'); hit.setAttribute('stroke-width', Math.max(th, 1.4));
            hit.setAttribute('class', 'tm-shape'); hit.style.pointerEvents = 'stroke';
            hit.addEventListener('pointerdown', (e) => startDrag(e, 's', i));
            svg.appendChild(hit);
        });
    };
    const renderTexts = () => {
        textLayer.innerHTML = '';
        if (filters.texts === false) return;
        session.texts.forEach((t, i) => {
            const d = document.createElement('div');
            d.className = 'tm-text' + (sel && sel.k === 't' && sel.i === i ? ' sel' : '');
            d.textContent = t.content || 'Texto'; d.style.left = t.x + '%'; d.style.top = t.y + '%';
            const al = t.align || 'left';
            d.style.color = t.color || '#fff'; d.style.fontSize = Math.min(t.fontSize || 16, 90) + 'px';
            d.style.fontFamily = TEXT_FONTS[t.family] ? TEXT_FONTS[t.family][1] : 'inherit';
            d.style.fontWeight = t.bold === false ? '500' : '800'; d.style.fontStyle = t.italic ? 'italic' : 'normal';
            d.style.textDecoration = t.underline ? 'underline' : 'none'; d.style.textAlign = al;
            d.style.textTransform = t.caps ? 'uppercase' : 'none'; d.style.letterSpacing = (t.spacing || 0) + 'px';
            d.style.opacity = t.opacity != null ? t.opacity : 1;
            d.style.setProperty('--rot', (+t.rotate || 0) + 'deg');
            d.style.setProperty('--tx', al === 'center' ? '-50%' : al === 'right' ? '-100%' : '0%'); d.style.setProperty('--to', al === 'center' ? '50%' : al === 'right' ? '100%' : '0%');
            if (t.bg) { d.classList.add('bgd'); d.style.background = t.bg; d.style.textShadow = 'none'; }
            const ol = t.outline == null ? 'thin' : t.outline;
            if (!t.bg) d.style.textShadow = ol === 'none' ? 'none' : ol === 'thick' ? '0 0 2px #000,0 0 2px #000,0 0 4px #000,0 0 4px #000,0 0 6px #000' : '0 0 3px #000,0 0 3px #000';
            d.addEventListener('pointerdown', (e) => startDrag(e, 't', i));
            textLayer.appendChild(d);
        });
    };
    const renderItems = () => { renderPins(); renderShapes(); renderTexts(); };

    /* ---------- seleção ---------- */
    const list = (k) => (k === 'z' ? session.zones : k === 't' ? session.texts : session.shapes);
    const cur = () => (sel ? list(sel.k)[sel.i] : null);
    const openPanel = () => { panelOpen = true; root.classList.remove('panel-closed'); };
    const select = (k, i) => { sel = { k, i }; tab = 'edit'; openPanel(); renderItems(); renderPanel(); };
    const clearSel = () => { if (!sel) return; sel = null; renderItems(); if (tab === 'edit') renderPanel(); };

    let drag = null;
    const startDrag = (e, k, i) => {
        if (calib && k === 'z') {
            e.stopPropagation(); e.preventDefault(); tip.style.display = 'none';
            if (calib.pending) { const q = toPct(e.clientX, e.clientY); calib.pairs.push({ gx: calib.pending.gx, gy: calib.pending.gy, x: q.x, y: q.y }); calib.pending = null; renderCalibBar(); return; }
            const z = session.zones[i];
            if (z && z.gx != null) { calib.pending = { gx: z.gx, gy: z.gy, name: nameOf(zSp(z)) }; hint('Agora clique no mapa onde esta zona realmente está'); renderCalibBar(); }
            else hint('Escolha uma zona importada do jogo');
            return;
        }
        if (tool !== 'select') return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.stopPropagation(); e.preventDefault(); tip.style.display = 'none';
        drag = { k, i, moved: false, sx: e.clientX, sy: e.clientY };
        if (!sel || sel.k !== k || sel.i !== i) select(k, i);
    };

    /* ---------- criar ---------- */
    const COMP_SET = { solo_m: { herdType: 'solo', sex: 'male' }, solo_f: { herdType: 'solo', sex: 'female' }, solo_u: { herdType: 'solo', sex: '' }, casal: { herdType: 'casal', sex: '' }, rebanho: { herdType: 'rebanho', sex: '' } };
    const created = (list_, i) => { commit(); scheduleSave(); select(list_, i); };
    const addZone = (p) => {
        const z = { id: Date.now() + Math.random(), kind: 'zone', species: prefs.active, type: presets.type, priority: presets.prio, scale: 1, kills: 0, males: 0, females: 0, x: p.x, y: p.y, name: '', notes: '', time: '' };
        Object.assign(z, COMP_SET[presets.comp] || COMP_SET.rebanho);
        if (!prefs.visible.some((v) => cl(v) === cl(prefs.active))) prefs.visible.push(prefs.active);
        session.zones.push(z); created('z', session.zones.length - 1);
    };
    const addMarker = (p) => { session.zones.push({ id: Date.now() + Math.random(), kind: 'marker', icon: presets.icon, color: presets.color, name: presets.mname || '', notes: '', scale: 1, x: p.x, y: p.y }); created('z', session.zones.length - 1); };
    const addShape = (p) => { session.shapes.push({ id: Date.now() + Math.random(), type: presets.shape, x: p.x, y: p.y, scale: 5, color: presets.scolor, strokeWidth: 0.3, fill: false }); created('s', session.shapes.length - 1); };
    const addText = (p) => { session.texts.push({ id: Date.now() + Math.random(), x: p.x, y: p.y, content: 'Texto', color: presets.tcolor, fontSize: 18 }); created('t', session.texts.length - 1); };
    const placeAt = (p) => { if (tool === 'zone') addZone(p); else if (tool === 'marker') addMarker(p); else if (tool === 'shape') addShape(p); else if (tool === 'text') addText(p); };

    /* ---------- ponteiros (mouse + toque + pinça) ---------- */
    const pts = new Map(); let pan = null, pinch = null, lp = null;
    vp.addEventListener('pointerdown', (e) => {
        if (tool === 'select' && e.target.closest('.tm-pin,.tm-text,.tm-shape')) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        closePop();
        vp.setPointerCapture?.(e.pointerId);
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.size === 1) {
            pan = { sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false };
            vp.style.cursor = 'grabbing';
            if (e.pointerType !== 'mouse' && tool === 'select') {
                clearTimeout(lp); const px = e.clientX, py = e.clientY;
                lp = setTimeout(() => { if (pan && !pan.moved && pts.size === 1) { pan = null; addZone(toPct(px, py)); navigator.vibrate?.(30); } }, 650);
            }
        } else if (pts.size === 2) {
            clearTimeout(lp); pan = null;
            const [a, b] = [...pts.values()], r = vp.getBoundingClientRect(), mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
            pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, s0: view.s, wx: (mx - view.x) / view.s, wy: (my - view.y) / view.s };
        }
    }, { signal });
    window.addEventListener('pointermove', (e) => {
        if (!root.isConnected) return;
        if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && pts.size >= 2) {
            const [a, b] = [...pts.values()], r = vp.getBoundingClientRect();
            const s2 = clamp(pinch.s0 * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0), minS(), maxS()), mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
            view.s = s2; view.x = mx - pinch.wx * s2; view.y = my - pinch.wy * s2; view.moved = true; apply(); return;
        }
        if (pan && pts.has(e.pointerId)) {
            const dx = e.clientX - pan.sx, dy = e.clientY - pan.sy;
            if (!pan.moved && Math.hypot(dx, dy) > 6) { pan.moved = true; clearTimeout(lp); }
            if (pan.moved) { view.x = pan.ox + dx; view.y = pan.oy + dy; view.moved = true; apply(); }
        }
        if (drag) {
            if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
            drag.moved = true; e.preventDefault();
            const p = toPct(e.clientX, e.clientY), o = list(drag.k)[drag.i]; if (!o) return;
            o.x = p.x; o.y = p.y;
            if (drag.k === 'z' && pinEls[drag.i]) { pinEls[drag.i].style.left = p.x + '%'; pinEls[drag.i].style.top = p.y + '%'; }
            else if (drag.k === 's') renderShapes(); else if (drag.k === 't') renderTexts();
        }
    }, { signal });
    const endPtr = (e) => {
        if (!root.isConnected) return;
        const wasPan = pan && pts.has(e.pointerId) ? pan : null;
        pts.delete(e.pointerId); clearTimeout(lp);
        if (pts.size < 2) pinch = null;
        if (pts.size === 0) { pan = null; vp.style.cursor = ''; }
        if (wasPan && !wasPan.moved && e.type === 'pointerup' && calib) { if (calib.pending) { const q = toPct(e.clientX, e.clientY); calib.pairs.push({ gx: calib.pending.gx, gy: calib.pending.gy, x: q.x, y: q.y }); calib.pending = null; renderCalibBar(); } }
        else if (wasPan && !wasPan.moved && e.type === 'pointerup' && tool !== 'select') placeAt(toPct(e.clientX, e.clientY));
        else if (wasPan && !wasPan.moved && e.type === 'pointerup' && tool === 'select') { if (!spawnHit(e.clientX, e.clientY)) { clearSel(); closeSCard(); } }
        if (drag) { const d = drag; drag = null; if (d.moved) { if (d.k === 'z' && session.zones[d.i] && session.zones[d.i].gx != null) session.zones[d.i].gMoved = true; commit(); scheduleSave(); renderList(); } }
    };
    window.addEventListener('pointerup', endPtr, { signal });
    window.addEventListener('pointercancel', endPtr, { signal });
    vp.addEventListener('contextmenu', (e) => { e.preventDefault(); if (e.pointerType === 'touch') return; addZone(toPct(e.clientX, e.clientY)); }, { signal });

    /* ---------- barra de ferramentas e barra de contexto ---------- */
    const TOOL_HINT = { select: '', zone: 'Clique no mapa para marcar uma zona · Esc volta ao modo seleção', marker: 'Clique no mapa para colocar o pino · Esc sai', shape: 'Clique no mapa para colocar a forma · Esc sai', text: 'Clique no mapa para escrever um texto · Esc sai' };
    const setTool = (t) => {
        tool = t; root.classList.toggle('tool-place', t !== 'select');
        host.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
        if (t !== 'select') { sel = null; renderItems(); if (tab === 'edit') renderPanel(); hint(TOOL_HINT[t]); }
        renderCtx();
    };
    host.querySelectorAll('[data-tool]').forEach((b) => b.onclick = () => setTool(tool === b.dataset.tool && tool !== 'select' ? 'select' : b.dataset.tool));

    const renderCtx = () => {
        if (tool === 'select') { ctxBar.classList.add('hide'); ctxBar.innerHTML = ''; return; }
        ctxBar.classList.remove('hide');
        const on = (c) => (c ? ' on' : '');
        if (tool === 'zone') {
            ctxBar.innerHTML = `<span class="tm-cap">Tipo</span>` +
                Object.entries(TYPES).map(([k, v]) => `<button class="tm-b${on(presets.type === k)}" data-p="type" data-v="${k}"><i class="fas ${v.icon}"></i>${v.label}</button>`).join('') +
                `<span class="tm-sep"></span><span class="tm-cap">Grupo</span>` +
                ['solo_m', 'solo_f', 'casal', 'rebanho'].map((k) => `<button class="tm-b${on(presets.comp === k)}" data-p="comp" data-v="${k}"><span class="sw" style="background:${COMP[k].color}"></span>${COMP[k].short}</button>`).join('') +
                `<span class="tm-sep"></span><span class="tm-cap">Prioridade</span>` +
                `<button class="tm-b${on(presets.prio === 'main')}" data-p="prio" data-v="main">★ Principal</button><button class="tm-b${on(presets.prio === 'secondary')}" data-p="prio" data-v="secondary">Secundária</button>`;
        } else if (tool === 'marker') {
            ctxBar.innerHTML = `<span class="tm-cap">Pino</span>` +
                MARKER_PRESETS.map((m) => `<button class="tm-b ic${on(presets.icon === m.icon)}" data-p="mk" data-v="${m.icon}" title="${esc(m.name)}"><i class="fas ${m.icon}"></i></button>`).join('') +
                `<span class="tm-sep"></span>` + PALETTE.slice(0, 8).map((c) => `<button class="tm-b ic${on(presets.color === c)}" data-p="color" data-v="${c}" style="padding:0"><span class="sw" style="background:${c};width:15px;height:15px"></span></button>`).join('');
        } else if (tool === 'shape') {
            ctxBar.innerHTML = `<span class="tm-cap">Forma</span>` + SHAPE_TYPES.map(([k, ic, n]) => `<button class="tm-b ic${on(presets.shape === k)}" data-p="shape" data-v="${k}" title="${n}"><i class="${ic}"></i></button>`).join('') +
                `<span class="tm-sep"></span>` + PALETTE.slice(0, 8).map((c) => `<button class="tm-b ic${on(presets.scolor === c)}" data-p="scolor" data-v="${c}"><span class="sw" style="background:${c};width:15px;height:15px"></span></button>`).join('');
        } else {
            ctxBar.innerHTML = `<span class="tm-cap">Cor do texto</span>` + PALETTE.slice(0, 9).map((c) => `<button class="tm-b ic${on(presets.tcolor === c)}" data-p="tcolor" data-v="${c}"><span class="sw" style="background:${c};width:15px;height:15px"></span></button>`).join('');
        }
    };
    ctxBar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-p]'); if (!b) return;
        const k = b.dataset.p, v = b.dataset.v;
        if (k === 'mk') { presets.icon = v; presets.mname = (MARKER_PRESETS.find((m) => m.icon === v) || {}).name || ''; } else presets[k] = v;
        savePresets(); renderCtx();
    });

    /* ---------- popovers: animal e filtros ---------- */
    let popKind = null;
    const closePop = () => { pop.classList.remove('open'); popKind = null; };
    const placePop = (btn) => { const r = btn.getBoundingClientRect(), sr = stage.getBoundingClientRect(); pop.style.top = (r.bottom - sr.top + 6) + 'px'; pop.style.left = Math.max(8, Math.min(r.left - sr.left, sr.width - 340)) + 'px'; };
    const spCount = (slug) => session.zones.filter((z) => !isMarker(z) && cl(zSp(z)) === cl(slug)).length;
    const renderSpBtn = () => {
        renderMG(); if (tab === 'multi' && typeof mgPanelHTML === 'function') setTimeout(() => { if (tab === 'multi') renderPanel(); }, 0);
        const n = prefs.visible.length;
        $('tm-sp-btn').innerHTML = `<i class="fas fa-paw"></i> ${esc(nameOf(prefs.active))} <small>${n > 1 ? `+${n - 1} visível` + (n > 2 ? 'is' : '') : 'marcando'}</small> <i class="fas fa-chevron-down" style="font-size:.7rem"></i>`;
    };
    const renderSpPop = () => {
        const sorted = animals.slice().sort((a, b) => (spCount(b.slug) - spCount(a.slug)) || a.name.localeCompare(b.name, 'pt'));
        pop.innerHTML = `<h5>Animal no mapa</h5><div style="font-size:.72rem;color:#8b94a0;padding:0 8px 8px;line-height:1.4">O ponto marca o animal que você está <b style="color:#fff">marcando</b> agora. O olho mostra ou esconde as zonas de cada animal.</div>` +
            sorted.map((a) => `<div class="tm-sp${cl(a.slug) === cl(prefs.active) ? ' act' : ''}" data-sp="${esc(a.slug)}"><span class="rad" data-sa="1"></span><span class="nm">${esc(a.name)}</span><span class="n">${spCount(a.slug) || ''}</span><button class="eye${isVisSp(a.slug) ? ' on' : ''}" data-se="1"><i class="fas ${isVisSp(a.slug) ? 'fa-eye' : 'fa-eye-slash'}"></i></button></div>`).join('') +
            `<div class="tm-actions" style="padding:8px 4px 2px"><button class="tm-b" id="tm-sp-all">Mostrar todos</button><button class="tm-b" id="tm-sp-one">Só o ativo</button></div>`;
    };
    pop.addEventListener('click', (e) => {
        if (popKind === 'ly') { lyClick(e); return; }
        if (popKind === 'fuj') { fujPopClick(e); return; }
        if (popKind === 'sp') {
            const row = e.target.closest('[data-sp]');
            if (e.target.closest('#tm-sp-all')) { prefs.visible = animals.map((a) => a.slug); }
            else if (e.target.closest('#tm-sp-one')) { prefs.visible = [prefs.active]; }
            else if (row) {
                const slug = row.dataset.sp;
                if (e.target.closest('[data-se]')) {
                    if (isVisSp(slug)) { if (prefs.visible.length > 1 || cl(slug) !== cl(prefs.active)) prefs.visible = prefs.visible.filter((v) => cl(v) !== cl(slug)); else hint('Pelo menos um animal precisa ficar visível'); }
                    else prefs.visible.push(slug);
                    if (cl(slug) === cl(prefs.active) && !isVisSp(slug)) prefs.active = prefs.visible[0] || baseSlug;
                } else { prefs.active = slug; if (!isVisSp(slug)) prefs.visible.push(slug); setTimeout(() => { renderSpawn(); if (tab === 'spawn') renderPanel(); }, 0); }
            } else return;
            if (!prefs.visible.length) prefs.visible = [prefs.active];
            scheduleSave(); renderSpPop(); renderSpBtn(); renderItems(); renderStatus(); renderList(); renderLegend();
        } else if (popKind === 'f') {
            const fsb = e.target.closest('[data-act="foodslot"]');
            if (fsb) { prefs.foodSlot = Object.assign({}, prefs.foodSlot); prefs.foodSlot[prefs.active] = fsb.dataset.v || ''; scheduleSave(); renderFPop(); updateFCount(); renderItems(); renderStatus(); renderList(); if (tab === 'manage') renderPanel(); return; }
            const c = e.target.closest('[data-f]'); if (!c) return;
            const fk = c.dataset.f;
            if (fk === 'pressure') filters.pressure = !filters.pressure; else filters[fk] = filters[fk] === false;
            saveFilters(); renderFPop(); updateFCount(); renderItems(); renderStatus(); renderList();
        }
    });
    const fchip = (k, label, sw) => {
        const onn = k === 'pressure' ? !!filters.pressure : filters[k] !== false;
        return `<button class="tm-b${onn ? ' on' : ''}" data-f="${k}">${sw ? `<span class="sw" style="background:${sw}"></span>` : ''}${label}</button>`;
    };
    const renderFPop = () => {
        pop.innerHTML = `<h5>Tipo de zona</h5><div class="tm-fchips">${Object.entries(TYPES).map(([k, v]) => fchip(k, `<i class="fas ${v.icon}"></i> ${v.label}`)).join('')}</div>
        <h5>Grupo</h5><div class="tm-fchips">${Object.entries(COMP).map(([k, v]) => fchip(k, v.short === 'Solo ?' ? 'Solo ?' : v.short, v.color)).join('')}</div>
        <h5>Prioridade</h5><div class="tm-fchips">${fchip('main', '★ Principal')}${fchip('secondary', 'Secundária')}</div>
        <h5>Outros</h5><div class="tm-fchips">${fchip('markers', 'Pinos livres')}${fchip('shapes', 'Formas')}${fchip('texts', 'Textos')}</div>
        <h5>Manejo</h5><div class="tm-fchips">${fchip('pressure', '⚠ Só zonas com 3+ abates')}</div>
        ${foodSlots(prefs.active).length > 1 ? `<h5>Horário de comida · ${esc(nameOf(prefs.active))}</h5><div class="tm-fchips">${slotChips(prefs.active, 'foodslot')}</div>` : ''}`;
    };
    const updateFCount = () => { const off = Object.keys(filters).filter((k) => (k === 'pressure' ? filters.pressure : filters[k] === false)).length + Object.values(prefs.foodSlot || {}).filter(Boolean).length; $('tm-f-n').textContent = off ? `(${off})` : ''; const b = $('tm-main-btn'); if (b) b.classList.toggle('on', filters.secondary === false); };
    $('tm-sp-btn').onclick = (e) => { e.stopPropagation(); if (popKind === 'sp') return closePop(); popKind = 'sp'; renderSpPop(); placePop($('tm-sp-btn')); pop.classList.add('open'); };
    const paintMainBtn = () => { const b = $('tm-main-btn'); if (b) b.classList.toggle('on', filters.secondary === false); };
    $('tm-main-btn').onclick = (e) => { e.stopPropagation(); filters.secondary = filters.secondary === false; saveFilters(); paintMainBtn(); renderItems(); updateFCount(); renderList(); renderStatus(); };
    paintMainBtn();
    $('tm-f-btn').onclick = (e) => { e.stopPropagation(); if (popKind === 'f') return closePop(); popKind = 'f'; renderFPop(); placePop($('tm-f-btn')); pop.classList.add('open'); };
    $('tm-fuj-btn').onclick = (e) => { e.stopPropagation(); if (popKind === 'fuj') return closePop(); popKind = 'fuj'; renderFujPop(); placePop($('tm-fuj-btn')); pop.classList.add('open'); fujRefresh({ silent: true }); };
    host.querySelector('#tm-fuj').addEventListener('click', (e) => { const m = e.target.closest('[data-fuj]'); if (!m) return; e.stopPropagation(); fujGo(+m.dataset.fuj); if (popKind !== 'fuj') { popKind = 'fuj'; renderFujPop(); placePop($('tm-fuj-btn')); pop.classList.add('open'); } });
    $('tm-ly-btn').onclick = (e) => { e.stopPropagation(); if (popKind === 'ly') return closePop(); popKind = 'ly'; renderLyPop(); placePop($('tm-ly-btn')); pop.classList.add('open'); poiLoadOut(); poiLoadItems(); };
    document.addEventListener('pointerdown', (e) => { if (popKind && !pop.contains(e.target) && !e.target.closest('#tm-sp-btn,#tm-f-btn,#tm-ly-btn,#tm-fuj-btn')) closePop(); }, { signal });

    /* ---------- legenda ---------- */
    const renderLegend = () => {
        $('tm-lg').innerHTML = `
        <div class="row"><span class="t">Tipo</span>${Object.entries(TYPES).map(([k, v]) => `<span class="it">${bodySVG(k, '#8b94a0', true).replace('tm-pin-svg', 'tm-lg-svg')}${v.label}</span>`).join('')}</div>
        <div class="row"><span class="t">Cor</span>${['solo_m', 'solo_f', 'casal', 'rebanho'].map((k) => `<span class="it"><span class="sw" style="background:${COMP[k].color}"></span>${COMP[k].short}</span>`).join('')}</div>
        <div class="row"><span class="t">Prioridade</span><span class="it">${bodySVG('drink', '#8b94a0', true).replace('tm-pin-svg', 'tm-lg-svg')}<b style="color:#ffd24a">★ Principal</b> (grande)</span><span class="it">${bodySVG('drink', '#8b94a0', false).replace('tm-pin-svg', 'tm-lg-svg')}Secundária (pequena)</span></div>
        <div class="row"><span class="t">Selos</span><span class="it"><b style="color:#8fcaff">♂3</b> machos</span><span class="it"><b style="background:#ffd54a;color:#111;border-radius:6px;padding:0 4px">5</b> melhor ♂ (nível)</span><span class="it"><b style="color:#7dffb0">+2</b> aceita ♂</span><span class="it">🔒 fechada p/ ♂</span><span class="it"><b style="color:#ff9a9a">✕2</b> abates</span></div>`;
    };

    /* ---------- painel: editar ---------- */
    const schedOf = (slug) => { const i = ctx.getInfo ? ctx.getInfo(slug) : null; return (i && i.schedules) || []; };
    const editZoneHTML = (z) => {
        const k = compKey(z), t = z.type || 'drink', kills = +z.kills || 0, main = zPrio(z);
        const times = schedOf(zSp(z)).filter((s) => TYPES[t].sched.includes(s.type)).map((s) => s.time);
        const fromGame = Array.isArray(z.gameGroups) && z.gameGroups.length;
        const gg = fromGame ? `<div class="tm-card" data-fk="ed-jogo"><h4><i class="fas fa-gamepad"></i> Do jogo</h4>${zoneCardHTML(z, true)}${z.goneFromGame ? '<div style="color:#ff9d6b;font-size:.76rem;margin-top:6px">Esta zona não está mais no save.</div>' : ''}</div>` : '';
        const greatH = ''
          + (ADV_ON ? `<div class="tm-card"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><div><div style="font-size:.84rem;font-weight:800;color:#ffe27a">◆ Great One</div><div style="font-size:.72rem;color:#8b94a0;margin-top:2px">Marque se você sabe que há um nesta zona.</div></div><button class="tm-b${z.greatMark ? ' on' : ''}" data-act="greatmark">${z.greatMark ? 'Tem Great' : 'Sem Great'}</button></div></div>` : '');;
        return `
        <div class="tm-prio2"><button class="tm-b${main ? ' on' : ''}" data-act="set" data-k="priority" data-v="main"><i class="fas fa-star"></i> Principal</button><button class="tm-b sec${!main ? ' on' : ''}" data-act="set" data-k="priority" data-v="secondary">Secundária</button></div>
        <div class="tm-killbox"><div><b>Abates nesta zona</b><small>${z.lastKill ? 'Último abate ' + ago(z.lastKill) : 'Nenhum abate anotado'}${kills ? ' · <a data-act="resetkills">zerar</a>' : ''}</small></div>
          <div class="tm-step big"><button class="tm-b" data-act="step" data-k="kills" data-d="-1">−</button><b style="color:${kills >= 3 ? '#ff6b6b' : '#fff'}">${kills}</b><button class="tm-b" data-act="step" data-k="kills" data-d="1">+</button></div></div>
        ${kills >= 3 ? '<div class="tm-zst warn" style="margin:-2px 0 10px"><i class="fas fa-triangle-exclamation"></i><div>A comunidade recomenda dar um tempo à zona depois de 3 abates (pressão de caça). Ainda não confirmamos esse número no jogo.</div></div>' : ''}
        ${gg}${greatH.replace('<div class="tm-card">', '<div class="tm-card tm-nofold">')}
        <div class="tm-card" data-fk="ed-nome"><h4><i class="fas fa-pen"></i> Nome, horário e notas</h4>
        <div class="tm-sec"><span class="tm-lbl">Nome da zona</span><input class="tm-in" data-f="name" value="${esc(z.name)}" placeholder="Ex.: Lago do norte"></div>
        <div class="tm-sec"><span class="tm-lbl">Horário em que aparece</span><input class="tm-in" data-f="time" value="${esc(z.time)}" placeholder="Ex.: 04:00 - 08:00">${times.length ? `<div class="tm-chips">${times.map((x) => `<button class="tm-chip" data-act="time" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}</div>
        <div class="tm-sec"><span class="tm-lbl">Anotações</span><textarea class="tm-in" data-f="notes" placeholder="Rotas, ponto de tiro, vento...">${esc(z.notes)}</textarea></div>
        </div>
        <div class="tm-card" data-fk="ed-manual"${fromGame ? ' data-fdef="shut"' : ''}><h4><i class="fas fa-sliders"></i> ${fromGame ? 'Editar manualmente' : 'Tipo e grupo'}</h4>
        ${fromGame ? '<div class="tm-sp-note" style="margin:0 0 8px">Esta zona vem do jogo: tipo, grupo e sexo são atualizados a cada sincronização.</div>' : ''}
        <div class="tm-sec"><span class="tm-lbl">Animal</span><select class="tm-in" data-f="species">${animals.map((a) => `<option value="${esc(a.slug)}"${cl(a.slug) === cl(zSp(z)) ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
        <div class="tm-sec"><span class="tm-lbl">Tipo</span><div class="tm-seg c3">${Object.entries(TYPES).map(([key, v]) => `<button class="tm-b${t === key ? ' on' : ''}" data-act="set" data-k="type" data-v="${key}"><i class="fas ${v.icon}"></i>${v.label}</button>`).join('')}</div></div>
        <div class="tm-sec"><span class="tm-lbl">Grupo</span><div class="tm-seg c4">${['solo_m', 'solo_f', 'casal', 'rebanho'].map((key) => `<button class="tm-b${k === key ? ' on' : ''}" data-act="comp" data-v="${key}"><span class="sw" style="background:${COMP[key].color};width:13px;height:13px"></span>${COMP[key].short}</button>`).join('')}</div>
          ${k === 'solo_u' ? '<div style="font-size:.72rem;color:#8b94a0;margin-top:6px">Escolha ♂ ou ♀ para colorir a zona.</div>' : ''}</div>
        ${(z.herdType === 'rebanho') ? `<div class="tm-sec tm-two"><div><span class="tm-lbl">♂ Machos</span><div class="tm-step"><button class="tm-b" data-act="step" data-k="males" data-d="-1">−</button><b>${+z.males || 0}</b><button class="tm-b" data-act="step" data-k="males" data-d="1">+</button></div></div><div><span class="tm-lbl">♀ Fêmeas</span><div class="tm-step"><button class="tm-b" data-act="step" data-k="females" data-d="-1">−</button><b>${+z.females || 0}</b><button class="tm-b" data-act="step" data-k="females" data-d="1">+</button></div></div></div>` : ''}
        <div class="tm-sec"><span class="tm-lbl">Tamanho do ícone</span><div class="tm-rng"><input type="range" min="0.5" max="2" step="0.1" value="${parseFloat(z.scale) || 1}" data-nf="scale"><span data-out="scale">${(parseFloat(z.scale) || 1).toFixed(1)}x</span></div></div>
        </div>
        <div class="tm-actions"><button class="tm-b" data-act="dup"><i class="fas fa-clone"></i> Duplicar</button><button class="tm-b" data-act="focus"><i class="fas fa-crosshairs"></i> Centralizar</button><button class="tm-b tm-danger" data-act="del"><i class="fas fa-trash"></i></button></div>`;
    };
    const editMarkerHTML = (z) => `
        <div class="tm-sec"><span class="tm-lbl">Nome</span><input class="tm-in" data-f="name" value="${esc(z.name)}" placeholder="Ex.: Tenda do norte"></div>
        <div class="tm-sec"><span class="tm-lbl">Ícone</span><div class="tm-icons">${MARKER_PRESETS.map((m) => `<button class="tm-b${z.icon === m.icon ? ' on' : ''}" data-act="set" data-k="icon" data-v="${m.icon}" title="${esc(m.name)}"><i class="fas ${m.icon}"></i></button>`).join('')}</div></div>
        <div class="tm-sec"><span class="tm-lbl">Cor</span><div class="tm-cols">${PALETTE.map((c) => `<button class="dot${z.color === c ? ' on' : ''}" style="background:${c}" data-act="set" data-k="color" data-v="${c}"></button>`).join('')}<input type="color" value="${/^#[0-9a-f]{6}$/i.test(z.color || '') ? z.color : '#f5a020'}" data-f="color" style="width:30px;height:28px;border:none;background:none;padding:0;cursor:pointer" title="Outra cor"></div></div>
        <div class="tm-sec"><span class="tm-lbl">Tamanho do ícone</span><div class="tm-rng"><input type="range" min="0.5" max="2.5" step="0.1" value="${parseFloat(z.scale) || 1}" data-nf="scale"><span data-out="scale">${(parseFloat(z.scale) || 1).toFixed(1)}x</span></div></div>
        <div class="tm-sec"><span class="tm-lbl">Anotações</span><textarea class="tm-in" data-f="notes" placeholder="Detalhes do ponto...">${esc(z.notes)}</textarea></div>
        <div class="tm-actions"><button class="tm-b" data-act="dup"><i class="fas fa-clone"></i> Duplicar</button><button class="tm-b" data-act="focus"><i class="fas fa-crosshairs"></i> Centralizar</button><button class="tm-b tm-danger" data-act="del"><i class="fas fa-trash"></i></button></div>`;
    const editShapeHTML = (s) => `
        <div class="tm-sec"><span class="tm-lbl">Forma</span><div class="tm-seg c4">${SHAPE_TYPES.map(([k, ic, n]) => `<button class="tm-b${s.type === k ? ' on' : ''}" data-act="set" data-k="type" data-v="${k}"><i class="${ic}"></i>${n}</button>`).join('')}</div></div>
        <div class="tm-sec"><span class="tm-lbl">Tamanho</span><div class="tm-rng"><input type="range" min="1" max="30" step="0.5" value="${parseFloat(s.scale) || 5}" data-nf="scale"><span data-out="scale">${parseFloat(s.scale) || 5}</span></div></div>
        <div class="tm-sec"><span class="tm-lbl">Espessura da linha</span><div class="tm-rng"><input type="range" min="0.1" max="2" step="0.1" value="${parseFloat(s.strokeWidth) || 0.3}" data-nf="strokeWidth"><span data-out="strokeWidth">${parseFloat(s.strokeWidth) || 0.3}</span></div></div>
        <div class="tm-sec"><span class="tm-lbl">Cor</span><div class="tm-cols">${PALETTE.map((c) => `<button class="dot${s.color === c ? ' on' : ''}" style="background:${c}" data-act="set" data-k="color" data-v="${c}"></button>`).join('')}</div></div>
        ${s.type !== 'x' ? `<div class="tm-sec"><button class="tm-b${s.fill ? ' on' : ''}" style="width:100%" data-act="togglefill"><i class="fas fa-fill-drip"></i> Preencher a forma</button></div>` : ''}
        <div class="tm-actions"><button class="tm-b" data-act="dup"><i class="fas fa-clone"></i> Duplicar</button><button class="tm-b tm-danger" data-act="del"><i class="fas fa-trash"></i></button></div>`;
    const editTextHTML = (t) => {
        const on = (c) => c ? ' on' : '', al = t.align || 'left', ol = t.outline == null ? 'thin' : t.outline;
        const seg = (k, cur, arr) => `<div class="tm-fl">${arr.map(([v, l]) => `<button class="tm-b${on(cur === v)}" data-act="set" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
        return `
        <div class="tm-sec"><span class="tm-lbl">Texto</span><textarea class="tm-in" data-f="content" rows="2" style="min-height:48px">${esc(t.content)}</textarea></div>
        <div class="tm-sec"><span class="tm-lbl">Fonte</span><div class="tm-fl" style="flex-wrap:wrap">${Object.entries(TEXT_FONTS).map(([k, v]) => `<button class="tm-b${on((t.family || 'sans') === k)}" style="font-family:${v[1]}" data-act="set" data-k="family" data-v="${k}">${v[0]}</button>`).join('')}</div></div>
        <div class="tm-sec"><span class="tm-lbl">Estilo</span><div class="tm-fl">
          <button class="tm-b${on(t.bold !== false)}" data-act="tog" data-k="bold" title="Negrito"><b>B</b></button>
          <button class="tm-b${on(t.italic)}" data-act="tog" data-k="italic" title="Itálico"><i>I</i></button>
          <button class="tm-b${on(t.underline)}" data-act="tog" data-k="underline" title="Sublinhado"><u>S</u></button>
          <button class="tm-b${on(t.caps)}" data-act="tog" data-k="caps" title="MAIÚSCULAS">Aa</button>
          <button class="tm-b${on(al === 'left')}" data-act="set" data-k="align" data-v="left" title="Esquerda"><i class="fas fa-align-left"></i></button>
          <button class="tm-b${on(al === 'center')}" data-act="set" data-k="align" data-v="center" title="Centro"><i class="fas fa-align-center"></i></button>
          <button class="tm-b${on(al === 'right')}" data-act="set" data-k="align" data-v="right" title="Direita"><i class="fas fa-align-right"></i></button></div></div>
        <div class="tm-sec"><span class="tm-lbl">Tamanho</span><div class="tm-rng"><input type="range" min="10" max="90" step="1" value="${t.fontSize || 16}" data-nf="fontSize"><span data-out="fontSize">${t.fontSize || 16}</span></div></div>
        <div class="tm-sec"><span class="tm-lbl">Cor do texto</span><div class="tm-cols">${PALETTE.map((c) => `<button class="dot${t.color === c ? ' on' : ''}" style="background:${c}" data-act="set" data-k="color" data-v="${c}"></button>`).join('')}</div></div>
        <div class="tm-sec"><span class="tm-lbl">Fundo do texto</span><div class="tm-cols"><button class="dot${!t.bg ? ' on' : ''}" style="background:transparent;color:#fff;font-size:.7rem" data-act="set" data-k="bg" data-v="" title="Sem fundo">∅</button>${['rgba(0,0,0,.7)', 'rgba(255,255,255,.85)', 'rgba(245,160,32,.85)', 'rgba(255,82,82,.85)', 'rgba(76,175,80,.85)', 'rgba(59,158,255,.85)', 'rgba(179,107,255,.85)'].map((c) => `<button class="dot${t.bg === c ? ' on' : ''}" style="background:${c}" data-act="set" data-k="bg" data-v="${c}"></button>`).join('')}</div></div>
        ${!t.bg ? `<div class="tm-sec"><span class="tm-lbl">Contorno</span>${seg('outline', ol, [['none', 'Nenhum'], ['thin', 'Fino'], ['thick', 'Grosso']])}</div>` : ''}
        <div class="tm-sec"><span class="tm-lbl">Rotação</span><div class="tm-rng"><input type="range" min="-180" max="180" step="5" value="${+t.rotate || 0}" data-nf="rotate"><span data-out="rotate">${+t.rotate || 0}°</span></div></div>
        <div class="tm-sec"><span class="tm-lbl">Espaço entre letras</span><div class="tm-rng"><input type="range" min="0" max="10" step="0.5" value="${+t.spacing || 0}" data-nf="spacing"><span data-out="spacing">${+t.spacing || 0}</span></div></div>
        <div class="tm-sec"><span class="tm-lbl">Opacidade</span><div class="tm-rng"><input type="range" min="0.2" max="1" step="0.05" value="${t.opacity != null ? t.opacity : 1}" data-nf="opacity"><span data-out="opacity">${Math.round((t.opacity != null ? t.opacity : 1) * 100)}%</span></div></div>
        <div class="tm-actions"><button class="tm-b" data-act="dup"><i class="fas fa-clone"></i> Duplicar</button><button class="tm-b tm-danger" data-act="del"><i class="fas fa-trash"></i></button></div>`;
    };
    const editEmptyHTML = () => `<div class="tm-empty"><i class="fas fa-map-location-dot"></i>Nada selecionado.<br>Use a barra à esquerda para marcar uma <b style="color:#fff">zona</b> ou um <b style="color:#fff">pino livre</b>, ou clique em algo no mapa para editar.
      <div class="tm-keys"><kbd>P</kbd><span>marcar zona</span><kbd>M</kbd><span>pino livre</span><kbd>V</kbd><span>selecionar</span><kbd>Esc</kbd><span>cancelar</span><kbd>Del</kbd><span>excluir</span><kbd>Ctrl+Z</kbd><span>desfazer</span><kbd>0</kbd><span>ajustar à tela</span></div>
      <div style="margin-top:12px;font-size:.74rem">Botão direito (ou segurar o dedo) cria uma zona na hora.</div></div>`;

    /* ---------- painel: lista ---------- */
    let listQ = '';
    const listFilter = { type: 'all', sort: 'type', hi: false };
    const zoneRow = (z, i) => {
        const key = compKey(z), c = zoneCounts(z), t = z.type || 'drink', sg = getShowGreat();
        let lvs = '';
        if (zoneHasLv(z)) { const tl = lvTally([z], sg); lvs = Object.keys(tl).map(Number).sort((a, b) => b - a).slice(0, 4).map((l) => `<span class="tm-lv${l === 10 ? ' g' : ''}" style="--c:${LV_COL[l]}"><b>${l === 10 ? '★10' : l}</b>×${tl[l]}</span>`).join(''); }
        const sum = groupSummary(z);
        return { k: 'z', i, t, z, ic: TYPES[t].icon, col: COMP[key].color, name: z.name || `${TYPES[t].label} · ${COMP[key].short}`, sp: nameOf(zSp(z)), sum, c, lvs, gm: (ADV_ON && !!z.greatMark) || (sg && zoneGreat(z)), time: z.time || '', kills: +z.kills || 0, tot: c.m + c.f + c.u, prio: (z.priority || 'main') === 'main' };
    };
    const allRows = () => {
        const rows = [];
        session.zones.forEach((z, i) => {
            const vis = zoneVisible(z);
            if (isMarker(z)) rows.push({ k: 'z', i, t: 'pin', ic: z.icon || 'fa-location-dot', col: z.color || '#f5a020', name: z.name || 'Pino livre', sp: '', sum: 'Pino livre', hay: `${z.name} ${z.notes} pino livre`.toLowerCase(), vis, tot: 0 });
            else { const r = zoneRow(z, i); r.hay = `${z.name} ${z.notes} ${r.sp} ${TYPES[r.t].label} ${COMP[compKey(z)].label}`.toLowerCase(); r.vis = vis; rows.push(r); }
        });
        session.shapes.forEach((s_, i) => rows.push({ k: 's', i, t: 'other', ic: 'fa-shapes', col: s_.color || '#ffa500', name: 'Forma', sum: (SHAPE_TYPES.find((x) => x[0] === s_.type) || [, , ''])[2], hay: 'forma', vis: true, tot: 0 }));
        session.texts.forEach((t_, i) => rows.push({ k: 't', i, t: 'other', ic: 'fa-font', col: t_.color || '#fff', name: t_.content || 'Texto', sum: 'Texto', hay: String(t_.content || '').toLowerCase(), vis: true, tot: 0 }));
        return rows;
    };
    const zRowOk = (r) => !listFilter.hi || (r.z && zBestM(r.z, getShowGreat()) >= 5);
    const listShell = () => {
        const all = allRows().filter((r) => r.vis), cnt = (t) => all.filter((r) => t === 'all' ? true : r.t === t).length;
        const TT = { all: ['Todas', '', '#e6ebf0'], drink: ['Bebida', 'fa-tint', '#00bcd4'], feed: ['Comida', 'fa-leaf', '#4caf50'], rest: ['Descanso', 'fa-bed', '#ff9800'], pin: ['Pinos', 'fa-location-dot', '#f5a020'] };
        const tb = (v) => (v !== 'all' && !cnt(v) && listFilter.type !== v) ? '' : `<button class="tm-fchip2${listFilter.type === v ? ' on' : ''}" data-act="listtype" data-v="${v}" style="--fc:${TT[v][2]}" title="${TT[v][0]}">${TT[v][1] ? `<i class="fas ${TT[v][1]}"></i> ` : ''}${TT[v][0]} <b>${cnt(v)}</b></button>`;
        const sb = (v, l) => `<button class="tm-b${listFilter.sort === v ? ' on' : ''}" data-act="listsort" data-v="${v}">${l}</button>`;
        const gp = getShowGreat();
        const nz = session.zones.filter((z) => !isMarker(z) && cl(zSp(z)) === cl(prefs.active)).length;
        return `<input class="tm-in" id="tm-q" placeholder="Buscar zona, animal, nota..." value="${esc(listQ)}" style="margin-bottom:8px">
          <div class="tm-fl2">${['all', 'drink', 'feed', 'rest', 'pin'].map(tb).join('')}</div>
          <div class="tm-fl2" style="margin-top:6px"><button class="tm-fchip2${listFilter.hi ? ' on' : ''}" data-act="listhi" style="--fc:#ffa726"><i class="fas fa-mars"></i> Só ♂ Nv 5+</button>${ADV_ON ? `<button class="tm-fchip2${gp ? ' on' : ''}" data-act="greatpref" style="--fc:#ffd700" title="Ligado: Great One aparece como nível 10">◆ Great One ${gp ? 'visível' : 'oculto'}</button>` : ''}</div>
          <div class="tm-fl" style="align-items:center;margin-top:6px"><span class="tm-lbl" style="margin:0 4px 0 2px;flex:0 0 auto">Ordenar</span>${sb('type', 'Tipo')}${sb('animals', 'Mais animais')}${sb('males', 'Melhor ♂')}</div>
          ${nz ? `<button class="tm-b tm-sugg" data-act="suggestmain"><i class="fas fa-wand-magic-sparkles"></i> Sugerir principais de ${esc(nameOf(prefs.active))}</button>` : ''}
          <div id="tm-rows"></div>`;
    };
    const miniPin = (z, t, col, main) => `<span class="tm-mpin${main ? ' main' : ''}">${bodySVG(t, col, main)}<i class="fas ${TYPES[t].icon}" style="color:${glyphColor(col)}"></i></span>`;
    const rowHTML = (r) => {
        const selc = sel && sel.k === r.k && sel.i === r.i ? ' sel' : '';
        if (r.t === 'pin' || r.t === 'other') return `<div class="tm-row${selc}" data-k="${r.k}" data-i="${r.i}"><span class="dot" style="background:${r.col};color:${glyphColor(r.col)}"><i class="fas ${r.ic}"></i></span><div class="tx"><b>${esc(r.name)}</b><small>${esc(r.sum || '')}</small></div></div>`;
        const z = r.z, sg = getShowGreat(), bm = zBestM(z, sg), v = zVac(z);
        const what = r.sum || COMP[compKey(z)].label;
        const title = z.name || (what.charAt(0).toUpperCase() + what.slice(1));
        const typeTxt = listFilter.sort === 'type' ? '' : `${TYPES[r.t].label}${r.time ? ' ' + r.time : ''}`;   // ordenado por tipo: tipo e horário já estão no cabeçalho
        const st = v ? (v.open ? `<span class="tm-rv o">+${v.open}♂</span>` : '<span class="tm-rv c">🔒</span>') : '';
        return `<div class="tm-row tm-zrow${r.prio ? ' main' : ''}${selc}" data-k="${r.k}" data-i="${r.i}">${miniPin(z, r.t, r.col, r.prio)}
          <div class="tx"><b>${esc(title)}${r.gm ? ' <span style="color:#ffd700" title="Great One">◆</span>' : ''}</b>
            <small class="tm-rl"><span class="tm-sxc m">♂ ${r.c.m}</span><span class="tm-sxc f">♀ ${r.c.f}</span>${bm ? `<span class="tm-rbest" style="color:${LV_COL[bm]}" title="Melhor macho">${bm === 10 ? '★ GO' : 'Nv ' + bm}</span>` : ''}${st}${typeTxt ? `<span class="tm-rt">${esc(typeTxt)}</span>` : ''}${z.name && r.sum ? `<span class="tm-rt">${esc(r.sum)}</span>` : ''}</small></div>
          <div class="tm-qk"><button data-act="qkill" data-i="${r.i}" data-d="-1">−</button><b class="${r.kills >= 3 ? 'hot' : r.kills ? 'some' : ''}">${r.kills}</b><button data-act="qkill" data-i="${r.i}" data-d="1">+</button></div></div>`;
    };
    const renderList = () => {
        const box = body.querySelector('#tm-rows'); if (!box || tab !== 'list') return;
        const q = listQ.toLowerCase().trim();
        const rows = allRows().filter((r) => (!q || r.hay.includes(q)) && r.vis && (listFilter.type === 'all' || r.t === listFilter.type) && zRowOk(r));
        const hidden = allRows().filter((r) => !r.vis).length;
        if (!rows.length) { box.innerHTML = `<div class="tm-empty" style="padding:14px">Nenhum item${q ? ' para essa busca' : ''}.</div>` + (hidden ? `<div class="tm-empty" style="padding:8px">${hidden} item(ns) escondido(s) pelos filtros</div>` : ''); return; }
        const order = ['drink', 'feed', 'rest'], sg = getShowGreat();
        const srt = (a, b) => listFilter.sort === 'animals' ? (b.tot - a.tot) : listFilter.sort === 'males' ? (zBestM(b.z, sg) - zBestM(a.z, sg)) || (b.c.m - a.c.m) : (order.indexOf(a.t) - order.indexOf(b.t)) || String(a.time).localeCompare(String(b.time));
        const zr = rows.filter((r) => r.z), other = rows.filter((r) => !r.z);
        const mainR = zr.filter((r) => r.prio).sort(srt), secR = zr.filter((r) => !r.prio).sort(srt);
        const secShut = !!prefs.listSecShut;
        // ordenado por tipo: um cabeçalho por tipo + horário (em vez de repetir "Bebida · 12h–16h" em cada linha)
        const listOf = (rs) => {
            if (listFilter.sort !== 'type') return rs.map(rowHTML).join('');
            let out = '', last = null;
            rs.forEach((r) => {
                const key = r.t + '|' + r.time;
                if (key !== last) { last = key; const n = rs.filter((x) => x.t + '|' + x.time === key).length; out += `<div class="tm-typehd" style="--tc:${({ drink: '#00bcd4', feed: '#4caf50', rest: '#ff9800' })[r.t] || '#aab3bd'}"><i class="fas ${TYPES[r.t].icon}"></i> ${TYPES[r.t].label}${r.time ? ` <em>${esc(r.time)}</em>` : ''}<b>${n}</b></div>`; }
                out += rowHTML(r);
            });
            return out;
        };
        let h = '';
        h += `<div class="tm-sechd2 gold"><span><i class="fas fa-star"></i> Principais</span><b>${mainR.length}</b></div>` + (mainR.length ? listOf(mainR) : '<div class="tm-empty" style="padding:8px 10px;text-align:left">Nenhuma principal. Marque com ★ na zona ou use "Sugerir principais".</div>');
        if (secR.length) h += `<div class="tm-sechd2" data-act="secshut"><span><i class="fas fa-chevron-${secShut ? 'right' : 'down'}"></i> Secundárias</span><b>${secR.length}</b></div>` + (secShut ? '' : listOf(secR));
        if (other.length) h += `<div class="tm-sechd2"><span><i class="fas fa-location-dot"></i> Pinos, formas e textos</span><b>${other.length}</b></div>` + other.map(rowHTML).join('');
        box.innerHTML = h + (hidden ? `<div class="tm-empty" style="padding:8px">${hidden} item(ns) escondido(s) pelos filtros</div>` : '');
    };

    /* ---------- painel: manejo ---------- */
    const bar = (nm, v, max, col) => `<div class="tm-bar"><span class="nm">${nm}</span><span class="tr"><i style="width:${max ? Math.round(v / max * 100) : 0}%;background:${col}"></i></span><span class="v">${v}</span></div>`;
    // totais de várias zonas contando cada grupo do jogo uma vez (zonas manuais entram pela contagem da zona)
    const zonesTotals = (zs) => {
        const gl = []; let m = 0, f = 0;
        zs.forEach((z) => { if (Array.isArray(z.gameGroups) && z.gameGroups.length) z.gameGroups.forEach((g) => gl.push({ sp: cl(zSp(z)), g, z })); else { const c = zoneCounts(z); m += c.m; f += c.f; } });
        const t = uniqueGroupTotals(gl);
        return { m: m + t.m, f: f + t.f, list: t.list, zOf: (g) => (gl.find((x) => x.g === g) || {}).z };
    };
    const manageHTML = () => {
        const zs = session.zones.filter((z) => !isMarker(z) && cl(zSp(z)) === cl(prefs.active) && !z.goneFromGame);
        const sg = getShowGreat(), n = zs.length;
        const mainZ = zs.filter(zPrio), secZ = zs.filter((z) => !zPrio(z));
        const mM = zonesTotals(mainZ).m, kills = zs.reduce((t, z) => t + (+z.kills || 0), 0);
        const best = zs.reduce((b, z) => Math.max(b, zBestM(z, sg)), 0);
        const info = ctx.getInfo ? ctx.getInfo(prefs.active) : null, pop_ = info && info.population;
        const def = zDefOf(prefs.active);
        const zchip = (z) => { const i = session.zones.indexOf(z), v = zVac(z); return `<span class="tm-achip" data-zi="${i}"><i style="background:${COMP[compKey(z)].color}"></i>${esc(z.name || (TYPES[z.type || 'drink'].label + (z.time ? ' ' + z.time : '')))}${v && v.open ? ` <small>+${v.open}♂</small>` : ''}</span>`; };
        const st = ADV_ON ? statOf(prefs.active) : null;
        const sizeLab = (n) => (n >= 3 ? `Rebanho de ${n}` : n === 2 ? 'Casal' : 'Solo');
        const stCard = st && st.bySize ? (() => {
            const r = herdSoloFromSizes(st.bySize), pct = r.herds ? Math.round(r.herdsFound / r.herds * 100) : 0;
            const sizes = Object.keys(st.bySize).map(Number).filter((n) => n >= 2).sort((a, b) => b - a);
            return `<div class="tm-card"><h4><i class="fas fa-map-location-dot"></i> Localizados · ${esc(nameOf(prefs.active))}</h4>
          <div class="tm-tiles" style="grid-template-columns:1fr 1fr;margin-top:0"><div><b style="color:#7dffb0">${r.herdsFound}<small>/${r.herds}</small></b><span>rebanhos</span></div><div><b style="color:#9ecbff">${r.solosFound}<small>/${r.solos}</small></b><span>solos</span></div></div>
          ${r.herds ? `<div class="tm-bar2"><i style="width:${pct}%"></i></div>` : ''}
          ${sizes.map((n) => { const b = st.bySize[n], f = (b.complete || 0) + (b.partial || 0); return `<div class="tm-bar" style="padding:2px 6px"><span class="nm" style="width:auto;flex:1">${sizeLab(n)}</span><span>${f} de ${b.groups}</span></div>`; }).join('')}
          <div class="tm-sp-note" style="margin-top:6px">Rebanho = grupo de 2 ou mais animais; solo = animal sozinho (não conta como grupo). Localizado = tem pelo menos uma zona descoberta.${prefs.lastSync ? ` Lido do save às ${esc(prefs.lastSync)}.` : ''}</div></div>`;
        })() : '';
        const fsl = foodSlots(prefs.active);
        const foodCard = fsl.length ? `<div class="tm-card"><h4><i class="fas fa-leaf"></i> Zonas de comida por horário</h4>
          <div style="font-size:.72rem;color:#8b94a0;margin-bottom:6px">${fsl.length > 1 ? 'Este animal come em horários diferentes, cada um com suas zonas. Escolha um para ver só essas zonas de comida no mapa.' : 'Horário de comida deste animal.'}</div>
          <div class="tm-chips">${slotChips(prefs.active, 'foodslot')}</div>
          ${fsl.filter((x) => x.n).map((x) => `<div class="tm-bar" style="padding:2px 6px"><span class="nm" style="width:auto;flex:1;color:#4caf50"><i class="fas fa-leaf"></i> ${x.label}</span><span>${x.n} zona${x.n > 1 ? 's' : ''} · ${x.an} animais</span></div>`).join('')}</div>` : '';
        // método da espécie (pelos tipos de bando do jogo)
        let method = '';
        if (def) {
            const G = def.grupos || [], multi = G.filter((g) => g.max > 1), mixed = multi.filter((g) => (g.max_m || 0) > 0 && (g.max_f || 0) > 0);
            const pairs = multi.filter((g) => g.max === 2 && (g.min_m || 0) >= 1 && (g.min_f || 0) >= 1);
            const mxM = Math.max(0, ...multi.map((g) => g.max_m != null ? g.max_m : (g.machos ? g.max : 0)));
            const mixM = mixed.length ? Math.max(...mixed.map((g) => g.max_m || 0)) : 0;
            if (!multi.length) method = '<b>Só solitários.</b> Grind melhor por spawn trap: veja a aba Spawn.';
            else if (pairs.length === multi.length) method = '<b>Casais e solos.</b> O casal só volta com 1 ♂ + 1 ♀ na fila: abata os dois.';
            else if (mixM === 2 && mxM <= 2) method = '<b>Dois machos fecham o bando.</b> Deixe 2 ♂ em cada secundária e o macho abatido nas principais não tem para onde fugir.';
            else method = `<b>Bandos aceitam até ${mxM} ♂${mixM && mixM < mxM ? ` (${mixM} nos mistos)` : ''}.</b> Deixar 2 ♂ não fecha: a secundária só fecha quando chega ao máximo de machos.`;
        }
        // o que fazer agora
        const todo = [];
        if (n && !mainZ.length) todo.push(['plus', 'fa-star', '<b>Escolha suas principais.</b> Sem principais o app não sabe onde você grinda.', '<button class="tm-b" data-act="suggestmain" style="width:100%"><i class="fas fa-wand-magic-sparkles"></i> Sugerir principais</button>']);
        if (ADV_ON && def && n) {
            const secOpen = secZ.filter((z) => { const v = zVac(z); return v && v.open; }), mainOpen = mainZ.filter((z) => { const v = zVac(z); return v && v.open; });
            const vS = secOpen.reduce((t, z) => t + zVac(z).open, 0), vM = mainOpen.reduce((t, z) => t + zVac(z).open, 0);
            if (secOpen.length) todo.push(['warn', 'fa-person-running', `<b>${secOpen.length} secundária${secOpen.length > 1 ? 's' : ''} ainda aceita${secOpen.length > 1 ? 'm' : ''} macho</b> (${vS} vaga${vS > 1 ? 's' : ''}). Deixe os ♂ delas vivos para lotar e fechar.`, secOpen.slice(0, 6).map(zchip).join('') + (secOpen.length > 6 ? `<span class="tm-achip more">+${secOpen.length - 6}</span>` : '')]);
            else if (secZ.length) todo.push(['go', 'fa-lock', '<b>Secundárias fechadas para macho.</b> O macho abatido nas principais não tem secundária para onde fugir.', '']);
            if (vS + vM > 0 && mainZ.length) todo.push([vS > vM ? 'warn' : 'go', 'fa-chart-pie', `<b>Fujão: ~${Math.round(vS / (vS + vM) * 100)}%</b> dos machos de abate parcial devem cair nas secundárias e ${Math.round(vM / (vS + vM) * 100)}% nas principais (vagas de macho nas suas zonas; o resto do mapa também conta).`, '']);
        }
        if (method) todo.push(['info', 'fa-lightbulb', method, '']);
        const todoCard = todo.length ? `<div class="tm-card tm-keep" data-fk="mn-todo"><h4><i class="fas fa-list-check"></i> O que fazer agora</h4><div class="tm-todo">${todo.map(([c, ic, t, x]) => `<div class="${c === 'warn' ? 'no' : c === 'go' ? 'go' : c === 'plus' ? 'plus' : 'lock'}"><i class="fas ${ic}"></i><div>${t}${x ? `<div class="x">${x}</div>` : ''}</div></div>`).join('')}</div></div>` : '';
        // rotina do animal (hora do jogo)
        const H = def && def.horarios ? def.horarios.slice().sort((a, b) => a.inicio_h - b.inicio_h) : [];
        const NTc = { comida: '#4caf50', bebida: '#00bcd4', descanso: '#ff9800' };
        const segs = []; H.forEach((x, k) => { const a = x.inicio_h, b = k + 1 < H.length ? H[k + 1].inicio_h : 24 + H[0].inicio_h; const L = segs[segs.length - 1]; if (L && L.t === x.tipo) L.b = b; else segs.push({ t: x.tipo, a, b }); });
        if (segs.length > 1 && segs[0].t === segs[segs.length - 1].t && segs[0].a === 0) { segs[segs.length - 1].b = 24 + segs[0].b; segs.shift(); }
        const hh = (v) => String(Math.round(v) % 24).padStart(2, '0');
        const rotCard = segs.length ? `<div class="tm-card" data-fk="mn-rotina"><h4><i class="far fa-clock"></i> Rotina · hora do jogo</h4>
          <div class="tm-hbar">${segs.flatMap((g) => g.b > 24 ? [{ ...g, b: 24 }, { ...g, a: 0, b: g.b - 24 }] : [g]).map((g) => `<i style="left:${g.a / 24 * 100}%;width:${(g.b - g.a) / 24 * 100}%;background:${NTc[g.t] || '#888'}"></i>`).join('')}</div><div class="tm-hax"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>24h</span></div>
          ${segs.map((g) => { const zz = mainZ.filter((z) => TYPES[z.type || 'drink'].sched.some((x) => ({ drink: 'bebida', eat: 'comida', feed: 'comida', rest: 'descanso' })[x] === g.t)); return `<div class="tm-bar" style="padding:3px 2px"><span class="nm" style="width:auto;flex:1;color:${NTc[g.t]}">${hh(g.a)}–${hh(g.b)}h ${g.t}</span><span style="color:#aab3bd">${zz.length ? `${zz.length} ${zz.length > 1 ? 'principais' : 'principal'}` : '—'}</span></div>`; }).join('')}
          <div class="tm-sp-note">O horário vale para a hora do jogo (o relógio do jogo ainda não é lido pelo app).</div></div>` : '';
        // níveis dos machos
        const mt = {}; { const T = zonesTotals(zs); T.list.forEach(({ g, c }) => { const z = T.zOf(g); (g.a || []).forEach((x) => { if (x[0] !== 1) return; const l = lvShown(z, x, sg); mt[l] = (mt[l] || 0) + c; }); }); }
        const mk = Object.keys(mt).map(Number).sort((a, b) => a - b), mtot = mk.reduce((t, l) => t + mt[l], 0);
        const lvCard = mtot ? `<div class="tm-card" data-fk="mn-niveis"><h4><i class="fas fa-mars"></i> Níveis dos machos · ${mtot}</h4>
          <div class="tm-lvbar">${mk.map((l) => `<i style="width:${mt[l] / mtot * 100}%;background:${LV_COL[l]}" title="Nv ${l}: ${mt[l]}"></i>`).join('')}</div>
          <div class="tm-lvleg">${mk.slice().reverse().map((l) => `<span><em style="background:${LV_COL[l]}"></em>${l === 10 ? 'Great One' : 'Nv ' + l} <b style="color:#fff">${mt[l]}</b></span>`).join('')}</div></div>` : '';
        // melhores zonas para caçar
        const bz = mainZ.length ? mainZ : zs;
        const bestL = bz.slice().sort((a, b) => (zBestM(b, sg) - zBestM(a, sg)) || (zoneCounts(b).m - zoneCounts(a).m)).slice(0, 5);
        const bestCard = bestL.length ? `<div class="tm-card" data-fk="mn-melhores"><h4><i class="fas fa-bullseye"></i> Onde caçar ${mainZ.length ? '(principais)' : ''}</h4>${bestL.map((z) => { const i = session.zones.indexOf(z), t = z.type || 'drink', bm = zBestM(z, sg), c = zoneCounts(z); const _w = groupSummary(z) || COMP[compKey(z)].label; z = Object.assign(Object.create(z), { name: z.name || `${_w.charAt(0).toUpperCase() + _w.slice(1)} · ${TYPES[t].label.toLowerCase()}` }); return `<div class="tm-row tm-zrow${zPrio(z) ? ' main' : ''}" data-k="z" data-i="${i}">${miniPin(z, t, COMP[compKey(z)].color, zPrio(z))}<div class="tx"><b>${esc(z.name || (TYPES[t].label + (z.time ? ' · ' + z.time : '')))}</b><small><span style="color:#3b9eff">♂${c.m}</span> <span style="color:#ff5fa2">♀${c.f}</span>${bm ? ` · melhor ♂ <b style="color:${LV_COL[bm]}">Nv ${bm}</b>` : ''}</small></div><span class="kl${+z.kills >= 3 ? ' hot' : ''}">${+z.kills || 0}</span></div>`; }).join('')}</div>` : '';
        // por tipo de zona
        const typeRows = Object.entries(TYPES).map(([k, v]) => { const g = zs.filter((z) => (z.type || 'drink') === k); if (!g.length) return ''; const { m, f } = zonesTotals(g); return `<div class="tm-bar" style="padding:4px 2px"><span class="nm" style="width:auto;flex:1"><i class="fas ${v.icon}"></i> ${v.label}</span><span>${g.length} zona${g.length > 1 ? 's' : ''} · <span style="color:#3b9eff">♂${m}</span> <span style="color:#ff5fa2">♀${f}</span> · ${g.filter(zPrio).length} ★</span></div>`; }).join('');
        const hot = zs.filter((z) => (+z.kills || 0) >= 2).sort((a, b) => (+b.kills || 0) - (+a.kills || 0));
        return `
        <div class="tm-tiles" style="grid-template-columns:repeat(4,1fr);margin-top:0"><div class="gold"><b>${mainZ.length}</b><span>★ principais</span></div><div><b style="color:#3b9eff">${mM}</b><span>♂ nas principais</span></div><div><b style="color:${best ? LV_COL[best] : '#aab3bd'}">${best ? (best === 10 ? '★' : 'Nv ' + best) : '—'}</b><span>melhor ♂</span></div><div><b style="color:${kills ? '#ffb02e' : '#aab3bd'}">${kills}</b><span>abates</span></div></div>
        <div class="tm-sp-note" style="margin:-2px 2px 8px">${esc(nameOf(prefs.active))} · ${n} zona${n !== 1 ? 's' : ''} (${secZ.length} secundária${secZ.length !== 1 ? 's' : ''})</div>
        ${n ? '' : `<div class="tm-empty"><i class="fas fa-chart-pie"></i>Marque zonas (ou importe do jogo) para ver o resumo do seu manejo aqui.</div>`}
        ${todoCard}
        ${bestCard}
        ${rotCard}
        ${lvCard}
        ${typeRows ? `<div class="tm-card" data-fk="mn-tipos" data-fdef="shut"><h4><i class="fas fa-layer-group"></i> Por tipo de zona</h4>${typeRows}</div>` : ''}
        ${stCard ? stCard.replace('<div class="tm-card">', '<div class="tm-card" data-fk="mn-achadas" data-fdef="shut">') : ''}
        ${foodCard ? foodCard.replace('<div class="tm-card">', '<div class="tm-card" data-fk="mn-comida" data-fdef="shut">') : ''}
        ${hot.length ? `<div class="tm-card" data-fk="mn-abates" data-fdef="shut"><h4><i class="fas fa-fire"></i> Zonas com mais abates</h4>${hot.map((z) => { const i = session.zones.indexOf(z); return `<div class="tm-row" data-k="z" data-i="${i}"><span class="dot" style="background:${COMP[compKey(z)].color};color:${glyphColor(COMP[compKey(z)].color)}"><i class="fas ${TYPES[z.type || 'drink'].icon}"></i></span><div class="tx"><b>${esc(z.name || (TYPES[z.type || 'drink'].label + (z.time ? ' · ' + z.time : '')))}</b><small>${+z.kills >= 3 ? 'Muitos abates: considere dar um tempo' : '2 abates'}</small></div><span class="kl${+z.kills >= 3 ? ' hot' : ''}">${z.kills}</span></div>`; }).join('')}</div>` : ''}
        ${pop_ ? `<div class="tm-card" data-fk="mn-pop" data-fdef="shut"><h4>População no jogo · ${esc(nameOf(prefs.active))}</h4>
          <div class="tm-tilegrid" style="margin:0;grid-template-columns:repeat(4,1fr)"><div class="tm-tile"><b>${pop_.total ?? '-'}</b><span>Total</span></div><div class="tm-tile" title="Grupos de 2 ou mais animais (número de referência do álbum)"><b>${pop_.zonasGrupo ?? '-'}</b><span>Rebanhos</span></div><div class="tm-tile"><b>${pop_.solos ?? '-'}</b><span>Solos</span></div><div class="tm-tile"><b style="font-size:.95rem;line-height:1.5">${pop_.machos ?? '-'}/${pop_.femeas ?? '-'}</b><span>♂ / ♀</span></div></div></div>` : ''}
        ${ADV_ON ? `<div class="tm-card" data-fk="mn-go" data-fdef="shut"><h4>Great One</h4>
          <div style="font-size:.74rem;color:#aab3bd;line-height:1.45;margin-bottom:8px">Desligado, o Great One aparece como um animal comum de nível máximo.</div>
          <div class="tm-actions"><button class="tm-b${sg ? ' on' : ''}" data-act="greatpref"><i class="fas fa-${sg ? 'eye' : 'eye-slash'}"></i> ${sg ? 'Mostrando Great One' : 'Great One oculto'}</button></div></div>` : ''}
        <div class="tm-card" data-fk="mn-dicas" data-fdef="shut"><h4><i class="fas fa-book"></i> Dicas</h4>
          <div class="tm-zsec">Confirmadas no jogo</div><ul class="tm-tips">
          <li>A zona some quando <b>todos os grupos que a usam</b> morrem. Se outro grupo usa a mesma zona, ela continua.</li>
          <li>Grupo que fica com <b>1 animal</b> deixa de contar como grupo: o jogo cria um grupo novo em outro lugar (fujão). Deixe pelo menos 2.</li>
          <li>Abate parcial: o abatido volta <b>completando um bando com vaga</b>, em qualquer lugar do mapa.</li>
          <li>Respawn a cada <b>~5–6 min</b> de tempo real por espécie; nunca nasce a menos de 512 m de você.</li>
          <li><b>Peso dos novos:</b> o jogo compara com o peso médio dos vivos do mesmo sexo. Abater os mais pesados faz os novos virem mais pesados; deixar os diamantes vivos faz virem menores.</li></ul>
          <div class="tm-zsec" style="margin-top:8px">Da comunidade (ainda não confirmadas)</div><ul class="tm-tips">
          <li>Evitar mais de 3 abates seguidos na mesma zona por causa da pressão de caça.</li>
          <li>Rodar entre várias zonas para a pressão baixar.</li></ul></div>`;
    };

    /* ---------- painel: dados ---------- */
    const alignHTML = () => {
        if (!GAME_IMPORT || !ctx.gameZones || !session.zones.some((z) => z.gameId)) return '';
        const a = session.mapPrefs[alKey()] || { dx: 0, dy: 0, sc: 1 };
        const bt = (d, ic, t) => `<button class="tm-b" data-act="al" data-d="${d}" title="${t}"><i class="fas ${ic}"></i></button>`;
        return `<div class="tm-card"><h4>Alinhamento das zonas do jogo</h4>
          <div style="font-size:.76rem;color:#aab3bd;line-height:1.5;margin-bottom:8px">Se as zonas importadas estiverem deslocadas, mova todas juntas. Arrastes manuais de zonas são mantidos.</div>
          <div class="tm-actions" style="flex-wrap:wrap">${bt('l', 'fa-arrow-left', 'Esquerda')}${bt('u', 'fa-arrow-up', 'Cima')}${bt('d', 'fa-arrow-down', 'Baixo')}${bt('r', 'fa-arrow-right', 'Direita')}${bt('s-', 'fa-minus', 'Aproximar do centro')}${bt('s+', 'fa-plus', 'Afastar do centro')}<button class="tm-b" data-act="al" data-d="0">Zerar</button></div>
          <div class="tm-actions" style="margin-top:8px"><button class="tm-b on" data-act="calib"><i class="fas fa-crosshairs"></i> Calibrar com 2 zonas</button></div>
          <div style="font-size:.72rem;color:#8b94a0;margin-top:6px">Desloc. ${a.dx.toFixed(1)}% / ${a.dy.toFixed(1)}% · escala ${(a.sc || 1).toFixed(3)}</div></div>`;
    };
    const syncOn = () => prefs.autoSync !== false;          // ligada por padrão
    const rmOn = () => prefs.autoRemove !== false;          // remover zonas excluídas do jogo: ligado por padrão
    const goneCount = () => session.zones.filter((o) => o.gameId && o.goneFromGame).length;
    const syncHTML = () => {
        if (!GAME_IMPORT || !ctx.gameZones || !ctx.onGameZonesChanged) return '';
        const on = syncOn(), n = (prefs.gameSpecies || []).length, gc = goneCount();
        return `<div class="tm-card"><h4>Sincronização automática</h4>
          <div style="font-size:.76rem;color:#aab3bd;line-height:1.5;margin-bottom:8px">Quando o jogo gravar o save, as zonas novas aparecem e as excluídas somem daqui sozinhas. O jogo só grava o save de tempos em tempos (ao salvar/sair): se a zona acabou de ser excluída, use <b>Atualizar agora</b> depois que o jogo salvar.${n ? '' : ' Faça uma importação antes para escolher os animais.'}</div>
          <div class="tm-actions"><button class="tm-b on" data-act="syncnow"><i class="fas fa-rotate"></i> Atualizar agora</button><button class="tm-b${on ? ' on' : ''}" data-act="autosync"><i class="fas fa-${on ? 'toggle-on' : 'toggle-off'}"></i> Automática ${on ? 'ligada' : 'desligada'}</button></div>
          <div class="tm-actions" style="margin-top:6px"><button class="tm-b${rmOn() ? ' on' : ''}" data-act="autormv"><i class="fas fa-${rmOn() ? 'toggle-on' : 'toggle-off'}"></i> Remover zonas excluídas do jogo ${rmOn() ? '(sim)' : '(não, só marcar)'}</button>${gc ? `<button class="tm-b" data-act="rmgone"><i class="fas fa-trash"></i> Remover ${gc} excluída(s) agora</button>` : ''}</div>
          ${prefs.lastSync ? `<div style="font-size:.72rem;color:#8b94a0;margin-top:6px">Última sincronização: ${esc(prefs.lastSync)}</div>` : ''}</div>`;
    };
    const mapSrcHTML = () => !hasGameMap ? '' : `<div class="tm-card"><h4>Fundo do mapa</h4>
          <div style="font-size:.76rem;color:#aab3bd;line-height:1.5;margin-bottom:8px">Use o mapa oficial do jogo (o mesmo da tela de mapa) ou a imagem anterior.${mapIsEmpty ? '' : ' <b style="color:#ffb74d">Marcações já feitas ficam presas ao fundo em que foram criadas: ao trocar, elas podem aparecer deslocadas.</b>'}</div>
          <div class="tm-actions"><button class="tm-b${prefs.mapSrc === 'game' ? ' on' : ''}" data-act="msrc" data-v="game"><i class="fas fa-map"></i> Mapa do jogo</button><button class="tm-b${prefs.mapSrc !== 'game' ? ' on' : ''}" data-act="msrc" data-v="album"><i class="fas fa-image"></i> Imagem anterior</button></div></div>`;
    const dataHTML = () => `
        ${mapSrcHTML()}
        <div class="tm-card"><h4>Tamanho dos pinos</h4><div class="tm-rng"><input type="range" min="0.3" max="1.5" step="0.05" id="tm-pinsc" value="${prefs.pinScale || PIN_DEF}"><span id="tm-pinsc-o">${Math.round((prefs.pinScale || PIN_DEF) * 100)}%</span></div></div>
        ${syncHTML()}
        ${alignHTML()}
        <div class="tm-card"><h4>Este mapa</h4><div style="font-size:.84rem;color:#cfd6dd;line-height:1.7">${session.zones.filter((z) => !isMarker(z)).length} zonas · ${session.zones.filter(isMarker).length} pinos livres · ${session.shapes.length} formas · ${session.texts.length} textos</div></div>
        ${GAME_IMPORT && ctx.gameZones ? `<div class="tm-card"><h4>Zonas do jogo</h4><div style="font-size:.78rem;color:#aab3bd;line-height:1.5;margin-bottom:8px">Traz para este mapa as zonas de comida, bebida e descanso que você já descobriu no jogo, com espécie, solo/casal/rebanho e sexo.</div><div class="tm-actions"><button class="tm-b on" data-act="gameimport"><i class="fas fa-gamepad"></i> Importar do jogo</button></div></div>` : ''}
        <div class="tm-actions"><button class="tm-b on" data-act="export"><i class="fas fa-download"></i> Exportar</button><button class="tm-b" data-act="import"><i class="fas fa-upload"></i> Importar</button></div>
        <div style="font-size:.74rem;color:#8b94a0;margin:10px 2px 18px;line-height:1.5">Exportar baixa o arquivo do mapa (.json) e uma imagem (.png) com tudo desenhado. Importar substitui os itens deste mapa.</div>
        <div class="tm-actions"><button class="tm-b tm-danger" data-act="clear"><i class="fas fa-trash"></i> Limpar o mapa</button></div>`;

    /* ---------- painel: montagem ---------- */
    const renderPanel = () => {
        host.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
        if (tab === 'edit') {
            const o = cur();
            body.innerHTML = !o ? editEmptyHTML() : (sel.k === 'z' ? (isMarker(o) ? editMarkerHTML(o) : editZoneHTML(o)) : sel.k === 's' ? editShapeHTML(o) : editTextHTML(o));
            spFoldApply();
        } else if (tab === 'list') { body.innerHTML = listShell(); renderList(); }
        else if (tab === 'manage') { body.innerHTML = manageHTML(); spFoldApply(); }
        else if (tab === 'spawn') { body.innerHTML = spawnPanelHTML(); spFoldApply(); }
        else if (tab === 'multi') { body.innerHTML = mgPanelHTML(); }
        else if (tab === 'camp') { body.innerHTML = campPanelHTML(); if (!POI.items && !POI.loading && poiEqOk()) setTimeout(() => poiLoadItems(), 0); }
        else body.innerHTML = dataHTML();
    };
    host.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { tab = b.dataset.tab; renderPanel(); });
    $('tm-close').onclick = () => { panelOpen = false; root.classList.add('panel-closed'); setTimeout(() => { if (!view.moved) doFit(); }, 30); };
    $('tm-reopen').onclick = () => { openPanel(); setTimeout(() => { if (!view.moved) doFit(); }, 30); };

    const touch = (relist = true) => { renderPins(); if (relist) renderList(); renderStatus(); scheduleSave(); commitSoon(); };
    const focusItem = (k, i) => {
        const o = list(k)[i]; if (!o) return;
        if (k === 'z') { if (isMarker(o)) filters.markers = true; else { if (!isVisSp(zSp(o))) prefs.visible.push(zSp(o)); filters[o.type || 'drink'] = true; filters[compKey(o)] = true; filters[(o.priority || 'main') === 'main' ? 'main' : 'secondary'] = true; filters.pressure = false; } saveFilters(); renderSpBtn(); }
        const w = img.naturalWidth, h = img.naturalHeight; view.s = Math.min(maxS(), Math.max(view.s, view.fit * 2.2));
        view.x = vp.clientWidth / 2 - (o.x / 100) * w * view.s; view.y = vp.clientHeight / 2 - (o.y / 100) * h * view.s; view.moved = true; apply();
        select(k, i);
    };

    body.addEventListener('input', (e) => {
        const o = cur(); if (e.target.id === 'tm-q') { listQ = e.target.value; renderList(); return; }
        if (e.target.id === 'tm-pinsc') { prefs.pinScale = parseFloat(e.target.value) || PIN_DEF; const out = $('tm-pinsc-o'); if (out) out.textContent = Math.round(prefs.pinScale * 100) + '%'; renderPins(); scheduleSave(); return; }
        if (!o) return;
        const f = e.target.dataset.f, nf = e.target.dataset.nf;
        if (f) {
            o[f] = e.target.value;
            if (f === 'species') { if (!isVisSp(o[f])) prefs.visible.push(o[f]); renderSpBtn(); renderPanel(); }
            if (f === 'content') renderTexts(); else renderItems();
            renderList(); renderStatus(); scheduleSave(); commitSoon();
        } else if (nf) {
            o[nf] = parseFloat(e.target.value);
            const out = body.querySelector(`[data-out="${nf}"]`); if (out) out.textContent = nf === 'scale' && sel.k === 'z' ? o[nf].toFixed(1) + 'x' : o[nf];
            renderItems(); scheduleSave(); commitSoon();
        }
    });
    body.addEventListener('click', async (e) => {
        const zc = e.target.closest('[data-zi]'); if (zc) { focusItem('z', +zc.dataset.zi); return; }
        const row = e.target.closest('.tm-row'); if (row && !e.target.closest('[data-act]')) { focusItem(row.dataset.k, +row.dataset.i); return; }
        const chip = e.target.closest('[data-act]'); if (!chip) return;
        const act = chip.dataset.act, o = cur();
        if (act && (act.startsWith('sp-') || act.startsWith('gd-'))) return spawnAct(act, chip);
        if (act && act.startsWith('bx-')) return campAct(act, chip);
        if (act === 'export') return doExport();
        if (act === 'import') return doImport();
        if (act === 'gameimport') return doGameImport();
        if (act === 'foodslot') { prefs.foodSlot = Object.assign({}, prefs.foodSlot); prefs.foodSlot[prefs.active] = chip.dataset.v || ''; scheduleSave(); renderItems(); renderStatus(); renderList(); updateFCount(); renderPanel(); return; }
        if (act === 'syncnow') return syncNow();
        if (act === 'autormv') { prefs.autoRemove = !rmOn(); scheduleSave(); renderPanel(); ctx.toast(rmOn() ? 'Zonas excluídas no jogo serão removidas do mapa.' : 'Zonas excluídas no jogo só serão marcadas.'); return; }
        if (act === 'rmgone') {
            const n = goneCount(); if (!n) return;
            if (!(await ctx.confirm(`Remover ${n} zona(s) que não existem mais no jogo? Abates e anotações delas serão perdidos.`, 'Remover'))) return;
            for (let i = session.zones.length - 1; i >= 0; i--) if (session.zones[i].gameId && session.zones[i].goneFromGame) session.zones.splice(i, 1);
            sel = null; commit(); renderAll(); scheduleSave(); ctx.toast(`${n} zona(s) removida(s).`); return;
        }
        if (act === 'autosync') {
            if (!syncOn() && !(prefs.gameSpecies || []).length) { ctx.toast('Faça uma importação primeiro para escolher os animais.'); return; }
            prefs.autoSync = !syncOn(); scheduleSave(); renderPanel(); ctx.toast(syncOn() ? 'Sincronização automática ligada.' : 'Sincronização automática desligada.'); return;
        }
        if (act === 'greatpref') { lsSet('tmShowGreat', { on: !getShowGreat() }); renderItems(); renderPanel(); ctx.toast(getShowGreat() ? 'Great One visível nos cards.' : 'Great One oculto.'); return; }
        if (act === 'lvfilter') { listFilter.lv = chip.dataset.v; renderPanel(); return; }
        if (act === 'listtype') { listFilter.type = chip.dataset.v; renderPanel(); return; }
        if (act === 'listhi') { listFilter.hi = !listFilter.hi; renderPanel(); return; }
        if (act === 'secshut') { prefs.listSecShut = !prefs.listSecShut; scheduleSave(); renderList(); return; }
        if (act === 'qkill') { const z = session.zones[+chip.dataset.i]; if (!z) return; const old = +z.kills || 0, nv = clamp(old + (+chip.dataset.d), 0, 9); z.kills = nv; if (nv > old) z.lastKill = new Date().toISOString(); renderItems(); renderList(); renderStatus(); scheduleSave(); commitSoon(); return; }
        if (act === 'suggestmain') {
            const zs = session.zones.filter((z) => !isMarker(z) && cl(zSp(z)) === cl(prefs.active) && !z.goneFromGame); if (!zs.length) return;
            const sg = getShowGreat(), sc = (z) => zBestM(z, sg) * 10 + zoneCounts(z).m * 2 + ((z.type || 'drink') === 'drink' ? 3 : 0);
            const n = Math.max(2, Math.min(8, Math.round(zs.length * 0.25)));
            const top = zs.slice().sort((a, b) => sc(b) - sc(a)).slice(0, n);
            if (!(await ctx.confirm(`Marcar ${n} zonas de ${nameOf(prefs.active)} como principais (as com melhor macho e mais machos, bebida primeiro) e as outras ${zs.length - n} como secundárias? Você pode mudar cada uma depois.`, 'Sugerir'))) return;
            zs.forEach((z) => { z.priority = top.includes(z) ? 'main' : 'secondary'; });
            commit(); renderAll(); scheduleSave(); ctx.toast(`${n} principais marcadas.`); return;
        }
        if (act === 'listsort') { listFilter.sort = chip.dataset.v; renderPanel(); return; }
        if (act === 'msrc') {
            const v = chip.dataset.v === 'game' ? 'game' : 'album';
            if (v === prefs.mapSrc) return;
            if (!mapIsEmptyNow() && !(await ctx.confirm('Trocar o fundo do mapa? As marcações já feitas foram posicionadas no fundo atual e podem ficar deslocadas no outro. Você pode voltar a qualquer momento.', 'Trocar fundo'))) return;
            prefs.mapSrc = v; img.src = curMapUrl(); renderPanel(); scheduleSave(); commitSoon(); setTimeout(renderSpawn, 50); return;
        }
        if (act === 'calib') { calib = { pairs: [], pending: null }; tool !== 'select' && setTool('select'); renderCalibBar(); hint('Clique numa zona importada'); return; }
        if (act === 'al') { const d = chip.dataset.d, a = Object.assign({ dx: 0, dy: 0, sc: 1 }, session.mapPrefs[alKey()]), n = Object.assign({}, a); const st = 0.2;
            if (d === 'l') n.dx -= st; else if (d === 'r') n.dx += st; else if (d === 'u') n.dy -= st; else if (d === 'd') n.dy += st; else if (d === 's-') n.sc -= 0.005; else if (d === 's+') n.sc += 0.005; else { n.dx = 0; n.dy = 0; n.sc = 1; }
            applyAlign(a, n); return; }
        if (act === 'clear') { if (await ctx.confirm('Apagar TODOS os pinos, formas e textos deste mapa?', 'Apagar tudo')) { session.zones = []; session.texts = []; session.shapes = []; sel = null; commit(); renderAll(); scheduleSave(); hint('Mapa limpo (Ctrl+Z desfaz)'); } return; }
        if (!o) return;
        if (act === 'set') { o[chip.dataset.k] = chip.dataset.v; }
        else if (act === 'comp') { Object.assign(o, COMP_SET[chip.dataset.v]); }
        else if (act === 'step') { const k = chip.dataset.k, d = +chip.dataset.d, old = +o[k] || 0, nv = clamp(old + d, 0, k === 'kills' ? 9 : 99); o[k] = nv; if (k === 'kills' && nv > old) o.lastKill = new Date().toISOString(); if (k === 'kills' && nv === 3 && nv > old) hint('Atenção: 3 abates nesta zona. O próximo pode apagá-la.'); }
        else if (act === 'time') { o.time = chip.dataset.v; }
        else if (act === 'resetkills') { o.kills = 0; o.lastKill = ''; }
        else if (act === 'togglefill') { o.fill = !o.fill; }
        else if (act === 'tog') { const kk = chip.dataset.k; o[kk] = kk === 'bold' ? (o.bold === false) : !o[kk]; }
        else if (act === 'greatmark') { o.greatMark = !o.greatMark; }
        else if (act === 'focus') { focusItem(sel.k, sel.i); return; }
        else if (act === 'dup') { const c = JSON.parse(JSON.stringify(o)); c.id = Date.now() + Math.random(); c.x = clamp(c.x + 1.5, 0, 100); c.y = clamp(c.y + 1.5, 0, 100); if (sel.k === 'z') c.kills = 0; list(sel.k).push(c); commit(); scheduleSave(); select(sel.k, list(sel.k).length - 1); hint('Duplicado'); return; }
        else if (act === 'del') { await removeSel(); return; }
        renderItems(); renderPanel(); renderStatus(); scheduleSave(); commitSoon();
    });
    const removeSel = async () => {
        if (!sel) return;
        if (!(await ctx.confirm('Excluir este item?', 'Excluir'))) return;
        list(sel.k).splice(sel.i, 1); sel = null; commit(); renderAll(); scheduleSave(); hint('Excluído (Ctrl+Z desfaz)');
    };

    /* ---------- exportar / importar ---------- */
    const download = (href, name) => { const a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
    const doExport = async () => {
        const base = ctx.fileBase || 'Grind';
        const blob = new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' }), url = URL.createObjectURL(blob);
        download(url, base + '.json'); setTimeout(() => URL.revokeObjectURL(url), 2000);
        try { const data = await generateMapSnapshot(session, img, { title: `${ctx.reserveName || ''} · ${nameOf(prefs.active)}`, isVisible: zoneVisible, nameOf, zSp }); download(data, base + '_Snapshot.png'); }
        catch (err) { console.error(err); }
        ctx.toast('Exportação concluída!');
    };
    /* ---------- calibração por 2 pontos ---------- */
    let calib = null;
    const calibBar = document.createElement('div'); calibBar.className = 'tm-calib'; root.appendChild(calibBar);
    const renderCalibBar = () => {
        if (!calib) { calibBar.style.display = 'none'; return; }
        const n = calib.pairs.length;
        calibBar.style.display = 'flex';
        const msg = n >= 2 ? 'Pronto! Aplique a calibração.' : calib.pending ? `Ponto ${n + 1}/2: clique no mapa onde a zona de ${esc(calib.pending.name)} realmente está` : `Ponto ${n + 1}/2: clique numa zona importada que você sabe onde fica`;
        calibBar.innerHTML = `<span><i class="fas fa-crosshairs"></i> ${msg}</span>${n >= 2 ? '<button class="tm-b on" data-c="ok">Aplicar</button>' : ''}<button class="tm-b" data-c="x">Cancelar</button>`;
    };
    calibBar.addEventListener('click', (e) => {
        const c = e.target.closest('[data-c]'); if (!c) return;
        if (c.dataset.c === 'x') { calib = null; renderCalibBar(); return; }
        const [p, q] = calib.pairs, dg = Math.hypot(p.gx - q.gx, p.gy - q.gy), dm = Math.hypot(p.x - q.x, p.y - q.y);
        if (dg < 3) { ctx.toast('Escolha duas zonas mais afastadas entre si.'); return; }
        const a = Object.assign({ dx: 0, dy: 0, sc: 1 }, session.mapPrefs[alKey()]), sc = dm / dg;
        const dx = ((p.x - 50 - (p.gx - 50) * sc) + (q.x - 50 - (q.gx - 50) * sc)) / 2, dy = ((p.y - 50 - (p.gy - 50) * sc) + (q.y - 50 - (q.gy - 50) * sc)) / 2;
        calib = null; renderCalibBar(); applyAlign(a, { dx, dy, sc }); ctx.toast('Calibração aplicada a todas as zonas do jogo.');
    });

    /* ---------- alinhamento das zonas do jogo ---------- */
    const alKey = () => (prefs.mapSrc === 'game' ? 'gameAlignG' : 'gameAlign');
    const alignPos = (gx, gy, a) => ({ x: Math.min(100, Math.max(0, 50 + (gx - 50) * (a.sc || 1) + a.dx)), y: Math.min(100, Math.max(0, 50 + (gy - 50) * (a.sc || 1) + a.dy)) });
    const applyAlign = (a, n) => {
        session.zones.forEach((z) => { if (z.gx == null) return; const o = alignPos(z.gx, z.gy, a), p = alignPos(z.gx, z.gy, n); z.x = Math.min(100, Math.max(0, z.x + p.x - o.x)); z.y = Math.min(100, Math.max(0, z.y + p.y - o.y)); });
        session.mapPrefs[alKey()] = n; renderPins(); renderPanel(); scheduleSave(); commitSoon(); renderSpawn();
    };

    /* aplica as zonas lidas do save: cria novas, atualiza as existentes (sem mexer em prioridade/abates/notas) */
    /* posição no mapa (0-100) de uma zona lida do save: a mesma conta para as zonas importadas e para os marcadores de grind compartilhado */
    const gameBase = (z) => {
        const go = GAME_ORIGIN[ctx.reserveIndex], hasW = z.x != null && z.z != null;
        const useW = prefs.mapSrc === 'game' && go && hasW, usePeru = ctx.reserveIndex === 21 && hasW && prefs.mapSrc !== 'game';
        const pw = usePeru ? PERU_XFORM(z.x, z.z) : null;
        return { bx: useW ? (z.x - go[0]) / GAME_CELL * 100 : pw ? pw.x : z.px, by: useW ? (z.z - go[1]) / GAME_CELL * 100 : pw ? pw.y : z.py };
    };
    const applyGameData = (d, picked, opts) => {
        mgSetData(d);
        const showNew = !!(opts && opts.manual);          // só a importação manual liga o olho; sincronizar nunca reabre um animal que você escondeu
        const al = Object.assign({ dx: 0, dy: 0, sc: 1 }, session.mapPrefs[alKey()]);
        let added = 0, updated = 0, gone = 0; const seen = new Set();
        d.zones.filter((z) => picked.some((p) => cl(p) === cl(z.species))).forEach((z) => {
            const slug = canon(z.species); seen.add(z.gameId);
            const { bx, by } = gameBase(z);
            const pos = alignPos(bx, by, al);
            const fields = { species: slug, type: z.type, herdType: z.herdType || 'rebanho', sex: z.herdType === 'solo' ? (z.sex || '') : '', males: z.males || 0, females: z.females || 0, gx: bx, gy: by, gameGroups: z.groupList || [], gameLmax: z.lmax || 0, gameId: z.gameId, goneFromGame: false };
            if (z.start != null && z.end != null && z.start !== z.end) fields.time = `${String(z.start).padStart(2, '0')}h–${String(z.end).padStart(2, '0')}h`;
            const ex = session.zones.find((o) => o.gameId === z.gameId);
            if (ex) { Object.assign(ex, fields); if (!ex.gMoved) { ex.x = pos.x; ex.y = pos.y; } updated++; }
            else { session.zones.push(Object.assign({ id: Date.now() + Math.random(), kind: 'zone', priority: 'secondary', scale: 1, kills: 0, name: '', notes: '', time: '', x: pos.x, y: pos.y }, fields)); added++; }
            if (showNew && !(prefs.gameSpecies || []).some((g) => cl(g) === cl(slug)) && !prefs.visible.some((v) => cl(v) === cl(slug))) prefs.visible.push(slug);
        });
        // zonas que existiam e não estão mais no save (excluídas no jogo). Se a leitura veio sem NENHUMA zona das espécies, não apaga nada (evita perder tudo por uma leitura ruim)
        const anySeen = seen.size > 0;
        session.zones.forEach((o) => { if (o.gameId && !seen.has(o.gameId) && picked.some((p) => cl(p) === cl(o.species))) { if (!o.goneFromGame) gone++; o.goneFromGame = true; } });
        let removed = 0;
        if (rmOn() && anySeen) {
            for (let i = session.zones.length - 1; i >= 0; i--) if (session.zones[i].gameId && session.zones[i].goneFromGame) { session.zones.splice(i, 1); removed++; }
            if (removed) sel = null;
        }
        // zonas encontradas por grupo (o app manda {animal: {groups, complete, partial, none, bySize}})
        let completed = 0;
        if (d.stats) {
            const before = prefs.gameStats || {}, gs = {};
            Object.entries(d.stats).forEach(([k, v]) => { gs[canon(k)] = v; });
            picked.forEach((p) => { const b = before[Object.keys(before).find((x) => cl(x) === cl(p))], n = gs[Object.keys(gs).find((x) => cl(x) === cl(p))]; if (b && n && n.complete > b.complete) completed += n.complete - b.complete; });
            prefs.gameStats = Object.assign({}, before, gs);
        }
        commit(); renderAll(); scheduleSave();
        return { added, updated, gone, removed, completed };
    };

    /* sincronização automática: o app avisa quando o save mudou */
    let syncT = null;
    const autoSyncRun = async () => {
        if (!syncOn() || !(prefs.gameSpecies || []).length || !ctx.gameZones || ctx.reserveIndex == null) return;
        let r; try { r = await ctx.gameZones(ctx.reserveIndex); } catch (e) { return; }
        if (!r || !r.ok || !r.data) return;
        const res = applyGameData(r.data, prefs.gameSpecies);
        prefs.lastSync = new Date().toLocaleTimeString('pt-BR'); scheduleSave();
        if (res.added || res.gone || res.removed || res.completed) ctx.toast(`Jogo: ${res.added} zona(s) nova(s)${res.removed ? `, ${res.removed} excluída(s) removida(s)` : res.gone ? `, ${res.gone} excluída(s) marcada(s)` : ''}.${res.completed ? ` ✓ ${res.completed} grupo(s) com TODAS as zonas encontradas!` : ''}`);
        if (tab === 'data') renderPanel();
    };
    /* botão "Atualizar agora": lê o save na hora, mesmo com a automática desligada */
    const syncNow = async () => {
        if (!ctx.gameZones || ctx.reserveIndex == null) { ctx.toast('Isso funciona no app Hunter Companion (Windows).'); return; }
        if (!(prefs.gameSpecies || []).length) return doGameImport();
        hint('Lendo o save do jogo…');
        let r; try { r = await ctx.gameZones(ctx.reserveIndex); } catch (e) { r = { ok: false, error: String(e) }; }
        if (!r || !r.ok || !r.data) { ctx.toast(r && r.error === 'no-folder' ? 'Vincule a pasta do save no app primeiro.' : 'Não consegui ler o save: ' + ((r && r.error) || 'erro')); return; }
        const res = applyGameData(r.data, prefs.gameSpecies);
        prefs.lastSync = new Date().toLocaleTimeString('pt-BR'); scheduleSave();
        ctx.toast(`Atualizado: ${res.added} nova(s), ${res.updated} atualizada(s)${res.removed ? `, ${res.removed} excluída(s) removida(s)` : res.gone ? `, ${res.gone} excluída(s) marcada(s)` : ''}.${res.completed ? ` ✓ ${res.completed} grupo(s) com TODAS as zonas encontradas!` : ''}${res.removed || res.gone ? '' : ' Se uma zona excluída no jogo ainda aparece, o jogo ainda não gravou o save: salve no jogo e atualize de novo.'}`);
        if (tab === 'data') renderPanel();
    };
    if (GAME_IMPORT && ctx.onGameZonesChanged) {
        const un = ctx.onGameZonesChanged(() => { clearTimeout(syncT); syncT = setTimeout(autoSyncRun, 1500); });
        signal.addEventListener('abort', () => { clearTimeout(syncT); if (typeof un === 'function') un(); });
        if (syncOn()) setTimeout(autoSyncRun, 800);
    }

    /* ---------- importar zonas descobertas no jogo (app Windows) ---------- */
    const doGameImport = async () => {
        if (!ctx.gameZones) { ctx.toast('A importação do jogo funciona no app Hunter Companion (Windows).'); return; }
        if (ctx.reserveIndex == null) { ctx.toast('Esta reserva ainda não é suportada pela importação.'); return; }
        if (hasGameMap && prefs.mapSrc !== 'game' && GAME_ORIGIN[ctx.reserveIndex]) {
            if (await ctx.confirm('Para as zonas do jogo ficarem na posição exata, este mapa precisa usar o mapa oficial do jogo como fundo. Trocar o fundo agora? (marcações já feitas podem ficar deslocadas)', 'Trocar fundo')) { prefs.mapSrc = 'game'; img.src = curMapUrl(); renderPanel(); scheduleSave(); }
        }
        hint('Lendo o save do jogo…');
        let r; try { r = await ctx.gameZones(ctx.reserveIndex); } catch (e) { r = { ok: false, error: String(e) }; }
        if (!r || !r.ok) { ctx.toast(r && r.error === 'no-folder' ? 'Vincule a pasta do save no app primeiro.' : 'Não consegui ler o save: ' + ((r && r.error) || 'erro')); return; }
        const d = r.data;
        mgSetData(d);
        if (!d.zones.length) { ctx.toast('Nenhuma zona descoberta nesta reserva no save.'); return; }
        const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const bySp = {}; d.zones.forEach((z) => { const k = z.species || '?'; bySp[k] = (bySp[k] || 0) + 1; });
        const inAlbum = (sp) => animals.some((a) => cl(a.slug) === cl(sp));
        const q = d.calibration && d.calibration.quality;
        const rows = Object.keys(bySp).sort((a, b) => bySp[b] - bySp[a]).map((sp) => {
            const ok = inAlbum(sp), on = ok && cl(sp) === cl(prefs.active);
            return `<label class="tm-gi-row${ok ? '' : ' off'}"><input type="checkbox" data-sp="${esc(sp)}" ${on ? 'checked' : ''} ${ok ? '' : 'disabled'}> <span>${esc(ok ? nameOf(canon(sp)) : sp)}</span><em>${bySp[sp]} zonas</em></label>`;
        }).join('');
        const ov = document.createElement('div'); ov.className = 'tm-gi';
        ov.innerHTML = `<div class="tm-gi-box"><h3><i class="fas fa-gamepad"></i> Importar zonas do jogo</h3>
          <div class="tm-gi-sub">${esc(d.reserveName || '')} · ${d.zones.length} zonas descobertas no save</div>
          ${q === 'low' ? '<div class="tm-gi-warn">O alinhamento automático ficou incerto nesta reserva (poucas zonas). Confira no mapa e ajuste abaixo, se precisar.</div>' : ''}
          <div class="tm-gi-h">Quais animais trazer?</div><div class="tm-gi-list">${rows}</div>
          <div class="tm-gi-sub">Se ficar deslocado, use "Alinhamento das zonas do jogo" na aba Dados.</div>
          <div class="tm-gi-sub">Zonas já importadas são atualizadas, sem perder principal/secundária, abates e anotações.</div>
          <div class="tm-actions" style="margin-top:12px"><button class="tm-b on" id="tm-gi-ok"><i class="fas fa-check"></i> Importar</button><button class="tm-b" id="tm-gi-cancel">Cancelar</button></div></div>`;
        root.appendChild(ov);
        ov.querySelector('#tm-gi-cancel').onclick = () => ov.remove();
        ov.addEventListener('pointerdown', (e) => { if (e.target === ov) ov.remove(); });
        ov.querySelector('#tm-gi-ok').onclick = () => {
            const picked = [...ov.querySelectorAll('[data-sp]:checked')].map((c) => c.dataset.sp);
            if (!picked.length) { ctx.toast('Escolha ao menos um animal.'); return; }
            const r2 = applyGameData(d, picked, { manual: true }); prefs.gameSpecies = picked; ov.remove();
            ctx.toast(`Importado: ${r2.added} novas, ${r2.updated} atualizadas${r2.removed ? `, ${r2.removed} excluídas removidas` : r2.gone ? `, ${r2.gone} sumiram do jogo` : ''}.`); return;
        };
    };

    const doImport = () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
        inp.onchange = (e) => {
            const f = e.target.files[0]; if (!f) return;
            const r = new FileReader();
            r.onload = async (ev) => {
                try {
                    const o = JSON.parse(ev.target.result);
                    if (o.animalSlug !== session.animalSlug || o.reserveKey !== session.reserveKey) { if (!(await ctx.confirm(`Este arquivo é de outro mapa (${o.animalSlug} em ${o.reserveKey}). Importar mesmo assim?`, 'Importar'))) return; }
                    session.zones = o.zones || []; session.texts = o.texts || []; session.shapes = o.shapes || [];
                    if (o.counts) session.counts = o.counts;
                    if (o.mapPrefs && Array.isArray(o.mapPrefs.visible)) { prefs.visible = o.mapPrefs.visible; prefs.active = canon(o.mapPrefs.active || baseSlug); }
                    sel = null; commit(); renderAll(); scheduleSave(); ctx.toast('Dados do mapa carregados com sucesso!');
                } catch (err) { console.error(err); ctx.toast('Erro ao ler o arquivo JSON.'); }
            };
            r.readAsText(f);
        };
        inp.click();
    };

    /* ==========================================================================
       ÁREAS DE SPAWN (v4) — versão avançada + app v1.0.6
       Contorno de cada área da espécie (dados do jogo), animais/grupos ao vivo do save,
       mínimo/máximo por área e pontos de comida/bebida/descanso onde as zonas podem nascer.
       ========================================================================== */
    const spDesk = () => (typeof window !== 'undefined' && window.hunterDesktop && typeof window.hunterDesktop.spawnAreas === 'function') ? window.hunterDesktop : null;
    const spOn = () => prefs.spawnOn !== false;   // áreas de spawn: liberadas para todos (versão simples só vê as áreas)
    const spPts = () => Object.assign({ f: true, d: true, r: true }, prefs.spawnPts || {});
    const spPtsOn = () => prefs.spawnPtsOn !== false;   // pontos exatos (comida/bebida/descanso): independentes das áreas coloridas
    const spAnyOn = () => spOn() || (spPtsOn() && Object.values(spPts()).some(Boolean));
    const spAlpha = () => (prefs.spawnAlpha != null ? +prefs.spawnAlpha : 0.3);
    const SPW = { st: null, live: null, err: null, loading: false, at: null, sel: null, log: null };
    // Sem o app (site no navegador): lê só os dados fixos do jogo publicados em data/spawn/ — sem contagens ao vivo
    const SPWEB = { spawnAreas: async (i) => { try { const r = await fetch(`data/spawn/reserve_${i}.json`, { cache: 'force-cache' }); if (!r.ok) return { ok: false, error: 'sem dados' }; return { ok: true, static: await r.json(), live: null, web: true }; } catch (e) { return { ok: false, error: String(e) }; } } };
    const spSrc = () => spDesk() || SPWEB;
    const spFull = () => ADV_ON && !!spDesk();   // planejador completo: versão avançada + app (precisa do save)
    const spLogOk = () => !!(spDesk() && typeof spDesk().spawnLog === 'function');
    const spLogLoad = async (op) => {
        if (!spLogOk() || ctx.reserveIndex == null) return;
        try { const r = await spDesk().spawnLog(ctx.reserveIndex, op || 'get'); if (r && r.ok) SPW.log = r; } catch (e) { }
    };
    // resumo do registro de respawn de uma espécie desde o início do teste
    const spLogStats = (s) => {
        const L = SPW.log; if (!L || !s) return null;
        const num = {}; s.areas.forEach((a) => { num[a.k | 0] = a.n; });
        const ev = L.events.filter((e) => e.sp === s.key);
        const ok = ev.filter((e) => !e.sus), sus = ev.filter((e) => e.sus && e.ev !== 'd').length;
        const by = {}; const A = (k) => (by[k] = by[k] || { k: 0, km: 0, kf: 0, n: 0, nm: 0, nf: 0, ng: 0 });
        const kills = [], news = [];
        ok.forEach((e) => {
            if (e.ev === 'k') { const a = A(e.a | 0); a.k++; e.s === 1 ? a.km++ : a.kf++; kills.push(e); }
            else if (e.ev === 'n') { const a = A(e.a | 0); a.n++; e.s === 1 ? a.nm++ : a.nf++; if (!e.ge) a.ng++; news.push(e); }
        });
        const q = ok.filter((e) => e.ev === 'd').reduce((t, e) => t + Math.max(0, e.q1 - e.q0), 0);
        // tempo aproximado: cada reposição pareada com o abate mais antigo ainda sem par
        const fifo = kills.map((e) => e.t).sort((a, b) => a - b), delays = [];
        news.slice().sort((a, b) => a.t - b.t).forEach((e) => { if (fifo.length && fifo[0] <= e.t) delays.push(e.t - fifo.shift()); });
        return { by, num, kills: kills.length, news: news.length, q, sus, delays, last: ev.filter((e) => e.ev !== 'd').slice(-14).reverse() };
    };
    const fmtDur = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? 'na mesma gravação' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
    // posição no mapa (%) de um ponto do mundo (X, Z em metros), igual às zonas importadas (inclui o alinhamento feito na aba Dados)
    const spXform = () => {
        const f = worldToMapPct(ctx.reserveIndex, prefs.mapSrc === 'game');
        if (!f) return null;
        const a = Object.assign({ dx: 0, dy: 0, sc: 1 }, session.mapPrefs[alKey()]);
        return (x, z) => { const p = f(x, z); return { x: 50 + (p.x - 50) * (a.sc || 1) + a.dx, y: 50 + (p.y - 50) * (a.sc || 1) + a.dy }; };
    };
    const spSpecies = () => {
        const st = SPW.st; if (!st) return null;
        const want = prefs.spawnSp || prefs.active;
        const ok = (s) => s.def && s.def.total > 0 && s.used !== false;
        const f = (slug) => st.species.find((s) => ok(s) && (cl(s.slug) === cl(slug) || cl(s.key) === cl(slug) || (s.slug && cl(canon(s.slug)) === cl(slug))));
        return f(want) || (prefs.spawnSp ? f(prefs.active) : null);
    };
    const spName = (s) => (s.slug && animals.some((a) => cl(a.slug) === cl(s.slug))) ? nameOf(canon(s.slug)) : s.key.replace(/_/g, ' ');
    const spLive = (s) => (SPW.live && SPW.live.species && SPW.live.species[s.key]) || null;
    // abatidos que ainda vão renascer: a fila só é usada até a população voltar ao que o jogo define (o resto da fila fica parado e não conta)
    const spBack = (s) => { const lv = spLive(s); return lv && s.def ? Math.min(lv.queue, Math.max(0, s.def.total - lv.animals)) : 0; };
    // faixa (mín–máx) de animais de uma área: registrada nesta área (se já mudou) ou, senão, a faixa entre as áreas da espécie agora
    const spRange = (s, ar) => {
        const lv = spLive(s); if (!lv) return null;
        const k = String(ar.k | 0), h = lv.hist && lv.hist[k];
        if (h && h.n >= 2 && h.amin !== h.amax) return { min: h.amin, max: h.amax, src: 'area', n: h.n };
        const vals = s.areas.map((a) => (lv.areas[String(a.k | 0)] || { a: 0 }).a);
        return { min: Math.min(...vals), max: Math.max(...vals), src: 'species', n: h ? h.n : 1 };
    };
    const spAreaNow = (s, ar) => { const lv = spLive(s); return lv ? (lv.areas[String(ar.k | 0)] || { g: 0, a: 0, m: 0, f: 0, z: 0, gs: [] }) : null; };

    const spLoad = async (withStatic) => {
        const d = spSrc(); if (!d || ctx.reserveIndex == null) return;
        if (SPW.loading) return; SPW.loading = true;
        try {
            const r = await d.spawnAreas(ctx.reserveIndex, { static: withStatic || !SPW.st });
            if (!r || !r.ok) { SPW.err = (r && r.error) || 'erro'; }
            else { if (r.static) SPW.st = r.static; SPW.live = r.live; SPW.web = !!r.web; SPW.err = r.liveError || null; SPW.at = new Date().toLocaleTimeString('pt-BR'); if (!r.web) { await spLogLoad(); const ds = diaryOn() ? spSpecies() : null; if (ds && diaryOf(ds)) { await diaryLoad(); diaryAlert(ds); } fujRefresh(); } }
        } catch (e) { SPW.err = String(e); }
        SPW.loading = false;
        renderSpawn(); renderPins(); if (tab === 'spawn' || tab === 'manage' || tab === 'list' || tab === 'edit') renderPanel();
    };

    const renderSpawn = () => {
        renderPOI(); renderFuj();
        if (!spawnCv) return;
        const g = spawnCv.getContext('2d'); g.clearRect(0, 0, 1024, 1024); spawnLb.innerHTML = '';
        spawnCv.style.display = 'none';
        if (!spAnyOn() || !SPW.st) return;
        const s = spSpecies(), xf = spXform(); if (!s || !xf) return;
        const areasOn = spOn();
        const o = SPW.st.origin, side = SPW.st.tile * SPW.st.grid;
        const p0 = xf(o[0], o[1]), p1 = xf(o[0] + side, o[1] + side);
        Object.assign(spawnCv.style, { display: 'block', left: p0.x + '%', top: p0.y + '%', width: (p1.x - p0.x) + '%', height: (p1.y - p0.y) + '%' });
        const TR = spTraps(s);
        const DFA = (diaryOn() && diaryOf(s)) ? ((diaryStats(s, diaryOf(s)) || {}).fujA || {}) : {};
        paintSpawnAreas(g, SPW.st, s, { areas: areasOn, alpha: spAlpha(), pts: spPtsOn() ? spPts() : {}, traps: TR, ring: prefs.spawnRing !== false });
        // número de cada área no mapa (fica preso à área no zoom e ao arrastar). Com as etiquetas completas, o número já vai nelas.
        if (areasOn && (!spFull() || prefs.spawnLabels === false)) {
            spawnLb.innerHTML = s.areas.map((ar) => { const now = spAreaNow(s, ar); return spAreaTag(ar, xf(ar.c[0], ar.c[1]), now ? now.gs : null); }).join('');
            return;
        }
        // etiqueta de cada área: número · animais agora · ♂/♀ · situação em relação à trap
        if (!areasOn || !spFull() || prefs.spawnLabels === false) return;   // etiquetas: só versão avançada no app (e com as áreas ligadas)
        const live = spLive(s), lgs = spLogStats(s), nx = spNext(s), PL = TR.length ? spTrapPlan(s) : null;
        s.areas.forEach((ar) => {
            const p = xf(ar.c[0], ar.c[1]), now = spAreaNow(s, ar), rg = spRange(s, ar);
            const d = document.createElement('div');
            d.className = 'tm-sa' + (SPW.sel === ar.k ? ' on' : '') + (now && !now.a && !TR.includes(ar.k) ? ' empty' : '') + (TR.includes(ar.k) ? ' trap' : '');
            d.style.left = p.x + '%'; d.style.top = p.y + '%'; d.style.setProperty('--c', spColor(ar.n));
            const avg = s.def ? Math.round(s.def.total / s.areas.length) : null;
            const ls = lgs && lgs.by[ar.k | 0];
            const tl = ls ? `<small style="color:#ffd27a">teste: −${ls.k} / +${ls.n}</small>` : '';
            const isNext = nx && nx.tied.length <= 3 && nx.tied.some((r) => r.ar.k === ar.k);
            // 2ª linha: situação em relação à trap (se houver) — trap: "6 de ~6"; fora: "+2 sobrando" ou "🔒 no limite"
            let st2 = '';
            if (live && PL && !PL.all) {
                if (TR.includes(ar.k)) st2 = now.a >= PL.L ? `${now.a} de ~${PL.L} · cheia` : `${now.a} de ~${PL.L} · cabem ${PL.L - now.a}`;
                else if (now.a > PL.L && PL.maleTrap && now.m === 0) { st2 = `+${now.a - PL.L} ♀ · deixe`; d.classList.add('lim'); }
                else if (now.a > PL.L && PL.maleTrap) { st2 = `abata ${Math.min(now.m, now.a - PL.L)} ♂`; d.classList.add('sob'); }
                else if (now.a > PL.L) { st2 = `+${now.a - PL.L} sobrando`; d.classList.add('sob'); }
                else { st2 = '🔒 no limite'; d.classList.add('lim'); }
            }
            const sx = live ? `<span class="sx"><i style="color:#3b9eff">♂${now.m}</i> <i style="color:#ff5fa2">♀${now.f}</i></span>` : '';
            const hs = live ? herdSolo(now.gs) : null;
            d.innerHTML = (TR.includes(ar.k) ? '<span class="tr">★ SPAWN TRAP</span>' : '') + (live ? `<b>${ar.n}</b> · ${herdSoloLabel(hs)}${DFA[ar.k | 0] ? ` <span class="hf-run" title="Fujões nesta área desde o início do diário">🏃${DFA[ar.k | 0]}</span>` : ''}${sx}${st2 ? `<span class="st">${st2}</span>` : ''}` : `<b>${ar.n}</b><small>~${avg} 🐾 (média)</small>`) + tl
                + (isNext ? `<span class="nx">➜ ${nx.tied.length > 1 ? 'próxima (empate)' : 'próxima reposição'}</span>` : '');
            d.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
            d.addEventListener('click', (e) => { e.stopPropagation(); openSCard(s, ar, d); });
            spawnLb.appendChild(d);
        });
    };

    // clique dentro de uma área (ferramenta Selecionar) abre o card da área
    const spawnHit = (cx, cy) => {
        if (!spOn() || !SPW.st || spawnCv.style.display === 'none') return false;
        const s = spSpecies(); if (!s) return false;
        const r = spawnCv.getBoundingClientRect(); if (!r.width) return false;
        const tx = Math.floor((cx - r.left) / r.width * 256), ty = Math.floor((cy - r.top) / r.height * 256);
        if (tx < 0 || ty < 0 || tx > 255 || ty > 255) return false;
        const ar = s.areas.find((a) => a.runs.some(([y, x0, x1]) => y === ty && tx >= x0 && tx <= x1));
        if (!ar) return false;
        openSCard(s, ar, null, cx, cy); return true;
    };

    let scard = null;
    const closeSCard = () => { if (scard) { scard.remove(); scard = null; } if (SPW.sel != null) { SPW.sel = null; renderSpawn(); } };
    const grpTxt = (gs) => {
        if (!gs || !gs.length) return 'nenhum';
        const by = {}; gs.forEach((g) => { const k = g[0] === 2 ? (g[1] === 1 && g[2] === 1 ? 'c' : 'd') : g[0]; by[k] = (by[k] || 0) + 1; });
        const ord = (k) => (k === 'c' || k === 'd' ? 2 : +k);
        return Object.keys(by).sort((a, b) => ord(b) - ord(a)).map((k) => { const c = by[k], n = ord(k); return n >= 3 ? (c > 1 ? `${c} rebanhos de ${n}` : `rebanho de ${n}`) : k === 'c' ? (c > 1 ? `${c} casais` : 'casal') : k === 'd' ? (c > 1 ? `${c} duplas` : 'dupla') : (c > 1 ? `${c} solos` : 'solo'); }).join(' · ');
    };
    const openSCard = (s, ar, el, cx, cy) => {
        if (!spFull()) return;               // planejador: só versão avançada no app
        if (scard) scard.remove();
        SPW.sel = ar.k; renderSpawn();
        const now = spAreaNow(s, ar), rg = spRange(s, ar), lv = spLive(s);
        const avg = s.def ? spNum((s.def.total / s.areas.length).toFixed(1)) : '?';
        const kv = (a, b, hint) => `<div class="kv"><span>${a}${hint ? `<small>${hint}</small>` : ''}</span><b>${b}</b></div>`;
        const isTrap = spIsTrap(s, ar);
        // para onde vai a próxima reposição
        const nextHTML = (() => {
            const nx = spNext(s); if (!nx) return '';
            const me = nx.rows.find((r) => r.ar.k === ar.k);
            const others = nx.tied.filter((r) => r.ar.k !== ar.k).map((r) => r.ar.n);
            const lst = (a) => a.length <= 4 ? a.join(', ') : `${a.slice(0, 4).join(', ')} e mais ${a.length - 4}`;
            if (me.a === nx.min && !others.length) return `<div class="nx ok"><i class="fas fa-circle-check"></i><div><b>A próxima reposição vem para cá.</b> É a área com menos animais da espécie (${me.a}).</div></div>`;
            const tip = isTrap ? ' Abata mais um aqui para a trap ficar sozinha como a mais vazia.' : '';
            if (me.a === nx.min && others.length > 4) return `<div class="nx mid"><i class="fas fa-scale-balanced"></i><div><b>Pode vir para cá.</b> ${others.length + 1} áreas estão empatadas como as mais vazias (${me.a} cada): a reposição pode cair em qualquer uma.${tip}</div></div>`;
            if (me.a === nx.min) return `<div class="nx mid"><i class="fas fa-scale-balanced"></i><div><b>Pode vir para cá.</b> Empatada como a mais vazia (${me.a}) com ${others.length === 1 ? 'a área' : 'as áreas'} ${lst(others)}.${tip}</div></div>`;
            return `<div class="nx no"><i class="fas fa-circle-minus"></i><div><b>Não vem para cá agora.</b> Tem ${me.a - nx.min} a mais que a área mais vazia (área ${nx.first.ar.n}, com ${nx.min}).</div></div>`;
        })();
        const lk = spLakes(ar), g = spLogStats(s), b = g && g.by[ar.k | 0];
        const sexTxt = now ? `<span style="color:#3b9eff">♂ ${now.m}</span>  <span style="color:#ff5fa2">♀ ${now.f}</span>` : '';
        const c = document.createElement('div'); c.className = 'tm-scard';
        c.innerHTML = `<button class="x" title="Fechar">✕</button><h5 style="color:${spColor(ar.n)}">Área ${ar.n}${isTrap ? '<span class="tag trap">★ SUA TRAP</span>' : ''}</h5>
          <div class="s">${esc(spName(s))} · ${spNum((+ar.km2).toFixed(1))} km²</div>
          <div class="bd"><div class="sec" style="margin-top:2px">Agora no seu save</div>
          ${now ? `<div class="big"><b>${now.a}</b><span>animais · ${sexTxt}</span></div>${kv('Como estão', esc(grpTxt(now.gs)))}${(() => { const r = herdSolo(now.gs); return r.known ? kv('Localizados', `${r.herdsFound}/${r.herds} rebanhos · ${r.solosFound}/${r.solos} solos${r.allFound ? ' <span class="hf-all">✓ tudo achado</span>' : ` <small style="color:#ffb3b3">(faltam ${r.herds - r.herdsFound + r.solos - r.solosFound})</small>`}`) : ''; })()}` : '<div class="tm-sp-note" style="margin:0">Sem dados do save desta reserva. Entre na reserva uma vez para o app ler.</div>'}
          ${nextHTML ? `<div class="sec">Próxima reposição</div>${nextHTML}` : ''}
          ${(() => {
            const P = spTraps(s).length ? spTrapPlan(s) : null; if (!P || P.all || !now) return '';
            if (isTrap) return `<div class="sec">Sua trap</div>${kv('Esta área deve segurar', `~${P.L}`, `agora tem ${now.a}${now.a < P.L ? ` · ainda cabem ${P.L - now.a}` : ' · cheia'}`)}${kv('Trap inteira', `${P.tSum} de ~${P.cap}`, `${P.T} área${P.T > 1 ? 's' : ''} na trap`)}`;
            if (now.a > P.L && P.maleTrap && now.m === 0) return `<div class="sec">Em relação à sua trap</div><div class="nx no"><i class="fas fa-venus"></i><div><b>${now.a - P.L} acima do limite, mas só fêmeas.</b> Não abata aqui: fêmea abatida pode renascer na sua trap de machos. Deixe como está (área cheia ajuda a trap).</div></div>`;
            if (now.a > P.L && P.maleTrap) { const k = Math.min(now.m, now.a - P.L); return `<div class="sec">Em relação à sua trap</div><div class="nx ok"><i class="fas fa-arrow-right-to-bracket"></i><div><b>Abata ${k} macho${k > 1 ? 's' : ''} aqui</b> e recolha: ${k > 1 ? 'eles renascem' : 'ele renasce'} ${P.room ? 'na sua trap' : 'nas áreas mais vazias, subindo o limite da trap'}. Deixe as fêmeas.</div></div>`; }
            if (now.a > P.L) return `<div class="sec">Em relação à sua trap</div><div class="nx ok"><i class="fas fa-arrow-right-to-bracket"></i><div><b>${now.a - P.L} sobrando aqui.</b> Abata ${now.a - P.L === 1 ? 'esse' : `esses ${now.a - P.L}`} e recolha: ${now.a - P.L === 1 ? 'ele renasce' : 'eles renascem'} ${P.room ? 'na sua trap' : 'nas áreas mais vazias (a trap está cheia), e isso sobe o limite da trap'}. Pare quando esta área chegar a ${P.L}.</div></div>`;
            return `<div class="sec">Em relação à sua trap</div><div class="nx no"><i class="fas fa-lock"></i><div><b>No limite (${P.L}). Não precisa checar.</b> Não abata aqui: se esta área cair, o limite da trap cai junto e as reposições vêm para cá.</div></div>`;
          })()}
          <div class="sec">Números da área</div>
          ${kv('Média por área', `~${avg} animais`, 'total que o jogo define ÷ nº de áreas')}
          ${rg && rg.src === 'area' ? kv('Já variou entre', `${rg.min} e ${rg.max}`, `em ${rg.n} leituras do save`) : ''}
          ${b ? kv('No seu teste', `${b.k} abatidos · ${b.n} voltaram`, `voltaram: ♂${b.nm} ♀${b.nf}${b.ng ? ` · ${b.ng} em grupo novo` : ''}`) : ''}
          ${spBack(s) ? kv('Ainda vão renascer', `${spBack(s)}`, 'abatidos da espécie toda, em até ~6 min') : ''}
          <div class="sec">Para caçar aqui</div>
          ${lk.pts ? kv(lk.drink ? 'Lagos para checar' : 'Locais para checar', `${lk.n}`, `${lk.ext >= 1000 ? spNum((lk.ext / 1000).toFixed(1)) + ' km' : lk.ext + ' m'} entre os mais distantes`) : ''}
          ${kv('Onde as zonas podem nascer', `<span style="color:${SP_PTS.f.col}">${(ar.pf || []).length}</span> · <span style="color:${SP_PTS.d.col}">${(ar.pd || []).length}</span> · <span style="color:${SP_PTS.r.col}">${(ar.pr || []).length}</span>`, 'pontos do jogo: comida · bebida · descanso')}
          ${now ? kv('Suas zonas achadas aqui', now.z) : ''}</div>
          <div class="tm-actions ft"><button class="tm-b on" data-zoom="1"><i class="fas fa-magnifying-glass-plus"></i> Aproximar</button><button class="tm-b${isTrap ? ' on' : ''}" data-trap="1"><i class="fas fa-star" style="color:#ffd24a"></i> ${isTrap ? 'Tirar da trap' : 'Usar como spawn trap'}</button></div>`;
        stage.appendChild(c); scard = c;
        const sr = stage.getBoundingClientRect();
        let left, top;
        if (el) { const r = el.getBoundingClientRect(); left = r.right - sr.left + 10; top = r.top - sr.top - 10; }
        else { left = cx - sr.left + 12; top = cy - sr.top - 12; }
        if (left + 310 > sr.width) left = Math.max(8, left - 330);
        if (top + c.offsetHeight > sr.height - 10) top = sr.height - c.offsetHeight - 10;
        c.style.left = Math.max(8, left) + 'px'; c.style.top = Math.max(8, top) + 'px';
        c.querySelector('.x').onclick = closeSCard;
        c.querySelector('[data-zoom]').onclick = () => spFocus(s, ar);
        c.querySelector('[data-trap]').onclick = () => { spToggleTrap(s, ar.k); renderSpawn(); if (tab === 'spawn') renderPanel(); openSCard(s, ar, [...spawnLb.children].find((x) => x.classList.contains('on')) || null, cx, cy); };
        c.addEventListener('pointerdown', (e) => e.stopPropagation());
    };
    const spFocus = (s, ar) => {
        const xf = spXform(); if (!xf) return;
        const p = xf(ar.c[0], ar.c[1]), w = img.naturalWidth, h = img.naturalHeight;
        view.s = Math.min(maxS(), Math.max(view.s, view.fit * 2.6));
        view.x = vp.clientWidth / 2 - (p.x / 100) * w * view.s; view.y = vp.clientHeight / 2 - (p.y / 100) * h * view.s; view.moved = true; apply();
    };


    /* ==========================================================================
       PLANEJADOR DE GRIND (v6) — regras de respawn descobertas no jogo + spawn trap
       Regras usadas (lidas no código do jogo e testadas em dez/2026):
       - o grupo/solo reposto vai para a ÁREA da espécie com MENOS animais, a mais de 512 m de todo jogador;
       - abate parcial completa um grupo sorteado em qualquer área (fujões);
       - grupo que fica com 1 animal deixa de contar como grupo e nunca é completado;
       - cada espécie confere a fila a cada ~5–6 min reais (onça/tigre 15 min);
       - abate recolhido entra na fila na hora; não recolhido só depois (~60 min) ou ao sair do mapa.
       ========================================================================== */
    const SP_IV = { bengal_tiger: 900, jaguar: 900, eu_rabbit: 1800, canada_goose: 60, greylag_goose: 60, snow_goose: 60, tundra_bean_goose: 60, wild_haggis: 3600 };
    const SP_RES = { 0: 'Hirschfelden', 1: 'Layton Lake', 2: 'Medved-Taiga', 3: 'Vurhonga Savanna', 4: 'Parque Fernando', 6: 'Yukon Valley', 8: 'Cuatro Colinas', 9: 'Silver Ridge Peaks', 10: 'Te Awaroa', 11: 'Rancho del Arroyo', 12: 'Mississippi Acres', 13: 'Revontuli Coast', 14: 'New England', 16: 'Emerald Coast', 17: 'Sundarpatan', 18: 'Salzwiesen', 19: 'Askiy Ridge', 20: 'Torr nan Sithean', 21: 'Intisuyu (Peru)', 22: 'Goodnight Ranch (Texas)' };
    // Great Ones anunciados (ainda sem dados no jogo): aparecem como aviso no planejador
    const SP_SOON = { roosevelt_elk: 'fevereiro', rockymountain_elk: 'fevereiro', manitoban_elk: 'fevereiro' };
    const spIvTxt = (s) => { const v = SP_IV[s.key] || 300; return v < 120 ? '1–2 min' : v >= 3600 ? '60–61 min' : `${Math.round(v / 60)}–${Math.round(v / 60) + 1} min`; };
    const spNum = (v) => String(v).replace('.', ',');
    // lagos de uma área: pontos de bebida a menos de 120 m um do outro contam como o mesmo lago
    const spLakes = (ar) => {
        if (ar._lk) return ar._lk;
        const drink = (ar.pd || []).length > 0, P = drink ? ar.pd : (ar.pf || []).concat(ar.pr || []);
        const n = P.length, par = P.map((_, i) => i), f = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
        let ext = 0;
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
            const d = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); if (d > ext) ext = d;
            if (d <= 120) par[f(i)] = f(j);
        }
        const roots = new Set(); for (let i = 0; i < n; i++) roots.add(f(i));
        return (ar._lk = { n: roots.size, pts: n, ext: Math.round(ext), drink });
    };
    // perfil da espécie a partir do que o jogo define para a reserva
    const spProfile = (s) => {
        const G = (s.def && s.def.grupos) || [];
        const solo = G.filter((g) => g.max === 1), multi = G.filter((g) => g.max > 1);
        const soloM = solo.filter((g) => g.machos).reduce((t, g) => t + g.machos, 0), soloF = solo.filter((g) => g.femeas).reduce((t, g) => t + g.femeas, 0);
        const grpM = multi.reduce((t, g) => t + (g.machos || 0), 0), grpF = multi.reduce((t, g) => t + (g.femeas || 0), 0);
        const pairs = multi.filter((g) => g.max === 2 && (g.min_m || 0) >= 1 && (g.min_f || 0) >= 1);
        const mixed = multi.filter((g) => (g.max_m || 0) > 0 && (g.max_f || 0) > 0);
        const maxM = Math.max(0, ...multi.map((g) => g.max_m != null ? g.max_m : (g.machos ? g.max : 0)));
        const maxMixM = mixed.length ? Math.max(...mixed.map((g) => g.max_m || 0)) : null;
        const kind = !multi.length ? 'solo' : (pairs.length === multi.length ? 'casal' : 'rebanho');
        return { solo, multi, soloM, soloF, grpM, grpF, pairs, mixed, maxM, maxMixM, kind, go: !!(s.def && s.def.great_ones_limit), goLim: s.def && s.def.great_ones_limit };
    };
    const spTrapKey = (s) => `${ctx.reserveIndex}|${s.key}`;
    const spTraps = (s) => { if (!spFull()) return []; const t = (prefs.spawnTraps || {})[spTrapKey(s)]; return Array.isArray(t) ? t.filter((k) => s.areas.some((a) => a.k === k)) : []; };
    const spIsTrap = (s, ar) => spTraps(s).includes(ar.k);
    const spToggleTrap = (s, k) => {
        prefs.spawnTraps = Object.assign({}, prefs.spawnTraps || {});
        const cur = spTraps(s); prefs.spawnTraps[spTrapKey(s)] = cur.includes(k) ? cur.filter((x) => x !== k) : cur.concat([k]);
        scheduleSave();
    };
    // ranking de áreas como trap (conforto): menos lagos para checar, mais juntos
    const spRank = (s) => s.areas.map((ar) => ({ ar, lk: spLakes(ar) })).filter((x) => x.lk.pts > 0)
        .sort((a, b) => (a.lk.n - b.lk.n) || (a.lk.ext - b.lk.ext) || (a.ar.km2 - b.ar.km2));
    // situação de respawn agora: para onde vai a próxima reposição
    const spNext = (s) => {
        const lv = spLive(s); if (!lv) return null;
        const rows = s.areas.map((ar) => ({ ar, a: (spAreaNow(s, ar) || { a: 0 }).a })).sort((x, y) => x.a - y.a);
        const min = rows[0].a, tied = rows.filter((r) => r.a === min);
        return { rows, min, tied, first: rows[0] };
    };
    const spTrapState = (s) => {
        const lv = spLive(s), T = spTraps(s); if (!lv || !T.length) return null;
        const rows = s.areas.map((ar) => ({ ar, a: (spAreaNow(s, ar) || { a: 0 }).a, trap: T.includes(ar.k) }));
        const tr = rows.filter((r) => r.trap), ot = rows.filter((r) => !r.trap).sort((x, y) => x.a - y.a);
        if (!ot.length) return { all: true, tr, ot };
        const tMin = Math.min(...tr.map((r) => r.a)), tMax = Math.max(...tr.map((r) => r.a)), tSum = tr.reduce((t, r) => t + r.a, 0);
        const oMin = ot[0].a;
        const status = tMin < oMin ? 'ok' : tMin === oMin ? 'tie' : 'bad';
        // capacidade: cada área da trap recebe enquanto tiver menos animais que a área de fora mais vazia
        const cap = oMin * tr.length;
        const risk = ot.slice(0, 4).map((r) => ({ ...r, gap: r.a - tMax }));
        return { tr, ot, tMin, tMax, tSum, oMin, status, cap, risk };
    };

    // ---- v7: plano da trap (previsão, sobras de fora, áreas no limite, sugestão de área extra) ----
    const spTrapPlan = (s) => {
        const st = spTrapState(s); if (!st || st.all) return st;
        const lv = spLive(s), L = st.oMin, T = st.tr.length;
        const surplus = st.ot.filter((r) => r.a > L).map((r) => ({ ...r, sob: r.a - L })).sort((a, b) => b.sob - a.sob);
        const atLim = st.ot.filter((r) => r.a === L);
        const room = Math.max(0, st.cap - st.tSum), sobTot = surplus.reduce((t, r) => t + r.sob, 0);
        // sugestão: adicionar à trap a área de fora mais vazia (sem ela, o limite sobe)
        let add = null;
        if (st.ot.length > 1) {
            // entre as áreas de fora no limite, a mais prática (menos lagos para checar, mais juntos)
            const mt = st.tr.every((r) => (spAreaNow(s, r.ar) || { f: 1 }).f === 0);
            const lim = st.ot.filter((r) => r.a === st.oMin).map((r) => ({ r, lk: spLakes(r.ar), m: (spAreaNow(s, r.ar) || { m: 0 }).m }))
                .sort((x, y) => (mt ? y.m - x.m : 0) || ((x.lk.n || 99) - (y.lk.n || 99)) || (x.lk.ext - y.lk.ext));
            const cand = lim[0].r, rest = st.ot.filter((r) => r !== cand), L2 = Math.min(...rest.map((r) => r.a));
            add = { ar: cand.ar, a: cand.a, cap2: L2 * (T + 1), lk: lim[0].lk, many: lim.length > 1, m: lim[0].m, mt };
            if (add.cap2 <= st.cap) add = null;
        }
        const stuck = !!(lv && lv.queue > 0 && s.def && lv.animals >= s.def.total);
        const K = st.tr.length + st.ot.length, liveSum = st.tSum + st.ot.reduce((t, r) => t + r.a, 0);
        const maxCap = Math.floor(liveSum / K) * T, herd = spProfile(s).multi.length > 0;
        const nowOf = (r) => spAreaNow(s, r.ar) || { m: 0, f: 0 };
        const maleTrap = st.tr.every((r) => nowOf(r).f === 0) && st.tr.some((r) => nowOf(r).m > 0);
        surplus.forEach((r) => { const n = nowOf(r); r.m = n.m; r.f = n.f; });
        return Object.assign({}, st, { maxCap, herd, maleTrap, L, T, surplus, atLim, room, sobTot, pull: Math.min(room, sobTot), add, stuck, queue: lv ? lv.queue : 0 });
    };
    const spAreaChips = (rows, max) => rows.slice(0, max).map((r) => `<span class="tm-achip" data-sparea="${r.ar.k}"><i style="background:${spColor(r.ar.n)}"></i>${r.ar.n}</span>`).join('') + (rows.length > max ? `<span class="tm-achip more">+${rows.length - max}</span>` : '');
    // card "Spawn trap": situação da trap escolhida
    const spTrapHTML = (s) => {
        const T = spTraps(s), lv = spLive(s), rk = spRank(s);
        const sug = rk.slice(0, 3).map((x, i) => `<div class="tm-sp-row" data-sparea="${x.ar.k}"><i class="sw" style="background:${spColor(x.ar.n)}"></i><b>Área ${x.ar.n}</b>${i === 0 ? '<span class="tm-badge b">mais prática</span>' : ''}<em>${x.lk.n} ${x.lk.drink ? 'lago' : 'local'}${x.lk.n > 1 ? 's' : ''} · ${x.lk.ext >= 1000 ? spNum((x.lk.ext / 1000).toFixed(1)) + ' km' : x.lk.ext + ' m'}</em><button class="st" data-act="sp-trap" data-v="${x.ar.k}" title="Usar como spawn trap">★</button></div>`).join('');
        let h = `<div class="tm-card tm-gp"><h4><i class="fas fa-star"></i> Spawn trap</h4>`;
        if (!T.length) return h + `<div class="tm-sp-note" style="margin:0 0 6px">Qualquer área da espécie funciona como trap se for a mais vazia e você estiver a mais de 512 m dela. Marque a sua com ★ (na lista de áreas ou no card da área). Sugestões pelo número de lagos para checar:</div>${sug}${spAutoHTML(s)}</div>`;
        const st = spTrapState(s), trA = s.areas.filter((a) => T.includes(a.k));
        const achip = (ar, extra) => `<span class="tm-achip" data-sparea="${ar.k}"><i style="background:${spColor(ar.n)}"></i>${ar.n}${extra != null ? ` <small>${extra}</small>` : ''}</span>`;
        h += `<div class="tm-trhead"><span>Sua trap</span><div>${trA.map((a) => achip(a)).join('')}</div></div>`;
        if (!lv || !st) return h + `<div class="tm-sp-note">Sem save desta reserva: entre na reserva uma vez para o app ler as contagens.</div><div class="tm-actions" style="margin-top:6px"><button class="tm-b" data-act="sp-trapclear">Limpar trap</button></div></div>`;
        if (st.all) return h + `<div class="tm-st info"><i class="fas fa-circle-info"></i><div>Todas as áreas da espécie estão na trap: não há para onde fugir.</div></div></div>`;
        const P = spTrapPlan(s), o = st.ot[0], nTie = st.ot.filter((r) => r.a === o.a).length;
        const S = {
            ok: ['ok', 'fa-circle-check', `<b>Funcionando:</b> a trap é a área mais vazia, a próxima reposição vem para ela.`],
            tie: ['warn', 'fa-scale-balanced', `<b>Empatada</b> com ${nTie > 1 ? `${nTie} áreas de fora` : `a área ${o.ar.n}`} (${o.a} cada). Ao abater na trap ela volta a ser a mais vazia.`],
            bad: ['bad', 'fa-circle-xmark', `<b>Fora da trap tem área mais vazia</b> (área ${o.ar.n}, com ${o.a}). As reposições vão para lá até ela passar a trap. Não abata nela.`]
        }[st.status];
        const pct = P.cap ? Math.min(100, Math.round(P.tSum / P.cap * 100)) : 0;
        h += `<div class="tm-st ${S[0]}"><i class="fas ${S[1]}"></i><div>${S[2]}</div></div>
          <div class="tm-tiles" style="grid-template-columns:1fr 1fr 1fr"><div><b>${P.tSum}</b><span>na trap agora</span></div><div class="gold"><b>~${P.cap}</b><span>quanto segura</span></div><div><b style="color:${P.room ? '#7dffb0' : '#aab3bd'}">${P.room || '—'}</b><span>${P.room ? 'ainda cabem' : 'trap cheia'}</span></div></div>
          <div class="tm-meter"><i style="width:${pct}%"></i></div>
          <div class="tm-sp-note" style="margin:0 0 6px">${P.T} área${P.T > 1 ? 's' : ''} × ${P.L} (a área de fora mais vazia tem ${P.L}). A reposição vai sempre para a área com menos animais.</div>`;
        // o que fazer agora
        const todo = [];
        const sur = P.surplus;
        if (P.maleTrap) {
            const mA = sur.filter((r) => r.m > 0), fA = sur.filter((r) => r.m === 0);
            if (mA.length) todo.push(['go', 'fa-crosshairs', `<b>Abata os machos que sobram</b> e recolha: ${P.room ? 'eles voltam para a trap' : 'eles renascem nas áreas mais vazias e sobem o limite da trap'}.`, mA.map((r) => achip(r.ar, `${Math.min(r.m, r.sob)}♂`)).join('')]);
            if (fA.length) todo.push(['no', 'fa-hand', `<b>Não abata aqui:</b> a sobra é só de fêmeas, e fêmea abatida pode renascer na sua trap de machos.`, fA.map((r) => achip(r.ar)).join('')]);
        } else if (sur.length) {
            todo.push(['go', 'fa-crosshairs', `<b>Abata as sobras</b> e recolha${P.herd ? ' (bando inteiro, para não gerar fujão)' : ''}: ${P.room ? 'elas voltam para a trap' : 'elas renascem nas áreas mais vazias e sobem o limite da trap'}.`, sur.slice(0, 10).map((r) => achip(r.ar, r.sob)).join('') + (sur.length > 10 ? `<span class="tm-achip more">+${sur.length - 10}</span>` : '')]);
        }
        if (P.atLim.length) todo.push(['lock', 'fa-lock', `<b>Não precisa checar:</b> ${P.atLim.length} área${P.atLim.length > 1 ? 's' : ''} no limite (${P.L}). Não abata nelas, senão o limite da trap cai.`, `<details class="tm-more"><summary>ver áreas</summary>${spAreaChips(P.atLim, 99)}</details>`]);
        if (P.add) todo.push(['plus', 'fa-circle-plus', `<b>Quer mais animais?</b> Adicione a área ${P.add.ar.n}${P.add.mt && P.add.m ? ` (já tem ${P.add.m} ♂, ${P.add.lk.n} ${P.add.lk.drink ? 'lago' : 'local'}${P.add.lk.n > 1 ? 's' : ''})` : P.add.many ? ` (${P.add.lk.n} ${P.add.lk.drink ? 'lago' : 'local'}${P.add.lk.n > 1 ? 's' : ''}, a mais prática entre as do limite)` : ''}: a trap passa de ~${P.cap} para <b>~${P.add.cap2}</b>.`, `<button class="tm-b" data-act="sp-trap" data-v="${P.add.ar.k}"><i class="fas fa-star" style="color:#ffd24a"></i> Adicionar área ${P.add.ar.n}</button>`]);
        if (todo.length) h += `<div class="tm-zsec" style="margin-top:4px">O que fazer agora</div><div class="tm-todo">${todo.map(([c, ic, t, x]) => `<div class="${c}"><i class="fas ${ic}"></i><div>${t}${x ? `<div class="x">${x}</div>` : ''}</div></div>`).join('')}</div>`;
        const auto = '';
        h += `<div class="tm-actions" style="margin-top:10px"><button class="tm-b${prefs.spawnRing !== false ? ' on' : ''}" data-act="sp-ring">${prefs.spawnRing !== false ? '<i class="fas fa-check"></i>' : ''} Círculo de 512 m</button><button class="tm-b" data-act="sp-trapclear">Limpar trap</button></div>${auto}</div>`;
        return h;
    };
    // ---- v7: vagas de fujão ----
    // tipos de bando da espécie (tamanho máx., máx. de machos, máx. de fêmeas)
    const spTypesOf = (P) => P.multi.map((g) => ({ max: g.max, M: g.max_m != null ? g.max_m : (g.machos ? g.max : 0), F: g.max_f != null ? g.max_f : (g.femeas ? g.max : 0) }));
    // conta, no save, os bandos (2+ animais) que ainda aceitam macho/fêmea, separando trap e fora da trap
    const spFujao = (s) => {
        const lv = spLive(s), P = spProfile(s); if (!lv || !P.multi.length) return null;
        const TY = spTypesOf(P), T = spTraps(s);
        const z = () => ({ g: 0, mo: 0, mv: 0, mc: 0, fo: 0, fv: 0, need: 0, onlyM: 0 });
        const R = { tin: z(), out: z(), areas: [], hasTrap: T.length > 0 };
        s.areas.forEach((ar) => {
            const now = spAreaNow(s, ar); if (!now) return;
            const isT = T.includes(ar.k), B = isT ? R.tin : R.out, A = { ar, g: 0, mo: 0, mv: 0, need: 0 };
            (now.gs || []).forEach((gr) => {
                const n = gr[0] | 0, m = gr[1] | 0, f = gr[2] | 0; if (n < 2) return;
                const C = TY.filter((t) => n <= t.max && m <= t.M && f <= t.F); if (!C.length) return;
                B.g++; A.g++;
                const mRoom = Math.max(0, ...C.map((t) => Math.min(t.max - n, t.M - m)));
                const fRoom = Math.max(0, ...C.map((t) => Math.min(t.max - n, t.F - f)));
                if (mRoom > 0) {
                    B.mo++; B.mv += mRoom; A.mo++; A.mv += mRoom;
                    // fêmeas para lotar o bando (fecha para macho); se o bando não aceita fêmeas, só fecha com machos
                    const t = C.filter((x) => Math.min(x.max - n, x.M - m) > 0).sort((a, b) => b.max - a.max)[0], fill = t.max - n;
                    if (fill > 0 && f + fill <= t.F) { B.need += fill; A.need += fill; } else B.onlyM++;
                } else B.mc++;
                if (fRoom > 0) { B.fo++; B.fv += fRoom; }
            });
            if (!isT && A.mo) R.areas.push(A);
        });
        R.areas.sort((a, b) => (b.mv - a.mv) || (b.mo - a.mo));
        const tot = R.tin.mo + R.out.mo; R.pOut = tot ? Math.round(R.out.mo / tot * 100) : 0;
        return R;
    };
    const spFujaoHTML = (s) => {
        const P = spProfile(s); if (!P.multi.length) return '';
        let h = `<div class="tm-card tm-gp"><h4><i class="fas fa-person-running"></i> Vagas de fujão</h4>`;
        const R = spFujao(s);
        if (!R) return h + '<div class="tm-sp-note">Sem save desta reserva: entre na reserva uma vez para o app contar os bandos.</div></div>';
        const O = R.out, where = R.hasTrap ? 'fora da trap' : 'em todas as áreas';
        // explicações longas ficam recolhidas em "Como funciona" (os números ficam sempre à vista)
        const howTo = [];
        h += `${R.hasTrap ? '' : '<div class="tm-sp-note" style="margin:0 0 6px"><b>Marque a trap com ★</b> para separar o que está dentro e fora dela.</div>'}
          <div class="tm-sp-kv"><span>Bandos (2+ animais) ${where}</span><b>${O.g}</b></div>
          <div class="tm-sp-kv"><span>Aceitam mais um macho</span><b style="color:${O.mo ? '#ffd24a' : '#7dffb0'}">${O.mo} bandos · ${O.mv} vagas ♂</b></div>
          <div class="tm-sp-kv"><span>Fechados para macho</span><b>${O.mc}</b></div>
          <div class="tm-sp-kv"><span>Aceitam mais uma fêmea</span><b>${O.fo} bandos · ${O.fv} vagas ♀</b></div>
          ${R.hasTrap ? `<div class="tm-sp-kv"><span>Na trap: aceitam macho</span><b>${R.tin.mo} bandos · ${R.tin.mv} vagas ♂</b></div>` : ''}`;
        if (!O.mo) h += `<div class="tm-st ok"><i class="fas fa-circle-check"></i><div><b>Nenhum bando ${where} aceita macho.</b> Um macho de abate parcial não tem bando de fora para completar.</div></div>`;
        else {
            h += `<div class="tm-st warn"><i class="fas fa-triangle-exclamation"></i><div><b>${O.mo} bando${O.mo > 1 ? 's' : ''} ${where} ainda aceita${O.mo > 1 ? 'm' : ''} macho.</b>${R.hasTrap ? ` Se o sorteio for igual entre bandos, cerca de <b>${R.pOut}%</b> dos machos fujões vão para fora da trap.` : ''}</div></div>`;
            const tips = [];
            const mx = P.maxMixM ? `${P.maxMixM} nos mistos${P.maxM > P.maxMixM ? `, ${P.maxM} nos só de machos` : ''}` : P.maxM;
            tips.push(`<b>${O.mv} machos fujões ainda cabem ${where}</b> antes de todos esses bandos fecharem. Bando só fecha para macho quando chega ao máximo de machos${mx ? ` (${mx})` : ''}${P.mixed.length ? ': fêmea não ocupa vaga de macho, porque o tamanho máximo do bando misto é a soma do máximo de machos com o de fêmeas' : ''}.`);
            tips.push('<b>Para fechar os bandos de fora:</b> deixe vivos os machos que estão neles (não abata machos fora da trap) e, nas trocas, mande machos pequenos para eles.');
            tips.push('<b>Para não gerar fujão:</b> abata o bando inteiro na trap, ou deixe sobrar 2 só quando quiser manter a zona.');
            howTo.push(...tips);
            h += `<div class="tm-zsec">Áreas ${R.hasTrap ? 'de fora ' : ''}com mais vagas de macho</div>` + R.areas.slice(0, 5).map((A) => `<div class="tm-sp-row" data-sparea="${A.ar.k}"><i class="sw" style="background:${spColor(A.ar.n)}"></i><b>Área ${A.ar.n}</b><em>${A.mo} de ${A.g} bando${A.g > 1 ? 's' : ''} aberto${A.mo > 1 ? 's' : ''} · ${A.mv} vaga${A.mv > 1 ? 's' : ''} ♂</em></div>`).join('');
        }
        h += `<details class="tm-more"><summary>Como funciona o fujão</summary>
          <div class="tm-sp-note" style="margin:6px 0">Quando você abate só parte de um bando, o abatido volta completando um bando sorteado, em qualquer área, que ainda tenha lugar para ele.</div>
          ${howTo.length ? `<ul class="tm-tips">${howTo.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}
          <div class="tm-sp-note"><b>Confirmado no jogo:</b> o fujão completa um bando que tenha lugar, em qualquer área; bando de 1 nunca é completado. <b>Hipótese:</b> o save não diz o tipo de cada bando, então o app deduz pelo tamanho e pelos sexos; o sorteio igual entre bandos ainda não foi medido.</div></details></div>`;
        return h;
    };
    // ---- v7: trap detectada pelo save (áreas só com machos, numa espécie que tem fêmeas) ----
    const spAutoTraps = (s) => {
        const lv = spLive(s), P = spProfile(s); if (!lv || !(P.soloF + P.grpF)) return [];
        const T = spTraps(s);
        const rows = s.areas.map((ar) => ({ ar, now: spAreaNow(s, ar) || { a: 0, m: 0, f: 0 } }));
        const avg = rows.reduce((t, r) => t + r.now.a, 0) / Math.max(1, rows.length);
        return rows.filter((r) => r.now.f === 0 && r.now.m >= 3 && r.now.a >= avg * 0.8 && !T.includes(r.ar.k)).sort((a, b) => b.now.m - a.now.m);
    };
    const spAutoHTML = (s) => {
        const A = spAutoTraps(s); if (!A.length) return '';
        return `<div class="tm-zsec" style="margin-top:6px">Detectado no seu save: área${A.length > 1 ? 's' : ''} só com machos</div>
          ${A.slice(0, 6).map((r) => `<div class="tm-sp-row" data-sparea="${r.ar.k}"><i class="sw" style="background:${spColor(r.ar.n)}"></i><b>Área ${r.ar.n}</b><span class="tm-badge m">só ♂</span><em>${r.now.m} ♂ · 0 ♀</em><button class="st" data-act="sp-trap" data-v="${r.ar.k}" title="Usar como spawn trap">★</button></div>`).join('')}
          <div class="tm-actions" style="margin-top:6px"><button class="tm-b" data-act="sp-trapauto"><i class="fas fa-wand-magic-sparkles"></i> Marcar ${A.length > 1 ? 'todas' : 'como trap'}</button></div>
          <div class="tm-sp-note">Área só com machos, numa espécie que também tem fêmeas, costuma ser uma trap que você já montou.</div>`;
    };
    // card "Comparar reservas": mesma espécie em todas as reservas (para escolher o mapa)
    const spCmpHTML = (s) => {
        const C = SPW.cmp && SPW.cmp.key === s.key ? SPW.cmp : null;
        let h = `<div class="tm-card"><h4><i class="fas fa-map"></i> Comparar reservas</h4>`;
        if (!C) return h + `<div class="tm-sp-note" style="margin:0 0 6px">Veja ${esc(spName(s))} em todas as reservas: quantos animais, áreas, solos e a área mais prática para trap. Ajuda a escolher o mapa.</div><div class="tm-actions"><button class="tm-b on" data-act="sp-cmp"><i class="fas fa-table"></i> Comparar</button></div></div>`;
        if (C.loading) return h + `<div class="tm-sp-note">Lendo as reservas… (${C.done}/${C.total})</div></div>`;
        const rows = C.rows.map((r) => `<tr class="${r.idx === ctx.reserveIndex ? 'cur' : ''}"><td>${esc(r.name)}</td><td>${r.total}</td><td>${r.areas}</td><td>${spNum(r.per.toFixed(1))}</td><td>${r.soloM}</td><td>${r.maxM || '—'}</td><td>${r.best}</td></tr>`).join('');
        return h + `<table class="tm-cmp"><tr><th>Reserva</th><th>Total</th><th>Áreas</th><th>🐾/área</th><th>Solos ♂</th><th>Máx ♂</th><th>Trap: lagos</th></tr>${rows}</table>
          <div class="tm-sp-note">🐾/área = animais por área (quanto a trap segura). Máx ♂ = máximo de machos num grupo misto. Trap: lagos = menor número de lagos de uma área (a mais prática). Números definidos pelo jogo.</div></div>`;
    };
    const spCmpLoad = async (s) => {
        const d = spDesk(); if (!d) return;
        const idxs = Object.keys(SP_RES).map(Number);
        SPW.cmp = { key: s.key, loading: true, done: 0, total: idxs.length, rows: [] }; renderPanel();
        for (const i of idxs) {
            try {
                const r = await d.spawnAreas(i, { static: true });
                const sp = r && r.ok && r.static && r.static.species.find((x) => x.key === s.key && x.def && x.def.total > 0);
                if (sp) {
                    const P = spProfile(sp), rk = spRank(sp);
                    SPW.cmp.rows.push({ idx: i, name: SP_RES[i], total: sp.def.total, areas: sp.areas.length, per: sp.def.total / sp.areas.length, soloM: P.soloM, maxM: P.maxMixM, best: rk.length ? rk[0].lk.n : '—' });
                }
            } catch (e) { }
            SPW.cmp.done++; if (tab === 'spawn') renderPanel();
        }
        SPW.cmp.rows.sort((a, b) => b.per - a.per); SPW.cmp.loading = false; if (tab === 'spawn') renderPanel();
    };

    const spawnPanelHTML = () => {

        if (ctx.reserveIndex == null) return '<div class="tm-card"><h4>Áreas de spawn</h4><div class="tm-sp-note">Esta reserva ainda não é suportada.</div></div>';
        if (!SPW.st) return `<div class="tm-card"><h4>Áreas de spawn</h4><div class="tm-sp-note">${SPW.loading ? 'Carregando…' : 'Sem dados de spawn desta reserva.' + (SPW.err ? ' (' + esc(SPW.err) + ')' : '')}</div></div>`;
        const s = spSpecies(), pts = spPts(), xf = spXform();
        const opts = SPW.st.species.filter((x) => x.def && x.def.total > 0 && x.used !== false).map((x) => ({ x, n: spName(x) })).sort((a, b) => a.n.localeCompare(b.n));
        const cur = s ? s.key : '';
        const isGO = (x) => !!(x.def && x.def.great_ones_limit), isSoon = (x) => !!SP_SOON[x.key];
        const optH = (x, n, extra) => `<option value="${esc(x.slug || x.key)}"${prefs.spawnSp && x.key === cur ? ' selected' : ''}>${esc(n)}${extra || ''}</option>`;
        const goL = opts.filter(({ x }) => isGO(x)), soonL = opts.filter(({ x }) => !isGO(x) && isSoon(x)), othL = opts.filter(({ x }) => !isGO(x) && !isSoon(x));
        const sel = `<select class="tm-in tm-spsel" data-spsel="1"><option value=""${prefs.spawnSp ? '' : ' selected'}>${!prefs.spawnSp && s ? `Automático: ${esc(spName(s))}` : 'Automático (animal ativo no mapa)'}</option>
            ${goL.length ? `<optgroup label="★ Com Great One">${goL.map(({ x, n }) => optH(x, n)).join('')}</optgroup>` : ''}
            ${soonL.length ? `<optgroup label="★ Great One chegando">${soonL.map(({ x, n }) => optH(x, n, ` (${SP_SOON[x.key].slice(0, 3)}.)`)).join('')}</optgroup>` : ''}
            ${othL.length ? `<optgroup label="Outros animais">${othL.map(({ x, n }) => optH(x, n)).join('')}</optgroup>` : ''}</select>`;
        const sw = (act, on, label, ico) => `<button class="tm-sw${on ? ' on' : ''}" data-act="${act}"><i class="fas ${ico}"></i><span>${label}</span><em></em></button>`;
        const curTag = s ? `${isGO(s) ? '<span class="tm-badge t">GREAT ONE</span>' : isSoon(s) ? `<span class="tm-badge s">GO EM ${SP_SOON[s.key].slice(0, 3).toUpperCase()}.</span>` : ''}` : '';
        let h = `<div class="tm-card tm-spctl"><h4><i class="fas fa-draw-polygon"></i> Áreas de spawn<button class="tm-ico" data-act="sp-reload" title="Ler o save de novo agora"><i class="fas fa-rotate"></i></button></h4>
          <div class="tm-sp-live"><i class="fas fa-circle ${SPW.err ? 'bad' : 'ok'}"></i><span>${SPW.web ? 'Dados do jogo (áreas e regras). Contagens ao vivo só no app Hunter Companion.' : SPW.err === 'no-folder' ? 'Vincule a pasta do save no app para ver as contagens.' : SPW.err ? 'Erro ao ler o save (' + esc(SPW.err) + ')' : SPW.at ? `Lido do save às <b>${SPW.at}</b> · atualiza sozinho quando o jogo grava` : 'Lendo o save…'}</span></div>
          <div class="tm-zsec" style="margin-top:10px">Animal ${curTag}</div>${sel}
          <div class="tm-zsec" style="margin-top:12px">Mostrar no mapa <span style="text-transform:none;letter-spacing:0;font-weight:600;color:#8b94a0">· áreas coloridas e pontos exatos</span></div>
          <div class="tm-sws">${sw('sp-on', spOn(), 'Áreas', 'fa-vector-square')}${sw('sp-ptson', spPtsOn(), 'Pontos', 'fa-location-crosshairs')}${spFull() && spOn() ? sw('sp-lbl', prefs.spawnLabels !== false, 'Etiquetas', 'fa-tag') : ''}</div>
          <div class="tm-zsec" style="margin-top:12px">Pontos de spawn por tipo</div>
          <div class="tm-sws"${spPtsOn() ? '' : ' style="opacity:.45;pointer-events:none"'}>${['f', 'd', 'r'].map((t) => `<button class="tm-sw pt${pts[t] ? ' on' : ''}" data-act="sp-pt" data-v="${t}" style="--pc:${SP_PTS[t].col}"><i class="fas ${pts[t] ? 'fa-circle-check' : 'fa-circle'}" style="color:${SP_PTS[t].col}"></i><span>${SP_PTS[t].label}</span></button>`).join('')}</div>
          <div${spOn() ? '' : ' style="opacity:.45;pointer-events:none"'}><div class="tm-zsec" style="margin-top:12px;display:flex;justify-content:space-between">Cor das áreas (opacidade) <b style="color:#e6ebf0">${Math.round(spAlpha() * 100)}%</b></div>
          <input type="range" min="0.05" max="0.8" step="0.05" value="${spAlpha()}" data-spalpha="1" style="width:100%"></div>
          ${!xf ? '<div class="tm-gi-warn" style="margin-top:8px">Para ver as áreas, use o fundo "Mapa do jogo" (aba Dados).</div>' : ''}</div>`;
        if (!s) return h + `<div class="tm-card"><div class="tm-sp-note">${esc(nameOf(prefs.active))} não tem áreas de spawn nesta reserva. Escolha outro animal acima.</div></div>`;
        if (!spFull()) return h;   // versão simples (ou site sem o app): só as áreas e os pontos no mapa
        const lv = spLive(s), df = s.def || {};
        const GT = { solo_m: 'Solitários', solo_f: 'Solitárias', grupo_m: 'Bandos de machos', grupo_f: 'Bandos de fêmeas', grupo_misto: 'Bandos mistos' };
        // vivos agora por tipo: solitários (grupo de 1) e em bandos (2+), por sexo
        const alive = { sm: 0, sf: 0, gm: 0, gf: 0 };
        if (lv) Object.values(lv.areas || {}).forEach((a) => (a.gs || []).forEach((g) => { if (g[0] === 1) { alive.sm += g[1]; alive.sf += g[2]; } else { alive.gm += g[1]; alive.gf += g[2]; } }));
        const G = df.grupos || [], solo = G.filter((g) => g.max === 1), multi = G.filter((g) => g.max > 1);
        const cell = (def, now) => `<td>${def}</td><td class="${lv ? (now > def ? 'up' : now < def ? 'dn' : 'eq') : ''}">${lv ? now : '—'}</td>`;
        const rowsC = [];
        solo.forEach((g) => { const m = !!g.machos; rowsC.push(`<tr><td>${GT[g.tipo] || g.tipo} <span style="color:${m ? '#3b9eff' : '#ff5fa2'}">${m ? '♂' : '♀'}</span></td>${cell(m ? g.machos : g.femeas, m ? alive.sm : alive.sf)}</tr>`); });
        if (multi.length) {
            const dm = multi.reduce((t, g) => t + (g.machos || 0), 0), dfm = multi.reduce((t, g) => t + (g.femeas || 0), 0);
            const tip = multi.map((g) => `${GT[g.tipo] || g.tipo} até ${g.max}${g.max_m && g.max_f ? ` (máx. ♂${g.max_m} ♀${g.max_f})` : ''}`).join(' · ');
            if (dm) rowsC.push(`<tr><td>Em bandos <span style="color:#3b9eff">♂</span></td>${cell(dm, alive.gm)}</tr>`);
            if (dfm) rowsC.push(`<tr><td>Em bandos <span style="color:#ff5fa2">♀</span></td>${cell(dfm, alive.gf)}</tr>`);
            rowsC.push(`<tr class="sub"><td colspan="3">${esc(tip)}</td></tr>`);
        }
        // (a rotina da espécie fica só na aba Manejo, junto das zonas de cada horário: não repete aqui)
        const onlySolo = !multi.length, perArea = df.total ? Math.round(df.total / s.areas.length) : null;
        const hsT = lv ? herdSolo(Object.values(lv.areas || {}).flatMap((a) => a.gs || [])) : null;   // rebanhos e solos de todas as áreas
        h += `<div class="tm-card tm-spsp"><h4>${esc(spName(s))}${df.great_ones_limit ? '<span class="tm-badge t">GREAT ONE</span>' : SP_SOON[s.key] ? `<span class="tm-badge s">GO EM ${SP_SOON[s.key].slice(0, 3).toUpperCase()}.</span>` : ''}</h4>
          <div class="tm-tiles" style="grid-template-columns:1fr 1fr 1fr">
            <div><b>${s.areas.length}</b><span>áreas${perArea ? ` · ~${perArea} cada` : ''}</span></div>
            <div><b>${lv ? lv.animals : '—'}<small>/${df.total || '?'}</small></b><span>vivos / jogo</span></div>
            <div><b>${hsT ? hsT.herds : '—'}<small> · ${hsT ? hsT.solos : '—'}</small></b><span>rebanhos · solos</span></div></div>
          ${!lv ? '<div class="tm-sp-note" style="margin:6px 0 0">Sem leitura do save desta reserva: entre nela uma vez no jogo.</div>' : ''}
          ${spBack(s) ? `<div class="tm-sp-kv"><span>Ainda vão renascer</span><b>${spBack(s)}</b></div>` : ''}
          <div class="tm-zsec" style="margin-top:10px">Composição <span style="text-transform:none;letter-spacing:0;color:#8b94a0;font-weight:600">· jogo → agora</span></div>
          <table class="tm-comp"><tr><th></th><th>jogo</th><th>agora</th></tr>${rowsC.join('')}</table></div>`;
        h += spTrapHTML(s) + spFujaoHTML(s);
        const nx = spNext(s), rk = spRank(s), best = rk.length ? rk[0].ar.k : null, PLn = spTraps(s).length ? spTrapPlan(s) : null;
        const sitOf = (ar, now) => {
            if (!now) return '';
            if (spIsTrap(s, ar)) return '<span class="tm-badge t">trap</span>';
            if (PLn && !PLn.all) {
                if (now.a > PLn.L) return PLn.maleTrap && now.m === 0 ? '<span class="tm-badge b">+' + (now.a - PLn.L) + ' ♀ deixe</span>' : '<span class="tm-badge n">+' + (now.a - PLn.L) + (PLn.maleTrap ? ' abata ♂' : ' sobra') + '</span>';
                return '<span class="tm-badge b">🔒 limite</span>';
            }
            return nx && nx.tied.length <= 3 && nx.tied.some((r) => r.ar.k === ar.k) ? '<span class="tm-badge n">próxima</span>' : '';
        };
        const rows = s.areas.slice().sort((a, b) => (spIsTrap(s, b) - spIsTrap(s, a)) || (a.n - b.n)).map((ar) => {
            const now = spAreaNow(s, ar), lk = spLakes(ar), tr = spIsTrap(s, ar);
            return `<div class="tm-arow${tr ? ' tr' : ''}" data-sparea="${ar.k}"><i class="sw" style="background:${spColor(ar.n)}"></i><b>${ar.n}</b>
              <span class="n">${now ? now.a : '—'}</span><span class="hs">${now ? (() => { const r = herdSolo(now.gs); const miss = r.herds - r.herdsFound + r.solos - r.solosFound; return `${r.herds}<i>/</i>${r.solos}` + (!r.known ? '' : r.allFound ? ' <span class="hf-all" title="Todos localizados">✓</span>' : ` <small class="hf-no" title="Rebanhos/solos desta área ainda não localizados">−${miss}</small>`); })() : '—'}</span><span class="sx">${now ? `<i style="color:#3b9eff">♂${now.m}</i> <i style="color:#ff5fa2">♀${now.f}</i>` : ''}</span>
              <span class="lk">${lk.pts ? `${lk.n}${ar.k === best ? '★' : ''}` : '—'}</span><span class="sit">${sitOf(ar, now)}</span>
              <button class="st${tr ? ' on' : ''}" data-act="sp-trap" data-v="${ar.k}" title="${tr ? 'Tirar da spawn trap' : 'Usar como spawn trap'}">★</button></div>`;
        }).join('');
        h += `<div class="tm-card tm-areas"><h4>Áreas (${s.areas.length})</h4>
          <div class="tm-arow hd"><i class="sw"></i><b>área</b><span class="n">🐾</span><span class="hs" title="Rebanhos / solos">reb/solo</span><span class="sx">♂ / ♀</span><span class="lk">lagos</span><span class="sit">situação</span><span class="st"></span></div>${rows}
          <div class="tm-sp-note">Reb/solo: rebanhos (grupos de 2 ou mais) e solos (animal sozinho) de cada área, lidos do save. Clique numa área para ver os detalhes; ★ à direita marca a trap. Lagos: pontos de bebida a menos de 120 m contam como um (★ = a área mais prática para checar).</div></div>`;
        h += (diaryOn() ? diaryCardHTML(s) : '') + spLogCardHTML(s) + spCmpHTML(s);
        return h;
    };
    const spLogCardHTML = (s) => {
        if (!spLogOk()) return '<div class="tm-card"><h4>Registro de respawn</h4><div class="tm-sp-note">Atualize o app para a versão 1.0.7 para registrar abates e reposições.</div></div>';
        const L = SPW.log, g = spLogStats(s);
        const hasSince = !!(L && L.since > 1e12), since = hasSince ? new Date(L.since).toLocaleString('pt-BR') : 'desde que o app começou a registrar';
        let h = `<div class="tm-card"><h4>Registro de respawn</h4>
          <div class="tm-sp-note" style="margin:0 0 6px">O app compara cada gravação do save com a anterior e anota cada animal que sumiu (abatido) e cada um que apareceu (reposição), com a área. Contando ${hasSince ? 'desde ' + since : since}.</div>
          <div class="tm-actions"><button class="tm-b on" data-act="sp-logmark"><i class="fas fa-flag-checkered"></i> Iniciar novo teste</button><button class="tm-b" data-act="sp-logopen"><i class="fas fa-folder-open"></i> Pasta</button></div>`;
        if (!g || (!g.kills && !g.news)) return h + `<div class="tm-sp-note">Nenhum abate ou reposição de ${esc(spName(s))} registrado ainda. Faça os abates, volte ao menu principal do jogo para ele gravar e espere alguns segundos.</div></div>`;
        const areas = Object.keys(g.by).map(Number).sort((a, b) => (g.by[b].k - g.by[a].k) || (g.by[b].n - g.by[a].n));
        const killedAreas = areas.filter((k) => g.by[k].k);
        const kSum = killedAreas.reduce((t, k) => t + g.by[k].k, 0), back = killedAreas.reduce((t, k) => t + Math.min(g.by[k].n, g.by[k].k), 0);
        const outside = areas.filter((k) => !g.by[k].k && g.by[k].n);
        const avgD = g.delays.length ? fmtDur(g.delays.reduce((a, b) => a + b, 0) / g.delays.length) : null;
        h += `<div class="tm-sp-kv"><span>Abatidos (sumiram)</span><b>${g.kills}</b></div>
          <div class="tm-sp-kv"><span>Reposições (apareceram)</span><b>${g.news}</b></div>
          <div class="tm-sp-kv"><span>Fila de abatidos cresceu</span><b>${g.q}</b></div>
          ${kSum ? `<div class="tm-sp-kv"><span>Voltaram para as áreas onde você abateu</span><b>${back} de ${kSum} (${Math.round(back / kSum * 100)}%)</b></div>` : ''}
          ${outside.length ? `<div class="tm-sp-kv"><span>Fujões (apareceram em outras áreas)</span><b>${outside.map((k) => `área ${g.num[k] || '?'}: ${g.by[k].n}`).join(' · ')}</b></div>` : ''}
          ${avgD ? `<div class="tm-sp-kv"><span>Tempo médio até reaparecer (aprox.)</span><b>${avgD}</b></div>` : ''}
          ${g.kills && g.q < g.kills ? `<div class="tm-gi-warn" style="margin-top:6px">A fila de abatidos cresceu ${g.q}, mas ${g.kills} animais sumiram: ${g.kills - g.q} sumiço(s) não parecem abates seus (o jogo pode trocar animais sozinho, ou foi o APC). Conte como abate só o que você abateu.</div>` : ''}
          ${g.sus ? `<div class="tm-gi-warn" style="margin-top:6px">${g.sus} mudanças ignoradas: o save mudou muitos animais de uma vez sem abates (APC ou reserva regenerada).</div>` : ''}
          <div class="tm-zsec" style="margin-top:8px">Por área</div>
          ${areas.map((k) => { const b = g.by[k]; return `<div class="tm-sp-row" data-sparea="${k}"><i class="sw" style="background:${spColor(g.num[k] || 0)}"></i><b>Área ${g.num[k] || '?'}</b><em>−${b.k} (♂${b.km} ♀${b.kf}) · +${b.n} (♂${b.nm} ♀${b.nf})${b.k ? ` · retorno ${Math.round(Math.min(b.n, b.k) / b.k * 100)}%` : ''}</em></div>`; }).join('')}
          <div class="tm-zsec" style="margin-top:8px">Últimos eventos</div>
          ${g.last.map((e) => `<div class="tm-sp-kv"><span>${new Date(e.t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${e.ev === 'k' ? '<span style="color:#ff8a8a">abatido</span>' : '<span style="color:#7dffb0">apareceu</span>'} ${e.s === 1 ? '♂' : '♀'} ${String(e.w).replace('.', ',')} kg</span><b>área ${g.num[e.a | 0] || '?'}${e.ev === 'n' ? (e.ge ? ' · grupo existente' : ' · grupo novo') : ''}</b></div>`).join('')}
          <div class="tm-sp-note">"Retorno" = reposições que apareceram na mesma área ÷ abates nela. A reposição pode vir numa gravação seguinte: jogue algumas sessões antes de concluir.</div></div>`;
        return h;
    };
    /* ==========================================================================
       DIÁRIO DO GRIND (25/12/2026) — por enquanto só para o dono da conta.
       Liga o registro de respawn ao grind: traps (★) e zonas principais escolhidas. Cada animal que reaparece é
       classificado como "voltou" (nasceu numa trap ★ ou num bando que passa numa zona principal) ou "fujão".
       Guarda o diário no grind (nuvem) e exporta tudo (eventos + estado das áreas) num arquivo para análise.
       Funções declaradas (sobem para o topo): o desenho das etiquetas pode chamar diaryStats a qualquer momento.
       ========================================================================== */
    function isOwner() { try { const u = window.firebase && firebase.auth && firebase.auth().currentUser; return !!(u && u.email && u.email.toLowerCase() === 'marcos123vinicius14@gmail.com'); } catch (e) { return false; } }
    function diaryOn() { return isOwner() && spLogOk(); }
    function diaryKey(s) { return `${ctx.reserveIndex}|${s.key}`; }
    function diaryOf(s) { return s ? ((session.grindDiary || {})[diaryKey(s)] || null) : null; }
    function spIs(s, slug) { return cl(s.slug) === cl(slug) || cl(s.key) === cl(slug) || (s.slug && cl(canon(s.slug)) === cl(slug)); }
    function diaryMains(s) { return session.zones.filter((z) => !isMarker(z) && z.priority === 'main' && z.gameId && spIs(s, zSp(z))).map((z) => String(z.gameId).split('#')[0]); }
    function diaryAreasNow(s) {
        const lv = spLive(s); if (!lv) return null; const o = {};
        s.areas.forEach((ar) => { const a = lv.areas[String(ar.k | 0)] || { a: 0, m: 0, f: 0, gs: [] }; const hs = herdSolo(a.gs); o[ar.n] = { animais: a.a, machos: a.m, femeas: a.f, rebanhos: hs.herds, solos: hs.solos }; });
        return o;
    }
    async function diaryLoad() { try { const r = await spDesk().spawnLog(ctx.reserveIndex, 'all'); if (r && r.ok) SPW.logAll = r; } catch (e) { } }
    function diaryStats(s, D) {
        const L = SPW.logAll; if (!L || !D || !s) return null;
        const num = {}; s.areas.forEach((a) => { num[a.k | 0] = a.n; });
        const traps = new Set((D.traps || []).map((k) => k | 0)), mains = new Set(D.mains || []);
        const inside = (e) => (traps.size && traps.has(e.a | 0)) || (mains.size && !!e.z && e.z.split('.').some((id) => mains.has(id)));
        const ev = L.events.filter((e) => e.sp === s.key && !e.sus && e.t >= D.startedAt && (e.ev === 'k' || e.ev === 'n'));
        const kills = ev.filter((e) => e.ev === 'k'), news = ev.filter((e) => e.ev === 'n');
        const kIn = kills.filter(inside).length, back = news.filter(inside), fuj = news.filter((e) => !inside(e));
        const fujA = {}; fuj.forEach((e) => { const n = num[e.a | 0] || '?'; fujA[e.a | 0] = (fujA[e.a | 0] || 0) + 1; });
        const fifo = kills.map((e) => e.t).sort((a, b) => a - b), delays = [];
        news.slice().sort((a, b) => a.t - b.t).forEach((e) => { if (fifo.length && fifo[0] <= e.t) delays.push(e.t - fifo.shift()); });
        return { num, ev, kills: kills.length, kIn, kOut: kills.length - kIn, news: news.length, back: back.length, fuj, fujA, delays, noZoneInfo: mains.size && news.some((e) => !e.z) };
    }
    function diaryCardHTML(s) {
        const D = diaryOf(s), TR = spTraps(s), MZ = diaryMains(s);
        const trTxt = (arr) => arr.length ? arr.map((k) => { const a = s.areas.find((x) => (x.k | 0) === (k | 0)); return a ? a.n : '?'; }).sort((a, b) => a - b).join(', ') : 'nenhuma';
        let h = `<div class="tm-card" data-fk="diario"><h4>Diário do grind <small style="opacity:.6;font-weight:500">(só você vê)</small></h4>`;
        if (!D) {
            return h + `<div class="tm-sp-note" style="margin:0 0 6px">Liga o registro de respawn a este grind: cada animal que reaparecer é marcado como <b>voltou</b> (nasceu numa trap ★ ou num bando de zona principal) ou <b>fujão</b>. O diário fica salvo no grind e pode ser exportado.</div>
              <div class="tm-sp-kv"><span>Traps ★ marcadas</span><b>${esc(trTxt(TR))}</b></div>
              <div class="tm-sp-kv"><span>Zonas principais (★ na lista de zonas)</span><b>${MZ.length}</b></div>
              ${!TR.length && !MZ.length ? '<div class="tm-gi-warn" style="margin-top:6px">Marque as traps (★ na lista de áreas acima) ou as zonas principais antes de iniciar.</div>' : ''}
              <div class="tm-actions"><button class="tm-b on" data-act="gd-start" ${!TR.length && !MZ.length ? 'disabled' : ''}><i class="fas fa-book"></i> Iniciar diário</button></div></div>`;
        }
        const g = diaryStats(s, D);
        h += `<div class="tm-sp-note" style="margin:0 0 6px">Desde ${new Date(D.startedAt).toLocaleString('pt-BR')}. Traps: <b>${esc(trTxt(D.traps || []))}</b> · zonas principais: <b>${(D.mains || []).length}</b>.</div>`;
        if (!g) h += `<div class="tm-sp-note">Lendo o registro…</div>`;
        else if (!g.kills && !g.news) h += `<div class="tm-sp-note">Nada registrado ainda. Faça os abates; quando o jogo gravar (menu, sair da reserva ou salvamento automático), o diário atualiza sozinho.</div>`;
        else {
            const pct = g.news ? Math.round(g.back / g.news * 100) : 0;
            const avgD = g.delays.length ? fmtDur(g.delays.reduce((a, b) => a + b, 0) / g.delays.length) : null;
            const fa = Object.keys(g.fujA).map(Number).sort((a, b) => g.fujA[b] - g.fujA[a]);
            h += `<div class="tm-sp-kv"><span>Abates</span><b>${g.kills} <small>(${g.kIn} na trap/zona · ${g.kOut} fora)</small></b></div>
              <div class="tm-sp-kv"><span>Reaparecimentos</span><b>${g.news}</b></div>
              <div class="tm-sp-kv"><span>Voltaram para a trap/zona</span><b style="color:#7dffb0">${g.back} (${pct}%)</b></div>
              <div class="tm-sp-kv"><span>Fujões</span><b style="color:${g.fuj.length ? '#ffb86b' : '#7dffb0'}">${g.fuj.length}</b></div>
              ${avgD ? `<div class="tm-sp-kv"><span>Tempo médio até reaparecer (aprox.)</span><b>${avgD}</b></div>` : ''}
              ${fa.length ? `<div class="tm-sp-kv"><span>Fujões por área</span><b>${fa.map((k) => `área ${g.num[k] || '?'}: ${g.fujA[k]}`).join(' · ')}</b></div>` : ''}
              ${g.noZoneInfo ? '<div class="tm-gi-warn" style="margin-top:6px">Alguns registros são de antes da atualização do app (sem a rota do bando): nesses, a zona principal não pôde ser conferida.</div>' : ''}
              ${g.fuj.length ? `<div class="tm-zsec" style="margin-top:8px">Últimos fujões</div>${g.fuj.slice(-12).reverse().map((e) => `<div class="tm-sp-kv" data-sparea="${e.a | 0}"><span>${new Date(e.t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · ${e.s === 1 ? '♂' : '♀'} ${e.w} kg</span><b>área ${g.num[e.a | 0] || '?'}${e.gs ? ` · grupo de ${e.gs}` : ''}</b></div>`).join('')}` : ''}`;
        }
        h += `<div class="tm-actions"><button class="tm-b on" data-act="gd-export"><i class="fas fa-file-export"></i> Exportar diário</button><button class="tm-b" data-act="gd-sync" title="Usa as traps ★ e zonas principais marcadas agora"><i class="fas fa-rotate"></i> Atualizar traps/zonas</button><button class="tm-b" data-act="gd-end"><i class="fas fa-flag-checkered"></i> Encerrar</button></div></div>`;
        return h;
    }
    function diaryAlert(s) {
        const D = diaryOf(s); if (!D) return;
        const g = diaryStats(s, D); if (!g) return;
        D.sum = { abates: g.kills, abatesDentro: g.kIn, reaparecimentos: g.news, voltaram: g.back, fujoes: g.fuj.length, em: Date.now() };
        const seen = D.seenFuj || 0;
        if (g.fuj.length > seen) {
            const novos = g.fuj.slice(seen);
            const by = {}; novos.forEach((e) => { const n = g.num[e.a | 0] || '?'; by[n] = (by[n] || 0) + 1; });
            ctx.toast(`🏃 ${novos.length} fujão(ões) de ${spName(s)}: ` + Object.entries(by).map(([n, c]) => `área ${n} (${c})`).join(', '));
        }
        D.seenFuj = g.fuj.length; scheduleSave();
    }
    function diaryExport(s) {
        const D = diaryOf(s); if (!D) return;
        const g = diaryStats(s, D) || { ev: [] };
        const data = { formato: 'hunter-companion-diario', versao: 1, exportadoEm: new Date().toISOString(), reserva: ctx.reserveIndex, reservaNome: ctx.reserveName || '', especie: s.key, especieNome: spName(s),
            areaNumero: Object.fromEntries(s.areas.map((a) => [a.k | 0, a.n])), diario: D, areasAgora: diaryAreasNow(s), eventos: g.ev };
        const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = `diario_${s.key}_r${ctx.reserveIndex}_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
        document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    }
    async function diaryAct(act) {
        const s = spSpecies(); if (!s) return;
        session.grindDiary = session.grindDiary || {};
        if (act === 'gd-start') {
            session.grindDiary[diaryKey(s)] = { startedAt: Date.now(), especie: s.key, traps: spTraps(s).slice(), mains: diaryMains(s), inicio: diaryAreasNow(s), seenFuj: 0 };
            await diaryLoad(); ctx.toast('Diário iniciado. Ele atualiza sozinho quando o jogo gravar.');
        } else if (act === 'gd-sync') {
            const D = diaryOf(s); if (!D) return; D.traps = spTraps(s).slice(); D.mains = diaryMains(s); D.seenFuj = 0; ctx.toast('Traps e zonas do diário atualizadas.');
        } else if (act === 'gd-export') { diaryExport(s); return; }
        else if (act === 'gd-end') {
            if (!(await ctx.confirm('Encerrar este diário? Ele vai para o histórico do grind (o registro bruto continua na pasta). Exporte antes, se quiser o arquivo.', 'Encerrar'))) return;
            const D = diaryOf(s); diaryAlert(s);
            session.grindDiaryOld = session.grindDiaryOld || [];
            session.grindDiaryOld.push(Object.assign({}, D, { reserva: ctx.reserveIndex, closedAt: Date.now() }));
            delete session.grindDiary[diaryKey(s)];
        }
        scheduleSave(); renderSpawn(); renderPanel();
    }
    const spawnAct = (act, chip) => {
        if (act === 'sp-on') { prefs.spawnOn = !spOn(); if (!prefs.spawnOn) closeSCard(); }
        else if (act === 'sp-lbl') prefs.spawnLabels = prefs.spawnLabels === false;
        else if (act === 'sp-ptson') prefs.spawnPtsOn = !spPtsOn();
        else if (act === 'sp-pt') { const p = spPts(); p[chip.dataset.v] = !p[chip.dataset.v]; prefs.spawnPts = p; }
        else if (act === 'sp-reload') { hint('Lendo o save do jogo…'); spLoad(false); return; }
        else if (act === 'sp-trap') { const s = spSpecies(); if (s) spToggleTrap(s, +chip.dataset.v); }
        else if (act === 'sp-trapauto') { const s = spSpecies(); if (s) { spAutoTraps(s).forEach((r) => spToggleTrap(s, r.ar.k)); } }
        else if (act === 'sp-trapclear') { const s = spSpecies(); if (s) { prefs.spawnTraps = Object.assign({}, prefs.spawnTraps || {}); delete prefs.spawnTraps[spTrapKey(s)]; } }
        else if (act === 'sp-ring') prefs.spawnRing = prefs.spawnRing === false;
        else if (act === 'sp-cmp') { const s = spSpecies(); if (s) spCmpLoad(s); return; }
        else if (act.startsWith('gd-')) { diaryAct(act); return; }
        else if (act === 'sp-logopen') { if (spDesk() && spDesk().spawnLogOpen) spDesk().spawnLogOpen(); return; }
        else if (act === 'sp-logmark') { (async () => { if (!(await ctx.confirm('Começar um teste novo? A contagem do registro volta a zero (o histórico antigo continua salvo na pasta).', 'Iniciar teste'))) return; await spLogLoad('mark'); renderSpawn(); renderPanel(); ctx.toast('Teste iniciado. Faça os abates e volte ao menu do jogo para gravar.'); })(); return; }
        scheduleSave(); renderSpawn(); renderPanel();
    };
    body.addEventListener('change', (e) => {
        if (e.target.dataset && e.target.dataset.spsel) { prefs.spawnSp = e.target.value || ''; closeSCard(); scheduleSave(); renderSpawn(); renderPanel(); }
    }, { signal });
    body.addEventListener('input', (e) => {
        if (e.target.dataset && e.target.dataset.spalpha) { prefs.spawnAlpha = parseFloat(e.target.value); renderSpawn(); scheduleSave(); }
    }, { signal });
    body.addEventListener('click', (e) => {
        if (e.target.closest('[data-act]')) return;
        const r = e.target.closest('[data-sparea]'); if (!r || !SPW.st) return;
        const s = spSpecies(); if (!s) return; const ar = s.areas.find((a) => String(a.k) === r.dataset.sparea); if (!ar) return;
        spFocus(s, ar); requestAnimationFrame(() => { const el = [...spawnLb.children].find((x) => x.classList.contains('on')) || null; openSCard(s, ar, el); });
    }, { signal });

    // ---- cards que abrem/fecham (clique no título): abas Spawn, Manejo e Editar. Fica salvo por card.
    const FOLD_TABS = ['spawn', 'manage', 'edit'];
    const spFoldKey = (card) => {
        if (card.dataset.fk) return card.dataset.fk;
        if (card.classList.contains('tm-spsp')) return 'especie';
        const h = card.querySelector(':scope > h4'); if (!h) return null;
        const t = (h.textContent || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, ' ').trim().split(/\s+/).slice(0, 2).join('-');
        return t || null;
    };
    const foldGet = (k, def) => { const F = prefs.foldState || {}; return F[k] != null ? F[k] === 1 : def; };
    const spFoldApply = () => {
        if (!FOLD_TABS.includes(tab)) return;
        body.querySelectorAll('.tm-card').forEach((card) => {
            if (card.classList.contains('tm-nofold') || card.classList.contains('tm-fold')) return;
            const h = card.querySelector(':scope > h4'), k = spFoldKey(card); if (!h || !k) return;
            card.dataset.fk = k; card.dataset.fkey = tab + ':' + k; card.classList.add('tm-fold');
            if (foldGet(card.dataset.fkey, card.dataset.fdef === 'shut')) card.classList.add('shut');
            const c = document.createElement('i'); c.className = 'fas fa-chevron-down tm-chev'; h.appendChild(c);
        });
        if ((tab === 'spawn' || tab === 'manage') && !body.querySelector('.tm-foldbar')) {
            const bar = document.createElement('div'); bar.className = 'tm-foldbar';
            bar.innerHTML = '<button data-fold="shut"><i class="fas fa-compress"></i> Recolher todos</button><button data-fold="open"><i class="fas fa-expand"></i> Abrir todos</button>';
            body.insertBefore(bar, body.firstChild);
        }
    };
    const foldSet = (card, shut) => { card.classList.toggle('shut', shut); prefs.foldState = Object.assign({}, prefs.foldState || {}); prefs.foldState[card.dataset.fkey] = shut ? 1 : 0; };
    body.addEventListener('click', (e) => {
        if (!FOLD_TABS.includes(tab)) return;
        const fb = e.target.closest('[data-fold]');
        if (fb) {
            const shut = fb.dataset.fold === 'shut';
            body.querySelectorAll('.tm-card.tm-fold').forEach((c) => { if (c.classList.contains('tm-spctl') || c.classList.contains('tm-keep')) return; foldSet(c, shut); });
            scheduleSave(); return;
        }
        const h = e.target.closest('.tm-card.tm-fold > h4'); if (!h || e.target.closest('button, select, input')) return;
        foldSet(h.parentElement, !h.parentElement.classList.contains('shut'));
        scheduleSave();
    }, { signal });

    const spawnInit = () => {
        const tb = $('tm-tab-spawn'); if (tb) tb.style.display = '';
        if (ctx.reserveIndex == null) return;
        spLoad(true);
        if (!spDesk()) return;               // site: sem save para vigiar
        // atualiza sozinho quando o jogo regrava o save (mesmo aviso das zonas)
        let t = null;
        const on = () => { clearTimeout(t); t = setTimeout(() => spLoad(false), 1800); };
        let un = null;
        if (ctx.onGameZonesChanged) un = ctx.onGameZonesChanged(on);
        else if (window.hunterDesktop.onNeedZonesChanged) un = window.hunterDesktop.onNeedZonesChanged(on);
        signal.addEventListener('abort', () => { clearTimeout(t); closeSCard(); if (typeof un === 'function') un(); });
    };

    /* ---------- grind compartilhado (multi-grind): pontos de bebida usados por 2+ espécies (módulo sharedGrind.js) ---------- */
    // Usa a última leitura do save que o mapa já fez (sincronização/importação); só lê de novo se ainda não houver nenhuma.
    // Funções declaradas (sobem para o topo): o desenho dos pinos chama renderMG() desde o início.
    var MGS;
    function mgPrefs() {
        const d = { on: true, extras: [], f: { d2: true, d3: true, d4: true, must: '', males: false, lv: 0, hideBad: false, sort: 'score' } };
        prefs.mg = Object.assign(d, prefs.mg || {});
        prefs.mg.f = Object.assign(d.f, prefs.mg.f || {});
        return prefs.mg;
    }
    function mgSetData(d) {
        if (!d || !Array.isArray(d.zones)) return;
        if (!MGS) MGS = { data: null, index: null, sel: null, loading: false };
        MGS.data = d; MGS.index = MG.buildIndex(d.zones, canon);
        if (typeof renderMG === 'function') renderMG();
        if (tab === 'multi') renderPanel();
    }
    function mgPoints() {
        if (!MGS || !MGS.index) return [];
        const P = mgPrefs(), main = canon(prefs.active);
        const extras = P.extras.map(canon).filter((s) => cl(s) !== cl(main));
        return MG.sharedPoints(MGS.index, main, extras, 'drink');
    }
    function MG_N_COL(n) { return n >= 4 ? '#ffb020' : n === 3 ? '#b07cff' : '#2fd3c0'; }
    function MG_N_LAB(n) { return n >= 4 ? 'Multi-Grind' : n === 3 ? 'Grind Triplo' : 'Grind Duplo'; }
    function mgPos(p) {
        const al = Object.assign({ dx: 0, dy: 0, sc: 1 }, session.mapPrefs[alKey()]);
        const { bx, by } = gameBase(p.ref);
        if (bx == null || by == null || Number.isNaN(bx) || Number.isNaN(by)) return null;
        return alignPos(bx, by, al);
    }
    function renderMG() {
        const layer = host.querySelector('#tm-mg'); if (!layer) return;
        layer.innerHTML = '';
        if (!MGS || !MGS.index || !ADV_ON) return;
        const P = mgPrefs(); if (!P.on || !P.extras.length) return;
        const pts = MG.filterPoints(mgPoints(), P.f);
        const seen = new Set();
        for (const p of pts) {
            if (seen.has(p.key)) continue; seen.add(p.key);          // um marcador por ponto
            const pos = mgPos(p); if (!pos) continue;
            const m = document.createElement('div');
            m.className = 'tm-mgm' + (MGS.sel === p.key ? ' sel' : '');
            m.style.left = pos.x + '%'; m.style.top = pos.y + '%';
            m.style.setProperty('--c', MG_N_COL(p.n)); m.style.setProperty('--r', MG.RATING[p.rating.level].color);
            m.textContent = p.n >= 4 ? '4+' : String(p.n);
            m.title = `${MG_N_LAB(p.n)} · ${MG.RATING[p.rating.level].short} · ${p.species.map(nameOf).join(' + ')}`;
            m.addEventListener('pointerdown', (e) => e.stopPropagation());
            m.addEventListener('click', (e) => { e.stopPropagation(); MGS.sel = p.key; tab = 'multi'; openPanel(); renderPanel(); renderMG(); });
            layer.appendChild(m);
        }
    }
    function mgLv(t) {
        const ks = Object.keys(t).map(Number).sort((a, b) => b - a);
        return ks.length ? ks.map((l) => `<span class="tm-lv${l === 10 ? ' g' : ''}" style="--c:${LV_COL[l] || '#6b7480'}"><b>${l === 10 ? '★GO' : l ? 'Nv ' + l : 'Nv ?'}</b>×${t[l]}</span>`).join('') : '<span style="color:#6b7480">nenhum</span>';
    }
    function mgSpeciesCard(sp, s) {
        const herds = s.herds.length ? s.herds.map((h) => `${h.n} (♂${h.m} ♀${h.f})`).join(' · ') : 'nenhum';
        const warn = s.onlyFemales ? 'Só fêmeas nesta zona: nada para abater desta espécie.' : s.oneSoloMale ? 'Só 1 macho solo: poucas oportunidades desta espécie aqui.'
            : s.malesHuntable === 1 ? 'Só 1 macho: poucas oportunidades desta espécie aqui.' : (s.malesHuntable === 0 && s.greatM) ? 'O único macho é Great One.' : '';
        return `<div class="tm-mg-spc">
          <h5><i class="fas fa-paw"></i> ${esc(nameOf(sp))}<span style="margin-left:auto;font-weight:600;color:#8b94a0;font-size:.72rem">bebe ${esc(MG.hoursText(s.hours))}</span></h5>
          <div class="tm-mg-g"><div><b>${s.total}</b>animais</div><div><b style="color:#64b5f6">${s.m}</b>♂ machos</div><div><b style="color:#f48fb1">${s.f}</b>♀ fêmeas</div><div><b>${s.groups.length}</b>grupos</div></div>
          <div class="tm-mg-l">Níveis ♂: <span class="tm-chips" style="display:inline-flex;flex-wrap:wrap;gap:3px">${mgLv(s.lvM)}</span></div>
          <div class="tm-mg-l">Níveis ♀: <span class="tm-chips" style="display:inline-flex;flex-wrap:wrap;gap:3px">${mgLv(s.lvF)}</span></div>
          <div class="tm-mg-l">Solos: ♂ ${s.solosM} · ♀ ${s.solosF}</div>
          <div class="tm-mg-l">Bandos: ${herds}</div>
          ${!s.hasLevels ? '<div class="tm-mg-l" style="font-style:italic;color:#8b94a0">Níveis indisponíveis nesta leitura (sincronize de novo).</div>' : ''}
          ${warn ? `<div class="tm-mg-warn"><i class="fas fa-triangle-exclamation"></i> ${warn}</div>` : ''}
        </div>`;
    }
    function mgDetailHTML(p, extras) {
        const r = p.rating, R = MG.RATING[r.level];
        const hrs = p.species.map((sp) => `${esc(nameOf(sp))} ${esc(MG.hoursText(p.info.get(sp).hours))}`).join(' · ');
        const common = r.common.size ? `se cruzam: ${esc(MG.hoursText(r.common))}` : 'não se cruzam (cada espécie bebe em outra hora)';
        const near = MG.nearOthers(MGS.index, p, [canon(prefs.active), ...extras], 'drink');
        return `<div class="tm-card">
          <h4><span class="tm-mg-n" style="--c:${MG_N_COL(p.n)}">${p.n >= 4 ? '4+' : p.n}</span> ${MG_N_LAB(p.n)} <span class="tm-mg-tag" style="--r:${R.color};margin-left:auto">${R.short}</span></h4>
          <div class="tm-mg-l"><b>${esc(R.label)}</b> · ${r.strong} espécie(s) com 2+ machos, ${r.weak} com 1 macho.</div>
          <div class="tm-mg-l"><i class="far fa-clock"></i> Horários de bebida: ${hrs}<br>Horários ${common}.</div>
          ${p.species.map((sp) => mgSpeciesCard(sp, p.info.get(sp))).join('')}
          ${near.length ? `<div class="tm-mg-l" style="color:#8b94a0">Perto, mas em outro ponto de bebida (não conta como compartilhado): ${near.map((o) => `${esc(nameOf(o.sp))} a ${o.d} m`).join(' · ')}</div>` : ''}
          <div class="tm-actions" style="margin-top:6px"><button class="tm-b" data-mg="center"><i class="fas fa-crosshairs"></i> Centralizar no mapa</button></div>
        </div>`;
    }
    function mgPanelHTML() {
        const P = mgPrefs(), main = canon(prefs.active);
        if (!ADV_ON || !ctx.gameZones) return `<div class="tm-card"><div class="tm-sp-note">Grinds compartilhados usam as zonas lidas do save: funciona na versão avançada do app Hunter Companion.</div></div>`;
        if (!MGS || !MGS.index) return `<div class="tm-card"><h4><i class="fas fa-layer-group"></i> Grinds compartilhados</h4>
            <div class="tm-sp-note" style="margin-bottom:8px">${MGS && MGS.loading ? 'Lendo as zonas do save…' : 'Ainda não há zonas lidas do save neste mapa.'}</div>
            <div class="tm-actions"><button class="tm-b on" data-mg="load"><i class="fas fa-gamepad"></i> Ler zonas do save</button></div></div>`;
        const ov = MG.speciesOverview(MGS.index, main, 'drink').filter((o) => cl(o.slug) !== cl(main)).sort((a, b) => b.withMain - a.withMain || nameOf(a.slug).localeCompare(nameOf(b.slug)));
        const hasMain = MG.speciesOverview(MGS.index, main, 'drink').some((o) => cl(o.slug) === cl(main));
        const isOn = (sp) => P.extras.some((x) => cl(x) === cl(sp));
        const all = mgPoints(), pts = MG.filterPoints(all, P.f);
        const cnt = (n) => all.filter((p) => (n >= 4 ? p.n >= 4 : p.n === n)).length;
        const sel = MGS.sel ? all.find((p) => p.key === MGS.sel) : null;
        const extras = P.extras.map(canon);
        const opt = (v, lab, cur) => `<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${lab}</option>`;
        return `
        <div class="tm-card">
          <h4><i class="fas fa-layer-group"></i> Grinds compartilhados</h4>
          <div class="tm-mg-l">Pontos de <b>bebida</b> em que a espécie principal e outras espécies bebem <b>no mesmo ponto do jogo</b> (mesma posição no save, não só perto). Só entram zonas que você já descobriu no jogo.</div>
          <label class="tm-mg-sp main"><i class="fas fa-star"></i> ${esc(nameOf(main))} <em>principal (troque no topo do mapa)</em></label>
          ${!hasMain ? `<div class="tm-mg-warn">${esc(nameOf(main))} não tem zonas de bebida descobertas nesta reserva.</div>` : ''}
          ${ov.map((o) => `<label class="tm-mg-sp"><input type="checkbox" data-mgsp="${esc(o.slug)}"${isOn(o.slug) ? ' checked' : ''}> ${esc(nameOf(o.slug))}<em>${o.withMain ? `divide ${o.withMain} ponto${o.withMain > 1 ? 's' : ''}` : 'nenhum ponto em comum'}</em></label>`).join('') || '<div class="tm-sp-note">Nenhuma outra espécie com zonas de bebida descobertas.</div>'}
          <div class="tm-actions" style="margin-top:6px"><button class="tm-b" data-mg="allon">Ligar todas</button><button class="tm-b" data-mg="alloff">Desligar todas</button>
            <button class="tm-b${P.on ? ' on' : ''}" data-mg="toggle"><i class="fas ${P.on ? 'fa-eye' : 'fa-eye-slash'}"></i> ${P.on ? 'No mapa' : 'Oculto'}</button></div>
          <div class="tm-mg-leg"><span><i style="--c:#2fd3c0"></i>2 Duplo (${cnt(2)})</span><span><i style="--c:#b07cff"></i>3 Triplo (${cnt(3)})</span><span><i style="--c:#ffb020"></i>4+ Multi (${cnt(4)})</span></div>
        </div>
        <div class="tm-card">
          <h4><i class="fas fa-filter"></i> Filtros</h4>
          <div class="tm-mg-f"><label><input type="checkbox" data-mgf="d2"${P.f.d2 ? ' checked' : ''}> Duplos</label><label><input type="checkbox" data-mgf="d3"${P.f.d3 ? ' checked' : ''}> Triplos</label><label><input type="checkbox" data-mgf="d4"${P.f.d4 ? ' checked' : ''}> Multi (4+)</label></div>
          <div class="tm-mg-f"><label><input type="checkbox" data-mgf="males"${P.f.males ? ' checked' : ''}> Todas as espécies com macho</label><label><input type="checkbox" data-mgf="hideBad"${P.f.hideBad ? ' checked' : ''}> Ocultar não recomendadas</label></div>
          <div class="tm-mg-f"><label>Precisa ter <select data-mgs="must">${opt('', 'qualquer espécie', P.f.must)}${extras.map((sp) => opt(sp, esc(nameOf(sp)), P.f.must)).join('')}</select></label>
            <label>Macho nível ≥ <select data-mgs="lv">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => opt(v, v ? String(v) : 'qualquer', P.f.lv)).join('')}</select></label></div>
          <div class="tm-mg-f"><label>Ordenar <select data-mgs="sort">${opt('score', 'melhor oportunidade', P.f.sort)}${opt('animals', 'mais animais', P.f.sort)}</select></label></div>
          <div class="tm-mg-l" style="color:#8b94a0">"Macho nível ≥" mostra o ponto se pelo menos 2 espécies tiverem um macho desse nível ou maior.</div>
        </div>
        ${sel ? mgDetailHTML(sel, extras) : ''}
        <div class="tm-card">
          <h4><i class="fas fa-list"></i> Pontos (${pts.length}${pts.length !== all.length ? ` de ${all.length}` : ''})</h4>
          ${!P.extras.length ? '<div class="tm-sp-note">Ligue uma ou mais espécies acima.</div>' : !pts.length ? '<div class="tm-sp-note">Nenhum ponto compartilhado com esses filtros.</div>' : ''}
          ${pts.slice(0, 200).map((p) => `<div class="tm-mg-row${MGS.sel === p.key ? ' on' : ''}" data-mgpt="${esc(p.key)}"><span class="tm-mg-n" style="--c:${MG_N_COL(p.n)}">${p.n >= 4 ? '4+' : p.n}</span>
              <div style="flex:1;min-width:0"><div>${p.species.map((sp) => esc(nameOf(sp))).join(' + ')}</div><div style="color:#8b94a0;font-size:.7rem">${p.total} animais · ${[...p.info.values()].reduce((a, s) => a + s.m, 0)} ♂ · ${p.rating.common.size ? 'horários se cruzam' : 'horários diferentes'}</div></div>
              <span class="tm-mg-tag" style="--r:${MG.RATING[p.rating.level].color}">${MG.RATING[p.rating.level].short}</span></div>`).join('')}
        </div>
        <div class="tm-card"><h4><i class="fas fa-circle-info"></i> Como a classificação é feita</h4>${MG.RATING_RULES.map((t) => `<div class="tm-mg-l">• ${esc(t)}</div>`).join('')}
          <div class="tm-mg-l" style="color:#8b94a0">Machos e níveis vêm dos grupos do save que usam aquele ponto. Great One não conta como macho para abater.</div></div>`;
    }
    async function mgLoad() {
        if (!ctx.gameZones || ctx.reserveIndex == null) { ctx.toast('Isso funciona no app Hunter Companion (Windows).'); return; }
        if (!MGS) MGS = { data: null, index: null, sel: null, loading: false };
        MGS.loading = true; if (tab === 'multi') renderPanel();
        let r; try { r = await ctx.gameZones(ctx.reserveIndex); } catch (e) { r = { ok: false, error: String(e) }; }
        MGS.loading = false;
        if (!r || !r.ok || !r.data) { ctx.toast(r && r.error === 'no-folder' ? 'Vincule a pasta do save no app primeiro.' : 'Não consegui ler o save: ' + ((r && r.error) || 'erro')); if (tab === 'multi') renderPanel(); return; }
        mgSetData(r.data);
    }
    function mgCenter(key) {
        const p = mgPoints().find((x) => x.key === key); if (!p) return;
        const pos = mgPos(p); if (!pos) return;
        const w = img.naturalWidth, h = img.naturalHeight; view.s = Math.min(maxS(), Math.max(view.s, view.fit * 2.2));
        view.x = vp.clientWidth / 2 - (pos.x / 100) * w * view.s; view.y = vp.clientHeight / 2 - (pos.y / 100) * h * view.s; view.moved = true; apply();
    }
    function mgInit() {
        if (!MGS) MGS = { data: null, index: null, sel: null, loading: false };
        mgPrefs();
        const tb = $('tm-tab-multi');
        if (tb && ADV_ON && GAME_IMPORT && ctx.gameZones && ctx.reserveIndex != null) tb.style.display = '';
        // o mapa reage a mudanças no save: a sincronização automática já relê e chama mgSetData; se ela estiver desligada, relê aqui
        if (ctx.onGameZonesChanged && ADV_ON) {
            let t = null;
            const un = ctx.onGameZonesChanged(() => { if (syncOn() && (prefs.gameSpecies || []).length) return; if (!MGS.data) return; clearTimeout(t); t = setTimeout(mgLoad, 2000); });
            signal.addEventListener('abort', () => { clearTimeout(t); if (typeof un === 'function') un(); });
        }
    }
    body.addEventListener('click', (e) => {
        if (tab !== 'multi') return;
        const b = e.target.closest('[data-mg]'), row = e.target.closest('[data-mgpt]');
        const P = mgPrefs();
        if (row) { MGS.sel = row.dataset.mgpt; renderPanel(); renderMG(); mgCenter(MGS.sel); return; }
        if (!b) return;
        const a = b.dataset.mg;
        if (a === 'load') { mgLoad(); return; }
        if (a === 'center') { if (MGS.sel) mgCenter(MGS.sel); return; }
        if (a === 'toggle') P.on = !P.on;
        if (a === 'allon') { P.extras = MG.speciesOverview(MGS.index, canon(prefs.active), 'drink').map((o) => o.slug).filter((s) => cl(s) !== cl(canon(prefs.active))); P.on = true; }
        if (a === 'alloff') { P.extras = []; MGS.sel = null; }
        scheduleSave(); renderPanel(); renderMG();
    }, { signal });
    body.addEventListener('change', (e) => {
        if (tab !== 'multi') return;
        const t = e.target, P = mgPrefs();
        if (t.dataset.mgsp) {
            const sp = t.dataset.mgsp;
            P.extras = P.extras.filter((x) => cl(x) !== cl(sp));
            if (t.checked) { P.extras.push(sp); P.on = true; }
            if (P.f.must && !P.extras.some((x) => cl(x) === cl(P.f.must))) P.f.must = '';
        } else if (t.dataset.mgf) P.f[t.dataset.mgf] = t.checked;
        else if (t.dataset.mgs) P.f[t.dataset.mgs] = t.dataset.mgs === 'lv' ? +t.value : t.value;
        else return;
        if (MGS.sel && !MG.filterPoints(mgPoints(), P.f).some((p) => p.key === MGS.sel)) MGS.sel = null;
        scheduleSave(); renderPanel(); renderMG();
    }, { signal });

    /* ---------- status ---------- */

    /* ---------- camadas fixas e equipamentos: postos avançados (dados do jogo) + barracas/tripés/etc. (save) ---------- */
    // Postos: data/outposts.json (extraído de worlds/.../spawn_points_<reserva>.blo). Fixos, não dependem de perfil.
    // Estruturas: worlditemsdata_adf via app (window.hunterDesktop.worldItems). Perfis: Gerenciador de Barracas (aba Barracas).
    var POI = { out: null, outErr: null, items: null, mtime: null, err: null, loading: false, at: null, profs: null, last: null, ghost: null, plan: null, planFor: null, busy: false, game: null };
    var POI_T = {
        outpost: { l: 'Postos avançados', i: 'fa-house-flag', c: '#f4b740', g: 'fixo' },
        start: { l: 'Ponto inicial', i: 'fa-flag', c: '#9be15d', g: 'fixo' },
        trail: { l: 'Trilhas', i: 'fa-signs-post', c: '#f4b740', g: 'fixo' },
        range: { l: 'Estande de tiro', i: 'fa-bullseye', c: '#f4b740', g: 'fixo' },
        tent: { l: 'Barracas', i: 'fa-campground', c: '#3fd17a', g: 'eq' },
        tripod: { l: 'Tripés', i: 'fa-tower-observation', c: '#ff8a3d', g: 'eq' },
        treestand: { l: 'Torres de árvore', i: 'fa-tree', c: '#2ec4b6', g: 'eq' },
        blind: { l: 'Abrigos', i: 'fa-person-shelter', c: '#b18cff', g: 'eq' },
        waterblind: { l: 'Abrigos de aves aquáticas', i: 'fa-water', c: '#4aa8ff', g: 'eq' },
        feeder: { l: 'Comedouros', i: 'fa-wheat-awn', c: '#d6a35c', g: 'eq' },
        decoy: { l: 'Chamarizes', i: 'fa-feather', c: '#7fe3ff', g: 'eq' },
        other: { l: 'Outros', i: 'fa-cube', c: '#c9ced6', g: 'eq' },
    };
    var POI_ONE = { tent: 'Barraca', tripod: 'Tripé', treestand: 'Torre de árvore', blind: 'Abrigo', waterblind: 'Abrigo de aves aquáticas', feeder: 'Comedouro', decoy: 'Chamariz', other: 'Estrutura' };
    function poiLy() { return lsGet('tmLayers', { outpost: true, start: true, trail: true, range: true, tent: true, tripod: true, treestand: true, blind: true, waterblind: true, feeder: true, decoy: true, other: true, labels: true, eqLabels: false }); }
    function poiDesk() { return (typeof window !== 'undefined' && window.hunterDesktop && typeof window.hunterDesktop.worldItems === 'function') ? window.hunterDesktop : null; }
    function poiEqOk() { return ADV_ON && !!poiDesk(); }
    async function poiLoadOut() {
        if (POI.out || POI.outErr) return;
        try { const r = await fetch('data/outposts.json', { cache: 'force-cache' }); POI.out = r.ok ? await r.json() : null; if (!POI.out) POI.outErr = 'sem dados'; } catch (e) { POI.outErr = String(e); }
        renderPOI(); if (popKind === 'ly') renderLyPop();
    }
    async function poiLoadItems(force) {
        if (!poiEqOk() || ctx.reserveIndex == null || POI.loading) return;
        if (POI.items && !force) return;
        POI.loading = true;
        try {
            const r = await poiDesk().worldItems('read', ctx.reserveIndex);
            if (r && r.ok) { POI.items = r.items; POI.mtime = r.mtime; POI.err = null; POI.at = new Date().toLocaleTimeString('pt-BR'); }
            else POI.err = (r && r.error) === 'no-folder' ? 'Pasta do save não configurada no app.' : ((r && (r.message || r.error)) || 'erro');
            const p = await poiDesk().worldItems('profiles', ctx.reserveIndex);
            if (p && p.ok) { POI.profs = p.profiles; POI.last = p.last; }
        } catch (e) { POI.err = String(e); }
        POI.loading = false;
        renderPOI(); if (popKind === 'ly') renderLyPop(); if (tab === 'camp') renderPanel();
    }
    function poiOutposts() { const R = POI.out && POI.out.reservas; return (R && ctx.reserveIndex != null && R[String(ctx.reserveIndex)]) || []; }
    function poiCounts() {
        const c = {}; poiOutposts().forEach((o) => { c[o.t] = (c[o.t] || 0) + 1; });
        (POI.items || []).forEach((it) => { c[it.cat] = (c[it.cat] || 0) + 1; });
        return c;
    }
    function renderPOI() {
        const lay = host.querySelector('#tm-poi'); if (!lay || !POI) return;
        lay.innerHTML = '';
        const xf = (typeof spXform === 'function') ? spXform() : null; if (!xf) return;
        const L = poiLy(), out = [];
        poiOutposts().forEach((o) => {
            if (L[o.t] === false) return;
            const T = POI_T[o.t] || POI_T.outpost, p = xf(o.x, o.z);
            const lab = o.t === 'outpost' ? `Posto ${o.n}` : o.t === 'trail' ? `Trilha ${o.n}` : T.l.replace(/s$/, '');
            out.push(`<div class="tm-po fx${o.t === 'start' ? ' st' : ''}" style="left:${p.x}%;top:${p.y}%;--c:${T.c}" title="${esc(lab)} · X ${Math.round(o.x)} · Z ${Math.round(o.z)} · altitude ${Math.round(o.y)} m"><i class="fas ${T.i}"></i>${L.labels !== false ? `<span>${esc(o.t === 'outpost' || o.t === 'trail' ? o.n : (o.t === 'start' ? 'Início' : 'Estande'))}</span>` : ''}</div>`);
        });
        (POI.items || []).forEach((it) => {
            if (L[it.cat] === false) return;
            const T = POI_T[it.cat] || POI_T.other, p = xf(it.x, it.z);
            out.push(`<div class="tm-po eq" style="left:${p.x}%;top:${p.y}%;--c:${T.c}" title="${esc(POI_ONE[it.cat] || 'Estrutura')} (no save agora) · X ${Math.round(it.x)} · Z ${Math.round(it.z)}"><i class="fas ${T.i}"></i>${L.eqLabels ? `<span>${esc((POI_ONE[it.cat] || '').slice(0, 7))}</span>` : ''}</div>`);
        });
        // pré-visualização de um perfil: onde cada equipamento vai ficar (fantasma tracejado) + seta de quem muda
        if (POI.ghost) {
            POI.ghost.items.forEach((g) => {
                if (L[g.cat] === false) return;
                const T = POI_T[g.cat] || POI_T.other, p = xf(g.p[0], g.p[2]);
                out.push(`<div class="tm-po gh" style="left:${p.x}%;top:${p.y}%;--c:${T.c}" title="${esc(POI_ONE[g.cat] || 'Estrutura')} no perfil “${esc(POI.ghost.name)}”"><i class="fas ${T.i}"></i></div>`);
            });
        }
        lay.innerHTML = out.join('');
        if (POI.ghost && POI.plan && POI.planFor === POI.ghost.id) {
            const ns = 'http://www.w3.org/2000/svg';
            const s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('class', 'tm-po-arrows');
            POI.plan.moves.forEach((m) => {
                const a = xf(m.from[0], m.from[2]), b = xf(m.to[0], m.to[2]);
                const l = document.createElementNS(ns, 'line');
                l.setAttribute('x1', a.x); l.setAttribute('y1', a.y); l.setAttribute('x2', b.x); l.setAttribute('y2', b.y);
                l.setAttribute('stroke', (POI_T[(m.cat || (POI_CAT_OF(m.h)))] || POI_T.other).c);
                s.appendChild(l);
            });
            lay.prepend(s);
        }
    }
    function POI_CAT_OF(h) { const it = (POI.items || []).find((x) => x.h === h); return it ? it.cat : 'other'; }

    /* popover "Camadas": mostrar/ocultar cada tipo */
    function renderLyPop() {
        const L = poiLy(), C = poiCounts(), xfOk = !!((typeof spXform === 'function') && spXform());
        const chip = (k) => { const T = POI_T[k]; const n = C[k] || 0; return `<button class="tm-b${L[k] !== false ? ' on' : ''}" data-ly="${k}" style="--fc:${T.c}"><i class="fas ${T.i}" style="color:${T.c}"></i> ${T.l} <b>${n}</b></button>`; };
        const fixos = ['outpost', 'start', 'trail', 'range'].filter((k) => C[k] || k === 'outpost');
        const eqs = ['tent', 'tripod', 'treestand', 'blind', 'waterblind', 'feeder', 'decoy', 'other'].filter((k) => C[k] || k === 'tent' || k === 'tripod');
        pop.innerHTML = `<h5>Locais fixos do jogo</h5><div class="tm-fchips">${fixos.map(chip).join('')}</div>
        <div class="tm-fchips"><button class="tm-b${L.labels !== false ? ' on' : ''}" data-ly="labels"><i class="fas fa-hashtag"></i> Números dos postos</button></div>
        <h5>Equipamentos posicionados ${POI.at ? `<small style="opacity:.7;font-weight:600">· save lido às ${POI.at}</small>` : ''}</h5>
        ${poiEqOk() ? `<div class="tm-fchips">${eqs.map(chip).join('')}</div>
        <div class="tm-fchips"><button class="tm-b${L.eqLabels ? ' on' : ''}" data-ly="eqLabels"><i class="fas fa-tag"></i> Nomes dos equipamentos</button><button class="tm-b" data-ly="reload"><i class="fas fa-rotate"></i> Ler o save de novo</button></div>
        ${POI.err ? `<div class="tm-po-note warn">${esc(POI.err)}</div>` : ''}`
            : `<div class="tm-po-note">As barracas e estruturas vêm do seu save: disponível no app Hunter Companion (versão avançada).</div>`}
        <div class="tm-actions" style="padding:8px 4px 2px"><button class="tm-b" data-ly="all">Mostrar tudo</button><button class="tm-b" data-ly="none">Ocultar tudo</button></div>
        ${xfOk ? '' : `<div class="tm-po-note warn">Os ícones usam a posição real do jogo: escolha <b>Mapa do jogo</b> em Dados → Fundo do mapa.</div>`}`;
    }
    function lyClick(e) {
        const b = e.target.closest('[data-ly]'); if (!b) return;
        const k = b.dataset.ly, L = poiLy();
        if (k === 'reload') { poiLoadItems(true); return; }
        if (k === 'all' || k === 'none') { Object.keys(L).forEach((x) => { if (x !== 'eqLabels') L[x] = k === 'all'; }); }
        else L[k] = k === 'eqLabels' ? !L[k] : L[k] === false;
        lsSet('tmLayers', L); renderLyPop(); renderPOI();
    }

    /* aba "Barracas": Gerenciador de perfis de posicionamento por reserva */
    function campCnt(items, key) { const c = {}; (items || []).forEach((x) => { const k = x[key]; c[k] = (c[k] || 0) + 1; }); return c; }
    function campCntTxt(c) { return Object.entries(c).map(([k, n]) => `<span class="tm-po-cn" style="--c:${(POI_T[k] || POI_T.other).c}"><i class="fas ${(POI_T[k] || POI_T.other).i}"></i> ${n}</span>`).join(' ') || '<small>nenhum</small>'; }
    function campPanelHTML() {
        const rn = ctx.reserveName || '';
        if (!poiEqOk()) return `<div class="tm-card"><h4><i class="fas fa-campground"></i> Gerenciador de Barracas</h4><p class="tm-muted">Salve o posicionamento das suas barracas e tripés em perfis (ex.: “Ursos”, “Veado-mula”) e troque entre eles com um clique.</p><p class="tm-muted">Precisa do app Hunter Companion no PC (versão avançada), porque lê e grava o arquivo de barracas do seu save.</p></div>`;
        if (POI.loading && !POI.items) return `<div class="tm-card"><h4><i class="fas fa-campground"></i> Gerenciador de Barracas</h4><p class="tm-muted">Lendo o save…</p></div>`;
        const now = POI.items || [];
        const fmt = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
        const profs = (POI.profs || []).slice().sort((a, b) => b.created - a.created);
        const pl = POI.plan && POI.planFor, gid = POI.ghost && POI.ghost.id;
        const planTxt = (p) => {
            if (!p) return '';
            const miss = Object.entries(p.missing || {}), ext = Object.entries(p.extra || {});
            const nm = (h) => { const it = (POI.items || []).find((x) => x.h === +h); const pi = (POI.ghost && POI.ghost.items.find((x) => x.h === +h)); return POI_ONE[(it && it.cat) || (pi && pi.cat) || 'other'] || 'Estrutura'; };
            return `<div class="tm-po-plan">
              <div><b>${p.moves.length}</b> vão mudar de lugar · <b>${p.keep}</b> já estão no lugar</div>
              ${miss.length ? `<div class="warn">Faltam no jogo: ${miss.map(([h, n]) => `${n} ${nm(h)}${n > 1 ? 's' : ''}`).join(', ')}. Coloque ${miss.reduce((t, [, n]) => t + n, 0) > 1 ? 'esses equipamentos' : 'esse equipamento'} em qualquer lugar da reserva, feche o jogo e aplique de novo.</div>` : ''}
              ${ext.length ? `<div class="muted">Sobram no jogo (ficam onde estão): ${ext.map(([h, n]) => `${n} ${nm(h)}${n > 1 ? 's' : ''}`).join(', ')}.</div>` : ''}
              ${p.fixed ? `<div class="muted">${p.fixed} torre(s)/comedouro(s) não são movidos pelo app.</div>` : ''}
            </div>`;
        };
        return `<div class="tm-card"><h4><i class="fas fa-campground"></i> No save agora${rn ? ` · ${esc(rn)}` : ''}</h4>
            <div class="tm-po-row">${campCntTxt(campCnt(now, 'cat'))}</div>
            ${POI.err ? `<div class="tm-po-note warn">${esc(POI.err)}</div>` : ''}
            <div class="tm-actions"><button class="tm-b" data-act="bx-read"><i class="fas fa-rotate"></i> Ler o save de novo</button>${POI.at ? `<small class="tm-muted">lido às ${POI.at}</small>` : ''}</div></div>
          <div class="tm-card"><h4><i class="fas fa-floppy-disk"></i> Salvar o posicionamento atual</h4>
            <p class="tm-muted">Monte as barracas e tripés no jogo, deixe o jogo gravar (saia para o menu) e salve aqui com um nome.</p>
            <div class="tm-po-save"><input id="bx-name" maxlength="60" placeholder="Nome do perfil (ex.: Ursos)"><button class="tm-b on" data-act="bx-save"${POI.busy ? ' disabled' : ''}><i class="fas fa-plus"></i> Salvar perfil</button></div></div>
          <div class="tm-card"><h4><i class="fas fa-layer-group"></i> Perfis desta reserva <small>(${profs.length})</small></h4>
            ${profs.length ? profs.map((p) => `<div class="tm-po-prof${gid === p.id ? ' on' : ''}">
                <div class="hd"><b>${esc(p.name)}</b><small>${fmt(p.created)}</small></div>
                <div class="tm-po-row">${campCntTxt(campCnt(p.items, 'cat'))}</div>
                ${gid === p.id && pl === p.id ? planTxt(POI.plan) : ''}
                <div class="tm-actions">
                  <button class="tm-b${gid === p.id ? ' on' : ''}" data-act="bx-view" data-id="${p.id}"><i class="fas ${gid === p.id ? 'fa-eye-slash' : 'fa-eye'}"></i> ${gid === p.id ? 'Ocultar' : 'Ver no mapa'}</button>
                  <button class="tm-b on" data-act="bx-apply" data-id="${p.id}"${POI.busy ? ' disabled' : ''}><i class="fas fa-check"></i> Aplicar</button>
                  <button class="tm-ico" data-act="bx-ren" data-id="${p.id}" title="Renomear"><i class="fas fa-pen"></i></button>
                  <button class="tm-ico" data-act="bx-del" data-id="${p.id}" title="Excluir"><i class="fas fa-trash"></i></button>
                </div></div>`).join('') : '<p class="tm-muted">Nenhum perfil salvo nesta reserva ainda.</p>'}
          </div>
          ${POI.last && POI.last.reserve === ctx.reserveIndex ? `<div class="tm-card"><h4><i class="fas fa-rotate-left"></i> Última aplicação</h4><p class="tm-muted">${fmt(POI.last.at)} · ${POI.last.moved} equipamento(s) movido(s). Dá para desfazer enquanto o jogo não gravar de novo.</p><div class="tm-actions"><button class="tm-b" data-act="bx-undo"><i class="fas fa-rotate-left"></i> Desfazer</button></div></div>` : ''}
          <div class="tm-card"><h4><i class="fas fa-circle-info"></i> Como trocar de perfil</h4>
            <ol class="tm-po-ol"><li>No jogo: <b>Sair para a área de trabalho</b> (voltar ao menu não basta: o jogo só lê as barracas ao abrir).</li><li>Aqui: <b>Ver no mapa</b> para conferir e depois <b>Aplicar</b>.</li><li>Abra o jogo e entre na reserva.</li></ol>
            <p class="tm-muted">O app só muda a posição de equipamentos que já existem nesta reserva (do mesmo tipo). Nada é criado nem apagado, as outras reservas não mudam e é feito um backup antes de gravar.</p></div>`;
    }
    async function campAct(act, chip) {
        const D = poiDesk(); if (!D || ctx.reserveIndex == null) return;
        const id = chip.dataset.id, R = ctx.reserveIndex;
        const prof = () => (POI.profs || []).find((p) => p.id === id);
        if (act === 'bx-read') { await poiLoadItems(true); return; }
        if (act === 'bx-save') {
            const inp = body.querySelector('#bx-name'); const nm = (inp && inp.value.trim()) || `Perfil ${((POI.profs || []).length + 1)}`;
            POI.busy = true; renderPanel();
            const r = await D.worldItems('save', R, nm); POI.busy = false;
            if (r && r.ok) ctx.toast(`Perfil “${nm}” salvo (${r.profile.items.length} equipamentos).`); else ctx.toast((r && (r.message || r.error)) || 'Não deu para salvar.');
            await poiLoadItems(true); return;
        }
        if (act === 'bx-view') {
            if (POI.ghost && POI.ghost.id === id) { POI.ghost = null; POI.plan = null; POI.planFor = null; renderPOI(); renderPanel(); return; }
            const p = prof(); if (!p) return;
            POI.ghost = p; POI.plan = null; POI.planFor = null; renderPOI(); renderPanel();
            const r = await D.worldItems('preview', R, id);
            if (r && r.ok) { POI.plan = r.plan; POI.planFor = id; POI.planMtime = r.mtime; } else ctx.toast((r && (r.message || r.error)) || 'Não deu para comparar com o save.');
            renderPOI(); renderPanel(); return;
        }
        if (act === 'bx-apply') {
            const p = prof(); if (!p) return;
            const pv = await D.worldItems('preview', R, id);
            if (!pv || !pv.ok) { ctx.toast((pv && (pv.message || pv.error)) || 'Erro ao comparar.'); return; }
            POI.ghost = p; POI.plan = pv.plan; POI.planFor = id; renderPOI(); renderPanel();
            if (!pv.plan.moves.length) { ctx.toast('Tudo já está nas posições deste perfil.'); return; }
            const miss = Object.values(pv.plan.missing || {}).reduce((t, n) => t + n, 0);
            if (!(await ctx.confirm(`Aplicar “${p.name}”? ${pv.plan.moves.length} equipamento(s) vão mudar de lugar${miss ? ` (faltam ${miss} no jogo; esses ficam de fora)` : ''}. O jogo precisa estar FECHADO. Um backup é feito antes.`, 'Aplicar'))) return;
            POI.busy = true; renderPanel();
            const r = await D.worldItems('apply', R, id, pv.mtime); POI.busy = false;
            if (r && r.ok) ctx.toast(r.nothing ? 'Nada para mudar.' : `Pronto: ${r.moved} equipamento(s) reposicionado(s). Abra o jogo e entre na reserva.`);
            else ctx.toast((r && (r.message || r.error)) || 'Não deu para aplicar. Nada foi alterado.');
            POI.ghost = null; POI.plan = null; POI.planFor = null;
            await poiLoadItems(true); return;
        }
        if (act === 'bx-del') {
            const p = prof(); if (!p) return;
            if (!(await ctx.confirm(`Excluir o perfil “${p.name}”? Isso não mexe no jogo.`, 'Excluir'))) return;
            await D.worldItems('delete', R, id); if (POI.ghost && POI.ghost.id === id) { POI.ghost = null; POI.plan = null; }
            await poiLoadItems(true); return;
        }
        if (act === 'bx-ren') {
            const p = prof(); if (!p) return;
            const nm = window.prompt('Novo nome do perfil:', p.name); if (!nm || !nm.trim()) return;
            await D.worldItems('rename', R, id, nm.trim()); await poiLoadItems(true); return;
        }
        if (act === 'bx-undo') {
            if (!(await ctx.confirm('Desfazer a última aplicação e voltar as barracas para onde estavam? O jogo precisa estar fechado.', 'Desfazer'))) return;
            const r = await D.worldItems('undo'); ctx.toast(r && r.ok ? 'Desfeito.' : ((r && (r.message || r.error)) || 'Não deu para desfazer.'));
            await poiLoadItems(true); return;
        }
    }


    /* ---------- Fujões no mapa: onde o animal que fugiu da trap/zona principal foi parar ---------- */
    // Usa o registro de respawn do app (evento 'n' com a rota do bando, e.z = "id.id.id") e as zonas já descobertas
    // (MGS.data / ctx.gameZones) para desenhar as zonas por onde o fujão anda. Sem zona descoberta: marca a área.
    // "Fujão" = reaparecimento fora das traps ★ e fora dos bandos das zonas principais marcadas.
    var FUJ = { list: [], seen: null, at: null, busy: false, gz: null, gzAt: 0, flash: null };
    function fujOk() { return ADV_ON && spLogOk() && ctx.reserveIndex != null; }
    function fujKey(e) { return `${e.t}|${e.a | 0}|${e.s}|${e.w}`; }
    function fujPrefs() { prefs.fuj = prefs.fuj || {}; return prefs.fuj; }
    function fujSince(s) { const P = fujPrefs(); const D = diaryOf(s); return Math.max(P['since|' + s.key] || 0, D ? D.startedAt : 0, Date.now() - 12 * 3600e3); }
    async function fujZones() {
        if (MGS && MGS.data && MGS.data.zones) return MGS.data.zones;
        if (FUJ.gz && Date.now() - FUJ.gzAt < 120e3) return FUJ.gz;
        if (!ctx.gameZones) return [];
        try { const r = await ctx.gameZones(ctx.reserveIndex); if (r && r.ok && r.data) { FUJ.gz = r.data.zones || []; FUJ.gzAt = Date.now(); } else if (r && r.zones) { FUJ.gz = r.zones; FUJ.gzAt = Date.now(); } } catch (e) { }
        return FUJ.gz || [];
    }
    function fujPos(z) {
        const al = Object.assign({ dx: 0, dy: 0, sc: 1 }, session.mapPrefs[alKey()]);
        const b = gameBase(z); if (b.bx == null || b.by == null || isNaN(b.bx)) return null;
        return alignPos(b.bx, b.by, al);
    }
    async function fujRefresh(opts) {
        if (!FUJ) return;
        if (!fujOk() || FUJ.busy) return;
        const s = spSpecies(); if (!s) { FUJ.list = []; renderFuj(); return; }
        const traps = new Set(spTraps(s).map((k) => k | 0)), mains = new Set(diaryMains(s));
        if (!traps.size && !mains.size) { FUJ.list = []; FUJ.none = true; renderFuj(); return; }
        FUJ.none = false; FUJ.busy = true;
        try {
            const r = await spDesk().spawnLog(ctx.reserveIndex, 'all');
            const ev = (r && r.ok && r.events) ? r.events.filter((e) => e.sp === s.key && !e.sus) : [];
            const since = fujSince(s), done = new Set(fujPrefs()['done|' + s.key] || []);
            const inside = (e) => traps.has(e.a | 0) || (!!e.z && e.z.split('.').some((id) => mains.has(id)));
            const kills = ev.filter((e) => e.ev === 'k');
            const num = {}; s.areas.forEach((a) => { num[a.k | 0] = a.n; });
            const zs = await fujZones(), byId = new Map();
            zs.forEach((z) => { const id = String(z.gameId || '').split('#')[0]; if (id && !byId.has(id)) byId.set(id, z); });
            FUJ.list = ev.filter((e) => e.ev === 'n' && e.t >= since && !inside(e) && !done.has(fujKey(e)))
                // já foi abatido depois (mesmo sexo, peso e área): não mostra mais
                .filter((e) => !kills.some((k) => k.t > e.t && k.s === e.s && k.w === e.w && (k.a | 0) === (e.a | 0)))
                .map((e) => {
                    const ids = e.z ? e.z.split('.') : [];
                    const pts = []; const seenIds = new Set();
                    ids.forEach((id) => { if (seenIds.has(id)) return; seenIds.add(id); const z = byId.get(id); const p = z && fujPos(z); if (p) pts.push({ id, p, type: z.type || z.needType || '', time: z.time || '' }); });
                    const ar = s.areas.find((a) => (a.k | 0) === (e.a | 0));
                    const xf = spXform(); const ac = (ar && xf) ? xf(ar.c[0], ar.c[1]) : null;
                    return { key: fujKey(e), e, n: num[e.a | 0] || '?', pts, zones: ids.length, ac };
                }).sort((a, b) => b.e.t - a.e.t);
            FUJ.at = new Date().toLocaleTimeString('pt-BR');
            // aviso dos novos
            const seenKey = 'seen|' + ctx.reserveIndex + '|' + s.key; const prev = new Set(fujPrefs()[seenKey] || []);
            const novos = FUJ.list.filter((f) => !prev.has(f.key));
            if (FUJ.seen !== null && novos.length && !(opts && opts.silent)) {
                const f = novos[0];
                ctx.toast(`🏃 ${novos.length > 1 ? novos.length + ' fujões' : 'Fujão'} de ${spName(s)}: ${f.e.s === 1 ? '♂' : '♀'} ${String(f.e.w).replace('.', ',')} kg na área ${f.n}${f.pts.length ? ` · ${f.pts.length} zona(s) marcadas no mapa` : ' · zona ainda não descoberta'}. Botão 🏃 no topo.`);
                FUJ.flash = f.key; setTimeout(() => { FUJ.flash = null; renderFuj(); }, 12000);
            }
            fujPrefs()[seenKey] = FUJ.list.map((f) => f.key).slice(0, 200); FUJ.seen = true;
        } catch (e) { FUJ.err = String(e); }
        FUJ.busy = false;
        renderFuj(); if (popKind === 'fuj') renderFujPop();
    }
    function renderFuj() {
        if (!FUJ) return;
        const btn = host.querySelector('#tm-fuj-btn'), lay = host.querySelector('#tm-fuj');
        if (btn) { btn.style.display = fujOk() ? '' : 'none'; const n = FUJ.list.length; btn.classList.toggle('hot', n > 0); btn.innerHTML = `<i class="fas fa-person-running"></i> Fujões <b>${n}</b>`; }
        if (!lay) return;
        if (!fujOk() || prefs.fujHide) { lay.innerHTML = ''; return; }
        const ns = 'http://www.w3.org/2000/svg', out = [];
        let svg = '';
        FUJ.list.forEach((f, i) => {
            const fl = FUJ.flash === f.key ? ' flash' : '', lab = `${f.e.s === 1 ? '♂' : '♀'} ${String(f.e.w).replace('.', ',')} kg · ${new Date(f.e.t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
            if (f.pts.length) {
                if (f.pts.length > 1) svg += `<polyline points="${f.pts.map((q) => q.p.x + ',' + q.p.y).join(' ')}"/>`;
                f.pts.forEach((q, j) => out.push(`<div class="tm-fj${fl}" style="left:${q.p.x}%;top:${q.p.y}%" data-fuj="${i}" title="Fujão ${esc(lab)} · área ${f.n}${q.time ? ' · ' + esc(q.time) : ''} (zona ${j + 1} de ${f.pts.length} descobertas do bando)">${j === 0 ? '<i class="fas fa-person-running"></i>' : ''}${j === 0 ? `<span>${esc(lab)}</span>` : ''}</div>`));
            } else if (f.ac) {
                out.push(`<div class="tm-fj ar${fl}" style="left:${f.ac.x}%;top:${f.ac.y}%" data-fuj="${i}" title="Fujão ${esc(lab)} · área ${f.n}: as zonas desse bando ainda não foram descobertas"><i class="fas fa-person-running"></i><span>${esc(lab)} · área ${f.n}</span></div>`);
            }
        });
        lay.innerHTML = (svg ? `<svg class="tm-fj-lines" viewBox="0 0 100 100" preserveAspectRatio="none">${svg}</svg>` : '') + out.join('');
    }
    function fujGo(i) {
        const f = FUJ.list[i]; if (!f) return;
        const p = f.pts.length ? f.pts[0].p : f.ac; if (!p) return;
        const w = img.naturalWidth, h = img.naturalHeight; view.s = Math.min(maxS(), Math.max(view.s, view.fit * 2.6));
        view.x = vp.clientWidth / 2 - (p.x / 100) * w * view.s; view.y = vp.clientHeight / 2 - (p.y / 100) * h * view.s; view.moved = true; apply();
        FUJ.flash = f.key; renderFuj(); setTimeout(() => { if (FUJ.flash === f.key) { FUJ.flash = null; renderFuj(); } }, 8000);
    }
    function fujDone(i) {
        const s = spSpecies(); const f = FUJ.list[i]; if (!s || !f) return;
        const P = fujPrefs(), k = 'done|' + s.key; P[k] = (P[k] || []).concat([f.key]).slice(-300);
        FUJ.list.splice(i, 1); scheduleSave(); renderFuj(); renderFujPop();
    }
    function renderFujPop() {
        const s = spSpecies();
        if (!fujOk()) { pop.innerHTML = `<div class="tm-po-note">Funciona no app Hunter Companion (versão avançada), com o registro de respawn.</div>`; return; }
        if (FUJ.none) { pop.innerHTML = `<h5>Fujões</h5><div class="tm-po-note">Marque as traps (★ na aba Spawn) ou as zonas principais deste animal: o app considera fujão quem reaparecer fora delas.</div>`; return; }
        const L = FUJ.list;
        pop.innerHTML = `<h5>Fujões${s ? ' · ' + esc(spName(s)) : ''} <small style="opacity:.7;font-weight:600">${FUJ.at ? '· lido às ' + FUJ.at : ''}</small></h5>
          ${L.length ? L.slice(0, 30).map((f, i) => `<div class="tm-fj-row">
              <div><b>${f.e.s === 1 ? '♂' : '♀'} ${String(f.e.w).replace('.', ',')} kg</b> · ${new Date(f.e.t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}<br>
                <small>área ${f.n}${f.e.gs ? ` · bando de ${f.e.gs}` : ''} · ${f.pts.length ? `${f.pts.length} de ${f.zones} zonas do bando já descobertas` : 'zonas do bando ainda não descobertas (marcado no centro da área)'}</small></div>
              <div class="tm-fj-act"><button class="tm-b on" data-fj-go="${i}"><i class="fas fa-location-crosshairs"></i> Ver</button><button class="tm-b" data-fj-done="${i}" title="Já achei / tirar da lista"><i class="fas fa-check"></i></button></div></div>`).join('')
            : `<div class="tm-po-note">Nenhum fujão nas últimas horas. 👍</div>`}
          <div class="tm-actions" style="padding:8px 4px 2px">
            <button class="tm-b" data-fj-act="reload"><i class="fas fa-rotate"></i> Ler de novo</button>
            <button class="tm-b${prefs.fujHide ? '' : ' on'}" data-fj-act="toggle"><i class="fas fa-eye${prefs.fujHide ? '-slash' : ''}"></i> No mapa</button>
            ${L.length ? '<button class="tm-b" data-fj-act="clear"><i class="fas fa-broom"></i> Limpar todos</button>' : ''}
          </div>
          <div class="tm-po-note">Conta como fujão quem reaparece fora das traps ★ e dos bandos das zonas principais. As zonas aparecem conforme você as descobre no jogo. O registro atualiza quando o jogo grava (menu, sair da reserva, salvamento automático).</div>`;
    }
    function fujPopClick(e) {
        const g = e.target.closest('[data-fj-go]'); if (g) { fujGo(+g.dataset.fjGo); return; }
        const d = e.target.closest('[data-fj-done]'); if (d) { fujDone(+d.dataset.fjDone); return; }
        const a = e.target.closest('[data-fj-act]'); if (!a) return;
        const s = spSpecies();
        if (a.dataset.fjAct === 'reload') { fujRefresh({ silent: true }); return; }
        if (a.dataset.fjAct === 'toggle') { prefs.fujHide = !prefs.fujHide; scheduleSave(); renderFuj(); renderFujPop(); return; }
        if (a.dataset.fjAct === 'clear' && s) { fujPrefs()['since|' + s.key] = Date.now(); FUJ.list = []; scheduleSave(); renderFuj(); renderFujPop(); }
    }

    function renderStatus() {
        // Zonas = pontos visíveis no mapa. Animais = cada grupo do jogo contado UMA vez (o mesmo grupo passa por 6-7 zonas).
        const zs = session.zones.filter((z) => !isMarker(z) && isVisSp(zSp(z)) && zoneVisible(z));
        const by = new Map();
        zs.forEach((z) => {
            const sp = zSp(z); const e = by.get(sp) || { z: 0, m: 0, f: 0, u: 0, gl: [] };
            e.z++;
            if (Array.isArray(z.gameGroups) && z.gameGroups.length) z.gameGroups.forEach((g) => e.gl.push({ sp: cl(sp), g }));
            else { const c = zoneCounts(z); e.m += c.m; e.f += c.f; e.u += c.u; }
            by.set(sp, e);
        });
        by.forEach((e) => { const t = uniqueGroupTotals(e.gl); e.m += t.m; e.f += t.f; });
        const hot = zs.filter((z) => (+z.kills || 0) >= 3).length;
        // grupos localizados = grupos da espécie com pelo menos 1 zona encontrada (todas as zonas da espécie, sem filtro) / total do jogo
        // Rebanhos (2+ animais) e solos (1 animal) contados SEPARADOS, a partir do save (bySize = grupos por tamanho).
        // "Localizado" = o grupo tem pelo menos uma zona dele já descoberta no jogo.
        const stBadge = (sp) => {
            const st = ADV_ON ? statOf(sp) : null; if (!st || !st.bySize) return '';
            const r = herdSoloFromSizes(st.bySize), col = (a, b) => (a >= b ? '#7dffb0' : '#fff');
            return ` · <span title="Rebanhos (grupos de 2 ou mais) com pelo menos uma zona descoberta / total de rebanhos no jogo">Rebanhos localizados <b style="color:${col(r.herdsFound, r.herds)}">${r.herdsFound}/${r.herds}</b></span>`
                + (r.solos ? ` · <span title="Animais sozinhos com pelo menos uma zona descoberta / total de solos no jogo">Solos <b style="color:${col(r.solosFound, r.solos)}">${r.solosFound}/${r.solos}</b></span>` : '');
        };
        const one = (e, name, sp) => `<span class="tm-stbadge">${name ? `<b>${esc(name)}</b>` : ''}Zonas <b>${e.z}</b> · Animais <b>${e.m + e.f + e.u}</b> <span style="color:#6db7ff" title="Machos">♂ ${e.m}</span> <span style="color:#ff8cbc" title="Fêmeas">♀ ${e.f}</span>${e.u ? ` <span style="color:#94a3b8">?${e.u}</span>` : ''}${stBadge(sp)}${foodWant(sp) ? ` · <span style="color:#7dffb0">🍃 ${(slotOf(foodWant(sp).replace('-', 'h-') + 'h') || {}).label || foodWant(sp)}</span>` : ''}</span>`;
        let h;
        if (by.size === 0) h = `<span>Nenhuma zona visível</span>`;
        else if (by.size === 1) { const [sp, e] = [...by.entries()][0]; h = one(e, nameOf(sp), sp); }
        else h = [...by.entries()].map(([sp, e]) => one(e, nameOf(sp), sp)).join('');
        $('tm-status').innerHTML = h + (hot ? `<span style="color:#ff8a8a">⚠ ${hot} zona(s) no limite de abates</span>` : '');
    }
    const renderAll = () => { renderItems(); renderSpBtn(); updateFCount(); renderStatus(); renderPanel(); syncHist(); renderSpawn(); };
    setTimeout(() => { poiLoadOut(); poiLoadItems(); renderFuj(); }, 0);

    /* ---------- teclado ---------- */
    window.addEventListener('keydown', async (e) => {
        if (!root.isConnected) return;
        const t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
        const k = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
        else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); }
        else if (e.ctrlKey || e.metaKey || e.altKey) return;
        else if (k === 'v') setTool('select'); else if (k === 'p') setTool('zone'); else if (k === 'm') setTool('marker'); else if (k === 's') setTool('shape'); else if (k === 't') setTool('text');
        else if (k === '0') doFit(); else if (k === '+' || k === '=') zoomCenter(1.25); else if (k === '-' || k === '_') zoomCenter(1 / 1.25);
        else if (k === 'escape') { if (popKind) closePop(); else if (tool !== 'select') setTool('select'); else clearSel(); }
        else if ((k === 'delete' || k === 'backspace') && sel) { e.preventDefault(); removeSel(); }
    }, { signal });

    /* ---------- início ---------- */
    renderLegend(); renderSpBtn(); updateFCount(); renderCtx(); setTool('select'); spawnInit(); mgInit();
    renderPanel(); renderStatus(); syncHist();
    img.onload = () => { content.style.width = img.naturalWidth + 'px'; content.style.height = img.naturalHeight + 'px'; doFit(); renderItems(); renderSpawn(); requestAnimationFrame(() => { if (!view.moved) doFit(); }); };
    img.src = curMapUrl();
    if (img.complete && img.naturalWidth) img.onload();
    if (window.innerWidth < 860) { panelOpen = false; root.classList.add('panel-closed'); }
}

/* ==========================================================================
   PNG: mapa + formas + zonas (forma/cor/anel/selos) + textos + título e legenda
   ========================================================================== */
export async function generateMapSnapshot(session, imgElement, opts = {}) {
    const W = imgElement.naturalWidth, H = imgElement.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), k = Math.max(0.8, W / 1600);
    g.drawImage(imgElement, 0, 0, W, H);
    const vis = opts.isVisible || (() => true);

    (session.shapes || []).forEach((sh) => {
        const x = sh.x / 100 * W, y = sh.y / 100 * H, size = (parseFloat(sh.scale) || 3) * 1.5 * (W / 100);
        g.beginPath(); g.strokeStyle = sh.color || '#ffa500'; g.lineWidth = Math.max(2, (parseFloat(sh.strokeWidth) || 0.3) * (W / 100)); g.lineJoin = 'round'; g.lineCap = 'round';
        if (sh.type === 'square') g.rect(x - size / 2, y - size / 2, size, size);
        else if (sh.type === 'triangle') { const h = size * 0.866; g.moveTo(x, y - h / 2); g.lineTo(x - size / 2, y + h / 2); g.lineTo(x + size / 2, y + h / 2); g.closePath(); }
        else if (sh.type === 'x') { const s2 = size / 2; g.moveTo(x - s2, y - s2); g.lineTo(x + s2, y + s2); g.moveTo(x - s2, y + s2); g.lineTo(x + s2, y - s2); }
        else g.arc(x, y, size / 2, 0, Math.PI * 2);
        if (sh.fill && sh.type !== 'x') { g.save(); g.globalAlpha = 0.2; g.fillStyle = sh.color || '#ffa500'; g.fill(); g.restore(); }
        g.stroke();
    });

    const glyph = (type, x, y, r, col, bg) => {
        g.fillStyle = col; g.beginPath();
        if (type === 'feed') { g.save(); g.translate(x, y); g.rotate(-Math.PI / 4); g.ellipse(0, 0, r * 0.62, r * 0.3, 0, 0, Math.PI * 2); g.restore(); g.fill(); }
        else if (type === 'rest') { g.arc(x, y, r * 0.5, 0, Math.PI * 2); g.fill(); g.beginPath(); g.fillStyle = bg; g.arc(x + r * 0.3, y - r * 0.2, r * 0.4, 0, Math.PI * 2); g.fill(); }
        else { g.moveTo(x, y - r * 0.55); g.bezierCurveTo(x + r * 0.55, y - r * 0.05, x + r * 0.42, y + r * 0.52, x, y + r * 0.52); g.bezierCurveTo(x - r * 0.42, y + r * 0.52, x - r * 0.55, y - r * 0.05, x, y - r * 0.55); g.fill(); }
    };
    const gc = (hex) => glyphColor(hex);
    const badge = (txt, x, y, r, bg, fg) => { g.font = `800 ${r * 0.62}px Arial`; const w = Math.max(r * 0.9, g.measureText(txt).width + r * 0.5); g.fillStyle = bg; g.strokeStyle = '#0b0d10'; g.lineWidth = 2 * k; g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, y - r * 0.4, w, r * 0.8, r * 0.4) : g.rect(x - w / 2, y - r * 0.4, w, r * 0.8); g.fill(); g.stroke(); g.fillStyle = fg; g.textAlign = 'center'; g.fillText(txt, x, y + r * 0.22); };

    (session.zones || []).forEach((z) => {
        if (!vis(z)) return;
        const x = z.x / 100 * W, y = z.y / 100 * H, r = 19 * k * Math.max(0.5, parseFloat(z.scale) || 1) * ((session.mapPrefs && session.mapPrefs.pinScale) || PIN_DEF);
        if (z.kind === 'marker') {
            const c = z.color || '#f5a020'; g.beginPath(); g.arc(x, y, r * 0.85, 0, Math.PI * 2); g.fillStyle = c; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.6 * k; g.stroke();
            g.fillStyle = gc(c); g.beginPath(); g.arc(x, y, r * 0.25, 0, Math.PI * 2); g.fill();
            if (z.name) { g.font = `bold ${13 * k}px Arial`; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 5 * k; g.fillStyle = '#fff'; g.fillText(String(z.name), x, y + r + 16 * k); g.shadowBlur = 0; }
            return;
        }
        const key = compKey(z), col = COMP[key].color, type = z.type || 'drink', main = (z.priority || 'main') === 'main';
        g.beginPath(); g.arc(x, y, r * 1.28, 0, Math.PI * 2); g.lineWidth = (main ? 3.4 : 1.8) * k; g.strokeStyle = main ? '#ffd54a' : 'rgba(255,255,255,.7)'; g.setLineDash(main ? [] : [5 * k, 4 * k]); g.stroke(); g.setLineDash([]);
        g.beginPath();
        if (type === 'feed') { const s = r * 0.9; g.roundRect ? g.roundRect(x - s, y - s, s * 2, s * 2, r * 0.5) : g.rect(x - s, y - s, s * 2, s * 2); }
        else if (type === 'rest') { for (let n = 0; n < 6; n++) { const a = -Math.PI / 2 + n * Math.PI / 3, px = x + Math.cos(a) * r * 1.03, py = y + Math.sin(a) * r * 1.03; n ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); }
        else g.arc(x, y, r, 0, Math.PI * 2);
        g.fillStyle = col; g.fill(); g.lineWidth = 2.4 * k; g.strokeStyle = '#0b0d10'; g.lineJoin = 'round'; g.stroke();
        glyph(type, x, y, r, gc(col), col);
        const c = zoneCounts(z), tot = c.m + c.f + c.u;
        const bt = key === 'rebanho' ? String(tot || '?') : key === 'casal' ? '♂♀' : COMP[key].sym;
        if (bt) badge(bt, x + r * 0.95, y + r * 0.95, r, '#fff', '#0b0d10');
        if ((+z.kills || 0) > 0) badge(String(z.kills), x + r * 0.95, y - r * 0.95, r, +z.kills >= 3 ? '#ff3d3d' : '#ffb02e', +z.kills >= 3 ? '#fff' : '#14110a');
        const lines = [];
        const nm = z.name || (opts.nameOf && opts.zSp ? opts.nameOf(opts.zSp(z)) : '');
        if (nm) lines.push(String(nm).toUpperCase());
        const sub = [z.time || ''].filter(Boolean).join('');
        if (sub) lines.push(sub);
        g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 5 * k;
        lines.forEach((ln, i) => { g.font = `bold ${(i ? 12 : 14) * k}px Arial`; g.fillStyle = i ? '#ffd54a' : '#fff'; g.fillText(ln, x, y + r * 1.3 + (15 + i * 15) * k); });
        g.shadowBlur = 0;
    });

    (session.texts || []).forEach((t) => {
        const x = t.x / 100 * W, y = t.y / 100 * H;
        const fs = (t.fontSize || 16) * (W / 1400), fam = ({ sans: 'Arial', serif: 'Georgia, serif', mono: '"Courier New", monospace', display: 'Impact, "Arial Black", sans-serif', hand: '"Comic Sans MS", cursive' })[t.family] || 'Arial';
        const lines = String(t.content || '').split('\n'), txt = t.caps ? lines.map((l) => l.toUpperCase()) : lines, al = t.align || 'left';
        g.save(); g.translate(x, y); g.rotate((+t.rotate || 0) * Math.PI / 180); g.globalAlpha = t.opacity != null ? t.opacity : 1;
        g.font = `${t.italic ? 'italic ' : ''}${t.bold === false ? '500' : 'bold'} ${fs}px ${fam}`; g.textAlign = al; g.textBaseline = 'middle';
        if ('letterSpacing' in g) g.letterSpacing = ((+t.spacing || 0) * (W / 1400)) + 'px';
        const lh2 = fs * 1.2, y0 = -(txt.length - 1) * lh2 / 2, wmax = Math.max(...txt.map((l) => g.measureText(l).width));
        if (t.bg) { const bx = al === 'center' ? -wmax / 2 : al === 'right' ? -wmax : 0; g.fillStyle = t.bg; g.fillRect(bx - 6 * k, y0 - lh2 / 2 - 2 * k, wmax + 12 * k, txt.length * lh2 + 4 * k); g.shadowBlur = 0; }
        else { const ol = t.outline == null ? 'thin' : t.outline; if (ol !== 'none') { g.lineJoin = 'round'; g.strokeStyle = '#000'; g.lineWidth = (ol === 'thick' ? 6 : 3) * k; } else g.lineWidth = 0; }
        txt.forEach((l, li) => { const yy = y0 + li * lh2; if (!t.bg && g.lineWidth) g.strokeText(l, 0, yy); g.fillStyle = t.color || '#fff'; g.fillText(l, 0, yy);
            if (t.underline) { const w = g.measureText(l).width, ux = al === 'center' ? -w / 2 : al === 'right' ? -w : 0; g.fillRect(ux, yy + fs * 0.55, w, Math.max(1, fs / 14)); } });
        g.restore(); g.globalAlpha = 1;
    });

    const bh = 46 * k; g.fillStyle = 'rgba(8,10,14,.84)'; g.fillRect(0, 0, W, bh);
    g.textAlign = 'left'; g.font = `bold ${22 * k}px Arial`; g.fillStyle = '#fff'; g.fillText(String(opts.title || '').toUpperCase(), 18 * k, bh * 0.66);
    g.textAlign = 'right'; g.font = `${14 * k}px Arial`; g.fillStyle = '#9fb3bd'; g.fillText(new Date().toLocaleDateString('pt-BR') + ' · Hunter Companion', W - 18 * k, bh * 0.64);

    const lh = 40 * k; g.fillStyle = 'rgba(8,10,14,.84)'; g.fillRect(0, H - lh, W, lh);
    let lx = 18 * k; g.textAlign = 'left'; g.font = `bold ${15 * k}px Arial`;
    const zs = (session.zones || []).filter((z) => z.kind !== 'marker' && vis(z));
    ['solo_m', 'solo_f', 'casal', 'rebanho'].forEach((key) => {
        const n = zs.filter((z) => compKey(z) === key).length;
        g.beginPath(); g.arc(lx + 8 * k, H - lh / 2, 8 * k, 0, Math.PI * 2); g.fillStyle = COMP[key].color; g.fill();
        const txt = `${COMP[key].short} (${n})`; g.fillStyle = '#fff'; g.fillText(txt, lx + 24 * k, H - lh / 2 + 5 * k); lx += 24 * k + g.measureText(txt).width + 26 * k;
    });
    let M = 0, F = 0; zs.forEach((z) => { const c = zoneCounts(z); M += c.m; F += c.f; });
    g.fillStyle = '#ffd54a'; g.fillText(`${zs.length} zonas · ♂ ${M} · ♀ ${F}`, lx + 10 * k, H - lh / 2 + 5 * k);
    return cv.toDataURL('image/png');
}

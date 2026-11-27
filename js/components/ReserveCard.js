// Arquivo: js/components/ReserveCard.js
// Card de Reserva V2 + helpers compartilhados (hub e tela de detalhe da reserva).

const CAT = [
    { key: 'diamonds', col: 'collectedDiamonds', tot: 'totalDiamonds', label: 'Diamantes', icon: 'icones/diamante_icon.png', color: '#00bcd4', tab: 'diamantes' },
    { key: 'greats',   col: 'collectedGreatOnes', tot: 'totalGreatOnes', label: 'Great Ones', icon: 'icones/greatone_icon.png', color: '#ffd700', tab: 'greats' },
    { key: 'rares',    col: 'collectedRares', tot: 'totalRares', label: 'Raras', icon: 'icones/pata_icon.png', color: '#ff9800', tab: 'pelagens' },
    { key: 'supers',   col: 'collectedSuperRares', tot: 'totalSuperRares', label: 'Super Raros', icon: 'icones/coroa_icon.png', color: '#d500f9', tab: 'super_raros' },
];
export const RESERVE_CATEGORIES = CAT;

export function overallPercent(progress) {
    let c = 0, t = 0;
    CAT.forEach((k) => { c += Math.min(progress[k.col] || 0, progress[k.tot] || 0); t += progress[k.tot] || 0; });
    return t > 0 ? Math.round((c / t) * 100) : 0;
}

/** Grinds iniciados nesta reserva (lido do que o álbum já guarda). */
export function reserveGrindInfo(reserveKey, savedData) {
    const list = (savedData && savedData.grindSessions || []).filter((s) => s.reserveKey === reserveKey);
    const kills = list.reduce((n, s) => n + (s.counts?.total || 0), 0);
    const last = list.reduce((m, s) => Math.max(m, new Date(s.lastUpdate || s.lastActivity || 0).getTime() || 0), 0);
    return { grinds: list.length, kills, last };
}

export function injectReserveStyles() {
    if (document.getElementById('reserve-v2-styles')) return;
    const st = document.createElement('style');
    st.id = 'reserve-v2-styles';
    st.textContent = `
    /* ---------- barra superior do hub ---------- */
    .rh-toolbar { display:flex; flex-wrap:wrap; align-items:center; gap:12px; padding:14px 16px; margin-bottom:20px; border-radius:14px;
        background:rgba(14,16,19,.82); border:1px solid rgba(255,255,255,.08); backdrop-filter:blur(10px); }
    .rh-sum { display:flex; gap:22px; margin-right:auto; }
    .rh-sum div { font-size:.58rem; font-weight:800; letter-spacing:1.4px; text-transform:uppercase; color:#8b929a; }
    .rh-sum b { display:block; font-family:'Bebas Neue',cursive; font-size:1.7rem; line-height:1; color:#fff; letter-spacing:.5px; margin-bottom:2px; }
    .rh-sum b.cy { color:var(--primary-color,#00bcd4); }
    .rh-search, .rh-sort { height:38px; border-radius:9px; border:1px solid rgba(255,255,255,.1); background:rgba(0,0,0,.45); color:#e6e6e6; padding:0 12px; font-size:.8rem; outline:none; }
    .rh-search { width:200px; } .rh-search:focus, .rh-sort:focus { border-color:var(--primary-color,#00bcd4); }
    .rh-sort option { background:#15181c; }
    @media (max-width:700px){ .rh-sum{width:100%} .rh-search{flex:1;width:auto} }

    /* ---------- card da reserva ---------- */
    .rc2 { position:relative; display:flex; flex-direction:column; border-radius:16px; overflow:hidden; cursor:pointer; background:linear-gradient(160deg,#171a1e,#101214);
        border:1px solid rgba(255,255,255,.09); box-shadow:0 8px 24px rgba(0,0,0,.5); transition:transform .3s cubic-bezier(.165,.84,.44,1), border-color .3s, box-shadow .3s; }
    .rc2:hover { transform:translateY(-6px); border-color:var(--primary-color,#00bcd4); box-shadow:0 16px 34px rgba(0,0,0,.65), 0 0 20px rgba(var(--primary-rgb,0,188,212),.22); }
    .rc2.card-clicked { transform:scale(.98); }
    .rc2-head { position:relative; height:128px; background-size:cover; background-position:center 40%; }
    .rc2-head::after { content:''; position:absolute; inset:0; background:linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(16,18,20,.95) 100%); }
    .rc2-pct { position:absolute; top:10px; right:10px; z-index:2; width:46px; height:46px; border-radius:50%; display:flex; align-items:center; justify-content:center;
        background:conic-gradient(var(--pc,#00bcd4) calc(var(--p,0)*1%), rgba(255,255,255,.18) 0); box-shadow:0 2px 10px rgba(0,0,0,.6); }
    .rc2-pct span { width:36px; height:36px; border-radius:50%; background:#0c0e10; display:flex; align-items:center; justify-content:center; font-size:.68rem; font-weight:800; color:#fff; }
    .rc2-chip { position:absolute; left:10px; bottom:8px; z-index:2; display:inline-flex; align-items:center; gap:6px; padding:3px 10px; border-radius:20px; font-size:.6rem; font-weight:800; letter-spacing:1px; text-transform:uppercase;
        color:#00e5ff; background:rgba(0,188,212,.16); border:1px solid rgba(0,188,212,.45); backdrop-filter:blur(4px); }
    .rc2-body { padding:10px 16px 6px; display:flex; flex-direction:column; gap:9px; }
    .rc2-row { display:grid; grid-template-columns:20px 1fr auto; align-items:center; column-gap:9px; row-gap:4px; }
    .rc2-row img { width:18px; height:18px; object-fit:contain; }
    .rc2-lab { font-size:.64rem; font-weight:800; letter-spacing:1.2px; text-transform:uppercase; color:#a3aab2; }
    .rc2-val { font-family:'Bebas Neue',cursive; font-size:1.15rem; line-height:1; color:#fff; letter-spacing:.5px; font-variant-numeric:tabular-nums; }
    .rc2-val small { font-family:inherit; font-size:.8rem; color:#6c737b; margin-left:3px; }
    .rc2-bar { grid-column:1 / -1; height:4px; border-radius:3px; background:rgba(255,255,255,.07); overflow:hidden; }
    .rc2-bar i { display:block; height:100%; border-radius:3px; background:var(--c); box-shadow:0 0 8px var(--c); }
    .rc2-row.done .rc2-val { color:var(--c); }
    .rc2-foot { margin-top:auto; display:flex; justify-content:space-between; align-items:center; padding:10px 16px 14px; font-size:.62rem; font-weight:800; letter-spacing:1.3px; text-transform:uppercase; color:#6c737b; }
    .rc2-foot .go { color:#9aa3ab; transition:.25s; } .rc2:hover .rc2-foot .go { color:var(--primary-color,#00bcd4); letter-spacing:2px; }
    `;
    document.head.appendChild(st);
}

/**
 * Card visual de uma Reserva.
 * extra (opcional): { grinds, kills } para mostrar o chip de grind ativo; animals: nº de animais.
 */
export function createReserveCard(reserve, progress, onClick, extra = {}) {
    injectReserveStyles();
    const card = document.createElement('div');
    card.className = 'rc2';
    card.title = reserve.name;

    const pct = overallPercent(progress);
    const rows = CAT.filter((k) => (progress[k.tot] || 0) > 0).map((k) => {
        const c = Math.min(progress[k.col] || 0, progress[k.tot]);
        const t = progress[k.tot];
        const w = Math.round((c / t) * 100);
        return `<div class="rc2-row ${c >= t ? 'done' : ''}" style="--c:${k.color}">
            <img src="${k.icon}" alt="">
            <span class="rc2-lab">${k.label}</span>
            <span class="rc2-val">${c}<small>/ ${t}</small></span>
            <div class="rc2-bar"><i style="width:${w}%"></i></div>
        </div>`;
    }).join('');

    const animals = extra.animals ?? (reserve.animals ? reserve.animals.length : 0);
    card.innerHTML = `
        <div class="rc2-head" style="background-image:url('${reserve.image}')">
            <div class="rc2-pct" style="--p:${pct}"><span>${pct}%</span></div>
            ${extra.grinds ? `<div class="rc2-chip"><i class="fa-solid fa-crosshairs"></i> ${extra.grinds} ${extra.grinds === 1 ? 'grind' : 'grinds'}</div>` : ''}
        </div>
        <div class="rc2-body">${rows || '<div class="rc2-lab" style="text-align:center;padding:14px 0">Sem dados de coleção</div>'}</div>
        <div class="rc2-foot"><span>${animals} animais</span><span class="go">Acessar <i class="fa-solid fa-arrow-right-long"></i></span></div>
    `;

    card.addEventListener('click', () => {
        card.classList.add('card-clicked');
        setTimeout(() => { card.classList.remove('card-clicked'); onClick(); }, 150);
    });
    return card;
}

// Arquivo: js/views/rankStyles.js
// CSS da aba "Classificação de Caça" (injetado uma vez). Prefixos: rk- (carreira) e rb- (ranking global).
export function injectRankStyles() {
    if (document.getElementById('rank-v2-styles')) return;
    const st = document.createElement('style');
    st.id = 'rank-v2-styles';
    st.textContent = `
    .rk-wrap { --c-dia:#00bcd4; --c-rare:#ff9800; --c-great:#ffd700; --c-super:#d500f9; --c-bonus:#4caf50; --c-grind:#78909c;
        max-width:1240px; margin:0 auto; padding:6px 4px 60px; color:#e8eaed; animation:fadeIn .4s ease; }
    .rk-wrap * { box-sizing:border-box; }
    .rk-wrap .rk-glass { background:linear-gradient(160deg, rgba(24,27,31,.92), rgba(14,16,19,.92)); border:1px solid rgba(255,255,255,.08); border-radius:16px; backdrop-filter:blur(10px); }

    /* ---- abas internas ---- */
    .rk-tabs { display:flex; gap:8px; margin:0 0 18px; padding:6px; border-radius:14px; background:rgba(14,16,19,.8); border:1px solid rgba(255,255,255,.07); width:max-content; max-width:100%; }
    .rk-tab { border:0; background:transparent; color:#9aa3ab; font:700 .82rem 'Nunito',sans-serif; letter-spacing:.6px; padding:10px 18px; border-radius:10px; cursor:pointer; transition:.2s; white-space:nowrap; }
    .rk-tab i { margin-right:8px; } .rk-tab:hover { color:#fff; background:rgba(255,255,255,.06); }
    .rk-tab.on { background:var(--primary-color,#00bcd4); color:#001; box-shadow:0 4px 16px rgba(var(--primary-rgb,0,188,212),.35); }

    /* ---- seções ---- */
    .rk-sec { margin-top:34px; }
    .rk-h { display:flex; align-items:center; gap:12px; margin:0 0 14px; padding-bottom:10px; border-bottom:1px solid rgba(255,255,255,.1); }
    .rk-h h3 { margin:0; font:600 1.25rem 'Oswald','Nunito',sans-serif; letter-spacing:.8px; color:#fff; text-transform:uppercase; }
    .rk-h h3 i { color:var(--hc,var(--primary-color,#00bcd4)); margin-right:10px; }
    .rk-h .meta { margin-left:auto; font-size:.78rem; color:#8b929a; font-weight:700; letter-spacing:.6px; text-align:right; }

    /* ---- HERO ---- */
    .rk-hero { position:relative; overflow:hidden; display:grid; grid-template-columns:auto 1fr; gap:26px 30px; padding:26px 30px 22px; }
    .rk-hero::before { content:''; position:absolute; inset:0; background:radial-gradient(900px 260px at 10% 0%, color-mix(in srgb, var(--rc) 22%, transparent), transparent 70%); pointer-events:none; }
    .rk-hero::after { content:'\\f1b0'; font-family:'Font Awesome 6 Free'; font-weight:900; position:absolute; right:-30px; top:-40px; font-size:12rem; color:rgba(255,255,255,.025); transform:rotate(18deg); pointer-events:none; }
    .rk-emblem { position:relative; width:150px; height:150px; border-radius:50%; display:grid; place-items:center;
        background:conic-gradient(var(--rc) calc(var(--p)*1%), rgba(255,255,255,.1) 0); box-shadow:0 0 34px color-mix(in srgb, var(--rc) 40%, transparent); }
    .rk-emblem::before { content:''; position:absolute; inset:9px; border-radius:50%; background:radial-gradient(circle at 30% 25%, #2a2e34, #0d0f11 70%); }
    .rk-emblem i { position:relative; font-size:3.4rem; color:var(--rc); filter:drop-shadow(0 0 12px var(--rc)); }
    .rk-emblem small { position:absolute; bottom:-10px; left:50%; transform:translateX(-50%); background:#0c0e10; border:1px solid var(--rc); color:var(--rc); font:800 .62rem 'Nunito',sans-serif; padding:3px 10px; border-radius:20px; letter-spacing:1px; white-space:nowrap; }
    .rk-id h2 { margin:0; font:700 2.3rem 'Oswald',sans-serif; letter-spacing:2px; text-transform:uppercase; color:#fff; line-height:1.05; }
    .rk-id p { margin:4px 0 0; font-size:.72rem; letter-spacing:3px; color:#8b929a; text-transform:uppercase; }
    .rk-score { display:flex; align-items:baseline; gap:10px; margin-top:12px; }
    .rk-score b { font:400 3.6rem 'Bebas Neue',cursive; line-height:1; color:#fff; letter-spacing:1px; font-variant-numeric:tabular-nums; }
    .rk-score span { color:var(--rc); font:800 .8rem 'Nunito',sans-serif; letter-spacing:2px; }
    .rk-score em { margin-left:auto; font-style:normal; font-size:.8rem; color:#9aa3ab; }
    .rk-pos { display:inline-flex; align-items:center; gap:8px; margin-top:8px; padding:5px 12px; border-radius:20px; font-size:.72rem; font-weight:800; letter-spacing:.6px; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.1); color:#cfd5da; cursor:pointer; }
    .rk-pos i { color:var(--c-great); } .rk-pos:hover { border-color:var(--primary-color,#00bcd4); }
    .rk-kpis { grid-column:1 / -1; display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:12px; }
    .rk-kpi { padding:12px 14px; border-radius:12px; background:rgba(0,0,0,.28); border:1px solid rgba(255,255,255,.06); border-left:3px solid var(--c); }
    .rk-kpi .l { font-size:.6rem; font-weight:800; letter-spacing:1.3px; text-transform:uppercase; color:#8b929a; display:flex; align-items:center; gap:7px; }
    .rk-kpi .l i { color:var(--c); }
    .rk-kpi .v { font:400 1.9rem 'Bebas Neue',cursive; line-height:1.1; color:#fff; margin-top:2px; letter-spacing:.5px; }
    .rk-kpi .v small { font-size:.95rem; color:#6c737b; margin-left:4px; }
    .rk-kpi .b { height:3px; border-radius:3px; background:rgba(255,255,255,.08); margin-top:6px; overflow:hidden; } .rk-kpi .b i { display:block; height:100%; background:var(--c); }
    .rk-ladder { grid-column:1 / -1; display:grid; grid-template-columns:repeat(7,1fr); gap:6px; margin-top:4px; }
    .rk-step { text-align:center; padding:8px 4px 6px; border-radius:10px; background:rgba(0,0,0,.22); border:1px solid rgba(255,255,255,.05); opacity:.5; transition:.2s; }
    .rk-step.reached { opacity:1; border-color:color-mix(in srgb, var(--c) 55%, transparent); }
    .rk-step.now { background:color-mix(in srgb, var(--c) 18%, #0c0e10); box-shadow:0 0 0 1px var(--c) inset; }
    .rk-step i { color:var(--c); font-size:1rem; } .rk-step b { display:block; font-size:.66rem; letter-spacing:.5px; margin-top:4px; color:#fff; }
    .rk-step span { font-size:.6rem; color:#8b929a; }
    .rk-next { grid-column:1 / -1; }
    .rk-next .bar { height:10px; border-radius:6px; background:rgba(255,255,255,.1); overflow:hidden; }
    .rk-next .bar i { display:block; height:100%; border-radius:6px; background:linear-gradient(90deg, color-mix(in srgb, var(--rc) 60%, #000), var(--rc)); box-shadow:0 0 12px var(--rc); transition:width .9s ease; }
    .rk-next .t { display:flex; justify-content:space-between; font-size:.74rem; color:#9aa3ab; margin-top:6px; font-weight:700; }
    @media (max-width:760px){ .rk-hero{grid-template-columns:1fr;padding:20px} .rk-emblem{margin:0 auto 6px} .rk-id{text-align:center} .rk-score{justify-content:center} .rk-ladder{grid-template-columns:repeat(4,1fr)} .rk-id h2{font-size:1.8rem} }

    /* ---- composição da pontuação ---- */
    .rk-comp { padding:20px 22px; }
    .rk-stack { display:flex; height:16px; border-radius:9px; overflow:hidden; background:rgba(255,255,255,.07); margin-bottom:14px; }
    .rk-stack i { display:block; height:100%; background:var(--c); min-width:2px; transition:width .8s ease; }
    .rk-legend { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:10px 18px; }
    .rk-lg { display:flex; align-items:center; gap:10px; font-size:.78rem; }
    .rk-lg .dot { width:10px; height:10px; border-radius:3px; background:var(--c); flex:none; }
    .rk-lg b { color:#fff; font-weight:800; } .rk-lg span { color:#8b929a; margin-left:auto; font-size:.7rem; }
    .rk-rules { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:12px; margin-top:18px; }
    .rk-rule { padding:12px 14px; border-radius:12px; background:rgba(0,0,0,.28); border:1px solid rgba(255,255,255,.06); border-top:3px solid var(--c); }
    .rk-rule b { font:400 1.7rem 'Bebas Neue',cursive; color:#fff; } .rk-rule b small { font-size:.8rem; color:#7b838b; margin-left:3px; }
    .rk-rule div { font-size:.66rem; font-weight:800; letter-spacing:1.2px; text-transform:uppercase; color:var(--c); }
    .rk-rule p { margin:4px 0 0; font-size:.72rem; color:#8b929a; line-height:1.35; }
    .rk-note { margin:14px 0 0; font-size:.76rem; color:#8b929a; line-height:1.5; }
    .rk-note b { color:#cfd5da; }
    .rk-two { display:grid; grid-template-columns:1fr 1fr; gap:18px; margin-top:18px; align-items:start; }
    @media (max-width:900px){ .rk-two{grid-template-columns:1fr} }
    .rk-box { padding:16px 18px; } .rk-box h4 { margin:0 0 10px; font:700 .72rem 'Nunito',sans-serif; letter-spacing:1.6px; text-transform:uppercase; color:#9aa3ab; }
    .rk-top { display:flex; flex-direction:column; gap:7px; }
    .rk-toprow { display:grid; grid-template-columns:22px 34px 1fr auto; align-items:center; gap:10px; padding:6px 8px; border-radius:10px; background:rgba(255,255,255,.03); }
    .rk-toprow .n { font:400 1.1rem 'Bebas Neue',cursive; color:#6c737b; text-align:center; }
    .rk-toprow img { width:32px; height:32px; object-fit:contain; border-radius:8px; background:#fff; padding:2px; }
    .rk-toprow .nm { font-size:.84rem; font-weight:800; color:#fff; line-height:1.1; }
    .rk-toprow .nm small { display:block; font-weight:700; font-size:.64rem; color:#8b929a; margin-top:2px; }
    .rk-toprow .pt { font:400 1.15rem 'Bebas Neue',cursive; color:var(--primary-color,#00bcd4); letter-spacing:.5px; }
    .rk-mult { display:inline-block; padding:1px 7px; border-radius:10px; font-size:.62rem; font-weight:800; letter-spacing:.4px; margin-left:6px; color:var(--mc); background:color-mix(in srgb, var(--mc) 15%, transparent); border:1px solid color-mix(in srgb, var(--mc) 45%, transparent); }
    .rk-bonus { display:flex; flex-direction:column; gap:6px; max-height:260px; overflow:auto; padding-right:4px; }
    .rk-bonus div { display:flex; justify-content:space-between; gap:8px; font-size:.78rem; padding:6px 10px; border-radius:8px; background:rgba(76,175,80,.08); border:1px solid rgba(76,175,80,.2); }
    .rk-bonus b { color:#7dde82; }
    .rk-empty { padding:18px; text-align:center; color:#6c737b; font-size:.82rem; }
    details.rk-det { margin-top:18px; border-radius:12px; background:rgba(0,0,0,.25); border:1px solid rgba(255,255,255,.07); }
    details.rk-det > summary { cursor:pointer; list-style:none; padding:13px 16px; font-weight:800; font-size:.8rem; letter-spacing:.8px; color:#cfd5da; display:flex; align-items:center; gap:10px; }
    details.rk-det > summary::-webkit-details-marker { display:none; } details.rk-det > summary::after { content:'\\f078'; font-family:'Font Awesome 6 Free'; font-weight:900; margin-left:auto; transition:.2s; font-size:.7rem; }
    details.rk-det[open] > summary::after { transform:rotate(180deg); }
    .rk-det-body { padding:0 16px 16px; }
    .rk-tbl-wrap { max-height:420px; overflow:auto; border-radius:10px; border:1px solid rgba(255,255,255,.06); }
    table.rk-tbl { width:100%; border-collapse:collapse; font-size:.8rem; min-width:620px; }
    .rk-tbl th { position:sticky; top:0; z-index:2; background:#15181c; text-align:left; padding:10px 12px; font-size:.64rem; letter-spacing:1.3px; text-transform:uppercase; color:#8b929a; cursor:pointer; white-space:nowrap; user-select:none; }
    .rk-tbl th:hover { color:#fff; } .rk-tbl th.on { color:var(--primary-color,#00bcd4); }
    .rk-tbl td { padding:8px 12px; border-top:1px solid rgba(255,255,255,.05); color:#cfd5da; }
    .rk-tbl tr:hover td { background:rgba(255,255,255,.03); }
    .rk-tbl td.num { font-variant-numeric:tabular-nums; font-weight:700; color:#fff; }
    .rk-search { height:38px; border-radius:9px; border:1px solid rgba(255,255,255,.12); background:rgba(0,0,0,.45); color:#e6e6e6; padding:0 12px; font-size:.82rem; outline:none; min-width:0; }
    .rk-search:focus { border-color:var(--primary-color,#00bcd4); } select.rk-search option { background:#15181c; }

    /* ---- Arquivo da Lenda ---- */
    .rk-legend-sec { --hc:var(--c-great); }
    .rk-tiles { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:12px; margin-bottom:16px; }
    .rk-tile { display:flex; gap:12px; align-items:center; padding:14px; border-radius:14px; background:linear-gradient(160deg,#181b1f,#111315); border:1px solid rgba(255,255,255,.07); }
    .rk-tile .ic { width:42px; height:42px; border-radius:11px; display:grid; place-items:center; color:var(--c); background:color-mix(in srgb, var(--c) 14%, transparent); border:1px solid color-mix(in srgb, var(--c) 35%, transparent); flex:none; }
    .rk-tile .l { font-size:.58rem; font-weight:800; letter-spacing:1.3px; text-transform:uppercase; color:#8b929a; }
    .rk-tile .v { font:400 1.65rem 'Bebas Neue',cursive; color:#fff; line-height:1.1; letter-spacing:.5px; white-space:nowrap; } .rk-tile .v small { font-size:.8rem; color:#7b838b; margin-left:4px; font-family:'Nunito',sans-serif; font-weight:700; }
    .rk-tile .s { font-size:.68rem; color:var(--c); font-weight:700; line-height:1.25; }
    .rk-buckets { display:grid; gap:8px; }
    .rk-bucket { display:grid; grid-template-columns:140px 1fr 28px; gap:10px; align-items:center; font-size:.72rem; color:#9aa3ab; font-weight:700; }
    .rk-bucket .bar { height:8px; border-radius:5px; background:rgba(255,255,255,.07); overflow:hidden; } .rk-bucket .bar i { display:block; height:100%; background:linear-gradient(90deg,#b8860b,var(--c-great)); }
    .rk-bucket b { color:#fff; text-align:right; }
    .rk-cover { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:10px; }
    .rk-cv { padding:10px 12px; border-radius:12px; background:rgba(0,0,0,.28); border:1px solid rgba(255,255,255,.06); }
    .rk-cv.has { border-color:rgba(255,215,0,.35); } .rk-cv.full { background:rgba(255,215,0,.08); }
    .rk-cv .top { display:flex; align-items:center; gap:8px; } .rk-cv img { width:30px; height:30px; object-fit:contain; border-radius:7px; background:#fff; padding:2px; }
    .rk-cv .nm { font-size:.74rem; font-weight:800; line-height:1.1; color:#fff; }
    .rk-cv .bar { height:4px; border-radius:3px; background:rgba(255,255,255,.08); margin:8px 0 4px; overflow:hidden; } .rk-cv .bar i { display:block; height:100%; background:var(--c-great); }
    .rk-cv .t { display:flex; justify-content:space-between; font-size:.64rem; color:#8b929a; font-weight:700; }
    .rk-toolbar { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin:18px 0 12px; }
    .rk-toolbar .grow { flex:1; min-width:160px; }
    .rk-dos { display:flex; flex-direction:column; gap:10px; }
    .rk-go { position:relative; display:flex; border-radius:14px; overflow:hidden; background:linear-gradient(160deg,#1b1e23,#121417); border:1px solid rgba(255,255,255,.08); transition:.2s; }
    .rk-go:hover { border-color:rgba(255,215,0,.5); transform:translateX(3px); }
    .rk-go::before { content:''; width:5px; flex:none; background:var(--sc,#4caf50); }
    .rk-go.hide { display:none; }
    .rk-go .vis { position:relative; width:124px; flex:none; background:#0a0b0d; display:flex; align-items:center; justify-content:center; padding:6px; }
    .rk-go .vis img { max-width:100%; max-height:118px; object-fit:contain; }
    .rk-go .vis em { position:absolute; left:4px; right:4px; bottom:4px; text-align:center; font:700 .56rem 'Nunito',sans-serif; font-style:normal; padding:2px 4px; border-radius:5px; background:rgba(0,0,0,.78); color:#fff; letter-spacing:.3px; }
    .rk-go .inf { flex:1; padding:12px 16px; min-width:0; }
    .rk-go .hd { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
    .rk-go h4 { margin:0; font:800 1.05rem 'Nunito',sans-serif; color:#fff; }
    .rk-chip { display:inline-flex; align-items:center; gap:5px; padding:2px 8px; border-radius:10px; font-size:.58rem; font-weight:800; letter-spacing:.8px; text-transform:uppercase; color:var(--cc,#9aa3ab); background:color-mix(in srgb, var(--cc,#9aa3ab) 14%, transparent); border:1px solid color-mix(in srgb, var(--cc,#9aa3ab) 40%, transparent); }
    .rk-go .sub { margin-top:3px; font-size:.74rem; color:#8b929a; } .rk-go .sub i { color:#6c737b; margin-right:5px; }
    .rk-go .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(78px,1fr)); gap:8px 14px; margin-top:10px; }
    .rk-go .st span { display:block; font-size:.58rem; font-weight:800; letter-spacing:1.1px; text-transform:uppercase; color:#7b838b; }
    .rk-go .st b { font:400 1.35rem 'Bebas Neue',cursive; color:#fff; letter-spacing:.5px; } .rk-go .st b.dia{color:var(--c-dia)} .rk-go .st b.rare{color:var(--c-rare)} .rk-go .st b.sup{color:var(--c-super)} .rk-go .st b.dt{font:700 .8rem 'Nunito',sans-serif;color:#bbb}
    .rk-go .pts { position:absolute; top:10px; right:12px; font:800 .74rem 'Nunito',sans-serif; color:var(--c-great); background:rgba(255,215,0,.1); border:1px solid rgba(255,215,0,.35); padding:3px 9px; border-radius:10px; }
    .rk-more { margin-top:12px; width:100%; padding:11px; border-radius:10px; border:1px dashed rgba(255,255,255,.2); background:rgba(0,0,0,.25); color:#9aa3ab; cursor:pointer; font-weight:800; font-size:.78rem; letter-spacing:.8px; transition:.2s; }
    .rk-more:hover { color:#fff; border-color:var(--primary-color,#00bcd4); }
    @media (max-width:640px){ .rk-go .vis{width:90px} .rk-go .pts{position:static;margin-left:auto} .rk-bucket{grid-template-columns:110px 1fr 24px} }

    /* ---- Registro de Operações ---- */
    .rk-reg-tiles { display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:10px; margin-bottom:14px; }
    .rk-mini { padding:11px 14px; border-radius:12px; background:rgba(0,0,0,.3); border:1px solid rgba(255,255,255,.06); }
    .rk-mini .l { font-size:.58rem; font-weight:800; letter-spacing:1.2px; text-transform:uppercase; color:#8b929a; }
    .rk-mini .v { font:400 1.6rem 'Bebas Neue',cursive; color:#fff; line-height:1.1; letter-spacing:.5px; } .rk-mini .v small { font-size:.75rem; color:#7b838b; margin-left:3px; font-family:'Nunito',sans-serif; }
    .rk-gt { display:flex; align-items:center; gap:10px; min-width:200px; }
    .rk-gt img { width:34px; height:34px; border-radius:9px; background:#fff; padding:2px; object-fit:contain; flex:none; }
    .rk-gt b { display:block; color:#fff; font-size:.84rem; line-height:1.1; } .rk-gt small { color:#8b929a; font-size:.64rem; font-weight:700; }
    .rk-kb { display:flex; align-items:center; gap:8px; min-width:110px; } .rk-kb b { min-width:46px; font-variant-numeric:tabular-nums; color:#fff; }
    .rk-kb .bar { flex:1; height:5px; background:rgba(255,255,255,.08); border-radius:3px; overflow:hidden; } .rk-kb .bar i { display:block; height:100%; background:linear-gradient(90deg,#00838f,var(--c-dia)); }
    .rk-pills { display:flex; gap:5px; flex-wrap:wrap; }
    .rk-pill { display:inline-flex; align-items:center; gap:4px; padding:2px 7px; border-radius:8px; font-size:.7rem; font-weight:800; color:var(--c); background:color-mix(in srgb, var(--c) 13%, transparent); border:1px solid color-mix(in srgb, var(--c) 30%, transparent); }
    .rk-pill.off { opacity:.35; }
    .rk-rate { font-size:.74rem; color:#cfd5da; font-weight:700; } .rk-rate small { display:block; color:#7b838b; font-size:.62rem; }
    .rk-rank { display:inline-grid; place-items:center; width:28px; height:28px; border-radius:50%; font:800 .78rem 'Nunito',sans-serif; background:#4b4f55; color:#ddd; }
    .rk-rank.S { background:#d500f9; color:#fff; box-shadow:0 0 10px rgba(213,0,249,.6); } .rk-rank.A { background:#ffc107; color:#222; } .rk-rank.B { background:#4caf50; color:#fff; }
    .rk-resbars { display:grid; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); gap:8px 16px; margin:0 0 14px; }
    .rk-rb { font-size:.7rem; color:#9aa3ab; font-weight:700; } .rk-rb .t { display:flex; justify-content:space-between; } .rk-rb .t b { color:#fff; }
    .rk-rb .bar { height:5px; border-radius:3px; background:rgba(255,255,255,.07); margin-top:3px; overflow:hidden; } .rk-rb .bar i { display:block; height:100%; background:var(--primary-color,#00bcd4); }

    /* ---- Caminho do Predador ---- */
    .rk-path { --hc:#ffb300; }
    .rk-pathhead { padding:18px 22px; }
    .rk-pathtop { display:flex; flex-wrap:wrap; align-items:center; gap:18px; }
    .rk-pathtop .big { font:400 2.6rem 'Bebas Neue',cursive; color:#fff; line-height:1; letter-spacing:1px; } .rk-pathtop .big small { font-size:1.2rem; color:#6c737b; }
    .rk-pathtop .xp { margin-left:auto; text-align:right; font-size:.7rem; color:#8b929a; font-weight:800; letter-spacing:1.2px; text-transform:uppercase; } .rk-pathtop .xp b { display:block; font:400 1.8rem 'Bebas Neue',cursive; color:#ffb300; letter-spacing:.5px; }
    .rk-seg { display:grid; grid-template-columns:repeat(5,1fr); gap:8px; margin-top:14px; }
    .rk-sg { padding:8px 10px; border-radius:10px; background:rgba(0,0,0,.28); border:1px solid rgba(255,255,255,.06); }
    .rk-sg .t { display:flex; justify-content:space-between; font-size:.62rem; font-weight:800; letter-spacing:1px; text-transform:uppercase; color:var(--c); } .rk-sg .t b { color:#fff; }
    .rk-sg .bar { height:5px; border-radius:3px; background:rgba(255,255,255,.08); margin-top:6px; overflow:hidden; } .rk-sg .bar i { display:block; height:100%; background:var(--c); }
    @media (max-width:640px){ .rk-seg{grid-template-columns:repeat(2,1fr)} .rk-pathtop .xp{margin-left:0;text-align:left} }
    .rk-near { margin-top:16px; display:grid; grid-template-columns:repeat(auto-fit,minmax(230px,1fr)); gap:10px; }
    .rk-nearh { margin-top:18px; font-size:.68rem; font-weight:800; letter-spacing:1.6px; text-transform:uppercase; color:#9aa3ab; }
    .rk-chips { display:flex; flex-wrap:wrap; gap:8px; margin:18px 0 6px; align-items:center; }
    .rk-fc { border:1px solid rgba(255,255,255,.12); background:rgba(0,0,0,.3); color:#aab2ba; padding:7px 13px; border-radius:20px; cursor:pointer; font:800 .7rem 'Nunito',sans-serif; letter-spacing:.5px; transition:.18s; }
    .rk-fc i { margin-right:6px; } .rk-fc:hover { color:#fff; border-color:rgba(255,255,255,.35); } .rk-fc.on { background:var(--primary-color,#00bcd4); border-color:var(--primary-color,#00bcd4); color:#001; }
    .rk-fc em { font-style:normal; opacity:.7; margin-left:5px; }
    .rk-tier { margin-top:22px; } .rk-tier h5 { display:flex; align-items:center; gap:10px; margin:0 0 10px; font:600 .95rem 'Oswald',sans-serif; letter-spacing:2px; text-transform:uppercase; color:var(--c); }
    .rk-tier h5::before { content:''; width:4px; height:18px; background:var(--c); border-radius:2px; } .rk-tier h5 span { margin-left:auto; font:800 .7rem 'Nunito',sans-serif; color:#8b929a; letter-spacing:.8px; }
    .rk-ag { display:grid; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); gap:10px; }
    .rk-ac { position:relative; display:flex; gap:12px; align-items:center; padding:12px; border-radius:14px; background:linear-gradient(160deg,#1c1f24,#121417); border:1px solid rgba(255,255,255,.07); transition:.2s; min-height:84px; }
    .rk-ac:hover { transform:translateY(-3px); border-color:color-mix(in srgb, var(--c) 60%, transparent); }
    .rk-ac.done { border-color:color-mix(in srgb, var(--c) 55%, transparent); background:linear-gradient(160deg, color-mix(in srgb, var(--c) 12%, #1c1f24), #121417); }
    .rk-ac .ring { position:relative; width:52px; height:52px; border-radius:50%; flex:none; display:grid; place-items:center; background:conic-gradient(var(--c) calc(var(--p)*1%), rgba(255,255,255,.1) 0); }
    .rk-ac .ring::before { content:''; position:absolute; inset:4px; border-radius:50%; background:#101215; }
    .rk-ac .ring i { position:relative; font-size:1.15rem; color:var(--c); } .rk-ac:not(.done) .ring i { opacity:.55; }
    .rk-ac .tx { min-width:0; flex:1; } .rk-ac .nm { font-weight:800; font-size:.8rem; color:#fff; line-height:1.15; } .rk-ac:not(.done) .nm { color:#cfd5da; }
    .rk-ac .ds { font-size:.66rem; color:#8b929a; line-height:1.3; margin-top:3px; }
    .rk-ac .pg { margin-top:6px; display:flex; align-items:center; gap:7px; font-size:.62rem; font-weight:800; color:#9aa3ab; } .rk-ac .pg .bar { flex:1; height:4px; border-radius:3px; background:rgba(255,255,255,.08); overflow:hidden; } .rk-ac .pg .bar i { display:block; height:100%; background:var(--c); }
    .rk-ac .ok { position:absolute; top:8px; right:9px; color:var(--c); font-size:.85rem; }
    .rk-ac.near { box-shadow:0 0 0 1px color-mix(in srgb, var(--c) 40%, transparent) inset; }

    /* ---- Ranking global ---- */
    .rb-join { padding:22px 26px; display:flex; flex-wrap:wrap; gap:18px; align-items:center; margin-bottom:18px; border-left:4px solid var(--primary-color,#00bcd4); }
    .rb-join h3 { margin:0 0 4px; font:700 1.2rem 'Oswald',sans-serif; letter-spacing:1px; text-transform:uppercase; color:#fff; }
    .rb-join p { margin:0; font-size:.8rem; color:#9aa3ab; max-width:560px; line-height:1.45; }
    .rb-join .act { margin-left:auto; display:flex; gap:10px; flex-wrap:wrap; align-items:center; }
    .rb-btn { border:0; border-radius:10px; padding:10px 18px; font:800 .78rem 'Nunito',sans-serif; letter-spacing:.8px; cursor:pointer; background:var(--primary-color,#00bcd4); color:#001; transition:.2s; }
    .rb-btn:hover { filter:brightness(1.12); transform:translateY(-1px); } .rb-btn.ghost { background:rgba(255,255,255,.08); color:#cfd5da; } .rb-btn.danger { background:rgba(244,67,54,.15); color:#ff8a80; } .rb-btn:disabled { opacity:.5; cursor:wait; }
    .rb-me { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
    .rb-me b { color:#fff; } .rb-me span { font-size:.76rem; color:#8b929a; }
    .rb-filters { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; align-items:center; }
    .rb-filters .sep { width:1px; height:22px; background:rgba(255,255,255,.15); margin:0 4px; } .rb-filters .lab { font-size:.62rem; font-weight:800; letter-spacing:1.4px; text-transform:uppercase; color:#6c737b; }
    .rb-list { display:flex; flex-direction:column; gap:8px; }
    .rb-row { display:grid; grid-template-columns:48px 52px 1fr auto; gap:14px; align-items:center; padding:12px 16px; border-radius:14px; cursor:pointer; background:linear-gradient(160deg,#1a1d22,#121417); border:1px solid rgba(255,255,255,.07); transition:.2s; }
    .rb-row:hover { transform:translateX(4px); border-color:var(--primary-color,#00bcd4); }
    .rb-row.me { border-color:rgba(255,215,0,.6); background:linear-gradient(160deg, rgba(255,215,0,.09), #121417); }
    .rb-row.p1 { border-color:rgba(255,215,0,.55); } .rb-row.p2 { border-color:rgba(207,216,220,.45); } .rb-row.p3 { border-color:rgba(205,127,50,.5); }
    .rb-pos { font:400 1.9rem 'Bebas Neue',cursive; text-align:center; color:#6c737b; letter-spacing:1px; } .rb-row.p1 .rb-pos { color:#ffd700; } .rb-row.p2 .rb-pos { color:#cfd8dc; } .rb-row.p3 .rb-pos { color:#cd7f32; }
    .rb-em { width:46px; height:46px; border-radius:50%; display:grid; place-items:center; background:radial-gradient(circle at 30% 25%,#2a2e34,#0d0f11 75%); border:2px solid var(--rc); color:var(--rc); font-size:1.2rem; box-shadow:0 0 14px color-mix(in srgb, var(--rc) 35%, transparent); }
    .rb-nm { font:800 1rem 'Nunito',sans-serif; color:#fff; line-height:1.15; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .rb-nm .you { margin-left:8px; font-size:.58rem; letter-spacing:1px; padding:2px 7px; border-radius:8px; background:rgba(255,215,0,.15); color:#ffd700; border:1px solid rgba(255,215,0,.4); vertical-align:middle; }
    .rb-rk { font-size:.66rem; font-weight:800; letter-spacing:1.4px; text-transform:uppercase; color:var(--rc); margin-top:2px; }
    .rb-mini { display:flex; gap:10px; margin-top:5px; flex-wrap:wrap; } .rb-mini span { font-size:.68rem; font-weight:800; color:var(--c); } .rb-mini span i { margin-right:4px; }
    .rb-val { text-align:right; } .rb-val b { display:block; font:400 2rem 'Bebas Neue',cursive; color:#fff; line-height:1; letter-spacing:1px; font-variant-numeric:tabular-nums; } .rb-val small { font-size:.6rem; letter-spacing:1.3px; font-weight:800; text-transform:uppercase; color:#8b929a; }
    .rb-badges { display:flex; gap:4px; justify-content:flex-end; margin-top:4px; } .rb-badges i { font-size:.72rem; }
    .rb-note { font-size:.74rem; color:#6c737b; text-align:center; margin-top:14px; line-height:1.5; }
    @media (max-width:640px){ .rb-row{grid-template-columns:34px 42px 1fr auto;gap:10px;padding:10px} .rb-em{width:40px;height:40px} .rb-pos{font-size:1.4rem} .rb-mini{display:none} }

    /* ---- modal de perfil ---- */
    .rb-ov { position:fixed; inset:0; z-index:100000; background:rgba(0,0,0,.78); backdrop-filter:blur(6px); display:flex; align-items:flex-start; justify-content:center; padding:4vh 14px; overflow:auto; animation:fadeIn .2s ease; }
    .rb-md { width:min(960px,100%); border-radius:18px; background:linear-gradient(160deg,#1a1d22,#0f1113); border:1px solid rgba(255,255,255,.1); box-shadow:0 30px 80px rgba(0,0,0,.7); overflow:hidden; position:relative; }
    .rb-x { position:absolute; right:14px; top:12px; width:36px; height:36px; border-radius:50%; border:0; background:rgba(255,255,255,.08); color:#fff; cursor:pointer; font-size:1rem; z-index:3; } .rb-x:hover { background:rgba(244,67,54,.4); }
    .rb-mh { position:relative; padding:26px 28px 18px; display:flex; gap:20px; align-items:center; flex-wrap:wrap; }
    .rb-mh::before { content:''; position:absolute; inset:0; background:radial-gradient(700px 200px at 0% 0%, color-mix(in srgb, var(--rc) 24%, transparent), transparent 70%); pointer-events:none; }
    .rb-mh .rb-em { width:78px; height:78px; font-size:2rem; position:relative; } .rb-mh h2 { margin:0; font:700 1.9rem 'Oswald',sans-serif; letter-spacing:1.5px; text-transform:uppercase; color:#fff; position:relative; }
    .rb-mh .rk-score { margin-top:4px; position:relative; } .rb-mh .rk-score b { font-size:2.6rem; }
    .rb-body { padding:6px 28px 28px; }
    .rb-stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:10px; margin-bottom:16px; }
    .rb-prog { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:10px 18px; margin-bottom:18px; }
    .rb-pg { font-size:.72rem; font-weight:800; color:#9aa3ab; } .rb-pg .t { display:flex; justify-content:space-between; } .rb-pg .t b { color:#fff; }
    .rb-pg .bar { height:6px; border-radius:4px; background:rgba(255,255,255,.08); margin-top:4px; overflow:hidden; } .rb-pg .bar i { display:block; height:100%; background:var(--c); }
    .rb-pg.full .t span::after { content:' ✔'; color:var(--c); }
    .rb-albumbar { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:12px; }
    .rb-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:10px; }
    .rb-an { padding:10px; border-radius:12px; background:rgba(0,0,0,.3); border:1px solid rgba(255,255,255,.07); display:flex; gap:9px; align-items:flex-start; }
    .rb-an img { width:34px; height:34px; object-fit:contain; border-radius:8px; background:#fff; padding:2px; flex:none; }
    .rb-an b { display:block; font-size:.74rem; color:#fff; line-height:1.15; } .rb-an span { display:block; font-size:.64rem; color:#8b929a; margin-top:3px; line-height:1.35; }
    .rb-an.mine { border-color:rgba(76,175,80,.5); }
    .rb-golist { display:flex; flex-direction:column; gap:8px; }
    .rb-g { display:grid; grid-template-columns:38px 1fr auto; gap:12px; align-items:center; padding:9px 12px; border-radius:10px; background:rgba(255,215,0,.05); border:1px solid rgba(255,215,0,.2); }
    .rb-g img { width:36px; height:36px; object-fit:contain; border-radius:8px; background:#fff; padding:2px; } .rb-g b { color:#fff; font-size:.82rem; } .rb-g span { display:block; font-size:.68rem; color:#8b929a; } .rb-g em { font-style:normal; font:400 1.2rem 'Bebas Neue',cursive; color:#ffd700; }
    `;
    document.head.appendChild(st);
}

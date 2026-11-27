import { slugify } from '../utils.js';

/**
 * Cria o elemento visual do card de animal para a checklist da reserva.
 * @param {string} name - Nome formatado do animal.
 * @param {object} stats - Objeto contendo percentual de diamantes e estado de conclusão.
 */
const CARD_V2_CSS = `
.animal-card.ac2 { height:232px !important; padding:18px 10px 20px !important; gap:0 !important; justify-content:flex-start !important; border-radius:16px !important;
    border:1px solid rgba(255,255,255,.08) !important; background:linear-gradient(160deg,#1b1e22 0%,#111316 100%) !important;
    --ring:#3a4047; --glow:transparent; box-shadow:0 8px 22px rgba(0,0,0,.5) !important; }
.animal-card.ac2::before { content:''; position:absolute; inset:0; pointer-events:none; background:radial-gradient(circle at 50% 0%, var(--glow), transparent 62%); opacity:.9; transition:.4s; }
.animal-card.ac2::after { display:none !important; }
.animal-card.ac2:hover { transform:translateY(-6px) !important; border-color:var(--ring) !important; box-shadow:0 16px 32px rgba(0,0,0,.65), 0 0 22px var(--glow) !important; }

.animal-card.ac2 .ac-ring-wrap { position:relative; width:112px; height:112px; flex-shrink:0; z-index:2; }
.animal-card.ac2 .ac-ring-wrap::before { content:''; position:absolute; inset:0; border-radius:50%;
    background:conic-gradient(var(--ring) calc(var(--pct,0) * 1%), rgba(255,255,255,.08) 0);
    -webkit-mask:radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px)); mask:radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px)); }
.animal-card.ac2 .ac-ring-wrap img { position:absolute !important; inset:9px; width:94px !important; height:94px !important; padding:10px !important; border:none !important; margin:0 !important;
    border-radius:50% !important; background:radial-gradient(circle,#2a2e33 0%,#15171a 100%) !important; transition:filter .3s, transform .3s !important; }
.animal-card.ac2:hover .ac-ring-wrap img { transform:scale(1.06) !important; box-shadow:none !important; }
.animal-card.ac2 .animal-icon-container { display:contents; }

.animal-card.ac2 .info { margin:12px 0 0 !important; min-height:2.3em !important; width:100% !important; box-sizing:border-box; padding:0 4px; display:flex !important; align-items:center; justify-content:center; text-align:center;
    white-space:normal !important; overflow:visible !important; text-overflow:clip !important; overflow-wrap:break-word; word-break:normal; text-wrap:balance;
    font-size:.95rem !important; line-height:1.15; letter-spacing:.4px; color:#fff !important; position:relative; z-index:2; }
.animal-card.ac2 .info.ac-long { font-size:.8rem !important; letter-spacing:.2px; }
.animal-card.ac2 .ac-count { position:relative; z-index:2; margin-top:auto; flex-shrink:0; padding:3px 12px; border-radius:20px; font-size:.7rem; font-weight:800; letter-spacing:1px; font-variant-numeric:tabular-nums;
    color:#aab; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.08); }
.animal-card.ac2 .ac-count:empty { display:none; }
.animal-card.ac2 .progress-container { display:none !important; }

/* estados */
.animal-card.ac2.incomplete .ac-ring-wrap img { filter:grayscale(1) brightness(.7) !important; }
.animal-card.ac2.incomplete .info { color:#8b929a !important; }
.animal-card.ac2.inprogress { --ring:#00bcd4; --glow:rgba(0,188,212,.18); }
.animal-card.ac2.inprogress .ac-count { color:#00e5ff; background:rgba(0,188,212,.1); border-color:rgba(0,188,212,.35); }
.animal-card.ac2.is-completed { --ring:#4CAF50; --glow:rgba(76,175,80,.25); border:1px solid rgba(76,175,80,.55) !important; background:linear-gradient(160deg,#16221a 0%,#0e1410 100%) !important; }
.animal-card.ac2.is-completed .ac-count { color:#7dde82; background:rgba(76,175,80,.14); border-color:rgba(76,175,80,.45); }
.animal-card.ac2 .completion-badge { top:10px !important; right:10px !important; z-index:3; }
`;
function injectCardStyles() {
    if (document.getElementById('animal-card-v2-styles')) return;
    const st = document.createElement('style');
    st.id = 'animal-card-v2-styles';
    st.textContent = CARD_V2_CSS;
    document.head.appendChild(st);
}

export function createCardElement(name, stats = { diamondsPercentage: 0, isCompleted: false }) {
    injectCardStyles();
    const card = document.createElement('div');
    const slug = slugify(name);
    
    // Define a classe base e a classe de conclusão se necessário
    card.className = `animal-card ac2 ${stats.isCompleted ? 'is-completed' : ''}`;
    card.dataset.slug = slug;

    // Estrutura profissional com suporte a badge de conclusão e normalização de imagem
    card.innerHTML = `
        <div class="completion-badge" style="${stats.isCompleted ? 'opacity: 1; transform: scale(1);' : 'display: none;'}">
            <i class="fa-solid fa-check"></i>
        </div>
        
        <div class="animal-icon-container">
            <div class="ac-ring-wrap">
                <img 
                    src="animais/${slug.replace(/-/g, '_')}.webp" 
                    alt="${name}" 
                    loading="lazy"
                    data-base="animais/${slug.replace(/-/g, '_')}"
                >
            </div>
        </div>
        
        <div class="info${name.length > 16 ? ' ac-long' : ''}">${name}</div>
        
        <span class="ac-count"></span>

        <div class="progress-container">
            <div class="progress-bar" style="width: ${stats.diamondsPercentage}%"></div>
        </div>
    `;

    // Fallback de imagem: .webp -> .png -> placeholder.webp -> placeholder.png
    const img = card.querySelector('img');
    if (img) {
        const chain = [`${img.dataset.base}.png`, 'animais/placeholder.webp', 'animais/placeholder.png'];
        let step = 0;
        img.addEventListener('error', () => {
            if (step < chain.length) img.src = chain[step++];
        });
    }

    // Anel de progresso: acompanha a largura da barra antiga (preenchida por updateCardAppearance),
    // então funciona mesmo sem alterar o detailView.js
    const bar = card.querySelector('.progress-bar');
    if (bar && typeof MutationObserver !== 'undefined') {
        const sync = () => {
            const w = parseFloat(bar.style.width);
            if (!isNaN(w)) card.style.setProperty('--pct', Math.max(0, Math.min(100, w)));
        };
        new MutationObserver(sync).observe(bar, { attributes: true, attributeFilter: ['style'] });
        sync();
    }

    return card;
}
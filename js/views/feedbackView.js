// Arquivo: js/views/feedbackView.js
// Aba "Feedback": o usuário relata erros, sugere melhorias e anexa prints (as imagens ficam 7 dias e somem sozinhas).
// Se o seu ID estiver em ADMIN_UIDS (feedbackService.js), aparece também a "Caixa de entrada" com tudo que chegou.
import { currentUser } from '../main.js';
import { showCustomAlert } from '../auth.js';
import { TYPES, STATUS, MAX_IMAGES, MAX_TEXT, IMG_DAYS, isAdmin, shrinkImage, sendFeedback, myFeedback, inbox, attachments, setStatus, removeFeedback, purgeExpired, ms } from '../services/feedbackService.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = (ts) => { const t = ms(ts); return t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'agora'; };
const COOLDOWN_MS = 45000;

function injectStyles() {
    if (document.getElementById('fb-styles')) return;
    const st = document.createElement('style'); st.id = 'fb-styles';
    st.textContent = `
    .fb-wrap{max-width:900px;margin:0 auto;padding:0 14px 40px;color:#e6eef2}
    .fb-tabs{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap}
    .fb-tab{cursor:pointer;padding:9px 16px;border-radius:10px;background:#12181d;border:1px solid #2a3239;color:#9fb3bd;font-weight:700;font-size:.85rem}
    .fb-tab.on{background:rgba(0,188,212,.15);border-color:var(--primary-color,#00bcd4);color:#fff}
    .fb-card{background:#12181d;border:1px solid #2a3239;border-radius:14px;padding:16px;margin-bottom:14px}
    .fb-card h3{margin:0 0 4px;font-size:1rem;letter-spacing:.04em;color:var(--primary-color,#00bcd4)}
    .fb-sub{color:#8ea0aa;font-size:.8rem;margin:0 0 12px}
    .fb-types{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
    .fb-type{cursor:pointer;padding:8px 12px;border-radius:999px;border:1px solid #2a3239;background:#0e1216;color:#cfd8dc;font-size:.82rem;display:flex;gap:7px;align-items:center}
    .fb-type.on{border-color:var(--c);background:color-mix(in srgb,var(--c) 18%,#0e1216);color:#fff}
    .fb-in{width:100%;box-sizing:border-box;background:#0e1216;color:#fff;border:1px solid #2a3239;border-radius:10px;padding:10px 12px;font:inherit;font-size:.9rem;margin-bottom:10px}
    textarea.fb-in{min-height:130px;resize:vertical}
    .fb-drop{border:1px dashed #3a4650;border-radius:12px;padding:12px;background:#0e1216}
    .fb-drop.over{border-color:var(--primary-color,#00bcd4);background:rgba(0,188,212,.08)}
    .fb-thumbs{display:flex;gap:10px;flex-wrap:wrap;margin-top:10px}
    .fb-th{position:relative;width:110px;height:80px;border-radius:8px;overflow:hidden;border:1px solid #2a3239;background:#000}
    .fb-th img{width:100%;height:100%;object-fit:cover;display:block;cursor:zoom-in}
    .fb-th button{position:absolute;top:3px;right:3px;width:22px;height:22px;border-radius:50%;border:0;background:#000b;color:#fff;cursor:pointer}
    .fb-btn{cursor:pointer;padding:9px 16px;border-radius:10px;border:1px solid var(--primary-color,#00bcd4);background:rgba(0,188,212,.15);color:#fff;font-weight:700;font-size:.85rem}
    .fb-btn:hover{background:var(--primary-color,#00bcd4);color:#001418}
    .fb-btn.sec{border-color:#3a4650;background:#0e1216;color:#cfd8dc}
    .fb-btn:disabled{opacity:.5;cursor:default}
    .fb-note{font-size:.74rem;color:#7d8f99;margin-top:8px;line-height:1.4}
    .fb-item{border:1px solid #2a3239;border-left:4px solid var(--c,#555);border-radius:10px;padding:12px;margin-bottom:10px;background:#0e1216}
    .fb-item .top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:.74rem;color:#8ea0aa;margin-bottom:6px}
    .fb-item .ttl{font-weight:700;color:#fff;font-size:.95rem;margin-bottom:4px}
    .fb-item .txt{white-space:pre-wrap;font-size:.86rem;color:#cfd8dc;line-height:1.45}
    .fb-chip{padding:2px 9px;border-radius:999px;font-size:.7rem;font-weight:700;background:#1d252b;color:#cfd8dc}
    .fb-chip.novo{background:rgba(255,193,7,.18);color:#ffd740}.fb-chip.resolvido{background:rgba(76,175,80,.2);color:#81c784}
    .fb-act{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
    .fb-act button{cursor:pointer;padding:5px 10px;border-radius:8px;border:1px solid #3a4650;background:#12181d;color:#cfd8dc;font-size:.75rem}
    .fb-empty{color:#7d8f99;font-size:.85rem;padding:18px;text-align:center}`;
    document.head.appendChild(st);
}

function viewImage(src) {
    const w = document.createElement('div');
    w.style.cssText = 'position:fixed;inset:0;z-index:100000;background:#000d;display:flex;align-items:center;justify-content:center;cursor:zoom-out;padding:20px';
    w.innerHTML = `<img src="${src}" style="max-width:96vw;max-height:94vh;border-radius:8px">`;
    w.onclick = () => w.remove(); document.body.appendChild(w);
}

export function renderFeedbackView(container) {
    injectStyles();
    container.innerHTML = '';
    const user = currentUser;
    const admin = isAdmin(user);
    if (admin) purgeExpired().catch(() => {});      // limpeza das imagens com mais de 7 dias
    const wrap = document.createElement('div'); wrap.className = 'fb-wrap';
    wrap.innerHTML = `<div class="fb-tabs">
        <button class="fb-tab" data-t="send"><i class="fa-solid fa-paper-plane"></i> Enviar feedback</button>
        <button class="fb-tab" data-t="mine"><i class="fa-solid fa-clock-rotate-left"></i> Meus envios</button>
        ${admin ? '<button class="fb-tab" data-t="inbox"><i class="fa-solid fa-inbox"></i> Caixa de entrada</button>' : ''}
      </div><div id="fb-body"></div>`;
    container.appendChild(wrap);
    const body = wrap.querySelector('#fb-body');
    const show = (t) => {
        wrap.querySelectorAll('.fb-tab').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
        body.innerHTML = '';
        if (t === 'send') renderForm(body, user, () => show('mine'));
        else if (t === 'mine') renderList(body, user, false);
        else renderList(body, user, true);
    };
    wrap.querySelectorAll('.fb-tab').forEach((b) => { b.onclick = () => show(b.dataset.t); });
    show('send');
}

function renderForm(body, user, onSent) {
    let type = 'bug'; const imgs = [];
    const card = document.createElement('div'); card.className = 'fb-card';
    card.innerHTML = `
      <h3><i class="fa-solid fa-comments"></i> Conte o que aconteceu</h3>
      <p class="fb-sub">Achou um erro, tem uma ideia ou ficou com dúvida? Escreva aqui. Quanto mais detalhes (reserva, animal, o que você clicou), mais fácil de resolver.</p>
      <div class="fb-types">${Object.entries(TYPES).map(([k, v]) => `<button type="button" class="fb-type" data-k="${k}" style="--c:${v.color}"><i class="fa-solid ${v.icon}" style="color:${v.color}"></i>${v.label}</button>`).join('')}</div>
      <input class="fb-in" id="fb-title" maxlength="90" placeholder="Resumo curto (ex.: overlay some quando troco de reserva)">
      <textarea class="fb-in" id="fb-text" maxlength="${MAX_TEXT}" placeholder="Descreva o que aconteceu e o que você esperava que acontecesse..."></textarea>
      <div class="fb-drop" id="fb-drop">
        <button type="button" class="fb-btn sec" id="fb-add"><i class="fa-solid fa-image"></i> Anexar imagens</button>
        <span class="fb-note" style="margin-left:8px">até ${MAX_IMAGES} · também dá para arrastar para cá ou colar (Ctrl+V)</span>
        <input type="file" id="fb-file" accept="image/*" multiple hidden>
        <div class="fb-thumbs" id="fb-thumbs"></div>
      </div>
      <div style="margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <button type="button" class="fb-btn" id="fb-send"><i class="fa-solid fa-paper-plane"></i> Enviar</button><span class="fb-note" id="fb-msg"></span>
      </div>
      <p class="fb-note">As imagens são reduzidas automaticamente e <b>apagadas sozinhas após ${IMG_DAYS} dias</b>. Não envie senhas nem dados pessoais nos prints.</p>
      <p class="fb-note">Seu ID (para o administrador): <code style="user-select:all">${esc(user ? user.uid : '—')}</code></p>`;
    body.appendChild(card);
    const $ = (s) => card.querySelector(s);
    card.querySelectorAll('.fb-type').forEach((b) => { b.onclick = () => { type = b.dataset.k; card.querySelectorAll('.fb-type').forEach((x) => x.classList.toggle('on', x === b)); }; });
    card.querySelector('.fb-type[data-k="bug"]').classList.add('on');
    const msg = (t, bad) => { const m = $('#fb-msg'); m.textContent = t; m.style.color = bad ? '#ff8a80' : '#9fb3bd'; };

    const drawThumbs = () => {
        const box = $('#fb-thumbs'); box.innerHTML = '';
        imgs.forEach((src, i) => {
            const d = document.createElement('div'); d.className = 'fb-th';
            d.innerHTML = `<img src="${src}"><button type="button" title="Remover">×</button>`;
            d.querySelector('img').onclick = () => viewImage(src);
            d.querySelector('button').onclick = () => { imgs.splice(i, 1); drawThumbs(); };
            box.appendChild(d);
        });
    };
    const addFiles = async (files) => {
        for (const f of [...files]) {
            if (imgs.length >= MAX_IMAGES) { msg(`No máximo ${MAX_IMAGES} imagens.`, true); break; }
            if (!/^image\//.test(f.type)) continue;
            try { imgs.push(await shrinkImage(f)); msg(''); } catch (e) { msg(e.message, true); }
        }
        drawThumbs();
    };
    $('#fb-add').onclick = () => $('#fb-file').click();
    $('#fb-file').onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
    const drop = $('#fb-drop');
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });
    const onPaste = (e) => {
        if (!document.body.contains(card)) { document.removeEventListener('paste', onPaste); return; }
        const files = [...(e.clipboardData ? e.clipboardData.files : [])];
        if (files.length) { e.preventDefault(); addFiles(files); }
    };
    document.addEventListener('paste', onPaste);

    $('#fb-send').onclick = async () => {
        const last = Number(localStorage.getItem('fbLast') || 0);
        if (Date.now() - last < COOLDOWN_MS) return msg('Aguarde alguns segundos antes de enviar outro.', true);
        const btn = $('#fb-send'); btn.disabled = true; msg('Enviando...');
        try {
            await sendFeedback(user, { type, title: $('#fb-title').value, text: $('#fb-text').value, images: imgs });
            try { localStorage.setItem('fbLast', String(Date.now())); } catch { /* sem armazenamento */ }
            await showCustomAlert('Recebi seu relato. Obrigado por ajudar a melhorar o app!', 'Enviado');
            onSent();
        } catch (e) {
            msg(e && e.code === 'permission-denied' ? 'Sem permissão: publique as regras do arquivo regras-firestore-feedback.txt no Firebase.' : (e.message || 'Não deu certo. Tente de novo.'), true);
            btn.disabled = false;
        }
    };
}

async function renderList(body, user, adminMode) {
    body.innerHTML = '<div class="fb-empty"><i class="fa-solid fa-spinner fa-spin"></i> Carregando...</div>';
    let list;
    try { list = adminMode ? await inbox() : await myFeedback(user); }
    catch (e) { body.innerHTML = `<div class="fb-empty">Não consegui carregar (${esc(e.code || e.message)}).</div>`; return; }
    body.innerHTML = '';
    if (!list.length) { body.innerHTML = `<div class="fb-empty">${adminMode ? 'Nenhum relato recebido ainda.' : 'Você ainda não enviou nada.'}</div>`; return; }
    list.forEach((f) => {
        const t = TYPES[f.type] || TYPES.bug;
        const it = document.createElement('div'); it.className = 'fb-item'; it.style.setProperty('--c', t.color);
        it.innerHTML = `<div class="top"><span class="fb-chip"><i class="fa-solid ${t.icon}" style="color:${t.color}"></i> ${t.label}</span>
            <span class="fb-chip ${esc(f.status)}">${esc(STATUS[f.status] || f.status)}</span>
            ${adminMode ? `<b style="color:#cfd8dc">${esc(f.nick)}</b>` : ''}<span>${when(f.createdAt)}</span>
            ${f.ctx ? `<span>${esc(f.ctx.app)} · ${esc(f.ctx.tela)}</span>` : ''}</div>
            ${f.title ? `<div class="ttl">${esc(f.title)}</div>` : ''}<div class="txt">${esc(f.text)}</div>
            <div class="fb-thumbs"></div>
            ${adminMode ? `<div class="fb-act"><button data-s="lido">Marcar visto</button><button data-s="resolvido">Resolvido</button><button data-s="novo">Reabrir</button><button data-d="1" style="color:#ff8a80">Excluir</button></div>` : ''}`;
        body.appendChild(it);
        if (f.imgs) {
            const box = it.querySelector('.fb-thumbs');
            attachments(f.id).then((arr) => {
                if (!arr.length) { box.innerHTML = '<span class="fb-note">As imagens deste relato já expiraram (ficam ' + IMG_DAYS + ' dias).</span>'; return; }
                arr.forEach((a) => { const d = document.createElement('div'); d.className = 'fb-th'; d.innerHTML = `<img src="${a.dataUrl}">`; d.querySelector('img').onclick = () => viewImage(a.dataUrl); box.appendChild(d); });
            }).catch(() => {});
        }
        if (adminMode) {
            it.querySelectorAll('[data-s]').forEach((b) => { b.onclick = async () => { await setStatus(f.id, b.dataset.s); f.status = b.dataset.s; const c = it.querySelector('.fb-chip:nth-child(2)'); c.className = 'fb-chip ' + f.status; c.textContent = STATUS[f.status]; }; });
            it.querySelector('[data-d]').onclick = async () => { if (await showCustomAlert('Excluir este relato e as imagens dele?', 'Excluir', true)) { await removeFeedback(f.id, f.imgs); it.remove(); } };
        }
    });
}

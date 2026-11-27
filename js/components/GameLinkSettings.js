// =================================================================
// CONFIGURAÇÕES > "Jogo (app de PC)": liga o álbum à pasta de save do theHunter.
// Só aparece dentro do app de PC (window.hunterDesktop). No navegador não renderiza nada.
// =================================================================
const desktop = () => (typeof window !== 'undefined' && window.hunterDesktop && window.hunterDesktop.gameSync ? window.hunterDesktop : null);

const ESTADOS = {
    watching:    { cor: '#00e676', texto: 'Conectado ao jogo — lendo o save' },
    'no-folder': { cor: '#ffb300', texto: 'Nenhuma pasta de save escolhida' },
    'no-engine': { cor: '#ff5252', texto: 'Leitor de save não encontrado (pasta engine do app)' },
    error:       { cor: '#ff5252', texto: 'Erro ao ler o save' },
    stopped:     { cor: '#ffb300', texto: 'Leitura parada' },
    idle:        { cor: '#9e9e9e', texto: 'Aguardando' },
};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** HTML do bloco (string vazia fora do app de PC). */
export function renderGameLinkGroup() {
    if (!desktop()) return '';
    return `
    <div class="settings-group" id="game-link-group">
        <h4><i class="fa-solid fa-gamepad"></i> Jogo (App de PC)</h4>

        <div class="setting-item">
            <div class="setting-label">
                <span class="setting-title">Status da leitura</span>
                <span class="setting-desc" id="game-link-folder">Pasta: —</span>
            </div>
            <div class="status-indicator" id="game-link-status"><span class="status-dot"></span> —</div>
        </div>

        <div class="setting-item">
            <div class="setting-label">
                <span class="setting-title">Pasta de save do jogo</span>
                <span class="setting-desc">Normalmente em Documentos\\Avalanche Studios\\COTW\\Saves. O álbum marca pelagens raras, diamantes, super raros e Great Ones dos troféus que você tem.</span>
            </div>
            <button id="game-link-choose" class="btn-action"><i class="fa-solid fa-folder-open"></i> Escolher pasta</button>
        </div>

        <div class="setting-item">
            <div class="setting-label">
                <span class="setting-title">Atualizar agora</span>
                <span class="setting-desc">Lê o save de novo e marca o que estiver faltando no álbum.</span>
            </div>
            <button id="game-link-rescan" class="btn-action"><i class="fa-solid fa-rotate"></i> Ler save</button>
        </div>

        <div class="setting-item">
            <div class="setting-label">
                <span class="setting-title">Desvincular</span>
                <span class="setting-desc">Para de ler o jogo e esquece a pasta. Suas marcações no álbum são mantidas.</span>
            </div>
            <button id="game-link-unlink" class="btn-action"><i class="fa-solid fa-link-slash"></i> Desvincular</button>
        </div>
    </div>`;
}

let unsubscribe = null;

function pintar(msg) {
    const st = document.getElementById('game-link-status');
    const fo = document.getElementById('game-link-folder');
    if (!st || !fo) { if (unsubscribe) { unsubscribe(); unsubscribe = null; } return; }   // saiu da tela de configurações
    const e = ESTADOS[msg?.state] || ESTADOS.idle;
    st.innerHTML = `<span class="status-dot" style="background:${e.cor};box-shadow:0 0 6px ${e.cor};"></span> ${esc(e.texto)}`;
    fo.textContent = 'Pasta: ' + (msg?.folder || 'nenhuma');
    fo.title = msg?.message || msg?.folder || '';
}

/** Liga os botões. Chame depois de inserir o HTML na tela. */
export function bindGameLinkSettings() {
    const d = desktop();
    if (!d || !document.getElementById('game-link-group')) return;
    const gs = d.gameSync;
    document.getElementById('game-link-choose').addEventListener('click', () => gs.chooseFolder());
    document.getElementById('game-link-rescan').addEventListener('click', () => gs.rescan ? gs.rescan() : gs.start());
    document.getElementById('game-link-unlink').addEventListener('click', () => gs.unlink && gs.unlink());
    if (unsubscribe) unsubscribe();
    unsubscribe = d.onGameStatus ? d.onGameStatus(pintar) : null;
    if (gs.status) gs.status().then(pintar).catch(() => {});
}

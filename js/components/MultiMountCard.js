// Card de uma montagem múltipla: imagem oficial do jogo, nome, preço, um "slot" por animal (colorido = já tem) e barra de progresso
export const ICON_TRIES = (slug) => [`animais/${slug}.webp`, `animais/${slug}.png`, `icon/${slug}.png`, 'icones/pata_icon.png'];

export function animalIcon(slug, cls = '') {
    const img = document.createElement('img');
    const tries = ICON_TRIES(slug); let i = 0;
    img.src = tries[0]; img.alt = ''; if (cls) img.className = cls;
    img.onerror = () => { i++; if (i < tries.length) img.src = tries[i]; else img.onerror = null; };
    return img;
}

export const money = (n) => '$ ' + Number(n || 0).toLocaleString('pt-BR');

/**
 * opts: { nameOf(slug), built: [{ts, lodgeName}], ready: bool, slotTitle(r) }
 */
export function createMultiMountCard(mount, status, onClick, opts = {}) {
    const reqs = status.fulfillmentRequirements;
    const met = reqs.filter(r => r.met).length, total = reqs.length;
    const missing = total - met;
    const built = (opts.built || []).length;
    const card = document.createElement('div');
    card.className = `mount-card mm-card ${status.isComplete ? 'completed' : (met > 0 ? 'partial' : 'empty')}${missing === 1 ? ' almost' : ''}${built ? ' built' : ''}`;
    card.onclick = onClick;

    // imagem oficial
    const pic = document.createElement('div'); pic.className = 'mm-pic';
    if (mount.img) {
        const im = document.createElement('img'); im.loading = 'lazy'; im.alt = mount.name; im.src = mount.img;
        im.onerror = () => { pic.classList.add('noimg'); im.remove(); };
        pic.appendChild(im);
    } else pic.classList.add('noimg');
    const badges = document.createElement('div'); badges.className = 'mm-pic-badges';
    if (built) badges.innerHTML += `<span class="mm-b built"><i class="fas fa-house-chimney"></i> Montada${built > 1 ? ' ×' + built : ''}</span>`;
    else if (status.isComplete) badges.innerHTML += '<span class="mm-b ready"><i class="fas fa-hammer"></i> Pronta p/ montar</span>';
    else if (missing === 1) badges.innerHTML += '<span class="mm-b almost"><i class="fas fa-fire"></i> Falta só 1</span>';
    if (mount.isNew) badges.innerHTML += '<span class="mm-b new"><i class="fas fa-star"></i> Novo</span>';
    if (opts.goal) badges.innerHTML += `<span class="mm-b goal" title="${opts.goal}">🎯 Meta</span>`;
    pic.appendChild(badges);
    if (mount.price) { const pr = document.createElement('span'); pr.className = 'mm-price'; pr.textContent = money(mount.price); pic.appendChild(pr); }
    card.appendChild(pic);

    const header = document.createElement('div');
    header.className = 'mount-card-header';
    const tt = document.createElement('div'); tt.className = 'mm-tt';
    tt.innerHTML = `<h3></h3><small></small>`;
    tt.querySelector('h3').textContent = mount.name;
    tt.querySelector('small').textContent = mount.en || '';
    header.appendChild(tt);
    const pill = document.createElement('span');
    pill.className = 'mount-progress';
    if (status.isComplete) { pill.style.color = 'var(--completed-color)'; pill.innerHTML = '<i class="fas fa-check"></i> Completa'; }
    else pill.textContent = `${met}/${total}`;
    header.appendChild(pill);
    card.appendChild(header);

    const slots = document.createElement('div');
    slots.className = 'mm-slots';
    reqs.forEach(r => {
        const slot = document.createElement('div');
        slot.className = 'mm-slot ' + (r.met ? 'met' : 'miss');
        slot.title = opts.slotTitle ? opts.slotTitle(r) : ((r.met ? 'Já tem: ' : 'Falta: ') + (opts.nameOf ? opts.nameOf(r.requirement.slug) : r.requirement.slug) + (r.requirement.gender === 'macho' ? ' (macho)' : ' (fêmea)'));
        slot.appendChild(animalIcon(r.requirement.slug));
        const g = document.createElement('i');
        g.className = 'fas ' + (r.requirement.gender === 'macho' ? 'fa-mars' : 'fa-venus') + ' mm-g';
        slot.appendChild(g);
        if (r.met) {
            const ck = document.createElement('i');
            ck.className = 'fas ' + (r.trophy && r.trophy.rank === 0 ? 'fa-gem mm-ck dia' : 'fa-check-circle mm-ck');
            slot.appendChild(ck);
        }
        slots.appendChild(slot);
    });
    card.appendChild(slots);

    const bar = document.createElement('div'); bar.className = 'mm-bar';
    bar.innerHTML = `<i style="width:${Math.round(met / Math.max(1, total) * 100)}%"></i>`;
    card.appendChild(bar);
    return card;
}

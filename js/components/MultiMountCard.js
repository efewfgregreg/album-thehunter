// Card de uma montagem múltipla: cabeçalho, barra de progresso e um "slot" por animal (colorido = já tem, apagado = falta)
export const ICON_TRIES = (slug) => [`animais/${slug}.webp`, `animais/${slug}.png`, `icon/${slug}.png`, 'icones/pata_icon.png'];

export function animalIcon(slug, cls = '') {
    const img = document.createElement('img');
    const tries = ICON_TRIES(slug); let i = 0;
    img.src = tries[0]; img.alt = ''; if (cls) img.className = cls;
    img.onerror = () => { i++; if (i < tries.length) img.src = tries[i]; else img.onerror = null; };
    return img;
}

export function createMultiMountCard(mount, status, onClick, opts = {}) {
    const reqs = status.fulfillmentRequirements;
    const met = reqs.filter(r => r.met).length, total = reqs.length;
    const missing = total - met;
    const card = document.createElement('div');
    card.className = `mount-card mm-card ${status.isComplete ? 'completed' : (met > 0 ? 'partial' : 'empty')}${missing === 1 ? ' almost' : ''}`;
    card.onclick = onClick;

    if (status.isComplete) {
        const banner = document.createElement('div');
        banner.className = 'mount-completed-banner';
        banner.innerHTML = '<i class="fas fa-crown"></i>';
        card.appendChild(banner);
    }

    const header = document.createElement('div');
    header.className = 'mount-card-header';
    const title = document.createElement('h3'); title.textContent = mount.name;
    header.appendChild(title);
    const pill = document.createElement('span');
    pill.className = 'mount-progress';
    if (status.isComplete) { pill.style.color = 'var(--completed-color)'; pill.innerHTML = '<i class="fas fa-check"></i> Completo'; }
    else pill.textContent = `${met}/${total}`;
    header.appendChild(pill);
    card.appendChild(header);

    const tags = document.createElement('div'); tags.className = 'mm-tags';
    if (mount.isNew) tags.innerHTML += '<span class="mm-tag mm-new"><i class="fas fa-star"></i> Novo</span>';
    if (!status.isComplete && missing === 1) tags.innerHTML += '<span class="mm-tag mm-almost"><i class="fas fa-fire"></i> Falta só 1</span>';
    tags.innerHTML += `<span class="mm-tag">${total} animais</span>`;
    card.appendChild(tags);

    const slots = document.createElement('div');
    slots.className = 'mm-slots';
    reqs.forEach(r => {
        const slot = document.createElement('div');
        slot.className = 'mm-slot ' + (r.met ? 'met' : 'miss');
        slot.title = (r.met ? 'Já tem: ' : 'Falta: ') + (opts.nameOf ? opts.nameOf(r.requirement.slug) : r.requirement.slug) + (r.requirement.gender === 'macho' ? ' (macho)' : ' (fêmea)');
        slot.appendChild(animalIcon(r.requirement.slug));
        const g = document.createElement('i');
        g.className = 'fas ' + (r.requirement.gender === 'macho' ? 'fa-mars' : 'fa-venus') + ' mm-g';
        slot.appendChild(g);
        if (r.met) { const ck = document.createElement('i'); ck.className = 'fas fa-check-circle mm-ck'; slot.appendChild(ck); }
        slots.appendChild(slot);
    });
    card.appendChild(slots);

    const bar = document.createElement('div'); bar.className = 'mm-bar';
    bar.innerHTML = `<i style="width:${Math.round(met / Math.max(1, total) * 100)}%"></i>`;
    card.appendChild(bar);
    return card;
}

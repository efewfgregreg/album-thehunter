import { showCustomAlert } from '../auth.js';
import { items, reservesData } from '../../data/gameData.js';
import { slugify } from '../utils.js';

/* ==========================================================================
   MAPA TÁTICO (ZoneManager) — versão com: mapa que enche a tela, zoom no cursor,
   toque (arrastar e pinça), desfazer/refazer, camadas, atalhos e PNG completo.
   ========================================================================== */

const TYPE_COLOR = { drink: '#00bcd4', feed: '#4caf50', rest: '#ff9800' };
const TYPE_LABEL = { drink: 'Bebida', feed: 'Comida', rest: 'Descanso' };

// Seleção (visível para o resto do app)
let selectedPinIndex = null, selectedTextIndex = null, selectedShapeIndex = null;
let activeToolMode = 'pan';
let ctl = null;                      // AbortController: derruba os ouvintes da tela anterior ao abrir de novo

export function setActiveToolMode(mode) {
    activeToolMode = mode;
    selectedPinIndex = null; selectedTextIndex = null; selectedShapeIndex = null;
}

// Camadas visíveis (lembra a escolha)
const LAYERS_KEY = 'hcMapLayers';
const layers = Object.assign({ pins: true, shapes: true, texts: true, drink: true, feed: true, rest: true },
    (() => { try { return JSON.parse(localStorage.getItem(LAYERS_KEY) || '{}'); } catch (e) { return {}; } })());
const saveLayers = () => { try { localStorage.setItem(LAYERS_KEY, JSON.stringify(layers)); } catch (e) {} };

function injectStyle() {
    if (document.getElementById('zm-extra-style')) return;
    const st = document.createElement('style'); st.id = 'zm-extra-style';
    st.textContent = `
    #zm-map-container { touch-action: none; user-select: none; -webkit-user-select: none; }
    .zm-pin, .zm-text-element, .zm-shape { touch-action: none; }
    .zm-toolbar { position: absolute; top: 12px; left: 12px; z-index: 600; display: flex; flex-direction: column; gap: 8px; max-width: calc(100% - 24px); }
    .zm-tb-row { display: flex; gap: 6px; flex-wrap: wrap; }
    .zm-tb-group { display: flex; gap: 4px; background: rgba(14,16,21,.9); border: 1px solid rgba(255,255,255,.12); border-radius: 10px; padding: 4px; backdrop-filter: blur(6px); }
    .zm-tb { width: 34px; height: 34px; border-radius: 7px; border: none; background: transparent; color: #cfd6dd; cursor: pointer; font-size: .9rem; display: flex; align-items: center; justify-content: center; position: relative; }
    .zm-tb:hover { background: rgba(255,255,255,.1); color: #fff; }
    .zm-tb:disabled { opacity: .3; cursor: default; background: transparent; }
    .zm-tb.on { background: var(--primary-color, #00bcd4); color: #00151a; }
    .zm-tb.off { opacity: .45; }
    .zm-tb[data-t="drink"].on { background: #00bcd4; } .zm-tb[data-t="feed"].on { background: #4caf50; color: #fff; } .zm-tb[data-t="rest"].on { background: #ff9800; }
    .zm-tb[data-tip]:hover::after { content: attr(data-tip); position: absolute; top: 40px; left: 0; background: #000; color: #fff; font-size: .7rem; padding: 4px 8px; border-radius: 5px; white-space: nowrap; pointer-events: none; z-index: 5; }
    .zm-zoom-label { align-self: center; font-size: .7rem; color: #8b94a0; padding: 0 6px; min-width: 40px; text-align: center; }
    .zm-hint { position: absolute; bottom: 14px; left: 50%; transform: translateX(-50%); background: rgba(14,16,21,.92); color: #fff; border: 1px solid rgba(255,255,255,.15); border-radius: 99px; padding: 7px 16px; font-size: .78rem; z-index: 700; opacity: 0; transition: opacity .25s; pointer-events: none; }
    .zm-hint.show { opacity: 1; }
    `;
    document.head.appendChild(st);
}

export function renderZoneManager(container, session, isOpen, onUpdate, customMapUrl = null, onPinSelect = null, onTextSelect = null, onShapeSelect = null) {
    if (!session) return;
    if (!session.zones) session.zones = [];
    if (!session.texts) session.texts = [];
    if (!session.shapes) session.shapes = [];
    if (ctl) ctl.abort();
    ctl = new AbortController();
    const signal = ctl.signal;
    selectedPinIndex = null; selectedTextIndex = null; selectedShapeIndex = null;
    injectStyle();

    // 1. PREPARAÇÃO
    const reserveObj = reservesData[session.reserveKey];
    const formatFilename = (text) => text ? text.toLowerCase().replace(/[\s-]/g, '_') : '';
    const reserveName = reserveObj ? reserveObj.name : session.reserveKey;
    const mapSrc = customMapUrl ? customMapUrl : `mapas/${formatFilename(reserveName)}_mapa.jpg`;

    // 2. ESTRUTURA
    container.innerHTML = `
        <div class="tactical-map-wrapper" id="zm-wrapper">
            <div class="zm-map-container" id="zm-map-container" style="overflow: hidden; position: relative; width: 100%; height: 100%; cursor: grab;">
                <div class="zm-map-content" id="zm-map-content" style="position: absolute; top: 0; left: 0; transform-origin: 0 0; display: block; width: fit-content; height: fit-content;">
                    <img src="${mapSrc}" class="zm-map-img" id="zm-map-img" draggable="false" style="display: block; max-width: none;">
                    <svg class="zm-draw-layer" id="zm-draw-layer" viewBox="0 0 100 100" preserveAspectRatio="none"
                         style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; z-index: 50;"></svg>
                    <div class="zm-pins-layer" id="zm-pins-layer" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 100;"></div>
                    <div class="zm-text-layer" id="zm-text-layer" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 150;"></div>
                </div>
            </div>
            <div class="zm-tooltip" id="zm-tooltip"></div>
            <div class="zm-toolbar">
                <div class="zm-tb-row">
                    <div class="zm-tb-group">
                        <button class="zm-tb" id="zm-undo" data-tip="Desfazer (Ctrl+Z)"><i class="fas fa-rotate-left"></i></button>
                        <button class="zm-tb" id="zm-redo" data-tip="Refazer (Ctrl+Y)"><i class="fas fa-rotate-right"></i></button>
                    </div>
                    <div class="zm-tb-group">
                        <button class="zm-tb" id="zm-fit" data-tip="Ajustar à tela (0)"><i class="fas fa-expand"></i></button>
                        <span class="zm-zoom-label" id="zm-zoom-label">100%</span>
                    </div>
                </div>
                <div class="zm-tb-row">
                    <div class="zm-tb-group">
                        <button class="zm-tb" data-layer="pins" data-tip="Mostrar/ocultar pinos"><i class="fas fa-location-dot"></i></button>
                        <button class="zm-tb" data-layer="shapes" data-tip="Mostrar/ocultar formas"><i class="fas fa-shapes"></i></button>
                        <button class="zm-tb" data-layer="texts" data-tip="Mostrar/ocultar textos"><i class="fas fa-font"></i></button>
                    </div>
                    <div class="zm-tb-group">
                        <button class="zm-tb" data-layer="drink" data-t="drink" data-tip="Pinos de bebida"><i class="fas fa-tint"></i></button>
                        <button class="zm-tb" data-layer="feed" data-t="feed" data-tip="Pinos de comida"><i class="fas fa-leaf"></i></button>
                        <button class="zm-tb" data-layer="rest" data-t="rest" data-tip="Pinos de descanso"><i class="fas fa-bed"></i></button>
                    </div>
                </div>
            </div>
            <div class="zm-hint" id="zm-hint"></div>
            <div class="map-zoom-controls" style="z-index: 500;">
                <button class="zoom-btn" id="btn-zoom-in"><i class="fas fa-plus"></i></button>
                <button class="zoom-btn" id="btn-zoom-out"><i class="fas fa-minus"></i></button>
            </div>
        </div>`;

    const wrapper = container.querySelector('#zm-wrapper');
    const mapContainer = wrapper.querySelector('#zm-map-container');
    const mapContent = wrapper.querySelector('#zm-map-content');
    const imgElement = wrapper.querySelector('#zm-map-img');
    const pinsLayer = wrapper.querySelector('#zm-pins-layer');
    const textLayer = wrapper.querySelector('#zm-text-layer');
    const shapesLayer = wrapper.querySelector('#zm-draw-layer');
    const hintEl = wrapper.querySelector('#zm-hint');
    const zoomLabel = wrapper.querySelector('#zm-zoom-label');

    const view = { s: 1, x: 0, y: 0, fit: 1, moved: false };
    let hintT = null;
    const hint = (msg) => { hintEl.textContent = msg; hintEl.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => hintEl.classList.remove('show'), 2200); };
    const notify = () => document.dispatchEvent(new CustomEvent('zm-changed'));

    // ---------- HISTÓRICO (desfazer / refazer)
    const snap = () => JSON.stringify({ z: session.zones, t: session.texts, s: session.shapes });
    let hist = [snap()], hi = 0, commitT = null;
    const syncHistBtns = () => { wrapper.querySelector('#zm-undo').disabled = hi <= 0; wrapper.querySelector('#zm-redo').disabled = hi >= hist.length - 1; };
    const commit = () => {
        const cur = snap(); if (cur === hist[hi]) return;
        hist = hist.slice(0, hi + 1); hist.push(cur); if (hist.length > 80) hist.shift(); hi = hist.length - 1; syncHistBtns();
    };
    const restore = (i) => {
        hi = i; const o = JSON.parse(hist[hi]);
        session.zones = o.z; session.texts = o.t; session.shapes = o.s;
        clearSel(); renderAll(); if (onUpdate) onUpdate(); syncHistBtns();
    };
    const undo = () => { if (hi > 0) { restore(hi - 1); hint('Desfeito'); } };
    const redo = () => { if (hi < hist.length - 1) { restore(hi + 1); hint('Refeito'); } };
    wrapper.querySelector('#zm-undo').onclick = undo;
    wrapper.querySelector('#zm-redo').onclick = redo;

    const clearSel = () => {
        selectedPinIndex = null; selectedTextIndex = null; selectedShapeIndex = null;
        if (typeof onPinSelect === 'function') onPinSelect(null, null);
    };

    // ---------- VISÃO (zoom / mover / ajustar)
    const apply = () => {
        mapContent.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.s})`;
        zoomLabel.textContent = Math.round(view.s / (view.fit || 1) * 100) + '%';
    };
    const doFit = () => {
        const w = imgElement.naturalWidth, h = imgElement.naturalHeight; if (!w || !h) return;
        const cw = mapContainer.clientWidth, ch = mapContainer.clientHeight; if (!cw || !ch) return;
        view.fit = Math.min(cw / w, ch / h);                      // enche a tela (também amplia mapas pequenos)
        view.s = view.fit; view.x = (cw - w * view.s) / 2; view.y = (ch - h * view.s) / 2; view.moved = false; apply();
    };
    const minS = () => (view.fit || 1) * 0.4, maxS = () => Math.max(8, (view.fit || 1) * 8);
    const zoomAt = (factor, cx, cy) => {
        const s2 = Math.max(minS(), Math.min(maxS(), view.s * factor)), k = s2 / view.s;
        view.x = cx - (cx - view.x) * k; view.y = cy - (cy - view.y) * k; view.s = s2; view.moved = true; apply();
    };
    const zoomCenter = (f) => zoomAt(f, mapContainer.clientWidth / 2, mapContainer.clientHeight / 2);
    wrapper.querySelector('#btn-zoom-in').onclick = () => zoomCenter(1.25);
    wrapper.querySelector('#btn-zoom-out').onclick = () => zoomCenter(1 / 1.25);
    wrapper.querySelector('#zm-fit').onclick = doFit;
    mapContainer.addEventListener('wheel', (e) => {
        e.preventDefault();
        const r = mapContainer.getBoundingClientRect();
        zoomAt(e.deltaY > 0 ? 1 / 1.15 : 1.15, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false, signal });
    mapContainer.addEventListener('dblclick', (e) => {
        if (e.target.closest('.zm-pin') || e.target.closest('.zm-text-element') || e.target.closest('.zm-shape')) return;
        const r = mapContainer.getBoundingClientRect(); zoomAt(1.8, e.clientX - r.left, e.clientY - r.top);
    }, { signal });
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!view.moved) doFit(); }); ro.observe(mapContainer); signal.addEventListener('abort', () => ro.disconnect()); }

    const toPct = (clientX, clientY) => {
        const rect = mapContent.getBoundingClientRect();
        return { x: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)), y: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)) };
    };

    // ---------- RENDER
    const sel = {
        pin: (i) => { selectedTextIndex = null; selectedShapeIndex = null; selectedPinIndex = i; renderAll(); if (typeof onPinSelect === 'function') onPinSelect(i, session.zones[i]); },
        text: (i) => { selectedPinIndex = null; selectedShapeIndex = null; selectedTextIndex = i; renderAll(); if (typeof onTextSelect === 'function') onTextSelect(i, session.texts[i]); },
        shape: (i) => { selectedPinIndex = null; selectedTextIndex = null; selectedShapeIndex = i; renderAll(); if (typeof onShapeSelect === 'function') onShapeSelect(i, session.shapes[i]); },
    };
    let drag = null;       // { type, index, moved }
    const startDrag = (e, type, index) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.stopPropagation(); e.preventDefault();
        drag = { type, index, moved: false, sx: e.clientX, sy: e.clientY };
        sel[type](index);
    };

    const renderPins = () => {
        pinsLayer.innerHTML = '';
        if (!layers.pins) return;
        session.zones.forEach((zone, index) => {
            const zType = zone.type || 'drink';
            if (layers[zType] === false) return;
            const zPrio = zone.priority || 'main';
            const pin = document.createElement('div');
            pin.className = `zm-pin type-${zType} prio-${zPrio}`;
            if (index === selectedPinIndex) pin.classList.add('selected');
            pin.style.position = 'absolute'; pin.style.left = `${zone.x}%`; pin.style.top = `${zone.y}%`;
            pin.style.pointerEvents = 'auto';
            pin.style.setProperty('--pin-scale', parseFloat(zone.scale) || 1.0);
            const iconClass = zType === 'feed' ? 'fa-leaf' : (zType === 'rest' ? 'fa-bed' : 'fa-tint');
            const typeLabel = zType === 'drink' ? 'Zona de Bebida' : (zType === 'feed' ? 'Comida' : 'Descanso');
            const prioLabel = zPrio === 'main' ? 'Principal' : 'Secundária';
            const herdLabel = zone.herdType === 'solo' ? 'Solo' : (zone.herdType === 'casal' ? 'Casal' : 'Rebanho');
            const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
            pin.innerHTML = `
                <div class="pin-head"><i class="fas ${iconClass}"></i></div>
                <div class="zm-pin-label">${esc(zone.name)}</div>
                <div class="pin-info">
                    <div class="pi-header"><span class="pi-type">${typeLabel}</span><span class="pi-badge ${zPrio}">${prioLabel}</span></div>
                    <div class="pi-body">
                        <div style="font-size:0.8rem; color:#ccc; display:flex; justify-content:space-between;"><span>${herdLabel}</span>${zone.time ? `<span style="color:#ffd700;">${esc(zone.time)}</span>` : ''}</div>
                        <div class="pi-stats-grid"><div class="pi-stat-box male"><i class="fas fa-mars"></i> ${zone.males || 0}</div><div class="pi-stat-box female"><i class="fas fa-venus"></i> ${zone.females || 0}</div></div>
                        ${zone.notes ? `<div style="font-size:.72rem;color:#9fb3bd;margin-top:6px;max-width:200px;white-space:normal">${esc(zone.notes).slice(0, 140)}</div>` : ''}
                    </div>
                </div>`;
            pin.addEventListener('pointerdown', (e) => startDrag(e, 'pin', index));
            pinsLayer.appendChild(pin);
        });
    };

    const renderShapes = () => {
        shapesLayer.innerHTML = '';
        if (!layers.shapes) return;
        session.shapes.forEach((shape, index) => {
            if (shape.x === undefined || shape.y === undefined) return;
            let el; const NS = 'http://www.w3.org/2000/svg';
            const color = shape.color || '#ffa500', size = (parseFloat(shape.scale) || 3) * 1.5, thickness = parseFloat(shape.strokeWidth) || 0.2;
            if (shape.type === 'circle') { el = document.createElementNS(NS, 'circle'); el.setAttribute('cx', shape.x); el.setAttribute('cy', shape.y); el.setAttribute('r', size / 2); }
            else if (shape.type === 'square') { el = document.createElementNS(NS, 'rect'); el.setAttribute('x', shape.x - size / 2); el.setAttribute('y', shape.y - size / 2); el.setAttribute('width', size); el.setAttribute('height', size); }
            else if (shape.type === 'triangle') { el = document.createElementNS(NS, 'polygon'); const h = size * (Math.sqrt(3) / 2); el.setAttribute('points', `${shape.x},${shape.y - h / 2} ${shape.x - size / 2},${shape.y + h / 2} ${shape.x + size / 2},${shape.y + h / 2}`); }
            else { el = document.createElementNS(NS, 'path'); const s2 = size / 2; el.setAttribute('d', `M ${shape.x - s2} ${shape.y - s2} L ${shape.x + s2} ${shape.y + s2} M ${shape.x - s2} ${shape.y + s2} L ${shape.x + s2} ${shape.y - s2}`); }
            el.setAttribute('fill', 'none'); el.setAttribute('stroke', color); el.setAttribute('stroke-width', thickness); el.setAttribute('class', 'zm-shape');
            el.style.pointerEvents = 'auto';
            if (index === selectedShapeIndex) el.classList.add('selected');
            el.addEventListener('pointerdown', (e) => startDrag(e, 'shape', index));
            shapesLayer.appendChild(el);
        });
    };

    const renderTexts = () => {
        textLayer.innerHTML = '';
        if (!layers.texts) return;
        session.texts.forEach((txt, index) => {
            const el = document.createElement('div');
            el.className = 'zm-text-element'; if (index === selectedTextIndex) el.classList.add('selected');
            el.textContent = txt.content || 'Novo Texto';
            el.style.position = 'absolute'; el.style.left = `${txt.x}%`; el.style.top = `${txt.y}%`;
            el.style.color = txt.color || '#ffffff'; el.style.fontSize = `${txt.fontSize || 16}px`; el.style.pointerEvents = 'auto';
            el.addEventListener('pointerdown', (e) => startDrag(e, 'text', index));
            textLayer.appendChild(el);
        });
    };

    const renderAll = () => { renderPins(); renderShapes(); renderTexts(); notify(); };

    // ---------- CAMADAS
    const syncLayerBtns = () => wrapper.querySelectorAll('[data-layer]').forEach((b) => {
        const on = layers[b.dataset.layer] !== false; b.classList.toggle('on', on); b.classList.toggle('off', !on);
    });
    wrapper.querySelectorAll('[data-layer]').forEach((b) => b.onclick = () => { layers[b.dataset.layer] = layers[b.dataset.layer] === false; saveLayers(); syncLayerBtns(); renderAll(); });
    syncLayerBtns();

    // ---------- PONTEIROS (mouse + toque + pinça)
    const pts = new Map(); let pan = null, pinch = null, lp = null;
    mapContainer.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.zm-pin') || e.target.closest('.zm-text-element') || e.target.closest('.zm-shape')) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        mapContainer.setPointerCapture?.(e.pointerId);
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.size === 1) {
            pan = { sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false };
            mapContainer.style.cursor = 'grabbing';
            if (e.pointerType !== 'mouse') {           // toque longo = novo pino
                clearTimeout(lp); const px = e.clientX, py = e.clientY;
                lp = setTimeout(() => { if (pan && !pan.moved && pts.size === 1) { pan = null; createPin(toPct(px, py)); navigator.vibrate?.(30); } }, 650);
            }
        } else if (pts.size === 2) {
            clearTimeout(lp); pan = null;
            const [a, b] = [...pts.values()], r = mapContainer.getBoundingClientRect();
            const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
            pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, s0: view.s, wx: (mx - view.x) / view.s, wy: (my - view.y) / view.s };
        }
    }, { signal });

    window.addEventListener('pointermove', (e) => {
        if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && pts.size >= 2) {
            const [a, b] = [...pts.values()], r = mapContainer.getBoundingClientRect();
            const s2 = Math.max(minS(), Math.min(maxS(), pinch.s0 * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0)));
            const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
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
            const p = toPct(e.clientX, e.clientY);
            if (drag.type === 'pin') { session.zones[drag.index].x = p.x; session.zones[drag.index].y = p.y; renderPins(); }
            else if (drag.type === 'text') { session.texts[drag.index].x = p.x; session.texts[drag.index].y = p.y; renderTexts(); }
            else { session.shapes[drag.index].x = p.x; session.shapes[drag.index].y = p.y; renderShapes(); }
        }
    }, { signal });

    const endPtr = (e) => {
        pts.delete(e.pointerId); clearTimeout(lp);
        if (pts.size < 2) pinch = null;
        if (pts.size === 0) { pan = null; mapContainer.style.cursor = 'grab'; }
        if (drag) { const d = drag; drag = null; if (d.moved) { commit(); if (onUpdate) onUpdate(); notify(); } }
    };
    window.addEventListener('pointerup', endPtr, { signal });
    window.addEventListener('pointercancel', endPtr, { signal });

    // ---------- CRIAR
    const createPin = (p) => {
        session.zones.push({ id: Date.now(), type: 'drink', x: p.x, y: p.y, priority: 'main', scale: 1 });
        commit(); if (onUpdate) onUpdate(); sel.pin(session.zones.length - 1);
    };
    const centerPct = () => { const r = mapContainer.getBoundingClientRect(); return toPct(r.left + r.width / 2, r.top + r.height / 2); };
    mapContainer.addEventListener('contextmenu', (e) => { e.preventDefault(); if (e.pointerType === 'touch') return; createPin(toPct(e.clientX, e.clientY)); }, { signal });
    document.addEventListener('zm-create-pin', () => createPin(centerPct()), { signal });
    document.addEventListener('zm-create-text', () => {
        const p = centerPct(); session.texts.push({ id: Date.now(), x: p.x, y: p.y, content: 'NOVO TEXTO', color: '#ffffff', fontSize: 24 });
        commit(); if (onUpdate) onUpdate(); sel.text(session.texts.length - 1);
    }, { signal });
    document.addEventListener('zm-create-shape', () => {
        const p = centerPct(); session.shapes.push({ id: Date.now(), type: 'circle', x: p.x, y: p.y, scale: 5, color: '#ffa500', strokeWidth: 0.2 });
        commit(); if (onUpdate) onUpdate(); sel.shape(session.shapes.length - 1);
    }, { signal });

    // alterações feitas pela barra lateral / importação
    let chT = null;
    const clampSel = () => {
        if (selectedPinIndex !== null && !session.zones[selectedPinIndex]) selectedPinIndex = null;
        if (selectedTextIndex !== null && !session.texts[selectedTextIndex]) selectedTextIndex = null;
        if (selectedShapeIndex !== null && !session.shapes[selectedShapeIndex]) selectedShapeIndex = null;
    };
    document.addEventListener('map-data-changed', () => { clampSel(); renderAll(); clearTimeout(chT); chT = setTimeout(commit, 500); }, { signal });
    document.addEventListener('zm-update-view', () => { selectedPinIndex = selectedTextIndex = selectedShapeIndex = null; renderAll(); commit(); }, { signal });
    document.addEventListener('zm-focus', (e) => {
        const { type, index } = e.detail || {};
        const o = type === 'pin' ? session.zones[index] : type === 'text' ? session.texts[index] : session.shapes[index];
        if (!o) return;
        if (type === 'pin' && layers[o.type || 'drink'] === false) { layers[o.type || 'drink'] = true; syncLayerBtns(); }
        layers[type === 'pin' ? 'pins' : type === 'text' ? 'texts' : 'shapes'] = true; syncLayerBtns();
        const w = imgElement.naturalWidth, h = imgElement.naturalHeight, s2 = Math.max(view.s, view.fit * 2.2);
        view.s = Math.min(maxS(), s2);
        view.x = mapContainer.clientWidth / 2 - (o.x / 100) * w * view.s; view.y = mapContainer.clientHeight / 2 - (o.y / 100) * h * view.s; view.moved = true; apply();
        sel[type](index);
    }, { signal });

    // ---------- TECLADO
    window.addEventListener('keydown', async (e) => {
        if (!wrapper.isConnected) return;
        const t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
        const k = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
        else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); }
        else if (k === '0') doFit();
        else if (k === '+' || k === '=') zoomCenter(1.25);
        else if (k === '-' || k === '_') zoomCenter(1 / 1.25);
        else if (k === 'escape') { clearSel(); selectedPinIndex = selectedTextIndex = selectedShapeIndex = null; renderAll(); }
        else if (k === 'delete' || k === 'backspace') {
            const list = selectedPinIndex !== null ? session.zones : selectedTextIndex !== null ? session.texts : selectedShapeIndex !== null ? session.shapes : null;
            const idx = selectedPinIndex ?? selectedTextIndex ?? selectedShapeIndex;
            if (!list) return;
            e.preventDefault();
            if (await showCustomAlert('Excluir este item?', 'Excluir', true)) { list.splice(idx, 1); clearSel(); selectedPinIndex = selectedTextIndex = selectedShapeIndex = null; commit(); if (onUpdate) onUpdate(); renderAll(); hint('Excluído (Ctrl+Z desfaz)'); }
        }
        else if (k === 'p') createPin(centerPct());
    }, { signal });

    // ---------- CARREGAMENTO
    const start = () => { doFit(); renderAll(); syncHistBtns(); };
    imgElement.onload = () => {
        mapContent.style.width = `${imgElement.naturalWidth}px`; mapContent.style.height = `${imgElement.naturalHeight}px`;
        start();
        requestAnimationFrame(() => { if (!view.moved) doFit(); });
    };
    if (imgElement.complete && imgElement.naturalWidth) imgElement.onload();
    syncHistBtns();
}

/* ==========================================================================
   SNAPSHOT (PNG) COMPLETO: mapa + formas (4 tipos) + pinos com ícone/prioridade + textos + título e legenda
   ========================================================================== */
export async function generateMapSnapshot(session, imgElement) {
    const imgW = imgElement.naturalWidth, imgH = imgElement.naturalHeight;
    const canvas = document.createElement('canvas'); canvas.width = imgW; canvas.height = imgH;
    const ctx = canvas.getContext('2d');
    const k = Math.max(0.8, imgW / 1600);
    ctx.drawImage(imgElement, 0, 0, imgW, imgH);

    // formas
    (session.shapes || []).forEach((sh) => {
        const x = (sh.x / 100) * imgW, y = (sh.y / 100) * imgH;
        const size = (parseFloat(sh.scale) || 3) * 1.5 * (imgW / 100);
        ctx.beginPath(); ctx.strokeStyle = sh.color || '#ffa500'; ctx.lineWidth = Math.max(2, (parseFloat(sh.strokeWidth) || 0.2) * (imgW / 100)); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        if (sh.type === 'circle') ctx.arc(x, y, size / 2, 0, Math.PI * 2);
        else if (sh.type === 'square') ctx.rect(x - size / 2, y - size / 2, size, size);
        else if (sh.type === 'triangle') { const h = size * (Math.sqrt(3) / 2); ctx.moveTo(x, y - h / 2); ctx.lineTo(x - size / 2, y + h / 2); ctx.lineTo(x + size / 2, y + h / 2); ctx.closePath(); }
        else { const s2 = size / 2; ctx.moveTo(x - s2, y - s2); ctx.lineTo(x + s2, y + s2); ctx.moveTo(x - s2, y + s2); ctx.lineTo(x + s2, y - s2); }
        ctx.stroke();
    });

    // pinos
    const glyph = (type, x, y, r) => {
        ctx.fillStyle = '#fff'; ctx.beginPath();
        if (type === 'feed') { ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI / 4); ctx.ellipse(0, 0, r * 0.62, r * 0.32, 0, 0, Math.PI * 2); ctx.restore(); ctx.fill(); }
        else if (type === 'rest') { ctx.arc(x, y, r * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.fillStyle = TYPE_COLOR.rest; ctx.arc(x + r * 0.3, y - r * 0.2, r * 0.42, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.moveTo(x, y - r * 0.55); ctx.bezierCurveTo(x + r * 0.55, y - r * 0.05, x + r * 0.42, y + r * 0.52, x, y + r * 0.52); ctx.bezierCurveTo(x - r * 0.42, y + r * 0.52, x - r * 0.55, y - r * 0.05, x, y - r * 0.55); ctx.fill(); }
    };
    (session.zones || []).forEach((z) => {
        const x = (z.x / 100) * imgW, y = (z.y / 100) * imgH, type = z.type || 'drink';
        const r = 20 * k * Math.max(0.5, parseFloat(z.scale) || 1);
        if ((z.priority || 'main') === 'main') { ctx.beginPath(); ctx.arc(x, y, r + 6 * k, 0, Math.PI * 2); ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 3 * k; ctx.stroke(); }
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = TYPE_COLOR[type] || TYPE_COLOR.drink; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * k; if ((z.priority || 'main') !== 'main') ctx.setLineDash([5 * k, 4 * k]); ctx.stroke(); ctx.setLineDash([]);
        glyph(type, x, y, r);
        const lines = [];
        if (z.name) lines.push(String(z.name).toUpperCase());
        const sub = [(z.males || z.females) ? `M${z.males || 0} F${z.females || 0}` : '', z.time || ''].filter(Boolean).join(' · ');
        if (sub) lines.push(sub);
        ctx.textAlign = 'center'; ctx.shadowColor = '#000'; ctx.shadowBlur = 5 * k;
        lines.forEach((ln, i) => { ctx.font = `bold ${(i ? 12 : 15) * k}px Arial`; ctx.fillStyle = i ? '#ffd700' : '#fff'; ctx.fillText(ln, x, y + r + (18 + i * 16) * k); });
        ctx.shadowBlur = 0;
    });

    // textos
    (session.texts || []).forEach((t) => {
        const x = (t.x / 100) * imgW, y = (t.y / 100) * imgH;
        ctx.font = `bold ${(t.fontSize || 16) * (imgW / 1600)}px Arial`; ctx.fillStyle = t.color || '#fff'; ctx.textAlign = 'left'; ctx.shadowColor = '#000'; ctx.shadowBlur = 4 * k;
        ctx.fillText(t.content || '', x, y); ctx.shadowBlur = 0;
    });

    // título + legenda
    const animalName = items.find((i) => slugify(i) === session.animalSlug) || session.animalSlug || '';
    const reserve = reservesData[session.reserveKey]?.name || session.reserveKey || '';
    const nz = session.zones || [];
    const cnt = (t) => nz.filter((z) => (z.type || 'drink') === t).length;
    const bh = 46 * k; ctx.fillStyle = 'rgba(8,10,14,.82)'; ctx.fillRect(0, 0, imgW, bh);
    ctx.textAlign = 'left'; ctx.font = `bold ${22 * k}px Arial`; ctx.fillStyle = '#fff'; ctx.fillText(`${reserve} · ${animalName}`.toUpperCase(), 18 * k, bh * 0.66);
    ctx.textAlign = 'right'; ctx.font = `${14 * k}px Arial`; ctx.fillStyle = '#9fb3bd'; ctx.fillText(new Date().toLocaleDateString('pt-BR') + ' · Hunter Companion', imgW - 18 * k, bh * 0.64);
    const lh = 38 * k; ctx.fillStyle = 'rgba(8,10,14,.82)'; ctx.fillRect(0, imgH - lh, imgW, lh);
    let lx = 18 * k; ctx.textAlign = 'left'; ctx.font = `bold ${15 * k}px Arial`;
    ['drink', 'feed', 'rest'].forEach((t) => {
        ctx.beginPath(); ctx.arc(lx + 8 * k, imgH - lh / 2, 8 * k, 0, Math.PI * 2); ctx.fillStyle = TYPE_COLOR[t]; ctx.fill();
        const txt = `${TYPE_LABEL[t]} (${cnt(t)})`; ctx.fillStyle = '#fff'; ctx.fillText(txt, lx + 24 * k, imgH - lh / 2 + 5 * k); lx += 24 * k + ctx.measureText(txt).width + 28 * k;
    });
    const M = nz.reduce((a, z) => a + (+z.males || 0), 0), F = nz.reduce((a, z) => a + (+z.females || 0), 0);
    if (M || F) { ctx.fillStyle = '#ffd700'; ctx.fillText(`Total anotado: ${M} machos · ${F} fêmeas`, lx, imgH - lh / 2 + 5 * k); }

    return canvas.toDataURL('image/png');
}

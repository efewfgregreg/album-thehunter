// Arquivo: js/dataValidator.js

import { items, reservesData, rareFursData, diamondFursData, animalHotspotData } from '../data/gameData.js';
import { slugify } from './utils.js';

export function runDataValidation() {
    console.groupCollapsed('🔍 🛡️ Validação de Dados do Caçador (Clique para ver)');
    const start = performance.now();
    let errors = 0;
    let warnings = 0;

    const validSlugs = new Set(items.map(i => slugify(i)));
    
    // 1. Verificar Duplicatas na Lista Principal (items)
    const seenItems = new Set();
    items.forEach(item => {
        if (seenItems.has(item)) {
            console.error(`❌ DUPLICATA em 'items': O animal "${item}" aparece duas vezes.`);
            errors++;
        }
        seenItems.add(item);
    });

    // 2. Verificar Animais nas Reservas (Se existem na lista items)
    Object.entries(reservesData).forEach(([resKey, resData]) => {
        if (!resData.animals) return;
        resData.animals.forEach(animalSlug => {
            if (!validSlugs.has(animalSlug)) {
                console.error(`❌ ERRO CRÍTICO em ${resData.name}: O animal "${animalSlug}" está na reserva mas NÃO existe na lista 'items' (ou o nome está digitado diferente).`);
                errors++;
            }
        });
    });

    // 3. Verificar Hotspots Perdidos
    Object.entries(animalHotspotData).forEach(([resKey, animalsObj]) => {
        // Verifica se a reserva do hotspot existe
        if (!reservesData[resKey]) {
            console.error(`❌ ERRO EM HOTSPOTS: A chave de reserva "${resKey}" não existe em 'reservesData'.`);
            errors++;
        } else {
            // Verifica se os animais do hotspot são válidos
            Object.keys(animalsObj).forEach(slug => {
                if (!validSlugs.has(slug)) {
                    console.warn(`⚠️ AVISO: Hotspot definido para "${slug}" em ${resKey}, mas este animal não está na lista 'items'.`);
                    warnings++;
                }
            });
        }
    });

    // 4. Verificar Pelagens sem Correspondência
    const checkFurs = (dataSet, name) => {
        Object.keys(dataSet).forEach(slug => {
            if (!validSlugs.has(slug)) {
                console.warn(`⚠️ DADOS ÓRFÃOS em ${name}: Existem dados para "${slug}", mas ele não está na lista 'items'.`);
                warnings++;
            }
        });
    };
    
    checkFurs(rareFursData, 'rareFursData');
    checkFurs(diamondFursData, 'diamondFursData');

    const end = performance.now();
    
    if (errors === 0 && warnings === 0) {
        console.log(`✅ Tudo certo! Nenhum erro encontrado nos dados (${(end - start).toFixed(2)}ms).`);
    } else {
        console.log(`🏁 Validação concluída com ${errors} erros e ${warnings} avisos.`);
    }
    console.groupEnd();
}

// ---------------------------------------------------------------
// Renomeia pelagens antigas nos dados salvos quando o nome no álbum muda
// (ex.: nomes conferidos no jogo depois do lançamento do Texas).
// Vale para pelagens, super raros e diamantes. Roda ao carregar os dados.
// ---------------------------------------------------------------
const FUR_RENAMES = {
    'cervo_do_padre_david': { 'Cinza': 'Cinzento' },
    'ankole_watusi': { 'Marrom Escuro': 'Pardo Escuro' },
    'veado_das_montanhas_rochosas': { 'Eritrístico': 'Eritristico' },
    'órix_de_cimitarra': { 'Malhado': 'Malhado Variação 1' },
    'gamo': { 'Leucismo ': 'Leucismo' }
};
const _spKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-\s]+/g, '_');
const _RENAMES = Object.fromEntries(Object.entries(FUR_RENAMES).map(([k, v]) => [_spKey(k), v]));
const _renameLabel = (label, map) => {
    const m = /^(Macho|Fêmea) (.*)$/s.exec(String(label));
    if (!m) return label;
    const fur = map[m[2]] !== undefined ? map[m[2]] : (map[m[2].trim()] !== undefined && m[2] !== m[2].trim() ? map[m[2].trim()] : null);
    if (fur !== null && fur !== undefined) return `${m[1]} ${fur}`;
    if (m[2] !== m[2].trim()) return `${m[1]} ${m[2].trim()}`;   // tira espaço sobrando
    return label;
};
export function migrateFurNames(data) {
    if (!data || typeof data !== 'object') return false;
    let changed = false;
    for (const cat of ['pelagens', 'super_raros']) {
        const node = data[cat]; if (!node || typeof node !== 'object') continue;
        for (const [sp, obj] of Object.entries(node)) {
            const map = _RENAMES[_spKey(sp)]; if (!map || !obj || typeof obj !== 'object') continue;
            for (const key of Object.keys(obj)) {
                const nk = _renameLabel(key, map);
                if (nk !== key) { if (obj[key] && !obj[nk]) obj[nk] = obj[key]; delete obj[key]; changed = true; }
            }
        }
    }
    const dia = data.diamantes;
    if (dia && typeof dia === 'object') {
        for (const [sp, arr] of Object.entries(dia)) {
            const map = _RENAMES[_spKey(sp)]; if (!map || !Array.isArray(arr)) continue;
            arr.forEach(t => { if (t && t.type) { const nt = _renameLabel(t.type, map); if (nt !== t.type) { t.type = nt; changed = true; } } });
        }
    }
    if (changed) console.log('🔧 Nomes de pelagens antigos atualizados nos dados salvos.');
    return changed;
}

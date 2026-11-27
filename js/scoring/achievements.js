// Arquivo: js/scoring/achievements.js
// "Caminho do Predador": conquistas com PROGRESSO (atual/meta). Mantém as 58 antigas (mesmos nomes) e acrescenta novas.
import { reservesData, diamondFursData, rareFursData } from '../../data/gameData.js';
import { greatTrophyMap, difficultyMult, difficultyOf } from './scoreEngine.js';

export const TIERS = [
    { key: 'bronze',   label: 'Bronze',    color: '#cd7f32', pts: 10 },
    { key: 'silver',   label: 'Prata',     color: '#c0c7d0', pts: 25 },
    { key: 'gold',     label: 'Ouro',      color: '#ffc928', pts: 60 },
    { key: 'platinum', label: 'Platina',   color: '#4fe3d6', pts: 150 },
    { key: 'obsidian', label: 'Obsidiana', color: '#b06cff', pts: 400 },
];
export const ACH_CATS = [
    { key: 'all',     label: 'Todas',       icon: 'fa-border-all' },
    { key: 'grind',   label: 'Grind',       icon: 'fa-crosshairs' },
    { key: 'diamond', label: 'Diamantes',   icon: 'fa-gem' },
    { key: 'rare',    label: 'Raras',       icon: 'fa-paw' },
    { key: 'great',   label: 'Great Ones',  icon: 'fa-dragon' },
    { key: 'super',   label: 'Super Raros', icon: 'fa-crown' },
    { key: 'world',   label: 'Mundo',       icon: 'fa-earth-americas' },
    { key: 'master',  label: 'Maestria',    icon: 'fa-medal' },
];

const has = (obj, re) => Object.values(obj || {}).reduce((n, o) => n + Object.keys(o || {}).filter((k) => o[k] && re.test(k.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''))).length, 0);

/** Junta tudo que as conquistas precisam saber (uma vez só). */
export function buildContext(savedData, score, grind, gos, extra = {}) {
    const d = savedData || {};
    const p = score.parts;
    const per = score.perAnimal;
    const withAny = (a) => a.rares + a.diamonds + a.greats + a.supers > 0;
    const hard = (a) => a.mult >= 1.9;
    const reservesWithTrophy = Object.values(score.byReserve).filter((t) => Object.values(t).some((v) => v[0] > 0)).length;
    const reservesFull = Object.values(score.byReserve).filter((t) => Object.values(t).every((v) => v[1] === 0 || v[0] >= v[1]) && Object.values(t).some((v) => v[1] > 0)).length;
    const grindReserves = new Set((d.grindSessions || []).map((s) => s.reserveKey)).size;
    const totalAll = score.totals.rares + score.totals.diamonds + score.totals.greats + score.totals.supers;
    const gotAll = p.rares.n + p.diamonds.n + p.greats.n + p.supers.n;
    const has9 = (slugs) => slugs.every((k) => per.some((a) => a.slug === k && a.diamonds > 0));
    const greatSpecies = per.filter((a) => a.greats > 0).length;
    let greatFull = 0;
    per.forEach((a) => { if (a.tot.greats && a.greats >= a.tot.greats) greatFull++; });
    const fast = gos.filter((g) => g.kills > 0).sort((a, b) => a.kills - b.kills)[0];
    const slow = gos.filter((g) => g.kills > 0).sort((a, b) => b.kills - a.kills)[0];
    const nearMax = countNearMaxDiamonds(d, (slug) => difficultyOf(slug).maxScore);

    return {
        score: score.total, rankIdx: score.rank.index, pctAll: totalAll ? (gotAll / totalAll) * 100 : 0,
        kills: grind.totalGrindKills, maxKill: grind.mostKills.count, maxDia: grind.mostDiamonds.count, maxRare: grind.mostRares.count,
        grinds: (d.grindSessions || []).length, grindReserves, trolls: grind.totalTrolls,
        rankS: grind.rankCount.S, rankA: grind.rankCount.A + grind.rankCount.S,
        bestRate: grind.bestRate.val,
        dia: p.diamonds.n, diaAll: p.diamonds.n + p.diamonds.dups, rares: p.rares.n, greats: p.greats.n, supers: p.supers.n,
        species: score.speciesWithTrophy, greatSpecies, greatFull,
        trophies: p.diamonds.n + p.rares.n + p.greats.n + p.supers.n,
        albino: has(d.pelagens, /albino/), melanic: has(d.pelagens, /melanico/), piebald: has(d.pelagens, /malhado|pintado|pied/),
        leuc: has(d.pelagens, /leucis/), cafe: has(d.pelagens, /cafe|eritr|acromel|laranja|mosaico/),
        hardDia: per.filter((a) => hard(a) && a.diamonds > 0).length,
        hardRare: per.filter((a) => hard(a) && a.rares > 0).length,
        hardGreat: per.filter((a) => hard(a) && a.greats > 0).length,
        hardSuper: per.filter((a) => hard(a) && a.supers > 0).length,
        speciesDia: score.speciesDone.diamonds, speciesRare: score.speciesDone.rares, speciesSuper: score.speciesDone.supers,
        resDia: score.reservesDone.diamonds, resRare: score.reservesDone.rares, resGreat: score.reservesDone.greats, resSuper: score.reservesDone.supers,
        reservesWithTrophy, reservesFull, reservesTotal: Object.keys(reservesData).length,
        fastestGreat: fast ? fast.kills : 0, slowestGreat: slow ? slow.kills : 0,
        diaTotal: score.totals.diamonds, rareTotal: score.totals.rares, superTotal: score.totals.supers, greatTotal: score.totals.greats,
        nearMax, hardAny: per.filter((a) => hard(a) && withAny(a)).length,
        veado: per.some((a) => /veado|cervo|corca|gamo|alce|rena|caribu/.test(a.slug.normalize('NFD').replace(/[̀-ͯ]/g, '')) && a.diamonds > 0),
        perigoReal: ['leão', 'urso_pardo', 'urso_negro', 'urso_cinzento', 'lobo_cinzento', 'lobo_ibérico'].some((k) => per.some((a) => a.slug === k && a.diamonds > 0)),
        savana: ['leão', 'búfalo_africano', 'gnu_de_cauda_preta'].filter((k) => per.some((a) => a.slug === k && a.diamonds > 0)).length,
        norte: ['urso_pardo', 'urso_negro', 'urso_cinzento', 'alce'].filter((k) => per.some((a) => a.slug === k && a.diamonds > 0)).length >= 2 ? 2 : 0,
        felinos: ['leopardo_das_neves', 'tigre_de_bengala', 'onça_pintada', 'leão', 'onça_parda'].filter((k) => per.some((a) => a.slug === k && a.diamonds + a.rares + a.greats + a.supers > 0)).length,
        joined: !!extra.joined, rankPos: extra.rankPos || 0,
    };
}

const T = { b: 'bronze', s: 'silver', g: 'gold', p: 'platinum', o: 'obsidian' };
// [id, cat, tier, nome, descrição, ícone, ctxKey|fn, meta]
const DEFS = [
    // ===== GRIND — antigas
    ['primeira-baixa', 'grind', 'b', 'Primeira Baixa', 'Registre 1 abate no Grind.', 'fa-crosshairs', 'kills', 1],
    ['aquecimento', 'grind', 'b', 'Aquecimento', '50 abates totais.', 'fa-fire', 'kills', 50],
    ['pe-quente', 'grind', 'b', 'Pé Quente', 'Grind com mais de 50 abates.', 'fa-walking', 'maxKill', 50],
    ['turista', 'grind', 'b', 'Turista', 'Grinds em 2 reservas.', 'fa-map', 'grindReserves', 2],
    ['dedicado', 'grind', 's', 'Caçador Dedicado', '500 abates totais.', 'fa-skull', 'kills', 500],
    ['foco-total', 'grind', 's', 'Foco Total', 'Grind com 200+ abates.', 'fa-bullseye', 'maxKill', 200],
    ['viajante', 'grind', 's', 'Viajante', 'Grinds em 5 reservas.', 'fa-globe-americas', 'grindReserves', 5],
    ['multitarefa', 'grind', 's', 'Multitarefa', '5 Grinds ativos simultaneamente.', 'fa-tasks', 'grinds', 5],
    ['sortudo', 'grind', 's', 'Sortudo', '2 Diamantes em um único Grind.', 'fa-clover', 'maxDia', 2],
    ['atirador', 'grind', 's', 'Atirador de Elite', 'Obtenha um Grind Rank A (ou S).', 'fa-crosshairs', 'rankA', 1],
    ['exterminador', 'grind', 'g', 'Exterminador', '2.000 abates totais.', 'fa-skull-crossbones', 'kills', 2000],
    ['maratona', 'grind', 'g', 'Maratona', 'Grind com 1.000+ abates.', 'fa-running', 'maxKill', 1000],
    ['chuva-pedras', 'grind', 'g', 'Chuva de Pedras', '5 Diamantes em um único grind.', 'fa-meteor', 'maxDia', 5],
    ['eficiencia', 'grind', 'g', 'Eficiência Pura', 'Obtenha um Grind Rank S.', 'fa-certificate', 'rankS', 1],
    ['genocidio', 'grind', 'p', 'Genocídio', '5.000 abates totais.', 'fa-biohazard', 'kills', 5000],
    ['ima-raros', 'grind', 'p', 'Ímã de Raros', '5 Raros em um único grind.', 'fa-magnet', 'maxRare', 5],
    ['perfeccionista', 'grind', 'p', 'Perfeccionista', 'Taxa de Diamante > 2% (grind com 100+ abates).', 'fa-check-double', (c) => Math.round(c.bestRate * 10) / 10, 2],
    ['veterano-guerra', 'grind', 'p', 'Veterano de Guerra', 'Grind com 2.000+ abates.', 'fa-shield-alt', 'maxKill', 2000],
    ['dominador', 'grind', 'p', 'Dominador', 'Rank S em 3 grinds diferentes.', 'fa-trophy', 'rankS', 3],
    ['morte-pessoa', 'grind', 'o', 'A Morte em Pessoa', '10.000 abates totais.', 'fa-skull', 'kills', 10000],
    ['ceifeiro', 'grind', 'o', 'Ceifeiro', '5.000 abates em um único grind.', 'fa-hourglass-end', 'maxKill', 5000],
    ['lenda-dourada', 'grind', 'o', 'Lenda Dourada', '10 Grinds Rank S.', 'fa-award', 'rankS', 10],
    // ===== GRIND — novas
    ['multi-reserva', 'grind', 'g', 'Nômade do Grind', 'Faça grind em 10 reservas diferentes.', 'fa-route', 'grindReserves', 10],
    ['sem-descanso', 'grind', 'g', 'Sem Descanso', '10 Grinds ativos ao mesmo tempo.', 'fa-list-check', 'grinds', 10],
    ['cirurgiao', 'grind', 'o', 'Cirurgião', 'Taxa de Diamante acima de 4% (grind com 100+ abates).', 'fa-user-doctor', (c) => Math.round(c.bestRate * 10) / 10, 4],
    ['apocalipse', 'grind', 'o', 'Apocalipse', '25.000 abates totais.', 'fa-explosion', 'kills', 25000],
    ['troll-master', 'grind', 's', 'Mestre dos Trolls', 'Registre 25 Trolls nos seus grinds.', 'fa-ghost', 'trolls', 25],
    ['mil-faces', 'grind', 'p', 'Mil Faces', '100 Trolls registrados nos grinds.', 'fa-masks-theater', 'trolls', 100],

    // ===== DIAMANTES — antigas
    ['sorte-principiante', 'diamond', 'b', 'Sorte de Principiante', 'Colete 1 Diamante.', 'fa-gem', 'dia', 1],
    ['observador', 'diamond', 'b', 'Observador', '5 Diamantes coletados.', 'fa-binoculars', 'dia', 5],
    ['cacador-joias', 'diamond', 's', 'Caçador de Joias', '10 Diamantes.', 'fa-gem', 'dia', 10],
    ['rei-cervos', 'diamond', 's', 'Rei dos Cervos', 'Diamante de qualquer cervídeo.', 'fa-leaf', (c) => (c.veado ? 1 : 0), 1],
    ['perigo-real', 'diamond', 's', 'Perigo Real', 'Diamante de Leão, Urso ou Lobo.', 'fa-teeth', (c) => (c.perigoReal ? 1 : 0), 1],
    ['magnata', 'diamond', 'g', 'Magnata', '50 Diamantes.', 'fa-gem', 'dia', 50],
    ['museu-vivo', 'diamond', 'p', 'Museu Vivo', '100 Diamantes.', 'fa-university', 'dia', 100],
    ['rei-savana', 'diamond', 'p', 'Rei da Savana', 'Diamante de Leão, Búfalo e Gnu.', 'fa-paw', 'savana', 3],
    ['rei-norte', 'diamond', 'p', 'Rei do Norte', 'Diamante de Urso e Alce.', 'fa-snowflake', 'norte', 2],
    ['sala-tesouro', 'diamond', 'o', 'Sala do Tesouro', '300 Diamantes.', 'fa-dungeon', 'dia', 300],
    // ===== DIAMANTES — novas
    ['gemas-25', 'diamond', 's', 'Colecionador de Gemas', '25 Diamantes diferentes.', 'fa-gem', 'dia', 25],
    ['diamante-dificil', 'diamond', 'g', 'Diamante Proibido', 'Diamante de 5 animais difíceis (dificuldade ≥ 1,9×).', 'fa-skull', 'hardDia', 5],
    ['diamante-lendario', 'diamond', 'p', 'Joia do Impossível', 'Diamante de 15 animais difíceis.', 'fa-gem', 'hardDia', 15],
    ['qualidade', 'diamond', 'g', 'Troféu de Museu', '10 diamantes com pontuação ≥ 95% do máximo da espécie.', 'fa-ranking-star', 'nearMax', 10],
    ['especie-dia', 'diamond', 'g', 'Coleção Diamante', 'Complete todos os diamantes de 5 espécies.', 'fa-layer-group', 'speciesDia', 5],
    ['reserva-dia', 'diamond', 'p', 'Reserva de Diamantes', 'Complete todos os diamantes de uma reserva.', 'fa-map-location-dot', 'resDia', 1],
    ['reserva-dia-5', 'diamond', 'o', 'Cofre das Reservas', 'Complete todos os diamantes de 5 reservas.', 'fa-vault', 'resDia', 5],
    ['tesouro-nacional', 'diamond', 'o', 'Todas as Gemas', 'Complete 100% dos diamantes do jogo.', 'fa-infinity', (c) => c.dia, (c) => c.diaTotal],

    // ===== RARAS — antigas
    ['diferentao', 'rare', 'b', 'Diferentão', 'Colete 1 Pelagem Rara.', 'fa-paw', 'rares', 1],
    ['pequeno-colecionador', 'rare', 'b', 'Pequeno Colecionador', '5 Pelagens Raras.', 'fa-box-open', 'rares', 5],
    ['exotico', 'rare', 's', 'Exótico', '10 Pelagens Raras.', 'fa-palette', 'rares', 10],
    ['zoologo', 'rare', 'g', 'Zoólogo', '30 Pelagens Raras.', 'fa-book', 'rares', 30],
    ['fantasma-branco', 'rare', 'g', 'Fantasma Branco', 'Colete um Albino.', 'fa-ghost', 'albino', 1],
    ['sombra-noite', 'rare', 'g', 'Sombra da Noite', 'Colete um Melânico.', 'fa-moon', 'melanic', 1],
    // ===== RARAS — novas
    ['albino-5', 'rare', 's', 'Neve Pura', '5 Albinos.', 'fa-snowflake', 'albino', 5],
    ['albino-15', 'rare', 'p', 'Tempestade de Neve', '15 Albinos.', 'fa-icicles', 'albino', 15],
    ['melanico-5', 'rare', 's', 'Noite Fechada', '5 Melânicos.', 'fa-cloud-moon', 'melanic', 5],
    ['melanico-15', 'rare', 'p', 'Eclipse Total', '15 Melânicos.', 'fa-circle-half-stroke', 'melanic', 15],
    ['paleta', 'rare', 'g', 'Paleta Completa', 'Tenha Albino, Melânico, Malhado e Leucismo no álbum.', 'fa-palette', (c) => [c.albino, c.melanic, c.piebald, c.leuc].filter((x) => x > 0).length, 4],
    ['naturalista', 'rare', 'p', 'Naturalista', '100 Pelagens Raras.', 'fa-dna', 'rares', 100],
    ['especie-rara', 'rare', 'g', 'Espécie Completa', 'Complete todas as pelagens raras de 3 espécies.', 'fa-circle-check', 'speciesRare', 3],
    ['especie-rara-10', 'rare', 'p', 'Zoológico Particular', 'Complete todas as pelagens raras de 10 espécies.', 'fa-hippo', 'speciesRare', 10],
    ['rara-dificil', 'rare', 'g', 'Raridade Rara', 'Pelagem rara de 5 animais difíceis.', 'fa-eye', 'hardRare', 5],
    ['arca-raras', 'rare', 'o', 'Arca das Raras', '300 Pelagens Raras.', 'fa-ship', 'rares', 300],
    ['reserva-rara', 'rare', 'o', 'Reserva Exótica', 'Complete todas as raras de uma reserva.', 'fa-map-location-dot', 'resRare', 1],

    // ===== GREAT ONES — antigas
    ['fotografo', 'great', 'b', 'Fotógrafo', 'Tenha um Great One (qualquer fonte).', 'fa-camera', 'greats', 1],
    ['matador-lendas', 'great', 'g', 'Matador de Lendas', 'Abata um Great One.', 'fa-dragon', 'greats', 1],
    ['trindade', 'great', 'p', 'Trindade', '3 Great Ones.', 'fa-chess-king', 'greats', 3],
    ['panteao', 'great', 'o', 'Panteão', '10 Great Ones.', 'fa-place-of-worship', 'greats', 10],
    ['deus-guerra', 'great', 'o', 'Deus da Guerra', 'Great Ones de 5 espécies diferentes.', 'fa-fist-raised', 'greatSpecies', 5],
    // ===== GREAT ONES — novas
    ['great-5', 'great', 's', 'Caçador de Lendas', '5 Great Ones.', 'fa-dragon', 'greats', 5],
    ['great-25', 'great', 'o', 'Olimpo', '25 Great Ones.', 'fa-mountain-sun', 'greats', 25],
    ['great-milagre', 'great', 'g', 'Milagre!', 'Great One em menos de 500 abates.', 'fa-bolt', (c) => (c.fastestGreat > 0 && c.fastestGreat < 500 ? 1 : 0), 1],
    ['great-relampago', 'great', 'p', 'Relâmpago', 'Great One em menos de 150 abates.', 'fa-bolt-lightning', (c) => (c.fastestGreat > 0 && c.fastestGreat < 150 ? 1 : 0), 1],
    ['great-monge', 'great', 'g', 'Paciência de Monge', 'Great One depois de 3.000+ abates.', 'fa-hourglass-half', (c) => (c.slowestGreat >= 3000 ? 1 : 0), 1],
    ['great-3-sp', 'great', 's', 'Três Lendas', 'Great Ones de 3 espécies diferentes.', 'fa-dice-three', 'greatSpecies', 3],
    ['great-dificil', 'great', 'p', 'Lenda do Impossível', 'Great One de um animal difícil (≥ 1,9×).', 'fa-dragon', 'hardGreat', 1],
    ['great-completo', 'great', 'p', 'Dono da Espécie', 'Colete TODAS as variações de Great One de uma espécie.', 'fa-crown', 'greatFull', 1],
    ['great-completo-3', 'great', 'o', 'Rei dos Reis', 'Complete todas as variações de 3 espécies.', 'fa-chess-queen', 'greatFull', 3],
    ['great-reserva', 'great', 'o', 'Reserva Lendária', 'Complete todos os Great Ones de uma reserva.', 'fa-map-location-dot', 'resGreat', 1],

    // ===== SUPER RAROS
    ['super-sorte', 'super', 'p', 'Super Sorte', 'Colete 1 Super Raro.', 'fa-star', 'supers', 1],
    ['um-milhao', 'super', 'o', 'Um em um Milhão', '3 Super Raros.', 'fa-dice-d20', 'supers', 3],
    ['super-10', 'super', 'o', 'Constelação', '10 Super Raros.', 'fa-star-half-stroke', 'supers', 10],
    ['super-25', 'super', 'o', 'Via Láctea', '25 Super Raros.', 'fa-meteor', 'supers', 25],
    ['super-dificil', 'super', 'o', 'Fantasma do Fantasma', 'Super Raro de um animal difícil (≥ 1,9×).', 'fa-ghost', 'hardSuper', 1],
    ['super-especie', 'super', 'o', 'Super Espécie', 'Complete todos os Super Raros de uma espécie.', 'fa-circle-check', 'speciesSuper', 1],

    // ===== MUNDO
    ['variedade', 'world', 'b', 'Variedade', 'Troféus de 3 espécies diferentes.', 'fa-layer-group', 'species', 3],
    ['rastreador', 'world', 's', 'Rastreador', 'Troféus de 5 espécies.', 'fa-search', 'species', 5],
    ['colecionador', 'world', 'g', 'O Colecionador', '100 Troféus (Geral).', 'fa-th', 'trophies', 100],
    ['mundial', 'world', 'g', 'Mundial', 'Troféus de 30 espécies.', 'fa-atlas', 'species', 30],
    ['enciclopedia', 'world', 'p', 'Enciclopédia', 'Troféus de 40 espécies.', 'fa-book-open', 'species', 40],
    ['arca-noe', 'world', 'o', 'Arca de Noé', 'Troféus de 50 espécies.', 'fa-ship', 'species', 50],
    ['mito', 'world', 'o', 'Mito', 'Great One + Super Raro + 500 Diamantes.', 'fa-infinity', (c) => (c.greats > 0 ? 1 : 0) + (c.supers > 0 ? 1 : 0) + Math.min(1, c.dia / 500), 3],
    ['cartografo-5', 'world', 's', 'Cartógrafo', 'Tenha troféus em 5 reservas.', 'fa-compass-drafting', 'reservesWithTrophy', 5],
    ['cartografo-10', 'world', 'g', 'Explorador', 'Tenha troféus em 10 reservas.', 'fa-earth-americas', 'reservesWithTrophy', 10],
    ['cartografo-all', 'world', 'o', 'Dono do Mapa', 'Tenha troféus em todas as reservas.', 'fa-map', 'reservesWithTrophy', (c) => c.reservesTotal],
    ['felinos', 'world', 'p', 'Rei dos Felinos', 'Troféus de Leopardo-das-neves, Tigre, Onça-pintada, Leão e Onça-parda.', 'fa-cat', 'felinos', 5],
    ['elite-dificil', 'world', 'g', 'Caçador de Elite', 'Troféus de 10 animais difíceis (≥ 1,9×).', 'fa-user-ninja', 'hardAny', 10],

    // ===== MAESTRIA (patentes + coleção)
    ['primeiro-passo', 'master', 'b', 'Primeiro Passo', 'Entre no Álbum e marque o primeiro troféu.', 'fa-shoe-prints', 'trophies', 1],
    ['pontuador', 'master', 'b', 'Pontuador', 'Alcance 1.000 pontos.', 'fa-star-half-alt', 'score', 1000],
    ['patente-rastreador', 'master', 'b', 'Patente: Rastreador', 'Alcance a patente Rastreador.', 'fa-compass', 'rankIdx', 1],
    ['patente-pro', 'master', 's', 'Veterano', 'Alcance a patente Caçador Pro.', 'fa-medal', 'rankIdx', 2],
    ['patente-mestre', 'master', 'g', 'Mestre da Caça', 'Alcance a patente Mestre da Caça.', 'fa-crown', 'rankIdx', 3],
    ['patente-lenda', 'master', 'p', 'Lenda Viva', 'Alcance a patente Lenda Viva.', 'fa-sun', 'rankIdx', 4],
    ['patente-apex', 'master', 'o', 'Predador Apex', 'Alcance a patente Predador Apex.', 'fa-khanda', 'rankIdx', 5],
    ['patente-imortal', 'master', 'o', 'Imortal', 'Alcance a patente máxima: Imortal.', 'fa-infinity', 'rankIdx', 6],
    ['colecao-10', 'master', 's', 'Primeiros 10%', 'Complete 10% de todo o álbum.', 'fa-chart-pie', (c) => Math.floor(c.pctAll), 10],
    ['colecao-25', 'master', 'g', 'Um Quarto do Caminho', 'Complete 25% de todo o álbum.', 'fa-chart-pie', (c) => Math.floor(c.pctAll), 25],
    ['colecao-50', 'master', 'p', 'Metade do Mundo', 'Complete 50% de todo o álbum.', 'fa-chart-pie', (c) => Math.floor(c.pctAll), 50],
    ['colecao-75', 'master', 'o', 'Quase Lá', 'Complete 75% de todo o álbum.', 'fa-chart-pie', (c) => Math.floor(c.pctAll), 75],
    ['reserva-perfeita', 'master', 'o', 'Reserva Perfeita', 'Complete 100% de uma reserva (todas as coleções).', 'fa-map-location-dot', 'reservesFull', 1],
    ['arena', 'master', 'b', 'Entrou na Arena', 'Entre no Ranking Global de caçadores.', 'fa-ranking-star', (c) => (c.joined ? 1 : 0), 1],
    ['top-10', 'master', 'p', 'Top 10 Global', 'Fique entre os 10 primeiros do Ranking Global.', 'fa-trophy', (c) => (c.rankPos > 0 && c.rankPos <= 10 ? 1 : 0), 1],
    ['podio', 'master', 'o', 'Pódio', 'Fique entre os 3 primeiros do Ranking Global.', 'fa-award', (c) => (c.rankPos > 0 && c.rankPos <= 3 ? 1 : 0), 1],
];

export function buildAchievements(ctx) {
    return DEFS.map(([id, cat, tier, name, desc, icon, cur, goal]) => {
        const g = typeof goal === 'function' ? goal(ctx) : goal;
        const c = typeof cur === 'function' ? cur(ctx) : ctx[cur];
        const goalN = Math.max(1, g || 1);
        const curN = Math.max(0, c || 0);
        const done = curN >= goalN;
        const t = TIERS.find((x) => x.key === T[tier]);
        return { id, cat, tier: T[tier], name, desc, icon, cur: Math.min(curN, goalN), raw: curN, goal: goalN, done, pct: Math.min(100, (curN / goalN) * 100), pts: t.pts };
    });
}

export const achievementPoints = (list) => list.filter((a) => a.done).reduce((s, a) => s + a.pts, 0);

/** Conta diamantes com pontuação >= 95% do máximo da espécie (usa o maxScore real do jogo). */
export function countNearMaxDiamonds(savedData, maxScoreOf) {
    let n = 0;
    Object.entries(savedData?.diamantes || {}).forEach(([slug, list]) => {
        const max = maxScoreOf(slug);
        if (!max) return;
        const best = {};
        (list || []).forEach((t) => { if ((+t.score || 0) > (best[t.type] || 0)) best[t.type] = +t.score || 0; });
        Object.values(best).forEach((s) => { if (s / max >= 0.95) n++; });
    });
    return n;
}
export { rareFursData, diamondFursData, greatTrophyMap, difficultyMult };

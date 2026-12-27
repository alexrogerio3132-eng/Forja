/* FORJA · Dieta e Treino — app pessoal (PWA). Dados em localStorage, chave dieta_treino_v1.
   Arquivos: index.html (tela e estilo) · alimentos.js, alimentos-lista.js, alimentos-camadas.js e exercicios.js (tabelas) · app.js (este programa). */
'use strict';
const APP_VERSAO = '1.10.0';
const KEY = 'dieta_treino_v1';
const SCHEMA = 5;

/* ===================== utilidades ===================== */
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function sem(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function r0(v) { return Math.round(v || 0); }
function r1(v) { return Math.round((v || 0) * 10) / 10; }
function fmt(v, d) { return (v == null || isNaN(v)) ? '–' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function num(v) { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; }
/* 1.8: "1.200" é mil e duzentos, não 1,2. Só para os campos de texto de kcal, g, ml e mg: num campo type=number o "84,325" chega como "84.325" */
function numMilhar(v) { let s = String(v).trim().replace(/\s/g, ''); if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, ''); return num(s); }
function r2(v) { return Math.round((v || 0) * 100) / 100; }
/* número para dentro de um campo de texto: com vírgula, sem ponto de milhar */
function paraCampo(v) { return v == null || v === '' ? '' : String(v).replace('.', ','); }

/* Datas sempre LOCAIS (UNIV-ERR-009): nunca toISOString() */
function pad(n) { return String(n).padStart(2, '0'); }
function isoDe(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function hojeISO() { return isoDe(new Date()); }
function dataDe(iso) { const p = iso.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }
function addDias(iso, n) { const d = dataDe(iso); d.setDate(d.getDate() + n); return isoDe(d); }
function diffDias(a, b) { const pa = a.split('-').map(Number), pb = b.split('-').map(Number); return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 864e5); }
function diaSemana(iso) { return dataDe(iso).getDay(); }
const DSEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function rotuloDia(iso) {
  const h = hojeISO();
  if (iso === h) return 'Hoje';
  if (iso === addDias(h, -1)) return 'Ontem';
  if (iso === addDias(h, 1)) return 'Amanhã';
  const d = dataDe(iso); return DSEM[d.getDay()] + ', ' + d.getDate() + ' ' + MESES[d.getMonth()];
}
const DSEM_L = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'], MESES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function dataLonga(iso) { const d = dataDe(iso); return DSEM_L[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES_L[d.getMonth()]; }
/* "Hoje · Plantão": a linha pequena embaixo da data */
function detalheDia(iso) {
  const n = diffDias(iso, hojeISO()), q = n === 0 ? 'Hoje' : n === 1 ? 'Ontem' : n === -1 ? 'Amanhã' : n > 0 ? 'Há ' + n + ' dias' : 'Daqui a ' + -n + ' dias';
  return q + (S.plantao ? ' · ' + (ehPlantao(iso) ? 'Plantão' : 'Folga') : '');
}
function dataCurta(iso) { const d = dataDe(iso); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1); }
function horaAgora() { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function dtLocal(d) { return isoDe(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function minutosEntre(ini, fim) { /* 'YYYY-MM-DDTHH:MM' locais */
  const a = new Date(ini), b = new Date(fim); return Math.round((b - a) / 60000);
}
function hm(min) { min = Math.max(0, Math.round(min)); return Math.floor(min / 60) + 'h' + pad(min % 60); }

/* ===================== armazenamento ===================== */
function padrao() {
  return {
    schema: SCHEMA, perfil: null, treino: null, cardio: null,
    dias: {}, sono: [], sonoAberto: null, peso: [], meus: [], favs: [], recentes: [],
    modelos: [], ultG: {}, plantao: null, plantaoDias: {}, fotos: [], notasCorpo: {}, medidas: [], jejum: null, bio: [],
    cfg: { copo: 250, refeicoes: ['cafe', 'almoco', 'lanche2', 'jantar', 'ceia'], evitar: [], ultimoBackup: null, backupAdiado: null, semSal: false, economico: false, refJejum: 2, vista: '1.9' }
  };
}
/* ficam aqui em cima porque migrar() roda antes do resto do arquivo e também usa */
const ORDEM_REF = ['cafe', 'lanche1', 'almoco', 'lanche2', 'jantar', 'ceia'];
const HORA_REF = { cafe: 7, lanche1: 10, almoco: 12.5, lanche2: 16, jantar: 19.5, ceia: 22 };
const JEJUNS = { '12:12': [12, 'Iniciante'], '14:10': [14, 'Leve'], '16:8': [16, 'O mais estudado'], '18:6': [18, 'Intermediário'], '20:4': [20, 'Avançado'], 'OMAD': [23, '1 refeição por dia'] };
/* 1.8: a regra antiga tirava o almoço de quem abre a janela às 13h ou 14h, e a lista ficou gravada. Refaz uma vez só
   (cfg.refJejum marca que já foi feito) e só se a lista ainda for a que a regra antiga deu: quem ajustou à mão fica como está. */
function refeicoesJejumAntigo(o) {
  const J = o.jejum, l = o.cfg.refeicoes; if (!J || !JEJUNS[J.tipo] || !/^\d{1,2}:\d{2}$/.test(J.inicio) || !Array.isArray(l)) return;
  const [hh, mm] = J.inicio.split(':').map(Number), w = { ini: hh * 60 + mm, comerMin: (24 - JEJUNS[J.tipo][0]) * 60 };
  let a = ORDEM_REF.filter(k => ((HORA_REF[k] * 60 - w.ini) % 1440 + 1440) % 1440 <= w.comerMin);
  if (!a.length) { const meio = (w.ini + w.comerMin / 2) / 60; a = [ORDEM_REF.slice().sort((x, y) => Math.abs(HORA_REF[x] - meio) - Math.abs(HORA_REF[y] - meio))[0]]; }
  if (a.length > 4) a = a.filter(k => k !== 'lanche1' && k !== 'ceia');
  if (a.length === l.length && a.every(k => l.includes(k))) o.cfg.refeicoes = refeicoesNaJanela(w);
}
/* 1.8: um registro estragado (peso vazio, dia sem água, refeição nula) fazia o app abrir em branco, e o primeiro toque gravava por cima
   do histórico. Aqui só sai o que nenhuma tela consegue ler; o resto fica como está. Não pode usar constante declarada mais abaixo. */
const soTexto = re => ({ test: x => typeof x === 'string' && re.test(x) }), RE_DIA = soTexto(/^\d{4}-\d\d-\d\d$/), RE_MOMENTO = soTexto(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/);
function sanear(o) {
  const ob = x => !!x && typeof x === 'object' && !Array.isArray(x), li = x => Array.isArray(x) ? x : [];
  const nu = x => (typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) && isFinite(Number(x)), tx = x => typeof x === 'string' && x !== '';
  const itens = l => li(l).filter(it => ob(it) && (ob(it.q) || tx(it.f))).map(it => {
    if (it.q) ['kcal', 'p', 'c', 'g'].forEach(k => { if (it.q[k] != null) it.q[k] = nu(it.q[k]) ? Number(it.q[k]) : null; }); else it.g = nu(it.g) ? Number(it.g) : 0;
    return it;
  });
  const comDia = l => li(l).filter(x => ob(x) && RE_DIA.test(x.d));
  if (!ob(o.dias)) o.dias = {};
  for (const iso in o.dias) {
    if (!RE_DIA.test(iso)) { delete o.dias[iso]; continue; }
    const d = ob(o.dias[iso]) ? o.dias[iso] : (o.dias[iso] = {});
    if (!ob(d.ref)) d.ref = {};
    for (const k in d.ref) d.ref[k] = itens(d.ref[k]);
    d.agua = li(d.agua).filter(a => ob(a) && nu(a.ml)); d.agua.forEach(a => { a.ml = Number(a.ml); if (!/^\d{1,2}:\d\d$/.test(a.h)) a.h = ''; });
    d.cardio = li(d.cardio).filter(c => ob(c) && nu(c.min)); d.cardio.forEach(c => { c.min = Number(c.min); c.kcal = nu(c.kcal) ? Number(c.kcal) : 0; });
    if (!ob(d.treino)) d.treino = null;
    else {
      if (!Number.isInteger(d.treino.idx) || d.treino.idx < 0) d.treino.idx = 0;
      if (!ob(d.treino.s)) d.treino.s = {};
      for (const k in d.treino.s) d.treino.s[k] = li(d.treino.s[k]).map(x => ob(x) ? x : {});
      if (d.treino.ex !== undefined && !Array.isArray(d.treino.ex)) delete d.treino.ex;
    }
  }
  o.sono = li(o.sono).filter(s => ob(s) && RE_MOMENTO.test(s.ini) && RE_MOMENTO.test(s.fim));
  o.sono.forEach((s, i) => { if (!/^[\w-]+$/.test(s.id)) s.id = 'S' + i + '-' + s.ini.replace(/\D/g, ''); s.q = clamp(Math.round(Number(s.q)) || 0, 0, 5); });
  if (!RE_MOMENTO.test(o.sonoAberto)) o.sonoAberto = null;
  o.peso = comDia(o.peso).filter(x => nu(x.kg) && Number(x.kg) > 0); o.peso.forEach(x => { x.kg = Number(x.kg); });
  o.medidas = comDia(o.medidas); o.bio = comDia(o.bio); o.fotos = comDia(o.fotos).filter(f => tx(f.id));
  o.meus = li(o.meus).filter(m => ob(m) && tx(m.id) && tx(m.nome));
  o.meus.forEach(m => { ['kcal', 'p', 'c', 'g'].forEach(k => { m[k] = nu(m[k]) ? Number(m[k]) : 0; }); ['fibra', 'sodio', 'acucar', 'sat'].forEach(k => { if (m[k] != null) m[k] = nu(m[k]) ? Number(m[k]) : null; }); });
  o.modelos = li(o.modelos).filter(m => ob(m) && tx(m.id)); o.modelos.forEach(m => { m.nome = tx(m.nome) ? m.nome : 'Refeição pronta'; m.itens = itens(m.itens); });
  ['favs', 'recentes'].forEach(k => { o[k] = li(o[k]).filter(tx); });
  ['ultG', 'plantaoDias', 'notasCorpo'].forEach(k => { if (!ob(o[k])) o[k] = {}; });
  /* perfil sem idade, altura ou peso não dá conta nenhuma: a pessoa preenche de novo */
  const p = o.perfil;
  if (!ob(p) || !['idade', 'altura', 'peso'].every(k => nu(p[k]) && Number(p[k]) > 0)) o.perfil = null;
  else {
    ['idade', 'altura', 'peso'].forEach(k => { p[k] = Number(p[k]); });
    const opcao = (k, l, v) => { if (!l.includes(p[k])) p[k] = v; };
    opcao('sexo', ['M', 'F'], 'M'); opcao('rotina', ['sentado', 'pe', 'fisico', 'plantao'], 'sentado'); opcao('objetivo', ['perder', 'manter', 'ganhar'], 'manter'); opcao('ritmo', ['leve', 'moderado', 'agressivo'], 'moderado');
    if (p.manual != null && !ob(p.manual)) p.manual = null;
  }
  const T = o.treino;
  if (!ob(T) || !Array.isArray(T.seq)) o.treino = null;
  else { T.seq = T.seq.filter(ob); T.seq.forEach(t => { t.ex = li(t.ex).filter(x => ob(x) && tx(x.id)); }); ['dias', 'equip'].forEach(k => { T[k] = li(T[k]); }); }
  if (!ob(o.cardio) || !tx(o.cardio.cod) || !nu(o.cardio.min)) o.cardio = null; else o.cardio.min = Number(o.cardio.min);
  if (!ob(o.jejum) || !JEJUNS[o.jejum.tipo]) o.jejum = null; else if (!soTexto(/^\d{1,2}:\d{2}$/).test(o.jejum.inicio)) o.jejum.inicio = '12:00';
  const P = o.plantao;
  if (!ob(P) || !['12x36', '24x48', '24x72', 'manual'].includes(P.tipo)) o.plantao = null;
  else if (!RE_DIA.test(P.inicio)) { if (P.tipo === 'manual') P.inicio = hojeISO(); else o.plantao = null; }
  const c = o.cfg; c.copo = clamp(Math.round(Number(c.copo)) || 250, 50, 2000); c.evitar = li(c.evitar).filter(tx);
  ['refeicoes', 'refeicoesAntesJejum'].forEach(k => { if (c[k] === undefined) return; c[k] = li(c[k]).filter(x => ORDEM_REF.includes(x)); if (!c[k].length) c[k] = padrao().cfg.refeicoes; });
}
/* roda a cada abertura e a cada cópia importada: precisa poder rodar mais de uma vez sem estragar nada */
function migrar(o) {
  const p = padrao();
  for (const k in p) if (o[k] === undefined || o[k] === null && p[k] !== null) o[k] = p[k];
  if (!o.cfg || typeof o.cfg !== 'object' || Array.isArray(o.cfg)) o.cfg = p.cfg;
  sanear(o);
  if (!o.cfg.refJejum) refeicoesJejumAntigo(o);
  for (const k in p.cfg) if (o.cfg[k] === undefined) o.cfg[k] = p.cfg[k];
  if (o.treino) delete o.treino.nivel; /* campo antigo, nunca usado */
  delete o.cfg.mostrarEsp; /* 1.6: produtos diet/light aparecem sempre; as papinhas saíram da tabela */
  /* 1.6: os pares "c/ sal" e "s/ sal" viraram um item só; troca os códigos antigos pelo que ficou */
  const AL = window.ALIM_ALIAS || {};
  const r = id => AL[id] || id;
  for (const iso in o.dias) {
    const d = o.dias[iso]; if (!d || !d.ref) continue;
    for (const k in d.ref) (d.ref[k] || []).forEach(it => { if (it.f) it.f = r(it.f); });
  }
  (o.modelos || []).forEach(m => (m.itens || []).forEach(it => { if (it.f) it.f = r(it.f); }));
  const unicos = l => Array.from(new Set((l || []).map(r)));
  o.recentes = unicos(o.recentes); o.favs = unicos(o.favs); o.cfg.evitar = unicos(o.cfg.evitar);
  const ug = {}; for (const k in o.ultG) ug[r(k)] = o.ultG[k]; o.ultG = ug;
  /* 1.6: a cintura ficava também no registro de peso; agora fica só em Medidas */
  (o.peso || []).forEach(x => {
    if (x.cintura) {
      let m = o.medidas.find(y => y.d === x.d);
      if (!m) { m = { d: x.d }; o.medidas.push(m); }
      if (m.cintura == null) m.cintura = x.cintura;
    }
    delete x.cintura;
  });
  /* 1.7.3: cada alimento pode ser marcado como comido; só o marcado conta nos macros.
     Na primeira vez, o que já estava registrado até hoje vira "comido" (os totais não mudam);
     dias futuros eram planejamento e ficam por marcar. */
  if ((o.schema || 1) < 4) {
    const h = hojeISO();
    for (const iso in o.dias) { const d = o.dias[iso]; if (!d || !d.ref) continue; for (const k in d.ref) (d.ref[k] || []).forEach(it => { if (it.ok === undefined) it.ok = iso <= h; }); }
  }
  o.schema = SCHEMA;
  return o;
}
/* 1.8: arquivo que veio de fora entra na tela em dezenas de lugares: os sinais que abrem código viram os parecidos na leitura */
function limparTextos(v) {
  if (typeof v === 'string') return v.replace(/[<>"]/g, c => ({ '<': '‹', '>': '›', '"': '”' }[c]));
  if (Array.isArray(v)) return v.map(limparTextos);
  return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [limparTextos(k), limparTextos(x)])) : v;
}
/* cópias guardadas à parte, da que faz menos falta para a que faz mais: [chave, nome, arquivo].
   Antes da primeira conversão da 1.6 e da 1.8, os dados ficam guardados como estavam (Eu › Meus dados › baixar),
   e assim dá para voltar à versão anterior sem perder nada. Se não couber, a pessoa baixa na hora. */
const KEY_ANTES = 'dieta_treino_v1_antes_1_6', KEY_ANTES_18 = 'dieta_treino_v1_antes_1_8';
const KEY_ANTES_IMPORT = KEY + '_antes_import', KEY_ILEGIVEL = KEY + '_ilegivel';
const COPIAS = {
  v16: [KEY_ANTES, 'de antes da versão 1.6', 'forja-copia-antes-1.6.json'],
  v18: [KEY_ANTES_18, 'de antes da versão 1.8', 'forja-copia-antes-1.8.json'],
  imp: [KEY_ANTES_IMPORT, 'de antes da importação', 'forja-copia-antes-importar.json'],
  ruim: [KEY_ILEGIVEL, 'dos dados que não abriram', 'forja-dados-que-nao-abriram.json']
};
let textoAntes = null; /* só fica preenchido se não coube guardar a cópia */
let textoIlegivel = null; /* idem, para os dados que não abriram */
let ultimoTxt = null; /* o que está gravado, pelo que esta janela sabe (para notar quando outra janela gravou) */
let erroSalvar = false;
function lerCopia(q) { let t = null; try { t = localStorage.getItem(COPIAS[q][0]); } catch (e) { } return t || (q === 'v18' ? textoAntes : q === 'ruim' ? textoIlegivel : null); }
function carregar() {
  let t = null;
  try {
    t = localStorage.getItem(KEY); ultimoTxt = t; if (!t) return padrao();
    const o = JSON.parse(t); if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('dados em formato desconhecido');
    const nova = !(o.cfg && o.cfg.vista === '1.9'); /* antes de migrar(), que preenche o campo */
    const velha = (o.schema || 0) < 5; /* 4 é a 1.7.3 */
    if (velha && !localStorage.getItem(KEY_ANTES_18)) {
      try { localStorage.setItem(KEY_ANTES_18, t); } catch (e) { textoAntes = t; }
    }
    const n = migrar(o);
    if (nova && (n.perfil || Object.keys(n.dias).length)) n.cfg.novidades = '1.9'; n.cfg.vista = '1.9'; /* cartão "O que mudou", até a pessoa tocar em Entendi */
    return n;
  }
  catch (e) {
    console.error(e);
    /* 1.8: o que não abriu vai para uma chave à parte antes que o primeiro toque grave por cima */
    if (t) {
      try { localStorage.setItem(KEY_ILEGIVEL, t); }
      catch (e1) { try { localStorage.removeItem(KEY); localStorage.setItem(KEY_ILEGIVEL, t); } catch (e2) { textoIlegivel = t; try { localStorage.setItem(KEY, t); } catch (e3) { } } }
      try { ultimoTxt = localStorage.getItem(KEY); } catch (e4) { }
    }
    return padrao();
  }
}
function baixarTexto(texto, nome) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' })); a.download = nome;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
let _metas = null, _folgas = null; /* cache das metas e dos treinos que pulam o plantão: limpos a cada salvar() e render() */
let S = carregar();
/* pede ao navegador para não apagar os dados sozinho (Safari/Chrome podem limpar armazenamento de sites pouco abertos) */
let armazenamentoPersistente = null;
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then(p => p ? true : navigator.storage.persist()).then(p => { armazenamentoPersistente = !!p; }).catch(() => { });
}
function salvar() {
  _metas = _folgas = null;
  const tb = $('.toast.com-b'); if (tb) tb.remove(); /* 1.9: mudou outra coisa: o Desfazer de antes não vale mais, senão apagaria o que veio depois */
  const txt = JSON.stringify(S);
  const gravar = () => { localStorage.setItem(KEY, txt); ultimoTxt = txt; erroSalvar = false; };
  try { gravar(); return; }
  catch (e) {
    /* sem espaço: os dados de hoje valem mais que as cópias antigas. Se nem assim couber, a cópia volta para o lugar */
    if (/quota/i.test(e.name || '')) for (const q of ['v16', 'v18', 'imp']) {
      let c = null; try { c = localStorage.getItem(COPIAS[q][0]); if (!c) continue; localStorage.removeItem(COPIAS[q][0]); gravar(); toast('Espaço cheio: apaguei a cópia ' + COPIAS[q][1] + ' para salvar seus dados.'); return; }
      catch (e2) { try { if (c) localStorage.setItem(COPIAS[q][0], c); } catch (e3) { } }
    }
  }
  erroSalvar = true; toast('');
}
function dia(iso, criar) {
  let d = S.dias[iso];
  if (!d && criar) { d = S.dias[iso] = { ref: {}, agua: [], treino: null, cardio: [] }; }
  return d || null;
}
function temDados() { return Object.keys(S.dias).length > 0 || S.peso.length > 1 || !!S.treino; }
function precisaBackup() {
  if (!temDados()) return false;
  const ref = S.cfg.ultimoBackup || null; const adiado = S.cfg.backupAdiado;
  if (adiado && diffDias(adiado, hojeISO()) < 7) return false;
  if (!ref) { const dias = Object.keys(S.dias).sort(); return dias.length && diffDias(dias[0], hojeISO()) >= 7; }
  return diffDias(ref, hojeISO()) >= 14;
}

/* ===================== bases (lidas dos arquivos, não semeadas: GCM-ERR-028/029) ===================== */
const ALIM_G = window.ALIM_GRUPOS || [];
const FOODS = new Map();
const linhaAlim = r => ({ id: r[0], nome: r[1], grupo: ALIM_G[r[2]], kcal: r[3], p: r[4], c: r[5], g: r[6], fibra: r[7], sodio: r[8], acucar: r[9], sat: r[10], calcio: r[11], ferro: r[12], potassio: r[13], vitc: r[14], sal: !!r[15], sodioSemSal: r[16] == null ? null : r[16], busca: sem(r[1]) });
(window.ALIM || []).forEach(r => FOODS.set(r[0], linhaAlim(r)));
/* 1.6: as papinhas saíram da busca, mas os registros antigos que usam alguma continuam com nome e calorias */
const FORA = new Map();
(window.ALIM_FORA || []).forEach(r => FORA.set(r[0], linhaAlim(r)));
const ALIAS = window.ALIM_ALIAS || {};
/* sódio de um alimento: nos preparos unidos, quem cozinha sem sal (Eu › Ajustes) usa o valor sem sal */
function sodioDe(f) { return f.sal && S.cfg.semSal && f.sodioSemSal != null ? f.sodioSemSal : f.sodio; }
function alimento(id) {
  if (ALIAS[id]) id = ALIAS[id];
  if (FOODS.has(id)) return FOODS.get(id);
  if (FORA.has(id)) return FORA.get(id);
  const m = S.meus.find(x => x.id === id);
  return m ? Object.assign({ grupo: 'Meus alimentos', busca: sem(m.nome) }, m) : null;
}
/* lista simplificada: nome comum -> [padrão, variações da TBCA]. Os registros continuam guardando o id da TBCA. */
const SIMPLES_G = window.ALIM_SIMPLES_GRUPOS || [];
const SIMPLES = (window.ALIM_SIMPLES || []).map(r => {
  const ids = r[2].filter(id => FOODS.has(id)); const pad0 = FOODS.get(ids[0]);
  return { nome: r[0], grupo: SIMPLES_G[r[1]], ids, busca: sem(r[0]), buscaPadrao: pad0 ? pad0.busca : '' };
}).filter(x => x.ids.length);
/* 1.8: nomes curtos que o cardápio usa; a lista de alimentos também os traz, aqui é a garantia de quando ela não carregou */
[['Polenta', 'Cereais, pães e massas', 'C0143A'], ['Bebida de soja', 'Bebidas', 'C0043T']].forEach(([nome, grupo, id]) => {
  if (FOODS.has(id) && !SIMPLES.some(x => x.nome === nome || x.ids.includes(id))) SIMPLES.push({ nome, grupo, ids: [id], busca: sem(nome), buscaPadrao: FOODS.get(id).busca });
});
const SIMPLES_DE = new Map();
SIMPLES.forEach(x => SIMPLES_DE.set(x.ids[0], x));
SIMPLES.forEach(x => x.ids.forEach(id => { if (!SIMPLES_DE.has(id)) SIMPLES_DE.set(id, x); }));
function nomeAlim(id) { id = ALIAS[id] || id; const x = SIMPLES_DE.get(id); if (x) return x.nome; const f = alimento(id); return f ? f.nome : '(alimento removido)'; }
function nomeItem(it) { return it.q ? (it.q.n || 'Registro rápido') : nomeAlim(it.f); }
function especificado(id) { const x = SIMPLES_DE.get(id); return !!(x && x.ids[0] !== id); }
function detalheCurto(id) { const f = alimento(id); return f ? f.nome.split(', ').filter(t => !/^[A-Z][a-z]+ [a-z]+/.test(t)).slice(0, 5).join(', ') : ''; }
const EXS = new Map();
(window.EX || []).forEach(r => {
  EXS.set(r[0], { id: r[0], nome: r[1], en: r[2], tipo: window.EX_TIPOS[r[3]], grupo: r[4], musc1: r[5], musc2: r[6], equip: window.EX_EQUIP[r[7]], nivel: r[8], mec: r[9], met: r[10], nimg: r[11], busca: sem(r[1] + ' ' + r[2]) });
});
const EX_CUR = window.EX_CUR || {};
const CARDIO = (window.CARDIO || []).map(c => ({ cod: c[0], mod: c[1], nome: c[2], int: c[3], met: c[4] }));
function cardioCod(cod) { return CARDIO.find(c => c.cod === cod); }
function imgEx(e, i) { return 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/' + encodeURIComponent(e.id) + '/' + (i || 0) + '.jpg'; }

/* ===================== ícones ===================== */
const IC = {
  dir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  casa: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11.1 3.3a1.4 1.4 0 0 1 1.8 0l7.6 6.6c.3.3.5.7.5 1.1V20a1.4 1.4 0 0 1-1.4 1.4h-4.2a.8.8 0 0 1-.8-.8v-4.8a.8.8 0 0 0-.8-.8h-3.6a.8.8 0 0 0-.8.8v4.8a.8.8 0 0 1-.8.8H4.4A1.4 1.4 0 0 1 3 20v-9c0-.4.2-.8.5-1.1z"/></svg>',
  fogo: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.6 2.2c.5 3-1 4.7-2.7 6.6C8 10.9 6 12.9 6 16a6.3 6.3 0 0 0 12.6 0c0-2.6-1.2-4.5-2.3-6-.2 1.5-.8 2.6-2 3.2.6-3.7.5-8-1.7-11zM12.3 21c-1.7 0-2.9-1.2-2.9-2.8 0-1.7 1.3-2.6 2.3-4.1 1.5 1 3.4 2.3 3.4 4.3 0 1.5-1.2 2.6-2.8 2.6z" fill-rule="evenodd"/></svg>',
  prot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 20c-1.2-2.4-1.8-6-1-9.5C4.7 7.2 6 4.5 7.5 3.5c1.2-.6 3 .2 3.5 1.3.3.9-.3 1.7-1.3 1.7H8.5c0 2 .3 4.3.8 5.5 1.5-1.3 3.5-2 5.7-1.8 3.5.4 5.5 2.8 5.5 5.3 0 3-2.5 4.9-6 4.9-3.8 0-6.5-.8-9.5-.4zM9.3 12c.4 1.2 1.2 2 2.2 2.5"/></svg>',
  carb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h18c0 4-2.5 7-5.5 8h-7C5.5 19 3 16 3 12zM5.5 12c0-1.7 1.3-2.8 2.8-2.7C8.7 7.6 10 6.5 11.8 6.5c1.9 0 3.2 1.1 3.6 2.8 1.7-.2 3.1 1 3.1 2.7M10 10v.01M14 10v.01M12 8.3v.01"/></svg>',
  gord: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="rotate(42 12 12)"><path d="M12 1.2c1.9 0 2.9 1.7 3.3 4 .5 2.7 3.700 4.300 3.700 8.600a7 7 0 0 1-14 0c0-4.300 3.200-5.900 3.700-8.600.4-2.300 1.400-4 3.300-4z"/><circle cx="12" cy="14" r="3" fill="currentColor"/></g></svg>',
  gota: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c3.5 4.3 6 7.4 6 11a6 6 0 0 1-12 0c0-3.6 2.5-6.7 6-11z"/></svg>',
  balanca: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4" width="17" height="16.5" rx="3.5"/><path d="M8 8.5a6 6 0 0 1 8 0l-2.3 2.7h-3.4z"/></svg>',
  lua: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10zM15 4h4l-4 4.5h4"/></svg>',
  sol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M5.6 18.4l1.5-1.5M16.9 7.1l1.5-1.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M8 11h8M8 15.5h5"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>',
  crono: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4.5M9.5 3h5M12 3v3M18 7.5l1.5-1.5"/></svg>',
  barra: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12h20M6 7v10M9 9v6M18 7v10M15 9v6"/></svg>',
  maquina: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M19 21V4M5 4h14M3 21h4M17 21h4M9 4v7M15 4v7M7.5 11h9v4h-9z"/></svg>',
  corpo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4.8" r="2.3"/><path d="M5 9.5h14M12 9.5v5M12 14.5l-3.5 6.5M12 14.5l3.5 6.5"/></svg>',
  hoje: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  dieta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 21V3c-2 1-3 4-3 7h3"/></svg>',
  treino: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/></svg>',
  progresso: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V4M4 20h16M8 15l4-5 3 3 5-6"/></svg>',
  eu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  mais: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  lixo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  troca: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
  cima: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
  baixo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
  estrela: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  estrela0: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  editar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'
};

/* ===================== navegação e render ===================== */
/* 1.6: cinco abas. Registrar fica em Hoje/Dieta/Treino; acompanhar (peso, medidas, fotos, cargas, sono e água) fica em Progresso. */
const ABAS = [['hoje', 'Hoje'], ['dieta', 'Dieta'], ['treino', 'Treino'], ['progresso', 'Progresso'], ['eu', 'Eu']];
let aba = 'hoje';
let dataSel = hojeISO();
let subTreino = 'hoje';
let subProg = 'semana';
let rolagem = {};
let pularRolagem = false;

window.addEventListener('scroll', () => { if (!$('.fundo')) rolagem[aba] = window.scrollY; }, { passive: true });

function irAba(a) {
  aba = a; pularRolagem = true; render();
  window.scrollTo(0, 0); rolagem[a] = 0;
}
function montarAbas() {
  $('#abas').innerHTML = ABAS.map(([k, t]) => '<button data-aba="' + k + '" class="' + (aba === k ? 'on' : '') + '"' + (aba === k ? ' aria-current="page"' : '') + '>' + (k === 'hoje' ? IC.casa : IC[k]) + '<span>' + t + '</span></button>').join('');
}
$('#abas').addEventListener('click', e => { const b = e.target.closest('button[data-aba]'); if (b) { irAba(b.dataset.aba); virarDia(); } }); /* 1.10: saiu do treino que passou da meia-noite: vai para hoje na hora */
$('#diaAnt').onclick = () => { dataSel = addDias(dataSel, -1); render(); };
$('#diaProx').onclick = () => { dataSel = addDias(dataSel, 1); render(); };
$('#pilulaData').onclick = () => folhaDia();
$('#btHoje').onclick = () => { dataSel = hojeISO(); render(); };
$('#btAvisos').onclick = () => folhaAvisos();
$('#btAjustes').onclick = () => { irAba('eu'); const a = $('#ajustes'); if (a) a.scrollIntoView({ block: 'start' }); };

/* UNIV-ERR-006: guardar e devolver a rolagem a cada redesenho */
function render() {
  _metas = _folgas = null;
  const y = rolagem[aba] || 0;
  montarAbas();
  $('#rotuloData').textContent = dataLonga(dataSel); $('#rotuloDet').textContent = detalheDia(dataSel); $('#pilulaData').setAttribute('aria-label', dataLonga(dataSel) + ', ' + detalheDia(dataSel) + '. Escolher o dia');
  /* a data só aparece onde ela muda alguma coisa */
  const usaData = aba === 'hoje' || aba === 'dieta' || (aba === 'treino' && subTreino === 'hoje');
  $('#navData').style.display = usaData ? '' : 'none'; $('#btHoje').style.display = outroDia() ? '' : 'none';
  { const r = $('#rotuloData'); if (r.scrollWidth > r.clientWidth) r.textContent = dataLonga(dataSel).replace(/^(.{3})[^,]*/, '$1'); if (r.scrollWidth > r.clientWidth) r.textContent = r.textContent.replace(/( de .{3}).*/, '$1'); }
  try { $('#btAvisos').classList.toggle('tem', avisosPendentes().length > 0); } catch (e) { }
  const fn = { hoje: telaHoje, dieta: telaDieta, treino: telaTreino, progresso: telaProgresso, eu: telaEu }[aba] || telaHoje;
  /* 1.8: um registro com defeito não pode deixar o app em branco */
  let corpo; try { corpo = fn(); } catch (e) { console.error(e); corpo = telaComDefeito(e); }
  $('#main').innerHTML = (erroSalvar ? '<div class="cartao alerta-c"><div class="cab"><h3>Seus dados não estão sendo salvos</h3></div><p class="sub">O aparelho está sem espaço ou o navegador bloqueou a gravação. O que você anotar agora se perde ao fechar o app. Exporte uma cópia, libere espaço no celular e abra o app de novo.</p><button class="btn pri bloco" data-acao="exportar">Exportar agora</button></div>' : '') + corpo;
  hidratarFotos($('#main')); acessivel($('#main'));
  $$('#main .rolax .chip.on').forEach(x => { x.parentNode.scrollLeft = Math.max(0, x.offsetLeft - 60); }); /* 1.9: a opção escolhida fica à vista */
  if (!pularRolagem) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
  pularRolagem = false;
  navTela();
}

function telaComDefeito(e) {
  return '<div class="cartao alerta-c"><div class="cab"><h3>Esta tela não abriu</h3></div><p class="sub">Algum registro está com defeito e o app não conseguiu mostrar esta parte. Seus dados continuam guardados neste aparelho e as outras abas funcionam. Exporte uma cópia antes de mexer.</p><button class="btn pri bloco" data-acao="exportar">Exportar cópia</button><p class="mini" style="margin:8px 0 0">Detalhe técnico: ' + esc(e && e.message) + '</p></div>';
}
/* 1.8: linha tocável que não é <button> vira botão para o leitor de tela e para o teclado. Se ela já tem um botão dentro
   (estrela, lixeira), o papel fica no texto, senão o leitor esconderia o botão de dentro. */
function acessivel(raiz) {
  $$('[data-acao],[data-op],[data-md],[data-var],[data-es],[data-id].res,[data-v].tipo-c,[data-p].res', raiz).forEach(el => {
    if (/^(BUTTON|INPUT|SELECT|A)$/.test(el.tagName)) return;
    const alvo = $('button', el) ? $('.txt', el) || el : el; alvo.setAttribute('role', 'button'); alvo.tabIndex = 0;
    if (el.dataset.aberto) alvo.setAttribute('aria-expanded', el.dataset.aberto); if (el.dataset.marcado) alvo.setAttribute('aria-pressed', el.dataset.marcado);
  });
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if ($('.fundo')) fecharFolha(); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button' && e.target.tagName !== 'BUTTON') { e.preventDefault(); e.target.click(); }
});

/* ===================== botão voltar do celular =====================
   Cada tela (aba + sub-aba) e cada janela aberta vira um passo no histórico do navegador.
   Voltar fecha a última janela aberta; sem janela, volta para a tela anterior; na primeira tela, sai. */
const NAV = { pendente: 0, tirar: 0, fila: [], restaurando: false, seq: 0 };
function chaveTela() { return aba + '|' + (aba === 'treino' ? subTreino : '') + '|' + (aba === 'progresso' ? subProg : ''); }
/* 1.10: ver outro dia também é um passo ("+dia" no fim da chave): o Voltar leva primeiro para hoje. O treino que passou da meia-noite não conta: é o de agora */
function outroDia() { return dataSel !== hojeISO() && (aba === 'hoje' || aba === 'dieta' || (aba === 'treino' && subTreino === 'hoje' && !treinoVivo((dia(dataSel) || {}).treino))); }
function estadoTela(extra) { return Object.assign({ forja: 1, tela: chaveTela() + (outroDia() ? '+dia' : ''), aba, subTreino, subProg }, extra || {}); }
function navEmpurra(st) { if (NAV.pendente || NAV.tirar) NAV.fila.push(st); else try { history.pushState(st, ''); } catch (e) { } }
/* chamado a cada render: se a tela mudou, vira um passo novo */
function navTela() {
  if (NAV.restaurando) return;
  const st = history.state;
  if (!st || !st.forja) { if (!NAV.pendente && !NAV.tirar) { try { history.replaceState(estadoTela(), ''); } catch (e) { } } return; } /* primeira tela: não cria passo extra */
  const f = NAV.fila[NAV.fila.length - 1], u = f || st, k = estadoTela().tela;
  if (u.tela === k) return;
  if (u.tela === k + '+dia') { /* voltou para hoje pelo botão ou pela seta: o passo do outro dia sai. Com folha fechando, navSegue chama de novo */
    if (u.folha) return;
    if (f) { NAV.fila.pop(); navTela(); } else if (!NAV.tirar && !NAV.pendente) { NAV.tirar = 1; setTimeout(navSegue, 0); }
    return;
  }
  navEmpurra(estadoTela());
}
/* fechar pelo botão da janela: tira o passo dela do histórico (sem disparar a volta de tela).
   1.8: duas janelas que fecham juntas (a pergunta e a que estava embaixo) saem num passo só: dois history.back() seguidos podem virar um */
function navTiraFolha(n) {
  const i = NAV.fila.findIndex(st => st.folha === n); if (i >= 0) { NAV.fila.splice(i, 1); return; } /* ainda nem tinha entrado no histórico */
  if (!NAV.tirar++ && !NAV.pendente) setTimeout(navSegue, 0);
}
/* tira o que falta tirar e, com o histórico no lugar, põe o que ficou esperando */
function navSegue() {
  if (NAV.tirar) { const n = NAV.tirar; NAV.tirar = 0; NAV.pendente = 1; try { history.go(-n); return; } catch (e) { NAV.pendente = 0; } }
  NAV.fila.splice(0).forEach(st => { try { history.pushState(st, ''); } catch (e) { } });
  navTela();
}
window.addEventListener('popstate', e => {
  if (NAV.pendente) { NAV.pendente = 0; navSegue(); return; }
  const abertas = $$('.fundo');
  if (abertas.length) { fecharFolha(abertas[abertas.length - 1], true); return; }
  const st = e.state;
  if (st && st.forja) {
    NAV.restaurando = true;
    if (outroDia()) dataSel = hojeISO();
    aba = st.aba || 'hoje'; subTreino = st.subTreino || 'hoje'; subProg = st.subProg || 'semana';
    if (subTreino !== 'plano') rascunho = null;
    render(); NAV.restaurando = false; navTela();
  }
});

/* ===================== folhas e confirmações =====================
   Cada folha é um elemento NOVO, criado e destruído: nenhum evento de uma caixa
   anterior encerra a seguinte (UNIV-ERR-007). */
function abrirFolha(html, aoMontar) {
  const tb = $('.toast.com-b'); if (tb) tb.remove(); /* 1.9: o Desfazer ficaria por cima dos botões da folha */
  const f = document.createElement('div');
  f.className = 'fundo';
  f.innerHTML = '<div class="folha" role="dialog" aria-modal="true" tabindex="-1"><div class="alca"></div>' + html + '</div>';
  f.addEventListener('click', e => { if (e.target === f) fecharFolha(f); });
  f._antes = document.activeElement; /* ao fechar, o foco volta para onde estava */
  document.body.appendChild(f);
  document.body.style.overflow = 'hidden';
  f._nav = ++NAV.seq; navEmpurra(estadoTela({ folha: f._nav }));
  try { f.firstChild.focus({ preventScroll: true }); } catch (e) { }
  if (aoMontar) aoMontar(f.firstChild, f);
  acessivel(f);
  if (window.MutationObserver) new MutationObserver(() => acessivel(f)).observe(f, { childList: true, subtree: true }); /* listas redesenhadas dentro da folha */
  return f;
}
/* porVoltar = a janela está fechando porque a pessoa apertou voltar (o passo já saiu do histórico) */
function fecharFolha(f, porVoltar) {
  f = f || $$('.fundo').pop();
  if (!f || !f.parentNode) return;
  if (f._aoFechar) { const fn = f._aoFechar; f._aoFechar = null; try { fn(); } catch (e) { console.error(e); } }
  f.parentNode.removeChild(f);
  if (!$('.fundo')) document.body.style.overflow = '';
  if (f._antes && f._antes.isConnected && f._antes !== document.body) try { f._antes.focus({ preventScroll: true }); } catch (e) { }
  if (!porVoltar && f._nav) navTiraFolha(f._nav);
  setTimeout(virarDia, 0);
}
/* 1.8: a resposta vem antes de fechar: fechar de outro jeito (Voltar, Esc, tocar fora) vale como "não" */
function confirmar(msg, ok, perigo) { return escolher(msg, [['', 'Cancelar', ''], ['1', ok || 'Confirmar', perigo ? 'perigo' : 'pri']], true).then(r => r === '1'); }
/* pergunta com respostas próprias: ops = [valor, texto, classe]. Devolve o valor tocado, ou null se a pessoa fechou */
function escolher(msg, ops, lado) {
  return new Promise(res => {
    const f = abrirFolha('<p style="font-size:16px;margin:4px 0 16px">' + msg + '</p><div class="' + (lado ? 'grade2' : '') + '">' + ops.map(o => '<button class="btn ' + (lado ? '' : 'bloco ') + (o[2] || '') + '"' + (lado ? '' : ' style="margin-bottom:8px;white-space:normal"') + ' data-r="' + o[0] + '">' + o[1] + '</button>').join('') + '</div>',
      el => { $$('button[data-r]', el).forEach(b => b.onclick = () => { res(b.dataset.r); fecharFolha(f); }); });
    f._aoFechar = () => res(null);
  });
}
let toastT = null;
function toast(msg, desfaz) { /* 1.9: desfaz = função que volta atrás; vira um botão no aviso */
  if (erroSalvar) msg = 'NÃO FOI SALVO: sem espaço no aparelho. Exporte uma cópia em Eu.'; /* 1.8: antes o "Adicionado" cobria o aviso */
  if (!msg) return;
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.toggle('com-b', !!desfaz);
  if (desfaz && !erroSalvar) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Desfazer'; b.onclick = () => { t.remove(); desfaz(); }; t.appendChild(b); }
  clearTimeout(toastT); toastT = setTimeout(() => t.remove(), Math.max(desfaz ? 6000 : 2600, msg.length * 55));
}

/* ===================== metas (perfil) ===================== */
/* [nome, fator da conta antiga, fator da conta nova]. 1.8: a FAO/OMS/ONU põe a vida sedentária em 1,40 ou mais; o 1,2 de antes
   é de quem quase não se mexe. A meta de quem já usava só muda se a pessoa escolher (S.cfg.contaGasto: 'nova' ou 'antiga'). */
const ROTINAS = { sentado: ['Trabalho sentado', 1.2, 1.40], pe: ['Em pé / caminhando', 1.35, 1.55], fisico: ['Trabalho físico pesado', 1.5, 1.75], plantao: ['Plantão 12x36 (escala)', 1.3, 1.50] };
function contaGasto() { return S.cfg.contaGasto === 'nova' ? 'nova' : 'antiga'; }
const OBJETIVOS = { perder: 'Perder gordura', manter: 'Manter o peso', ganhar: 'Ganhar massa' };
const RITMOS = { leve: 'Leve', moderado: 'Moderado', agressivo: 'Agressivo' };
const AJ = { perder: { leve: -0.10, moderado: -0.18, agressivo: -0.25 }, manter: { leve: 0, moderado: 0, agressivo: 0 }, ganhar: { leve: 0.05, moderado: 0.10, agressivo: 0.15 } };

function pesoAtual() {
  const h = hojeISO(); const l = S.peso.filter(x => x.d <= h); /* 1.8: pesagem com data futura (engano) não vira o peso atual */
  if (l.length) return l.sort((a, b) => a.d < b.d ? -1 : 1).pop().kg;
  return S.perfil ? S.perfil.peso : null;
}
/* 1.8: os próximos 84 dias (múltiplo de 7 e das escalas de 2, 3 e 4 dias) como o calendário marca: true = dia de treino */
function calendarioTreinos(T = S.treino) {
  const h = hojeISO(), l = []; let ontem = false;
  for (let i = 0; i < 84; i++) {
    const x = addDias(h, i); let t = false;
    if (T && (!T.seq || T.seq.length)) t = (T.freq === 'alt' ? !ontem : T.dias.includes(diaSemana(x))) && !(T.evitarPlantao && ehPlantao(x));
    l.push(t); ontem = t;
  }
  return l;
}
/* treinos por semana que o plano marca de verdade: os que caem no plantão não são feitos e não entram no gasto nem no volume */
function sessoesSemana(T = S.treino) { /* T: também um plano que ainda está sendo montado (sem T.seq) */
  if (!T || (T.seq && !T.seq.length)) return 0;
  const cheio = T.freq === 'alt' ? 3.5 : T.dias.length;
  if (!(T.evitarPlantao && S.plantao)) return cheio;
  /* escala marcada à mão: os plantões futuros ainda não estão no calendário, vale o número por mês */
  if (S.plantao.tipo === 'manual') return Math.min(cheio, (T.freq === 'alt' ? 7 : cheio) * (1 - fracaoPlantao()));
  return Math.min(cheio, calendarioTreinos(T).filter(Boolean).length / 12);
}
function cardioSemana() { return S.cardio ? (S.cardio.vezes || 0) : 0; }
/* vezes por semana que o app consegue marcar (mesma regra de cardioDoDia): "depois da musculação" não passa dos dias de treino */
function cardiosMarcados(C = S.cardio) {
  if (!C) return 0;
  const cal = calendarioTreinos(), T = S.treino; let n = 0;
  const pLeve = T && T.seq.length ? T.seq.filter(x => x.leve).length / T.seq.length : 0, h = hojeISO(), intenso = JEITOS.includes(C.tipo);
  /* escala marcada à mão: os plantões futuros não estão no calendário, então vale a proporção por mês, como em sessoesSemana */
  const mTr = cal.filter(Boolean).length / 12, manual = T && T.evitarPlantao && S.plantao && S.plantao.tipo === 'manual', k = manual && mTr ? Math.min(1, sessoesSemana() / mTr) : 1;
  for (let i = 0; i < 84; i += 7) {
    const sem = cal.slice(i, i + 7), tr = sem.filter(Boolean).length * k, leves = tr * pLeve; /* dia ativo do plano sempre leva cardio leve; o intenso não entra nele */
    const fora = !(T && T.evitarPlantao) ? 0 : manual ? Math.max(0, 7 * fracaoPlantao()) : sem.filter((x, j) => !x && ehPlantao(addDias(h, i + j))).length;
    const cand = Math.max(0, (C.quando === 'apos' ? tr : Math.min(7 - fora, C.quando === 'folga' ? 7 - tr + leves - fora : 7 - fora)) - (intenso ? leves : 0));
    n += Math.max(intenso ? 0 : leves, Math.min(cand, C.vezes || 3));
  }
  return n / 12;
}
/* 1.8: MET médio da sessão. Nos intervalados, código de exercício contínuo (ex.: corrida a 16 km/h) vale só para os tiros;
   a recuperação entra a 3,5 MET. Os três códigos abaixo o Compendium já mediu com as pausas (menos no Sprint, que tem 4 min leves por tiro). */
const MET_RECUPERA = 3.5, MET_COM_PAUSA = ['01305', '02210', '02214'];
function metMedio(cod, tipo) {
  const c = cardioCod(cod); if (!c) return 0;
  const hi = (TIPOS_CARDIO[tipo] || {}).hiit;
  if (!hi || (tipo !== 'sit' && MET_COM_PAUSA.includes(cod))) return c.met;
  return (c.met * hi.trab + Math.min(MET_RECUPERA, c.met) * hi.desc) / (hi.trab + hi.desc);
}
/* gasto líquido do cardio planejado, em kcal por dia: tira 1 MET, que já está no gasto de base */
function cardioKcalDia(kg) {
  const C = S.cardio; if (!C) return 0;
  return Math.max(0, metMedio(C.cod, C.tipo) - 1) * kg * (C.min || 0) / 60 * cardiosMarcados() / 7;
}
/* 1.8: quem não deve fazer dieta de perder peso, keto/no carb ou jejum. A escolha da pessoa fica guardada; a conta é que usa a opção segura. */
function travasDe(p, kg) {
  const imc = (kg || pesoAtual() || p.peso) / Math.pow(p.altura / 100, 2);
  const menor = p.idade < 18, gest = p.sexo === 'F' && !!p.gestacao, magro = imc < 18.5;
  return {
    menor, gest, magro, perder: menor || gest || magro, estilo: menor || gest, jejum: gest || menor || magro,
    motivo: menor ? 'Com menos de 18 anos' : gest ? (p.gestacao === 'amamentando' ? 'Na amamentação' : 'Na gestação') : magro ? 'Com o IMC abaixo de 18,5 (peso baixo para a altura)' : ''
  };
}
function pisoKcal() { return S.perfil && S.perfil.sexo === 'M' ? 1500 : 1200; }
/* ajuste de tendência que vale na conta em uso: o ajuste para cima feito na conta antiga compensava o gasto baixo dela; na nova não soma de novo */
function ajusteVale(conta) { const p = S.perfil, a = p.ajusteKcal || 0; return conta === 'nova' && a > 0 && p.ajusteConta !== 'nova' ? 0 : a; }
/* metas do nutricionista: [nome, mínimo, máximo, unidade]. O que foi gravado por engano na versão antiga (negativo, 3 ml de água) é ignorado, não apagado. */
const FAIXA_META = { kcal: ['Calorias', 800, 6000, 'kcal'], prot: ['Proteína', 20, 400, 'g'], carb: ['Carboidrato', 0, 900, 'g'], gord: ['Gordura', 10, 400, 'g'], agua: ['Água', 500, 6000, 'ml'] };
function metasDigitadas() {
  const a = (S.perfil && S.perfil.manual) || {}, r = {};
  for (const k in FAIXA_META) if (a[k] != null && a[k] >= FAIXA_META[k][1] && a[k] <= FAIXA_META[k][2]) r[k] = a[k];
  return r;
}
function calcMetas() {
  if (_metas && _metas.perfil === S.perfil) return _metas.r;
  const r = calcMetas0(); _metas = { perfil: S.perfil, r }; return r;
}
/* conta: 'nova' ou 'antiga' para comparar as duas; sem nada, a que a pessoa usa */
function calcMetas0(conta) {
  const p = S.perfil; if (!p) return null;
  conta = conta || contaGasto(); const nova = conta === 'nova';
  const kg = pesoAtual() || p.peso, cm = p.altura, idade = p.idade;
  const avisos = [];
  /* 1.8: travas. Barrar = calcular com "manter" e com a Equilibrada, e dizer por quê */
  const T = travasDe(p, kg); const salvo = ESTILOS[p.estilo] ? p.estilo : 'padrao';
  const obj = T.perder && p.objetivo === 'perder' ? 'manter' : p.objetivo;
  const est = T.estilo && (salvo === 'keto' || salvo === 'nocarb') ? 'padrao' : salvo;
  if (obj !== p.objetivo) avisos.push(T.motivo + ', o app não calcula dieta para perder peso: a meta abaixo é para manter. Seu objetivo continua guardado no perfil. Procure um profissional de saúde.');
  if (est !== salvo) avisos.push(T.motivo + ', a dieta ' + ESTILOS[salvo].nome + ' não é indicada: o app usa a Equilibrada. Sua escolha continua guardada.');
  if (T.menor) avisos.push('A conta do app foi feita para adultos e costuma mostrar menos calorias do que um adolescente precisa. Confirme as metas com médico ou nutricionista.');
  if (T.gest) avisos.push('A gestação e a amamentação pedem mais energia do que esta conta mostra. Siga a orientação do seu pré-natal ou nutricionista.');
  if (idade >= 65 && obj === 'perder') avisos.push('A partir dos 65 anos, emagrecer também tira músculo. ' + ((p.ritmo || 'moderado') !== 'leve' ? 'Prefira o ritmo leve (Perfil › Editar), faça' : 'Mantenha o ritmo leve, faça') + ' musculação e converse com seu médico.');
  const tmb = p.bf ? 370 + 21.6 * (kg * (1 - p.bf / 100)) : 10 * kg + 6.25 * cm - 5 * idade + (p.sexo === 'M' ? 5 : -161);
  const base = (ROTINAS[p.rotina] || ROTINAS.sentado)[nova ? 2 : 1]; const sessoes = sessoesSemana();
  /* 1.8: na conta nova o cardio sai do fator e entra pelos minutos e pela intensidade do plano */
  const cardioDia = nova ? cardioKcalDia(kg) : 0;
  const fator = base + Math.min(0.175, 0.025 * sessoes) + (nova ? 0 : Math.min(0.06, 0.012 * cardioSemana()));
  const getFormula = tmb * fator + cardioDia;
  const real = gastoReal(getFormula);
  const usaReal = !!(p.usarReal && real);
  const get = usaReal ? real.kcal : getFormula;
  /* com o gasto real, o ajuste manual de tendência deixa de fazer sentido: o próprio gasto real já se corrige */
  const ajuste = usaReal ? 0 : T.perder ? Math.max(0, ajusteVale(conta)) : ajusteVale(conta);
  let kcal = Math.round(get * (1 + AJ[obj][p.ritmo || 'moderado']) + ajuste);
  const piso = pisoKcal(), m = metasDigitadas();
  /* 1.8: três macros digitados sem as calorias: a meta é a soma deles */
  const digitada = m.kcal || (m.prot && m.carb != null && m.gord ? Math.round(m.prot * 4 + m.carb * 4 + m.gord * 9) : 0);
  if (digitada) { if (digitada < piso) avisos.push('A meta digitada (' + fmt(digitada) + ' kcal) está abaixo do mínimo seguro de ' + fmt(piso) + ' kcal. Só siga com acompanhamento profissional.'); }
  else if (kcal < piso) {
    kcal = piso;
    avisos.push(piso >= get ? 'O mínimo seguro (' + fmt(piso) + ' kcal) é igual ou maior que o seu gasto estimado (' + fmt(get) + ' kcal): com esta meta você não emagrece e pode até ganhar peso.' + (obj === 'perder' ? ' Para emagrecer, aumente a atividade.' : '')
      : 'A meta ficou abaixo do mínimo seguro e foi limitada a ' + fmt(piso) + ' kcal. Para ir abaixo disso, só com acompanhamento profissional.');
  }
  const fora = Object.keys(FAIXA_META).filter(k => p.manual && p.manual[k] != null && m[k] == null).map(k => FAIXA_META[k][0].toLowerCase());
  if (fora.length) avisos.push('Meta digitada fora da faixa e não usada: ' + fora.join(', ') + '. Confira em De onde sai minha meta › Números do nutricionista.');
  const kcalFinal = digitada || kcal; /* macros sempre fecham com a meta de calorias que vale (manual ou automática) */
  const imc = kg / Math.pow(cm / 100, 2);
  const refKg = Math.min(kg, 27.5 * Math.pow(cm / 100, 2)); /* 1.8: sem o degrau que havia no IMC 30 */
  /* sem musculação no plano, 1,6 g/kg basta (só na conta nova, para não mexer na meta de quem já usa) */
  const protKg = p.protKg || (nova && !S.treino ? 1.6 : { perder: 2.0, manter: 1.8, ganhar: 2.0 }[obj]);
  const gordKg = p.gordKg || (obj === 'perder' ? 0.8 : 0.9);
  let prot = m.prot || Math.round(protKg * refKg);
  let gord = m.gord || Math.round(Math.max(gordKg * refKg, 0.2 * kcalFinal / 9));
  const sobraC = () => Math.round((kcalFinal - prot * 4 - gord * 9) / 4), sobraG = c => Math.max(0, Math.round((kcalFinal - prot * 4 - c * 4) / 9));
  let carb = m.carb != null ? m.carb : sobraC(), aperto = false;
  if (m.carb != null) { if (!m.gord) gord = sobraG(carb); }
  else {
    if (carb < 50 && (est === 'padrao' || est === 'lowcarb')) {
      /* 1.8: faltou carboidrato: baixa a gordura até 0,6 g/kg e depois a proteína até 1,6 g/kg, sem tocar no que a pessoa digitou */
      const g0 = gord, p0 = prot;
      if (!m.gord && !p.gordKg) { gord = Math.min(gord, Math.max(Math.ceil(Math.max(0.6 * refKg, 0.2 * kcalFinal / 9)), Math.floor(gord - (50 - carb) * 4 / 9))); carb = sobraC(); }
      if (carb < 50 && !m.prot && !p.protKg) { prot = Math.min(prot, Math.max(Math.ceil(1.6 * refKg), prot - (50 - carb))); carb = sobraC(); }
      carb = Math.max(0, carb); aperto = gord < g0 || prot < p0;
    }
    if (est !== 'padrao') {
      /* estilos com pouco carboidrato: o carbo é fixado e a gordura completa as calorias. 1.8: low carb nunca passa da Equilibrada */
      const c = ESTILOS[est].carb(kcalFinal); carb = est === 'lowcarb' ? Math.min(c, carb) : c;
      if (!m.gord) gord = sobraG(carb);
    } else if (carb < 50) avisos.push('Sobrou pouco carboidrato com essa proteína e gordura. Considere reduzir a proteína por kg ou um ritmo mais leve.');
  }
  if (m.carb != null && !m.gord && gord < Math.round(0.2 * kcalFinal / 9)) avisos.push('Com esses números sobram só ' + gord + ' g de gordura. Confira o carboidrato e as calorias digitados ou preencha também a gordura.');
  const soma = prot * 4 + carb * 4 + gord * 9;
  if (Math.abs(soma - kcalFinal) > 100) avisos.push('Proteína, carboidrato e gordura somam ' + fmt(soma) + ' kcal, mas a meta é de ' + fmt(kcalFinal) + ' kcal. Confira os números que você digitou.');
  /* 1.8: água pelo peso de referência e com teto; acima disso só com orientação */
  const agua = clamp(Math.round(35 * refKg / 50) * 50, 1500, 3500);
  return {
    tmb: Math.round(tmb), get: Math.round(get), getFormula: Math.round(getFormula), real, usaReal, fator, imc, refKg, kg,
    kcal: kcalFinal, prot, carb, gord,
    fibra: est === 'nocarb' ? 0 : est === 'keto' ? 15 : Math.max(25, Math.round(14 * kcalFinal / 1000)), agua: m.agua || agua, avisos, estilo: est,
    manual: Object.keys(m).length > 0, macroManual: !!(m.kcal || m.prot || m.carb != null || m.gord), kcalManual: !!digitada, aguaManual: !!m.agua,
    conta, cardioDia: Math.round(cardioDia), sessoes, ajuste, piso, objetivo: obj, travas: T, barrado: obj !== p.objetivo || est !== salvo, aperto
  };
}
/* ===================== estilos de dieta e jejum intermitente ===================== */
const ESTILOS = {
  padrao: { nome: 'Equilibrada', curto: 'Equilibrada', carb: null, desc: 'Proteína e gordura pelo seu peso; o carboidrato completa as calorias. Com meta baixa sobra menos carboidrato; com meta alta, mais.' },
  lowcarb: { nome: 'Low carb', curto: 'Low carb', carb: k => Math.min(130, Math.round(k * 0.25 / 4)), desc: 'Até 130 g de carboidrato por dia (menos de 26% das calorias). Arroz, pão e frutas em porções menores; mais proteína, gordura boa e verduras.' },
  keto: { nome: 'Cetogênica (keto)', curto: 'Keto', carb: () => 30, desc: '20–50 g de carboidrato por dia (o app usa 30 g), para o corpo entrar em cetose. Carnes, ovos, queijos, azeite, abacate, castanhas e verduras pobres em amido. Sem arroz, pão, feijão, açúcar e quase sem fruta.' },
  nocarb: { nome: 'No carb (carnívora)', curto: 'No carb', carb: () => 10, desc: 'Praticamente zero carboidrato: só alimentos de origem animal (carnes, ovos, queijos, manteiga). É a mais restritiva: sem fibras e com pouca vitamina C.' }
};
const AVISOS_ESTILO = {
  lowcarb: 'Converse com seu médico antes se usa remédio para diabetes ou pressão: as doses podem precisar de ajuste.',
  keto: 'Não indicada na gravidez ou amamentação, com remédios da classe SGLT2 (ex.: dapagliflozina, empagliflozina), insulina ou sulfonilureia sem acompanhamento médico, nem com doença do fígado, rins ou pâncreas. Na 1ª semana pode dar a "gripe keto" (cansaço, dor de cabeça): beba bastante água e capriche no sal, a não ser que tenha pressão alta. O peso cai rápido no começo por perda de água; a gordura vem depois. Faça exames de colesterol: em algumas pessoas o LDL sobe bastante.',
  nocarb: 'Ainda não existe estudo controlado sobre ela: o maior é uma pesquisa com 2.029 praticantes, que relataram os próprios resultados. O LDL costuma subir e as fibras vão a zero. Valem os mesmos cuidados da cetogênica. Faça só com acompanhamento médico e exames (colesterol, vitamina C, ácido úrico, rins).'
};
function minutosAgora() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
function hhmm(min) { min = ((Math.round(min) % 1440) + 1440) % 1440; return pad(Math.floor(min / 60)) + ':' + pad(min % 60); }
/* 1.8: na gestação, na amamentação, antes dos 18 anos e com peso baixo, o jejum fica guardado, mas desligado */
function jejumAtivo() { return S.jejum && !(S.perfil && travasDe(S.perfil).jejum) ? S.jejum : null; }
function janelaJejum() {
  const J = jejumAtivo(); if (!J || !JEJUNS[J.tipo]) return null;
  const jejumH = JEJUNS[J.tipo][0]; const comer = (24 - jejumH) * 60;
  const [hh, mm] = J.inicio.split(':').map(Number); const ini = hh * 60 + mm; const fim = (ini + comer) % 1440;
  return { jejumH, comerMin: comer, ini, fim };
}
function statusJejum() {
  const w = janelaJejum(); if (!w) return null;
  const agora = minutosAgora(); const desdeIni = ((agora - w.ini) % 1440 + 1440) % 1440;
  if (desdeIni < w.comerMin) return { aberto: true, resta: w.comerMin - desdeIni, w };
  const emJejum = desdeIni - w.comerMin; return { aberto: false, feito: emJejum, total: w.jejumH * 60, resta: w.jejumH * 60 - emJejum, w };
}
/* refeições que cabem na janela de alimentação (pelos horários típicos de cada uma) */
function refeicoesNaJanela(w) {
  /* 1.8: a janela que abre até 1h30 depois do horário típico ainda pega a refeição: quem abre às 13:00 almoça às 13:00 */
  const dentro = h => { const m = h * 60; const d = ((m - w.ini) % 1440 + 1440) % 1440; return d <= w.comerMin || d >= 1440 - 90; };
  const principais = ['almoco', 'jantar'], meio = ((w.ini + w.comerMin / 2) / 60) % 24;
  const principal = meio >= 5 && meio < 16 ? 'almoco' : 'jantar';
  if (w.comerMin <= 120) return [principal]; /* OMAD: a refeição única é sempre almoço ou jantar */
  let l = ORDEM_REF.filter(k => dentro(HORA_REF[k]));
  if (!l.some(k => principais.includes(k))) l = ORDEM_REF.filter(k => l.includes(k) || k === principal);
  if (l.length > 4) l = l.filter(k => k !== 'lanche1' && k !== 'ceia');
  return l;
}
function cartaoJejum() {
  const st = statusJejum(); if (!st) return '';
  const J = S.jejum;
  if (st.aberto) return '<div class="cartao"><div class="cab"><h2>Jejum ' + esc(J.tipo) + '</h2><span class="tag ok-t">janela aberta</span></div><div class="linha-flex">' + anel(st.w.comerMin - st.resta, st.w.comerMin, 'var(--ok)', '<div class="grande" style="font-size:22px">' + hm(st.resta) + '</div><div class="mini">para comer</div>') + '<div class="sub">Pode comer até as <b>' + hhmm(st.w.fim) + '</b>.<br>Depois começa o jejum de ' + st.w.jejumH + ' h. Água, café e chá sem açúcar estão liberados.</div></div></div>';
  return '<div class="cartao"><div class="cab"><h2>Jejum ' + esc(J.tipo) + '</h2><span class="tag">em jejum</span></div><div class="linha-flex">' + anel(st.feito, st.total, 'var(--acento)', '<div class="grande" style="font-size:22px">' + hm(st.feito) + '</div><div class="mini">de ' + st.w.jejumH + ' h</div>') + '<div class="sub">A janela abre às <b>' + hhmm(st.w.ini) + '</b> (faltam ' + hm(st.resta) + ').<br>Água, café e chá sem açúcar não quebram o jejum.</div></div></div>';
}

/* ponto do meio de uma lista em ordem; com quantidade par, a média dos dois do centro */
function mediana(l) { const i = l.length >> 1; return !l.length ? 0 : l.length % 2 ? l[i] : (l[i - 1] + l[i]) / 2; }
/* a partir de quantas calorias um dia conta como completo no resumo da semana e no relatório (régua do gasto real, nos últimos 28 dias; ver diaCheio) */
function corteDia() {
  const m = calcMetas(), h = hojeISO(), ks = [];
  for (let i = 1; i <= 28; i++) { const x = addDias(h, -i), v = planoPendente(x) ? 0 : totaisDia(x).kcal; if (v > 0) ks.push(v); }
  ks.sort((a, b) => a - b); return Math.max(300, m ? 0.45 * m.getFormula : 0, 0.7 * mediana(ks));
}
/* o dia conta como completo quando passa do corte ou, para quem tem meta baixa ou trocou de objetivo há pouco, de 70% da meta do próprio dia */
function diaCheio(kcal, corte, md) { return kcal >= Math.max(300, md ? Math.min(corte, 0.7 * md.kcal) : corte); }
/* média de calorias dos dias completos entre duas datas. Ficam de fora: hoje (ainda não acabou), dia com cardápio sem resposta
   e dia anotado pela metade (1.8: menos de 70% do dia típico da própria pessoa). */
function diasCompletos(ini, fim, getFormula) {
  const h = hojeISO(), ks = [];
  for (let x = ini; x < fim && x < h; x = addDias(x, 1)) { if (planoPendente(x)) continue; const k = totaisDia(x).kcal; if (k > 0) ks.push(k); }
  ks.sort((a, b) => a - b);
  const lim = Math.max(0.45 * getFormula, 0.7 * mediana(ks)); const l = ks.filter(k => k >= lim);
  return { n: l.length, fora: ks.length - l.length, media: l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0 };
}
/* gasto real (adaptativo): média do que você comeu − variação do peso × 7700 kcal/kg, em até 28 dias.
   1.8: com poucos dados a conta errava 500 kcal ou mais; agora exige o mínimo abaixo e se mistura com a fórmula conforme a precisão. */
const REAL_MIN = { dias: 21, pesagens: 8, comida: 14 };
function dadosGastoReal(getFormula) {
  const h = hojeISO(); let fim = h, ini = addDias(h, -28);
  /* depois de trocar objetivo ou estilo o peso muda pela água: pula 10 dias e, até haver período novo, vale o de antes da troca */
  const tr = S.perfil && S.perfil.trocaEm;
  if (tr && tr <= h) { if (diffDias(tr, h) < 10 + REAL_MIN.dias) { fim = tr; ini = addDias(tr, -28); } else if (addDias(tr, 10) > ini) ini = addDias(tr, 10); }
  const pes = S.peso.filter(x => x.d >= ini && x.d <= fim).sort((a, b) => a.d < b.d ? -1 : 1);
  const dias = pes.length > 1 ? diffDias(pes[0].d, pes[pes.length - 1].d) : 0;
  const com = pes.length > 1 ? diasCompletos(pes[0].d, pes[pes.length - 1].d, getFormula) : { n: 0, fora: 0, media: 0 };
  return { pes, dias, com, ok: dias >= REAL_MIN.dias && pes.length >= REAL_MIN.pesagens && com.n >= REAL_MIN.comida && com.fora <= com.n / 3 };
}
function gastoReal(getFormula) {
  const { pes, com, ok } = dadosGastoReal(getFormula); if (!ok) return null;
  const xs = pes.map(x => diffDias(pes[0].d, x.d)), ys = pes.map(x => x.kg);
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  let nn = 0, dd = 0; xs.forEach((x, i) => { nn += (x - mx) * (ys[i] - my); dd += (x - mx) * (x - mx); });
  const incl = dd ? nn / dd : 0; /* kg por dia */
  const bruto = com.media - incl * 7700;
  if (bruto < 0.7 * getFormula || bruto > 1.6 * getFormula) return null; /* registro incompleto ou erro de pesagem */
  /* o peso oscila uns 0,7 kg de um dia para o outro: quanto mais curto o período, maior o erro e mais vale a fórmula */
  const ep = 0.7 / Math.sqrt(dd) * 7700, w = 1 / (1 + Math.pow(ep / 250, 2));
  return { kcal: Math.round(w * bruto + (1 - w) * getFormula), bruto: Math.round(bruto), peso: w, mediaIngerida: Math.round(com.media), diasComida: com.n, descartados: com.fora, pesagens: pes.length, kgSemana: incl * 7 };
}
/* 1.8: teto de 4,5 L com os acréscimos; meta de água digitada pela pessoa vale igual todos os dias */
function metaAguaDia(iso) {
  const m = calcMetas(); if (!m) return 2500;
  if (m.aguaManual) return m.agua;
  const t = treinoDoDia(iso);
  return Math.min(4500, m.agua + (t && !t.descanso ? 500 : 0) + (ehPlantao(iso) ? 500 : 0));
}
function litros(ml) { return Number((ml / 1000).toFixed(1)).toLocaleString('pt-BR'); }
/* 1.10: de onde sai a meta de água daquele dia: "3 L + 0,5 treino + 0,5 plantão" */
function somaAgua(iso) {
  const m = calcMetas(); if (!m) return ''; if (m.aguaManual) return 'valor digitado, igual todos os dias';
  const t = treinoDoDia(iso), l = [t && !t.descanso ? '0,5 treino' : '', ehPlantao(iso) ? '0,5 plantão' : ''].filter(Boolean); if (!l.length) return '';
  return [fmt(m.agua / 1000, 1) + ' L'].concat(l).join(' + ') + (m.agua + l.length * 500 > 4500 ? ', até 4,5 L por dia' : '');
}
function textoAguaExtra(m) { return m && m.aguaManual ? 'valor digitado, igual todos os dias' : '+0,5 L em dia de treino' + (S.plantao ? ' e mais 0,5 L no plantão' : ''); }

/* ===================== escala de plantão ===================== */
const ESCALAS = { '12x36': ['12x36 (plantão a cada 2 dias)', 2], '24x48': ['24x48 (a cada 3 dias)', 3], '24x72': ['24x72 (a cada 4 dias)', 4], manual: ['Marco os dias à mão', 0] };
function ehPlantao(iso) {
  const P = S.plantao; if (!P) return false;
  if (S.plantaoDias[iso] != null) return !!S.plantaoDias[iso];
  const n = (ESCALAS[P.tipo] || [])[1]; if (!n) return false;
  const d = diffDias(P.inicio, iso); return ((d % n) + n) % n === 0;
}
function fracaoPlantao() {
  const P = S.plantao; if (!P) return 0;
  const n = (ESCALAS[P.tipo] || [])[1]; if (n) return 1 / n;
  /* 1.8: escala à mão usa "quantos plantões por mês" (P.porMes); quem ainda não respondeu fica com os marcados nos últimos 28 dias */
  if (P.porMes) return Math.min(0.8, P.porMes / 30);
  let c = 0; for (let i = 0; i < 28; i++) if (ehPlantao(addDias(hojeISO(), -i))) c++; return Math.min(0.8, c / 28);
}
/* metas de UM dia: no plantão sobe 12% (em carboidrato) e as folgas compensam, mantendo a média da semana.
   1.8: a folga não desce do mínimo seguro (o plantão sobe menos) e número digitado pela pessoa não é redistribuído. */
function metaDia(iso) {
  const m = calcMetas(); if (!m) return null;
  const pl = ehPlantao(iso), P = S.plantao, pf = fracaoPlantao();
  if (!P || !P.distribuir || !pf || m.macroManual) return Object.assign({ plantao: pl }, m);
  const folga = Math.max(Math.min(m.kcal, m.piso), m.kcal * (1 - pf * 1.12) / (1 - pf));
  const dk = Math.round(pl ? (m.kcal - (1 - pf) * folga) / pf : folga) - m.kcal;
  if (m.estilo !== 'padrao') return Object.assign({}, m, { kcal: m.kcal + dk, gord: Math.max(0, m.gord + Math.round(dk / 9)), plantao: pl, deltaPlantao: dk });
  let carb = m.carb + Math.round(dk / 4), gord = m.gord;
  if (carb < 0) { gord = Math.max(0, gord + Math.round(carb * 4 / 9)); carb = 0; } /* faltou carbo para tirar: o resto sai da gordura */
  return Object.assign({}, m, { kcal: m.kcal + dk, carb, gord, plantao: pl, deltaPlantao: dk });
}

/* ===================== cálculo do dia ===================== */
const REFEICOES = { cafe: 'Café da manhã', lanche1: 'Lanche da manhã', almoco: 'Almoço', lanche2: 'Lanche da tarde', jantar: 'Jantar', ceia: 'Ceia' };
/* 1.8: com o jejum desligado pela trava, valem as refeições de antes dele */
function campoRefeicoes() { return S.jejum && !jejumAtivo() && S.cfg.refeicoesAntesJejum ? 'refeicoesAntesJejum' : 'refeicoes'; }
function refAtivas() { const l = S.cfg[campoRefeicoes()]; return ORDEM_REF.filter(k => l.includes(k)); }
/* item de refeição: { f: código, g: gramas } ou, no registro rápido, { q: { n: nome, kcal, p, c, g } } */
function macrosItem(it) {
  if (it.q) return { kcal: it.q.kcal || 0, p: it.q.p || 0, c: it.q.c || 0, g: it.q.g || 0, fibra: 0 };
  const f = alimento(it.f); if (!f) return { kcal: 0, p: 0, c: 0, g: 0, fibra: 0 };
  const k = it.g / 100;
  return { kcal: (f.kcal || 0) * k, p: (f.p || 0) * k, c: (f.c || 0) * k, g: (f.g || 0) * k, fibra: (f.fibra || 0) * k };
}
function somar(lista) {
  const t = { kcal: 0, p: 0, c: 0, g: 0, fibra: 0 };
  lista.forEach(it => { const m = macrosItem(it); for (const k in t) t[k] += m[k]; });
  return t;
}
/* ---- planejado x comido, por alimento (1.7.3) ----
   ok = true: foi comido, e só isso conta nas calorias, nas médias e no gasto real. nao = true: a pessoa disse que não comeu.
   rep ('repor' ou 'ignorar') e repDe: reposição do que faltou. Sem marca nenhuma, o alimento é só planejamento. */
function comido(it) { return it.ok === true; }
function marcarComido(it) { it.ok = true; delete it.rep; delete it.nao; delete it.avulso; }
/* 1.10: avulso = comido a mais numa refeição planejada que ainda espera resposta: soma no dia e não responde por ela */
function marcarItem(it) { if (it.avulso && !it.nao) it.ok = true; else marcarComido(it); }
/* 1.10: a pessoa corrigiu para "comi" o que tinha faltado em k: a reposição ainda não comida sai das outras refeições */
function corrige(iso, k, f) {
  const d = dia(iso), rep = () => (d.ref[k] || []).some(x => x.rep === 'repor'), tinha = rep(); f();
  if (tinha && !rep()) for (const r in d.ref) d.ref[r] = d.ref[r].filter(x => comido(x) || x.repDe !== k);
}
/* refeições do dia com alimento e nenhuma resposta (nem ✓, nem "não comi") */
function refsPendentes(iso) { const d = dia(iso); return ORDEM_REF.filter(k => { const l = (d && d.ref[k]) || []; return l.length > 0 && !refeicaoResolvida(l); }); }
/* dia que já passou com refeição sem resposta: fica fora das médias até a pessoa responder */
function planoPendente(iso) { return iso < hojeISO() && refsPendentes(iso).length > 0; }
/* responde de uma vez as refeições sem resposta do dia; as que a pessoa já marcou ficam como estão */
function responderDia(iso, sim) { refsPendentes(iso).forEach(k => dia(iso).ref[k].forEach(it => { if (sim) marcarComido(it); else if (!comido(it)) it.nao = true; })); }
/* itens do dia: 'comido', 'plano' (refeições sem resposta) ou, sem o segundo argumento, os dois juntos. O que a pessoa não comeu fica de fora */
function itensDia(iso, qual) {
  const d = dia(iso), l = [];
  if (d) for (const k in d.ref) { const espera = !refeicaoResolvida(d.ref[k]); l.push(...d.ref[k].filter(it => comido(it) ? qual !== 'plano' : espera && qual !== 'comido')); }
  return l;
}
function totaisDia(iso) { return somar(itensDia(iso, 'comido')); }
function totaisPlano(iso) { return somar(itensDia(iso, 'plano')); }
/* tudo o que está na lista do dia, comido ou não */
function totaisPlanejados(iso) { const d = dia(iso); return somar(d ? [].concat(...Object.values(d.ref)).filter(it => it.rep !== 'repor') : []); }
/* cópia de itens como planejamento: tira as marcas de comido e de reposição */
function comoPlano(l) { return JSON.parse(JSON.stringify(l || [])).map(it => { delete it.ok; delete it.rep; delete it.repDe; delete it.nao; delete it.avulso; return it; }); }
/* cardápio ou cópia aplicada a um dia: tudo entra como planejado */
function aplicarPlano(iso, plano) { const d = dia(iso, true); d.ref = {}; for (const k in plano) d.ref[k] = comoPlano(plano[k]); }
/* 1.10: hoje, com refeição já respondida e outra esperando resposta ou vazia (só o café anotado), o que foi respondido fica. Dia todo respondido troca inteiro, com Desfazer */
function temRespondida(iso) { const d = dia(iso); return !!d && iso === hojeISO() && ORDEM_REF.some(k => (d.ref[k] || []).some(it => comido(it) || it.nao)) && (refsPendentes(iso).length > 0 || refAtivas().some(k => !(d.ref[k] || []).length)); }
function trocarPlano(iso, plano, guarda) { /* guarda: em qualquer dia, o que já foi respondido fica */
  const velho = dia(iso) && (guarda || temRespondida(iso)) ? dia(iso).ref : {}; aplicarPlano(iso, plano); const d = dia(iso);
  for (const k in velho) { const c = velho[k].filter(comido); if (refeicaoResolvida(velho[k])) d.ref[k] = velho[k]; else if (c.length) d.ref[k] = (d.ref[k] || []).concat(c); }
}
function aguaDia(iso) { const d = dia(iso); return d ? d.agua.reduce((s, a) => s + a.ml, 0) : 0; }
function gastoExercicio(iso) {
  const d = dia(iso); if (!d) return 0;
  let k = 0;
  if (d.treino && d.treino.kcal) k += d.treino.kcal;
  (d.cardio || []).forEach(c => k += c.kcal || 0);
  return Math.round(k);
}

/* ===================== componentes visuais ===================== */
function anel(valor, meta, cor, centro, tam) {
  tam = tam || 132; const r = (tam - 14) / 2, C = 2 * Math.PI * r;
  const pct = meta > 0 ? clamp(valor / meta, 0, 1) : 0;
  const passou = meta > 0 && valor > meta * 1.05;
  return '<div class="anel" style="width:' + tam + 'px;height:' + tam + 'px"><svg width="' + tam + '" height="' + tam + '" aria-hidden="true"><circle cx="' + tam / 2 + '" cy="' + tam / 2 + '" r="' + r + '" fill="none" stroke="#2C3946" stroke-width="10"/>' +
    (pct > 0 ? '<circle cx="' + tam / 2 + '" cy="' + tam / 2 + '" r="' + r + '" fill="none" stroke="' + (passou ? 'var(--alerta)' : cor) + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + (C * pct) + ' ' + C + '"/>' : '') + '</svg><div class="meio">' + centro + '</div></div>';
}
function barraMacro(nome, cor, v, meta, un, plano, ic) { /* plano: o que está planejado e ainda não foi comido, em cor clara */
  const pct = meta > 0 ? clamp(v / meta * 100, 0, 100) : 0, pp = meta > 0 && plano ? clamp(plano / meta * 100, 0, 100 - pct) : 0;
  return '<div class="macro' + (ic ? ' com-ic' : '') + '">' + (ic ? '<span class="mic" style="color:' + cor + '">' + ic + '</span>' : '') + '<div class="lin"><span>' + (ic ? '' : '<i class="ponto" style="background:' + cor + '"></i>') + nome + '</span><span class="vals"><b>' + fmt(v) + '</b> / ' + fmt(meta) + ' ' + (un || 'g') + '</span></div>' + barraDupla(cor, pct, pp) + '</div>';
}
function barraDupla(cor, pct, pp) { return '<div class="barra"><i style="width:' + pct + '%;background:' + cor + '"></i>' + (pp ? '<i class="pl" style="width:' + pp + '%;background:' + cor + '"></i>' : '') + '</div>'; }
/* 1.9: macro em coluna, três lado a lado */
function barraMini(nome, cor, v, meta, plano) {
  const pct = meta > 0 ? clamp(v / meta * 100, 0, 100) : 0, pp = meta > 0 && plano ? clamp(plano / meta * 100, 0, 100 - pct) : 0;
  return '<div class="mm"><div class="mini">' + nome + '</div><div class="vals"><b>' + fmt(v) + '</b>/' + fmt(meta) + ' g</div>' + barraDupla(cor, pct, pp) + '</div>';
}
/* gráfico de barras de 7 dias, série única (o título nomeia a série). dias: as datas das barras; com elas, o toque também oferece abrir o dia */
function grafBarras(valores, rotulos, meta, cor, unid, id, dias) {
  const W = 320, H = 120, pe = 18, topo = 8, larg = W / valores.length;
  const metas = Array.isArray(meta) ? meta : null; if (metas) meta = metas[metas.length - 1];
  const max = Math.max(meta || 0, ...(metas || []), ...valores, 1) * 1.1;
  let s = '<svg class="graf" viewBox="0 0 ' + W + ' ' + (H + pe) + '" role="img" data-graf="' + id + '">';
  if (!metas && meta) { const y = topo + (H - topo) * (1 - meta / max); s += '<line x1="0" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="#C9D4DF" stroke-dasharray="3 4" stroke-width="1"/><text x="' + (W - 2) + '" y="' + (y - 3) + '" text-anchor="end">meta</text>'; }
  valores.forEach((v, i) => {
    const h = Math.max(v > 0 ? 3 : 0, (H - topo) * (v / max)); const x = i * larg + larg * 0.22, w = larg * 0.56;
    s += '<g data-i="' + i + '"' + (dias ? ' data-dia="' + dias[i] + '"' : '') + ' data-txt="' + esc(rotulos[i] + ': ' + (unid === 'h' ? hm(v * 60) : fmt(v, unid === 'L' ? 2 : 0) + ' ' + unid)) + '"><rect x="' + (i * larg) + '" y="0" width="' + larg + '" height="' + (H + pe) + '" fill="transparent"/>' +
      (v > 0 ? '<path d="M' + x + ' ' + H + 'V' + (H - h + Math.min(4, h)) + 'q0 -4 4 -4h' + (w - 8) + 'q4 0 4 4V' + H + 'z" fill="' + cor + '"/>' : '') +
      '<text x="' + (i * larg + larg / 2) + '" y="' + (H + 13) + '" text-anchor="middle">' + esc(rotulos[i]) + '</text></g>';
  });
  if (metas) s += metas.map((m, i) => { const y = topo + (H - topo) * (1 - m / max); return '<line class="mdia" x1="' + (i * larg + larg * 0.16) + '" x2="' + (i * larg + larg * 0.84) + '" y1="' + y + '" y2="' + y + '"/>'; }).join('');
  s += '<line x1="0" x2="' + W + '" y1="' + H + '" y2="' + H + '" stroke="#33414F"/></svg><div class="tip' + (dias ? ' pg-tip' : '') + '" id="tip-' + id + '">Toque numa barra para ver o valor' + (dias ? ' e abrir o dia' : '') + '.</div>';
  return s;
}
document.addEventListener('click', e => {
  const g = e.target.closest('svg[data-graf] g[data-txt]'); if (!g) return;
  const id = g.closest('svg').dataset.graf; const t = $('#tip-' + id); if (!t) return; t.textContent = g.dataset.txt;
  if (g.dataset.dia) t.innerHTML = '<b>' + esc(g.dataset.txt) + '</b><button class="btn peq" data-acao="irDia" data-d="' + esc(g.dataset.dia) + '">Abrir este dia</button>';
});
function ultimos7(iso) { const r = []; for (let i = 6; i >= 0; i--) r.push(addDias(iso, -i)); return r; }

/* ===================== TELA HOJE ===================== */
/* 1.8: a troca da conta do gasto muda a meta, então quem já usava o app escolhe vendo os dois números */
function textoContaGasto(a, n) {
  return 'A conta antiga estimava pouco gasto: pela referência oficial (FAO/OMS), o seu deve ser perto de <b>' + fmt(n.getFormula) + ' kcal por dia</b>, e não ' + fmt(a.getFormula) + '. ' +
    (a.kcal === n.kcal ? 'As calorias da meta continuam em <b>' + fmt(n.kcal) + ' kcal</b>' : 'Sua meta passa de <b>' + fmt(a.kcal) + '</b> para <b>' + fmt(n.kcal) + ' kcal</b>') +
    (a.prot === n.prot ? '.' : ', e a proteína passa de ' + fmt(a.prot) + ' para <b>' + fmt(n.prot) + ' g</b>.');
}
function cartaoContaGasto() {
  if (!S.perfil || S.cfg.contaGasto) return '';
  const a = calcMetas0('antiga'), n = calcMetas0('nova'); if (a.kcal === n.kcal && a.prot === n.prot) return '';
  return '<div class="cartao realce"><div class="cab"><h2>Sua meta pode mudar</h2></div><p class="sub">' + textoContaGasto(a, n) + '</p><div class="grade2"><button class="btn" data-acao="usarConta" data-v="antiga">Manter a antiga</button><button class="btn pri" data-acao="usarConta" data-v="nova">Usar a conta nova</button></div><p class="mini" style="margin:8px 0 0">Dá para trocar depois em Eu › De onde sai minha meta.</p></div>';
}
/* 1.8: dias que já passaram com refeição sem resposta: um aviso só, com "Segui" ou "Não segui" por dia */
function cartaoSeguiu() {
  const h = hojeISO(), l = []; for (let i = 1; i <= 28; i++) { const x = addDias(h, -i); if (planoPendente(x)) l.push(x); }
  if (!l.length) return '';
  return '<div class="cartao realce"><div class="cab"><h2>Você seguiu o planejado?</h2></div><p class="sub">' + (l.length === 1 ? 'Este dia tem' : 'Estes dias têm') + ' refeição sem ✓. Só entra nas suas médias e no gasto real depois da resposta.</p><ul class="lista">' +
    l.slice(0, 7).map(x => { const todas = itensDia(x, 'comido').length === 0; return '<li><div class="txt"><div class="t">' + esc(rotuloDia(x)) + '</div><div class="mini">' + fmt(totaisPlano(x).kcal) + ' kcal · ' + (todas ? 'dia todo' : refsPendentes(x).map(k => REFEICOES[k].toLowerCase()).join(', ')) + '</div></div><button class="btn peq pri" data-acao="seguiDia" data-d="' + x + '">Segui</button><button class="btn peq" data-acao="naoSegui" data-d="' + x + '">Não segui</button></li>'; }).join('') + '</ul>' +
    '<p class="mini" style="margin:6px 0 0">Comeu só uma parte? Abra o dia na Dieta e marque ✓ no que comeu.' + (l.length > 7 ? ' Há mais ' + (l.length - 7) + ' antes destes.' : '') + '</p></div>';
}
/* responder o dia de uma vez: os mesmos botões em Hoje e na Dieta. Com uma refeição só, o ✓ dela já resolve */
function botoesSeguiu(iso) {
  const h = hojeISO(); if (iso > h || refsPendentes(iso).length < 2) return '';
  const sim = '<button class="btn bloco pri" data-acao="seguiDia" data-d="' + iso + '">Segui o dia todo</button>';
  return '<div style="margin-top:8px">' + (iso < h ? '<div class="grade2"><button class="btn bloco" data-acao="naoSegui" data-d="' + iso + '">Não segui</button>' + sim + '</div>' : sim) + '</div>';
}
/* o exercício feito só está na meta quando há plano (ou gasto real medido); dizer sempre "já incluído" não era verdade */
function textoGasto(iso, m) {
  const d = dia(iso); if (!gastoExercicio(iso) || m.kcalManual) return '';
  if (m.usaReal) return 'já incluído na meta';
  const tr = !!(d.treino && d.treino.kcal), ca = (d.cardio || []).some(c => c.kcal);
  if (ca && !S.cardio) return (tr && S.treino ? 'treino já incluído na meta; cardio não' : 'fora da meta') + ': monte seu cardio para contar';
  return tr && !S.treino ? 'fora da meta: monte seu treino para contar' : 'já incluído na meta (média do seu plano)';
}
/* 1.8: avisos que só aparecem quando há algo guardado à parte ou na primeira abertura da versão nova */
const NOVIDADES = [
  'Mais fácil no dia a dia: Hoje ficou curta, e a semana, o peso e as médias estão em Progresso.',
  'Comeu diferente? Troque o alimento na própria janela de registrar a refeição.',
  'Somar um alimento fora do plano não apaga mais o almoço planejado, e trocar o cardápio não apaga o que você já comeu.',
  'Meu plano com menos botões, um treino aberto por vez, e agora dá para cancelar um treino iniciado sem querer.',
  'Mudar o grupo em foco não mexe mais no treino em andamento nem nos seus dias de treino.',
  'Progresso com cinco abas: peso, medidas e bioimpedância ficam juntos em Corpo.',
  'Aba Eu mais curta, com uma folha só para explicar de onde sai a sua meta.',
  'Treino que passa da meia-noite e comida de madrugada não confundem mais o app.',
  'Gordura agora tem o desenho de um abacate, e as calorias ficaram em vermelho.'
];
function cartaoDadosRuins() {
  return lerCopia('ruim') ? '<div class="cartao alerta-c"><div class="cab"><h3>Seus dados antigos não abriram</h3></div><p class="sub">O registro guardado neste aparelho estava com defeito e o app começou vazio. Nada foi apagado: baixe o arquivo e guarde. Se você tem uma cópia exportada, use Importar cópia.</p><div class="chips"><button class="btn peq pri" data-acao="baixarCopia" data-v="ruim">Baixar arquivo</button><button class="btn peq" data-acao="importar">Importar cópia</button><button class="btn peq fant" data-acao="apagarIlegivel">Já resolvi</button></div></div>' : '';
}
function cartaoNovidades() {
  return '<div class="cartao realce"><div class="cab"><h2>Forja ' + APP_VERSAO + '</h2></div><p class="sub">O app foi atualizado e seus dados continuam aqui.' + (lerCopia('v18') ? ' Uma cópia de antes da versão 1.8 ficou guardada neste aparelho.' : '') + '</p><details style="margin-bottom:10px" open><summary>O que mudou</summary><ul class="mini" style="margin:6px 0 0;padding-left:18px;line-height:1.6">' + NOVIDADES.map(x => '<li>' + x + '</li>').join('') + '</ul></details><div class="grade2">' + (lerCopia('v18') ? '<button class="btn" data-acao="baixarCopia" data-v="v18">Baixar a cópia</button>' : '<span></span>') + '<button class="btn pri" data-acao="verNovidades">Entendi</button></div></div>';
}
/* 1.9: os avisos saem do caminho: uma linha fina em Hoje, o sino no topo e uma folha só para resolver tudo.
   agora = muda a meta de hoje, então fica logo abaixo do topo */
function avisosPendentes() {
  const l = [], h = hojeISO();
  const cg = cartaoContaGasto(); if (cg) l.push({ id: 'conta', agora: true, t: 'Sua meta pode mudar', sub: 'Escolha qual conta do gasto usar', html: cg });
  const ta = treinoEsquecido(); if (ta) {
    const vivo = treinoVivo(dia(ta).treino), t = 'O treino de ' + rotuloDia(ta).toLowerCase() + (vivo ? ' continua aberto' : ' ficou aberto'), bt = (acao, x, pri) => '<button class="btn' + (pri ? ' pri' : '') + '" data-acao="' + acao + '" data-d="' + ta + '">' + x + '</button>';
    l.push({ id: 'treino', agora: true, t, sub: vivo ? 'Toque para continuar ou concluir' : 'Toque para concluir', html: '<div class="cartao realce"><div class="cab"><h3>' + esc(t) + '</h3></div><p class="sub">' + (vivo ? 'Ele fica todo no dia em que começou.' : 'Faltou tocar em Concluir. Sem isso, ele não conta como feito.') + '</p><div class="grade2">' + bt('abrirAberto', vivo ? 'Continuar' : 'Ver o treino', vivo) + bt('concluirAberto', 'Concluir', !vivo) + '</div></div>' });
  }
  let n = 0; for (let i = 1; i <= 28; i++) if (planoPendente(addDias(h, -i))) n++;
  if (n) l.push({ id: 'seguiu', t: n + (n === 1 ? ' dia pendente' : ' dias pendentes'), sub: 'Diga se seguiu o cardápio', html: cartaoSeguiu() });
  if (precisaBackup()) l.push({ id: 'copia', t: 'Cópia de segurança necessária', sub: S.cfg.ultimoBackup ? 'A última foi em ' + dataCurta(S.cfg.ultimoBackup) : 'Nenhuma cópia feita ainda',
    html: '<div class="cartao alerta-c"><div class="cab"><h3>Faça uma cópia de segurança</h3></div><p class="sub">Seus dados ficam só neste aparelho. ' + (S.cfg.ultimoBackup ? 'A última cópia foi em ' + dataCurta(S.cfg.ultimoBackup) + '.' : 'Você ainda não exportou nenhuma cópia.') + ' Se o navegador limpar os dados ou o celular trocar, você perde tudo.' + (S.fotos.length ? ' As fotos não vão nesta cópia: exporte-as à parte em Progresso › Fotos.' : '') + '</p><div class="chips"><button class="btn peq pri" data-acao="exportar">Exportar agora</button><button class="btn peq fant" data-acao="adiarBackup">Lembrar depois</button></div></div>' });
  const df = diasDesdeFoto();
  if (df != null && df >= 28 && !(S.cfg.fotoAdiada && diffDias(S.cfg.fotoAdiada, h) < 30)) l.push({ id: 'foto', t: 'Hora da foto de progresso', sub: 'A última foi há ' + df + ' dias', html: '<div class="cartao"><div class="cab"><h3>Hora da foto de progresso</h3></div><p class="sub">A última foi há ' + df + ' dias. Tire de novo para comparar o antes e depois.</p><div class="chips"><button class="btn peq pri" data-acao="irProgresso" data-v="fotos">Abrir as fotos</button><button class="btn peq fant" data-acao="adiarFoto">Lembrar depois</button></div></div>' });
  if (S.cfg.novidades) l.push({ id: 'novidades', t: 'Forja ' + APP_VERSAO + ': o que mudou', sub: 'Toque para ler', html: cartaoNovidades() });
  return l;
}
/* 1.10: ainda treinando = mexeu no treino há menos de 3 horas. Esquecido = começou, tem série feita (ou ainda está vivo) e ninguém tocou em Concluir */
function treinoVivo(t) { return !!(t && t.ini && !t.fim && Date.now() - Math.max(t.ini, t.ultOk || 0) < 3 * 36e5); }
function treinoEsquecido() {
  if (S.treino) for (let i = 1; i <= 7; i++) {
    const x = addDias(hojeISO(), -i), t = (dia(x) || {}).treino;
    if (t && t.ini && !t.fim && (treinoVivo(t) || Object.values(t.s).some(l => l.some(y => y.ok)))) return x;
  }
  return null;
}
function linhasAviso(l) {
  return l.length ? '<div class="linhas-av">' + l.map(a => '<button class="linha-av" data-acao="avisos" data-v="' + a.id + '"><span><b>' + esc(a.t) + '</b><small>' + esc(a.sub) + '</small></span>' + IC.dir + '</button>').join('') + '</div>' : '';
}
/* 1.10: no fim de Hoje os avisos cabem numa linha só; com um aviso, a linha já é ele */
function linhaAvisos(l) { return l.length < 2 ? linhasAviso(l) : linhasAviso([{ id: l[0].id, t: l.length + ' avisos para ver', sub: l[0].t + '. ' + l[0].sub }]); }
function folhaAvisos(id) {
  const pinta = el => { const l = avisosPendentes(); $('#avC', el).innerHTML = l.length ? l.sort((a, b) => (b.id === id) - (a.id === id)).map(a => a.html).join('') : '<div class="vazio">Nenhum aviso. Está tudo em dia.</div>'; };
  const fl = abrirFolha('<div class="cab"><h2>Avisos</h2></div><div id="avC"></div><button class="btn bloco fant" id="avF">Fechar</button>', (el, f) => {
    pinta(el); f._pinta = () => pinta(el); $('#avF', el).onclick = () => fecharFolha(fl);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-acao]'); if (!b || !ACOES[b.dataset.acao]) return;
      e.stopPropagation(); /* a lista é redesenhada e o botão sai da página: o ouvinte geral não o veria dentro da folha e rodaria a ação de novo */
      if (['irProgresso', 'abrirAberto', 'concluirAberto'].includes(b.dataset.acao)) { fecharFolha(fl); ACOES[b.dataset.acao](b); return; } /* estas saem para outra tela */
      ACOES[b.dataset.acao](b); if (fl.isConnected) pinta(el);
    });
  });
}
/* 1.9: escolher o dia pelo calendário e trocar plantão por folga */
function folhaDia() {
  const h = hojeISO(), l = []; for (let i = 6; i >= -1; i--) l.push(addDias(h, -i));
  const pl = S.plantao ? ehPlantao(dataSel) : null;
  const fl = abrirFolha('<h2 style="margin-bottom:10px">Escolher o dia</h2><div class="dias-sem">' + l.map(x => '<button data-dia="' + x + '" class="' + (x === dataSel ? 'on' : '') + '"><small>' + (x === h ? 'Hoje' : DSEM[diaSemana(x)]) + '</small><b>' + dataDe(x).getDate() + '</b>' + (S.plantao && ehPlantao(x) ? '<i>plantão</i>' : '<i>&nbsp;</i>') + '</button>').join('') + '</div>' +
    '<label class="campo" style="margin-top:12px"><span>Outro dia</span><input type="date" id="fdD" value="' + dataSel + '"></label>' +
    (pl == null ? '' : '<button class="btn bloco" id="fdP" style="margin-bottom:8px">' + esc(rotuloDia(dataSel)) + ' é ' + (pl ? 'plantão: trocar para folga' : 'folga: trocar para plantão') + '</button>') +
    '<button class="btn bloco fant" id="fdF">Fechar</button>', el => {
      const vai = x => { dataSel = x; fecharFolha(fl); render(); };
      $$('[data-dia]', el).forEach(b => b.onclick = () => vai(b.dataset.dia));
      $('#fdD', el).onchange = e => { if (RE_DIA.test(e.target.value)) vai(e.target.value); };
      if ($('#fdP', el)) $('#fdP', el).onclick = () => { fecharFolha(fl); ACOES.togPlantaoDia(); };
      $('#fdF', el).onclick = () => fecharFolha(fl);
    });
}
function telaHoje() {
  const m = metaDia(dataSel), hj = dataSel === hojeISO(), av = hj ? avisosPendentes() : [], guia = hj || !S.perfil ? cartaoGuia() : '', d = dia(dataSel);
  let h = cartaoDadosRuins() + guia + linhasAviso(av.filter(a => a.agora));
  const t = totaisDia(dataSel), pl = totaisPlano(dataSel);
  if (m) h += cartaoEnergia(dataSel, m, t, pl);
  h += botoesRapidos(dataSel);
  /* 1.10: com o cartão dos 3 passos na tela, o cartão de refeição ou de treino que ainda está vazio não repete o convite */
  const dup = [!guia || temRefeicao(d) ? cartaoProxima(dataSel) : '', !guia || S.treino ? cartaoTreinoHoje(dataSel) : ''].filter(Boolean);
  if (dup.length) h += '<div class="dupla' + (dup.length < 2 ? ' hj-um' : '') + '">' + dup.join('') + '</div>';
  if (hj) h += cartaoJejum();
  if (S.perfil || S.treino || temRefeicao(d) || (d && (d.agua.length || d.cardio.length))) h += listaDoDia(dataSel, m, t);
  return h + linhaAvisos(av.filter(a => !a.agora));
}
function temRefeicao(d) { return !!d && Object.values(d.ref).some(l => l.length); }
/* cardápio montado: algum dia com comida por marcar, ou com três refeições ou mais (já marcadas) */
function temCardapio() { return Object.values(S.dias).some(d => { const l = Object.values(d.ref).filter(x => x.length); return l.length > 2 || l.some(x => x.some(it => !comido(it))); }); }
/* 1.10: primeiro uso. Sem perfil aparece sempre; depois, só para quem fez o perfil agora (cfg.guia), até ter cardápio e treino. Quem já usava o app não vê */
function cartaoGuia() {
  if (S.perfil && !S.cfg.guia) return '';
  const l = [['Meu perfil', 'editarPerfil', !!S.perfil], ['Montar cardápio', 'gerarCardapio', !!S.perfil && temCardapio()], ['Montar treino', 'irTreinoPlano', !!S.treino]];
  const vez = l.findIndex(x => !x[2]), falta = l.filter(x => !x[2]).length; if (vez < 0) { S.cfg.guia = false; return ''; } /* completou: não volta se um dia o cardápio ou o plano sair */
  return '<div class="cartao realce"><h2>' + (S.perfil ? (falta === 1 ? 'Falta 1 passo' : 'Faltam ' + falta + ' passos') : 'Comece em 3 passos') + '</h2>' + (S.perfil ? '' : '<p class="sub" style="margin:4px 0 0">O app calcula suas calorias e monta a dieta e o treino.</p>') + '<ol class="hj-passos">' +
    l.map(([t, acao, ok], i) => ok ? '<li class="ok"><i>' + IC.check + '</i>' + t + '</li>' : i === vez ? '<li class="vez"><button class="btn pri bloco" data-acao="' + acao + '"><i>' + (i + 1) + '</i>' + (i ? t : 'Preencher meu perfil') + '</button></li>'
      : '<li>' + (S.perfil ? '<button class="hj-passo" data-acao="' + acao + '"><i>' + (i + 1) + '</i>' + t + '</button>' : '<i>' + (i + 1) + '</i>' + t) + '</li>').join('') + '</ol><div class="hj-outros">' +
    (S.perfil ? '<button class="btn fant" data-acao="guiaFora">Agora não</button>' : '<button class="btn fant" data-acao="novaBio">Tenho bioimpedância</button>' + (Object.keys(S.dias).length ? '' : '<button class="btn fant" data-acao="jaUsava">Já usava o Forja? Importar cópia</button>')) + '</div></div>';
}
/* calorias e macros do dia, com o que o cardápio ainda prevê e quanto sobra além dele */
function cartaoEnergia(iso, m, t, pl) {
  const resta = m.kcal - t.kcal, sobra = resta - pl.kcal, gasto = gastoExercicio(iso), tg = textoGasto(iso, m);
  const notas = [m.deltaPlantao ? (m.deltaPlantao > 0 ? '+' : '') + fmt(m.deltaPlantao) + ' kcal ' + (m.plantao ? 'por ser plantão' : 'na folga (compensa o plantão)') : '', gasto ? 'Gasto em exercício, com o repouso: ' + fmt(gasto) + ' kcal' + (tg ? ' (' + tg + ')' : '') : ''].filter(Boolean);
  return '<div class="cartao energia"><div class="en-topo"><div class="en-anel">' + anel(t.kcal, m.kcal, 'var(--kcal)', '<div class="grande">' + fmt(t.kcal) + '</div><div class="mini">de ' + fmt(m.kcal) + ' kcal</div>', 124) +
    '<div class="en-resta' + (resta < 0 ? ' passou' : '') + '">' + IC.fogo + '<span>' + (resta >= 0 ? '<small>faltam</small>' : '') + '<b>' + fmt(Math.abs(resta)) + ' kcal</b>' + (resta >= 0 ? '' : '<small>acima da meta</small>') + '</span></div></div>' +
    '<div class="en-macros">' + barraMacro('Proteína', 'var(--p)', t.p, m.prot, 'g', pl.p, IC.prot) + barraMacro('Carboidrato', 'var(--c)', t.c, m.carb, 'g', pl.c, IC.carb) + barraMacro('Gordura', 'var(--g)', t.g, m.gord, 'g', pl.g, IC.gord) + '</div></div>' +
    (pl.kcal >= 1 ? faixaCardapio(m, t, pl) : sugestaoFalta(t, m)) +
    (notas.length ? '<div class="mini" style="margin-top:8px">' + notas.join('<br>') + '</div>' : '') +
    (m.barrado ? '<div class="mini" style="margin-top:8px;color:var(--alerta)">' + esc(m.travas.motivo) + ', o app não usa ' + (m.objetivo !== S.perfil.objetivo ? 'dieta de perder peso' : 'esse estilo de dieta') + '. Veja o motivo em Eu.</div>' : '') + '</div>';
}
/* o que se faz várias vezes por dia, a um toque */
function botoesRapidos(iso) {
  const b = (acao, ic, t, sub, cls, v, nome) => '<button class="rap ' + (cls || '') + '" data-acao="' + acao + '"' + (v ? ' data-v="' + esc(v) + '"' : '') + (nome ? ' aria-label="' + nome + '"' : '') + '>' + ic + '<span>' + t + '</span><small>' + sub + '</small></button>';
  /* 1.10: o laranja fica só no botão da vez: Alimento ganha destaque quando as refeições do dia já foram todas respondidas */
  const ag = litros(aguaDia(iso)), ma = litros(metaAguaDia(iso)), copo = esc(S.cfg.copo);
  return '<div class="rapidas">' + b('addRefeicaoAgora', IC.dieta, 'Alimento', 'somar', temRefeicao(dia(iso)) && !refsPendentes(iso).length ? 'on' : '') + b('irTreinoHoje', IC.treino, 'Treino', 'ver') +
    b('agua', IC.gota, '+' + copo + ' ml', ag + ' de <b>' + ma + ' L</b>', 'hj-agua', S.cfg.copo, 'Água: somar ' + copo + ' ml. Já foram ' + ag + ' de ' + ma + ' litros') + b('novoPeso', IC.balanca, 'Peso', 'anotar') +
    (S.sonoAberto ? b('acordei', IC.sol, 'Acordei', 'desde ' + esc(S.sonoAberto.slice(11)), 'on') : b('dormir', IC.lua, 'Dormir', 'iniciar')) + '</div>';
}
/* a refeição da vez: a primeira sem resposta que ainda está no horário; se todas passaram, a primeira que ficou para trás */
function proximaRefeicao(iso) {
  const d = dia(iso), pend = refsPendentes(iso), h = hojeISO();
  const k = pend.find(x => !refeicaoPassou(iso, x));
  if (k) return { k, itens: d.ref[k], atras: pend.filter(x => x !== k && refeicaoPassou(iso, x)) };
  const livre = iso === h ? refAtivas().find(x => !((d && d.ref[x]) || []).length && !refeicaoPassou(iso, x)) : null;
  if (pend.length) return { k: pend[0], itens: d.ref[pend[0]], atras: pend.slice(1), passou: true };
  return livre ? { k: livre, itens: [], atras: [] } : null;
}
const FOTO_REF = { cafe: 'cafe', lanche1: 'lanche', almoco: 'almoco', lanche2: 'lanche', jantar: 'jantar', ceia: 'ceia' };
function cartaoProxima(iso) {
  const h = hojeISO(), p = proximaRefeicao(iso), d = dia(iso);
  const casca = (foto, tit, corpo, pe, ref) => '<div class="cartao dup"><div class="dup-foto f-' + foto + '"></div><button class="dup-seta" data-acao="abrirRef"' + (ref ? ' data-ref="' + ref + '"' : '') + ' aria-label="Abrir na Dieta">' + IC.dir + '</button><h3>' + tit + '</h3>' + corpo + '<div class="dup-pe">' + pe + '</div></div>';
  /* 1.10: dia vazio: primeiro o convite para montar o cardápio, e anotar fica como segunda opção. Dia que já passou, ou sem perfil, só anota */
  const anotar = cls => '<button class="btn bloco ' + cls + '" data-acao="' + (p ? 'addAlim" data-ref="' + p.k : 'addRefeicaoAgora') + '">Anotar o que comi</button>';
  const semNada = !S.perfil || iso < h ? anotar('pri') : '<button class="btn bloco pri" data-acao="gerarCardapio">Montar cardápio</button>' + (iso === h ? anotar('fant hj-menor') : '');
  if (!p) {
    const n = d ? ORDEM_REF.filter(k => (d.ref[k] || []).length).length : 0;
    return casca('ceia', 'Refeições', n ? '<b class="dup-t">' + (iso > h ? 'Planejado' : 'Tudo respondido') + '</b><p class="sub">' + n + (n === 1 ? ' refeição' : ' refeições') + ' no dia</p>' : '<b class="dup-t">' + (iso < h ? 'Nada anotado' : 'Nada planejado') + '</b><p class="sub">Nenhuma refeição neste dia</p>',
      n ? '<button class="btn bloco pri" data-acao="addRefeicaoAgora">' + IC.mais + ' Adicionar</button>' : semNada);
  }
  const kc = somar(p.itens).kcal, nomes = p.itens.slice(0, 4).map(nomeItem).map((x, i) => i ? x.toLowerCase() : x);
  return casca(FOTO_REF[p.k], p.passou ? 'Sem resposta' : iso === h ? 'Próxima refeição' : 'Refeição', '<b class="dup-t">' + REFEICOES[p.k] + '</b>' + (p.itens.length ? '<div class="dup-k">' + fmt(kc) + ' kcal</div><p class="sub dup-d">' + esc(nomes.join(', ')) + (p.itens.length > 4 ? '…' : '') + '</p>' : '<p class="sub dup-d">Nada planejado</p>') +
    (p.passou ? '<p class="mini dup-av">Já passou do horário. Você comeu?</p>' : p.atras.length ? '<p class="mini dup-av">' + (p.atras.length === 1 ? REFEICOES[p.atras[0]] + ' ficou' : p.atras.length + ' refeições ficaram') + ' sem resposta</p>' : ''),
    iso > h ? '<button class="btn bloco" data-acao="abrirRef" data-ref="' + p.k + '">Ver na Dieta</button>' : p.itens.length ? '<button class="btn bloco pri" data-acao="registrarRef" data-ref="' + p.k + '">' + IC.check + ' Registrar refeição</button>' : temRefeicao(d) ? anotar('pri') : semNada, p.k);
}
/* a foto acompanha o tipo do treino, pelo nome que o app dá a ele */
function fotoTreino(n) {
  return /mobilidade|cardio/i.test(n) ? 'leve' : /^full body/i.test(n) ? 'geral' : /^(pernas|inferior|glúteos)/i.test(n) ? 'pernas' : /^peito/i.test(n) ? 'peito' : /^costas/i.test(n) ? 'costas' : /^(ombros|braços|superior)/i.test(n) ? 'bracos' : 'geral';
}
function cartaoTreinoHoje(iso) {
  const h = hojeISO(), d = dia(iso), c = cardioDoDia(iso);
  const casca = (tit, sub, pe, foto) => '<div class="cartao dup"><div class="dup-foto f-t-' + foto + '"></div><button class="dup-seta" data-acao="irTreinoHoje" aria-label="Abrir o treino">' + IC.dir + '</button><h3>' + (iso === h ? 'Treino de hoje' : 'Treino') + '</h3><b class="dup-t">' + tit + '</b><p class="sub dup-d">' + sub + (c && !((d && d.cardio) || []).length ? '<br>+ cardio, ' + c.min + ' min' : '') + '</p><div class="dup-pe">' + pe + '</div></div>';
  if (!S.treino) return casca('Monte seu treino', 'Poucas perguntas e o app escolhe os exercícios', '<button class="btn bloco azul" data-acao="irTreinoPlano">Montar treino</button>', 'geral');
  const td = treinoDoDia(iso), reg = d && d.treino;
  if (td.descanso && !reg) return casca(td.plantao ? 'Plantão, sem treino' : 'Descanso', td.idx != null && S.treino.seq[td.idx] ? 'Próximo: ' + letra(td.idx) + ', ' + esc(S.treino.seq[td.idx].n) : 'Recuperação também é treino', '<button class="btn bloco" data-acao="irTreinoHoje">Ver o treino</button>', 'leve');
  const idx = reg ? reg.idx : td.idx, tt = treinoDia(idx, reg), foto = fotoTreino(tt.n);
  if (reg && reg.fim) return casca(esc(tt.n), 'Concluído em ' + hm((reg.fim - reg.ini) / 60000) + ' · ~' + fmt(reg.kcal) + ' kcal', '<button class="btn bloco" data-acao="irTreinoHoje">' + IC.check + ' Feito, ver</button>', foto);
  if (reg && reg.ini) return casca(esc(tt.n), 'Em andamento', '<button class="btn bloco azul" data-acao="irTreinoHoje">' + IC.play + ' Continuar</button>', foto);
  return casca(esc(tt.n), tt.ex.length + ' exercícios · ' + duracaoEstimada(tt.ex) + ' min', iso === h ? '<button class="btn bloco azul" data-acao="iniciarTreinoHoje">' + IC.play + ' Iniciar treino</button>' : '<button class="btn bloco" data-acao="irTreinoHoje">Abrir</button>', foto);
}
/* completo: dia que já acabou, respondido e com comida suficiente (a mesma régua das médias). Hoje fica pela metade até virar o dia */
function situacaoDia(x, corte) {
  const d = dia(x), kc = totaisDia(x).kcal; if (!(kc > 0) && !(d && Object.values(d.ref).some(l => l.length))) return 'vazio';
  return x < hojeISO() && !planoPendente(x) && diaCheio(kc, corte, metaDia(x)) ? 'completo' : 'parcial';
}
function pontosSemana(legenda) {
  const corte = corteDia(), l = ultimos7(hojeISO()).map(x => [x, situacaoDia(x, corte)]), n = l.filter(x => x[1] === 'completo').length;
  const nome = { completo: 'completo', parcial: 'incompleto', vazio: 'sem comida anotada' };
  return { n, html: '<div class="pontos">' + l.map(([x, s]) => '<button data-acao="irDia" data-d="' + x + '" aria-label="' + esc(rotuloDia(x)) + ', ' + nome[s] + '"><small>' + DSEM[diaSemana(x)][0] + '</small><i class="pt-' + s + '">' + (s === 'completo' ? IC.check : '') + '</i></button>').join('') + '</div>' +
    (legenda ? '<div class="legenda">' + Object.keys(nome).map(k => '<span><i class="pt-' + k + '"></i>' + nome[k] + '</span>').join('') + '</div>' : '') };
}
/* a linha do peso (média de 7 dias) em miniatura */
function miniPeso() {
  const l = S.peso.slice().sort((a, b) => a.d < b.d ? -1 : 1).slice(-30); if (l.length < 2) return '';
  const v = l.map(x => { const j = l.filter(y => diffDias(y.d, x.d) >= 0 && diffDias(y.d, x.d) < 7); return j.reduce((a, b) => a + b.kg, 0) / j.length; });
  const mn = Math.min(...v), mx = Math.max(...v), am = Math.max(1, mx - mn), dt = Math.max(1, diffDias(l[0].d, l[l.length - 1].d)), W = 120, H = 40;
  const P = l.map((x, i) => [3 + (W - 9) * diffDias(l[0].d, x.d) / dt, 5 + (H - 14) * (1 - (v[i] - mn) / am)]), ln = P.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(''), u = P[P.length - 1];
  return '<svg class="mini-peso" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><defs><linearGradient id="gPeso" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8EF01F" stop-opacity=".4"/><stop offset="1" stop-color="#8EF01F" stop-opacity="0"/></linearGradient></defs><path d="' + ln + 'L' + u[0].toFixed(1) + ' ' + H + 'L3 ' + H + 'Z" fill="url(#gPeso)"/><path d="' + ln + '" fill="none" stroke="var(--lima)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="' + u[0] + '" cy="' + u[1] + '" r="3.5" fill="var(--lima)"/></svg>';
}
function blocoPeso() {
  const t = tendenciaPeso(), kg = pesoAtual(), m = calcMetas(), ob = m && m.objetivo;
  const contra = t && ((ob === 'perder' && t.semana > 0.1) || (ob === 'ganhar' && t.semana < -0.1));
  return '<div class="sp-peso" data-acao="irProgresso" data-v="peso"><div class="sp-t">' + IC.balanca + ' Peso</div>' + (S.peso.length ? '<div class="sp-kg">' + fmt(kg, 1) + ' <small>kg</small></div>' : '<div class="sub">Nenhuma pesagem ainda</div>') + miniPeso() +
    (t ? '<span class="tend' + (contra ? ' contra' : '') + '">' + (Math.abs(t.semana) < 0.1 ? 'estável' : (t.semana > 0 ? '▲ +' : '▼ −') + fmt(Math.abs(t.semana), 1) + ' kg/semana') + '</span>' : '') + '</div>';
}
function cartaoSemanaPeso() {
  const p = pontosSemana();
  return '<div class="cartao sem-peso"><div class="sp-sem"><div class="sp-t">' + IC.cal + ' Sua semana</div><div class="mini">' + p.n + ' de 6 dias completos</div>' + p.html + '</div>' + blocoPeso() + '</div>';
}
/* médias de um grupo de dias. Água e comida: só dias que já acabaram; comida: só dias completos */
function mediasDias(l, corte) {
  const h = hojeISO(), so = [], ag = [], pr = [], kc = [], md = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  l.forEach(x => {
    const sn = sonoDoDia(x).min; if (sn) so.push(sn); if (x >= h) return;
    const a = aguaDia(x); if (a) ag.push(a);
    const t = totaisDia(x); if (!planoPendente(x) && diaCheio(t.kcal, corte, metaDia(x))) { pr.push(t.p); kc.push(t.kcal); }
  });
  return { sono: md(so), agua: md(ag), prot: md(pr), kcal: md(kc), n: { sono: so.length, agua: ag.length, prot: pr.length, kcal: kc.length } };
}
function faixaMedias() {
  const v = mediasDias(ultimos7(hojeISO()), corteDia()), b = (ic, cor, t, x) => '<div><span class="fm-t"><i style="color:' + cor + '">' + ic + '</i>' + t + '</span><b>' + x + '</b></div>';
  return '<div class="cartao faixa-med"><div class="mini">Média dos últimos 7 dias</div><div class="fm">' + b(IC.lua, 'var(--txt2)', 'Sono', v.sono ? hm(v.sono) : '–') + b(IC.gota, 'var(--agua)', 'Água', v.agua ? fmt(v.agua / 1000, 1) + ' L' : '–') + b(IC.prot, 'var(--p)', 'Proteína', v.prot ? fmt(v.prot) + ' g' : '–') + '</div></div>';
}
/* 1.9: confere a refeição antes de gravar: tudo vem marcado, e a pessoa tira o que não comeu.
   1.10: comeu diferente, resolve aqui mesmo. lin é um rascunho (it: como fica, o: o item do dia); o dia só muda no botão "Comi" */
function folhaRegistrar(k, rasc) {
  const iso = dataSel, d = dia(iso), itens = (d && d.ref[k]) || []; if (!itens.length) { folhaBusca(k); return; }
  const lin = rasc && rasc.every(x => !x.o || itens.includes(x.o)) ? rasc : itens.map(o => ({ it: JSON.parse(JSON.stringify(o)), o, sel: true })); let mexeu = lin === rasc, gravou = false;
  const fl = abrirFolha('<div class="cab"><h2>' + REFEICOES[k] + '</h2><span class="mini" style="margin-left:auto" id="rgK"></span></div><p class="sub" style="margin:-4px 0 4px">Tire o ✓ do que não comeu. Comeu outra coisa? Toque em Trocar.</p><ul class="lista di-itens" id="rgL"></ul><button class="btn bloco fant di-mais" id="rgM">' + IC.mais + ' Adicionar alimento</button><button class="btn pri bloco grande-b" id="rgO" style="margin-top:6px"></button><button class="btn bloco" id="rgN" style="margin-top:8px">Não comi nada</button>', el => {
    const pinta = () => {
      const n = lin.filter(x => x.sel).length;
      $('#rgL', el).innerHTML = lin.map((x, i) => '<li class="' + (x.sel ? '' : 'pendente') + '"><button class="chk ' + (x.sel ? 'on' : '') + '" data-m="' + i + '" aria-pressed="' + x.sel + '" aria-label="Comi ' + esc(nomeItem(x.it)) + '">' + (x.sel ? IC.check : '') + '</button><button class="txt di-abre" data-q="' + i + '"><span class="t">' + esc(nomeItem(x.it)) + '</span><span class="mini">' + quantoItem(x.it) + ' <b>' + fmt(macrosItem(x.it).kcal) + ' kcal</b></span></button>' + btTrocar(x.it, 'data-t="' + i + '"') + '</li>').join('');
      $('#rgK', el).textContent = fmt(somar(lin.filter(x => x.sel).map(x => x.it)).kcal) + ' kcal';
      const b = $('#rgO', el); b.disabled = !n; b.innerHTML = IC.check + (n === lin.length ? ' Comi tudo' : ' Comi ' + n + ' de ' + lin.length);
    };
    const muda = f => { mexeu = true; f(); pinta(); }, grava = f => { const volta = guardaDia(iso); gravou = true; corrige(iso, k, f); delete refToque[iso + k]; salvar(); fecharFolha(fl); render(); return volta; };
    $('#rgL', el).onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const i = Number(b.dataset.m || b.dataset.q || b.dataset.t), x = lin[i];
      if (b.dataset.m) { muda(() => { if (x.sel && !x.o) lin.splice(i, 1); else x.sel = !x.sel; }); const c = $('[data-m="' + i + '"]', el); if (c) c.focus(); return; }
      const op = { fora: x.o, entrega: n => muda(() => { x.it = trocado(x.it, n); x.sel = true; }) };
      if (b.dataset.t) folhaBusca(k, false, Object.assign(op, { troca: nomeItem(x.it), ok: 'Trocar' }));
      else { op.item = x.it; op.ok = 'Salvar'; if (x.it.q) folhaRapido(k, null, op); else folhaQuantidade(k, x.it.f, null, null, op); }
    };
    $('#rgM', el).onclick = () => folhaBusca(k, false, { entrega: it => muda(() => lin.push({ it, o: null, sel: true })) });
    $('#rgO', el).onclick = () => { const volta = grava(() => {
      /* o que foi trocado e ficou sem ✓ volta a ser o que estava planejado; o que tinha entrado a mais sai */
      d.ref[k] = lin.map(x => { if (x.sel) { marcarComido(x.it); return x.it; } if (x.o.avulso) return null; x.o.ok = false; return x.o; }).filter(Boolean);
    }); toast(REFEICOES[k] + gen(k, ' registrado.', ' registrada.'), volta); };
    $('#rgN', el).onclick = () => { const volta = grava(() => itens.forEach(it => { if (it.avulso && comido(it)) return; it.ok = false; it.nao = true; })); toast('Marcado como não comido.', volta); };
    pinta();
  });
  fl._aoFechar = () => { if (!mexeu || gravou) return; toast('Nada foi registrado ainda.', () => folhaRegistrar(k, lin)); const b = $('.toast button'); if (b) b.textContent = 'Voltar'; };
}
function guardaDias(l) { const x = l.map(i => [i, S.dias[i] ? JSON.stringify(S.dias[i].ref) : null]); return () => { x.forEach(([i, r]) => { if (r != null) dia(i, true).ref = JSON.parse(r); else if (S.dias[i]) S.dias[i].ref = {}; }); salvar(); render(); toast('Desfeito.'); }; }
/* 1.10: a linha do alimento, igual em Hoje (conferir a refeição) e na Dieta: tocar no nome muda a quantidade, e Trocar põe outro no lugar */
function quantoItem(it) {
  const s = it.q ? 'só calorias' : fmt(it.g) + ' g' + medidaTexto(it.f, it.g), i = s.lastIndexOf(' ') + 1; /* a última palavra e o lápis descem juntos */
  return (!it.q && especificado(it.f) ? esc(detalheCurto(it.f)) + '<br>' : '') + esc(s.slice(0, i)) + '<i class="di-q">' + esc(s.slice(i)) + '&nbsp;<i class="di-lapis">' + IC.editar + '</i></i>';
}
function btTrocar(it, attr) { return '<button class="di-troca" ' + attr + ' aria-label="Trocar ' + esc(nomeItem(it)) + '">' + IC.troca + '<span>Trocar</span></button>'; }
/* o alimento novo fica no lugar do antigo: continua sendo reposição ou avulso, se era */
function trocado(velho, n) { const x = Object.assign({}, n); ['repDe', 'avulso'].forEach(c => { if (velho[c]) x[c] = velho[c]; }); return x; }
/* 1.9: guarda o dia como está e devolve a função que desfaz */
function guardaDia(iso) { const x = S.dias[iso] ? JSON.stringify(S.dias[iso].ref) : null; return () => { if (x == null) { if (S.dias[iso]) S.dias[iso].ref = {}; } else dia(iso, true).ref = JSON.parse(x); salvar(); render(); $$('.fundo').forEach(f => f._pinta && f._pinta()); toast('Desfeito.'); }; }
/* a lista do dia: cada linha é uma tarefa; tocar leva para onde ela se resolve */
function tarefa(st, titulo, detalhe, acao, extra) {
  const cls = st === true ? 'ok' : st === 'andando' ? 'andando' : st === 'livre' ? 'livre' : '';
  return '<div class="tarefa ' + cls + '" data-acao="' + acao + '"' + (extra || '') + '><span class="marca-t">' + (st === true ? IC.check : st === 'livre' ? '–' : '') + '</span><div class="txt"><div class="t">' + titulo + '</div>' + (detalhe ? '<div class="mini">' + detalhe + '</div>' : '') + '</div><span class="seta">›</span></div>';
}
function listaDoDia(iso, m, t) {
  const d = dia(iso); const l = []; let feitas = 0, total = 0;
  const add = (st, ...r) => { if (st !== 'livre') total++; if (st === true) feitas++; l.push(tarefa(st, ...r)); };
  /* treino */
  if (!S.treino) add(false, 'Montar meu treino', 'Poucas perguntas e o app monta exercícios, séries e repetições', 'irTreinoPlano');
  else {
    const td = treinoDoDia(iso); const reg = d && d.treino;
    if (td.descanso && !reg) add('livre', td.plantao ? 'Plantão · sem treino' : 'Descanso do treino', td.idx != null && S.treino.seq[td.idx] ? 'Próximo: ' + letra(td.idx) + ' — ' + esc(S.treino.seq[td.idx].n) : 'Recuperação também é treino', 'irTreinoHoje');
    else {
      const idx = reg ? reg.idx : td.idx; const tt = treinoDia(idx, reg);
      const st = reg && reg.fim ? true : (reg && reg.ini ? 'andando' : false);
      add(st, 'Treino ' + letra(idx) + ' · ' + esc(tt.n), st === true ? 'Concluído em ' + hm((reg.fim - reg.ini) / 60000) + ' · ~' + fmt(reg.kcal) + ' kcal' : (st === 'andando' ? 'Em andamento · toque para continuar' : tt.ex.length + ' exercícios · ~' + duracaoEstimada(tt.ex) + ' min'), 'irTreinoHoje');
    }
  }
  /* cardio: só aparece se estiver no plano ou já tiver sido feito */
  const c = cardioDoDia(iso); const cards = (d && d.cardio) || [];
  if (c || cards.length) {
    const cc = c && cardioCod(c.cod);
    add(cards.length ? true : false, 'Cardio' + (c ? ' · ' + esc(TIPOS_CARDIO[c.tipo].nome) : ''), cards.length ? cards.reduce((a, x) => a + x.min, 0) + ' min feitos' : c.min + ' min · ' + esc(cc ? cc.nome : ''), 'irTreinoHoje');
  }
  /* refeições: quantas já foram marcadas como feitas */
  const ats = ORDEM_REF.filter(k => d && (d.ref[k] || []).length);
  if (ats.length) {
    const feitasR = ats.filter(k => refeicaoResolvida(d.ref[k])).length; const nRep = reposicoes(iso).reduce((a, r) => a + r.linhas.length, 0);
    add(feitasR === ats.length, 'Refeições ' + feitasR + ' de ' + ats.length + ' marcadas', nRep ? nRep + ' alimento(s) faltou: veja a reposição sugerida' : (feitasR === ats.length ? 'Tudo marcado' : 'Marque ✓ na Dieta quando comer'), 'irAba', ' data-v="dieta"');
  }
  /* proteína */
  if (m) { const ok = t.p >= m.prot * 0.9, pp = totaisPlano(iso).p; add(ok, 'Proteína ' + fmt(t.p) + ' / ' + fmt(m.prot) + ' g', ok ? (t.p >= m.prot - 0.5 ? 'Meta do dia batida' : 'Perto da meta') : 'Faltam ' + fmt(m.prot - t.p) + ' g' + (pp >= 1 ? ' · ' + fmt(pp) + ' g no cardápio planejado' : ''), 'irAba', ' data-v="dieta"'); }
  /* água */
  const ag = aguaDia(iso), ma = metaAguaDia(iso);
  add(ag >= ma, 'Água ' + fmt(ag / 1000, 1) + ' / ' + fmt(ma / 1000, 1) + ' L', ag >= ma ? 'Meta batida' : 'Faltam ' + fmt((ma - ag) / 1000, 2) + ' L · toque para ver os registros', 'folhaAgua');
  /* sono */
  const sn = sonoDoDia(iso);
  if (S.sonoAberto && iso === hojeISO()) add('andando', 'Dormindo desde ' + esc(S.sonoAberto.slice(11)), 'Toque em “Acordei” lá em cima ao levantar', 'folhaSono');
  else add(sn.min >= 420, sn.min ? 'Sono ' + hm(sn.min) : 'Sono', sn.min ? (sn.min >= 420 ? 'Noite boa' : 'Menos de 7 h') + (sn.q ? ' · qualidade ' + sn.q + '/5' : '') : 'Nenhum registro que termine neste dia', 'folhaSono');
  /* peso: não é diário, então não conta como pendência */
  if (S.perfil) {
    const pz = S.peso.find(x => x.d === iso); const tend = tendenciaPeso();
    add(pz ? true : 'livre', pz ? 'Peso ' + fmt(pz.kg, 1) + ' kg' : 'Pesagem (2–3 vezes por semana)', tend ? 'Tendência ' + (tend.semana > 0 ? '+' : '') + fmt(tend.semana, 2) + ' kg por semana' : 'De manhã, em jejum, depois do banheiro', 'novoPeso');
  }
  return '<div class="cartao lista-dia"><button class="cab-abre" data-acao="togLista" aria-expanded="' + listaAberta + '"><h3>Lista ' + (iso === hojeISO() ? 'de hoje' : 'do dia') + '</h3><span class="mini">' + feitas + ' de ' + total + ' feitos</span>' + (listaAberta ? IC.cima : IC.baixo) + '</button>' + (listaAberta ? l.join('') : '') + '</div>';
}
let listaAberta = false;
/* qual refeição faz sentido registrar agora, pelo horário */
function refeicaoAgora() {
  const d = new Date(); const h = d.getHours() + d.getMinutes() / 60; const at = refAtivas();
  let melhor = at[0], dist = 99;
  /* 1.8: a distância dá a volta no relógio: meia-noite e meia está mais perto da ceia (22h) que do café */
  at.forEach(k => { let x = Math.abs(HORA_REF[k] - h); x = Math.min(x, 24 - x); if (x < dist) { dist = x; melhor = k; } });
  return melhor;
}
/* água do dia: adicionar outra quantidade e apagar registros */
function folhaAgua() {
  const fl = abrirFolha('<h2 style="margin-bottom:10px">Água · ' + esc(rotuloDia(dataSel)) + '</h2><div id="agC"></div>', el => {
    const pintar = () => {
      const d = dia(dataSel); const ag = aguaDia(dataSel), meta = metaAguaDia(dataSel), soma = somaAgua(dataSel);
      $('#agC', el).innerHTML = '<div class="macro"><div class="lin"><span><b>' + fmt(ag / 1000, 2) + ' L</b></span><span>meta ' + fmt(meta / 1000, 1) + ' L</span></div><div class="barra"><i style="width:' + clamp(ag / meta * 100, 0, 100) + '%;background:var(--agua)"></i></div>' + (soma ? '<div class="mini" style="margin-top:6px;text-align:right">' + soma + '</div>' : '') + '</div>' +
        '<div class="grade3" style="margin:12px 0 8px"><button class="btn pri" data-ml="' + S.cfg.copo + '">+' + S.cfg.copo + ' ml</button><button class="btn" data-ml="500">+500 ml</button><button class="btn" data-ml="1000">+1 L</button></div>' +
        '<div class="linha-flex" style="gap:8px;margin-bottom:12px"><input type="text" inputmode="decimal" id="agMl" placeholder="Outra quantidade (ml)"><button class="btn" data-ml="campo">Somar</button></div>' +
        (d && d.agua.length ? '<ul class="lista">' + d.agua.map((a, i) => '<li><div class="txt"><div class="t">' + fmt(a.ml) + ' ml</div></div><div class="mini">' + esc(a.h) + '</div><button class="ic" data-rm="' + i + '" aria-label="Apagar">' + IC.lixo + '</button></li>').join('') + '</ul>' : '<div class="mini">Nenhum registro neste dia.</div>') +
        '<p class="mini" style="margin:10px 0 0">Tem doença do coração ou dos rins? Siga o limite de líquidos que seu médico passou, não esta meta.</p>' +
        '<button class="btn bloco fant" style="margin-top:10px" data-fim="1">Fechar</button>';
    };
    pintar();
    el.onclick = e => {
      if (e.target.closest('[data-fim]')) { fecharFolha(fl); return; }
      const rm = e.target.closest('[data-rm]'); if (rm) { dia(dataSel).agua.splice(Number(rm.dataset.rm), 1); salvar(); pintar(); return; }
      const b = e.target.closest('[data-ml]'); if (!b) return;
      let ml = Number(b.dataset.ml);
      if (b.dataset.ml === 'campo') { ml = numMilhar($('#agMl', el).value); if (ml > 0 && ml <= 3) { ml = Math.round(ml * 1000); $('#agMl', el).value = ml; toast('A quantidade é em ml: troquei por ' + fmt(ml) + ' ml. Confira e toque em Somar.'); return; } if (!ml || ml < 20 || ml > 3000) { toast('Informe entre 20 e 3.000 ml.'); return; } }
      if (dataSel > hojeISO()) { toast('Esse dia ainda não chegou.'); return; }
      dia(dataSel, true).agua.push({ ml: Math.round(ml), h: horaAgora() }); salvar(); pintar();
    };
  });
  fl._aoFechar = render;
}
/* sono do dia: dormir/acordar e os registros que terminam neste dia */
function folhaSonoDia() {
  const fl = abrirFolha('<h2 style="margin-bottom:10px">Sono · ' + esc(rotuloDia(dataSel)) + '</h2><div id="snC"></div>', el => {
    const sn = sonoDoDia(dataSel);
    $('#snC', el).innerHTML = (S.sonoAberto ? '<div class="info">Dormindo desde ' + esc(S.sonoAberto.slice(11)) + ' de ' + dataCurta(S.sonoAberto.slice(0, 10)) + '.</div><div class="grade2" style="margin-bottom:10px"><button class="btn pri" data-op="acordei">Acordei agora</button><button class="btn" data-op="cancDormir">Cancelar</button></div>' : '<div class="grade2" style="margin-bottom:10px"><button class="btn" data-op="dormir">Vou dormir agora</button><button class="btn" data-op="novo">+ Registrar à mão</button></div>') +
      (sn.lista.length ? '<ul class="lista">' + sn.lista.map(s => '<li data-op="edit" data-id="' + esc(s.id) + '"><div class="txt"><div class="t">' + s.ini.slice(11) + ' → ' + s.fim.slice(11) + (s.ini.slice(0, 10) !== s.fim.slice(0, 10) ? ' <span class="mini">(de ' + dataCurta(s.ini.slice(0, 10)) + ')</span>' : '') + '</div><div class="mini">' + (s.q ? '★'.repeat(s.q) + '☆'.repeat(5 - s.q) : 'sem nota') + (s.nota ? ' · ' + esc(s.nota) : '') + (sonoLongo(s) ? ' · <span style="color:var(--alerta)">horário impossível, não conta: toque para corrigir</span>' : '') + '</div></div><div class="val">' + hm(minutosEntre(s.ini, s.fim)) + '</div><span class="seta">' + IC.editar + '</span></li>').join('') + '</ul><div class="sub" style="margin-top:6px">Total que terminou neste dia: <b>' + hm(sn.min) + '</b></div>' : '<div class="mini">Nenhum sono terminando neste dia.</div>') +
      '<p class="mini" style="margin-top:10px">Adultos: 7–9 h. Em plantão noturno, registre também o sono de dia e os cochilos: o app soma tudo que termina no mesmo dia.</p><button class="btn bloco fant" data-op="fechar">Fechar</button>';
    el.onclick = e => {
      const b = e.target.closest('[data-op]'); if (!b) return; const op = b.dataset.op;
      if (op === 'fechar') return fecharFolha(fl);
      fecharFolha(fl);
      if (op === 'edit') folhaSono(S.sono.find(x => x.id === b.dataset.id));
      else if (op === 'novo') folhaSono(null, '', dataSel);
      else ACOES[op]();
    };
  });
}
/* o que falta de proteína, com sugestão de porção de alimento comum */
function sugestaoFalta(t, m) {
  const falta = m.prot - t.p; if (t.kcal < 1 || falta < 15 || t.p >= m.prot * 0.9) return ''; /* 1.10: a mesma régua de 90% da lista do dia */
  const resta = m.kcal - t.kcal; if (resta < 80) return '';
  const alvoP = Math.min(falta, 45); /* sugere uma porção realista; o resto vem nas próximas refeições */
  /* 1.8: a porção também cabe nas calorias que restam; menos de 10 g de proteína não vale como sugestão */
  let apertou = false;
  const montar = l => l.map(x => [ALIAS[x[0]] || x[0], x[1]]).filter(x => FOODS.has(x[0]) && !evitado(x[0]))
    .map(x => { const f = FOODS.get(x[0]); const gp = Math.round(alvoP / f.p * 100 / 10) * 10, g = Math.min(gp, Math.floor(resta / f.kcal * 100 / 10) * 10); const cabe = g * f.p / 100 >= 10; if (!cabe) apertou = true; return [cabe ? g : 999, g + ' g de ' + x[1] + medidaTexto(x[0], g)]; }).filter(x => x[0] <= 250).slice(0, 2).map(x => x[1]).join(' ou ');
  let txt = montar([['C0997F', 'peito de frango'], ['C0010J', 'ovo cozido'], ['C0022G', 'iogurte desnatado'], ['C0039E', 'atum']]);
  /* 1.8: para quem evita as carnes */
  if (!txt) txt = montar(protVeg(estiloAtual()).map(x => [x[0], x[1].toLowerCase()]));
  if (!txt) return apertou ? '<div class="info" style="margin-top:8px">Faltam <b>' + fmt(falta) + ' g de proteína</b>, mas só cabem mais ' + fmt(resta) + ' kcal hoje. Amanhã, comece o dia pela proteína.</div>' : '';
  return '<div class="info" style="margin-top:8px">Faltam <b>' + fmt(falta) + ' g de proteína</b> e ' + fmt(resta) + ' kcal. ' + (falta > 45 ? 'Para a próxima refeição' : 'Ex.') + ': ' + esc(txt) + '.</div>';
}
/* 1.10: treinos, sono, água e proteína da semana. O peso, os dias completos e as calorias têm cartão próprio em telaSemana */
function resumoSemana(iso) {
  if (!S.perfil) return '';
  const dias = ultimos7(iso).filter(x => x <= hojeISO()), corte = corteDia(), md = mediasDias(dias, corte);
  let mp = 0, plan = 0, feitos = 0, ag = 0, nAg = 0, nCardio = 0;
  dias.forEach(x => {
    if (situacaoDia(x, corte) === 'completo') mp += metaDia(x).prot / md.n.prot; /* a mesma régua de mediasDias */
    const td = treinoDoDia(x); const d = dia(x);
    if (td && !td.descanso) plan++;
    if (d && d.treino && d.treino.fim) feitos++;
    if (d && d.cardio) nCardio += d.cardio.length;
    if (x < hojeISO()) { nAg++; if (aguaDia(x) >= metaAguaDia(x)) ag++; } /* como na média: hoje só conta quando acabar */
  });
  if (S.treino && S.treino.modo === 'sequencia') plan = Math.round(sessoesSemana()); /* 1.8: na sequência, o dia sem treino não vira mais um planejado */
  const tile = (rot, val, sub, cor) => '<div class="tile"><div class="mini">' + rot + '</div><div class="num" style="font-size:20px' + (cor ? ';color:' + cor : '') + '">' + val + '</div><div class="mini">' + sub + '</div></div>';
  return '<div class="cartao"><div class="cab"><h3>Últimos 7 dias</h3></div><div class="grade2 tiles">' +
    tile('Treinos', plan ? feitos + ' de ' + plan : String(feitos), (plan ? 'planejados' : 'feitos') + (nCardio ? ' · ' + nCardio + ' cardio' : ''), plan && feitos >= plan ? 'var(--ok)' : null) +
    tile('Sono, por noite', md.sono ? hm(md.sono) : '–', md.n.sono === 1 ? '1 noite registrada' : md.n.sono + ' noites registradas') +
    tile('Água, por dia', md.agua ? fmt(md.agua / 1000, 1) + ' L' : '–', 'meta batida em ' + ag + ' de ' + nAg + ' dias', ag >= nAg - 1 ? 'var(--ok)' : null) +
    tile('Proteína, por dia', md.prot ? fmt(md.prot) + ' g' : '–', md.prot ? 'meta ' + fmt(mp) + ' g' : 'falta um dia completo', md.prot && md.prot / mp >= 0.9 ? 'var(--ok)' : null) +
    '</div></div>';
}

/* ===================== DIETA ===================== */
/* 1.9: refeições em sanfona: a da vez vem aberta e as outras recolhidas. refToque guarda o que a pessoa abriu ou fechou (dia + refeição) */
let refToque = {};
/* 1.10: a mesma faixa de Hoje: o que está planejado e o que fica livre fora do cardápio */
function faixaCardapio(m, t, pl) {
  const sobra = m.kcal - t.kcal - pl.kcal;
  return '<div class="en-faixa"><span>No cardápio: <b>' + fmt(pl.kcal) + ' kcal</b></span><span' + (sobra < -m.kcal * 0.03 ? ' class="passou"' : '') + '>' + (sobra >= 0 ? 'Livres' : 'Passam') + ': <b>' + fmt(Math.abs(sobra)) + ' kcal</b></span></div>';
}
function refAberta(iso, k) { const g = refToque[iso + k]; if (g != null) return g; const p = proximaRefeicao(iso); return !!p && p.k === k; }
function telaDieta() {
  const m = metaDia(dataSel); const d = dia(dataSel); const t = totaisDia(dataSel), pl = totaisPlano(dataSel);
  const vazio = !(d && Object.keys(d.ref).some(k => d.ref[k].length)), passado = dataSel < hojeISO();
  let h = '';
  if (m) {
    const passouC = m.estilo !== 'padrao' && t.c > m.carb * 1.15;
    h += '<div class="cartao resumo-d"><div class="cab"><h2><span class="grande">' + fmt(t.kcal) + '</span> <span class="sub">de ' + fmt(m.kcal) + ' kcal</span></h2><div class="dir">' + (m.estilo !== 'padrao' ? '<button class="tag estilo" data-acao="editarEstilo">' + ESTILOS[m.estilo].curto + '</button>' : '') + (jejumAtivo() ? '<span class="tag">' + esc(S.jejum.tipo) + '</span>' : '') + '</div></div>' +
      '<div class="tres">' + barraMini('Proteína', 'var(--p)', t.p, m.prot, pl.p) + barraMini(m.estilo !== 'padrao' ? 'Carbo (limite)' : 'Carboidrato', passouC ? 'var(--alerta)' : 'var(--c)', t.c, m.carb, pl.c) + barraMini('Gordura', 'var(--g)', t.g, m.gord, pl.g) + '</div>' +
      (pl.kcal >= 1 ? faixaCardapio(m, t, pl) : '') +
      (passouC ? '<div class="aviso" style="margin-top:10px">Carboidrato acima do limite da ' + esc(ESTILOS[m.estilo].nome.toLowerCase()) + (m.estilo === 'keto' || m.estilo === 'nocarb' ? ': acima de ~50 g por dia o corpo tende a sair da cetose.' : '.') + '</div>' : '') +
      (passado ? botoesSeguiu(dataSel) : '') + (pl.kcal >= 1 ? '' : sugestaoFalta(t, m)) +
      (vazio ? '' : '<div class="grade2" style="margin-top:12px"><button class="btn" data-acao="gerarCardapio">' + IC.dieta + ' Montar cardápio</button><button class="btn" data-acao="maisDieta">' + IC.menu + ' Mais</button></div>') +
      (t.kcal > 0 ? '<details class="nutri di-outras" style="margin-bottom:0"><summary>Fibra, sódio, açúcar e vitaminas</summary>' + (m.fibra ? '<div style="margin-top:8px">' + barraMacro('Fibra', '#8A97A5', t.fibra, m.fibra, 'g', pl.fibra) + '</div>' : '') + nutrientesDia(dataSel) + '</details>' : '') + '</div>';
  }
  const perfil = '<button class="btn pri bloco grande-b" style="margin-bottom:8px" data-acao="editarPerfil">Configurar meu perfil</button>', semPerfil = 'Com o seu perfil, o app calcula as metas do dia e monta o cardápio.';
  if (!m && !vazio) h += '<div class="cartao realce"><p class="sub" style="margin:0 0 10px">' + semPerfil + '</p>' + perfil + '<button class="btn bloco" data-acao="maisDieta">' + IC.menu + ' Mais</button></div>';
  /* dia vazio: as formas de começar, em botões grandes */
  if (vazio) h += '<div class="cartao realce"><div class="cab"><h2>Nada planejado neste dia</h2></div><p class="sub" style="margin:-4px 0 10px">' + (m ? 'Escolha como começar:' : semPerfil) + '</p>' +
    (m ? '<button class="btn pri bloco grande-b" style="margin-bottom:8px" data-acao="gerarCardapio">' + IC.dieta + ' Montar cardápio</button>' : perfil) +
    '<button class="btn bloco grande-b" style="margin-bottom:8px" data-acao="copiarOntem">Copiar o dia anterior</button>' +
    '<div class="grade2"><button class="btn grande-b" data-acao="addRefeicaoAgora">' + IC.mais + ' Alimento</button><button class="btn grande-b" data-acao="maisDieta">' + IC.menu + ' Mais</button></div></div>';
  const rep = reposicoes(dataSel), ativas = refAtivas();
  /* 1.8: refeição desligada (pelo jejum ou em Ajustes) continua na tela enquanto tiver item, senão o total do dia não fecha com a lista */
  ORDEM_REF.filter(k => ativas.includes(k) || ((d && d.ref[k]) || []).length).forEach(k => {
    const itens = (d && d.ref[k]) || []; const s = somar(itens.filter(comido)); const sp = somar(itens);
    const nOk = itens.filter(comido).length; const estado = !itens.length ? 'vazia' : nOk === itens.length ? 'feita' : nOk ? 'parcial' : 'nao';
    const passou = refeicaoPassou(dataSel, k), resolvida = refeicaoResolvida(itens), reps = rep.filter(r => r.para === k), aberta = refAberta(dataSel, k);
    const alerta = itens.length && passou && !resolvida ? '<span class="tag plantao">sem resposta</span>' : reps.length ? '<span class="tag plantao">repor</span>' : estado === 'nao' && resolvida ? '<span class="tag">não comi</span>' : ativas.includes(k) ? '' : '<span class="tag">desligada</span>';
    h += '<div class="cartao ref ref-' + estado + (aberta ? ' aberta' : '') + '"><div class="ref-cab" data-acao="togRefAberta" data-aberto="' + aberta + '" data-ref="' + k + '">' + (itens.length ? '<button class="chk ' + (estado === 'feita' ? 'on' : estado === 'parcial' ? 'meio' : '') + '" data-acao="okRef" data-ref="' + k + '" aria-label="' + (estado === 'feita' ? 'Desmarcar' : 'Marcar') + ' ' + REFEICOES[k].toLowerCase() + '">' + (estado === 'feita' ? IC.check : estado === 'parcial' ? '–' : '') + '</button>' : '') +
      '<div class="txt"><h3>' + REFEICOES[k] + '</h3>' + alerta + '</div><span class="ref-k">' + (!itens.length ? 'vazia' : nOk < itens.length && (aberta || nOk) ? fmt(s.kcal) + ' de ' + fmt(sp.kcal) + ' kcal' : fmt(sp.kcal) + ' kcal') + '</span><span class="ref-s">' + (aberta ? IC.cima : IC.baixo) + '</span></div>';
    if (aberta) {
      /* reposição: o que faltou numa refeição anterior, sugerido aqui */
      reps.forEach(r => { h += cartaoReposicao(r); });
      if (itens.length) h += '<ul class="lista di-itens">' + itens.map((it, i) => {
        const mm = macrosItem(it); const ok = comido(it);
        const falt = faltou(it, itens);
        return '<li class="' + (ok ? 'comido' : 'pendente') + '" data-acao="editItem" data-ref="' + k + '" data-i="' + i + '"><button class="chk ' + (ok ? 'on' : '') + '" data-acao="okItem" data-ref="' + k + '" data-i="' + i + '" aria-label="' + (ok ? 'Desmarcar ' : 'Marcar como comido: ') + esc(nomeItem(it)) + '">' + (ok ? IC.check : '') + '</button><div class="txt"><div class="t">' + esc(nomeItem(it)) + (it.repDe ? ' <span class="tag">reposição</span>' : '') + (falt ? ' <span class="tag faltou">faltou</span>' : '') + (!ok && it.rep ? ' <span class="tag">não comido</span>' : '') + '</div><div class="mini">' + quantoItem(it) + '<br><b>' + fmt(mm.kcal) + ' kcal</b> · P ' + fmt(mm.p) + ' · C ' + fmt(mm.c) + ' · G ' + fmt(mm.g) + '</div></div>' + btTrocar(it, 'data-acao="trocarItem" data-ref="' + k + '" data-i="' + i + '"') + '</li>';
      }).join('') + '</ul><div class="mini" style="margin-top:6px">' + (nOk < itens.length ? 'Comido: ' : '') + 'P ' + fmt(s.p) + ' g · C ' + fmt(s.c) + ' g · G ' + fmt(s.g) + ' g' + (nOk < itens.length ? ' · planejado: P ' + fmt(sp.p) + ' · C ' + fmt(sp.c) + ' · G ' + fmt(sp.g) : '') + '</div>';
      else h += '<div class="mini" style="padding:2px 0 4px">Nada registrado.</div>';
      if (itens.length && !resolvida && dataSel <= hojeISO()) h += (passou ? '<div class="mini dup-av" style="margin-top:8px">Já passou do horário. Você comeu?</div>' : '') + '<div class="grade2" style="margin-top:10px"><button class="btn pri" data-acao="okRef" data-ref="' + k + '">Comi tudo</button><button class="btn" data-acao="naoComi" data-ref="' + k + '">Não comi</button></div>';
      h += '<div class="grade2" style="margin-top:8px"><button class="btn peq' + (itens.length ? ' fant' : ' pri') + '" data-acao="addAlim" data-ref="' + k + '">' + IC.mais + ' Alimento</button><button class="btn peq fant" data-acao="menuRef" data-ref="' + k + '">' + IC.menu + ' Opções</button></div>';
    }
    h += '</div>';
  });
  return h;
}
/* 1.10: em três grupos. "Segui o dia todo" só aparece hoje, com refeição sem resposta; "Limpar", só com o que limpar */
function folhaMaisDieta() {
  const d = dia(dataSel), vazio = !(d && Object.keys(d.ref).some(k => d.ref[k].length)), pend = refsPendentes(dataSel).length, nm = S.modelos.length;
  const op = (acao, t, sub, cls) => '<button class="linha-av' + (cls || '') + '" data-op="' + acao + '" data-d="' + dataSel + '"><span><b>' + t + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + IC.dir + '</button>';
  const grupo = (t, ops) => ops ? '<h3 class="di-grupo">' + t + '</h3><div class="linhas-av">' + ops + '</div>' : '';
  const fl = abrirFolha('<h2>Mais</h2>' +
    grupo('Planejar', op('copiarOntem', 'Copiar o dia anterior') + op('gerirModelos', 'Refeições prontas', nm ? nm + (nm === 1 ? ' salva' : ' salvas') : 'Para salvar uma, toque em Opções na refeição') + op('listaCompras', 'Lista de compras', 'Soma o que está planejado nos próximos dias')) +
    grupo('Registrar', (dataSel === hojeISO() && pend ? op('seguiDia', 'Segui o dia todo', 'Marca como comido tudo o que está planejado para hoje') : '') + op('novoAlimento', 'Criar alimento', 'Com os números do rótulo')) +
    grupo('Apagar', vazio ? '' : op('limparDia', 'Limpar o dia', '', ' perigo')) + '<button class="btn bloco fant" id="mdF">Fechar</button>', el => {
      $('#mdF', el).onclick = () => fecharFolha(fl);
      $$('[data-op]', el).forEach(b => b.onclick = () => { fecharFolha(fl); ACOES[b.dataset.op](b); });
    });
}
/* ---------- refeição que já passou e reposição do que faltou ---------- */
/* passou do horário: dia que já foi, ou ~2h30 depois do horário típico, ou uma refeição seguinte já foi marcada */
function refeicaoPassou(iso, k) {
  const h = hojeISO(); if (iso < h) return true; if (iso > h) return false;
  const d = dia(iso), agora = new Date(), hr = agora.getHours() + agora.getMinutes() / 60;
  /* 1.10: a refeição seguinte só conta se foi comida perto da hora dela: a ceia de 0h30 não faz o café da manhã parecer atrasado */
  if (d && ORDEM_REF.slice(ORDEM_REF.indexOf(k) + 1).some(x => hr >= HORA_REF[x] - 1.5 && (d.ref[x] || []).some(it => comido(it) && !it.avulso))) return true;
  return hr >= (HORA_REF[k] || 12) + 2.5;
}
/* a refeição já foi "resolvida": algo marcado como comido ou marcada como "não comi" */
function refeicaoResolvida(l) { return l.some(it => it.nao || (comido(it) && !it.avulso)) || (l.length > 0 && l.every(comido)); }
/* alimento que faltou: não foi comido numa refeição resolvida, e ainda não teve decisão de reposição */
function faltou(it, l) { return !comido(it) && !it.rep && (it.nao || l.some(x => comido(x) && !x.avulso)); }
function jaRespondida(iso, k) { return iso <= hojeISO() && refeicaoResolvida((dia(iso) && dia(iso).ref[k]) || []); }
/* "só calorias" quase sempre troca a refeição (restaurante); mais de 1h30 antes da hora dela, é só plano */
function antesDaHora(iso, k) { const n = new Date(); return iso === hojeISO() && refsPendentes(iso).includes(k) && n.getHours() + n.getMinutes() / 60 < HORA_REF[k] - 1.5; }
function itensComo(l, ja) { return comoPlano(l).map(it => { if (ja) it.ok = true; return it; }); }
/* "a ceia" é a única refeição no feminino */
const gen = (k, m, f) => k === 'ceia' ? f : m;
/* alimentos que cabem em cada tipo de refeição, com as regras do cardápio (1.8): estilo com as travas de saúde, o que a pessoa evita pelo nome
   e, para quem evita as carnes, as proteínas vegetais. barato = true troca o caro pelo barato na dieta econômica */
function poolRepor(k, barato) {
  const est = estiloAtual(), G = listasGer(), princ = k === 'almoco' || k === 'jantar';
  const L = est === 'keto' ? (princ ? ['protKeto', 'gordKeto'] : ['ovoQueijo', 'gordKeto'])
    : est === 'nocarb' ? ['protKeto', 'ovoQueijo', 'gordAnimal']
    : est === 'lowcarb' ? (princ ? ['protPrincipal', 'carbLow', 'gordura'] : ['protLeve', 'frutaLow', 'gordura'])
    : (princ ? ['protPrincipal', 'carbPrincipal', 'feijao', 'gordura'] : ['protLeve', 'carbCafe', 'fruta', 'gordura']);
  const pode = x => FOODS.has(x[0]) && !evitado(x[0]);
  let l = [].concat(...L.map(n => G[n]));
  if (!G[L[0]].some(pode)) l = l.concat(princ ? protVeg(est) : est === 'padrao' || est === 'lowcarb' ? G.protVegLeve : []);
  l = l.filter(pode);
  if (barato && economico()) { l = l.map(x => TROCA[x[0]] && pode(TROCA[x[0]]) ? TROCA[x[0]] : x); const b = l.filter(x => custo(x[0]) <= 2); if (b.length) l = b; }
  const vistos = new Set(); return l.filter(x => !vistos.has(x[0]) && vistos.add(x[0]));
}
/* proporção de calorias que vem de proteína, carbo e gordura: é o "jeito" do alimento */
function perfilMacro(a) { const t = (a.p || 0) * 4 + (a.c || 0) * 4 + (a.g || 0) * 9 || 1; return [(a.p || 0) * 4 / t, (a.c || 0) * 4 / t, (a.g || 0) * 9 / t]; }
/* para cada refeição com alimento que faltou: o mesmo alimento (se combina) ou o mais parecido, nas mesmas calorias, na próxima refeição */
function reposicoes(iso) {
  const d = dia(iso); if (!d) return [];
  const at = refAtivas(); const r = [];
  /* castanha-do-pará e fígado: no máximo uma vez por dia, contando o que já foi comido ou ainda está planejado */
  const raros = new Set(itensDia(iso).filter(x => x.f && UMA_POR_DIA.has(ALIAS[x.f] || x.f)).map(x => nomeAlim(x.f))), cabe = x => !(UMA_POR_DIA.has(x[0]) && raros.has(nomeAlim(x[0])));
  ORDEM_REF.forEach((k, i) => {
    const l = d.ref[k] || []; if (!refeicaoResolvida(l)) return;
    const prox = at.find(x => ORDEM_REF.indexOf(x) > i && !refeicaoPassou(iso, x) && !refeicaoResolvida(d.ref[x] || [])); if (!prox) return;
    const linhas = [];
    l.forEach((it, idx) => {
      if (!faltou(it, l) || it.q) return;
      const f = alimento(it.f); if (!f) return;
      const mm = macrosItem(it); if (mm.kcal < 60) return; /* verdura, tempero e um fio de azeite não precisam de reposição */
      const pf = perfilMacro(f); const sx = SIMPLES_DE.get(ALIAS[it.f] || it.f);
      const dist = x => { const q = perfilMacro(FOODS.get(x[0])); return q.reduce((s, v, j) => s + Math.abs(v - pf[j]), 0); };
      /* o mesmo alimento serve até na dieta econômica: ele já estava planejado e deve estar em casa */
      let alt = poolRepor(prox).find(x => cabe(x) && (x[0] === (ALIAS[it.f] || it.f) || (sx && SIMPLES_DE.get(x[0]) === sx))); const mesmo = !!alt;
      /* 1.8: primeiro os que não passam muito das calorias que faltaram já na porção mínima */
      const passa = x => (x.length > 3 ? x[2] : 30) * (FOODS.get(x[0]).kcal || 0) / 100 > mm.kcal * 1.25;
      if (!alt) alt = poolRepor(prox, true).filter(cabe).sort((a, b) => passa(a) - passa(b) || dist(a) - dist(b) || (S.favs.includes(b[0]) - S.favs.includes(a[0])))[0];
      if (!alt) return;
      const nf = FOODS.get(alt[0]); if (!nf.kcal) return;
      const min = alt.length > 3 ? alt[2] : 30, max = alt.length > 3 ? alt[3] : 300, passo = alt[4] || 5; /* ovo e pão, de um em um */
      let g = mesmo ? it.g : mm.kcal / nf.kcal * 100; const parcial = g > max * 1.05;
      g = clamp(mesmo ? g : Math.round(g / passo) * passo, min, max);
      if (UMA_POR_DIA.has(alt[0])) raros.add(nomeAlim(alt[0]));
      linhas.push({ idx, item: it, f: alt[0], g, parcial, mesmo, sobra: !mesmo && g * nf.kcal / 100 > mm.kcal * 1.25 });
    });
    if (linhas.length) r.push({ de: k, para: prox, linhas });
  });
  return r;
}
function cartaoReposicao(r) {
  const nomeDe = REFEICOES[r.de].toLowerCase(), nomePara = REFEICOES[r.para].toLowerCase();
  return '<div class="repor"><div class="mini" style="margin-bottom:4px"><b>Faltou no ' + esc(nomeDe) + '.</b> Para repor aqui, com calorias parecidas:</div>' +
    r.linhas.map(x => { const a = macrosItem(x.item), b = macrosItem({ f: x.f, g: x.g }); return '<div style="margin:4px 0">• <span class="mini">' + esc(nomeItem(x.item)) + ' ' + fmt(x.item.g) + ' g →</span> <b>' + (x.mesmo ? 'o mesmo, ' : '') + fmt(x.g) + ' g de ' + esc(nomeAlim(x.f)) + '</b>' + esc(medidaTexto(x.f, x.g)) + ' <span class="mini">(' + fmt(b.kcal) + ' de ' + fmt(a.kcal) + ' kcal · P ' + fmt(b.p) + ' C ' + fmt(b.c) + ' G ' + fmt(b.g) + (x.parcial ? ' · repõe só uma parte' : '') + (x.sobra ? ' · porção mínima, passa do que faltou' : '') + ')</span></div>'; }).join('') +
    '<div class="chips" style="margin-top:6px"><button class="btn peq pri" data-acao="reporAdd" data-de="' + r.de + '" data-para="' + r.para + '">+ Adicionar ' + gen(r.para, 'ao ', 'à ') + esc(nomePara) + '</button><button class="btn peq fant" data-acao="reporIgnorar" data-de="' + r.de + '">Não precisa</button></div></div>';
}
/* registro rápido: só calorias (e macros, se souber), para refeição fora de casa */
function folhaRapido(ref, idx, op) { /* op: o mesmo de folhaQuantidade */
  op = op || {}; const d0 = dia(dataSel); const it = idx != null ? d0.ref[ref][idx] : null; const q = (op.item || it || {}).q || {};
  const v = x => esc(paraCampo(x));
  const fl = abrirFolha('<h2 style="margin-bottom:4px">Só calorias</h2><p class="mini" style="margin-bottom:10px">Para refeição de restaurante ou quando não dá para pesar. Use o valor do cardápio ou da embalagem; proteína, carboidrato e gordura são opcionais.</p>' +
    '<label class="campo"><span>Descrição</span><input type="text" id="rqN" maxlength="60" value="' + esc(q.n || '') + '" placeholder="Ex.: almoço no restaurante"></label>' +
    '<div class="grade2"><label class="campo"><span>Calorias (kcal)</span><input type="text" inputmode="decimal" id="rqK" value="' + v(q.kcal) + '"></label><label class="campo"><span>Proteína (g)</span><input type="text" inputmode="decimal" id="rqP" value="' + v(q.p) + '"></label><label class="campo"><span>Carboidrato (g)</span><input type="text" inputmode="decimal" id="rqC" value="' + v(q.c) + '"></label><label class="campo"><span>Gordura (g)</span><input type="text" inputmode="decimal" id="rqG" value="' + v(q.g) + '"></label></div>' +
    '<div class="grade2">' + (it ? '<button class="btn perigo" id="rqR">Remover</button>' : '<button class="btn" id="rqX">Cancelar</button>') + '<button class="btn pri" id="rqO">' + (op.ok || (it ? 'Salvar' : 'Adicionar')) + '</button></div>', el => {
      if ($('#rqX', el)) $('#rqX', el).onclick = () => fecharFolha(fl);
      if ($('#rqR', el)) $('#rqR', el).onclick = () => { const volta = guardaDia(dataSel); d0.ref[ref].splice(idx, 1); salvar(); fecharFolha(fl); render(); toast('Removido.', volta); };
      $('#rqO', el).onclick = () => {
        const k = numMilhar($('#rqK', el).value); if (!k || k < 5 || k > 5000) { toast('Informe as calorias, de 5 a 5.000.'); return; }
        const n = { n: $('#rqN', el).value.trim(), kcal: Math.round(k), p: numMilhar($('#rqP', el).value), c: numMilhar($('#rqC', el).value), g: numMilhar($('#rqG', el).value) };
        if ([n.p, n.c, n.g].some(x => x != null && (x < 0 || x > 1000))) { toast('Confira proteína, carboidrato e gordura: use de 0 a 1.000 g.'); return; }
        if (op.entrega) { fecharFolha(fl); op.entrega({ q: n }, op.ja); return; }
        const ja = dataSel <= hojeISO() && !antesDaHora(dataSel, ref), volta = guardaDia(dataSel), d = dia(dataSel, true); d.ref[ref] = d.ref[ref] || [];
        if (it) it.q = n; else d.ref[ref].push({ q: n, ok: ja });
        salvar(); fecharFolha(fl); render(); toast(it ? 'Atualizado.' : 'Adicionado em ' + REFEICOES[ref] + (ja ? ' (comido).' : ' (planejado). Marque ✓ quando comer.'), volta);
      };
    });
}
/* 1.8: do prato para a sacola: quanto comprar para render 1 g pronto. Grãos, massas e carnes pela proteína do cru e do pronto na própria TBCA; frutas pela casca (aproximado) */
const COMPRA = {
  'Arroz branco': [0.37, 'cru'], 'Arroz integral': [0.31, 'cru'], 'Macarrão': [0.35, 'cru'], 'Macarrão integral': [0.35, 'cru'], 'Feijão carioca': [0.22, 'cru'], 'Feijão preto': [0.20, 'cru'],
  'Lentilha': [0.31, 'crua'], 'Grão-de-bico': [0.36, 'cru'], 'Proteína de soja': [0.55, 'seca'], 'Polenta': [0.31, 'de fubá'], 'Cuscuz de milho': [0.31, 'de flocão'],
  'Peito de frango': [1.4, 'cru'], 'Coxa de frango': [1.4, 'crua, sem osso'], 'Sobrecoxa de frango': [1.4, 'crua, sem osso'], 'Patinho': [1.7, 'cru'], 'Músculo': [1.5, 'cru'], 'Acém': [1.4, 'cru'], 'Contrafilé': [1.5, 'cru'], 'Picanha': [1.3, 'crua'], 'Fígado bovino': [1.8, 'cru'],
  'Tilápia': [1.45, 'crua'], 'Sardinha': [1.7, 'crua, limpa'],
  'Banana': [1.5, 'com casca'], 'Laranja': [1.4, 'com casca'], 'Mamão': [1.5, 'com casca'], 'Abacate': [1.4, 'com casca e caroço']
};
/* gramas prontas → gramas para comprar; o que já foi registrado cru, seco ou em conserva fica como está */
function gramasCompra(f, g) {
  /* feijão sem caldo rende menos: o fator da tabela é para metade grão, metade caldo */
  if (/^Feijão (carioca|preto)$/.test(nomeAlim(f.id)) && /drenad|vapor/.test(f.nome)) return g * 0.4;
  const c = COMPRA[nomeAlim(f.id)]; return c && !(/^(cr|sec)/.test(c[1]) && /\b(cr[ua]|conserva|enlatad[ao]|texturizada, Glycine)\b|, farinha,/.test(f.nome)) ? g * c[0] : g;
}
function textoCompra(nome, g) {
  const un = (n, um, mais) => { n = Math.ceil(n - 0.05); return n + ' ' + (n === 1 ? um : mais); };
  if (/^Ovo (cozido|frito|cru)$/.test(nome)) return un(g / 50, 'ovo', 'ovos');
  if (nome === 'Ovo mexido') return un(g / 55, 'ovo', 'ovos');
  if (nome === 'Clara de ovo') return un(g / 30, 'clara', 'claras');
  return (g >= 1000 ? fmt(g / 1000, 1) + ' kg' : fmt(Math.ceil(g / 10) * 10) + ' g') + (COMPRA[nome] ? ' ' + COMPRA[nome][1] : '');
}
/* lista de compras: soma o que está planejado nos próximos dias. 1.8: o que já tem ✓ ou não foi comido não precisa ser comprado */
function folhaCompras() {
  let n = 7;
  const fl = abrirFolha('<h2>Lista de compras</h2><p class="mini" style="margin:4px 0 10px">Soma o que está planejado e ainda sem ✓ a partir de ' + esc(rotuloDia(dataSel).toLowerCase()) + '. Para planejar a semana: Dieta › Montar cardápio › <b>Usar nos próximos 7 dias</b>.</p><div class="chips" id="lcP" style="margin-bottom:10px"></div><div id="lcL"></div>', el => {
    let texto = '';
    const pintar = () => {
      $('#lcP', el).innerHTML = [3, 7, 14].map(x => '<button class="chip ' + (x === n ? 'on' : '') + '" data-n="' + x + '">' + x + ' dias</button>').join('');
      const soma = new Map(); let diasCom = 0, rapidos = 0;
      for (let i = 0; i < n; i++) {
        let tem = false;
        itensDia(addDias(dataSel, i), 'plano').forEach(it => {
          tem = true; if (it.q) { rapidos++; return; }
          const f = alimento(it.f); if (!f) return;
          const nome = nomeAlim(it.f); const x = soma.get(nome) || { g: 0, grupo: (SIMPLES_DE.get(f.id) || f).grupo || '' };
          x.g += gramasCompra(f, it.g); x.c = Math.max(x.c || 0, custo(it.f)); soma.set(nome, x);
        });
        if (tem) diasCom++;
      }
      if (!soma.size) { $('#lcL', el).innerHTML = '<div class="vazio">Nada planejado nesses dias. Monte o cardápio da semana primeiro.</div><button class="btn bloco fant" data-op="fechar">Fechar</button>'; return; }
      const grupos = {}; soma.forEach((x, nome) => { (grupos[x.grupo] = grupos[x.grupo] || []).push([nome, x.g, x.c]); });
      let temPreco = false, temCaro = false; soma.forEach(x => { if (x.c) temPreco = true; if (x.c === 3) temCaro = true; });
      texto = 'Lista de compras (' + n + ' dias)\n';
      let h = '<div class="mini" style="margin-bottom:8px">' + diasCom + ' de ' + n + ' dias com refeições planejadas' + (rapidos ? ' · ' + rapidos + (rapidos === 1 ? ' registro “só calorias” não entra' : ' registros “só calorias” não entram') : '') + '</div>';
      Object.keys(grupos).sort().forEach(g => {
        h += '<h3 style="margin:10px 0 2px">' + esc(g || 'Outros') + '</h3><ul class="lista">' + grupos[g].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).map(([nome, gr, c]) => '<li><div class="txt"><div class="t">' + esc(nome) + (c ? ' <span class="mini" style="color:' + (c === 3 ? 'var(--alerta)' : 'var(--txt3)') + '">' + '$'.repeat(c) + '</span>' : '') + '</div></div><div class="val">' + textoCompra(nome, gr) + '</div></li>').join('') + '</ul>';
        texto += '\n' + (g || 'Outros') + '\n' + grupos[g].map(([nome, gr]) => '• ' + nome + ': ' + textoCompra(nome, gr)).join('\n') + '\n';
      });
      if (temPreco) h += '<p class="mini" style="margin-top:10px">$ barato · $$ médio · $$$ caro (estimativa de preço).' + (temCaro && !economico() ? ' <b>Ficou caro?</b> Em Dieta › Montar cardápio, ligue <b>💰 Econômico</b> e gere outro.' : '') + '</p>';
      h += '<p class="mini" style="margin-top:10px">Arroz, feijão, massas e carnes já estão no peso cru, como se compra, e as frutas com a casca. É aproximado: o rendimento muda com o corte e o preparo.</p><div class="grade2" style="margin-top:10px"><button class="btn" data-op="fechar">Fechar</button><button class="btn pri" data-op="copiar">Copiar / enviar</button></div>';
      $('#lcL', el).innerHTML = h;
    };
    pintar();
    el.onclick = async e => {
      const c = e.target.closest('[data-n]'); if (c) { n = Number(c.dataset.n); pintar(); return; }
      const b = e.target.closest('[data-op]'); if (!b) return;
      if (b.dataset.op === 'fechar') return fecharFolha(fl);
      if (navigator.share) { try { await navigator.share({ title: 'Lista de compras', text: texto }); return; } catch (er) { if (er.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(texto); toast('Lista copiada. Cole no WhatsApp ou nas notas.'); } catch (er) { toast('Não consegui copiar neste aparelho.'); }
    };
  });
}
/* 1.8: onde açúcar sem valor na tabela quase sempre é açúcar de verdade (doce, bebida adoçada, biscoito, bolo, cereal, iogurte com sabor).
   Em pão, carne e salgado a falta do dado não muda a conta, então não acende o alerta. */
const RE_DOCE = /refrigerante|refresco|groselha|xarope|chocolate|achocolatad|toddynho|biscoito|bolacha|wafer|\bbolo|cereal matinal|granola|barra de cereal|iogurte|petit suisse|bebida lactea|sorvete|picole|sundae|milk ?-?shake|pudim|mousse|\bdoce|geleia|calda|condensado|\bbala\b|bombom|flan|gelatina|maria mole|pave|curau|pamonha|canjica|sagu|mingau|c\/ acucar|caipirinha|coquetel|licor|nectar\b|energetico|isotonico/;
function pareceDoce(f) { const n = f.busca; return ['Produtos açucarados', 'Açúcares e doces'].includes(f.grupo) || (RE_DOCE.test(n) && !/diet|zero|s\/ acucar|sem acucar|iogurte, natural|iogurte natural|salgad/.test(n)); }
/* referência diária para adultos: ANVISA (IN 75/2020); a OMS pede pelo menos 3.510 mg de potássio */
const MICROS = [['calcio', 'Cálcio', 1000, 'mg', 0], ['ferro', 'Ferro', 14, 'mg', 1], ['potassio', 'Potássio', 3500, 'mg', 0], ['vitc', 'Vitamina C', 100, 'mg', 0]];
/* nutrientes que não estão nas metas. 1.8: só o que foi comido entra, e o que não tem dado aparece em vez de contar como zero.
   falta[n] = nomes dos alimentos em que o dado que falta pode mudar a conta. */
function somaNutrientes(iso) {
  const t = { sodio: 0, acucar: 0, sat: 0, calcio: 0, ferro: 0, potassio: 0, vitc: 0 }, falta = { sodio: [], acucar: [], sat: [], micros: [] }; let kcFora = 0, doce = false;
  const nota = (l, it) => { const n = nomeAlim(it.f); if (!l.includes(n)) l.push(n); };
  itensDia(iso, 'comido').forEach(it => {
    if (it.q) { kcFora += it.q.kcal || 0; return; }
    const f = alimento(it.f); if (!f) return; const q = it.g / 100;
    for (const n in t) { const v = n === 'sodio' ? sodioDe(f) : f[n]; if (v != null) t[n] += v * q; }
    if (sodioDe(f) == null && it.g >= 20) nota(falta.sodio, it);
    /* o açúcar não passa do carboidrato, nem a saturada passa da gordura: abaixo de 3 g na porção, tanto faz */
    if (f.acucar == null && f.c * q >= 3) { nota(falta.acucar, it); if (pareceDoce(f)) doce = true; }
    if (f.sat == null && f.g * q >= 3) nota(falta.sat, it);
    if (MICROS.every(x => f[x[0]] == null) && it.g >= 20) nota(falta.micros, it);
  });
  return { t, falta, kcFora, doce };
}
function nutrientesDia(iso) {
  const { t, falta, kcFora, doce } = somaNutrientes(iso);
  const m = calcMetas(); const kc = m ? m.kcal : 2000, est = estiloAtual();
  const lim = { sodio: 2000, acucar: Math.round(kc * 0.10 / 4), sat: Math.round(kc * 0.10 / 9) };
  const nomes = l => esc(l.slice(0, 4).join(', ')) + (l.length > 4 ? ' e mais ' + (l.length - 4) : '');
  const linha = (nome, n, un, alerta) => '<span style="color:' + (t[n] > lim[n] || alerta ? 'var(--alerta)' : 'var(--txt2)') + '">' + nome + (kcFora >= 300 || (n === 'acucar' ? doce : falta[n].length) ? ' pelo menos' : '') + ' <b>' + fmt(t[n]) + '</b>/' + fmt(lim[n]) + ' ' + un + '</span>';
  const av = [['sodio', 'sódio'], ['acucar', 'açúcar'], ['sat', 'gordura saturada']].filter(x => falta[x[0]].length).map(x => 'Sem o valor de ' + x[1] + ': ' + nomes(falta[x[0]]) + '.');
  if (kcFora >= 1) av.push(fmt(kcFora) + ' kcal de registros “só calorias” não entram nesta conta.');
  const bloco = (tit, corpo) => '<details style="margin-top:8px"><summary class="mini">' + tit + '</summary>' + corpo + '</details>';
  return bloco('Sódio, açúcar e gordura saturada do dia' + (doce ? ' <span style="color:var(--alerta)">· falta dado de açúcar</span>' : ''), '<div class="mini" style="margin-top:6px;display:flex;flex-wrap:wrap;gap:4px 14px">' + linha('Sódio', 'sodio', 'mg') + linha('Açúcar adicionado', 'acucar', 'g', doce) + linha('Gord. saturada', 'sat', 'g') + '</div>' +
      (av.length ? '<div class="mini" style="margin-top:4px">' + av.join('<br>') + '</div>' : '') +
      '<div class="mini" style="margin-top:4px">Limites da OMS: sódio 2.000 mg; açúcar e saturada até 10% das calorias. A OMS conta também o açúcar do suco de fruta puro, que aqui não entra; em néctar, geleia e goiabada, o da fruta vem junto.' + (est === 'keto' || est === 'nocarb' ? ' Na keto/no carb o corpo perde mais sódio e a gordura saturada tende a passar do limite: acompanhe com seu médico, principalmente se tiver pressão ou colesterol alto.' : '') + '</div>') +
    bloco('Cálcio, ferro, potássio e vitamina C do dia', '<div class="mini" style="margin-top:6px;display:flex;flex-wrap:wrap;gap:4px 14px">' + MICROS.map(([k, nome, ref, un, d]) => '<span style="color:' + (t[k] >= ref ? 'var(--ok)' : 'var(--txt2)') + '">' + nome + ' <b>' + fmt(t[k], d) + '</b>/' + fmt(ref) + ' ' + un + '</span>').join('') + '</div>' +
      (falta.micros.length ? '<div class="mini" style="margin-top:4px">Sem esses dados: ' + nomes(falta.micros) + '.</div>' : '') +
      '<div class="mini" style="margin-top:4px">Aqui o bom é chegar perto do número. Referência diária para adultos da ANVISA (IN 75/2020); para o potássio a OMS pede pelo menos 3.510 mg. Gestante, adolescente e quem tem doença nos rins seguem outra orientação.</div>');
}
function folhaMenuRef(k) {
  const d = dia(dataSel); const itens = (d && d.ref[k]) || [];
  const fl = abrirFolha('<h2 style="margin-bottom:10px">' + REFEICOES[k] + '</h2>' +
    '<button class="btn bloco" style="margin-bottom:8px" data-op="salvar"' + (itens.length ? '' : ' disabled') + '>Salvar como refeição pronta</button>' +
    '<button class="btn bloco" style="margin-bottom:8px" data-op="prontas"' + (S.modelos.length ? '' : ' disabled') + '>Adicionar refeição pronta</button>' +
    '<button class="btn bloco" style="margin-bottom:8px" data-op="copiar">Copiar esta refeição do dia anterior</button>' +
    '<button class="btn bloco perigo" style="margin-bottom:8px" data-op="limpar"' + (itens.length ? '' : ' disabled') + '>Limpar esta refeição</button>' +
    '<button class="btn bloco fant" data-op="fechar">Fechar</button>', el => {
      el.onclick = async e => {
        const b = e.target.closest('[data-op]'); if (!b || b.disabled) return; const op = b.dataset.op;
        if (op === 'fechar') return fecharFolha(fl);
        if (op === 'salvar') { fecharFolha(fl); folhaSalvarModelo(k); return; }
        if (op === 'prontas') { fecharFolha(fl); folhaModelos(k); return; }
        if (op === 'copiar') {
          let orig = null; for (let i = 1; i <= 14; i++) { const dd = dia(addDias(dataSel, -i)); if (dd && dd.ref[k] && dd.ref[k].length) { orig = dd.ref[k]; break; } }
          if (!orig) { toast(gen(k, 'Nenhum ', 'Nenhuma ') + REFEICOES[k].toLowerCase() + ' nos últimos 14 dias.'); return; }
          let modo = 'trocar';
          if (itens.length) { modo = await escolher(REFEICOES[k] + ' já tem ' + itens.length + (itens.length === 1 ? ' item' : ' itens') + '. O que fazer com a cópia?', [['trocar', 'Substituir o que está lá', 'pri'], ['somar', 'Somar ao que está lá', ''], ['', 'Cancelar', 'fant']]); if (!modo) return; }
          const volta = guardaDia(dataSel), ja = modo === 'somar' && jaRespondida(dataSel, k), dd = dia(dataSel, true);
          dd.ref[k] = (modo === 'somar' ? dd.ref[k] || [] : []).concat(itensComo(orig, ja)); salvar(); fecharFolha(fl); render();
          toast(REFEICOES[k] + gen(k, ' copiado', ' copiada') + ' como ' + (ja ? gen(k, 'comido.', 'comida.') : gen(k, 'planejado', 'planejada') + '. Marque ✓ quando comer.'), volta); return;
        }
        if (op === 'limpar') { if (await confirmar('Apagar os itens de ' + REFEICOES[k].toLowerCase() + '?', 'Apagar', true)) { const volta = guardaDia(dataSel); d.ref[k] = []; salvar(); fecharFolha(fl); render(); toast('Refeição limpa.', volta); } }
      };
    });
}
function folhaSalvarModelo(k) {
  const itens = dia(dataSel).ref[k]; const s = somar(itens);
  const fl = abrirFolha('<h2 style="margin-bottom:10px">Salvar refeição pronta</h2><p class="mini">' + itens.length + ' itens · ' + fmt(s.kcal) + ' kcal · P ' + fmt(s.p) + ' g</p><label class="campo"><span>Nome</span><input type="text" id="mdN" value="' + esc(gen(k, 'Meu ', 'Minha ') + REFEICOES[k].toLowerCase()) + '"></label><div class="grade2"><button class="btn" id="mdC">Cancelar</button><button class="btn pri" id="mdO">Salvar</button></div>', el => {
    $('#mdC', el).onclick = () => fecharFolha(fl);
    $('#mdO', el).onclick = () => { const nome = $('#mdN', el).value.trim() || REFEICOES[k]; S.modelos.push({ id: 'M' + Date.now(), nome, itens: comoPlano(itens) }); salvar(); fecharFolha(fl); render(); toast('Salvo. Para usar, toque em Opções na refeição.'); };
  });
}
function folhaModelos(k) {
  const fl = abrirFolha('<h2 style="margin-bottom:4px">Refeições prontas</h2>' + (S.modelos.length ? '<p class="mini" style="margin:0 0 6px">Toque em uma para pôr ' + (k ? 'em ' + REFEICOES[k] : 'no dia') + '.</p>' : '') + '<div id="mdL"></div><button class="btn bloco fant" style="margin-top:8px" id="mdF">Fechar</button>', el => {
    const desenhar = () => {
      $('#mdL', el).innerHTML = S.modelos.length ? S.modelos.map(md => { const s = somar(md.itens); return '<div class="res" data-md="' + esc(md.id) + '"><div class="txt"><div class="t">' + esc(md.nome) + '</div><div class="mini">' + md.itens.map(it => (it.q ? '' : fmt(it.g) + ' g ') + esc(nomeItem(it))).join(' · ') + '</div><div class="mini">' + fmt(s.kcal) + ' kcal · P ' + fmt(s.p) + ' · C ' + fmt(s.c) + ' · G ' + fmt(s.g) + '</div></div><button class="ic" data-rm="' + esc(md.id) + '" aria-label="Excluir">' + IC.lixo + '</button></div>'; }).join('') : '<div class="vazio">Nenhuma refeição pronta. Para salvar uma, toque em Opções na refeição.</div>';
    };
    desenhar();
    $('#mdF', el).onclick = () => fecharFolha(fl);
    $('#mdL', el).onclick = async e => {
      const rm = e.target.closest('[data-rm]');
      if (rm) { e.stopPropagation(); if (await confirmar('Excluir esta refeição pronta?', 'Excluir', true)) { S.modelos = S.modelos.filter(x => x.id !== rm.dataset.rm); salvar(); desenhar(); render(); } return; }
      const r = e.target.closest('[data-md]'); if (!r) return;
      const md = S.modelos.find(x => x.id === r.dataset.md), agora = refeicaoAgora();
      const p = k || await escolher('Pôr “' + esc(md.nome) + '” em qual refeição?', refAtivas().map(x => [x, REFEICOES[x], x === agora ? 'pri' : '']).concat([['', 'Cancelar', 'fant']])); if (!p) return;
      const ja = jaRespondida(dataSel, p), volta = guardaDia(dataSel), d = dia(dataSel, true);
      d.ref[p] = (d.ref[p] || []).concat(itensComo(md.itens, ja)); refToque[dataSel + p] = true; salvar(); fecharFolha(fl); render(); toast(md.nome + ' adicionado em ' + REFEICOES[p] + (ja ? ' (comido).' : '. Marque ✓ quando comer.'), volta);
    };
  });
}

/* --- busca de alimentos ---
   1.8: entende plural (ovos, pães, feijões) e nome de rua (mussarela, aipim, miojo), casa só no começo da palavra e não olha o nome científico
   (atum trazia romã, por causa de "granatum"). Os sinônimos vêm da lista de alimentos (ALIM_ACHA); aqui ficam os que ela não tem e os básicos. */
const VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'e', 'a', 'o', 'na', 'no', 'em', 'um', 'uma', 'ao', 'mais']);
const ACHA_BASE = {
  'danoninho': 'petit suisse', 'guarana': 'refrigerante', 'guarana zero': 'refrigerante zero', 'refrigerante guarana': 'refrigerante guarana', 'guarana em po': 'guarana em po', 'acai com guarana': 'acai guarana', 'xarope de guarana': 'xarope guarana',
  'mussarela': 'mucarela', 'bolacha': 'biscoito', 'kibe': 'quibe', 'esfiha': 'esfirra', 'cuscus': 'cuscuz', 'miojo': 'macarrao instantaneo', 'aipim': 'mandioca', 'macaxeira': 'mandioca', 'mexerica': 'tangerina', 'bergamota': 'tangerina',
  'coca': 'refrigerante', 'coca cola': 'refrigerante', 'refri': 'refrigerante', 'coca cola zero': 'refrigerante zero', 'refrigerante sem acucar': 'refrigerante zero', 'coca sem acucar': 'refrigerante zero', 'queijo branco': 'queijo minas', 'yakult': 'leite fermentado',
  'danone': 'iogurte', 'leite ninho': 'leite em po', 'whey': 'suplemento proteina', 'espaguete': 'macarrao', 'carne de porco': 'porco', 'carne suina': 'porco', 'hamburger': 'hamburguer', 'frango desfiado': 'peito de frango', 'strogonofe': 'strogonoff', 'estrogonoff': 'strogonoff', 'angu': 'polenta',
  'x burguer': 'sanduiche hamburguer', 'x salada': 'sanduiche hamburguer', 'x tudo': 'sanduiche hamburguer', 'bife': 'carne boi', 'bife a role': 'bife role', 'bife a parmegiana': 'bife parmegiana'
};
/* singular aproximado, sem o masculino/feminino de assado, cozida e frito; igual para o que se digita e para as chaves dos sinônimos */
function raiz(t) { return t.length < 4 ? t : t.replace(/[oa]es$/, 'ao').replace(/ais$/, 'al').replace(/eis$/, 'el').replace(/ns$/, 'm').replace(/([rz])es$/, '$1').replace(/s$/, '').replace(/([aiu]d|frit)[oa]$/, '$1'); }
/* "sem açúcar" vira um termo só (!acucar), para não achar justamente o que tem açúcar */
function partir(q) {
  const l = sem(q).replace(/[^a-z0-9%]+/g, ' ').trim().split(' '), r = [];
  for (let i = 0; i < l.length; i++) { if (l[i] === 'sem' && l[i + 1]) r.push('!' + raiz(l[++i])); else if (l[i] && l[i] !== 'sem' && !VAZIAS.has(l[i])) r.push(raiz(l[i])); }
  return r;
}
let _acha = null;
function termos(q) {
  if (!_acha) { _acha = new Map(); const A = Object.assign({}, ACHA_BASE, window.ALIM_ACHA || {}); for (const k in A) { const c = partir(k); if (c.length) (_acha.get(c[0]) || _acha.set(c[0], []).get(c[0])).push([c, partir(A[k])]); } _acha.forEach(l => l.sort((a, b) => b[0].length - a[0].length)); }
  const tk = partir(q), r = [];
  for (let i = 0; i < tk.length; i++) {
    const s = (_acha.get(tk[i]) || []).find(([c]) => c.every((t, j) => tk[i + j] === t)); /* a expressão mais comprida primeiro */
    if (s) { r.push(...s[1]); i += s[0].length - 1; } else r.push(tk[i]);
  }
  const u = Array.from(new Set(r)), semNum = u.filter(t => !/^\d+(g|ml|kg|l|un)?$/.test(t)); /* "2 ovos", "arroz 100g" */
  return semNum.length ? semNum : u;
}
/* texto pronto para comparar por começo de palavra; guardado, porque a tabela tem mais de 4 mil nomes */
const _pal = new Map();
function pal(s) { let r = _pal.get(s); if (r === undefined) { r = ' ' + sem(s).replace(/[^a-z0-9%]+/g, ' ').trim() + ' '; _pal.set(s, r); } return r; }
function semCient(nome) { return String(nome).split(', ').filter((t, i) => !i || !/^[A-Z][a-z]+ (?!de |mix)[a-z]+( |$|\.)/.test(t)).join(', '); }
const _nomes = new Map();
/* [nome todo, só o que vem antes dos ingredientes] */
function nomesBusca(f) { let r = _nomes.get(f.nome); if (!r) { const n = semCient(f.nome); r = [pal(n), pal(n.split('(')[0])]; _nomes.set(f.nome, r); } return r; }
function casa(p, t) { return t[0] !== '!' ? p.includes(' ' + t) : p.includes(' s ' + t.slice(1)) || p.includes(' sem ' + t.slice(1)) || (t === '!acucar' && / (zero|diet) /.test(p)); }
function meusAtivos() { return S.meus.filter(m => !m.arq); }
function ehMeu(id) { return S.meus.some(m => m.id === id); }
/* q: o texto digitado ou a lista de termos já pronta */
function buscarAlimentos(q, lim) {
  const tk = Array.isArray(q) ? q : termos(q), txt = tk.join(' ');
  if (!tk.length) return [];
  const res = [];
  const consider = f => {
    const [p, cab] = nomesBusca(f); for (const t of tk) if (!casa(p, t) && !(f.marca && casa(pal(f.marca), t))) return;
    /* cada "c/ ..." que a busca não pediu é preparo extra */
    let sc = cab.length / 12 + p.length / 60 + (f.busca.match(/\bc\/ /g) || []).length * 5;
    if (p.startsWith(' ' + tk[0])) sc -= 12; else if (f.busca.includes(', ' + tk[0])) sc -= 4;
    if (!tk.every(t => casa(cab, t))) sc += 8; /* só bateu na lista de ingredientes */
    if (/c\/ (acucar|leite condensado)|caramel|frit|empanad|milanesa/.test(f.busca) && !/acucar|frit|caramel|milanesa|empan/.test(txt)) sc += 6;
    /* massa crua, mistura para bolo e carne crua vão para baixo: quase sempre se registra o pronto (fruta e verdura são comidas cruas) */
    if ((/mistura p\/|massa congelada|desidratad/.test(f.busca) || (/\bcru[ao]?s?\b/.test(f.busca) && !/^(Frutas|Vegetais)/.test(f.grupo))) && !/\bcru|mistura|congelad|desidrat/.test(txt)) sc += 8;
    if (COMUNS.has(f.id)) sc -= 6;
    if (S.favs.includes(f.id)) sc -= 20;
    if (f.grupo === 'Meus alimentos') sc -= 30;
    res.push([sc, f]);
  };
  meusAtivos().forEach(m => consider(alimento(m.id)));
  FOODS.forEach(consider);
  res.sort((a, b) => a[0] - b[0]);
  return res.slice(0, lim || 50).map(x => x[1]);
}
function estrela(id) { return '<button class="ic" data-acao="fav" data-id="' + esc(id) + '" aria-label="Favorito" style="color:' + (S.favs.includes(id) ? '#F2C14B' : 'var(--txt3)') + '">' + (S.favs.includes(id) ? IC.estrela : IC.estrela0) + '</button>'; }
function linhaAlimento(f) {
  const simples = SIMPLES_DE.has(f.id);
  return '<div class="res" data-acao="escolherAlim" data-id="' + esc(f.id) + '"><div class="txt"><div class="t">' + esc(simples ? nomeAlim(f.id) : f.nome) + '</div><div class="mini">' + (simples && especificado(f.id) ? '✎ ' + esc(detalheCurto(f.id)) + '<br>' : '') + fmt(f.kcal) + ' kcal · P ' + fmt(f.p, 1) + ' · C ' + fmt(f.c, 1) + ' · G ' + fmt(f.g, 1) + ' <span class="mini">(100 g)</span></div></div>' + estrela(f.id) + '</div>';
}
function linhaDetalhada(f) {
  return '<div class="res" data-acao="escolherAlim" data-id="' + esc(f.id) + '"><div class="txt"><div class="t">' + esc(f.nome) + '</div><div class="mini">' + fmt(f.kcal) + ' kcal · P ' + fmt(f.p, 1) + ' · C ' + fmt(f.c, 1) + ' · G ' + fmt(f.g, 1) + ' <span class="mini">(100 g)</span></div></div>' + estrela(f.id) + '</div>';
}
function linhaSimples(x) {
  const f = FOODS.get(x.ids[0]);
  return '<div class="res" data-acao="escolherAlim" data-id="' + esc(f.id) + '"><div class="txt"><div class="t">' + esc(x.nome) + (x.ids.length > 1 ? ' <span class="tag">' + x.ids.length + ' tipos</span>' : '') + '</div><div class="mini">' + fmt(f.kcal) + ' kcal · P ' + fmt(f.p, 1) + ' · C ' + fmt(f.c, 1) + ' · G ' + fmt(f.g, 1) + ' <span class="mini">(100 g)</span></div></div>' + estrela(f.id) + '</div>';
}
/* nomes comuns: primeiro os que batem pelo nome, depois os do mesmo tipo ("peixe" → Tilápia, que na tabela é "Peixe, água doce, Tilápia");
   com ingredientes = true, só os que levam o que foi digitado */
function buscarSimples(q, ingredientes) {
  const tk = Array.isArray(q) ? q : termos(q); if (!tk.length) return [];
  const r = [], ini = ' ' + tk[0], igual = ' ' + tk.join(' ') + ' ';
  SIMPLES.forEach(x => {
    const a = pal(x.nome), [p, cab] = nomesBusca(FOODS.get(x.ids[0])), bonus = x.nome.length / 20 - (COMUNS.has(x.ids[0]) ? 6 : 0);
    if (tk.every(t => casa(a, t))) { if (!ingredientes) r.push([(a === igual ? -12 : a.startsWith(ini + ' ') ? 0 : a.startsWith(ini) ? 2 : 5) + bonus + (/ frit/.test(a) && !/frit/.test(igual) ? 3 : 0), x]); }
    else if (cab.startsWith(ini) && tk.every(t => casa(cab, t))) { if (!ingredientes) r.push([20 + bonus, x]); }
    else if (ingredientes && tk.every(t => casa(p, t))) r.push([x.nome.length / 20, x]);
  });
  return r.sort((a, b) => a[0] - b[0]).map(y => y[1]);
}
/* 1.8: ordem da busca: os seus (criados ou favoritos), os nomes comuns, a tabela completa quando há poucos nomes, e no fim os pratos que só levam
   o que foi digitado. Sem nada, tira a última palavra ("cenoura ralada" → cenoura) e avisa em r.usou. */
function buscarTudo(q) {
  /* os seus valem também pelo que foi digitado ao pé da letra: "whey" procura "whey protein" na tabela, mas o seu pode se chamar "Whey da marca X" */
  const cru = partir(q), seus = !cru.length ? [] : meusAtivos().map(m => m.id).concat(S.favs).map(alimento).filter(f => { if (!f) return false; const p = pal(f.nome + ' ' + (f.marca || '') + ' ' + nomeAlim(f.id)); return cru.every(t => casa(p, t)); });
  const montar = tk => {
    const tab = buscarAlimentos(tk, 200), vistos = new Set(), l = [];
    const por = (id, html) => { if (!vistos.has(id)) { vistos.add(id); l.push(html()); } };
    seus.concat(tab.filter(f => f.grupo === 'Meus alimentos' || S.favs.includes(f.id))).slice(0, 10).forEach(f => por(f.id, () => linhaAlimento(f)));
    const ss = buscarSimples(tk), nomes = new Set(ss);
    ss.forEach(x => por(x.ids[0], () => linhaSimples(x)));
    if (ss.length < 3) tab.filter(f => !nomes.has(SIMPLES_DE.get(f.id))).slice(0, 30).forEach(f => por(f.id, () => linhaAlimento(f)));
    buscarSimples(tk, true).forEach(x => por(x.ids[0], () => linhaSimples(x)));
    return l;
  };
  let tk = termos(q), lista = tk.length ? montar(tk) : [], usou = '';
  while (!lista.length && tk.length > 1) { tk = tk.slice(0, -1); lista = montar(tk); usou = tk.join(' '); }
  return { lista, usou: lista.length ? usou : '' };
}
/* 1.6: ao abrir, uma lista só ("Meus": favoritos, depois recentes, depois os criados por você). "Todos" mostra a lista simplificada por grupo.
   1.10: a busca vem primeiro; o que se usa menos (só calorias, internet, criar, tabela completa) fica junto e recolhido, antes da lista para não sumir embaixo dela.
   op: o mesmo de folhaQuantidade; op.troca = nome do alimento que vai sair */
function folhaBusca(ref, trocarRef, op) {
  op = op || {};
  const temMeus = S.favs.length || S.recentes.length || meusAtivos().length;
  let modo = temMeus ? 'meus' : 'todos', grupoSel = '', limite = 60, espera = null, f0 = null, abriu = false;
  const outra = (k, t, sub) => '<button class="linha-av" data-outra="' + k + '"><span><b>' + t + '</b><small>' + sub + '</small></span>' + IC.dir + '</button>';
  const f = abrirFolha((trocarRef ? '<label class="di-onde"><h2>Adicionar em</h2><select id="refAlim">' + refAtivas().map(k => '<option value="' + k + '"' + (k === ref ? ' selected' : '') + '>' + REFEICOES[k] + '</option>').join('') + '</select></label>' : '<h2 class="di-tit">' + (op.troca ? 'Trocar ' + esc(op.troca) : 'Adicionar em ' + REFEICOES[ref]) + '</h2>') +
    '<div class="di-busca"><input type="search" id="qAlim" placeholder="Buscar alimento" aria-label="Buscar alimento" autocomplete="off"><button class="btn" data-off="codigo" aria-label="Ler código de barras"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6v12M8 6v12M11 6v12M15 6v12M20 6v12M17.5 6v12"/></svg>Código</button></div>' +
    '<div class="rolax" style="margin:10px 0 0" id="modosAlim"></div><div class="rolax" style="margin:6px 0 0" id="gruposAlim"></div>' +
    '<details class="di-outras" id="outAlim"><summary>Outras formas de adicionar</summary><div class="linhas-av">' + outra('rapido', 'Só calorias (comi fora)', 'Restaurante, ou quando não dá para pesar') + (temBuscaOnline() ? outra('nome', 'Buscar produto na internet', 'Pelo nome que está na busca') : '') + outra('criar', 'Criar alimento', 'Com os números do rótulo') + outra('completa', 'Ver a tabela completa', 'Cada preparo separado: óleo, molho, marca') + '</div></details><div id="resAlim"></div>', el => {
    const q = $('#qAlim', el), res = $('#resAlim', el), modos = $('#modosAlim', el), grupos = $('#gruposAlim', el), outras = $('#outAlim', el);
    const desenhar = () => {
      const txt = q.value.trim();
      const det = modo === 'completa';
      modos.style.display = (txt && !det) ? 'none' : 'flex';
      modos.innerHTML = [['meus', 'Meus'], ['todos', 'Todos']].map(([k, t]) => '<button class="chip ' + (modo === k ? 'on' : '') + '" data-m="' + k + '">' + t + '</button>').join('') + (det ? '<button class="chip on" data-m="completa">Tabela completa</button>' : '');
      grupos.style.display = (!txt && (modo === 'todos' || det)) ? 'flex' : 'none';
      let html = '', lista = [], total = 0, rotulo = '';
      if (det) {
        if (txt) lista = buscarAlimentos(txt, 60).map(linhaDetalhada);
        else { const todos = listaPorGrupo(grupoSel); total = todos.length; rotulo = ' alimentos da TBCA'; lista = todos.slice(0, limite).map(linhaDetalhada); }
        grupos.innerHTML = '<button class="chip ' + (!grupoSel ? 'on' : '') + '" data-g="">Todos</button>' + gruposVisiveis().map(g => '<button class="chip ' + (grupoSel === g ? 'on' : '') + '" data-g="' + esc(g) + '">' + esc(g) + '</button>').join('');
        html = '<div class="info" style="margin-bottom:8px">Tabela completa: cada preparo da TBCA separado (óleo, molho, marca…).</div>';
      } else if (txt) {
        const r = buscarTudo(txt); lista = r.lista;
        if (r.usou) html = '<div class="info" style="margin-bottom:8px">Não achei exatamente “' + esc(txt) + '”. Veja o mais parecido:</div>';
      } else if (modo === 'todos') {
        const todos = meusAtivos().map(m => alimento(m.id)).filter(() => !grupoSel || grupoSel === 'Meus alimentos').map(linhaAlimento)
          .concat(SIMPLES.filter(x => !grupoSel || x.grupo === grupoSel).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(linhaSimples));
        total = todos.length; rotulo = ' alimentos'; lista = todos.slice(0, limite);
        grupos.innerHTML = '<button class="chip ' + (!grupoSel ? 'on' : '') + '" data-g="">Todos</button>' + SIMPLES_G.map(g => '<button class="chip ' + (grupoSel === g ? 'on' : '') + '" data-g="' + esc(g) + '">' + esc(g) + '</button>').join('');
      } else {
        /* "Meus": favoritos primeiro, depois recentes e criados, sem repetir */
        const vistos = new Set(); const ids = [];
        S.favs.concat(S.recentes, meusAtivos().map(m => m.id)).forEach(id => { if (!vistos.has(id) && alimento(id)) { vistos.add(id); ids.push(id); } });
        lista = ids.map(id => linhaAlimento(alimento(id)));
        if (S.favs.length) html = '<div class="mini" style="margin-bottom:4px">★ favoritos no topo · toque na estrela para marcar</div>';
      }
      $('[data-outra=criar] b', el).textContent = txt ? 'Criar “' + txt + '”' : 'Criar alimento';
      $('[data-outra=completa] b', el).textContent = txt ? 'Procurar “' + txt + '” na tabela completa' : 'Ver a tabela completa'; $('[data-outra=completa]', el).style.display = det ? 'none' : '';
      const nada = !!txt && !lista.length; if (nada && !outras.open) outras.open = abriu = true; else if (!nada && abriu) outras.open = abriu = false; /* abriu sozinho: ao achar, recolhe */
      res.innerHTML = html + (total ? '<div class="mini" style="margin-bottom:4px">' + total.toLocaleString('pt-BR') + rotulo + (grupoSel ? ' em ' + esc(grupoSel) : '') + ' · ordem alfabética</div>' : '') +
        (lista.length ? lista.join('') : '<div class="vazio">' + (nada ? 'Nada encontrado. Tente outra palavra ou use uma das formas acima.' : 'Vazio por enquanto. Toque em "Todos" ou busque acima.') + '</div>') +
        (total > lista.length ? '<button class="btn bloco" style="margin-top:8px" data-mais="1">Mostrar mais (' + (total - lista.length).toLocaleString('pt-BR') + ' restantes)</button>' : '') +
        (txt && lista.length ? '<button class="btn bloco fant" style="margin-top:8px" data-naoachei="1">Não achou? Veja outras formas</button>' : '');
    };
    f0 = desenhar;
    /* 1.8: o alimento novo (criado, por código ou da internet) já abre na quantidade */
    const quanto = id => folhaQuantidade(ref, id, null, () => fecharFolha(f), Object.assign({ atalho: trocarRef }, op));
    const usar = id => { desenhar(); quanto(id); };
    $('[data-off]', el).onclick = () => folhaCodigo(usar);
    if (trocarRef) $('#refAlim', el).onchange = e => { ref = e.target.value; };
    outras.onclick = e => {
      const b = e.target.closest('[data-outra]'); if (!b) return; const o = b.dataset.outra, txt = q.value.trim();
      if (o === 'rapido') { fecharFolha(f); folhaRapido(ref, null, op); }
      else if (o === 'criar') folhaNovoAlimento(null, { nome: txt }, usar);
      else if (o === 'completa') { modo = 'completa'; grupoSel = ''; limite = 60; outras.open = false; desenhar(); }
      else if (txt.length < 3) { toast('Escreva o nome do produto na busca e toque de novo.'); q.focus(); }
      else folhaOnline(txt, usar);
    };
    /* espera 0,2 s depois da última letra antes de procurar: não trava celular simples */
    q.oninput = () => { clearTimeout(espera); espera = setTimeout(() => { limite = 60; desenhar(); }, 200); };
    modos.onclick = e => { const b = e.target.closest('[data-m]'); if (b) { modo = b.dataset.m; grupoSel = ''; limite = 60; desenhar(); } };
    grupos.onclick = e => { const b = e.target.closest('[data-g]'); if (b) { grupoSel = b.dataset.g; limite = 60; desenhar(); res.scrollIntoView({ block: 'nearest' }); } };
    res.addEventListener('click', e => {
      if (e.target.closest('[data-mais]')) { limite += 100; desenhar(); return; }
      if (e.target.closest('[data-naoachei]')) { outras.open = true; outras.scrollIntoView({ block: 'center' }); return; }
      const fv = e.target.closest('[data-acao="fav"]');
      if (fv) { e.stopPropagation(); alternarFav(fv.dataset.id); desenhar(); return; }
      const r = e.target.closest('[data-acao="escolherAlim"]');
      if (r) quanto(r.dataset.id);
    });
    desenhar(); if (modo === 'meus') setTimeout(() => q.focus(), 150);
  });
  f._redesenhar = f0; /* corrigir ou apagar um alimento seu, por cima desta folha, atualiza a lista */
  f._aoFechar = () => clearTimeout(espera);
}
/* catálogo completo para navegar sem digitar */
let catalogoAlim = null;
function catalogo() {
  if (!catalogoAlim) catalogoAlim = Array.from(FOODS.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return catalogoAlim;
}
function gruposVisiveis() { return ALIM_G; }
function listaPorGrupo(g) {
  const meus = meusAtivos().map(m => alimento(m.id)).filter(x => !g || g === 'Meus alimentos');
  return meus.concat(catalogo().filter(x => !g || x.grupo === g));
}
function alternarFav(id) {
  const i = S.favs.indexOf(id); if (i >= 0) S.favs.splice(i, 1); else S.favs.unshift(id); salvar();
}
const PORCOES = [['50 g', 50], ['100 g', 100], ['150 g', 150], ['200 g', 200]];
/* medidas caseiras aproximadas (g ou ml), pelo nome comum da lista simplificada */
const UN = n => [['1 unidade', n]], CS = n => [['1 colher de sopa', n]], BIFE = [['1 bife médio', 100]];
const MEDIDAS = {
  'Arroz branco': [['1 colher de sopa', 25], ['1 escumadeira', 90]], 'Arroz integral': [['1 colher de sopa', 25], ['1 escumadeira', 90]],
  'Macarrão': [['1 pegador', 110]], 'Macarrão integral': [['1 pegador', 110]], 'Pão francês': UN(50), 'Pão de forma': [['1 fatia', 25]], 'Pão integral': [['1 fatia', 25]],
  'Torrada': UN(9), 'Aveia': CS(15), 'Granola': CS(11), 'Tapioca': [['1 tapioca média', 70]], 'Cuscuz de milho': [['1 pedaço médio', 100]],
  'Biscoito salgado (cream cracker)': UN(6), 'Biscoito doce / maisena': UN(5), 'Biscoito recheado': UN(14), 'Farofa': CS(15), 'Farinha de mandioca': CS(16),
  'Feijão carioca': [['1 concha', 140], ['1 colher de sopa', 20]], 'Feijão preto': [['1 concha', 140], ['1 colher de sopa', 20]], 'Lentilha': CS(20), 'Grão-de-bico': CS(22),
  'Amendoim': [['1 colher de sopa', 15], ['1 colher de chá', 5]], 'Pasta de amendoim': [['1 colher de sopa', 15], ['1 colher de chá', 5]], 'Homus': CS(20),
  'Patinho': BIFE, 'Alcatra': BIFE, 'Contrafilé': BIFE, 'Picanha': [['1 fatia', 100]], 'Maminha': [['1 fatia', 100]], 'Fraldinha': [['1 fatia', 100]], 'Filé-mignon': [['1 medalhão', 100]],
  'Coxão mole': BIFE, 'Coxão duro': BIFE, 'Lagarto': [['1 fatia', 80]], 'Carne moída': CS(25), 'Fígado bovino': BIFE,
  'Peito de frango': [['1 filé médio', 100]], 'Coxa de frango': UN(60), 'Sobrecoxa de frango': UN(90), 'Lombo de porco': [['1 fatia', 80]], 'Bisteca de porco': UN(100),
  'Linguiça': [['1 gomo', 60]], 'Salsicha': UN(50), 'Presunto': [['1 fatia', 15]], 'Peito de peru': [['1 fatia', 15]], 'Mortadela': [['1 fatia', 15]], 'Hambúrguer (carne)': UN(90), 'Almôndega': UN(30),
  'Tilápia': [['1 filé', 120]], 'Salmão': [['1 posta', 120]], 'Atum': [['1 lata (drenado)', 120]], 'Sardinha': UN(30), 'Merluza': [['1 filé', 120]], 'Pescada': [['1 filé', 120]], 'Camarão': UN(10),
  'Ovo cozido': UN(50), 'Ovo frito': UN(50), 'Ovo mexido': [['1 ovo', 55]], 'Ovo cru': UN(50), 'Clara de ovo': [['1 clara', 30]], 'Gema de ovo': [['1 gema', 17]], 'Omelete': [['1 omelete de 2 ovos', 120]],
  'Leite integral': [['1 copo (200 ml)', 200]], 'Leite desnatado': [['1 copo (200 ml)', 200]], 'Leite semidesnatado': [['1 copo (200 ml)', 200]], 'Leite em pó': CS(16),
  'Iogurte natural': [['1 pote', 170]], 'Iogurte natural desnatado': [['1 pote', 170]], 'Iogurte com sabor': [['1 pote', 100]], 'Bebida láctea': [['1 garrafinha', 180]], 'Kefir': [['1 copo (200 ml)', 200]],
  'Queijo minas frescal': [['1 fatia', 30]], 'Queijo minas padrão': [['1 fatia', 20]], 'Queijo muçarela': [['1 fatia', 20]], 'Queijo prato': [['1 fatia', 20]], 'Queijo parmesão': [['1 colher de sopa (ralado)', 5]],
  'Queijo coalho': [['1 espeto', 40]], 'Ricota': [['1 fatia', 30]], 'Requeijão': CS(30), 'Cream cheese': CS(20), 'Creme de leite': CS(15), 'Leite condensado': CS(20),
  'Banana': UN(70), 'Maçã': UN(130), 'Laranja': UN(150), 'Tangerina / mexerica': UN(100), 'Mamão': [['1 metade de papaia', 150], ['1 quarto de papaia', 75]], 'Manga': UN(150), 'Uva': [['10 uvas', 50]],
  'Abacaxi': [['1 fatia', 75]], 'Melancia': [['1 fatia', 200]], 'Melão': [['1 fatia', 115]], 'Morango': UN(12), 'Pera': UN(130), 'Goiaba': UN(150), 'Kiwi': UN(75), 'Abacate': CS(30), 'Caqui': UN(110), 'Pêssego': UN(100), 'Ameixa': UN(50),
  'Tomate': UN(100), 'Pepino': UN(150), 'Cebola': UN(100), 'Beterraba': UN(100),
  'Batata inglesa': UN(130), 'Batata-doce': [['1 pedaço médio', 100]], 'Mandioca (aipim)': [['1 pedaço médio', 100]], 'Purê de batata': [['1 colher de servir', 45]], 'Inhame': UN(100), 'Mandioquinha (batata-baroa)': UN(80),
  'Azeite de oliva': [['1 colher de sopa', 13], ['1 colher de chá', 4]], 'Óleo de soja': CS(13), 'Óleo de coco': CS(13), 'Manteiga': [['1 colher de chá', 5]], 'Margarina': [['1 colher de chá', 5]], 'Maionese': CS(12),
  'Castanha-do-pará': UN(4), 'Castanha de caju': UN(2.5), 'Amêndoa': UN(1.2), 'Nozes': UN(5), 'Mix de castanhas': [['1 punhado', 30]], 'Linhaça': CS(10), 'Chia': CS(10), 'Gergelim': CS(9),
  'Café': [['1 xícara (50 ml)', 50]], 'Bebida de soja': [['1 copo (200 ml)', 200]], 'Suco de laranja': [['1 copo (250 ml)', 250]], 'Suco natural (frutas)': [['1 copo (250 ml)', 250]], 'Suco industrializado': [['1 copo (250 ml)', 250]],
  'Refrigerante': [['1 lata', 350]], 'Água de coco': [['1 copo (250 ml)', 250]], 'Achocolatado': CS(15), 'Isotônico': [['1 garrafa', 500]], 'Energético': [['1 lata', 250]],
  'Cerveja': [['1 lata', 350]], 'Vinho': [['1 taça', 150]], 'Destilado (cachaça, vodka...)': [['1 dose', 50]],
  'Açúcar': [['1 colher de chá', 5], ['1 colher de sopa', 12]], 'Mel': CS(20), 'Chocolate': [['1 barra pequena', 25]], 'Doce de leite': CS(20), 'Geleia': CS(20), 'Brigadeiro': UN(20), 'Paçoca': UN(22), 'Sorvete': [['1 bola', 60]],
  'Coxinha': UN(80), 'Pastel': UN(80), 'Esfirra': UN(80), 'Empada': UN(60), 'Misto-quente': UN(100), 'Pizza': [['1 fatia', 110]], 'Lasanha': [['1 pedaço', 200]], 'Sushi': UN(30)
};
function medidasDe(id) {
  const m = S.meus.find(x => x.id === id); if (m && m.porcao && m.porcao !== 100) return [['1 porção', m.porcao]];
  const sx = SIMPLES_DE.get(id); return (sx && MEDIDAS[sx.nome]) || [];
}
/* " (≈ 2 unidades)" quando a quantidade cai perto de um número redondo da medida */
function medidaTexto(id, g) {
  const ms = medidasDe(id); if (!ms.length || !g) return '';
  /* 1.8: usa a medida que mais se aproxima, de preferência inteira; com mais de 15% de diferença não mostra nada */
  let m = null;
  ms.forEach(([rot, gm]) => {
    const n = Math.round(g / gm * 2) / 2, erro = Math.abs(n * gm - g) / g; if (n < 0.5 || n > 12 || erro > 0.15) return;
    if (!m || erro < m.erro - 0.05 || (m.n % 1 && n % 1 === 0 && n <= 3 && erro <= m.erro)) m = { rot, n, erro };
  });
  if (!m) return '';
  const { rot, n } = m;
  if (n === 1) return ' (≈ ' + rot + ')';
  if (n === 0.5 && /^1 /.test(rot)) return ' (≈ ½ ' + rot.slice(2) + ')';
  if (!/^1 /.test(rot)) return ' (≈ ' + fmt(n, n % 1 ? 1 : 0) + ' × ' + rot + ')';
  return ' (≈ ' + fmt(n, n % 1 ? 1 : 0) + ' ' + plural(rot.slice(2)) + ')';
}
/* plural simples das medidas: "colher de sopa" → "colheres de sopa", "bife médio" → "bifes médios" */
function plural(t) {
  const pl = w => /ão$/.test(w) ? w.replace(/ão$/, 'ões') : /[rz]$/.test(w) ? w + 'es' : /[aeiouéêó]$/i.test(w) ? w + 's' : w;
  const p = t.split(' '); p[0] = pl(p[0]); if (p[1] && /^(médi[oa]|pequen[oa]|grande)$/.test(p[1])) p[1] += 's'; return p.join(' ');
}
const CASTANHA = 'Castanha-do-pará';
/* gramas de castanha-do-pará já anotadas ou planejadas no dia, fora o item que está sendo editado */
function castanhaDia(iso, fora) { return itensDia(iso).reduce((t, it) => t + (it !== fora && it.f && nomeAlim(it.f) === CASTANHA ? it.g : 0), 0); }
/* 1.8: de onde vem o valor de cada alimento: [etiqueta curta, explicação]. As notas vêm da lista de alimentos (ALIM_NOTAS); sem elas, é a TBCA */
const NOME_CAMPO = { nome: 'nome', kcal: 'calorias', p: 'proteína', c: 'carboidrato', g: 'gordura', fibra: 'fibra', sodio: 'sódio', acucar: 'açúcar', sat: 'gordura saturada', calcio: 'cálcio', ferro: 'ferro', potassio: 'potássio', vitc: 'vitamina C' };
function origemValor(id) {
  id = ALIAS[id] || id; const m = FOODS.has(id) ? null : S.meus.find(x => x.id === id);
  if (m) return m.fonte === 'off' ? ['Open Food Facts', 'Dados do Open Food Facts, preenchidos por voluntários' + (m.em ? ', consultados em ' + String(m.em).split('-').reverse().join('/') : '') + (m.ajustado ? ' e ajustados por você' : '') + '. Confira com o rótulo.'] : ['criado por você', 'Valores que você digitou.'];
  const n = (window.ALIM_NOTAS || {})[id]; if (!n) return ['TBCA', 'Tabela Brasileira de Composição de Alimentos.'];
  const rotulos = /mediana/.test(n.fonte);
  if (!n.campos) return [rotulos ? 'valor típico de rótulos' : String(n.fonte).split(' ')[0] + (n.aprox ? ', valor estimado' : ''), n.motivo + '. Fonte: ' + n.fonte + '.'];
  const campos = Array.from(new Set(n.campos.map(c => NOME_CAMPO[c]).filter(Boolean))), principal = n.campos.some(c => ['kcal', 'p', 'c', 'g'].includes(c));
  return ['TBCA' + (principal ? n.aprox ? ', valor estimado' : ', valor corrigido' : ''), 'TBCA, com ' + (n.aprox ? 'valor estimado' : 'correção') + ' em: ' + campos.join(', ') + '. ' + n.motivo + '. Fonte: ' + n.fonte + '.'];
}
/* alimento seu: quantas vezes aparece nos dias já anotados */
function usosAlim(id) { let n = 0; for (const iso in S.dias) for (const k in S.dias[iso].ref) n += S.dias[iso].ref[k].filter(it => it.f === id).length; return n; }
function redesenharFolhas() { $$('.fundo').forEach(x => { if (x._redesenhar) x._redesenhar(); }); }
/* 1.8: apagar não estraga o que já foi anotado: com uso, o alimento só sai das listas (arq) e continua com nome e calorias nos registros */
async function apagarMeu(id) {
  const m = S.meus.find(x => x.id === id); if (!m) return false; const usado = usosAlim(id) > 0 || S.modelos.some(x => x.itens.some(it => it.f === id));
  if (!await confirmar('Apagar “' + esc(m.nome) + '” da sua lista?' + (usado ? ' Os dias e as refeições prontas em que ele aparece continuam com nome e calorias.' : ''), 'Apagar', true)) return false;
  if (usado) m.arq = true; else { S.meus = S.meus.filter(x => x !== m); delete S.ultG[id]; }
  S.favs = S.favs.filter(x => x !== id); S.recentes = S.recentes.filter(x => x !== id);
  salvar(); redesenharFolhas(); render(); toast('Alimento apagado da sua lista.'); return true;
}
/* 1.10: op.atalho: veio do botão Alimento de Hoje. op.entrega(item, ja): devolve o alimento para quem chamou (conferir a refeição, Trocar) em vez de gravar no dia;
   op.item: o que está sendo mudado, op.fora: o item do dia que ele substitui, op.ja: como abre o "Já comi" (sem ele, o botão não aparece), op.ok: texto do botão */
function folhaQuantidade(ref, id, idx, aoAdicionar, op) {
  if (!alimento(id)) return; op = op || {};
  const meu = FOODS.has(ALIAS[id] || id) ? null : S.meus.find(x => x.id === id);
  let cur = id;
  const sx = SIMPLES_DE.get(id);
  const d0 = dia(dataSel);
  const meds = medidasDe(id);
  /* quantidade inicial: a que já está no item, senão a última que você usou, senão 1 medida caseira, senão 100 g */
  const g0 = op.item ? op.item.g : idx != null ? d0.ref[ref][idx].g : (S.ultG[id] || (sx && sx.ids.some(v => S.ultG[v]) ? S.ultG[sx.ids.find(v => S.ultG[v])] : 0) || (meds.length ? meds[0][1] : 100));
  const variantes = sx && sx.ids.length > 1 ? sx.ids.map(v => FOODS.get(v)) : [];
  /* 1.6: com medida caseira, a quantidade é escolhida com − e +; as gramas ficam como alternativa */
  let mi = 0; const erroM = m => Math.abs(Math.max(0.5, Math.round(g0 / m[1] * 2) / 2) * m[1] - g0) / g0;
  meds.forEach((m, i) => { if (erroM(m) < erroM(meds[mi]) - 0.05) mi = i; }); /* 1.10: abre na medida que mais combina com a quantidade */
  const fl = abrirFolha('<h3 style="margin-bottom:4px">' + esc(nomeAlim(id)) + '</h3><div class="mini" style="margin-bottom:12px" id="qDet"></div>' +
    (meds.length ? '<div class="stepper"><button type="button" data-st="-1" aria-label="Menos">−</button><div class="val"><div class="num" id="stN"></div><div class="mini" id="stR"></div></div><button type="button" data-st="1" aria-label="Mais">+</button></div>' +
      (meds.length > 1 ? '<div class="chips" style="margin-bottom:10px" id="qMed">' + meds.map((m, i) => '<button class="chip" data-med="' + i + '">' + esc(m[0].replace(/^1 /, '')) + '</button>').join('') + '</div>' : '') : '') +
    '<label class="campo"><span>' + (meds.length ? 'Ou em gramas (g ou ml)' : 'Quantidade (g ou ml)') + '</span><input type="text" inputmode="decimal" id="qtdG" value="' + paraCampo(g0) + '"></label>' +
    (meds.length ? '<div class="mini" style="margin:-4px 0 12px">Medidas caseiras são aproximadas.</div>' : '<div class="chips" style="margin-bottom:12px">' + PORCOES.map(p => '<button class="chip" data-g="' + p[1] + '">' + p[0] + '</button>').join('') + '</div>') +
    '<div class="grade4" id="prevMac"></div><div id="qAv"></div>' +
    (variantes.length ? '<details id="qEsp" style="margin-top:12px"' + (especificado(id) ? ' open' : '') + '><summary>Especificar tipo / preparo (opcional) · ' + variantes.length + ' opções</summary><div id="qVar" style="margin-top:6px"></div></details>' : '') +
    '<details style="margin-top:10px"><summary>Mais nutrientes (por 100 g)</summary><div class="mini" style="margin-top:6px" id="qNut"></div></details>' +
    '<button type="button" class="btn bloco jacomi" id="qJa" style="margin-top:12px"></button>' +
    '<div class="grade2" style="margin-top:10px">' + (idx != null ? '<button class="btn perigo" id="remItem">Remover</button>' : '<button class="btn" id="cancQ">Cancelar</button>') + '<button class="btn pri" id="okQ">' + (op.ok || (idx != null ? 'Salvar' : 'Adicionar')) + '</button></div>' +
    (meu && !op.item ? '<div class="chips" style="margin-top:12px"><button class="btn peq" data-meu="editar">Corrigir valores</button>' + (meu.fonte === 'off' && meu.ean ? '<button class="btn peq" data-meu="atualizar">Atualizar dados</button>' : '') + '<button class="btn peq fant" data-meu="apagar">' + (meu.arq ? 'Voltar para a minha lista' : 'Apagar da minha lista') + '</button></div>' : ''), el => {
      const inp = $('#qtdG', el);
      const reabrir = novo => { fecharFolha(fl); redesenharFolhas(); render(); const it = idx != null ? d0.ref[ref][idx] : null; folhaQuantidade(ref, it ? it.f : novo, idx, aoAdicionar, op); };
      $$('[data-meu]', el).forEach(b => b.onclick = async () => {
        const q = b.dataset.meu;
        if (q === 'editar') folhaNovoAlimento(id, null, reabrir);
        else if (q === 'atualizar') atualizarOnline(id, reabrir);
        else if (meu.arq) { delete meu.arq; salvar(); toast('Voltou para a sua lista.'); reabrir(id); }
        else if (await apagarMeu(id)) fecharFolha(fl);
      });
      /* "já comi": num alimento novo vem ligado para hoje e dias passados, desligado para dias futuros (planejamento) e, 1.10, para a refeição
         planejada que ainda espera resposta. Pelo atalho de Hoje vem ligado: a pessoa está anotando o que comeu */
      let ja = op.entrega ? !!op.ja : idx != null ? comido(d0.ref[ref][idx]) : dataSel <= hojeISO() && (!!op.atalho || !refsPendentes(dataSel).includes(ref));
      if ((op.entrega && op.ja == null) || (!ja && dataSel > hojeISO())) $('#qJa', el).style.display = 'none';
      const pJa = () => { const b = $('#qJa', el); b.classList.toggle('on', ja); b.innerHTML = ja ? '✓ Já comi · conta nos macros' : '○ Ainda não comi · só planejado'; };
      pJa(); $('#qJa', el).onclick = () => { ja = !ja; pJa(); };
      const prev = () => {
        const g = numMilhar(inp.value) || 0; const mm = macrosItem({ f: cur, g }); const f = alimento(cur);
        $('#prevMac', el).innerHTML = [['kcal', mm.kcal, '#ECEFF1'], ['Prot', mm.p, 'var(--p)'], ['Carb', mm.c, 'var(--c)'], ['Gord', mm.g, 'var(--g)']].map(x => '<div class="cartao" style="padding:8px;margin:0;text-align:center"><div class="num" style="font-size:20px">' + fmt(x[1], x[0] === 'kcal' ? 0 : 1) + '</div><div class="mini"><i class="ponto" style="background:' + x[2] + '"></i>' + x[0] + '</div></div>').join('');
        $('#qDet', el).textContent = (sx ? (cur === sx.ids[0] ? 'Tipo padrão: ' : 'Especificado: ') + detalheCurto(cur) : meu ? 'Meus alimentos' + (meu.marca ? ' · ' + meu.marca : '') : f.grupo) + ' · valores por 100 g · ' + origemValor(cur)[0];
        $('#qNut', el).innerHTML = '<div style="margin-bottom:6px">' + esc(origemValor(cur)[1]) + '</div>Fibra ' + fmt(f.fibra, 1) + ' g · Sódio ' + fmt(sodioDe(f)) + ' mg' + (f.sal ? (S.cfg.semSal && f.sodioSemSal != null ? ' (preparo sem sal)' : ' (preparo com sal)') : '') + ' · Açúcar adicionado ' + fmt(f.acucar, 1) + ' g · Gord. saturada ' + fmt(f.sat, 1) + ' g · Cálcio ' + fmt(f.calcio) + ' mg · Ferro ' + fmt(f.ferro, 1) + ' mg · Potássio ' + fmt(f.potassio) + ' mg · Vitamina C ' + fmt(f.vitc, 1) + ' mg<br>O traço (–) quer dizer que não há o dado.';
        /* 1.8: cada castanha-do-pará tem de 68 a 91 mcg de selênio (NIH) e o limite de um adulto é 400 por dia, somando o resto da comida */
        const cast = nomeAlim(cur) === CASTANHA ? g + castanhaDia(dataSel, op.fora || (idx != null ? d0.ref[ref][idx] : null)) : 0;
        $('#qAv', el).innerHTML = cast > 12 ? '<div class="aviso" style="margin-top:10px">' + fmt(cast) + ' g de castanha-do-pará no dia (cerca de ' + fmt(cast / 4) + ' unidades) é muito: ela é riquíssima em selênio, e o excesso repetido faz mal (queda de cabelo, unhas fracas). Fique em 1 ou 2 por dia.</div>' : '';
        if (variantes.length) $('#qVar', el).innerHTML = variantes.map((v, i) => '<div class="res" data-var="' + esc(v.id) + '" style="' + (v.id === cur ? 'background:var(--acento-esc);border-radius:10px' : '') + '"><div class="txt"><div class="t" style="font-size:14px">' + (v.id === cur ? '● ' : '○ ') + esc(v.nome) + '</div><div class="mini">' + (i === 0 ? '<b>padrão</b> · ' : '') + fmt(v.kcal) + ' kcal · P ' + fmt(v.p, 1) + ' · C ' + fmt(v.c, 1) + ' · G ' + fmt(v.g, 1) + '</div></div></div>').join('');
        if (meds.length) {
          const [rot, gm] = meds[mi]; const n = g / gm; const meio = Math.round(n * 2) / 2; const exato = Math.abs(meio - n) < 0.02;
          $('#stN', el).textContent = (exato ? '' : '≈ ') + (meio === 0.5 ? '½' : fmt(exato ? meio : n, (exato ? meio : n) % 1 ? 1 : 0));
          $('#stR', el).textContent = /^1 /.test(rot) ? (meio > 1 || !exato && n > 1 ? plural(rot.slice(2)) : rot.slice(2)) + ' · ' + fmt(g) + ' g' : '× ' + rot + ' · ' + fmt(g) + ' g';
          $$('[data-med]', el).forEach(b => b.classList.toggle('on', Number(b.dataset.med) === mi));
        }
      };
      inp.oninput = prev; prev();
      if (variantes.length) $('#qVar', el).onclick = e => { const r = e.target.closest('[data-var]'); if (r) { cur = r.dataset.var; prev(); } };
      $$('[data-g]', el).forEach(b => b.onclick = () => { inp.value = b.dataset.g; prev(); });
      if (meds.length) {
        /* − e +: de meia em meia medida até 2, depois de uma em uma */
        $$('[data-st]', el).forEach(b => b.onclick = () => {
          const gm = meds[mi][1]; const atual = Math.round((numMilhar(inp.value) || 0) / gm * 2) / 2; const sobe = b.dataset.st === '1';
          const passo = sobe ? (atual >= 2 ? 1 : 0.5) : (atual > 2 ? 1 : 0.5);
          const n = Math.max(0.5, atual + (sobe ? passo : -passo));
          if (!sobe && n * gm >= (numMilhar(inp.value) || 0)) return; /* 1.10: menos nunca aumenta */
          inp.value = paraCampo(r1(n * gm)); prev();
        });
        if ($('#qMed', el)) $('#qMed', el).onclick = e => { const b = e.target.closest('[data-med]'); if (b) { mi = Number(b.dataset.med); prev(); } };
      }
      if ($('#cancQ', el)) $('#cancQ', el).onclick = () => fecharFolha(fl);
      if ($('#remItem', el)) $('#remItem', el).onclick = () => { const volta = guardaDia(dataSel); d0.ref[ref].splice(idx, 1); salvar(); fecharFolha(fl); render(); toast('Removido.', volta); };
      $('#okQ', el).onclick = () => {
        const g = numMilhar(inp.value); if (!g || g <= 0 || g > 5000) { toast('Informe a quantidade, até 5.000 g.'); return; }
        S.recentes = [cur].concat(S.recentes.filter(x => x !== cur)).slice(0, 30);
        S.ultG[cur] = g;
        if (op.entrega) { salvar(); fecharFolha(fl); if (aoAdicionar) aoAdicionar(); op.entrega({ f: cur, g }, ja); return; }
        const volta = guardaDia(dataSel), d = dia(dataSel, true), l = d.ref[ref] = d.ref[ref] || []; let avulso = false;
        if (idx != null) { const it = l[idx]; it.g = g; it.f = cur; corrige(dataSel, ref, () => { if (!ja) it.ok = false; else if (!comido(it)) marcarItem(it); }); }
        else { const x = { f: cur, g, ok: ja }; avulso = ja && l.length > 0 && !refeicaoResolvida(l); if (avulso) x.avulso = 1; l.push(x); }
        salvar(); fecharFolha(fl); if (aoAdicionar) aoAdicionar(); render(); toast(idx != null ? 'Atualizado.' : avulso ? 'Somado em ' + REFEICOES[ref] + '. O resto continua planejado.' : 'Adicionado em ' + REFEICOES[ref] + (ja ? ' (comido).' : ' (planejado).'), volta);
      };
    });
}
/* criar ou corrigir um alimento seu. id: o que vai ser corrigido; pre: valores já preenchidos (busca, código de barras, internet);
   aoSalvar(id) recebe o alimento salvo. Tudo é guardado por 100 g; `porcao` guarda a porção do rótulo. */
function folhaNovoAlimento(id, pre, aoSalvar) {
  const item = id ? S.meus.find(x => x.id === id) : null; const b = pre || item || {};
  const prod = !!(b.ean || b.fonte); /* produto com código: valores por 100 g, para conferir com a coluna de 100 g do rótulo */
  const por0 = item && !prod ? item.porcao || 100 : 100; const v0 = x => esc(x == null ? '' : paraCampo(r2(x * por0 / 100)));
  const campo = (i, rot, val, extra) => '<label class="campo"><span>' + rot + '</span><input type="text" inputmode="decimal" id="' + i + '" value="' + val + '"' + (extra || '') + '></label>';
  const fl = abrirFolha('<h2 style="margin-bottom:10px">' + (item ? 'Corrigir alimento' : 'Criar alimento') + '</h2>' +
    (b.avisos && b.avisos.length ? '<div class="aviso" style="margin-bottom:10px">' + b.avisos.map(esc).join('<br>') + '</div>' : '') +
    '<p class="mini">' + (b.fonte === 'off' ? 'Dados do <a href="https://br.openfoodfacts.org/product/' + esc(b.ean) + '" target="_blank" rel="noopener noreferrer">Open Food Facts</a> (licença ODbL), preenchidos por voluntários. <b>Confira com a coluna de 100 ' + (b.liquido ? 'ml' : 'g') + ' do rótulo</b> antes de salvar.' : 'Para produtos que não estão na tabela. Use os dados do rótulo.') + '</p>' +
    '<label class="campo"><span>Nome</span><input type="text" id="naNome" maxlength="90" placeholder="Ex.: Biscoito de aveia da padaria" value="' + esc(b.nome) + '"></label>' +
    campo('naPor', 'Os valores abaixo são de uma porção de (g ou ml)', paraCampo(por0)) +
    '<div class="grade2">' + campo('naK', 'Calorias (kcal)', v0(b.kcal)) + campo('naP', 'Proteína (g)', v0(b.p)) + campo('naC', 'Carboidrato (g)', v0(b.c)) + campo('naG', 'Gordura (g)', v0(b.g)) + '</div>' +
    '<details class="di-outras"' + ([b.fibra, b.sodio, b.acucar, b.sat].some(x => x != null) || (prod && b.porcao && b.porcao !== 100) ? ' open' : '') + '><summary>Mais números do rótulo</summary><div class="grade2"><label class="campo"><span>Calorias em</span><select id="naU"><option value="kcal">kcal</option><option value="kj">kJ</option></select></label>' + campo('naF', 'Fibra (g)', v0(b.fibra)) + campo('naS', 'Sódio (mg)', v0(b.sodio)) + campo('naA', 'Açúcar adicionado (g)', v0(b.acucar)) + campo('naSat', 'Gordura saturada (g)', v0(b.sat)) +
    (prod ? campo('naUn', '1 porção pesa (g ou ml)', b.porcao && b.porcao !== 100 ? paraCampo(b.porcao) : '', ' placeholder="Opcional"') : '') + '</div></details>' +
    (b.ean ? '<div class="mini" style="margin-bottom:10px">Código de barras ' + esc(b.ean) + (b.marca ? ' · ' + esc(b.marca) : '') + '</div>' : '') +
    '<div class="grade2"><button class="btn" id="naCanc">Cancelar</button><button class="btn pri" id="naOk">Salvar</button></div>', el => {
      $('#naCanc', el).onclick = () => fecharFolha(fl); $('#naU', el).onchange = e => { $('label.campo span', $('#naK', el).closest('.grade2')).textContent = 'Calorias (' + (e.target.value === 'kj' ? 'kJ' : 'kcal') + ')'; };
      let ocupado = false; /* as perguntas de conferência abrem por cima: sem isso, dois toques salvavam duas vezes */
      $('#naOk', el).onclick = async () => { if (ocupado) return; ocupado = true; try { await gravar(); } finally { ocupado = false; } };
      const gravar = async () => {
        const nome = $('#naNome', el).value.trim(); const por = numMilhar($('#naPor', el).value); const ler = i => numMilhar($(i, el).value);
        if (!por || por <= 0 || por > 2000) { toast('Confira a porção: de 1 a 2.000 g.'); return; }
        const t = { kcal: ler('#naK'), p: ler('#naP'), c: ler('#naC'), g: ler('#naG'), fibra: ler('#naF'), sodio: ler('#naS'), acucar: ler('#naA'), sat: ler('#naSat') };
        if (!nome || t.kcal == null) { toast('Preencha pelo menos nome e calorias.'); return; }
        if (Object.values(t).some(x => x != null && x < 0)) { toast('Não use números negativos.'); return; }
        const p = t.p || 0, c = t.c || 0, g = t.g || 0; const est = 4 * p + 4 * c + 9 * g + 2 * (t.fibra || 0);
        if ($('#naU', el).value === 'kj') t.kcal = t.kcal / 4.184;
        else if (est >= 10 && t.kcal / est >= 3.5 && t.kcal / est <= 4.9) {
          /* 1 kcal = 4,184 kJ: o rótulo traz os dois números, e é fácil copiar o errado */
          const r = await escolher('Esse número parece estar em kJ, não em kcal: ' + fmt(t.kcal) + ' kJ são ' + fmt(t.kcal / 4.184) + ' kcal.', [['kj', 'Usar ' + fmt(t.kcal / 4.184) + ' kcal', 'pri'], ['', 'Voltar e conferir', ''], ['kcal', 'São ' + fmt(t.kcal) + ' kcal mesmo', 'fant']]);
          if (!r) return; if (r === 'kj') t.kcal = t.kcal / 4.184;
        }
        if (p + c + g > por * 1.05) { toast('Proteína, carboidrato e gordura somam mais que a porção. Confira os números.'); return; }
        if (t.kcal > por * 9.1) { toast('Calorias demais para ' + fmt(por) + ' g. Confira a porção e o valor.'); return; }
        if (t.sodio > por * 400) { toast('Sódio demais para a porção: o rótulo traz em mg. Confira.'); return; }
        if (t.acucar > c * 1.05 + 0.1) { toast('O açúcar não pode passar do carboidrato.'); return; }
        if (t.sat > g * 1.05 + 0.1) { toast('A gordura saturada não pode passar da gordura total.'); return; }
        if (Math.abs(t.kcal - est) > 20 && Math.abs(t.kcal - est) > 0.25 * Math.max(t.kcal, est)) {
          if (!await confirmar(p + c + g ? 'As calorias não batem com o resto: proteína, carboidrato e gordura dariam cerca de ' + fmt(est) + ' kcal, e você informou ' + fmt(t.kcal) + '. Isso é normal em bebida alcoólica e em produto com adoçante. Salvar assim?' : 'Sem proteína, carboidrato e gordura, este alimento só vai contar nas calorias. Salvar assim?', 'Salvar assim')) return;
        }
        const un = prod ? ler('#naUn') : null; if (un != null && (un <= 0 || un > 2000)) { toast('Confira o peso de 1 porção.'); return; }
        const cem = x => x == null ? null : r2(x * 100 / por);
        const novo = { nome, porcao: prod ? un || por : por, kcal: cem(t.kcal), p: cem(p), c: cem(c), g: cem(g), fibra: cem(t.fibra), sodio: cem(t.sodio), acucar: cem(t.acucar), sat: cem(t.sat) };
        ['ean', 'marca', 'fonte', 'em', 'liquido'].forEach(k => { if (b[k]) novo[k] = b[k]; });
        /* a folga é o arredondamento do campo: abrir e salvar sem mexer não muda o alimento */
        const VAL = ['kcal', 'p', 'c', 'g', 'fibra', 'sodio', 'acucar', 'sat'], folga = 0.6 / Math.min(100, por0);
        const igual = x => VAL.every(k => Math.abs((x[k] || 0) - (novo[k] || 0)) < folga);
        if (item && igual(item)) VAL.forEach(k => { if (item[k] != null && novo[k] != null) novo[k] = item[k]; });
        if (b.fonte === 'off' && (b.ajustado || !igual(b))) novo.ajustado = true;
        const como = item && !igual(item) && usosAlim(item.id) ? await escolher('Este alimento já está em dias anotados. O que fazer com eles?', [['todos', 'Corrigir também os dias já anotados', 'pri'], ['frente', 'Deixar como estão e usar o valor novo daqui para a frente', '']]) : 'todos';
        const fim = gravarMeu(item, novo, como); if (!fim) return;
        fecharFolha(fl); if (aoSalvar) aoSalvar(fim); toast(item ? 'Alimento corrigido.' : 'Alimento criado. Ele aparece em "Meus" na busca.');
      };
    });
}
/* grava em S.meus e devolve o id. como: 'todos' (o mesmo alimento, os registros acompanham), 'frente' (o antigo fica guardado para os dias já anotados) ou null (desistiu) */
function gravarMeu(item, novo, como) {
  if (!como) return null;
  if (item && como === 'todos') { for (const k in item) if (k !== 'id' && k !== 'arq' && !(k in novo)) delete item[k]; Object.assign(item, novo); salvar(); return item.id; }
  const jaTem = !item && novo.ean ? meuPorEan(novo.ean) : null; if (jaTem) { delete jaTem.arq; return gravarMeu(jaTem, novo, 'todos'); }
  let id = novo.ean ? 'B' + novo.ean : 'U' + Date.now(); if (ehMeu(id)) id = 'U' + Date.now();
  S.meus.push(Object.assign({ id }, novo));
  if (item) {
    item.arq = true; delete item.ean; const troca = l => l.map(x => x === item.id ? id : x);
    S.favs = troca(S.favs); S.recentes = troca(S.recentes); if (S.cfg.evitar) S.cfg.evitar = troca(S.cfg.evitar);
    if (S.ultG[item.id]) { S.ultG[id] = S.ultG[item.id]; delete S.ultG[item.id]; }
    S.modelos.forEach(m => m.itens.forEach(it => { if (it.f === item.id) it.f = id; }));
    /* o que ainda está só planejado, de hoje em diante, usa o valor novo */
    for (const iso in S.dias) if (iso >= hojeISO()) for (const k in S.dias[iso].ref) S.dias[iso].ref[k].forEach(it => { if (it.f === item.id && !comido(it)) it.f = id; });
  }
  salvar(); return id;
}

/* ===================== produtos da internet (Open Food Facts) =====================
   1.8: só quando a pessoa toca. Vai na consulta apenas o texto digitado ou o código de barras; nada dela.
   A resposta é preenchida por voluntários: tudo passa por esc() na tela e por conferência antes de salvar. */
const OFF_CAMPOS = 'code,product_name,product_name_pt,brands,quantity,serving_size,serving_quantity,nutriments';
const OFF_CREDITO = '<a href="https://br.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a>, feito por voluntários (licença ODbL)';
/* a busca por nome não responde para o app aberto direto do arquivo (file://); o código de barras responde */
function temBuscaOnline() { return /^https?:$/.test(location.protocol) && typeof fetch === 'function'; }
/* 8, 12, 13 ou 14 números, com o último conferindo os outros */
function codigoValido(c) {
  if (!/^(\d{8}|\d{12,14})$/.test(c)) return false;
  const n = c.split('').map(Number), dv = n.pop(); return (10 - n.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0) % 10) % 10 === dv;
}
function upceParaUpca(c) {
  if (!/^[01]\d{7}$/.test(c)) return c; const [a, b, d, e, f, g] = c.slice(1, 7);
  return c[0] + (g <= '2' ? a + b + g + '0000' + d + e + f : g === '3' ? a + b + d + '00000' + e + f : g === '4' ? a + b + d + e + '00000' + f : a + b + d + e + f + '0000' + g) + c[7];
}
function meuPorEan(c) { const z = x => String(x).padStart(14, '0'); return S.meus.find(m => m.ean && z(m.ean) === z(c)); }
/* devolve o JSON, ou null quando o produto não existe; os outros erros já vêm com a frase para mostrar */
async function pedirOnline(url) {
  if (navigator.onLine === false) throw new Error('Sem internet agora. O resto do app funciona normalmente; tente de novo quando tiver sinal.');
  const c = window.AbortController ? new AbortController() : null, t = setTimeout(() => { if (c) c.abort(); }, 15000); let r;
  try {
    r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: c ? c.signal : undefined });
    if (r.status === 404) return null;
    if (r.ok) return await r.json();
  } catch (e) { throw new Error('Não consegui falar com o Open Food Facts. Confira a internet e tente de novo.'); }
  finally { clearTimeout(t); }
  throw new Error(r.status === 429 || r.status === 503 ? 'O Open Food Facts está com muitos pedidos agora. Espere um minuto e tente de novo.' : 'O Open Food Facts não respondeu direito (erro ' + r.status + '). Tente mais tarde.');
}
async function produtoPorCodigo(c) {
  const j = await pedirOnline('https://world.openfoodfacts.org/api/v3.4/product/' + c + '.json?fields=' + OFF_CAMPOS + '&app_name=Forja&app_version=' + APP_VERSAO);
  return j && j.product ? doOnline(Object.assign({}, j.product, { code: c })) : null;
}
/* o serviço aceita 10 buscas por minuto: entre uma e outra, esperamos 6 segundos */
let _offBusca = 0;
async function produtosPorNome(txt) {
  const falta = _offBusca + 6000 - Date.now(); _offBusca = Math.max(Date.now(), _offBusca + 6000);
  if (falta > 0) await new Promise(ok => setTimeout(ok, falta));
  const q = txt.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\b(AND|OR|NOT)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const j = await pedirOnline('https://search.openfoodfacts.org/search?q=' + encodeURIComponent(q + ' countries:"en:brazil"') + '&langs=pt&page_size=20&fields=' + OFF_CAMPOS);
  const vistos = new Set();
  return ((j && Array.isArray(j.hits) && j.hits) || []).map(doOnline).filter(p => p && p.nome && !vistos.has(p.ean) && vistos.add(p.ean));
}
/* produto do Open Food Facts → alimento seu, por 100 g. `avisos` diz o que conferir; o que não veio fica vazio, não zero */
function doOnline(p) {
  if (!p || typeof p !== 'object') return null;
  const n = p.nutriments || {}; const v = k => { const x = n[k + '_100g']; const y = x == null || x === '' ? NaN : Number(x); return isFinite(y) && y >= 0 ? y : null; };
  const ean = String(p.code || '').replace(/\D/g, ''); if (!ean) return null;
  let marca = String((Array.isArray(p.brands) ? p.brands[0] : String(p.brands || '').split(',')[0]) || '').replace(/^[a-z]{2}:/, '').replace(/-/g, ' ').trim().slice(0, 40);
  if (marca === marca.toLowerCase()) marca = marca.replace(/(^|\s)\S/g, x => x.toUpperCase());
  let nome = String(p.product_name_pt || p.product_name || '').replace(/\s+/g, ' ').trim().slice(0, 80); if (nome && marca && !sem(nome).includes(sem(marca))) nome = (nome + ' ' + marca).slice(0, 90);
  const kj = v('energy-kj') || v('energy'); let kcal = v('energy-kcal'); if (!kcal && kj) kcal = kj / 4.184;
  const o = { nome, marca, ean, fonte: 'off', em: hojeISO(), kcal, p: v('proteins'), c: v('carbohydrates'), g: v('fat'), fibra: v('fiber'), sodio: v('sodium') != null ? v('sodium') * 1000 : null, sat: v('saturated-fat'), acucar: v('added-sugars') };
  const av = [];
  if (kcal == null || o.p == null || o.c == null || o.g == null) { av.push('Faltam dados neste produto: complete com o rótulo.'); o.falta = true; }
  if (o.sodio > 40000) { o.sodio = null; av.push('O sódio veio errado e ficou vazio.'); }
  /* sem o açúcar adicionado, sobra o total, que conta também o do leite e o da fruta */
  if (o.acucar == null && v('sugars') != null) { o.acucar = v('sugars'); if (o.acucar) av.push('O açúcar é o total do produto; se o rótulo separar “açúcares adicionados”, use esse número.'); }
  if (o.c != null && o.acucar > o.c) o.acucar = o.c;
  if (o.g != null && o.sat > o.g) o.sat = o.g;
  const est = 4 * o.p + 4 * o.c + 9 * o.g + 2 * (o.fibra || 0);
  if (o.p + o.c + o.g > 105 || kcal > 905) { av.push('Os números não fecham em 100 g: confira um por um.'); o.falta = true; }
  else if (!o.falta && Math.abs(est - kcal) > Math.max(25, kcal * 0.2)) av.push('As calorias não batem com proteína, carboidrato e gordura: confira.');
  ['kcal', 'p', 'c', 'g', 'fibra', 'sodio', 'acucar', 'sat'].forEach(k => { if (o[k] != null) o[k] = r2(o[k]); });
  if (/\d\s*(ml|l)\b/i.test(String(p.quantity || '')) || /\d\s*ml\b/i.test(String(p.serving_size || ''))) { o.liquido = true; av.push('Bebida: os valores são por 100 ml.'); }
  const un = Number(p.serving_quantity); o.porcao = un > 0 && un <= 1000 ? r1(un) : 100; o.avisos = av;
  return o;
}
function folhaOnline(txt, aoEscolher) {
  let lista = [], viva = true;
  const fl = abrirFolha('<h2 style="margin-bottom:4px">Produtos na internet</h2><p class="mini">Busca por “' + esc(txt) + '” no ' + OFF_CREDITO + '. Só o texto que você digitou é enviado.</p><div id="olRes"><div class="vazio">Procurando...</div></div><button class="btn bloco" style="margin-top:10px" id="olFim">Fechar</button>', el => {
    $('#olFim', el).onclick = () => fecharFolha(fl);
    const res = $('#olRes', el);
    produtosPorNome(txt).then(l => {
      if (!viva) return; lista = l;
      res.innerHTML = l.length ? l.map((p, i) => '<div class="res" data-op="' + i + '"><div class="txt"><div class="t">' + esc(p.nome) + (meuPorEan(p.ean) ? ' <span class="tag ok-t">já é seu</span>' : '') + '</div><div class="mini">' + (p.kcal == null ? 'sem tabela nutricional' : fmt(p.kcal) + ' kcal · P ' + fmt(p.p, 1) + ' · C ' + fmt(p.c, 1) + ' · G ' + fmt(p.g, 1) + ' (100 ' + (p.liquido ? 'ml' : 'g') + ')' + (p.falta ? ' · confira' : '')) + '</div></div></div>').join('') :
        '<div class="vazio">Nenhum produto encontrado. Tente o código de barras ou menos palavras.</div>';
    }).catch(e => { if (viva) res.innerHTML = '<div class="aviso">' + esc(e.message) + '</div>'; });
    res.onclick = e => { const r = e.target.closest('[data-op]'); if (r) usarOnline(lista[Number(r.dataset.op)], id => { fecharFolha(fl); aoEscolher(id); }); };
  });
  fl._aoFechar = () => { viva = false; };
}
/* o mesmo código não entra duas vezes: se já é seu, usa o seu */
function usarOnline(p, aoEscolher) {
  const m = meuPorEan(p.ean); if (!m) { folhaNovoAlimento(null, p, aoEscolher); return; }
  if (m.arq) { delete m.arq; salvar(); }
  aoEscolher(m.id);
}
function folhaCodigo(aoEscolher) {
  let fluxo = null, viva = true, ocupado = false, vez = 0;
  const parar = () => { vez++; if (fluxo) fluxo.getTracks().forEach(t => t.stop()); fluxo = null; };
  const temCam = 'BarcodeDetector' in window && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const fl = abrirFolha('<h2 style="margin-bottom:4px">Código de barras</h2><p class="mini">Procura o produto no ' + OFF_CREDITO + '. Só o código é enviado; a imagem da câmera não sai do aparelho.</p>' +
    (temCam ? '<video id="cbV" playsinline muted style="display:none;width:100%;max-height:45vh;object-fit:cover;border-radius:12px;background:#000;margin-bottom:10px"></video><button class="btn bloco" id="cbCam" style="margin-bottom:10px">Ler com a câmera</button>' : '<div class="info">Este navegador não lê o código pela câmera: digite os números que ficam embaixo das barras.</div>') +
    '<label class="campo"><span>Números do código</span><input type="text" inputmode="numeric" id="cbN" maxlength="18" autocomplete="off" placeholder="Ex.: 7891000100103"></label><div id="cbR"></div><div class="grade2"><button class="btn" id="cbX">Cancelar</button><button class="btn pri" id="cbOk">Procurar</button></div>', el => {
      const R = $('#cbR', el), fim = id => { fecharFolha(fl); aoEscolher(id); }, aviso = t => '<div class="aviso" style="margin-bottom:10px">' + esc(t) + '</div>';
      const desligar = () => { parar(); if (temCam) { $('#cbV', el).style.display = 'none'; $('#cbCam', el).style.display = ''; } };
      const procurar = async cod => {
        const c = String(cod).replace(/\D/g, ''); if (ocupado) return;
        if (!codigoValido(c)) { R.innerHTML = aviso('Código incompleto ou com número trocado. Confira os 8 ou 13 números.'); return; }
        desligar(); /* quem digita com a câmera aberta não pode ficar com ela lendo por baixo */
        if (meuPorEan(c)) { usarOnline({ ean: c }, fim); return; }
        let msg = 'Este é um código de balança do próprio mercado: ele não diz qual é o produto.';
        if (!/^2\d{12}$/.test(c)) {
          ocupado = true; R.innerHTML = '<div class="info">Procurando...</div>';
          try {
            const p = await produtoPorCodigo(c); if (!viva) return;
            if (p) { R.innerHTML = ''; folhaNovoAlimento(null, p, fim); return; }
            msg = 'Este código não está no Open Food Facts.';
          } catch (e) { msg = e.message; if (!viva) return; } finally { ocupado = false; }
        }
        R.innerHTML = aviso(msg) + '<button class="btn bloco" style="margin-bottom:10px" id="cbCriar">Criar pelo rótulo</button>';
        $('#cbCriar', el).onclick = () => folhaNovoAlimento(null, { ean: c }, fim);
      };
      $('#cbX', el).onclick = () => fecharFolha(fl);
      $('#cbOk', el).onclick = () => procurar($('#cbN', el).value);
      $('#cbN', el).onkeydown = e => { if (e.key === 'Enter') procurar(e.target.value); };
      if (temCam) $('#cbCam', el).onclick = async () => {
        const V = $('#cbV', el), B = $('#cbCam', el), minha = ++vez, vale = () => viva && minha === vez;
        try {
          const tem = await BarcodeDetector.getSupportedFormats(), det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter(x => tem.includes(x)) });
          B.style.display = 'none'; const novo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); if (!vale()) { novo.getTracks().forEach(t => t.stop()); return; } fluxo = novo;
          V.srcObject = fluxo; V.style.display = 'block'; await V.play();
          const olhar = async () => {
            if (!vale()) return; let c = '';
            try { c = (await det.detect(V)).map(x => x.format === 'upc_e' ? upceParaUpca(x.rawValue) : x.rawValue).filter(codigoValido)[0] || ''; } catch (e) { }
            if (!vale()) return; if (!c) { setTimeout(olhar, 250); return; }
            desligar(); $('#cbN', el).value = c; procurar(c);
          };
          olhar();
        } catch (e) { if (!vale()) return; desligar(); R.innerHTML = aviso('Não consegui abrir a câmera. Veja se ela está permitida para o app, ou digite os números.'); }
      };
    });
  fl._aoFechar = () => { viva = false; parar(); };
}
/* "Atualizar dados": busca de novo pelo código e abre os valores novos para conferir; o alimento continua o mesmo */
async function atualizarOnline(id, aoSalvar) {
  const m = S.meus.find(x => x.id === id); if (!m || !m.ean) return; toast('Procurando...');
  let p; try { p = await produtoPorCodigo(m.ean); } catch (e) { toast(e.message); return; }
  if (!p) { toast('Este código não está mais no Open Food Facts.'); return; }
  const nomes = { kcal: 'calorias', p: 'proteína', c: 'carboidrato', g: 'gordura' }, mud = Object.keys(nomes).filter(k => p[k] != null && Math.abs(p[k] - m[k]) >= 0.1).map(k => nomes[k] + ' de ' + fmt(m[k], 1) + ' para ' + fmt(p[k], 1));
  p.avisos.unshift(mud.length ? 'Mudou por 100 g: ' + mud.join(', ') + '.' : 'Os valores principais continuam iguais.');
  folhaNovoAlimento(id, Object.assign(p, { nome: m.nome, porcao: m.porcao || p.porcao }), aoSalvar);
}

/* --- gerador de cardápio pelos macros --- */
const GER = {
  protPrincipal: [['C0997F', 'Peito de frango grelhado', 80, 260], ['C0045F', 'Patinho grelhado', 80, 240], ['C0486E', 'Tilápia grelhada', 100, 300], ['C0039E', 'Atum em conserva', 60, 170], ['C0194F', 'Peito de frango cozido', 80, 260]],
  protLeve: [['C0010J', 'Ovo cozido', 50, 200, 50], ['C0022G', 'Iogurte natural desnatado', 100, 340], ['C0052G', 'Queijo minas frescal', 20, 80], ['C0036G', 'Leite desnatado', 150, 400], ['C0004J', 'Clara cozida', 60, 180, 30]],
  carbPrincipal: [['C0018A', 'Arroz branco', 60, 350], ['C0016A', 'Arroz integral', 60, 350], ['C0042B', 'Batata-doce cozida', 80, 450], ['C0053B', 'Mandioca cozida', 60, 350], ['C0834A', 'Macarrão cozido', 60, 350]],
  carbCafe: [['C0002A', 'Pão francês', 25, 150, 25], ['C0155A', 'Pão integral de forma', 25, 125, 25], ['C0024A', 'Aveia em flocos', 15, 90], ['C0906B', 'Tapioca', 30, 120], ['C0190A', 'Cuscuz de milho', 60, 300]],
  feijao: [['C0001T', 'Feijão carioca', 140], ['C0008T', 'Feijão preto', 140]],
  fruta: [['C0011C', 'Banana prata', 70], ['C0023C', 'Maçã', 130], ['C0044C', 'Mamão papaia', 150], ['C0020C', 'Laranja pera', 150]],
  verdura: [['C0009B', 'Alface', 40], ['C0035B', 'Tomate', 60], ['C0643B', 'Brócolis cozido', 80], ['C0509B', 'Cenoura cozida', 50]],
  gordura: [['C0002D', 'Azeite de oliva', 3, 20, 1], ['C0001C', 'Abacate', 30, 150], ['C0003U', 'Castanha-do-pará', 4, 8, 4], ['C0021T', 'Amendoim torrado', 10, 40], ['C0290T', 'Pasta de amendoim', 10, 40]],
  /* 1.8: para quem evita as carnes (e, na lista leve, também ovo e leite). O que a tabela não tiver sai da lista logo abaixo */
  protVegetal: [['C0170T', 'Proteína de soja', 60, 220], ['C0056T', 'Tofu', 80, 300], ['F172467', 'Tempeh', 60, 200], ['C0017T', 'Grão-de-bico cozido', 80, 250], ['C0256T', 'Lentilha cozida', 80, 250]],
  protVegLeve: [[FOODS.has('F2705405') ? 'F2705405' : 'C0043T', 'Bebida de soja', 200, 400], ['C0056T', 'Tofu', 50, 200]],
  /* low carb / keto / no carb */
  carbLow: [['C0042B', 'Batata-doce cozida', 40, 200], ['C0016A', 'Arroz integral', 40, 150], ['C0053B', 'Mandioca cozida', 40, 150]],
  frutaLow: [['C0029C', 'Morango', 100], ['C0044C', 'Mamão papaia', 100], ['C0023C', 'Maçã', 100]],
  protKeto: [['C0115F', 'Sobrecoxa assada c/ pele', 80, 260], ['C0460F', 'Picanha grelhada', 80, 240], ['C0297F', 'Contrafilé grelhado', 80, 240], ['C0461E', 'Sardinha frita', 60, 220], ['C0997F', 'Peito de frango grelhado', 80, 260], ['C0045F', 'Patinho grelhado', 80, 240]],
  ovoQueijo: [['C0015J', 'Ovo frito', 50, 200, 50], ['C0010J', 'Ovo cozido', 50, 200, 50], ['C0059G', 'Queijo muçarela', 20, 100], ['C0048G', 'Queijo coalho', 30, 120], ['C0064G', 'Queijo prato', 20, 100]],
  gordAnimal: [['C0006D', 'Manteiga', 5, 30, 1]],
  gordKeto: [['C0002D', 'Azeite de oliva', 3, 35, 1], ['C0006D', 'Manteiga', 5, 30, 1], ['C0001C', 'Abacate', 30, 200], ['C0003U', 'Castanha-do-pará', 4, 8, 4], ['C0009U', 'Nozes', 5, 40], ['C0006G', 'Cream cheese', 15, 60], ['C0010G', 'Creme de leite', 15, 60], ['C0013C', 'Coco (polpa)', 15, 60]],
  verdKeto: [['C0116B', 'Couve-flor cozida', 80], ['C0152B', 'Abobrinha cozida', 80], ['C0073B', 'Espinafre cozido', 60], ['C0643B', 'Brócolis cozido', 80], ['C0061B', 'Alface', 40], ['C0030B', 'Pepino', 60]]
};
/* listas de cada estilo (para o cardápio e para as preferências) */
const LISTAS_ESTILO = {
  padrao: ['protPrincipal', 'protLeve', 'carbPrincipal', 'carbCafe', 'feijao', 'fruta', 'verdura', 'gordura'],
  lowcarb: ['protPrincipal', 'protLeve', 'carbLow', 'feijao', 'frutaLow', 'verdKeto', 'gordura'],
  keto: ['protKeto', 'ovoQueijo', 'gordKeto', 'verdKeto'],
  nocarb: ['protKeto', 'ovoQueijo', 'gordAnimal']
};
function estiloAtual() { const m = calcMetas(); return m ? m.estilo : 'padrao'; } /* 1.8: já com as travas; a escolha guardada é S.perfil.estilo */
/* 1.6: alguns códigos da tabela foram juntados (c/ sal + s/ sal); troca pelos que ficaram */
Object.values(GER).forEach(l => l.forEach(x => { x[0] = ALIAS[x[0]] || x[0]; }));
['protVegetal', 'protVegLeve'].forEach(k => { GER[k] = GER[k].filter(x => FOODS.has(x[0])); });
/* 1.6: dieta econômica. Faixa de preço aproximada (preço comum de supermercado no Brasil, pelo que a porção entrega):
   1 = barato, 2 = médio, 3 = caro. O cardápio troca o caro pelo barato e a lista de compras mostra a faixa. */
const GER_ECON = {
  /* só carnes baratas e magras: sardinha, carne moída e sobrecoxa têm o dobro de gordura e, nas porções que a proteína pede, passam das calorias */
  protPrincipal: [['C0843F', 'Coxa de frango cozida (sem pele)', 80, 260], ['C0751F', 'Fígado bovino grelhado', 80, 120], ['C0670F', 'Músculo bovino cozido', 80, 220]],
  carbPrincipal: [['C0117B', 'Batata cozida', 100, 500], ['C0143A', 'Polenta (fubá cozido)', 100, 400]],
  verdura: [['C0033B', 'Repolho cru', 50], ['C0154B', 'Chuchu cozido', 80]],
  gordura: [['C0030D', 'Óleo de soja', 3, 20, 1]]
};
/* o caro → o barato que faz o mesmo papel na refeição */
const TROCA_ECON = {
  C0002D: ['C0030D', 'Óleo de soja', 3, 20, 1],
  /* amendoim tem proteína: com porção grande o cálculo o usa para bater a proteína e as calorias passam da meta */
  C0003U: ['C0021T', 'Amendoim torrado', 5, 15],
  C0009U: ['C0021T', 'Amendoim torrado', 5, 15],
  C0021T: ['C0021T', 'Amendoim torrado', 5, 15],
  C0045F: ['C0670F', 'Músculo bovino cozido', 80, 220],
  C0486E: ['C0843F', 'Coxa de frango cozida (sem pele)', 80, 260],
  C0460F: ['C0115F', 'Sobrecoxa assada c/ pele', 80, 260],
  C0297F: ['C0650F', 'Acém cozido', 80, 240],
  C0006G: ['C0010G', 'Creme de leite', 15, 60]
};
const CUSTO_BASE = {
  C0997F: 1, C0194F: 1, C0045F: 3, C0486E: 3, C0039E: 2, C0010J: 1, C0022G: 2, C0052G: 2, C0036G: 1, C0004J: 1,
  C0018A: 1, C0016A: 1, C0042B: 1, C0053B: 1, C0834A: 1, C0002A: 1, C0155A: 2, C0024A: 1, C0906B: 1, C0190A: 1,
  C0001T: 1, C0008T: 1, C0011C: 1, C0023C: 2, C0044C: 2, C0020C: 1, C0009B: 1, C0035B: 1, C0643B: 2, C0509B: 1,
  C0002D: 3, C0001C: 2, C0003U: 3, C0021T: 1, C0290T: 2, C0029C: 3, C0115F: 1, C0460F: 3, C0297F: 3, C0461E: 1,
  C0015J: 1, C0059G: 2, C0048G: 2, C0064G: 2, C0006D: 2, C0009U: 3, C0006G: 3, C0010G: 2, C0013C: 2,
  C0116B: 2, C0152B: 1, C0073B: 2, C0061B: 1, C0030B: 1,
  C0956F: 1, C0843F: 1, C0245F: 1, C0751F: 1, C0071E: 1, C0670F: 1, C0117B: 1, C0143A: 1, C0033B: 1, C0154B: 1, C0030D: 1, C0650F: 2,
  C0170T: 1, C0256T: 1, C0017T: 1, C0056T: 3, F172467: 3, C0043T: 2, F2705405: 2
};
Object.values(GER_ECON).forEach(l => l.forEach(x => { x[0] = ALIAS[x[0]] || x[0]; }));
const TROCA = {}; for (const k in TROCA_ECON) { const v = TROCA_ECON[k].slice(); v[0] = ALIAS[v[0]] || v[0]; TROCA[ALIAS[k] || k] = v; }
const CUSTO = {}; for (const k in CUSTO_BASE) CUSTO[ALIAS[k] || k] = CUSTO_BASE[k];
/* 1.8: evitar vale para o nome que a pessoa vê: "Peito de frango" cobre o grelhado e o cozido, "Alface" cobre as duas da tabela */
function evitado(id) { const n = nomeAlim(id); return semFigado(n) || (S.cfg.evitar || []).some(x => nomeAlim(x) === n); }
/* fígado tem vitamina A demais para o bebê: na gestação sai do cardápio sozinho */
const FIGADO = 'Fígado bovino';
function semFigado(nome) { const p = S.perfil; return nome === FIGADO && !!p && p.sexo === 'F' && p.gestacao === 'gestante'; }
function avisoFigado() {
  const p = S.perfil; if (!economico() || !p || p.sexo !== 'F' || estiloAtual() === 'keto' || estiloAtual() === 'nocarb') return '';
  if (semFigado(FIGADO)) return 'O fígado ficou de fora: na gestação, a quantidade de vitamina A dele pode fazer mal ao bebê.';
  return p.idade <= 50 && !evitado('C0751F') ? 'O econômico usa fígado de vez em quando. Se você está ou pode estar grávida, não coma fígado: a vitamina A dele pode fazer mal ao bebê. Marque a gestação em Eu › Perfil ou toque em “' + FIGADO + '” nas Preferências.' : '';
}
function custo(id) { return CUSTO[ALIAS[id] || id] || 0; } /* 0 = sem faixa conhecida */
function economico() { return !!S.cfg.economico; }
/* as listas do cardápio; no modo econômico ganham as opções baratas (no fim, para os índices continuarem valendo) */
function listasGer() {
  if (!economico()) return GER;
  const o = {}; for (const k in GER) o[k] = GER[k].concat(GER_ECON[k] || []); return o;
}
const COMUNS = new Set([].concat(...Object.values(GER), ...Object.values(GER_ECON)).map(x => x[0]));
const PARTE_REF = { cafe: 0.22, lanche1: 0.10, almoco: 0.30, lanche2: 0.13, jantar: 0.25, ceia: 0.08 };
function sortear(l) { return l[Math.floor(Math.random() * l.length)]; }
/* resolve gramas de 3 itens (proteína, carbo, gordura) para bater P/C/G-alvo da refeição, com limites */
function resolver3(itens, alvo) {
  const vars = itens.filter(i => i.var);
  const fixos = itens.filter(i => !i.var);
  const resto = { p: alvo.p, c: alvo.c, g: alvo.g };
  fixos.forEach(i => { const f = alimento(i.f); resto.p -= f.p * i.g / 100; resto.c -= f.c * i.g / 100; resto.g -= f.g * i.g / 100; });
  /* mínimos quadrados com gradiente projetado: simples, estável e respeita min/max */
  const A = vars.map(i => { const f = alimento(i.f); return [f.p / 100, f.c / 100, f.g / 100]; });
  const b = [resto.p, resto.c, resto.g];
  const w = [1, 0.7, 1.6];
  let x = vars.map(i => (i.min + i.max) / 2);
  for (let it = 0; it < 4000; it++) {
    const r = [0, 0, 0];
    for (let k = 0; k < 3; k++) { let s = 0; vars.forEach((v, j) => s += A[j][k] * x[j]); r[k] = (s - b[k]) * w[k]; }
    let mudou = 0;
    vars.forEach((v, j) => {
      let gr = 0; for (let k = 0; k < 3; k++) gr += A[j][k] * r[k];
      const passo = 0.5 / (A[j][0] * A[j][0] + A[j][1] * A[j][1] + A[j][2] * A[j][2] + 1e-6);
      const nx = clamp(x[j] - gr * passo * 0.5, v.min, v.max); mudou += Math.abs(nx - x[j]); x[j] = nx;
    });
    if (mudou < 0.01) break;
  }
  vars.forEach((v, j) => { const st = v.passo || 5; v.g = Math.max(v.min, Math.round(x[j] / st) * st); });
  return itens.map(i => ({ f: i.f, g: i.g }));
}
/* os limites das listas foram pensados para um dia de ~2.200 kcal; aqui acompanham o tamanho da refeição (1 = porção da lista) */
let escalaGer = 1;
function itemVar(def) {
  const passo = def[4] || (def[3] <= 40 ? 1 : 5), e = escalaGer, uma = UMA_POR_DIA.has(def[0]);
  const min = e < 1 ? Math.max(passo, Math.round(def[2] * Math.max(0.4, e) / passo) * passo) : def[2];
  const max = e > 1 && !uma && passo < 30 ? Math.round(def[3] * Math.min(1.6, e) / passo) * passo : def[3]; /* ovo não passa de 4, nem clara de 6 */
  return { f: def[0], var: true, min, max, passo };
}
/* fruta e feijão: meia, uma ou uma e meia porção, conforme a refeição; o ajuste fino decide */
function itemFixo(def, g, mexe) {
  const q = g || def[2]; if (!mexe) return { f: def[0], g: q };
  return { f: def[0], g: escalaGer < 0.75 ? q / 2 : q, min: q / 2, max: escalaGer > 1.2 ? q * 2 : q * 1.5, passo: q / 2 };
}
/* 1.8: proteína vegetal de reserva, conforme o carboidrato que o estilo aguenta: na low carb só a que tem mais proteína que carbo; na keto só tofu */
function protVeg(est) {
  return est === 'nocarb' ? [] : GER.protVegetal.filter(x => { const f = alimento(x[0]); return est === 'padrao' || (est === 'keto' ? f.c < 3 : f.c < f.p); });
}
function montarRefeicaoEstilo(k, alvo, est) {
  const G = listasGer(), itens = pratoGer = [];
  const V = (...ls) => { const x = sortearPref(...ls); if (x) itens.push(itemVar(x)); };
  const F = (l, g) => { const x = sortearPref(l); if (x) itens.push(itemFixo(x, g, true)); };
  const verd = n => { G.verdKeto.filter(x => !evitado(x[0]) && (!economico() || custo(x[0]) <= 1)).sort(() => Math.random() - 0.5).slice(0, n).forEach(x => itens.push(itemFixo(x))); };
  const principal = k === 'almoco' || k === 'jantar';
  const ovos = G.ovoQueijo.slice(0, 2), queijos = G.ovoQueijo.slice(2), veg = protVeg(est);
  if (est === 'nocarb') {
    if (principal) { V(G.protKeto, ovos, queijos); V(G.gordAnimal); }
    else if (k === 'cafe') { V(ovos); V(queijos); V(G.gordAnimal); }
    else { V(queijos); V(ovos); }
  } else if (est === 'keto') {
    if (principal) { V(G.protKeto, veg.concat(ovos), queijos); V(G.gordKeto.slice(0, 3), G.gordKeto); verd(2); }
    else if (k === 'cafe') { V(ovos); V(queijos); V([G.gordKeto[2], G.gordKeto[5], G.gordKeto[6], G.gordKeto[1]], G.gordKeto); }
    else { V(queijos.concat(ovos.slice(1))); V([G.gordKeto[3], G.gordKeto[4], G.gordKeto[7]], G.gordKeto); }
  } else { /* low carb */
    if (principal) { V(G.protPrincipal, veg.concat([G.protLeve[0]]), G.protLeve); V(G.carbLow); V([G.gordura[0]], G.gordura); if (k === 'almoco') F(G.feijao, 70); verd(2); }
    else if (k === 'cafe') { V([G.protLeve[0], G.protLeve[2], G.protLeve[4]], G.protLeve, G.protVegLeve); F(G.frutaLow); V([G.gordura[1], G.gordura[2], G.gordura[4]], G.gordura); }
    else { V([G.protLeve[1], G.protLeve[2], G.protLeve[0]], G.protLeve, G.protVegLeve); if (k === 'lanche2' || k === 'lanche1') F(G.frutaLow); V([G.gordura[2], G.gordura[3], G.gordura[4]], G.gordura); }
  }
  if (principal && escalaGer > 1.5) { /* poucas refeições no dia: o prato principal ganha acompanhamentos em vez de porções impossíveis */
    if (est === 'nocarb') { V(ovos); V(queijos); }
    else if (est === 'keto') { V(ovos); V(queijos); V([G.gordKeto[4], G.gordKeto[7], G.gordKeto[3]], G.gordKeto); if (escalaGer > 2.2) V([G.gordKeto[2]], G.gordKeto); }
    else { V([G.protLeve[2], G.protLeve[0], G.protLeve[1]], G.protLeve); V([G.gordura[1], G.gordura[4]], G.gordura); F(G.frutaLow); if (escalaGer > 2.2) V([G.gordura[3], G.gordura[4]], G.gordura); if (k === 'jantar') F(G.feijao, 70); }
  }
  return { itens, res: resolver3(itens, alvo) };
}
/* sorteio com preferências: tira os alimentos marcados para evitar e dá preferência aos favoritos */
function sortearPref(...listas) { /* a primeira lista e, se nada dela servir, as reservas, na ordem */
  /* nada repetido no mesmo prato; castanha-do-pará e fígado, no máximo uma vez por dia (selênio e vitamina A) */
  const pode = x => !evitado(x[0]) && !pratoGer.some(i => i.f === x[0]) && !(usadosGer && UMA_POR_DIA.has(x[0]) && usadosGer.has(nomeAlim(x[0])));
  let l = []; for (const y of listas) if (y && !l.length) l = y.filter(pode);
  if (!l.length) return null;
  /* econômico: troca o caro pelo equivalente barato e fica com a faixa mais barata que sobrar */
  if (economico()) {
    const vistos = new Set();
    const trocada = l.map(x => TROCA[x[0]] || x).filter(x => pode(x) && !vistos.has(x[0]) && vistos.add(x[0]));
    if (trocada.length) l = trocada; /* se o barato está entre os evitados, fica com o original */
    const b1 = l.filter(x => custo(x[0]) === 1), b2 = l.filter(x => custo(x[0]) && custo(x[0]) <= 2);
    /* antes de repetir o barato pela 2ª vez no dia, usa um de preço médio (senão são 9 ovos por dia) */
    const nv = y => usadosGer ? y.filter(x => !usadosGer.has(nomeAlim(x[0]))) : y;
    l = [nv(b1), nv(b2), b1, b2, l].find(y => y.length);
  }
  if (usadosGer) {
    /* os raros saem da maioria dos sorteios, e nada se repete no dia enquanto houver outra opção */
    const fica = l.filter(x => !(Math.random() > (RARO[x[0]] || 1))); if (fica.length) l = fica;
    const nova = l.filter(x => !usadosGer.has(nomeAlim(x[0]))); if (nova.length) l = nova;
  }
  const favs = l.filter(x => S.favs.includes(x[0]) || (SIMPLES_DE.get(x[0]) && SIMPLES_DE.get(x[0]).ids.some(id => S.favs.includes(id))));
  const x = favs.length && Math.random() < 0.7 ? sortear(favs) : sortear(l);
  if (usadosGer) usadosGer.add(nomeAlim(x[0]));
  return x;
}
let usadosGer = null, pratoGer = []; /* nomes já sorteados no dia e itens da refeição em montagem */
const RARO = {}; [['C0751F', 0.2], ['C0003U', 0.25]].forEach(([id, chance]) => { RARO[ALIAS[id] || id] = chance; }); /* fração dos sorteios em que o alimento entra */
const UMA_POR_DIA = new Set(Object.keys(RARO));
function montarRefeicao(k, alvo) {
  const est = estiloAtual();
  if (est !== 'padrao') return montarRefeicaoEstilo(k, alvo, est);
  const G = listasGer(), itens = pratoGer = [];
  const V = (...ls) => { const x = sortearPref(...ls); if (x) itens.push(itemVar(x)); };
  const F = (l, r) => { const x = sortearPref(l, r); if (x) itens.push(itemFixo(x, 0, true)); };
  const leve = [G.protLeve[0], G.protLeve[2], G.protLeve[1], G.protLeve[3]];
  if (k === 'almoco' || k === 'jantar') {
    V(G.protPrincipal, protVeg(est).concat([G.protLeve[0]]), leve);
    V(k === 'almoco' ? G.carbPrincipal.slice(0, 2) : G.carbPrincipal, G.carbPrincipal);
    V([G.gordura[0]], G.gordura);
    if (k === 'almoco') F(G.feijao);
    G.verdura.filter(x => !evitado(x[0]) && (!economico() || custo(x[0]) <= 1)).sort(() => Math.random() - 0.5).slice(0, 2).forEach(x => itens.push(itemFixo(x)));
    if (escalaGer > 1.5) { /* poucas refeições no dia: acompanhamentos em vez de porções impossíveis */
      F(G.fruta); V([G.protLeve[1], G.protLeve[3]], leve); V([G.gordura[4], G.gordura[3], G.gordura[1]], G.gordura);
      if (escalaGer > 2.2) V([G.carbCafe[2], G.carbCafe[0]], G.carbCafe);
      if (k === 'jantar') F(G.feijao);
    }
  } else if (k === 'cafe') {
    V([G.protLeve[0], G.protLeve[2], G.protLeve[1], G.protLeve[4]], leve, G.protVegLeve); V(G.carbCafe); F(G.fruta); V([G.gordura[1], G.gordura[4], G.gordura[2]], G.gordura);
  } else if (k === 'ceia') {
    V([G.protLeve[1], G.protLeve[3], G.protLeve[0], G.protLeve[4]], leve, G.protVegLeve); V([G.carbCafe[2]], G.carbCafe); V([G.gordura[2], G.gordura[3]], G.gordura);
  } else {
    V([G.protLeve[1], G.protLeve[3], G.protLeve[0]], leve, G.protVegLeve); V([G.carbCafe[2], G.carbCafe[0], G.carbCafe[3]], G.carbCafe); F(G.fruta); V([G.gordura[2], G.gordura[3], G.gordura[4]], G.gordura);
  }
  return { itens, res: resolver3(itens, alvo) };
}
function gerarCardapio(m) {
  m = m || metaDia(dataSel); if (!m) return null;
  const refs = refAtivas(); const soma = refs.reduce((s, k) => s + PARTE_REF[k], 0);
  const plano = {}, alvos = {}, modelos = {}; usadosGer = new Set();
  /* A TBCA calcula as kcal de cada alimento com fatores próprios, que dão ~3% a mais que 4/4/9.
     Para fechar as CALORIAS, mantemos a proteína e encolhemos carbo e gordura na proporção certa. */
  const alvoDia = { p: m.prot, c: m.carb, g: m.gord };
  refs.forEach(k => { const f = PARTE_REF[k] / soma; alvos[k] = { p: alvoDia.p * f, c: alvoDia.c * f, g: alvoDia.g * f }; escalaGer = m.kcal * f / (2200 * PARTE_REF[k]); plano[k] = montarRefeicao(k, alvos[k]); modelos[k] = plano[k].itens; plano[k] = plano[k].res; });
  for (let volta = 0; volta < 6; volta++) {
    const tot = somar([].concat(...refs.map(k => plano[k])));
    const atw = tot.p * 4 + tot.c * 4 + tot.g * 9; const razao = atw > 0 ? tot.kcal / atw : 1;
    const resto = m.kcal / razao - alvoDia.p * 4; const base = m.carb * 4 + m.gord * 9;
    const fat = base > 0 ? clamp(resto / base, 0.8, 1.05) : 1;
    alvoDia.c = m.carb * fat; alvoDia.g = m.gord * fat;
    /* keto/no carb: o carbo é um TETO; o que os alimentos não trazem de carbo vira gordura, para fechar as calorias */
    if ((m.estilo === 'keto' || m.estilo === 'nocarb') && tot.c < alvoDia.c) { alvoDia.g += (alvoDia.c - tot.c) * 4 / 9; alvoDia.c = tot.c; }
    const falta = { p: alvoDia.p - tot.p, c: alvoDia.c - tot.c, g: alvoDia.g - tot.g };
    if (Math.abs(falta.p) < 4 && Math.abs(falta.c) < 6 && Math.abs(falta.g) < 3 && Math.abs(tot.kcal - m.kcal) < 40) break;
    refs.forEach(k => {
      const f = PARTE_REF[k] / soma;
      alvos[k] = { p: Math.max(0, alvos[k].p + falta.p * f), c: Math.max(0, alvos[k].c + falta.c * f), g: Math.max(0, alvos[k].g + falta.g * f) };
      plano[k] = resolver3(modelos[k], alvos[k]);
    });
  }
  usadosGer = null; pratoGer = []; escalaGer = 1;
  return ajusteFino(plano, modelos, m, refs, soma);
}
/* depois do cálculo por refeição, mexe um passo de cada vez (meia fatia, 5 g de arroz, 1 ovo) olhando o DIA inteiro:
   calorias primeiro, proteína em seguida, carbo e gordura depois; e sem descaracterizar a divisão entre as refeições */
function ajusteFino(plano, modelos, m, refs, soma) {
  const L = []; const t = [0, 0, 0, 0], tr = {};
  refs.forEach(k => { tr[k] = 0; plano[k].forEach((it, i) => {
    const f = alimento(it.f), md = modelos[k][i]; const v = [f.kcal / 100, f.p / 100, f.c / 100, f.g / 100];
    v.forEach((x, j) => { t[j] += x * it.g; }); tr[k] += v[0] * it.g;
    if (md.passo) L.push({ it, k, v, min: md.min, max: md.max, passo: md.passo });
  }); });
  const teto = m.estilo !== 'padrao', q = x => x * x;
  const custoDia = (t, tr) => {
    const dp = (t[1] - m.prot) / m.prot, dc = (t[2] - m.carb) / Math.max(m.carb, 80), dg = (t[3] - m.gord) / Math.max(m.gord, 30);
    let c = 4 * q((t[0] - m.kcal) / m.kcal) + (dp < 0 ? 1.5 : 0.4) * q(dp) + (teto ? (dc > 0 ? 2 : 0) : 0.3) * q(dc) + 0.3 * q(dg);
    refs.forEach(k => { const a = m.kcal * PARTE_REF[k] / soma; c += 0.02 * q((tr[k] - a) / a); });
    return c;
  };
  const cabe = (o, d) => o.it.g + d >= o.min - 1e-6 && o.it.g + d <= o.max + 1e-6;
  const mov = (o, d, s) => { for (let j = 0; j < 4; j++) t[j] += o.v[j] * d * s; tr[o.k] += o.v[0] * d * s; };
  let atual = custoDia(t, tr);
  for (let volta = 0; volta < 300; volta++) {
    let melhor = atual - 1e-7, ac = null;
    for (let a = 0; a < L.length; a++) for (const sa of [1, -1]) {
      const da = sa * L[a].passo; if (!cabe(L[a], da)) continue;
      mov(L[a], da, 1);
      let c = custoDia(t, tr); if (c < melhor) { melhor = c; ac = [[a, da]]; }
      /* troca: sobe um e desce outro, para sair de onde um passo só não resolve */
      for (let b = a + 1; b < L.length; b++) { const db = -sa * L[b].passo; if (!cabe(L[b], db)) continue; mov(L[b], db, 1); c = custoDia(t, tr); if (c < melhor) { melhor = c; ac = [[a, da], [b, db]]; } mov(L[b], db, -1); }
      mov(L[a], da, -1);
    }
    if (!ac) break;
    ac.forEach(([i, d]) => { mov(L[i], d, 1); L[i].it.g = Math.round((L[i].it.g + d) * 10) / 10; }); atual = melhor;
  }
  return plano;
}
function folhaCardapio() {
  const m = metaDia(dataSel); if (!m) { ACOES.editarPerfil(); return; }
  let plano = gerarCardapio(m);
  const listaPrefs = () => {
    const l = [], vistos = new Set(), G = listasGer(), est = estiloAtual(), listas = LISTAS_ESTILO[est].map(nm => G[nm]);
    /* as proteínas vegetais só aparecem para quem evita todas as carnes da lista, que é quando o cardápio as usa */
    const tudoFora = y => y.every(x => evitado(x[0]));
    if (tudoFora(listas[0])) listas.push(protVeg(est));
    if ((est === 'padrao' || est === 'lowcarb') && tudoFora(G.protLeve)) listas.push(G.protVegLeve);
    listas.forEach(y => y.forEach(x => { const n = nomeAlim(x[0]); if (!vistos.has(n) && !semFigado(n)) { vistos.add(n); l.push(x); } }));
    return l;
  };
  const fl = abrirFolha('<h2>Montar cardápio</h2><p class="mini" style="margin:4px 0 10px">As quantidades já batem com a sua meta' + (m.plantao ? ' <b>de dia de plantão</b>' : '') + (m.estilo !== 'padrao' ? ', no estilo <b>' + ESTILOS[m.estilo].nome.toLowerCase() + '</b>' : '') + '. Depois dá para trocar qualquer alimento.</p>' +
    '<div class="chips" style="margin-bottom:6px"><button class="chip" id="cardEcon">💰 Econômico</button></div><p class="mini" id="cardEconT" style="margin:0 0 10px"></p><div id="cardFig"></div>' +
    '<details class="di-outras" style="margin-top:0"><summary><span>Preferências: <span id="cardEvN"></span></span></summary><p class="mini" style="margin:6px 0">Toque para <b>evitar</b> um alimento. Quem evita todas as carnes recebe ' + { padrao: 'soja, tofu, grão-de-bico, lentilha ou ovo', lowcarb: 'soja, tofu ou ovo', keto: 'tofu ou ovo', nocarb: 'ovo ou queijo' }[m.estilo] + ' no lugar. Seus ★ favoritos aparecem com mais frequência.</p><div class="chips" id="cardEv"></div></details>' +
    '<div id="cardBody"></div><div class="grade2" style="margin-top:12px"><button class="btn" id="cardOutro">Gerar outro</button><button class="btn pri" id="cardUsar">Usar neste dia</button></div>' +
    '<button class="btn bloco" style="margin-top:8px" id="cardSemana">Usar nos próximos 7 dias</button><p class="mini" style="margin:6px 0 0;text-align:center">Cada dia ganha um cardápio diferente.</p>', el => {
    const prefs = () => {
      const nEv = new Set((S.cfg.evitar || []).map(nomeAlim)).size, fig = avisoFigado();
      $('#cardFig', el).innerHTML = fig ? '<div class="aviso" style="margin-bottom:10px">' + esc(fig) + '</div>' : '';
      $('#cardEv', el).innerHTML = listaPrefs().map(x => '<button class="chip' + (evitado(x[0]) ? ' riscado' : '') + '" data-ev="' + x[0] + '">' + (S.favs.includes(x[0]) ? '★ ' : '') + esc(nomeAlim(x[0])) + '</button>').join('');
      $('#cardEvN', el).textContent = nEv ? nEv + (nEv === 1 ? ' evitado' : ' evitados') : 'nenhum alimento evitado';
    };
    const desenhar = () => {
      const todos = []; let h = '';
      refAtivas().forEach(k => {
        const s = somar(plano[k]); todos.push(...plano[k]);
        h += '<div class="cartao" style="margin-bottom:8px"><div class="cab" style="margin-bottom:4px"><h3>' + REFEICOES[k] + '</h3><span class="mini" style="margin-left:auto">' + fmt(s.kcal) + ' kcal</span></div>' + plano[k].map(it => '<div class="mini" style="color:var(--txt)">' + fmt(it.g) + ' g · ' + esc(nomeAlim(it.f)) + medidaTexto(it.f, it.g) + '</div>').join('') + '</div>';
      });
      const t = somar(todos), nRef = refAtivas().length, av = [];
      /* 1.8: quando não dá para fechar a conta em porções razoáveis, a tela diz quanto falta */
      if (Math.abs(t.kcal / m.kcal - 1) > 0.05) av.push('Com ' + (nRef === 1 ? '1 refeição' : nRef + ' refeições') + ' por dia, este cardápio ' + (t.kcal < m.kcal ? 'fica ' + fmt(m.kcal - t.kcal) + ' kcal abaixo' : 'passa ' + fmt(t.kcal - m.kcal) + ' kcal') + ' da meta em porções razoáveis. Ajuste as refeições ativas em Eu › Ajustes.');
      if (t.p < m.prot * 0.85) av.push('Faltam ' + fmt(m.prot - t.p) + ' g de proteína para a meta: ' + ((S.cfg.evitar || []).length ? 'com os alimentos que você evita' : 'com estas refeições') + ', fica difícil chegar lá só com comida.');
      h = '<div class="grade4" style="margin-bottom:10px">' + [['kcal', t.kcal, m.kcal], ['Prot', t.p, m.prot], ['Carb', t.c, m.carb], ['Gord', t.g, m.gord]].map(x => '<div class="cartao" style="padding:8px;margin:0;text-align:center"><div class="num" style="font-size:19px">' + fmt(x[1]) + '</div><div class="mini">' + x[0] + ' · meta ' + fmt(x[2]) + '</div></div>').join('') + '</div>' + (av.length ? '<div class="aviso" style="margin-bottom:10px">' + av.join('<br>') + '</div>' : '') + h;
      $('#cardBody', el).innerHTML = h;
    };
    const econ = () => { $('#cardEcon', el).classList.toggle('on', economico()); $('#cardEconT', el).textContent = economico() ? 'Ligado: troca os itens caros por frango, ovo, ' + (semFigado(FIGADO) ? '' : 'fígado, ') + 'músculo, arroz, feijão, batata, banana e óleo de soja, sem sair da meta.' : 'Achou caro? Ligue para o cardápio usar alimentos baratos.'; };
    prefs(); desenhar(); econ();
    $('#cardEcon', el).onclick = () => { S.cfg.economico = !economico(); salvar(); econ(); plano = gerarCardapio(m); prefs(); desenhar(); };
    $('#cardEv', el).onclick = e => {
      const b = e.target.closest('[data-ev]'); if (!b) return; const id = b.dataset.ev; const ev = S.cfg.evitar || (S.cfg.evitar = []);
      if (evitado(id)) S.cfg.evitar = ev.filter(x => nomeAlim(x) !== nomeAlim(id)); else ev.push(id); salvar(); prefs(); plano = gerarCardapio(m); desenhar();
    };
    $('#cardOutro', el).onclick = () => { plano = gerarCardapio(m); desenhar(); };
    $('#cardUsar', el).onclick = async () => {
      const d = dia(dataSel, true);
      const tem = Object.keys(d.ref).some(k => d.ref[k].length);
      const resta = temRespondida(dataSel), sai = !resta || refsPendentes(dataSel).length > 0;
      if (tem && !(await confirmar(resta ? (sai ? 'Trocar o que falta comer hoje por este cardápio?' : 'Usar este cardápio no resto do dia?') + ' O que você já respondeu fica como está.' : 'Este dia já tem refeições. Substituir por este cardápio?', sai ? 'Substituir' : 'Usar'))) return;
      const volta = guardaDia(dataSel); trocarPlano(dataSel, plano); salvar(); fecharFolha(fl); render(); toast(dataSel > hojeISO() ? 'Cardápio planejado para ' + rotuloDia(dataSel).toLowerCase() + '.' : 'Cardápio aplicado. Marque ✓ em cada alimento quando comer.', volta);
    };
    /* a semana: o primeiro dia usa o cardápio da tela; os outros ganham um novo cada (respeitando plantão/folga) */
    $('#cardSemana', el).onclick = async () => {
      const dias = []; for (let i = 0; i < 7; i++) dias.push(addDias(dataSel, i));
      const cheio = x => { const dd = dia(x); return !!dd && Object.keys(dd.ref).some(k => dd.ref[k].length); }, ocupados = dias.filter(cheio), livres = 7 - ocupados.length;
      let tudo = false;
      if (ocupados.length) {
        const r = await escolher(livres ? ocupados.length + ' dos 7 dias já ' + (ocupados.length === 1 ? 'tem' : 'têm') + ' refeições. O que fazer com ' + (ocupados.length === 1 ? 'ele' : 'eles') + '?' : 'Os 7 dias já têm refeições.',
          (livres ? [['livres', livres === 1 ? 'Preencher só o dia vazio' : 'Preencher só os ' + livres + ' dias vazios', 'pri']] : []).concat([['tudo', 'Trocar o que ainda não foi comido', livres ? '' : 'pri'], ['', 'Cancelar', 'fant']]));
        if (!r) return; tudo = r === 'tudo';
      }
      const volta = guardaDias(dias); let n = 0;
      dias.forEach(x => {
        const c = cheio(x); if (c && (!tudo || !(refsPendentes(x).length || temRespondida(x)))) return; /* dia todo respondido fica como está */
        const p = x === dataSel ? plano : gerarCardapio(metaDia(x)); if (!p) return;
        trocarPlano(x, p, true); n++;
      });
      if (!n) { toast('Nada para trocar: esses dias já foram respondidos.'); return; }
      salvar(); fecharFolha(fl); render(); toast(n + (n === 1 ? ' dia planejado.' : ' dias planejados.') + ' A lista de compras está em Mais.', volta);
    };
  });
}

/* ===================== TREINO: divisões ===================== */
const GRUPOS = { peito: 'Peito', costas: 'Costas', ombros: 'Ombros', trapezio: 'Trapézio', biceps: 'Bíceps', triceps: 'Tríceps', quadriceps: 'Quadríceps', posterior: 'Posterior de coxa', gluteos: 'Glúteos', adutores: 'Adutores', panturrilha: 'Panturrilha', abdomen: 'Abdômen', lombar: 'Lombar', antebraco: 'Antebraço', mobilidade: 'Mobilidade', pescoco: 'Pescoço' };
const D = {
  FB_A: ['Full body A', [['quadriceps', 1], ['peito', 1], ['costas', 1], ['posterior', 1], ['ombros', 1], ['biceps', 1], ['abdomen', 1]]],
  FB_B: ['Full body B', [['posterior', 1], ['costas', 1], ['peito', 1], ['quadriceps', 1], ['ombros', 1], ['triceps', 1], ['abdomen', 1]]],
  FB_C: ['Full body C', [['quadriceps', 1], ['peito', 1], ['costas', 1], ['gluteos', 1], ['ombros', 1], ['biceps', 1], ['triceps', 1], ['panturrilha', 1]]],
  PUSH: ['Peito, ombros e tríceps', [['peito', 3], ['ombros', 2], ['triceps', 2]]],
  PULL: ['Costas, bíceps e trapézio', [['costas', 4], ['trapezio', 1], ['biceps', 2], ['abdomen', 1]]],
  LEGS: ['Pernas completas', [['quadriceps', 3], ['posterior', 2], ['gluteos', 1], ['panturrilha', 1], ['abdomen', 1]]],
  LEGS_Q: ['Pernas · foco quadríceps', [['quadriceps', 4], ['posterior', 1], ['panturrilha', 2], ['abdomen', 1]]],
  LEGS_P: ['Pernas · foco posterior e glúteo', [['posterior', 3], ['gluteos', 2], ['adutores', 1], ['quadriceps', 1], ['panturrilha', 1]]],
  SUP: ['Superior', [['peito', 2], ['costas', 2], ['ombros', 1], ['biceps', 1], ['triceps', 1]]],
  INF: ['Inferior', [['quadriceps', 2], ['posterior', 2], ['gluteos', 1], ['panturrilha', 1], ['abdomen', 1]]],
  PEITO_TRI: ['Peito e tríceps', [['peito', 4], ['triceps', 3]]],
  COSTAS_BI: ['Costas e bíceps', [['costas', 4], ['biceps', 3], ['antebraco', 1]]],
  OMBRO_ABD: ['Ombros e abdômen', [['ombros', 4], ['trapezio', 1], ['abdomen', 3]]],
  PEITO: ['Peito', [['peito', 5], ['abdomen', 2]]],
  COSTAS: ['Costas', [['costas', 5], ['lombar', 1], ['trapezio', 1]]],
  OMBROS: ['Ombros', [['ombros', 5], ['trapezio', 1], ['abdomen', 1]]],
  BRACOS: ['Braços', [['biceps', 3], ['triceps', 3], ['antebraco', 1]]],
  GLU_QUAD: ['Glúteos e quadríceps', [['gluteos', 2], ['quadriceps', 3], ['posterior', 1], ['panturrilha', 1], ['abdomen', 1]]],
  GLU_POST: ['Glúteos e posterior', [['gluteos', 3], ['posterior', 2], ['adutores', 1], ['panturrilha', 1], ['abdomen', 1]]],
  SUP_LEVE: ['Superior', [['costas', 2], ['ombros', 2], ['peito', 1], ['biceps', 1], ['triceps', 1], ['abdomen', 1]]],
  SUP_GLU: ['Superior + glúteos', [['costas', 2], ['ombros', 2], ['peito', 1], ['triceps', 1], ['gluteos', 2]]],
  FB_GA: ['Full body · glúteos e quadríceps', [['gluteos', 2], ['quadriceps', 1], ['posterior', 1], ['costas', 1], ['ombros', 1], ['peito', 1], ['abdomen', 1]]],
  INF_LEVE: ['Glúteos e pernas (leve)', [['gluteos', 2], ['quadriceps', 1], ['posterior', 1], ['panturrilha', 1], ['abdomen', 1]]],
  FB_GB: ['Full body · glúteos e posterior', [['gluteos', 2], ['posterior', 2], ['quadriceps', 1], ['costas', 1], ['ombros', 1], ['triceps', 1], ['panturrilha', 1]]],
  ATIVO: ['Cardio, core e mobilidade', [['abdomen', 3], ['lombar', 1], ['mobilidade', 4]], true],
  MOB: ['Mobilidade + cardio leve', [['mobilidade', 6]], true]
};
const DIVISOES = {
  FB: { nome: 'Full body (corpo todo)', seq: ['FB_A', 'FB_B', 'FB_C'], desc: 'Todos os grupos em cada treino. Ótimo para 3x ou dia sim, dia não, e para quem está começando.' },
  ABC: { nome: 'ABC · empurrar, puxar, pernas', seq: ['PUSH', 'PULL', 'LEGS'], desc: 'Cada grupo 1x a cada 3 treinos. Clássico de academia.' },
  AB: { nome: 'AB · superior e inferior', seq: ['SUP', 'INF'], desc: 'Cada grupo 2x por semana com 4 treinos.' },
  ABCD: { nome: 'ABCD', seq: ['PEITO_TRI', 'COSTAS_BI', 'LEGS', 'OMBRO_ABD'], desc: 'Peito/tríceps, costas/bíceps, pernas, ombros/abdômen.' },
  ABCDE: { nome: 'ABCDE · um grupo por dia', seq: ['PEITO', 'COSTAS', 'LEGS', 'OMBROS', 'BRACOS'], desc: 'Volume alto por grupo, cada um 1x por semana.' },
  PPLUL: { nome: 'Empurrar · Puxar · Pernas + Superior · Inferior', seq: ['PUSH', 'PULL', 'LEGS', 'SUP', 'INF'], desc: 'Cada grupo ~2x por semana em 5 treinos.' },
  PPL2: { nome: 'Empurrar · Puxar · Pernas ×2', seq: ['PUSH', 'PULL', 'LEGS_Q', 'PUSH', 'PULL', 'LEGS_P'], desc: 'Cada grupo 2x por semana, exercícios diferentes na 2ª passagem.' },
  ABC2: { nome: 'ABC ×2 (ABCABC)', seq: ['PEITO_TRI', 'COSTAS_BI', 'LEGS', 'PEITO_TRI', 'COSTAS_BI', 'LEGS'], desc: 'Repete o ABC com variação de exercícios.' },
  PPL2G: { nome: 'Empurrar · Puxar · Pernas ×2 + dia ativo', seq: ['PUSH', 'PULL', 'LEGS_Q', 'PUSH', 'PULL', 'LEGS_P', 'ATIVO'], desc: '6 treinos de força e 1 dia leve de cardio, core e mobilidade.' },
  GFFB: { nome: 'Full body com ênfase em pernas', seq: ['FB_GA', 'FB_GB', 'FB_GA'], enf: 'inf', desc: 'Corpo todo em cada treino, mas com glúteos em todos e mais pernas que braços.' },
  GF3: { nome: 'Inferior · Superior · Inferior', seq: ['GLU_QUAD', 'SUP_GLU', 'GLU_POST'], enf: 'inf', desc: 'Pernas 2x e glúteos 3x por semana; parte de cima 1x.' },
  GF4: { nome: 'Pernas 2x + Superior 2x (glúteo 3x)', seq: ['GLU_QUAD', 'SUP_LEVE', 'GLU_POST', 'SUP_GLU'], enf: 'inf', desc: 'Dois dias de pernas (um de quadríceps, um de posterior), dois de cima, e glúteo em três deles.' },
  GF5: { nome: 'Pernas 3x + Superior 2x', seq: ['GLU_QUAD', 'SUP_LEVE', 'GLU_POST', 'SUP_LEVE', 'INF_LEVE'], enf: 'inf', desc: 'Três dias de pernas e glúteos (o 3º mais leve), dois de parte de cima.' },
  GF6: { nome: 'Pernas 3x + Superior 3x', seq: ['GLU_QUAD', 'SUP_LEVE', 'GLU_POST', 'SUP_LEVE', 'INF_LEVE', 'SUP_LEVE'], enf: 'inf', desc: 'Alterna pernas e parte de cima; glúteo nos 3 dias de perna.' },
  GF7: { nome: 'Pernas 3x + Superior 3x + dia ativo', seq: ['GLU_QUAD', 'SUP_LEVE', 'GLU_POST', 'SUP_LEVE', 'INF_LEVE', 'SUP_LEVE', 'ATIVO'], enf: 'inf', desc: 'Igual ao de 6x, mais um dia leve de cardio, core e mobilidade.' },
  ABCDE2: { nome: 'ABCDE + 2 dias ativos', seq: ['PEITO', 'COSTAS', 'LEGS', 'OMBROS', 'BRACOS', 'ATIVO', 'MOB'], desc: '5 treinos de força e 2 dias de recuperação ativa.' }
};
const FREQS = {
  '3x': { nome: '3x por semana', dias: [1, 3, 5], div: ['FB', 'ABC', 'GF3', 'GFFB'] },
  alt: { nome: 'Dia sim, dia não', alt: true, div: ['ABC', 'FB', 'AB', 'GF3', 'GFFB'] },
  '4x': { nome: '4x por semana', dias: [1, 2, 4, 5], div: ['AB', 'ABCD', 'GF4'] },
  '5x': { nome: '5x por semana', dias: [1, 2, 3, 4, 5], div: ['PPLUL', 'ABCDE', 'GF5'] },
  '6x': { nome: '6x por semana', dias: [1, 2, 3, 4, 5, 6], div: ['PPL2', 'ABC2', 'GF6'] },
  '7x': { nome: 'Todos os dias (7x)', dias: [0, 1, 2, 3, 4, 5, 6], div: ['PPL2G', 'ABCDE2', 'GF7'] }
};
/* 1.9.1: a ênfase saiu da tela. Os grupos em foco (até 2) decidem a divisão da semana: só parte de cima, só pernas ou os dois (equilibrado) */
const FOCO_INF = ['gluteos', 'quadriceps', 'posterior', 'panturrilha'], FOCO_SUP = ['peito', 'costas', 'ombros', 'biceps', 'triceps', 'trapezio', 'antebraco'];
function enfDoFoco(foco) { const i = (foco || []).some(g => FOCO_INF.includes(g)), s = (foco || []).some(g => FOCO_SUP.includes(g)); return i && !s ? 'inf' : s && !i ? 'sup' : 'eq'; }
/* na parte de cima, primeiro as divisões com mais dias dela e, entre essas, as que repetem o grupo na semana */
const PREF_SUP = ['ABC', 'ABCD', 'PPLUL', 'PPL2', 'PPL2G', 'ABCDE', 'ABC2', 'ABCDE2', 'AB', 'FB'];
function divDoFoco(freq, foco, atual) { const l = divsPara(freq, enfDoFoco(foco)); return l.includes(atual) ? atual : l[0]; }
function divsPara(freq, enf) {
  const l = FREQS[freq].div;
  if (enf === 'inf') return l.filter(k => DIVISOES[k].enf === 'inf');
  const r = l.filter(k => DIVISOES[k].enf !== 'inf');
  return enf === 'sup' ? r.slice().sort((a, b) => PREF_SUP.indexOf(a) - PREF_SUP.indexOf(b)) : r;
};
const OBJ_TREINO = {
  /* met pela tabela de exercícios do app (Compendium 2024): 8 a 15 repetições com descanso = 3,5; treino pesado = 6 */
  hip: { nome: 'Hipertrofia', comp: [4, '8–10', 90], iso: [3, '10–12', 60], met: 3.5 },
  forca: { nome: 'Força', comp: [5, '4–6', 150], iso: [3, '8–10', 90], met: 6.0 },
  emag: { nome: 'Emagrecimento / condicionamento', comp: [3, '10–12', 60], iso: [3, '12–15', 45], met: 3.5 },
  resist: { nome: 'Resistência muscular', comp: [3, '15–20', 45], iso: [2, '15–20', 30], met: 3.5 }
};
const EQUIP_TREINO = ['Barra', 'Barra W', 'Halteres', 'Máquina', 'Cabo/polia', 'Kettlebell', 'Elástico', 'Peso corporal', 'Bola suíça', 'Outros', 'Nenhum'];
const PRESETS_EQUIP = {
  completa: ['Barra', 'Barra W', 'Halteres', 'Máquina', 'Cabo/polia', 'Kettlebell', 'Elástico', 'Peso corporal', 'Bola suíça', 'Outros', 'Nenhum'],
  basica: ['Barra', 'Halteres', 'Peso corporal', 'Nenhum', 'Elástico'],
  casa: ['Halteres', 'Elástico', 'Peso corporal', 'Nenhum', 'Kettlebell']
};
const NOME_LOCAL = { completa: 'Academia completa', basica: 'Academia simples', casa: 'Em casa' };
function localDe(equip) { return Object.keys(PRESETS_EQUIP).find(k => mesmos(PRESETS_EQUIP[k], equip)); }
function prescrever(e, obj) {
  const o = OBJ_TREINO[obj] || OBJ_TREINO.hip;
  if (e.grupo === 'mobilidade' || e.tipo === 'Alongamento/Mobilidade') return { s: 1, r: '30–45 s', d: 15 };
  if (e.grupo === 'abdomen') return /Plank|Bridge|Pallof|Dead Bug/.test(e.en) ? { s: 3, r: '30–45 s', d: 45 } : { s: 3, r: '12–20', d: 45 };
  if (e.grupo === 'panturrilha') return { s: 4, r: '10–15', d: 45 };
  const x = e.mec === 'Multiarticular' ? o.comp : o.iso;
  /* mulheres costumam se recuperar mais rápido entre séries: descanso ~20% menor (mín. 30 s) */
  return { s: x[0], r: x[1], d: descansoAjustado(x[2]) };
}
function descansoAjustado(d) { return S.perfil && S.perfil.sexo === 'F' ? Math.max(30, Math.round(d * 0.8 / 15) * 15) : d; }
function poolGrupo(g, equip) {
  const ok = e => e && (equip.includes(e.equip));
  let l = (EX_CUR[g] || []).map(id => EXS.get(id)).filter(ok);
  if (l.length < 3) {
    const extra = []; EXS.forEach(e => { if (e.grupo === g && ok(e) && (e.tipo === 'Musculação' || (g === 'mobilidade' && e.tipo === 'Alongamento/Mobilidade')) && !l.includes(e)) extra.push(e); });
    l = l.concat(extra.slice(0, 10));
  }
  if (!l.length) l = (EX_CUR[g] || []).map(id => EXS.get(id)).filter(Boolean);
  return l;
}
/* 1.8: "Trocar exercícios" troca mesmo os exercícios. Multiarticular troca com multiarticular e isolador com isolador, cada um
   no seu lugar da lista: o treino muda sem abrir com crossover nem com cadeira extensora. giro 0 = a lista original */
function ehIsolador(e) { return e.mec !== 'Multiarticular' || /^(crucifixo|crossover|voador|coice|face pull)/i.test(e.nome); } /* a tabela chama alguns destes de multiarticular */
function girarLista(l, giro) {
  if (!giro) return l;
  const por = [false, true].map(x => l.filter(e => ehIsolador(e) === x)), vez = [0, 0];
  return l.map(e => { const k = ehIsolador(e) ? 1 : 0, p = por[k]; return p[(vez[k]++ + giro * (p.length > 4 ? 2 : 1)) % p.length]; });
}
function gerarPlano(cfg) {
  const div = DIVISOES[cfg.div]; const uso = {};
  const seq = div.seq.map(k => {
    const [nome, blocos, leve] = D[k]; const usados = new Set(); const ex = [];
    blocos.forEach(([g, n]) => {
      const pool = girarLista(poolGrupo(g, cfg.equip), cfg.giro || 0); if (!pool.length) return;
      let off = uso[g] || 0, tent = 0, add = 0;
      while (add < n && tent < pool.length * 2) {
        const e = pool[(off + tent) % pool.length]; tent++;
        if (usados.has(e.id)) continue;
        usados.add(e.id); ex.push(Object.assign({ id: e.id }, prescrever(e, cfg.obj))); add++;
      }
      uso[g] = (off + tent) % Math.max(1, pool.length);
    });
    return { n: nome, k, leve: !!leve, ex };
  });
  return seq;
}
/* ---- grupos em foco: mais volume, mais frequência e treinados primeiro no dia ---- */
const FOCO_GRUPOS = ['gluteos', 'quadriceps', 'posterior', 'peito', 'costas', 'ombros', 'biceps', 'triceps', 'panturrilha', 'abdomen', 'trapezio', 'antebraco'];
function grupoEx(p) { const e = EXS.get(p.id); return e ? e.grupo : null; }
function aplicarFoco(T) {
  /* o extra de um grupo que continua em foco fica como está, com os ajustes da pessoa */
  T.seq.forEach(d => { d.ex = d.ex.filter(p => !p.focoAdd || (T.foco || []).includes(grupoEx(p))); });
  const foco = (T.foco || []).filter(g => GRUPOS[g]); if (!foco.length) return;
  const dias = T.seq.map((_, i) => i).filter(i => !T.seq[i].leve); if (!dias.length) return;
  const n = T.seq.length;
  foco.forEach(g => {
    const pool = poolGrupo(g, T.equip).filter(x => x.grupo === g); if (!pool.length) return; /* a lista escolhida mistura grupos: o extra tem de contar no grupo em foco */
    const alvo = dias.filter(i => T.seq[i].ex.some(p => grupoEx(p) === g));
    /* frequência: pelo menos 2 treinos da sequência tocam o grupo, o mais espaçados possível */
    const dist = i => alvo.length ? Math.min(...alvo.map(a => Math.min(Math.abs(a - i), n - Math.abs(a - i)))) : 0;
    while (alvo.length < 2) { const resto = dias.filter(i => !alvo.includes(i)); if (!resto.length) break; resto.sort((a, b) => dist(b) - dist(a)); alvo.push(resto[0]); }
    const uso = id => T.seq.reduce((s, d) => s + d.ex.filter(p => p.id === id).length, 0);
    alvo.forEach(i => {
      const d = T.seq[i]; if (d.ex.some(p => p.focoAdd && grupoEx(p) === g)) return; const ja = new Set(d.ex.map(p => p.id));
      const e = pool.filter(x => !ja.has(x.id)).sort((a, b) => uso(a.id) - uso(b.id))[0]; if (!e) return;
      d.ex.push(Object.assign({ id: e.id }, prescrever(e, T.obj), { focoAdd: true }));
    });
  });
  /* prioridade: grupos em foco abrem o treino, quando você está descansado */
  T.seq.forEach(d => { if (d.leve) return; const f = d.ex.filter(p => foco.includes(grupoEx(p))); if (f.length) d.ex = f.concat(d.ex.filter(p => !foco.includes(grupoEx(p)))); });
}
/* séries por semana de cada grupo, pelos treinos que o calendário marca de verdade */
function volumeSemana(T) {
  const vol = {}, fator = T.seq.length ? sessoesSemana(T) / T.seq.length : 0;
  T.seq.forEach(d => d.ex.forEach(p => { const g = grupoEx(p); if (g && g !== 'mobilidade') vol[g] = (vol[g] || 0) + p.s * fator; }));
  return vol;
}
/* 1.8: os planos de 5 a 7 dias passavam de 30 séries de costas por semana. Só ao gerar (o que a pessoa ajustou não muda): tira 1 série dos
   exercícios com mais séries e, se não bastar, o último do grupo no dia que mais tem. O exercício extra do foco nunca sai */
const TETO_SERIES = 20, TETO_FOCO = 22;
function limitarVolume(T) {
  const min = Math.max(3, (OBJ_TREINO[T.obj] || OBJ_TREINO.hip).comp[0] - 1);
  Object.keys(volumeSemana(T)).forEach(g => {
    const teto = (T.foco || []).includes(g) ? TETO_FOCO : TETO_SERIES, soma = l => l.reduce((a, p) => a + p.s, 0);
    while (Math.round(volumeSemana(T)[g]) > teto) {
      const dias = T.seq.map(d => ({ d, l: d.ex.filter(p => grupoEx(p) === g) })).sort((a, b) => soma(b.l) - soma(a.l));
      const mx = Math.max(...dias.map(x => Math.max(0, ...x.l.map(p => p.s))));
      if (mx > min) { dias.find(x => x.l.some(p => p.s === mx)).l.filter(p => p.s === mx).pop().s--; continue; }
      /* tirar o grupo de um treino inteiro, só se passar mesmo do teto alto, e ele continua em pelo menos 2 treinos */
      const varios = Math.round(volumeSemana(T)[g]) > TETO_FOCO && dias.filter(y => y.l.length).length > 2, x = dias.filter(y => (y.l.length > 1 || varios) && y.l.some(p => !p.focoAdd)).sort((a, b) => b.l.length - a.l.length)[0]; if (!x) break;
      x.d.ex.splice(x.d.ex.indexOf(x.l.filter(p => !p.focoAdd).pop()), 1);
    }
  });
}
function limitarExtras(T) { (T.foco || []).forEach(g => { while (Math.round(volumeSemana(T)[g] || 0) > TETO_FOCO) { const x = [].concat(...T.seq.map(d => d.ex.filter(p => p.focoAdd && grupoEx(p) === g).map(p => ({ d, p })))).sort((a, b) => b.p.s - a.p.s)[0]; if (!x) break; if (x.p.s > 2) x.p.s--; else x.d.ex.splice(x.d.ex.indexOf(x.p), 1); } }); }
function montarExercicios(T) { T.seq = gerarPlano(T); aplicarFoco(T); limitarVolume(T); }
function ehFoco(p) { return !!(S.treino && S.treino.foco && S.treino.foco.includes(grupoEx(p))); }
function nomesFoco(l) { return (l || []).map(g => GRUPOS[g]).join(' e '); }
function chipsFoco(sel, acao) {
  return '<div class="chips">' + FOCO_GRUPOS.map(g => '<button class="chip ' + (sel.includes(g) ? 'on' : '') + '" ' + (acao ? 'data-acao="' + acao + '" ' : '') + 'data-v="' + g + '">' + (sel.includes(g) ? '★ ' : '') + GRUPOS[g] + '</button>').join('') + '</div>';
}
function alternarFoco(l, g) {
  if (l.includes(g)) return l.filter(x => x !== g);
  if (l.length >= 2) { toast('Até 2 grupos em foco: mais que isso dilui o efeito.'); return l; }
  return l.concat(g);
}
function folhaFoco() {
  const T = S.treino; let sel = (T.foco || []).slice();
  const fl = abrirFolha('<h2>Grupo em foco</h2><p class="mini" style="margin:4px 0 10px">Escolha até 2. Eles ganham mais séries, vêm no começo do treino e definem se a semana tem mais dias de pernas ou de parte de cima.</p><div id="fcC"></div><div class="mini" id="fcT" style="margin-top:8px"></div><div class="grade2" style="margin-top:14px"><button class="btn" id="fcX">Cancelar</button><button class="btn pri" id="fcO">Aplicar</button></div>', el => {
    const pintar = () => { const nova = divDoFoco(T.freq, sel, T.div); $('#fcC', el).innerHTML = chipsFoco(sel); $('#fcT', el).innerHTML = nova !== T.div ? 'A semana muda para <b>' + esc(DIVISOES[nova].nome) + '</b>. Os exercícios que você trocou à mão se perdem; o histórico de cargas continua.' : 'A divisão da semana continua a mesma, com as suas trocas.'; };
    pintar();
    $('#fcC', el).onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; sel = alternarFoco(sel, b.dataset.v); pintar(); };
    $('#fcX', el).onclick = () => fecharFolha(fl);
    $('#fcO', el).onclick = () => { const nova = divDoFoco(T.freq, sel, T.div);
      if (nova === T.div && mesmos(sel, T.foco || [])) { fecharFolha(fl); return; }
      const volta = guardaPlano();
      if (nova !== T.div) refazerSemana(sel, nova); else { guardarAbertos(false); T.foco = sel; T.enf = enfDoFoco(sel); aplicarFoco(T); limitarExtras(T); }
      salvar(); fecharFolha(fl); render(); toast(nova !== T.div ? 'Semana refeita: ' + DIVISOES[nova].nome + '.' : sel.length ? 'Plano ajustado: foco em ' + nomesFoco(sel) + '.' : 'Foco removido.', volta); };
  });
}
function refazerSemana(foco, div) { const inicio = inicioPlano(S.treino); guardarAbertos(true); S.treino = Object.assign({}, S.treino, { id: 'P' + Date.now(), inicio, foco: foco.slice(), enf: enfDoFoco(foco), div, giro: 0, seq: [] }); montarExercicios(S.treino); }
/* antes de mexer nos exercícios do plano: o treino que já começou guarda a lista dele e termina como começou. novo = plano novo: o que foi
   só escolhido, de hoje em diante, sai, porque a letra pode nem existir mais */
function guardarAbertos(novo) {
  const h = hojeISO();
  for (const iso in S.dias) {
    const d = S.dias[iso], t = d.treino; if (!t || t.fim || t.ex) continue;
    if (t.ini || Object.values(t.s).some(l => l.some(temCarga))) congelarTreino(t); else if (novo && iso >= h) d.treino = null;
  }
}
/* para o Desfazer: devolve a função que volta o plano e os treinos ainda abertos para como estavam */
function guardaPlano() {
  const p = JSON.stringify(S.treino), t = {}; for (const iso in S.dias) { const x = S.dias[iso].treino; if (x && !x.fim) t[iso] = JSON.stringify(x); }
  return () => { S.treino = JSON.parse(p); for (const iso in t) if (S.dias[iso]) S.dias[iso].treino = JSON.parse(t[iso]); salvar(); render(); };
}
/* o próximo dia que o plano de agora marca (hoje não vale se o treino de hoje já começou) */
function proximoTreino() {
  const h = hojeISO(), t = (dia(h) || {}).treino, x0 = addDias(h, t && (t.ini || t.fim) ? 1 : 0); let x = x0;
  for (let i = 0; i < 28; i++, x = addDias(x, 1)) { const r = treinoDoDia0(x); if (!r.descanso) return { d: x, idx: r.idx }; }
  return { d: x0, idx: 0 };
}
/* dia em que o plano novo começa, no treino A. Quem continua com os mesmos dias de treino não tem os dias trocados */
function inicioPlano(r) {
  const T = S.treino, h = hojeISO(), t = (dia(h) || {}).treino, alt = r.freq === 'alt';
  if (T && T.seq.length && T.freq === r.freq && (alt || mesmos(T.dias, r.dias))) return proximoTreino().d;
  return addDias(h, t && (t.ini || t.fim) ? (alt ? 2 : 1) : 0);
}
function mesmos(a, b) { return a.length === b.length && a.every(x => b.includes(x)); }
/* as séries são guardadas pelo exercício: o mesmo duas vezes no treino dividiria as séries */
function repetido(i, id, j) { const r = S.treino.seq[i].ex.some((x, k) => k !== j && x.id === id); if (r) toast('Este exercício já está no treino ' + letra(i) + '.'); return r; }
function letra(i) { return String.fromCharCode(65 + i); }

/* qual treino cai numa data */
function treinoDoDia(iso) {
  const T = S.treino; if (!T || !T.seq.length) return null;
  const d = dia(iso);
  if (d && d.treino && d.treino.idx != null) return { idx: d.treino.idx, manual: !!d.treino.manual };
  const r = treinoDoDia0(iso);
  if (r && !r.descanso && T.evitarPlantao && ehPlantao(iso)) return { descanso: true, plantao: true, idx: r.idx };
  return r;
}
/* 1.8: o plano novo começa no A: treino feito no plano anterior não conta para a sequência (cada registro guarda o plano em pl) */
function doPlanoAtual(t) { return (t.pl || null) === (S.treino.id || null); }
/* "Continua de onde parei": vem o treino seguinte ao último concluído. Para os dias à frente, conta como feito o que está marcado
   até lá; antes a previsão repetia o mesmo treino todos os dias e o cardio "depois da musculação" sumia em algumas semanas */
function treinoSequencia(iso) {
  const T = S.treino, n = T.seq.length, h = hojeISO(), base = iso < h ? iso : h, reg = x => (dia(x) || {}).treino;
  const regra = (x, idx, ontem) => (T.freq === 'alt' ? ontem : !T.dias.includes(diaSemana(x))) ? { descanso: true, idx }
    : T.evitarPlantao && ehPlantao(x) ? { descanso: true, plantao: true, idx } : { idx };
  let idx = 0;
  for (let i = 1; i <= 400; i++) { const x = addDias(base, -i), t = reg(x); if (x < T.inicio) break; if (t && t.fim && doPlanoAtual(t)) { idx = (t.idx + 1) % n; break; } }
  const vesp = reg(addDias(base, -1));
  let r = regra(base, idx, !!(vesp && vesp.fim));
  for (let x = base; x < iso;) {
    const t = reg(x); x = addDias(x, 1);
    r = regra(x, t && doPlanoAtual(t) ? (t.idx + 1) % n : t || r.descanso ? r.idx : (r.idx + 1) % n, !!t || !r.descanso);
  }
  return r;
}
/* 1.8: quem não treina no plantão: só os dias livres entram na conta. Com 12x36, o "dia sim, dia não" podia cair inteiro nos plantões
   (nenhum treino, para sempre). A lista vai do começo do plano em diante e fica guardada até o próximo salvar() */
function treinoNaFolga(diff) {
  const T = S.treino;
  if (!_folgas || _folgas.T !== T || _folgas.P !== S.plantao || _folgas.D !== S.plantaoDias) _folgas = { T, P: S.plantao, D: S.plantaoDias, l: [], feitos: 0, ult: -9 };
  const F = _folgas;
  for (let i = F.l.length; i <= diff; i++) {
    const x = addDias(T.inicio, i), alt = T.freq === 'alt', cabe = alt || T.dias.includes(diaSemana(x)), pl = cabe && ehPlantao(x), idx = F.feitos % T.seq.length;
    if (cabe && !pl && (!alt || i - F.ult >= 2)) { F.l.push({ idx }); F.feitos++; F.ult = i; }
    else F.l.push(pl ? { descanso: true, plantao: true, idx } : { descanso: true, idx });
  }
  return F.l[diff];
}
function treinoDoDia0(iso) {
  const T = S.treino, n = T.seq.length;
  if (T.modo === 'sequencia') return treinoSequencia(iso);
  const diff = diffDias(T.inicio, iso);
  if (diff < 0 && iso >= hojeISO()) return { descanso: true, idx: 0 }; /* o plano novo ainda não começou */
  if (T.evitarPlantao && S.plantao && diff >= 0) return treinoNaFolga(diff);
  if (T.freq === 'alt') {
    if (((diff % 2) + 2) % 2 !== 0) return { descanso: true, idx: (((Math.floor(diff / 2) + 1) % n) + n) % n };
    return { idx: (((diff / 2) % n) + n) % n };
  }
  if (!T.dias.includes(diaSemana(iso))) return { descanso: true };
  let cont = 0;
  if (diff >= 0) { for (let i = 0; i < diff; i++) if (T.dias.includes(diaSemana(addDias(T.inicio, i)))) cont++; }
  else { for (let i = diff; i < 0; i++) if (T.dias.includes(diaSemana(addDias(T.inicio, i)))) cont--; }
  return { idx: ((cont % n) + n) % n };
}
/* o cardio respeita "vezes por semana": dentre os dias candidatos da semana (seg–dom), escolhe N bem espalhados */
function cardioCandidato(iso, C) {
  const td = treinoDoDia(iso); let treina = td && !td.descanso;
  /* 1.8: na sequência, o treino que não foi feito passa para outro dia, e o cardio "depois da musculação" vai junto */
  if (treina && S.treino.modo === 'sequencia' && iso < hojeISO()) { const t = (dia(iso) || {}).treino; treina = !!(t && t.fim); }
  if (!treina && S.treino && S.treino.evitarPlantao && ehPlantao(iso)) return 0;
  if (treina && S.treino && S.treino.seq[td.idx] && S.treino.seq[td.idx].leve) return JEITOS.includes(C.tipo) ? 0 : 2;
  if (C.quando === 'apos') return treina ? 1 : 0;
  if (C.quando === 'folga') return (!S.treino || (td && td.descanso)) ? 1 : 0;
  return 1; /* qualquer dia */
}
function cardioDoDia(iso) {
  const C = S.cardio; if (!C) return null;
  const seg = addDias(iso, -((diaSemana(iso) + 6) % 7));
  const semana = []; for (let i = 0; i < 7; i++) semana.push(addDias(seg, i));
  const cand = semana.map(x => [x, cardioCandidato(x, C)]).filter(x => x[1]);
  const fixos = cand.filter(x => x[1] === 2).map(x => x[0]);
  const livres = cand.filter(x => x[1] === 1).map(x => x[0]);
  const vagas = Math.max(0, (C.vezes || 3) - fixos.length);
  let escolhidos = fixos.slice();
  if (livres.length <= vagas) escolhidos = escolhidos.concat(livres);
  else for (let i = 0; i < vagas; i++) escolhidos.push(livres[Math.floor((i + 0.5) * livres.length / vagas)]);
  return escolhidos.includes(iso) ? C : null;
}
/* 1.8: sug = número que o app preencheu ("Repetir cargas da última vez") e a pessoa ainda não confirmou: não é carga levantada */
function temCarga(x) { return !x.sug && (x.kg != null || x.r != null); }
/* exercícios de um dia: o que foi congelado ao concluir (histórico fiel) ou o plano atual + extras + séries antigas */
function treinoDia(idx, reg) {
  const T = (S.treino && S.treino.seq[idx]) || { n: 'Treino', ex: [] };
  const base = (reg && reg.ex) ? reg.ex.map(p => Object.assign({}, p)) : T.ex.map(p => Object.assign({}, p));
  const tem = id => base.some(p => p.id === id);
  ((reg && reg.extra) || []).forEach(id => { if (!tem(id)) base.push({ id, s: 3, r: '10–12', d: 60, extra: true }); });
  if (reg && reg.s) Object.keys(reg.s).forEach(id => { if (!tem(id) && EXS.has(id) && reg.s[id].some(temCarga)) base.push({ id, s: reg.s[id].length, r: '10–12', d: 60, antigo: true }); });
  return { n: (reg && reg.n) || T.n, ex: base };
}
const RE_TEMPO = /\d\s*s\b|seg|\bmin/i; /* "30–45 s" é tempo; "10 reps" não */
function duracaoEstimada(exs) {
  let seg = 0; exs.forEach(p => { const tempo = RE_TEMPO.test(p.r) ? 40 : 45; seg += p.s * (tempo + (p.d ?? 60)); });
  return Math.max(10, Math.round(seg / 60 / 5) * 5);
}
/* progressão dupla: bateu o topo da faixa em todas as séries → sobe a carga; abaixo do mínimo → mantém */
function progressao(p, e, ult) {
  if (!ult || !e) return null;
  const txt = String(p.r); if (RE_TEMPO.test(txt)) return null;
  const mm = txt.match(/(\d+)\s*(?:[–-]|a)\s*(\d+)/); const um = txt.match(/\d+/);
  const lo = mm ? Number(mm[1]) : (um ? Number(um[0]) : null), hi = mm ? Number(mm[2]) : lo; if (!lo) return null;
  const ss = ult.ss.filter(x => x.r != null); if (!ss.length) return null;
  const kgs = ss.map(x => x.kg).filter(x => x != null); const kg = kgs.length ? Math.max(...kgs) : null;
  const todasTopo = ss.length >= p.s && ss.every(x => x.r >= hi);
  const inc = e.equip === 'Halteres' ? (kg != null && kg < 10 ? 1 : 2) : (e.mec === 'Multiarticular' ? 2.5 : 2);
  /* 1.8: quem aquece ou faz pirâmide sobe o mesmo tanto em cada série, e não a carga máxima em todas */
  if (todasTopo) return kg != null ? { tipo: 'subir', kg: r1(kg + inc), inc, txt: '↑ Bateu ' + hi + ' reps em todas: ' + (kgs.every(k => k === kg) ? 'suba para ' + fmt(kg + inc, 1) + ' kg' : 'some ' + fmt(inc, 1) + ' kg em cada série') } : { tipo: 'subir', kg: null, txt: '↑ Bateu o topo: deixe mais difícil (carga extra ou variação)' };
  if (ss.some(x => x.r < lo)) return { tipo: 'manter', kg, txt: '= Mantenha ' + (kg != null ? fmt(kg, 1) + ' kg' : 'a carga') + ' até fazer ' + lo + '+ em todas' };
  return { tipo: 'reps', kg, txt: '→ Mesma carga, busque +1 rep até ' + hi };
}

/* ===================== TELA TREINO ===================== */
function telaTreino() {
  /* 1.6: a evolução das cargas foi para Progresso → Cargas */
  const sub = [['hoje', 'Treino do dia'], ['plano', 'Meu plano'], ['cardio', 'Cardio']];
  let h = '<div class="rolax" style="margin-bottom:12px">' + sub.map(([k, t]) => '<button class="chip ' + (subTreino === k ? 'on' : '') + '" data-acao="subTreino" data-v="' + k + '">' + t + '</button>').join('') + '</div>';
  if (subTreino === 'plano') return h + telaPlano();
  if (subTreino === 'cardio') return h + telaCardio();
  return h + telaTreinoDia();
}
/* valores sugeridos de uma série: os da última vez, ou a carga nova quando a progressão manda subir */
function sugestaoSerie(p, ult, pr, s) {
  const sug = ult && ult.ss[s] ? ult.ss[s] : (ult ? ult.ss[ult.ss.length - 1] : null);
  const base = String(p.r).split('–')[0].replace(/\D.*$/, '');
  const kg = pr && pr.tipo === 'subir' && pr.kg != null ? r1((ult.ss.slice(0, s + 1).filter(x => x.kg != null).pop() || ult.ss.find(x => x.kg != null)).kg + pr.inc) : (sug && sug.kg != null ? sug.kg : '');
  const r = pr && pr.tipo === 'subir' ? base : (sug && sug.r != null ? sug.r : base);
  return { kg, r };
}
function ultimaSerie(exId, antesDe) {
  for (let i = 1; i <= 180; i++) {
    const iso = addDias(antesDe, -i); const d = S.dias[iso];
    if (d && d.treino && d.treino.s && d.treino.s[exId]) { const ss = d.treino.s[exId].filter(temCarga); if (ss.length) return { iso, ss }; }
  }
  return null;
}
const EQUIP_IC = e => /halter|kettle/i.test(e) ? 'treino' : /barra/i.test(e) ? 'barra' : /cabo|m[áa]quina|el[áa]stico/i.test(e) ? 'maquina' : 'corpo';
/* redesenha e deixa na mesma altura da tela o que a pessoa tocou (o cartão de cima abriu ou fechou) */
function renderNoLugar(b, sel) { const y = b.getBoundingClientRect().top; pularRolagem = true; render(); const n = $('#main ' + sel); if (n) window.scrollBy(0, n.getBoundingClientRect().top - y); }
/* 1.9: um exercício aberto por vez. Sem toque, abre o primeiro que falta, depois que o treino começou. id null = todos fechados */
let exToque = null;
function exAberto(exs, reg) {
  if (exToque && exToque.d === dataSel && (exToque.id == null || exs.some(x => x.id === exToque.id))) return exToque.id;
  if (!reg || !reg.ini || reg.fim) return null;
  const p = exs.find(x => ((reg.s && reg.s[x.id]) || []).filter(y => y.ok).length < x.s); return p ? p.id : null;
}
function numerosTreino(exs, reg) {
  const ok = p => ((reg && reg.s && reg.s[p.id]) || []).filter(x => x.ok).length;
  const total = exs.reduce((a, p) => a + p.s, 0), feitas = exs.reduce((a, p) => a + Math.min(p.s, ok(p)), 0);
  return { ok, pct: total ? Math.round(feitas / total * 100) : 0, prontos: exs.filter(p => ok(p) >= p.s).length };
}
function telaTreinoDia() {
  if (!S.treino) return '<div class="cartao realce"><h2>Monte seu treino</h2><p class="sub">Três perguntas rápidas: quantas vezes por semana, onde você treina e o que você quer melhorar. O app monta os exercícios, séries e repetições.</p><button class="btn azul bloco" data-acao="subTreino" data-v="plano">Montar treino</button></div>';
  const td = treinoDoDia(dataSel); const d = dia(dataSel);
  let h = '';
  const outros = '<button class="btn peq" data-acao="escolherTreino">Trocar treino do dia</button>';
  if (td.descanso && !(d && d.treino)) {
    h += '<div class="cartao"><div class="cab"><h2>' + (td.plantao ? 'Plantão, sem treino' : 'Dia de descanso') + '</h2></div><p class="sub">' + (td.plantao ? 'Seu plano está configurado para não treinar em dia de plantão.' : dataSel === hojeISO() ? 'Pelo seu plano, hoje é descanso.' : 'Pelo seu plano, este dia é de descanso.') + ' Se quiser treinar mesmo assim, escolha qual.</p>' + outros + '</div>';
    h += blocoCardioDia(td);
    return h;
  }
  const idx = td.idx; const reg = d && d.treino; const T = treinoDia(idx, reg); const exs = T.ex.filter(p => EXS.has(p.id));
  const N = numerosTreino(exs, reg), rodando = !!(reg && reg.ini && !reg.fim), aberto = exAberto(exs, reg), atual = exs.findIndex(p => N.ok(p) < p.s);
  const h0 = hojeISO(), futuro = dataSel > h0, temHistorico = !futuro && !(reg && reg.fim) && exs.some(p => ultimaSerie(p.id, dataSel));
  h += '<div class="tr-cab"><h1>' + esc(T.n) + '</h1><div class="sub">' + (reg && (reg.fim || rodando) ? 'Treino ' + letra(idx) + ' · ' : '') + (reg && reg.fim ? '<b style="color:var(--ok)">Concluído</b> em ' + hm((reg.fim - reg.ini) / 60000) + ' · ~' + fmt(reg.kcal) + ' kcal' : rodando ? (atual >= 0 ? 'Exercício ' + (atual + 1) + ' de ' + exs.length : 'Todos os exercícios feitos') + (dataSel === hojeISO() ? ' · <span id="trMin">' + Math.max(0, Math.round((Date.now() - reg.ini) / 60000)) + '</span> min' : '') : 'Treino ' + letra(idx) + ' · ' + exs.length + ' exercícios · ' + duracaoEstimada(exs) + ' min · ' + OBJ_TREINO[S.treino.obj].nome) + '</div>' +
    '<div class="barra tr-barra"><i id="trPct" style="width:' + N.pct + '%"></i></div>' +
    (reg && reg.fim ? '<div class="chips"><button class="btn peq" data-acao="reabrirTreino">Reabrir</button>' + outros + '</div>' : (rodando || futuro ? '' : '<button class="btn azul bloco grande-b" data-acao="iniciarTreino">' + IC.play + (dataSel < h0 ? ' Registrar este treino' : ' Iniciar treino') + '</button>') + '<div class="chips">' + (temHistorico ? '<button class="btn peq" data-acao="preencherCargas">Usar cargas sugeridas</button>' : '') + outros + '</div>') + '</div>';
  exs.forEach(p => {
    const e = EXS.get(p.id);
    const feitas = (reg && reg.s && reg.s[p.id]) || [];
    const completo = N.ok(p) >= p.s, ab = aberto === p.id;
    h += '<div class="cartao exc' + (ab ? ' aberta' : '') + (completo ? ' pronto' : '') + '"><div class="ref-cab" data-acao="togEx" data-aberto="' + ab + '" data-id="' + esc(p.id) + '">' + (completo || ab ? '<span class="exc-ic' + (completo ? ' ok' : '') + '">' + (completo ? IC.check : IC[EQUIP_IC(e.equip)]) + '</span>' : '<button class="exc-ic exc-foto" data-acao="verEx" data-id="' + esc(e.id) + '" aria-label="Ver como fazer: ' + esc(e.nome) + '">' + IC[EQUIP_IC(e.equip)] + '<i style="background-image:url(' + imgEx(e) + ')"></i></button>') + '<div class="txt"><h3>' + esc(e.nome) + '</h3><div class="mini">' +
      (completo ? N.ok(p) + (N.ok(p) === 1 ? ' série feita' : ' séries feitas') + (ab ? '' : ' · ' + feitas.filter(x => x.ok).map(x => (x.kg != null ? fmt(x.kg, 1) + ' kg' : '') + ' × ' + (x.r != null ? x.r : '–')).join(' · ')) : p.s + (p.s === 1 ? ' série de ' : ' séries de ') + esc(p.r) + (ab ? (p.d ? ' · descanso ' + p.d + ' s' : '') : N.ok(p) ? ' · ' + N.ok(p) + (N.ok(p) === 1 ? ' feita' : ' feitas') : '')) + (p.antigo ? ' <span class="tag">registrado</span>' : '') + (ehFoco(p) ? ' <span class="tag foco">★ foco</span>' : '') + '</div></div><span class="ref-s">' + (ab ? IC.cima : IC.baixo) + '</span></div>';
    if (ab) {
      const ult = ultimaSerie(p.id, dataSel), fim = reg && reg.fim, pr = fim ? null : progressao(p, e, ult);
      h += '<div class="exc-info"><button class="fig" style="background-image:url(' + imgEx(e) + ')" data-acao="verEx" data-id="' + esc(e.id) + '" aria-label="Ver como fazer"></button><div class="mini">' + esc(e.equip) + '<br>' + (ult ? 'Última vez (' + dataCurta(ult.iso) + '): ' + ult.ss.map(x => (x.kg != null ? fmt(x.kg, 1) + ' kg' : '') + ' × ' + (x.r != null ? x.r : '–')).join(' · ') : 'Primeira vez neste exercício. Toque na foto para ver como fazer.') + (pr ? '<div class="prog ' + pr.tipo + '">' + esc(pr.txt) + '</div>' : '') + '</div></div>' +
        '<div class="series"><span class="h">Série</span><span class="h">Carga (kg)</span><span class="h">Repetições</span><span></span>';
      for (let s = 0; s < Math.max(p.s, feitas.length); s++) {
        const f = feitas[s] || {}; const sg = sugestaoSerie(p, ult, pr, s);
        h += '<span class="n">' + (s + 1) + '</span><input type="number" inputmode="decimal" aria-label="Carga da série ' + (s + 1) + '" data-serie="' + esc(p.id) + '|' + s + '|kg" value="' + (f.kg != null ? f.kg : '') + '" placeholder="' + esc(sg.kg) + '"><input type="number" inputmode="numeric" aria-label="Repetições da série ' + (s + 1) + '" data-serie="' + esc(p.id) + '|' + s + '|r" value="' + (f.r != null ? f.r : '') + '" placeholder="' + esc(sg.r) + '">' +
          '<button class="ok-btn ' + (f.ok ? 'on' : '') + '" data-acao="okSerie" data-id="' + esc(p.id) + '" data-s="' + s + '" data-d="' + (p.d ?? 60) + '" data-total="' + p.s + '" aria-label="Série ' + (s + 1) + ' feita">' + IC.check + '</button>';
      }
      h += '</div><div class="chips" style="margin-top:6px"><button class="btn peq fant" data-acao="maisSerie" data-id="' + esc(p.id) + '" data-n="' + Math.max(p.s, feitas.length) + '">+ série</button>' + (p.extra ? '<button class="btn peq fant" data-acao="remExtra" data-id="' + esc(p.id) + '">remover</button>' : '') + '</div>';
    }
    h += '</div>';
  });
  h += '<button class="btn bloco" style="margin-bottom:12px" data-acao="addExDia">+ Exercício só ' + (dataSel === h0 ? 'hoje' : 'neste dia') + '</button>';
  if (rodando) h += '<button class="btn azul bloco grande-b" data-acao="concluirTreino">' + IC.check + ' Concluir treino</button><button class="btn bloco fant" style="margin-bottom:12px" data-acao="cancelarTreino">Cancelar treino</button>';
  h += blocoCardioDia(td);
  h += '<button class="btn bloco fant" data-acao="irProgresso" data-v="cargas">Ver a evolução das cargas ›</button>';
  return h;
}
setInterval(() => { const x = $('#trMin'), t = S.dias[hojeISO()] && S.dias[hojeISO()].treino; if (x && t && t.ini) x.textContent = Math.max(0, Math.round((Date.now() - t.ini) / 60000)); }, 20000);
function blocoCardioDia() {
  const d = dia(dataSel); const c = cardioDoDia(dataSel);
  let h = '<div class="cartao"><div class="cab"><h2>Cardio</h2>' + (dataSel > hojeISO() ? '' : '<div class="dir"><button class="btn peq" data-acao="registrarCardio">Registrar</button></div>') + '</div>';
  if (c) { const cc = cardioCod(c.cod); h += '<div class="sub">Planejado: <b>' + esc(TIPOS_CARDIO[c.tipo].nome) + '</b> · ' + esc(cc ? cc.nome : '') + ' · ' + c.min + ' min</div>' + (TIPOS_CARDIO[c.tipo].hiit ? '<button class="btn peq" style="margin-top:8px" data-acao="cronHiit" data-tipo="' + c.tipo + '">Abrir cronômetro de intervalos</button>' : ''); }
  else h += '<div class="sub">Nada planejado para este dia.</div>';
  const feitos = (d && d.cardio) || [];
  if (feitos.length) h += '<ul class="lista" style="margin-top:8px">' + feitos.map((x, i) => { const cc = cardioCod(x.cod); return '<li><div class="txt"><div class="t">' + esc(cc ? cc.nome : x.cod) + '</div><div class="mini">' + x.min + ' min' + (JEITOS.includes(x.tipo) ? ' · ' + esc(TIPOS_CARDIO[x.tipo].nome) : '') + '</div></div><div class="val">' + fmt(x.kcal) + ' kcal</div><button class="ic" data-acao="remCardio" data-i="' + i + '" aria-label="Apagar este cardio">' + IC.lixo + '</button></li>'; }).join('') + '</ul>';
  return h + '</div>';
}
function novoRegistro(idx) { const t = { idx, s: {}, extra: [] }; if (S.treino && S.treino.id) t.pl = S.treino.id; return t; }
function registroTreino(criar) {
  const d = dia(dataSel, criar); if (!d) return null;
  if (!d.treino && criar) { const td = treinoDoDia(dataSel); d.treino = novoRegistro(td.idx || 0); }
  return d.treino;
}

/* --- plano --- */
let rascunho = null;
function rascunhoDe(T) {
  if (T) return { freq: T.freq, div: T.div, dias: T.dias.slice(), obj: T.obj, equip: T.equip.slice(), modo: T.modo || 'calendario', evitarPlantao: !!T.evitarPlantao, foco: T.foco && T.foco.length ? T.foco.slice() : DIVISOES[T.div].enf === 'inf' ? ['gluteos', 'posterior'] : [], giro: T.giro || 0 };
  /* 1.8: com escala de plantão, os dias fixos da semana caem no plantão boa parte do tempo: a sugestão é "dia sim, dia não" */
  return { freq: S.plantao && S.plantao.tipo !== 'manual' ? 'alt' : '3x', div: 'FB', dias: [1, 3, 5], obj: 'hip', equip: PRESETS_EQUIP.completa.slice(), modo: 'calendario', evitarPlantao: !!S.plantao, foco: S.perfil && S.perfil.sexo === 'F' ? ['gluteos', 'posterior'] : [] };
}
function telaPlano() {
  const T = S.treino;
  let h = '';
  if (T && !rascunho) {
    const vol = volumeSemana(T), sem = sessoesSemana(), cheio = T.freq === 'alt' ? 3.5 : T.dias.length; /* 1.8: só os treinos que o calendário marca (plantão desconta) */
    const foco = T.foco || [], nova = divDoFoco(T.freq, foco, T.div), v = g => Math.round(vol[g] || 0), fracos = foco.filter(g => v(g) < minFoco(g)), local = localDe(T.equip);
    h += '<div class="cartao tr-plano"><div class="cab"><h2>' + esc(DIVISOES[T.div].nome) + '</h2></div><div class="sub">' + esc(T.freq === 'alt' || T.dias.length === FREQS[T.freq].dias.length ? FREQS[T.freq].nome : T.dias.length + 'x por semana') + (T.freq !== 'alt' && T.dias.length < 7 ? ' (' + T.dias.slice().sort().map(x => DSEM[x]).join(', ') + ')' : '') + ' · ' + (local ? NOME_LOCAL[local] : 'Equipamento escolhido') + ' · ' + OBJ_TREINO[T.obj].nome + (T.modo === 'sequencia' ? ' · Continua de onde parou' : '') + '</div>' +
      (sem < cheio - 0.05 ? '<div class="mini" style="margin-top:4px">Sem os dias de plantão, dá em média ' + fmt(sem, 1) + ' treino' + (sem >= 2 ? 's' : '') + ' por semana.' + (T.freq !== 'alt' && T.modo !== 'sequencia' ? ' “Dia sim, dia não” encaixa melhor nas folgas.' : '') + '</div>' : '') +
      '<button class="linha-av tr-foco" data-acao="editarFoco"><span><b>Grupo em foco: ' + (foco.length ? '<i>★ ' + esc(nomesFoco(foco)) + '</i>' : 'escolher') + '</b></span>' + IC.dir + '</button>' +
      (foco.length && nova !== T.div ? '<div class="aviso">A divisão da semana ainda é a do foco antigo. Com ' + esc(nomesFoco(foco)) + ', o indicado é <b>' + esc(DIVISOES[nova].nome) + '</b>.<button class="btn bloco pri" style="margin-top:10px" data-acao="refazerFoco">Refazer a semana</button></div>'
        : fracos.length ? '<div class="aviso">' + fracos.map(g => '<b>' + esc(GRUPOS[g]) + '</b>: ' + v(g) + ' séries por semana. O mínimo para o foco é ' + minFoco(g)).join('. ') + '. Adicione 1 exercício num dos treinos ou suba 1 série.</div>' : '') +
      '<div class="tr-bts"><button class="btn" data-acao="editarPlano">Alterar plano</button><button class="btn peq fant" data-acao="regerarPlano">Trocar exercícios</button></div></div>';
    /* um treino aberto por vez: sem toque, o de hoje ou o próximo */
    const vez = treinoDaVez(), aberto = trAberto && trAberto.id === T.id ? trAberto.i : vez.idx, dif = diffDias(hojeISO(), vez.d);
    T.seq.forEach((dd, i) => {
      const ab = aberto === i, n = dd.ex.length;
      h += '<div class="cartao exc' + (ab ? ' aberta' : '') + '"><div class="ref-cab" data-acao="togTreino" data-aberto="' + ab + '" data-i="' + i + '"><span class="exc-ic tr-letra">' + letra(i) + '</span><div class="txt"><h3>' + esc(dd.n) + '</h3><div class="mini">' + n + (n === 1 ? ' exercício' : ' exercícios') + ' · ' + duracaoEstimada(dd.ex) + ' min' + (i === vez.idx ? ' <span class="tag">' + (dif === 0 ? 'hoje' : dif === 1 ? 'amanhã' : esc(DSEM_L[diaSemana(vez.d)].toLowerCase())) + '</span>' : '') + '</div></div><span class="ref-s">' + (ab ? IC.cima : IC.baixo) + '</span></div>';
      if (ab) {
        dd.ex.forEach((p, j) => {
          const e = EXS.get(p.id), ij = ' data-i="' + i + '" data-j="' + j + '"'; if (!e) return;
          h += '<div class="ex tr-ex"><button class="fig" style="background-image:url(' + imgEx(e) + ')" data-acao="verEx" data-id="' + esc(e.id) + '" aria-label="Ver como fazer: ' + esc(e.nome) + '"></button><div class="corpo"><div class="nome">' + esc(e.nome) + (p.focoAdd ? ' <span class="tag foco">foco</span>' : (ehFoco(p) ? ' <span class="foco-est">★</span>' : '')) + '</div><div class="tr-lin"><span>' + p.s + (p.s === 1 ? ' série de ' : ' séries de ') + esc(p.r) + '</span><button class="btn peq" data-acao="trocarEx"' + ij + ' aria-label="Trocar ' + esc(e.nome) + '">Trocar</button><button class="ic" data-acao="maisEx"' + ij + ' aria-label="Mais opções de ' + esc(e.nome) + '">' + IC.menu + '</button></div></div></div>';
        });
        h += '<div class="grade2" style="margin-top:8px"><button class="btn" data-acao="addEx" data-i="' + i + '">+ Exercício</button><button class="btn" data-acao="renomearDia" data-i="' + i + '">Mudar o nome</button></div>';
      }
      h += '</div>';
    });
    const ordem = Object.keys(vol).sort((a, b) => (foco.includes(b) - foco.includes(a)) || vol[b] - vol[a]), muito = ordem.filter(g => v(g) > TETO_FOCO);
    h += '<details class="cartao tr-det"><summary><b>Séries por músculo</b><span class="mini">' + (muito.length ? '<span style="color:var(--alerta)">' + muito.map(g => GRUPOS[g]).join(' e ') + ': demais</span>' : 'por semana') + '</span>' + IC.baixo + '</summary><p class="mini">O ideal é de 10 a 20 por semana' + (foco.some(g => minFoco(g) === 12) ? '; no grupo em foco, de 14 a 22' : '') + '.</p>' + ordem.map(g => { const f = foco.includes(g); return '<div class="macro"><div class="lin"><span>' + (f ? '<b style="color:var(--acento)">★ ' + GRUPOS[g] + '</b>' : GRUPOS[g]) + '</span><span><b>' + v(g) + '</b> séries</span></div><div class="barra"><i style="width:' + clamp(v(g) / (f ? 22 : 20) * 100, 0, 100) + '%;background:' + (v(g) < (f ? minFoco(g) : 8) || v(g) > TETO_FOCO ? 'var(--alerta)' : 'var(--ok)') + '"></i></div></div>'; }).join('') +
      (muito.length ? '<p class="mini" style="color:var(--alerta);margin-top:4px">' + muito.map(g => GRUPOS[g]).join(' e ') + ': mais de ' + TETO_FOCO + ' séries por semana costuma atrapalhar a recuperação. Tire 1 série ou 1 exercício num dos treinos, ou use “Trocar exercícios”.</p>' : '') + '</details>';
    return h;
  }
  /* assistente (1.6): três perguntas; o resto fica em "Opções avançadas". Só refaz os exercícios quando muda divisão, objetivo, local ou foco */
  const r = rascunho || (rascunho = rascunhoDe(T));
  const F = FREQS[r.freq];
  r.foco = r.foco || [];
  const divs = divsPara(r.freq, enfDoFoco(r.foco));
  if (T && r.div === T.div && r.div === divRasc() && !divs.includes(r.div)) divs.unshift(r.div); /* a divisão que o plano já tem não muda sozinha */
  if (!divs.includes(r.div)) r.div = divs[0];
  const local = localDe(r.equip), monta = montaDeNovo(r);
  h += '<div class="cartao"><h3 style="margin-bottom:8px">1. Quantas vezes por semana?</h3><div class="chips">' + Object.keys(FREQS).map(k => '<button class="chip ' + (r.freq === k ? 'on' : '') + '" data-acao="rFreq" data-v="' + k + '">' + FREQS[k].nome + '</button>').join('') + '</div>' +
    (F.alt ? '<p class="mini" style="margin-top:8px">O app alterna treino e descanso' + (T && T.freq === 'alt' ? '' : ' a partir de hoje') + ', sem depender do dia da semana' + (S.plantao && r.evitarPlantao ? ', e põe os treinos nas suas folgas do plantão.' : ' (combina com escala 12x36).') + '</p>'
      : '<p class="mini" style="margin-top:10px">Em que dias?' + (r.dias.length === F.dias.length ? '' : ' ' + r.dias.length + (r.dias.length === 1 ? ' marcado.' : ' marcados.')) + '</p><div class="tr-dias">' + DSEM.map((n, i) => '<button class="chip ' + (r.dias.includes(i) ? 'on' : '') + '" data-acao="rDia" data-v="' + i + '" aria-pressed="' + r.dias.includes(i) + '">' + n + '</button>').join('') + '</div>') +
    (!F.alt && S.plantao && r.evitarPlantao && sessoesSemana(r) < r.dias.length - 0.05 ? '<div class="aviso" style="margin:8px 0 0">Com a sua escala, parte desses dias cai no plantão: na prática são ' + fmt(sessoesSemana(r), 1) + ' treinos por semana, em média. “Dia sim, dia não” encaixa os treinos nas folgas.</div>' : '') + '</div>';
  h += '<div class="cartao"><h3 style="margin-bottom:8px">2. Onde você treina?</h3><div class="chips">' + Object.keys(NOME_LOCAL).map(k => '<button class="chip ' + (local === k ? 'on' : '') + '" data-acao="rPreset" data-v="' + k + '">' + NOME_LOCAL[k] + '</button>').join('') + '</div>' +
    (local ? '' : '<p class="mini" style="margin-top:8px">Equipamento escolhido à mão (veja nas opções avançadas).</p>') + '</div>';
  h += '<div class="cartao"><h3 style="margin-bottom:4px">3. O que você quer melhorar? <span class="mini">(opcional, até 2)</span></h3><p class="mini" style="margin-bottom:8px">Esses grupos ganham mais séries, vêm primeiro no treino e definem se a semana tem mais dias de pernas ou de parte de cima. Sem escolher, fica equilibrado.</p>' + chipsFoco(r.foco, 'rFoco') + '</div>';
  if (monta) h += '<div class="cartao realce"><h3 style="margin-bottom:4px">O app vai montar</h3><div class="num" style="font-size:18px">' + esc(DIVISOES[r.div].nome) + '</div><div class="mini" style="margin-top:2px">' + esc(DIVISOES[r.div].desc) + '</div><div class="mini" style="margin-top:6px;color:var(--txt2)">' + OBJ_TREINO[r.obj].nome + (r.foco.length ? ' · foco em ' + esc(nomesFoco(r.foco)) : '') + '</div></div>';
  h += '<button class="btn bloco fant" style="margin-bottom:12px;white-space:normal" data-acao="rAv">' + (r.av ? 'Esconder opções avançadas ▲' : 'Opções avançadas: divisão, objetivo, faltas… ▼') + '</button>';
  if (r.av) {
    h += '<div class="cartao"><h3 style="margin-bottom:8px">Divisão</h3>' + divs.map(k => '<div class="tipo-c" style="border-color:' + (r.div === k ? 'var(--acento)' : 'var(--linha)') + '" data-acao="rDiv" data-v="' + k + '"><b>' + esc(DIVISOES[k].nome) + '</b><div class="mini">' + esc(DIVISOES[k].desc) + '</div><div class="mini" style="color:var(--txt2)">' + DIVISOES[k].seq.map((s, i) => letra(i) + ': ' + D[s][0]).join(' · ') + '</div></div>').join('') + '</div>';
    h += '<div class="cartao"><h3 style="margin-bottom:8px">Objetivo do treino</h3><div class="chips">' + Object.keys(OBJ_TREINO).map(k => '<button class="chip ' + (r.obj === k ? 'on' : '') + '" data-acao="rObj" data-v="' + k + '">' + OBJ_TREINO[k].nome + '</button>').join('') + '</div><p class="mini" style="margin-top:8px">Multiarticulares: ' + OBJ_TREINO[r.obj].comp[0] + ' × ' + OBJ_TREINO[r.obj].comp[1] + ' (descanso ' + descansoAjustado(OBJ_TREINO[r.obj].comp[2]) + ' s). Isoladores: ' + OBJ_TREINO[r.obj].iso[0] + ' × ' + OBJ_TREINO[r.obj].iso[1] + ' (' + descansoAjustado(OBJ_TREINO[r.obj].iso[2]) + ' s).' + (S.perfil && S.perfil.sexo === 'F' ? ' Descanso ~20% menor: mulheres costumam se recuperar mais rápido entre as séries.' : '') + '</p></div>';
    h += '<div class="cartao"><h3 style="margin-bottom:8px">Equipamento, um por um</h3><div class="chips">' + EQUIP_TREINO.filter(x => x !== 'Nenhum').map(k => '<button class="chip ' + (r.equip.includes(k) ? 'on' : '') + '" data-acao="rEquip" data-v="' + esc(k) + '">' + esc(k) + '</button>').join('') + '</div></div>';
    h += '<div class="cartao"><h3 style="margin-bottom:8px">Se faltar um dia</h3><div class="chips"><button class="chip ' + (r.modo === 'calendario' ? 'on' : '') + '" data-acao="rModo" data-v="calendario">Segue o calendário</button><button class="chip ' + (r.modo === 'sequencia' ? 'on' : '') + '" data-acao="rModo" data-v="sequencia">Continua de onde parei</button></div><p class="mini" style="margin-top:8px">' + (r.modo === 'sequencia' ? 'Se você faltar, o próximo treino é o que vem depois do último concluído — nenhum grupo fica para trás.' : 'O treino de cada dia é fixo pela data; faltar um dia pula aquele treino.') + '</p>' +
      (S.plantao ? '<div class="chips" style="margin-top:10px"><button class="chip ' + (r.evitarPlantao ? 'on' : '') + '" data-acao="rPlantao">Não treinar em dia de plantão</button></div><p class="mini" style="margin-top:6px">' + (r.evitarPlantao ? 'Nos plantões o app marca descanso' + (r.modo === 'sequencia' ? ' e o treino continua na folga seguinte.' : ' e os treinos seguem em ordem nos dias livres.') : 'O plantão não muda o treino.') + '</p>' : '') + '</div>';
  }
  if (!T) return h + '<button class="btn pri bloco grande-b" data-acao="criarPlano">Montar meu treino</button>';
  if (monta) h += '<div class="aviso">Esta mudança monta os exercícios de novo: o que você trocou ou ajustou à mão se perde. O histórico de cargas continua.</div>';
  return h + '<div class="grade2"><button class="btn" data-acao="cancRasc">Cancelar</button><button class="btn pri" data-acao="criarPlano">' + (monta ? 'Salvar e montar' : 'Salvar') + '</button></div>';
}
/* o que muda os exercícios é a divisão, o objetivo, o local e o foco. Dias, faltas e plantão só mudam a data */
function montaDeNovo(r) { const T = S.treino; if (!T) return true; const b = rascunhoDe(T); return r.div !== b.div || r.obj !== b.obj || !mesmos(r.equip, b.equip) || !mesmos(r.foco || [], b.foco); }
/* divisão para a frequência e o foco escolhidos: a do plano, se ainda serve; senão, a indicada */
function divRasc() { const r = rascunho, T = S.treino, l = divsPara(r.freq, enfDoFoco(r.foco)); return T && mesmos(r.foco || [], rascunhoDe(T).foco) && (r.freq === T.freq || l.includes(T.div)) ? T.div : l[0]; }
/* muda só os dias, as faltas ou o plantão: mesmos exercícios, e o próximo treino continua sendo o que já era */
function mudarDias(r) {
  const T = S.treino, prox = proximoTreino(), eraAlt = T.freq === 'alt', alt = r.freq === 'alt', h = hojeISO(), t = (dia(h) || {}).treino, ja = t && (t.ini || t.fim);
  Object.assign(T, { freq: r.freq, dias: alt ? [] : r.dias.slice(), modo: r.modo, evitarPlantao: !!r.evitarPlantao });
  if (T.modo === 'sequencia') {
    /* trocar os dias pode ter posto o início mais à frente: a sequência conta desde o primeiro treino feito neste plano */
    if (T.id) for (const iso in S.dias) { const y = S.dias[iso].treino; if (y && y.fim && doPlanoAtual(y) && iso < T.inicio) T.inicio = iso; }
    return;
  }
  let x = alt && eraAlt ? prox.d : addDias(h, ja ? (alt ? 2 : 1) : 0);
  for (let i = 0; i < 60 && ((!alt && !T.dias.includes(diaSemana(x))) || (T.evitarPlantao && ehPlantao(x))); i++) x = addDias(x, 1);
  /* o calendário conta os treinos desde o início do plano: acha o início que põe a letra certa no próximo dia de treino */
  for (let k = 0; k <= 120; k++) { T.inicio = addDias(x, -k); _folgas = null; const q = treinoDoDia0(x); if (!q.descanso && q.idx === prox.idx) return; }
  T.inicio = x;
}
/* mínimo de séries por semana de um grupo em foco: antebraço e trapézio são pequenos e já trabalham nos outros exercícios */
function minFoco(g) { return g === 'antebraco' ? 6 : g === 'trapezio' ? 9 : 12; }
/* Meu plano: qual treino está aberto ({ id do plano, i }; i null = todos fechados) */
let trAberto = null;
function treinoDaVez() {
  const h = hojeISO(), t = (dia(h) || {}).treino, td = treinoDoDia(h);
  return (t ? doPlanoAtual(t) : !td.descanso) && S.treino.seq[td.idx] ? { d: h, idx: td.idx } : proximoTreino();
}

/* --- cardio --- */
const TIPOS_CARDIO = {
  liss: { nome: 'Contínuo leve (LISS)', zona: [60, 70], desc: 'Ritmo confortável, dá para conversar. 30–60 min. Queima gordura com pouco impacto na recuperação do treino de força.', mods: ['17358', '17034', '01216', '02048', '02071'], min: 40 },
  mict: { nome: 'Contínuo moderado', zona: [70, 80], desc: 'Fala frases curtas. 20–45 min. Melhora o condicionamento aeróbico.', mods: ['12050', '01224', '02049', '02072', '17035'], min: 30 },
  hiit: { nome: 'Intervalado (HIIT)', zona: [85, 95], desc: 'Tiros fortes alternados com recuperação, ex.: 30 s forte / 90 s leve × 8–10. 15–25 min. Muito eficiente em pouco tempo; não faça em dias seguidos.', mods: ['01305', '12060', '02214', '02073', '02068'], min: 20, hiit: { trab: 30, desc: 90, rounds: 10 } },
  tabata: { nome: 'Tabata', zona: [90, 100], desc: '20 s no máximo / 10 s parado × 8 = 4 min por bloco. Faça 1–3 blocos após aquecer.', mods: ['02214', '01305', '02068'], min: 12, hiit: { trab: 20, desc: 10, rounds: 8 } },
  sit: { nome: 'Sprint (SIT)', zona: [95, 100], desc: '30 s de esforço total / 4 min bem leve × 4–6. Intensidade máxima, volume baixo.', mods: ['01305', '12120', '02078'], min: 25, hiit: { trab: 30, desc: 240, rounds: 5 } },
  fartlek: { nome: 'Fartlek', zona: [65, 90], desc: 'Variação livre de ritmo dentro de uma corrida ou bike contínua. 20–40 min.', mods: ['12045', '01220'], min: 30 },
  inclinado: { nome: 'Caminhada inclinada', zona: [65, 75], desc: 'Esteira com inclinação 6–12% em passo firme. Gasto alto com baixo impacto nas articulações.', mods: ['17035', '17036', '02065'], min: 30 },
  circuito: { nome: 'Circuito / funcional', zona: [70, 85], desc: 'Exercícios em sequência com pouco descanso (burpee, kettlebell, corda, escalador).', mods: ['02040', '02032', '02058', '02020'], min: 25 },
  aula: { nome: 'Aula coletiva', zona: [65, 85], desc: 'Spinning, zumba, step, aeróbica.', mods: ['01270', '02310', '02002', '02006'], min: 45 }
};
function fcMax() { return S.perfil ? Math.round(208 - 0.7 * S.perfil.idade) : null; }
function sugestaoCardio() {
  const m0 = calcMetas(), s = sugestaoBase(m0 ? m0.objetivo : 'manter');
  if (cardiosMarcados(s) < s.vezes - 0.05) s.quando = 'todo'; /* 1.8: não sugere mais vezes do que os dias daquele "quando" */
  const v = cardiosMarcados(s); if (v < s.vezes - 0.05) s.vezes = Math.max(1, Math.floor(v + 0.05)); /* nem mais do que cabe fora dos plantões */
  return s;
}
function sugestaoBase(o) {
  if (o === 'perder') return { tipo: 'liss', cod: '17034', min: 35, vezes: 4, quando: 'apos', txt: 'Para perder gordura: 3–4x por semana de contínuo leve (30–45 min), podendo trocar 1 sessão por HIIT.' };
  if (o === 'ganhar') return { tipo: 'liss', cod: '01216', min: 20, vezes: 2, quando: 'folga', txt: 'Para ganhar massa: 2x por semana de 20–30 min leve, para saúde do coração sem atrapalhar o ganho.' };
  return { tipo: 'mict', cod: '01224', min: 30, vezes: 3, quando: 'folga', txt: 'Para manter: 2–3x por semana de 30 min moderado.' };
}
/* aviso quando o "quando" escolhido tem menos dias na semana do que as vezes pedidas */
function avisoVezes(C) {
  const v = cardiosMarcados(C); if (v >= Math.min(7, C.vezes) - 0.05) return '';
  const T = S.treino, plantao = !!(T && T.evitarPlantao && S.plantao), todo = C.quando === 'todo';
  const q = C.quando === 'apos' ? ' depois da musculação' : C.quando === 'folga' ? ' nos dias de descanso' : plantao ? ' fora dos plantões' : '';
  const mais = !todo && cardiosMarcados(Object.assign({}, C, { quando: 'todo' })) > v + 0.05 ? ' Para fazer mais, escolha “Qualquer dia”.'
    : plantao ? ' Para fazer mais, aceite treinar no plantão em Meu plano.'
      : JEITOS.includes(C.tipo) ? ' Os dias ativos do plano não levam cardio intervalado. Para fazer mais, escolha um cardio contínuo.' : '';
  return (v < 0.05 ? 'Nenhum dia do seu plano serve para este cardio' + q + '.' : 'Seu plano só tem dias para ' + fmt(v, 1) + ' cardio' + (v >= 2 ? 's' : '') + ' por semana' + q + ', em média.') + mais;
}
function telaCardio() {
  const fc = fcMax(); const C = S.cardio; const sug = sugestaoCardio();
  let h = '<div class="cartao"><div class="cab"><h2>Meu cardio</h2></div>';
  if (C) { const cc = cardioCod(C.cod); h += '<div class="num" style="font-size:20px">' + esc(TIPOS_CARDIO[C.tipo].nome) + '</div><div class="sub">' + esc(cc ? cc.nome : '') + ' · ' + C.min + ' min · ' + C.vezes + 'x/semana · ' + ({ apos: 'depois da musculação', folga: 'nos dias de descanso', todo: 'em qualquer dia' })[C.quando] + '</div>' + (avisoVezes(C) ? '<div class="mini" style="margin-top:6px;color:var(--alerta)">' + avisoVezes(C) + '</div>' : '') + '<div class="chips" style="margin-top:10px"><button class="btn peq" data-acao="editarCardio">Alterar</button><button class="btn peq perigo" data-acao="remPlanoCardio">Remover</button></div>'; }
  else h += '<p class="sub">' + esc(sug.txt) + '</p><button class="btn pri bloco" data-acao="editarCardio">Montar meu cardio</button>';
  h += '</div>';
  if (fc) {
    const Z = [['Z1', 50, 60, '#4b5a63', 'Recuperação'], ['Z2', 60, 70, '#2E9BD6', 'Base aeróbica / queima de gordura'], ['Z3', 70, 80, '#4CC38A', 'Aeróbico moderado'], ['Z4', 80, 90, '#F2A93B', 'Limiar'], ['Z5', 90, 100, '#F0605D', 'Máximo']];
    h += '<details class="cartao tr-det"><summary><b>Zonas de frequência cardíaca</b>' + IC.baixo + '</summary><p class="mini">Seu máximo é de cerca de ' + fc + ' batimentos por minuto.</p>' + Z.map(z => '<div class="zona"><b>' + z[0] + '</b><span><i style="background:' + z[3] + ';width:' + (z[2] - 40) + '%"></i><span class="mini">' + z[4] + '</span></span><span class="num">' + Math.round(fc * z[1] / 100) + '–' + Math.round(fc * z[2] / 100) + '</span></div>').join('') + '<p class="mini" style="margin-top:6px">Estimativa pela fórmula de Tanaka (208 − 0,7 × idade). Um teste de esforço dá o valor real.</p></details>';
  }
  h += '<details class="cartao tr-det"><summary><b>Tipos de cardio e cronômetros</b>' + IC.baixo + '</summary><div style="margin-top:8px">' + Object.keys(TIPOS_CARDIO).map(k => { const t = TIPOS_CARDIO[k]; return '<div class="tipo-c"><b>' + esc(t.nome) + '</b> <span class="tag">' + t.zona[0] + '–' + t.zona[1] + '% do seu máximo</span><div class="mini" style="margin-top:2px">' + esc(t.desc) + '</div>' + (t.hiit ? '<button class="btn peq" style="margin-top:6px" data-acao="cronHiit" data-tipo="' + k + '">Cronômetro ' + t.hiit.trab + 's/' + t.hiit.desc + 's × ' + t.hiit.rounds + '</button>' : '') + '</div>'; }).join('') + '</div></details>';
  return h;
}
function folhaPlanoCardio() {
  const C = S.cardio || sugestaoCardio(); let t = C.tipo, cod = C.cod;
  const fl = abrirFolha('<h2 style="margin-bottom:10px">Plano de cardio</h2><label class="campo"><span>Tipo</span><select id="pcTipo">' + Object.keys(TIPOS_CARDIO).map(k => '<option value="' + k + '"' + (k === t ? ' selected' : '') + '>' + esc(TIPOS_CARDIO[k].nome) + '</option>').join('') + '</select></label><label class="campo"><span>Modalidade</span><select id="pcMod"></select></label>' +
    '<div class="grade2"><label class="campo"><span>Minutos</span><input type="number" inputmode="numeric" id="pcMin" value="' + C.min + '"></label><label class="campo"><span>Vezes por semana</span><input type="number" inputmode="numeric" id="pcVezes" value="' + C.vezes + '"></label></div>' +
    '<label class="campo"><span>Quando</span><select id="pcQuando"><option value="apos"' + (C.quando === 'apos' ? ' selected' : '') + '>Depois da musculação</option><option value="folga"' + (C.quando === 'folga' ? ' selected' : '') + '>Nos dias de descanso</option><option value="todo"' + (C.quando === 'todo' ? ' selected' : '') + '>Qualquer dia (espalhado na semana)</option></select></label><p class="mini" style="margin:-4px 0 10px">O app escolhe os dias da semana respeitando "vezes por semana".</p><div id="pcAv"></div><div class="grade2"><button class="btn" id="pcCanc">Cancelar</button><button class="btn pri" id="pcOk">Salvar</button></div>', el => {
      const mods = () => {
        const tt = $('#pcTipo', el).value; const lista = TIPOS_CARDIO[tt].mods.map(cardioCod).filter(Boolean).concat(CARDIO.filter(c => !TIPOS_CARDIO[tt].mods.includes(c.cod)));
        $('#pcMod', el).innerHTML = lista.map(c => '<option value="' + c.cod + '"' + (c.cod === cod ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('');
      };
      mods();
      const aviso = () => { const x = avisoVezes({ tipo: $('#pcTipo', el).value, vezes: clamp(num($('#pcVezes', el).value) || 3, 1, 7), quando: $('#pcQuando', el).value }); $('#pcAv', el).innerHTML = x ? '<div class="aviso">' + x + '</div>' : ''; };
      $('#pcQuando', el).onchange = aviso; $('#pcVezes', el).oninput = aviso; aviso();
      $('#pcTipo', el).onchange = () => { cod = TIPOS_CARDIO[$('#pcTipo', el).value].mods[0]; $('#pcMin', el).value = TIPOS_CARDIO[$('#pcTipo', el).value].min; mods(); aviso(); };
      $('#pcMod', el).onchange = () => cod = $('#pcMod', el).value;
      $('#pcCanc', el).onclick = () => fecharFolha(fl);
      $('#pcOk', el).onclick = () => {
        S.cardio = { tipo: $('#pcTipo', el).value, cod: $('#pcMod', el).value, min: clamp(num($('#pcMin', el).value) || 30, 4, 240), vezes: clamp(num($('#pcVezes', el).value) || 3, 1, 7), quando: $('#pcQuando', el).value };
        salvar(); fecharFolha(fl); render(); const m = calcMetas();
        toast('Cardio salvo.' + (!m ? '' : m.conta !== 'nova' ? ' A conta antiga do gasto só olha as vezes por semana.' : m.cardioDia ? ' Entram ' + fmt(m.cardioDia) + ' kcal por dia no seu gasto.' : ' Nenhum dia da semana serve para esse “Quando”: troque para contar na meta.'));
      };
    });
}
/* 1.8: nos intervalados, a velocidade ou a potência vale só para os tiros; a recuperação gasta bem menos (metMedio) */
const JEITOS = ['hiit', 'tabata', 'sit'];
/* cardios já registrados, do mais novo ao mais antigo, sem repetir a atividade */
function cardiosUsados() {
  const l = []; for (const iso of Object.keys(S.dias).sort().reverse()) for (const x of (S.dias[iso].cardio || []).slice().reverse()) if (cardioCod(x.cod) && !l.some(y => y.cod === x.cod)) l.push(x);
  return l;
}
/* pre = { cod, min, tipo } já preenchido (fim do cronômetro): registra hoje */
function folhaRegistrarCardio(pre) {
  const usados = cardiosUsados(), C = pre || cardioDoDia(dataSel) || S.cardio || usados[0], iso = pre ? hojeISO() : dataSel, kg = pesoAtual();
  const perto = Array.from(new Set([C, S.cardio].concat(usados.slice(0, 4)).filter(Boolean).map(x => x.cod))).map(cardioCod).filter(Boolean);
  const op = c => '<option value="' + c.cod + '"' + (C && C.cod === c.cod ? ' selected' : '') + '>' + esc(c.mod + ' · ' + c.nome) + '</option>';
  const fl = abrirFolha('<h2 style="margin-bottom:10px">Registrar cardio</h2><label class="campo"><span>Atividade</span><select id="rcMod">' + (perto.length ? '<optgroup label="Do seu plano e os que você já fez">' + perto.map(op).join('') + '</optgroup><optgroup label="Outras atividades">' : '') + CARDIO.filter(c => !perto.includes(c)).map(op).join('') + (perto.length ? '</optgroup>' : '') + '</select></label><label class="campo"><span>Como foi</span><select id="rcTipo"><option value="">Ritmo contínuo</option>' + JEITOS.map(k => { const H = TIPOS_CARDIO[k].hiit; return '<option value="' + k + '">' + esc(TIPOS_CARDIO[k].nome) + ': ' + H.trab + ' s forte, ' + (H.desc >= 60 ? fmt(H.desc / 60, H.desc % 60 ? 1 : 0) + ' min' : H.desc + ' s') + ' leve</option>'; }).join('') + '</select></label><label class="campo"><span>Minutos no total, com as pausas</span><input type="number" inputmode="numeric" id="rcMin" value="' + (C ? C.min : 30) + '"></label><div class="info" id="rcPrev"></div><div class="grade2"><button class="btn" id="rcCanc">Cancelar</button><button class="btn pri" id="rcOk">Registrar</button></div>', el => {
    const prev = () => {
      const c = cardioCod($('#rcMod', el).value), mi = num($('#rcMin', el).value) || 0, met = metMedio(c.cod, $('#rcTipo', el).value);
      $('#rcPrev', el).textContent = kg ? 'Gasto estimado: ' + fmt(met * kg * mi / 60) + ' kcal (MET ' + fmt(met, 1) + (met < c.met - 0.05 ? ', na média entre os tiros e a recuperação' : '') + ').' : 'Registre seu peso para estimar o gasto.';
    };
    /* vem do plano; as atividades que já são intervaladas no nome vêm marcadas como HIIT */
    const jeito = () => { const cod = $('#rcMod', el).value; $('#rcTipo', el).value = C && C.cod === cod && JEITOS.includes(C.tipo) ? C.tipo : MET_COM_PAUSA.includes(cod) ? 'hiit' : ''; };
    jeito(); $('#rcMod', el).onchange = () => { jeito(); prev(); }; $('#rcTipo', el).onchange = prev; $('#rcMin', el).oninput = prev; prev();
    $('#rcCanc', el).onclick = () => fecharFolha(fl);
    $('#rcOk', el).onclick = () => {
      const c = cardioCod($('#rcMod', el).value); const mi = num($('#rcMin', el).value), jt = $('#rcTipo', el).value; if (!mi || mi < 1 || mi > 600) { toast('Informe os minutos, de 1 a 600.'); return; }
      const d = dia(iso, true); d.cardio = d.cardio || []; d.cardio.push(Object.assign({ cod: c.cod, min: mi, kcal: kg ? Math.round(metMedio(c.cod, jt) * kg * mi / 60) : 0 }, jt ? { tipo: jt } : {}));
      salvar(); fecharFolha(fl); render(); toast(iso === dataSel ? 'Cardio registrado.' : 'Cardio registrado no dia de hoje.');
    };
  });
}

/* --- cronômetro de intervalos (HIIT/Tabata/SIT) --- */
let somCtx = null;
function bip(freq, dur) {
  try { somCtx = somCtx || new (window.AudioContext || window.webkitAudioContext)(); const o = somCtx.createOscillator(), g = somCtx.createGain(); o.frequency.value = freq || 880; o.connect(g); g.connect(somCtx.destination); g.gain.setValueAtTime(0.2, somCtx.currentTime); o.start(); o.stop(somCtx.currentTime + (dur || 0.15)); } catch (e) { /* sem áudio */ }
  if (navigator.vibrate) navigator.vibrate(dur && dur > 0.3 ? 400 : 120);
}
/* manter a tela acesa durante treino/cronômetro (Wake Lock; ignora se o aparelho não suportar) */
let travaTela = null, querTela = 0;
async function telaAcesa(liga) {
  querTela = Math.max(0, querTela + (liga ? 1 : -1));
  try {
    if (querTela && !travaTela && navigator.wakeLock) { travaTela = await navigator.wakeLock.request('screen'); travaTela.addEventListener('release', () => { travaTela = null; }); }
    else if (!querTela && travaTela) { const t = travaTela; travaTela = null; await t.release(); }
  } catch (e) { travaTela = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && querTela && !travaTela) { querTela--; telaAcesa(true); } });
function treinoEmAndamento() { const d = dia(hojeISO()); return !!(d && d.treino && d.treino.ini && !d.treino.fim); }

function folhaHiit(tipo) {
  const cfg = Object.assign({ prep: 10 }, TIPOS_CARDIO[tipo].hiit);
  let fase = 'pronto', resta = 0, round = 0, tm = null, fim = 0, ultBip = -1;
  const parar = () => { if (tm) { clearInterval(tm); tm = null; telaAcesa(false); } };
  const fl = abrirFolha('<h2>' + esc(TIPOS_CARDIO[tipo].nome) + '</h2><div class="grade4" style="margin:10px 0;align-items:end"><label class="campo"><span>Preparar (s)</span><input type="number" inputmode="numeric" id="hP" value="' + cfg.prep + '"></label><label class="campo"><span>Forte (s)</span><input type="number" inputmode="numeric" id="hT" value="' + cfg.trab + '"></label><label class="campo"><span>Leve (s)</span><input type="number" inputmode="numeric" id="hD" value="' + cfg.desc + '"></label><label class="campo"><span>Rounds</span><input type="number" inputmode="numeric" id="hR" value="' + cfg.rounds + '"></label></div><p class="mini" style="margin:-4px 0 10px">Faça 5–10 min de aquecimento leve antes de começar.</p><div class="hiit cartao"><div class="fase" id="hFase">Pronto</div><div class="grande num" id="hTempo">--</div><div class="mini" id="hRound"></div></div><button class="btn pri bloco" id="hReg" style="display:none;margin-bottom:10px">Registrar este cardio</button><div class="grade2"><button class="btn" id="hParar">Fechar</button><button class="btn pri" id="hIr">Começar</button></div>', el => {
    const pintar = () => {
      $('#hFase', el).textContent = { pronto: 'Pronto', prep: 'Prepare-se', trab: 'Forte!', desc: 'Leve', fim: 'Fim' }[fase];
      $('#hFase', el).style.color = fase === 'trab' ? 'var(--erro)' : fase === 'desc' ? 'var(--agua)' : 'var(--acento)';
      $('#hTempo', el).textContent = fase === 'pronto' ? '--' : Math.floor(resta / 60) + ':' + pad(resta % 60);
      $('#hRound', el).textContent = round ? 'Round ' + round + ' de ' + cfg.rounds : '';
      $('#hReg', el).style.display = fase === 'fim' ? '' : 'none'; $('#hIr', el).classList.toggle('pri', fase !== 'fim');
    };
    const nova = (f, seg) => { const ag = Date.now(), at = ag - fim; fase = f; fim = (f !== 'prep' && at > 0 && at < seg * 1000 ? fim : ag) + seg * 1000; ultBip = -1; };
    const passo = () => {
      resta = Math.max(0, Math.ceil((fim - Date.now()) / 1000));
      /* um bipe por segundo nos 3 últimos segundos */
      if (resta <= 3 && resta > 0 && resta !== ultBip) { ultBip = resta; bip(660, 0.08); }
      if (resta === 0) {
        if (fase === 'prep' || fase === 'desc') {
          if (round >= cfg.rounds) { fase = 'fim'; parar(); bip(990, 0.6); pintar(); return; }
          round++; nova('trab', cfg.trab); bip(990, 0.4);
        } else if (fase === 'trab') {
          if (round >= cfg.rounds) { fase = 'fim'; parar(); bip(990, 0.6); pintar(); return; }
          nova('desc', cfg.desc); bip(440, 0.4);
        }
        resta = Math.ceil((fim - Date.now()) / 1000);
      }
      pintar();
    };
    $('#hIr', el).onclick = () => {
      cfg.prep = Math.max(0, num($('#hP', el).value) ?? cfg.prep); cfg.trab = num($('#hT', el).value) || cfg.trab; cfg.desc = num($('#hD', el).value) || cfg.desc; cfg.rounds = num($('#hR', el).value) || cfg.rounds;
      const rodando = !!tm; if (tm) clearInterval(tm); round = 0; nova('prep', cfg.prep || 3); bip(880, 0.1);
      tm = setInterval(passo, 200); if (!rodando) telaAcesa(true); passo();
      $('#hIr', el).textContent = 'Recomeçar';
    };
    $('#hParar', el).onclick = () => fecharFolha(fl);
    $('#hReg', el).onclick = () => {
      const igual = [S.cardio].concat(cardiosUsados()).find(x => x && x.tipo === tipo); fecharFolha(fl);
      folhaRegistrarCardio({ tipo, cod: igual ? igual.cod : TIPOS_CARDIO[tipo].mods[0], min: Math.ceil((cfg.rounds * (cfg.trab + cfg.desc) - cfg.desc) / 60) });
    };
    pintar();
  });
  fl._aoFechar = parar; /* fechar de qualquer jeito (botão ou tocando fora) para o cronômetro */
}

/* --- descanso entre séries --- */
let descansoT = null;
function iniciarDescanso(seg) {
  pararDescanso();
  let alvo = Date.now() + seg * 1000, total = seg, ultBip = -1;
  const el = document.createElement('div'); el.className = 'timer'; el.id = 'timerDesc';
  el.innerHTML = '<span class="tm-ic">' + IC.crono + '</span><div class="tm-m"><div>Descanso <b id="tdT"></b></div><div class="barra"><i id="tdB"></i></div></div><button class="btn peq" id="tdMais">+15 s</button><button class="btn peq tm-p" id="tdPular">Pular</button>';
  document.body.appendChild(el); document.body.classList.add('com-timer');
  const tick = () => {
    const ms = Math.max(0, alvo - Date.now()), r = Math.ceil(ms / 1000), t = $('#tdT', el), b = $('#tdB', el);
    if (t) t.textContent = Math.floor(r / 60) + ':' + pad(r % 60); if (b) b.style.width = clamp(ms / total / 10, 0, 100) + '%';
    if (r > 0 && r <= 3 && r !== ultBip) { ultBip = r; bip(660, 0.06); } if (r <= 0) { bip(990, 0.5); pararDescanso(); }
  };
  $('#tdMais', el).onclick = () => { alvo += 15000; total += 15; tick(); };
  $('#tdPular', el).onclick = pararDescanso;
  tick(); descansoT = setInterval(tick, 500);
}
function pararDescanso() { clearInterval(descansoT); const t = $('#timerDesc'); if (t) t.remove(); document.body.classList.remove('com-timer'); }

/* --- evolução de cargas --- */
/* carga máxima estimada (Epley). 1.8: com 1 repetição é a própria carga, e acima de 12 a conta para de crescer: ali ela exagerava */
function umaRep(kg, r) { return r <= 1 ? kg : kg * (1 + Math.min(r, 12) / 30); }
function registrosEx() {
  const reg = {};
  Object.keys(S.dias).sort().forEach(iso => { const t = S.dias[iso].treino; if (!t || !t.s) return; for (const id in t.s) { const e = EXS.get(id), p = (t.ex || []).find(y => y.id === id); if (e && RE_TEMPO.test(p ? p.r : prescrever(e).r)) continue; t.s[id].forEach(x => { if (x.kg != null && x.r && !x.sug) { const rm = umaRep(x.kg, x.r); (reg[id] = reg[id] || []).push({ iso, kg: x.kg, r: x.r, rm }); } }); } });
  return reg;
}
function telaEvolucao() {
  const reg = registrosEx();
  const ids = Object.keys(reg);
  let feitos = 0; Object.keys(S.dias).forEach(iso => { const t = S.dias[iso].treino; if (t && t.fim && diffDias(iso, hojeISO()) < 30) feitos++; });
  let h = '<div class="cartao"><div class="linha-flex"><div class="grande">' + feitos + '</div><div class="sub">' + (feitos === 1 ? 'treino concluído' : 'treinos concluídos') + ' nos últimos 30 dias</div></div></div>';
  /* volume real (séries marcadas ✓) dos últimos 7 dias vs o plano */
  const real = {}; ultimos7(hojeISO()).forEach(iso => { const t = S.dias[iso] && S.dias[iso].treino; if (!t || !t.s) return; for (const id in t.s) { const e = EXS.get(id); if (!e || e.grupo === 'mobilidade') continue; real[e.grupo] = (real[e.grupo] || 0) + t.s[id].filter(x => x.ok).length; } });
  const plan = S.treino ? volumeSemana(S.treino) : {}; const grupos = Array.from(new Set(Object.keys(plan).concat(Object.keys(real)))).sort((x, y) => (plan[y] || 0) - (plan[x] || 0));
  if (grupos.length) h += '<div class="cartao"><div class="cab pg-cab"><h3>Séries feitas · últimos 7 dias</h3><span class="mini" style="margin-left:auto;white-space:nowrap">feitas / plano</span></div>' + grupos.map(g => { const r = real[g] || 0, p = Math.round(plan[g] || 0); return '<div class="macro"><div class="lin"><span>' + ((S.treino && (S.treino.foco || []).includes(g)) ? '<b style="color:var(--acento)">★ ' + (GRUPOS[g] || g) + '</b>' : (GRUPOS[g] || g)) + '</span><span><b>' + r + '</b> / ' + p + '</span></div><div class="barra"><i style="width:' + clamp(p ? r / p * 100 : 100, 0, 100) + '%;background:' + (p && r < p * 0.7 ? 'var(--alerta)' : 'var(--ok)') + '"></i></div></div>'; }).join('') + '<p class="mini">Conta só as séries marcadas com ✓.</p></div>';
  if (!ids.length) return h + '<div class="cartao vazio">Registre cargas e repetições nos treinos para acompanhar a evolução de cada exercício.</div>';
  h += '<div class="cartao"><div class="cab"><h3>Força estimada por exercício</h3></div><p class="mini pg-sub">Quanto você levantaria uma vez só. Toque num exercício para ver o gráfico.</p><ul class="lista">' + ids.sort((x, y) => reg[y][reg[y].length - 1].iso.localeCompare(reg[x][reg[x].length - 1].iso)).slice(0, pgVer.cargas).map(id => {
    const l = reg[id]; const best = l.reduce((a, b) => b.rm > a.rm || (b.rm === a.rm && b.r > a.r) ? b : a); const prim = l[0]; const e = EXS.get(id);
    const r1d = Math.max(...l.filter(x => x.iso === prim.iso).map(x => x.rm)), ganho = r1d ? (best.rm / r1d - 1) * 100 : 0;
    return '<li data-acao="graficoEx" data-id="' + esc(id) + '"><div class="txt"><div class="t">' + esc(e ? e.nome : id) + '</div><div class="mini">Melhor: ' + fmt(best.kg, 1) + ' kg × ' + best.r + ' (' + dataCurta(best.iso) + ')' + (best.r > 12 ? ' · estimativa pouco precisa (mais de 12 repetições)' : '') + '</div></div><div class="val">' + fmt(best.rm) + ' kg<div class="mini" style="color:' + (ganho > 0 ? 'var(--ok)' : 'var(--txt3)') + '">' + (ganho > 0 ? '+' : '') + fmt(ganho) + '%</div></div></li>';
  }).join('') + '</ul>' + pgResto('cargas', ids.length) + pgRecolhe('formula', 'Como o app calcula', '<p class="mini" style="margin:6px 0 0">Pela fórmula de Epley: carga × (1 + repetições ÷ 30), contando até 12 repetições. O número é a carga máxima de uma repetição (1RM). A porcentagem compara a sua melhor marca com a do primeiro treino.</p>') + '</div>';
  return h;
}
function folhaGraficoEx(id) {
  const l = registrosEx()[id] || []; const e = EXS.get(id);
  const porDia = {}; l.forEach(x => { const d = porDia[x.iso] || (porDia[x.iso] = { iso: x.iso, rm: 0, vol: 0, top: null }); d.rm = Math.max(d.rm, x.rm); d.vol += x.kg * x.r; if (!d.top || x.kg > d.top.kg || (x.kg === d.top.kg && x.r > d.top.r)) d.top = x; });
  const dias = Object.values(porDia).sort((a, b) => a.iso < b.iso ? -1 : 1).slice(-30);
  let g = '<div class="mini">Treine este exercício mais vezes para ver o gráfico.</div>';
  if (dias.length >= 2) {
    const W = 320, H = 130, pe = 16, mE = 34; const v = dias.map(x => x.rm); let mn = Math.min(...v), mx = Math.max(...v); if (mx - mn < 4) { mn -= 2; mx += 2; }
    const X = i => mE + (W - mE - 6) * i / (dias.length - 1), Y = y => 6 + (H - 12) * (1 - (y - mn) / (mx - mn));
    g = '<svg class="graf" viewBox="0 0 ' + W + ' ' + (H + pe) + '" role="img" aria-label="Força estimada por treino">' + [mn, (mn + mx) / 2, mx].map(y => '<line x1="' + mE + '" x2="' + W + '" y1="' + Y(y) + '" y2="' + Y(y) + '" stroke="#1E2A36"/><text x="' + (mE - 4) + '" y="' + (Y(y) + 3) + '" text-anchor="end">' + fmt(y) + '</text>').join('') +
      '<path d="' + dias.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x.rm).toFixed(1)).join('') + '" fill="none" stroke="var(--acento)" stroke-width="2" stroke-linejoin="round"/>' + dias.map((x, i) => '<circle cx="' + X(i) + '" cy="' + Y(x.rm) + '" r="3.5" fill="var(--acento)"/>').join('') +
      '<text x="' + mE + '" y="' + (H + 13) + '">' + dataCurta(dias[0].iso) + '</text><text x="' + W + '" y="' + (H + 13) + '" text-anchor="end">' + dataCurta(dias[dias.length - 1].iso) + '</text></svg><div class="mini" style="margin-top:4px">Linha: força estimada (kg) em cada treino.</div>';
  }
  /* 1.8: em séries longas o progresso aparece nas repetições, não na carga máxima estimada */
  const mr = l.filter(x => x.r > 12).reduce((a, b) => !a || b.r > a.r || (b.r === a.r && b.kg > a.kg) ? b : a, null);
  if (mr) g += '<div style="margin-top:12px"><div class="mini" style="margin-bottom:4px">Repetições da melhor série de cada treino. Recorde: <b>' + fmt(mr.kg, 1) + ' kg × ' + mr.r + '</b> (' + dataCurta(mr.iso) + ')</div>' + (dias.length >= 2 ? grafSerie(dias.map(x => ({ d: x.iso, v: x.top.r })), 'reps') : '') + '</div>';
  abrirFolha('<h2>' + esc(e ? e.nome : id) + '</h2><div style="margin:10px 0">' + g + '</div><ul class="lista">' + dias.slice().reverse().slice(0, 12).map(x => '<li><div class="txt"><div class="t">' + dataCurta(x.iso) + '</div><div class="mini">melhor série ' + fmt(x.top.kg, 1) + ' kg × ' + x.top.r + ' · volume ' + fmt(x.vol) + ' kg</div></div><div class="val">' + fmt(x.rm) + ' kg</div></li>').join('') + '</ul><button class="btn bloco" style="margin-top:10px" onclick="fecharFolha()">Fechar</button>');
}

/* --- seletor de exercícios --- */
function folhaEscolherEx(grupo, aoEscolher) {
  let g = grupo || '', limite = 60;
  const fl = abrirFolha('<h2 style="margin-bottom:10px">Escolher exercício</h2><input type="search" id="qEx" placeholder="Buscar (ex.: supino, remada, agachamento)"><div class="rolax" style="margin:10px 0" id="gEx"></div><div id="resEx"></div>', el => {
    const desenhar = () => {
      $('#gEx', el).innerHTML = '<button class="chip ' + (!g ? 'on' : '') + '" data-g="">Todos</button>' + Object.keys(GRUPOS).filter(k => k !== 'pescoco').map(k => '<button class="chip ' + (g === k ? 'on' : '') + '" data-g="' + k + '">' + GRUPOS[k] + '</button>').join('');
      const tk = sem($('#qEx', el).value).split(/\s+/).filter(Boolean);
      let lista = [];
      if (!tk.length && g && EX_CUR[g]) lista = EX_CUR[g].map(id => EXS.get(id));
      const resto = []; EXS.forEach(e => { if (g && e.grupo !== g) return; if (tk.some(t => !e.busca.includes(t))) return; if (!lista.includes(e)) resto.push(e); });
      resto.sort((a, b) => (a.tipo === 'Musculação' ? 0 : 1) - (b.tipo === 'Musculação' ? 0 : 1) || a.nome.length - b.nome.length);
      lista = lista.concat(resto); const total = lista.length; lista = lista.slice(0, limite);
      $('#resEx', el).innerHTML = '<div class="mini" style="margin-bottom:4px">' + total + ' exercícios' + (g ? ' · ' + GRUPOS[g] : '') + '</div>' + lista.map(e => '<div class="res" data-id="' + esc(e.id) + '"><div class="fig" style="width:44px;height:44px;border-radius:9px;background:var(--card2) url(' + imgEx(e) + ') center/cover;flex-shrink:0"></div><div class="txt"><div class="t">' + esc(e.nome) + '</div><div class="mini">' + esc(e.musc1) + ' · ' + esc(e.equip) + ' · ' + esc(e.tipo) + '</div></div></div>').join('') + (total ? '' : '<div class="vazio">Nada encontrado.</div>') + (total > lista.length ? '<button class="btn bloco" style="margin-top:8px" data-mais="1">Mostrar mais (' + (total - lista.length) + ' restantes)</button>' : '');
    };
    let espera = null;
    $('#qEx', el).oninput = () => { limite = 60; clearTimeout(espera); espera = setTimeout(desenhar, 200); };
    $('#gEx', el).onclick = e => { const b = e.target.closest('[data-g]'); if (b) { g = b.dataset.g; limite = 60; desenhar(); } };
    $('#resEx', el).onclick = e => { if (e.target.closest('[data-mais]')) { limite += 100; desenhar(); return; } const r = e.target.closest('[data-id]'); if (r) { fecharFolha(fl); aoEscolher(EXS.get(r.dataset.id)); } };
    desenhar();
    el._paraBusca = () => clearTimeout(espera);
  });
  fl._aoFechar = () => { const fo = $('.folha', fl); if (fo && fo._paraBusca) fo._paraBusca(); };
}
function folhaVerEx(id) {
  const e = EXS.get(id); if (!e) return;
  const imgs = []; for (let i = 0; i < Math.min(e.nimg, 2); i++) imgs.push('<img src="' + imgEx(e, i) + '" alt="" style="width:100%;border-radius:12px;background:var(--card2);min-height:120px" loading="lazy">');
  abrirFolha('<h2>' + esc(e.nome) + '</h2><div class="mini" style="margin:4px 0 10px">' + esc(e.en) + '</div><div class="grade2" style="margin-bottom:10px">' + imgs.join('') + '</div><div class="sub">Músculo principal: <b>' + esc(e.musc1) + '</b>' + (e.musc2 ? '<br>Secundários: ' + esc(e.musc2) : '') + '<br>Equipamento: ' + esc(e.equip) + ' · Nível: ' + esc(e.nivel) + (e.mec ? ' · ' + esc(e.mec) : '') + '</div><p class="mini">Imagens: Free Exercise DB (precisam de internet). Busque "' + esc(e.en) + '" para ver vídeos de execução.</p><button class="btn bloco" onclick="fecharFolha()">Fechar</button>');
}
function folhaPresc(i, j) {
  /* tudo de um exercício do plano num lugar só: séries, repetições, descanso, ordem e remover */
  const l = S.treino.seq[i].ex, p = l[j], e = EXS.get(p.id);
  const fl = abrirFolha('<h2>' + esc(e.nome) + '</h2><p class="mini" style="margin:2px 0 12px">' + esc(GRUPOS[e.grupo] || e.musc1) + ' · ' + esc(e.equip) + '</p><div class="grade3"><label class="campo"><span>Séries</span><input type="number" inputmode="numeric" id="psS" value="' + p.s + '"></label><label class="campo"><span>Repetições</span><input type="text" id="psR" value="' + esc(p.r) + '"></label><label class="campo"><span>Descanso</span><input type="number" inputmode="numeric" id="psD" value="' + p.d + '" aria-label="Descanso em segundos"></label></div><p class="mini" style="margin:-4px 0 12px">Descanso em segundos. Com 0, o ✓ não abre o cronômetro.</p><div class="grade2"><button class="btn" id="psC">Fechar</button><button class="btn pri" id="psO">Salvar</button></div>' +
    '<div class="sep"></div><div class="tr-mov"><span class="sub" id="psP"></span><button class="btn" id="psU">' + IC.cima + ' Subir</button><button class="btn" id="psB">' + IC.baixo + ' Descer</button></div><button class="btn bloco perigo" style="margin-top:10px" id="psX">Remover do treino ' + letra(i) + '</button>', el => {
    const pos = () => { const k = l.indexOf(p); $('#psP', el).textContent = (k + 1) + 'º de ' + l.length; $('#psU', el).disabled = k < 1; $('#psB', el).disabled = k >= l.length - 1; };
    const mover = v => { const k = l.indexOf(p); if (k + v < 0 || k + v >= l.length) return; l[k] = l[k + v]; l[k + v] = p; salvar(); render(); pos(); };
    pos(); $('#psU', el).onclick = () => mover(-1); $('#psB', el).onclick = () => mover(1);
    $('#psX', el).onclick = () => { const volta = guardaPlano(); l.splice(l.indexOf(p), 1); salvar(); fecharFolha(fl); render(); toast(e.nome + ' saiu do treino ' + letra(i) + '.', volta); };
    $('#psC', el).onclick = () => fecharFolha(fl);
    $('#psO', el).onclick = () => { p.s = clamp(num($('#psS', el).value) || p.s, 1, 12); p.r = $('#psR', el).value.trim() || p.r; p.d = clamp(num($('#psD', el).value) ?? p.d, 0, 600); salvar(); fecharFolha(fl); render(); };
  });
}
/* guarda no registro o nome e a lista do que foi feito: mudar o plano depois não altera este dia no histórico */
function congelarTreino(t) { const td = treinoDia(t.idx, t); t.n = td.n; t.ex = td.ex.map(p => Object.assign({ id: p.id, s: p.s, r: p.r, d: p.d }, p.extra ? { extra: true } : {})); t.extra = []; }
/* 1.8: trocar a letra troca também o nome e os exercícios guardados; as séries já anotadas continuam no registro */
function trocarLetra(t, i) {
  if (t.idx === i && doPlanoAtual(t)) return;
  t.idx = i; if (S.treino.id) t.pl = S.treino.id; else delete t.pl;
  delete t.n; delete t.ex; if (t.fim) congelarTreino(t);
}
function folhaEscolherTreino() {
  const T = S.treino;
  const fl = abrirFolha('<h2 style="margin-bottom:10px">Treino deste dia</h2>' + T.seq.map((t, i) => '<button class="btn bloco" style="margin-bottom:8px;justify-content:flex-start" data-i="' + i + '">' + letra(i) + ' — ' + esc(t.n) + '</button>').join('') + '<button class="btn bloco fant" data-i="auto">Voltar ao do plano</button>', el => {
    $$('[data-i]', el).forEach(b => b.onclick = () => {
      const d = dia(dataSel, true);
      const t = d.treino;
      if (b.dataset.i === 'auto') {
        if (t && !t.ini && !Object.values(t.s).some(l => l.some(temCarga))) d.treino = null;
        else if (t) { delete t.manual; const p = treinoDoDia0(dataSel); if (p && !p.descanso) trocarLetra(t, p.idx); }
      } else { const i = Number(b.dataset.i); if (!t) d.treino = novoRegistro(i); else trocarLetra(t, i); d.treino.manual = true; }
      salvar(); fecharFolha(fl); render();
    });
  });
}

/* ===================== ÁGUA E SONO ===================== */
function sonosQueTerminamEm(iso) { return S.sono.filter(s => s.fim.slice(0, 10) === iso); }
const SONO_MAX = 20 * 60; /* mais que isso é "Acordei" esquecido */
function sonoLongo(s) { return minutosEntre(s.ini, s.fim) > SONO_MAX; }
/* 1.8: horários repetidos contam uma vez só, registro impossível fica fora da conta e a nota é a média só dos que têm nota */
function sonoDoDia(iso) {
  const l = sonosQueTerminamEm(iso); let min = 0, ate = '';
  l.filter(s => !sonoLongo(s)).sort((a, b) => a.ini < b.ini ? -1 : 1).forEach(s => { const ini = s.ini > ate ? s.ini : ate; if (s.fim > ini) { min += minutosEntre(ini, s.fim); ate = s.fim; } });
  const n = l.filter(s => s.q); const q = n.length ? Math.round(n.reduce((a, s) => a + s.q, 0) / n.length) : 0;
  return { min, q, lista: l };
}
function sonoRepetido(ini, fim, id) { return S.sono.find(x => x.id !== id && !sonoLongo(x) && x.ini < fim && x.fim > ini); }
/* Progresso → Sono e água: só os gráficos da semana; registrar fica em Hoje */
function telaSonoAgua() {
  const hj = hojeISO(); const dias7 = ultimos7(hj); const meta = metaAguaDia(hj);
  let h = '<div class="cartao"><div class="cab"><h3>Água · últimos 7 dias (L)</h3><div class="dir"><button class="btn peq pg-b40" data-acao="folhaAgua" data-v="hoje">+ Água</button></div></div>' + grafBarras(dias7.map(x => aguaDia(x) / 1000), dias7.map(x => DSEM[diaSemana(x)]), dias7.map(x => metaAguaDia(x) / 1000), 'var(--agua)', 'L', 'agua', dias7) +
    '<p class="mini" style="margin-top:6px">Meta de hoje: ' + fmt(meta / 1000, 1) + ' L' + (somaAgua(hj) ? ' (' + somaAgua(hj) + ')' : '') + '.</p></div>';
  const horas = dias7.map(x => sonoDoDia(x).min / 60);
  const comDado = horas.filter(x => x > 0);
  const media = comDado.length ? comDado.reduce((a, b) => a + b, 0) / comDado.length : 0;
  const divida = horas.reduce((a, v) => a + (v > 0 ? Math.max(0, 7.5 - v) : 0), 0);
  h += '<div class="cartao"><div class="cab"><h3>Sono · últimos 7 dias (h)</h3><div class="dir"><button class="btn peq pg-b40" data-acao="folhaSono" data-v="hoje">+ Sono</button></div></div>' + grafBarras(horas, dias7.map(x => DSEM[diaSemana(x)]), 7.5, 'var(--sono)', 'h', 'sono', dias7) +
    '<div class="grade2" style="margin-top:8px"><div><div class="mini">Média por noite</div><div class="num" style="font-size:22px">' + (media ? hm(media * 60) : '–') + '</div></div><div><div class="mini">Faltou na semana, para 7h30 por noite</div><div class="num" style="font-size:22px">' + (media ? hm(divida * 60) : '–') + '</div></div></div>' +
    '<p class="mini" style="margin-top:8px">Adultos precisam de 7 a 9 h. Em plantão noturno, registre também o sono de dia e os cochilos: o app soma tudo que termina no mesmo dia.</p></div>';
  return h;
}
/* s pode ser um sono que ainda não está gravado (o "Acordei" que precisa de conferência): só entra ao salvar */
/* 1.10: iso = o dia que está na tela. Num dia que já passou, a sugestão é a noite dele, e não a de hoje */
function folhaSono(s, motivo, iso) {
  const solto = !!s && !S.sono.includes(s), pas = !s && iso && iso < hojeISO();
  const agora = new Date(); const ontem = new Date(agora); ontem.setDate(ontem.getDate() - 1); ontem.setHours(23, 0, 0, 0);
  const ini = s ? s.ini : pas ? addDias(iso, -1) + 'T23:00' : dtLocal(ontem), fim = s ? s.fim : pas ? iso + 'T07:00' : dtLocal(agora); let q = s ? s.q || 0 : 0;
  const fl = abrirFolha('<h2 style="margin-bottom:10px">' + (solto ? 'Confira o seu sono' : s ? 'Editar sono' : 'Registrar sono') + '</h2>' + (motivo ? '<div class="aviso">' + motivo + '</div>' : '') + '<label class="campo"><span>Dormi em</span><input type="datetime-local" id="snI" value="' + ini + '"></label><label class="campo"><span>Acordei em</span><input type="datetime-local" id="snF" value="' + fim + '"></label><div class="mini" id="snDur" style="margin:-4px 0 10px"></div><label class="campo"><span>Qualidade</span><div class="estrelas" id="snQ"></div></label><label class="campo"><span>Observação</span><input type="text" id="snN" value="' + esc(s && s.nota || '') + '" placeholder="Ex.: pós-plantão, acordei várias vezes"></label><div class="grade2">' + (solto ? '<button class="btn" id="snFora">Descartar</button>' : s ? '<button class="btn perigo" id="snDel">Excluir</button>' : '<button class="btn" id="snC">Cancelar</button>') + '<button class="btn pri" id="snO">Salvar</button></div>', el => {
    const est = () => { $('#snQ', el).innerHTML = [1, 2, 3, 4, 5].map(i => '<button type="button" class="' + (i <= q ? 'on' : '') + '" data-q="' + i + '">★</button>').join(''); };
    const dur = () => { const m = minutosEntre($('#snI', el).value, $('#snF', el).value); $('#snDur', el).textContent = isNaN(m) ? '' : (m > 0 ? 'Duração: ' + hm(m) : 'O horário de acordar precisa ser depois do de dormir.'); };
    est(); dur();
    $('#snQ', el).onclick = e => { const b = e.target.closest('[data-q]'); if (b) { q = Number(b.dataset.q); est(); } };
    $('#snI', el).oninput = dur; $('#snF', el).oninput = dur;
    if ($('#snC', el)) $('#snC', el).onclick = () => fecharFolha(fl);
    if ($('#snFora', el)) $('#snFora', el).onclick = () => { S.sonoAberto = null; salvar(); fecharFolha(fl); render(); toast('Certo, esse sono não foi registrado.'); };
    if ($('#snDel', el)) $('#snDel', el).onclick = async () => { if (await confirmar('Excluir este registro de sono?', 'Excluir', true)) { S.sono = S.sono.filter(x => x.id !== s.id); salvar(); fecharFolha(fl); render(); } };
    $('#snO', el).onclick = () => {
      const a = $('#snI', el).value, b = $('#snF', el).value; const m = minutosEntre(a, b);
      if (!a || !b || !(m > 0)) { toast('Confira os horários.'); return; }
      if (b > dtLocal(new Date())) { toast('Esse horário de acordar ainda não chegou. Confira a data e a hora.'); return; }
      if (m > SONO_MAX) { toast('Mais de 20 h de sono? Confira as datas.'); return; }
      /* mudar só a nota de um registro antigo não esbarra na conferência */
      const rep = !s || solto || a !== s.ini || b !== s.fim ? sonoRepetido(a, b, s && s.id) : null;
      if (rep) { toast('Já existe um sono nesse horário: ' + rep.ini.slice(11) + ' às ' + rep.fim.slice(11) + '. Corrija a hora ou edite o outro.'); return; }
      const reg = { id: s ? s.id : 'S' + Date.now(), ini: a, fim: b, q, nota: $('#snN', el).value.trim() };
      if (s && !solto) Object.assign(s, reg); else S.sono.push(reg);
      if (solto) S.sonoAberto = null;
      S.sono.sort((x, y) => x.ini < y.ini ? -1 : 1);
      salvar(); fecharFolha(fl); render(); toast('Sono salvo: ' + hm(m) + '.');
    };
  });
}

/* ===================== EU: perfil, peso, dados ===================== */
/* desde: ignora as pesagens antes desta data (ex.: água perdida logo depois de trocar de dieta) */
function tendenciaPeso(desde) {
  const h = hojeISO(); const l = S.peso.filter(x => x.d <= h && (!desde || x.d >= desde)).sort((a, b) => a.d < b.d ? -1 : 1);
  if (l.length < 3) return null;
  const ult = l[l.length - 1].d; const jan = l.filter(x => diffDias(x.d, ult) <= 28);
  if (diffDias(ult, h) > 14) return null; /* 1.8: última pesagem velha não é tendência de agora */
  if (jan.length < 3 || diffDias(jan[0].d, ult) < 7) return null;
  const xs = jan.map(x => diffDias(jan[0].d, x.d)), ys = jan.map(x => x.kg);
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  let num1 = 0, den = 0; xs.forEach((x, i) => { num1 += (x - mx) * (ys[i] - my); den += (x - mx) * (x - mx); });
  const incl = den ? num1 / den : 0;
  return { semana: incl * 7, pct: incl * 7 / my * 100, dias: diffDias(jan[0].d, ult), n: jan.length, ini: jan[0].d, ult };
}
/* devolve { delta, txt }; delta 0 = só o recado, sem mexer na meta */
function sugestaoAjuste() {
  const p = S.perfil, m = calcMetas(); if (!p || !m || p.usarReal || m.kcalManual || m.travas.perder) return null;
  /* depois de um ajuste, espera 14 dias para o peso responder antes de sugerir de novo */
  if (p.ajusteEm && diffDias(p.ajusteEm, hojeISO()) < 14) return null;
  /* 1.8: com menos que isso a oscilação da balança decidia por conta própria */
  const h = hojeISO(); const t = tendenciaPeso(p.trocaEm ? addDias(p.trocaEm, 10) : null);
  if (!t || t.dias < 21 || t.n < 6 || diffDias(t.ult, h) > 10) return null;
  /* o ritmo esperado sai da própria meta, sem o ajuste já aplicado: assim quem segue a meta à risca não recebe corte e a diferença fecha depois do ajuste */
  const alvo = (Math.max(m.piso, m.get * (1 + AJ[m.objetivo][p.ritmo || 'moderado'])) - m.get) * 7 / 7700 / m.kg * 100;
  const dif = t.pct - alvo; let s = null;
  /* a frase fala em quilos, que é o que a balança mostra; a conta continua em % do peso */
  const kgs = v => { const r = Math.round(v * 100) / 100 || 0; return (r > 0 ? '+' : '') + fmt(r, 2) + ' kg'; }, frase = ': o peso mudou ' + kgs(t.semana) + ' por semana, e o plano é ' + kgs(alvo * m.kg / 100) + '.';
  if (m.objetivo === 'perder') { if (dif > 0.25) s = { delta: -150, txt: 'Você está perdendo menos que o planejado' + frase }; else if (dif < -0.5) s = { delta: 150, txt: 'Você está perdendo mais rápido que o planejado' + frase + ' Perder rápido demais custa massa muscular.' }; }
  else if (m.objetivo === 'ganhar') { if (dif < -0.1) s = { delta: 150, txt: 'O peso está subindo menos que o planejado' + frase }; else if (dif > 0.25) s = { delta: -150, txt: 'O peso está subindo mais rápido que o planejado' + frase + ' Parte disso costuma ser gordura.' }; }
  else if (Math.abs(t.pct) > 0.3) s = { delta: t.pct > 0 ? -100 : 100, txt: 'O peso está ' + (t.pct > 0 ? 'subindo' : 'caindo') + ' ' + fmt(Math.abs(t.semana), 2) + ' kg por semana, e o seu objetivo é manter.' };
  if (!s) return null;
  /* a diferença vem do que foi comido, não da meta: mudar a meta não resolve */
  const com = diasCompletos(t.ini, h, m.getFormula), fora = com.n >= 10 ? com.media - m.kcal : 0;
  if (s.delta < 0 ? fora > m.kcal * 0.10 : fora < -m.kcal * 0.10) return { delta: 0, txt: s.txt + ' Mas a meta não precisa mudar: nos dias anotados você comeu em média ' + fmt(Math.abs(fora)) + ' kcal ' + (fora > 0 ? 'acima' : 'abaixo') + ' dela. Tente chegar perto da meta por 2 semanas antes de mexer.' };
  if (s.delta < 0 && m.kcal <= m.piso) return null; /* já está no mínimo seguro */
  if (Math.abs(m.ajuste + s.delta) > 600) return null;
  return s;
}
/* guarda o ajuste da meta e devolve a função que o repõe (Desfazer) */
function guardaAjuste() { const p = S.perfil, a = { ajusteKcal: p.ajusteKcal || 0, ajusteConta: p.ajusteConta || null, ajusteEm: p.ajusteEm || null }; return () => { Object.assign(S.perfil, a); salvar(); render(); }; }
function grafPeso() {
  const l = S.peso.slice().sort((a, b) => a.d < b.d ? -1 : 1).slice(-60);
  if (l.length < 2) return '<div class="mini">Registre o peso pelo menos 2 vezes para ver o gráfico.</div>';
  const W = 320, H = 130, pe = 16, mE = 30;
  const kgs = l.map(x => x.kg); let mn = Math.min(...kgs), mx = Math.max(...kgs); if (mx - mn < 2) { mn -= 1; mx += 1; }
  const d0 = l[0].d, dt = Math.max(1, diffDias(d0, l[l.length - 1].d));
  const X = d => mE + (W - mE - 6) * diffDias(d0, d) / dt, Y = v => 6 + (H - 12) * (1 - (v - mn) / (mx - mn));
  let s = '<svg class="graf" viewBox="0 0 ' + W + ' ' + (H + pe) + '" role="img" aria-label="Peso ao longo do tempo">';
  [mn, (mn + mx) / 2, mx].forEach(v => { s += '<line x1="' + mE + '" x2="' + W + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#1E2A36"/><text x="' + (mE - 4) + '" y="' + (Y(v) + 3) + '" text-anchor="end">' + fmt(v, 1) + '</text>'; });
  const media = l.map((x, i) => { const jan = S.peso.filter(y => diffDias(y.d, x.d) >= 0 && diffDias(y.d, x.d) < 7); return jan.reduce((a, b) => a + b.kg, 0) / jan.length; });
  s += '<path d="' + l.map((x, i) => (i ? 'L' : 'M') + X(x.d).toFixed(1) + ' ' + Y(media[i]).toFixed(1)).join('') + '" fill="none" stroke="var(--lima)" stroke-width="2" stroke-linejoin="round"/>';
  l.forEach((x, i) => { s += '<circle cx="' + X(x.d) + '" cy="' + Y(x.kg) + '" r="3.5" fill="#8A97A5" stroke="var(--card)" stroke-width="2"/><circle cx="' + X(x.d) + '" cy="' + Y(x.kg) + '" r="12" fill="transparent" data-ptxt="' + esc(dataCurta(x.d) + ': ' + fmt(x.kg, 1) + ' kg · média 7 dias ' + fmt(media[i], 1) + ' kg') + '"/>'; });
  s += '<text x="' + mE + '" y="' + (H + 13) + '">' + dataCurta(l[0].d) + '</text><text x="' + W + '" y="' + (H + 13) + '" text-anchor="end">' + dataCurta(l[l.length - 1].d) + '</text></svg><div class="tip" id="tip-peso">Pontos: pesagens · linha: média de 7 dias. Toque num ponto.</div>';
  return s;
}
document.addEventListener('click', e => { const c = e.target.closest('[data-ptxt]'); if (c) { const t = $('#tip-peso'); if (t) t.textContent = c.dataset.ptxt; } });
function linhaEu(acao, t, sub) { return '<li data-acao="' + acao + '"><div class="txt"><div class="t">' + t + '</div><div class="mini">' + sub + '</div></div><span class="seta">›</span></li>'; }
/* 1.10: a meta sai de um de três lugares: 'real' (registros), 'perfil' (conta nova ou antiga) ou 'nutri' (números digitados) */
const FONTES = { real: 'Pelos meus registros', perfil: 'Pelo meu perfil', nutri: 'Pelos números do nutricionista' };
function fonteMeta(m) { return m.kcalManual ? 'nutri' : S.perfil.usarReal ? 'real' : 'perfil'; }
function textoFonte(m) {
  const f = fonteMeta(m), dig = f === 'nutri' ? [] : Object.keys(metasDigitadas()).map(k => FAIXA_META[k][0].toLowerCase());
  return FONTES[f] + (f === 'real' && !m.usaReal ? ' · faltam dados, por enquanto vale o perfil' : '') + (dig.length ? ' · ' + dig.join(', ').replace(/, ([^,]*)$/, ' e $1') + ' do nutricionista' : '') +
    (f !== 'perfil' ? '' : cartaoContaGasto() ? ' · escolha a conta nova ou a antiga' : m.real ? ' · já dá para usar os seus registros' : '');
}
function telaEu() {
  const p = S.perfil; const m = calcMetas();
  let h = '<div class="cartao"><div class="cab"><h2>Perfil</h2>' + (p ? '<div class="dir"><button class="btn peq eu-40" data-acao="editarPerfil">Editar</button></div>' : '') + '</div>';
  if (p) h += '<div class="sub">' + (p.sexo === 'M' ? 'Homem' : 'Mulher') + ' · ' + p.idade + ' anos · ' + p.altura + ' cm · ' + fmt(pesoAtual(), 1) + ' kg' + (p.bf ? ' · ' + p.bf + '% gordura' : '') + '<br>' + ROTINAS[p.rotina][0] + ' · ' + OBJETIVOS[p.objetivo] + (p.objetivo !== 'manter' ? ' (' + RITMOS[p.ritmo].toLowerCase() + ')' : '') + '</div>';
  else h += '<p class="sub">Preencha para o app calcular suas metas.</p><button class="btn pri bloco" data-acao="editarPerfil">Configurar meu perfil</button>';
  h += '<button class="btn peq eu-40" style="margin-top:10px" data-acao="novaBio">Preencher pela bioimpedância</button></div>';
  if (m) {
    const pc = x => Math.round(x / m.kcal * 100), sn = v => (v > 0 ? '+' : '') + v;
    const sug = sugestaoAjuste();
    h += '<div class="cartao"><div class="cab"><h2>Minhas metas</h2></div>' + m.avisos.map(a => '<div class="aviso">' + esc(a) + '</div>').join('') +
      (sug ? '<div class="eu-sug"><p>' + esc(sug.txt) + '</p>' + (sug.delta ? '<button class="btn pri bloco" data-acao="aplicarAjuste" data-v="' + sug.delta + '">Mudar a meta em ' + sn(sug.delta) + ' kcal</button>' : '') + '</div>' : '') +
      '<div class="linha-flex" style="margin-bottom:10px"><div class="grande">' + fmt(m.kcal) + '</div><div class="sub">kcal por dia</div></div>' +
      (m.ajuste && !m.kcalManual ? '<div class="linha-flex" style="margin-bottom:10px"><div class="mini">Inclui um ajuste de ' + sn(m.ajuste) + ' kcal</div><div class="dir"><button class="btn peq eu-40" data-acao="tirarAjuste">Tirar ajuste</button></div></div>' : '') +
      '<div class="grade3 eu-mac">' + [['Proteína', m.prot, 'var(--p)', m.prot * 4], ['Carboidrato', m.carb, 'var(--c)', m.carb * 4], ['Gordura', m.gord, 'var(--g)', m.gord * 9]].map(x => '<div class="cartao" style="margin:0;padding:10px"><div class="mini"><i class="ponto" style="background:' + x[2] + '"></i>' + x[0] + '</div><div class="num" style="font-size:24px">' + x[1] + ' g</div><div class="mini">' + pc(x[3]) + '% · <span>' + fmt(x[1] / m.kg, 1) + ' g/kg</span></div></div>').join('') + '</div>' +
      '<div class="grade2" style="margin-top:10px"><div><div class="mini">Água</div><div class="num" style="font-size:20px">' + fmt(m.agua / 1000, 1) + ' L</div><div class="mini">' + textoAguaExtra(m) + '</div></div><div><div class="mini">Fibra</div><div class="num" style="font-size:20px">' + m.fibra + ' g</div></div></div>' +
      '<p class="mini" style="margin:8px 0">Tem doença nos rins? Não siga esta meta de proteína nem de água sem falar com seu médico.</p>' +
      '<ul class="lista eu-fonte">' + linhaEu('fonteMeta', 'De onde sai minha meta', textoFonte(m)) + '</ul></div>';
  }
  /* ajustes: cada um numa linha; os detalhes abrem numa folha, e os de ligar e desligar mudam no toque */
  const chave = (acao, t, sub, on) => '<li data-acao="' + acao + '" data-marcado="' + on + '"><div class="txt"><div class="t">' + t + '</div><div class="mini">' + sub + '</div></div><i class="eu-chave' + (on ? ' on' : '') + '"></i></li>';
  const P = S.plantao, J = jejumAtivo();
  const prox = []; if (P) for (let i = 0; i < 14 && prox.length < 2; i++) { const x = addDias(hojeISO(), i); if (ehPlantao(x)) prox.push(i < 2 ? rotuloDia(x).toLowerCase() : DSEM[diaSemana(x)].toLowerCase() + ' ' + dataCurta(x)); }
  h += '<div class="cartao eu-aj" id="ajustes"><div class="cab"><h2>Ajustes</h2></div><ul class="lista">' +
    (m ? linhaEu('editarEstilo', 'Estilo de dieta e jejum', esc(ESTILOS[m.estilo].nome) + (J ? ' · jejum ' + esc(J.tipo) : ' · sem jejum')) : '') +
    linhaEu('editarPlantao', 'Escala de plantão', P ? (P.tipo === 'manual' ? (P.porMes ? 'Marco os dias à mão' : 'Falta dizer quantos plantões faz por mês') : esc(P.tipo)) + (prox.length ? ' · próximos: ' + prox.join(' e ') : ' · nenhum plantão em 14 dias') : 'Não uso') +
    linhaEu('refeicoesDia', 'Refeições do dia', refAtivas().map(k => REFEICOES[k]).join(', ')) +
    linhaEu('tamanhoCopo', 'Tamanho do copo', fmt(S.cfg.copo) + ' ml') +
    (m ? chave('togEconomico', 'Dieta econômica', 'Cardápio com alimentos mais baratos', economico()) : '') +
    chave('togSemSal', 'Cozinho sem sal', 'Tira o sal da conta de sódio dos preparos', !!S.cfg.semSal) + '</ul></div>';
  const antigas = ['v18', 'v16', 'ruim'].filter(q => lerCopia(q));
  h += '<div class="cartao"><div class="cab"><h2>Meus dados</h2></div><p class="mini">Tudo fica só neste aparelho. ' + (S.cfg.ultimoBackup ? 'Última cópia: <b>' + dataCurta(S.cfg.ultimoBackup) + '</b>.' : '<b style="color:var(--alerta)">Nenhuma cópia feita ainda.</b>') + ' O app lembra você a cada 2 semanas.' + (S.fotos.length ? ' <b>As fotos não vão nesta cópia</b>: exporte-as à parte em Progresso › Fotos.' : '') + (armazenamentoPersistente === false ? ' <span style="color:var(--alerta)">O navegador pode limpar os dados sozinho: instale o app na tela inicial e exporte cópias.</span>' : '') + '</p><div class="grade2"><button class="btn" data-acao="exportar">Exportar cópia</button><button class="btn" data-acao="importar">Importar cópia</button></div>' +
    (antigas.length || lerCopia('imp') ? '<details class="eu-det"><summary>Cópias antigas</summary>' + (lerCopia('imp') ? '<button class="btn bloco" style="margin-bottom:8px" data-acao="desfazerImport">Desfazer a última importação</button>' : '') +
      antigas.map(q => '<button class="btn bloco" style="margin-bottom:8px" data-acao="baixarCopia" data-v="' + q + '">Baixar cópia ' + COPIAS[q][1] + '</button>').join('') +
      (lerCopia('v18') || lerCopia('v16') ? '<p class="mini" style="margin:0">São os seus dados como estavam antes da atualização. Só servem para voltar à versão anterior do app. Se faltar espaço no aparelho, o app apaga essas cópias sozinho.</p>' : '') + '</details>' : '') +
    '<div class="sep"></div><button class="btn perigo bloco" data-acao="apagarTudo">Apagar todos os dados</button></div>';
  h += '<div class="cartao eu-cred"><details class="eu-det"><summary>Fontes e créditos</summary><div class="mini" style="margin-top:6px;line-height:1.6">' + creditosAlimentos() + '<br>Exercícios: Free Exercise DB (domínio público), ' + EXS.size + ' exercícios, nomes traduzidos.<br>Gasto calórico: Compendium of Physical Activities 2024 (MET). Fatores de atividade da conta nova: FAO/OMS/ONU 2001, ajustados pelas equações DRI 2023.<br>Metabolismo: Mifflin-St Jeor / Katch-McArdle. FC máx: Tanaka. 1RM: Epley. Gasto real: média ingerida − variação de peso × 7.700 kcal/kg.<br>Medidas caseiras: valores aproximados, confira com balança quando puder.<br>As metas são estimativas e não substituem nutricionista ou médico.</div></details></div>';
  h += '<p class="mini" style="text-align:center;margin:4px 0 14px">Forja · versão ' + APP_VERSAO + '</p>';
  return h;
}
/* 1.8: de onde vêm os alimentos e a versão de cada fonte. A lista nova (ALIM_LISTA) traz os créditos dela; sem ela, vale só a tabela */
function creditosAlimentos() {
  const L = window.ALIM_LISTA, link = (url, t) => '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(t) + '</a>';
  const notas = Object.values(window.ALIM_NOTAS || {}), corr = notas.filter(n => n.campos).length;
  let h = 'Alimentos: TBCA, Tabela Brasileira de Composição de Alimentos (USP/FoRC), edição de 2023 (7.2), ' + FOODS.size.toLocaleString('pt-BR') + ' itens no total, valores por 100 g (os preparos "com sal" e "sem sal" com as mesmas calorias viraram um item só; o sódio segue a opção "Cozinho sem sal").';
  if (L) h += '<br>Lista de alimentos do app: versão ' + esc(L.versao) + ', com ' + fmt(corr) + ' correções e ' + fmt(notas.length - corr) + ' alimentos de outras tabelas. Toque num alimento e abra "Mais nutrientes" para ver a origem do valor.<br>Fontes da lista: ' + (L.fontes || []).map(f => link(f.url, f.nome) + ' (' + esc(f.versao) + '; ' + esc(f.licenca) + ')').join('; ') + '.';
  return h + '<br>Produtos buscados na internet: ' + link('https://br.openfoodfacts.org', 'Open Food Facts') + ', base livre feita por voluntários, licença ' + link('https://opendatacommons.org/licenses/odbl/1-0/', 'ODbL') + '. A consulta só acontece quando você toca no botão e leva apenas o texto ou o código digitado.';
}
/* a meta que sairia com outra escolha, sem gravar nada */
function metaSe(mud, conta) { const p = S.perfil; S.perfil = Object.assign({}, p, mud); try { return calcMetas0(conta); } finally { S.perfil = p; } }
/* os números do nutricionista, em uso ou guardados (manualAntes) quando a pessoa escolhe outra fonte */
function numerosNutri(p) { return Object.assign({}, typeof p.manualAntes === 'object' ? p.manualAntes : null, p.manual); }
/* o que continua digitado quando a meta passa a sair dos registros ou do perfil: a água fica, porque pode ser ordem médica */
function semNutri(p) { return !metaSe({}).kcalManual ? p.manual || null : p.manual.agua != null ? { agua: p.manual.agua } : null; }
/* troca de onde sai a meta; o Desfazer devolve tudo como estava */
function usarFonte(q, conta) {
  const p = S.perfil, m = calcMetas(), antes = { usarReal: !!p.usarReal, manual: p.manual || null, manualAntes: p.manualAntes || null }, contaAntes = S.cfg.contaGasto;
  if (q === 'nutri') { p.manual = numerosNutri(p); p.manualAntes = null; }
  else { if (m.kcalManual) { const l = semNutri(p); p.manualAntes = numerosNutri(p); p.manual = l; } p.usarReal = q === 'real'; if (conta) S.cfg.contaGasto = conta; }
  salvar(); render();
  toast('Meta ' + { real: 'pelos seus registros', perfil: 'pelo seu perfil' + (conta ? ', conta ' + conta : ''), nutri: 'pelos números do nutricionista' }[q] + ': ' + fmt(calcMetas().kcal) + ' kcal.' + (m.kcalManual && q !== 'nutri' ? ' Os números do nutricionista ficaram guardados.' : ''),
    () => { Object.assign(S.perfil, antes); if (contaAntes) S.cfg.contaGasto = contaAntes; else delete S.cfg.contaGasto; salvar(); render(); });
}
function contaPerfil(m, p) {
  return 'Metabolismo basal (' + (p.bf ? 'Katch-McArdle, usa % de gordura' : 'Mifflin-St Jeor') + '): <b>' + fmt(m.tmb) + ' kcal</b><br>Fator de atividade: ' + fmt(m.fator, 2) + ' (rotina + ' + fmt(m.sessoes, 1) + ' treinos' + (m.conta === 'nova' ? '' : ' e ' + cardioSemana() + ' cardios') + ' por semana)' +
    (m.conta === 'nova' && S.cardio ? '<br>Cardio do plano: <b>+' + fmt(m.cardioDia) + ' kcal por dia</b> (' + fmt(cardiosMarcados(), 1) + ' vezes por semana de ' + S.cardio.min + ' min, em média). Vale para o cardio planejado: se você não fizer, a meta fica alta.' : '') + '<br>Gasto total estimado: <b>' + fmt(m.get) + ' kcal</b><br>Objetivo: ' + OBJETIVOS[m.objetivo] + ' ' + (AJ[m.objetivo][p.ritmo] ? (AJ[m.objetivo][p.ritmo] > 0 ? '+' : '') + Math.round(AJ[m.objetivo][p.ritmo] * 100) + '%' : '') + (m.ajuste ? ', com ajuste de ' + (m.ajuste > 0 ? '+' : '') + m.ajuste + ' kcal' : '') +
    '<br>Proteína e gordura por kg' + (m.refKg < m.kg ? ' de peso de referência (' + fmt(m.refKg, 1) + ' kg, porque o IMC passa de 27,5)' : ' de peso') + '; carboidrato completa as calorias.' + (m.aperto ? ' Como a meta é baixa, o app reduziu um pouco a gordura e a proteína para não faltar carboidrato.' : '');
}
/* 1.10: uma folha só para gasto real, conta do gasto e números do nutricionista. Tocar numa opção já vale; tocar na que está valendo mostra os detalhes. abre = parte que já vem aberta */
function folhaMeta(abre) {
  const p = S.perfil, m = calcMetas(); if (!m) return;
  const uso = fonteMeta(m), livre = semNutri(p), mr = metaSe({ usarReal: true, manual: livre }), mp = metaSe({ usarReal: false, manual: livre }), mn = metaSe({ manual: numerosNutri(p) });
  const contas = { nova: metaSe({ usarReal: false, manual: livre }, 'nova'), antiga: metaSe({ usarReal: false, manual: livre }, 'antiga') }, falta = !!cartaoContaGasto();
  const bt = (at, on, nome, sub, kc) => '<button type="button" class="eu-op-b" ' + at + ' aria-pressed="' + on + '"><i class="eu-mk"></i><span class="txt"><b>' + nome + '</b><small>' + sub + '</small></span>' + (kc ? '<span class="eu-kc"><b>' + fmt(kc) + '</b><small>kcal</small></span>' : '') + '</button>';
  const op = (k, sub, kc, resto) => '<div class="eu-op' + (k === uso ? ' on' : '') + '">' + bt('data-v="' + k + '"', k === uso, FONTES[k], sub, kc) + resto + '</div>';
  const det = (k, t, corpo) => '<details class="eu-det" data-d="' + k + '"' + (abre === k || (k === 'perfil' && falta) ? ' open' : '') + '><summary>' + t + '</summary>' + corpo + '</details>';
  const conta = (k, nome, sub) => '<div class="eu-op' + (k === contaGasto() ? ' on' : '') + '">' + bt('data-c="' + k + '"', k === contaGasto(), nome, sub, contas[k].kcal) + '</div>';
  const fl = abrirFolha('<h2>De onde sai minha meta</h2><p class="mini" style="margin:4px 0 12px">Escolha de onde vêm as calorias. Dá para trocar quando quiser.</p>' +
    op('real', mr.usaReal ? 'O que você come e como o peso muda' : 'Faltam registros. Toque para ver quantos.', mr.usaReal && mr.kcal, det('real', mr.usaReal ? 'Como funciona' : 'O que falta', corpoGastoReal(mr))) +
    op('perfil', 'Peso, altura, idade, rotina e treinos', mp.kcal, det('perfil', falta ? 'Escolha a conta: nova ou antiga' : 'Ver a conta', (falta ? '<p class="mini">' + textoContaGasto(contas.antiga, contas.nova) + '</p>' : '') +
      conta('nova', 'Conta nova', 'Referência oficial (FAO/OMS). O cardio entra pelos minutos.') + conta('antiga', 'Conta antiga', 'Usada até a versão 1.7. Costuma estimar menos gasto.') + '<p class="mini" style="line-height:1.6">' + contaPerfil(mp, p) + '</p>')) +
    op('nutri', uso === 'nutri' ? 'Os números que você digitou' : mn.kcalManual ? 'Guardados. Toque para usar de novo.' : Object.keys(numerosNutri(p)).length ? 'Faltam as calorias. Toque para completar.' : 'Toque para digitar os que ele passou', mn.kcalManual && mn.kcal, mn.kcalManual ? '<button class="btn peq eu-40" id="fmN">Ver ou mudar os números</button>' : '') +
    '<p class="mini">São estimativas. Acompanhe o peso por 2 a 3 semanas e ajuste.</p><button class="btn bloco fant" id="fmF">Fechar</button>', el => {
      $('#fmF', el).onclick = () => fecharFolha(fl); if ($('#fmN', el)) $('#fmN', el).onclick = () => folhaMetasManuais(fl);
      const vai = (q, c) => { fecharFolha(fl); usarFonte(q, c); };
      $$('[data-c]', el).forEach(b => b.onclick = () => vai('perfil', b.dataset.c));
      $$('[data-v]', el).forEach(b => b.onclick = () => {
        const k = b.dataset.v, d = $('[data-d="' + k + '"]', el);
        if (k === 'nutri') { if (uso === 'nutri' || !mn.kcalManual) folhaMetasManuais(fl); else vai(k); }
        else if (k === uso || (k === 'real' && !mr.usaReal)) d.open = !d.open; else vai(k);
      });
    });
}
/* de onde vem o gasto real, ou o que falta para ele */
function corpoGastoReal(m) {
  const r = m.real;
  if (!r) {
    const x = dadosGastoReal(m.getFormula);
    return '<p class="mini">Anote o que come e se pese 2 ou 3 vezes por semana. Com cerca de 3 semanas, o app calcula seu gasto pelos <b>seus registros</b>, sem depender só da conta do perfil.</p>' +
      (x.ok ? '<p class="mini">Já há dados suficientes, mas eles não fecham com o esperado para você: falta comida anotada ou alguma pesagem está errada.</p>'
        : '<p class="mini">Até agora: ' + x.pes.length + ' de ' + REAL_MIN.pesagens + ' pesagens · ' + x.dias + ' de ' + REAL_MIN.dias + ' dias entre a primeira e a última · ' + x.com.n + ' de ' + REAL_MIN.comida + ' dias com a comida completa nesse período.' + (x.com.fora > x.com.n / 3 ? ' Outros ' + x.com.fora + ' dias parecem anotados pela metade; enquanto forem tantos, o app usa a fórmula.' : '') + '</p>');
  }
  const dif = r.kcal - m.getFormula, pc = Math.round(r.peso * 100);
  return '<p class="mini">Seu gasto pelos registros: <b>' + fmt(r.kcal) + ' kcal por dia</b>. Pela conta do perfil seriam ' + fmt(m.getFormula) + ' (' + (dif > 0 ? '+' : '') + fmt(dif) + ').</p>' +
    '<p class="mini">Últimos 28 dias: você comeu em média ' + fmt(r.mediaIngerida) + ' kcal (' + r.diasComida + ' dias completos' + (r.descartados ? '; ' + r.descartados + ' anotados pela metade ficaram de fora' : '') + ') e o peso variou ' + (r.kgSemana > 0 ? '+' : '') + fmt(r.kgSemana, 2) + ' kg/semana (' + r.pesagens + ' pesagens). Só por isso daria ' + fmt(r.bruto) + ' kcal; como a balança oscila, o app mistura ' + pc + '% dos seus registros com ' + (100 - pc) + '% da conta do perfil. Com esta escolha a meta se corrige sozinha, e o ajuste de sugestão não entra.</p>';
}
function folhaRefeicoes() {
  const w = janelaJejum(), pinta = el => { $('#rfL', el).innerHTML = ORDEM_REF.map(k => { const on = refAtivas().includes(k); return '<button class="chip eu-40 ' + (on ? 'on' : '') + '" data-v="' + k + '" aria-pressed="' + on + '">' + REFEICOES[k] + '</button>'; }).join(''); };
  const fl = abrirFolha('<h2>Refeições do dia</h2><p class="mini" style="margin:4px 0 12px">Marque as que você faz. O cardápio divide a meta entre elas.' + (w ? ' No seu jejum, você come das ' + hhmm(w.ini) + ' às ' + hhmm(w.fim) + '.' : '') + '</p><div class="chips" id="rfL"></div><button class="btn pri bloco" style="margin-top:16px" id="rfF">Pronto</button>', el => {
    pinta(el); $('#rfL', el).onclick = e => { const b = e.target.closest('[data-v]'); if (b) { ACOES.togRef(b); pinta(el); } };
    $('#rfF', el).onclick = () => fecharFolha(fl);
  });
}
function folhaCopo() {
  const fl = abrirFolha('<h2>Tamanho do copo</h2><p class="mini" style="margin:4px 0 12px">É quanto o app soma quando você toca em Água.</p><div class="chips" id="cpL">' + [200, 250, 300, 350, 500].map(v => '<button class="chip eu-40" data-v="' + v + '">' + v + ' ml</button>').join('') + '</div><label class="campo" style="margin-top:12px"><span>Em ml</span><input type="text" inputmode="numeric" id="cpV" value="' + esc(S.cfg.copo) + '"></label><div class="grade2"><button class="btn" id="cpC">Cancelar</button><button class="btn pri" id="cpO">Salvar</button></div>', el => {
    const i = $('#cpV', el), marca = () => $$('#cpL .chip', el).forEach(c => c.classList.toggle('on', c.dataset.v === i.value.trim())); marca(); i.oninput = marca;
    $('#cpL', el).onclick = e => { const b = e.target.closest('[data-v]'); if (b) { i.value = b.dataset.v; marca(); } };
    $('#cpC', el).onclick = () => fecharFolha(fl);
    $('#cpO', el).onclick = () => { const v = numMilhar(i.value); if (!(v >= 50 && v <= 2000)) { toast('Use um copo de 50 a 2.000 ml.'); return; } S.cfg.copo = Math.round(v); salvar(); fecharFolha(fl); render(); toast('Copo de ' + fmt(S.cfg.copo) + ' ml.'); };
  });
}
const FRASES_ESTILO = { padrao: 'De tudo um pouco, com o carboidrato que a meta permite.', lowcarb: 'Menos arroz, pão e massa; mais proteína e verduras.', keto: 'Quase sem carboidrato: carnes, ovos, queijos e verduras.', nocarb: 'Só alimentos de origem animal. É a mais restritiva.' };
function folhaEstilo() {
  const p = S.perfil, trv = travasDe(p); let est = ESTILOS[p.estilo] ? p.estilo : 'padrao'; const est0 = est; let jt = S.jejum ? S.jejum.tipo : '';
  const barrado = k => trv.estilo && (k === 'keto' || k === 'nocarb'); let jIni = S.jejum ? S.jejum.inicio : '12:00';
  const fl = abrirFolha('<h2>Estilo de dieta e jejum</h2><p class="mini" style="margin:4px 0 12px">As calorias não mudam. Muda a divisão entre carboidrato e gordura, e o cardápio acompanha.</p><div id="esL"></div><div id="esAvE"></div><details class="eu-det"><summary>Números e explicação</summary><div class="mini" id="esN"></div></details>' +
    '<h3 style="margin:14px 0 4px">Jejum intermitente</h3><p class="mini" style="margin-bottom:8px">Combina com qualquer estilo. Muda só <b>quando</b> você come, não quanto.</p><div class="chips" id="esJ"></div><div id="esJW"></div><div id="esAv"></div>' +
    '<div class="grade2" style="margin-top:14px"><button class="btn" id="esC">Cancelar</button><button class="btn pri" id="esO">Salvar</button></div>', el => {
      const pintar = () => {
        const prev = k => { const salvo = p.estilo; p.estilo = k; const mm = calcMetas0(); p.estilo = salvo; return mm; };
        const pct = (g, f, mm) => ' g (' + Math.round(g * f / mm.kcal * 100) + '%)', mm = prev(est), igual = prev('lowcarb').carb >= prev('padrao').carb;
        $('#esL', el).innerHTML = Object.keys(ESTILOS).map(k => '<div class="eu-op' + (k === est ? ' on' : '') + '"><button type="button" class="eu-op-b" data-es="' + k + '" aria-pressed="' + (k === est) + '"><i class="eu-mk"></i><span class="txt"><b>' + esc(ESTILOS[k].nome) + '</b><small>' + (barrado(k) ? esc(trv.motivo) + ', não é indicada.' + (k === est ? ' Fica guardada, e o app usa a Equilibrada.' : '') : k === 'lowcarb' && igual ? 'Com a sua meta fica igual à Equilibrada, que já tem pouco carboidrato.' : FRASES_ESTILO[k]) + '</small></span></button></div>').join('');
        $('#esAvE', el).innerHTML = AVISOS_ESTILO[est] ? '<div class="aviso" style="line-height:1.5">' + esc(AVISOS_ESTILO[est]) + '</div>' : '';
        $('#esN', el).innerHTML = '<p><b>' + esc(ESTILOS[est].nome) + '</b>: ' + esc(ESTILOS[est].desc) + '</p>' + (barrado(est) ? '' : '<p>Com a sua meta: carboidrato ' + mm.carb + pct(mm.carb, 4, mm) + ', proteína ' + mm.prot + pct(mm.prot, 4, mm) + ' e gordura ' + mm.gord + pct(mm.gord, 9, mm) + '.</p>');
        if (trv.jejum) { $('#esJ', el).innerHTML = '<div class="mini">' + esc(trv.motivo) + ', jejum não é indicado.' + (S.jejum ? ' O seu jejum ' + esc(S.jejum.tipo) + ' fica guardado e desligado.' : '') + '</div>'; $('#esJW', el).innerHTML = ''; return; }
        $('#esJ', el).innerHTML = '<button class="chip eu-40 ' + (!jt ? 'on' : '') + '" data-j="">Sem jejum</button>' + Object.keys(JEJUNS).map(k => '<button class="chip eu-40 ' + (jt === k ? 'on' : '') + '" data-j="' + k + '">' + (k === 'OMAD' ? 'OMAD (1 refeição)' : k) + '</button>').join('');
        if (jt) {
          const comer = 24 - JEJUNS[jt][0]; const [hh, mi] = jIni.split(':').map(Number); const w = { ini: hh * 60 + mi, comerMin: comer * 60 };
          $('#esJW', el).innerHTML = '<div class="mini" style="margin:8px 0 6px">' + esc(JEJUNS[jt][1]) + ': ' + JEJUNS[jt][0] + ' h de jejum e ' + comer + ' h para comer.</div><label class="campo"><span>Primeira refeição às</span><input type="time" id="esI" value="' + jIni + '"></label><div class="info" style="margin:0">Janela: ' + hhmm(w.ini) + ' às ' + hhmm(w.ini + w.comerMin) + '. Refeições do app nesse horário: <b>' + refeicoesNaJanela(w).map(r => REFEICOES[r]).join(', ') + '</b>.</div>';
          $('#esI', el).onchange = e => { jIni = e.target.value || '12:00'; pintar(); };
        } else $('#esJW', el).innerHTML = '';
        $('#esAv', el).innerHTML = jt ? '<div class="aviso" style="margin-top:12px;line-height:1.5">Jejum não é indicado na gravidez ou amamentação, para menores de 18 anos, para quem tem ou teve transtorno alimentar, nem para quem usa insulina ou remédio que dá hipoglicemia sem acompanhamento médico. Com as mesmas calorias, o jejum emagrece parecido com comer o dia todo: vale a pena se ficar mais fácil para você.</div>' : '';
      };
      pintar();
      $('#esL', el).onclick = e => { const c = e.target.closest('[data-es]'); if (!c) return; if (barrado(c.dataset.es)) { toast(trv.motivo + ', essa dieta não é indicada.'); return; } est = c.dataset.es; pintar(); };
      $('#esJ', el).onclick = e => { const c = e.target.closest('[data-j]'); if (c) { jt = c.dataset.j; pintar(); } };
      $('#esC', el).onclick = () => fecharFolha(fl);
      $('#esO', el).onclick = () => {
        const tinha = !!S.jejum;
        if (est !== est0) p.trocaEm = hojeISO(); /* o gasto real e a sugestão de ajuste pulam os primeiros dias, em que o peso muda pela água */
        p.estilo = est;
        if (trv.jejum) jt = ''; /* desligado pela trava: o que estava guardado não muda */
        else if (jt) {
          const mudou = !tinha || S.jejum.tipo !== jt || S.jejum.inicio !== jIni; /* 1.10: só o estilo mudou: as refeições ajustadas à mão ficam */
          S.jejum = { tipo: jt, inicio: jIni };
          if (!tinha) S.cfg.refeicoesAntesJejum = S.cfg.refeicoes.slice();
          if (mudou) S.cfg.refeicoes = refeicoesNaJanela(janelaJejum());
        } else {
          S.jejum = null;
          if (tinha && S.cfg.refeicoesAntesJejum) { S.cfg.refeicoes = S.cfg.refeicoesAntesJejum; delete S.cfg.refeicoesAntesJejum; }
        }
        salvar(); fecharFolha(fl); render();
        toast(ESTILOS[est].curto + (jt ? ' + jejum ' + jt + ' · refeições: ' + S.cfg.refeicoes.map(r => REFEICOES[r]).join(', ') : '') + '.');
      };
    });
}
function folhaPlantao() {
  const P = S.plantao || { tipo: '12x36', inicio: hojeISO(), distribuir: true };
  const fl = abrirFolha('<h2 style="margin-bottom:10px">Escala de plantão</h2><label class="campo"><span>Escala</span><select id="plT">' + Object.keys(ESCALAS).map(k => '<option value="' + k + '"' + (k === P.tipo ? ' selected' : '') + '>' + esc(ESCALAS[k][0]) + '</option>').join('') + '</select></label>' +
    '<label class="campo" id="plIW"><span>Um dia em que você está de plantão</span><input type="date" id="plI" value="' + P.inicio + '"></label>' +
    '<label class="campo" id="plNW"><span>Quantos plantões você faz por mês?</span><input type="number" inputmode="numeric" id="plN" value="' + (P.porMes || '') + '" placeholder="Ex.: 10"></label>' +
    '<label class="campo"><span>Calorias</span><select id="plD"><option value="1"' + (P.distribuir ? ' selected' : '') + '>Mais no plantão, menos na folga</option><option value="0"' + (P.distribuir ? '' : ' selected') + '>Iguais todos os dias</option></select></label><p class="mini" style="margin:-6px 0 10px">Na escala normal a média da semana não muda. Plantão extra soma calorias; nas férias, use “Iguais todos os dias”.</p>' +
    /* 1.10: a mesma configuração do plano de treino (evitarPlantao); mudar aqui não refaz os exercícios */
    (S.treino ? '<label class="campo"><span>Treinar nos dias de plantão?</span><select id="plE"><option value="0"' + (S.treino.evitarPlantao ? '' : ' selected') + '>Sim, treino no plantão também</option><option value="1"' + (S.treino.evitarPlantao ? ' selected' : '') + '>Não, só nas folgas</option></select></label>' : '') +
    '<div class="grade2" style="margin-top:10px">' + (S.plantao ? '<button class="btn perigo" id="plR">Remover escala</button>' : '<button class="btn" id="plC">Cancelar</button>') + '<button class="btn pri" id="plO">Salvar</button></div>', el => {
      const vis = () => { const mao = $('#plT', el).value === 'manual'; $('#plIW', el).style.display = mao ? 'none' : ''; $('#plNW', el).style.display = mao ? '' : 'none'; }; vis();
      $('#plT', el).onchange = vis;
      if ($('#plC', el)) $('#plC', el).onclick = () => fecharFolha(fl);
      if ($('#plR', el)) $('#plR', el).onclick = async () => { if (await confirmar('Remover a escala de plantão?', 'Remover', true)) { S.plantao = null; if (S.treino) S.treino.evitarPlantao = false; salvar(); fecharFolha(fl); render(); } };
      $('#plO', el).onclick = () => {
        const tipo = $('#plT', el).value, n = num($('#plN', el).value);
        if (tipo === 'manual' && !(n >= 1 && n <= 31)) { toast('Informe quantos plantões você faz por mês (1 a 31).'); return; }
        const V = S.plantao;
        S.plantao = { tipo, inicio: $('#plI', el).value || hojeISO(), distribuir: $('#plD', el).value === '1' };
        /* 1.10: escala nova vale como foi informada: as trocas marcadas na antiga saem, de hoje em diante */
        if (tipo !== 'manual' && (!V || V.tipo !== tipo || V.inicio !== S.plantao.inicio)) for (const k in S.plantaoDias) if (k >= hojeISO() || k === S.plantao.inicio) delete S.plantaoDias[k];
        if (tipo === 'manual') S.plantao.porMes = Math.round(n); /* 1.8: divide as calorias sem depender do que já foi marcado */
        const evita = $('#plE', el) && $('#plE', el).value === '1', mudou = $('#plE', el) && evita !== !!S.treino.evitarPlantao; if (mudou) mudarDias(Object.assign(rascunhoDe(S.treino), { evitarPlantao: evita }));
        salvar(); fecharFolha(fl); render(); toast('Escala salva.' + (mudou ? evita ? ' Os treinos agora caem só nas folgas.' : ' Os treinos agora caem também nos plantões.' : '') + (S.plantao.tipo === 'manual' ? ' Para marcar um plantão, toque na data, no alto da tela Hoje.' : ''));
      };
    });
}
function folhaPerfil(pre, daBio) {
  /* 1.10: no primeiro perfil, idade, altura e peso vêm vazios: quem salvava sem conferir ficava com as metas de outra pessoa */
  const p = S.perfil || Object.assign({ sexo: 'M', idade: '', altura: '', peso: '', bf: null, rotina: 'sentado', objetivo: 'perder', ritmo: 'moderado' }, pre || {});
  const sel = (id, obj, v) => '<select id="' + id + '">' + Object.keys(obj).map(k => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + (Array.isArray(obj[k]) ? obj[k][0] : obj[k]) + '</option>').join('') + '</select>';
  const fl = abrirFolha('<h2 style="margin-bottom:10px">Meu perfil</h2>' + (daBio ? '<div class="info" style="margin:0 0 10px">Peso e % de gordura vieram da bioimpedância. ' + (p.altura ? 'A <b>altura foi calculada pelo IMC</b>, que pode ter sido lido errado: confira e troque pela sua altura real.' : '<b>Preencha a sua altura.</b>') + ' Depois complete sexo, idade, rotina e objetivo e salve.</div>' : '') + '<div class="grade2"><label class="campo"><span>Sexo</span><select id="pfSexo"><option value="M"' + (p.sexo === 'M' ? ' selected' : '') + '>Masculino</option><option value="F"' + (p.sexo === 'F' ? ' selected' : '') + '>Feminino</option></select></label><label class="campo"><span>Idade</span><input type="number" inputmode="numeric" id="pfIdade" value="' + p.idade + '" placeholder="Ex.: 32"></label><label class="campo"><span>Altura (cm)</span><input type="number" inputmode="numeric" id="pfAlt" value="' + p.altura + '" placeholder="Ex.: 175"></label><label class="campo"><span>Peso (kg)</span><input type="number" inputmode="decimal" step="0.1" id="pfPeso" value="' + (pesoAtual() || p.peso) + '" placeholder="Ex.: 80"></label></div>' +
    '<label class="campo"><span>% de gordura (opcional, de bioimpedância ou dobras)</span><input type="number" inputmode="decimal" id="pfBf" value="' + (p.bf || '') + '" placeholder="Deixe vazio se não souber"></label>' +
    '<label class="campo"><span>Rotina de trabalho</span>' + sel('pfRot', ROTINAS, p.rotina) + '</label><div class="grade2"><label class="campo"><span>Objetivo</span>' + sel('pfObj', OBJETIVOS, p.objetivo) + '</label><label class="campo"><span>Ritmo</span>' + sel('pfRit', RITMOS, p.ritmo) + '</label></div>' +
    '<label class="campo" id="pfGeW"><span>Gestante ou amamentando? (opcional)</span>' + sel('pfGe', { '': 'Não ou prefiro não dizer', gestante: 'Gestante', amamentando: 'Amamentando' }, p.gestacao || '') + '</label><div id="pfAv"></div>' +
    '<details class="eu-det" style="margin-bottom:12px"><summary>Avançado: proteína e gordura por kg</summary><div class="grade2" style="margin-top:8px"><label class="campo"><span>Proteína (g/kg)</span><input type="number" inputmode="decimal" step="0.1" id="pfPk" value="' + (p.protKg || '') + '" placeholder="1,6 a 2,0"></label><label class="campo"><span>Gordura (g/kg)</span><input type="number" inputmode="decimal" step="0.1" id="pfGk" value="' + (p.gordKg || '') + '" placeholder="0,8 a 0,9"></label></div><p class="mini" style="margin:0">Deixe vazio para o app escolher. Tem doença nos rins? Fale com seu médico antes de seguir a meta de proteína.</p></details>' +
    '<div class="grade2"><button class="btn" id="pfC">Cancelar</button><button class="btn pri" id="pfO">Salvar</button></div>', el => {
      $('#pfC', el).onclick = () => fecharFolha(fl);
      /* 1.8: avisa na hora quando o app não vai calcular dieta de perder peso para esta pessoa */
      const aviso = () => {
        const x = { sexo: $('#pfSexo', el).value, idade: num($('#pfIdade', el).value), altura: num($('#pfAlt', el).value), gestacao: $('#pfGe', el).value }, kg = num($('#pfPeso', el).value);
        $('#pfGeW', el).style.display = x.sexo === 'F' ? '' : 'none';
        const T = x.idade && x.altura && kg ? travasDe(x, kg) : {};
        $('#pfAv', el).innerHTML = T.perder && $('#pfObj', el).value === 'perder' ? '<div class="aviso">' + esc(T.motivo) + ', o app não calcula dieta para perder peso: a meta vai ser a de manter. Procure um profissional de saúde.</div>'
          : (x.idade >= 65 && $('#pfObj', el).value === 'perder' ? '<div class="aviso">A partir dos 65 anos, prefira o ritmo leve, faça musculação e converse com seu médico.</div>' : '');
      };
      ['#pfSexo', '#pfObj', '#pfGe'].forEach(i => $(i, el).onchange = aviso); ['#pfIdade', '#pfAlt', '#pfPeso'].forEach(i => $(i, el).oninput = aviso); aviso();
      $('#pfO', el).onclick = () => {
        /* 1.8: parte do perfil que já existe, para não perder os campos que esta folha não mostra */
        const n = Object.assign({}, S.perfil || {}, {
          sexo: $('#pfSexo', el).value, idade: num($('#pfIdade', el).value), altura: num($('#pfAlt', el).value), peso: num($('#pfPeso', el).value),
          bf: num($('#pfBf', el).value), rotina: $('#pfRot', el).value, objetivo: $('#pfObj', el).value, ritmo: $('#pfRit', el).value,
          protKg: num($('#pfPk', el).value), gordKg: num($('#pfGk', el).value), ajusteKcal: p.ajusteKcal || 0, ajusteEm: p.ajusteEm || null, manual: p.manual || null, usarReal: !!p.usarReal, estilo: p.estilo || 'padrao',
          gestacao: ($('#pfSexo', el).value === 'F' && $('#pfGe', el).value) || null
        });
        const falta = [['#pfIdade', 'a idade'], ['#pfAlt', 'a altura'], ['#pfPeso', 'o peso']].find(x => !$(x[0], el).value); if (falta) { toast('Falta preencher ' + falta[1] + '.'); $(falta[0], el).focus(); return; }
        if (!n.idade || n.idade < 14 || n.idade > 100 || !n.altura || n.altura < 120 || n.altura > 230 || !n.peso || n.peso < 35 || n.peso > 300) { toast('Confira idade, altura e peso.'); return; }
        if (n.bf != null && (n.bf < 3 || n.bf > 60)) { toast('% de gordura fora do normal (3–60).'); return; }
        const mudouObj = S.perfil && (S.perfil.objetivo !== n.objetivo || S.perfil.ritmo !== n.ritmo);
        if (mudouObj) { n.ajusteKcal = 0; n.ajusteEm = null; n.ajusteConta = null; }
        if (S.perfil && S.perfil.objetivo !== n.objetivo) n.trocaEm = hojeISO();
        if (!S.perfil && !S.cfg.contaGasto) S.cfg.contaGasto = 'nova'; /* perfil novo já nasce com a conta nova do gasto */
        if (!S.perfil) S.cfg.guia = true; /* 1.10: Hoje continua mostrando os passos que faltam */
        /* 1.8: % de gordura digitado aqui também vira medida de hoje, para o perfil e o gráfico andarem juntos */
        const ubf = serieMedida('bf').pop();
        if (n.bf != null && n.bf !== (S.perfil || {}).bf && !(ubf && ubf.v === n.bf)) { let md = S.medidas.find(x => x.d === hojeISO()); if (!md) S.medidas.push(md = { d: hojeISO() }); md.bf = n.bf; }
        S.perfil = n;
        const hj = hojeISO(); const ultimo = S.peso.find(x => x.d === hj);
        if (!S.peso.length || (pesoAtual() !== n.peso)) { if (ultimo) ultimo.kg = n.peso; else S.peso.push({ d: hj, kg: n.peso }); }
        salvar(); fecharFolha(fl); render(); toast(calcMetas().kcalManual ? 'Perfil salvo. As calorias do nutricionista (' + fmt(calcMetas().kcal) + ' kcal) continuam valendo.' : 'Perfil salvo. Metas recalculadas.');
      };
    });
}
/* de = a folha de onde esta foi aberta: salvou, fecham as duas */
function folhaMetasManuais(de) {
  const p = S.perfil; const m = metaSe({ manual: null }), mm = numerosNutri(p), usa = !!p.manual, guardado = Object.keys(mm).some(k => !usa || p.manual[k] == null);
  const volta = (a => () => { Object.assign(S.perfil, a); salvar(); render(); })({ manual: p.manual || null, manualAntes: p.manualAntes || null });
  const fim = msg => { salvar(); fecharFolha(fl); if (de) fecharFolha(de); render(); toast(msg + ' Meta: ' + fmt(calcMetas().kcal) + ' kcal.', volta); };
  const fl = abrirFolha('<h2>Metas do nutricionista</h2><p class="mini" style="margin:4px 0 12px">Digite os números que ele passou. O que ficar vazio o app calcula: em cinza está o valor de hoje.' + (guardado ? ' <b>' + (usa ? 'Nem todos estes números estão valendo' : 'Estes estão guardados e não estão valendo') + ': salve para usar.</b>' : '') + '</p><div class="grade2">' + [['kcal', 'Calorias'], ['prot', 'Proteína (g)'], ['carb', 'Carboidrato (g)'], ['gord', 'Gordura (g)'], ['agua', 'Água (ml)']].map(([k, t]) => '<label class="campo"><span>' + t + '</span><input type="text" inputmode="decimal" data-k="' + k + '" value="' + esc(mm[k]) + '" placeholder="' + fmt(m[k]) + '"></label>').join('') + '</div><p class="mini" style="margin:0 0 12px">Sem as calorias, mas com proteína, carboidrato e gordura, elas saem da soma dos três.</p>' +
    (usa ? '<button class="btn bloco fant" style="margin-bottom:8px" id="mmLimpar">Voltar ao automático</button>' : '') + '<div class="grade2"><button class="btn" id="mmCanc">Cancelar</button><button class="btn pri" id="mmOk">Salvar</button></div>', el => {
    $('#mmCanc', el).onclick = () => fecharFolha(fl);
    if (usa) $('#mmLimpar', el).onclick = () => { p.manualAntes = mm; p.manual = null; fim('Metas no automático.'); };
    $('#mmOk', el).onclick = () => {
      const n = {};
      for (const i of $$('[data-k]', el)) {
        if (!String(i.value).trim()) continue;
        const k = i.dataset.k, v = numMilhar(i.value), f = FAIXA_META[k];
        if (k === 'agua' && v > 0 && v < 20) { i.value = Math.round(v * 1000); toast('A água é em ml: troquei ' + fmt(v, 1) + ' L por ' + fmt(v * 1000) + ' ml. Confira e salve.'); return; }
        if (v == null || v < f[1] || v > f[2]) { toast(f[0] + ': use de ' + fmt(f[1]) + ' a ' + fmt(f[2]) + ' ' + f[3] + '.'); return; }
        n[k] = Math.round(v);
      }
      p.manual = Object.keys(n).length ? n : null; p.manualAntes = null; fim(p.manual ? 'Números do nutricionista salvos.' : 'Metas no automático.');
    };
  });
}
/* 1.10: iso = pesagem a corrigir (lista de Progresso). Sem ele, vale o dia da tela. O campo abre com o peso daquele dia, e não com o último */
function folhaPeso(iso) {
  const tem = x => S.peso.find(y => y.d === x), kgDe = x => (tem(x) || {}).kg || pesoAtual() || '';
  const ed = iso && tem(iso) ? iso : null, d0 = iso || (aba === 'eu' || aba === 'progresso' || dataSel > hojeISO() ? hojeISO() : dataSel);
  let mexeu = !!ed; /* número digitado, ou pesagem aberta para corrigir, não se perde ao trocar a data */
  const fl = abrirFolha('<h2 style="margin-bottom:10px" id="pzT"></h2><div class="grade2"><label class="campo"><span>Data</span><input type="date" id="pzD" max="' + hojeISO() + '" value="' + d0 + '"></label><label class="campo"><span>Peso (kg)</span><input type="number" inputmode="decimal" step="0.1" id="pzK" value="' + kgDe(d0) + '"></label></div><p class="mini">Dica: pese-se de manhã, em jejum, depois do banheiro. Oscilações de 0,5–1 kg num dia são normais (água, sal, intestino); vale a média.</p><div class="grade2"><button class="btn" id="pzCanc">Cancelar</button><button class="btn pri" id="pzOk">Salvar</button></div><button class="btn bloco perigo" id="pzX" style="margin-top:10px">Excluir esta pesagem</button>', el => {
    const pinta = () => { const t = !!(ed || tem($('#pzD', el).value)); $('#pzT', el).textContent = t ? 'Editar peso' : 'Registrar peso'; $('#pzX', el).style.display = t ? '' : 'none'; }; pinta();
    $('#pzK', el).oninput = () => { mexeu = true; };
    $('#pzD', el).onchange = e => { if (!mexeu) $('#pzK', el).value = kgDe(e.target.value); pinta(); };
    $('#pzCanc', el).onclick = () => fecharFolha(fl);
    $('#pzX', el).onclick = () => {
      const x = tem(ed || $('#pzD', el).value); if (!x) return; S.peso = S.peso.filter(y => y !== x);
      if (S.perfil && pesoAtual()) S.perfil.peso = pesoAtual();
      salvar(); fecharFolha(fl); render();
      toast('Peso de ' + dataCurta(x.d) + ' excluído.', () => { if (!tem(x.d)) S.peso.push(x); if (S.perfil) S.perfil.peso = pesoAtual(); salvar(); render(); toast('Desfeito.'); });
    };
    $('#pzOk', el).onclick = async () => {
      const d = $('#pzD', el).value, kg = num($('#pzK', el).value);
      if (!d || !kg || kg < 35 || kg > 300) { toast('Confira a data e o peso (35 a 300 kg).'); return; }
      if (d > hojeISO()) { toast('Essa data ainda não chegou. Confira o dia da pesagem.'); return; }
      const metas = () => { const m = calcMetas(); return m ? [m.kcal, m.prot, m.carb, m.gord, m.agua].join() : ''; }, antes = metas();
      if (ed && d !== ed) { /* corrigiu a data: a pesagem muda de dia, não vira duas */
        if (tem(d) && !(await confirmar('Já existe uma pesagem em ' + dataCurta(d) + ' (' + fmt(tem(d).kg, 1) + ' kg). Trocar por esta?', 'Trocar'))) return;
        S.peso = S.peso.filter(x => x.d !== ed);
      }
      const ex = tem(d); if (ex) ex.kg = kg; else S.peso.push({ d, kg });
      if (S.perfil) S.perfil.peso = pesoAtual();
      salvar(); fecharFolha(fl); render(); toast('Peso salvo.' + (metas() !== antes ? ' Metas atualizadas com o novo peso.' : ''));
    };
  });
}

/* ===================== CORPO: fotos de antes e depois, medidas e peso ===================== */
const POSES = { frente: 'Frente', lado: 'Lado', costas: 'Costas', outra: 'Outra' };
const MED_CORPO = [['cintura', 'Cintura', 'cm', -1], ['abdomen', 'Abdômen (umbigo)', 'cm', -1], ['quadril', 'Quadril', 'cm', 0], ['peito', 'Peito', 'cm', 0], ['braco', 'Braço contraído', 'cm', 1], ['coxa', 'Coxa', 'cm', 0], ['panturrilha', 'Panturrilha', 'cm', 0], ['bf', '% de gordura', '%', -1]];
let cmp = { pose: 'frente', a: null, b: null, modo: 'lado' };
let medSel = 'cintura';

/* as fotos ficam no IndexedDB (cabe muito mais que o localStorage); em S fica só a lista */
let _fdb = null;
function fotoDB() {
  if (!_fdb) _fdb = new Promise((res, rej) => { const r = indexedDB.open('forja_fotos', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => res(r.result); r.onerror = () => { _fdb = null; rej(r.error); }; });
  return _fdb;
}
function fotoOp(modo, fn) { return fotoDB().then(db => new Promise((res, rej) => { const t = db.transaction('img', modo); const q = fn(t.objectStore('img')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error || new Error('banco')); })); }
const fotoPut = (k, b) => fotoOp('readwrite', st => st.put(b, k));
const fotoGet = k => fotoOp('readonly', st => st.get(k)).then(x => x || null);
const fotoDel = k => fotoOp('readwrite', st => st.delete(k));
const fotoLimpar = () => fotoOp('readwrite', st => st.clear());
const _urls = new Map();
async function fotoURL(id, mini) {
  const k = (mini ? 't:' : 'f:') + id; if (_urls.has(k)) return _urls.get(k);
  const b = await fotoGet(k); if (!b) return null; const u = URL.createObjectURL(b); _urls.set(k, u); return u;
}
function hidratarFotos(raiz) {
  $$('img[data-foto]', raiz || document).forEach(async im => {
    if (im.dataset.ok) return; im.dataset.ok = '1';
    const u = await fotoURL(im.dataset.foto, im.dataset.mini === '1').catch(() => null);
    if (u) im.src = u; else { const b = im.closest('.fotobox'); if (b) b.classList.add('sem'); }
  });
}
function imgFoto(id, mini, cls) { return '<img data-foto="' + esc(id) + '" data-mini="' + (mini ? 1 : 0) + '"' + (cls ? ' class="' + cls + '"' : '') + ' alt="">'; }
function abrirImagem(file) { return new Promise((res, rej) => { const u = URL.createObjectURL(file); const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Imagem inválida')); im.src = u; }); }
function reduzir(im, max, q) {
  const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', q));
}
async function guardarFoto(file, d, pose) {
  const im = await abrirImagem(file);
  const [full, mini] = [await reduzir(im, 1440, 0.82), await reduzir(im, 360, 0.72)];
  URL.revokeObjectURL(im.src);
  const id = 'F' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  if (!full || !mini) throw new Error('Imagem inválida');
  await fotoOp('readwrite', st => { st.put(full, 'f:' + id); return st.put(mini, 't:' + id); });
  S.fotos.push({ id, d, pose }); return id;
}
async function apagarFoto(id) {
  await fotoOp('readwrite', st => { st.delete('f:' + id); return st.delete('t:' + id); });
  S.fotos = S.fotos.filter(f => f.id !== id);
  ['f:', 't:'].forEach(p => { const u = _urls.get(p + id); if (u) URL.revokeObjectURL(u); _urls.delete(p + id); });
  if (cmp.a === id) cmp.a = null; if (cmp.b === id) cmp.b = null;
}
/* peso e medidas mais próximos de uma data (até 5 dias de distância) */
function pesoEm(d) { let m = null; S.peso.forEach(x => { const k = Math.abs(diffDias(x.d, d)); if (k <= 5 && (!m || k < m.k)) m = { k, kg: x.kg }; }); return m ? m.kg : null; }
function serieMedida(k) {
  const l = S.medidas.filter(x => x[k] != null).map(x => ({ d: x.d, v: x[k] }));
  return l.sort((a, b) => a.d < b.d ? -1 : 1);
}
/* 1.8: o % de gordura do perfil acompanha a medida mais recente. d = dia do registro salvo ou apagado; antes = o % que ele tinha.
   Só é chamada quando o registro tem (ou tinha) % de gordura, para não passar por cima do que a pessoa digitou no perfil */
function sincronizarBf(d, antes) {
  const p = S.perfil; if (!p) return false;
  const u = serieMedida('bf').filter(x => x.d <= hojeISO()).pop(), era = p.bf;
  if (u && u.d === d) p.bf = u.v; else if (antes != null && p.bf === antes) p.bf = u ? u.v : null;
  return p.bf !== era;
}
function medidaEm(k, d) { let m = null; serieMedida(k).forEach(x => { const q = Math.abs(diffDias(x.d, d)); if (q <= 7 && (!m || q < m.q)) m = { q, v: x.v }; }); return m ? m.v : null; }
function sessoesFotos() {
  const g = {}; S.fotos.forEach(f => { (g[f.d] = g[f.d] || []).push(f); });
  return Object.keys(g).sort().reverse().map(d => ({ d, fotos: g[d].sort((a, b) => Object.keys(POSES).indexOf(a.pose) - Object.keys(POSES).indexOf(b.pose)) }));
}
function diasDesdeFoto() { if (!S.fotos.length) return null; const u = S.fotos.map(f => f.d).sort().pop(); return diffDias(u, hojeISO()); }

/* ===================== PROGRESSO: semana, corpo (peso, medidas e bioimpedância), fotos, cargas, sono e água ===================== */
/* 1.10: Corpo tem uma parte aberta por vez. 'peso', 'medidas' e 'bio' continuam valendo em irProgresso: viram Corpo com aquela parte
   aberta aqui, antes de o botão Voltar guardar a tela, para abrir uma parte não virar um passo a mais */
let corpoAberta = 'peso';
function telaProgresso() {
  if (['peso', 'medidas', 'bio'].includes(subProg)) { corpoAberta = subProg; subProg = 'corpo'; }
  const sub = [['semana', 'Semana'], ['corpo', 'Corpo'], ['fotos', 'Fotos'], ['cargas', 'Cargas'], ['sono', 'Sono e água']];
  if (!sub.some(x => x[0] === subProg)) subProg = 'semana';
  const h = '<div class="pg-abas">' + sub.map(([k, t]) => '<button class="chip ' + (subProg === k ? 'on' : '') + '" data-acao="subProg" data-v="' + k + '"' + (subProg === k ? ' aria-current="page"' : '') + '>' + t + '</button>').join('') + '</div>';
  if (subProg === 'corpo') return h + telaCorpo();
  if (subProg === 'fotos') return h + telaFotos();
  if (subProg === 'cargas') return h + telaEvolucao();
  if (subProg === 'sono') return h + telaSonoAgua();
  return h + telaSemana();
}
/* o último valor de cada parte fica no título, então dá para ver tudo sem abrir nada */
function telaCorpo() {
  const hj = hojeISO(), em = d => d === hj ? 'hoje' : 'em ' + dataCurta(d);
  const pz = S.peso.filter(x => x.d <= hj).sort((a, b) => a.d < b.d ? -1 : 1).pop(), bi = bioOrdenada().pop();
  const md = MED_CORPO.map(m => [m, serieMedida(m[0]).pop()]).find(x => x[1]);
  const parte = (k, t, val, acao, corpo) => {
    const ab = corpoAberta === k;
    return '<div class="cartao pg-parte' + (ab ? ' aberta' : '') + '"><div class="ref-cab" data-acao="pgParte" data-v="' + k + '" data-aberto="' + ab + '"><div class="txt"><h3>' + t + '</h3><div class="mini">' + val + '</div></div><button class="btn peq pg-b40' + (ab ? ' pri' : '') + '" data-acao="' + acao + '" aria-label="Registrar ' + t.toLowerCase() + '">Registrar</button><span class="ref-s">' + (ab ? IC.cima : IC.baixo) + '</span></div>' + (ab ? '<div class="pg-corpo">' + corpo() + '</div>' : '') + '</div>';
  };
  return parte('peso', 'Peso', pz ? '<b>' + fmt(pz.kg, 1) + ' kg</b> ' + em(pz.d) : 'Nenhuma pesagem ainda', 'novoPeso', telaPeso) +
    parte('medidas', 'Medidas', md ? md[0][1] + ' <b>' + fmt(md[1].v, 1) + ' ' + md[0][2] + '</b> ' + em(md[1].d) : 'Nenhuma medida ainda', 'novasMedidas', telaMedidas) +
    parte('bio', 'Bioimpedância', bi ? '<b>' + (bi.gord != null ? fmtN(bi.gord) + '% de gordura' : fmtN(bi.peso) + ' kg') + '</b> ' + em(bi.d) : 'Nenhuma avaliação ainda', 'novaBio', telaBio);
}
/* listas compridas: mostra as primeiras e um botão que aumenta o limite */
const pgVer = { peso: 5, medidas: 5, bio: 5, cargas: 8 };
function pgResto(k, n) { return n > pgVer[k] ? '<button class="btn bloco" style="margin-top:8px" data-acao="pgMais" data-v="' + k + '">Mostrar mais (' + (n - pgVer[k]) + (n - pgVer[k] === 1 ? ' restante)' : ' restantes)') + '</button>' : ''; }
/* parte recolhida que a pessoa abriu continua aberta quando a tela se redesenha */
const pgAbertos = {};
function pgRecolhe(k, tit, corpo, abre) { return '<details class="pg-det" data-pg="' + k + '"' + ((k in pgAbertos ? pgAbertos[k] : abre) ? ' open' : '') + '><summary>' + tit + IC.baixo + '</summary>' + corpo + '</details>'; }
document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.pg; if (k) pgAbertos[k] = e.target.open; }, true);
function telaSemana() {
  const hj = hojeISO(); const dias7 = ultimos7(hj), t = tendenciaPeso();
  const peso = '<div class="cartao sem-peso so-peso">' + blocoPeso() + (t ? '<p class="mini pg-tend">Pela tendência ' + (t.dias < 11 ? 'da última semana' : 'das últimas ' + Math.round(t.dias / 7) + ' semanas') + ' (' + (t.pct > 0 ? '+' : '') + fmt(t.pct, 2) + '% do peso por semana).</p>' : '') + '</div>';
  if (!S.perfil) return '<div class="cartao realce"><h2>Resumo da semana</h2><p class="sub">Preencha o perfil para o app calcular as metas e montar o resumo.</p><button class="btn pri bloco" data-acao="editarPerfil">Preencher perfil</button></div>' + (S.peso.length ? peso : '');
  const p = pontosSemana(true), corte = corteDia(), md = metaDia(hj), nPend = dias7.filter(planoPendente).length;
  let n = 0, kc = 0, mk = 0; dias7.forEach(x => { if (situacaoDia(x, corte) === 'completo') { n++; kc += totaisDia(x).kcal; mk += metaDia(x).kcal; } });
  /* 1.10: primeiro o que responde "estou evoluindo?": peso, dias completos, treinos, sono e água. Cada número aparece uma vez só */
  let h = '<div class="tr-cab"><h1>Sua semana</h1><div class="sub">' + fraseRumo(t) + '</div></div>';
  h += peso;
  h += '<div class="cartao"><div class="cab pg-cab"><h3>' + p.n + ' de 6 dias completos</h3>' + (nPend ? '<div class="dir"><button class="btn peq pg-b40" data-acao="avisos" data-v="seguiu">Responder ' + nPend + (nPend === 1 ? ' dia' : ' dias') + '</button></div>' : '') + '</div><p class="sub pg-sub">Dia completo é o que tem a comida toda anotada. Hoje só conta quando acabar.</p>' + p.html + '</div>';
  h += resumoSemana(hj);
  h += '<div class="cartao"><div class="cab"><h3>Calorias</h3></div>' + grafBarras(dias7.map(x => totaisDia(x).kcal), dias7.map(x => DSEM[diaSemana(x)]), md ? dias7.map(x => metaDia(x).kcal) : 0, 'var(--kcal)', 'kcal', 'kcal7', dias7) + '<p class="sub" style="margin:6px 0 0">' + (n ? 'Média de <b>' + fmt(kc / n) + ' kcal</b>, ' + fmt(kc / mk * 100) + '% da meta, nos dias completos.' : 'A média aparece quando houver um dia completo.') + ' O traço é a meta de cada dia.</p></div>';
  h += cartaoPlantaoFolga(corte);
  h += '<div class="cartao"><div class="cab"><h3>Resumo para imprimir</h3></div><p class="sub">Os últimos 30 dias (calorias, proteína, treinos, água, sono e peso) para levar ao nutricionista ou ao médico. Dá para salvar em PDF.</p><button class="btn bloco" data-acao="relatorio">Gerar o resumo</button></div>';
  return h;
}
/* 1.10: para onde o peso vai e se é o que a pessoa quer. O número fica no cartão do peso */
function fraseRumo(t) {
  const m = calcMetas(), ob = m ? m.objetivo : 'manter';
  if (!t) {
    const h = hojeISO(), l = S.peso.map(x => x.d).filter(x => x <= h).sort(), u = l[l.length - 1];
    if (u && diffDias(u, h) > 14) return 'Faltam pesagens recentes para saber se você está evoluindo.';
    return l.filter(x => diffDias(x, u) <= 28).length < 3 ? 'Pese-se 2 vezes por semana para o app mostrar se você está evoluindo.' : 'Com uma semana de pesagens, o app mostra se você está evoluindo.';
  }
  const v = Math.abs(t.semana) < 0.1 ? 0 : Math.sign(t.semana), faz = v < 0 ? 'caindo' : v > 0 ? 'subindo' : 'estável';
  return 'O peso está ' + faz + (v === { perder: -1, manter: 0, ganhar: 1 }[ob] ? ', como pede o seu objetivo.' : ', e o seu objetivo é ' + OBJETIVOS[ob].toLowerCase() + '.');
}
/* 1.9: os últimos 28 dias separados em plantão e folga */
function cartaoPlantaoFolga(corte) {
  if (!S.plantao) return '';
  const l = []; for (let i = 1; i <= 28; i++) l.push(addDias(hojeISO(), -i));
  const a = mediasDias(l.filter(ehPlantao), corte), b = mediasDias(l.filter(x => !ehPlantao(x)), corte);
  const v = (o, k, f) => o.n[k] >= 2 ? f(o[k]) : '–', falta = ['sono', 'agua', 'prot', 'kcal'].some(k => a.n[k] < 2 || b.n[k] < 2);
  const li = (ic, cor, t, k, f) => '<tr><th scope="row"><i style="color:' + cor + '">' + ic + '</i>' + t + '</th><td>' + v(a, k, f) + '</td><td>' + v(b, k, f) + '</td></tr>';
  return '<div class="cartao"><div class="cab"><h3>Plantão e folga</h3><span class="mini" style="margin-left:auto">média de 28 dias</span></div><table class="pf"><thead><tr><td></td><th scope="col">Plantão</th><th scope="col">Folga</th></tr></thead><tbody>' +
    li(IC.lua, 'var(--sono)', 'Sono', 'sono', x => hm(x)) + li(IC.gota, 'var(--agua)', 'Água', 'agua', x => fmt(x / 1000, 1) + ' L') + li(IC.prot, 'var(--p)', 'Proteína', 'prot', x => fmt(x) + ' g') + li(IC.fogo, 'var(--kcal)', 'Calorias', 'kcal', x => fmt(x)) +
    '</tbody></table><p class="mini" style="margin:8px 0 0">O sono conta no dia em que você acordou.' + (falta ? ' O traço some com pelo menos 2 dias de cada tipo. Em proteína e calorias, só contam os dias completos e respondidos.' : '') + '</p></div>';
}
function resumoPeriodo(a, b) {
  const dias = diffDias(a.d, b.d); const pa = pesoEm(a.d), pb = pesoEm(b.d); const ca = medidaEm('cintura', a.d), cb = medidaEm('cintura', b.d);
  const partes = [dias + ' dias' + (dias >= 14 ? ' (' + fmt(dias / 7, 0) + ' semanas)' : '')];
  if (pa != null && pb != null) partes.push('peso ' + (pb - pa > 0 ? '+' : '') + fmt(pb - pa, 1) + ' kg');
  if (ca != null && cb != null) partes.push('cintura ' + (cb - ca > 0 ? '+' : '') + fmt(cb - ca, 1) + ' cm');
  return partes.join(' · ');
}
function telaFotos() {
  let h = '';
  const porPose = p => S.fotos.filter(f => f.pose === p).sort((a, b) => a.d < b.d ? -1 : (a.d > b.d ? 1 : 0));
  const poses = Object.keys(POSES).filter(p => porPose(p).length);
  /* comparação antes e depois */
  if (poses.length) {
    if (!poses.includes(cmp.pose)) cmp.pose = poses[0];
    const l = porPose(cmp.pose);
    let A = l.find(f => f.id === cmp.a) || l[0], B = l.find(f => f.id === cmp.b) || l[l.length - 1];
    if (A === B && l.length > 1) { if (A === l[0]) B = l[l.length - 1]; else A = l[0]; } /* a mais nova como "antes" não se compara com ela mesma */
    if (A.d > B.d) [A, B] = [B, A];
    h += '<div class="cartao"><div class="cab"><h2>Antes e depois</h2></div><div class="chips pg-chips" style="margin-bottom:10px">' + poses.map(p => '<button class="chip ' + (p === cmp.pose ? 'on' : '') + '" data-acao="cmpPose" data-v="' + p + '">' + POSES[p] + ' (' + porPose(p).length + ')</button>').join('') + '</div>';
    if (l.length < 2) h += '<div class="lado2">' + caixaCmp(A, 'Antes') + '<div class="fotobox vaga"><div class="vaga-t">Tire outra foto de <b>' + POSES[cmp.pose].toLowerCase() + '</b> daqui a algumas semanas para comparar</div></div></div>';
    else {
      h += '<div class="chips pg-chips" style="margin-bottom:8px"><button class="chip ' + (cmp.modo === 'lado' ? 'on' : '') + '" data-acao="cmpModo" data-v="lado">Lado a lado</button><button class="chip ' + (cmp.modo === 'desliza' ? 'on' : '') + '" data-acao="cmpModo" data-v="desliza">Deslizar</button></div>';
      if (cmp.modo === 'desliza') h += '<div class="desliza fotobox" id="dsl">' + imgFoto(B.id, false) + '<div class="camada" id="dslTopo">' + imgFoto(A.id, false) + '</div><div class="linha" id="dslLinha"></div></div><input type="range" id="dslR" min="0" max="100" value="50" aria-label="Deslizar entre antes e depois" style="width:100%;margin-top:8px"><div class="lin mini" style="display:flex;justify-content:space-between"><span>◀ Antes · ' + dataCurta(A.d) + (pesoEm(A.d) != null ? ' · ' + fmt(pesoEm(A.d), 1) + ' kg' : '') + '</span><span>Depois · ' + dataCurta(B.d) + (pesoEm(B.d) != null ? ' · ' + fmt(pesoEm(B.d), 1) + ' kg' : '') + ' ▶</span></div>';
      else h += '<div class="lado2">' + caixaCmp(A, 'Antes') + caixaCmp(B, 'Depois') + '</div>';
      h += '<div class="info" style="margin:10px 0 0">' + esc(resumoPeriodo(A, B)) + '</div>';
      h += '<div class="grade2" style="margin-top:10px"><button class="btn" data-acao="cmpTrocar" data-a="' + A.id + '" data-b="' + B.id + '">Escolher fotos</button><button class="btn pri" data-acao="cmpCompartilhar" data-a="' + A.id + '" data-b="' + B.id + '">Salvar imagem</button></div>';
    }
    h += '</div>';
  }
  /* nova sessão */
  const dd = diasDesdeFoto();
  h += '<div class="cartao' + (S.fotos.length ? '' : ' realce') + '"><div class="cab"><h2>Minhas fotos</h2><div class="dir"><button class="btn peq pri pg-b40" data-acao="novaSessaoFotos">+ Fotos</button></div></div>' +
    (S.fotos.length ? '<div class="mini">' + S.fotos.length + ' fotos em ' + sessoesFotos().length + ' registros · última há ' + (dd < 1 ? 'menos de 1 dia' : dd + ' dia' + (dd > 1 ? 's' : '')) + (dd >= 28 ? ' · <b style="color:var(--acento)">hora de uma nova!</b>' : '') + '</div>' : '<p class="sub">Tire 3 fotos (frente, lado e costas) agora e repita a cada 2–4 semanas. Elas mostram o que a balança não mostra.</p>') +
    pgRecolhe('foto', 'Como tirar fotos que dá para comparar', '<div class="mini" style="margin-top:6px;line-height:1.6">Mesmo lugar, mesma luz e mesmo horário (de manhã, em jejum, é o ideal) · mesma roupa · celular na altura do umbigo e na mesma distância (use o timer ou peça ajuda) · corpo relaxado, braços soltos · uma de frente, uma de lado e uma de costas.</div>') + '</div>';
  /* galeria */
  sessoesFotos().forEach(ses => {
    const kg = pesoEm(ses.d); const nota = S.notasCorpo[ses.d];
    h += '<div class="cartao"><div class="cab"><h3>' + dataCurta(ses.d) + '</h3><span class="mini">' + (kg != null ? fmt(kg, 1) + ' kg' : '') + '</span><div class="dir"><button class="ic" data-acao="editarSessao" data-d="' + ses.d + '" aria-label="Editar registro">' + IC.editar + '</button></div></div>' +
      (nota ? '<div class="mini" style="margin:-4px 0 8px;color:var(--txt2)">“' + esc(nota) + '”</div>' : '') +
      '<div class="fotos-grid">' + ses.fotos.map(f => '<div class="fotobox" data-acao="verFoto" data-id="' + f.id + '">' + imgFoto(f.id, true) + '<span class="rot">' + POSES[f.pose] + '</span></div>').join('') + '</div></div>';
  });
  if (S.fotos.length) h += '<div class="cartao"><div class="mini">As fotos ficam só neste aparelho e <b>não</b> vão na cópia de segurança normal (para ela continuar leve). Guarde-as à parte:</div><div class="grade2" style="margin-top:8px"><button class="btn" data-acao="exportarFotos">Exportar fotos</button><button class="btn" data-acao="importarFotos">Importar fotos</button></div></div>';
  else h += '<div class="cartao"><button class="btn bloco fant" data-acao="importarFotos">Importar fotos de outra cópia</button></div>';
  return h;
}
function caixaCmp(f, rot) { const kg = pesoEm(f.d); return '<div class="fotobox" data-acao="verFoto" data-id="' + f.id + '">' + imgFoto(f.id, false) + '<span class="rot">' + rot + ' · ' + dataCurta(f.d) + (kg != null ? ' · ' + fmt(kg, 1) + ' kg' : '') + '</span></div>'; }

function folhaSessaoFotos(d0) {
  const editando = !!d0; let d = d0 || hojeISO();
  const novas = {}; /* pose -> File */
  const fl = abrirFolha('<h2 style="margin-bottom:10px">' + (editando ? 'Registro de ' + dataCurta(d) : 'Fotos de progresso') + '</h2>' +
    '<label class="campo"><span>Data</span><input type="date" id="sfD" value="' + d + '"' + (editando ? ' disabled' : ' max="' + hojeISO() + '"') + '></label>' +
    '<div class="fotos-grid" id="sfG"></div><p class="mini" style="margin-top:6px">Toque num quadro para tirar a foto ou escolher da galeria.</p>' +
    '<label class="campo" style="margin-top:8px"><span>Anotação (opcional)</span><input type="text" id="sfN" maxlength="140" placeholder="Ex.: fim do 1º mês, sem inchaço" value="' + esc(S.notasCorpo[d] || '') + '"></label>' +
    '<div class="grade2"><button class="btn" id="sfC">Cancelar</button><button class="btn pri" id="sfO">Salvar</button></div>', el => {
      const pintar = () => {
        $('#sfG', el).innerHTML = Object.keys(POSES).map(p => {
          const ex = S.fotos.find(f => f.d === d && f.pose === p);
          const prev = novas[p] ? '<img src="' + novas[p].url + '" alt="">' : (ex ? imgFoto(ex.id, true) : '');
          return '<label class="fotobox slot' + (prev ? ' cheio' : '') + '">' + prev + '<span class="' + (prev ? 'rot' : 'slot-t') + '">' + (prev ? POSES[p] + ' ✎' : '+ ' + POSES[p]) + '</span><input type="file" accept="image/*" data-pose="' + p + '" hidden></label>';
        }).join('');
        hidratarFotos(el);
      };
      pintar();
      $('#sfG', el).addEventListener('change', e => { const i = e.target.closest('input[data-pose]'); if (!i || !i.files[0]) return; const p = i.dataset.pose; if (novas[p]) URL.revokeObjectURL(novas[p].url); novas[p] = { file: i.files[0], url: URL.createObjectURL(i.files[0]) }; pintar(); });
      /* mudou a data, a anotação já digitada fica, como em Medidas */
      const nt = $('#sfN', el); nt.oninput = () => { nt._mexeu = true; };
      if (!editando) $('#sfD', el).onchange = () => { d = $('#sfD', el).value || hojeISO(); if (!nt._mexeu || nt.value === '') nt.value = S.notasCorpo[d] || ''; pintar(); };
      $('#sfC', el).onclick = () => fecharFolha(fl);
      $('#sfO', el).onclick = async () => {
        if (!editando && d > hojeISO()) { toast('Essa data ainda não chegou. Confira o dia.'); return; }
        const ps = Object.keys(novas); const nota = $('#sfN', el).value.trim();
        if (!ps.length && !S.fotos.some(f => f.d === d)) { toast('Adicione pelo menos uma foto.'); return; }
        const b = $('#sfO', el); b.disabled = true; b.textContent = 'Salvando…';
        try {
          for (const p of ps) { const ant = S.fotos.find(f => f.d === d && f.pose === p); await guardarFoto(novas[p].file, d, p); if (ant) await apagarFoto(ant.id); salvar(); }
          if (nota) S.notasCorpo[d] = nota; else delete S.notasCorpo[d];
          salvar(); fecharFolha(fl); render(); toast(ps.length ? ps.length + ' foto(s) salvas.' : 'Registro atualizado.');
        } catch (er) { console.error(er); b.disabled = false; b.textContent = 'Salvar'; toast('Não consegui salvar a foto. Tente outra imagem.'); }
      };
    });
  fl._aoFechar = () => Object.values(novas).forEach(n => URL.revokeObjectURL(n.url));
}
function folhaVerFoto(id) {
  const f = S.fotos.find(x => x.id === id); if (!f) return; const kg = pesoEm(f.d);
  const fl = abrirFolha('<div class="fotobox grande-f">' + imgFoto(id, false) + '</div><div class="cab" style="margin-top:10px"><h3>' + POSES[f.pose] + ' · ' + dataCurta(f.d) + '</h3><span class="mini">' + (kg != null ? fmt(kg, 1) + ' kg' : '') + '</span></div>' +
    '<div class="grade2"><button class="btn" data-op="a">Usar como “antes”</button><button class="btn" data-op="b">Usar como “depois”</button></div><div class="grade2" style="margin-top:8px"><button class="btn perigo" data-op="del">Excluir</button><button class="btn" data-op="x">Fechar</button></div>', el => {
      hidratarFotos(el);
      el.onclick = async e => {
        const b = e.target.closest('[data-op]'); if (!b) return; const op = b.dataset.op;
        if (op === 'x') return fecharFolha(fl);
        if (op === 'a' || op === 'b') { cmp.pose = f.pose; cmp[op] = id; subProg = 'fotos'; fecharFolha(fl); render(); window.scrollTo(0, 0); return; }
        if (op === 'del' && await confirmar('Excluir esta foto? Não dá para desfazer.', 'Excluir', true)) { try { await apagarFoto(id); } catch (er) { console.error(er); toast('Não consegui excluir a foto. Tente de novo.'); return; } salvar(); fecharFolha(fl); render(); }
      };
    });
}
function folhaEscolherCmp(aId, bId) {
  const l = S.fotos.filter(f => f.pose === cmp.pose).sort((x, y) => x.d < y.d ? -1 : 1);
  let sa = aId, sb = bId;
  const fl = abrirFolha('<h2>Escolher fotos · ' + POSES[cmp.pose] + '</h2><p class="mini" style="margin:4px 0 10px">Toque uma vez para “antes” e outra foto para “depois”.</p><div class="fotos-grid" id="ecG"></div><div class="grade2" style="margin-top:12px"><button class="btn" id="ecX">Cancelar</button><button class="btn pri" id="ecO">Comparar</button></div>', el => {
    let vez = 'a';
    const pintar = () => { $('#ecG', el).innerHTML = l.map(f => '<div class="fotobox' + (f.id === sa ? ' sel-a' : '') + (f.id === sb ? ' sel-b' : '') + '" data-id="' + f.id + '">' + imgFoto(f.id, true) + '<span class="rot">' + (f.id === sa ? 'Antes · ' : f.id === sb ? 'Depois · ' : '') + dataCurta(f.d) + '</span></div>').join(''); hidratarFotos(el); };
    pintar();
    $('#ecG', el).onclick = e => { const c = e.target.closest('[data-id]'); if (!c) return; if (vez === 'a') { sa = c.dataset.id; vez = 'b'; } else { sb = c.dataset.id; vez = 'a'; } pintar(); };
    $('#ecX', el).onclick = () => fecharFolha(fl);
    $('#ecO', el).onclick = () => { if (sa === sb) { toast('Escolha duas fotos diferentes.'); return; } cmp.a = sa; cmp.b = sb; fecharFolha(fl); render(); };
  });
}
/* monta uma imagem única (antes | depois) para guardar ou mandar */
async function imagemComparacao(aId, bId) {
  const A = S.fotos.find(f => f.id === aId), B = S.fotos.find(f => f.id === bId);
  const carregar = u => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; });
  const [ia, ib] = await Promise.all([fotoURL(aId), fotoURL(bId)].map(p => p.then(u => { if (!u) throw new Error('sem foto'); return carregar(u); })));
  const CW = 540, CH = 720, BAR = 120, c = document.createElement('canvas'); c.width = CW * 2; c.height = CH + BAR;
  const g = c.getContext('2d'); g.fillStyle = '#0E1012'; g.fillRect(0, 0, c.width, c.height);
  const cobrir = (im, x) => { const r = Math.max(CW / im.naturalWidth, CH / im.naturalHeight); const w = CW / r, h = CH / r; g.drawImage(im, (im.naturalWidth - w) / 2, (im.naturalHeight - h) / 2, w, h, x, 0, CW, CH); };
  cobrir(ia, 0); cobrir(ib, CW); g.fillStyle = '#0E1012'; g.fillRect(CW - 2, 0, 4, CH);
  const etiqueta = (t, x) => { g.font = '700 30px system-ui, sans-serif'; const w = g.measureText(t).width + 28; g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(x + 16, 16, w, 48); g.fillStyle = '#fff'; g.fillText(t, x + 30, 51); };
  etiqueta('ANTES', 0); etiqueta('DEPOIS', CW);
  g.fillStyle = '#ECEFF1'; g.font = '600 30px system-ui, sans-serif';
  const pa = pesoEm(A.d), pb = pesoEm(B.d);
  g.fillText(dataCurta(A.d) + (pa != null ? ' · ' + fmt(pa, 1) + ' kg' : ''), 24, CH + 46); g.fillText(dataCurta(B.d) + (pb != null ? ' · ' + fmt(pb, 1) + ' kg' : ''), CW + 24, CH + 46);
  g.fillStyle = '#C6F432'; g.font = '700 28px system-ui, sans-serif'; g.fillText(resumoPeriodo(A, B), 24, CH + 94);
  g.fillStyle = '#8A97A5'; g.font = '700 22px system-ui, sans-serif'; g.textAlign = 'right'; g.fillText('FORJA', c.width - 24, CH + 94);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
}
async function compartilharComparacao(aId, bId) {
  try {
    const blob = await imagemComparacao(aId, bId); const nome = 'forja-antes-depois-' + hojeISO() + '.jpg';
    const file = new File([blob], nome, { type: 'image/jpeg' });
    /* desistiu (AbortError) ou tocou duas vezes (InvalidStateError): não faz nada. Recusado pelo aparelho: baixa a imagem */
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Antes e depois' }); return; } catch (e) { if (e.name === 'AbortError' || e.name === 'InvalidStateError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast('Imagem salva.');
  } catch (e) { console.error(e); toast('Não consegui montar a imagem.'); }
}
async function exportarFotos() {
  if (!S.fotos.length) return;
  toast('Preparando as fotos…');
  const lerURL = b => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
  const out = { tipo: 'forja-fotos', versao: 1, data: hojeISO(), notas: S.notasCorpo, fotos: [] };
  for (const f of S.fotos) { const b = await fotoGet('f:' + f.id); if (b) out.fotos.push(Object.assign({}, f, { img: await lerURL(b) })); }
  const blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'forja-fotos-' + hojeISO() + '.json'; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast(out.fotos.length + ' fotos exportadas (' + fmt(blob.size / 1048576, 1) + ' MB).');
}
async function importarFotos(o) {
  let n = 0;
  for (const f of o.fotos || []) {
    if (!f || !/^[\w-]+$/.test(f.id) || !/^data:image\//.test(f.img) || !POSES[f.pose] || !RE_DIA.test(f.d)) continue;
    const blob = await (await fetch(f.img)).blob();
    const im = await abrirImagem(blob); const mini = await reduzir(im, 360, 0.72); URL.revokeObjectURL(im.src);
    await fotoPut('f:' + f.id, blob); await fotoPut('t:' + f.id, mini);
    if (!S.fotos.some(x => x.id === f.id)) S.fotos.push({ id: f.id, d: f.d, pose: f.pose });
    ['f:', 't:'].forEach(p => _urls.delete(p + f.id)); n++;
  }
  Object.assign(S.notasCorpo, limparTextos(o.notas || {}));
  salvar(); render(); toast(n + ' fotos importadas.');
}

/* ---- medidas ---- */
function telaMedidas() {
  const comDado = MED_CORPO.filter(m => serieMedida(m[0]).length);
  if (!comDado.length) return '<p class="sub">A fita métrica mostra o que a balança esconde: dá para perder cintura e ganhar braço com o mesmo peso. Meça a cada 2 a 4 semanas.</p>' + dicaMedir();
  let h = '<div class="grade2 tiles">' + comDado.map(m => {
    const l = serieMedida(m[0]); const ult = l[l.length - 1], pri = l[0]; const dv = ult.v - pri.v;
    const bom = m[3] === 0 || Math.abs(dv) < 0.05 ? null : (Math.sign(dv) === m[3]);
    return '<div class="tile' + (m[0] === medSel ? ' sel' : '') + '" data-acao="medSel" data-v="' + m[0] + '"><div class="mini">' + m[1] + '</div><div class="num" style="font-size:20px">' + fmt(ult.v, 1) + ' <span class="mini">' + m[2] + '</span></div><div class="mini" style="color:' + (bom === null ? 'var(--txt3)' : bom ? 'var(--ok)' : 'var(--alerta)') + '">' + (l.length > 1 ? (dv > 0 ? '+' : '') + fmt(dv, 1) + ' desde ' + dataCurta(pri.d) : 'primeiro registro') + '</div></div>';
  }).join('') + '</div>';
  if (!comDado.some(m => m[0] === medSel)) medSel = comDado[0][0];
  const mm = MED_CORPO.find(m => m[0] === medSel);
  h += '<div style="margin-top:12px"><div class="mini" style="margin-bottom:4px">' + mm[1] + ' (' + mm[2] + ') · toque num quadro acima para trocar</div>' + grafSerie(serieMedida(medSel), mm[2]) + '</div>';
  const hist = S.medidas.slice().sort((a, b) => a.d < b.d ? 1 : -1);
  if (hist.length) h += '<h4 class="pg-tit">Histórico <span class="mini">toque para corrigir ou excluir</span></h4><ul class="lista">' + hist.slice(0, pgVer.medidas).map(x => '<li data-acao="editarMedidas" data-d="' + x.d + '"><div class="txt"><div class="t">' + dataCurta(x.d) + '</div><div class="mini">' + MED_CORPO.filter(m => x[m[0]] != null).map(m => m[0] === 'bf' ? 'Gordura ' + fmt(x.bf, 1) + '%' : m[1].split(' ')[0] + ' ' + fmt(x[m[0]], 1)).join(' · ') + '</div></div><span class="seta">' + IC.editar + '</span></li>').join('') + '</ul>' + pgResto('medidas', hist.length);
  return h + dicaMedir();
}
function dicaMedir() {
  return pgRecolhe('medir', 'Como medir certo', '<div class="mini" style="margin-top:6px;line-height:1.6">De manhã, antes de comer, sempre do mesmo lado do corpo. Fita firme sem apertar a pele, paralela ao chão.<br><b>Cintura:</b> parte mais fina do tronco · <b>Abdômen:</b> na linha do umbigo, relaxado · <b>Quadril:</b> parte mais larga do bumbum · <b>Peito:</b> na linha dos mamilos · <b>Braço:</b> maior ponto, contraído · <b>Coxa:</b> maior ponto, em pé · <b>Panturrilha:</b> maior ponto.</div>');
}
function grafSerie(l, un) {
  if (l.length < 2) return '<div class="mini">Registre pelo menos 2 vezes para ver o gráfico.</div>';
  const W = 320, H = 120, pe = 16, mE = 34; const v = l.map(x => x.v); let mn = Math.min(...v), mx = Math.max(...v); if (mx - mn < 2) { mn -= 1; mx += 1; }
  const d0 = l[0].d, dt = Math.max(1, diffDias(d0, l[l.length - 1].d));
  const X = d => mE + (W - mE - 6) * diffDias(d0, d) / dt, Y = y => 6 + (H - 12) * (1 - (y - mn) / (mx - mn));
  return '<svg class="graf" viewBox="0 0 ' + W + ' ' + (H + pe) + '" role="img" aria-label="Evolução da medida">' + [mn, (mn + mx) / 2, mx].map(y => '<line x1="' + mE + '" x2="' + W + '" y1="' + Y(y) + '" y2="' + Y(y) + '" stroke="#1E2A36"/><text x="' + (mE - 4) + '" y="' + (Y(y) + 3) + '" text-anchor="end">' + fmt(y, 1) + '</text>').join('') +
    '<path d="' + l.map((x, i) => (i ? 'L' : 'M') + X(x.d).toFixed(1) + ' ' + Y(x.v).toFixed(1)).join('') + '" fill="none" stroke="var(--acento)" stroke-width="2" stroke-linejoin="round"/>' + l.map(x => '<circle cx="' + X(x.d) + '" cy="' + Y(x.v) + '" r="3.5" fill="var(--acento)"/>').join('') +
    '<text x="' + mE + '" y="' + (H + 13) + '">' + dataCurta(l[0].d) + '</text><text x="' + W + '" y="' + (H + 13) + '" text-anchor="end">' + dataCurta(l[l.length - 1].d) + '</text></svg>';
}
function folhaMedidas(d0) {
  const d = d0 || hojeISO();
  const fl = abrirFolha('<h2 style="margin-bottom:10px">' + (d0 ? 'Medidas de ' + dataCurta(d) : 'Registrar medidas') + '</h2><label class="campo"><span>Data</span><input type="date" id="mdD" value="' + d + '"' + (d0 ? ' disabled' : '') + '></label><div class="grade2">' +
    MED_CORPO.map(m => '<label class="campo"><span>' + m[1] + ' (' + m[2] + ')</span><input type="number" inputmode="decimal" step="0.1" data-m="' + m[0] + '"></label>').join('') +
    '</div><p class="mini">Preencha só o que mediu. O campo cinza mostra a última medida.</p><div class="grade2" style="margin-top:10px">' + (d0 ? '<button class="btn perigo" id="mdR">Excluir</button>' : '<button class="btn" id="mdC">Cancelar</button>') + '<button class="btn pri" id="mdO">Salvar</button></div>', el => {
      /* 1.8: mudou a data, o formulário mostra o que já existe nela; antes, salvar apagava as medidas daquele dia. O que a pessoa digitou fica */
      const carregarDia = () => {
        const dd = $('#mdD', el).value; if (!dd) return; const x = S.medidas.find(y => y.d === dd) || {};
        $$('[data-m]', el).forEach(i => { const k = i.dataset.m, a = serieMedida(k).filter(y => y.d < dd).pop(); i.placeholder = a ? 'antes: ' + fmt(a.v, 1) : ''; if (!i._mexeu || i.value === '') i.value = x[k] != null ? x[k] : ''; });
      };
      $$('[data-m]', el).forEach(i => { i.oninput = () => { i._mexeu = true; }; }); $('#mdD', el).onchange = carregarDia; carregarDia();
      if ($('#mdC', el)) $('#mdC', el).onclick = () => fecharFolha(fl);
      if ($('#mdR', el)) $('#mdR', el).onclick = async () => { if (await confirmar('Excluir as medidas de ' + dataCurta(d) + '?', 'Excluir', true)) {
        const era = (S.medidas.find(x => x.d === d) || {}).bf; S.medidas = S.medidas.filter(x => x.d !== d); const mudou = era != null && sincronizarBf(d, era);
        salvar(); fecharFolha(fl); render(); if (mudou) toast('Medidas excluídas. ' + (S.perfil.bf ? 'O perfil voltou para ' + fmt(S.perfil.bf, 1) + '% de gordura.' : 'O perfil ficou sem % de gordura.'));
      } };
      $('#mdO', el).onclick = () => {
        const dd = $('#mdD', el).value; if (!dd) { toast('Escolha a data.'); return; }
        if (!d0 && dd > hojeISO()) { toast('Essa data ainda não chegou. Confira o dia.'); return; }
        const n = { d: dd }; let k = 0; let ruim = false;
        $$('[data-m]', el).forEach(i => { const v = num(i.value); if (v != null) { if (v <= 0 || v > 250 || (i.dataset.m === 'bf' && (v < 3 || v > 60))) ruim = true; n[i.dataset.m] = v; k++; } });
        if (ruim) { toast('Algum valor está fora do normal. Confira.'); return; }
        if (!k) { toast('Preencha pelo menos uma medida.'); return; }
        const era = (S.medidas.find(x => x.d === dd) || {}).bf; S.medidas = S.medidas.filter(x => x.d !== dd).concat(n);
        const mudou = (n.bf != null || era != null) && sincronizarBf(dd, era);
        salvar(); fecharFolha(fl); render(); toast('Medidas salvas.' + (mudou ? ' % de gordura atualizado no perfil.' : ''));
      };
    });
}
/* ---- bioimpedância: os números da balança; atualizam peso, % de gordura e o perfil ---- */
/* [chave, nome, unidade, melhor (-1 menor, 1 maior, 0 tanto faz), principal, mínimo, máximo], na ordem da tela da balança */
const BIO = [
  ['peso', 'Peso', 'kg', 0, 1, 35, 300], ['imc', 'IMC', '', -1, 1, 10, 80], ['gord', 'Gordura corporal', '%', -1, 1, 3, 60],
  ['musc', 'Taxa muscular', '%', 1, 0, 10, 95], ['magra', 'Massa corporal magra', 'kg', 1, 1, 20, 160], ['subcut', 'Gordura subcutânea', '%', -1, 0, 1, 70],
  ['visceral', 'Gordura visceral', '', -1, 1, 1, 60], ['agua', 'Água corporal', '%', 1, 0, 20, 80], ['esq', 'Músculo esquelético', '%', 1, 0, 10, 75],
  ['massaMusc', 'Massa muscular', 'kg', 1, 1, 15, 160], ['ossea', 'Massa óssea', 'kg', 0, 0, 1, 10], ['prot', 'Proteína', '%', 1, 0, 5, 30],
  ['tmb', 'TMB (metabolismo basal)', 'kcal', 0, 0, 700, 4500], ['idadeCorpo', 'Idade do corpo', 'anos', -1, 0, 10, 110], ['massaGorda', 'Massa gorda', 'kg', -1, 0, 1, 200],
  ['pesoAgua', 'Peso da água', 'kg', 0, 0, 10, 160], ['massaProt', 'Massa de proteína', 'kg', 1, 0, 2, 45], ['ideal', 'Peso corporal ideal', 'kg', 0, 0, 30, 200]
];
/* esquerdo/direito como a balança marca (L e R), sem reinterpretar a figura */
const SEGS = [['be', 'Braço esq. (L)'], ['bd', 'Braço dir. (R)'], ['tr', 'Tronco'], ['pe', 'Perna esq. (L)'], ['pd', 'Perna dir. (R)']];
let bioSel = 'gord';
const fmtN = v => (v == null || isNaN(v)) ? '–' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
function bioOrdenada() { return S.bio.slice().sort((a, b) => a.d < b.d ? -1 : 1); }
/* faixas gerais de adultos (a da balança pode ser um pouco diferente) */
function faixaBio(k, v) {
  if (v == null) return null; const F = S.perfil && S.perfil.sexo === 'F';
  if (k === 'imc') return v < 18.5 ? ['abaixo', 'alerta'] : v < 25 ? ['normal', 'ok'] : v < 30 ? ['sobrepeso', 'alerta'] : ['obesidade', 'erro'];
  /* gordura: faixas de Gallagher (2000) por sexo e idade do perfil: 20–39, 40–59 e 60+ anos */
  if (k === 'gord') { const id = S.perfil ? S.perfil.idade : 30; const [a, b, c] = F ? (id < 40 ? [21, 33, 39] : id < 60 ? [23, 34, 40] : [24, 36, 42]) : (id < 40 ? [8, 20, 25] : id < 60 ? [11, 22, 28] : [13, 25, 30]); return v < a ? ['baixa', 'alerta'] : v < b ? ['normal', 'ok'] : v < c ? ['alta', 'alerta'] : ['muito alta', 'erro']; }
  if (k === 'visceral') return v < 10 ? ['normal', 'ok'] : v < 15 ? ['alta', 'alerta'] : ['muito alta', 'erro'];
  if (k === 'agua') { const [a, b] = F ? [45, 60] : [50, 65]; return v < a ? ['baixa', 'alerta'] : v <= b ? ['normal', 'ok'] : ['alta', 'alerta']; }
  return null;
}
function tileBio(c, x, ant) {
  const v = x[c[0]]; if (v == null) return '';
  const fx = faixaBio(c[0], v); const dv = ant && ant[c[0]] != null ? v - ant[c[0]] : null;
  const bom = dv == null || c[3] === 0 || Math.abs(dv) < 0.05 ? null : Math.sign(dv) === c[3];
  return '<div class="tile' + (c[0] === bioSel ? ' sel' : '') + '" data-acao="bioSel" data-v="' + c[0] + '"><div class="mini">' + c[1] + '</div><div class="num" style="font-size:20px">' + fmtN(v) + (c[2] ? ' <span class="mini">' + c[2] + '</span>' : '') + '</div>' +
    (fx ? '<div class="mini" style="color:var(--' + fx[1] + ')">' + fx[0] + '</div>' : '') +
    (dv != null ? '<div class="mini" style="color:' + (bom === null ? 'var(--txt3)' : bom ? 'var(--ok)' : 'var(--alerta)') + '">' + (dv > 0 ? '+' : '') + fmtN(Math.round(dv * 10) / 10) + ' desde ' + dataCurta(ant.d) + '</div>' : '') + '</div>';
}
function cartaoSegmentos(sg) {
  const cel = (par, faixa) => {
    if (!par || (par[0] == null && par[1] == null)) return '<td>–</td>';
    const p = par[1]; const fora = p != null && (p < faixa[0] || p > faixa[1]);
    return '<td>' + (par[0] != null ? fmtN(par[0]) + ' kg' : '') + (p != null ? '<div class="mini" style="color:' + (fora ? 'var(--alerta)' : 'var(--ok)') + '">' + fmtN(p) + '%' + (fora ? (p > faixa[1] ? ' alto' : ' baixo') : '') + '</div>' : '') + '</td>';
  };
  return pgRecolhe('seg', 'Gordura e músculo por parte do corpo', '<div class="rel" style="margin-top:8px"><table><thead><tr><th>Parte</th><th>Gordura</th><th>Músculo</th></tr></thead><tbody>' +
    SEGS.map(([k, n]) => '<tr><td>' + n + '</td>' + cel(sg.g && sg.g[k], [80, 160]) + cel(sg.m && sg.m[k], [80, 115]) + '</tr>').join('') +
    '</tbody></table></div><p class="mini" style="margin-top:6px">O % compara com o padrão da balança para o seu corpo: gordura entre 80% e 160% e músculo entre 80% e 115% são o normal.</p>');
}
function telaBio() {
  const l = bioOrdenada();
  if (!l.length) return '<p class="sub">Copie para cá os números da sua balança de bioimpedância. O app atualiza o seu peso e o seu % de gordura no perfil, recalcula as metas com a sua massa magra e mostra a evolução a cada avaliação. Toque em Registrar para digitar, ou envie a imagem:</p><button class="btn bloco" data-acao="bioImagem">📷 Enviar a imagem da balança</button>';
  const x = l[l.length - 1], ant = l.length > 1 ? l[l.length - 2] : null;
  let h = '<div class="grade2 tiles">' + BIO.filter(c => c[4]).map(c => tileBio(c, x, ant)).join('') + '</div>';
  /* 1.10: o gráfico vem logo abaixo dos quadros que o trocam; lá embaixo, parecia que o toque não fazia nada */
  const c = BIO.find(y => y[0] === bioSel) || BIO[2];
  const serie = l.filter(y => y[c[0]] != null).map(y => ({ d: y.d, v: y[c[0]] }));
  h += '<div style="margin:12px 0"><div class="mini" style="margin-bottom:4px"><b>' + c[1] + (c[2] ? ' (' + c[2] + ')' : '') + '</b> · toque num quadro para trocar</div>' + grafSerie(serie, c[2]) + '</div>';
  const resto = BIO.filter(c => !c[4] && x[c[0]] != null);
  if (resto.length) h += pgRecolhe('bio', 'Os outros números da balança (' + resto.length + ')', '<div class="grade2 tiles" style="margin-top:8px">' + resto.map(c => tileBio(c, x, ant)).join('') + '</div>', resto.some(c => c[0] === bioSel));
  if (x.seg) h += cartaoSegmentos(x.seg);
  const m = calcMetas();
  if (m) h += '<div class="info" style="margin:10px 0 0">Metabolismo basal: ' + (x.tmb ? 'balança <b>' + fmt(x.tmb) + ' kcal</b> · ' : '') + 'app <b>' + fmt(m.tmb) + ' kcal</b>' + (S.perfil.bf ? ', calculado com a sua massa magra' : '') + '. As metas usam o peso e o % de gordura mais recentes.</div>';
  h += '<h4 class="pg-tit">Avaliações <span class="mini">toque para corrigir ou excluir</span></h4><ul class="lista">' + l.slice().reverse().slice(0, pgVer.bio).map(y => '<li data-acao="editarBio" data-d="' + y.d + '"><div class="txt"><div class="t">' + dataCurta(y.d) + '</div><div class="mini">' + [y.peso != null ? fmtN(y.peso) + ' kg' : '', y.gord != null ? fmtN(y.gord) + '% de gordura' : '', y.visceral != null ? 'visceral ' + fmtN(y.visceral) : ''].filter(Boolean).join(' · ') + '</div></div><span class="seta">' + IC.editar + '</span></li>').join('') + '</ul>' + pgResto('bio', l.length) +
    '<p class="mini" style="margin-top:8px">As cores são referências gerais pela idade e pelo sexo do perfil, não um diagnóstico; a da sua balança pode ser um pouco diferente. Para comparar uma avaliação com a outra, meça sempre no mesmo horário, em jejum, de bexiga vazia e sem ter treinado.</p>';
  return h;
}
function folhaBio(d0) {
  const d = d0 || hojeISO(); let carregada = d; /* o dia que está no formulário */
  const ant = bioOrdenada().filter(x => x.d < d).pop() || {};
  const campo = c => '<label class="campo"><span>' + c[1] + (c[2] ? ' (' + c[2] + ')' : '') + '</span><input type="number" inputmode="decimal" step="any" data-b="' + c[0] + '"></label>';
  const segIn = (t, k, i) => '<input type="number" inputmode="decimal" step="any" data-s="' + t + '|' + k + '|' + i + '">';
  const fl = abrirFolha('<h2>' + (d0 ? 'Bioimpedância de ' + dataCurta(d) : 'Registrar bioimpedância') + '</h2><div class="cartao realce" style="margin:6px 0 12px;padding:12px"><button class="btn pri bloco" id="bioImg">📷 Preencher pela imagem da balança</button><input type="file" accept="image/*" id="bioArq" hidden><div class="mini" id="bioImgSt" style="margin-top:8px">Envie a captura de tela do resultado (a tela do app da balança, inteira). O app lê os números e preenche tudo para você conferir. A leitura é feita no próprio celular: a imagem não é enviada para lugar nenhum. Na primeira vez ele baixa o leitor (precisa de internet).</div></div>' +
    '<p class="mini" style="margin:0 0 10px">Ou digite os números na mesma ordem da balança. Só o peso é obrigatório.</p>' +
    '<label class="campo"><span>Data da avaliação</span><input type="date" id="bioD" value="' + d + '"' + (d0 ? ' disabled' : '') + '></label>' +
    '<div class="grade2">' + BIO.map(campo).join('') + '</div>' +
    '<details id="bioSegD" style="margin:6px 0 12px"><summary>Análise por segmento (opcional)</summary><p class="mini" style="margin:6px 0">Gordura e músculo de cada parte do corpo: o peso (kg) e o % que a balança mostra embaixo dele.</p><div class="bio-seg"><span></span><span class="mini">Gord. kg</span><span class="mini">Gord. %</span><span class="mini">Músc. kg</span><span class="mini">Músc. %</span>' +
    SEGS.map(([k, n]) => '<span class="mini">' + n + '</span>' + segIn('g', k, 0) + segIn('g', k, 1) + segIn('m', k, 0) + segIn('m', k, 1)).join('') + '</div></details>' +
    '<div class="grade2">' + (d0 ? '<button class="btn perigo" id="bioR">Excluir</button>' : '<button class="btn" id="bioC">Cancelar</button>') + '<button class="btn pri" id="bioO">Salvar</button></div>', el => {
      /* 1.8: igual a Medidas: a data traz o que já está gravado nela. Com números lidos da imagem não mexe, para a pessoa só corrigir a data */
      const carregarDia = () => {
        const dd = $('#bioD', el).value; if (!dd || $('.lido', el)) return; carregada = dd;
        const x = S.bio.find(y => y.d === dd) || {}, a = bioOrdenada().filter(y => y.d < dd).pop() || {}, sg = x.seg || {};
        const por = (i, v) => { if (!i._mexeu || i.value === '') i.value = v != null ? v : ''; };
        $$('[data-b]', el).forEach(i => { const k = i.dataset.b; i.placeholder = a[k] != null ? 'antes: ' + fmtN(a[k]) : ''; por(i, x[k]); });
        $$('[data-s]', el).forEach(i => { const [t, k, j] = i.dataset.s.split('|'); por(i, sg[t] && sg[t][k] ? sg[t][k][Number(j)] : null); });
      };
      $$('[data-b], [data-s]', el).forEach(i => { i.oninput = () => { i._mexeu = true; }; }); $('#bioD', el).onchange = carregarDia; carregarDia();
      if ($('#bioC', el)) $('#bioC', el).onclick = () => fecharFolha(fl);
      $('#bioImg', el).onclick = () => $('#bioArq', el).click();
      $('#bioArq', el).onchange = async e => {
        const f = e.target.files[0]; if (!f) return; e.target.value = '';
        const st = $('#bioImgSt', el), b = $('#bioImg', el); b.disabled = true;
        st.textContent = 'Preparando o leitor… (na primeira vez ele baixa alguns MB)';
        try {
          const r = await lerBioImagem(f, (x, etapa) => { st.textContent = 'Lendo a imagem (' + etapa + '/3)… ' + Math.round(x * 100) + '%'; }, ant.d ? ant : null);
          if (!fl.isConnected) return; /* a pessoa saiu durante a leitura */
          if (d0 && r && r.d && r.d !== d && !(await confirmar('Esta imagem parece ser de ' + dataCurta(r.d) + ', e você está editando ' + dataCurta(d) + '. Trocar os números deste dia pelos da imagem?', 'Trocar'))) { st.textContent = 'Nada foi preenchido. Para guardar esta imagem, feche e toque em Registrar.'; return; }
          const n = r ? preencherBio(el, r) : 0;
          if (!n) st.textContent = 'Não consegui ler os números desta imagem. Tente uma captura de tela da tela inteira, sem cortar, ou digite os valores.';
          else {
            const nome = k => BIO.find(c => c[0] === k)[1];
            const laranja = (r.calc || []).concat(r.suspeitos || []);
            st.innerHTML = '<b>' + n + ' de ' + BIO.length + ' números' + (contaSeg(r) ? ' e ' + contaSeg(r) + ' de 20 dos segmentos' : '') + (r.d ? ', data ' + dataCurta(r.d) : '') + '.</b> Em verde: lidos da imagem. Confira tudo antes de salvar.' +
              (laranja.length ? '<br><b style="color:var(--acento)">Em laranja, confira com atenção:</b> ' + esc(laranja.map(nome).join(', ')) + ((r.calc || []).length ? ' (' + ((r.calc || []).length > 1 ? 'alguns foram calculados' : 'um foi calculado') + ' pelas contas da balança porque a leitura veio errada ou ilegível)' : '') + '.' : '') +
              (contaSeg(r) < 20 ? '<br>Os segmentos que ficaram vazios não deram para ler com segurança: digite olhando a imagem.' : '') +
              '<details style="margin-top:6px"><summary class="mini">Algum número veio errado? Copie o texto lido</summary><button class="btn peq" id="bioCopiar" style="margin-top:6px">Copiar o texto que o leitor viu</button></details>';
            const cp = $('#bioCopiar', el); if (cp) cp.onclick = () => { const t = (r.linhas || []).join('\n'); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Texto copiado. Cole na conversa para ajustar o leitor.')).catch(() => toast('Não consegui copiar neste aparelho.')); };
          }
        } catch (er) {
          console.error(er);
          st.textContent = er.message === 'tempo' ? 'A leitura demorou demais neste aparelho. Digite os valores, ou tente de novo com a tela ligada e o app aberto.'
            : (navigator.onLine === false || er.message === 'leitor') ? 'Não consegui carregar o leitor de imagem (na primeira vez precisa de internet). Tente com internet ou digite os valores.'
              : 'Não consegui ler a imagem. Digite os valores ou tente outra captura de tela.';
        } finally { b.disabled = false; }
      };
      if ($('#bioR', el)) $('#bioR', el).onclick = async () => {
        /* o peso e o % de gordura desta avaliação também estão em Peso e Medidas: se ela foi um engano, podem sair juntos */
        const r = await escolher('Excluir a bioimpedância de ' + dataCurta(d) + '?', [['so', 'Excluir, mas manter o peso e o % de gordura do dia', 'perigo'], ['tudo', 'Foi engano: excluir também o peso e o % de gordura', 'perigo'], ['', 'Cancelar', '']]);
        if (!r) return; const x = S.bio.find(y => y.d === d) || {}; S.bio = S.bio.filter(y => y.d !== d);
        if (r === 'tudo') {
          S.peso = S.peso.filter(y => y.d !== d || y.kg !== x.peso); if (S.perfil && pesoAtual()) S.perfil.peso = pesoAtual();
          const md = S.medidas.find(y => y.d === d);
          if (md && md.bf != null && md.bf === x.gord) { delete md.bf; if (Object.keys(md).length < 2) S.medidas = S.medidas.filter(y => y !== md); sincronizarBf(d, x.gord); }
        }
        salvar(); fecharFolha(fl); render();
      };
      $('#bioO', el).onclick = async () => {
        const dd = $('#bioD', el).value; if (!dd) { toast('Escolha a data.'); return; }
        if (!d0 && dd > hojeISO()) { toast('Essa data ainda não chegou. Confira o dia da avaliação.'); return; }
        const n = { d: dd }; let ruim = null;
        $$('[data-b]', el).forEach(i => { const v = num(i.value); if (v == null) return; const c = BIO.find(y => y[0] === i.dataset.b); if (v < c[5] || v > c[6]) ruim = c[1]; n[c[0]] = v; });
        if (ruim) { toast('Confira: ' + ruim + ' está fora do normal.'); return; }
        if (n.peso == null) { toast('Preencha pelo menos o peso.'); return; }
        const seg = { g: {}, m: {} }; let temSeg = false;
        $$('[data-s]', el).forEach(i => { const v = num(i.value); if (v == null || v < 0 || v > 1000) return; const [t, k, j] = i.dataset.s.split('|'); (seg[t][k] = seg[t][k] || [null, null])[Number(j)] = v; temSeg = true; });
        if (temSeg) n.seg = seg;
        if (dd !== carregada && S.bio.some(x => x.d === dd) && !(await confirmar('Já existe uma avaliação em ' + dataCurta(dd) + '. Trocar pelos números desta tela?', 'Trocar'))) return;
        const velha = S.bio.find(x => x.d === dd); S.bio = S.bio.filter(x => x.d !== dd).concat(n);
        fecharFolha(fl); aplicarBio(n, velha);
      };
    });
}
/* o que a avaliação já sabe do perfil; a altura sai do IMC e, sem ele, fica a da folha */
function perfilDaBio(n) {
  const alt = n.imc && n.peso ? Math.round(Math.sqrt(n.peso / n.imc) * 100) : null;
  return Object.assign({ bf: n.gord != null ? n.gord : null }, alt && alt >= 120 && alt <= 230 ? { altura: alt } : {}, n.peso ? { peso: n.peso } : {});
}
/* a avaliação vai para Peso e Medidas; sem perfil, abre o perfil já preenchido */
function aplicarBio(n, velha) {
  const mdA = S.medidas.find(x => x.d === n.d), era = mdA ? mdA.bf : null;
  const pz = S.peso.find(x => x.d === n.d); if (pz) pz.kg = n.peso; else S.peso.push({ d: n.d, kg: n.peso });
  if (n.gord != null) { let md = S.medidas.find(x => x.d === n.d); if (!md) { md = { d: n.d }; S.medidas.push(md); } md.bf = n.gord; }
  else if (mdA && velha && velha.gord != null && mdA.bf === velha.gord) { delete mdA.bf; if (Object.keys(mdA).length < 2) S.medidas = S.medidas.filter(x => x !== mdA); }
  else velha = null;
  if (!S.perfil) {
    salvar(); render();
    folhaPerfil(perfilDaBio(n), true);
    return;
  }
  /* 1.8: avaliação antiga não troca o peso nem o % de gordura do perfil quando há registro mais novo */
  const kg = S.perfil.peso; S.perfil.peso = pesoAtual(); const mudou = (n.gord != null || velha) && sincronizarBf(n.d, era);
  const partes = [S.perfil.peso !== kg ? 'peso' : '', mudou ? '% de gordura' : ''].filter(Boolean);
  salvar(); render();
  toast('Bioimpedância salva.' + (partes.length ? ' Atualizado no perfil: ' + partes.join(' e ') + '. Metas recalculadas.' : ''));
}
/* ---- ler a imagem da bioimpedância: OCR (Tesseract.js) no próprio aparelho; a imagem não sai do celular ---- */
/* O leitor (Tesseract.js 5.1.1) fica no próprio site, na pasta ocr/: nada de código de terceiros na hora de usar,
   e o service worker guarda para funcionar sem internet depois. Só quando o app é aberto como arquivo no
   computador (sem site) ele vem da jsDelivr, com o script principal conferido por hash (SRI). */
const OCR_LOCAL = location.protocol.startsWith('http');
const OCR_DIR = OCR_LOCAL ? new URL('ocr', location.href).href : null;
let _ocr = null;
function carregarOCR() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!_ocr) _ocr = new Promise((res, rej) => {
    const s = document.createElement('script');
    if (OCR_LOCAL) s.src = OCR_DIR + '/tesseract.min.js';
    else { s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.integrity = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F'; s.crossOrigin = 'anonymous'; }
    s.onload = () => res(window.Tesseract); s.onerror = () => { _ocr = null; rej(new Error('leitor')); };
    document.head.appendChild(s);
  });
  return _ocr;
}
function opcoesOCR() { return OCR_LOCAL ? { workerPath: OCR_DIR + '/worker.min.js', corePath: OCR_DIR, langPath: OCR_DIR } : {}; }
/* a imagem vai para ~1100 px de largura: é o tamanho de letra em que o leitor mais acerta
   (testado com capturas da balança: ampliar demais ou de menos piora a leitura) */
async function prepararImagem(blob) {
  const im = await abrirImagem(blob); const w = im.naturalWidth, h = im.naturalHeight;
  let f = clamp(1100 / w, 0.5, 5);
  if (w * h * f * f > 12e6) f = Math.sqrt(12e6 / (w * h)); /* teto de memória: celular fraco não aguenta imagem gigante */
  const c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
  URL.revokeObjectURL(im.src);
  return c;
}
function recortar(canvas, y0, y1) {
  const c = document.createElement('canvas'); c.width = canvas.width; c.height = Math.max(1, Math.round(y1 - y0));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(canvas, 0, -Math.round(y0)); return c;
}
/* palavras com posição: o Tesseract.js 5 entrega em data.words; versões novas só em blocks */
function palavrasOCR(data) {
  if (data.words && data.words.length) return data.words;
  const r = []; (data.blocks || []).forEach(b => (b.paragraphs || []).forEach(p => (p.lines || []).forEach(l => (l.words || []).forEach(w => r.push(w))))); return r;
}
function contaSeg(r) { return r.seg ? ['g', 'm'].reduce((n, t) => n + Object.values(r.seg[t] || {}).reduce((a, p) => a + (p[0] != null) + (p[1] != null), 0), 0) : 0; }
/* lê a imagem em até 3 passadas e junta os votos: o leitor erra coisas diferentes em cada modo.
   Com limite de tempo: num celular fraco ou sem internet, a pessoa recebe uma mensagem em vez de esperar para sempre;
   se alguma passada já terminou, vale o que ela leu */
async function lerBioImagem(blob, progresso, ant) {
  let worker = null, tm = null, acabou = false, r = null;
  const limite = new Promise((_, rej) => { tm = setTimeout(() => rej(new Error('tempo')), 180000); });
  const passadas = async () => {
    const T = await carregarOCR();
    const canvas = await prepararImagem(blob);
    let etapa = 1;
    const w = await T.createWorker('por', 1, Object.assign({ logger: m => { if (progresso && m.status === 'recognizing text') progresso(m.progress || 0, etapa); } }, opcoesOCR()));
    if (acabou) { w.terminate(); return; }
    worker = w;
    const ler = async (img, psm) => { await worker.setParameters({ tessedit_pageseg_mode: psm }); const { data } = await worker.recognize(img); return interpretarBio(palavrasOCR(data), img.width, ant); };
    /* 1ª: a tela inteira, com o leitor achando as colunas sozinho; 2ª: a tela como um bloco só */
    r = await ler(canvas, '3');
    etapa = 2; r = mesclarBio(r, await ler(canvas, '6'));
    /* 3ª: se faltou segmento, relê só a parte das figuras (números pequenos e cinza) */
    if (contaSeg(r) < 20 && r.yIdx && r.yIdx > canvas.height * 0.15) { etapa = 3; r = mesclarBio(r, await ler(recortar(canvas, 0, r.yIdx + 10), '6')); }
  };
  try { await Promise.race([limite, passadas()]); }
  catch (e) { if (e.message !== 'tempo' || !r) throw e; }
  finally { acabou = true; clearTimeout(tm); if (worker) worker.terminate(); }
  r = finalizarBio(r, ant); window.__ocr = r; /* para conferência */ return r;
}
/* transforma as palavras lidas (com posição) nos campos da bioimpedância.
   Feito para aguentar os erros comuns do leitor: ponto decimal que some ou vira dígito ("2317" = 23.7),
   unidade trocada ("5.1xg"), rótulos com letras erradas ("corpora! idea") e colunas desalinhadas. */
function interpretarBio(words, W, ant) {
  const semAc = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const ws = words.filter(w => w.text && w.text.trim()).map(w => ({ t: w.text.trim(), x: (w.bbox.x0 + w.bbox.x1) / 2, x0: w.bbox.x0, x1: w.bbox.x1, y: (w.bbox.y0 + w.bbox.y1) / 2, h: w.bbox.y1 - w.bbox.y0 }));
  const out = { campos: {}, seg: null, d: null };
  if (!ws.length) return out;
  const alturas = ws.map(w => w.h).sort((a, b) => a - b); const hm = alturas[Math.floor(alturas.length / 2)] || 10;
  /* junta as palavras em linhas pela altura na tela (as duas colunas dos segmentos ficam na mesma linha) */
  const linhas = [];
  ws.sort((a, b) => a.y - b.y).forEach(w => {
    const l = linhas.length && Math.abs(linhas[linhas.length - 1].y - w.y) < hm * 0.6 ? linhas[linhas.length - 1] : null;
    if (l) { l.ws.push(w); l.y = (l.y * (l.ws.length - 1) + w.y) / l.ws.length; } else linhas.push({ y: w.y, ws: [w] });
  });
  linhas.forEach(l => { l.ws.sort((a, b) => a.x0 - b.x0); l.txt = l.ws.map(w => w.t).join(' '); l.n = semAc(l.txt); l.tok = l.ws.map(w => semAc(w.t).replace(/[^a-z]/g, '')); });
  out.linhas = linhas.map(l => Math.round(l.y) + ' | ' + l.txt); /* para conferir a leitura (não aparece na tela) */

  /* ---- palavras parecidas: aceita 1 letra errada em palavras médias e 2 nas longas ---- */
  const lev = (a, b) => {
    const m = a.length, n = b.length; let p = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
    return p[n];
  };
  const parece = (w, alvo) => {
    if (!w) return false; if (w === alvo) return true;
    if (alvo.length >= 5 && w.length >= alvo.length - 1 && w.startsWith(alvo.slice(0, alvo.length - 1))) return true; /* "idea" ~ "ideal" */
    const tol = alvo.length >= 8 ? 2 : alvo.length >= 5 ? 1 : 0;
    return tol > 0 && Math.abs(w.length - alvo.length) <= tol && lev(w, alvo) <= tol;
  };
  /* posição da última palavra do rótulo na linha (ou -1 se o rótulo não está nela) */
  const achaRotulo = (l, toks) => { let fim = -1; for (const t of toks) { const i = l.tok.findIndex(w => parece(w, t)); if (i < 0) return -1; fim = Math.max(fim, i); } return fim; };

  /* ---- números: gera as leituras possíveis e escolhe a mais provável ---- */
  /* dec = casas decimais que a balança mostra no campo */
  const candidatos = (s, min, max, dec) => {
    const c = []; const decs = Array.isArray(dec) ? dec : [dec];
    const add = (v, nota) => { v = Math.round(v * 100) / 100; if (v >= min && v <= max && !c.some(x => x.v === v)) c.push({ v, nota }); };
    /* 1.8: "1.757 kcal" é mil setecentos e cinquenta e sete (campo inteiro de valor alto, como a TMB) */
    if (max >= 1000 && decs.every(d => d === 0) && /^\d{1,2}[.,]\d{3}$/.test(s)) { add(Number(s.replace(/[.,]/, '')), 4); return c; }
    const t = s.replace(',', '.');
    if (/\./.test(t)) {
      const [ip, dp] = t.split('.'); const casas = dp.length;
      if (decs.includes(casas)) add(Number(t), 4);
      else { const d = Math.max(...decs); if (casas > d) add(Number(ip + '.' + dp.slice(0, d)), 3.5); add(Number(t), 2.5); } /* "38.374" = 38.3 */
      return c;
    }
    const n = Number(t); if (decs.includes(0)) add(n, 4);
    decs.filter(d => d > 0).forEach(d => {
      add(n / Math.pow(10, d), 3);                                    /* ponto que sumiu: "332" = 33.2 */
      if (t.length >= d + 2) add(Number(t.slice(0, t.length - d - 1) + '.' + t.slice(t.length - d)), 2); /* ponto que virou dígito: "2317" = 23.7 */
    });
    if (!decs.includes(0)) add(n, 1);
    return c.sort((a, b) => b.nota - a.nota);
  };
  /* letras que o leitor confunde com dígitos, só quando estão grudadas num número: "5.lkg" = 5.1, "1O5" = 105 */
  const limpaNum = t => t.replace(/(\d[.,]?)[lI|!](?=[\d\s%kKxX]|$)/g, '$11').replace(/(^|\s)[lI|](?=\d)/g, '$11').replace(/(\d)[oO](?=\d)/g, '$10');
  const numerosDe = t => (limpaNum(t).replace(/(\d{1,3}) (\d)(?=\s*(?:k|x|%))/gi, '$1.$2').replace(/\d{2}\/\d{2}\/\d{4}/g, ' ').replace(/\d{1,2}:\d{2}/g, ' ').match(/\d+(?:[.,]\d+)?/g) || []);

  /* data da avaliação (dd/mm/aaaa) */
  /* ano lido errado ("2027" no lugar de "2026") vira o ano atual, se assim a data fizer sentido */
  for (const l of linhas) {
    const m = l.txt.match(/(\d{2})\/(\d{2})\/(\d{4})/); if (!m || Number(m[2]) > 12 || Number(m[1]) > 31) continue;
    let d = m[3] + '-' + m[2] + '-' + m[1]; if (d > hojeISO()) d = hojeISO().slice(0, 4) + d.slice(4);
    if (d <= hojeISO()) { out.d = d; break; }
  }

  /* ---- índice corporal: rótulo e valor na mesma linha ---- */
  /* [campo, rótulos possíveis (palavras), casas decimais] — o rótulo com mais palavras ganha ("Peso da Água" antes de "Peso") */
  const ROT = [
    ['ideal', [['peso', 'corporal', 'ideal'], ['peso', 'ideal'], ['corporal', 'ideal'], ['ideal']], 1], ['pesoAgua', [['peso', 'agua']], 1], ['massaProt', [['massa', 'proteina']], 1],
    ['magra', [['corporal', 'magra'], ['massa', 'magra']], 1], ['massaMusc', [['massa', 'muscular']], 1], ['ossea', [['massa', 'ossea'], ['ossea']], 1],
    ['massaGorda', [['massa', 'gorda']], 1], ['subcut', [['subcutanea']], 1], ['visceral', [['visceral']], [1, 0]], ['gord', [['gordura', 'corporal']], 1],
    ['agua', [['agua', 'corporal']], 1], ['esq', [['esqueletico'], ['musculo', 'esqueletico']], 1], ['musc', [['taxa', 'muscular']], 1], ['prot', [['proteina']], 1],
    ['tmb', [['tmb'], ['bmr'], ['metabolismo', 'basal'], ['kcal']], 0], ['idadeCorpo', [['idade', 'corpo'], ['idade', 'corporal'], ['idade']], 0], ['imc', [['imc'], ['bmi']], 1], ['peso', [['peso']], [2, 1], ['corporal', 'ideal', 'agua', 'gorda', 'proteina', 'massa']]
  ];
  const cand = {};
  const yIdx0 = (() => { const l = linhas.find(l => l.tok.some(w => parece(w, 'indice'))); return l ? l.y : null; })();
  linhas.forEach(l => {
    let melhor = null;
    ROT.forEach(([k, alts, dec, nao]) => alts.forEach(toks => {
      const fim = achaRotulo(l, toks); if (fim < 0) return;
      /* "Peso" sozinho não vale numa linha de "Peso corporal ideal" ou "Peso da água" com o resto borrado */
      if (nao && l.tok.some((w, i) => i !== fim && w.length >= 4 && nao.some(t => parece(w, t) || (w.length >= 4 && t.startsWith(w.slice(0, 4)))))) return;
      if (!melhor || toks.length > melhor.n) melhor = { k, dec, n: toks.length, fim };
    }));
    if (!melhor || cand[melhor.k]) { l.campo = melhor && cand[melhor.k] ? melhor.k : null; return; }
    l.campo = melhor.k;
    const c = BIO.find(b => b[0] === melhor.k);
    /* o valor fica à direita do rótulo; vale o último número que faz sentido (a bolinha colorida às vezes vira "0") */
    /* se o rótulo achado foi a unidade (ex.: "kcal"), o número está antes dele: usa a linha toda */
    let nums = numerosDe(l.ws.slice(melhor.fim + 1).map(w => w.t).join(' '));
    if (!nums.length) nums = numerosDe(l.txt);
    const lista = [];
    nums.forEach((s, i) => candidatos(s, c[5], c[6], melhor.dec).forEach(x => lista.push({ v: x.v, nota: x.nota + i * 0.01, fmt: x.nota >= 3 })));
    if (lista.length) cand[melhor.k] = lista.sort((a, b) => b.nota - a.nota);
  });
  /* rótulo ilegível: a balança mostra os campos sempre na mesma ordem (a da lista BIO).
     Uma linha com número entre dois campos reconhecidos que pulam um na ordem é o campo do meio. */
  const ordem = BIO.map(b => b[0]); const idx = linhas.filter(l => yIdx0 == null || l.y > yIdx0);
  idx.forEach((l, i) => {
    if (l.campo || !numerosDe(l.txt).length) return;
    const antL = idx.slice(0, i).reverse().find(x => x.campo), depL = idx.slice(i + 1).find(x => x.campo);
    const ia = antL ? ordem.indexOf(antL.campo) : -1, id = depL ? ordem.indexOf(depL.campo) : -1;
    let k = null;
    if (ia >= 0 && id >= 0 && id - ia === 2) k = ordem[ia + 1]; else if (!antL && id === 1) k = ordem[0];
    else if (!depL && ia === ordem.length - 2) k = ordem[ordem.length - 1]; /* o último da tela (peso ideal) */
    if (!k || cand[k]) return;
    const c = BIO.find(b => b[0] === k); const dec = (ROT.find(r => r[0] === k) || [0, 0, 1])[2];
    const lista = []; numerosDe(l.txt).forEach((s, j) => candidatos(s, c[5], c[6], dec).forEach(x => lista.push({ v: x.v, nota: x.nota - 1 + j * 0.01, fmt: x.nota >= 3 })));
    if (lista.length) { cand[k] = lista.sort((a, b) => b.nota - a.nota); l.campo = k; }
  });
  for (const k in cand) out.campos[k] = cand[k][0].v;
  out.cand = cand;
  out.soltos = [];
  linhas.filter(l => yIdx0 == null || l.y > yIdx0).forEach(l => numerosDe(l.txt).forEach(s => candidatos(s, 30, 300, [2, 1]).forEach(x => out.soltos.push(x.v))));

  /* ---- segmentos: coluna da esquerda (L) tem braço e perna; a da direita (R) tem braço, tronco e perna ---- */
  const linhaCom = (alvos, depois) => linhas.find(l => l.y > (depois || -1) && l.tok.some(w => alvos.some(a => parece(w, a))));
  /* início do índice corporal: o título, ou a primeira linha que virou campo (com número) */
  const yIdx = yIdx0 != null ? yIdx0 : (() => { const ys = linhas.filter(l => l.campo && out.campos[l.campo] != null).map(l => l.y); return ys.length ? Math.min(...ys) - hm : null; })();
  const lG = linhaCom(['segmentar']), lM = linhaCom(['equilibrio']);
  /* linhas de segmento: têm "kg" ou "%" e ficam acima do índice corporal */
  const ehSeg = l => l.y < (yIdx == null ? Infinity : yIdx) && !/intervalo|membros|tronco|padrao:|\(|\d\s*%\s*[-–~]/.test(l.n) && /\d/.test(l.txt) && /k\s*[gq9a]|[xk][gq9a]|%/i.test(l.txt);
  let segLin = linhas.filter(l => ehSeg(l) && (!lG || l.y > lG.y));
  let yCorte = lM ? lM.y : null;
  if (yCorte == null && segLin.length > 3) { let gap = 0; for (let i = 1; i < segLin.length; i++) { const g = segLin[i].y - segLin[i - 1].y; if (g > gap) { gap = g; yCorte = (segLin[i].y + segLin[i - 1].y) / 2; } } }
  const LIM = { g: { be: 15, bd: 15, tr: 60, pe: 25, pd: 25 }, m: { be: 15, bd: 15, tr: 60, pe: 35, pd: 35 } };
  const melhorNum = (strs, min, max) => { const l = []; strs.forEach(s => candidatos(s, min, max, 1).forEach(x => l.push(x))); return l.length ? l.sort((a, b) => b.nota - a.nota)[0].v : null; };
  const secao = (ls, tipo) => {
    if (!ls.length) return null;
    const lados = { L: [], R: [] };
    ls.forEach(l => ['L', 'R'].forEach(lado => {
      const pw = l.ws.filter(w => lado === 'L' ? w.x < W / 2 : w.x >= W / 2); if (!pw.length) return;
      const t = pw.map(w => w.t).join(' ');
      const nums = numerosDe(t); if (!nums.length) return;
      let tipoN = /%/.test(t) ? '%' : /\d\s*[a-z]?\s*[xk][gq9a]|k\s*[gq9a]/i.test(t) ? 'kg' : null;
      if (!tipoN) { const v = Number(nums[nums.length - 1].replace(',', '.')); tipoN = v >= 60 ? '%' : 'kg'; }
      lados[lado].push({ tipo: tipoN, nums, y: l.y });
    }));
    /* junta cada "kg" com o "%" logo abaixo dele */
    const pares = l => { const r = []; for (let i = 0; i < l.length; i++) {
      if (l[i].tipo === '%') { r.push({ kg: null, pc: l[i].nums, y: l[i].y - hm * 3 }); continue; } /* o kg acima não foi lido: o % fica sozinho */
      const p = l[i + 1] && l[i + 1].tipo === '%' ? l[i + 1] : null; r.push({ kg: l[i].nums, pc: p ? p.nums : null, y: l[i].y }); if (p) i++;
    } return r; };
    const E = pares(lados.L), D = pares(lados.R);
    const s = {};
    const poe = (k, p) => { if (!p) return; const kg = p.kg ? melhorNum(p.kg, 0.1, LIM[tipo][k]) : null; const pc = p.pc ? melhorNum(p.pc, 10, 999) : null; if (kg != null || pc != null) s[k] = [kg, pc]; };
    /* pela altura na figura: em cima é braço, no meio é tronco (só à direita), embaixo é perna */
    const ys = E.concat(D).map(p => p.y); const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const parte = (p, lado) => { const f = y1 > y0 ? (p.y - y0) / (y1 - y0) : 0; if (lado === 'L') return f < 0.5 ? 'be' : 'pe'; return f < 0.3 ? 'bd' : f > 0.7 ? 'pd' : 'tr'; };
    if (y1 - y0 < hm * 4) { /* só uma faixa lida: não dá para saber a altura; usa a ordem */
      if (E.length) { poe('be', E[0]); if (E.length > 1) poe('pe', E[E.length - 1]); }
      if (D.length) { poe('bd', D[0]); if (D.length > 2) poe('tr', D[1]); if (D.length > 1) poe('pd', D[D.length - 1]); }
    } else { E.forEach(p => { const k = parte(p, 'L'); if (!s[k]) poe(k, p); }); D.forEach(p => { const k = parte(p, 'R'); if (!s[k]) poe(k, p); }); }
    return Object.keys(s).length ? s : null;
  };
  out.yIdx = yIdx;
  if (segLin.length) {
    const g = secao(segLin.filter(l => yCorte == null || l.y < yCorte), 'g');
    const m = yCorte == null ? null : secao(segLin.filter(l => l.y > yCorte), 'm');
    if (g || m) out.seg = { g: g || {}, m: m || {} };
  }
  return out;
}
/* junta várias leituras: cada número vira um voto; números iguais em leituras diferentes se reforçam */
function mesclarBio(a, b) {
  if (!b) return a;
  const cand = {};
  [a, b].forEach((r, ir) => { for (const k in r.cand || {}) r.cand[k].forEach(x => { const l = cand[k] || (cand[k] = []); const e = l.find(y => y.v === x.v); if (e) { e.nota += 2; e.votos++; e.fmt = e.fmt || x.fmt; } else l.push({ v: x.v, nota: x.nota, votos: x.votos || 1, fmt: x.fmt }); }); });
  for (const k in cand) cand[k].sort((x, y) => y.nota - x.nota);
  const seg = { g: {}, m: {} };
  ['g', 'm'].forEach(t => ['be', 'bd', 'tr', 'pe', 'pd'].forEach(k => {
    const pa = a.seg && a.seg[t] && a.seg[t][k], pb = b.seg && b.seg[t] && b.seg[t][k]; if (!pa && !pb) return;
    seg[t][k] = [0, 1].map(j => pa && pa[j] != null ? pa[j] : pb && pb[j] != null ? pb[j] : null);
  }));
  const temSeg = Object.keys(seg.g).length || Object.keys(seg.m).length;
  return { cand, campos: {}, seg: temSeg ? seg : null, d: a.d || b.d, linhas: a.linhas, yIdx: a.yIdx || b.yIdx, soltos: (a.soltos || []).concat(b.soltos || []) };
}
/* escolhe o número de cada campo e confere com as contas que a própria balança faz:
   % de gordura × peso = massa gorda; % de água × peso = peso da água; e assim por diante.
   Se um número não bate e outra leitura dele bate, troca. Se nenhuma bate, o que for impossível
   (ex.: peso da água de 86% do peso) é recalculado pelos outros e fica marcado para conferir. */
function finalizarBio(r, ant) {
  const cand = r.cand || {}; const C = {}; const calc = []; const sus = [];
  for (const k in cand) if (cand[k].length) C[k] = cand[k][0].v;
  /* empate entre leituras igualmente boas: fica com a mais perto da avaliação anterior */
  if (ant) for (const k in cand) {
    if (calc.includes(k) || cand[k].length < 2 || ant[k] == null) continue;
    const top = cand[k].filter(x => x.nota >= cand[k][0].nota - 0.5);
    if (top.length > 1 && top.some(x => x.v === C[k])) C[k] = top.sort((a, b) => Math.abs(a.v - ant[k]) - Math.abs(b.v - ant[k]))[0].v;
  }
  const um = v => Math.round(v * 10) / 10;
  /* dígitos que o leitor costuma trocar entre si: só usados se a conta confirmar */
  const PAR = { 0: '869', 1: '74', 2: '7', 3: '859', 4: '19', 5: '693', 6: '580', 7: '12', 8: '3069', 9: '5840' };
  const trocas = v => { const s = String(v), r = []; for (let i = 0; i < s.length; i++) (PAR[s[i]] || '').split('').forEach(d => { if (d) r.push(Number(s.slice(0, i) + d + s.slice(i + 1))); }); return r; };
  const bate = (v, p, tol) => p && Math.abs(v - p) / p < tol;
  const ajusta = (k, p) => { /* troca por uma leitura que bate com a conta */
    const l = (cand[k] || []).map(x => x.v); const perto = l.find(v => bate(v, p, 0.03)); if (perto != null) { C[k] = perto; return true; }
    const tr = [].concat(...l.map(trocas)).find(v => bate(v, p, 0.012)); if (tr != null) { C[k] = tr; sus.push(k); return true; }
    return false;
  };
  const PARES = [['gord', 'massaGorda', 3, 70], ['agua', 'pesoAgua', 35, 75], ['prot', 'massaProt', 8, 25], ['musc', 'massaMusc', 20, 95]];
  /* o peso é a base de todas as contas: antes de tudo, confere com o que os outros números dizem que ele é */
  const prevPeso = [];
  if (C.magra != null && C.massaGorda != null) prevPeso.push(C.magra + C.massaGorda);
  PARES.forEach(([pc, kg]) => { if (C[pc] && C[kg] != null) prevPeso.push(C[kg] / C[pc] * 100); });
  if (prevPeso.length >= 2) {
    prevPeso.sort((a, b) => a - b); const med = prevPeso[Math.floor(prevPeso.length / 2)];
    const concordam = prevPeso.filter(v => Math.abs(v - med) / med < 0.02).length;
    if (concordam >= 2 && (C.peso == null || Math.abs(C.peso - med) / med > 0.02)) {
      const daImg = (cand.peso || []).map(x => x.v).concat(r.soltos || []).filter(v => Math.abs(v - med) / med < 0.012).sort((a, b) => Math.abs(a - med) - Math.abs(b - med))[0];
      if (daImg != null) { C.peso = daImg; if (!cand.peso || !cand.peso.some(x => x.v === daImg)) sus.push('peso'); }
      else { C.peso = Math.round(med * 10) / 10; calc.push('peso'); }
    }
  }
  if (C.peso) PARES.forEach(([pc, kg, mn, mx]) => {
    const P = C.peso;
    if (C[pc] != null && C[kg] != null) {
      if (bate(C[kg] / P * 100, C[pc], 0.04)) return;
      if (ajusta(kg, P * C[pc] / 100) || ajusta(pc, C[kg] / P * 100)) return;
      const impl = C[kg] / P * 100;
      if (impl < mn || impl > mx) { C[kg] = um(P * C[pc] / 100); calc.push(kg); }      /* o kg é que está impossível */
      else if (C[pc] < mn || C[pc] > mx) { C[pc] = um(impl); calc.push(pc); }
      else sus.push(pc, kg);
    } else if (C[pc] != null && C[kg] == null) { C[kg] = um(P * C[pc] / 100); calc.push(kg); }
    else if (C[kg] != null && C[pc] == null) { C[pc] = um(C[kg] / P * 100); calc.push(pc); }
  });
  /* 1.8: o IMC tem de bater com o peso e a altura do perfil. Só marca para conferir: a altura do perfil também pode estar errada */
  if (C.imc != null && C.peso && S.perfil && S.perfil.altura) {
    const p = C.peso / Math.pow(S.perfil.altura / 100, 2);
    if (Math.abs(C.imc - p) > Math.max(0.6, p * 0.03)) { sus.push('imc'); if (prevPeso.length < 2) sus.push('peso'); }
  }
  /* massa magra = peso − massa gorda */
  if (C.peso && C.massaGorda != null) {
    const p = C.peso - C.massaGorda;
    if (C.magra == null) { C.magra = um(p); calc.push('magra'); }
    else if (!bate(C.magra, p, 0.03) && !ajusta('magra', p)) sus.push('magra');
  }
  /* lido fora do formato da balança (ex.: "38" onde ela mostra "38.3") e só uma leitura concordou: conferir */
  for (const k in cand) { const x = cand[k].find(y => y.v === C[k]); if (x && !calc.includes(k) && (x.fmt === false || (x.nota < 3 && (x.votos || 1) < 2))) sus.push(k); } /* fora do formato da balança (ex.: inteiro onde ela mostra decimal): conferir */
  ['gord', 'subcut', 'massaGorda'].forEach(k => { if (C[k] != null && !calc.includes(k) && (cand[k] || []).some(x => x.fmt === false && Math.abs(x.v - C[k] * 10) < 0.01)) sus.push(k); });
  r.campos = C; r.calc = calc; r.suspeitos = Array.from(new Set(sus.filter(k => C[k] != null && !calc.includes(k))));
  /* segmentos: o que não faz sentido no corpo fica vazio (melhor digitar do que salvar errado) */
  if (r.seg) ['g', 'm'].forEach(t => {
    const S = r.seg[t] || {}; const kg = k => S[k] ? S[k][0] : null, pc = k => S[k] ? S[k][1] : null;
    const limpa = (k, j) => { if (S[k]) S[k][j] = null; };
    const [pmin, pmax] = t === 'g' ? [30, 999] : [50, 200];       /* % do padrão: gordura varia muito; músculo fica perto de 100 */
    for (const k in S) if (pc(k) != null && (pc(k) < pmin || pc(k) > pmax)) limpa(k, 1);
    [['be', 'bd'], ['pe', 'pd']].forEach(([a, b]) => [0, 1].forEach(j => {   /* esquerdo e direito quase iguais */
      const va = S[a] && S[a][j], vb = S[b] && S[b][j]; if (va == null || vb == null) return;
      if (Math.min(va, vb) / Math.max(va, vb) < 0.6) limpa(va < vb ? a : b, j);
    }));
    const bracos = [kg('be'), kg('bd')].filter(v => v != null);          /* o tronco tem mais que um braço */
    if (kg('tr') != null && bracos.length && kg('tr') < Math.max(...bracos) * 1.5) limpa('tr', 0);
    const pernas = [kg('pe'), kg('pd')].filter(v => v != null);          /* e a perna, mais que o braço */
    if (bracos.length && pernas.length) ['pe', 'pd'].forEach(k => { if (kg(k) != null && kg(k) < Math.min(...bracos)) limpa(k, 0); });
    for (const k in S) if (S[k][0] == null && S[k][1] == null) delete S[k];
  });
  return r;
}
/* põe o que foi lido no formulário e destaca os campos para a pessoa conferir */
function preencherBio(el, r) {
  let n = 0;
  /* reler uma avaliação já salva: limpa os números antigos para não misturar com a leitura nova */
  if (r && Object.keys(r.campos || {}).length) $$('[data-b], [data-s]', el).forEach(i => { i.value = ''; i.classList.remove('lido', 'conferir'); });
  const laranja = (r.calc || []).concat(r.suspeitos || []);
  for (const k in r.campos) { const i = $('[data-b="' + k + '"]', el); if (i) { i.value = r.campos[k]; i.classList.add('lido'); if (laranja.includes(k)) i.classList.add('conferir'); n++; } }
  if (r.seg) {
    ['g', 'm'].forEach(t => { for (const k in r.seg[t]) [0, 1].forEach(j => { const v = r.seg[t][k][j]; const i = $('[data-s="' + t + '|' + k + '|' + j + '"]', el); if (i && v != null) { i.value = v; i.classList.add('lido'); } }); });
    const dt = $('#bioSegD', el); if (dt) dt.open = true;
  }
  const dd = $('#bioD', el); if (r.d && dd && !dd.disabled) dd.value = r.d;
  return n;
}
/* ---- peso: a tendência fica em Semana; tocar numa pesagem abre a folha dela, com Excluir dentro ---- */
function telaPeso() {
  const pl = S.peso.slice().sort((a, b) => a.d < b.d ? 1 : -1);
  return grafPeso() + (pl.length ? '<h4 class="pg-tit">Pesagens <span class="mini">toque para corrigir ou excluir</span></h4><ul class="lista">' + pl.slice(0, pgVer.peso).map(x => '<li data-acao="editarPeso" data-d="' + x.d + '"><div class="txt"><div class="t">' + dataCurta(x.d) + '</div></div><div class="val">' + fmt(x.kg, 1) + ' kg</div><span class="seta">' + IC.editar + '</span></li>').join('') + '</ul>' + pgResto('peso', pl.length) : '');
}


/* ===================== RESUMO PARA IMPRIMIR (ou salvar em PDF) ===================== */
function htmlRelatorio(n) {
  const fim = hojeISO(); const ini = addDias(fim, -(n - 1));
  const lista = []; for (let i = n - 1; i >= 0; i--) lista.push(addDias(fim, -i));
  const p = S.perfil; const m = calcMetas();
  let nCom = 0, kc = 0, pr = 0, treinos = 0, minCardio = 0, aguaOk = 0, nPlano = 0; const sonos = [], corte = corteDia();
  const linhas = lista.map(iso => {
    const t = totaisDia(iso), pl = totaisPlano(iso); const md = metaDia(iso); const d = dia(iso);
    const tr = d && d.treino && d.treino.fim ? (d.treino.n || 'Treino ' + letra(d.treino.idx || 0)) : '';
    const cd = ((d && d.cardio) || []).reduce((a, x) => a + (x.min || 0), 0);
    const ag = aguaDia(iso); const sn = sonoDoDia(iso).min; const pz = S.peso.find(x => x.d === iso);
    if (diaCheio(t.kcal, corte, md) && iso !== fim && !planoPendente(iso)) { nCom++; kc += t.kcal; pr += t.p; } /* 1.8: hoje e cardápio sem resposta ficam fora da média */
    if (pl.kcal) nPlano++;
    if (tr) treinos++; minCardio += cd; if (ag >= metaAguaDia(iso)) aguaOk++; if (sn) sonos.push(sn);
    return '<tr><td>' + dataCurta(iso) + (iso === fim ? ' <span class="mini">(em andamento)</span>' : '') + '</td><td>' + (t.kcal > 0 ? fmt(t.kcal) : '–') + (pl.kcal ? '*' : '') + (md ? ' <span class="mini">/ ' + fmt(md.kcal) + '</span>' : '') + '</td><td>' + (t.kcal > 0 ? fmt(t.p) : '–') + '</td><td>' + esc(tr) + (cd ? (tr ? ' + ' : '') + 'cardio ' + cd + ' min' : '') + '</td><td>' + (ag ? fmt(ag / 1000, 1) : '–') + '</td><td>' + (sn ? hm(sn) : '–') + '</td><td>' + (pz ? fmt(pz.kg, 1) : '') + '</td></tr>';
  });
  const pesos = S.peso.filter(x => x.d >= ini && x.d <= fim).sort((a, b) => a.d < b.d ? -1 : 1);
  const cint = serieMedida('cintura').filter(x => x.d >= ini && x.d <= fim);
  const bios = S.bio.filter(x => x.d >= ini && x.d <= fim).sort((a, b) => a.d < b.d ? -1 : 1); const ub = bios[bios.length - 1];
  const item = (rot, val) => '<tr><td>' + rot + '</td><td>' + val + '</td></tr>';
  let h = '<div class="rel"><h1>Forja · resumo de ' + n + ' dias</h1><div class="sub">' + dataCurta(ini) + ' a ' + dataCurta(fim) + '</div>';
  if (p) h += '<p class="sub">' + (p.sexo === 'M' ? 'Homem' : 'Mulher') + ', ' + p.idade + ' anos, ' + p.altura + ' cm · objetivo: ' + OBJETIVOS[m ? m.objetivo : p.objetivo].toLowerCase() + (m ? ' · meta: ' + fmt(m.kcal) + ' kcal, ' + m.prot + ' g de proteína, ' + m.carb + ' g de carboidrato, ' + m.gord + ' g de gordura' + (m.manual ? ' (metas do nutricionista)' : '') : '') + '</p>';
  h += '<h3>Resumo</h3><table>' +
    item('Dias completos com alimentação registrada (sem contar hoje)', nCom + ' de ' + (n - 1)) +
    item('Calorias (média dos dias completos)', nCom ? fmt(kc / nCom) + ' kcal' : '–') +
    item('Proteína (média)', nCom ? fmt(pr / nCom) + ' g' : '–') +
    item('Treinos concluídos', String(treinos) + (minCardio ? ' · cardio ' + minCardio + ' min no total' : '')) +
    item('Dias na meta de água', aguaOk + ' de ' + n) +
    item('Sono (média)', sonos.length ? hm(sonos.reduce((a, b) => a + b, 0) / sonos.length) + ' (' + sonos.length + ' noites)' : '–') +
    item('Peso', pesos.length ? fmt(pesos[0].kg, 1) + ' kg → ' + fmt(pesos[pesos.length - 1].kg, 1) + ' kg (' + (pesos.length > 1 ? (pesos[pesos.length - 1].kg - pesos[0].kg > 0 ? '+' : '') + fmt(pesos[pesos.length - 1].kg - pesos[0].kg, 1) + ' kg, ' : '') + pesos.length + ' pesagens)' : 'sem pesagens') +
    (cint.length ? item('Cintura', fmt(cint[0].v, 1) + ' cm → ' + fmt(cint[cint.length - 1].v, 1) + ' cm') : '') +
    (ub ? item('Bioimpedância (' + dataCurta(ub.d) + ')', [ub.gord != null ? fmtN(ub.gord) + '% de gordura' : '', ub.magra != null ? 'massa magra ' + fmtN(ub.magra) + ' kg' : '', ub.massaMusc != null ? 'massa muscular ' + fmtN(ub.massaMusc) + ' kg' : '', ub.visceral != null ? 'gordura visceral ' + fmtN(ub.visceral) : ''].filter(Boolean).join(' · ') || 'registrada') : '') + '</table>';
  h += '<h3>Dia a dia</h3><div class="tab-rol"><table><thead><tr><th>Dia</th><th>kcal / meta</th><th>Prot. (g)</th><th>Treino</th><th>Água (L)</th><th>Sono</th><th>Peso</th></tr></thead><tbody>' + linhas.join('') + '</tbody></table></div>' + (nPlano ? '<p class="mini">* Dia com refeições só planejadas: elas não entram nas calorias mostradas.</p>' : '');
  h += '<p class="mini" style="margin-top:10px">Gerado pelo app Forja em ' + dataCurta(fim) + '. Valores de alimentos pela TBCA (USP) e medidas caseiras aproximadas; são estimativas e não substituem a avaliação de um profissional.</p></div>';
  return h;
}
function folhaRelatorio() {
  let n = 30;
  const fl = abrirFolha('<h2>Resumo para imprimir</h2><p class="mini" style="margin:4px 0 10px">Calorias, proteína, treinos, água, sono e peso de cada dia. No celular, escolha <b>Salvar como PDF</b> na tela de impressão para mandar por WhatsApp ou e-mail.</p><div class="chips" id="rlD"><button class="chip on" data-d="30">30 dias</button><button class="chip" data-d="14">14 dias</button><button class="chip" data-d="7">7 dias</button></div><div class="grade2" style="margin-top:12px"><button class="btn" id="rlC">Cancelar</button><button class="btn pri" id="rlO">Imprimir ou salvar PDF</button></div>', el => {
    $('#rlD', el).onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; n = Number(b.dataset.d); $$('#rlD .chip', el).forEach(c => c.classList.toggle('on', c === b)); };
    $('#rlC', el).onclick = () => fecharFolha(fl);
    $('#rlO', el).onclick = () => { fecharFolha(fl); imprimirRelatorio(n); };
  });
}
function imprimirRelatorio(n) {
  let r = document.getElementById('relatorio');
  if (!r) { r = document.createElement('div'); r.id = 'relatorio'; document.body.appendChild(r); }
  r.innerHTML = htmlRelatorio(n);
  setTimeout(() => window.print(), 80);
}

/* ===================== ações (delegação única) ===================== */
const ACOES = {
  irAba: b => irAba(b.dataset.v),
  avisos: b => folhaAvisos(b.dataset.v),
  irDia: b => { dataSel = b.dataset.d; irAba('hoje'); },
  togLista: () => { listaAberta = !listaAberta; render(); },
  abrirRef: b => { const k = b.dataset.ref; if (k) refToque[dataSel + k] = true; irAba('dieta'); const c = k && $('.ref.aberta [data-ref="' + k + '"]'); if (c) window.scrollTo(0, Math.max(0, c.getBoundingClientRect().top + window.scrollY - 90)); },
  registrarRef: b => folhaRegistrar(b.dataset.ref),
  togRefAberta: b => { const k = b.dataset.ref; refToque[dataSel + k] = !refAberta(dataSel, k); render(); },
  maisDieta: () => folhaMaisDieta(),
  iniciarTreinoHoje: () => { subTreino = 'hoje'; aba = 'treino'; pularRolagem = true; ACOES.iniciarTreino(); window.scrollTo(0, 0); },
  /* 1.10: treino que ficou sem Concluir: abre no dia dele e, depois de concluído, volta para hoje */
  abrirAberto: b => { dataSel = b.dataset.d; subTreino = 'hoje'; irAba('treino'); if (treinoVivo((dia(dataSel) || {}).treino)) ultimoHoje = dataSel; }, /* ainda treinando: virarDia leva para hoje quando concluir ou sair da aba */
  concluirAberto: async b => {
    const iso = b.dataset.d; ACOES.abrirAberto(b); await ACOES.concluirTreino();
    const t = (dia(iso) || {}).treino; if ((!t || t.fim) && dataSel === iso) { dataSel = ultimoHoje = hojeISO(); render(); }
  },
  irProgresso: b => { subProg = (b && b.dataset.v) || 'semana'; irAba('progresso'); },
  subProg: b => { subProg = b.dataset.v; pularRolagem = true; render(); window.scrollTo(0, 0); },
  addRefeicaoAgora: () => folhaBusca(refeicaoAgora(), true),
  guiaFora: () => { S.cfg.guia = false; salvar(); render(); toast('Certo. Os botões para montar continuam em Hoje.', () => { S.cfg.guia = true; salvar(); render(); }); },
  folhaAgua: b => { if (b && b.dataset.v === 'hoje') dataSel = hojeISO(); folhaAgua(); },
  folhaSono: b => { if (b && b.dataset.v === 'hoje') dataSel = hojeISO(); folhaSonoDia(); },
  listaCompras: () => folhaCompras(),
  gastoReal: () => folhaMeta('real'),
  relatorio: () => folhaRelatorio(),
  cmpPose: b => { cmp = { pose: b.dataset.v, a: null, b: null, modo: cmp.modo }; render(); },
  cmpModo: b => { cmp.modo = b.dataset.v; render(); },
  cmpTrocar: b => folhaEscolherCmp(b.dataset.a, b.dataset.b),
  cmpCompartilhar: b => compartilharComparacao(b.dataset.a, b.dataset.b),
  novaSessaoFotos: () => folhaSessaoFotos(null),
  editarSessao: b => folhaSessaoFotos(b.dataset.d),
  verFoto: b => folhaVerFoto(b.dataset.id),
  exportarFotos: () => exportarFotos(),
  importarFotos: () => $('#arqFotos').click(),
  novasMedidas: () => folhaMedidas(null),
  editarMedidas: b => folhaMedidas(b.dataset.d),
  editarPeso: b => folhaPeso(b.dataset.d),
  /* abre uma parte de Corpo e fecha a outra; o título tocado fica no mesmo lugar da tela */
  pgParte: b => { const v = b.dataset.v, y = b.getBoundingClientRect().top; corpoAberta = corpoAberta === v ? '' : v; pularRolagem = true; render(); const c = $('#main [data-acao="pgParte"][data-v="' + v + '"]'); if (c) window.scrollBy(0, c.getBoundingClientRect().top - y); },
  pgMais: b => { pgVer[b.dataset.v] += 30; render(); },
  medSel: b => { medSel = b.dataset.v; render(); },
  irTreinoPlano: () => { subTreino = 'plano'; irAba('treino'); },
  irTreinoHoje: () => { subTreino = 'hoje'; irAba('treino'); },
  agua: b => {
    const iso = dataSel; if (iso > hojeISO()) { toast('Esse dia ainda não chegou.'); return; }
    const reg = { ml: Number(b.dataset.v), h: horaAgora() }; dia(iso, true).agua.push(reg); salvar(); render();
    const ag = aguaDia(iso), mt = metaAguaDia(iso);
    toast(ag >= mt ? 'Meta de água batida! 💧' : '+' + b.dataset.v + ' ml' + (iso === hojeISO() ? '' : iso === addDias(hojeISO(), -1) ? ' ontem' : ' em ' + dataCurta(iso)) + ' · faltam ' + fmt((mt - ag) / 1000, 2) + ' L',
      () => { const l = (dia(iso) || { agua: [] }).agua, i = l.indexOf(reg); if (i < 0) return; l.splice(i, 1); salvar(); render(); toast('Desfeito.'); });
  },
  dormir: () => { const q = S.sonoAberto = dtLocal(new Date()); salvar(); render(); toast('Boa noite! Toque em "Acordei" ao levantar.', () => { if (S.sonoAberto === q) { ACOES.cancDormir(); toast('Desfeito.'); } }); },
  cancDormir: () => { S.sonoAberto = null; salvar(); render(); },
  acordei: () => {
    const ini = S.sonoAberto, fim = dtLocal(new Date()); const m = minutosEntre(ini, fim);
    if (m < 10) { S.sonoAberto = null; salvar(); render(); toast('Menos de 10 minutos: não registrei.'); return; }
    const s = { id: 'S' + Date.now(), ini, fim, q: 0, nota: '' }, rep = sonoRepetido(ini, fim);
    /* 1.8: esqueceu de tocar em Acordei, ou já registrou esse sono à mão: nada é gravado antes de a pessoa conferir */
    if (m > SONO_MAX) { folhaSono(s, 'Faz ' + hm(m) + ' que você tocou em Dormir. Acerte a hora em que dormiu e a em que acordou, e salve.'); return; }
    if (rep) { folhaSono(s, 'Você já registrou um sono das ' + rep.ini.slice(11) + ' às ' + rep.fim.slice(11) + '. Se for o mesmo, toque em Descartar.'); return; }
    S.sonoAberto = null; S.sono.push(s); salvar(); dataSel = fim.slice(0, 10); render(); folhaSono(s);
  },
  novoPeso: b => folhaPeso(b && b.dataset.d),
  remPeso: async b => { if (await confirmar('Excluir o peso de ' + dataCurta(b.dataset.d) + '?', 'Excluir', true)) { S.peso = S.peso.filter(x => x.d !== b.dataset.d); if (S.perfil && pesoAtual()) S.perfil.peso = pesoAtual(); salvar(); render(); } },
  editarPerfil: () => { const b = !S.perfil && bioOrdenada().pop(); if (b) folhaPerfil(perfilDaBio(b), true); else folhaPerfil(); }, /* fechou o perfil depois da bioimpedância: os números dela continuam vindo preenchidos */
  metasManuais: () => folhaMetasManuais(),
  editarEstilo: () => { if (!S.perfil) { toast('Configure o perfil primeiro.'); return; } folhaEstilo(); },
  refeicoesDia: () => folhaRefeicoes(),
  tamanhoCopo: () => folhaCopo(),
  editarPlantao: () => folhaPlantao(),
  togPlantaoDia: () => { const atual = ehPlantao(dataSel); const regra = (() => { const o = S.plantaoDias[dataSel]; delete S.plantaoDias[dataSel]; const r = ehPlantao(dataSel); if (o != null) S.plantaoDias[dataSel] = o; return r; })(); if (!atual === regra) delete S.plantaoDias[dataSel]; else S.plantaoDias[dataSel] = !atual; salvar(); render(); toast(rotuloDia(dataSel) + ': ' + (!atual ? 'plantão' : 'folga') + '.'); },
  aplicarAjuste: b => { const volta = guardaAjuste(); S.perfil.ajusteKcal = ajusteVale(contaGasto()) + Number(b.dataset.v); S.perfil.ajusteConta = contaGasto(); S.perfil.ajusteEm = hojeISO(); salvar(); render(); toast('Meta ajustada. A próxima sugestão vem daqui a 2 semanas.', volta); },
  tirarAjuste: () => { const volta = guardaAjuste(); S.perfil.ajusteKcal = 0; S.perfil.ajusteConta = null; S.perfil.ajusteEm = hojeISO(); salvar(); render(); toast('Ajuste tirado. Meta: ' + fmt(calcMetas().kcal) + ' kcal.', volta); }, /* com a data de hoje a mesma sugestão não volta na hora */
  seguiDia: b => { const iso = b.dataset.d || dataSel, volta = guardaDia(iso); responderDia(iso, true); salvar(); render(); toast(rotuloDia(iso) + ': tudo marcado como comido.', volta); },
  naoSegui: b => { const iso = b.dataset.d || dataSel, volta = guardaDia(iso); responderDia(iso, false); salvar(); render(); toast('Certo, não entra nas contas. Se quiser, anote na Dieta o que comeu nesse dia.', volta); },
  fonteMeta: () => folhaMeta(),
  contaGasto: () => folhaMeta('perfil'),
  usarConta: b => { S.cfg.contaGasto = b.dataset.v === 'nova' ? 'nova' : 'antiga'; salvar(); render(); const m = calcMetas(); toast('Conta ' + contaGasto() + ' do gasto em uso.' + (m ? ' Meta: ' + fmt(m.kcal) + ' kcal.' : '')); },
  togRef: b => { const k = b.dataset.v, campo = campoRefeicoes(); const l = S.cfg[campo]; if (l.includes(k)) { if (l.length <= 2) { toast('Mínimo de 2 refeições.'); return; } S.cfg[campo] = l.filter(x => x !== k); } else S.cfg[campo] = l.concat(k); salvar(); render(); },
  addAlim: b => { if (aba === 'dieta') refToque[dataSel + b.dataset.ref] = true; folhaBusca(b.dataset.ref); }, /* 1.9: a refeição em que a pessoa está mexendo não se recolhe sozinha */
  editItem: b => { const d = dia(dataSel); const it = d.ref[b.dataset.ref][Number(b.dataset.i)]; if (it.q) { folhaRapido(b.dataset.ref, Number(b.dataset.i)); return; } folhaQuantidade(b.dataset.ref, it.f, Number(b.dataset.i)); },
  trocarItem: b => {
    const iso = dataSel, k = b.dataset.ref, l = dia(iso).ref[k], it = l[Number(b.dataset.i)]; refToque[iso + k] = true;
    folhaBusca(k, false, { troca: nomeItem(it), ok: 'Trocar', fora: it, ja: iso > hojeISO() ? undefined : comido(it) || jaRespondida(iso, k), entrega: (n, ja) => {
      const volta = guardaDia(iso), x = trocado(it, n);
      corrige(iso, k, () => { const i = l.indexOf(it); if (i < 0) return; l[i] = x; if (ja) marcarItem(x); else { x.ok = false; ['nao', 'rep'].forEach(c => { if (it[c]) x[c] = it[c]; }); } });
      salvar(); render(); toast('Trocado por ' + nomeItem(x) + '.', volta);
    } });
  },
  gerarCardapio: () => folhaCardapio(),
  menuRef: b => folhaMenuRef(b.dataset.ref),
  okItem: b => { refToque[dataSel + b.dataset.ref] = true; const it = dia(dataSel).ref[b.dataset.ref][Number(b.dataset.i)]; if (!comido(it) && dataSel > hojeISO()) { toast('Este dia ainda não chegou.'); return; } corrige(dataSel, b.dataset.ref, () => { if (comido(it)) it.ok = false; else marcarItem(it); }); salvar(); render(); },
  okRef: b => {
    const iso = dataSel, volta = guardaDia(iso), l = dia(iso).ref[b.dataset.ref]; const todos = l.every(comido);
    if (!todos && iso > hojeISO()) { toast('Este dia ainda não chegou.'); return; }
    corrige(iso, b.dataset.ref, () => l.forEach(it => { if (todos) it.ok = false; else marcarComido(it); })); if (todos) refToque[iso + b.dataset.ref] = true; else delete refToque[iso + b.dataset.ref]; salvar(); render();
    toast(todos ? REFEICOES[b.dataset.ref] + ': desmarcado.' : REFEICOES[b.dataset.ref] + gen(b.dataset.ref, ' feito', ' feita') + '. Se não comeu algum alimento, abra a refeição e toque no ✓ dele.', volta);
  },
  naoComi: b => { const volta = guardaDia(dataSel); dia(dataSel).ref[b.dataset.ref].forEach(it => { if (!comido(it)) it.nao = true; }); delete refToque[dataSel + b.dataset.ref]; salvar(); render(); toast('Marcado como não comido.' + (dataSel === hojeISO() ? ' Se fizer falta, a próxima refeição mostra o que repor.' : ''), volta); },
  reporAdd: b => {
    const r = reposicoes(dataSel).find(x => x.de === b.dataset.de && x.para === b.dataset.para); if (!r) return;
    const volta = guardaDia(dataSel), d = dia(dataSel, true); const dest = d.ref[r.para] = d.ref[r.para] || [], n = r.linhas.length;
    r.linhas.forEach(x => { x.item.rep = 'repor'; dest.push({ f: x.f, g: x.g, ok: false, repDe: r.de }); });
    salvar(); render(); toast(n + (n === 1 ? ' alimento' : ' alimentos') + gen(r.para, ' no ', ' na ') + REFEICOES[r.para].toLowerCase() + '. Marque ✓ quando comer.', volta);
  },
  reporIgnorar: b => { const l = dia(dataSel).ref[b.dataset.de]; l.forEach(it => { if (faltou(it, l)) it.rep = 'ignorar'; }); salvar(); render(); },
  gerirModelos: () => folhaModelos(null),
  novoAlimento: () => folhaNovoAlimento(),
  copiarOntem: async () => {
    let orig = null; for (let i = 1; i <= 14; i++) { const dd = dia(addDias(dataSel, -i)); if (dd && Object.keys(dd.ref).some(k => dd.ref[k].length)) { orig = addDias(dataSel, -i); break; } }
    if (!orig) { toast('Nenhum dia com refeições nos últimos 14 dias.'); return; }
    const d = dia(dataSel, true); const tem = Object.keys(d.ref).some(k => d.ref[k].length);
    const resta = temRespondida(dataSel), sai = !resta || refsPendentes(dataSel).length > 0;
    if (tem && !(await confirmar((!resta ? 'Substituir as refeições deste dia pelas de ' : sai ? 'Trocar o que falta comer hoje pelas refeições de ' : 'Copiar para o resto do dia as refeições de ') + rotuloDia(orig).toLowerCase() + '?' + (resta ? ' O que você já respondeu fica como está.' : ''), sai ? 'Substituir' : 'Copiar'))) return;
    /* o que entrou como reposição não vem junto: na cópia, o alimento que faltou volta para a refeição dele */
    const de = S.dias[orig].ref, plano = {}; for (const k in de) plano[k] = de[k].filter(it => !(it.repDe && (de[it.repDe] || []).some(x => x.rep === 'repor')));
    const volta = guardaDia(dataSel); trocarPlano(dataSel, plano); salvar(); render(); toast('Copiado de ' + rotuloDia(orig).toLowerCase() + ' como planejado. Marque ✓ quando comer.', volta);
  },
  limparDia: async () => { const iso = dataSel; if (await confirmar('Apagar todas as refeições deste dia?', 'Apagar', true)) { const volta = guardaDia(iso), d = dia(iso); if (d) d.ref = {}; salvar(); render(); toast('Refeições apagadas.', volta); } },
  subTreino: b => { subTreino = b.dataset.v; if (subTreino !== 'plano') rascunho = null; pularRolagem = true; render(); window.scrollTo(0, 0); },
  rFreq: b => { const v = b.dataset.v, T = S.treino; if (v === rascunho.freq) return; rascunho.freq = v; if (!FREQS[v].alt) rascunho.dias = (T && T.freq === v ? T.dias : FREQS[v].dias).slice(); rascunho.div = divRasc(); render(); },
  rDia: b => { const v = Number(b.dataset.v); const l = rascunho.dias; rascunho.dias = l.includes(v) ? l.filter(x => x !== v) : l.concat(v).sort(); render(); },
  rDiv: b => { rascunho.div = b.dataset.v; render(); },
  rObj: b => { rascunho.obj = b.dataset.v; render(); },
  rPreset: b => { rascunho.equip = PRESETS_EQUIP[b.dataset.v].slice(); render(); },
  rEquip: b => { const v = b.dataset.v; const l = rascunho.equip; rascunho.equip = l.includes(v) ? l.filter(x => x !== v) : l.concat(v); if (!rascunho.equip.includes('Nenhum')) rascunho.equip.push('Nenhum'); render(); },
  rModo: b => { rascunho.modo = b.dataset.v; render(); },
  rPlantao: () => { rascunho.evitarPlantao = !rascunho.evitarPlantao; render(); },
  rAv: () => { rascunho.av = !rascunho.av; render(); },
  rFoco: b => { const antes = enfDoFoco(rascunho.foco); rascunho.foco = alternarFoco(rascunho.foco || [], b.dataset.v); if (enfDoFoco(rascunho.foco) !== antes) rascunho.div = divRasc(); render(); },
  editarFoco: () => folhaFoco(),
  refazerFoco: async () => { const T = S.treino, f = T.foco || [], d = divDoFoco(T.freq, f, T.div); if (!(await confirmar('Refazer a semana como ' + DIVISOES[d].nome + '? Os exercícios que você trocou à mão se perdem; o histórico de cargas continua.', 'Refazer'))) return; const volta = guardaPlano(); refazerSemana(f, d); salvar(); render(); toast('Semana refeita: ' + DIVISOES[d].nome + '.', volta); },
  cancRasc: () => { rascunho = null; pularRolagem = true; render(); window.scrollTo(0, 0); },
  criarPlano: () => {
    const r = rascunho, T = S.treino, alt = !!FREQS[r.freq].alt; if (!alt && !r.dias.length) { toast('Marque pelo menos um dia.'); return; }
    const volta = T && guardaPlano(), fim = msg => { rascunho = null; pularRolagem = true; if (msg) salvar(); render(); window.scrollTo(0, 0); if (msg) toast(msg, volta); };
    if (!montaDeNovo(r)) {
      if (r.freq === T.freq && mesmos(alt ? [] : r.dias, T.dias) && r.modo === (T.modo || 'calendario') && !!r.evitarPlantao === !!T.evitarPlantao) return fim('');
      mudarDias(r); return fim('Plano salvo, com os mesmos exercícios.');
    }
    const inicio = inicioPlano(r); guardarAbertos(true);
    S.treino = { id: 'P' + Date.now(), freq: r.freq, div: r.div, dias: alt ? [] : r.dias.slice(), obj: r.obj, equip: r.equip.slice(), modo: r.modo, evitarPlantao: !!r.evitarPlantao, foco: (r.foco || []).slice(), enf: enfDoFoco(r.foco), giro: r.giro || 0, inicio, seq: [] };
    montarExercicios(S.treino); const seq = S.treino.seq;
    fim('Treino criado: ' + seq.length + ' treinos (' + seq.map((_, i) => letra(i)).join('') + ')' + (S.treino.foco.length ? ', foco em ' + nomesFoco(S.treino.foco) : '') + '.');
  },
  editarPlano: () => { rascunho = rascunhoDe(S.treino); pularRolagem = true; render(); window.scrollTo(0, 0); },
  togTreino: b => { trAberto = { id: S.treino.id, i: b.dataset.aberto === 'true' ? null : Number(b.dataset.i) }; renderNoLugar(b, '.ref-cab[data-i="' + b.dataset.i + '"]'); },
  regerarPlano: async () => {
    const r = await escolher('Trocar todos os exercícios do plano? As trocas, séries e nomes que você ajustou se perdem. O histórico de cargas continua.', [['outros', 'Outros exercícios para os mesmos músculos', 'pri'], ['original', 'A lista original do app', ''], ['', 'Cancelar', 'fant']]);
    if (!r) return; const T = S.treino, volta = guardaPlano(); guardarAbertos(false); T.giro = r === 'outros' ? (T.giro || 0) + 1 : 0;
    montarExercicios(T); salvar(); render(); toast(r === 'outros' ? 'Exercícios trocados.' : 'Voltou à lista original.', volta);
  },
  renomearDia: b => { const i = Number(b.dataset.i); const t = S.treino.seq[i]; const fl = abrirFolha('<h3 style="margin-bottom:10px">Nome do treino ' + letra(i) + '</h3><label class="campo"><span>Nome</span><input type="text" id="rnN" value="' + esc(t.n) + '"></label><div class="grade2"><button class="btn" id="rnC">Cancelar</button><button class="btn pri" id="rnO">Salvar</button></div>', el => { $('#rnC', el).onclick = () => fecharFolha(fl); $('#rnO', el).onclick = () => { t.n = $('#rnN', el).value.trim() || t.n; salvar(); fecharFolha(fl); render(); }; }); },
  maisEx: b => folhaPresc(Number(b.dataset.i), Number(b.dataset.j)),
  trocarEx: b => { const i = Number(b.dataset.i), j = Number(b.dataset.j); const p = S.treino.seq[i].ex[j]; const e = EXS.get(p.id); folhaEscolherEx(e && e.grupo, n => { if (repetido(i, n.id, j)) return; const volta = guardaPlano(); S.treino.seq[i].ex[j] = Object.assign({ id: n.id }, prescrever(n, S.treino.obj)); salvar(); render(); toast('Trocado por ' + n.nome + '.', volta); }); },
  addEx: b => { const i = Number(b.dataset.i); folhaEscolherEx('', n => { if (repetido(i, n.id, -1)) return; S.treino.seq[i].ex.push(Object.assign({ id: n.id }, prescrever(n, S.treino.obj))); salvar(); render(); }); },
  verEx: b => folhaVerEx(b.dataset.id),
  graficoEx: b => folhaGraficoEx(b.dataset.id),
  escolherTreino: () => folhaEscolherTreino(),
  iniciarTreino: () => { exToque = null; const t = registroTreino(true); t.ini = t.ini || Date.now(); salvar(); render(); const h = dataSel === hojeISO(); if (h) telaAcesa(true); toast(h ? 'Bom treino! O ✓ de cada série aceita a carga sugerida e marca o descanso. A tela fica acesa.' : 'Marque ✓ no que você fez e toque em Concluir treino.'); },
  /* só com o treino rodando. Pergunta se já há série marcada; nos dois casos dá para desfazer */
  cancelarTreino: async () => {
    const iso = dataSel, d = dia(iso), t = d && d.treino; if (!t) return; const n = [].concat(...Object.values(t.s)).filter(x => x.ok).length;
    if (n && !(await escolher('Cancelar o treino apaga ' + (n === 1 ? 'a série marcada' : 'as ' + n + ' séries marcadas') + ' nele. Cancelar mesmo assim?', [['', 'Voltar ao treino', ''], ['1', 'Cancelar treino', 'perigo']], true))) return;
    d.treino = null; exToque = null; pararDescanso(); if (querTela && !treinoEmAndamento()) telaAcesa(false); salvar(); render();
    toast('Treino cancelado.', () => { dia(iso, true).treino = t; if (iso === hojeISO()) telaAcesa(true); salvar(); render(); });
  },
  preencherCargas: () => {
    const reg0 = registroTreino(false); const idx = reg0 ? reg0.idx : treinoDoDia(dataSel).idx;
    const T = treinoDia(idx, reg0); const t = registroTreino(true); let n = 0;
    T.ex.forEach(p => {
      const e = EXS.get(p.id); const ult = ultimaSerie(p.id, dataSel); if (!e || !ult) return;
      const pr = progressao(p, e, ult); t.s[p.id] = t.s[p.id] || [];
      for (let k = 0; k < p.s; k++) {
        while (t.s[p.id].length <= k) t.s[p.id].push({});
        const x = t.s[p.id][k]; if (x.ok) continue;
        const vazia = x.kg == null && x.r == null;
        const sg = sugestaoSerie(p, ult, pr, k);
        if (x.kg == null && sg.kg !== '' && num(String(sg.kg)) != null) { x.kg = num(String(sg.kg)); n++; }
        if (x.r == null && sg.r !== '' && num(String(sg.r)) != null) { x.r = num(String(sg.r)); n++; }
        if (vazia && (x.kg != null || x.r != null)) x.sug = 1; /* 1.8: até o ✓ é só sugestão: não vira recorde nem "última vez" */
      }
    });
    salvar(); render(); toast(n ? 'Preenchido com a última vez (e a subida de carga sugerida). Mude o que for diferente e marque ✓ no que fizer.' : 'Nada para preencher.');
  },
  togEx: b => { const id = b.dataset.id, aberto = b.closest('.exc').classList.contains('aberta'); exToque = { d: dataSel, id: aberto ? null : id }; renderNoLugar(b, '.ref-cab[data-id="' + CSS.escape(id) + '"]'); },
  concluirTreino: async () => {
    const t = registroTreino(true), agora = Date.now();
    /* carga sugerida de um exercício que saiu do treino: não aparece na tela e não vira série feita */
    const vis = treinoDia(t.idx, t).ex.map(p => p.id); for (const id in t.s) if (!vis.includes(id) && !t.s[id].some(x => x.ok)) delete t.s[id];
    /* 1.8: números que o app preencheu e ficaram sem ✓ só entram no histórico se a pessoa disser que fez */
    const soltas = [].concat(...Object.values(t.s)).filter(x => !x.ok && (x.kg != null || x.r != null));
    if (soltas.length) {
      const r = await escolher(soltas.length === 1 ? 'Uma série com números ficou sem ✓. Você fez essa série?' : soltas.length + ' séries com números ficaram sem ✓. Você fez essas séries?', [['sim', 'Sim, fiz', 'pri'], ['nao', 'Não fiz: tirar do registro', ''], ['', 'Voltar ao treino', 'fant']]);
      if (!r) return;
      soltas.forEach(x => { delete x.sug; if (r === 'sim') x.ok = true; else { delete x.kg; delete x.r; } });
    }
    /* iniciou por engano e concluiu: não vira treino feito sem a pessoa dizer que fez. Há quem treine sem marcar nada */
    if (!Object.values(t.s).some(l => l.some(x => x.ok))) {
      const r = await escolher('Nenhuma série foi marcada. Você fez este treino?', [['sim', 'Sim, fiz o treino', 'pri'], ['nao', 'Não fiz: cancelar o treino', ''], ['', 'Voltar ao treino', 'fant']]);
      if (r === 'nao') return ACOES.cancelarTreino();
      if (!r) { salvar(); render(); return; }
    }
    t.fim = agora;
    /* 1.8: esqueceu de concluir? O treino termina 5 min depois da última série marcada */
    if (t.ini && t.ultOk > t.ini && agora - t.ultOk > 20 * 60000) t.fim = t.ultOk + 5 * 60000;
    let min = (t.fim - (t.ini || t.fim)) / 60000;
    if (min < 5 || min > 240) { let ns = 0; for (const k in t.s) ns += t.s[k].filter(x => x.ok).length; min = Math.max(20, ns * 2.5); t.ini = t.fim - min * 60000; if (t.ultOk) t.ultOk = t.fim; }
    const kg = pesoAtual() || 75; const met = S.treino.seq[t.idx] && S.treino.seq[t.idx].leve ? 3.0 : OBJ_TREINO[S.treino.obj].met;
    t.kcal = Math.round(met * kg * min / 60);
    congelarTreino(t);
    exToque = null; salvar(); pararDescanso(); if (querTela) telaAcesa(false); render(); toast('Treino concluído: ' + hm(min) + ' · ~' + t.kcal + ' kcal.');
  },
  /* a lista congelada continua valendo. 1.8: o relógio volta de onde parou: corrigir uma carga à noite não dobra a duração nem as calorias */
  reabrirTreino: () => {
    const t = registroTreino(false); if (!t) return;
    if (t.fim && t.ini) { t.ini += Date.now() - t.fim; t.ultOk = Date.now(); }
    delete t.fim; delete t.kcal; salvar(); render();
  },
  okSerie: b => {
    if (dataSel > hojeISO()) { toast('Este dia ainda não chegou.'); return; }
    const t = registroTreino(true); const id = b.dataset.id, s = Number(b.dataset.s), novo = !t.ini;
    t.s[id] = t.s[id] || []; while (t.s[id].length <= s) t.s[id].push({});
    const reg = t.s[id][s];
    const ins = $$('input[data-serie^="' + CSS.escape(id) + '|' + s + '|"]');
    ins.forEach(i => { const campo = i.dataset.serie.split('|')[2]; const v = num(i.value !== '' ? i.value : i.placeholder); if (v != null && reg[campo] == null) reg[campo] = v; });
    delete reg.sug; reg.ok = !reg.ok; if (!t.ini) t.ini = Date.now(); if (reg.ok) t.ultOk = Date.now();
    salvar();
    b.classList.toggle('on', reg.ok);
    ins.forEach(i => { const campo = i.dataset.serie.split('|')[2]; if (reg[campo] != null) i.value = reg[campo]; });
    /* o primeiro ✓ também inicia o treino: a tela troca Iniciar por Concluir sem tirar as séries do lugar */
    if (novo) { if (dataSel === hojeISO()) telaAcesa(true); renderNoLugar(b, '.ok-btn[data-id="' + CSS.escape(id) + '"][data-s="' + s + '"]'); }
    if (reg.ok && Number(b.dataset.d) > 0) iniciarDescanso(Number(b.dataset.d)); /* descanso 0 = sem cronômetro */
    const pct = $('#trPct'); if (pct) pct.style.width = numerosTreino(treinoDia(t.idx, t).ex.filter(p => EXS.has(p.id)), t).pct + '%';
    /* exercício completo: recolhe para a tela não ficar enorme. Conta também a série pedida em "+ série" */
    const total = Math.max(Number(b.dataset.total || 99), t.s[id].length), feitas = t.s[id].filter(x => x.ok).length;
    if (reg.ok && feitas >= total) { exToque = null; setTimeout(render, 350); }
    else if (!reg.ok && feitas + 1 >= total) { exToque = { d: dataSel, id }; render(); }
  },
  maisSerie: b => { const t = registroTreino(true); const id = b.dataset.id; t.s[id] = t.s[id] || []; while (t.s[id].length < Number(b.dataset.n) + 1) t.s[id].push({}); exToque = { d: dataSel, id }; salvar(); render(); },
  addExDia: () => folhaEscolherEx('', n => {
    const t0 = registroTreino(false), idx = t0 ? t0.idx : treinoDoDia(dataSel).idx || 0;
    if (treinoDia(idx, t0).ex.some(p => p.id === n.id)) { exToque = { d: dataSel, id: n.id }; render(); toast('Já está no treino ' + (dataSel === hojeISO() ? 'de hoje.' : 'deste dia.')); return; }
    const t = registroTreino(true); t.extra = (t.extra || []).concat(n.id); salvar(); render();
  }),
  remExtra: b => { const t = registroTreino(false); if (!t) return; const id = b.dataset.id; t.extra = (t.extra || []).filter(x => x !== id); if (t.ex) t.ex = t.ex.filter(x => x.id !== id); delete t.s[id]; salvar(); render(); },
  registrarCardio: () => folhaRegistrarCardio(),
  remCardio: b => { const iso = dataSel, i = Number(b.dataset.i), x = dia(iso).cardio.splice(i, 1)[0]; salvar(); render(); toast('Cardio apagado.', () => { dia(iso, true).cardio.splice(i, 0, x); salvar(); render(); }); },
  editarCardio: () => folhaPlanoCardio(),
  remPlanoCardio: async () => { if (await confirmar('Remover o plano de cardio?', 'Remover', true)) { S.cardio = null; salvar(); render(); } },
  cronHiit: b => folhaHiit(b.dataset.tipo),
  exportar: () => {
    S.cfg.ultimoBackup = hojeISO(); S.cfg.backupAdiado = null; /* antes de montar o arquivo: a cópia leva a própria data */
    const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'forja-copia-' + hojeISO() + '.json'; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    salvar(); render(); toast('Cópia gerada. Guarde o arquivo no Drive ou mande para você mesmo.' + (S.fotos.length ? ' As fotos vão em outro arquivo: Progresso › Fotos.' : ''));
  },
  importar: () => $('#arqImport').click(),
  jaUsava: async () => { if (await confirmar('Os dados de outro aparelho, navegador ou endereço não vêm sozinhos. Lá, abra a aba Eu e toque em Exportar. Depois, escolha aqui o arquivo que ele gerou.', 'Escolher arquivo')) ACOES.importar(); },
  novaBio: () => folhaBio(null),
  bioImagem: () => { folhaBio(null); const i = $('.fundo #bioArq'); if (i) i.click(); },
  editarBio: b => folhaBio(b.dataset.d),
  bioSel: b => { bioSel = b.dataset.v; render(); },
  togEconomico: () => { S.cfg.economico = !economico(); salvar(); render(); toast(economico() ? 'Dieta econômica ligada: o cardápio passa a usar alimentos baratos.' : 'Dieta econômica desligada.'); },
  togSemSal: () => { S.cfg.semSal = !S.cfg.semSal; salvar(); render(); toast(S.cfg.semSal ? 'Sódio dos preparos agora sem sal.' : 'Sódio dos preparos agora com sal.'); },
  baixarCopia: b => { const t = lerCopia(b.dataset.v); if (!t) { toast('A cópia não está mais neste aparelho.'); return; } baixarTexto(t, COPIAS[b.dataset.v][2]); toast('Cópia baixada. Guarde o arquivo.'); },
  verNovidades: () => { delete S.cfg.novidades; salvar(); render(); },
  apagarIlegivel: async () => {
    if (!await confirmar('Apagar deste aparelho os dados que não abriram? Baixe o arquivo antes, se ainda quiser tentar recuperar.', 'Apagar', true)) return;
    try { localStorage.removeItem(KEY_ILEGIVEL); } catch (e) { } textoIlegivel = null; render();
  },
  desfazerImport: async () => {
    if (!await confirmar('Voltar aos dados de antes da importação? O que você anotou depois dela se perde.', 'Desfazer', true)) return;
    const t = lerCopia('imp'); if (!t) { toast('A cópia não está mais neste aparelho.'); return; }
    try { S = migrar(JSON.parse(t)); } catch (e) { toast('Não consegui abrir a cópia: nada foi alterado.'); return; }
    localStorage.removeItem(KEY_ANTES_IMPORT); rascunho = null; salvar(); render(); toast('Importação desfeita.');
  },
  adiarBackup: () => { S.cfg.backupAdiado = hojeISO(); salvar(); render(); },
  adiarFoto: () => { S.cfg.fotoAdiada = hojeISO(); salvar(); render(); toast('Certo, lembro de novo em 30 dias.'); },
  apagarTudo: async () => {
    if (!(await confirmar('Apagar TODOS os dados do app (perfil, treinos, refeições, água, sono, peso, medidas e fotos)?', 'Continuar', true))) return;
    /* a cópia não leva as fotos: quem segue o conselho de exportar antes não pode perdê-las sem saber */
    if (S.fotos.length) {
      const r = await escolher('Tem certeza? Isso não pode ser desfeito. A cópia de segurança não leva as fotos: elas saem em outro arquivo.', [['fotos', 'Exportar as fotos antes', 'pri'], ['1', 'Apagar tudo', 'perigo'], ['', 'Cancelar', 'fant']]);
      if (r === 'fotos') exportarFotos(); if (r !== '1') return;
    } else if (!(await confirmar('Tem certeza? Isso não pode ser desfeito. Exporte uma cópia antes, se quiser.', 'Apagar tudo', true))) return;
    [KEY].concat(Object.values(COPIAS).map(c => c[0])).forEach(k => localStorage.removeItem(k)); textoAntes = textoIlegivel = ultimoTxt = null; erroSalvar = false; _metas = null; S = padrao(); rascunho = null; dataSel = hojeISO(); const fotosOk = await fotoLimpar().then(() => true, () => false); _urls.clear(); render(); toast(fotosOk ? 'Dados apagados.' : 'Dados apagados, menos as fotos: o aparelho recusou. Toque em Apagar todos os dados outra vez.');
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-acao]'); if (!b || !ACOES[b.dataset.acao]) return;
  if (b.closest('.fundo')) return; /* folhas tratam os próprios botões */
  ACOES[b.dataset.acao](b, e);
});
document.addEventListener('input', e => {
  if (e.target.id !== 'dslR') return; const v = e.target.value;
  const t = $('#dslTopo'), l = $('#dslLinha'); if (t) t.style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)'; if (l) l.style.left = v + '%';
});
/* séries: salvar ao sair do campo, sem redesenhar (não perde o foco) */
document.addEventListener('change', e => {
  const i = e.target.closest('input[data-serie]');
  if (i) {
    const [id, s, campo] = i.dataset.serie.split('|'); const t = registroTreino(true);
    t.s[id] = t.s[id] || []; while (t.s[id].length <= Number(s)) t.s[id].push({});
    t.s[id][Number(s)][campo] = num(i.value); delete t.s[id][Number(s)].sug; salvar(); return;
  }
  if (e.target.id === 'arqFotos') {
    const f = e.target.files[0]; if (!f) return; e.target.value = '';
    const rd = new FileReader();
    rd.onload = async () => { let o; try { o = JSON.parse(rd.result); } catch (er) { toast('Arquivo inválido.'); return; } if (!o || o.tipo !== 'forja-fotos') { toast('Este arquivo não é uma exportação de fotos da Forja.'); return; } toast('Importando fotos…'); try { await importarFotos(o); } catch (er) { console.error(er); toast('Falhou ao importar algumas fotos.'); } };
    rd.readAsText(f); return;
  }
  if (e.target.id === 'arqImport') {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => {
      let o; try { o = JSON.parse(rd.result); } catch (er) { toast('Arquivo inválido.'); return; }
      if (o && o.tipo === 'forja-fotos') { toast('Importando fotos…'); importarFotos(o).catch(() => toast('Falhou ao importar algumas fotos.')); return; }
      if (!o || typeof o !== 'object' || !('dias' in o) || !('cfg' in o)) { toast('Este arquivo não é uma cópia da Forja.'); return; }
      if (['dias', 'cfg'].some(k => o[k] && (typeof o[k] !== 'object' || Array.isArray(o[k])))) { toast('Arquivo com defeito: nada foi alterado.'); return; }
      if (Number(o.schema) > SCHEMA) { toast('Esta cópia é de uma versão mais nova da Forja. Atualize o app e importe de novo.'); return; }
      const nd = Object.keys(o.dias || {}).length;
      if (!(await confirmar('Importar a cópia (' + nd + ' dias registrados)? Os dados atuais deste aparelho serão substituídos.', 'Importar'))) return;
      /* 1.8: a cópia só entra depois de abrir em todas as telas; com defeito, os dados de antes continuam */
      const antes = S, rasc = rascunho;
      try { S = migrar(limparTextos(o)); _metas = null; rascunho = null; provarTelas(); }
      catch (er) { console.error(er); S = antes; rascunho = rasc; _metas = null; render(); toast('Arquivo com defeito: nada foi alterado.'); return; }
      const tinha = antes.perfil || antes.treino || Object.keys(antes.dias).length || ['peso', 'sono', 'medidas', 'bio', 'fotos', 'meus', 'modelos'].some(k => antes[k].length);
      if (tinha) {
        const nova = S, velha = localStorage.getItem(KEY_ANTES_IMPORT);
        try { localStorage.removeItem(KEY_ANTES_IMPORT); localStorage.setItem(KEY_ANTES_IMPORT, JSON.stringify(antes)); }
        catch (er) { /* a cópia de uma importação mais antiga não pode ficar no lugar: o Desfazer voltaria dados velhos */
          S = antes; rascunho = rasc; _metas = null;
          if (!(await confirmar('Este aparelho está sem espaço para guardar os dados atuais. Se continuar, o app baixa um arquivo com eles e só depois importa a cópia.', 'Baixar e importar'))) { if (velha) try { localStorage.setItem(KEY_ANTES_IMPORT, velha); } catch (e2) { } render(); toast('Nada foi alterado.'); return; }
          baixarTexto(JSON.stringify(antes), COPIAS.imp[2]);
          if (!(await confirmar('Confira nos downloads do celular se o arquivo ' + COPIAS.imp[2] + ' chegou. Sem ele não dá para voltar atrás.', 'Chegou, importar'))) { if (velha) try { localStorage.setItem(KEY_ANTES_IMPORT, velha); } catch (e2) { } render(); toast('Nada foi alterado.'); return; }
          S = nova; rascunho = null; _metas = null;
        }
      }
      const guardou = !!lerCopia('imp'); salvar(); render();
      if (guardou && !lerCopia('imp') && !erroSalvar) { baixarTexto(JSON.stringify(antes), COPIAS.imp[2]); toast('Cópia importada. Não coube guardar os dados de antes: baixei um arquivo com eles.'); return; }
      toast('Cópia importada.' + (lerCopia('imp') ? ' Para voltar atrás: Eu › Meus dados › Cópias antigas.' : ''));
    };
    rd.readAsText(f); e.target.value = '';
  }
});

/* monta todas as telas com os dados de agora, sem mostrar nada; dá erro se alguma não abre */
function provarTelas() {
  const g = [subTreino, subProg, dataSel, corpoAberta];
  try {
    [hojeISO(), Object.keys(S.dias).sort().pop()].filter(Boolean).forEach(d => { dataSel = d; telaHoje(); telaDieta(); subTreino = 'hoje'; telaTreino(); });
    ['plano', 'cardio'].forEach(x => { subTreino = x; telaTreino(); });
    ['semana', 'peso', 'bio', 'medidas', 'fotos', 'cargas', 'sono'].forEach(x => { subProg = x; telaProgresso(); });
    telaEu();
  } finally { [subTreino, subProg, dataSel, corpoAberta] = g; rascunho = null; }
}

/* ===================== início ===================== */
/* atalhos do ícone do app (manifest "shortcuts"): index.html?acao=agua|refeicao|treino|peso */
function atalhoInicial() {
  let a = null; try { a = new URLSearchParams(location.search).get('acao'); } catch (e) { }
  if (!a) return;
  try { history.replaceState(estadoTela(), '', location.pathname); } catch (e) { }
  dataSel = hojeISO();
  if (a === 'agua') folhaAgua();
  else if (a === 'refeicao') folhaBusca(refeicaoAgora(), true);
  else if (a === 'treino') { subTreino = 'hoje'; irAba('treino'); }
  else if (a === 'peso') folhaPeso();
}
/* campos de arquivo escondidos: existem em qualquer aba (Importar cópia aparece em Hoje e em Eu) */
['arqFotos', 'arqImport'].forEach(id => { const i = document.createElement('input'); i.type = 'file'; i.id = id; i.accept = '.json,application/json'; i.hidden = true; document.body.appendChild(i); });
/* a cópia de antes da 1.8 não coube no aparelho: oferece baixar antes de qualquer coisa */
function avisoCopiaAntes() {
  if (!textoAntes) return;
  const fl = abrirFolha('<h2>Atualização para a versão 1.8</h2><p class="sub" style="margin:6px 0 12px">O app organizou os seus dados para a versão nova. Não coube guardar uma cópia de como estavam antes, então baixe agora e guarde o arquivo: ele só serve se você precisar voltar para a versão anterior.</p><div class="grade2"><button class="btn" id="caF">Agora não</button><button class="btn pri" id="caB">Baixar cópia</button></div>', el => {
    $('#caF', el).onclick = () => fecharFolha(fl);
    $('#caB', el).onclick = () => { baixarTexto(textoAntes, COPIAS.v18[2]); fecharFolha(fl); toast('Cópia baixada. Guarde o arquivo.'); };
  });
}
if (!window.ALIM || !window.EX) {
  document.getElementById('main').innerHTML = '<div class="aviso">Os dados de alimentos e exercícios não carregaram. O arquivo pode estar incompleto: baixe o app de novo.</div>';
} else {
  render();
  /* reabriu o app no meio do treino: a tela volta a ficar acesa */
  if (treinoEmAndamento()) telaAcesa(true);
  avisoCopiaAntes();
  if (!textoAntes) atalhoInicial();
}
/* virada do dia com o app aberto */
let ultimoHoje = hojeISO();
let saiuEm = null; /* 1.10: dia em que o app foi para o segundo plano */
/* contador do jejum na tela Hoje */
setInterval(() => { if (aba === 'hoje' && jejumAtivo() && dataSel === hojeISO() && !$('.fundo') && document.visibilityState === 'visible') render(); }, 60000);
/* 1.8: o celular congela o app em segundo plano: a data também é conferida quando ele volta para a tela, senão o café da manhã entrava em ontem.
   Com uma folha aberta não troca, para o registro não mudar de dia no meio.
   1.10: nem no meio de um treino que passou da meia-noite (ultimoHoje fica como está: a troca vem quando concluir ou sair da aba).
   Quem volta ao app em outra data vai para hoje, mesmo que tenha deixado um dia antigo na tela */
function virarDia() {
  const h = hojeISO(), voltou = saiuEm && saiuEm !== h && document.visibilityState === 'visible';
  if ((h === ultimoHoje && !voltou) || $('.fundo')) return;
  if (aba === 'treino' && dataSel === ultimoHoje && treinoVivo((dia(dataSel) || {}).treino)) return;
  if (dataSel === ultimoHoje || voltou) dataSel = h;
  if (voltou) saiuEm = null;
  ultimoHoje = h; render();
}
setInterval(virarDia, 5000);
/* 1.8: app aberto em duas janelas: a que gravava por último apagava o que a outra tinha anotado. Agora quem não gravou lê de novo */
function relerSeMudou() {
  let t; try { t = localStorage.getItem(KEY); } catch (e) { return; }
  if (t === ultimoTxt || (erroSalvar && t !== null)) return; erroSalvar = false;
  $$('.fundo').reverse().forEach(f => fecharFolha(f));
  S = carregar(); _metas = null; rascunho = null; render(); toast('Atualizei com o que foi anotado na outra janela.');
}
window.addEventListener('storage', e => { if (e.key === KEY || e.key === null) relerSeMudou(); });
let conferiuVersao = Date.now(), regSW = null;
function aoVoltar() {
  if (document.visibilityState !== 'visible') { saiuEm = hojeISO(); return; }
  if (saiuEm === hojeISO()) saiuEm = null;
  relerSeMudou(); virarDia();
  if (regSW && Date.now() - conferiuVersao > 36e5) { conferiuVersao = Date.now(); regSW.update().catch(() => { }); }
}
document.addEventListener('visibilitychange', aoVoltar);
['pageshow', 'focus'].forEach(n => window.addEventListener(n, aoVoltar));
/* 1.8: a versão nova baixa sozinha por trás. Quando fica pronta, o aviso espera na tela: recarregar sem pedir perderia o que está sendo digitado */
function avisoVersao() {
  if ($('.versao-nova')) return; const b = document.createElement('button'); b.className = 'versao-nova'; b.textContent = 'Versão nova pronta, toque para atualizar';
  b.onclick = () => location.reload(); document.body.appendChild(b);
}
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const tinha = !!navigator.serviceWorker.controller; /* na primeira instalação não há versão antiga para trocar */
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha) avisoVersao(); });
  navigator.serviceWorker.register('sw.js').then(r => { regSW = r; }).catch(() => { });
}

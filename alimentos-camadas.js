// Forja 1.8: aplica alimentos-lista.js sobre a tabela, antes do app.js montar a busca.
// A tabela original fica intacta em alimentos.js; aqui entram as correções, os alimentos novos e os nomes comuns.
// Pode rodar mais de uma vez: o resultado é o mesmo. Código que a tabela não tem é ignorado.
(function (w) {
  'use strict';
  w.ALIM_NOTAS = w.ALIM_NOTAS || {};
  w.ALIM_ACHA = w.ALIM_ACHA || {};
  const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {}, lista = x => Array.isArray(x) ? x : [];
  const numero = x => x === null || (typeof x === 'number' && isFinite(x) && x >= 0);

  function aplicar(L) {
    if (!L || L.formato !== 1 || !Array.isArray(w.ALIM) || !Array.isArray(w.ALIM_CAMPOS)) return false;
    const CAMPOS = w.ALIM_CAMPOS, FORA = w.ALIM_FORA = lista(w.ALIM_FORA), SIMPLES = w.ALIM_SIMPLES = lista(w.ALIM_SIMPLES);
    const porId = new Map(); w.ALIM.concat(FORA).forEach(r => porId.set(r[0], r));
    const nota = (id, x, campos) => {
      const n = { fonte: String(x.fonte || ''), motivo: String(x.motivo || '') };
      if (x.aprox) n.aprox = true; if (campos) n.campos = campos;
      w.ALIM_NOTAS[id] = n;
    };

    // 1. alimentos novos: só com prefixo próprio (T, F, G), para nunca trocar uma linha da TBCA nem um alimento da pessoa
    lista(L.novos).forEach(r => {
      if (!Array.isArray(r) || !/^[TFG]\d+$/.test(r[0]) || typeof r[1] !== 'string' || !w.ALIM_GRUPOS[r[2]]) return;
      if (r.slice(3, 7).some(x => x === null || !numero(x)) || !r.slice(7).every(numero)) return;
      const velho = porId.get(r[0]);
      if (velho) { velho.length = 0; r.forEach(x => velho.push(x)); } else { const n = r.slice(); w.ALIM.push(n); porId.set(n[0], n); }
      nota(r[0], obj(obj(L.notas)[r[0]]));
    });

    // 2. correções de valores e de nomes
    const cor = obj(L.correcoes);
    Object.keys(cor).forEach(id => {
      const r = porId.get(id), v = obj(cor[id].v), feitos = []; if (!r) return;
      Object.keys(v).forEach(k => {
        const i = CAMPOS.indexOf(k); if (i < 1 || k === 'grupo') return;
        if (k === 'nome' ? typeof v[k] !== 'string' || !v[k] : !numero(v[k])) return;
        while (r.length <= i) r.push(null);
        r[i] = v[k]; feitos.push(k);
      });
      if (feitos.length) nota(id, cor[id], feitos);
    });

    // 3. linhas sem conserto saem da busca, mas ficam guardadas: o registro antigo continua com nome e calorias
    const sai = new Set(lista(L.fora)), jaFora = new Set(FORA.map(r => r[0]));
    w.ALIM.forEach(r => { if (sai.has(r[0]) && !jaFora.has(r[0])) FORA.push(r); });
    w.ALIM = w.ALIM.filter(r => !sai.has(r[0]));

    // 4. nomes comuns: tira o que não é o alimento, acerta o tipo padrão e cria os que faltavam
    const G = w.ALIM_SIMPLES_GRUPOS = lista(w.ALIM_SIMPLES_GRUPOS), naBusca = new Set(w.ALIM.map(r => r[0]));
    lista(L.grupos).forEach(g => { if (!G.includes(g)) G.push(g); });
    const sim = obj(L.simples);
    Object.keys(sim).forEach(nome => {
      const x = obj(sim[nome]), tira = new Set(lista(x.tira)); let s = SIMPLES.find(y => y[0] === nome);
      if (!s) { const g = G.indexOf(x.grupo); if (g < 0) return; s = [nome, g, []]; SIMPLES.push(s); }
      let ids = s[2].filter(id => !tira.has(id));
      lista(x.inclui).concat(x.padrao || []).forEach(id => { if (naBusca.has(id) && !ids.includes(id)) ids.push(id); });
      if (naBusca.has(x.padrao)) ids = [x.padrao].concat(ids.filter(id => id !== x.padrao));
      s[2] = ids;
    });
    SIMPLES.forEach(s => { s[2] = s[2].filter(id => naBusca.has(id)); });
    w.ALIM_SIMPLES = SIMPLES.filter(s => s[2].length);

    // 5. outros jeitos de escrever, para a busca: { "aipim": "mandioca" }, sempre sem acento e em minúsculas
    const acha = obj(L.acha); Object.keys(acha).forEach(k => { w.ALIM_ACHA[k] = String(acha[k]); });
    return true;
  }

  w.ALIM_APLICAR = aplicar;
  // lista com defeito não pode impedir o app de abrir: a tabela original já basta para usar
  try { aplicar(w.ALIM_LISTA); } catch (e) { if (w.console) w.console.error('Lista de alimentos não aplicada:', e); }
})(window);

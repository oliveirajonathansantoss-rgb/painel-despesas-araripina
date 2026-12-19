// Conferência dos totais do painel de Dormentes/PE direto da API do Portal da Transparência (e-Pública).
// Uso:   node validar.mjs [ano] [mes]
// Ex.:   node validar.mjs 2026 11
// Se existir "totais-painel.json" nesta pasta (gerado no painel: Área técnica > Gerar totais),
// os valores são comparados centavo a centavo.
// Precisa do Node 18 ou mais novo. Não instala nada.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SLUG = "dormentes";
const API = `https://transparencia.e-publica.net/epublica-portal/rest/${SLUG}/api/v1/despesa`;
// Órgãos e papéis: lidos do totais-painel.json (gerado pelo painel); sem ele, são procurados no portal.
let UGS = [], FMAS = null, PREF = null;
const hoje = new Date();
const ANO = Number(process.argv[2]) || hoje.getFullYear();
const MES = Number(process.argv[3]) || (ANO === hoje.getFullYear() ? hoje.getMonth() + 1 : 12);
const CONC = 6;
const p2 = n => String(n).padStart(2, "0");
const brl = c => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const sem = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const linhas = [];
const say = (s = "") => { console.log(s); linhas.push(s); };

async function baixar(url) {
  let erro;
  for (let t = 0; t <= 3; t++) {
    const c = new AbortController(); const tm = setTimeout(() => c.abort(), 30000);
    try {
      const t0 = Date.now();
      const r = await fetch(url, { signal: c.signal, headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const txt = await r.text();
      return { json: JSON.parse(txt), ms: Date.now() - t0, bytes: Buffer.byteLength(txt) };
    } catch (e) { erro = c.signal.aborted ? new Error("tempo esgotado (30 s)") : e; if (t < 3) await new Promise(r => setTimeout(r, [1000, 2000, 4000][t])); }
    finally { clearTimeout(tm); }
  }
  throw erro;
}
const url = (ug, mi, mf) => `${API}?periodo_inicial=${p2(mi)}/${ANO}&periodo_final=${p2(mf)}/${ANO}` + (ug == null ? "" : `&codigo_unidade=${ug}`);
async function emParalelo(tarefas, conc) {
  const res = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(conc, tarefas.length) }, async () => { while (i < tarefas.length) { const k = i++; res[k] = await tarefas[k](); } }));
  return res;
}

// Classificação dos movimentos: mesmas regras escritas no README.
function classe(tipo) {
  const t = sem(tipo);
  const s = /^(estorno|anulacao|cancelamento)/.test(t) ? -1 : 1;
  if (t.includes("restos a pagar")) return t.includes("pagamento") ? ["rp", s] : ["rpx", s];
  if (t.includes("fixacao") || t.includes("suplementacao")) return ["dot", 1];
  if (t.includes("reducao")) return ["dot", -1];
  if (t.includes("liquidac")) return ["liq", s];
  if (t.includes("pagamento")) return ["pag", s];
  if (t.includes("retenc")) return ["ret", s];
  if (t.includes("empenho")) return ["emp", s];
  return ["?", 0];
}
const TIPOS = new Map();
function registros(json, ug) {
  return (json.registros || []).map(x => {
    const r = x && x.registro ? x.registro : x;
    const fc = r.despesa?.funcao?.codigo != null ? Number(r.despesa.funcao.codigo) : null;
    const mod = r.naturezaDespesa?.modalidadeAplicacao?.codigo != null ? Number(r.naturezaDespesa.modalidadeAplicacao.codigo) : null;
    const mv = (r.listMovimentos || []).filter(m => m && m.dataMovimento).map(m => {
      const v = Math.round((Number(m.valorMovimento) || 0) * 100);
      const o = TIPOS.get(m.tipoMovimento) || { n: 0, v: 0 }; o.n++; o.v += v; TIPOS.set(m.tipoMovimento, o);
      return [String(m.dataMovimento).slice(0, 10), m.tipoMovimento, v];
    });
    return { ug, fc, mod, mv };
  });
}
function totais(rows, ini, fim, intra) {
  const T = { dotacao: 0, empenhado: 0, liquidado: 0, pago: 0, retencoes: 0, restos_pagos: 0 };
  for (const r of rows) {
    const fora = !intra && r.mod === 91;
    for (const [d, tp, v] of r.mv) {
      const m = Number(d.slice(5, 7));
      if (Number(d.slice(0, 4)) !== ANO || m > fim) continue;
      const [c, s] = classe(tp);
      if (c === "dot") { T.dotacao += s * v; continue; }
      if (fora || m < ini) continue;
      if (c === "emp") T.empenhado += s * v;
      else if (c === "liq") T.liquidado += s * v;
      else if (c === "pag") T.pago += s * v;
      else if (c === "ret") { T.pago += s * v; T.retencoes += s * v; }
      else if (c === "rp") T.restos_pagos += s * v;
    }
  }
  return T;
}
const iguais = (a, b) => Object.keys(a).every(k => a[k] === b[k]);
function tabela(titulo, a, b, na, nb) {
  say(`\n${titulo}`);
  for (const k of Object.keys(a)) say(`  ${k.padEnd(13)} ${na}: ${brl(a[k]).padStart(20)}   ${nb}: ${brl(b[k]).padStart(20)}   ${a[k] === b[k] ? "OK" : "DIFERENÇA " + brl(a[k] - b[k])}`);
}

const arqP = join(AQUI, "totais-painel.json");
const painel = existsSync(arqP) ? JSON.parse(readFileSync(arqP, "utf8")) : null;
if (painel && Array.isArray(painel.ugs) && painel.papeis) { UGS = painel.ugs; FMAS = painel.papeis.fmas; PREF = painel.papeis.pref; }
else {
  console.log("Procurando os órgãos no portal (códigos 0 a 40)…");
  const achados = (await emParalelo(Array.from({ length: 41 }, (_, c) => async () => {
    try { const rows = registros((await baixar(url(c, 1, 1))).json, c); return rows.length ? { c, n: rows.length, f8: rows.filter(r => r.fc === 8).length / rows.length, f1: rows.filter(r => r.fc === 1).length / rows.length } : null; }
    catch { return null; }
  }), CONC)).filter(Boolean);
  TIPOS.clear();
  UGS = achados.map(a => a.c);
  const naoLeg = achados.filter(a => a.f1 <= 0.5);
  FMAS = naoLeg.filter(a => a.f8 > 0.5).sort((a, b) => b.f8 - a.f8 || b.n - a.n)[0]?.c ?? null;
  PREF = naoLeg.filter(a => a.c !== FMAS).sort((a, b) => b.n - a.n)[0]?.c ?? null;
  console.log("  (sem totais-painel.json: papéis estimados; para conferir igual ao painel, gere o arquivo no painel)");
}
if (!UGS.length) { console.log("Nenhum órgão encontrado: o portal não respondeu."); process.exit(1); }
say(`Conferência — Dormentes/PE — órgãos: ${UGS.join(", ")} — Fundo de Assistência: UG ${FMAS} — Prefeitura: UG ${PREF}`);
say(`Período — ${p2(MES)}/${ANO} e ano (jan–${p2(MES)}) — ${new Date().toLocaleString("pt-BR")}`);
const t0 = Date.now();
let problemas = 0;

// 1) Lotes mensais de todas as UGs
say(`\nBaixando ${UGS.length} órgãos × ${MES} meses (${CONC} ao mesmo tempo)…`);
const lotes = [];
for (const ug of UGS) for (let m = 1; m <= MES; m++) lotes.push({ ug, m });
let bytes = 0;
const res = await emParalelo(lotes.map(l => async () => { const r = await baixar(url(l.ug, l.m, l.m)); bytes += r.bytes; return registros(r.json, l.ug); }), CONC);
const porUG = new Map(UGS.map(u => [u, []]));
res.forEach((rows, i) => porUG.get(lotes[i].ug).push(...rows));
say(`  ok: ${lotes.length} lotes, ${(bytes / 1048576).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// 2) Teste 4.1: 12 lotes mensais × 1 chamada anual (UG 4 e UG 2)
for (const ug of [FMAS, PREF].filter(x => x != null)) {
  const anual = registros((await baixar(url(ug, 1, MES))).json, ug);
  const a = totais(porUG.get(ug), 1, MES, true), b = totais(anual, 1, MES, true);
  tabela(`Teste 4.1 — UG ${ug}: soma dos ${MES} lotes mensais × 1 chamada jan–${p2(MES)} (com intra)`, a, b, "mensais", "anual");
  if (!iguais(a, b)) { problemas++; say("  >>> NÃO BATE: use no painel o modo “1 lote por órgão com o período inteiro”."); }
}

// 3) Soma das UGs × chamada sem codigo_unidade (mês final)
const mun = registros((await baixar(url(null, MES, MES))).json, 0);
const doMes = res.filter((_, i) => lotes[i].m === MES).flat(); // só os lotes do mês final, como a chamada do município
const somaUG = totais(doMes, MES, MES, true), semCod = totais(mun, MES, MES, true);
tabela(`Soma dos órgãos × município sem código — ${p2(MES)}/${ANO} (com intra)`, somaUG, semCod, "órgãos", "município");
if (!iguais(somaUG, semCod)) { problemas++; say("  >>> NÃO BATE: pode haver unidade gestora faltando na lista."); }

// 4) Totais de conferência (mesmo formato do painel)
const todos = [...porUG.values()].flat();
const conj = { fmas: porUG.get(FMAS) || [], prefeitura_funcao08: (porUG.get(PREF) || []).filter(r => r.fc === 8), municipio: todos };
const meus = {};
for (const [n, rows] of Object.entries(conj)) for (const intra of [false, true]) {
  meus[`${n}|mes|${intra ? "com" : "sem"}_intra`] = totais(rows, MES, MES, intra);
  meus[`${n}|ano|${intra ? "com" : "sem"}_intra`] = totais(rows, 1, MES, intra);
}
say("\nTotais calculados direto da API (sem intraorçamentárias):");
for (const k of Object.keys(meus).filter(k => k.endsWith("sem_intra"))) {
  const t = meus[k];
  say(`  ${k.padEnd(28)} dotação ${brl(t.dotacao)} | empenhado ${brl(t.empenhado)} | liquidado ${brl(t.liquidado)} | pago ${brl(t.pago)} | RP pagos ${brl(t.restos_pagos)}`);
}

// 5) Tipos de movimento encontrados
say("\nTipos de movimento encontrados:");
for (const [tp, o] of [...TIPOS.entries()].sort((a, b) => b[1].n - a[1].n)) say(`  ${String(tp).padEnd(45)} -> ${classe(tp)[0].padEnd(4)} ${String(o.n).padStart(7)} mov.  ${brl(o.v)}`);
if ([...TIPOS.keys()].some(t => classe(t)[0] === "?")) say("  >>> Há tipos marcados com “?”: eles não entram em nenhum total. Envie esta lista para revisão.");

// 6) Comparação com o painel
if (painel) {
  const p = painel;
  say(`\nComparando com totais-painel.json (gerado em ${p.gerado_em}, ${p2(p.mes)}/${p.ano}):`);
  if (p.ano !== ANO || p.mes !== MES) say(`  >>> Atenção: o arquivo é de ${p2(p.mes)}/${p.ano}. Rode: node validar.mjs ${p.ano} ${p.mes}`);
  for (const k of Object.keys(meus)) {
    const a = meus[k], b = p.conjuntos?.[k];
    if (!b) { say(`  ${k}: ausente no arquivo do painel`); problemas++; continue; }
    const difs = Object.keys(a).filter(x => a[x] !== b[x]);
    say(`  ${k.padEnd(28)} ${difs.length ? "DIFERENÇA em " + difs.map(x => `${x} (${brl(b[x] - a[x])})`).join(", ") : "OK centavo a centavo"}`);
    if (difs.length) problemas++;
  }
} else say("\n(Sem totais-painel.json nesta pasta: a comparação com o painel foi pulada.)");

say(`\nResultado: ${problemas ? problemas + " problema(s) encontrado(s)" : "tudo conferido, sem diferenças"}. Tempo total: ${((Date.now() - t0) / 1000).toFixed(1)} s.`);
writeFileSync(join(AQUI, "resultado-validacao.txt"), linhas.join("\r\n"), "utf8");
writeFileSync(join(AQUI, "totais-api.json"), JSON.stringify({ ano: ANO, mes: MES, gerado_em: new Date().toISOString(), conjuntos: meus }, null, 2), "utf8");
console.log("\nResultado salvo em resultado-validacao.txt");

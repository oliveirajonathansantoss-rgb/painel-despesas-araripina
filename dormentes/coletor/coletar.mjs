// Coleta das despesas de Dormentes/PE na API de dados abertos do TCE-PE e publicação no GitHub.
// Roda no Windows (Node 18+). Não precisa instalar pacotes.
// Uso normal: dar duplo clique em "instalar.bat" uma vez; depois ele roda sozinho todo dia.
// Uso manual: node coletar.mjs            (ano atual)
//             node coletar.mjs 2025       (outro ano)
//             node coletar.mjs --sem-publicar   (só gera os arquivos na pasta "dados")
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const TCE = "https://sistemas.tcepe.tc.br/DadosAbertos";
const MUNICIPIO = "Dormentes";
const PASTA_REPO = "dormentes/dados";           // onde os dados ficam no repositório
const args = process.argv.slice(2);
const SEM_PUBLICAR = args.includes("--sem-publicar");
const hoje = new Date();
const anoArg = Number(args.find(a => /^\d{4}$/.test(a)));
// Sem ano indicado: ano atual; em janeiro e fevereiro, também o ano anterior (fechamento do exercício).
const ANOS = anoArg ? [anoArg] : (hoje.getMonth() < 2 || args.includes("--com-ano-anterior")) ? [hoje.getFullYear() - 1, hoje.getFullYear()] : [hoje.getFullYear()];

const LOG = join(AQUI, "coleta.log");
function log(s) {
  const linha = `${new Date().toLocaleString("pt-BR")} — ${s}`;
  console.log(linha);
  try { appendFileSync(LOG, linha + "\r\n", "utf8"); } catch {}
}
function lerConfig() {
  const arq = join(AQUI, "config.json");
  if (!existsSync(arq)) return {};
  try { return JSON.parse(readFileSync(arq, "utf8")); } catch { return {}; }
}
const CFG = lerConfig();
const REPO = CFG.repo || "oliveirajonathansantoss-rgb/painel-despesas-araripina";

/* ---------- TCE-PE ---------- */
async function tce(entidade, params) {
  const url = `${TCE}/${entidade}!json?` + new URLSearchParams(params).toString();
  let erro;
  for (let t = 0; t <= 3; t++) {
    const c = new AbortController(); const tm = setTimeout(() => c.abort(), 120000);
    try {
      const r = await fetch(url, { signal: c.signal, headers: { "User-Agent": "painel-despesas-dormentes (controle social)" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      // a API responde em ISO-8859-1; se vier em UTF-8, também funciona
      let txt = new TextDecoder("utf-8", { fatal: false }).decode(buf);
      if (txt.includes("\uFFFD")) txt = new TextDecoder("latin1").decode(buf);
      const j = JSON.parse(txt);
      const resp = j.resposta || j;
      if (resp.status && resp.status !== "OK") throw new Error(`a API respondeu "${resp.status}" ${resp.mensagem || ""}`);
      const lista = Array.isArray(resp.conteudo) ? resp.conteudo : [];
      const tam = Number(resp.tamanhoResultado || lista.length), lim = Number(resp.limiteResultado || 100000);
      if (tam >= lim) log(`ATENÇÃO: ${entidade} chegou ao limite de ${lim} registros (${JSON.stringify(params)}). Alguns podem faltar.`);
      return lista;
    } catch (e) {
      erro = c.signal.aborted ? new Error("tempo esgotado (120 s)") : e;
      if (t < 3) await new Promise(r => setTimeout(r, [2000, 5000, 10000][t]));
    } finally { clearTimeout(tm); }
  }
  throw new Error(`${entidade}: ${erro.message}. Verifique a internet (a API do TCE-PE só atende conexões do Brasil).`);
}

/* ---------- Normalização (só os campos usados; CPF sempre mascarado; nome de pessoa física não é publicado) ---------- */
const sem = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const txt = s => String(s ?? "").replace(/\s+/g, " ").trim();
const centavos = v => Math.round((Number(String(v ?? 0).replace(",", ".")) || 0) * 100);
function documento(doc) {
  const d = String(doc ?? "").trim();
  const dig = d.replace(/\D/g, "");
  if (/\*/.test(d)) return { pf: dig.length <= 11, m: d.length <= 14 ? d : d.slice(0, 18) };
  if (dig.length === 11) return { pf: true, m: `***.${dig.slice(3, 6)}.${dig.slice(6, 9)}-**` };
  if (dig.length === 14) return { pf: false, m: `${dig.slice(0, 2)}.${dig.slice(2, 5)}.${dig.slice(5, 8)}/${dig.slice(8, 12)}-${dig.slice(12)}` };
  return { pf: false, m: d };
}
function normalizar(x) {
  const doc = documento(x.CPF_CNPJ);
  const pf = doc.pf || Number(x.TIPOCREDOR) === 1 && !/\d{2}\.\d{3}\.\d{3}\/\d{4}/.test(doc.m);
  return {
    ug: Number(x.ID_UNIDADE_GESTORA) || 0,
    ugn: txt(x.NOMEUNIDADEGESTORA),
    id: txt(x.ID_EMPENHO),
    n: txt(x.NUMEROEMPENHO),
    emi: String(x.DATAEMPENHO ?? "").slice(0, 10),
    m: Number(x.MESREFERENCIA) || Number(String(x.DATAEMPENHO ?? "").slice(5, 7)) || 0,
    obj: txt(x.HISTORICO).slice(0, 400),
    uo: txt(x.UNIDADEORCAMENTARIA),
    fn: txt(x.FUNCAO), sf: txt(x.SUBFUNCAO), pg: txt(x.PROGRAMA), ac: txt(x.ACAO),
    fo: txt(x.FONTERECURSO), mod: txt(x.MODALIDADE), el: txt(x.ELEMENTODESPESA),
    tipo: txt(x.TIPO_EMPENHO),
    cr: pf ? "" : txt(x.FORNECEDOR),
    doc: doc.m, pf: !!pf,
    e: centavos(x.VALOREMPENHADO), l: centavos(x.VALORLIQUIDADO), p: centavos(x.VALORPAGO)
  };
}

/* ---------- GitHub (API de conteúdo, com token guardado só neste computador) ---------- */
async function gh(metodo, caminho, corpo) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${caminho}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${CFG.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json", "User-Agent": "painel-despesas-dormentes" },
    body: corpo ? JSON.stringify(corpo) : undefined
  });
  if (metodo === "GET" && r.status === 404) return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const dica = r.status === 401 ? " (o token é inválido ou venceu: rode instalar.bat de novo)" : r.status === 403 || r.status === 404 ? " (o token não tem permissão de escrita neste repositório)" : "";
    throw new Error(`GitHub ${metodo} ${caminho}: HTTP ${r.status} ${j.message || ""}${dica}`);
  }
  return j;
}
async function publicar(nome, conteudo) {
  const caminho = `${PASTA_REPO}/${nome}`;
  const atual = await gh("GET", caminho);
  if (atual && atual.sha && atual.content) {
    const antigo = Buffer.from(atual.content, "base64").toString("utf8");
    if (antigo === conteudo) { log(`${nome}: sem mudanças, não precisou publicar.`); return false; }
  }
  await gh("PUT", caminho, {
    message: `Dados de ${MUNICIPIO}: ${nome} (${new Date().toLocaleString("pt-BR")})`,
    content: Buffer.from(conteudo, "utf8").toString("base64"),
    ...(atual && atual.sha ? { sha: atual.sha } : {})
  });
  log(`${nome}: publicado no GitHub.`);
  return true;
}

/* ---------- Programa principal ---------- */
try {
  log(`Início da coleta (${ANOS.join(", ")}).`);
  if (!SEM_PUBLICAR && !CFG.token) throw new Error("Falta o token do GitHub. Dê duplo clique em instalar.bat para configurar.");
  const muns = await tce("Municipios", { MUNICIPIO });
  const mun = muns.find(x => sem(x.MUNICIPIO) === sem(MUNICIPIO) && (!x.UNIDADEFEDERATIVA || x.UNIDADEFEDERATIVA === "PE")) || muns[0];
  if (!mun) throw new Error(`O TCE-PE não encontrou o município ${MUNICIPIO}.`);
  const cod = mun.CODIGO;
  log(`Município no TCE-PE: ${mun.MUNICIPIO} (código ${cod}, IBGE ${mun.CODIGOIBGE ?? "?"}).`);
  const pasta = join(AQUI, "dados"); mkdirSync(pasta, { recursive: true });
  const metaArq = join(pasta, "meta.json");
  const meta = existsSync(metaArq) ? JSON.parse(readFileSync(metaArq, "utf8")) : { municipio: MUNICIPIO, anos: {} };
  meta.municipio = MUNICIPIO; meta.codigo_tce = cod; meta.ibge = mun.CODIGOIBGE ?? 2605152; meta.fonte = "API de dados abertos do TCE-PE (DespesasMunicipais)";
  for (const ano of ANOS) {
    const ultimoMes = ano === hoje.getFullYear() ? hoje.getMonth() + 1 : 12;
    const todos = [];
    const porMes = {};
    for (let m = 1; m <= ultimoMes; m++) {
      const lista = await tce("DespesasMunicipais", { CODIGO_MUNICIPIO: cod, ANOREFERENCIA: ano, MESREFERENCIA: m });
      porMes[m] = lista.length;
      for (const x of lista) todos.push(normalizar(x));
      log(`${String(m).padStart(2, "0")}/${ano}: ${lista.length} empenhos.`);
      if (m === 1 && lista.length) writeFileSync(join(pasta, "amostra-campos.json"), JSON.stringify(Object.keys(lista[0]), null, 1), "utf8");
    }
    // um empenho por chave (o mais recente prevalece)
    const unicos = new Map();
    for (const r of todos) unicos.set(`${r.ug}|${r.id || r.n}`, r);
    const linhas = [...unicos.values()].sort((a, b) => a.emi.localeCompare(b.emi) || a.ug - b.ug);
    const mesesComDados = Object.entries(porMes).filter(([, n]) => n > 0).map(([m]) => Number(m));
    const json = "[\n" + linhas.map(r => JSON.stringify(r)).join(",\n") + "\n]\n";
    writeFileSync(join(pasta, `despesas-${ano}.json`), json, "utf8");
    meta.anos[ano] = { empenhos: linhas.length, ultimo_mes_com_dados: mesesComDados.length ? Math.max(...mesesComDados) : 0, por_mes: porMes };
    log(`${ano}: ${linhas.length} empenhos no total; último mês com dados: ${meta.anos[ano].ultimo_mes_com_dados || "nenhum"}.`);
    if (!SEM_PUBLICAR) await publicar(`despesas-${ano}.json`, json);
  }
  meta.coletado_em = new Date().toISOString();
  const metaTxt = JSON.stringify(meta, null, 1) + "\n";
  writeFileSync(metaArq, metaTxt, "utf8");
  if (!SEM_PUBLICAR) await publicar("meta.json", metaTxt);
  log("Coleta concluída com sucesso.");
} catch (e) {
  log("ERRO: " + (e.message || e));
  process.exitCode = 1;
}

# Painel de Despesas do Município de Dormentes/PE

Painel independente de controle social que mostra **quanto o município reservou (dotação), empenhou, liquidou e pagou**, lido **ao vivo** do Portal da Transparência de Dormentes (e-Pública, IBGE 2605152). Tem um atalho próprio para a **Assistência Social**.

> Painel sem vínculo oficial com a Prefeitura. Se houver diferença, vale o portal oficial.

## 1. Como abrir (para quem só vai acompanhar)

1. Dê **duplo clique** em `index.html`. Ele abre no navegador (Chrome, Edge ou Firefox).
2. No passo **1**, clique no que você quer ver: *Município inteiro*, *Poder Executivo*, *Assistência Social*, *Saúde* ou *Educação*.
3. No passo **2**, escolha o ano e os meses e clique em **Consultar**.
4. Espere a barra verde encher. Os números e os gráficos vão aparecendo enquanto os dados chegam.

Outras opções:
- **Copiar link**: copia o endereço com a visão escolhida, para enviar a outra pessoa.
- **Baixar planilha (CSV)**: abre direto no Excel.
- **Imprimir / salvar em PDF**: sai com os filtros e a data da coleta.
- **Clique numa linha da tabela** para ver todos os movimentos daquele empenho.

O computador precisa estar conectado à internet. Os dados vêm sempre do portal, na hora. O painel guarda uma cópia dos meses já fechados no próprio navegador, para abrir mais rápido da próxima vez. O mês atual e o anterior são sempre buscados de novo.

## 2. Como publicar no GitHub Pages (endereço na internet)

1. Crie uma conta em https://github.com e um repositório novo (por exemplo `painel-despesas-dormentes`), marcado como **Public**.
2. No repositório, clique em **Add file → Upload files** e envie o `index.html`. Pode enviar também o README e a pasta `validacao`.
3. Vá em **Settings → Pages**. Em *Branch*, escolha `main` e a pasta `/ (root)` e clique em **Save**.
4. Em um ou dois minutos, o painel fica em `https://SEU-USUARIO.github.io/painel-despesas-dormentes/`.

## 3. Como conferir os números (validação)

1. Instale o **Node.js** (versão LTS) em https://nodejs.org. Também dá para instalar pelo terminal com `winget install OpenJS.NodeJS.LTS`.
2. No painel, abra **Área técnica → Gerar totais para conferência**. Será baixado o arquivo `totais-painel.json`.
3. Coloque esse arquivo dentro da pasta `validacao`.
4. Dê **duplo clique** em `validacao\conferir.bat` e informe o ano e o mês final, ou aperte Enter para usar os atuais.
5. O resultado aparece na tela e também fica salvo em `validacao\resultado-validacao.txt`.

O script calcula tudo direto da API, sem usar o painel, e confere:
- **Teste dos lotes (item 4.1)**: se a soma dos lotes mensais do Fundo de Assistência Social e da Prefeitura bate, centavo a centavo, com uma única chamada de janeiro até o mês final.
- **Lista de órgãos**: se a soma de todas as UGs bate com a consulta do município inteiro (sem `codigo_unidade`).
- **Totais** do Fundo de Assistência Social, da função 08 da Prefeitura e do município, no mês final e no ano, com e sem intraorçamentárias, comparados ao `totais-painel.json`.
- **Tipos de movimento** encontrados e como cada um foi classificado.

As mesmas conferências também podem ser feitas sem instalar nada, na **Área técnica** do painel.

## 4. Regras de cálculo (no período escolhido)

| Valor | Como é calculado |
|---|---|
| Empenhado | emissões de empenho − anulações |
| Liquidado | liquidações − estornos de liquidação |
| Pago | pagamentos + retenções − estornos (conferência: liquidado = pagamentos + retenções + a pagar) |
| A pagar | liquidado − pago |
| Dotação atualizada | fixação + suplementação − redução, acumulada **de janeiro até o mês final**. **Não é filtrada por modalidade.** |
| % empenhado no ano | empenhado de janeiro até o mês final (com intraorçamentárias) ÷ dotação atualizada |
| Restos a pagar pagos | "Pagamento de restos a pagar" − estornos, separados do pago do exercício |
| Intraorçamentárias | modalidade 91, excluídas por padrão (dá para incluir) |

- **Assistência Social** = Fundo Municipal de Assistência Social + função 08 da Prefeitura (fora do Fundo), com uma caixa para incluir ou tirar essa segunda parte.
- **Saúde** = função 10 em todos os órgãos. **Educação** = função 12 em todos os órgãos.
- Todas as somas são feitas em **centavos inteiros**.
- O tipo de cada movimento é lido do texto do campo `tipoMovimento`: emissão, anulação, liquidação, estorno, pagamento, retenção, fixação, suplementação, redução e restos a pagar. Um tipo que não se encaixa em nenhuma regra **não entra em total** e aparece em vermelho na lista de tipos da Área técnica.

## 5. Como a carga funciona (para quem cuida do painel)

- A consulta é dividida em **lotes de órgão × mês**. O Fundo de Assistência Social e a Prefeitura vêm primeiro, depois os demais.
- No máximo **6 consultas ao mesmo tempo** (dá para mudar na Área técnica). Cada consulta tem limite de 30 s e até 3 novas tentativas (após 1 s, 2 s e 4 s).
- Uma parte que falha não para as outras: ela aparece com o botão **"tentar de novo"**.
- Os totais são sempre recalculados a partir dos lotes, nunca somados por cima.
- Uma nova consulta cancela a anterior.
- **Atualização automática** opcional (15, 30 ou 60 min). Cada cartão mostra a hora da coleta e a variação desde a coleta anterior.
- Se o teste 4.1 não bater, mude em *Área técnica → Como dividir a carga* para **"1 lote por órgão com o período inteiro"**. O próprio teste faz essa troca quando encontra diferença.
- **Órgãos (unidades gestoras):** na primeira abertura, o painel procura sozinho os códigos de 0 a 40 que têm dados e identifica, pelos próprios dados, o Fundo de Assistência Social (a maior parte em função 08), a Câmara (função 01 ou nome "Câmara") e a Prefeitura. A lista fica guardada no navegador. Para conferir ou refazer a busca, use *Área técnica → Refazer a busca dos órgãos*, que mostra o código e o papel de cada órgão.

## 6. Comparação com o Siconfi

A aba **Comparar com o Siconfi** busca o RREO, Anexo 2 (despesas por função e subfunção) na API do Tesouro e compara com o portal, no mesmo bimestre. Os valores são acumulados de janeiro até o fim do bimestre, sem intraorçamentárias. A comparação mostra as diferenças em R$ e em %, com destaque para a função 08 e suas subfunções.

## 7. Limitações conhecidas

- **O portal e-Pública só responde a acessos feitos do Brasil.** Fora do país, ou por alguns serviços de nuvem, ele devolve "401 Unauthorized". No navegador de um computador no Brasil, funciona normalmente.
- A consulta do município inteiro é pesada (cerca de 5 MB por mês, somados todos os órgãos). Na primeira vez, um ano completo pode levar alguns minutos. Depois, os meses fechados abrem do que ficou guardado.
- Os registros de dotação não informam a modalidade, então a dotação nunca é filtrada pelas intraorçamentárias.
- O RREO é preenchido pela Prefeitura e pode ser retificado. Diferenças na dotação são esperadas, porque a do RREO não inclui as intraorçamentárias.
- A primeira abertura faz 41 consultas rápidas para encontrar os órgãos. As seguintes usam a lista guardada.
- Os dados guardados ficam no navegador de cada pessoa e não são compartilhados. "Apagar dados guardados" na Área técnica limpa essa cópia.
- Nomes de pessoas físicas ficam ocultos por padrão, e o CPF aparece sempre mascarado (***.123.456-**), também nas planilhas.

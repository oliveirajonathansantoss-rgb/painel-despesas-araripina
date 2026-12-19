# Painel de Despesas do Município de Dormentes/PE

Painel independente de controle social com as despesas de Dormentes/PE (IBGE 2605152), com atalho para a Assistência Social.

**Link:** https://oliveirajonathansantoss-rgb.github.io/painel-despesas-araripina/dormentes/

## Por que é diferente do painel de Araripina

O Portal da Transparência de Dormentes (transparenciamunicipal.online / AOS Software) não oferece um serviço de dados que um painel online consiga ler. Por isso:

1. O **coletor** (pasta `coletor`) roda num computador no Brasil, todo dia às 7h13 e às 13h13. Ele baixa as despesas de Dormentes na **API de dados abertos do TCE-PE** e publica os arquivos em `dormentes/dados/` neste repositório.
2. O **painel** lê esses arquivos e busca a dotação atualizada no **Siconfi** (RREO, Anexo 2).

Para instalar o coletor, siga o `coletor/LEIA-ME.txt`.

## Regras de cálculo

- Período = mês de emissão do empenho.
- Empenhado, liquidado e pago = valores de cada empenho acumulados até a última prestação de contas ao TCE-PE. A pagar = liquidado − pago.
- Dotação atualizada = RREO do bimestre mais recente publicado, por função. Ela não aparece quando há filtro por órgão, unidade, fonte ou ação.
- Intraorçamentárias (modalidade 91) ficam excluídas por padrão.
- Assistência Social = Fundo Municipal de Assistência Social + função 08 da Prefeitura, reconhecidos pelo nome da unidade gestora.
- Somas em centavos inteiros. CPF sempre mascarado, e nomes de pessoas físicas não são publicados.

## Limitações

- Os dados do TCE-PE dependem da remessa mensal da Prefeitura e podem ficar algumas semanas atrás do portal oficial.
- Não há datas de cada liquidação ou pagamento, nem restos a pagar de anos anteriores.
- O coletor depende de o computador estar ligado e com internet. Se a última coleta tiver mais de 3 dias, o painel mostra um aviso em vermelho.

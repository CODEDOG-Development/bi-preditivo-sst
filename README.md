# BI preditivo de SST – simulação

Simulação de um BI de Segurança do Trabalho que, a partir das ocorrências (incidentes, acidentes, quase acidentes) e das horas-homem trabalhadas (HHT), calcula os indicadores TFSA, TFCA e TG e **estima a probabilidade de ao menos um acidente com afastamento no próximo mês**, no total e por obra.

Feito em HTML, CSS e JavaScript puro, para rodar no GitHub Pages. Desenvolvido por **CodeDog**.

## Privacidade: nenhum dado real no repositório

- A página abre com **dados fictícios** (`demo.json`), gerados só para demonstração.
- Para usar dados reais, clique em **Carregar planilha (.xlsx)** e escolha o Relatório Estatístico Mensal. O arquivo é lido **no próprio navegador**: não é enviado para o GitHub nem para nenhum servidor.
- Nomes de colaboradores e encarregados são descartados na leitura.
- A planilha lida fica guardada só no navegador de quem a carregou (localStorage). O botão **Voltar aos dados de demonstração** apaga essa cópia.
- O `.gitignore` bloqueia `.xlsx`, `.xls`, `.csv` e `dados.json`, para que uma planilha não seja enviada ao repositório por engano.

## O que a página faz

| Aba | Função |
|---|---|
| Previsão | Probabilidade de ≥1 CAF no próximo mês, faixa provável de 80%, gráfico de previstos x ocorridos e ranking de risco por obra |
| Indicadores | TFSA, TFCA e TG por mês e por obra, com as mesmas regras do Dashboard da planilha e metas configuráveis |
| Ocorrências | Tabela com busca, filtros e cópia em CSV |
| Cadastrar ocorrência | Formulário com os campos da aba Base_de_Dados e as colunas calculadas |
| HHT | Lançamento de HHT por obra e mês, como na aba Relatórios HHT |

## Como o cálculo funciona

1. **Taxa de partida:** a TFCA de referência do ano anterior, com peso equivalente a 1 milhão de HHT.
2. **Ajuste pelos dados:** soma dos CAF e do HHT de cada mês, com mais peso para os meses recentes (modelo Gamma-Poisson).
3. **Fator PG4 (opcional):** aumenta ou reduz a taxa conforme a frequência recente de eventos de alto potencial (entre 0,67× e 1,5×).
4. **Probabilidade:** `P(≥1 CAF) = 1 − (β / (β + fator × HHT))^α`.

A página também faz uma conferência mês a mês: prevê cada mês usando só os meses anteriores e compara com o que ocorreu.

## Estrutura

```
index.html          estrutura das telas
style.css           visual
app.js              cálculos, gráficos, formulários e navegação
leitor-planilha.js  leitura do .xlsx no navegador (usa SheetJS via cdnjs)
demo.json           dados fictícios de demonstração
```

## Publicar no GitHub Pages

1. Crie um repositório no GitHub (por exemplo, `bi-preditivo-sst`).
2. Envie estes arquivos (com o `.gitignore`):
   ```bash
   git init
   git add .
   git commit -m "BI preditivo de SST - simulação"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/bi-preditivo-sst.git
   git push -u origin main
   ```
3. No repositório: **Settings › Pages › Build and deployment › Source: Deploy from a branch**, branch `main`, pasta `/ (root)`, **Save**.
4. Em alguns minutos a página fica em `https://SEU-USUARIO.github.io/bi-preditivo-sst/`.

Antes de cada `git push`, confira com `git status` que nenhuma planilha aparece na lista.

## Rodar no computador

Como a página carrega o `demo.json`, abra-a por um servidor local, e não com duplo clique no arquivo:

```bash
python -m http.server 8000
```

Depois acesse `http://localhost:8000`.

# BI preditivo de SST – simulação

Simulação em HTML, CSS e JavaScript puros de um BI de segurança do trabalho para obras de linhas de transmissão e subestações.

O sistema permite:

- cadastrar ocorrências com os mesmos campos da planilha *Relatório Estatístico Mensal* (aba Base_de_Dados);
- lançar as horas-homem trabalhadas (HHT) por obra e mês (aba Relatórios HHT);
- ver os indicadores TFSA, TFCA e TG por mês, no total ou por obra, comparados às metas;
- estimar a **probabilidade de ao menos 1 acidente com afastamento (CAF) no próximo mês**, no total e por obra.

> **Dados fictícios.** Todos os registros e valores de HHT foram gerados para demonstração por `tools/gerar_dados.py`. Só os números das obras e a estrutura dos campos seguem o relatório real.

## Como abrir

A página carrega os dados de `data/dados.json` com `fetch`, então precisa ser aberta por um servidor. Dar dois cliques no `index.html` não funciona.

- **VS Code:** extensão Live Server → botão direito no `index.html` → *Open with Live Server*.
- **Python:** na pasta do projeto, rode `python -m http.server 8000` e abra `http://localhost:8000`.
- **GitHub Pages:** *Settings → Pages → Branch: main / (root)*. O endereço fica `https://<seu-usuario>.github.io/<nome-do-repositorio>/`.

Os cadastros feitos na página ficam salvos só no navegador de quem usa (localStorage). O botão *Apagar meus cadastros*, na aba HHT, volta aos dados da simulação.

## Estrutura

```
index.html            estrutura das telas (Previsão, Indicadores, Ocorrências, Cadastro, HHT)
css/style.css         visual: cores, tema claro/escuro, layout responsivo
js/app.js             regras de cálculo, modelo preditivo, gráficos e formulários
data/dados.json       ocorrências e HHT fictícios
assets/               vídeo e imagens das torres (barra lateral e marca d'água)
tools/gerar_dados.py  script que gera o data/dados.json
```

Para gerar outra base fictícia: `python tools/gerar_dados.py data/dados.json`.

## Regras de cálculo

Iguais às da aba Dashboard da planilha:

| Indicador | Fórmula (por milhão de HHT) |
|---|---|
| TFSA | (MTC + RWC + FAC) × 1.000.000 ÷ HHT |
| TFCA | CAF × 1.000.000 ÷ HHT |
| TG | (dias de afastamento + dias debitados) × 1.000.000 ÷ HHT, sem acidentes de trajeto |

- Em **Total Tabocas** entram só os registros de empregador Tabocas; **por obra**, Tabocas e L.E.
- As metas ficam no início de `js/app.js` (`META`): TFSA 7, TFCA 2 e TG 30.

## Modelo preditivo

O cálculo roda no próprio painel, com fórmula aberta. Não usa IA.

1. **Taxa de partida:** a TFCA do ano anterior (`TFCA_ANO_ANTERIOR`), com peso de 1 milhão de HHT.
2. **Ajuste pelos dados:** somam-se os CAF e o HHT de cada mês, com mais peso para os meses recentes (meia-vida ajustável). É um modelo Gamma-Poisson.
3. **Ajuste por PG4 (opcional):** compara a frequência de eventos de potencial de gravidade 4 nos últimos 3 meses com a média. Fica entre 0,67× e 1,5×.
4. **Probabilidade:** `P(≥1 CAF) = 1 − (β ÷ (β + fator × HHT))^α`. A faixa de 80% sai de 4.000 sorteios da taxa.

O gráfico confere o modelo: cada mês é previsto só com os meses anteriores a ele. A página também mostra se o ajuste por PG4 melhora ou piora essa conferência.

Com poucos acidentes por mês, a incerteza é grande. O número serve para comparar meses e obras e priorizar inspeções, não para dizer quando um acidente vai acontecer.

## Próximos passos

- Back-end em Python (Django ou Flask) com API REST para ler os dados do sistema da empresa.
- Classificação automática do texto das ocorrências por IA via API. O cálculo continua no BI.
- Módulo de inspeções e desvios como indicadores antecedentes.

---

Desenvolvido por Ivan Luiz C Moura · CodeDog

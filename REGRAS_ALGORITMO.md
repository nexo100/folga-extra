# Documento Base de Regras, Lógica e Algoritmo de Férias
## Especial: Servidor Público Federal (UFBA - Salvador / BA)
### Versão 5.3 - Motor Exato Completo, Banco de Horas Bidirecional e Agrupamento de Variações (Camada A)

Este documento é a **fonte única de verdade (Single Source of Truth)** para o cálculo, otimização, formulação matemática, regras jurídicas e calendário do aplicativo **Otimiza Férias (UFBA)** *(repositório `folga-extra`)*.

---

## 1. Fundamentos Jurídicos e Regime de Trabalho

### 1.1 Regime Estatutário (Lei Federal nº 8.112/1990)
* **Base Legal:** Artigo 77 da Lei nº 8.112/1990.
* **Direito Anual:** 30 (trinta) dias de férias por exercício.
* **Parcelamento das Férias:**
  * As férias podem ser parceladas em até **3 (três) etapas** (Art. 77, § 3º).
  * **Flexibilidade Legal da Lei 8.112/1990:** O servidor público federal tem autonomia para solicitar parcelamento em até 3 etapas a partir de **1 (um) dia corrido** ($L_i \ge 1$), desde que em conformidade com o interesse da administração.
  * Por essa razão, o sistema suporta marcações a partir de 1 dia ($V \in [1, 30]$) e qualquer combinação legal, destacando tanto as divisões clássicas consolidadas entre os servidores da UFBA (**3 etapas iguais de 10 dias: $10 + 10 + 10$**, **$15 + 15$** e **$15 + 10 + 5$**) quanto frações estratégicas de alta alavancagem.
* **Início do Período de Férias:**
  * O primeiro dia oficial marcado de férias ($D_{\text{inicio}}$) **deve ser obrigatoriamente um dia útil de trabalho** ($w(D_{\text{inicio}}) = 1$).
  * O servidor não pode iniciar férias em dia de repouso ou folga (sábado, domingo, feriado, ponto facultativo ou recesso institucional).
  * O agendamento deve respeitar a programação das unidades e o calendário acadêmico/administrativo da UFBA.

---

## 2. Calendário Oficial Aplicável à UFBA em Salvador / BA

### 2.1 Feriados Nacionais Oficiais (Leis Federais nº 662/49, 10.607/02 e 14.759/23)
1. **01 de Janeiro:** Confraternização Universal (Ano Novo) — Imutável por lei federal.
2. **Sexta-feira da Paixão (Móvel):** Sexta-feira que antecede a Páscoa (Páscoa - 2 dias).
3. **Domingo de Páscoa (Móvel):** Calculado pelo algoritmo astronômico do Computus (Meeus/Gauss).
4. **21 de Abril:** Tiradentes.
5. **01 de Maio:** Dia Mundial do Trabalho.
6. **07 de Setembro:** Independência do Brasil.
7. **12 de Outubro:** Nossa Senhora Aparecida (Padroeira do Brasil).
8. **02 de Novembro:** Finados.
9. **15 de Novembro:** Proclamação da República.
10. **20 de Novembro:** **Dia Nacional de Zumbi e da Consciência Negra** *(Feriado Nacional estabelecido pela Lei Federal nº 14.759/2023)*.
11. **25 de Dezembro:** Natal — Imutável por lei federal.

> [!IMPORTANT]
> A **Quinta-feira Santa NÃO é feriado** para o Poder Executivo Federal nem para a UFBA. Trata-se de dia útil normal de trabalho. Apenas a Sexta-feira da Paixão é feriado oficial.

---

### 2.2 Feriados Locais de Salvador / Bahia Respeitados pela UFBA
1. **Corpus Christi (Móvel):** Quinta-feira (Páscoa + 60 dias) — Feriado Municipal em Salvador (Lei Municipal nº 1.997/1967) e Ponto Facultativo Federal (Portaria MGI).
2. **24 de Junho:** **São João** — Feriado Municipal em Salvador (Lei Municipal nº 1.997/1967) e tradição cultural em toda a Bahia.
3. **02 de Julho:** **Independência da Bahia (Dois de Julho)** — Feriado Estadual Magno (Art. 6º da Constituição do Estado da Bahia).
4. **08 de Dezembro:** **Nossa Senhora da Conceição da Praia** — Padroeira de Salvador e da Bahia (Feriado Municipal - Lei nº 1.997/1967).

---

### 2.3 Portarias da Reitoria da UFBA e Pontos Facultativos do MGI
1. **Carnaval nos Campi do Circuito da Folia (Portaria Anual da Reitoria da UFBA):**
   * Os campi e órgãos da UFBA situados nos circuitos e imediações do Carnaval de Salvador (Reitoria no Campo Grande, Faculdade de Medicina no Terreiro de Jesus, Direito/Enfermagem/Nutrição no Canela, Politécnica na Federação e Ondina) têm as **atividades suspensas da Quarta-feira pré-Carnaval até a Quarta-feira de Cinzas**.
   * Dias sem expediente no circuito:
     * Quarta-feira pré-Carnaval (Carnaval - 6 dias)
     * Quinta-feira pré-Carnaval (Carnaval - 5 dias)
     * Sexta-feira pré-Carnaval (Carnaval - 4 dias)
     * Sábado e Domingo (fim de semana)
     * Segunda-feira de Carnaval (Carnaval - 1 dia)
     * Terça-feira de Carnaval (Data do Carnaval)
     * Quarta-feira de Cinzas (Carnaval + 1 dia - expediente integral suspenso na UFBA)
   * **Retorno obrigatório ao trabalho:** Quinta-feira pós-Cinzas (Carnaval + 2 dias).
   * **Prevenção da "Armadilha Pós-Cinzas" (`_isPostCinzasTrap`):**
     * Quando as atividades da UFBA são suspensas até a Quarta-feira de Cinzas, a Quinta e a Sexta-feira subsequentes são dias úteis normais de expediente regular.
     * **Inibição de Desperdício de Cota:** Iniciar uma fração curta ($\le 3$ dias) na Quinta ou Sexta-feira pós-Cinzas consome 2 ou 3 dias de férias do servidor apenas para alcançar o sábado e domingo seguintes, sem nenhum feriado à esquerda para alavancagem marginal (pois o Carnaval já cessou na Quarta). Isso queima uma das 3 parcelas legais anuais em um microdescanso comum.
      * **Tratamento Algorítmico:** O otimizador detecta essas parcelas via `_isPostCinzasTrap()` **antes das transições da Programação Dinâmica**, priorizando um pool 100% limpo e mantendo fallback apenas se não houver alternativa válida sem a armadilha. Parcelas mais longas ($> 3$ dias) continuam permitidas, pois representam férias plenas contínuas que atravessam as semanas seguintes.
2. **28 de Outubro:** **Dia do Servidor Público** (Art. 236 da Lei 8.112/90 - Ponto Facultativo Federal).
3. **Pontes Oficiais / Decretos de "Enforcamento" (MGI / UFBA):**
   * Sempre que um feriado oficial cai em **Quinta-feira**, o governo habitualmente decreta a **Sexta-feira** como ponto facultativo/ponte.
   * Sempre que um feriado oficial cai em **Terça-feira**, o governo habitualmente decreta a **Segunda-feira** como ponto facultativo/ponte.
   * Pontes automáticas nunca são geradas a partir de dias de `recesso`, `vespera` (24/12, 31/12) ou `carnaval`, evitando pontes fantasmas no fim de ano.
   * O sistema possui um alternador específico para ligar/desligar essa premissa de acordo com o ano e setor do servidor.

---

### 2.4 Recesso de Fim de Ano com Revezamento e Vésperas (Portarias SRT/MGI e UFBA)
1. **Vésperas (24/12 e 31/12):**
   * Previstas nas portarias anuais do MGI como pontos facultativos. Podem ser ativadas/desativadas pelo servidor.
2. **Escala de Revezamento de Recesso:**
   * Conforme diretrizes da Portaria SRT/MGI (ex: nº 6.342 e correlatas), o órgão estabelece duas turmas de revezamento para garantir serviços essenciais:
     * **Turma de Natal:** O servidor usufrui de recesso compensado nos dias úteis da semana de Natal. Na semana de Ano Novo, trabalha nos dias úteis normais.
     * **Turma de Ano Novo:** O servidor trabalha nos dias úteis da semana de Natal e usufrui de recesso compensado nos dias úteis da semana de Ano Novo.
   * **Invariante Jurídica Irrenunciável:** Os feriados de **25 de Dezembro** e **1º de Janeiro** são feriados nacionais para **todos os servidores**, independentemente da escala de revezamento atribuída.

---

### 2.5 Escopo de Contagem Anual e Tratamento de Bordas (Sem Falsa Equivalência)
* **Dias de Transição de Ano:** O motor inclui datas de borda dos anos adjacentes (ex: 31 de Dezembro do ano $Y-1$ e 01 de Janeiro do ano $Y+1$) exclusivamente para garantir o cálculo contínuo de férias que transpassam o ano civil.
* **Escopo Estrito do Cockpit:** O contador oficial do Cockpit e a Tabela de Feriados filtram rigorosamente apenas os feriados e recessos pertencentes ao ano selecionado ($t \in Y$, `getFullYear() === state.selectedYear`), eliminando falsas equivalências:
  * **Sem Escala + Vésperas:** Adiciona exatamente **+2 dias** em $Y$ (24/12 e 31/12).
  * **Turma de Natal + Vésperas:** Como o dia 24/12 já consta como recesso institucional da turma, ativar as vésperas adiciona exatamente **+1 dia** em $Y$ (31/12).
  * **Turma de Ano Novo + Vésperas:** Como o dia 31/12 já consta como recesso institucional da turma, ativar as vésperas adiciona exatamente **+1 dia** em $Y$ (24/12).

---

## 3. Formulação Matemática Rigorosa (Problema do Interval Scheduling)

### 3.1 Variáveis e Espaço de Decisão
Seja o calendário do ano $Y$ modelado como um conjunto ordenado de dias discretos $T = \{1, 2, \dots, 365\}$ (ou $366$ em bissextos), com dias de borda em $Y-1$ e $Y+1$ para transição contínua de ano.
Para cada dia $t \in T$:
$$w(t) = \begin{cases} 1, & \text{se } t \text{ é dia útil de trabalho} \\ 0, & \text{se } t \text{ é repouso semanal, feriado ou recesso institucional} \end{cases}$$

O problema consiste em selecionar $k \in \{1, 2, 3\}$ intervalos oficiais de férias $[s_i, e_i]$, com comprimentos $L_i = e_i - s_i + 1$, tais que:
1. $\sum_{i=1}^k L_i = V$ (onde $V \in [1, 30]$ é a cota regulamentar solicitada).
2. $L_i \ge 1, \quad \forall i \in \{1, \dots, k\}$ (etapas a partir de 1 dia corrido nos termos do Art. 77 da Lei 8.112/1990).
3. $w(s_i) = 1, \quad \forall i \in \{1, \dots, k\}$ (férias nunca iniciam em dia de folga ou recesso).
4. $[E_{start, i}, R_{date, i})$ são intervalos de descanso contínuo **mutuamente disjuntos** (não-sobreposição estrita).

### 3.2 Saída Efetiva ($E_{start, i}$), Retorno ($R_{date, i}$) e Descanso Real ($T_{descanso}$)
Para cada período $[s_i, e_i]$:
* **Saída Efetiva:** $E_{start, i} = \max \{ t < s_i \mid w(t) = 1 \} + 1$.
* **Retorno ao Trabalho:** $R_{date, i} = \min \{ t > e_i \mid \text{servidor deve trabalhar no dia } t \}$.
* **Descanso Contínuo Real:**
  $$T_{descanso, i} = R_{date, i} - E_{start, i}$$
* **Descanso Total do Cenário:**
  $$TotalOff = \sum_{i=1}^k T_{descanso, i}$$

---

## 4. Otimização Multiobjetivo: Fronteira de Pareto e Dinâmica dos Tetos Anuais

### 4.1 A Variabilidade do Teto Anual e a Fronteira de Pareto
O teto de descanso **NÃO é um número estático universal** (como 55 dias). Ele é uma variável matemática que depende do alinhamento dos dias da semana em cada ano, dos feriados móveis, da cota solicitada ($V$) e da escala de recesso:

* **Exemplos de tetos calculados para 30 dias de férias (sem corte de partições, padrão UFBA Salvador + Pontes + Vésperas):**
  * Em **2025**: o descanso máximo atinge **57 dias** (ex.: 16+12+2 com emenda de Carnaval, Novembro e Natal/Ano Novo).
  * Em **2026**: o descanso máximo atinge **55 dias** (ex.: 3+24+3) e **54 dias** com desperdício zero (ex.: 9+9+12).
  * Em **2027**: o descanso máximo atinge **56 dias** com **desperdício zero** (16+4+10 tanto em Janeiro pré-Carnaval quanto em Fevereiro pós-Carnaval) e **55 dias** em divisões clássicas como 15+10+5. A clássica 10+10+10 atinge **54 dias**.
  * Em **2028**: o descanso máximo atinge **54 dias** com **desperdício zero** (ex.: 9+17+4 e 9+4+17).
  * Com **20 dias de férias** (3 etapas em 2027): o descanso máximo atinge **46 dias** (ex.: 2+3+15).

### 4.2 Fronteira de Pareto, Critério Lexicográfico, Camada A e Curadoria Adaptativa (MMR + Cobertura Submodular)
Dentro de cada janela selecionada, o motor avalia **100% das partições legais** (incluindo etapas curtas $L_i \ge 1$ previstas na Lei 8.112/90, sem truncamento), exige ao menos 1 dia útil real entre etapas distintas (`effectiveMinGap >= 1`), preserva empates ótimos tanto no início quanto no fim do ano (`best1Early`, `best2Early`, `bestGlobalLate`) e ordena os estados via critério lexicográfico de Pareto:
$$\big(\text{TotalOff} \downarrow,\; \text{WorkingDaysSaved} \downarrow,\; \text{WastedEndDays} \uparrow,\; \text{QualityScore} \downarrow,\; \text{ClassicBonus} \downarrow\big)$$

1. **Agrupamento Estrito de Micro-Variações (Camada A):**
   * Apenas variações genuinamente próximas do mesmo plano ($\text{Jaccard} \ge 85\%$ **e** diferença de no máximo $\pm 2$ dias em início, fim e duração de cada etapa) são agrupadas em `variants[]` dentro do próprio card (*"Ajustes finos de ±1–2 dias"*).
   * Planos que diferem em 1 ou 2 semanas permanecem estratégias independentes no pool canônico.
2. **Seleção Adaptativa do Top 10 via MMR + Cobertura Submodular (Sem Cotas Rígidas):**
   * A **Opção 01** é sempre o ótimo global absoluto do período.
   * As demais vagas (até 10 opções, ordenadas monotonicamente por `totalOff`) são selecionadas por **Maximal Marginal Relevance (MMR)** + **Cobertura Submodular** com retornos decrescentes, combinando:
     * **Otimalidade relativa** ($e^{-\Delta / \sigma}$, calibrada proporcionalmente ao teto do ano/cota);
     * **Novidade no calendário** ($1 - \max \text{Jaccard}$, com bloqueio rígido de clones $\ge 80\%$);
     * **Diversidade contínua de formato** (distância de variação total entre os vetores de proporção $L_i / V$, sem degraus artificiais de tamanho mínimo fixo);
     * **Cobertura submodular** de meses distintos, **Férias de Julho**, **Recesso Fim de Ano** (classificado estritamente via `isYearEndStage`, exigindo contato real com Natal/Réveillon/Recesso MGI), **Outono/Páscoa**, **Desperdício Zero** e equilíbrio proporcional ($L_i \ge \lceil 0{,}45 \cdot V/k \rceil$), preservando também os formatos clássicos de 30 dias ($10+10+10$, $15+15$ e $15+10+5$).
3. **Melhores Janelas de Emenda do Ano (`getBestWindows`):**
   * Exibidas em card explicativo **acima** dos resultados combinados, identificando os top 4 blocos isolados de feriados do período ativo via **Peak-Anchored NMS** (sem encadeamento artificial entre meses distantes), mostrando o rendimento compacto e, quando aplicável, a opção estendida no mesmo bloco.
4. **Transparência de Feriados:**
   * A interface separa explicitamente os feriados/pontes **realmente emendados** antes ou depois das férias (`holidaysJoined` — *"Emenda:"*) dos feriados apenas **absorvidos por dentro** dos dias corridos (`holidaysInside` — *"No período:"*).

> **Princípio Algorítmico Adotado:** O motor **NÃO** esconde nem limita os melhores resultados e **NÃO** usa cotas fixas artificiais: ele encontra o ótimo global exato e adapta a diversidade do Top 10 matematicamente ao calendário, cota e restrições de cada ano.

---

## 5. Resolução da Permutação Cronológica de Multisets

Uma partição de 30 dias em 3 etapas representa um **multiset** $\{L_a, L_b, L_c\}$. Por exemplo, para $\{15, 10, 5\}$:
* Ordenação convencional da partição: $15 + 10 + 5$ (ordem decrescente de tamanho).
* **Ordem cronológica ideal no calendário:**
  * Etapa 1 (Fevereiro - Carnaval): **10 dias**
  * Etapa 2 (Agosto): **5 dias**
  * Etapa 3 (Outubro - Aparecida/Finados): **15 dias**

O motor de Programação Dinâmica avalia todas as permutações válidas no tempo $\pi(L_1, L_2, L_3)$. Isso permite que a fração de tamanho ideal seja alocada no feriado com a maior densidade de emenda daquele momento do ano, sem exigir que o maior período aconteça no início do ano.

---

## 6. Alocação Estratégica de Folgas Compensatórias (Banco de Horas Bidirecional e Fracionado)

Quando o servidor informa possuir $B$ dias de **banco de horas** (ex: $B = 2$):
1. **Regra de Não-Multiplicação:** O saldo $B$ é **estritamente consumido no máximo uma única vez** em todo o cenário ($\sum (b_{\text{antes}, i} + b_{\text{após}, i}) \le B$). Nunca se aplicam $B \times k$ dias.
2. **Alocação Bidirecional (Antes e/ou Após) e Fracionada entre Etapas:**
   * O motor avalia alocar dias de compensação **antes do início** da etapa (`compDaysBefore`, conectando dias úteis imediatamente anteriores a feriados/fins de semana) e/ou **após o término** (`compDaysAfter`), inclusive **dividindo o saldo $B$ entre etapas distintas** (ex.: 1d antes da Etapa 1 + 1d após a Etapa 3) e combinando busca global em Programação Dinâmica (`_findGlobalOptimalWithComp`) com realocação exata sobre o pool de candidatos.
3. **Respeito Estrito a Anti-Fadiga e Períodos a Evitar:**
   * Nenhuma alocação de banco de horas pode invadir `excludedPeriods` nem reduzir o intervalo entre etapas abaixo do `minGap` ativo (60d/75d no modo Anti-Fadiga ou $\ge 1$ dia útil no modo livre).
4. **Transparência Visual:** A fração contemplada indica exatamente onde o saldo foi aplicado (`+2d Banco (antes)`, `+2d Banco (após)` ou ambos), e o cálculo global registra:
   $$G_{\text{extra}} = TotalOff - (V + B)$$
   $$\text{Alavancagem} = \frac{TotalOff}{V + B}$$

---

## 7. Complexidade Assintótica e Bateria de Testes Automatizados

O algoritmo opera via **Programação Dinâmica com tabelas de prefixo**, apresentando complexidade assintótica linear $O(N)$ em relação ao número de dias do ano, operando puramente em memória e sem dependências externas.

A integridade matemática e legal é validada por uma bateria de **33 testes unitários e de integração automatizados** em `test_suite.js` (executável de forma completa ou seletiva via flags `--core`, `--ui`, `--tags`, `--colors`):
* ⚖️ **Teste 1:** Cálculo exato da Páscoa e Carnaval móveis (Meeus/Computus)
* ⚖️ **Teste 2:** Quinta-feira Santa NÃO é feriado (dia útil normal)
* ⚖️ **Teste 3:** 20 de Novembro (Consciência Negra - Lei 14.759/2023)
* ⚖️ **Teste 4:** Feriados de Salvador/BA (São João, 2 de Julho, Conceição da Praia)
* ⚖️ **Teste 5:** Carnaval no Circuito UFBA (Quarta pré-Carnaval à Quarta de Cinzas)
* ⚖️ **Teste 6:** Lógica de Pontes Enforcadas em Terças e Quintas
* ⚖️ **Teste 7:** Férias nunca iniciam em sábado, domingo ou feriado
* ⚖️ **Teste 8:** Retorno ao trabalho é obrigatoriamente um dia útil de trabalho
* ⚖️ **Teste 9:** Zero Sobreposição entre períodos de férias gerados
* ⚖️ **Teste 10:** Presença garantida de 10+10+10 e 15+10+5 no ranking
* ⚖️ **Teste 11:** Cálculo correto do multiplicador de Alavancagem
* ⚖️ **Teste 12:** Garantia de espaçamento mínimo saudável entre as etapas ($\ge 60$ dias para 3 parcelas e $\ge 75$ dias para 2)
* ⚖️ **Teste 13:** Detecção precisa de fim de período e coexistência de opções da Fronteira de Pareto
* ⚖️ **Teste 14:** Alocação proporcional de Banco de Horas sem inflacionar o saldo
* 🎨 **Teste 15:** Renderização panorâmica dos 12 meses na Fita Anual do Tempo
* ⚖️ **Teste 16:** Cálculo dinâmico das semanas de recesso do MGI para qualquer ano
* ⚖️ **Teste 17:** Preservação estrita dos Feriados Nacionais (25/12 e 01/01) em qualquer escala
* ⚖️ **Teste 18:** Injeção de Recesso MGI e Vésperas sem duplicidade de datas
* ⚖️ **Teste 19:** Otimizador respeita recesso MGI e não gasta férias em dias de recesso
* 🏷️ **Teste 20:** Motor de 30+ Roteiros Temáticos e Paleta Púrpura Nobre (Opção B)
* 🎨 **Teste 21:** Proporcionalidade exata da Fita Anual por dias reais do mês (`daysInMonth`)
* 🎨 **Teste 22:** Desacoplamento de cores no Mini-Calendário (Índigo-400 para Fins de Semana)
* 🎨 **Teste 23:** Estrutura do Itinerário Boarding Pass e Segurança de Retorno
* 👁️ **Teste 24:** Linter Automatizado de Integridade do Guia de Cores (Design System)
* ⚖️ **Teste 25:** Flexibilidade de Parcelamento a partir de 1 dia (Lei 8.112/90) e Cotas de 1 a 30 dias
* ⚖️ **Teste 26:** Contagem Escopada de Feriados no Cockpit e Não-Duplicação de Vésperas (Zero Falsa Equivalência)
* 🎨 **Teste 27:** Auditoria de Integridade e Conformidade PWA (Offline-First)
* 🎨 **Teste 28:** Validação Arquitetural do Comparador Desacoplado (Dock Flutuante + Slide-Over Drawer)
* ⚖️ **Teste 29:** Janela Interanual e Escopo de Busca (1 e 2 Anos - Art. 77 Lei 8.112/90)
* ⚖️ **Teste 30:** Exclusão Estrita de Períodos a Evitar (Colegas / Projetos / Bloqueios)
* 🎨 **Teste 31:** Interface Reativa, Fita Panorâmica e Contagem Escopada de Feriados (Ponto 2)
* ⚖️ **Teste 32:** Robustez de Parsing ISO, Exclusão Estrita sem Falhas e Fita Dinâmica (Ponto 2 Reforçado)
* ⚖️ **Teste 33:** Penalização da Armadilha Pós-Cinzas (Inibição de parcelas $\le 3$d na Quinta/Sexta pós-Carnaval)

---

## 8. Comparador Desacoplado (Dock Flutuante & Slide-Over Drawer)

Para permitir a análise lado a lado dos cenários gerados pela Fronteira de Pareto sem poluir a interface principal e sem forçar fluxos de decisão invasivos, o sistema incorpora um módulo analítico desacoplado:

1. **Dock Flutuante Inferior (`#comparatorDock`):**
   * Surge suavemente no rodapé ao selecionar o primeiro cenário para comparação (até o teto de 3 opções simultâneas).
   * Exibe chips compactos dos cenários em análise, contador em tempo real (`X / 3`), botão para limpar a seleção e gatilho de abertura do comparador.
2. **Painel Deslizante Lateral (`#comparatorDrawer`):**
   * Abre em gaveta lateral direita (*Slide-Over Drawer*) com fundo translúcido e foco analítico integral.
   * Fechamento ágil via tecla `ESC`, clique no backdrop ou botão de fechar.
3. **Diretrizes Estritas de Design Analítico:**
   * **Sem Botão "Adotar Cenário":** O comparador não força decisões de preenchimento; o servidor mantém total autonomia para transcrever as datas no seu requerimento oficial de férias.
   * **Sem Tags Temáticas no Comparador:** O painel omite badges e etiquetas lúdicas, focando 100% nas métricas técnicas:
     * Total de Dias Livres Contínuos (com destaque na melhor marca);
     * Dias de Repouso Semanal (Sáb/Dom) absorvidos;
     * Alavancagem e Ganho Líquido (+Xd);
     * Feriados e Pontes Oficiais emendados em cada etapa;
     * Intervalos de Dias Úteis de Trabalho (Combate à Fadiga) entre as etapas.
   * **Exportação Analítica:** Botão para copiar um resumo textual comparativo tabulado diretamente para a área de transferência.

---

## 9. Janela Temporal Personalizada e Períodos a Evitar (Ponto 2)

Projetado para atender servidores que iniciam o usufruto fora de janeiro (ex: cumprimento de interstício ou retorno de licença) e servidores com períodos de trabalho obrigatório (colegas em férias, fechamento de folha, projetos):

1. **Horizonte de 1 ou 2 Anos (Art. 77 Lei 8.112/90):**
   * Permite definir a data inicial de usufruto (ex.: `03/05/2027`) e escolher buscar ao longo de **1 Ano (12 meses)** ou **2 Anos (24 meses)** (limite legal de até 2 exercícios acumulados).
   * O motor calcula o calendário astronômico (Computus Meeus) e feriados oficiais para múltiplos anos em cadeia ($2027 \to 2028 \to 2029$).
2. **Exclusão Estrita de Períodos:**
   * O servidor cadastra livremente períodos de indisponibilidade (`De [data] Até [data]`) com chips de remoção rápida, sem presets engessados.
   * O otimizador descarta qualquer período candidato cujas férias coincidam com as datas a evitar, sem comprometer a busca no restante da janela.
3. **Buffer Dinâmico de Programação Dinâmica:**
   * Matriz com buffer ampliado dinamicamente (`maxDay = totalWindowDays + offset + 140`) para acomodar com segurança cenários com férias tardias, compensações e pontes ao final de janelas de 24 meses.
4. **Fita Anual Deslizante e Contagem Escopada:**
   * A fita renderiza os meses da janela ativa sem truncar parcelas com retorno no mês seguinte.
   * O cockpit contabiliza exclusivamente os feriados e pontes compreendidos dentro do intervalo ativo (zero falsa equivalência).

---

## 10. Modo Dual de Resultados, Lookahead Exato e Transparência de Dias Úteis

Para atender tanto quem busca o ranking completo pronto quanto quem prefere travar uma etapa específica primeiro (por exemplo, escolher Julho ou Carnaval e recalcular o restante do ano a partir dessa decisão), o motor oferece dois modos sincronizados que respeitam 100% dos filtros do Cockpit:

1. **Modo 1 — Cenários Completos (Ótimo Global + Curadoria Adaptativa):**
   * Calcula todas as combinações válidas via Programação Dinâmica, seleciona o Top 10 via **MMR Adaptativo + Cobertura Submodular** e moderniza a regra da partição clássica `15+10+5` para selecionar sua melhor permutação cronológica (ex.: `10+5+15` em 2027), evitando desperdício de vaga com ordem fixa subótima.
   * Exibe acima dos resultados o card educativo **"Melhores Janelas de Emenda do Ano"**.
2. **Modo 2 — Montar por Etapas (*Fix-and-Optimize* com Lookahead Exato):**
   * Permite montar o planejamento parcela a parcela (`1`, `2` ou `3` etapas), em qualquer ordem cronológica (inclusive começando por Julho ou Fim de Ano).
   * A cada escolha, o motor `getStepOptions()` pré-calcula envelopes exatos de Programação Dinâmica (`pref1`, `suff1`, `pref2`, `suff2`) para as etapas restantes, garantindo em cada card o **Teto Exato do Ano** matematicamente alcançável e a prévia do melhor complemento restante — com zero becos sem saída.
   * Aplica disjunção estrita no intervalo `[effectiveStart, returnDate)` acrescido do espaçamento mínimo (`effectiveMinGap` de 60d/75d quando Anti-Fadiga está ativo), eliminando dupla contagem de blocos compartilhados (como o circuito de Carnaval).
   * Ao completar todas as etapas, `buildCustomScenarioFromPeriods()` ordena cronologicamente as parcelas e monta o cenário final totalmente integrado à Fita Anual, Mini-Calendário, Cartão de Embarque, SEI/WhatsApp e `.ICS`.
3. **Transparência de Dias Úteis Folgados (`workingDaysSaved`):**
   * Além do total de dias corridos sem trabalhar, cards, etapas e o comparador exibem explicitamente quantos **dias úteis de expediente real** são poupados, e explicam quando o encerramento em fim de semana/feriado (`wastedEndDays > 0`) é consequência inevitável do fechamento de cota fixa (ex.: 30 dias em até 3 parcelas).

---

## 11. Arquitetura Modular do Código-Fonte

```
folga-extra/  (Aplicação: Otimiza Férias • UFBA)
├── js/
│   ├── holidays.js       # Calendário astronômico multi-ano (Meeus/Computus), parsing ISO, isFacultativoHoliday e feriados MGI/UFBA
│   ├── optimizer.js      # Motor matemático de Programação Dinâmica multi-ano, buffer adaptativo e exclusão de períodos
│   ├── ribbon.js         # Motor da Fita Anual do Tempo dinâmica (panorama contínuo de meses sincronizado e cápsula)
│   ├── mini-calendar.js  # Renderizador visual em grade 7xN dos meses de férias
│   ├── tags.js           # Motor de 30+ roteiros temáticos e arquétipos culturais/sazonais
│   ├── render.js         # Motor desacoplado de templates de cards, boarding pass e tabela corporativa SEI
│   └── app.js            # Controlador reativo, toasts, persistência, janela personalizada, períodos a evitar, comparador e exportações
├── icons/
│   └── icon.svg          # Ícone vetorial oficial PWA
├── manifest.json         # Manifesto PWA (Otimiza Férias) para instalação no celular e desktop
├── sw.js                 # Service Worker (Estratégia Cache-First para funcionamento 100% offline)
├── server.js             # Servidor estático local seguro (Express, porta 3000)
├── package.json          # Scripts `dev`, `start`, `build` e `lint`
├── index.html            # Interface moderna, offline-first com Tailwind CSS e Lucide Icons
├── ROADMAP_IDEIAS.md     # Banco organizado de evoluções futuras por frente
└── test_suite.js         # Bateria de 33 testes unitários automatizados com 100% de aprovação
```

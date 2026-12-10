# 🗺️ Roadmap & Banco de Ideias • Otimiza Férias (UFBA)

> **Propósito deste documento:** Centralizar, organizar e priorizar todas as ideias de evolução do **Otimiza Férias** — tanto melhorias técnicas e estatutárias quanto conceitos mais exploratórios, criativos e radicais inspirados em **sites modernos de compra de passagens aéreas e planejamento de viagens** (Google Flights, Skyscanner, Kayak, Hopper, Apple Wallet).
>
> **Como usar nas próximas rodadas:** Escolha 1 ou 2 blocos abaixo (por frente ou prioridade) para guiar cada nova rodada de desenvolvimento sem perder o foco nem quebrar a estabilidade atual (33/33 testes aprovados).

---

## ✈️ FRENTE 1 — Experiência "Site de Passagens Aéreas" & Design Moderno (Exploratório / Criativo)

> *Conceito central:* Fazer o planejamento de férias parecer a busca e compra do melhor bilhete de viagem do ano — leve, prazeroso, escaneável e com cara de produto moderno de turismo/aviação.

### 1.1 Barra de Busca Horizontal estilo Google Flights / Skyscanner *(Alto Impacto — Mudança Estrutural)*
- **Ideia:** Substituir ou oferecer um modo alternativo ao Cockpit em 3 cards verticais por uma **Barra de Busca Unificada horizontal** no topo da tela (similar à busca de voos):
  - `[ Lotação: SSA / UFBA ]` | `[ Cota: 30 dias ]` | `[ Trechos: 3x ]` | `[ Exercício: 2027 ]` | `[ ⚙️ Mais filtros (Banco, Recesso, Evitar datas) ]` | `[ ✈️ Buscar Férias ]`
- **Benefício:** Reduz drasticamente a altura antes dos resultados ("above the fold"), entrega sensação imediata de buscador de voos e deixa os "voos de férias" respirarem logo abaixo.
- **Rodada sugerida:** Rodada de Redesign / v4.0.

### 1.2 Mapa de Calor Mensal de Alavancagem (estilo "Price Graph" do Google Flights / Hopper)
- **Ideia:** Antes mesmo de listar os cenários, exibir um **gráfico de barras ou calendário de calor por mês** mostrando onde estão as maiores "tarifas promocionais de folga" do ano (ex.: Fevereiro com Carnaval no Circuito = 🟢 *Ótima Emenda*, Junho/Julho = 🟢 *Alta Alavancagem*, Março/Agosto = 🟡 *Normal*).
- **Benefício:** O servidor entende visualmente *por que* certos meses rendem mais descanso, exatamente como um viajante vê os meses mais baratos para voar.

### 1.3 Abas de "Tarifa de Voo" no Topo dos Resultados (Curadoria Inteligente)
- **Ideia:** Card de 3 abas grandes acima da lista de bilhetes (igual Skyscanner/Google Flights):
  1. **🏆 Melhor Equilíbrio** *(maior alavancagem com bom espaçamento)*
  2. **🔥 Máximo de Dias Livres** *(teto bruto do ano)*
  3. **🎯 Desperdício Zero / Anti-Fadiga** *(conforto máximo sem gastar fim de semana)*
- **Benefício:** Decisão em 3 segundos para quem não quer analisar 10 opções técnicas.

### 1.4 Cards de Cenário com Estética de "Bilhete Aéreo Autêntico" (Ticket Cutout & Flight Path)
- **Ideia:** Evoluir os cards de cenário para lembrar ainda mais um bilhete de voo real:
  - Recortes semicirculares laterais (picote de passagem) entre o resumo do "voo" (esquerda) e o "preço em cota / dias livres" (direita).
  - Linha de trajetória pontilhada com ícone de avião em movimento (`SSA • • • ✈️ • • • 17d LIVRES`), mostrando visualmente o salto do `1º Dia Livre` até a `Volta ao Trabalho`.
  - Selo de "Escala / Conexão" (`⏱️ 3,8 meses de expediente`) com visual de tempo de conexão entre voos.

### 1.5 Ajuste Fino Interativo de Datas ("Datas Flexíveis ±1 a ±3 dias")
- **Ideia:** Igual à grade de datas flexíveis de companhias aéreas: dentro de qualquer etapa do card, botões `[-1 dia]` e `[+1 dia]` (ou mini-slider) para deslocar o início daquela parcela e ver em tempo real o impacto no descanso total, no retorno e nos feriados emendados.
- **Benefício:** Dá sensação de controle total ao servidor sem precisar sair do cenário escolhido.

### 1.6 Modo "Explorar Estações / Destinos Temporais" (estilo *Google Flights Explore*)
- **Ideia:** Seção visual exploratória com 4 grandes cartões de temporada da Bahia:
  - 🎭 **Carnaval no Circuito**
  - 🌽 **São João & Dois de Julho**
  - 🏖️ **Férias Escolares de Julho**
  - 🎄 **Recesso de Fim de Ano**
- Clicar em um cartão já abre ou ancora as melhores combinações que incluem aquela temporada.

### 1.7 Cartão de Embarque Premium (Exportar PNG / Stories + QR Code Real)
- **Ideia:** Transformar o `#boardingPassModal` em um verdadeiro cartão estilo **Apple Wallet / Companhia Aérea**:
  - **QR Code funcional** gerado em client-side contendo o resumo do plano ou link de restauração do cenário.
  - Botão **"Baixar Bilhete como Imagem (PNG)"** (usando Canvas nativo, zero backend) pronto para enviar no WhatsApp da família ou postar nos Stories.
  - Versão visual alternativa de "Cartão Dourado (Campeã)" vs "Cartão Azul (Clássico)".

### 1.8 Evolução Visual Editorial & Tema Escuro "Voo Noturno" (Dark Mode)
- **Ideia:** Refinar o contraste e hierarquia visual (menos bordas amarelas repetitivas competindo entre si, mais respiro e foco nas métricas do bilhete) e oferecer um **Modo Noturno ("Voo Noturno / Lounge")** opcional com alternador no cabeçalho.
- **Cuidado:** Exige atualização planejada do `GUIA_CORES_SISTEMA.md` e do linter de cores (Teste #24).

---

## ⚖️ FRENTE 2 — Algoritmo & Regras Estatutárias (Lei 8.112/90 e UFBA)

### 2.1 Copiloto Interativo com Fixação de Etapa (`📌 Fixar Parcela`) *(Prioridade Alta)*
- **Ideia:** Botão `📌 Fixar esta etapa` dentro de qualquer parcela de um cenário (ou seleção manual de uma data âncora, ex.: *"Quero obrigatoriamente tirar 10 dias em Julho"*).
- **Motor:** O `VacationOptimizer` congela a parcela fixada, subtrai os dias da cota anual e roda a Programação Dinâmica para otimizar apenas as 1 ou 2 parcelas restantes, respeitando espaçamento anti-fadiga e não-sobreposição.
- **Modos:**
  1. *Alfinete no Card* (1 clique a partir de um resultado).
  2. *Construtor Guiado (Wizard)* passo a passo (Etapa 1 ➔ Etapa 2 ➔ Etapa 3).

### 2.2 Modo Auditor ("Simular Minhas Datas")
- **Ideia:** Aba dedicada onde o servidor digita as 1, 2 ou 3 datas que *já pensou em marcar* (ou já lançou no SouGov) e o sistema devolve um **Boletim de Auditoria**:
  - Validação legal (início em dia útil, sobreposição, armadilha pós-Cinzas, término em fim de semana).
  - Nota de eficiência comparada ao teto do ano (ex.: *"Seu plano rende 41d livres — ajustando a Etapa 2 em apenas +2 dias você sobe para 46d livres!"*).

### 2.3 Perfil Docente UFBA (45 dias) & Calendário Acadêmico
- **Ideia:** Além do perfil TAE/Geral (30 dias), oferecer um seletor de carreira **Docente Federal (45 dias de férias/ano)** com parcelamento em até 3 etapas e alertas de compatibilidade com os períodos letivos e recessos acadêmicos típicos da UFBA.

### 2.4 ✅ Banco de Horas Fracionado e Bidirecional (Antes/Após) *(Concluído na v3.7.4)*
- **Entregue:** O motor agora avalia alocar o saldo de Banco de Horas (`B` dias) **antes e/ou depois** das parcelas e **fracionado entre etapas**, com descoberta global em Programação Dinâmica e respeito estrito ao Anti-Fadiga e aos Períodos a Evitar.

### 2.5 Simulador Financeiro Estimado (1/3 Constitucional & Adiantamento de 13º)
- **Ideia:** Bloco opcional e 100% local (sem salvar salário) onde o servidor marca se deseja receber **adiantamento de 50% da gratificação natalina (13º)** na 1ª parcela (Art. 77/Lei 8.112 + regras SouGov, válido apenas para férias marcadas até Junho) e visualiza em qual contracheque cai o **1/3 constitucional** e o eventual adiantamento de remuneração.

---

## 🎛️ FRENTE 3 — UX, Interatividade & Comparação

### 3.1 Fita Anual Clicável (Navegação Direta por Mês)
- **Ideia:** Clicar em um mês na Fita Anual (`JAN`..`DEZ`) destaca ou filtra instantaneamente os cenários que possuem férias naquele mês — ou faz scroll direto para a etapa correspondente no card aberto.

### 3.2 Comparador Visual com Mini-Fitas Paralelas (Jan–Dez)
- **Ideia:** No topo de cada coluna do Slide-Over Drawer (`#comparatorDrawer`), renderizar uma mini-barra horizontal de 12 meses mostrando visualmente onde caem os descansos das 2 ou 3 opções lado a lado (facilitando comparar a distribuição no ano num bater de olhos).

### 3.3 ✅ Acessibilidade Avançada (Focus Trap & Leitor de Tela) *(Concluído na v3.7.0)*
- **Entregue:** *Focus trap* e restauração de foco no `#boardingPassModal` e `#comparatorDrawer`, atributos `aria-expanded`/`aria-controls`/`aria-pressed` sincronizados e navegação por teclado (`←`/`→`/`Home`/`End`) nas abas de etapas (`role="tablist"`/`role="tab"`).

### 3.4 ✅ Indicadores de Contagem nos Filtros Rápidos *(Concluído na v3.7.0)*
- **Entregue:** Contadores dinâmicos (`computeScenarioFilterCounts`) em todas as pílulas de filtro (`#filterCount_*`) com desabilitação visual automática para recortes com `0` opções.

---

## 🤝 FRENTE 4 — Equipe, Colaboração & Exportações (Zero Backend)

### 4.1 Compartilhamento por Link (URL Hash / Query State)
- **Ideia:** Botão **"Copiar Link deste Plano"** que serializa os parâmetros do cockpit e a opção escolhida na hash da URL (ex.: `#y=2027&d=30&s=3&recess=natal&opt=1`). Ao abrir o link em outro celular ou computador, o Otimiza Férias carrega exatamente o mesmo planejamento — 100% estático, sem servidor ou banco de dados.

### 4.2 Coordenação de Equipe / Setor ("Importar Datas do Colega")
- **Ideia:** Permitir exportar as datas de férias escolhidas como um pequeno código/link e o colega importar direto em **"Períodos a Evitar"** com 1 clique, facilitando escalas de setor na UFBA sem conflito de cobertura.

### 4.3 Lembretes Automáticos de Prazo SouGov / SIGRH no `.ICS`
- **Ideia:** Ao baixar o arquivo `.ICS` (Google Agenda / Outlook / Apple Calendar), incluir opcionalmente um evento de alerta **50 a 60 dias antes de cada etapa** (*"Prazo sugerido para solicitar/alterar férias no SouGov"*) para o servidor nunca perder a janela de fechamento da folha.

---

## 🏗️ FRENTE 5 — Arquitetura, PWA & Qualidade

### 5.1 ✅ PWA 100% Offline no Primeiro Acesso (Tailwind + Lucide + Confetti locais) *(Concluído na v3.7.0)*
- **Entregue:** Tailwind CSS v3 compilado localmente (`vendor/styles.css`), `vendor/lucide.min.js`, `vendor/confetti.min.js`, ícones PNG dedicados (`192`, `512`, `maskable-512`, `apple-touch-icon`), pré-cache completo no `sw.js` (`v3.7.0`) e orientações de instalação iOS/offline.

### 5.2 ✅ Expansão da Suíte de Testes Automatizados *(Concluído na v3.7.0)*
- **Entregue:** Suíte complementar `test_regressions.js` (7 testes integrados a `npm test` e `npm run build`, preservando os 33/33 da `test_suite.js`) cobrindo `isFacultativoHoliday`, persistência de `customHolidays`/`resetPreferences()`, contadores de filtros, rótulos interanuais, navegação por teclado nas abas, integridade offline/Tailwind v3 e contratos ARIA.

---

## 🎯 Sugestão de Organização para as Próximas Rodadas

| Rodada | Foco Principal | Entregas Recomendadas |
| :--- | :--- | :--- |
| **Rodada A (Travel UX)** | Aproximar de um site moderno de passagens aéreas | **1.1** Barra de busca horizontal + **1.3** Abas de tarifa (Equilíbrio / Máximo / Conforto) + **1.4** Cards estilo bilhete aéreo com trajetória |
| **Rodada B (Copiloto)** | Controle fino do servidor sobre as datas | **2.1** `📌 Fixar Parcela` + **1.5** Ajuste fino `±1 dia` + **2.2** Modo Auditor ("Simular Minhas Datas") |
| **Rodada C (Visual & Share)** | Experiência memorável e compartilhamento | **1.2** Heatmap de meses + **1.7** Bilhete PNG/QR Code + **4.1** Link compartilhável + **4.3** Lembrete SouGov no `.ICS` |
| **Rodada D (UFBA Pro)** | Regras avançadas & Comparador visual | **2.3** Perfil Docente 45d + **2.5** Simulador 1/3 e 13º + **3.2** Mini-fitas no Comparador + **3.1** Fita Anual clicável |

# 🗺️ MAPA MESTRE E ESTRUTURA DO PROJETO OTIMIZA FÉRIAS
> **Papel deste Documento:** Hub central de referência do projeto **Otimiza Férias (UFBA)**.  
> **Localização Física Oficial:** `C:\Users\nexo\github\folga-extra` *(nome histórico do repositório)*  
> **Repositório GitHub:** `https://github.com/nexo100/folga-extra`  
> **Versão Atual:** `v3.7.0` • **Estado de Qualidade:** 33 / 33 (`test_suite.js`) + 7 / 7 (`test_regressions.js`) Aprovados (100% Green)

---

## 🔗 HISTÓRICO DE CONVERSAS VINCULADAS

| Conversa | ID | Papel no Ciclo de Vida |
| :--- | :--- | :--- |
| [🔗 **Conversa 1: Análise e Reprodução de Site**](conversation://f1f763d6-076e-4543-a905-f0eaa0736efd) | `f1f763d6-076e-4543-a905-f0eaa0736efd` | Concepção, regras da Lei 8.112/90, Cockpit, Comparador, PWA, buffer de DP e blindagem de segurança. |
| [🔗 **Conversa 2: Retomada e Próximos Passos**](conversation://1c2a3b0a-fa69-4089-a588-81fff2b16f3c) | `1c2a3b0a-fa69-4089-a588-81fff2b16f3c` | Validação de ambiente, auditoria dos 33 testes e preparação dos índices estruturais. |

---

## 📂 ÁRVORE COMPLETA DE DIRETÓRIOS E ARQUIVOS

```text
folga-extra/  (Aplicação oficial: Otimiza Férias • UFBA)
│
├── 📄 index.html                     # Interface SPA completa: Cockpit (3 Cards), Fita Anual, Cards de Cenário, Dock, Drawer & Boarding Pass
├── 📄 sw.js                          # Service Worker PWA (otimiza-ferias-v3.7.0, Cache-First 100% offline local)
├── 📄 manifest.json                  # Manifesto PWA (Otimiza Férias) com ícones SVG/PNG any + maskable
├── 📄 tailwind.config.js             # Configuração Tailwind CSS v3 local (paleta brand/ufba e fontes)
├── 📄 server.js                      # Servidor estático Express seguro para preview/desenvolvimento (porta 3000)
├── 📄 package.json                   # Scripts `dev`, `start`, `build:css`, `build`, `lint` e `test`
├── 📄 test_suite.js                  # Bateria principal de 33 testes automatizados (Core, UI, Tags, Design Linter)
├── 📄 test_regressions.js            # Suíte complementar de regressão (7 testes: PWA offline, filtros, ARIA, persistência)
│
├── 📁 src/                           # Entrada de estilos Tailwind CSS v3
│   └── 📄 input.css                  # Diretivas @tailwind, foco acessível, redução de movimento e @media print
│
├── 📁 vendor/                        # Assets locais empacotados (zero dependência de CDN em runtime)
│   ├── 📄 styles.css                 # Folha de estilo Tailwind CSS v3 compilada e minificada
│   ├── 📄 lucide.min.js              # Biblioteca Lucide Icons local
│   └── 📄 confetti.min.js            # Biblioteca Canvas Confetti local
│
├── 📁 js/                            # Módulos JavaScript (Vanilla ES6)
│   ├── 📄 app.js                     # Orquestrador do estado global, persistência, contadores de filtro, focus trap e teclado
│   ├── 📄 holidays.js                # Algoritmo Meeus/Computus astronômico, helper isFacultativoHoliday, feriados Salvador/UFBA e MGI
│   ├── 📄 optimizer.js               # Motor de Programação Dinâmica, Pareto multiobjetivo, janela 1/2 anos e exclusões
│   ├── 📄 ribbon.js                  # Motor gráfico da Fita Anual do Tempo dinâmica e cápsula ultra-slim
│   ├── 📄 mini-calendar.js           # Renderizador da grade 7xN com bordas semânticas desacopladas
│   ├── 📄 tags.js                    # Motor de catalogação e 30+ arquétipos temáticos (Púrpura Nobre)
│   └── 📄 render.js                  # Motor de Renderização de Templates, Cards de Cenário, Boarding Pass e Tabela SEI
│
├── 📁 icons/                         # Ativos gráficos e ícones PWA
│   ├── 📄 icon.svg                   # Ícone vetorial oficial SVG para PWA e favicon
│   ├── 📄 icon-192.png               # Ícone PNG 192x192 (purpose: any)
│   ├── 📄 icon-512.png               # Ícone PNG 512x512 (purpose: any)
│   ├── 📄 icon-maskable-512.png      # Ícone adaptativo maskable 512x512
│   └── 📄 apple-touch-icon.png       # Ícone iOS Safari 180x180
│
├── 📁 .agents/                       # Governança mecânica e interceptadores de segurança (Camada 2)
│   ├── 📄 hooks.json                 # Registro do lifecycle hook PreToolUse
│   ├── 📄 security_gate.js           # Script que bloqueia túneis, 0.0.0.0 e consultas a IPs públicos
│   └── 📁 rules/                     # Regras locais persistentes (Camada 3)
│       └── 📄 security.md            # Diretrizes estritas de confinamento e privacidade
│
├── 📄 ROADMAP_IDEIAS.md              # Banco estruturado de ideias futuras (Travel UX, Copiloto, Regras, Colaboração, PWA)
├── 📄 STATUS_PROJETO.md              # Resumo executivo de handoff entre conversas e decisões arquiteturais
├── 📄 ESTRUTURA_PROJETO.md           # Este mapa mestre ("Link Simbólico") com todas as referências
├── 📄 REGRAS_ALGORITMO.md            # Fonte única da verdade das fórmulas matemáticas e Lei 8.112/90
├── 📄 GUIA_CORES_SISTEMA.md          # Design System oficial com inventário e hexadecimais das 8 famílias de cores
├── 📄 GEMINI.md                      # Regras mandatórias locais do agente para o projeto
└── 📄 README.md                      # Documentação pública e manual de execução de testes
```

---

## 🛡️ DIRETRIZES DE SEGURANÇA E GOVERNANÇA (3 CAMADAS)

1. **Camada 1 (Settings Nativas):** Confinamento ao workspace (`Non-Workspace File Access: Ask/Deny`).
2. **Camada 2 (Lifecycle Hooks):** Bloqueio mecânico imediato (`security_gate.js` em `.agents/` e em `~/.gemini/config/`) para comandos de tunelamento (`ngrok`, `localtunnel`, `serveo`, `cloudflared`, `ipify`, binding `0.0.0.0`).
3. **Camada 3 (Rules Persistentes):** Arquivos `GEMINI.md` e `.agents/rules/security.md` no workspace e na configuração global.

---

## 🧪 COMANDOS DE TESTE E AUDITORIA

* **Execução Completa:** `npm test` *(33/33 `test_suite.js` + 7/7 `test_regressions.js`)*
* **Compilação CSS + Validação de Sintaxe + Testes:** `npm run build` e `npm run lint`
* **Por Domínio:**
  * `node test_suite.js --core` *(24 testes: regras jurídicas e motor de DP)*
  * `node test_suite.js --ui` *(7 testes: Fita, Calendário, Comparador, PWA)*
  * `node test_suite.js --tags` *(1 teste: arquétipos temáticos)*
  * `node test_suite.js --colors` *(1 teste: linter do Design System)*
* ⚠️ **Atenção:** Jamais execute a ferramenta `view_file` diretamente no arquivo `test_suite.js`.

---

## 📋 PROMPT SUGERIDO PARA A CONVERSA DE REFERÊNCIA / ÍNDICE

> *"Esta conversa funcionará como o **Hub de Referência e Link Simbólico** do projeto Otimiza Férias (UFBA). Carregue o mapa estrutural a partir de @ESTRUTURA_PROJETO.md, @STATUS_PROJETO.md e @ROADMAP_IDEIAS.md. Não faça modificações de código nesta conversa; ela servirá como guardiã da arquitetura e das referências."*

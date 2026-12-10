/**
 * test_regressions.js - Suíte Complementar de Regressão (v3.6.0 - v3.7.0)
 * Protege melhorias de arquitetura, PWA 100% offline, contadores de filtros,
 * acessibilidade (ARIA, foco e teclado), persistência de feriados customizados
 * e normalização Tailwind CSS v3 — mantendo a test_suite.js (33/33) intocada.
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const { generateHolidays, isFacultativoHoliday } = require('./js/holidays.js');
const { VacationOptimizer, isYearEndStage, isProportionallyBalanced } = require('./js/optimizer.js');
const { generateScenarioTableHtml, buildScenarioCardHtml, buildBestWindowsCardHtml, buildGuidedPlannerHtml, buildPeriodHtml } = require('./js/render.js');
const App = require('./js/app.js');

let passed = 0;
let failed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`✅ [REG ${String(passed + failed + 1).padStart(2, '0')}] ${name}`);
    passed++;
  } catch (err) {
    console.error(`❌ [REG ${String(passed + failed + 1).padStart(2, '0')}] ${name}`);
    console.error(`   Erro: ${err.message}`);
    failed++;
  }
}

console.log('====================================================');
console.log('🛡️  SUÍTE COMPLEMENTAR DE REGRESSÃO - OTIMIZA FÉRIAS');
console.log('====================================================\n');

// 1. Helper compartilhado isFacultativoHoliday
runTest('Classificação unificada de feriados vs pontos facultativos (isFacultativoHoliday)', () => {
  assert.strictEqual(isFacultativoHoliday({ type: 'recesso', name: 'Recesso Natal' }), true);
  assert.strictEqual(isFacultativoHoliday({ type: 'vespera', name: 'Véspera de Natal' }), true);
  assert.strictEqual(isFacultativoHoliday({ type: 'ponte', name: 'Ponte MGI' }), true);
  assert.strictEqual(isFacultativoHoliday({ type: 'servidor', name: 'Dia do Servidor Público' }), true);
  assert.strictEqual(isFacultativoHoliday({ type: 'nacional', name: 'Ponto Facultativo Extra' }), true);
  assert.strictEqual(isFacultativoHoliday({ type: 'nacional', name: 'Independência do Brasil' }), false);
  assert.strictEqual(isFacultativoHoliday({ type: 'estadual', name: 'Independência da Bahia (2 de Julho)' }), false);
  assert.strictEqual(isFacultativoHoliday(null), false);
});

// 2. Contadores dinâmicos dos filtros rápidos (inclusive cota parcial com 0 em 10+10+10)
runTest('Contadores dinâmicos dos filtros rápidos (computeScenarioFilterCounts)', () => {
  const holidays2027 = generateHolidays(2027, { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true });
  const opt30 = new VacationOptimizer({ year: 2027, holidays: holidays2027 });
  const sc30 = opt30.optimize(30, 3);
  const counts30 = App.computeScenarioFilterCounts(sc30);

  assert.strictEqual(counts30.all, sc30.length, 'Filtro "all" deve refletir total de cenários');
  assert.strictEqual(counts30.top3, Math.min(3, sc30.length), 'Filtro "top3" deve contar até 3 cenários');
  assert.ok(counts30.julho >= 1, 'Cota 30d/3 etapas em 2027 deve ter pelo menos 1 cenário em Julho');
  assert.ok(counts30.fim_de_ano >= 1, 'Cota 30d/3 etapas em 2027 deve ter pelo menos 1 cenário em Fim de Ano');
  assert.ok(counts30['10+10+10'] >= 1, 'Cota 30d/3 etapas deve incluir ao menos 1 cenário 10+10+10');
  assert.ok(counts30.zero_waste >= 1, 'Deve haver ao menos 1 cenário com desperdício zero');

  const opt15 = new VacationOptimizer({ year: 2027, holidays: holidays2027 });
  const sc15 = opt15.optimize(15, 2);
  const counts15 = App.computeScenarioFilterCounts(sc15);
  assert.strictEqual(counts15['10+10+10'], 0, 'Cota de 15 dias não pode ter cenários 10+10+10');
});

// 3. Exportação interanual e branding unificado Otimiza Férias
runTest('Exportações SEI/WhatsApp preservam janela interanual e marca Otimiza Férias', () => {
  const holidays = generateHolidays([2027, 2028], { location: 'UFBA_SALVADOR', autoBridge: true });
  const opt = new VacationOptimizer({ year: 2027, holidays, windowStartDate: '2027-05-03', windowYears: 1 });
  const scenarios = opt.optimize(30, 3);
  assert.ok(scenarios.length > 0, 'Otimizador interanual deve gerar cenários');

  const label = '03/05/2027 a 02/05/2028';
  const htmlTable = generateScenarioTableHtml(scenarios[0], label);
  assert.ok(htmlTable.includes(label), 'Tabela SEI deve incluir o rótulo completo da janela interanual');
  assert.ok(htmlTable.includes('Otimiza Férias'), 'Tabela SEI deve usar a marca Otimiza Férias');
  assert.ok(!htmlTable.includes('Folga Extra'), 'Tabela SEI não deve conter marca legada Folga Extra');

  const wpp = App.generateWhatsAppMessage(scenarios[0], label);
  assert.ok(wpp.includes(label), 'Mensagem WhatsApp deve exibir janela interanual');
  assert.ok(wpp.includes('Otimiza Férias'), 'Mensagem WhatsApp deve assinar como Otimiza Férias');
  assert.ok(!wpp.includes('Folga Extra'), 'Mensagem WhatsApp não deve conter marca legada Folga Extra');
});

// 4. Persistência de feriados customizados no localStorage e resetPreferences()
runTest('Persistência de customHolidays no localStorage e restauração via resetPreferences()', () => {
  const storageMap = new Map();
  global.window = {
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k)
    }
  };
  global.document = {
    getElementById: () => null,
    querySelectorAll: () => [],
    createElement: () => ({ setAttribute: () => {}, classList: { add: () => {}, remove: () => {} }, appendChild: () => {} }),
    body: { appendChild: () => {}, classList: { add: () => {}, remove: () => {} } }
  };

  App.state.customHolidays = [{ date: '2027-08-15', name: 'Recesso do Instituto', type: 'custom' }];
  App.state.vacationDays = 20;
  App.savePreferences();

  App.state.customHolidays = [];
  App.state.vacationDays = 30;
  const loaded = App.loadPreferences();
  assert.strictEqual(loaded, true, 'loadPreferences deve retornar true ao carregar dados salvos');
  assert.strictEqual(App.state.vacationDays, 20, 'vacationDays deve ser restaurado');
  assert.strictEqual(App.state.customHolidays.length, 1, 'customHolidays deve persistir após recarga');
  assert.strictEqual(App.state.customHolidays[0].name, 'Recesso do Instituto');

  App.resetPreferences();
  assert.strictEqual(App.state.vacationDays, 30, 'resetPreferences deve restaurar cota padrão de 30d');
  assert.strictEqual(App.state.customHolidays.length, 0, 'resetPreferences deve limpar customHolidays');
  assert.strictEqual(storageMap.size, 0, 'resetPreferences deve limpar chave do localStorage');

  delete global.window;
  delete global.document;
});

// 5. Navegação por teclado nas abas de etapas (ArrowRight / ArrowLeft / Home / End)
runTest('Navegação por teclado nas abas de etapas (handleStageTabKeydown)', () => {
  const elements = {};
  const focusedIds = [];
  const makeEl = (id) => ({
    id,
    attrs: {},
    className: '',
    classList: {
      set: new Set(),
      add(c) { this.set.add(c); },
      remove(c) { this.set.delete(c); },
      contains(c) { return this.set.has(c); }
    },
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k]; },
    focus() { focusedIds.push(id); }
  });

  [0, 1, 2, 'all'].forEach(k => {
    elements[`tabBtn_0_${k}`] = makeEl(`tabBtn_0_${k}`);
    if (typeof k === 'number') {
      elements[`tabBadge_0_${k}`] = makeEl(`tabBadge_0_${k}`);
      elements[`stageContainer_0_${k}`] = makeEl(`stageContainer_0_${k}`);
      elements[`gapConnector_0_${k}`] = makeEl(`gapConnector_0_${k}`);
    }
  });
  elements['tabInfo_0'] = makeEl('tabInfo_0');

  global.document = {
    getElementById: (id) => elements[id] || null
  };
  global.window = {};

  let prevented = 0;
  const mkEvt = (key) => ({ key, preventDefault: () => { prevented++; } });

  App.handleStageTabKeydown(mkEvt('ArrowRight'), 0, 0, 3);
  assert.strictEqual(focusedIds[focusedIds.length - 1], 'tabBtn_0_1', 'ArrowRight na Etapa 1 deve focar Etapa 2');
  assert.strictEqual(elements['tabBtn_0_1'].getAttribute('aria-selected'), 'true');
  assert.strictEqual(elements['tabBtn_0_0'].getAttribute('aria-selected'), 'false');

  App.handleStageTabKeydown(mkEvt('End'), 0, 1, 3);
  assert.strictEqual(focusedIds[focusedIds.length - 1], 'tabBtn_0_all', 'End deve ir para aba Todas');
  assert.strictEqual(elements['tabBtn_0_all'].getAttribute('aria-selected'), 'true');

  App.handleStageTabKeydown(mkEvt('ArrowRight'), 0, 'all', 3);
  assert.strictEqual(focusedIds[focusedIds.length - 1], 'tabBtn_0_0', 'ArrowRight em Todas deve dar wrap para Etapa 1');

  App.handleStageTabKeydown(mkEvt('ArrowLeft'), 0, 0, 3);
  assert.strictEqual(focusedIds[focusedIds.length - 1], 'tabBtn_0_all', 'ArrowLeft na Etapa 1 deve dar wrap para Todas');

  App.handleStageTabKeydown(mkEvt('Home'), 0, 'all', 3);
  assert.strictEqual(focusedIds[focusedIds.length - 1], 'tabBtn_0_0', 'Home deve voltar à Etapa 1');
  assert.strictEqual(prevented, 5, 'Todos os 5 atalhos de teclado devem chamar preventDefault()');

  delete global.document;
  delete global.window;
});

// 6. PWA 100% offline-first & normalização Tailwind v3
runTest('Integridade do bundle PWA offline local e zero classes Tailwind v4 legadas', () => {
  const requiredLocalFiles = [
    'vendor/styles.css',
    'vendor/lucide.min.js',
    'vendor/confetti.min.js',
    'icons/icon.svg',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/icon-maskable-512.png',
    'icons/apple-touch-icon.png'
  ];
  requiredLocalFiles.forEach(rel => {
    const abs = path.join(__dirname, rel);
    assert.ok(fs.existsSync(abs), `Asset local obrigatório ausente: ${rel}`);
    assert.ok(fs.statSync(abs).size > 500, `Asset local vazio ou corrompido: ${rel}`);
  });

  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('href="vendor/styles.css"'), 'index.html deve carregar Tailwind compilado local');
  assert.ok(html.includes('src="vendor/lucide.min.js"'), 'index.html deve carregar Lucide local');
  assert.ok(html.includes('src="vendor/confetti.min.js"'), 'index.html deve carregar Confetti local');
  assert.ok(!html.includes('cdn.tailwindcss.com'), 'index.html não deve mais depender do CDN Tailwind');
  assert.ok(!html.includes('unpkg.com/lucide'), 'index.html não deve mais depender do CDN Lucide');
  assert.ok(!html.includes('cdn.jsdelivr.net/npm/canvas-confetti'), 'index.html não deve mais depender do CDN Confetti');

  const sw = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8');
  assert.ok(sw.includes('./vendor/styles.css'), 'sw.js deve pré-cachear vendor/styles.css');
  assert.ok(sw.includes('./vendor/lucide.min.js'), 'sw.js deve pré-cachear vendor/lucide.min.js');
  assert.ok(sw.includes('./icons/icon-192.png'), 'sw.js deve pré-cachear icon-192.png');

  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));
  const hasMaskable = manifest.icons.some(ic => ic.purpose === 'maskable');
  const hasAnyPng512 = manifest.icons.some(ic => ic.type === 'image/png' && ic.sizes === '512x512' && ic.purpose === 'any');
  assert.ok(hasMaskable, 'manifest.json deve declarar ícone com purpose "maskable"');
  assert.ok(hasAnyPng512, 'manifest.json deve declarar ícone PNG 512x512 com purpose "any"');

  const filesToScan = [
    'index.html',
    'js/app.js',
    'js/render.js',
    'js/ribbon.js',
    'js/mini-calendar.js',
    'js/tags.js'
  ];
  const v4Pattern = /\b(shadow-2?xs|backdrop-blur-xs)\b/;
  filesToScan.forEach(rel => {
    const content = fs.readFileSync(path.join(__dirname, rel), 'utf8');
    assert.strictEqual(v4Pattern.test(content), false, `Classe Tailwind v4 legada encontrada em ${rel}`);
  });
});

// 7. Contratos de acessibilidade ARIA nos templates e no HTML
runTest('Contratos ARIA (aria-expanded, aria-controls, aria-pressed e role=tablist)', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('id="btnToggleCustomWindow" aria-expanded="true" aria-controls="customWindowSection"'));
  assert.ok(html.includes('id="btnToggleHolidayList" onclick="toggleHolidayList()" aria-expanded="false" aria-controls="holidayListSection"'));
  assert.ok(html.includes('id="filterCount_all"') && html.includes('id="filterCount_zero_waste"'));

  const mockScenario = {
    split: [10, 10, 10],
    vacationDays: 30,
    compensationDays: 0,
    totalOff: 44,
    extraGain: 14,
    leverage: '1.47',
    totalWasted: 0,
    category: 'Campeã',
    partitionKey: '10+10+10',
    periods: []
  };
  const cardHtml = buildScenarioCardHtml(mockScenario, 0, true, true, false, { text: 'Teste', style: '' }, '', '', '', false);
  const expandedCardHtml = buildScenarioCardHtml(mockScenario, 0, true, true, false, { text: 'Teste', style: '' }, '', '', '', false, '', 0, true);
  assert.ok(cardHtml.includes('id="scenarioToggleBtn_0"'), 'Card deve expor ID do botão acordeão');
  assert.ok(cardHtml.includes('aria-expanded="false"'), 'Cards de cenário devem iniciar recolhidos com aria-expanded="false"');
  assert.ok(expandedCardHtml.includes('aria-expanded="true"'), 'Card expandido deve declarar aria-expanded="true"');
  assert.ok(cardHtml.includes('aria-controls="scenarioBody_0"'), 'Botão acordeão deve declarar aria-controls');
  assert.ok(cardHtml.includes('aria-pressed="false"'), 'Botão Comparar deve declarar aria-pressed');

  const appSrc = fs.readFileSync(path.join(__dirname, 'js/app.js'), 'utf8');
  assert.ok(appSrc.includes('role="tablist"') && appSrc.includes('role="tab"'), 'Abas de etapas devem usar semântica ARIA tablist/tab');
  assert.ok(appSrc.includes('trapFocusInContainer'), 'app.js deve implementar focus trap para modal e drawer');
});

// 8. Integridade de tags <i data-lucide="..."> (evita duplicação pelo HTML5 Adoption Agency e destruição de DOM)
runTest('Integridade de fechamento de todas as tags <i data-lucide> nos templates HTML/JS', () => {
  const filesToScan = [
    'index.html',
    'js/app.js',
    'js/render.js',
    'js/ribbon.js',
    'js/mini-calendar.js',
    'js/tags.js'
  ];
  filesToScan.forEach(rel => {
    const content = fs.readFileSync(path.join(__dirname, rel), 'utf8');
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      const opens = (line.match(/<i\b[^>]*>/g) || []).length;
      const closes = (line.match(/<\/i>/g) || []).length;
      assert.strictEqual(opens, closes, `Tag <i> mal fechada em ${rel}:${idx + 1} -> ${line.trim()}`);
    });
  });
});

// 9. Ergonomia da Fita Anual: auto-cápsula ao rolar, sem jargão "Modo Cápsula (36px)" e grade responsiva mobile
runTest('Ergonomia da Fita Anual (auto-cápsula no scroll, controles discretos e grade 3/4/6/12)', () => {
  const ribbonSrc = fs.readFileSync(path.join(__dirname, 'js/ribbon.js'), 'utf8');
  assert.ok(!ribbonSrc.includes('Modo Cápsula'), 'Fita Anual não deve exibir botão explícito "Modo Cápsula"');
  assert.ok(!ribbonSrc.includes('(36px)'), 'Fita Anual não deve expor medida técnica "(36px)" na interface');
  assert.ok(ribbonSrc.includes('grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12'), 'Grade de meses deve ser responsiva em 3/4/6/12 colunas');

  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(!html.includes('id="annualRibbonContainer" class="sticky'), 'Fita panorâmica completa não deve ficar sticky bloqueando metade da tela');
  assert.ok(html.includes('id="annualRibbonFloatingHud"'), 'index.html deve declarar container da cápsula flutuante automática');
  assert.ok(html.includes('id="annualRibbonFloatingPopover"'), 'index.html deve declarar popover opcional de 12 meses para a cápsula');

  assert.strictEqual(typeof App.syncFloatingRibbonHud, 'function', 'app.js deve exportar syncFloatingRibbonHud');
  assert.strictEqual(typeof App.toggleFloatingRibbonExpand, 'function', 'app.js deve exportar toggleFloatingRibbonExpand');
});

// 10. Motor Exato Completo (sem corte slice(0,25)) + Camada A (Clustering < 80% + Variações Inline)
runTest('Motor exato sem truncamento de partições + Camada A (zero clones >= 80% e seletor inline)', () => {
  const holidays2027 = generateHolidays(2027, { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true });
  const opt2027 = new VacationOptimizer({ year: 2027, holidays: holidays2027 });
  const sc2027 = opt2027.optimize(30, 3);
  assert.ok(sc2027.length >= 5, 'Deve retornar opções diversificadas em 2027');
  assert.ok(sc2027[0].totalOff >= 56, `Campeã de 2027 (30d/3x) deve atingir ótimo global >= 56d (obtido: ${sc2027[0].totalOff}d)`);
  assert.strictEqual(sc2027[0].totalWasted, 0, 'Campeã de 2027 não deve desperdiçar dias úteis em fins de semana');

  // Verifica ótimo global em 2028 (onde o antigo corte slice(0,25) perdia partições com 1–4d e caía para 51d)
  const holidays2028 = generateHolidays(2028, { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true });
  const opt2028 = new VacationOptimizer({ year: 2028, holidays: holidays2028 });
  const sc2028 = opt2028.optimize(30, 3);
  assert.ok(sc2028[0].totalOff >= 54, `Campeã de 2028 (30d/3x) deve atingir ótimo global >= 54d (obtido: ${sc2028[0].totalOff}d)`);

  // Verifica diversidade real (nenhum par no Top 10 deve ser clone >= 80% Jaccard)
  const daySet = (sc) => {
    const s = new Set();
    sc.periods.forEach(p => {
      const cur = new Date(p.effectiveStart);
      while (cur < p.returnDate) {
        s.add(cur.toISOString().slice(0, 10));
        cur.setDate(cur.getDate() + 1);
      }
    });
    return s;
  };
  for (let i = 0; i < sc2027.length; i++) {
    for (let j = i + 1; j < sc2027.length; j++) {
      const a = daySet(sc2027[i]);
      const b = daySet(sc2027[j]);
      let inter = 0;
      a.forEach(d => { if (b.has(d)) inter++; });
      const jaccard = inter / (a.size + b.size - inter);
      assert.ok(jaccard < 0.80, `Clones detectados entre Opção ${i + 1} e Opção ${j + 1} (Jaccard=${(jaccard * 100).toFixed(1)}%)`);
    }
  }

  // Verifica preservação de empates ótimos (Janeiro pré-Carnaval e Fevereiro pós-Carnaval, ambos 56d w=0 em 2027)
  const hasPreCarnavalChamp = sc2027.some(sc => sc.totalOff === 56 && sc.periods[0].startDate.getMonth() === 0);
  const hasPostCarnavalChamp = sc2027.some(sc => sc.totalOff === 56 && sc.periods[0].startDate.getMonth() === 1);
  assert.ok(hasPreCarnavalChamp && hasPostCarnavalChamp, 'Empate de 56d em 2027 deve preservar tanto Janeiro pré-Carnaval quanto Fevereiro pós-Carnaval');

  // Verifica ordenação monotônica por descanso real e diversidade adaptativa (sem cotas rígidas)
  for (let i = 1; i < sc2027.length; i++) {
    assert.ok(sc2027[i - 1].totalOff >= sc2027[i].totalOff, `Ranking deve ser monotônico: Opção ${i} (${sc2027[i - 1].totalOff}d) >= Opção ${i + 1} (${sc2027[i].totalOff}d)`);
  }
  const propBalanced2027 = sc2027.filter(sc => isProportionallyBalanced(sc, 30, 3)).length;
  assert.ok(propBalanced2027 >= 3, `Curadoria adaptativa MMR em 2027 (30d/3x) deve oferecer múltiplas opções proporcionalmente equilibradas (obtido: ${propBalanced2027})`);

  // Verifica que cota parcial (20d/3x) adapta equilíbrio proporcionalmente (sem suprimir 4+6+10 por degrau artificial >=5d)
  const sc2027_20 = opt2027.optimize(20, 3);
  assert.ok(sc2027_20.length >= 5 && sc2027_20[0].totalOff >= 46, 'Cota 20d/3x em 2027 deve atingir teto >= 46d');
  assert.ok(sc2027_20.some(sc => isProportionallyBalanced(sc, 20, 3) && sc.totalOff >= 44), 'Cota 20d/3x deve destacar opção proporcionalmente equilibrada de >= 44d sem degrau rígido >= 5d');

  // Verifica que TODA micro-variação agrupada varia no máximo ±2 dias em início, fim e duração de cada etapa
  sc2027.forEach((canon, idx) => {
    (canon.variants || []).forEach((v, vi) => {
      assert.strictEqual(v.periods.length, canon.periods.length, `Variação ${vi} da Opção ${idx + 1} deve ter mesmo nº de etapas`);
      v.periods.forEach((vp, pi) => {
        const cp = canon.periods[pi];
        const dStart = Math.abs(Math.round((vp.startDate - cp.startDate) / 86400000));
        const dEnd = Math.abs(Math.round((vp.endDate - cp.endDate) / 86400000));
        const dLen = Math.abs(vp.length - cp.length);
        assert.ok(dStart <= 2 && dEnd <= 2 && dLen <= 2,
          `Variação ${vi} da Opção ${idx + 1} excedeu ±2d na Etapa ${pi + 1} (Δstart=${dStart}, Δend=${dEnd}, Δlen=${dLen})`);
      });
    });
  });

  // Verifica agrupamento de micro-variações e troca inline via selectScenarioVariant
  const withVariantsIdx = sc2027.findIndex(sc => Array.isArray(sc.variants) && sc.variants.length > 0);
  assert.ok(withVariantsIdx >= 0, 'Ao menos uma opção canônica deve agrupar micro-variações próximas');
  const rootSc = sc2027[withVariantsIdx];
  const barHtml = App.buildVariantsBarHtml(rootSc, withVariantsIdx, -1);
  assert.ok(barHtml.includes(`id="scenarioVariantsBar_${withVariantsIdx}"`), 'Barra de variações inline deve ser renderizada');
  assert.ok(barHtml.includes(`selectScenarioVariant(${withVariantsIdx}, 0)`), 'Botão de troca para variação 0 deve existir');

  // Testa troca de estado no controlador App sem DOM
  App.state.canonicalScenarios = sc2027.map(s => { s._activeVariantIdx = -1; return s; });
  App.state.currentScenarios = [...sc2027];
  const switched = App.selectScenarioVariant(withVariantsIdx, 0);
  assert.strictEqual(switched, true, 'selectScenarioVariant deve retornar true ao ativar variação 0');
  assert.deepStrictEqual(App.state.currentScenarios[withVariantsIdx].split, rootSc.variants[0].split, 'Cenário ativo deve refletir split da variação selecionada');
  App.selectScenarioVariant(withVariantsIdx, -1);
  assert.deepStrictEqual(App.state.currentScenarios[withVariantsIdx].split, rootSc.split, 'Voltar para -1 deve restaurar a estratégia principal');
});

// 11. Banco de Horas (Antes/Após + Divisão entre Etapas + Respeito Estrito ao Anti-Fadiga)
runTest('Banco de Horas antes/após, divisão entre etapas e respeito estrito ao Anti-Fadiga (minGap >= 60d)', () => {
  const holidays2027 = generateHolidays(2027, { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true });
  const baseOpt = new VacationOptimizer({ year: 2027, holidays: holidays2027, compensationDays: 0, distributeThroughoutYear: true });
  const baseSc = baseOpt.optimize(30, 3);

  const compOpt = new VacationOptimizer({ year: 2027, holidays: holidays2027, compensationDays: 2, distributeThroughoutYear: true });
  const compSc = compOpt.optimize(30, 3);

  assert.ok(compSc.length > 0, 'Otimizador com banco de horas + anti-fadiga deve gerar cenários');
  assert.ok(compSc[0].totalOff >= baseSc[0].totalOff + 2, `Banco de 2 dias deve ampliar o descanso real (base=${baseSc[0].totalOff}d, comp=${compSc[0].totalOff}d)`);

  // Garante que NENHUM cenário com Anti-Fadiga viola o gap mínimo de 60 dias após aplicar banco antes/após
  compSc.forEach((sc, idx) => {
    for (let i = 1; i < sc.periods.length; i++) {
      const gap = Math.round((sc.periods[i].effectiveStart - sc.periods[i - 1].returnDate) / (1000 * 60 * 60 * 24));
      assert.ok(gap >= 60, `Anti-Fadiga violado após banco de horas na Opção ${idx + 1} (gap=${gap}d < 60d)`);
    }
  });

  // Verifica evaluatePeriod com compensação ANTES (compDaysBefore > 0)
  const evalBefore = compOpt.evaluatePeriod(new Date(2027, 4, 3), 10, 0, 1);
  assert.ok(evalBefore, 'evaluatePeriod deve aceitar compDaysBefore > 0');
  assert.strictEqual(evalBefore.compDaysBefore, 1, 'compDaysBefore deve ser preservado no objeto avaliado');
  assert.strictEqual(evalBefore.compDaysApplied, 1, 'compDaysApplied deve refletir a soma de antes + após');
});

// 12. Regras de Feriados/Pontes (sem ponte fantasma em Véspera), Janela 2 Anos e Separação Emenda vs No Período
runTest('Sem ponte MGI fantasma em Véspera, classificação de Recesso em janela 2 anos e distinção Emenda vs No período', () => {
  // 2027: 31/12 cai numa sexta (Véspera); 2026: 31/12 cai numa quinta (Véspera) -> não pode gerar ponte fantasma em 30/12 ou 01/01!
  const hols2026 = generateHolidays(2026, { location: 'UFBA_SALVADOR', autoBridge: true, recessShift: 'none', includeVesperas: true });
  const phantomBridge = hols2026.find(h => h.type === 'ponte' && h.name.toLowerCase().includes('véspera'));
  assert.strictEqual(phantomBridge, undefined, `Não deve existir ponte MGI gerada a partir de Véspera (encontrado: ${phantomBridge && phantomBridge.name})`);

  // Janela personalizada de 2 anos: etapas em meses fora de dezembro do 2º ano não podem ser rotuladas como "Recesso Fim de Ano"
  const holsMulti = generateHolidays([2027, 2028, 2029], { location: 'UFBA_SALVADOR', autoBridge: true });
  const opt2y = new VacationOptimizer({ year: 2027, holidays: holsMulti, windowStartDate: '2027-05-03', windowYears: 2 });
  const sc2y = opt2y.optimize(30, 3);
  assert.ok(sc2y.length > 0, 'Janela personalizada de 2 anos deve gerar cenários');
  sc2y.forEach(sc => {
    if (sc.category === 'Recesso Fim de Ano') {
      const hasRealDec = sc.periods.some(p =>
        p.startDate.getMonth() === 11 || p.endDate.getMonth() === 11 || p.startDate.getFullYear() < p.endDate.getFullYear()
      );
      assert.ok(hasRealDec, 'Cenário rotulado como Recesso Fim de Ano em janela de 2 anos deve realmente tocar Dezembro/virada');
    }
  });

  // Separação visual entre holidaysJoined ("Emenda:") e holidaysInside ("No período:") no render.js
  const opt2027 = new VacationOptimizer({ year: 2027, holidays: generateHolidays(2027, { location: 'UFBA_SALVADOR', autoBridge: true }) });
  // 15 dias cobrindo Corpus Christi (27/05/2027) por dentro
  const evalInside = opt2027.evaluatePeriod(new Date(2027, 4, 24), 15);
  assert.ok(evalInside.holidaysInside.length > 0, 'Período de 15d a partir de 24/05/2027 deve conter feriado interno');
  const mockSc = {
    split: [15], vacationDays: 15, compensationDays: 0, totalOff: evalInside.totalOff,
    extraGain: evalInside.totalOff - 15, leverage: (evalInside.totalOff / 15).toFixed(2),
    totalWasted: evalInside.wastedEndDays, category: 'Teste', periods: [evalInside]
  };
  const periodHtml = App.buildPeriodHtml(mockSc, 0, evalInside, 0, opt2027, App.state);
  assert.ok(periodHtml.includes('No período:'), 'Feriado absorvido dentro dos dias corridos deve aparecer como "No período:" e não como "Emenda:"');
});

// 13. Classificação precisa de Fim de Ano (sem falso positivo no início de Dez), Melhores Janelas do Ano e rótulo 1º Dia Livre
runTest('Classificação real de Fim de Ano (2025-2028), Melhores Janelas do Ano acima dos resultados e rótulo exato de Emenda', () => {
  for (const yr of [2025, 2026, 2027, 2028]) {
    const hols = generateHolidays(yr, { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true });
    const opt = new VacationOptimizer({ year: yr, holidays: hols });
    const scs = opt.optimize(30, 3);

    // Nenhum cenário rotulado como Fim de Ano pode falhar no critério real isYearEndStage
    scs.forEach((sc, idx) => {
      if ((sc.category || '').toLowerCase().includes('fim de ano')) {
        assert.ok(sc.periods.some(isYearEndStage), `Ano ${yr} Opção ${idx + 1} rotulada como Fim de Ano sem etapa real de Natal/Réveillon`);
      }
    });

    // getBestWindows retorna até 4 janelas distintas, com ganho real >= +5d e sem encadeamento entre meses distantes
    const wins = opt.getBestWindows(4);
    assert.ok(wins.length >= 3 && wins.length <= 4, `Ano ${yr} deve gerar 3–4 melhores janelas (obtido: ${wins.length})`);
    wins.forEach((w, wi) => {
      assert.ok(w.peakGain >= 5, `Janela ${wi + 1} de ${yr} deve ter ganho >= +5d`);
      assert.ok(w.primary.totalOff > w.primary.markDays, `Janela ${wi + 1} de ${yr} deve ter totalOff > markDays`);
      if (w.secondary) {
        const aS = w.primary.startDate.getTime();
        const aE = w.primary.endDate.getTime();
        const bS = w.secondary.startDate.getTime();
        const bE = w.secondary.endDate.getTime();
        assert.ok(aS <= bE && bS <= aE, `Alternativa da janela "${w.title}" (${yr}) deve ancorar nos mesmos dias marcados`);
      }
    });
  }

  // Falso positivo histórico: 23/11 a 04/12/2026 NÃO é Recesso Fim de Ano
  const earlyDecMock = {
    split: [12],
    periods: [{ startDate: new Date(2026, 10, 23), endDate: new Date(2026, 11, 4), returnDate: new Date(2026, 11, 7) }],
    category: 'Alta Alavancagem'
  };
  assert.strictEqual(isYearEndStage(earlyDecMock.periods[0]), false, '23/11–04/12 não deve ser classificado como Recesso Fim de Ano');
  assert.strictEqual(App.matchesScenarioFilter(earlyDecMock, 0, 'fim_de_ano'), false, 'Filtro Fim de Ano não deve capturar parcela 23/11–04/12');

  // Renderização do card "Melhores Janelas do Ano" acima da barra de filtros em index.html
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const posBest = html.indexOf('id="bestWindowsContainer"');
  const posFilters = html.indexOf('id="scenarioFiltersBar"');
  const posScenarios = html.indexOf('id="scenariosContainer"');
  assert.ok(posBest > 0 && posBest < posFilters && posFilters < posScenarios, 'Card Melhores Janelas do Ano deve ficar acima da barra de filtros e dos cenários');

  const opt2027 = new VacationOptimizer({ year: 2027, holidays: generateHolidays(2027, { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true }) });
  const winsHtml = buildBestWindowsCardHtml(opt2027.getBestWindows(4), '2027');
  assert.ok(winsHtml.includes('id="bestWindowsCard"') && winsHtml.includes('Melhores Janelas de Emenda'), 'Card explicativo de Melhores Janelas deve renderizar corretamente');

  // Rótulo do 1º Dia Livre Real quando effectiveStart é dia útil de feriado (ex: Quarta pré-Carnaval 03/02/2027)
  const carnavalP = opt2027.evaluatePeriod(new Date(2027, 1, 11), 10);
  const mockCarnavalSc = {
    split: [10], vacationDays: 10, compensationDays: 0, totalOff: carnavalP.totalOff,
    extraGain: carnavalP.totalOff - 10, leverage: (carnavalP.totalOff / 10).toFixed(2),
    totalWasted: carnavalP.wastedEndDays, category: 'Campeã', periods: [carnavalP]
  };
  const carnavalHtml = App.buildPeriodHtml(mockCarnavalSc, 0, carnavalP, 0, opt2027, App.state);
  assert.ok(carnavalHtml.includes('Emenda de Feriado'), 'Quando 1º Dia Livre Real cai em feriado de dia de semana (ex: Quarta pré-Carnaval), rótulo deve indicar "Emenda de Feriado" e não "Início de Férias"');
});

// 14. Modo Guiado por Etapas (Fix-and-Optimize com Lookahead Exato), Dias Úteis e Regra 15+10+5 Modernizada
runTest('Modo Guiado por Etapas (Lookahead Exato), Anti-Dupla-Contagem, Dias Úteis e 15+10+5 Modernizado', () => {
  // 14.1 Equivalência exata entre o teto de lookahead do Passo 1 e o ótimo global da DP em múltiplos contextos
  const oracleContexts = [
    { label: '2025 30d/3x', year: 2025, totalDays: 30, splitCount: 3, opts: {}, holOpts: { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true } },
    { label: '2026 30d/3x', year: 2026, totalDays: 30, splitCount: 3, opts: {}, holOpts: { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true } },
    { label: '2027 30d/3x', year: 2027, totalDays: 30, splitCount: 3, opts: {}, holOpts: { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true } },
    { label: '2028 30d/3x', year: 2028, totalDays: 30, splitCount: 3, opts: {}, holOpts: { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true } },
    { label: '2027 30d/2x', year: 2027, totalDays: 30, splitCount: 2, opts: {}, holOpts: { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true } },
    { label: '2027 20d/3x', year: 2027, totalDays: 20, splitCount: 3, opts: {}, holOpts: { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true } },
    { label: '2027 30d/3x Anti-Fadiga', year: 2027, totalDays: 30, splitCount: 3, opts: { distributeThroughoutYear: true }, holOpts: { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true } },
    { label: '2027 30d/3x Recesso Natal', year: 2027, totalDays: 30, splitCount: 3, opts: {}, holOpts: { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true, recessShift: 'natal' } },
    { label: '2027 30d/3x Bloqueio Fev', year: 2027, totalDays: 30, splitCount: 3, opts: { excludedPeriods: [{ start: '2027-02-01', end: '2027-02-28' }] }, holOpts: { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true } },
    { label: '2027 30d/3x Banco=2', year: 2027, totalDays: 30, splitCount: 3, opts: { compensationDays: 2 }, holOpts: { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true } }
  ];

  for (const ctx of oracleContexts) {
    const hols = generateHolidays(ctx.year, ctx.holOpts);
    const opt = new VacationOptimizer({ year: ctx.year, holidays: hols, ...ctx.opts });
    const globalBest = opt.optimize(ctx.totalDays, ctx.splitCount)[0];
    assert.ok(globalBest, `Contexto ${ctx.label} deve produzir ótimo global`);

    const step1 = opt.getStepOptions(ctx.totalDays, ctx.splitCount, [], { limit: 12 });
    assert.ok(step1.options.length > 0, `Contexto ${ctx.label} deve oferecer opções no Passo 1`);
    const hasComp = (ctx.opts.compensationDays || 0) > 0;
    if (!hasComp) {
      assert.strictEqual(
        step1.globalBestTotalOff,
        globalBest.totalOff,
        `Teto do Passo 1 (${step1.globalBestTotalOff}d) em ${ctx.label} deve igualar exatamente o ótimo global (${globalBest.totalOff}d)`
      );
    } else {
      assert.strictEqual(
        step1.options[0].compIncludedInCeiling,
        false,
        `Com Banco de Horas no Passo 1 em ${ctx.label}, teto base deve sinalizar compIncludedInCeiling=false`
      );
    }

    // Percorrer a melhor escolha passo a passo e confirmar que o cenário final atinge o teto prometido
    let locked = [];
    let current = step1;
    for (let s = 0; s < ctx.splitCount; s++) {
      assert.ok(current.options.length > 0, `Passo ${s + 1} em ${ctx.label} não pode ficar sem saída`);
      const pick = current.options[0];
      locked = [...locked, pick.period];
      if (s < ctx.splitCount - 1) {
        current = opt.getStepOptions(ctx.totalDays, ctx.splitCount, locked, { limit: 12 });
        const nextIncludesComp = current.options[0] && current.options[0].compIncludedInCeiling;
        if (!hasComp || !nextIncludesComp) {
          assert.strictEqual(
            current.globalBestTotalOff,
            pick.maxAchievableTotalOff,
            `Teto no Passo ${s + 2} (${current.globalBestTotalOff}d) em ${ctx.label} deve bater com o prometido (${pick.maxAchievableTotalOff}d)`
          );
        } else {
          assert.ok(
            current.globalBestTotalOff >= pick.maxAchievableTotalOff,
            `Teto final com Banco de Horas (${current.globalBestTotalOff}d) em ${ctx.label} deve ser >= teto base (${pick.maxAchievableTotalOff}d)`
          );
        }
      }
    }
    const assembled = opt.buildCustomScenarioFromPeriods(locked, ctx.totalDays);
    assert.ok(assembled, `Cenário montado em ${ctx.label} deve ser válido`);
    assert.strictEqual(
      assembled.totalOff,
      globalBest.totalOff,
      `Cenário montado em ${ctx.label} (${assembled.totalOff}d) deve atingir exatamente o ótimo global (${globalBest.totalOff}d)`
    );
  }

  // 14.2 Anti-Dupla-Contagem estrita: travar 11/02–20/02/2027 (Carnaval) deve rejeitar 25/01–02/02 (que compartilha 03/02–10/02)
  const hols2027 = generateHolidays(2027, { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true });
  const opt2027 = new VacationOptimizer({ year: 2027, holidays: hols2027 });
  const carnavalLock = opt2027.evaluatePeriod(new Date(2027, 1, 11), 10);
  const step2AfterCarnaval = opt2027.getStepOptions(30, 3, [carnavalLock], { limit: 20 });
  const lockEffMs = carnavalLock.effectiveStart.getTime();
  const lockRetMs = carnavalLock.returnDate.getTime();

  step2AfterCarnaval.options.forEach((o) => {
    const p = o.period;
    const isJan25 = p.startDate.getFullYear() === 2027 && p.startDate.getMonth() === 0 && p.startDate.getDate() === 25;
    assert.strictEqual(isJan25, false, '25/01–02/02/2027 compartilha o bloco de Carnaval (03/02–10/02) e NUNCA pode ser oferecido após travar 11/02–20/02');
    const disjoint = p.returnDate.getTime() <= lockEffMs || lockRetMs <= p.effectiveStart.getTime();
    assert.strictEqual(disjoint, true, `Etapa ${p.startDate.toISOString().slice(0, 10)} deve ser estritamente disjunta em [effectiveStart, returnDate) da etapa travada`);
  });

  // 14.3 Escolher Julho PRIMEIRO (ordem arbitrária) cumpre exatamente o teto prometido e ordena cronologicamente no final
  const step1Jul = opt2027.getStepOptions(30, 3, [], { monthFilter: 'jul_set', limit: 10 });
  assert.ok(step1Jul.options.length > 0, 'Filtro Jul–Set no Passo 1 deve retornar opções válidas');
  const julPick = step1Jul.options[0];
  const step2Jul = opt2027.getStepOptions(30, 3, [julPick.period], { limit: 10 });
  assert.strictEqual(step2Jul.globalBestTotalOff, julPick.maxAchievableTotalOff, 'Passo 2 após travar Julho deve manter exatamente o teto prometido');
  const step3Jul = opt2027.getStepOptions(30, 3, [julPick.period, step2Jul.options[0].period], { limit: 10 });
  const finalJul = opt2027.buildCustomScenarioFromPeriods(
    [julPick.period, step2Jul.options[0].period, step3Jul.options[0].period],
    30
  );
  assert.strictEqual(finalJul.totalOff, julPick.maxAchievableTotalOff, 'Cenário final após começar por Julho deve atingir o teto exato prometido');
  for (let i = 1; i < finalJul.periods.length; i++) {
    assert.ok(
      finalJul.periods[i - 1].startDate.getTime() < finalJul.periods[i].startDate.getTime(),
      'Períodos do cenário montado devem estar ordenados cronologicamente'
    );
  }

  // 14.4 Regra legada 15+10+5 modernizada: 2027 Top 10 não deve ter slot fraco (<53d) e preserva partição 15+10+5
  const top2027 = opt2027.optimize(30, 3);
  const minTop10 = Math.min(...top2027.map(s => s.totalOff));
  assert.ok(minTop10 >= 53, `Top 10 de 2027 não deve desperdiçar vaga com cenário fraco (<53d); mínimo obtido: ${minTop10}d`);
  assert.ok(
    top2027.some(s => Array.isArray(s.partition) && s.partition.join('+') === '15+10+5'),
    'Top 10 de 2027 deve incluir a partição clássica 15+10+5 na sua melhor permutação cronológica'
  );

  // 14.5 Transparência de Dias Úteis (workingDaysSaved) e integridade HTML/Lucide do Modo Guiado
  const mockTheme = { text: 'Teste', style: 'bg-amber-50 text-amber-900 border-amber-200' };
  const periodHtml = buildPeriodHtml(top2027[0], 0, top2027[0].periods[0], 0, opt2027, App.state);
  const cardHtml = buildScenarioCardHtml(top2027[0], 0, true, true, false, mockTheme, '', '', periodHtml);
  const guidedCardHtml = buildScenarioCardHtml(finalJul, 'guided', true, true, false, mockTheme, '', '', '');
  assert.ok(cardHtml.includes('úteis'), 'Card do cenário deve exibir transparência de Dias Úteis sem expediente');
  assert.ok(periodHtml.includes('úteis'), 'Etapa do cenário deve exibir transparência de Dias Úteis folgados');
  assert.ok(guidedCardHtml.includes('SEU ROTEIRO') && guidedCardHtml.includes("toggleScenario('guided')"), 'Card do Modo Guiado deve renderizar badge SEU ROTEIRO e handlers com string citada');

  const guidedHtml = buildGuidedPlannerHtml({
    stepData: step1Jul,
    lockedPeriods: [],
    finalScenario: null,
    totalDays: 30,
    splitCount: 3,
    monthFilter: 'jul_set',
    durationFilter: 'all',
    optimizer: opt2027,
    state: App.state
  });
  assert.ok(guidedHtml.includes('id="guidedPlannerHeader"') && guidedHtml.includes('Montar Férias por Etapas'), 'HTML do Modo Guiado deve renderizar cabeçalho da etapa');
  assert.ok(guidedHtml.includes('Teto do ano'), 'HTML do Modo Guiado deve exibir o teto exato do ano');
  const openIcons = (guidedHtml.match(/<i\s+data-lucide=/g) || []).length;
  const closeIcons = (guidedHtml.match(/<\/i>/g) || []).length;
  assert.strictEqual(openIcons, closeIcons, `Tags <i data-lucide> do Modo Guiado devem estar balanceadas (${openIcons} vs ${closeIcons})`);

  // HTML do switcher de modos em index.html
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('id="resultsModeSwitcher"') && html.includes('id="btnModeGuided"') && html.includes('id="guidedPlannerContainer"'), 'index.html deve conter o seletor de modos e o container do Modo Guiado');
});

// 15. Redesign Limpo de Resultados (Buscador de Passagens, Recolhido por Padrão, Barra Compacta e Modal de Calendários)
runTest('Redesign Limpo de Resultados: Linha Enxuta, Recolhido por Padrão, Janelas Recolhíveis e Modal Ampliado', () => {
  const hols2027 = generateHolidays(2027, { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true });
  const opt2027 = new VacationOptimizer({ year: 2027, holidays: hols2027 });
  const sc0 = opt2027.optimize(30, 3)[0];
  const mockTheme = { text: '🎭 Carnaval + São João', style: 'bg-purple-100 text-purple-950 border border-purple-300' };

  // 15.1 Card fechado por padrão sem duplicação de "Rota:" / "Períodos de Férias:" e com atalho 1-clique para calendários
  const periodHtml = buildPeriodHtml(sc0, 0, sc0.periods[0], 0, opt2027, App.state);
  const collapsedCardHtml = buildScenarioCardHtml(sc0, 0, true, true, false, mockTheme, '', '', periodHtml);
  assert.ok(collapsedCardHtml.includes('id="scenarioBody_0" class="hidden'), 'Cenários devem iniciar recolhidos por padrão para comparação rápida');
  assert.ok(collapsedCardHtml.includes('aria-expanded="false"'), 'Botão expansor do card deve iniciar com aria-expanded="false"');
  assert.strictEqual(collapsedCardHtml.includes('Períodos de Férias:'), false, 'Card limpo não deve duplicar datas em "Períodos de Férias:" e "Rota:"');
  assert.ok(collapsedCardHtml.includes('openCalendarModal(0)'), 'Linha do cenário deve oferecer atalho de 1 clique para o modal ampliado de calendários');
  assert.ok(collapsedCardHtml.includes('dias livres') && collapsedCardHtml.includes('ganho') && collapsedCardHtml.includes('úteis'), 'Âncora da direita deve exibir dias livres, ganho e dias úteis');

  // 15.2 Mini-calendário compacto sempre visível e clicável para ampliar (sem botões redundantes)
  assert.ok(periodHtml.includes('id="miniCalendar_0_0"') && !periodHtml.includes('id="miniCalendar_0_0" class="hidden'), 'Mini-calendário compacto deve estar sempre visível dentro da etapa');
  assert.ok(periodHtml.includes('openCalendarModal(0, 0)'), 'Clique no mini-calendário deve abrir o modal ampliado focado na etapa');

  // 15.3 Barra de Melhores Janelas começa recolhida exibindo resumo compacto inline
  const winsHtml = buildBestWindowsCardHtml(opt2027.getBestWindows(4), '2027');
  assert.ok(winsHtml.includes('id="bestWindowsToggleBtn"') && winsHtml.includes('aria-expanded="false"'), 'Barra de Melhores Janelas deve iniciar recolhida com aria-expanded="false"');
  assert.ok(winsHtml.includes('id="bestWindowsBody" class="hidden'), 'Corpo expandido das Melhores Janelas deve iniciar oculto');
  assert.ok(winsHtml.includes('d</span></span>'), 'Barra recolhida deve já exibir prévia compacta do ganho das principais janelas');

  // 15.4 Modal ampliado de calendários em index.html + funções exportadas em App
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(
    html.includes('id="calendarOverviewModal"') &&
    html.includes('id="calendarOverviewBackdrop"') &&
    html.includes('id="calendarOverviewLegend"') &&
    html.includes('id="calendarOverviewContent"'),
    'index.html deve conter o modal ampliado de todos os calendários do roteiro'
  );
  assert.strictEqual(typeof App.toggleBestWindowsCard, 'function', 'App deve exportar toggleBestWindowsCard');
  assert.strictEqual(typeof App.openCalendarModal, 'function', 'App deve exportar openCalendarModal');
  assert.strictEqual(typeof App.closeCalendarModal, 'function', 'App deve exportar closeCalendarModal');

  // 15.5 Integridade de tags <i data-lucide> nos novos templates
  const combined = collapsedCardHtml + winsHtml;
  const openIcons = (combined.match(/<i\s+data-lucide=/g) || []).length;
  const closeIcons = (combined.match(/<\/i>/g) || []).length;
  assert.strictEqual(openIcons, closeIcons, `Tags <i data-lucide> do novo layout devem estar balanceadas (${openIcons} vs ${closeIcons})`);
});

// 16. Auditoria Técnica & Design (Datas inválidas, Fuso Horário ISO, Cotas < Parcelas, Escape de HTML e Higiene Visual)
runTest('Auditoria Técnica & Design: Validação de Datas, Fuso ISO, Cotas Curtas, Escape HTML e Hero/Fita Limpos', () => {
  const { parseDate: hParseDate, formatISODate } = require('./js/holidays.js');
  const { renderAnnualRibbon } = require('./js/ribbon.js');
  const { renderMiniCalendar } = require('./js/mini-calendar.js');
  // 16.1 parseDate rejeita datas inexistentes que antes sofriam rollover silencioso
  assert.strictEqual(hParseDate('31/02/2027'), null, 'parseDate deve rejeitar 31/02/2027');
  assert.strictEqual(hParseDate('2027-02-30'), null, 'parseDate deve rejeitar 2027-02-30');
  assert.strictEqual(hParseDate('29/02/2027'), null, 'parseDate deve rejeitar 29/02 em ano não bissexto');
  const leap = hParseDate('29/02/2028');
  assert.ok(leap && formatISODate(leap) === '2028-02-29', 'parseDate deve aceitar 29/02/2028 (ano bissexto)');

  // 16.2 Feriados com string ISO não sofrem deslocamento de fuso em _getQuartaCinzasDates e renderAnnualRibbon
  const isoHols = [
    { date: '2027-01-01', name: 'Ano Novo ISO', type: 'custom' },
    { date: '2027-02-10', name: 'Quarta-feira de Cinzas ISO', type: 'carnaval' }
  ];
  const optIso = new VacationOptimizer({ year: 2027, holidays: isoHols });
  const cinzasDates = optIso._getQuartaCinzasDates();
  assert.strictEqual(cinzasDates.length, 1, '_getQuartaCinzasDates deve localizar Quarta de Cinzas ISO');
  assert.strictEqual(formatISODate(cinzasDates[0]), '2027-02-10', 'Data ISO de Cinzas não pode recuar 1 dia em fusos UTC-3');
  const scIso = {
    split: [10],
    periods: [optIso.evaluatePeriod(new Date(2027, 6, 5), 10)],
    totalOff: 14,
    extraGain: 4
  };
  const ribbonIso = renderAnnualRibbon(scIso, 2027, 0, [{ date: '2027-01-01', name: 'Ano Novo', type: 'national' }], null, false);
  assert.ok(ribbonIso.includes('1 feriado'), 'Fita Anual deve contabilizar 2027-01-01 ISO corretamente em Janeiro');

  // 16.3 Cota menor que número de parcelas (ex.: 2 dias com 3x selecionado) ajusta graciosamente sem retorno vazio
  const optShort = new VacationOptimizer({ year: 2027 });
  const res2of3 = optShort.optimize(2, 3);
  assert.ok(res2of3.length > 0 && res2of3[0].periods.length === 2, 'optimize(2, 3) deve retornar cenários válidos em 2 parcelas (1+1)');
  const step2of3 = optShort.getStepOptions(2, 3, []);
  assert.ok(step2of3.options.length > 0 && step2of3.totalSteps === 2, 'getStepOptions(2, 3) deve ajustar totalSteps para 2 sem beco sem saída');

  // 16.4 Escape de HTML em nomes de feriados personalizados (render.js e mini-calendar.js)
  const payload = '<img src=x onerror="alert(1)"> & "Folga"';
  const xssOpt = new VacationOptimizer({
    year: 2027,
    holidays: [{ date: '2027-05-03', name: payload, type: 'custom' }]
  });
  const xssSc = xssOpt.optimize(5, 1)[0];
  const xssPeriod = xssOpt.evaluatePeriod(new Date(2027, 4, 4), 5);
  const pHtml = buildPeriodHtml(xssSc, 0, xssPeriod, 0, xssOpt, App.state);
  assert.ok(!pHtml.includes('<img src=x'), 'render.js deve escapar tags HTML em nomes de feriados customizados');
  const miniHtml = renderMiniCalendar(xssPeriod, xssOpt);
  assert.ok(!miniHtml.includes('onerror="alert(1)"'), 'mini-calendar.js deve escapar atributos em tooltips de feriados customizados');

  // 16.5 Fita Anual exibe "Seu Roteiro" no Modo Guiado e index.html mantém higiene visual
  const guidedSc = Object.assign({}, scIso, { isGuidedCustom: true });
  const guidedRibbon = renderAnnualRibbon(guidedSc, 2027, 0, isoHols, null, false);
  assert.ok(guidedRibbon.includes('Seu Roteiro') && !guidedRibbon.includes('Opção 1'), 'Fita Anual deve rotular cenários do Modo Guiado como "Seu Roteiro"');
  assert.ok(!guidedRibbon.includes('0 feriados'), 'Fita Anual não deve poluir meses sem feriados com o rótulo "0 feriados"');

  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(!html.includes('bg-pink-'), 'index.html não deve usar cores fora da paleta oficial (pink)');
  assert.ok(!html.includes('animate-pulse'), 'index.html não deve usar animação decorativa animate-pulse no botão principal');
});

// 17. Higiene Visual, Clareza de Dados e Matriz de Comparação Responsiva
runTest('Higiene Visual: Sem Jargões (Cockpit/MGI/Alavancagem), Divisão Visível e Matriz de Comparação Limpa', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(!/Alavancagem/i.test(html), 'index.html não deve exibir o termo "Alavancagem" na interface');
  assert.ok(!/Cockpit/i.test(html), 'index.html não deve exibir o jargão "Cockpit" na interface');
  assert.ok(!/\bMGI\b/.test(html), 'index.html não deve exibir a sigla "MGI" nas tags/rótulos da interface');
  assert.ok(html.includes('accent-slate-900'), 'Checkboxes do formulário devem usar accent-slate-900 unificado');
  assert.ok(html.includes('id="btnRecess_ano_novo"') && html.includes('whitespace-nowrap'), 'Botões do Recesso devem usar whitespace-nowrap em linha única');

  const hols2027 = generateHolidays(2027, { location: 'UFBA_SALVADOR', autoBridge: true, carnavalCircuito: true, includeVesperas: true });
  const opt2027 = new VacationOptimizer({ year: 2027, holidays: hols2027 });
  const scs = opt2027.optimize(30, 3);
  const pHtml = buildPeriodHtml(scs[0], 0, scs[0].periods[0], 0, opt2027, App.state);
  const cHtml = buildScenarioCardHtml(scs[0], 0, true, true, false, { text: 'Teste' }, '', '', pHtml);
  assert.ok(cHtml.includes(`>${scs[0].split.join('+')}<`), 'Linha recolhida do cenário deve exibir claramente a divisão escolhida (ex.: 16+4+10)');
  assert.ok(!cHtml.includes(`${scs[0].leverage}x`), 'Card de resultado não deve exibir multiplicador de alavancagem');
  assert.ok(!pHtml.includes('LEI 8.112'), 'Etapa expandida não deve repetir "LEI 8.112"');
  assert.ok(!pHtml.includes('Ampliar calendários') && !pHtml.includes('Ver mês'), 'Etapa não deve exibir os dois botões redundantes no lugar do mini-calendário clicável');

  App.state.currentScenarios = scs;
  App.state.comparedScenarios = [0, 1];
  const drawerHtml = App.renderComparatorDrawer();
  assert.ok(!/Alavancagem/i.test(drawerHtml), 'Drawer de comparação não deve exibir o termo "Alavancagem"');
  assert.ok(drawerHtml.includes('<table') && drawerHtml.includes('Dias Úteis'), 'Drawer de comparação deve renderizar matriz responsiva com Dias Úteis');
  assert.ok(!drawerHtml.includes('🔥') && !drawerHtml.includes('Quinta de Carnaval'), 'Drawer de comparação não deve exibir emoji 🔥 nem mural de tags individuais de Carnaval');
  App.state.comparedScenarios = [];
});

console.log('\n====================================================');
console.log(`📊 RESULTADO REGRESSÕES: ${passed} passaram | ${failed} falharam`);
console.log('====================================================');

if (failed > 0) process.exit(1);

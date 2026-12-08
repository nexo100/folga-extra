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
const { VacationOptimizer } = require('./js/optimizer.js');
const { generateScenarioTableHtml, buildScenarioCardHtml } = require('./js/render.js');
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
  assert.ok(cardHtml.includes('id="scenarioToggleBtn_0"'), 'Card deve expor ID do botão acordeão');
  assert.ok(cardHtml.includes('aria-expanded="true"'), 'Card campeão deve iniciar com aria-expanded="true"');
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

console.log('\n====================================================');
console.log(`📊 RESULTADO REGRESSÕES: ${passed} passaram | ${failed} falharam`);
console.log('====================================================');

if (failed > 0) process.exit(1);

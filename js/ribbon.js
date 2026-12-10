/**
 * ribbon.js - Motor da Fita Anual do Tempo (Annual Rhythm Ribbon)
 * Renderiza uma linha do tempo panorâmica horizontal de 12 meses (Jan a Dez),
 * destacando a cadência, densidade de pausas e o ritmo de recarga ao longo do ano.
 * Atualiza dinamicamente conforme o cenário selecionado pelo usuário.
 * Zero dependência de DOM / HTML.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const holidays = require('./holidays.js');
    module.exports = factory(holidays);
  } else {
    root.AnnualRibbonEngine = factory(root.HolidaysEngine);
  }
})(typeof self !== 'undefined' ? self : this, function (HolidaysEngine) {
  'use strict';

  const { formatDate, parseDate } = HolidaysEngine || {};

  const MONTH_SHORT = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  const MONTH_FULL = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  /**
   * Renderiza a Fita Anual do Tempo para um cenário específico de férias
   * @param {Object} scenario - Cenário retornado pelo VacationOptimizer
   * @param {number} year - Ano de referência
   * @param {number} scenarioIndex - Índice do cenário selecionado (0-based)
   * @param {Array} holidaysList - Lista opcional de feriados para enriquecer meses sem férias
   * @param {Object|null} customWindow - Janela personalizada opcional
   * @param {boolean} isCollapsed - Se true, renderiza a cápsula compacta
   * @param {Object|null} uiOptions - Opções opcionais ({ isFloating, toggleAction, isPopoverExpanded })
   * @returns {string} HTML da fita panorâmica
   */
  function renderAnnualRibbon(scenario, year, scenarioIndex = 0, holidaysList = null, customWindow = null, isCollapsed = false, uiOptions = null) {
    if (!scenario || !scenario.periods) return '';

    const opts = uiOptions || {};
    const isFloating = Boolean(opts.isFloating);
    const isPopoverExpanded = Boolean(opts.isPopoverExpanded);
    const toggleAction = opts.toggleAction || 'toggleRibbonCollapse';
    const toggleOnClick = `event.stopPropagation(); window.OtimizaApp ? window.OtimizaApp.${toggleAction}() : (typeof ${toggleAction} === 'function' && ${toggleAction}())`;

    let isCustomWindow = false;
    let winStart = null;
    let winEnd = null;

    if (customWindow && (customWindow.enabled !== false) && (customWindow.windowStartDate || customWindow.startDate)) {
      isCustomWindow = true;
      winStart = parseDate ? parseDate(customWindow.windowStartDate || customWindow.startDate) : new Date(customWindow.windowStartDate || customWindow.startDate);
      if (customWindow.windowEndDate || customWindow.endDate) {
        winEnd = parseDate ? parseDate(customWindow.windowEndDate || customWindow.endDate) : new Date(customWindow.windowEndDate || customWindow.endDate);
      } else if (scenario && (scenario.windowEndDate || scenario.endDate)) {
        winEnd = parseDate ? parseDate(scenario.windowEndDate || scenario.endDate) : new Date(scenario.windowEndDate || scenario.endDate);
      } else if (customWindow.windowYears === 2 || customWindow.durationYears === 2) {
        winEnd = new Date(winStart.getFullYear() + 2, winStart.getMonth(), winStart.getDate() - 1);
      } else {
        winEnd = new Date(winStart.getFullYear() + 1, winStart.getMonth(), winStart.getDate() - 1);
      }
    } else if (scenario && scenario.windowStartDate && scenario.windowEndDate) {
      const s = parseDate ? parseDate(scenario.windowStartDate) : new Date(scenario.windowStartDate);
      const e = parseDate ? parseDate(scenario.windowEndDate) : new Date(scenario.windowEndDate);
      if (s.getMonth() !== 0 || s.getDate() !== 1 || e.getFullYear() !== s.getFullYear() || e.getMonth() !== 11) {
        isCustomWindow = true;
        winStart = s;
        winEnd = e;
      }
    }

    const monthsData = [];
    if (isCustomWindow && winStart) {
      if (!winEnd) {
        winEnd = new Date(winStart.getFullYear() + 1, winStart.getMonth(), winStart.getDate());
      }
      let currMonth = new Date(winStart.getFullYear(), winStart.getMonth(), 1);
      let lastMonth = new Date(winEnd.getFullYear(), winEnd.getMonth(), 1);

      // Garante que meses onde as férias terminam (mesmo pós-janela) sejam renderizados na fita
      if (scenario.periods && Array.isArray(scenario.periods)) {
        scenario.periods.forEach(p => {
          const pEnd = parseDate ? parseDate(p.returnDate || p.endDate) : new Date(p.returnDate || p.endDate);
          if (pEnd) {
            const pEndMonth = new Date(pEnd.getFullYear(), pEnd.getMonth(), 1);
            if (pEndMonth > lastMonth) {
              lastMonth = pEndMonth;
            }
          }
        });
      }

      const isMultiYear = lastMonth.getFullYear() > winStart.getFullYear();

      while (currMonth <= lastMonth) {
        const mIdx = currMonth.getMonth();
        const mYear = currMonth.getFullYear();
        monthsData.push({
          monthIndex: mIdx,
          year: mYear,
          monthName: isMultiYear ? `${MONTH_SHORT[mIdx]}'${String(mYear).slice(2)}` : MONTH_SHORT[mIdx],
          fullName: `${MONTH_FULL[mIdx]} de ${mYear}`,
          activeStages: [],
          totalOffInMonth: 0,
          holidaysCount: 0
        });
        currMonth = new Date(mYear, mIdx + 1, 1);
      }
    } else {
      for (let mIdx = 0; mIdx < 12; mIdx++) {
        monthsData.push({
          monthIndex: mIdx,
          year: typeof year === 'number' ? year : (parseInt(year) || new Date().getFullYear()),
          monthName: MONTH_SHORT[mIdx],
          fullName: MONTH_FULL[mIdx],
          activeStages: [],
          totalOffInMonth: 0,
          holidaysCount: 0
        });
      }
    }

    if (holidaysList && Array.isArray(holidaysList)) {
      holidaysList.forEach(h => {
        if (!h || !h.date) return;
        const d = parseDate ? parseDate(h.date) : new Date(h.date);
        if (!d || isNaN(d.getTime())) return;
        const m = monthsData.find(md => md.year === d.getFullYear() && md.monthIndex === d.getMonth());
        if (m) {
          m.holidaysCount++;
        }
      });
    }

    scenario.periods.forEach((p, pIdx) => {
      let curr = new Date(p.effectiveStart);
      const end = new Date(p.returnDate);

      while (curr < end) {
        const cYear = curr.getFullYear();
        const cMonth = curr.getMonth();
        const m = monthsData.find(md => md.year === cYear && md.monthIndex === cMonth);
        if (m) {
          if (!m.activeStages.some(s => s.stageIndex === pIdx + 1)) {
            m.activeStages.push({
              stageIndex: pIdx + 1,
              length: p.length,
              totalOff: p.totalOff,
              startDate: p.startDate,
              endDate: p.endDate
            });
          }
          m.totalOffInMonth++;
        }
        curr.setDate(curr.getDate() + 1);
      }
    });

    const isGuidedCustom = Boolean(scenario.isGuidedCustom);
    const isChampion = !isGuidedCustom && scenarioIndex === 0;
    const scenarioLabel = isGuidedCustom ? 'Seu Roteiro' : `Opção ${scenarioIndex + 1}`;
    const splitText = scenario.split ? scenario.split.join(' + ') : '';
    const yearHeaderText = isCustomWindow && winStart && winEnd
      ? `${formatDate(winStart)} a ${formatDate(winEnd)}`
      : `${year}`;

    if (isCollapsed) {
      const stagePills = scenario.periods.map((p, idx) => `
        <span class="px-2 py-0.5 rounded-md bg-slate-900 text-slate-100 font-mono font-semibold text-[10px] border border-slate-700/80 whitespace-nowrap flex items-center gap-1" title="Etapa ${idx + 1} (${p.length}d oficiais • ${p.totalOff}d descanso • Retorno: ${formatDate ? formatDate(p.returnDate) : p.returnDate})">
          <span class="text-amber-400 font-black">${idx + 1}ª</span> ${p.length}d · ${MONTH_SHORT[p.startDate.getMonth()]}
        </span>
      `).join(' ');

      const microDots = monthsData.map(m => {
        const hasVac = m.activeStages.length > 0;
        const hasHol = m.holidaysCount > 0;
        if (hasVac) {
          const stagesNames = m.activeStages.map(s => `${s.stageIndex}ª Parcela`).join(', ');
          return `<span class="w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-amber-400/30 shrink-0 cursor-help" title="${m.monthName}: ${m.totalOffInMonth}d folga (${stagesNames})"></span>`;
        } else if (hasHol) {
          return `<span class="w-2 h-2 rounded-full bg-sky-400/85 shrink-0 cursor-help" title="${m.monthName}: ${m.holidaysCount} feriado(s)"></span>`;
        } else {
          return `<span class="w-1.5 h-1.5 rounded-full bg-slate-700 shrink-0 cursor-help" title="${m.monthName}: Expediente"></span>`;
        }
      }).join('');

      const capsuleId = isFloating ? 'annualRibbonFloatingCapsule' : 'annualRibbonCapsule';
      const toggleBtnId = isFloating ? 'btnToggleFloatingRibbon' : 'btnToggleRibbonCollapse';
      const expandIcon = isPopoverExpanded ? 'chevron-up' : 'chevron-down';
      const expandLabel = isPopoverExpanded ? 'Recolher meses' : 'Ver 12 meses';
      const capsuleBorderClass = isFloating
        ? 'bg-slate-900/95 backdrop-blur-md text-white rounded-full px-3 sm:px-3.5 py-1.5 border border-slate-700/80 shadow-lg flex items-center justify-between gap-2 sm:gap-3 transition-all duration-200 select-none cursor-pointer hover:border-slate-500'
        : 'w-full bg-slate-900 text-white rounded-full px-3 sm:px-4 py-1.5 border border-slate-700/80 shadow-sm flex items-center justify-between gap-2 sm:gap-3 transition-all duration-200 select-none cursor-pointer hover:border-slate-500';

      return `
        <!-- CÁPSULA COMPACTA E DISCRETA DA FITA ANUAL -->
        <div id="${capsuleId}"
          onclick="${toggleOnClick}"
          title="${isPopoverExpanded ? 'Clique para recolher os 12 meses' : 'Clique para expandir a visão de 12 meses'}"
          class="${capsuleBorderClass}">
          <span class="sr-only">Fita Anual do Tempo • ${scenarioLabel} • JAN a DEZ • 1ª Parcela</span>
          
          <!-- LADO ESQUERDO: OPÇÃO ATIVA + DIAS LIVRES -->
          <div class="flex items-center gap-2 shrink-0">
            <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${isGuidedCustom ? 'bg-emerald-400 text-slate-950' : 'bg-amber-400 text-slate-950'} whitespace-nowrap">
              ${isGuidedCustom ? '<i data-lucide="check-circle-2" class="w-3 h-3 text-slate-950"></i>' : (isChampion ? '<i data-lucide="crown" class="w-3 h-3 text-slate-950"></i>' : '<i data-lucide="calendar" class="w-3 h-3 text-slate-950"></i>')}
              ${scenarioLabel}
            </span>
            <span class="font-mono tabular-nums font-bold text-white text-xs flex items-center gap-1 whitespace-nowrap">
              <span>${scenario.totalOff}d livres</span>
              <span class="text-emerald-400 font-semibold text-[10px] hidden sm:inline">(+${scenario.extraGain}d)</span>
            </span>
          </div>

          <!-- CENTRO: MICRO-DOTS DE 12 MESES (LIMPO NO MODO FLUTUANTE) -->
          <div class="flex items-center gap-2 overflow-hidden">
            <div class="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/90 border border-slate-700/80 shrink-0" title="Cadência anual (Jan a Dez)">
              ${microDots}
            </div>
            ${!isFloating ? `
              <div class="hidden lg:flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
                ${stagePills}
              </div>
            ` : ''}
          </div>

          <!-- LADO DIREITO: CONTROLES DISCRETOS (EXPANDIR + TOPO) -->
          <div class="flex items-center gap-1 shrink-0">
            <button type="button"
              id="${toggleBtnId}"
              aria-expanded="${isPopoverExpanded ? 'true' : 'false'}"
              aria-label="${expandLabel}"
              onclick="${toggleOnClick}"
              class="h-7 px-2 sm:px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-slate-100 text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="${expandLabel}">
              <span class="hidden md:inline">${isPopoverExpanded ? 'Recolher' : '12 meses'}</span>
              <i data-lucide="${expandIcon}" class="w-3.5 h-3.5 text-amber-300"></i>
            </button>
            <button type="button"
              aria-label="Voltar ao topo"
              onclick="event.stopPropagation(); window.scrollTo({ top: 0, behavior: 'smooth' })"
              class="w-7 h-7 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors flex items-center justify-center cursor-pointer"
              title="Voltar ao topo">
              <i data-lucide="arrow-up" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>
      `;
    }

    const collapseBtnId = isFloating ? 'btnCloseFloatingPopover' : 'btnToggleRibbonCollapse';
    const collapseTitle = isFloating ? 'Recolher prévia dos 12 meses' : 'Compactar Fita Anual';

    let html = `
      <div class="bg-white text-slate-900 rounded-2xl p-3.5 sm:p-4 shadow-sm border border-slate-200/90 space-y-2.5 sm:space-y-3 transition-all duration-300">
        <div class="flex items-start sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              <i data-lucide="sun" class="w-4 h-4 text-amber-400"></i>
            </span>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <h4 class="font-extrabold text-xs sm:text-sm text-slate-950 tracking-tight">
                  <span class="sr-only">Fita Anual do Tempo • </span>Visão do Ano • ${yearHeaderText}
                </h4>
                <span class="text-[11px] font-bold text-slate-600 flex items-center gap-1 whitespace-nowrap">
                  <span aria-hidden="true" class="text-slate-300">·</span>
                  ${isGuidedCustom ? '<i data-lucide="check-circle-2" class="w-3 h-3 text-emerald-600"></i>' : (isChampion ? '<i data-lucide="crown" class="w-3 h-3 text-amber-600"></i>' : '<i data-lucide="check" class="w-3 h-3 text-emerald-600"></i>')}
                  ${scenarioLabel} (${splitText} dias)
                </span>
              </div>
              <p class="hidden sm:block text-[11px] text-slate-500 mt-0.5">${scenario.totalOff} dias livres no ano (${scenario.extraGain >= 0 ? '+' : ''}${scenario.extraGain}d de ganho).</p>
            </div>
          </div>
          
          <div class="flex items-center gap-2 shrink-0">
            <span class="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono tabular-nums text-[11px] font-bold whitespace-nowrap">
              ${scenario.totalOff}d livres (${scenario.extraGain >= 0 ? '+' : ''}${scenario.extraGain}d)
            </span>
            <button type="button"
              id="${collapseBtnId}"
              aria-expanded="true"
              aria-label="${collapseTitle}"
              onclick="${toggleOnClick}"
              class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-950 transition-colors flex items-center justify-center cursor-pointer border border-slate-200/80 shrink-0"
              title="${collapseTitle}">
              <i data-lucide="chevron-up" class="w-4 h-4"></i>
            </button>
          </div>
        </div>

        <!-- GRADE RESPONSIVA DOS MESES (3 COLUNAS NO MOBILE, 4 EM SM, 6 EM MD, 12 NO DESKTOP) -->
        <div id="${isFloating ? 'ribbonFloatingMonthsGrid' : 'ribbonMonthsGrid'}" class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-1.5 sm:gap-2 text-center transition-all duration-300">
    `;

    monthsData.forEach((m) => {
      const hasVacation = m.activeStages.length > 0;
      const hCount = m.holidaysCount;

      const stageLabels = m.activeStages.map(s => {
        return `<span class="px-1.5 py-0.5 rounded-md bg-slate-900 text-white font-bold text-[9px] shadow-sm whitespace-nowrap" title="Etapa ${s.stageIndex} (${s.length}d)">${s.stageIndex}ª Parcela</span>`;
      }).join(' ');

      const daysInMonth = new Date(m.year, m.monthIndex + 1, 0).getDate();
      const vacationDays = Math.min(daysInMonth, m.totalOffInMonth);
      const vacationPct = Math.round((vacationDays / daysInMonth) * 100);
      const holidayDays = Math.min(daysInMonth, hCount);
      const holidayPct = Math.round((holidayDays / daysInMonth) * 100);

      html += `
        <div class="flex flex-col justify-between rounded-xl p-2 transition-colors duration-200 ${
          hasVacation 
            ? 'bg-amber-50/70 border border-amber-300 shadow-sm' 
            : 'bg-slate-50/60 border border-slate-200/70 hover:border-slate-300'
        }" title="${hasVacation ? `${m.totalOffInMonth} dias livres de ${daysInMonth} dias (${vacationPct}% do mês)` : (hCount > 0 ? `${hCount} feriado(s) de ${daysInMonth} dias (${holidayPct}% do mês)` : `${daysInMonth} dias de expediente pleno`)}">
          <div class="flex items-center justify-between gap-1 mb-0.5">
            <span class="font-extrabold text-[10px] sm:text-[11px] tracking-wider ${hasVacation ? 'text-slate-950 font-black' : 'text-slate-500'}">
              ${m.monthName}
            </span>
            ${hasVacation ? '<span class="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true"></span>' : ''}
          </div>

          <div class="min-h-[36px] sm:min-h-[40px] flex flex-col items-center justify-center gap-0.5 py-0.5">
            ${hasVacation ? `
              <div class="flex flex-col items-center gap-0.5 w-full">
                ${stageLabels}
                <span class="text-[9px] sm:text-[10px] text-slate-950 font-mono tabular-nums font-black">
                  ${m.totalOffInMonth}d folga
                </span>
              </div>
            ` : `
              <div class="flex flex-col items-center gap-0.5 w-full">
                <span class="text-[9px] sm:text-[10px] text-slate-500 font-medium">Expediente</span>
                ${hCount > 0 ? `
                  <span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[8px] sm:text-[9px] font-bold bg-amber-50 text-amber-800 border border-amber-200/70 whitespace-nowrap">
                    ${hCount} ${hCount === 1 ? 'feriado' : 'feriados'}
                  </span>
                ` : ''}
              </div>
            `}
          </div>

          <div class="mt-1 w-full bg-slate-200/60 rounded-full h-1 sm:h-1.5 overflow-hidden">
            <div class="${hasVacation ? 'bg-amber-500' : (hCount > 0 ? 'bg-amber-400/80' : 'bg-transparent')} h-full rounded-full transition-all duration-500"
              style="width: ${hasVacation ? vacationPct : (hCount > 0 ? Math.max(6, holidayPct) : 0)}%;">
            </div>
          </div>
        </div>
      `;
    });

    html += `
        </div>
      </div>
    `;

    return html;
  }

  return {
    renderAnnualRibbon
  };
});

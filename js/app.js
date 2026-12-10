/**
 * app.js - Controlador de Interface e Interação do Usuário (Design System Elevado)
 * Conecta os motores:
 * - holidays.js (calendário astronômico)
 * - optimizer.js (otimizador matemático de programação dinâmica)
 * - ribbon.js (fita anual do tempo panorâmica)
 * - mini-calendar.js (grade visual de cada mês)
 */

(function () {
  'use strict';

  const root = typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : {});
  const { DAYS_NAME, generateHolidays, formatDate, formatISODate, parseDate, isFacultativoHoliday } = root.HolidaysEngine || require('./holidays.js');
  const checkFacultativo = typeof isFacultativoHoliday === 'function'
    ? isFacultativoHoliday
    : (h) => Boolean(h && (h.type === 'recesso' || h.type === 'vespera' || h.type === 'ponte' || h.type === 'servidor' || (h.name && h.name.toLowerCase().includes('facultativo'))));
  const { VacationOptimizer, isJulyStage: optIsJulyStage, isYearEndStage: optIsYearEndStage } = root.VacationOptimizerEngine || require('./optimizer.js');
  const { renderMiniCalendar, renderMiniCalendarLegend } = root.MiniCalendarEngine || require('./mini-calendar.js');
  const { renderAnnualRibbon } = root.AnnualRibbonEngine || (typeof require !== 'undefined' ? require('./ribbon.js').renderAnnualRibbon : () => '');
  const { getScenarioStrategicTheme } = root.TagsEngine || (typeof require !== 'undefined' ? require('./tags.js') : {});
  const { buildBadgesHtml: rBuildBadgesHtml, buildPeriodHtml: rBuildPeriodHtml, buildVariantsBarHtml: rBuildVariantsBarHtml, buildScenarioCardHtml: rBuildScenarioCardHtml, buildBestWindowsCardHtml: rBuildBestWindowsCardHtml, buildGuidedPlannerHtml: rBuildGuidedPlannerHtml, generateScenarioTableHtml } = root.RenderEngine || (typeof require !== 'undefined' ? require('./render.js') : {});

  /**
   * Notificação visual moderna e discreta (Toast), substituindo alertas nativos do navegador
   * @param {string} message - Mensagem a ser exibida
   * @param {'warning'|'danger'|'info'|'success'} type - Tipo da notificação
   */
  function showToast(message, type = 'warning') {
    if (typeof document === 'undefined') {
      console.warn(`[Otimiza Férias] ${type.toUpperCase()}: ${message}`);
      return;
    }
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'fixed bottom-20 sm:bottom-6 right-4 sm:right-5 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] sm:w-full pointer-events-none';
      container.setAttribute('role', 'status');
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    const isDanger = type === 'danger' || type === 'error';
    const isSuccess = type === 'success';
    let bgClass = 'bg-slate-900/95 border-amber-400 text-white';
    let iconName = 'alert-circle';
    let iconColor = 'text-amber-400';

    if (isDanger) {
      bgClass = 'bg-rose-900/95 border-rose-700 text-white';
      iconName = 'alert-octagon';
      iconColor = 'text-rose-400';
    } else if (isSuccess) {
      bgClass = 'bg-slate-950/95 border-emerald-500 text-white';
      iconName = 'check-circle-2';
      iconColor = 'text-emerald-400';
    }

    toast.className = `flex items-center gap-3 p-3.5 rounded-2xl border shadow-xl backdrop-blur-md text-xs font-bold transition-all duration-300 transform translate-y-4 opacity-0 pointer-events-auto ${bgClass}`;
    toast.innerHTML = `
      <i data-lucide="${iconName}" class="w-4 h-4 shrink-0 ${iconColor}"></i>
      <span class="flex-1 leading-snug">${escapeHtml(message)}</span>
      <button type="button" class="text-white/60 hover:text-white p-1 rounded-lg transition-colors cursor-pointer" onclick="this.parentElement.remove()">
        <i data-lucide="x" class="w-3.5 h-3.5"></i>
      </button>
    `;
    container.appendChild(toast);
    if (window.lucide) window.lucide.createIcons({ root: toast });

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        toast.classList.remove('translate-y-4', 'opacity-0');
      });
    } else {
      toast.classList.remove('translate-y-4', 'opacity-0');
    }

    const hideTimer = setTimeout(() => {
      toast.classList.add('translate-y-4', 'opacity-0');
      const removeTimer = setTimeout(() => { if (toast.parentNode) toast.remove(); }, 300);
      if (removeTimer && typeof removeTimer.unref === 'function') removeTimer.unref();
    }, 4000);
    if (hideTimer && typeof hideTimer.unref === 'function') hideTimer.unref();
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Estado global reativo da aplicação (mantido puramente em memória por sessão)
  const state = {
    vacationDays: 30,
    selectedYear: 2027,
    selectedLocation: 'UFBA_SALVADOR',
    autoBridgeHolidays: true,
    includeCarnavalCircuito: true,
    compensationDays: 0,
    distributeThroughoutYear: false,
    recessShift: 'none',
    includeVesperas: true,
    workingDays: [false, true, true, true, true, true, false],
    vacationSplit: 3,
    holidays: [],
    customHolidays: [],
    canonicalScenarios: [],
    currentScenarios: [],
    lastOptimizer: null,
    comparedScenarios: [],
    hasCalculated: false,
    showAllScenarios: false,
    ribbonCollapsed: false,
    ribbonFloatingVisible: false,
    floatingRibbonExpanded: false,

    // Ponto 2: Janela Personalizada & Períodos a Evitar
    customWindowEnabled: false,
    windowStartDate: '2027-05-03',
    windowYears: 1,
    excludedPeriods: [],

    // Agregador de Passagens & Filtros Rápidos
    activeFilter: 'all',
    activeBoardingPassIdx: 0,

    // Modo Dual de Resultados: 'complete' (ranking global) vs 'guided' (montar por etapas)
    resultsMode: 'complete',
    guidedLockedPeriods: [],
    guidedStepData: null,
    guidedMonthFilter: 'all',
    guidedDurationFilter: 'all',
    guidedFinalScenario: null
  };

  function getScenarioByRef(sIdx) {
    if (sIdx === 'guided') return state.guidedFinalScenario || null;
    if (typeof sIdx === 'number' && state.currentScenarios && state.currentScenarios[sIdx]) {
      return state.currentScenarios[sIdx];
    }
    return null;
  }

  function getActivePeriodLabel() {
    if (state.customWindowEnabled && state.windowStartDate) {
      const sDate = parseDate(state.windowStartDate);
      if (sDate && !isNaN(sDate.getTime())) {
        const yrs = state.windowYears === 2 ? 2 : 1;
        const eDate = new Date(sDate.getFullYear() + yrs, sDate.getMonth(), sDate.getDate() - 1);
        return `${formatDate(sDate)} a ${formatDate(eDate)}`;
      }
    }
    return String(state.selectedYear);
  }

  function buildHolidaysForState() {
    const options = {
      location: state.selectedLocation,
      autoBridge: state.autoBridgeHolidays,
      carnavalCircuito: state.includeCarnavalCircuito,
      recessShift: state.recessShift || 'none',
      includeVesperas: state.includeVesperas
    };

    let baseHolidays;
    if (state.customWindowEnabled && state.windowStartDate) {
      const parsedStart = parseDate(state.windowStartDate);
      const sYear = parsedStart ? parsedStart.getFullYear() : state.selectedYear;
      const yrs = state.windowYears === 2 ? 2 : 1;
      const years = [];
      for (let y = sYear; y <= sYear + yrs; y++) years.push(y);
      baseHolidays = generateHolidays(years, options);
    } else {
      baseHolidays = generateHolidays(state.selectedYear, options);
    }

    const merged = [...baseHolidays];
    const seen = new Set(merged.map(h => formatISODate(parseDate(h.date) || new Date(h.date))));

    (state.customHolidays || []).forEach(ch => {
      if (!ch || !ch.date || !ch.name) return;
      const d = parseDate(ch.date);
      if (!d || isNaN(d.getTime())) return;
      const iso = formatISODate(d);
      if (!seen.has(iso)) {
        seen.add(iso);
        merged.push({ date: d, name: ch.name, type: 'custom' });
      }
    });

    merged.sort((a, b) => a.date - b.date);
    return merged;
  }

  // ----------------------------------------------------
  // PERSISTÊNCIA EM MEMÓRIA DO NAVEGADOR (LOCALSTORAGE)
  // ----------------------------------------------------
  const PREFERENCES_STORAGE_KEY = 'folga_extra_v3_preferences';

  function savePreferences() {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const prefs = {
        vacationDays: state.vacationDays,
        selectedYear: state.selectedYear,
        selectedLocation: state.selectedLocation,
        autoBridgeHolidays: state.autoBridgeHolidays,
        includeCarnavalCircuito: state.includeCarnavalCircuito,
        includeVesperas: state.includeVesperas,
        compensationDays: state.compensationDays,
        distributeThroughoutYear: state.distributeThroughoutYear,
        recessShift: state.recessShift,
        vacationSplit: state.vacationSplit,
        workingDays: state.workingDays,
        customWindowEnabled: state.customWindowEnabled,
        windowStartDate: state.windowStartDate,
        windowYears: state.windowYears,
        excludedPeriods: state.excludedPeriods,
        customHolidays: state.customHolidays || [],
        activeFilter: state.activeFilter || 'all'
      };
      window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
    } catch (e) {
      // Falha silenciosa para ambientes sem permissão de storage
    }
  }

  function loadPreferences() {
    if (typeof window === 'undefined' || !window.localStorage || typeof document === 'undefined') return false;
    try {
      const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
      if (!raw) return false;
      const prefs = JSON.parse(raw);
      if (!prefs || typeof prefs !== 'object') return false;

      if (typeof prefs.vacationDays === 'number') state.vacationDays = prefs.vacationDays;
      if (typeof prefs.selectedYear === 'number') state.selectedYear = prefs.selectedYear;
      if (typeof prefs.selectedLocation === 'string') state.selectedLocation = prefs.selectedLocation;
      if (typeof prefs.autoBridgeHolidays === 'boolean') state.autoBridgeHolidays = prefs.autoBridgeHolidays;
      if (typeof prefs.includeCarnavalCircuito === 'boolean') state.includeCarnavalCircuito = prefs.includeCarnavalCircuito;
      if (typeof prefs.includeVesperas === 'boolean') state.includeVesperas = prefs.includeVesperas;
      if (typeof prefs.compensationDays === 'number') state.compensationDays = prefs.compensationDays;
      if (typeof prefs.distributeThroughoutYear === 'boolean') state.distributeThroughoutYear = prefs.distributeThroughoutYear;
      if (typeof prefs.recessShift === 'string') state.recessShift = prefs.recessShift;
      if (typeof prefs.vacationSplit === 'number') state.vacationSplit = prefs.vacationSplit;
      if (Array.isArray(prefs.workingDays) && prefs.workingDays.length === 7) state.workingDays = prefs.workingDays;
      if (typeof prefs.customWindowEnabled === 'boolean') state.customWindowEnabled = prefs.customWindowEnabled;
      if (typeof prefs.windowStartDate === 'string') state.windowStartDate = prefs.windowStartDate;
      if (typeof prefs.windowYears === 'number') state.windowYears = prefs.windowYears;
      if (Array.isArray(prefs.excludedPeriods)) {
        state.excludedPeriods = prefs.excludedPeriods
          .filter(p => p && typeof p.start === 'string' && typeof p.end === 'string' && parseDate(p.start) && parseDate(p.end))
          .map((p, idx) => ({
            id: (typeof p.id === 'number' && Number.isFinite(p.id)) ? p.id : (Date.now() + idx),
            start: formatISODate(parseDate(p.start)),
            end: formatISODate(parseDate(p.end))
          }));
      }
      if (Array.isArray(prefs.customHolidays)) {
        state.customHolidays = prefs.customHolidays.filter(ch => ch && typeof ch.date === 'string' && typeof ch.name === 'string');
      }
      if (typeof prefs.activeFilter === 'string') state.activeFilter = prefs.activeFilter;

      // Sincroniza campos do formulário no DOM
      const yrEl = document.getElementById('selectedYear');
      if (yrEl) yrEl.value = state.selectedYear;
      const yrDisp = document.getElementById('currentYearDisplay');
      if (yrDisp) yrDisp.innerText = getActivePeriodLabel();

      const locEl = document.getElementById('selectedLocation');
      if (locEl) locEl.value = state.selectedLocation;

      const vacDaysEl = document.getElementById('vacationDays');
      if (vacDaysEl) vacDaysEl.value = state.vacationDays;
      updateVacationPresetButtons(state.vacationDays);

      const compDaysEl = document.getElementById('compensationDays');
      if (compDaysEl) compDaysEl.value = state.compensationDays;
      const compDispEl = document.getElementById('compensationDaysDisplay');
      if (compDispEl) {
        compDispEl.innerText = `${state.compensationDays} dia${state.compensationDays === 1 ? '' : 's'}`;
      }

      const bridgeEl = document.getElementById('autoBridgeHolidays');
      if (bridgeEl) bridgeEl.checked = state.autoBridgeHolidays;

      const carnavalEl = document.getElementById('includeCarnavalCircuito');
      if (carnavalEl) carnavalEl.checked = state.includeCarnavalCircuito;

      const vEl = document.getElementById('includeVesperas');
      if (vEl) vEl.checked = state.includeVesperas;

      const distEl = document.getElementById('distributeThroughoutYear');
      if (distEl) distEl.checked = state.distributeThroughoutYear;

      const winCheck = document.getElementById('enableCustomWindow');
      if (winCheck) {
        winCheck.checked = state.customWindowEnabled;
        toggleEnableCustomWindow(state.customWindowEnabled, true);
      }
      const winInput = document.getElementById('windowStartDateInput');
      if (winInput && state.windowStartDate) winInput.value = state.windowStartDate;
      setWindowYears(state.windowYears, true);

      setRecessShift(state.recessShift || 'none', true);
      setSplit(state.vacationSplit || 3, true);
      renderExcludedPeriods();
      return true;
    } catch (e) {
      console.warn('Otimiza Férias: Erro ao carregar preferências do localStorage', e);
      return false;
    }
  }

  function resetPreferences() {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(PREFERENCES_STORAGE_KEY);
      } catch (e) {
        // Ignora erro de storage
      }
    }

    state.vacationDays = 30;
    state.selectedYear = 2027;
    state.selectedLocation = 'UFBA_SALVADOR';
    state.autoBridgeHolidays = true;
    state.includeCarnavalCircuito = true;
    state.includeVesperas = true;
    state.compensationDays = 0;
    state.distributeThroughoutYear = false;
    state.recessShift = 'none';
    state.workingDays = [false, true, true, true, true, true, false];
    state.vacationSplit = 3;
    state.customWindowEnabled = false;
    state.windowStartDate = '2027-05-03';
    state.windowYears = 1;
    state.excludedPeriods = [];
    state.customHolidays = [];
    state.activeFilter = 'all';
    state.showAllScenarios = false;

    if (typeof document !== 'undefined') {
      const yrEl = document.getElementById('selectedYear');
      if (yrEl) yrEl.value = 2027;
      const locEl = document.getElementById('selectedLocation');
      if (locEl) locEl.value = 'UFBA_SALVADOR';
      const vacDaysEl = document.getElementById('vacationDays');
      if (vacDaysEl) vacDaysEl.value = 30;
      const compDaysEl = document.getElementById('compensationDays');
      if (compDaysEl) compDaysEl.value = 0;
      const compDispEl = document.getElementById('compensationDaysDisplay');
      if (compDispEl) compDispEl.innerText = '0 dias';
      const bridgeEl = document.getElementById('autoBridgeHolidays');
      if (bridgeEl) bridgeEl.checked = true;
      const carnavalEl = document.getElementById('includeCarnavalCircuito');
      if (carnavalEl) carnavalEl.checked = true;
      const vEl = document.getElementById('includeVesperas');
      if (vEl) vEl.checked = true;
      const distEl = document.getElementById('distributeThroughoutYear');
      if (distEl) distEl.checked = false;
      const winCheck = document.getElementById('enableCustomWindow');
      if (winCheck) winCheck.checked = false;
      const winInput = document.getElementById('windowStartDateInput');
      if (winInput) winInput.value = '2027-05-03';
    }

    updateVacationPresetButtons(30);
    toggleEnableCustomWindow(false, true);
    setWindowYears(1, true);
    setRecessShift('none', true);
    setSplit(3, true);
    initWorkingDaysUI();
    renderExcludedPeriods();
    onYearOrLocationChange();
    showToast('Parâmetros restaurados para o padrão UFBA (Lei 8.112/90).', 'info');
  }

  // ----------------------------------------------------
  // JANELA PERSONALIZADA & PERÍODOS A EVITAR (PONTO 2)
  // ----------------------------------------------------
  function toggleCustomWindowSection() {
    const sec = document.getElementById('customWindowSection');
    const btn = document.getElementById('btnToggleCustomWindow');
    const icon = document.getElementById('iconToggleCustomWindow');
    const text = document.getElementById('textToggleCustomWindow');
    if (!sec) return;
    if (sec.classList.contains('hidden')) {
      sec.classList.remove('hidden');
      if (btn) btn.setAttribute('aria-expanded', 'true');
      if (icon) icon.classList.add('rotate-180');
      if (text) text.innerText = 'Recolher';
    } else {
      sec.classList.add('hidden');
      if (btn) btn.setAttribute('aria-expanded', 'false');
      if (icon) icon.classList.remove('rotate-180');
      if (text) text.innerText = 'Expandir';
    }
  }

  function toggleEnableCustomWindow(enabled, silent = false) {
    state.customWindowEnabled = Boolean(enabled);
    const controls = document.getElementById('customWindowControls');
    const badge = document.getElementById('badgeCustomWindowStatus');
    if (controls) {
      if (state.customWindowEnabled) {
        controls.classList.remove('opacity-50', 'pointer-events-none');
      } else {
        controls.classList.add('opacity-50', 'pointer-events-none');
      }
    }
    if (badge) {
      if (state.customWindowEnabled) {
        badge.className = 'px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300';
        badge.innerText = 'Ativa';
      } else {
        badge.className = 'px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200';
        badge.innerText = 'Opcional';
      }
    }
    if (!silent) {
      savePreferences();
      onYearOrLocationChange();
    }
  }

  function setWindowYears(years, silent = false) {
    state.windowYears = years === 2 ? 2 : 1;
    const btn1 = document.getElementById('btnWindow1Year');
    const btn2 = document.getElementById('btnWindow2Years');
    if (btn1 && btn2) {
      if (state.windowYears === 1) {
        btn1.className = 'py-1 px-1 rounded-lg border text-[11px] font-bold transition-all flex items-center justify-center border-slate-900 bg-slate-900 text-white shadow-sm cursor-pointer';
        btn2.className = 'py-1 px-1 rounded-lg border text-[11px] font-medium transition-all flex items-center justify-center border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer';
      } else {
        btn1.className = 'py-1 px-1 rounded-lg border text-[11px] font-medium transition-all flex items-center justify-center border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer';
        btn2.className = 'py-1 px-1 rounded-lg border text-[11px] font-bold transition-all flex items-center justify-center border-slate-900 bg-slate-900 text-white shadow-sm cursor-pointer';
      }
    }
    if (!silent) {
      savePreferences();
      onYearOrLocationChange();
    }
  }

  function onCustomWindowParamsChange() {
    const input = document.getElementById('windowStartDateInput');
    if (input && input.value) {
      state.windowStartDate = input.value;
    }
    savePreferences();
    onYearOrLocationChange();
  }

  function addExcludedPeriod() {
    const startEl = document.getElementById('excludedPeriodStart');
    const endEl = document.getElementById('excludedPeriodEnd');
    if (!startEl || !endEl || !startEl.value || !endEl.value) {
      showToast('Informe a data inicial e a data final do período a evitar.', 'warning');
      return;
    }
    const sDate = parseDate(startEl.value);
    const eDate = parseDate(endEl.value);
    if (!sDate || !eDate || isNaN(sDate.getTime()) || isNaN(eDate.getTime())) {
      showToast('Datas inválidas informadas para o período.', 'danger');
      return;
    }
    if (sDate > eDate) {
      showToast('A data inicial deve ser anterior ou igual à data final.', 'warning');
      return;
    }

    state.excludedPeriods.push({
      id: Date.now() + Math.random(),
      start: formatISODate(sDate),
      end: formatISODate(eDate)
    });

    startEl.value = '';
    endEl.value = '';
    savePreferences();
    renderExcludedPeriods();
    runSimulation(false);
  }

  function removeExcludedPeriod(id) {
    state.excludedPeriods = state.excludedPeriods.filter(p => p.id !== id);
    savePreferences();
    renderExcludedPeriods();
    runSimulation(false);
  }

  function renderExcludedPeriods() {
    const container = document.getElementById('excludedPeriodsList');
    if (!container) return;
    if (state.excludedPeriods.length === 0) {
      container.innerHTML = '<span class="text-xs text-slate-400 italic">Nenhum período a evitar cadastrado. O sistema buscará em todas as datas disponíveis.</span>';
      return;
    }

    function formatDisplayDate(isoStr) {
      if (!isoStr) return '';
      if (isoStr.includes('/')) return isoStr;
      const [y, m, d] = isoStr.split('-');
      return `${d}/${m}/${y}`;
    }

    container.innerHTML = state.excludedPeriods.map(p => {
      const safeId = Number.isFinite(Number(p.id)) ? Number(p.id) : 0;
      return `
      <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-900 border border-rose-200 text-xs font-bold shadow-sm">
        <i data-lucide="ban" class="w-3.5 h-3.5 text-rose-600"></i>
        <span>${escapeHtml(formatDisplayDate(p.start))} até ${escapeHtml(formatDisplayDate(p.end))}</span>
        <button type="button" onclick="removeExcludedPeriod(${safeId})" class="text-rose-500 hover:text-rose-700 p-0.5 rounded cursor-pointer" title="Remover período">
          <i data-lucide="x" class="w-3 h-3"></i>
        </button>
      </div>
    `;
    }).join('');

    if (window.lucide && container) window.lucide.createIcons({ root: container });
  }

  // ----------------------------------------------------
  // DIAS DA SEMANA DE TRABALHO (SELETOR TÁTIL)
  // ----------------------------------------------------
  function initWorkingDaysUI() {
    const container = document.getElementById('workingDaysContainer');
    if (!container) return;
    container.innerHTML = '';
    DAYS_NAME.forEach((name, idx) => {
      const isChecked = state.workingDays[idx];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', isChecked ? 'true' : 'false');
      btn.onclick = () => toggleWorkingDay(idx);
      btn.className = `py-2 px-0 w-full text-center rounded-xl border text-[11px] font-bold transition-all duration-200 cursor-pointer ${
        isChecked 
          ? 'bg-slate-900 border-slate-900 text-white shadow-sm scale-100 ring-2 ring-slate-900/10' 
          : 'bg-slate-100 border-slate-200 text-slate-400 hover:bg-slate-200 hover:text-slate-600'
      }`;
      btn.innerText = name;
      container.appendChild(btn);
    });
  }

  let _simulationDebounceTimer = null;
  function runSimulationDebounced(delay = 100) {
    if (!state.hasCalculated) return;
    if (_simulationDebounceTimer) clearTimeout(_simulationDebounceTimer);
    _simulationDebounceTimer = setTimeout(() => {
      runSimulation(false);
    }, delay);
  }

  function toggleWorkingDay(idx) {
    const activeCount = state.workingDays.filter(Boolean).length;
    if (state.workingDays[idx] && activeCount <= 1) {
      showToast('Mantenha pelo menos 1 dia útil de expediente na semana.', 'warning');
      return;
    }
    state.workingDays[idx] = !state.workingDays[idx];
    initWorkingDaysUI();
    savePreferences();
    runSimulationDebounced(100);
  }

  // ----------------------------------------------------
  // PRESETS RÁPIDOS DE DIAS DE FÉRIAS (30, 20, 15)
  // ----------------------------------------------------
  function updateVacationPresetButtons(days) {
    if (typeof document === 'undefined') return;
    [30, 20, 15].forEach(preset => {
      const btn = document.getElementById(`btnPreset${preset}`);
      if (!btn) return;
      if (days === preset) {
        btn.className = 'px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border border-slate-900 bg-slate-900 text-white transition-colors cursor-pointer';
      } else {
        btn.className = 'px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer';
      }
    });
  }

  function setVacationDays(days) {
    updateVacationPresetButtons(days);
    if (state.vacationDays === days) return;
    state.vacationDays = days;
    const el = document.getElementById('vacationDays');
    if (el) el.value = days;
    savePreferences();
    runSimulationDebounced(100);
  }

  function onVacationDaysInput(e) {
    let val = parseInt(e.target.value, 10);
    if (!isNaN(val) && val >= 1 && val <= 30) {
      updateVacationPresetButtons(val);
      if (state.vacationDays === val) return;
      state.vacationDays = val;
      savePreferences();
      runSimulationDebounced(200);
    }
  }

  // ----------------------------------------------------
  // STEPPER DO BANCO DE HORAS (+ / -)
  // ----------------------------------------------------
  function changeCompensation(delta) {
    let val = (state.compensationDays || 0) + delta;
    if (val < 0) val = 0;
    if (val > 15) val = 15;
    if (val === state.compensationDays) return;
    state.compensationDays = val;

    const inputEl = document.getElementById('compensationDays');
    const displayEl = document.getElementById('compensationDaysDisplay');
    if (inputEl) inputEl.value = val;
    if (displayEl) {
      displayEl.innerText = `${val} dia${val === 1 ? '' : 's'}`;
    }
    savePreferences();
    runSimulationDebounced(100);
  }

  // ----------------------------------------------------
  // DIVISÃO DE PARCELAS (1, 2 OU 3 ETAPAS)
  // ----------------------------------------------------
  function setSplit(count, silent = false) {
    if (!silent && state.vacationSplit === count) return;
    state.vacationSplit = count;
    [1, 2, 3].forEach(i => {
      const btn = document.getElementById(`btnSplit${i}`);
      if (!btn) return;
      if (i === count) {
        btn.className = 'py-2.5 px-2 rounded-xl border font-black text-sm transition-all flex items-center justify-center border-slate-900 bg-slate-900 text-white shadow-sm cursor-pointer';
      } else {
        btn.className = 'py-2.5 px-2 rounded-xl border font-black text-sm transition-all flex items-center justify-center border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer';
      }
    });
    if (!silent) {
      savePreferences();
      runSimulationDebounced(100);
    }
  }

  // ----------------------------------------------------
  // ESCALA DE RECESSO DE FIM DE ANO (MGI / PORTARIA SRT & UFBA)
  // ----------------------------------------------------
  function setRecessShift(shift, silent = false) {
    if (!silent && state.recessShift === shift) return;
    state.recessShift = shift;

    ['none', 'natal', 'ano_novo'].forEach(s => {
      const btn = document.getElementById(`btnRecess_${s}`);
      if (btn) {
        if (s === shift) {
          btn.className = 'py-1.5 px-1 rounded-lg text-[11px] font-bold transition-all text-center flex items-center justify-center bg-slate-900 text-white shadow-sm cursor-pointer whitespace-nowrap';
        } else {
          btn.className = 'py-1.5 px-1 rounded-lg text-[11px] font-semibold transition-all text-center flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap';
        }
      }
    });

    const desc = document.getElementById('recessShiftDescription');
    if (desc) {
      if (shift === 'natal') {
        desc.innerHTML = '<span class="text-sky-700 font-bold">🎄 Turma Natal Ativa:</span> dias úteis da semana do Natal são recesso compensado. 25/Dez e 01/Jan seguem feriados nacionais.';
      } else if (shift === 'ano_novo') {
        desc.innerHTML = '<span class="text-amber-600 font-bold">🎆 Turma Ano Novo Ativa:</span> dias úteis da semana do Ano Novo são recesso compensado. 25/Dez e 01/Jan seguem feriados nacionais.';
      } else {
        desc.innerHTML = 'Sem revezamento. 25/Dez e 01/Jan seguem feriados para todos.';
      }
    }

    if (!silent) {
      savePreferences();
      onYearOrLocationChange();
    }
  }

  // ----------------------------------------------------
  // ATUALIZAÇÃO DE ANO / LOCALIDADE / FERIADOS
  // ----------------------------------------------------
  function onYearOrLocationChange() {
    const yrEl = document.getElementById('selectedYear');
    if (yrEl) state.selectedYear = parseInt(yrEl.value) || 2027;
    const locEl = document.getElementById('selectedLocation');
    if (locEl) state.selectedLocation = locEl.value || 'UFBA_SALVADOR';
    const autoBridgeEl = document.getElementById('autoBridgeHolidays');
    if (autoBridgeEl) state.autoBridgeHolidays = autoBridgeEl.checked;
    const carnavalEl = document.getElementById('includeCarnavalCircuito');
    if (carnavalEl) state.includeCarnavalCircuito = carnavalEl.checked;
    const vEl = document.getElementById('includeVesperas');
    state.includeVesperas = vEl ? vEl.checked : true;

    const yrDisp = document.getElementById('currentYearDisplay');
    if (yrDisp) yrDisp.innerText = getActivePeriodLabel();

    state.holidays = buildHolidaysForState();

    renderHolidaysTable();
    updateHolidayCountDisplay();
    runSimulation(false);
  }

  function updateHolidayCountDisplay() {
    const countEl = document.getElementById('holidayCountDisplay');
    if (!countEl) return;
    const locText = state.selectedLocation === 'UFBA_SALVADOR' ? 'para a UFBA em Salvador (BA)' : 'no calendário';

    if (state.customWindowEnabled && state.windowStartDate) {
      const sDate = parseDate(state.windowStartDate) || new Date(state.selectedYear, 0, 1);
      const yrs = state.windowYears === 2 ? 2 : 1;
      const eDate = new Date(sDate.getFullYear() + yrs, sDate.getMonth(), sDate.getDate() - 1);

      const scopedHolidays = (state.holidays || []).filter(h => {
        const d = parseDate(h.date);
        return d && d >= sDate && d <= eDate;
      });
      countEl.innerText = `${scopedHolidays.length} Feriados e Pontes Oficiais na Janela (${formatDate(sDate)} a ${formatDate(eDate)})`;
    } else {
      const yearHolidays = (state.holidays || []).filter(h => {
        const d = parseDate(h.date);
        return d && d.getFullYear() === state.selectedYear;
      });
      countEl.innerText = `${yearHolidays.length} Feriados e Pontes Oficiais ${locText} para ${state.selectedYear}`;
    }
  }

  function toggleHolidayList() {
    const sec = document.getElementById('holidayListSection');
    const btn = document.getElementById('btnToggleHolidayList');
    const text = document.getElementById('btnHolidayToggleText');
    if (!sec) return;
    if (sec.classList.contains('hidden')) {
      sec.classList.remove('hidden');
      if (btn) btn.setAttribute('aria-expanded', 'true');
      if (text) text.innerText = 'Esconder Feriados';
    } else {
      sec.classList.add('hidden');
      if (btn) btn.setAttribute('aria-expanded', 'false');
      if (text) text.innerText = 'Ver / Customizar Feriados';
    }
  }

  function renderHolidaysTable() {
    const container = document.getElementById('holidayTableContainer');
    if (!container) return;
    container.innerHTML = '';

    let yearHolidays;
    if (state.customWindowEnabled && state.windowStartDate) {
      const sDate = parseDate(state.windowStartDate) || new Date(state.selectedYear, 0, 1);
      const yrs = state.windowYears === 2 ? 2 : 1;
      const eDate = new Date(sDate.getFullYear() + yrs, sDate.getMonth(), sDate.getDate() - 1);
      yearHolidays = (state.holidays || [])
        .map((h, originalIdx) => ({ h, originalIdx }))
        .filter(({ h }) => {
          const d = parseDate(h.date);
          return d && d >= sDate && d <= eDate;
        });
    } else {
      yearHolidays = (state.holidays || [])
        .map((h, originalIdx) => ({ h, originalIdx }))
        .filter(({ h }) => {
          const d = parseDate(h.date);
          return d && d.getFullYear() === state.selectedYear;
        });
    }

    if (yearHolidays.length === 0) {
      container.innerHTML = '<p class="text-xs text-slate-400 py-2">Nenhum feriado cadastrado para este período.</p>';
      return;
    }

    yearHolidays.forEach(({ h, originalIdx }) => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between py-1.5 px-3 rounded-xl hover:bg-slate-100 text-xs transition-colors bg-white border border-slate-100 shadow-sm';

      let typeBadge = '';
      if (h.type === 'custom') {
        typeBadge = `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 text-sky-900 border border-sky-200">Personalizado</span>`;
      } else if (checkFacultativo(h)) {
        typeBadge = `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-900 border border-blue-300">Ponto Facultativo</span>`;
      } else {
        typeBadge = `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-950 border border-amber-300">Feriado</span>`;
      }

      row.innerHTML = `
        <div class="flex items-center gap-2 flex-wrap">
          <span class="font-mono font-bold text-slate-800 text-[11px] tabular-nums">${formatDate(h.date)}</span>
          <span class="text-slate-700 font-medium">${escapeHtml(h.name)}</span>
          ${typeBadge}
        </div>
        <button type="button" onclick="removeHoliday(${originalIdx})" class="text-slate-400 hover:text-red-500 p-1 rounded-lg transition-colors cursor-pointer" title="Excluir feriado do cálculo">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        </button>
      `;
      container.appendChild(row);
    });

    if (window.lucide && container) window.lucide.createIcons({ root: container });
  }

  function removeHoliday(idx) {
    const removed = state.holidays[idx];
    state.holidays.splice(idx, 1);
    if (removed && removed.type === 'custom') {
      const removedIso = formatISODate(parseDate(removed.date) || new Date(removed.date));
      state.customHolidays = (state.customHolidays || []).filter(ch => ch.date !== removedIso);
      savePreferences();
    }
    renderHolidaysTable();
    updateHolidayCountDisplay();
    runSimulation(false);
  }

  function addCustomHoliday() {
    const dateInput = document.getElementById('newHolidayDate');
    const nameInput = document.getElementById('newHolidayName');

    if (!dateInput || !nameInput || !dateInput.value || !nameInput.value) {
      showToast('Preencha a data (DD/MM/AAAA) e o nome do recesso/folga.', 'warning');
      return;
    }

    const d = parseDate(dateInput.value.trim());
    if (!d || isNaN(d.getTime())) {
      showToast('Data inválida. Use o formato DD/MM/AAAA (ex: 28/10/2027).', 'danger');
      return;
    }

    const cleanName = nameInput.value.trim();
    const iso = formatISODate(d);
    if (!Array.isArray(state.customHolidays)) state.customHolidays = [];
    const existingIdx = state.customHolidays.findIndex(ch => ch.date === iso);
    if (existingIdx !== -1) {
      state.customHolidays[existingIdx].name = cleanName;
    } else {
      state.customHolidays.push({ date: iso, name: cleanName, type: 'custom' });
    }

    state.holidays = buildHolidaysForState();
    savePreferences();

    dateInput.value = '';
    nameInput.value = '';
    renderHolidaysTable();
    updateHolidayCountDisplay();
    runSimulation(false);
    showToast(`Folga personalizada "${cleanName}" (${formatDate(d)}) salva no seu calendário.`, 'success');
  }

  function getActiveRibbonWindowOpt() {
    return state.customWindowEnabled ? { windowStartDate: state.windowStartDate, windowYears: state.windowYears } : null;
  }

  function renderFloatingRibbonHud() {
    if (typeof document === 'undefined') return;
    const inner = document.getElementById('annualRibbonFloatingInner');
    const popover = document.getElementById('annualRibbonFloatingPopover');
    const scIdx = state.activeScenarioIndex !== undefined ? state.activeScenarioIndex : 0;
    const sc = getScenarioByRef(scIdx) || (state.currentScenarios && state.currentScenarios[0]);
    if (!inner || !sc) return;
    const ribbonIdx = typeof scIdx === 'number' ? scIdx : 0;

    const winOpt = getActiveRibbonWindowOpt();
    inner.innerHTML = renderAnnualRibbon(
      sc,
      state.selectedYear,
      ribbonIdx,
      state.holidays,
      winOpt,
      true,
      {
        isFloating: true,
        toggleAction: 'toggleFloatingRibbonExpand',
        isPopoverExpanded: Boolean(state.floatingRibbonExpanded)
      }
    );

    if (popover) {
      if (state.floatingRibbonExpanded) {
        popover.innerHTML = renderAnnualRibbon(
          sc,
          state.selectedYear,
          ribbonIdx,
          state.holidays,
          winOpt,
          false,
          {
            isFloating: true,
            toggleAction: 'toggleFloatingRibbonExpand',
            isPopoverExpanded: true
          }
        );
        popover.classList.remove('hidden');
      } else {
        popover.classList.add('hidden');
        popover.innerHTML = '';
      }
    }

    if (typeof window !== 'undefined' && window.lucide) {
      window.lucide.createIcons({ root: inner });
      if (popover && state.floatingRibbonExpanded) {
        window.lucide.createIcons({ root: popover });
      }
    }
  }

  function closeFloatingRibbonPopover() {
    if (!state.floatingRibbonExpanded) return;
    state.floatingRibbonExpanded = false;
    renderFloatingRibbonHud();
  }

  function toggleFloatingRibbonExpand() {
    state.floatingRibbonExpanded = !state.floatingRibbonExpanded;
    state._floatingPopoverScrollY = typeof window !== 'undefined' ? (window.scrollY || window.pageYOffset || 0) : 0;
    renderFloatingRibbonHud();
  }

  function syncFloatingRibbonHud() {
    if (typeof document === 'undefined') return;
    const hud = document.getElementById('annualRibbonFloatingHud');
    const ribbonContainer = document.getElementById('annualRibbonContainer');
    const resultsSection = document.getElementById('resultsSection');
    if (!hud || !ribbonContainer) return;

    const hasResults = Boolean(
      resultsSection &&
      !resultsSection.classList.contains('hidden') &&
      state.currentScenarios &&
      state.currentScenarios.length > 0
    );

    let shouldShow = false;
    if (hasResults && typeof ribbonContainer.getBoundingClientRect === 'function') {
      const rect = ribbonContainer.getBoundingClientRect();
      // Mostra a cápsula flutuante assim que a fita panorâmica sai do topo da tela
      shouldShow = rect.bottom < 12;
    }

    if (shouldShow) {
      if (!state.ribbonFloatingVisible) {
        state.ribbonFloatingVisible = true;
        renderFloatingRibbonHud();
      } else if (state.floatingRibbonExpanded && typeof window !== 'undefined') {
        const curY = window.scrollY || window.pageYOffset || 0;
        if (Math.abs(curY - (state._floatingPopoverScrollY || 0)) > 140) {
          state.floatingRibbonExpanded = false;
          renderFloatingRibbonHud();
        }
      }
      hud.classList.remove('-translate-y-24', 'opacity-0', 'pointer-events-none');
      hud.classList.add('translate-y-0', 'opacity-100', 'pointer-events-auto');
    } else {
      if (state.ribbonFloatingVisible || state.floatingRibbonExpanded) {
        state.ribbonFloatingVisible = false;
        state.floatingRibbonExpanded = false;
        const popover = document.getElementById('annualRibbonFloatingPopover');
        if (popover) {
          popover.classList.add('hidden');
          popover.innerHTML = '';
        }
      }
      hud.classList.add('-translate-y-24', 'opacity-0', 'pointer-events-none');
      hud.classList.remove('translate-y-0', 'opacity-100', 'pointer-events-auto');
    }
  }

  function initRibbonScrollListener() {
    if (typeof window === 'undefined' || state._ribbonScrollInitialized) return;
    state._ribbonScrollInitialized = true;
    let ticking = false;
    const onScrollOrResize = () => {
      if (ticking) return;
      ticking = true;
      const run = () => {
        ticking = false;
        syncFloatingRibbonHud();
      };
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(run);
      } else {
        run();
      }
    };
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    if (typeof document !== 'undefined') {
      document.addEventListener('click', (e) => {
        if (!state.floatingRibbonExpanded) return;
        const hud = document.getElementById('annualRibbonFloatingHud');
        if (hud && e.target && typeof hud.contains === 'function' && !hud.contains(e.target)) {
          closeFloatingRibbonPopover();
        }
      });
    }
  }

  function toggleRibbonCollapse() {
    state.ribbonCollapsed = !state.ribbonCollapsed;
    const ribbonContainer = document.getElementById('annualRibbonContainer');
    const scIdx = state.activeScenarioIndex !== undefined ? state.activeScenarioIndex : 0;
    const sc = getScenarioByRef(scIdx) || (state.currentScenarios && state.currentScenarios[0]);
    if (ribbonContainer && sc) {
      ribbonContainer.innerHTML = renderAnnualRibbon(
        sc,
        state.selectedYear,
        typeof scIdx === 'number' ? scIdx : 0,
        state.holidays,
        getActiveRibbonWindowOpt(),
        state.ribbonCollapsed
      );
      if (window.lucide) window.lucide.createIcons({ root: ribbonContainer });
      syncFloatingRibbonHud();
    }
  }

  function toggleShowAllScenarios() {
    state.showAllScenarios = !state.showAllScenarios;
    setScenarioFilter(state.activeFilter || 'all');
  }

  // ----------------------------------------------------
  // SELEÇÃO DINÂMICA DO CENÁRIO NA FITA ANUAL DO TEMPO
  // ----------------------------------------------------
  function selectScenarioForRibbon(sIdx, shouldScroll = false) {
    const targetSc = getScenarioByRef(sIdx);
    if (!targetSc) return;
    state.activeScenarioIndex = sIdx;

    const ribbonContainer = document.getElementById('annualRibbonContainer');
    if (ribbonContainer) {
      ribbonContainer.innerHTML = renderAnnualRibbon(
        targetSc,
        state.selectedYear,
        typeof sIdx === 'number' ? sIdx : 0,
        state.holidays,
        getActiveRibbonWindowOpt(),
        state.ribbonCollapsed
      );
    }

    // Atualiza também a cápsula flutuante para refletir a opção ativa imediatamente
    renderFloatingRibbonHud();

    // Atualiza botões e indicadores em todos os cards
    state.currentScenarios.forEach((_, idx) => {
      const btn = document.getElementById(`ribbonActiveBtn_${idx}`);
      const card = document.getElementById(`scenarioCard_${idx}`);
      const isSelected = idx === sIdx;

      if (btn) {
        if (isSelected) {
          btn.className = 'w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-100 text-slate-900 text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer';
          btn.innerHTML = '<i data-lucide="check" class="w-4 h-4 text-emerald-600"></i><span>Ativo na Fita Anual</span>';
        } else {
          btn.className = 'w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer';
          btn.innerHTML = '<i data-lucide="activity" class="w-4 h-4 text-slate-500"></i><span>Destacar na Fita Anual</span>';
        }
      }

      if (card) {
        if (isSelected) {
          card.className = 'scroll-mt-16 bg-white rounded-2xl border-2 border-amber-400 shadow-sm ring-2 ring-amber-400/20 transition-all duration-200 overflow-hidden';
        } else {
          card.className = 'scroll-mt-16 bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 hover:shadow-sm transition-all duration-200 overflow-hidden';
        }
      }
    });

    if (window.lucide) {
      if (ribbonContainer) window.lucide.createIcons({ root: ribbonContainer });
      const curBtn = document.getElementById(`ribbonActiveBtn_${sIdx}`);
      if (curBtn) window.lucide.createIcons({ root: curBtn });
    }

    if (shouldScroll && ribbonContainer) {
      ribbonContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ----------------------------------------------------
  // ACORDEÃO DE DETALHES DO CENÁRIO (COM SINCRONIZAÇÃO AUTOMÁTICA DA FITA)
  // ----------------------------------------------------
  function toggleScenario(sIdx) {
    const body = document.getElementById(`scenarioBody_${sIdx}`);
    const toggleBtn = document.getElementById(`scenarioToggleBtn_${sIdx}`);
    const btnText = document.getElementById(`scenarioBtnText_${sIdx}`);
    const btnIcon = document.getElementById(`scenarioBtnIcon_${sIdx}`);
    if (!body) return;

    if (body.classList.contains('hidden')) {
      body.classList.remove('hidden');
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', 'true');
        toggleBtn.setAttribute('aria-label', `Recolher detalhes da Opção ${sIdx + 1}`);
      }
      if (btnText) btnText.innerText = 'Recolher';
      if (btnIcon) {
        btnIcon.classList.add('rotate-180');
      }
      // Ao expandir qualquer opção, a Fita Anual se atualiza automaticamente para ela!
      selectScenarioForRibbon(sIdx, false);
    } else {
      body.classList.add('hidden');
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.setAttribute('aria-label', `Ver detalhes da Opção ${sIdx + 1}`);
      }
      if (btnText) btnText.innerText = 'Ver Detalhes';
      if (btnIcon) {
        btnIcon.classList.remove('rotate-180');
      }
    }
  }

  // ----------------------------------------------------
  // ALTERNADOR DO MINI-CALENDÁRIO DA ETAPA (SOB DEMANDA)
  // ----------------------------------------------------
  function toggleMiniCalendar(sIdx, pIdx) {
    const el = document.getElementById(`miniCalendar_${sIdx}_${pIdx}`);
    const btnText = document.getElementById(`btnCalendarText_${sIdx}_${pIdx}`);
    const btnIcon = document.getElementById(`btnCalendarIcon_${sIdx}_${pIdx}`);
    if (!el) return;

    if (el.classList.contains('hidden')) {
      el.classList.remove('hidden');
      if (btnText) btnText.innerText = 'Ocultar mês';
      if (btnIcon) {
        btnIcon.setAttribute('data-lucide', 'chevron-up');
        if (window.lucide && btnIcon.parentElement) window.lucide.createIcons({ root: btnIcon.parentElement });
      }
    } else {
      el.classList.add('hidden');
      if (btnText) btnText.innerText = 'Ver mês';
      if (btnIcon) {
        btnIcon.setAttribute('data-lucide', 'calendar');
        if (window.lucide && btnIcon.parentElement) window.lucide.createIcons({ root: btnIcon.parentElement });
      }
    }
  }

  // ----------------------------------------------------
  // ALTERNADOR DE ABAS DE ETAPAS DO CENÁRIO (UMA POR VEZ OU TODAS)
  // ----------------------------------------------------
  function selectStageTab(sIdx, tabKey, periodCount) {
    const scRef = getScenarioByRef(sIdx);
    const totalPeriods = periodCount || (scRef ? scRef.periods.length : 3);

    for (let p = 0; p < totalPeriods; p++) {
      const btn = document.getElementById(`tabBtn_${sIdx}_${p}`);
      const badgeNum = document.getElementById(`tabBadge_${sIdx}_${p}`);
      const container = document.getElementById(`stageContainer_${sIdx}_${p}`);
      const gap = document.getElementById(`gapConnector_${sIdx}_${p}`);
      const isCurrent = (tabKey === p) || (tabKey === 'all');

      if (btn) {
        const isSelectedTab = tabKey === p;
        btn.setAttribute('aria-selected', isSelectedTab ? 'true' : 'false');
        btn.setAttribute('tabindex', isSelectedTab ? '0' : '-1');
        if (isSelectedTab) {
          btn.className = 'px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 bg-slate-900 text-white';
          if (badgeNum) badgeNum.className = 'w-4 h-4 rounded bg-white/20 text-white flex items-center justify-center font-mono font-bold text-[9px]';
        } else {
          btn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 text-slate-600 hover:bg-white hover:text-slate-900';
          if (badgeNum) badgeNum.className = 'w-4 h-4 rounded bg-slate-200/80 text-slate-700 flex items-center justify-center font-mono font-bold text-[9px]';
        }
      }

      // Atualiza estilo do conector sutil de intervalo na linha do tempo
      if (p > 0) {
        const gapEl = document.getElementById(`tabGap_${sIdx}_${p}`);
        if (gapEl) {
          if (tabKey === p) {
            gapEl.className = 'flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs select-none shrink-0 text-amber-950 font-bold bg-amber-400/20 transition-all';
          } else {
            gapEl.className = 'flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs select-none shrink-0 text-slate-500 hover:text-slate-800 transition-all';
          }
        }
      }

      if (container) {
        if (isCurrent) {
          container.classList.remove('hidden');
        } else {
          container.classList.add('hidden');
        }
      }

      if (gap) {
        if (tabKey === 'all') {
          gap.classList.remove('hidden');
        } else {
          gap.classList.add('hidden');
        }
      }
    }

    // Botão "Ver Todas"
    const btnAll = document.getElementById(`tabBtn_${sIdx}_all`);
    if (btnAll) {
      const isAll = tabKey === 'all';
      btnAll.setAttribute('aria-selected', isAll ? 'true' : 'false');
      btnAll.setAttribute('tabindex', isAll ? '0' : '-1');
      if (isAll) {
        btnAll.className = 'px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 bg-slate-900 text-white';
      } else {
        btnAll.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 text-slate-600 hover:bg-white hover:text-slate-900';
      }
    }

    // Atualiza texto informativo da aba
    const infoEl = document.getElementById(`tabInfo_${sIdx}`);
    if (infoEl) {
      if (tabKey === 'all') {
        infoEl.innerHTML = '<span class="flex items-center gap-1 text-slate-600"><i data-lucide="layers" class="w-3.5 h-3.5 text-slate-500"></i> Exibindo todas as etapas</span>';
      } else {
        const stageNum = tabKey + 1;
        infoEl.innerHTML = `<span class="flex items-center gap-1 text-slate-600"><i data-lucide="calendar" class="w-3.5 h-3.5 text-slate-500"></i> Exibindo Etapa ${stageNum} de ${totalPeriods}</span>`;
      }
    }

    if (window.lucide && infoEl) window.lucide.createIcons({ root: infoEl });
  }

  function handleStageTabKeydown(e, sIdx, currentTabKey, periodCount) {
    if (!e || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const scRef = getScenarioByRef(sIdx);
    const totalPeriods = periodCount || (scRef ? scRef.periods.length : 3);
    const keys = [];
    for (let p = 0; p < totalPeriods; p++) keys.push(p);
    keys.push('all');

    const curIndex = keys.indexOf(currentTabKey);
    let nextIndex = curIndex === -1 ? 0 : curIndex;
    if (e.key === 'ArrowRight') nextIndex = (nextIndex + 1) % keys.length;
    else if (e.key === 'ArrowLeft') nextIndex = (nextIndex - 1 + keys.length) % keys.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = keys.length - 1;

    const nextKey = keys[nextIndex];
    selectStageTab(sIdx, nextKey, totalPeriods);
    if (typeof document !== 'undefined') {
      const targetBtn = document.getElementById(`tabBtn_${sIdx}_${nextKey}`);
      if (targetBtn && typeof targetBtn.focus === 'function') targetBtn.focus();
    }
  }

  // ----------------------------------------------------
  // MOTOR DE ROTAS E TAGS TEMÁTICAS INTELIGENTES (DELEGADO A js/tags.js)
  // ----------------------------------------------------
  function resolveScenarioTheme(sc, sIdx, distribute = false) {
    if (typeof getScenarioStrategicTheme === 'function') {
      return getScenarioStrategicTheme(sc, sIdx, distribute);
    }
    return { text: '✨ Alavancagem Otimizada', style: 'bg-purple-100 text-purple-950 border border-purple-300' };
  }

  // ====================================================
  // GERADORES DE HTML DE RENDERIZAÇÃO (EXTRAÍDOS DA runSimulation)
  // Cada função produz uma string HTML autônoma para um
  // subcomponente do card de cenário. Isso mantém a
  // runSimulation focada na lógica de estado e curadoria.
  // ====================================================

  // Gera os badges de mérito (Campeã, Campeã Alternativa, Férias de Julho, Fim de Ano, 10+10+10, Anti-Fadiga)
  function buildBadgesHtml(sc, sIdx, distributeThroughoutYear) {
    if (typeof rBuildBadgesHtml === 'function') {
      return rBuildBadgesHtml(sc, sIdx, distributeThroughoutYear);
    }
    return '';
  }

  // Gera o bloco HTML de uma etapa individual (itinerário boarding pass + mini-calendário)
  function buildPeriodHtml(sc, sIdx, p, pIdx, optimizer, optState, miniCalendarRenderer) {
    if (typeof rBuildPeriodHtml === 'function') {
      return rBuildPeriodHtml(sc, sIdx, p, pIdx, optimizer, optState || state, miniCalendarRenderer || renderMiniCalendar);
    }
    return '';
  }

  function buildVariantsBarHtml(canonicalRoot, sIdx, activeVariantIdx = -1) {
    if (typeof rBuildVariantsBarHtml === 'function') {
      return rBuildVariantsBarHtml(canonicalRoot, sIdx, activeVariantIdx);
    }
    return '';
  }

  // Gera o HTML completo do card de cenário (accordion header + body com todas as etapas)
  function buildScenarioCardHtml(sc, sIdx, isChampion, isRibbonActive, isCompared, theme, badgesHtml, tabsHtml, periodsBodyHtml, isHidden = false, variantsBarHtml = '', variantsCount = 0, isExpanded = isChampion) {
    if (typeof rBuildScenarioCardHtml === 'function') {
      return rBuildScenarioCardHtml(sc, sIdx, isChampion, isRibbonActive, isCompared, theme, badgesHtml, tabsHtml, periodsBodyHtml, isHidden, variantsBarHtml, variantsCount, isExpanded);
    }
    return '';
  }

  function buildStageTabsHtml(sc, sIdx) {
    if (!sc || !Array.isArray(sc.periods) || sc.periods.length <= 1) return '';
    const sRef = typeof sIdx === 'string' ? `'${sIdx}'` : sIdx;
    const tabsLabel = sIdx === 'guided' ? 'Etapas do Roteiro Personalizado' : `Etapas da Opção ${sIdx + 1}`;
    const tabsItems = [];
    sc.periods.forEach((p, pIdx) => {
      if (pIdx > 0) {
        const prevP = sc.periods[pIdx - 1];
        const gapDays = Math.round((p.effectiveStart - prevP.returnDate) / (1000 * 60 * 60 * 24));
        const monthsVal = (gapDays / 30.4).toFixed(1);
        const monthsStr = monthsVal.endsWith('.0') ? `${parseInt(monthsVal, 10)}m` : `${monthsVal}m`;
        tabsItems.push(`
          <div id="tabGap_${sIdx}_${pIdx}"
            title="Intervalo de trabalho entre Etapa ${pIdx} e Etapa ${pIdx + 1}: ${gapDays} dias (~${monthsStr} de recarga)"
            class="flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-xs select-none shrink-0 text-slate-500 hover:text-slate-800 transition-all">
            <span class="w-2 h-0.5 bg-slate-300 rounded-full"></span>
            <i data-lucide="clock" class="w-3 h-3 text-slate-400"></i>
            <span class="font-mono font-bold text-slate-700 text-[11px]">${gapDays}d</span>
            <span class="text-[10px] text-slate-400 hidden sm:inline">(~${monthsStr})</span>
            <i data-lucide="arrow-right" class="w-3 h-3 text-slate-400"></i>
            <span class="w-2 h-0.5 bg-slate-300 rounded-full"></span>
          </div>
        `);
      }
      tabsItems.push(`
        <button type="button"
          role="tab"
          aria-selected="${pIdx === 0 ? 'true' : 'false'}"
          tabindex="${pIdx === 0 ? '0' : '-1'}"
          id="tabBtn_${sIdx}_${pIdx}"
          onclick="event.stopPropagation(); window.OtimizaApp.selectStageTab(${sRef}, ${pIdx}, ${sc.periods.length})"
          onkeydown="window.OtimizaApp.handleStageTabKeydown(event, ${sRef}, ${pIdx}, ${sc.periods.length})"
          class="px-3 py-1.5 rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${pIdx === 0 ? 'bg-slate-900 text-white font-bold' : 'text-slate-600 hover:bg-white hover:text-slate-900 font-semibold'}">
          <span id="tabBadge_${sIdx}_${pIdx}" class="w-4 h-4 rounded ${pIdx === 0 ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'} flex items-center justify-center font-mono font-bold text-[9px]">${String(pIdx + 1).padStart(2, '0')}</span>
          <span>Etapa ${pIdx + 1} (${p.length}d)</span>
        </button>
      `);
    });
    return `
      <!-- SELETOR DE ETAPAS VIA ABAS (CLEAN SEGMENTED CONTROL) -->
      <div class="w-full flex items-center justify-between gap-2 p-1 bg-slate-200/70 rounded-xl border border-slate-200/90">
        <div role="tablist" aria-label="${tabsLabel}" class="flex items-center gap-1 overflow-x-auto custom-scrollbar flex-nowrap max-w-full">
          ${tabsItems.join('')}
          <div class="h-4 w-px bg-slate-300 shrink-0 mx-1 hidden sm:block"></div>
          <button type="button"
            role="tab"
            aria-selected="false"
            tabindex="-1"
            id="tabBtn_${sIdx}_all"
            onclick="event.stopPropagation(); window.OtimizaApp.selectStageTab(${sRef}, 'all', ${sc.periods.length})"
            onkeydown="window.OtimizaApp.handleStageTabKeydown(event, ${sRef}, 'all', ${sc.periods.length})"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 text-slate-600 hover:bg-white hover:text-slate-900">
            <i data-lucide="layers" class="w-3.5 h-3.5"></i>
            <span>Todas</span>
          </button>
        </div>
        <div id="tabInfo_${sIdx}" class="text-[11px] font-medium text-slate-500 flex items-center gap-1.5 shrink-0 px-2 hidden 2xl:flex">
          <span class="flex items-center gap-1 text-slate-500">
            <i data-lucide="calendar" class="w-3.5 h-3.5 text-slate-400"></i>
            Etapa 1 de ${sc.periods.length}
          </span>
        </div>
      </div>
    `;
  }

  function renderScenarioCardAt(sIdx, opts = {}) {
    const isGuided = sIdx === 'guided';
    const sc = getScenarioByRef(sIdx);
    const canon = isGuided ? sc : ((state.canonicalScenarios && state.canonicalScenarios[sIdx]) || sc);
    if (!sc) return '';
    const optimizer = opts.optimizer || state.lastOptimizer || new VacationOptimizer({
      ...state,
      windowStartDate: state.customWindowEnabled ? state.windowStartDate : null,
      windowYears: state.customWindowEnabled ? state.windowYears : 1,
      excludedPeriods: state.excludedPeriods
    });
    const isChampion = !isGuided && sIdx === 0;
    const isExpanded = typeof opts.isExpanded === 'boolean' ? opts.isExpanded : isGuided;
    const isRibbonActive = sIdx === (state.activeScenarioIndex !== undefined ? state.activeScenarioIndex : 0);
    const isCompared = !isGuided && Boolean(state.comparedScenarios && state.comparedScenarios.includes(sIdx));
    const isHidden = typeof opts.isHidden === 'boolean' ? opts.isHidden : (!isGuided && !state.showAllScenarios && sIdx >= 5);
    const theme = resolveScenarioTheme(sc, isGuided ? 0 : sIdx, state.distributeThroughoutYear);
    const badgesHtml = isGuided
      ? `<span class="text-[11px] font-bold text-amber-800 bg-amber-100/90 px-2 py-0.5 rounded-md whitespace-nowrap">Montado por Etapas</span>`
      : buildBadgesHtml(sc, sIdx, state.distributeThroughoutYear);
    const tabsHtml = buildStageTabsHtml(sc, sIdx);
    const activeVariantIdx = (!isGuided && canon && typeof canon._activeVariantIdx === 'number') ? canon._activeVariantIdx : -1;
    const variantsCount = (!isGuided && canon && Array.isArray(canon.variants)) ? canon.variants.length : 0;
    const variantsBarHtml = isGuided ? '' : buildVariantsBarHtml(canon, sIdx, activeVariantIdx);
    const periodsBodyHtml = sc.periods.map((p, pIdx) => buildPeriodHtml(sc, sIdx, p, pIdx, optimizer, state, renderMiniCalendar)).join('');
    return buildScenarioCardHtml(sc, sIdx, isChampion, isRibbonActive, isCompared, theme, badgesHtml, tabsHtml, periodsBodyHtml, isHidden, variantsBarHtml, variantsCount, isExpanded);
  }

  function renderSummaryBadge(best) {
    if (typeof document === 'undefined' || !best) return;
    const badge = document.getElementById('resultsSummaryBadge');
    if (!badge) return;
    const workVal = typeof best.workingDaysSaved === 'number'
      ? best.workingDaysSaved
      : best.periods.reduce((acc, p) => acc + (p.workingDaysSaved || 0), 0);
    badge.innerHTML = `
      <div class="flex items-center gap-1.5 flex-wrap text-xs text-slate-600">
        <span>Melhor marca: <strong class="font-mono tabular-nums text-emerald-700 font-bold">${best.totalOff} dias livres</strong> (${best.split.join('+')}${workVal > 0 ? ` · ${workVal} úteis` : ''})</span>
        ${state.distributeThroughoutYear ? '<span class="text-slate-300" aria-hidden="true">·</span><span class="text-teal-700 font-semibold">Anti-Fadiga ativo</span>' : ''}
        <span class="text-slate-300 hidden sm:inline" aria-hidden="true">·</span>
        <span class="text-slate-400 hidden sm:inline">Clique em qualquer opção para abrir etapas e calendários</span>
      </div>
    `;
  }

  /**
   * Alterna inline entre a estratégia principal (-1) e uma de suas micro-variações agrupadas (Camada A)
   * mantendo o ranking limpo, sem clones, mas com acesso imediato às nuances de ±dias/redistribuições.
   */
  function selectScenarioVariant(sIdx, variantIdx = -1) {
    const canon = state.canonicalScenarios && state.canonicalScenarios[sIdx];
    if (!canon) return false;
    const variants = Array.isArray(canon.variants) ? canon.variants : [];
    const targetIdx = (variantIdx >= 0 && variantIdx < variants.length) ? variantIdx : -1;

    canon._activeVariantIdx = targetIdx;
    const activeSc = targetIdx === -1
      ? canon
      : {
          ...variants[targetIdx],
          category: canon.category,
          variants: canon.variants
        };
    state.currentScenarios[sIdx] = activeSc;

    if (typeof document !== 'undefined') {
      const existingCard = document.getElementById(`scenarioCard_${sIdx}`);
      if (existingCard) {
        const bodyEl = document.getElementById(`scenarioBody_${sIdx}`);
        const wasExpanded = bodyEl ? !bodyEl.classList.contains('hidden') : true;
        const wasHidden = existingCard.style && existingCard.style.display === 'none';
        existingCard.outerHTML = renderScenarioCardAt(sIdx, {
          isExpanded: wasExpanded,
          isHidden: wasHidden
        });
        const freshCard = document.getElementById(`scenarioCard_${sIdx}`);
        if (freshCard && typeof window !== 'undefined' && window.lucide) {
          window.lucide.createIcons({ root: freshCard });
        }
      }

      // Atualiza Fita Anual e Cápsula Flutuante se esta opção estiver em foco
      if (state.activeScenarioIndex === sIdx) {
        const ribbonContainer = document.getElementById('annualRibbonContainer');
        if (ribbonContainer) {
          ribbonContainer.innerHTML = renderAnnualRibbon(
            activeSc,
            state.selectedYear,
            sIdx,
            state.holidays,
            state.customWindowEnabled ? { windowStartDate: state.windowStartDate, windowYears: state.windowYears } : null,
            state.ribbonCollapsed
          );
          if (typeof window !== 'undefined' && window.lucide) {
            window.lucide.createIcons({ root: ribbonContainer });
          }
        }
        renderFloatingRibbonHud();
        syncFloatingRibbonHud();
      }

      // Atualiza badge de resumo e hero se a Opção 01 mudar de variação
      if (sIdx === 0) {
        renderSummaryBadge(activeSc);
        const heroGainEl = document.getElementById('heroGainBadge');
        if (heroGainEl) heroGainEl.innerText = `+${activeSc.extraGain} Dias`;
        const heroLevEl = document.getElementById('heroLeverageBadge');
        if (heroLevEl) heroLevEl.innerText = `${activeSc.totalOff} dias livres no ano`;
      }

      // Atualiza comparador se esta opção estiver selecionada para comparação
      if (Array.isArray(state.comparedScenarios) && state.comparedScenarios.includes(sIdx)) {
        renderComparatorDock();
        const drawerEl = document.getElementById('comparatorDrawer');
        if (drawerEl && !drawerEl.classList.contains('translate-x-full')) {
          renderComparatorDrawer();
        }
      }

      updateFilterPillCounts(state.currentScenarios, state.activeFilter || 'all');
    }
    return true;
  }

  // ----------------------------------------------------
  // EXECUÇÃO DA SIMULAÇÃO COM MOTOR COMBINATÓRIO
  // ----------------------------------------------------
  function runSimulation(isUserAction = true) {
    if (!state.hasCalculated && !isUserAction) {
      return;
    }
    state.hasCalculated = true;

    state.vacationDays = parseInt(document.getElementById('vacationDays').value) || 30;
    state.selectedYear = parseInt(document.getElementById('selectedYear').value) || 2027;
    state.selectedLocation = document.getElementById('selectedLocation').value || 'UFBA_SALVADOR';
    state.autoBridgeHolidays = document.getElementById('autoBridgeHolidays').checked;
    state.includeCarnavalCircuito = document.getElementById('includeCarnavalCircuito').checked;
    const vEl = document.getElementById('includeVesperas');
    state.includeVesperas = vEl ? vEl.checked : true;
    state.compensationDays = parseInt(document.getElementById('compensationDays').value) || 0;
    state.distributeThroughoutYear = document.getElementById('distributeThroughoutYear')?.checked || false;

    // Sincroniza feriados se necessário (respeitando janela interanual personalizada quando ativa)
    const needsHolidaysRefresh = !state.holidays || state.holidays.length === 0 || (
      !state.customWindowEnabled && !state.holidays.some(h => {
        const d = parseDate(h.date);
        return d && d.getFullYear() === state.selectedYear;
      })
    );
    if (needsHolidaysRefresh) {
      state.holidays = buildHolidaysForState();
      renderHolidaysTable();
      updateHolidayCountDisplay();
    }

    state.activeScenarioIndex = 0;

    const optimizerOptions = {
      ...state,
      windowStartDate: state.customWindowEnabled ? state.windowStartDate : null,
      windowYears: state.customWindowEnabled ? state.windowYears : 1,
      excludedPeriods: state.excludedPeriods
    };
    const optimizer = new VacationOptimizer(optimizerOptions);
    const rawScenarios = optimizer.optimize(state.vacationDays, state.vacationSplit);

    // Preserva a seleção de comparação para cenários que continuam válidos no novo cálculo
    if (Array.isArray(state.comparedScenarios) && state.comparedScenarios.length > 0) {
      state.comparedScenarios = state.comparedScenarios.filter(idx => idx < rawScenarios.length);
    } else {
      state.comparedScenarios = [];
    }
    renderComparatorDock();
    const drawerEl = document.getElementById('comparatorDrawer');
    if (drawerEl && !drawerEl.classList.contains('translate-x-full')) {
      if (state.comparedScenarios.length > 0) {
        renderComparatorDrawer();
      } else {
        closeComparatorDrawer();
      }
    }

    const resultsSection = document.getElementById('resultsSection');
    const scenariosContainer = document.getElementById('scenariosContainer');
    const badge = document.getElementById('resultsSummaryBadge');
    const ribbonContainer = document.getElementById('annualRibbonContainer');
    const bestWindowsContainer = document.getElementById('bestWindowsContainer');

    scenariosContainer.innerHTML = '';
    resultsSection.classList.remove('hidden');

    if (rawScenarios.length === 0) {
      scenariosContainer.innerHTML = `
        <div class="bg-amber-50 border border-amber-200 p-8 rounded-3xl text-center space-y-2">
          <i data-lucide="alert-triangle" class="w-8 h-8 text-amber-500 mx-auto"></i>
          <h4 class="font-extrabold text-amber-900 text-sm">Nenhuma combinação encontrada</h4>
          <p class="text-xs text-amber-700">Verifique os dias solicitados ou desmarque a opção anti-fadiga para expandir as alternativas.</p>
        </div>
      `;
      if (ribbonContainer) ribbonContainer.innerHTML = '';
      if (bestWindowsContainer) bestWindowsContainer.innerHTML = '';
      if (window.lucide && scenariosContainer) window.lucide.createIcons({ root: scenariosContainer });
      return;
    }

    // Curadoria inteligente para a Fronteira de Pareto (Camada A + MMR Adaptativo):
    // O VacationOptimizer entrega até 10 estratégias genuinamente distintas,
    // agrupando variações próximas (±1–2 dias) dentro de cada opção.
    const scenarios = rawScenarios;
    state.lastOptimizer = optimizer;
    state.canonicalScenarios = scenarios.map(sc => {
      sc._activeVariantIdx = -1;
      return sc;
    });
    state.currentScenarios = [...scenarios];

    const best = scenarios[0];

    // RENDERIZA A FITA ANUAL DO TEMPO (ANNUAL RHYTHM RIBBON)
    if (ribbonContainer) {
      ribbonContainer.innerHTML = renderAnnualRibbon(
        best,
        state.selectedYear,
        0,
        state.holidays,
        state.customWindowEnabled ? { windowStartDate: state.windowStartDate, windowYears: state.windowYears } : null,
        state.ribbonCollapsed
      );
    }

    // RENDERIZA O CARD EXPLICATIVO "MELHORES JANELAS DO ANO" ACIMA DOS RESULTADOS
    if (bestWindowsContainer && typeof rBuildBestWindowsCardHtml === 'function' && typeof optimizer.getBestWindows === 'function') {
      const bestWindows = optimizer.getBestWindows(4);
      bestWindowsContainer.innerHTML = rBuildBestWindowsCardHtml(bestWindows, getActivePeriodLabel());
    }

    renderSummaryBadge(best);

    scenarios.forEach((sc, sIdx) => {
      const isHidden = !state.showAllScenarios && sIdx >= 5;
      const cardHtml = renderScenarioCardAt(sIdx, {
        optimizer,
        isExpanded: false,
        isHidden
      });
      scenariosContainer.insertAdjacentHTML('beforeend', cardHtml);
    });

    // Se houver mais de 5 cenários gerados (até 10), adiciona botão expansor discreto
    if (scenarios.length > 5) {
      const toggleWrapper = document.createElement('div');
      toggleWrapper.id = 'toggleAllScenariosWrapper';
      toggleWrapper.className = 'pt-1 flex justify-center';
      toggleWrapper.innerHTML = `
        <button type="button"
          id="btnToggleAllScenarios"
          onclick="window.OtimizaApp.toggleShowAllScenarios()"
          class="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 hover:text-slate-950 text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer">
          <i data-lucide="${state.showAllScenarios ? 'chevron-up' : 'chevron-down'}" class="w-4 h-4 text-amber-600"></i>
          <span>${state.showAllScenarios ? 'Mostrar apenas Top 5' : `Ver mais ${scenarios.length - 5} alternativas (Opções 06 a ${String(scenarios.length).padStart(2, '0')})`}</span>
        </button>
      `;
      scenariosContainer.appendChild(toggleWrapper);
    }

    // Reinicia o planejador guiado por etapas sempre que os parâmetros da simulação forem recalculados
    state.guidedLockedPeriods = [];
    state.guidedStepData = null;
    state.guidedFinalScenario = null;
    state.guidedMonthFilter = 'all';
    state.guidedDurationFilter = 'all';

    state.floatingRibbonExpanded = false;
    setScenarioFilter(state.activeFilter || 'all');
    syncResultsModeUI();
    if (state.resultsMode === 'guided') {
      renderGuidedPlanner();
    }
    savePreferences();
    renderFloatingRibbonHud();
    syncFloatingRibbonHud();

    if (window.lucide && resultsSection) window.lucide.createIcons({ root: resultsSection });

    // Sincroniza dinamicamente o bilhete de potencial do Hero com o melhor cenário real encontrado
    if (best) {
      const heroGainEl = document.getElementById('heroGainBadge');
      if (heroGainEl) {
        heroGainEl.innerText = `+${best.extraGain} Dias`;
      }
      const heroLevEl = document.getElementById('heroLeverageBadge');
      if (heroLevEl) {
        heroLevEl.innerText = `${best.totalOff} dias livres no ano`;
      }
    }

    if (isUserAction) {
      const now = Date.now();
      const lastConfetti = state._lastConfettiTime || 0;
      // Dispara confetti com cooldown de 12 segundos para não sobrecarregar o usuário
      if (window.confetti && (now - lastConfetti > 12000)) {
        state._lastConfettiTime = now;
        try {
          window.confetti({
            particleCount: 50,
            spread: 60,
            origin: { y: 0.6 }
          });
        } catch (_err) {
          // Ignora falhas de canvas em ambientes restritos sem afetar a simulação
        }
      }
      if (resultsSection) {
        resultsSection.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }

  function formatICSDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}${m}${d}`;
  }

  // ----------------------------------------------------
  // MODO DUAL: CENÁRIOS COMPLETOS VS MONTAR POR ETAPAS
  // ----------------------------------------------------
  function syncResultsModeUI() {
    if (typeof document === 'undefined') return;
    const isGuided = state.resultsMode === 'guided';
    const completeSec = document.getElementById('completeModeSection');
    const guidedSec = document.getElementById('guidedPlannerContainer');
    const btnComplete = document.getElementById('btnModeComplete');
    const btnGuided = document.getElementById('btnModeGuided');

    if (completeSec) completeSec.classList.toggle('hidden', isGuided);
    if (guidedSec) guidedSec.classList.toggle('hidden', !isGuided);

    if (btnComplete) {
      btnComplete.setAttribute('aria-selected', isGuided ? 'false' : 'true');
      btnComplete.className = !isGuided
        ? 'px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer bg-slate-900 text-white shadow-sm whitespace-nowrap'
        : 'px-3.5 py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer text-slate-600 hover:text-slate-900 whitespace-nowrap';
    }
    if (btnGuided) {
      btnGuided.setAttribute('aria-selected', isGuided ? 'true' : 'false');
      btnGuided.className = isGuided
        ? 'px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer bg-slate-900 text-white shadow-sm whitespace-nowrap'
        : 'px-3.5 py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer text-slate-600 hover:text-slate-900 whitespace-nowrap';
    }
  }

  // ----------------------------------------------------
  // BARRA RECOLHÍVEL: MELHORES JANELAS DE EMENDA DO ANO
  // ----------------------------------------------------
  function toggleBestWindowsCard() {
    if (typeof document === 'undefined') return false;
    const body = document.getElementById('bestWindowsBody');
    const btn = document.getElementById('bestWindowsToggleBtn');
    const textEl = document.getElementById('bestWindowsToggleText');
    const iconEl = document.getElementById('bestWindowsToggleIcon');
    if (!body) return false;

    const willOpen = body.classList.contains('hidden');
    body.classList.toggle('hidden', !willOpen);
    if (btn) btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    if (textEl) textEl.innerText = willOpen ? 'Ocultar' : 'Ver detalhes';
    if (iconEl) iconEl.classList.toggle('rotate-180', willOpen);
    return willOpen;
  }

  // ----------------------------------------------------
  // MODAL AMPLIADO: TODOS OS CALENDÁRIOS DO ROTEIRO
  // ----------------------------------------------------
  function openCalendarModal(sIdx, focusStageIdx = null) {
    const sc = getScenarioByRef(sIdx);
    if (!sc || typeof document === 'undefined') return;

    const optimizer = state.lastOptimizer || new VacationOptimizer({
      ...state,
      windowStartDate: state.customWindowEnabled ? state.windowStartDate : null,
      windowYears: state.customWindowEnabled ? state.windowYears : 1,
      excludedPeriods: state.excludedPeriods
    });

    const isGuided = sIdx === 'guided' || Boolean(sc.isGuidedCustom);
    const titleEl = document.getElementById('calendarOverviewTitle');
    const subEl = document.getElementById('calendarOverviewSubtitle');
    const legendEl = document.getElementById('calendarOverviewLegend');
    const contentEl = document.getElementById('calendarOverviewContent');
    const icsBtn = document.getElementById('btnCalendarModalICS');
    const backdrop = document.getElementById('calendarOverviewBackdrop');
    const modal = document.getElementById('calendarOverviewModal');
    if (!contentEl || !backdrop || !modal) return;

    const workVal = typeof sc.workingDaysSaved === 'number'
      ? sc.workingDaysSaved
      : sc.periods.reduce((acc, p) => acc + (p.workingDaysSaved || 0), 0);

    if (titleEl) {
      titleEl.innerText = isGuided
        ? `Calendários do Seu Roteiro · ${sc.split.join(' + ')} dias`
        : `Calendários da Opção ${String(sIdx + 1).padStart(2, '0')} · ${sc.split.join(' + ')} dias`;
    }
    if (subEl) {
      subEl.innerText = `${sc.totalOff} dias livres · +${sc.extraGain}d ganho${workVal > 0 ? ` · ${workVal} úteis` : ''}`;
    }
    if (legendEl && typeof renderMiniCalendarLegend === 'function') {
      legendEl.innerHTML = renderMiniCalendarLegend();
    }
    if (icsBtn) {
      icsBtn.onclick = () => downloadScenarioICS(sIdx);
    }

    contentEl.innerHTML = sc.periods.map((p, idx) => {
      const isFocused = focusStageIdx !== null && focusStageIdx === idx;
      const calGrid = renderMiniCalendar(p, optimizer, { hideLegend: true });
      return `
        <section id="calendarModalStage_${idx}" class="bg-white rounded-2xl border ${isFocused ? 'border-amber-400 ring-2 ring-amber-400/20' : 'border-slate-200'} p-4 space-y-3">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 pb-2.5 border-b border-slate-100">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="w-6 h-6 rounded-md bg-slate-900 text-white font-mono font-bold text-[11px] flex items-center justify-center shrink-0">${String(idx + 1).padStart(2, '0')}</span>
              <span class="text-sm font-bold text-slate-900">Etapa ${idx + 1}</span>
              <span class="text-slate-300" aria-hidden="true">·</span>
              <span class="text-xs font-mono tabular-nums font-semibold text-slate-700">${formatDate(p.startDate)} a ${formatDate(p.endDate)} (${p.length}d)</span>
            </div>
            <div class="flex items-center gap-2 text-xs font-mono tabular-nums flex-wrap">
              <span class="font-bold text-emerald-700">${p.totalOff}d livres</span>
              <span class="text-slate-300" aria-hidden="true">·</span>
              <span class="text-slate-500">Retorno ${formatDate(p.returnDate).slice(0, 5)} (${DAYS_NAME[p.returnDate.getDay()]})</span>
            </div>
          </div>
          ${calGrid}
        </section>
      `;
    }).join('');

    state._lastFocusedBeforeCalendarModal = document.activeElement;
    backdrop.classList.remove('hidden');
    modal.classList.remove('hidden');
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        backdrop.classList.remove('opacity-0', 'pointer-events-none');
        backdrop.classList.add('opacity-100', 'pointer-events-auto');
        modal.classList.remove('opacity-0', 'scale-95', 'pointer-events-none');
        modal.classList.add('opacity-100', 'scale-100', 'pointer-events-auto');
        focusFirstInContainer(modal);
        if (focusStageIdx !== null) {
          const targetStage = document.getElementById(`calendarModalStage_${focusStageIdx}`);
          if (targetStage && typeof targetStage.scrollIntoView === 'function') {
            targetStage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        }
      });
    } else {
      backdrop.classList.remove('opacity-0', 'pointer-events-none');
      modal.classList.remove('opacity-0', 'scale-95', 'pointer-events-none');
    }

    if (typeof window !== 'undefined' && window.lucide) {
      window.lucide.createIcons({ root: modal });
    }
  }

  function closeCalendarModal() {
    if (typeof document === 'undefined') return;
    const backdrop = document.getElementById('calendarOverviewBackdrop');
    const modal = document.getElementById('calendarOverviewModal');
    if (!backdrop || !modal || modal.classList.contains('hidden')) return;

    backdrop.classList.add('opacity-0', 'pointer-events-none');
    backdrop.classList.remove('opacity-100', 'pointer-events-auto');
    modal.classList.add('opacity-0', 'scale-95', 'pointer-events-none');
    modal.classList.remove('opacity-100', 'scale-100', 'pointer-events-auto');

    setTimeout(() => {
      backdrop.classList.add('hidden');
      modal.classList.add('hidden');
    }, 200);

    const prev = state._lastFocusedBeforeCalendarModal;
    if (prev && typeof prev.focus === 'function') {
      prev.focus();
    }
    state._lastFocusedBeforeCalendarModal = null;
  }

  function renderGuidedPlanner() {
    const optimizer = state.lastOptimizer || new VacationOptimizer({
      ...state,
      windowStartDate: state.customWindowEnabled ? state.windowStartDate : null,
      windowYears: state.customWindowEnabled ? state.windowYears : 1,
      excludedPeriods: state.excludedPeriods
    });
    state.lastOptimizer = optimizer;

    const splitCount = state.vacationSplit || 3;
    const totalDays = state.vacationDays || 30;
    const locked = Array.isArray(state.guidedLockedPeriods) ? state.guidedLockedPeriods : [];

    let finalScenarioCardHtml = '';
    if (locked.length >= splitCount) {
      if (!state.guidedFinalScenario) {
        state.guidedFinalScenario = optimizer.buildCustomScenarioFromPeriods(locked, totalDays);
      }
      if (state.guidedFinalScenario) {
        state.activeScenarioIndex = 'guided';
        finalScenarioCardHtml = renderScenarioCardAt('guided', {
          optimizer,
          isExpanded: true,
          isHidden: false
        });
      }
    } else {
      state.guidedFinalScenario = null;
      state.guidedStepData = optimizer.getStepOptions(totalDays, splitCount, locked, {
        limit: 8,
        monthFilter: state.guidedMonthFilter || 'all',
        durationFilter: state.guidedDurationFilter || 'all'
      });
    }

    const html = typeof rBuildGuidedPlannerHtml === 'function'
      ? rBuildGuidedPlannerHtml({
          totalDays,
          splitCount,
          lockedPeriods: locked,
          stepData: state.guidedStepData,
          monthFilter: state.guidedMonthFilter || 'all',
          durationFilter: state.guidedDurationFilter || 'all',
          compensationDays: state.compensationDays || 0,
          distributeThroughoutYear: Boolean(state.distributeThroughoutYear),
          periodLabel: getActivePeriodLabel(),
          finalScenario: state.guidedFinalScenario,
          finalScenarioCardHtml
        })
      : '';

    if (typeof document !== 'undefined') {
      const container = document.getElementById('guidedPlannerContainer');
      if (container) {
        container.innerHTML = html;
        if (window.lucide) window.lucide.createIcons({ root: container });
      }
      if (state.guidedFinalScenario) {
        selectScenarioForRibbon('guided', false);
      }
    }
    return html;
  }

  function setResultsMode(mode) {
    const targetMode = mode === 'guided' ? 'guided' : 'complete';
    state.resultsMode = targetMode;
    syncResultsModeUI();
    if (targetMode === 'guided') {
      renderGuidedPlanner();
    } else if (state.currentScenarios && state.currentScenarios.length > 0) {
      const restoreIdx = typeof state.activeScenarioIndex === 'number' ? state.activeScenarioIndex : 0;
      selectScenarioForRibbon(restoreIdx, false);
    }
  }

  function selectGuidedStepOption(optIdx) {
    const stepData = state.guidedStepData;
    if (!stepData || !Array.isArray(stepData.options) || !stepData.options[optIdx]) return false;
    const chosen = stepData.options[optIdx];
    state.guidedLockedPeriods = [...(state.guidedLockedPeriods || []), chosen.period];
    state.guidedMonthFilter = 'all';
    state.guidedDurationFilter = 'all';
    state.guidedFinalScenario = null;
    renderGuidedPlanner();
    return true;
  }

  function undoGuidedStep(targetStepIdx) {
    const idx = Math.max(0, parseInt(targetStepIdx, 10) || 0);
    state.guidedLockedPeriods = (state.guidedLockedPeriods || []).slice(0, idx);
    state.guidedFinalScenario = null;
    state.guidedMonthFilter = 'all';
    state.guidedDurationFilter = 'all';
    renderGuidedPlanner();
  }

  function resetGuidedPlanner() {
    state.guidedLockedPeriods = [];
    state.guidedFinalScenario = null;
    state.guidedMonthFilter = 'all';
    state.guidedDurationFilter = 'all';
    renderGuidedPlanner();
  }

  function setGuidedMonthFilter(filterKey) {
    state.guidedMonthFilter = filterKey || 'all';
    renderGuidedPlanner();
  }

  function setGuidedDurationFilter(filterKey) {
    state.guidedDurationFilter = filterKey || 'all';
    renderGuidedPlanner();
  }

  function copyScenarioSummary(sIdx, btnEl) {
    const sc = getScenarioByRef(sIdx);
    if (!sc) return;

    const periodLabel = getActivePeriodLabel();
    let text = `PLANEJAMENTO DE FÉRIAS - EXERCÍCIO ${periodLabel}\n`;
    text += `Total: ${sc.vacationDays} dias oficiais (${sc.totalOff} dias de descanso real)\n\n`;
    sc.periods.forEach((p, idx) => {
      text += `• Etapa ${idx + 1} (${p.length} dias): ${formatDate(p.startDate)} a ${formatDate(p.endDate)} | Retorno: ${formatDate(p.returnDate)}\n`;
    });
    if (sc.compensationDays > 0) {
      text += `\n* Inclui ${sc.compensationDays} dia(s) de banco de horas/compensação.\n`;
    }

    const htmlTable = typeof generateScenarioTableHtml === 'function'
      ? generateScenarioTableHtml(sc, periodLabel)
      : null;

    const copyPromise = (typeof navigator !== 'undefined' && navigator.clipboard && typeof window !== 'undefined' && window.ClipboardItem && htmlTable)
      ? navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([htmlTable], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' })
          })
        ]).catch(() => navigator.clipboard.writeText(text))
      : (typeof navigator !== 'undefined' && navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error('Clipboard API not available')));

    copyPromise.then(() => {
      if (!btnEl) return;
      const originalHtml = btnEl.innerHTML;
      btnEl.innerHTML = `<i data-lucide="check" class="w-4 h-4 text-emerald-600"></i><span class="text-emerald-700">Tabela Copiada (SEI/Texto)!</span>`;
      btnEl.classList.add('bg-emerald-50', 'border-emerald-200');
      if (window.lucide && btnEl) window.lucide.createIcons({ root: btnEl });
      showToast('Resumo copiado com formatação de tabela (pronto para colar no SEI-UFBA, Word ou E-mail).', 'success');
      setTimeout(() => {
        btnEl.innerHTML = originalHtml;
        btnEl.classList.remove('bg-emerald-50', 'border-emerald-200');
        if (window.lucide && btnEl) window.lucide.createIcons({ root: btnEl });
      }, 2500);
    }).catch(err => {
      console.error('Falha ao copiar:', err);
      showToast('Não foi possível copiar diretamente para a área de transferência.', 'warning');
    });
  }

  function downloadScenarioICS(sIdx) {
    const sc = getScenarioByRef(sIdx);
    if (!sc) return;

    const now = new Date();
    const dtstamp = formatICSDate(now) + 'T' + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0') + '00Z';

    let ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Otimiza Ferias UFBA//PT',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Férias UFBA ' + state.selectedYear
    ];

    sc.periods.forEach((p, idx) => {
      const uid = `ferias-${state.selectedYear}-p${idx + 1}-${p.startDate.getTime()}@otimizaferias.ufba`;
      const startStr = formatICSDate(p.effectiveStart);
      const endStr = formatICSDate(p.returnDate); // DTEND exclusivo no padrão iCalendar

      ics.push('BEGIN:VEVENT');
      ics.push(`UID:${uid}`);
      ics.push(`DTSTAMP:${dtstamp}`);
      ics.push(`DTSTART;VALUE=DATE:${startStr}`);
      ics.push(`DTEND;VALUE=DATE:${endStr}`);
      ics.push(`SUMMARY:Férias UFBA - Etapa ${idx + 1} (${p.length}d oficiais | ${p.totalOff}d descanso)`);
      ics.push(`DESCRIPTION:Período oficial de férias: ${formatDate(p.startDate)} a ${formatDate(p.endDate)} (${p.length} dias).\\nRetorno obrigatório ao trabalho: ${formatDate(p.returnDate)}.\\nDescanso contínuo total: ${p.totalOff} dias.`);
      ics.push('STATUS:CONFIRMED');
      ics.push('TRANSP:OPAQUE');
      ics.push('END:VEVENT');
    });

    ics.push('END:VCALENDAR');

    const blob = new Blob([ics.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sIdx === 'guided'
      ? `ferias_ufba_${state.selectedYear}_personalizado.ics`
      : `ferias_ufba_${state.selectedYear}_opcao${sIdx + 1}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ----------------------------------------------------
  // FILTRAGEM RÁPIDA DE CENÁRIOS (AGREGADOR DE BILHETES)
  // ----------------------------------------------------
  function matchesScenarioFilter(sc, sIdx, filterKey, meta = {}) {
    const category = ((sc && sc.category) || meta.category || '').toLowerCase();
    const split = (sc && Array.isArray(sc.split) ? sc.split.join('+') : '') || meta.split || '';
    const partition = (sc && Array.isArray(sc.partition) ? sc.partition.join('+') : (sc && sc.partitionKey)) || meta.partition || '';
    const wasted = (sc && typeof sc.totalWasted === 'number') ? sc.totalWasted : parseInt(meta.wasted || '0', 10);

    const checkJuly = typeof optIsJulyStage === 'function'
      ? optIsJulyStage
      : (p) => p.startDate.getMonth() === 6 || (p.startDate.getMonth() === 5 && p.endDate.getMonth() === 6 && p.endDate.getDate() >= 10);
    const checkYearEnd = typeof optIsYearEndStage === 'function'
      ? optIsYearEndStage
      : (p) => p.startDate.getFullYear() < p.endDate.getFullYear()
        || (p.returnDate && p.returnDate.getFullYear() > p.startDate.getFullYear())
        || (p.startDate.getMonth() === 11 && p.startDate.getDate() >= 15)
        || (p.endDate.getMonth() === 11 && p.endDate.getDate() >= 19)
        || (p.returnDate && p.returnDate.getMonth() === 11 && p.returnDate.getDate() >= 22);

    const hasJulyPeriod = sc && Array.isArray(sc.periods) && sc.periods.some(checkJuly);
    const hasDecPeriod = sc && Array.isArray(sc.periods) && sc.periods.some(checkYearEnd);

    if (filterKey === 'all') return true;
    if (filterKey === 'top3') return sIdx < 3;
    if (filterKey === 'julho') return category.includes('julho') || Boolean(hasJulyPeriod);
    if (filterKey === 'fim_de_ano') return category.includes('fim de ano') || category.includes('recesso') || Boolean(hasDecPeriod);
    if (filterKey === '10+10+10') return split === '10+10+10' || partition === '10+10+10';
    if (filterKey === 'zero_waste') return wasted === 0;
    return false;
  }

  function computeScenarioFilterCounts(scenarios) {
    const list = Array.isArray(scenarios) ? scenarios : [];
    const counts = {
      all: list.length,
      top3: 0,
      julho: 0,
      fim_de_ano: 0,
      '10+10+10': 0,
      zero_waste: 0
    };
    list.forEach((sc, sIdx) => {
      if (matchesScenarioFilter(sc, sIdx, 'top3')) counts.top3++;
      if (matchesScenarioFilter(sc, sIdx, 'julho')) counts.julho++;
      if (matchesScenarioFilter(sc, sIdx, 'fim_de_ano')) counts.fim_de_ano++;
      if (matchesScenarioFilter(sc, sIdx, '10+10+10')) counts['10+10+10']++;
      if (matchesScenarioFilter(sc, sIdx, 'zero_waste')) counts.zero_waste++;
    });
    return counts;
  }

  function updateFilterPillCounts(scenarios, activeFilterKey) {
    if (typeof document === 'undefined') return;
    const counts = computeScenarioFilterCounts(scenarios);
    const filterMap = [
      { key: 'all', id: 'all' },
      { key: 'top3', id: 'top3' },
      { key: 'julho', id: 'julho' },
      { key: 'fim_de_ano', id: 'fim_de_ano' },
      { key: '10+10+10', id: '10_10_10' },
      { key: 'zero_waste', id: 'zero_waste' }
    ];

    filterMap.forEach(({ key, id }) => {
      const btn = document.getElementById(`filterBtn_${id}`);
      const badgeEl = document.getElementById(`filterCount_${id}`);
      const count = counts[key] || 0;
      const isActive = activeFilterKey === key;
      const isDisabled = key !== 'all' && count === 0 && !isActive;

      if (badgeEl) {
        badgeEl.innerText = String(count);
        if (isActive) {
          badgeEl.className = 'text-[11px] font-mono tabular-nums text-amber-300';
        } else if (isDisabled) {
          badgeEl.className = 'text-[11px] font-mono tabular-nums text-slate-300';
        } else {
          badgeEl.className = 'text-[11px] font-mono tabular-nums text-slate-400';
        }
      }

      if (btn) {
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        btn.disabled = isDisabled;
        btn.setAttribute('aria-disabled', isDisabled ? 'true' : 'false');
        if (isActive) {
          btn.className = 'filter-pill px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer bg-slate-900 text-white shrink-0 whitespace-nowrap';
        } else if (isDisabled) {
          btn.className = 'filter-pill px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-not-allowed opacity-40 text-slate-400 shrink-0 whitespace-nowrap';
        } else {
          btn.className = 'filter-pill px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer text-slate-600 hover:bg-slate-100 hover:text-slate-900 shrink-0 whitespace-nowrap';
        }
      }
    });
  }

  function setScenarioFilter(filterKey) {
    const activeKey = filterKey || 'all';
    state.activeFilter = activeKey;
    savePreferences();

    // 1. Atualiza botões visuais, contadores e estados desabilitados das abas de filtro
    updateFilterPillCounts(state.currentScenarios, activeKey);

    // 2. Filtra os cards renderizados no container
    const cards = typeof document !== 'undefined' ? document.querySelectorAll('#scenariosContainer > [id^="scenarioCard_"]') : [];
    let visibleCount = 0;
    const totalCards = cards.length;

    cards.forEach(card => {
      const sIdx = parseInt(card.getAttribute('data-sidx') || '0', 10);
      const sc = state.currentScenarios && state.currentScenarios[sIdx];
      const meta = {
        category: card.getAttribute('data-category') || '',
        split: card.getAttribute('data-split') || '',
        partition: card.getAttribute('data-partition') || '',
        wasted: card.getAttribute('data-wasted') || '0'
      };

      const match = activeKey === 'all'
        ? (state.showAllScenarios ? true : sIdx < 5)
        : matchesScenarioFilter(sc, sIdx, activeKey, meta);

      if (match) {
        card.style.display = '';
        visibleCount++;
      } else {
        card.style.display = 'none';
      }
    });

    // 3. Atualiza o texto de contagem no container
    const countEl = typeof document !== 'undefined' ? document.getElementById('filterResultCount') : null;
    if (countEl) {
      if (activeKey === 'all') {
        countEl.innerText = `${visibleCount} de ${totalCards} opções exibidas`;
      } else {
        countEl.innerText = `${visibleCount} ${visibleCount === 1 ? 'opção encontrada' : 'opções encontradas'}`;
      }
    }

    // 4. Estado vazio amigável quando um filtro não retorna opções no cenário atual
    const scenariosContainer = typeof document !== 'undefined' ? document.getElementById('scenariosContainer') : null;
    if (scenariosContainer) {
      const existingEmpty = document.getElementById('filterEmptyState');
      if (visibleCount === 0 && totalCards > 0) {
        if (!existingEmpty) {
          const emptyDiv = document.createElement('div');
          emptyDiv.id = 'filterEmptyState';
          emptyDiv.className = 'bg-white border-2 border-dashed border-slate-300 rounded-3xl p-8 text-center space-y-3';
          emptyDiv.innerHTML = `
            <div class="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 mx-auto flex items-center justify-center">
              <i data-lucide="filter-x" class="w-5 h-5"></i>
            </div>
            <div class="space-y-1">
              <h4 class="font-extrabold text-slate-900 text-sm">Nenhuma opção encontrada neste filtro</h4>
              <p class="text-xs text-slate-500 max-w-md mx-auto">Com a cota e as regras atuais, nenhum dos ${totalCards} cenários calculados corresponde a este recorte.</p>
            </div>
            <button type="button" onclick="window.OtimizaApp ? window.OtimizaApp.setScenarioFilter('all') : setScenarioFilter('all')"
              class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer">
              <i data-lucide="rotate-ccw" class="w-3.5 h-3.5 text-amber-400"></i>
              <span>Mostrar todas as opções</span>
            </button>
          `;
          scenariosContainer.appendChild(emptyDiv);
          if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons({ root: emptyDiv });
        }
      } else if (existingEmpty) {
        existingEmpty.remove();
      }
    }

    // 5. Se houver o wrapper de toggle "Ver Mais", gerencia visibilidade e sincroniza botão
    const toggleWrapper = typeof document !== 'undefined' ? document.getElementById('toggleAllScenariosWrapper') : null;
    if (toggleWrapper) {
      toggleWrapper.style.display = (activeKey === 'all' && totalCards > 5) ? '' : 'none';
      const toggleBtn = document.getElementById('btnToggleAllScenarios');
      if (toggleBtn) {
        toggleBtn.innerHTML = state.showAllScenarios
          ? `<i data-lucide="chevron-up" class="w-4 h-4 text-amber-600"></i><span>Mostrar apenas Top 5</span>`
          : `<i data-lucide="chevron-down" class="w-4 h-4 text-amber-600"></i><span>Ver mais ${Math.max(0, totalCards - 5)} alternativas (Opções 06 a ${String(totalCards).padStart(2, '0')})</span>`;
        if (window.lucide) window.lucide.createIcons({ root: toggleBtn });
      }
    }
  }

  // ----------------------------------------------------
  // CARTÃO DE EMBARQUE OFICIAL DE FÉRIAS (GAMIFICAÇÃO & CONFIRMAÇÃO)
  // ----------------------------------------------------
  function openBoardingPassModal(sIdx) {
    const sc = getScenarioByRef(sIdx);
    if (!sc) return;
    state.activeBoardingPassIdx = sIdx;
    const isGuidedPass = sIdx === 'guided';

    const contentEl = typeof document !== 'undefined' ? document.getElementById('boardingPassContent') : null;
    if (!contentEl) return;

    // Trechos do itinerário
    const legsHtml = sc.periods.map((p, idx) => {
      const returnDow = DAYS_NAME[p.returnDate.getDay()];
      let gapHtml = '';
      if (idx > 0) {
        const prevP = sc.periods[idx - 1];
        const gapDays = Math.round((p.effectiveStart - prevP.returnDate) / (1000 * 60 * 60 * 24));
        const monthsVal = (gapDays / 30.4).toFixed(1);
        gapHtml = `
          <div class="my-3 py-1.5 px-3 rounded-xl bg-slate-100 border border-dashed border-slate-300 flex items-center justify-between text-[11px] text-slate-600">
            <span class="flex items-center gap-1.5 font-bold"><i data-lucide="clock" class="w-3.5 h-3.5 text-slate-500"></i> Intervalo de Trabalho em Salvador:</span>
            <span class="font-mono font-black text-slate-900">${gapDays} dias (~${monthsVal}m de recarga)</span>
          </div>
        `;
      }

      return `
        ${gapHtml}
        <div class="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-sm space-y-2">
          <div class="flex items-center justify-between border-b border-slate-100 pb-2">
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-amber-400 font-mono font-black text-[10px] uppercase">
              <i data-lucide="plane" class="w-3 h-3 text-amber-400"></i> Trecho ${idx + 1} • ${p.length} Dias Oficiais
            </span>
            <span class="text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
              ${p.totalOff} dias de descanso
            </span>
          </div>
          <div class="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span class="text-[10px] uppercase font-bold text-slate-400 block">Embarque (Início Oficial):</span>
              <span class="font-mono font-black text-slate-900">${formatDate(p.startDate)}</span>
            </div>
            <div>
              <span class="text-[10px] uppercase font-bold text-slate-400 block">Desembarque (Último Dia):</span>
              <span class="font-mono font-black text-slate-900">${formatDate(p.endDate)}</span>
            </div>
          </div>
          <div class="pt-1.5 border-t border-slate-100 flex items-center justify-between text-xs">
            <span class="text-[11px] text-slate-600 font-medium">Volta ao trabalho:</span>
            <span class="font-mono font-black text-emerald-800">${formatDate(p.returnDate)} (${returnDow})</span>
          </div>
        </div>
      `;
    }).join('');

    contentEl.innerHTML = `
      <!-- CARTÃO PRINCIPAL ESTILO PASSAGEM AÉREA -->
      <div class="bg-gradient-to-br from-amber-500/10 via-white to-sky-500/10 rounded-2xl border-2 border-amber-300/80 p-4 sm:p-5 space-y-4">
        
        <!-- CABEÇALHO DO TICKET -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-dashed border-amber-300 pb-4">
          <div>
            <span class="text-[10px] font-black uppercase tracking-wider text-amber-800 block">Servidor Público Federal • UFBA</span>
            <div class="text-lg font-black text-slate-950 flex items-center gap-2">
              <span>SALVADOR (SSA)</span>
              <i data-lucide="arrow-right" class="w-4 h-4 text-amber-600"></i>
              <span class="text-emerald-700">FÉRIAS MERECIDAS</span>
            </div>
            <p class="text-xs text-slate-500 mt-0.5">UFBA • Exercício ${getActivePeriodLabel()}</p>
          </div>
          <div class="text-left sm:text-right shrink-0">
            <span class="text-[10px] font-bold text-slate-400 uppercase block">${isGuidedPass ? 'Roteiro Guiado' : 'Opção Escolhida'}</span>
            <span class="text-2xl font-black font-mono text-slate-950">${isGuidedPass ? 'ETAPAS' : '#' + String(sIdx + 1).padStart(2, '0')}</span>
            <span class="text-xs font-extrabold text-amber-700 block">${sc.split.join(' + ')} dias</span>
          </div>
        </div>

        <!-- PLACAR DE DESCANSO REAL -->
        <div class="grid grid-cols-3 gap-2 py-2 px-3 rounded-xl bg-white/80 border border-amber-200 text-center">
          <div>
            <span class="text-[10px] uppercase font-bold text-slate-500 block">Cota Gasta</span>
            <span class="text-base sm:text-lg font-black font-mono text-slate-900 tabular-nums">${sc.vacationDays}d</span>
          </div>
          <div class="border-x border-slate-200">
            <span class="text-[10px] uppercase font-bold text-emerald-800 block">Descanso Real</span>
            <span class="text-base sm:text-lg font-black font-mono text-emerald-700 tabular-nums">${sc.totalOff}d livres</span>
          </div>
          <div>
            <span class="text-[10px] uppercase font-bold text-amber-800 block">Ganho Extra</span>
            <span class="text-base sm:text-lg font-black font-mono text-amber-700 tabular-nums">+${sc.extraGain}d</span>
          </div>
        </div>

        <!-- TRECHOS DO ITINERÁRIO -->
        <div class="space-y-2">
          <h4 class="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <i data-lucide="map-pin" class="w-3.5 h-3.5 text-amber-600"></i> Itinerário de Trechos das Férias
          </h4>
          ${legsHtml}
        </div>

        <!-- CÓDIGO DE BARRAS ESTILIZADO -->
        <div class="pt-3 border-t-2 border-dashed border-amber-300 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left select-none">
          <div class="space-y-1">
            <div class="flex items-center justify-center sm:justify-start gap-1 font-mono text-[9px] tracking-widest text-slate-400">
              <span>OTIMIZA-FERIAS</span>•<span>UFBA</span>•<span>${isGuidedPass ? 'GUIADO' : 'OPC-' + (sIdx + 1)}</span>
            </div>
            <!-- BARRAS DO CÓDIGO DE BARRAS EM CSS -->
            <div class="h-6 flex items-center justify-center sm:justify-start gap-0.5 opacity-70">
              <span class="w-1 h-full bg-slate-900"></span><span class="w-0.5 h-full bg-slate-900"></span><span class="w-2 h-full bg-slate-900"></span><span class="w-1 h-full bg-slate-900"></span><span class="w-0.5 h-full bg-slate-900"></span><span class="w-1.5 h-full bg-slate-900"></span><span class="w-0.5 h-full bg-slate-900"></span><span class="w-2 h-full bg-slate-900"></span><span class="w-1 h-full bg-slate-900"></span><span class="w-0.5 h-full bg-slate-900"></span><span class="w-1.5 h-full bg-slate-900"></span><span class="w-2 h-full bg-slate-900"></span><span class="w-0.5 h-full bg-slate-900"></span><span class="w-1 h-full bg-slate-900"></span>
            </div>
          </div>
          <div class="text-[10px] text-slate-500 font-medium">
            <span class="text-emerald-700 font-bold block flex items-center justify-center sm:justify-end gap-1">
              <i data-lucide="shield-check" class="w-3.5 h-3.5 text-emerald-600"></i> Planejamento Validado
            </span>
            <span>Exercício ${getActivePeriodLabel()}</span>
          </div>
        </div>

      </div>
    `;

    const backdrop = typeof document !== 'undefined' ? document.getElementById('boardingPassBackdrop') : null;
    const modal = typeof document !== 'undefined' ? document.getElementById('boardingPassModal') : null;
    if (backdrop && modal) {
      if (document.activeElement && typeof document.activeElement.focus === 'function') {
        state._lastFocusedBeforeModal = document.activeElement;
      }
      if (document.body) document.body.classList.add('printing-boarding-pass');
      backdrop.classList.remove('hidden');
      modal.classList.remove('hidden');
      void modal.offsetWidth; // Força reflow para transição suave
      backdrop.classList.remove('opacity-0', 'pointer-events-none');
      backdrop.classList.add('opacity-100');
      modal.classList.remove('opacity-0', 'pointer-events-none', 'scale-95');
      modal.classList.add('opacity-100', 'scale-100');
      focusFirstInContainer(modal);
    }

    if (typeof window !== 'undefined' && window.lucide && modal) window.lucide.createIcons({ root: modal });
  }

  function closeBoardingPassModal() {
    const backdrop = typeof document !== 'undefined' ? document.getElementById('boardingPassBackdrop') : null;
    const modal = typeof document !== 'undefined' ? document.getElementById('boardingPassModal') : null;
    const wasOpen = modal && !modal.classList.contains('hidden');
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.remove('printing-boarding-pass');
    }
    if (backdrop && modal) {
      backdrop.classList.remove('opacity-100');
      backdrop.classList.add('opacity-0', 'pointer-events-none');
      modal.classList.remove('opacity-100', 'scale-100');
      modal.classList.add('opacity-0', 'pointer-events-none', 'scale-95');
      setTimeout(() => {
        backdrop.classList.add('hidden');
        modal.classList.add('hidden');
      }, 300);
    }
    if (wasOpen && state._lastFocusedBeforeModal && typeof state._lastFocusedBeforeModal.focus === 'function') {
      const target = state._lastFocusedBeforeModal;
      state._lastFocusedBeforeModal = null;
      if (typeof document === 'undefined' || document.contains(target)) {
        target.focus();
      }
    }
  }

  function generateWhatsAppMessage(sc, year) {
    if (!sc || !sc.periods) return '';
    let msg = `🏖️✈️ *NOSSO PLANO DE FÉRIAS • ${year}* 🌴\n`;
    msg += `Conseguimos transformar *${sc.vacationDays} dias* de férias em *${sc.totalOff} dias livres* (+${sc.extraGain} dias extras com feriados e pontes)!\n\n`;
    msg += `📋 *ITINERÁRIO DAS ETAPAS:*\n`;

    sc.periods.forEach((p, idx) => {
      const returnDow = DAYS_NAME[p.returnDate.getDay()];
      msg += `\n🛫 *Etapa ${idx + 1} (${p.length} dias):*\n`;
      msg += `• Férias: ${formatDate(p.startDate)} a ${formatDate(p.endDate)}\n`;
      msg += `• Retorno ao trabalho: ${formatDate(p.returnDate)} (${returnDow})\n`;
      msg += `• Descanso total contínuo: *${p.totalOff} dias livres*\n`;
    });

    if (sc.compensationDays > 0) {
      msg += `\n⏰ Inclui ${sc.compensationDays} dia(s) de banco de horas alocados cirurgicamente.\n`;
    }

    msg += `\n⚖️ Calculado pelo Otimiza Férias (UFBA / Lei 8.112/90).\n`;
    msg += `Já podemos marcar as viagens e reservar as passagens! 🧳✈️🎉`;
    return msg;
  }

  function copyWhatsAppMessage() {
    const sIdx = state.activeBoardingPassIdx !== undefined ? state.activeBoardingPassIdx : 0;
    const sc = getScenarioByRef(sIdx);
    if (!sc) return;

    const text = generateWhatsAppMessage(sc, getActivePeriodLabel());
    const btn = typeof document !== 'undefined' ? document.getElementById('btnCopyWhatsAppModal') : null;

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        if (btn) {
          const original = btn.innerHTML;
          btn.innerHTML = `<i data-lucide="check" class="w-4 h-4 text-white"></i><span>Mensagem Copiada!</span>`;
          btn.classList.add('bg-emerald-700');
          if (typeof window !== 'undefined' && window.lucide && btn) window.lucide.createIcons({ root: btn });
          showToast('Mensagem festiva pronta para o WhatsApp copiada com sucesso!', 'success');
          setTimeout(() => {
            btn.innerHTML = original;
            btn.classList.remove('bg-emerald-700');
            if (typeof window !== 'undefined' && window.lucide && btn) window.lucide.createIcons({ root: btn });
          }, 2500);
        }
      }).catch(err => {
        console.error(err);
        showToast('Não foi possível copiar diretamente para a área de transferência.', 'warning');
      });
    }
  }

  function copyBoardingPassTable() {
    const sIdx = state.activeBoardingPassIdx !== undefined ? state.activeBoardingPassIdx : 0;
    const btn = typeof document !== 'undefined' ? document.getElementById('btnCopySeiModal') : null;
    copyScenarioSummary(sIdx, btn);
  }

  // ----------------------------------------------------
  // COMPARADOR DESACOPLADO (DOCK FLUTUANTE + SLIDE-OVER DRAWER)
  // ----------------------------------------------------
  function toggleCompareScenario(sIdx) {
    if (typeof sIdx !== 'number' || isNaN(sIdx)) return;
    if (!state.comparedScenarios) state.comparedScenarios = [];

    const existingPos = state.comparedScenarios.indexOf(sIdx);
    if (existingPos !== -1) {
      state.comparedScenarios.splice(existingPos, 1);
    } else {
      if (state.comparedScenarios.length >= 3) {
        showToast('Você pode comparar no máximo 3 cenários simultaneamente.', 'warning');
        return;
      }
      state.comparedScenarios.push(sIdx);
      state.comparedScenarios.sort((a, b) => a - b);
    }

    updateScenarioCompareButton(sIdx);
    renderComparatorDock();

    const drawer = typeof document !== 'undefined' ? document.getElementById('comparatorDrawer') : null;
    if (drawer && !drawer.classList.contains('translate-x-full')) {
      if (state.comparedScenarios.length === 0) {
        closeComparatorDrawer();
      } else {
        renderComparatorDrawer();
      }
    }
  }

  function removeScenarioFromComparison(sIdx) {
    if (!state.comparedScenarios) return;
    state.comparedScenarios = state.comparedScenarios.filter(idx => idx !== sIdx);
    updateScenarioCompareButton(sIdx);
    renderComparatorDock();

    const drawer = typeof document !== 'undefined' ? document.getElementById('comparatorDrawer') : null;
    if (drawer && !drawer.classList.contains('translate-x-full')) {
      if (state.comparedScenarios.length === 0) {
        closeComparatorDrawer();
      } else {
        renderComparatorDrawer();
      }
    }
  }

  function updateScenarioCompareButton(sIdx) {
    if (typeof document === 'undefined') return;
    const btn = document.getElementById(`btnCompare_${sIdx}`);
    if (!btn) return;
    const isCompared = state.comparedScenarios && state.comparedScenarios.includes(sIdx);
    btn.setAttribute('aria-pressed', isCompared ? 'true' : 'false');
    if (isCompared) {
      btn.className = 'px-2.5 h-8 rounded-lg border border-amber-500 bg-amber-400 text-slate-950 font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap';
      btn.setAttribute('aria-label', `Remover Opção ${sIdx + 1} da comparação`);
      btn.innerHTML = `<i data-lucide="check" class="w-3.5 h-3.5 text-slate-950"></i><span class="hidden sm:inline">Comparando</span>`;
    } else {
      btn.className = 'px-2.5 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 font-semibold text-xs transition-colors flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap';
      btn.setAttribute('aria-label', `Adicionar Opção ${sIdx + 1} à comparação`);
      btn.innerHTML = `<i data-lucide="plus" class="w-3.5 h-3.5 text-slate-400"></i><span class="hidden sm:inline">Comparar</span>`;
    }
    if (window.lucide && btn) window.lucide.createIcons({ root: btn });
  }

  function clearComparison() {
    const prev = [...(state.comparedScenarios || [])];
    state.comparedScenarios = [];
    prev.forEach(sIdx => updateScenarioCompareButton(sIdx));
    renderComparatorDock();
    closeComparatorDrawer();
  }

  function openComparatorDrawer() {
    if (typeof document === 'undefined') return;
    if (!state.comparedScenarios || state.comparedScenarios.length === 0) return;

    const drawer = document.getElementById('comparatorDrawer');
    const backdrop = document.getElementById('comparatorBackdrop');
    if (document.activeElement && typeof document.activeElement.focus === 'function') {
      state._lastFocusedBeforeDrawer = document.activeElement;
    }
    if (drawer) {
      drawer.classList.remove('translate-x-full');
    }
    if (backdrop) {
      backdrop.classList.remove('opacity-0', 'pointer-events-none');
      backdrop.classList.add('opacity-100', 'pointer-events-auto');
    }
    renderComparatorDrawer();
    if (drawer) focusFirstInContainer(drawer);
  }

  function closeComparatorDrawer() {
    if (typeof document === 'undefined') return;
    const drawer = document.getElementById('comparatorDrawer');
    const backdrop = document.getElementById('comparatorBackdrop');
    const wasOpen = drawer && !drawer.classList.contains('translate-x-full');
    if (drawer) {
      drawer.classList.add('translate-x-full');
    }
    if (backdrop) {
      backdrop.classList.add('opacity-0', 'pointer-events-none');
      backdrop.classList.remove('opacity-100', 'pointer-events-auto');
    }
    if (wasOpen && state._lastFocusedBeforeDrawer && typeof state._lastFocusedBeforeDrawer.focus === 'function') {
      const target = state._lastFocusedBeforeDrawer;
      state._lastFocusedBeforeDrawer = null;
      if (document.contains(target)) {
        target.focus();
      }
    }
  }

  function renderComparatorDock() {
    if (typeof document === 'undefined') return;
    const dock = document.getElementById('comparatorDock');
    const counter = document.getElementById('dockCounter');
    const chips = document.getElementById('dockSelectedChips');
    if (!dock) return;

    const count = (state.comparedScenarios || []).length;
    if (counter) counter.innerText = `${count} / 3`;

    if (count === 0) {
      dock.classList.add('translate-y-28', 'opacity-0', 'pointer-events-none');
      dock.classList.remove('translate-y-0', 'opacity-100', 'pointer-events-auto');
      if (chips) chips.innerHTML = '';
    } else {
      dock.classList.remove('translate-y-28', 'opacity-0', 'pointer-events-none');
      dock.classList.add('translate-y-0', 'opacity-100', 'pointer-events-auto');

      if (chips) {
        chips.innerHTML = state.comparedScenarios.map(sIdx => {
          const sc = state.currentScenarios && state.currentScenarios[sIdx];
          const label = sc ? `Opção ${String(sIdx + 1).padStart(2, '0')}` : `Opção ${sIdx + 1}`;
          return `
            <div class="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-mono font-bold text-slate-200 shrink-0">
              <span>${label}</span>
              <button type="button" onclick="event.stopPropagation(); window.OtimizaApp.toggleCompareScenario(${sIdx})" aria-label="Remover ${label} da comparação" class="w-4 h-4 rounded-full hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer">
                <i data-lucide="x" class="w-3 h-3"></i>
              </button>
            </div>
          `;
        }).join('');
      }
    }

    if (window.lucide && dock) window.lucide.createIcons({ root: dock });
  }

  function renderComparatorDrawer() {
    if (!state.comparedScenarios || state.comparedScenarios.length === 0) {
      if (typeof document !== 'undefined') {
        const contentEl = document.getElementById('comparatorDrawerContent');
        if (contentEl) {
          contentEl.innerHTML = `
            <div class="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
              <div class="w-12 h-12 rounded-2xl bg-amber-50 text-amber-500 mx-auto flex items-center justify-center">
                <i data-lucide="columns-2" class="w-6 h-6"></i>
              </div>
              <h4 class="font-extrabold text-slate-900 text-sm">Nenhum cenário selecionado</h4>
              <p class="text-xs text-slate-500 max-w-sm mx-auto">Selecione até 3 opções clicando em "+ Comparar" nos cards para analisar lado a lado.</p>
            </div>
          `;
          if (window.lucide && contentEl) window.lucide.createIcons({ root: contentEl });
        }
      }
      return '';
    }

    const comparedList = state.comparedScenarios
      .map(idx => ({ idx, sc: state.currentScenarios && state.currentScenarios[idx] }))
      .filter(item => !!item.sc);

    if (comparedList.length === 0) return '';

    const maxOff = Math.max(...comparedList.map(item => item.sc.totalOff));
    const minOff = Math.min(...comparedList.map(item => item.sc.totalOff));
    const champions = comparedList.filter(item => item.sc.totalOff === maxOff);
    const delta = maxOff - minOff;

    let comparativeDeltaText = '';
    if (comparedList.length === 1) {
      comparativeDeltaText = `A <strong>Opção ${String(champions[0].idx + 1).padStart(2, '0')} (${champions[0].sc.split.join('+')}d)</strong> entrega <strong>${champions[0].sc.totalOff} dias livres</strong> com ganho de <strong>+${champions[0].sc.extraGain}d</strong>. Selecione mais opções na lista para comparar lado a lado.`;
    } else if (delta > 0) {
      const champNames = champions.map(c => `Opção ${String(c.idx + 1).padStart(2, '0')} (${c.sc.split.join('+')}d)`).join(', ');
      comparativeDeltaText = `A <strong>${champNames}</strong> lidera a comparação com <strong>+${delta} dias livres adicionais</strong> (${maxOff}d vs ${minOff}d) e ganho total de <strong>+${champions[0].sc.extraGain}d</strong> sobre a cota oficial.`;
    } else {
      comparativeDeltaText = `As opções selecionadas empatam em <strong>${maxOff} dias livres</strong>, variando na divisão das parcelas e na distribuição ao longo do ano.`;
    }

    const gridColsClass = comparedList.length === 1
      ? 'grid grid-cols-1 max-w-lg mx-auto gap-5'
      : (comparedList.length === 2
          ? 'grid grid-cols-1 md:grid-cols-2 gap-5'
          : 'grid grid-cols-1 lg:grid-cols-3 gap-5');

    const scenarioColsHtml = comparedList.map(({ idx: sIdx, sc }) => {
      const isTopRanked = sc.totalOff === maxOff;
      const workSavedVal = typeof sc.workingDaysSaved === 'number'
        ? sc.workingDaysSaved
        : sc.periods.reduce((acc, p) => acc + (p.workingDaysSaved || 0), 0);

      // Contagem de feriados e pontes oficiais emendados no cenário (deduplicados por data ISO)
      const holidaysInScenario = [];
      const seenHolidayIso = new Set();
      sc.periods.forEach(p => {
        const hList = [...(p.holidaysBefore || []), ...(p.holidaysAfter || []), ...(p.holidaysInside || [])];
        hList.forEach(h => {
          if (h && h.date) {
            const iso = formatISODate(parseDate(h.date) || new Date(h.date));
            if (!seenHolidayIso.has(iso)) {
              seenHolidayIso.add(iso);
              holidaysInScenario.push(h);
            }
          }
        });
      });
      const totalHolidaysCount = holidaysInScenario.length;

      // Intervalos de dias de trabalho entre as etapas
      let intervalsHtml = '';
      if (sc.periods.length > 1) {
        const intervalItems = [];
        for (let pIdx = 1; pIdx < sc.periods.length; pIdx++) {
          const prevP = sc.periods[pIdx - 1];
          const currP = sc.periods[pIdx];
          const gapDays = Math.round((currP.effectiveStart - prevP.returnDate) / (1000 * 60 * 60 * 24));
          const monthsVal = (gapDays / 30.4).toFixed(1);
          const monthsStr = monthsVal.endsWith('.0') ? `${parseInt(monthsVal)} meses` : `${monthsVal} meses`;
          const isAntiFatigue = gapDays >= 60;

          intervalItems.push(`
            <div class="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
              <span class="text-slate-500 font-medium">Etapa ${pIdx} → ${pIdx + 1}</span>
              <div class="flex items-center gap-1.5">
                <strong class="font-mono text-slate-900">${gapDays}d</strong>
                <span class="text-[10px] text-slate-500">(~${monthsStr})</span>
                ${isAntiFatigue ? '<span class="text-teal-700 text-[10px] font-bold" title="Espaçamento ≥ 60 dias">· Anti-fadiga</span>' : ''}
              </div>
            </div>
          `);
        }
        intervalsHtml = `
          <div class="space-y-1.5 pt-3 border-t border-slate-100">
            <div class="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Intervalos entre etapas</span>
              <i data-lucide="clock" class="w-3.5 h-3.5 text-slate-400"></i>
            </div>
            <div class="space-y-1">
              ${intervalItems.join('')}
            </div>
          </div>
        `;
      } else {
        intervalsHtml = `
          <div class="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-1.5">
            <i data-lucide="calendar" class="w-3.5 h-3.5 text-slate-400"></i>
            <span>Período único contínuo de ${sc.vacationDays} dias</span>
          </div>
        `;
      }

      // Itinerário limpo das etapas
      let stagesHtml = '';
      sc.periods.forEach((p, pIdx) => {
        const pJoinedHolidays = [...(p.holidaysBefore || []), ...(p.holidaysAfter || []), ...(p.holidaysInside || [])];
        const pHolidayTags = pJoinedHolidays.map(h => {
          const colorClass = checkFacultativo(h) ? 'bg-blue-50 text-blue-900' : 'bg-amber-50 text-amber-900';
          return `<span class="${colorClass} px-1.5 py-0.5 rounded text-[10px] font-semibold">${escapeHtml(h.name)}</span>`;
        }).join(' ');

        stagesHtml += `
          <div class="bg-slate-50/70 border border-slate-200/80 rounded-xl p-3 space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span class="font-mono font-bold text-slate-900">
                Etapa ${pIdx + 1} · ${p.length}d
              </span>
              <div class="flex items-center gap-1.5">
                ${p.compDaysApplied > 0 ? `<span class="font-mono font-semibold text-sky-800 text-[10px]">+${p.compDaysApplied}d banco</span>` : ''}
                <span class="font-mono font-bold text-emerald-700 text-xs">
                  ${p.totalOff}d livres
                </span>
              </div>
            </div>

            <div class="space-y-1 text-xs">
              <div class="flex items-center justify-between text-slate-600">
                <span>Férias oficiais</span>
                <strong class="font-mono text-slate-900">${formatDate(p.startDate)} a ${formatDate(p.endDate)}</strong>
              </div>
              <div class="flex items-center justify-between text-slate-600">
                <span>1º dia livre</span>
                <strong class="font-mono text-slate-800">${formatDate(p.effectiveStart)} (${DAYS_NAME[p.effectiveStart.getDay()]})</strong>
              </div>
              <div class="flex items-center justify-between text-emerald-800 font-medium">
                <span>Volta ao trabalho</span>
                <strong class="font-mono text-emerald-900">${formatDate(p.returnDate)} (${DAYS_NAME[p.returnDate.getDay()]})</strong>
              </div>
            </div>

            <div class="pt-1 text-[10px]">
              ${p.wastedEndDays === 0
                ? '<span class="text-emerald-700 font-semibold flex items-center gap-1"><i data-lucide="check" class="w-3 h-3 text-emerald-600"></i> Termina em dia útil</span>'
                : '<span class="text-amber-800 font-semibold flex items-center gap-1"><i data-lucide="alert-circle" class="w-3 h-3 text-amber-600"></i> Termina em repouso (' + p.wastedEndDays + 'd)</span>'
              }
            </div>

            ${pJoinedHolidays.length > 0 ? `
              <div class="pt-1.5 border-t border-slate-200/70 flex items-center gap-1 flex-wrap">
                <span class="text-[10px] font-semibold text-slate-400">Feriados:</span>
                ${pHolidayTags}
              </div>
            ` : ''}
          </div>
        `;
      });

      return `
        <div class="bg-white rounded-2xl border ${isTopRanked ? 'border-amber-400 ring-1 ring-amber-400/25' : 'border-slate-200'} p-4 sm:p-5 space-y-4 shadow-sm flex flex-col justify-between">
          <div class="space-y-4">
            <!-- CABEÇALHO DA COLUNA -->
            <div class="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <div class="flex items-center gap-1.5">
                  <span class="font-mono font-bold text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-800">
                    Opção ${String(sIdx + 1).padStart(2, '0')}
                  </span>
                  ${isTopRanked ? '<span class="bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1"><i data-lucide="crown" class="w-3 h-3 text-amber-700"></i> Campeã</span>' : ''}
                </div>
                <h4 class="font-extrabold text-slate-900 text-base font-mono tracking-tight mt-1.5">
                  ${sc.split.join(' + ')} dias
                </h4>
              </div>
              
              <!-- BOTÃO REMOVER INDIVIDUAL -->
              <button type="button" 
                onclick="event.stopPropagation(); window.OtimizaApp.toggleCompareScenario(${sIdx})" 
                title="Remover da comparação" 
                aria-label="Remover Opção ${sIdx + 1} da comparação"
                class="text-slate-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer">
                <i data-lucide="x" class="w-4 h-4"></i>
              </button>
            </div>

            <!-- KPI PRINCIPAL: DESCANSO REAL -->
            <div class="bg-slate-900 text-white rounded-xl p-3.5 text-center space-y-0.5">
              <span class="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Descanso Real Contínuo</span>
              <div class="text-3xl font-black font-mono text-amber-400">
                ${sc.totalOff} <span class="text-sm font-sans font-semibold text-slate-300">dias livres</span>
              </div>
            </div>

            <!-- GRID 2x2 LIMPO DE MÉTRICAS -->
            <div class="grid grid-cols-2 gap-2 text-center">
              <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Ganho Extra</span>
                <span class="text-base font-black font-mono text-emerald-700">+${sc.extraGain}d</span>
              </div>

              <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Dias Úteis</span>
                <span class="text-base font-black font-mono text-sky-800">${workSavedVal}d</span>
              </div>

              <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Encerramento</span>
                <span class="text-xs font-bold font-mono ${sc.totalWasted === 0 ? 'text-emerald-700' : 'text-amber-800'} flex items-center justify-center gap-1 mt-0.5">
                  ${sc.totalWasted === 0 ? '<i data-lucide="check" class="w-3.5 h-3.5 text-emerald-600"></i> 0d desperd.' : '<i data-lucide="alert-triangle" class="w-3.5 h-3.5 text-amber-600"></i> ' + sc.totalWasted + 'd repouso'}
                </span>
              </div>

              <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Feriados / Pontes</span>
                <span class="text-base font-black font-mono text-slate-800">${totalHolidaysCount}d</span>
              </div>
            </div>

            <!-- INTERVALOS DE TRABALHO -->
            ${intervalsHtml}

            <!-- ITINERÁRIO DAS ETAPAS -->
            <div class="space-y-2 pt-3 border-t border-slate-100">
              <span class="text-[11px] font-semibold text-slate-500 block">Etapas do roteiro</span>
              <div class="space-y-2">
                ${stagesHtml}
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    const fullHtml = `
      <div class="space-y-6">
        <!-- SÍNTESE ANALÍTICA -->
        <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-start gap-3">
          <div class="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <i data-lucide="sparkles" class="w-4 h-4 text-amber-600"></i>
          </div>
          <div class="space-y-0.5 text-xs text-slate-700">
            <h5 class="font-black text-slate-900 text-xs">Síntese Analítica da Comparação</h5>
            <p>${comparativeDeltaText}</p>
          </div>
        </div>

        <!-- GRID DAS COLUNAS -->
        <div class="${gridColsClass}">
          ${scenarioColsHtml}
        </div>
      </div>
    `;

    if (typeof document !== 'undefined') {
      const contentEl = document.getElementById('comparatorDrawerContent');
      if (contentEl) {
        contentEl.innerHTML = fullHtml;
      }
      if (window.lucide && contentEl) window.lucide.createIcons({ root: contentEl });
    }

    return fullHtml;
  }

  function copyComparisonSummary(btnEl) {
    if (!state.comparedScenarios || state.comparedScenarios.length === 0) return;
    const comparedList = state.comparedScenarios
      .map(idx => ({ idx, sc: state.currentScenarios && state.currentScenarios[idx] }))
      .filter(item => !!item.sc);
    if (comparedList.length === 0) return;

    let text = `COMPARATIVO TÉCNICO DE CENÁRIOS DE FÉRIAS • UFBA (${getActivePeriodLabel()})\n`;
    text += `Regime Estatutário (Lei 8.112/1990) • Calendário Salvador / BA\n`;
    text += `========================================================\n\n`;

    comparedList.forEach(({ idx, sc }) => {
      const workSavedVal = typeof sc.workingDaysSaved === 'number'
        ? sc.workingDaysSaved
        : sc.periods.reduce((acc, p) => acc + (p.workingDaysSaved || 0), 0);
      text += `OPÇÃO ${String(idx + 1).padStart(2, '0')} • Divisão: ${sc.split.join(' + ')} dias\n`;
      text += `--------------------------------------------------------\n`;
      text += `• Descanso Real Contínuo: ${sc.totalOff} dias\n`;
      text += `• Ganho Extra: +${sc.extraGain} dias\n`;
      text += `• Dias Úteis sem Expediente: ${workSavedVal} dias\n`;
      text += `• Fins de Semana no Encerramento: ${sc.totalWasted === 0 ? '0d (Desperdício Zero)' : sc.totalWasted + 'd em repouso'}\n`;

      if (sc.periods.length > 1) {
        text += `• Intervalos de Trabalho:\n`;
        for (let pIdx = 1; pIdx < sc.periods.length; pIdx++) {
          const prevP = sc.periods[pIdx - 1];
          const currP = sc.periods[pIdx];
          const gapDays = Math.round((currP.effectiveStart - prevP.returnDate) / (1000 * 60 * 60 * 24));
          const monthsVal = (gapDays / 30.4).toFixed(1);
          text += `  - Etapa ${pIdx} ➔ ${pIdx + 1}: ${gapDays} dias de trabalho (~${monthsVal} meses)\n`;
        }
      }

      text += `• Etapas:\n`;
      sc.periods.forEach((p, pIdx) => {
        text += `  [Etapa ${pIdx + 1}: ${p.length}d marcados | ${p.totalOff}d livres]\n`;
        text += `    Período Oficial: ${formatDate(p.startDate)} a ${formatDate(p.endDate)}\n`;
        text += `    1º Dia Livre: ${formatDate(p.effectiveStart)} (${DAYS_NAME[p.effectiveStart.getDay()]})\n`;
        text += `    Volta ao Trabalho: ${formatDate(p.returnDate)} (${DAYS_NAME[p.returnDate.getDay()]})\n`;
        if (p.compDaysApplied > 0) {
          text += `    Banco de Horas: +${p.compDaysApplied}d aplicado\n`;
        }
      });
      text += `\n`;
    });

    text += `Gerado pelo Otimiza Férias (UFBA)\n`;

    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        if (!btnEl) return;
        const originalHtml = btnEl.innerHTML;
        btnEl.innerHTML = `<i data-lucide="check" class="w-3.5 h-3.5 text-emerald-600"></i><span class="text-emerald-700">Copiado!</span>`;
        btnEl.classList.add('bg-emerald-50', 'border-emerald-200');
        if (window.lucide && btnEl) window.lucide.createIcons({ root: btnEl });
        setTimeout(() => {
          btnEl.innerHTML = originalHtml;
          btnEl.classList.remove('bg-emerald-50', 'border-emerald-200');
          if (window.lucide && btnEl) window.lucide.createIcons({ root: btnEl });
        }, 2000);
      }).catch(err => {
        console.error('Falha ao copiar:', err);
        showToast('Não foi possível acessar a área de transferência.', 'warning');
      });
    }
  }

  function setProfile(p = 'servidor_ufba') {
    state.profile = p || 'servidor_ufba';
    const c1 = document.getElementById('includeCarnavalCircuito');
    const c2 = document.getElementById('autoBridgeHolidays');
    if (c1) c1.checked = true;
    if (c2) c2.checked = true;
    onYearOrLocationChange();
    runSimulation(false);
  }

  // ----------------------------------------------------
  // ACESSIBILIDADE: FOCUS TRAP PARA MODAIS E DRAWERS
  // ----------------------------------------------------
  const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function getFocusableElements(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(el => {
      if (el.offsetParent === null && typeof window !== 'undefined' && window.getComputedStyle) {
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
      }
      return true;
    });
  }

  function focusFirstInContainer(container) {
    const focusables = getFocusableElements(container);
    if (focusables.length > 0 && typeof focusables[0].focus === 'function') {
      focusables[0].focus();
    }
  }

  function trapFocusInContainer(e, container) {
    const focusables = getFocusableElements(container);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !container.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !container.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  }

  // Listener global para tecla Escape e Focus Trap (Tab) em modal e drawer ativos
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeComparatorDrawer();
        closeBoardingPassModal();
        closeCalendarModal();
        closeFloatingRibbonPopover();
        return;
      }
      if (e.key === 'Tab' && typeof document !== 'undefined') {
        const calModal = document.getElementById('calendarOverviewModal');
        if (calModal && !calModal.classList.contains('hidden')) {
          trapFocusInContainer(e, calModal);
          return;
        }
        const modal = document.getElementById('boardingPassModal');
        if (modal && !modal.classList.contains('hidden')) {
          trapFocusInContainer(e, modal);
          return;
        }
        const drawer = document.getElementById('comparatorDrawer');
        if (drawer && !drawer.classList.contains('translate-x-full')) {
          trapFocusInContainer(e, drawer);
        }
      }
    });
  }

  // Exporta métodos para o escopo global (usado pelos atributos onclick)
  if (typeof window !== 'undefined') {
    window.OtimizaApp = {
      state,
      showToast,
      setProfile,
      setSplit,
      setVacationDays,
      setRecessShift,
      changeCompensation,
      toggleWorkingDay,
      onYearOrLocationChange,
      toggleHolidayList,
      removeHoliday,
      addCustomHoliday,
      toggleScenario,
      toggleMiniCalendar,
      selectStageTab,
      handleStageTabKeydown,
      selectScenarioForRibbon,
      runSimulation,
      copyScenarioSummary,
      downloadScenarioICS,
      toggleCompareScenario,
      clearComparison,
      openComparatorDrawer,
      closeComparatorDrawer,
      renderComparatorDock,
      renderComparatorDrawer,
      copyComparisonSummary,
      toggleCustomWindowSection,
      toggleEnableCustomWindow,
      setWindowYears,
      onCustomWindowParamsChange,
      addExcludedPeriod,
      removeExcludedPeriod,
      renderExcludedPeriods,
      toggleRibbonCollapse,
      toggleFloatingRibbonExpand,
      closeFloatingRibbonPopover,
      syncFloatingRibbonHud,
      toggleShowAllScenarios,
      buildBadgesHtml,
      buildPeriodHtml,
      buildVariantsBarHtml,
      buildScenarioCardHtml,
      selectScenarioVariant,
      setResultsMode,
      renderGuidedPlanner,
      selectGuidedStepOption,
      undoGuidedStep,
      resetGuidedPlanner,
      setGuidedMonthFilter,
      setGuidedDurationFilter,
      computeScenarioFilterCounts,
      setScenarioFilter,
      openBoardingPassModal,
      closeBoardingPassModal,
      toggleBestWindowsCard,
      openCalendarModal,
      closeCalendarModal,
      generateWhatsAppMessage,
      copyWhatsAppMessage,
      copyBoardingPassTable,
      savePreferences,
      loadPreferences,
      resetPreferences
    };

    // Atalhos globais para eventos inline do HTML
    window.showToast = showToast;
    window.setProfile = setProfile;
    window.setSplit = setSplit;
    window.setVacationDays = setVacationDays;
    window.onVacationDaysInput = onVacationDaysInput;
    window.setRecessShift = setRecessShift;
    window.changeCompensation = changeCompensation;
    window.toggleWorkingDay = toggleWorkingDay;
    window.onYearOrLocationChange = onYearOrLocationChange;
    window.toggleHolidayList = toggleHolidayList;
    window.removeHoliday = removeHoliday;
    window.addCustomHoliday = addCustomHoliday;
    window.toggleScenario = toggleScenario;
    window.toggleMiniCalendar = toggleMiniCalendar;
    window.selectStageTab = selectStageTab;
    window.handleStageTabKeydown = handleStageTabKeydown;
    window.selectScenarioForRibbon = selectScenarioForRibbon;
    window.selectScenarioVariant = selectScenarioVariant;
    window.setResultsMode = setResultsMode;
    window.renderGuidedPlanner = renderGuidedPlanner;
    window.selectGuidedStepOption = selectGuidedStepOption;
    window.undoGuidedStep = undoGuidedStep;
    window.resetGuidedPlanner = resetGuidedPlanner;
    window.setGuidedMonthFilter = setGuidedMonthFilter;
    window.setGuidedDurationFilter = setGuidedDurationFilter;
    window.runSimulation = runSimulation;
    window.copyScenarioSummary = copyScenarioSummary;
    window.downloadScenarioICS = downloadScenarioICS;
    window.getScenarioStrategicTheme = getScenarioStrategicTheme;
    window.toggleCompareScenario = toggleCompareScenario;
    window.clearComparison = clearComparison;
    window.openComparatorDrawer = openComparatorDrawer;
    window.closeComparatorDrawer = closeComparatorDrawer;
    window.renderComparatorDock = renderComparatorDock;
    window.renderComparatorDrawer = renderComparatorDrawer;
    window.copyComparisonSummary = copyComparisonSummary;
    window.toggleCustomWindowSection = toggleCustomWindowSection;
    window.toggleEnableCustomWindow = toggleEnableCustomWindow;
    window.setWindowYears = setWindowYears;
    window.onCustomWindowParamsChange = onCustomWindowParamsChange;
    window.addExcludedPeriod = addExcludedPeriod;
    window.removeExcludedPeriod = removeExcludedPeriod;
    window.renderExcludedPeriods = renderExcludedPeriods;
    window.toggleRibbonCollapse = toggleRibbonCollapse;
    window.toggleFloatingRibbonExpand = toggleFloatingRibbonExpand;
    window.closeFloatingRibbonPopover = closeFloatingRibbonPopover;
    window.syncFloatingRibbonHud = syncFloatingRibbonHud;
    window.toggleShowAllScenarios = toggleShowAllScenarios;
    window.computeScenarioFilterCounts = computeScenarioFilterCounts;
    window.setScenarioFilter = setScenarioFilter;
    window.openBoardingPassModal = openBoardingPassModal;
    window.closeBoardingPassModal = closeBoardingPassModal;
    window.toggleBestWindowsCard = toggleBestWindowsCard;
    window.openCalendarModal = openCalendarModal;
    window.closeCalendarModal = closeCalendarModal;
    window.generateWhatsAppMessage = generateWhatsAppMessage;
    window.copyWhatsAppMessage = copyWhatsAppMessage;
    window.copyBoardingPassTable = copyBoardingPassTable;
    window.savePreferences = savePreferences;
    window.loadPreferences = loadPreferences;
    window.resetPreferences = resetPreferences;
  }

  // Inicialização na carga do DOM (apenas no navegador)
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
      loadPreferences();
      initWorkingDaysUI();
      onYearOrLocationChange();
      initRibbonScrollListener();
      // Não executa simulação na carga inicial: os resultados permanecem 100% ocultos até o clique em Calcular
      if (typeof window !== 'undefined' && window.lucide) window.lucide.createIcons();
    });
  }

  // Exportação CommonJS para testes automatizados em Node.js
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      selectStageTab,
      handleStageTabKeydown,
      getScenarioStrategicTheme: resolveScenarioTheme,
      showToast,
      toggleCompareScenario,
      removeScenarioFromComparison,
      clearComparison,
      openComparatorDrawer,
      closeComparatorDrawer,
      renderComparatorDock,
      renderComparatorDrawer,
      copyComparisonSummary,
      toggleCustomWindowSection,
      toggleEnableCustomWindow,
      setWindowYears,
      onCustomWindowParamsChange,
      addExcludedPeriod,
      removeExcludedPeriod,
      renderExcludedPeriods,
      toggleRibbonCollapse,
      toggleFloatingRibbonExpand,
      closeFloatingRibbonPopover,
      syncFloatingRibbonHud,
      toggleShowAllScenarios,
      buildBadgesHtml,
      buildPeriodHtml,
      buildVariantsBarHtml,
      buildScenarioCardHtml,
      selectScenarioVariant,
      setResultsMode,
      renderGuidedPlanner,
      selectGuidedStepOption,
      undoGuidedStep,
      resetGuidedPlanner,
      setGuidedMonthFilter,
      setGuidedDurationFilter,
      matchesScenarioFilter,
      computeScenarioFilterCounts,
      setScenarioFilter,
      openBoardingPassModal,
      closeBoardingPassModal,
      toggleBestWindowsCard,
      openCalendarModal,
      closeCalendarModal,
      generateWhatsAppMessage,
      copyWhatsAppMessage,
      savePreferences,
      loadPreferences,
      resetPreferences,
      state
    };
  }
})();

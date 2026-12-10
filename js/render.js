/**
 * render.js - Motor de Renderização de Templates e Componentes Visuais
 * Responsabilidade:
 * - Geração de markup HTML para Cards de Cenários (Estilo Buscador de Passagens / Boarding Pass Limpo)
 * - Barra recolhível compacta "Melhores Janelas de Emenda" com prévia inline
 * - Detalhe de etapas plano (sem caixas aninhadas) com calendário recolhido por padrão e atalho para modal ampliado
 * - Interface limpa do Modo Guiado ("Montar por Etapas")
 * - Tabela corporativa formatada para exportação ao SEI-UFBA, Word e E-mail
 * - Padrão UMD compatível com navegador e Node.js
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const holidays = require('./holidays.js');
    module.exports = factory(holidays);
  } else {
    root.RenderEngine = factory(root.HolidaysEngine);
  }
})(typeof self !== 'undefined' ? self : this, function (HolidaysEngine) {
  'use strict';

  const { formatDate, DAYS_NAME, isFacultativoHoliday } = HolidaysEngine || {
    formatDate: (d) => (d instanceof Date ? d.toLocaleDateString('pt-BR') : String(d)),
    DAYS_NAME: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    isFacultativoHoliday: null
  };

  const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripLeadingEmoji(str) {
    if (!str) return '';
    return String(str).replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\s]+/u, '').trim();
  }

  /**
   * Agrupa feriados repetidos de um mesmo evento (ex.: 6 dias de Carnaval -> "Carnaval (6d)")
   * e limpa siglas burocráticas (MGI/SRT) para leitura natural sem mural de tags.
   */
  function normalizeHolidayGroupName(rawName) {
    const clean = String(rawName || '')
      .replace(/\s*\([^)]*MGI[^)]*\)/gi, '')
      .replace(/\bMGI\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    const lower = clean.toLowerCase();
    if (!clean) return 'Feriado';
    if (lower.includes('carnaval') || lower.includes('cinzas')) return 'Carnaval';
    if (lower.includes('recesso')) return 'Recesso de Fim de Ano';
    if (lower.includes('véspera de natal') || lower.includes('vespera de natal')) return 'Véspera de Natal';
    if (lower.includes('véspera de ano') || lower.includes('vespera de ano')) return 'Véspera de Ano Novo';
    if (lower.includes('ponte')) return 'Ponte de Feriado';
    if (lower.includes('são joão') || lower.includes('sao joao')) return 'São João';
    if (lower.includes('independência da bahia') || lower.includes('2 de julho')) return '2 de Julho';
    if (lower.includes('consciência negra') || lower.includes('consciencia negra')) return 'Consciência Negra';
    if (lower.includes('corpus christi')) return 'Corpus Christi';
    if (lower.includes('sexta-feira santa') || lower.includes('paixão') || lower.includes('páscoa') || lower.includes('pascoa')) return 'Semana Santa';
    if (lower.includes('servidor público') || lower.includes('servidor publico')) return 'Dia do Servidor';
    if (lower.includes('nossa senhora da conceição') || lower.includes('conceicao da praia')) return 'Conceição da Praia';
    if (lower.includes('nossa senhora aparecida')) return 'N. Sra. Aparecida';
    if (lower.includes('proclamação da república')) return 'Proclamação da República';
    if (lower.includes('independência do brasil')) return '7 de Setembro';
    if (lower.includes('dia do trabalhador') || lower.includes('dia do trabalho')) return 'Dia do Trabalho';
    if (lower.includes('confraternização universal')) return 'Ano Novo';
    return clean;
  }

  function groupHolidaysForDisplay(list) {
    if (!Array.isArray(list) || list.length === 0) return [];
    const groups = [];
    const map = new Map();
    list.forEach((h) => {
      if (!h) return;
      const label = normalizeHolidayGroupName(h.name);
      const isFac = typeof isFacultativoHoliday === 'function'
        ? isFacultativoHoliday(h)
        : (h.type === 'recesso' || h.type === 'vespera' || h.type === 'ponte' || h.type === 'servidor' || (h.name && h.name.toLowerCase().includes('facultativo')));
      const detail = h.date ? `${formatDate(h.date)} (${h.name || label})` : (h.name || label);
      if (map.has(label)) {
        const entry = map.get(label);
        entry.count += 1;
        entry.details.push(detail);
      } else {
        const entry = { label, count: 1, isFacultativo: isFac, details: [detail] };
        map.set(label, entry);
        groups.push(entry);
      }
    });
    return groups;
  }

  /**
   * Gera no máximo 1 rótulo curto de destaque para o card (disciplina zero-poluição).
   */
  function buildBadgesHtml(sc, sIdx, _distributeThroughoutYear) {
    if (sIdx === 0 || sc.category === 'Campeã') {
      return `<span class="text-[11px] font-bold text-amber-800 bg-amber-100/90 px-2 py-0.5 rounded-md whitespace-nowrap">Campeã</span>`;
    }
    if (sc.category === 'Campeã Equilibrada') {
      return `<span class="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md whitespace-nowrap">Equilibrada</span>`;
    }
    if (sIdx === 1 || sc.category === 'Campeã Alternativa') {
      return `<span class="text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md whitespace-nowrap">2ª Melhor</span>`;
    }
    if (sc.category === 'Férias de Julho' || sc.category === 'Férias de Julho Alternativa') {
      return `<span class="text-[11px] font-bold text-sky-800 bg-sky-50 px-2 py-0.5 rounded-md whitespace-nowrap">Férias de Julho</span>`;
    }
    if (sc.category === 'Recesso Fim de Ano' || sc.category === 'Recesso Fim de Ano Alternativo') {
      return `<span class="text-[11px] font-bold text-purple-900 bg-purple-50 px-2 py-0.5 rounded-md whitespace-nowrap">Fim de Ano</span>`;
    }
    if (sc.category === 'Outono / Páscoa') {
      return `<span class="text-[11px] font-bold text-orange-800 bg-orange-50 px-2 py-0.5 rounded-md whitespace-nowrap">Outono / Páscoa</span>`;
    }
    return '';
  }

  /**
   * Gera o bloco HTML de uma etapa individual:
   * - Fórmula única e clara no cabeçalho (sem repetir contagens de dias)
   * - Datas principais à esquerda + Mini-calendário compacto clicável sempre visível à direita
   * - Feriados agrupados em texto limpo (sem mural de tags coloridas)
   */
  function buildPeriodHtml(sc, sIdx, p, pIdx, optimizer, state, miniCalendarRenderer) {
    const joinedHolidays = p.holidaysJoined || [...(p.holidaysBefore || []), ...(p.holidaysAfter || [])];
    const insideHolidays = p.holidaysInside || [];

    const groupedJoined = groupHolidaysForDisplay(joinedHolidays);
    const groupedInside = groupHolidaysForDisplay(insideHolidays);

    const renderHolidayGroupList = (groups, isInside = false) => {
      return groups.map(g => {
        const suffix = g.count > 1 ? ` (${g.count}d)` : '';
        const textClass = isInside
          ? 'text-slate-600 font-medium'
          : (g.isFacultativo ? 'text-blue-800 font-semibold' : 'text-amber-800 font-semibold');
        const tooltip = g.details.join(' · ');
        return `<span class="${textClass}" title="${escapeHtml(tooltip)}">${escapeHtml(g.label)}${suffix}</span>`;
      }).join('<span class="text-slate-300 mx-1" aria-hidden="true">·</span>');
    };

    const joinedTextHtml = renderHolidayGroupList(groupedJoined, false);
    const insideTextHtml = renderHolidayGroupList(groupedInside, true);

    const sRef = typeof sIdx === 'string' ? `'${sIdx}'` : sIdx;
    const endStatusHtml = p.wastedEndDays === 0
      ? `<span class="text-emerald-700 font-semibold text-[11px] inline-flex items-center gap-1"><i data-lucide="check" class="w-3 h-3 text-emerald-600"></i><span>Termina em dia útil (${DAYS_NAME[p.endDate.getDay()]})</span></span>`
      : `<span class="text-amber-800 font-semibold text-[11px] inline-flex items-center gap-1" title="O último dia oficial cai em sábado, domingo ou feriado — em divisões fixas da cota, isso pode ser inevitável para fechar o total de dias"><i data-lucide="alert-circle" class="w-3 h-3 text-amber-600"></i><span>Termina em ${DAYS_NAME[p.endDate.getDay()]} (${p.wastedEndDays}d em repouso)</span></span>`;

    let gapHtml = '';
    if (pIdx > 0) {
      const prevP = sc.periods[pIdx - 1];
      const gapDays = Math.round((p.effectiveStart - prevP.returnDate) / (1000 * 60 * 60 * 24));
      const monthsVal = (gapDays / 30.4).toFixed(1);
      const monthsStr = monthsVal.endsWith('.0') ? `${parseInt(monthsVal, 10)} meses` : `${monthsVal} meses`;
      const isSpaced = state && state.distributeThroughoutYear;

      gapHtml = `
        <div id="gapConnector_${sIdx}_${pIdx}" class="hidden flex items-center justify-center my-2 relative select-none">
          <div class="absolute inset-0 flex items-center" aria-hidden="true">
            <div class="w-full border-t border-dashed border-slate-300"></div>
          </div>
          <div class="relative z-10 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-medium">
            <i data-lucide="clock" class="w-3 h-3 text-slate-400"></i>
            <span>Intervalo de trabalho: <strong class="text-slate-900 font-mono tabular-nums">${gapDays} dias</strong> (~${monthsStr})</span>
            ${isSpaced ? '<span class="text-teal-700 font-bold">· Espaçado</span>' : ''}
          </div>
        </div>
      `;
    }

    let bottomNav = '';
    if (sc.periods.length > 1) {
      bottomNav = `
        <div class="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
          ${pIdx > 0 ? `
            <button type="button" onclick="event.stopPropagation(); window.OtimizaApp.selectStageTab(${sRef}, ${pIdx - 1}, ${sc.periods.length})"
              class="px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 font-semibold transition-colors flex items-center gap-1 cursor-pointer">
              <i data-lucide="chevron-left" class="w-3.5 h-3.5"></i>
              <span>Etapa ${pIdx} (${sc.periods[pIdx - 1].length}d)</span>
            </button>
          ` : '<div></div>'}
          ${pIdx < sc.periods.length - 1 ? `
            <button type="button" onclick="event.stopPropagation(); window.OtimizaApp.selectStageTab(${sRef}, ${pIdx + 1}, ${sc.periods.length})"
              class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold transition-colors flex items-center gap-1 cursor-pointer">
              <span>Etapa ${pIdx + 2} (${sc.periods[pIdx + 1].length}d)</span>
              <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
            </button>
          ` : `
            <button type="button" onclick="event.stopPropagation(); window.OtimizaApp.selectStageTab(${sRef}, 'all', ${sc.periods.length})"
              class="text-[11px] font-semibold text-slate-500 hover:text-slate-900 flex items-center gap-1 cursor-pointer">
              <span>Ver todas as etapas juntas</span>
              <i data-lucide="layers" class="w-3 h-3"></i>
            </button>
          `}
        </div>
      `;
    }

    const compInline = p.compDaysApplied > 0 ? (() => {
      const cb = p.compDaysBefore || 0;
      const ca = p.compDaysAfter !== undefined ? p.compDaysAfter : (p.compDaysApplied - cb);
      const dirLabel = cb > 0 && ca > 0 ? `${cb}d antes · ${ca}d após` : (cb > 0 ? 'antes' : 'após');
      return `<span class="text-slate-300" aria-hidden="true">·</span><span class="text-sky-800 font-semibold" title="Aplicação de ${p.compDaysApplied} dia(s) de banco de horas (${dirLabel})">+${p.compDaysApplied}d banco</span>`;
    })() : '';

    const stageStartReason = (() => {
      if (p.effectiveStart.getTime() === p.startDate.getTime()) return 'Início das Férias';
      if (optimizer && typeof optimizer.isHoliday === 'function' && optimizer.isHoliday(p.effectiveStart)) return 'Emenda de Feriado';
      if (optimizer && typeof optimizer.isWorkingDay === 'function' && !optimizer.isWorkingDay(p.effectiveStart)) return 'Fim de Semana';
      return 'Banco de Horas';
    })();

    const compactCalendarHtml = typeof miniCalendarRenderer === 'function'
      ? miniCalendarRenderer(p, optimizer, { hideLegend: true, compact: true })
      : '';

    return `
      ${gapHtml}
      <div id="stageContainer_${sIdx}_${pIdx}" class="${(sc.periods.length === 1 || pIdx === 0) ? '' : 'hidden'}">
        <div class="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">

          <!-- HEADER LIMPO DA ETAPA (FÓRMULA ÚNICA SEM REPETIÇÕES) -->
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div class="flex items-center gap-2">
              <span class="w-6 h-6 rounded-md bg-slate-900 text-white font-mono font-bold text-[11px] flex items-center justify-center shrink-0">${String(pIdx + 1).padStart(2, '0')}</span>
              <span class="font-bold text-slate-900 text-sm">Etapa ${pIdx + 1}</span>
            </div>
            <div class="flex items-center gap-2 flex-wrap text-xs font-mono tabular-nums">
              <span class="font-semibold text-slate-700">${p.length}d de férias</span>
              <span class="text-slate-300" aria-hidden="true">→</span>
              <span class="font-bold text-emerald-700">${p.totalOff} dias livres</span>
              ${typeof p.workingDaysSaved === 'number' ? `<span class="text-slate-300" aria-hidden="true">·</span><span class="text-slate-500 font-medium" title="Dias úteis de expediente efetivamente folgados nesta etapa">${p.workingDaysSaved} úteis</span>` : ''}
              ${compInline}
            </div>
          </div>

          <!-- CORPO DA ETAPA: DATAS À ESQUERDA + MINI-CALENDÁRIO CLICÁVEL SEMPRE VISÍVEL À DIREITA -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div class="lg:col-span-8 space-y-3">
              <!-- DATAS PRINCIPAIS EM 3 COLUNAS -->
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-0 items-start py-0.5">
                <!-- COLUNA 1: 1º DIA LIVRE REAL -->
                <div class="space-y-0.5 pb-3 sm:pb-0 sm:pr-3">
                  <div class="text-[11px] font-semibold text-slate-500">1º DIA LIVRE REAL</div>
                  <div class="text-base font-black font-mono tabular-nums text-slate-950">
                    ${formatDate(p.effectiveStart)}
                  </div>
                  <div class="text-xs text-slate-500">
                    ${DAYS_NAME[p.effectiveStart.getDay()]} · ${stageStartReason}
                  </div>
                </div>

                <!-- COLUNA 2: FÉRIAS OFICIAIS -->
                <div class="space-y-0.5 py-3 sm:py-0 border-t border-b border-dashed sm:border-t-0 sm:border-b-0 sm:border-l sm:border-r sm:border-solid border-slate-200 sm:px-4">
                  <div class="text-[11px] font-semibold text-amber-800">FÉRIAS OFICIAIS</div>
                  <div class="text-base font-black font-mono tabular-nums text-slate-950">
                    ${formatDate(p.startDate)} a ${formatDate(p.endDate)}
                  </div>
                  <div>
                    ${endStatusHtml}
                  </div>
                </div>

                <!-- COLUNA 3: VOLTA AO TRABALHO -->
                <div class="space-y-0.5 pt-3 sm:pt-0 sm:pl-4">
                  <div class="text-[11px] font-semibold text-emerald-700">VOLTA AO TRABALHO</div>
                  <div class="text-base font-black font-mono tabular-nums text-slate-950">
                    ${formatDate(p.returnDate)}
                  </div>
                  <div class="text-xs text-emerald-700 font-medium">
                    ${DAYS_NAME[p.returnDate.getDay()]} · 1º Dia de Expediente
                  </div>
                </div>
              </div>

              <!-- FERIADOS AGRUPADOS EM LINHA DISCRETA (SEM MURAL DE TAGS) -->
              <div class="pt-2.5 border-t border-slate-100 text-xs leading-relaxed flex items-center gap-x-2 gap-y-1 flex-wrap">
                ${groupedJoined.length > 0 ? `
                  <span class="text-[11px] font-semibold text-slate-400">Emenda:</span>
                  <span>${joinedTextHtml}</span>
                ` : ''}
                ${groupedInside.length > 0 ? `
                  ${groupedJoined.length > 0 ? '<span class="text-slate-300" aria-hidden="true">|</span>' : ''}
                  <span class="text-[11px] font-semibold text-slate-400" title="Feriados incluídos nos dias corridos oficiais desta etapa">No período:</span>
                  <span>${insideTextHtml}</span>
                ` : ''}
                ${groupedJoined.length === 0 && groupedInside.length === 0 ? '<span class="text-[11px] text-slate-400">Sem feriados adicionais nesta etapa</span>' : ''}
              </div>
            </div>

            <!-- MINI-CALENDÁRIO COMPACTO SEMPRE VISÍVEL (CLIQUE PARA AMPLIAR) -->
            <div class="lg:col-span-4">
              <div id="miniCalendar_${sIdx}_${pIdx}"
                role="button"
                tabindex="0"
                onclick="event.stopPropagation(); window.OtimizaApp.openCalendarModal(${sRef}, ${pIdx})"
                onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();window.OtimizaApp.openCalendarModal(${sRef}, ${pIdx});}"
                title="Clique para ampliar os calendários deste roteiro"
                aria-label="Ampliar calendário da Etapa ${pIdx + 1}"
                class="group rounded-xl bg-slate-50/80 border border-slate-200 hover:border-amber-400 hover:bg-amber-50/20 p-2 transition-all cursor-pointer">
                ${compactCalendarHtml}
                <div class="mt-1.5 pt-1 border-t border-slate-200/70 flex items-center justify-center gap-1 text-[10px] font-semibold text-slate-500 group-hover:text-slate-900 transition-colors">
                  <i data-lucide="maximize-2" class="w-3 h-3 text-amber-600"></i>
                  <span>Clique no calendário para ampliar</span>
                </div>
              </div>
            </div>
          </div>

          ${bottomNav}

        </div>
      </div>
    `;
  }

  /**
   * Gera a barra inline discreta de ajustes próximos (±1–2 dias) da mesma estratégia (Camada A)
   */
  function buildVariantsBarHtml(canonicalRoot, sIdx, activeVariantIdx = -1) {
    if (!canonicalRoot || !Array.isArray(canonicalRoot.variants) || canonicalRoot.variants.length === 0) {
      return '';
    }
    const variants = canonicalRoot.variants;
    const isPrincipal = activeVariantIdx === -1;
    const activeVariant = isPrincipal ? null : variants[activeVariantIdx];
    const principalLabel = `${canonicalRoot.split.join('+')} (${canonicalRoot.totalOff}d)`;

    const pillsHtml = [
      `<button type="button"
        onclick="event.stopPropagation(); window.OtimizaApp.selectScenarioVariant(${sIdx}, -1)"
        aria-pressed="${isPrincipal ? 'true' : 'false'}"
        title="Versão principal (maior rendimento nesta estratégia)"
        class="px-2.5 py-1 rounded-lg text-[11px] font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap ${isPrincipal ? 'bg-slate-900 text-amber-300 font-bold' : 'bg-white hover:bg-slate-100 text-slate-600 font-semibold border border-slate-200'}">
        Principal · ${principalLabel}
      </button>`,
      ...variants.map((v, vIdx) => {
        const isActive = activeVariantIdx === vIdx;
        const label = v.variantLabel || `${v.split.join('+')} (${v.totalOff}d)`;
        const hint = v.variantHint || 'Variação próxima desta estratégia';
        return `
          <button type="button"
            onclick="event.stopPropagation(); window.OtimizaApp.selectScenarioVariant(${sIdx}, ${vIdx})"
            aria-pressed="${isActive ? 'true' : 'false'}"
            title="${escapeHtml(hint)}"
            class="px-2.5 py-1 rounded-lg text-[11px] font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap ${isActive ? 'bg-slate-900 text-amber-300 font-bold' : 'bg-white hover:bg-slate-100 text-slate-600 font-semibold border border-slate-200'}">
            ${escapeHtml(label)}
          </button>
        `;
      })
    ].join('');

    const hintText = !isPrincipal && activeVariant && activeVariant.variantHint
      ? `<p class="text-[11px] text-slate-500 mt-1.5">${escapeHtml(activeVariant.variantHint)}</p>`
      : '';

    return `
      <div id="scenarioVariantsBar_${sIdx}" class="pb-3 border-b border-slate-200/80">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-amber-600"></i>
            <span>Ajustes próximos (±1–2d):</span>
          </span>
          <div class="flex items-center gap-1.5 flex-wrap">
            ${pillsHtml}
          </div>
        </div>
        ${hintText}
      </div>
    `;
  }

  /**
   * Gera o HTML completo do card de cenário:
   * - Linha única limpa exibindo Divisão (ex.: 16+4+10), datas oficiais enxutas e resultado final (sem contagens conflitantes)
   * - Visão expandida sem repetir informações já mostradas no cabeçalho
   */
  function buildScenarioCardHtml(sc, sIdx, isChampion, isRibbonActive, isCompared, theme, badgesHtml, tabsHtml, periodsBodyHtml, isHidden = false, variantsBarHtml = '', variantsCount = 0, isExpanded = false) {
    const isGuided = sIdx === 'guided' || Boolean(sc.isGuidedCustom);
    const sRef = typeof sIdx === 'string' ? `'${sIdx}'` : sIdx;
    const hiddenAttr = `${isHidden ? 'style="display: none;" ' : ''}data-extra-scenario="${(!isGuided && sIdx >= 5) ? 'true' : 'false'}"`;

    const rankBadgeHtml = isGuided
      ? `<span class="font-mono font-bold text-[11px] px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 whitespace-nowrap shrink-0">SEU ROTEIRO</span>`
      : `<span class="w-6 h-6 rounded-md font-mono font-bold text-[11px] flex items-center justify-center shrink-0 ${(isChampion || sIdx === 0) ? 'bg-amber-400 text-slate-950' : 'bg-slate-100 text-slate-700'}">${String(sIdx + 1).padStart(2, '0')}</span>`;

    const splitDisplay = (sc.split || []).join('+');

    // Datas oficiais em linha única limpa (sem repetir totais por trecho que confundem a leitura)
    const flightLegsHtml = sc.periods.map((p, idx) => {
      const range = `${formatDate(p.startDate).slice(0, 5)}–${formatDate(p.endDate).slice(0, 5)}`;
      const isLast = idx === sc.periods.length - 1;
      return `
        <span class="font-mono tabular-nums font-medium text-slate-700 whitespace-nowrap">${range}</span>
        ${!isLast ? '<span class="text-slate-300 font-semibold select-none" aria-hidden="true">→</span>' : ''}
      `;
    }).join('');

    const workSavedVal = typeof sc.workingDaysSaved === 'number'
      ? sc.workingDaysSaved
      : sc.periods.reduce((acc, p) => acc + (p.workingDaysSaved || 0), 0);

    // Contexto enxuto no corpo expandido (somente dados complementares, sem repetir divisão ou total)
    const cleanThemeText = stripLeadingEmoji(theme && theme.text ? theme.text : '');
    const expandedMetaParts = [];
    if (cleanThemeText) {
      expandedMetaParts.push(`<span class="text-slate-800 font-semibold">${escapeHtml(cleanThemeText)}</span>`);
    }
    if (workSavedVal > 0) {
      expandedMetaParts.push(`<span class="text-slate-600 font-mono tabular-nums">${workSavedVal} dias úteis sem expediente</span>`);
    }
    if (sc.totalWasted === 0) {
      expandedMetaParts.push(`<span class="text-emerald-700 font-semibold">Todas as etapas terminam em dia útil</span>`);
    }
    if (variantsCount > 0) {
      expandedMetaParts.push(`<span class="text-amber-700 font-semibold">+${variantsCount} ${variantsCount === 1 ? 'ajuste próximo' : 'ajustes próximos'}</span>`);
    }

    const categoryKey = (sc.category || '').toLowerCase();
    const splitKey = splitDisplay;
    const partitionKey = (sc.partition || []).join('+');

    const cardSurfaceClass = isRibbonActive
      ? 'scroll-mt-16 bg-white rounded-2xl border-2 border-amber-400 shadow-sm ring-2 ring-amber-400/20 transition-all duration-200 overflow-hidden'
      : 'scroll-mt-16 bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 hover:shadow-sm transition-all duration-200 overflow-hidden';

    return `
      <div id="scenarioCard_${sIdx}" ${hiddenAttr}
        data-category="${categoryKey}"
        data-split="${splitKey}"
        data-partition="${partitionKey}"
        data-wasted="${sc.totalWasted}"
        data-sidx="${sIdx}"
        class="${cardSurfaceClass}">

        <!-- LINHA ÚNICA DE RESULTADO (DIVISÃO + DATAS + GANHO TOTAL) -->
        <div onclick="window.OtimizaApp.toggleScenario(${sRef})" class="px-4 py-3 cursor-pointer flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 lg:gap-3 select-none hover:bg-slate-50/70 transition-colors">

          <!-- ESQUERDA + CENTRO: POSIÇÃO, DIVISÃO, DESTAQUE E DATAS -->
          <div class="flex flex-wrap lg:flex-nowrap items-center gap-x-2.5 gap-y-1.5 flex-1 min-w-0">
            <div class="flex items-center gap-2 shrink-0">
              ${rankBadgeHtml}
              <span class="font-mono font-bold text-xs text-slate-900 bg-slate-100 border border-slate-200/80 px-2 py-0.5 rounded-md whitespace-nowrap" title="Divisão dos dias oficiais de férias">${splitDisplay}</span>
              ${badgesHtml}
            </div>
            <div class="flex items-center gap-x-1.5 gap-y-1 flex-wrap text-xs sm:text-[13px] leading-tight min-w-0">
              ${flightLegsHtml}
            </div>
          </div>

          <!-- DIREITA: TOTAL DE DIAS LIVRES + AÇÕES COMPACTAS -->
          <div class="flex items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 lg:border-l border-slate-100 lg:pl-4 shrink-0">
            <div class="flex items-baseline gap-2 whitespace-nowrap">
              <span class="inline-flex items-baseline gap-1">
                <span class="text-lg sm:text-xl font-black font-mono tabular-nums text-slate-950 leading-none">${sc.totalOff}</span>
                <span class="text-[11px] font-semibold text-slate-500">dias livres</span>
              </span>
              <span class="text-[11px] font-mono tabular-nums font-bold text-emerald-700">+${sc.extraGain}d ganho</span>
            </div>

            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button"
                onclick="event.stopPropagation(); window.OtimizaApp.openCalendarModal(${sRef})"
                title="Ver todos os calendários ampliados"
                aria-label="Ver calendários ampliados deste roteiro"
                class="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-300 text-slate-600 hover:text-slate-950 flex items-center justify-center transition-colors cursor-pointer shrink-0">
                <i data-lucide="calendar-days" class="w-4 h-4"></i>
              </button>

              ${!isGuided ? `
                <button type="button"
                  id="btnCompare_${sIdx}"
                  onclick="event.stopPropagation(); window.OtimizaApp.toggleCompareScenario(${sIdx})"
                  aria-pressed="${isCompared ? 'true' : 'false'}"
                  aria-label="${isCompared ? 'Remover Opção ' + (sIdx + 1) + ' da comparação' : 'Adicionar Opção ' + (sIdx + 1) + ' à comparação'}"
                  class="px-2.5 h-8 rounded-lg border ${isCompared ? 'border-amber-500 bg-amber-400 text-slate-950 font-bold' : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 font-semibold'} text-xs transition-colors flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap">
                  <i data-lucide="${isCompared ? 'check' : 'plus'}" class="w-3.5 h-3.5 ${isCompared ? 'text-slate-950' : 'text-slate-400'}"></i>
                  <span class="hidden sm:inline">${isCompared ? 'Comparando' : 'Comparar'}</span>
                </button>
              ` : ''}

              <button type="button"
                id="scenarioToggleBtn_${sIdx}"
                aria-expanded="${isExpanded ? 'true' : 'false'}"
                aria-controls="scenarioBody_${sIdx}"
                aria-label="${isExpanded ? 'Recolher detalhes do cenário' : 'Expandir detalhes do cenário'}"
                class="w-8 h-8 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0">
                <i data-lucide="chevron-down" id="scenarioBtnIcon_${sIdx}" class="w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}"></i>
              </button>
            </div>
          </div>
        </div>

        <!-- DETALHE EXPANDIDO (CONTEXTO COMPLEMENTAR -> AJUSTES -> ETAPAS COM MINI-CALENDÁRIO -> AÇÕES) -->
        <div id="scenarioBody_${sIdx}" class="${isExpanded ? '' : 'hidden'} border-t border-slate-200 p-4 sm:p-5 space-y-3.5 bg-slate-50/70">
          ${expandedMetaParts.length > 0 ? `
            <div class="flex items-center gap-2 flex-wrap pb-2.5 border-b border-slate-200/80 text-xs">
              ${expandedMetaParts.join('<span class="text-slate-300" aria-hidden="true">·</span>')}
            </div>
          ` : ''}

          ${variantsBarHtml}
          ${tabsHtml}
          ${periodsBodyHtml}

          <!-- AÇÕES DO ROTEIRO -->
          <div class="pt-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 border-t border-slate-200">
            <button type="button"
              onclick="event.stopPropagation(); window.OtimizaApp.openCalendarModal(${sRef})"
              class="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-300 text-slate-800 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer">
              <i data-lucide="calendar-days" class="w-3.5 h-3.5 text-amber-600"></i>
              <span>Ver Todos os Calendários</span>
            </button>

            <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button type="button"
                onclick="window.OtimizaApp.copyScenarioSummary(${sRef}, this)"
                class="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer">
                <i data-lucide="copy" class="w-3.5 h-3.5 text-slate-500"></i>
                <span>Copiar SEI / WhatsApp</span>
              </button>
              <button type="button"
                onclick="window.OtimizaApp.downloadScenarioICS(${sRef})"
                class="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer">
                <i data-lucide="calendar-plus" class="w-3.5 h-3.5 text-slate-500"></i>
                <span>Baixar .ICS</span>
              </button>
              <button type="button"
                onclick="event.stopPropagation(); window.OtimizaApp.openBoardingPassModal(${sRef})"
                class="px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer">
                <i data-lucide="file-text" class="w-3.5 h-3.5 text-amber-400"></i>
                <span>Resumo / Imprimir</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Gera uma tabela corporativa HTML rica pronta para colar no SEI-UFBA, Word, Outlook ou Gmail
   */
  function generateScenarioTableHtml(sc, selectedYear) {
    if (!sc || !sc.periods) return '';

    let rowsHtml = '';
    sc.periods.forEach((p, idx) => {
      const returnDow = DAYS_NAME[p.returnDate.getDay()];
      rowsHtml += `
        <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
          <td style="padding: 8px 12px; text-align: center; border: 1px solid #cbd5e1; font-weight: bold; font-family: monospace;">${String(idx + 1).padStart(2, '0')}</td>
          <td style="padding: 8px 12px; border: 1px solid #cbd5e1; font-family: monospace; font-weight: bold; color: #0f172a;">${formatDate(p.startDate)} a ${formatDate(p.endDate)}</td>
          <td style="padding: 8px 12px; text-align: center; border: 1px solid #cbd5e1; font-weight: bold;">${p.length}d</td>
          <td style="padding: 8px 12px; border: 1px solid #cbd5e1; color: #047857; font-weight: bold;">${formatDate(p.returnDate)} (${returnDow})</td>
          <td style="padding: 8px 12px; text-align: center; border: 1px solid #cbd5e1; color: #047857; font-weight: bold;">${p.totalOff}d livres</td>
        </tr>
      `;
    });

    const compText = sc.compensationDays > 0 ? `<p style="font-size: 11px; color: #0284c7; font-family: sans-serif; margin: 4px 0 0 0;">* Inclui ${sc.compensationDays} dia(s) de banco de horas/compensação.</p>` : '';

    return `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a;">
        <h4 style="margin: 0 0 6px 0; font-size: 14px; font-weight: bold; color: #0f172a;">Planejamento de Férias • Exercício ${selectedYear}</h4>
        <p style="margin: 0 0 10px 0; font-size: 12px; color: #475569;">Cota Oficial: <strong>${sc.vacationDays} dias</strong> | Descanso Real Contínuo: <strong style="color: #047857;">${sc.totalOff} dias livres</strong> (+${sc.extraGain}d de ganho real)</p>
        <table style="border-collapse: collapse; width: 100%; max-width: 640px; font-size: 12px; border: 1px solid #cbd5e1;">
          <thead>
            <tr style="background-color: #0f172a; color: #ffffff;">
              <th style="padding: 8px 12px; text-align: center; border: 1px solid #cbd5e1; font-weight: bold; width: 50px;">Etapa</th>
              <th style="padding: 8px 12px; text-align: left; border: 1px solid #cbd5e1; font-weight: bold;">Período Oficial de Férias (Lei 8.112/90)</th>
              <th style="padding: 8px 12px; text-align: center; border: 1px solid #cbd5e1; font-weight: bold; width: 60px;">Dias</th>
              <th style="padding: 8px 12px; text-align: left; border: 1px solid #cbd5e1; font-weight: bold;">Retorno ao Trabalho</th>
              <th style="padding: 8px 12px; text-align: center; border: 1px solid #cbd5e1; font-weight: bold; width: 85px;">Descanso</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
          <tfoot>
            <tr style="background-color: #f1f5f9; font-weight: bold;">
              <td colspan="2" style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">Total do Planejamento</td>
              <td style="padding: 8px 12px; text-align: center; border: 1px solid #cbd5e1;">${sc.vacationDays}d</td>
              <td colspan="2" style="padding: 8px 12px; text-align: right; border: 1px solid #cbd5e1; color: #047857;">${sc.totalOff} dias livres (${sc.extraGain >= 0 ? '+' : ''}${sc.extraGain}d de ganho)</td>
            </tr>
          </tfoot>
        </table>
        ${compText}
        <p style="font-size: 10px; color: #94a3b8; margin: 6px 0 0 0;">Gerado pelo Otimiza Férias (UFBA) • Regime Estatutário Lei 8.112/1990</p>
      </div>
    `;
  }

  /**
   * Gera a barra recolhível compacta "Melhores Janelas de Emenda" exibida ACIMA dos cenários.
   * Começa recolhida para não empurrar os resultados, mas já exibe prévia compacta das principais janelas.
   */
  function buildBestWindowsCardHtml(windows, periodLabel) {
    if (!Array.isArray(windows) || windows.length === 0) return '';

    const inlineSummaryHtml = windows.map((w) => {
      const shortTitle = (w.title || '').split('+')[0].trim();
      return `<span class="inline-flex items-center gap-1 whitespace-nowrap"><span class="font-semibold text-slate-700">${escapeHtml(shortTitle || w.monthLabel)}</span><span class="font-mono tabular-nums font-bold text-emerald-700">+${w.primary.extraGain}d</span></span>`;
    }).join('<span class="text-slate-300 select-none" aria-hidden="true">·</span>');

    const cardsHtml = windows.map((w, idx) => {
      const p = w.primary;
      const pRange = `${formatDate(p.startDate).slice(0, 5)} a ${formatDate(p.endDate).slice(0, 5)}`;
      const secHtml = w.secondary
        ? `<div class="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>Ou <strong class="font-mono tabular-nums text-slate-800">${w.secondary.markDays}d → ${w.secondary.totalOff}d</strong></span>
            <span class="font-mono text-[10px] tabular-nums">${formatDate(w.secondary.startDate).slice(0, 5)}–${formatDate(w.secondary.endDate).slice(0, 5)}</span>
          </div>`
        : '';

      return `
        <div class="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3 flex flex-col justify-between">
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500 font-mono">${escapeHtml(w.monthLabel)}</span>
              <span class="text-[11px] font-bold font-mono tabular-nums ${idx === 0 ? 'text-amber-700' : 'text-emerald-700'}">+${p.extraGain}d extras</span>
            </div>
            <h5 class="text-xs font-bold text-slate-900 leading-snug">${escapeHtml(w.title)}</h5>
            <div class="pt-0.5">
              <span class="text-sm font-black font-mono tabular-nums text-slate-950">${p.markDays}d → ${p.totalOff}d livres</span>
            </div>
            <p class="text-[11px] text-slate-500 font-mono tabular-nums">Marcar: ${pRange}</p>
          </div>
          ${secHtml}
        </div>
      `;
    }).join('');

    return `
      <div id="bestWindowsCard" class="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
        <button type="button"
          id="bestWindowsToggleBtn"
          aria-expanded="false"
          aria-controls="bestWindowsBody"
          onclick="window.OtimizaApp && window.OtimizaApp.toggleBestWindowsCard ? window.OtimizaApp.toggleBestWindowsCard() : null"
          class="w-full px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2 text-left hover:bg-slate-50/80 transition-colors cursor-pointer">
          <div class="flex items-center gap-2.5 min-w-0 flex-wrap">
            <span class="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 shrink-0">
              <i data-lucide="compass" class="w-3.5 h-3.5 text-amber-600"></i>
              <span>Melhores Janelas de Emenda · ${escapeHtml(periodLabel)}</span>
            </span>
            <span class="hidden sm:inline text-slate-300" aria-hidden="true">|</span>
            <div class="flex items-center gap-2 flex-wrap text-xs">
              ${inlineSummaryHtml}
            </div>
          </div>
          <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 shrink-0 whitespace-nowrap self-end md:self-auto">
            <span id="bestWindowsToggleText">Ver detalhes</span>
            <i data-lucide="chevron-down" id="bestWindowsToggleIcon" class="w-3.5 h-3.5 transition-transform duration-200"></i>
          </span>
        </button>

        <div id="bestWindowsBody" class="hidden px-4 pb-4 pt-2 border-t border-slate-100 space-y-2.5">
          <p class="text-[11px] text-slate-500">Blocos isolados de feriados onde poucos dias marcados geram o maior ganho real — os cenários abaixo combinam essas janelas conforme sua cota.</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            ${cardsHtml}
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Gera a interface do modo "Montar por Etapas" (Fix-and-Optimize com Lookahead Exato).
   * Visual limpo, alinhado ao estilo buscador de passagens, com foco na escolha passo a passo.
   */
  function buildGuidedPlannerHtml(params) {
    const {
      totalDays,
      splitCount,
      lockedPeriods = [],
      stepData = null,
      monthFilter = 'all',
      durationFilter = 'all',
      compensationDays = 0,
      distributeThroughoutYear = false,
      periodLabel = '',
      finalScenario = null,
      finalScenarioCardHtml = ''
    } = params || {};

    const currentStep = lockedPeriods.length;
    const isComplete = Boolean(finalScenario) && currentStep >= splitCount;
    const usedDays = lockedPeriods.reduce((acc, p) => acc + p.length, 0);
    const remainingDays = Math.max(0, totalDays - usedDays);
    const remainingStages = Math.max(0, splitCount - currentStep);

    const stepperItems = [];
    for (let i = 0; i < splitCount; i++) {
      const locked = lockedPeriods[i];
      const isActive = !isComplete && i === currentStep;
      if (locked) {
        const range = `${formatDate(locked.startDate).slice(0, 5)}–${formatDate(locked.endDate).slice(0, 5)}`;
        stepperItems.push(`
          <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-5 h-5 rounded-md bg-emerald-600 text-white font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                <i data-lucide="check" class="w-3 h-3 text-white"></i>
              </span>
              <div class="min-w-0">
                <span class="text-[10px] font-bold text-emerald-800 block leading-tight">Escolha ${i + 1} · ${locked.length}d</span>
                <span class="text-xs font-mono font-bold text-slate-900 truncate block">${range} <span class="text-emerald-700">(${locked.totalOff}d)</span></span>
              </div>
            </div>
            <button type="button" onclick="window.OtimizaApp.undoGuidedStep(${i})"
              class="px-2 py-1 rounded-lg bg-white hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-[10px] font-bold transition-colors cursor-pointer shrink-0">
              Trocar
            </button>
          </div>
        `);
      } else if (isActive) {
        stepperItems.push(`
          <div class="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-900 text-white border border-slate-900">
            <span class="w-5 h-5 rounded-md bg-amber-400 text-slate-950 font-mono font-black text-[10px] flex items-center justify-center shrink-0">${i + 1}</span>
            <div>
              <span class="text-[10px] font-bold text-amber-300 block leading-tight">Escolha ${i + 1} de ${splitCount}</span>
              <span class="text-xs font-semibold text-white block">${remainingStages === 1 ? `Definir últimos ${remainingDays}d` : 'Selecionando agora'}</span>
            </div>
          </div>
        `);
      } else {
        stepperItems.push(`
          <div class="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50 text-slate-500 border border-slate-200">
            <span class="w-5 h-5 rounded-md bg-slate-200 text-slate-600 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">${i + 1}</span>
            <div>
              <span class="text-[10px] font-semibold text-slate-400 block leading-tight">Escolha ${i + 1} de ${splitCount}</span>
              <span class="text-xs text-slate-500 block">Recalculada após anterior</span>
            </div>
          </div>
        `);
      }
    }

    const stepperGridClass = splitCount === 1
      ? 'grid grid-cols-1 gap-2'
      : (splitCount === 2 ? 'grid grid-cols-1 sm:grid-cols-2 gap-2' : 'grid grid-cols-1 md:grid-cols-3 gap-2');

    const headerCardHtml = `
      <div id="guidedPlannerHeader" class="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-3.5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h4 class="text-sm sm:text-base font-black text-slate-900 tracking-tight">Montar Férias por Etapas · ${periodLabel}</h4>
            <p class="text-xs text-slate-500 mt-0.5">
              ${isComplete
                ? `Roteiro finalizado com ${totalDays} dias oficiais em ${splitCount} ${splitCount === 1 ? 'etapa' : 'etapas'} (ordenadas automaticamente).`
                : 'Escolha qualquer período primeiro — cada opção já calcula o teto exato de descanso possível no restante do ano.'
              }
            </p>
          </div>
          <div class="flex items-center gap-2 self-start sm:self-auto shrink-0">
            ${!isComplete ? `
              <span class="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                Restam ${remainingDays}d em ${remainingStages} ${remainingStages === 1 ? 'etapa' : 'etapas'}
              </span>
            ` : ''}
            ${lockedPeriods.length > 0 ? `
              <button type="button" onclick="window.OtimizaApp.resetGuidedPlanner()"
                class="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors">
                <i data-lucide="rotate-ccw" class="w-3.5 h-3.5 text-slate-500"></i>
                <span>Recomeçar</span>
              </button>
            ` : ''}
          </div>
        </div>

        <div class="${stepperGridClass}">
          ${stepperItems.join('')}
        </div>

        ${(distributeThroughoutYear || compensationDays > 0) ? `
          <div class="flex items-center gap-3 flex-wrap text-[11px] font-medium text-slate-500">
            ${distributeThroughoutYear ? `<span class="text-teal-700 font-semibold">Espaçamento ativo (≥ ${splitCount === 2 ? 75 : 60}d entre etapas)</span>` : ''}
            ${distributeThroughoutYear && compensationDays > 0 ? '<span class="text-slate-300" aria-hidden="true">·</span>' : ''}
            ${compensationDays > 0 ? `<span class="text-sky-800 font-semibold">+${compensationDays}d de Banco de Horas alocado ao concluir</span>` : ''}
          </div>
        ` : ''}
      </div>
    `;

    if (isComplete && finalScenarioCardHtml) {
      return `
        <div id="guidedPlannerRoot" class="space-y-3.5">
          ${headerCardHtml}
          <div class="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 flex items-center gap-2 text-xs text-emerald-900 font-semibold">
            <i data-lucide="check-circle-2" class="w-4 h-4 text-emerald-600 shrink-0"></i>
            <span>Plano validado sem sobreposições: <strong class="font-mono">${finalScenario.totalOff} dias livres</strong> (${finalScenario.workingDaysSaved} dias úteis sem expediente). Clique em "Trocar" acima para testar outra combinação.</span>
          </div>
          ${finalScenarioCardHtml}
        </div>
      `;
    }

    const monthPills = [
      { key: 'all', label: 'Melhores do Ano' },
      { key: 'jan_mar', label: 'Jan–Mar' },
      { key: 'abr_jun', label: 'Abr–Jun' },
      { key: 'jul_set', label: 'Jul–Set' },
      { key: 'out_dez', label: 'Out–Dez' }
    ];

    const durationPills = [
      { key: 'all', label: 'Qualquer duração' },
      { key: 'short', label: 'Curta (1–5d)' },
      { key: 'medium', label: 'Média (6–12d)' },
      { key: 'long', label: 'Longa (13d+)' }
    ];

    const filtersBarHtml = `
      <div class="bg-white rounded-2xl border border-slate-200/90 px-3 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div class="flex items-center gap-1 overflow-x-auto custom-scrollbar">
          <span class="text-[11px] font-semibold text-slate-400 pr-1 shrink-0">Época:</span>
          ${monthPills.map(mp => {
            const active = monthFilter === mp.key;
            return `
              <button type="button" onclick="window.OtimizaApp.setGuidedMonthFilter('${mp.key}')"
                aria-pressed="${active ? 'true' : 'false'}"
                class="px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap ${active ? 'bg-slate-900 text-white font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-semibold'}">
                ${mp.label}
              </button>
            `;
          }).join('')}
        </div>
        ${remainingStages >= 2 ? `
          <div class="flex items-center gap-1 overflow-x-auto custom-scrollbar">
            <span class="text-[11px] font-semibold text-slate-400 pr-1 shrink-0">Tamanho:</span>
            ${durationPills.map(dp => {
              const active = durationFilter === dp.key;
              return `
                <button type="button" onclick="window.OtimizaApp.setGuidedDurationFilter('${dp.key}')"
                  aria-pressed="${active ? 'true' : 'false'}"
                  class="px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap ${active ? 'bg-slate-900 text-white font-bold' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-semibold'}">
                  ${dp.label}
                </button>
              `;
            }).join('')}
          </div>
        ` : `
          <span class="text-[11px] font-mono font-semibold text-slate-500 px-1">Última etapa fixa em ${remainingDays} dias oficiais</span>
        `}
      </div>
    `;

    const opts = (stepData && Array.isArray(stepData.options)) ? stepData.options : [];
    let optionsGridHtml = '';
    if (opts.length === 0) {
      optionsGridHtml = `
        <div class="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center space-y-3">
          <i data-lucide="calendar-x" class="w-6 h-6 text-amber-600 mx-auto"></i>
          <div class="space-y-1">
            <h5 class="font-bold text-slate-900 text-sm">Nenhuma etapa compatível neste filtro</h5>
            <p class="text-xs text-slate-500 max-w-md mx-auto">Volte o filtro para "Melhores do Ano" ou ajuste o espaçamento e as datas bloqueadas.</p>
          </div>
          ${(monthFilter !== 'all' || durationFilter !== 'all') ? `
            <button type="button" onclick="window.OtimizaApp.setGuidedMonthFilter('all'); window.OtimizaApp.setGuidedDurationFilter('all')"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer">
              <i data-lucide="rotate-ccw" class="w-3.5 h-3.5 text-amber-400"></i>
              <span>Ver todas as opções desta etapa</span>
            </button>
          ` : ''}
        </div>
      `;
    } else {
      const rows = opts.map((opt, idx) => {
        const p = opt.period;
        const badgeClass = opt.isOptimalCeiling
          ? 'text-amber-800 bg-amber-100/90'
          : (opt.badge === 'Férias de Julho'
            ? 'text-sky-800 bg-sky-50'
            : (opt.badge === 'Fim de Ano'
              ? 'text-purple-900 bg-purple-50'
              : 'text-emerald-800 bg-emerald-50'));

        const completionPreviewHtml = (Array.isArray(opt.bestCompletion) && opt.bestCompletion.length > 0)
          ? `<div class="text-[11px] text-slate-500 truncate">
              <span>Melhor complemento:</span>
              <span class="font-mono font-semibold text-slate-700 ml-1">${opt.bestCompletion.map(cp => `${formatDate(cp.startDate).slice(0, 5)}–${formatDate(cp.endDate).slice(0, 5)} (${cp.length}d)`).join(' + ')}</span>
            </div>`
          : '';

        const compHint = (compensationDays > 0 && !opt.compIncludedInCeiling)
          ? ' <span class="text-[10px] font-semibold text-sky-700">+banco</span>'
          : '';

        return `
          <div id="guidedOption_${idx}" class="bg-white rounded-2xl border ${idx === 0 && opt.isOptimalCeiling ? 'border-amber-400 ring-1 ring-amber-400/20' : 'border-slate-200/90 hover:border-slate-300'} px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors">
            <div class="space-y-1 flex-1 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-xs font-mono font-bold text-slate-900">${opt.monthLabel}</span>
                <span class="text-slate-300" aria-hidden="true">·</span>
                <span class="text-sm font-bold text-slate-900">${opt.holidayLabel}</span>
                <span class="px-2 py-0.5 rounded-md text-[11px] font-bold ${badgeClass}">${opt.badge}</span>
              </div>
              <div class="flex items-center gap-2 flex-wrap text-xs text-slate-600">
                <span class="font-mono tabular-nums font-bold text-slate-900">${formatDate(p.startDate)} a ${formatDate(p.endDate)}</span>
                <span class="text-slate-300" aria-hidden="true">·</span>
                <span class="font-mono tabular-nums text-emerald-700 font-semibold">${p.length}d férias → ${p.totalOff}d livres</span>
                <span class="text-slate-300" aria-hidden="true">·</span>
                <span>Volta <strong class="font-mono text-slate-800">${formatDate(p.returnDate).slice(0, 5)} (${DAYS_NAME[p.returnDate.getDay()]})</strong></span>
              </div>
              ${completionPreviewHtml}
            </div>

            <div class="flex items-center justify-between md:justify-end gap-3.5 pt-2.5 md:pt-0 border-t md:border-t-0 md:border-l border-slate-100 md:pl-4 shrink-0">
              <div class="text-left md:text-right">
                <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">${remainingStages === 1 ? 'Total final' : 'Teto do ano'}</span>
                <span class="text-lg font-black font-mono tabular-nums text-slate-950 leading-none">${opt.maxAchievableTotalOff}d${compHint}</span>
              </div>
              <button type="button" onclick="window.OtimizaApp.selectGuidedStepOption(${idx})"
                class="px-3.5 py-2 rounded-xl ${idx === 0 && opt.isOptimalCeiling ? 'bg-slate-950 hover:bg-slate-800 text-amber-300 font-bold' : 'bg-slate-900 hover:bg-slate-800 text-white font-semibold'} text-xs transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap">
                <span>${remainingStages === 1 ? 'Concluir' : 'Escolher'}</span>
                <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
        `;
      }).join('');

      optionsGridHtml = `
        <div class="space-y-2.5">
          ${rows}
        </div>
      `;
    }

    return `
      <div id="guidedPlannerRoot" class="space-y-3.5">
        ${headerCardHtml}
        ${filtersBarHtml}
        ${optionsGridHtml}
      </div>
    `;
  }

  return {
    buildBadgesHtml,
    buildPeriodHtml,
    buildVariantsBarHtml,
    buildScenarioCardHtml,
    buildBestWindowsCardHtml,
    buildGuidedPlannerHtml,
    generateScenarioTableHtml
  };
});

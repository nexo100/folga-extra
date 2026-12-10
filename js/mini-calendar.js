/**
 * mini-calendar.js - Renderizador Visual da Grade 7xN do Mês (Design System Elevado)
 * Responsabilidade única:
 * - Grade mensal 7xN com contraste aprimorado e tipografia limpa
 * - Destaques visuais elegantes (Design System Oficial):
 *   - Slate-900 (Preenchimento Escuro Único): Férias Regulamentares
 *   - Borda Âmbar-400: Feriado Oficial (Nacional, Estadual ou Municipal)
 *   - Borda Azul-400: Ponto Facultativo / Recesso MGI / Pontes
 *   - Borda Índigo-400: Repouso Semanal (Sábado e Domingo)
 *   - Fundo Esmeralda-600: 1º Dia Útil de Retorno ao Trabalho
 * - Zero dependência de DOM / HTML
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const holidays = require('./holidays.js');
    module.exports = factory(holidays);
  } else {
    root.MiniCalendarEngine = factory(root.HolidaysEngine);
  }
})(typeof self !== 'undefined' ? self : this, function (HolidaysEngine) {
  'use strict';

  const { formatISODate, isFacultativoHoliday } = HolidaysEngine;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getHolidayCategory(hInfo) {
    if (!hInfo) return 'feriado';
    if (typeof isFacultativoHoliday === 'function') {
      return isFacultativoHoliday(hInfo) ? 'facultativo' : 'feriado';
    }
    const type = (hInfo.type || '').toLowerCase();
    const name = (hInfo.name || '').toLowerCase();
    if (
      type === 'recesso' ||
      type === 'vespera' ||
      type === 'ponte' ||
      type === 'servidor' ||
      name.includes('facultativo') ||
      name.includes('recesso') ||
      name.includes('ponte') ||
      name.includes('véspera') ||
      name.includes('vespera')
    ) {
      return 'facultativo';
    }
    return 'feriado';
  }

  function renderMiniCalendarLegend() {
    return `
      <div class="flex items-center gap-3 text-[11px] text-slate-600 flex-wrap font-medium">
        <span class="flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-md bg-slate-900 border-[3px] border-slate-700 inline-block"></span> Férias</span>
        <span class="flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-md bg-slate-900 border-[3px] border-amber-400 inline-block"></span> Feriado</span>
        <span class="flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-md bg-slate-900 border-[3px] border-blue-400 inline-block"></span> Ponto Facultativo</span>
        <span class="flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-md bg-slate-900 border-[3px] border-indigo-400 inline-block"></span> Fim de Semana</span>
        <span class="flex items-center gap-1.5"><span class="w-3.5 h-3.5 rounded-md bg-emerald-600 border-[3px] border-emerald-500 inline-block"></span> Retorno ao Trabalho</span>
      </div>
    `;
  }

  function renderMiniCalendar(p, optimizer, options = {}) {
    const hideLegend = Boolean(options && options.hideLegend);
    const compact = Boolean(options && options.compact);
    const startMonth = p.effectiveStart.getMonth();
    const startYear = p.effectiveStart.getFullYear();
    const endMonth = p.returnDate.getMonth();
    const endYear = p.returnDate.getFullYear();

    const months = [];
    let curY = startYear;
    let curM = startMonth;
    while (curY < endYear || (curY === endYear && curM <= endMonth)) {
      months.push({ month: curM, year: curY });
      curM++;
      if (curM > 11) {
        curM = 0;
        curY++;
      }
    }

    const MONTH_NAMES = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const DOW_HEADERS = compact
      ? ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
      : ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

    const gridClass = compact
      ? `grid grid-cols-1 ${months.length > 1 ? 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2' : ''} gap-2`
      : `grid grid-cols-1 ${months.length > 1 ? 'md:grid-cols-2' : ''} gap-3 pt-1`;

    let html = `<div class="${gridClass}">`;

    months.forEach(({ month, year }) => {
      const firstDayIndex = new Date(year, month, 1).getDay();
      const daysInMonth = new Date(year, month + 1, 0).getDate();

      if (compact) {
        html += `
          <div class="bg-white border border-slate-200/80 rounded-lg p-2">
            <div class="flex items-center justify-between pb-1 mb-1 border-b border-slate-100">
              <span class="text-[10px] font-bold text-slate-800">${MONTH_SHORT[month]} ${year}</span>
            </div>
            <div class="grid grid-cols-7 gap-0.5 text-center text-[8px] font-bold text-slate-400 mb-0.5">
              ${DOW_HEADERS.map(d => `<div>${d}</div>`).join('')}
            </div>
            <div class="grid grid-cols-7 gap-0.5 text-center text-[9px] leading-tight font-mono tabular-nums">
        `;
      } else {
        html += `
          <div class="bg-white border border-slate-200 rounded-xl p-3 sm:p-3.5">
            <div class="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
              <span class="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <i data-lucide="calendar" class="w-3.5 h-3.5 text-amber-600"></i> ${MONTH_NAMES[month]} ${year}
              </span>
            </div>
            <div class="grid grid-cols-7 gap-1 text-center text-[9px] font-bold text-slate-400 mb-1.5">
              ${DOW_HEADERS.map(d => `<div>${d}</div>`).join('')}
            </div>
            <div class="grid grid-cols-7 gap-1 text-center text-[11px] font-mono tabular-nums">
        `;
      }

      for (let b = 0; b < firstDayIndex; b++) {
        html += `<div class="${compact ? 'py-0.5' : 'py-1'}"></div>`;
      }

      for (let day = 1; day <= daysInMonth; day++) {
        const curDate = new Date(year, month, day);
        const iso = formatISODate(curDate);
        const isReturn = formatISODate(p.returnDate) === iso;
        const isOffPeriod = curDate >= p.effectiveStart && curDate < p.returnDate;
        const isHoliday = optimizer.isHoliday(curDate);
        const isWeekend = !optimizer.isWorkingDay(curDate);
        const hInfo = isHoliday ? optimizer.getHolidayInfo(curDate) : null;
        const holCat = hInfo ? getHolidayCategory(hInfo) : null;

        const borderW = compact ? 'border-2' : 'border-[3px]';
        let cellStyle = compact
          ? 'py-0.5 rounded transition-all font-semibold select-none '
          : 'py-1 rounded-lg transition-all font-semibold select-none ';
        let tooltip = `${String(day).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}/${year}`;

        if (isReturn) {
          cellStyle += `bg-emerald-600 text-white font-black ${borderW} border-emerald-500`;
          tooltip += ' • Retorno ao Trabalho';
        } else if (isOffPeriod) {
          cellStyle += 'bg-slate-900 text-white font-bold ';
          if (isHoliday) {
            if (holCat === 'facultativo') {
              cellStyle += `${borderW} border-blue-400${compact ? '' : ' ring-1 ring-blue-300/50'}`;
              tooltip += ` • Férias (Ponto Facultativo: ${hInfo.name || 'Ponto Facultativo'})${isWeekend ? ' • Fim de Semana' : ''}`;
            } else {
              cellStyle += `${borderW} border-amber-400${compact ? '' : ' ring-1 ring-amber-400/50'}`;
              tooltip += ` • Férias (Feriado: ${hInfo.name || 'Feriado'})${isWeekend ? ' • Fim de Semana' : ''}`;
            }
          } else if (isWeekend) {
            cellStyle += `${borderW} border-indigo-400${compact ? '' : ' ring-1 ring-indigo-300/50'}`;
            tooltip += ' • Férias (Fim de Semana)';
          } else {
            cellStyle += `${borderW} border-slate-700`;
            tooltip += ' • Férias';
          }
        } else if (isHoliday) {
          if (holCat === 'facultativo') {
            cellStyle += `text-blue-800 font-bold bg-blue-50/70 ${borderW} border-blue-300`;
            tooltip += ` • Ponto Facultativo: ${hInfo ? hInfo.name : 'Ponto Facultativo'}`;
          } else {
            cellStyle += `text-amber-800 font-bold bg-amber-50/70 ${borderW} border-amber-300`;
            tooltip += ` • Feriado: ${hInfo ? hInfo.name : 'Feriado'}`;
          }
        } else {
          cellStyle += isWeekend
            ? `text-slate-300 font-normal ${borderW} border-transparent`
            : `text-slate-600 ${compact ? '' : 'hover:bg-slate-100 '}${borderW} border-transparent`;
        }

        html += `<div class="${cellStyle}" title="${escapeHtml(tooltip)}">${day}</div>`;
      }

      html += `
          </div>
        </div>
      `;
    });

    html += `</div>`;

    if (!hideLegend && !compact) {
      html += `<div class="pt-2.5">${renderMiniCalendarLegend()}</div>`;
    }

    return html;
  }

  return { renderMiniCalendar, renderMiniCalendarLegend };
});

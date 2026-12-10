/**
 * optimizer.js - Motor Matemático Puro de Otimização de Férias
 * Responsabilidade única:
 * - Algoritmo combinatório exato com Programação Dinâmica (DP) sobre TODAS as partições válidas
 * - Otimização multiobjetivo lexicográfica: teto real (totalOff) → dias úteis economizados → desperdício zero
 * - Banco de horas integrado (alocação antes/depois e fracionada entre etapas, respeitando Anti-Fadiga)
 * - Agrupamento por equivalência (Camada A: Jaccard ≥ 80% / mesmas âncoras) em resultados canônicos + micro-variações
 * - Zero dependência de DOM / HTML
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const holidays = require('./holidays.js');
    module.exports = factory(holidays);
  } else {
    root.VacationOptimizerEngine = factory(root.HolidaysEngine);
  }
})(typeof self !== 'undefined' ? self : this, function (HolidaysEngine) {
  'use strict';

  const { addDays, formatDate, formatISODate } = HolidaysEngine;

  function normalizeDate(d) {
    if (!d) return null;
    if (HolidaysEngine && typeof HolidaysEngine.parseDate === 'function') {
      return HolidaysEngine.parseDate(d);
    }
    if (d instanceof Date) return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
    if (typeof d === 'number') {
      const dt = new Date(d);
      return isNaN(dt.getTime()) ? null : new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    }
    if (typeof d === 'string') {
      const trimmed = d.trim();
      if (!trimmed) return null;
      if (trimmed.includes('/')) {
        const parts = trimmed.split(' ')[0].split('/');
        if (parts.length === 3) {
          const [day, mon, yr] = parts.map(Number);
          if (!isNaN(day) && !isNaN(mon) && !isNaN(yr)) {
            const dt = new Date(yr, mon - 1, day);
            if (isNaN(dt.getTime()) || dt.getFullYear() !== yr || dt.getMonth() !== mon - 1 || dt.getDate() !== day) return null;
            return dt;
          }
        }
      }
      if (trimmed.includes('-')) {
        const datePart = trimmed.split('T')[0].split(' ')[0];
        const parts = datePart.split('-');
        if (parts.length === 3) {
          const [yr, mon, day] = parts.map(Number);
          if (!isNaN(yr) && !isNaN(mon) && !isNaN(day)) {
            const dt = new Date(yr, mon - 1, day);
            if (isNaN(dt.getTime()) || dt.getFullYear() !== yr || dt.getMonth() !== mon - 1 || dt.getDate() !== day) return null;
            return dt;
          }
        }
      }
      const dt = new Date(trimmed);
      return isNaN(dt.getTime()) ? null : new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    }
    return null;
  }

  function isJulyStage(p) {
    return p.startDate.getMonth() === 6 || (p.startDate.getMonth() === 5 && p.endDate.getMonth() === 6 && p.endDate.getDate() >= 10);
  }

  function isYearEndStage(p) {
    if (!p || !p.startDate || !p.endDate) return false;
    // Só classifica como Recesso de Fim de Ano quando a parcela realmente toca Natal, Réveillon ou Recesso MGI
    // (impede que parcelas de Novembro / início de Dezembro, como Conceição da Praia, sejam rotuladas como Fim de Ano)
    if (p.startDate.getFullYear() < p.endDate.getFullYear()) return true;
    if (p.returnDate && p.returnDate.getFullYear() > p.startDate.getFullYear()) return true;
    if (p.startDate.getMonth() === 11 && p.startDate.getDate() >= 15) return true;
    if (p.endDate.getMonth() === 11 && p.endDate.getDate() >= 19) return true;
    if (p.returnDate && p.returnDate.getMonth() === 11 && p.returnDate.getDate() >= 22) return true;
    return false;
  }

  const isDecStage = isYearEndStage;

  function computeShapeVector(splitArr, totalDays) {
    if (!Array.isArray(splitArr) || splitArr.length === 0 || !totalDays) return [];
    return splitArr.slice().sort((a, b) => b - a).map(v => v / totalDays);
  }

  function computeShapeDistance(vecA, vecB) {
    if (!vecA || !vecB || vecA.length === 0 || vecA.length !== vecB.length) return 0;
    let diff = 0;
    for (let i = 0; i < vecA.length; i++) diff += Math.abs(vecA[i] - vecB[i]);
    return Math.min(1, 0.5 * diff);
  }

  function isProportionallyBalanced(sc, totalDays, splitCount) {
    if (splitCount <= 1 || !sc || !Array.isArray(sc.periods)) return true;
    const meanLen = totalDays / splitCount;
    const minThreshold = Math.max(2, Math.ceil(meanLen * 0.45));
    return sc.periods.every(p => p.length >= minThreshold);
  }

  function getScenarioMonthKeys(sc) {
    const set = new Set();
    if (!sc || !Array.isArray(sc.periods)) return set;
    for (const p of sc.periods) {
      set.add(`${p.startDate.getFullYear()}-${p.startDate.getMonth()}`);
      set.add(`${p.endDate.getFullYear()}-${p.endDate.getMonth()}`);
    }
    return set;
  }

  function isAprilStage(p) {
    return p.startDate.getMonth() === 3 || (p.startDate.getMonth() === 2 && p.endDate.getMonth() === 3 && p.endDate.getDate() >= 5);
  }

  function getClassicSplitBonus(splitArr) {
    if (!Array.isArray(splitArr) || splitArr.length === 0) return 0;
    const sorted = splitArr.slice().sort((a, b) => b - a).join('+');
    if (sorted === '10+10+10') return 40;
    if (sorted === '15+15') return 40;
    if (sorted === '15+10+5') return 35;
    if (sorted === '20+10') return 30;
    if (sorted === '11+10+9' || sorted === '12+9+9' || sorted === '12+10+8') return 25;
    if (sorted === '20+5+5') return 22;
    const allMultiplesOf5 = splitArr.every(v => v >= 5 && v % 5 === 0);
    if (allMultiplesOf5) return 18;
    const minLen = Math.min(...splitArr);
    const spread = Math.max(...splitArr) - minLen;
    return Math.min(15, minLen * 2) - Math.floor(spread / 8);
  }

  function compareState(aOff, aWork, aWaste, aQual, bOff, bWork, bWaste, bQual) {
    if (aOff !== bOff) return aOff - bOff;
    if (aWork !== bWork) return aWork - bWork;
    if (aWaste !== bWaste) return bWaste - aWaste;
    return aQual - bQual;
  }

  function compareScenarios(a, b) {
    if (Boolean(a.hasPostCinzasTrap) !== Boolean(b.hasPostCinzasTrap)) {
      return a.hasPostCinzasTrap ? 1 : -1;
    }
    if (b.totalOff !== a.totalOff) return b.totalOff - a.totalOff;
    const workA = a.workingDaysSaved || 0;
    const workB = b.workingDaysSaved || 0;
    if (workB !== workA) return workB - workA;
    if (a.totalWasted !== b.totalWasted) return a.totalWasted - b.totalWasted;
    const qualA = a.totalQualityScore || 0;
    const qualB = b.totalQualityScore || 0;
    if (qualB !== qualA) return qualB - qualA;
    return getClassicSplitBonus(b.split) - getClassicSplitBonus(a.split);
  }

  function buildScenarioOffDaySet(sc, baseDate) {
    const set = new Set();
    const baseMs = baseDate.getTime();
    for (const p of sc.periods) {
      const sIdx = Math.round((p.effectiveStart.getTime() - baseMs) / 86400000);
      const eIdx = Math.round((p.returnDate.getTime() - baseMs) / 86400000);
      for (let d = sIdx; d < eIdx; d++) set.add(d);
    }
    return set;
  }

  function computeJaccard(setA, setB) {
    let inter = 0;
    const smaller = setA.size <= setB.size ? setA : setB;
    const larger = setA.size <= setB.size ? setB : setA;
    for (const x of smaller) {
      if (larger.has(x)) inter++;
    }
    const union = setA.size + setB.size - inter;
    return union === 0 ? 1 : inter / union;
  }

  /**
   * Critério estrito de micro-variação ("Ajuste próximo" genuíno):
   * Dois cenários só são agrupados dentro do mesmo card quando representam praticamente
   * o mesmo plano de viagem: alta sobreposição no calendário (Jaccard >= 85%) E, em CADA
   * etapa individual, início, fim e duração variando no máximo ±2 dias.
   * Isso impede que mudanças de 1 ou 2 semanas (ex: 16+4+10 vs 9+4+17) sejam disfarçadas de "ajuste próximo".
   */
  function isTrueMicroVariant(scA, scB, similarity) {
    if (similarity < 0.85) return false;
    if (!scA.periods || !scB.periods || scA.periods.length !== scB.periods.length) return false;
    for (let i = 0; i < scA.periods.length; i++) {
      const pA = scA.periods[i];
      const pB = scB.periods[i];
      const diffStart = Math.abs(Math.round((pA.startDate.getTime() - pB.startDate.getTime()) / 86400000));
      const diffEnd = Math.abs(Math.round((pA.endDate.getTime() - pB.endDate.getTime()) / 86400000));
      const diffLen = Math.abs(pA.length - pB.length);
      if (diffStart > 2 || diffEnd > 2 || diffLen > 2) return false;
    }
    return true;
  }

  /**
   * Assinatura de âncoras sazonais (±3d no início das etapas) usada apenas para evitar
   * excesso de "semana flutuante" nos mesmos 3 feriados dentro do Top 10, sem mesclar
   * planos diferentes dentro do mesmo card.
   */
  function hasSameAnchorStarts(scA, scB) {
    if (!scA.periods || !scB.periods || scA.periods.length !== scB.periods.length) return false;
    for (let i = 0; i < scA.periods.length; i++) {
      const diffDays = Math.abs(Math.round((scA.periods[i].startDate.getTime() - scB.periods[i].startDate.getTime()) / 86400000));
      if (diffDays > 3) return false;
    }
    return true;
  }

  function describeVariantDiff(canonical, variant, similarity) {
    const vSplit = variant.split.join('+');
    const cSplit = canonical.split.join('+');
    const diffOff = variant.totalOff - canonical.totalOff;
    const offTag = diffOff === 0 ? `${variant.totalOff}d` : `${variant.totalOff}d (${diffOff > 0 ? '+' : ''}${diffOff}d)`;

    if (similarity >= 0.999) {
      return {
        label: `${vSplit} (${offTag})`,
        hint: `Mesmos ${variant.totalOff}d livres no calendário • ajuste de ±1–2d entre parcelas (${vSplit})`
      };
    }

    const changes = [];
    if (canonical.periods.length === variant.periods.length) {
      variant.periods.forEach((p, idx) => {
        const cp = canonical.periods[idx];
        const dStart = Math.round((p.startDate.getTime() - cp.startDate.getTime()) / 86400000);
        const dEnd = Math.round((p.endDate.getTime() - cp.endDate.getTime()) / 86400000);
        if (dStart !== 0 || dEnd !== 0) {
          changes.push(`Etapa ${idx + 1}: ${formatDate(p.startDate).slice(0, 5)}–${formatDate(p.endDate).slice(0, 5)}`);
        }
      });
    }

    const hintParts = [];
    if (changes.length > 0) hintParts.push(changes.join(' · '));
    else if (vSplit !== cSplit) hintParts.push(`Ajuste ${vSplit}`);
    if (variant.totalWasted === 0 && canonical.totalWasted > 0) hintParts.push('Desperdício zero');

    return {
      label: `${vSplit} (${offTag})`,
      hint: hintParts.length > 0 ? hintParts.join(' • ') : `Ajuste fino (${Math.round(similarity * 100)}% em comum)`
    };
  }

  class VacationOptimizer {
    constructor(options = {}) {
      this.workingDays = options.workingDays || [false, true, true, true, true, true, false];
      this.profile = options.profile || 'servidor_ufba';
      this.compensationDays = parseInt(options.compensationDays) || 0;
      this.year = parseInt(options.year) || parseInt(options.selectedYear) || new Date().getFullYear();
      this.distributeThroughoutYear = Boolean(options.distributeThroughoutYear);

      // Janela Temporal Customizada (Data Início + Alcance 1 ou 2 anos)
      this.windowStartDate = options.windowStartDate ? normalizeDate(options.windowStartDate) : null;
      this.windowEndDate = options.windowEndDate ? normalizeDate(options.windowEndDate) : null;
      this.windowYears = options.windowYears || (options.windowDuration === 2 || options.windowDuration === '2y' || options.windowDuration === 24 ? 2 : 1);

      // Períodos a Evitar / Excluir da busca
      this.excludedPeriods = [];
      if (Array.isArray(options.excludedPeriods)) {
        options.excludedPeriods.forEach(p => {
          if (!p) return;
          const s = normalizeDate(p.start || p.startDate);
          const e = normalizeDate(p.end || p.endDate);
          if (s && e) {
            this.excludedPeriods.push({
              start: s <= e ? s : e,
              end: s <= e ? e : s
            });
          }
        });
      }

      if (options.holidays && Array.isArray(options.holidays)) {
        this.holidays = options.holidays;
      } else if (HolidaysEngine && typeof HolidaysEngine.generateHolidays === 'function') {
        const sYr = this.windowStartDate ? this.windowStartDate.getFullYear() : this.year;
        const eYr = this.windowEndDate ? this.windowEndDate.getFullYear() : (this.windowStartDate ? sYr + this.windowYears : this.year);
        const yrs = [];
        for (let y = sYr; y <= eYr; y++) yrs.push(y);
        this.holidays = HolidaysEngine.generateHolidays(yrs, {
          location: options.selectedLocation || options.location || 'UFBA_SALVADOR',
          autoBridge: options.autoBridge !== undefined ? options.autoBridge : true,
          carnavalCircuito: options.carnavalCircuito !== undefined ? options.carnavalCircuito : true,
          recessShift: options.recessShift || 'none',
          includeVesperas: options.includeVesperas !== undefined ? options.includeVesperas : true
        });
      } else {
        this.holidays = [];
      }

      // Cache indexado O(1) de feriados e dias de folga para máxima performance
      this._holidayMap = new Map();
      if (Array.isArray(this.holidays)) {
        this.holidays.forEach(h => {
          if (!h || !h.date) return;
          const d = normalizeDate(h.date);
          if (d) {
            const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
            this._holidayMap.set(key, h);
          }
        });
      }
      this._dayOffCache = new Map();
    }

    isPeriodExcluded(period) {
      if (!this.excludedPeriods || this.excludedPeriods.length === 0 || !period) return false;
      const pStart = normalizeDate(period.startDate);
      const pEnd = normalizeDate(period.endDate);
      if (!pStart || !pEnd) return false;
      return this.excludedPeriods.some(ex => {
        const s = normalizeDate(ex.start || ex.startDate);
        const e = normalizeDate(ex.end || ex.endDate);
        if (!s || !e) return false;
        return pStart <= e && pEnd >= s;
      });
    }

    isCompPeriodExcluded(period) {
      if (!this.excludedPeriods || this.excludedPeriods.length === 0 || !period) return false;
      const compBefore = period.compDaysBefore || 0;
      const compAfter = period.compDaysAfter !== undefined ? period.compDaysAfter : (period.compDaysApplied || 0);
      const pStart = normalizeDate(compBefore > 0 ? period.effectiveStart : period.startDate);
      const pEnd = normalizeDate(compAfter > 0 ? addDays(period.returnDate, -1) : period.endDate);
      if (!pStart || !pEnd) return false;
      return this.excludedPeriods.some(ex => {
        const s = normalizeDate(ex.start || ex.startDate);
        const e = normalizeDate(ex.end || ex.endDate);
        if (!s || !e) return false;
        return pStart <= e && pEnd >= s;
      });
    }

    isWorkingDay(date) {
      return this.workingDays[date.getDay()];
    }

    _getQuartaCinzasDates() {
      if (this._quartaCinzasCache) return this._quartaCinzasCache;
      this._quartaCinzasCache = this.holidays
        .filter(h => h && h.date && h.name && h.name.toLowerCase().includes('cinzas'))
        .map(h => normalizeDate(h.date))
        .filter(Boolean);
      return this._quartaCinzasCache;
    }

    _isPostCinzasTrap(startDate, length) {
      if (length > 3) return false;
      const cinzasDates = this._getQuartaCinzasDates();
      const sISO = formatISODate(startDate);
      for (const cinzas of cinzasDates) {
        const quinta = addDays(cinzas, 1);
        const sexta = addDays(cinzas, 2);
        if (sISO === formatISODate(quinta) || sISO === formatISODate(sexta)) {
          return true;
        }
      }
      return false;
    }

    isHoliday(date) {
      if (!date) return false;
      const d = date instanceof Date ? date : normalizeDate(date);
      if (!d) return false;
      const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
      if (this._holidayMap) return this._holidayMap.has(key);
      const dateStr = formatISODate(d);
      return this.holidays.some(h => formatISODate(h.date) === dateStr);
    }

    getHolidayInfo(date) {
      if (!date) return null;
      const d = date instanceof Date ? date : normalizeDate(date);
      if (!d) return null;
      const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
      if (this._holidayMap) return this._holidayMap.get(key) || null;
      const dateStr = formatISODate(d);
      return this.holidays.find(h => formatISODate(h.date) === dateStr) || null;
    }

    isDayOff(date) {
      if (!date) return false;
      const d = date instanceof Date ? date : normalizeDate(date);
      if (!d) return false;
      const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
      if (this._dayOffCache) {
        let cached = this._dayOffCache.get(key);
        if (cached !== undefined) return cached;
        cached = !this.isWorkingDay(d) || this.isHoliday(d);
        this._dayOffCache.set(key, cached);
        return cached;
      }
      return !this.isWorkingDay(d) || this.isHoliday(d);
    }

    isValidStart(startDate) {
      // No regime estatutário federal (Lei 8.112/90), as férias iniciam obrigatoriamente em dia útil
      return !this.isDayOff(startDate);
    }

    /**
     * Avalia rigorosamente uma janela de férias oficial [startDate, endDate]
     * @param {Date} startDate - Início oficial das férias (dia útil)
     * @param {number} length - Quantidade de dias oficiais da parcela
     * @param {number} compDaysAfter - Dias de banco de horas aplicados APÓS o fim da parcela
     * @param {number} compDaysBefore - Dias de banco de horas aplicados ANTES do início da parcela
     */
    evaluatePeriod(startDate, length, compDaysAfter = 0, compDaysBefore = 0) {
      const endDate = addDays(startDate, length - 1);

      // 1. Dias anteriores contínuos de folga (fins de semana + feriados/pontes imediatamente anteriores)
      let daysBefore = 0;
      let curr = addDays(startDate, -1);
      const holidaysBefore = [];
      const seenHolBefore = new Set();
      while (this.isDayOff(curr) && daysBefore < 366) {
        daysBefore++;
        const hol = this.getHolidayInfo(curr);
        if (hol) {
          const iso = formatISODate(curr);
          if (!seenHolBefore.has(iso)) {
            seenHolBefore.add(iso);
            holidaysBefore.push({ date: new Date(curr), name: hol.name, type: hol.type });
          }
        }
        curr = addDays(curr, -1);
      }

      // 1b. Aplicação de banco de horas ANTES da parcela (pula dias úteis para trás e absorve folgas contíguas)
      let effectiveStart = addDays(startDate, -daysBefore);
      if (compDaysBefore > 0) {
        let compLeft = compDaysBefore;
        let safety = 0;
        let cursor = addDays(effectiveStart, -1);
        while (compLeft > 0 && safety < 366) {
          if (!this.isDayOff(cursor)) {
            compLeft--;
          } else {
            const hol = this.getHolidayInfo(cursor);
            if (hol) {
              const iso = formatISODate(cursor);
              if (!seenHolBefore.has(iso)) {
                seenHolBefore.add(iso);
                holidaysBefore.push({ date: new Date(cursor), name: hol.name, type: hol.type });
              }
            }
          }
          effectiveStart = new Date(cursor);
          cursor = addDays(cursor, -1);
          safety++;
        }
        let leadingSafety = 0;
        while (this.isDayOff(cursor) && leadingSafety < 366) {
          const hol = this.getHolidayInfo(cursor);
          if (hol) {
            const iso = formatISODate(cursor);
            if (!seenHolBefore.has(iso)) {
              seenHolBefore.add(iso);
              holidaysBefore.push({ date: new Date(cursor), name: hol.name, type: hol.type });
            }
          }
          effectiveStart = new Date(cursor);
          cursor = addDays(cursor, -1);
          leadingSafety++;
        }
        daysBefore = Math.round((startDate - effectiveStart) / 86400000);
      }

      // 2. Dias posteriores contínuos de folga (fins de semana + feriados/pontes imediatamente posteriores)
      let daysAfter = 0;
      curr = addDays(endDate, 1);
      const holidaysAfter = [];
      const seenHolAfter = new Set();
      while (this.isDayOff(curr) && daysAfter < 366) {
        daysAfter++;
        const hol = this.getHolidayInfo(curr);
        if (hol) {
          const iso = formatISODate(curr);
          if (!seenHolAfter.has(iso)) {
            seenHolAfter.add(iso);
            holidaysAfter.push({ date: new Date(curr), name: hol.name, type: hol.type });
          }
        }
        curr = addDays(curr, 1);
      }

      // 3. Feriados dentro do período oficial de férias (consumidos nos dias corridos)
      const holidaysInside = [];
      let workingDaysInside = 0;
      for (let i = 0; i < length; i++) {
        const d = addDays(startDate, i);
        const hol = this.getHolidayInfo(d);
        if (hol) holidaysInside.push({ date: new Date(d), name: hol.name, type: hol.type });
        if (!this.isDayOff(d)) workingDaysInside++;
      }

      // 4. Verificação de dias no encerramento (dias de folga consumidos no fim da parcela)
      let wastedEndDays = 0;
      let currEnd = new Date(endDate);
      while (currEnd >= startDate && this.isDayOff(currEnd)) {
        wastedEndDays++;
        currEnd = addDays(currEnd, -1);
      }

      // 5. Aplicação controlada de folgas compensatórias / banco de horas APÓS a parcela
      let returnDate = new Date(curr);
      if (compDaysAfter > 0) {
        let compLeft = compDaysAfter;
        let safety = 0;
        while (compLeft > 0 && safety < 366) {
          if (!this.isDayOff(returnDate)) {
            compLeft--;
          } else {
            const hol = this.getHolidayInfo(returnDate);
            if (hol) {
              const iso = formatISODate(returnDate);
              if (!seenHolAfter.has(iso)) {
                seenHolAfter.add(iso);
                holidaysAfter.push({ date: new Date(returnDate), name: hol.name, type: hol.type });
              }
            }
          }
          returnDate = addDays(returnDate, 1);
          safety++;
        }
        let trailingSafety = 0;
        while (this.isDayOff(returnDate) && trailingSafety < 366) {
          const hol = this.getHolidayInfo(returnDate);
          if (hol) {
            const iso = formatISODate(returnDate);
            if (!seenHolAfter.has(iso)) {
              seenHolAfter.add(iso);
              holidaysAfter.push({ date: new Date(returnDate), name: hol.name, type: hol.type });
            }
          }
          returnDate = addDays(returnDate, 1);
          trailingSafety++;
        }
        daysAfter = Math.round((returnDate - addDays(endDate, 1)) / 86400000);
      }

      const compDaysApplied = compDaysBefore + compDaysAfter;
      const totalOff = Math.round((returnDate - effectiveStart) / 86400000);
      const workingDaysSaved = workingDaysInside + compDaysApplied;
      const holidaysJoined = [...holidaysBefore, ...holidaysAfter];
      const totalHolidaysJoined = holidaysJoined.length;

      const isPostCinzasTrap = this._isPostCinzasTrap(startDate, length);
      const qualityScore = (totalOff * 10) + (workingDaysSaved * 4) + (totalHolidaysJoined * 3)
        - (wastedEndDays * 8) - (holidaysInside.length * 2) - (isPostCinzasTrap ? 9999 : 0);

      const effectiveTotalDays = length + compDaysApplied;

      return {
        startDate,
        endDate,
        effectiveStart,
        returnDate,
        length,
        compDaysApplied,
        compDaysBefore,
        compDaysAfter,
        daysBefore,
        daysAfter,
        wastedEndDays,
        workingDaysSaved,
        isWeekendEnd: endDate.getDay() === 0 || endDate.getDay() === 6,
        isHolidayEnd: this.isHoliday(endDate),
        qualityScore,
        isPostCinzasTrap,
        totalOff,
        leverage: (totalOff / effectiveTotalDays).toFixed(1),
        holidaysBefore,
        holidaysAfter,
        holidaysJoined,
        holidaysInside,
        totalHolidaysJoined
      };
    }

    getSplits(totalDays, splitCount) {
      if (totalDays <= 0) return [[1]];
      if (splitCount === 1 || totalDays < splitCount) return [[totalDays]];

      // Regime Estatutário Federal (Art. 77 Lei 8.112/1990): etapas a partir de 1 dia
      const minParcel = 1;

      if (splitCount === 2) {
        const pairs = [];
        const minA = minParcel;
        const maxA = totalDays - minParcel;
        for (let a = minA; a <= maxA; a++) {
          const b = totalDays - a;
          if (b >= minParcel) {
            const sorted = [a, b].sort((x, y) => y - x);
            if (!pairs.some(p => p[0] === sorted[0] && p[1] === sorted[1])) {
              pairs.push(sorted);
            }
          }
        }
        if (pairs.length === 0) return [[totalDays]];
        pairs.sort((x, y) => Math.abs(x[0] - x[1]) - Math.abs(y[0] - y[1]));
        return pairs;
      }

      if (splitCount === 3) {
        const triplets = [];
        const minA = minParcel;
        const maxA = totalDays - (2 * minParcel);
        for (let a = minA; a <= maxA; a++) {
          for (let b = minParcel; b <= totalDays - a - minParcel; b++) {
            const c = totalDays - a - b;
            if (c >= minParcel) {
              const sorted = [a, b, c].sort((x, y) => y - x);
              if (!triplets.some(t => t[0] === sorted[0] && t[1] === sorted[1] && t[2] === sorted[2])) {
                triplets.push(sorted);
              }
            }
          }
        }

        if (triplets.length === 0) return [[totalDays]];

        // Ordenação de preferência por divisões clássicas e equilibradas (sem truncar nenhuma partição!)
        triplets.sort((a, b) => getClassicSplitBonus(b) - getClassicSplitBonus(a));
        return triplets;
      }

      return [[totalDays]];
    }

    _getCachedEval(evalCache, dayIdx, startDate, len, ca, cb) {
      const key = `${dayIdx}_${len}_${ca}_${cb}`;
      let res = evalCache.get(key);
      if (res === undefined) {
        res = this.evaluatePeriod(startDate, len, ca, cb);
        evalCache.set(key, res);
      }
      return res;
    }

    /**
     * Solver Exato Global com Banco de Horas Integrado (dp[k][v][b][t])
     * Executado quando compensationDays > 0 para descobrir datas-base que só atingem
     * alavancagem máxima quando combinadas com banco de horas (antes, depois ou fracionado).
     */
    _findGlobalOptimalWithComp(totalDays, splitCount, startWindowDate, endWindowDate, minGap, effectiveMinGap, evalCache) {
      const B = this.compensationDays;
      if (B <= 0 || splitCount < 2 || totalDays < splitCount) return [];

      // Limita budget da busca 4D exata para cobrir 100% do teto real até 5 dias mantendo resposta fluida
      const searchB = Math.min(B, 5);
      const dayIndex = (d) => Math.round((d - startWindowDate) / 86400000);
      const offset = 60 + B * 3;
      const totalWindowDays = Math.round((endWindowDate - startWindowDate) / 86400000);
      const maxDay = Math.max(480, totalWindowDays + offset + 120 + B * 3);
      const size = maxDay + 2;

      const maxL = totalDays - (splitCount - 1);
      // Pré-computa datas válidas da janela uma única vez
      const validDates = [];
      let currD = new Date(startWindowDate);
      while (currD <= endWindowDate) {
        if (this.isValidStart(currD)) {
          validDates.push({ date: new Date(currD), idx: dayIndex(currD) });
        }
        currD = addDays(currD, 1);
      }

      // Pré-calcula, para cada (L, b), o melhor (compBefore, compAfter) por dia de início
      const byLenB = {};
      for (let L = 1; L <= maxL; L++) {
        for (let b = 0; b <= searchB; b++) {
          const list = [];
          for (let di = 0; di < validDates.length; di++) {
            const { date: d, idx: dIdx } = validDates[di];
            const baseCheck = this._getCachedEval(evalCache, dIdx, d, L, 0, 0);
            if (baseCheck.isPostCinzasTrap || this.isPeriodExcluded(baseCheck)) continue;

            let bestP = null;
            if (b === 0) {
              bestP = baseCheck;
            } else {
              for (let cb = 0; cb <= b; cb++) {
                const ca = b - cb;
                const ev = this._getCachedEval(evalCache, dIdx, d, L, ca, cb);
                if (this.isCompPeriodExcluded(ev)) continue;
                if (!bestP || compareState(ev.totalOff, ev.workingDaysSaved, ev.wastedEndDays, ev.qualityScore, bestP.totalOff, bestP.workingDaysSaved, bestP.wastedEndDays, bestP.qualityScore) > 0) {
                  bestP = ev;
                }
              }
            }
            if (bestP) {
              const effOff = dayIndex(bestP.effectiveStart) + offset;
              const retOff = dayIndex(bestP.returnDate) + offset;
              if (effOff >= 0 && retOff >= 0 && retOff < size) {
                list.push({
                  period: bestP,
                  effOff,
                  retOff,
                  totalOff: bestP.totalOff,
                  work: bestP.workingDaysSaved,
                  wasted: bestP.wastedEndDays,
                  qual: bestP.qualityScore
                });
              }
            }
          }
          byLenB[`${L}_${b}`] = list;
        }
      }

      // DP: prevDp[v][bUsed][t] = melhor estado usando k-1 etapas, v dias de férias, bUsed dias de banco, retornando <= t
      let prevDp = Array.from({ length: totalDays + 1 }, () =>
        Array.from({ length: searchB + 1 }, () => new Array(size).fill(null))
      );

      for (let L = 1; L <= maxL; L++) {
        for (let b = 0; b <= searchB; b++) {
          const row = prevDp[L][b];
          const arr = byLenB[`${L}_${b}`];
          for (let i = 0; i < arr.length; i++) {
            const p = arr[i];
            const cur = row[p.retOff];
            if (!cur || compareState(p.totalOff, p.work, p.wasted, p.qual, cur.totalOff, cur.work, cur.wasted, cur.qual) > 0) {
              row[p.retOff] = { totalOff: p.totalOff, work: p.work, wasted: p.wasted, qual: p.qual, periods: [p.period] };
            }
          }
          for (let t = 1; t < size; t++) {
            const a = row[t - 1];
            const cur = row[t];
            if (a && (!cur || compareState(a.totalOff, a.work, a.wasted, a.qual, cur.totalOff, cur.work, cur.wasted, cur.qual) > 0)) {
              row[t] = a;
            }
          }
        }
      }

      for (let k = 2; k <= splitCount; k++) {
        const curDp = Array.from({ length: totalDays + 1 }, () =>
          Array.from({ length: searchB + 1 }, () => new Array(size).fill(null))
        );
        const minV = k;
        const maxV = k === splitCount ? totalDays : totalDays - (splitCount - k);
        for (let v = minV; v <= maxV; v++) {
          for (let bTot = 0; bTot <= searchB; bTot++) {
            const row = curDp[v][bTot];
            const maxThisL = Math.min(maxL, v - (k - 1));
            for (let L = 1; L <= maxThisL; L++) {
              for (let b = 0; b <= bTot; b++) {
                const prevRow = prevDp[v - L][bTot - b];
                const arr = byLenB[`${L}_${b}`];
                for (let i = 0; i < arr.length; i++) {
                  const p = arr[i];
                  const prevLimit = p.effOff - effectiveMinGap;
                  if (prevLimit < 0) continue;
                  const prev = prevRow[Math.min(prevLimit, size - 1)];
                  if (!prev) continue;
                  const off = prev.totalOff + p.totalOff;
                  const wrk = prev.work + p.work;
                  const wst = prev.wasted + p.wasted;
                  const ql = prev.qual + p.qual;
                  const cur = row[p.retOff];
                  if (!cur || compareState(off, wrk, wst, ql, cur.totalOff, cur.work, cur.wasted, cur.qual) > 0) {
                    row[p.retOff] = { totalOff: off, work: wrk, wasted: wst, qual: ql, periods: [...prev.periods, p.period] };
                  }
                }
              }
            }
            for (let t = 1; t < size; t++) {
              const a = row[t - 1];
              const cur = row[t];
              if (a && (!cur || compareState(a.totalOff, a.work, a.wasted, a.qual, cur.totalOff, cur.work, cur.wasted, cur.qual) > 0)) {
                row[t] = a;
              }
            }
          }
        }
        prevDp = curDp;
      }

      const extraResults = [];
      const bestExact = prevDp[totalDays][searchB][size - 1];
      if (bestExact && bestExact.periods.length === splitCount) {
        let finalPeriods = bestExact.periods;
        let actualComp = finalPeriods.reduce((acc, p) => acc + (p.compDaysApplied || 0), 0);

        // Se B > searchB, aplica o saldo restante respeitando minGap e exclusões
        if (B > searchB && actualComp < B) {
          const remaining = B - actualComp;
          const extended = this._allocateCompensationToPeriods(finalPeriods, remaining, minGap, effectiveMinGap, startWindowDate, evalCache);
          if (extended) {
            finalPeriods = extended.periods;
            actualComp = finalPeriods.reduce((acc, p) => acc + (p.compDaysApplied || 0), 0);
          }
        }

        const finalTotalOff = finalPeriods.reduce((acc, p) => acc + p.totalOff, 0);
        const finalWasted = finalPeriods.reduce((acc, p) => acc + p.wastedEndDays, 0);
        const finalWork = finalPeriods.reduce((acc, p) => acc + (p.workingDaysSaved || 0), 0);
        const finalQual = finalPeriods.reduce((acc, p) => acc + (p.qualityScore || 0), 0);
        const splitArr = finalPeriods.map(p => p.length);
        const effectiveTotalDays = totalDays + actualComp;

        extraResults.push({
          split: splitArr,
          partition: splitArr.slice().sort((a, b) => b - a),
          periods: finalPeriods,
          totalOff: finalTotalOff,
          workingDaysSaved: finalWork,
          totalQualityScore: finalQual,
          vacationDays: totalDays,
          compensationDays: actualComp,
          extraGain: finalTotalOff - effectiveTotalDays,
          totalWasted: finalWasted,
          leverage: (finalTotalOff / effectiveTotalDays).toFixed(2),
          windowStartDate: startWindowDate,
          windowEndDate: endWindowDate
        });
      }
      return extraResults;
    }

    /**
     * Motor Combinatório Exato com Programação Dinâmica e Agrupamento por Equivalência (Camada A)
     * Avalia TODAS as partições válidas (sem truncamento), garante otimalidade global real
     * e consolida variações quase idênticas (Jaccard ≥ 80% / mesmas âncoras) dentro de cada opção canônica.
     */
    optimize(totalDays, splitCount) {
      const safeTotalDays = Math.max(0, parseInt(totalDays, 10) || 0);
      if (safeTotalDays <= 0) return [];
      const effectiveSplitCount = Math.max(1, Math.min(parseInt(splitCount, 10) || 1, safeTotalDays));
      totalDays = safeTotalDays;
      splitCount = effectiveSplitCount;

      const splits = this.getSplits(totalDays, splitCount);
      const startWindowDate = this.windowStartDate ? new Date(this.windowStartDate) : new Date(this.year, 0, 1);

      let endWindowDate;
      if (this.windowEndDate) {
        endWindowDate = new Date(this.windowEndDate);
      } else if (this.windowStartDate) {
        const yrs = this.windowYears === 2 ? 2 : 1;
        endWindowDate = addDays(new Date(startWindowDate.getFullYear() + yrs, startWindowDate.getMonth(), startWindowDate.getDate()), -1);
      } else {
        endWindowDate = new Date(this.year, 11, 31);
      }

      const dayIndex = (d) => Math.round((d - startWindowDate) / 86400000);
      const evalCache = new Map();
      const compStageCache = new Map();

      // Conjunto de comprimentos necessários em TODAS as partições
      const allLengths = new Set();
      splits.forEach(s => s.forEach(len => allLengths.add(len)));

      // 1. Pré-computa todos os períodos candidatos por comprimento
      // Separa períodos limpos (!isPostCinzasTrap) para evitar que armadilhas sobrescrevam estados válidos na DP
      const cleanByLen = {};
      const allByLen = {};
      const validStartDates = [];
      let scanCurr = new Date(startWindowDate);
      while (scanCurr <= endWindowDate) {
        if (this.isValidStart(scanCurr)) {
          validStartDates.push({ date: new Date(scanCurr), idx: dayIndex(scanCurr) });
        }
        scanCurr = addDays(scanCurr, 1);
      }

      allLengths.forEach(len => {
        cleanByLen[len] = [];
        allByLen[len] = [];
        for (let di = 0; di < validStartDates.length; di++) {
          const { date: d, idx: dIdx } = validStartDates[di];
          const period = this._getCachedEval(evalCache, dIdx, d, len, 0, 0);
          if (!this.isPeriodExcluded(period)) {
            const entry = {
              period,
              effStartIdx: dayIndex(period.effectiveStart),
              returnIdx: dayIndex(period.returnDate),
              totalOff: period.totalOff,
              work: period.workingDaysSaved,
              wasted: period.wastedEndDays,
              qual: period.qualityScore
            };
            allByLen[len].push(entry);
            if (!period.isPostCinzasTrap) {
              cleanByLen[len].push(entry);
            }
          }
        }
      });

      const minGap = this.distributeThroughoutYear ? (splitCount === 2 ? 75 : 60) : 0;
      // Garante ao menos 1 dia útil real entre etapas distintas (impede duas etapas fundidas sem intervalo)
      const effectiveMinGap = Math.max(1, minGap);
      const offset = 60;
      const totalWindowDays = Math.round((endWindowDate - startWindowDate) / 86400000);
      const maxDay = Math.max(480, totalWindowDays + offset + 140);

      const runAllSplits = (candidatesSource) => {
        const collected = [];
        const seenPerms = new Set();
        const seenComboKeys = new Set();

        const pushUniqueCombo = (combo) => {
          if (!combo) return;
          const ck = combo.periods.map(p => `${formatISODate(p.startDate)}_${p.length}`).join('|');
          if (seenComboKeys.has(ck)) return;
          seenComboKeys.add(ck);
          this._applyCompensationAndPushScenario(collected, combo, totalDays, minGap, effectiveMinGap, startWindowDate, endWindowDate, evalCache, compStageCache);
        };

        for (const split of splits) {
          if (splitCount === 1) {
            const len = split[0];
            const list = (candidatesSource[len] || []).slice();
            list.sort((a, b) => compareState(b.totalOff, b.work, b.wasted, b.qual, a.totalOff, a.work, a.wasted, a.qual));

            // Coleta um conjunto amplo de candidatos para o agrupamento por equivalência (Camada A)
            const selected = list.slice(0, 45);
            const extras = [
              list.find(p => isJulyStage(p.period)),
              list.find(p => isDecStage(p.period)),
              list.find(p => isAprilStage(p.period)),
              list.find(p => p.wasted === 0)
            ];
            extras.forEach(cand => {
              if (cand && !selected.includes(cand)) selected.push(cand);
            });

            for (const item of selected) {
              let finalPeriod = item.period;
              let actualComp = 0;

              if (this.compensationDays > 0) {
                const dIdx = dayIndex(item.period.startDate);
                let bestCompP = null;
                for (let cb = 0; cb <= this.compensationDays; cb++) {
                  const ca = this.compensationDays - cb;
                  const compP = this._getCachedEval(evalCache, dIdx, item.period.startDate, item.period.length, ca, cb);
                  if (this.isCompPeriodExcluded(compP)) continue;
                  if (!bestCompP || compareState(compP.totalOff, compP.workingDaysSaved, compP.wastedEndDays, compP.qualityScore, bestCompP.totalOff, bestCompP.workingDaysSaved, bestCompP.wastedEndDays, bestCompP.qualityScore) > 0) {
                    bestCompP = compP;
                  }
                }
                if (bestCompP) {
                  finalPeriod = bestCompP;
                  actualComp = this.compensationDays;
                }
              }

              const effectiveTotalDays = totalDays + actualComp;
              collected.push({
                split: [len],
                partition: [len],
                periods: [finalPeriod],
                totalOff: finalPeriod.totalOff,
                workingDaysSaved: finalPeriod.workingDaysSaved,
                totalQualityScore: finalPeriod.qualityScore,
                vacationDays: totalDays,
                compensationDays: actualComp,
                extraGain: finalPeriod.totalOff - effectiveTotalDays,
                totalWasted: finalPeriod.wastedEndDays,
                leverage: (finalPeriod.totalOff / effectiveTotalDays).toFixed(2),
                windowStartDate: startWindowDate,
                windowEndDate: endWindowDate
              });
            }
          } else if (splitCount === 2) {
            const [a, b] = split;
            const perms = a === b ? [[a, b]] : [[a, b], [b, a]];

            for (const [L1, L2] of perms) {
              const pk = `${L1}_${L2}`;
              if (seenPerms.has(pk)) continue;
              seenPerms.add(pk);

              const list1 = candidatesSource[L1] || [];
              const list2 = candidatesSource[L2] || [];
              if (list1.length === 0 || list2.length === 0) continue;

              const best1 = new Array(maxDay + 1).fill(null);
              const best1Early = new Array(maxDay + 1).fill(null);
              const best1July = new Array(maxDay + 1).fill(null);
              const best1April = new Array(maxDay + 1).fill(null);

              for (let i = 0; i < list1.length; i++) {
                const p = list1[i];
                const r = p.returnIdx + offset;
                if (r < 0 || r > maxDay) continue;
                const entry = { totalOff: p.totalOff, work: p.work, wasted: p.wasted, qual: p.qual, periods: [p.period] };
                if (!best1[r] || compareState(p.totalOff, p.work, p.wasted, p.qual, best1[r].totalOff, best1[r].work, best1[r].wasted, best1[r].qual) > 0) {
                  best1[r] = entry;
                }
                if (!best1Early[r] || compareState(p.totalOff, p.work, p.wasted, p.qual, best1Early[r].totalOff, best1Early[r].work, best1Early[r].wasted, best1Early[r].qual) > 0) {
                  best1Early[r] = entry;
                }
                if (isJulyStage(p.period)) {
                  if (!best1July[r] || compareState(p.totalOff, p.work, p.wasted, p.qual, best1July[r].totalOff, best1July[r].work, best1July[r].wasted, best1July[r].qual) > 0) {
                    best1July[r] = entry;
                  }
                }
                if (isAprilStage(p.period)) {
                  if (!best1April[r] || compareState(p.totalOff, p.work, p.wasted, p.qual, best1April[r].totalOff, best1April[r].work, best1April[r].wasted, best1April[r].qual) > 0) {
                    best1April[r] = entry;
                  }
                }
              }

              for (let d = 1; d <= maxDay; d++) {
                if (best1[d - 1] && (!best1[d] || compareState(best1[d - 1].totalOff, best1[d - 1].work, best1[d - 1].wasted, best1[d - 1].qual, best1[d].totalOff, best1[d].work, best1[d].wasted, best1[d].qual) > 0)) {
                  best1[d] = best1[d - 1];
                }
                // best1Early preserva o empate mais cedo no calendário (ex: Janeiro pré-Carnaval vs Fevereiro pós-Carnaval)
                if (best1Early[d - 1] && (!best1Early[d] || compareState(best1Early[d - 1].totalOff, best1Early[d - 1].work, best1Early[d - 1].wasted, best1Early[d - 1].qual, best1Early[d].totalOff, best1Early[d].work, best1Early[d].wasted, best1Early[d].qual) >= 0)) {
                  best1Early[d] = best1Early[d - 1];
                }
                if (best1July[d - 1] && (!best1July[d] || compareState(best1July[d - 1].totalOff, best1July[d - 1].work, best1July[d - 1].wasted, best1July[d - 1].qual, best1July[d].totalOff, best1July[d].work, best1July[d].wasted, best1July[d].qual) > 0)) {
                  best1July[d] = best1July[d - 1];
                }
                if (best1April[d - 1] && (!best1April[d] || compareState(best1April[d - 1].totalOff, best1April[d - 1].work, best1April[d - 1].wasted, best1April[d - 1].qual, best1April[d].totalOff, best1April[d].work, best1April[d].wasted, best1April[d].qual) > 0)) {
                  best1April[d] = best1April[d - 1];
                }
              }

              let bestGlobal = null;
              let bestGlobalEarly = null;
              let bestGlobalLate = null;
              let bestJuly = null;
              let bestDec = null;
              let bestApril = null;

              const tryUpdate = (slot, prev, p2, allowTie = false) => {
                const off = prev.totalOff + p2.totalOff;
                const wrk = prev.work + p2.work;
                const wst = prev.wasted + p2.wasted;
                const ql = prev.qual + p2.qual;
                const cmp = slot ? compareState(off, wrk, wst, ql, slot.totalOff, slot.work, slot.totalWasted, slot.qual) : 1;
                if (!slot || (allowTie ? cmp >= 0 : cmp > 0)) {
                  return {
                    split: [L1, L2],
                    partition: split,
                    periods: [...prev.periods, p2.period],
                    totalOff: off,
                    work: wrk,
                    totalWasted: wst,
                    qual: ql
                  };
                }
                return slot;
              };

              for (let i = 0; i < list2.length; i++) {
                const p2 = list2[i];
                const startD = p2.effStartIdx - effectiveMinGap + offset;
                if (startD < 0) continue;
                const safeStartD = Math.min(startD, maxDay);

                const prev = best1[safeStartD];
                if (prev) {
                  bestGlobal = tryUpdate(bestGlobal, prev, p2, false);
                  bestGlobalLate = tryUpdate(bestGlobalLate, prev, p2, true);
                  if (isJulyStage(p2.period)) bestJuly = tryUpdate(bestJuly, prev, p2, false);
                  if (isDecStage(p2.period)) bestDec = tryUpdate(bestDec, prev, p2, false);
                  if (isAprilStage(p2.period)) bestApril = tryUpdate(bestApril, prev, p2, false);
                }
                const prevEarly = best1Early[safeStartD];
                if (prevEarly) {
                  bestGlobalEarly = tryUpdate(bestGlobalEarly, prevEarly, p2, false);
                }
                const prevJuly = best1July[safeStartD];
                if (prevJuly) bestJuly = tryUpdate(bestJuly, prevJuly, p2, false);

                const prevApril = best1April[safeStartD];
                if (prevApril) bestApril = tryUpdate(bestApril, prevApril, p2, false);
              }

              [bestGlobal, bestGlobalEarly, bestGlobalLate, bestJuly, bestDec, bestApril].forEach(pushUniqueCombo);
            }
          } else if (splitCount === 3) {
            const [a, b, c] = split;
            const rawPerms = [
              [a, b, c], [a, c, b],
              [b, a, c], [b, c, a],
              [c, a, b], [c, b, a]
            ];

            for (const [L1, L2, L3] of rawPerms) {
              const pk = `${L1}_${L2}_${L3}`;
              if (seenPerms.has(pk)) continue;
              seenPerms.add(pk);

              const list1 = candidatesSource[L1] || [];
              const list2 = candidatesSource[L2] || [];
              const list3 = candidatesSource[L3] || [];
              if (list1.length === 0 || list2.length === 0 || list3.length === 0) continue;

              // DP prefixo Estágio 1
              const best1 = new Array(maxDay + 1).fill(null);
              const best1Early = new Array(maxDay + 1).fill(null);
              const best1July = new Array(maxDay + 1).fill(null);
              const best1April = new Array(maxDay + 1).fill(null);

              for (let i = 0; i < list1.length; i++) {
                const p = list1[i];
                const r = p.returnIdx + offset;
                if (r < 0 || r > maxDay) continue;
                const entry = { totalOff: p.totalOff, work: p.work, wasted: p.wasted, qual: p.qual, periods: [p.period] };
                if (!best1[r] || compareState(p.totalOff, p.work, p.wasted, p.qual, best1[r].totalOff, best1[r].work, best1[r].wasted, best1[r].qual) > 0) {
                  best1[r] = entry;
                }
                if (!best1Early[r] || compareState(p.totalOff, p.work, p.wasted, p.qual, best1Early[r].totalOff, best1Early[r].work, best1Early[r].wasted, best1Early[r].qual) > 0) {
                  best1Early[r] = entry;
                }
                if (isJulyStage(p.period)) {
                  if (!best1July[r] || compareState(p.totalOff, p.work, p.wasted, p.qual, best1July[r].totalOff, best1July[r].work, best1July[r].wasted, best1July[r].qual) > 0) {
                    best1July[r] = entry;
                  }
                }
                if (isAprilStage(p.period)) {
                  if (!best1April[r] || compareState(p.totalOff, p.work, p.wasted, p.qual, best1April[r].totalOff, best1April[r].work, best1April[r].wasted, best1April[r].qual) > 0) {
                    best1April[r] = entry;
                  }
                }
              }

              for (let d = 1; d <= maxDay; d++) {
                if (best1[d - 1] && (!best1[d] || compareState(best1[d - 1].totalOff, best1[d - 1].work, best1[d - 1].wasted, best1[d - 1].qual, best1[d].totalOff, best1[d].work, best1[d].wasted, best1[d].qual) > 0)) {
                  best1[d] = best1[d - 1];
                }
                // Preserva o empate mais cedo no ano (ex.: Janeiro pré-Carnaval empatado com Fevereiro pós-Carnaval)
                if (best1Early[d - 1] && (!best1Early[d] || compareState(best1Early[d - 1].totalOff, best1Early[d - 1].work, best1Early[d - 1].wasted, best1Early[d - 1].qual, best1Early[d].totalOff, best1Early[d].work, best1Early[d].wasted, best1Early[d].qual) >= 0)) {
                  best1Early[d] = best1Early[d - 1];
                }
                if (best1July[d - 1] && (!best1July[d] || compareState(best1July[d - 1].totalOff, best1July[d - 1].work, best1July[d - 1].wasted, best1July[d - 1].qual, best1July[d].totalOff, best1July[d].work, best1July[d].wasted, best1July[d].qual) > 0)) {
                  best1July[d] = best1July[d - 1];
                }
                if (best1April[d - 1] && (!best1April[d] || compareState(best1April[d - 1].totalOff, best1April[d - 1].work, best1April[d - 1].wasted, best1April[d - 1].qual, best1April[d].totalOff, best1April[d].work, best1April[d].wasted, best1April[d].qual) > 0)) {
                  best1April[d] = best1April[d - 1];
                }
              }

              // DP prefixo Estágio 2
              const best2 = new Array(maxDay + 1).fill(null);
              const best2Early = new Array(maxDay + 1).fill(null);
              const best2July = new Array(maxDay + 1).fill(null);
              const best2April = new Array(maxDay + 1).fill(null);

              for (let i = 0; i < list2.length; i++) {
                const p2 = list2[i];
                const startD = p2.effStartIdx - effectiveMinGap + offset;
                if (startD < 0) continue;
                const safeStartD = Math.min(startD, maxDay);
                const r2 = p2.returnIdx + offset;
                if (r2 < 0 || r2 > maxDay) continue;

                const prev = best1[safeStartD];
                if (prev) {
                  const off = prev.totalOff + p2.totalOff;
                  const wrk = prev.work + p2.work;
                  const wst = prev.wasted + p2.wasted;
                  const ql = prev.qual + p2.qual;
                  const entry = { totalOff: off, work: wrk, wasted: wst, qual: ql, periods: [...prev.periods, p2.period] };
                  if (!best2[r2] || compareState(off, wrk, wst, ql, best2[r2].totalOff, best2[r2].work, best2[r2].wasted, best2[r2].qual) > 0) {
                    best2[r2] = entry;
                  }
                  if (isJulyStage(p2.period)) {
                    if (!best2July[r2] || compareState(off, wrk, wst, ql, best2July[r2].totalOff, best2July[r2].work, best2July[r2].wasted, best2July[r2].qual) > 0) {
                      best2July[r2] = entry;
                    }
                  }
                  if (isAprilStage(p2.period)) {
                    if (!best2April[r2] || compareState(off, wrk, wst, ql, best2April[r2].totalOff, best2April[r2].work, best2April[r2].wasted, best2April[r2].qual) > 0) {
                      best2April[r2] = entry;
                    }
                  }
                }

                const prevEarly = best1Early[safeStartD];
                if (prevEarly) {
                  const off = prevEarly.totalOff + p2.totalOff;
                  const wrk = prevEarly.work + p2.work;
                  const wst = prevEarly.wasted + p2.wasted;
                  const ql = prevEarly.qual + p2.qual;
                  if (!best2Early[r2] || compareState(off, wrk, wst, ql, best2Early[r2].totalOff, best2Early[r2].work, best2Early[r2].wasted, best2Early[r2].qual) > 0) {
                    best2Early[r2] = { totalOff: off, work: wrk, wasted: wst, qual: ql, periods: [...prevEarly.periods, p2.period] };
                  }
                }

                const prevJuly = best1July[safeStartD];
                if (prevJuly) {
                  const off = prevJuly.totalOff + p2.totalOff;
                  const wrk = prevJuly.work + p2.work;
                  const wst = prevJuly.wasted + p2.wasted;
                  const ql = prevJuly.qual + p2.qual;
                  if (!best2July[r2] || compareState(off, wrk, wst, ql, best2July[r2].totalOff, best2July[r2].work, best2July[r2].wasted, best2July[r2].qual) > 0) {
                    best2July[r2] = { totalOff: off, work: wrk, wasted: wst, qual: ql, periods: [...prevJuly.periods, p2.period] };
                  }
                }

                const prevApril = best1April[safeStartD];
                if (prevApril) {
                  const off = prevApril.totalOff + p2.totalOff;
                  const wrk = prevApril.work + p2.work;
                  const wst = prevApril.wasted + p2.wasted;
                  const ql = prevApril.qual + p2.qual;
                  if (!best2April[r2] || compareState(off, wrk, wst, ql, best2April[r2].totalOff, best2April[r2].work, best2April[r2].wasted, best2April[r2].qual) > 0) {
                    best2April[r2] = { totalOff: off, work: wrk, wasted: wst, qual: ql, periods: [...prevApril.periods, p2.period] };
                  }
                }
              }

              for (let d = 1; d <= maxDay; d++) {
                if (best2[d - 1] && (!best2[d] || compareState(best2[d - 1].totalOff, best2[d - 1].work, best2[d - 1].wasted, best2[d - 1].qual, best2[d].totalOff, best2[d].work, best2[d].wasted, best2[d].qual) > 0)) {
                  best2[d] = best2[d - 1];
                }
                if (best2Early[d - 1] && (!best2Early[d] || compareState(best2Early[d - 1].totalOff, best2Early[d - 1].work, best2Early[d - 1].wasted, best2Early[d - 1].qual, best2Early[d].totalOff, best2Early[d].work, best2Early[d].wasted, best2Early[d].qual) >= 0)) {
                  best2Early[d] = best2Early[d - 1];
                }
                if (best2July[d - 1] && (!best2July[d] || compareState(best2July[d - 1].totalOff, best2July[d - 1].work, best2July[d - 1].wasted, best2July[d - 1].qual, best2July[d].totalOff, best2July[d].work, best2July[d].wasted, best2July[d].qual) > 0)) {
                  best2July[d] = best2July[d - 1];
                }
                if (best2April[d - 1] && (!best2April[d] || compareState(best2April[d - 1].totalOff, best2April[d - 1].work, best2April[d - 1].wasted, best2April[d - 1].qual, best2April[d].totalOff, best2April[d].work, best2April[d].wasted, best2April[d].qual) > 0)) {
                  best2April[d] = best2April[d - 1];
                }
              }

              // Testa candidatos Estágio 3 (preservando empates mais cedo e mais tarde no calendário)
              let bestGlobal = null;
              let bestGlobalEarly = null;
              let bestGlobalLate = null;
              let bestJuly = null;
              let bestDec = null;
              let bestApril = null;

              const tryUpdate3 = (slot, prev, p3, allowTie = false) => {
                const off = prev.totalOff + p3.totalOff;
                const wrk = prev.work + p3.work;
                const wst = prev.wasted + p3.wasted;
                const ql = prev.qual + p3.qual;
                const cmp = slot ? compareState(off, wrk, wst, ql, slot.totalOff, slot.work, slot.totalWasted, slot.qual) : 1;
                if (!slot || (allowTie ? cmp >= 0 : cmp > 0)) {
                  return {
                    split: [L1, L2, L3],
                    partition: split,
                    periods: [...prev.periods, p3.period],
                    totalOff: off,
                    work: wrk,
                    totalWasted: wst,
                    qual: ql
                  };
                }
                return slot;
              };

              for (let i = 0; i < list3.length; i++) {
                const p3 = list3[i];
                const startD = p3.effStartIdx - effectiveMinGap + offset;
                if (startD < 0) continue;
                const safeStartD = Math.min(startD, maxDay);

                const prev = best2[safeStartD];
                if (prev) {
                  bestGlobal = tryUpdate3(bestGlobal, prev, p3, false);
                  bestGlobalLate = tryUpdate3(bestGlobalLate, prev, p3, true);
                  if (isDecStage(p3.period)) bestDec = tryUpdate3(bestDec, prev, p3, false);
                  if (isJulyStage(p3.period)) bestJuly = tryUpdate3(bestJuly, prev, p3, false);
                }

                const prevEarly = best2Early[safeStartD];
                if (prevEarly) {
                  bestGlobalEarly = tryUpdate3(bestGlobalEarly, prevEarly, p3, false);
                }

                const prevJuly = best2July[safeStartD];
                if (prevJuly) bestJuly = tryUpdate3(bestJuly, prevJuly, p3, false);

                const prevApril = best2April[safeStartD];
                if (prevApril) bestApril = tryUpdate3(bestApril, prevApril, p3, false);
              }

              [bestGlobal, bestGlobalEarly, bestGlobalLate, bestJuly, bestDec, bestApril].forEach(pushUniqueCombo);
            }
          }
        }
        return collected;
      };

      // Executa DP primeiro apenas sobre períodos limpos (sem armadilha pós-Cinzas);
      // só recorre ao conjunto completo se não houver nenhuma opção válida (ex.: janela altamente restrita)
      let validScenarios = runAllSplits(cleanByLen);
      if (validScenarios.length === 0) {
        validScenarios = runAllSplits(allByLen);
      }

      // Quando há Banco de Horas, injeta também o ótimo global exato com banco dentro da DP (antes/depois e fracionado)
      if (this.compensationDays > 0 && splitCount >= 2) {
        const exactCompScenarios = this._findGlobalOptimalWithComp(totalDays, splitCount, startWindowDate, endWindowDate, minGap, effectiveMinGap, evalCache);
        exactCompScenarios.forEach(s => validScenarios.push(s));
      }

      // Normaliza métricas agregadas e ordena rigorosamente
      validScenarios.forEach(s => {
        s.hasPostCinzasTrap = s.periods.some(p => p.isPostCinzasTrap);
        if (s.workingDaysSaved === undefined) {
          s.workingDaysSaved = s.periods.reduce((acc, p) => acc + (p.workingDaysSaved || 0), 0);
        }
        if (s.totalQualityScore === undefined) {
          s.totalQualityScore = s.periods.reduce((acc, p) => acc + (p.qualityScore || 0), 0);
        }
      });

      validScenarios.sort(compareScenarios);

      // 3. CAMADA A — Agrupamento Estrito de Micro-Variações (±1 a ±2 dias reais + Jaccard >= 85%)
      // Apenas ajustes realmente próximos do mesmo plano entram em `variants[]` dentro do card.
      // Planos com diferenças de 1 ou 2 semanas (ex.: 16+4+10 vs 9+4+17) permanecem estratégias distintas!
      const canonicalPool = [];
      const seenExactKeys = new Set();

      const scenarioKey = (s) => s.periods.map(p => `${formatISODate(p.startDate)}_${p.length}_${p.compDaysBefore || 0}_${p.compDaysAfter || 0}`).join('|');

      for (const sc of validScenarios) {
        const exKey = scenarioKey(sc);
        if (seenExactKeys.has(exKey)) continue;
        seenExactKeys.add(exKey);

        const offSet = buildScenarioOffDaySet(sc, startWindowDate);
        let matchedCanon = null;
        let matchedSim = 0;

        for (let i = 0; i < canonicalPool.length; i++) {
          const canon = canonicalPool[i];
          const sim = computeJaccard(offSet, canon._offSet);
          if (isTrueMicroVariant(sc, canon, sim)) {
            matchedCanon = canon;
            matchedSim = sim;
            break;
          }
        }

        if (matchedCanon) {
          // Anexa apenas micro-variações úteis (até -1d do canônico, ou formatos clássicos até -2d)
          const isClassic = getClassicSplitBonus(sc.split) >= 35;
          const withinBudget = sc.totalOff >= matchedCanon.totalOff - 1 || (isClassic && sc.totalOff >= matchedCanon.totalOff - 2);
          const reasonableWaste = sc.totalWasted <= matchedCanon.totalWasted + 1 || sc.totalOff === matchedCanon.totalOff || isClassic;

          if (withinBudget && reasonableWaste && matchedCanon.variants.length < 3) {
            const alreadyHasIdenticalOff = matchedSim >= 0.999 &&
              matchedCanon.variants.some(v => v._similarity >= 0.999 && v.totalWasted === sc.totalWasted && !isClassic);

            if (!alreadyHasIdenticalOff) {
              const diffInfo = describeVariantDiff(matchedCanon, sc, matchedSim);
              sc.variantLabel = diffInfo.label;
              sc.variantHint = diffInfo.hint;
              sc._similarity = matchedSim;
              matchedCanon.variants.push(sc);
            }
          }
        } else {
          sc.variants = [];
          sc._offSet = offSet;
          canonicalPool.push(sc);
        }
      }

      // 4. Seleção Adaptativa do Top 10 via MMR (Maximal Marginal Relevance) + Cobertura Submodular
      // Sem cotas rígidas de micro-etapas nem degraus artificiais: adapta-se automaticamente a qualquer
      // ano, cota (10d/15d/20d/30d), número de parcelas (1x/2x/3x), recesso, banco de horas ou bloqueios.
      const MAX_TOP_RESULTS = 10;
      const maxOff = canonicalPool[0]?.totalOff || 0;
      const optScale = Math.max(4, Math.round(maxOff * 0.14));

      // Pré-calcula atributos contínuos e sazonais de cada candidato canônico
      canonicalPool.forEach(s => {
        s._shapeVec = computeShapeVector(s.split, totalDays);
        s._months = getScenarioMonthKeys(s);
        s._hasJuly = s.periods.some(p => isJulyStage(p));
        s._hasYearEnd = s.periods.some(p => isYearEndStage(p));
        s._hasApril = s.periods.some(p => isAprilStage(p));
        s._isBalanced = isProportionallyBalanced(s, totalDays, splitCount);
      });

      const uniqueScenarios = [];
      const pickedCanonicals = new Set();
      const monthCounts = new Map();
      const covCounts = { july: 0, yearEnd: 0, april: 0, zeroWaste: 0, balanced: 0 };

      const recordPicked = (s) => {
        pickedCanonicals.add(s);
        uniqueScenarios.push(s);
        if (s._months) {
          for (const m of s._months) {
            monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
          }
        }
        if (s._hasJuly) covCounts.july++;
        if (s._hasYearEnd) covCounts.yearEnd++;
        if (s._hasApril) covCounts.april++;
        if (s.totalWasted === 0) covCounts.zeroWaste++;
        if (s._isBalanced) covCounts.balanced++;
      };

      const maxSimilarityToSelected = (cand) => {
        const off = cand._offSet || buildScenarioOffDaySet(cand, startWindowDate);
        let maxSim = 0;
        for (let i = 0; i < uniqueScenarios.length; i++) {
          const sim = computeJaccard(off, uniqueScenarios[i]._offSet);
          if (sim > maxSim) maxSim = sim;
        }
        return maxSim;
      };

      const computeMarginalScore = (cand) => {
        const gap = Math.max(0, maxOff - cand.totalOff);
        const optScore = Math.exp(-gap / optScale)
          + (cand.totalWasted === 0 ? 0.015 : 0)
          + Math.min(0.015, ((cand.workingDaysSaved || 0) / Math.max(1, totalDays)) * 0.015);

        const maxSim = maxSimilarityToSelected(cand);
        const sameAnchors = uniqueScenarios.some(u => hasSameAnchorStarts(cand, u));
        const calDiv = (1 - maxSim) * (sameAnchors ? 0.55 : 1.0);

        let shapeDiv = 0;
        if (splitCount > 1 && uniqueScenarios.length > 0) {
          let minShapeDist = 1;
          for (let i = 0; i < uniqueScenarios.length; i++) {
            const d = computeShapeDistance(cand._shapeVec, uniqueScenarios[i]._shapeVec);
            if (d < minShapeDist) minShapeDist = d;
          }
          shapeDiv = minShapeDist;
        }

        // Cobertura submodular com retornos decrescentes (1 / (1 + count * k))
        let monthBonus = 0;
        if (cand._months) {
          for (const m of cand._months) {
            monthBonus += 0.035 / (1 + (monthCounts.get(m) || 0));
          }
        }
        let covGain = Math.min(0.11, monthBonus);
        if (cand._hasJuly) covGain += 0.17 / (1 + covCounts.july * 2.5);
        if (cand._hasYearEnd) covGain += 0.17 / (1 + covCounts.yearEnd * 2.5);
        if (cand._hasApril) covGain += 0.08 / (1 + covCounts.april * 2.5);
        if (cand.totalWasted === 0) covGain += 0.09 / (1 + covCounts.zeroWaste * 2.5);
        if (splitCount > 1 && cand._isBalanced) covGain += 0.15 / (1 + covCounts.balanced * 2.0);

        return (0.50 * optScore) + (0.28 * calDiv) + (0.12 * shapeDiv) + covGain;
      };

      // Passo 4.1: #1 é SEMPRE a campeã global absoluta (sem exceção)
      if (canonicalPool.length > 0) {
        recordPicked(canonicalPool[0]);
      }

      // Passo 4.2: Define formatos clássicos consagrados a preservar (apenas para cota cheia de 30 dias)
      const classicSpecs = [];
      if (splitCount === 3 && totalDays === 30) {
        classicSpecs.push({
          match: s => s.split.join('+') === '10+10+10' || s.partition?.join('+') === '10+10+10',
          label: '10+10+10'
        });
        classicSpecs.push({
          match: s => s.split.join('+') === '15+10+5' || s.partition?.join('+') === '15+10+5',
          label: '15+10+5'
        });
      } else if (splitCount === 2 && totalDays === 30) {
        classicSpecs.push({
          match: s => s.split.join('+') === '15+15' || s.partition?.join('+') === '15+15',
          label: '15+15'
        });
      }

      const countMissingClassics = () => classicSpecs.filter(spec =>
        !uniqueScenarios.some(s => spec.match(s))
      ).length;

      // Passo 4.3: Seleção gulosa MMR + Cobertura Submodular (hard anti-clone Jaccard < 0.80)
      const pickNextMMR = (simCeiling = 0.80) => {
        let bestCand = null;
        let bestScore = -Infinity;
        for (let i = 0; i < canonicalPool.length; i++) {
          const cand = canonicalPool[i];
          if (pickedCanonicals.has(cand)) continue;
          if (maxSimilarityToSelected(cand) >= simCeiling) continue;
          const scScore = computeMarginalScore(cand);
          if (scScore > bestScore) {
            bestScore = scScore;
            bestCand = cand;
          }
        }
        if (bestCand) {
          recordPicked(bestCand);
          return true;
        }
        return false;
      };

      while (uniqueScenarios.length < MAX_TOP_RESULTS - countMissingClassics()) {
        if (!pickNextMMR(0.80)) break;
      }

      // Passo 4.4: Garante formatos clássicos de 30d (10+10+10, 15+15, 15+10+5) caso o MMR ainda não os tenha incluído
      const ensureClassic = (spec) => {
        if (uniqueScenarios.some(s => spec.match(s)) || uniqueScenarios.length >= MAX_TOP_RESULTS) return;
        const matchers = spec.fallbackMatch ? [spec.match, spec.fallbackMatch] : [spec.match];
        for (const fn of matchers) {
          if (fn === spec.fallbackMatch && uniqueScenarios.some(fn)) return;
          const fromCanonDistinct = canonicalPool.find(s => !pickedCanonicals.has(s) && fn(s) && maxSimilarityToSelected(s) < 0.80);
          if (fromCanonDistinct) {
            recordPicked(fromCanonDistinct);
            return;
          }
          const fromCanon = canonicalPool.find(s => !pickedCanonicals.has(s) && fn(s));
          if (fromCanon) {
            recordPicked(fromCanon);
            return;
          }
          const fromValidDistinct = validScenarios.find(s => {
            if (!fn(s) || pickedCanonicals.has(s)) return false;
            const off = s._offSet || buildScenarioOffDaySet(s, startWindowDate);
            return uniqueScenarios.every(u => computeJaccard(off, u._offSet) < 0.80);
          });
          if (fromValidDistinct) {
            if (!fromValidDistinct._offSet) fromValidDistinct._offSet = buildScenarioOffDaySet(fromValidDistinct, startWindowDate);
            if (!Array.isArray(fromValidDistinct.variants)) fromValidDistinct.variants = [];
            fromValidDistinct._shapeVec = computeShapeVector(fromValidDistinct.split, totalDays);
            fromValidDistinct._months = getScenarioMonthKeys(fromValidDistinct);
            fromValidDistinct._hasJuly = fromValidDistinct.periods.some(p => isJulyStage(p));
            fromValidDistinct._hasYearEnd = fromValidDistinct.periods.some(p => isYearEndStage(p));
            fromValidDistinct._hasApril = fromValidDistinct.periods.some(p => isAprilStage(p));
            fromValidDistinct._isBalanced = isProportionallyBalanced(fromValidDistinct, totalDays, splitCount);
            recordPicked(fromValidDistinct);
            return;
          }
          const fromValid = validScenarios.find(s => !pickedCanonicals.has(s) && fn(s));
          if (fromValid) {
            if (!fromValid._offSet) fromValid._offSet = buildScenarioOffDaySet(fromValid, startWindowDate);
            if (!Array.isArray(fromValid.variants)) fromValid.variants = [];
            fromValid._shapeVec = computeShapeVector(fromValid.split, totalDays);
            fromValid._months = getScenarioMonthKeys(fromValid);
            fromValid._hasJuly = fromValid.periods.some(p => isJulyStage(p));
            fromValid._hasYearEnd = fromValid.periods.some(p => isYearEndStage(p));
            fromValid._hasApril = fromValid.periods.some(p => isAprilStage(p));
            fromValid._isBalanced = isProportionallyBalanced(fromValid, totalDays, splitCount);
            recordPicked(fromValid);
            return;
          }
        }
      };

      classicSpecs.forEach(ensureClassic);

      // Passo 4.5: Completa eventuais vagas remanescentes até 10 via MMR (mantendo Jaccard < 0.80; relaxa só se a janela for mínima)
      while (uniqueScenarios.length < MAX_TOP_RESULTS) {
        if (!pickNextMMR(0.80)) break;
      }
      if (uniqueScenarios.length < MAX_TOP_RESULTS) {
        while (uniqueScenarios.length < MAX_TOP_RESULTS) {
          if (!pickNextMMR(0.90)) break;
        }
      }

      // Ordena monotonicamente por desempenho real (sempre do maior descanso para o menor)
      uniqueScenarios.sort(compareScenarios);

      // Passo 4.6: Rotula cada opção selecionada com base em suas propriedades reais (sem rótulos enganosos)
      const assigned = { july: false, yearEnd: false, april: false, balanced: false, zeroWaste: false, c10: false, c15: false, c15105: false };
      const champIsBalanced = uniqueScenarios[0] ? uniqueScenarios[0]._isBalanced : true;
      const champZeroWaste = uniqueScenarios[0] ? uniqueScenarios[0].totalWasted === 0 : true;

      uniqueScenarios.forEach((s, idx) => {
        const splitStr = s.split.join('+');
        const partStr = (s.partition || []).join('+');
        if (idx === 0) {
          s.category = 'Campeã';
          if (s._hasJuly) assigned.july = true;
          if (s._hasYearEnd) assigned.yearEnd = true;
          return;
        }
        if (splitCount === 3 && totalDays === 30 && (splitStr === '10+10+10' || partStr === '10+10+10') && !assigned.c10) {
          s.category = '10+10+10';
          assigned.c10 = true;
          return;
        }
        if (splitCount === 2 && totalDays === 30 && (splitStr === '15+15' || partStr === '15+15') && !assigned.c15) {
          s.category = '15+15';
          assigned.c15 = true;
          return;
        }
        if (splitCount === 3 && totalDays === 30 && (splitStr === '15+10+5' || partStr === '15+10+5') && !assigned.c15105) {
          s.category = '15+10+5';
          assigned.c15105 = true;
          return;
        }
        if (!champIsBalanced && splitCount > 1 && s._isBalanced && !assigned.balanced) {
          s.category = 'Campeã Equilibrada';
          assigned.balanced = true;
          return;
        }
        if (s._hasJuly && !assigned.july) {
          s.category = 'Férias de Julho';
          assigned.july = true;
          return;
        }
        if (s._hasYearEnd && !assigned.yearEnd) {
          s.category = 'Recesso Fim de Ano';
          assigned.yearEnd = true;
          return;
        }
        if (idx === 1 && s.totalOff >= maxOff - 1) {
          s.category = 'Campeã Alternativa';
          return;
        }
        if (s._hasApril && !assigned.april) {
          s.category = 'Outono / Páscoa';
          assigned.april = true;
          return;
        }
        if (!champZeroWaste && s.totalWasted === 0 && !assigned.zeroWaste) {
          s.category = 'Desperdício Zero';
          assigned.zeroWaste = true;
          return;
        }
        if (s._hasJuly) {
          s.category = 'Férias de Julho Alternativa';
        } else if (s._hasYearEnd) {
          s.category = 'Recesso Fim de Ano Alternativo';
        } else {
          s.category = 'Alta Alavancagem';
        }
      });

      // Limpa metadados temporários internos antes de retornar
      uniqueScenarios.forEach(s => {
        delete s._offSet;
        delete s._shapeVec;
        delete s._months;
        delete s._hasJuly;
        delete s._hasYearEnd;
        delete s._hasApril;
        delete s._isBalanced;
        if (Array.isArray(s.variants)) {
          s.variants.forEach(v => {
            delete v._offSet;
            delete v._similarity;
          });
        }
      });

      return uniqueScenarios;
    }

    /**
     * Identifica as melhores janelas individuais de emenda de feriados do período ativo
     * (usado no card explicativo "Melhores Janelas do Ano" acima dos cenários combinados).
     */
    getBestWindows(limit = 4) {
      const startWindowDate = this.windowStartDate ? new Date(this.windowStartDate) : new Date(this.year, 0, 1);
      let endWindowDate;
      if (this.windowEndDate) {
        endWindowDate = new Date(this.windowEndDate);
      } else if (this.windowStartDate) {
        const yrs = this.windowYears === 2 ? 2 : 1;
        endWindowDate = addDays(new Date(startWindowDate.getFullYear() + yrs, startWindowDate.getMonth(), startWindowDate.getDate()), -1);
      } else {
        endWindowDate = new Date(this.year, 11, 31);
      }

      const candidates = [];
      const evalCache = new Map();
      const dayIndex = (d) => Math.round((d - startWindowDate) / 86400000);
      const maxScanLen = 15;

      let curr = new Date(startWindowDate);
      while (curr <= endWindowDate) {
        if (this.isValidStart(curr)) {
          const d = new Date(curr);
          const dIdx = dayIndex(d);
          for (let len = 1; len <= maxScanLen; len++) {
            const p = this._getCachedEval(evalCache, dIdx, d, len, 0, 0);
            if (p.isPostCinzasTrap || this.isPeriodExcluded(p)) continue;
            if (p.wastedEndDays > 0) continue;
            const extraGain = p.totalOff - p.length;
            const allHols = [...(p.holidaysJoined || []), ...(p.holidaysInside || [])];
            // Uma semana comum Seg-Sex (5d -> 9d) rende +4d; janela real de feriado precisa render >= +5d
            if (extraGain < 5 || allHols.length === 0) continue;
            candidates.push({
              period: p,
              length: p.length,
              totalOff: p.totalOff,
              extraGain,
              efficiency: p.totalOff / p.length,
              effStartMs: p.effectiveStart.getTime(),
              retMs: p.returnDate.getTime()
            });
          }
        }
        curr = addDays(curr, 1);
      }

      if (candidates.length === 0) return [];

      // Seleção Peak-Anchored NMS (evita single-linkage chaining entre feriados distantes):
      // Ordena do maior ganho extra para o menor (desempate por menor duração marcada = maior eficiência)
      candidates.sort((a, b) =>
        b.extraGain - a.extraGain ||
        a.length - b.length ||
        b.totalOff - a.totalOff ||
        a.effStartMs - b.effStartMs
      );

      const overlapRatio = (a, b) => {
        const interStart = Math.max(a.effStartMs, b.effStartMs);
        const interEnd = Math.min(a.retMs, b.retMs);
        if (interEnd <= interStart) return 0;
        const interDays = (interEnd - interStart) / 86400000;
        const minDur = Math.min((a.retMs - a.effStartMs) / 86400000, (b.retMs - b.effStartMs) / 86400000);
        return minDur > 0 ? interDays / minDur : 0;
      };

      const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
      const cleanHolidayLabel = (name) => {
        if (!name) return '';
        const low = name.toLowerCase();
        if (low.includes('carnaval') || low.includes('cinzas')) return 'Carnaval';
        if (low.includes('são joão') || low.includes('sao joao')) return 'São João';
        if (low.includes('dois de julho') || low.includes('independência da bahia')) return '2 de Julho';
        if (low.includes('corpus')) return 'Corpus Christi';
        if (low.includes('paixão') || low.includes('santa') || low.includes('páscoa')) return 'Semana Santa';
        if (low.includes('tiradentes')) return 'Tiradentes';
        if (low.includes('trabalhador')) return '1º de Maio';
        if (low.includes('independência do brasil')) return '7 de Setembro';
        if (low.includes('aparecida')) return 'N. Sra. Aparecida';
        if (low.includes('servidor')) return 'Dia do Servidor';
        if (low.includes('finados')) return 'Finados';
        if (low.includes('proclamação')) return 'Proclamação';
        if (low.includes('consciência') || low.includes('zumbi')) return 'Consciência Negra';
        if (low.includes('conceição')) return 'Conceição da Praia';
        if (low.includes('recesso')) return 'Recesso de Fim de Ano';
        if (low.includes('natal')) return 'Natal';
        if (low.includes('ano novo') || low.includes('confraternização')) return 'Ano Novo';
        return name.replace(/\s*\([^)]*\)/g, '').trim();
      };

      const pickedPrimaries = [];
      const results = [];

      for (const cand of candidates) {
        if (results.length >= limit) break;
        const isRedundant = pickedPrimaries.some(prev => overlapRatio(cand, prev) >= 0.45);
        if (isRedundant) continue;

        pickedPrimaries.push(cand);

        // Busca alternativa complementar estritamente ancorada no MESMO bloco e com sobreposição nos dias marcados
        const markedOverlap = (a, b) => {
          const aS = a.period.startDate.getTime();
          const aE = a.period.endDate.getTime();
          const bS = b.period.startDate.getTime();
          const bE = b.period.endDate.getTime();
          return aS <= bE && bS <= aE;
        };
        let secondary = null;
        if (cand.length <= 5) {
          const extPool = candidates.filter(it =>
            it !== cand &&
            overlapRatio(it, cand) >= 0.50 &&
            markedOverlap(it, cand) &&
            it.length >= cand.length + 4 &&
            it.length <= 15 &&
            it.extraGain >= cand.extraGain
          ).sort((a, b) => b.extraGain - a.extraGain || a.length - b.length || a.effStartMs - b.effStartMs);
          if (extPool.length > 0) secondary = extPool[0];
        } else if (cand.length >= 8) {
          const compactPool = candidates.filter(it =>
            it !== cand &&
            overlapRatio(it, cand) >= 0.50 &&
            markedOverlap(it, cand) &&
            it.length <= 5 &&
            it.extraGain >= Math.max(5, cand.extraGain - 4)
          ).sort((a, b) => b.extraGain - a.extraGain || a.length - b.length || a.effStartMs - b.effStartMs);
          if (compactPool.length > 0) secondary = compactPool[0];
        }

        const holSet = new Set();
        const addHolsFrom = (item) => {
          if (!item) return;
          const list = [...(item.period.holidaysJoined || []), ...(item.period.holidaysInside || [])];
          list.forEach(h => {
            if (!h || h.type === 'ponte' || h.type === 'vespera') return;
            const lbl = cleanHolidayLabel(h.name);
            if (lbl) holSet.add(lbl);
          });
        };
        addHolsFrom(cand);
        if (holSet.size === 0) {
          const fallbackList = [...(cand.period.holidaysJoined || []), ...(cand.period.holidaysInside || [])];
          fallbackList.forEach(h => {
            const lbl = cleanHolidayLabel(h.name);
            if (lbl) holSet.add(lbl);
          });
        }
        const holNames = Array.from(holSet).slice(0, 3);
        const title = holNames.length > 0 ? holNames.join(' + ') : 'Emenda Estratégica';

        const pStart = cand.period.effectiveStart;
        const pEnd = addDays(cand.period.returnDate, -1);
        const mStart = MONTH_SHORT[pStart.getMonth()];
        const mEnd = MONTH_SHORT[pEnd.getMonth()];
        const monthLabel = mStart === mEnd
          ? `${mStart}/${pStart.getFullYear()}`
          : `${mStart}–${mEnd}/${pEnd.getFullYear()}`;

        const toSummary = (it) => ({
          markDays: it.length,
          totalOff: it.totalOff,
          extraGain: it.extraGain,
          leverage: (it.totalOff / it.length).toFixed(1),
          startDate: it.period.startDate,
          endDate: it.period.endDate,
          effectiveStart: it.period.effectiveStart,
          returnDate: it.period.returnDate
        });

        results.push({
          title,
          monthLabel,
          holidays: holNames,
          peakGain: cand.extraGain,
          peakEfficiency: cand.efficiency,
          primary: toSummary(cand),
          secondary: secondary ? toSummary(secondary) : null
        });
      }

      return results;
    }

    /**
     * Resolve a janela temporal ativa (início e fim) de forma idêntica ao motor principal.
     */
    _getWindowBounds() {
      const startWindowDate = this.windowStartDate ? new Date(this.windowStartDate) : new Date(this.year, 0, 1);
      let endWindowDate;
      if (this.windowEndDate) {
        endWindowDate = new Date(this.windowEndDate);
      } else if (this.windowStartDate) {
        const yrs = this.windowYears === 2 ? 2 : 1;
        endWindowDate = addDays(new Date(startWindowDate.getFullYear() + yrs, startWindowDate.getMonth(), startWindowDate.getDate()), -1);
      } else {
        endWindowDate = new Date(this.year, 11, 31);
      }
      return { startWindowDate, endWindowDate };
    }

    /**
     * Limpa o nome do feriado para rótulos curtos e legíveis no planejamento guiado.
     */
    _cleanHolidayShortName(name) {
      if (!name) return '';
      const low = name.toLowerCase();
      if (low.includes('carnaval') || low.includes('cinzas')) return 'Carnaval';
      if (low.includes('são joão') || low.includes('sao joao')) return 'São João';
      if (low.includes('dois de julho') || low.includes('independência da bahia')) return '2 de Julho';
      if (low.includes('corpus')) return 'Corpus Christi';
      if (low.includes('paixão') || low.includes('santa') || low.includes('páscoa')) return 'Semana Santa';
      if (low.includes('tiradentes')) return 'Tiradentes';
      if (low.includes('trabalhador')) return '1º de Maio';
      if (low.includes('independência do brasil')) return '7 de Setembro';
      if (low.includes('aparecida')) return 'N. Sra. Aparecida';
      if (low.includes('servidor')) return 'Dia do Servidor';
      if (low.includes('finados')) return 'Finados';
      if (low.includes('proclamação')) return 'Proclamação';
      if (low.includes('consciência') || low.includes('zumbi')) return 'Consciência Negra';
      if (low.includes('conceição')) return 'Conceição da Praia';
      if (low.includes('recesso')) return 'Recesso de Fim de Ano';
      if (low.includes('natal')) return 'Natal';
      if (low.includes('ano novo') || low.includes('confraternização')) return 'Ano Novo';
      return name.replace(/\s*\([^)]*\)/g, '').trim();
    }

    /**
     * Descreve o rótulo amigável e feriados principais de uma etapa individual.
     */
    _describeStageOption(period) {
      const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
      const pStart = period.effectiveStart || period.startDate;
      const pEnd = addDays(period.returnDate, -1);
      const mStart = MONTH_SHORT[pStart.getMonth()];
      const mEnd = MONTH_SHORT[pEnd.getMonth()];
      const monthLabel = mStart === mEnd
        ? `${mStart}/${pStart.getFullYear()}`
        : `${mStart}–${mEnd}/${pEnd.getFullYear()}`;

      const holSet = new Set();
      const joined = period.holidaysJoined || [];
      const inside = period.holidaysInside || [];
      joined.forEach(h => {
        if (!h || h.type === 'ponte' || h.type === 'vespera') return;
        const lbl = this._cleanHolidayShortName(h.name);
        if (lbl) holSet.add(lbl);
      });
      if (holSet.size === 0) {
        [...joined, ...inside].forEach(h => {
          if (!h) return;
          const lbl = this._cleanHolidayShortName(h.name);
          if (lbl) holSet.add(lbl);
        });
      }
      const holidayNames = Array.from(holSet).slice(0, 3);
      const holidayLabel = holidayNames.length > 0 ? holidayNames.join(' + ') : `Férias em ${monthLabel}`;
      return { monthLabel, holidayNames, holidayLabel };
    }

    /**
     * Modo Guiado ("Montar por Etapas") — Solver Exato com Lookahead (Fix-and-Optimize)
     * Calcula as melhores opções para a próxima etapa a escolher, respeitando:
     * - Todas as etapas já travadas (`lockedPeriods`) com disjunção estrita em [effectiveStart, returnDate) + effectiveMinGap
     * - Todos os filtros do cockpit (excludedPeriods, Anti-Fadiga, feriados, Recesso, janela customizada)
     * - Lookahead exato via tabelas prefixo/sufixo DP (pref1/suff1/pref2/suff2): informa o teto REAL garantido do ano
     *   e descarta automaticamente opções que criariam becos sem saída para o restante da cota.
     */
    getStepOptions(totalDays, splitCount, lockedPeriods = [], options = {}) {
      const safeTotalDays = Math.max(0, parseInt(totalDays, 10) || 0);
      const effectiveSplitCount = safeTotalDays > 0
        ? Math.max(1, Math.min(parseInt(splitCount, 10) || 1, safeTotalDays))
        : Math.max(1, parseInt(splitCount, 10) || 1);
      totalDays = safeTotalDays;
      splitCount = effectiveSplitCount;

      const limit = options.limit || 9;
      const monthFilter = options.monthFilter || 'all';
      const durationFilter = options.durationFilter || 'all';
      const { startWindowDate, endWindowDate } = this._getWindowBounds();

      const lockedList = Array.isArray(lockedPeriods) ? lockedPeriods.filter(Boolean) : [];
      const usedDays = lockedList.reduce((acc, p) => acc + (p.length || 0), 0);
      const remDays = totalDays - usedDays;
      const remStages = splitCount - lockedList.length;

      if (remStages <= 0 || remDays < remStages || totalDays <= 0) {
        return {
          stepIndex: lockedList.length,
          totalSteps: splitCount,
          usedDays,
          remainingDays: Math.max(0, remDays),
          remainingStages: Math.max(0, remStages),
          globalBestTotalOff: 0,
          totalFeasibleCount: 0,
          options: []
        };
      }

      const dayIndex = (d) => Math.round((d - startWindowDate) / 86400000);
      const evalCache = new Map();
      const minGap = this.distributeThroughoutYear ? (splitCount === 2 ? 75 : 60) : 0;
      const effectiveMinGap = Math.max(1, minGap);
      const offset = 60;
      const totalWindowDays = Math.round((endWindowDate - startWindowDate) / 86400000);
      const maxDay = Math.max(480, totalWindowDays + offset + 140);

      // Reavalia etapas travadas como períodos-base (sem banco de horas prematuro) e calcula limites estritos
      const lockedBounds = lockedList.map(lp => {
        const baseP = (lp.compDaysApplied && lp.compDaysApplied > 0)
          ? this.evaluatePeriod(normalizeDate(lp.startDate), lp.length, 0, 0)
          : lp;
        return {
          period: baseP,
          effIdx: dayIndex(baseP.effectiveStart),
          retIdx: dayIndex(baseP.returnDate)
        };
      });

      const lockedOff = lockedBounds.reduce((acc, b) => acc + b.period.totalOff, 0);
      const lockedWork = lockedBounds.reduce((acc, b) => acc + (b.period.workingDaysSaved || 0), 0);
      const lockedWasted = lockedBounds.reduce((acc, b) => acc + b.period.wastedEndDays, 0);
      const lockedQual = lockedBounds.reduce((acc, b) => acc + (b.period.qualityScore || 0), 0);

      const isDisjointFromLocked = (effIdx, retIdx) => {
        for (let i = 0; i < lockedBounds.length; i++) {
          const lb = lockedBounds[i];
          const beforeOk = (retIdx + effectiveMinGap) <= lb.effIdx;
          const afterOk = (lb.retIdx + effectiveMinGap) <= effIdx;
          if (!beforeOk && !afterOk) return false;
        }
        return true;
      };

      const minStepLen = remStages === 1 ? remDays : 1;
      const maxStepLen = remStages === 1 ? remDays : (remDays - (remStages - 1));

      const validStartDates = [];
      let scanCurr = new Date(startWindowDate);
      while (scanCurr <= endWindowDate) {
        if (this.isValidStart(scanCurr)) {
          validStartDates.push({ date: new Date(scanCurr), idx: dayIndex(scanCurr) });
        }
        scanCurr = addDays(scanCurr, 1);
      }

      const cleanByLen = {};
      const allByLen = {};
      for (let len = 1; len <= maxStepLen; len++) {
        cleanByLen[len] = [];
        allByLen[len] = [];
        for (let di = 0; di < validStartDates.length; di++) {
          const { date: d, idx: dIdx } = validStartDates[di];
          const period = this._getCachedEval(evalCache, dIdx, d, len, 0, 0);
          if (this.isPeriodExcluded(period)) continue;
          const effIdx = dayIndex(period.effectiveStart);
          const retIdx = dayIndex(period.returnDate);
          if (!isDisjointFromLocked(effIdx, retIdx)) continue;
          const entry = {
            period,
            length: len,
            effStartIdx: effIdx,
            returnIdx: retIdx,
            effOff: effIdx + offset,
            retOff: retIdx + offset,
            totalOff: period.totalOff,
            work: period.workingDaysSaved,
            wasted: period.wastedEndDays,
            qual: period.qualityScore
          };
          if (entry.effOff < 0 || entry.retOff < 0 || entry.retOff > maxDay) continue;
          allByLen[len].push(entry);
          if (!period.isPostCinzasTrap) {
            cleanByLen[len].push(entry);
          }
        }
      }

      const buildFeasible = (sourceByLen) => {
        const feasible = [];

        if (remStages === 1) {
          const list = sourceByLen[remDays] || [];
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            let finalOff = lockedOff + c.totalOff;
            let finalWork = lockedWork + c.work;
            let finalWasted = lockedWasted + c.wasted;
            let finalQual = lockedQual + c.qual;
            let compApplied = 0;

            if (this.compensationDays > 0) {
              const chrono = [...lockedBounds.map(b => b.period), c.period]
                .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
              const alloc = this._allocateCompensationToPeriods(chrono, this.compensationDays, minGap, effectiveMinGap, startWindowDate, evalCache);
              if (alloc) {
                finalOff = alloc.totalOff;
                finalWork = alloc.workingDaysSaved;
                finalWasted = alloc.totalWasted;
                finalQual = alloc.totalQualityScore;
                compApplied = this.compensationDays;
              }
            }

            feasible.push({
              period: c.period,
              effOff: c.effOff,
              retOff: c.retOff,
              maxAchievableTotalOff: finalOff,
              maxAchievableWork: finalWork,
              minAchievableWasted: finalWasted,
              maxAchievableQual: finalQual,
              compIncludedInCeiling: compApplied > 0,
              bestCompletion: []
            });
          }
          return feasible;
        }

        // Tabelas exatas pref1[v][t] e suff1[v][t] para 1 etapa restante
        const pref1 = Array.from({ length: maxStepLen + 1 }, () => new Array(maxDay + 1).fill(null));
        const suff1 = Array.from({ length: maxStepLen + 1 }, () => new Array(maxDay + 1).fill(null));

        for (let v = 1; v <= maxStepLen; v++) {
          const arr = sourceByLen[v] || [];
          const pRow = pref1[v];
          const sRow = suff1[v];
          for (let i = 0; i < arr.length; i++) {
            const e = arr[i];
            const curP = pRow[e.retOff];
            if (!curP || compareState(e.totalOff, e.work, e.wasted, e.qual, curP.totalOff, curP.work, curP.wasted, curP.qual) > 0) {
              pRow[e.retOff] = { totalOff: e.totalOff, work: e.work, wasted: e.wasted, qual: e.qual, periods: [e.period] };
            }
            const curS = sRow[e.effOff];
            if (!curS || compareState(e.totalOff, e.work, e.wasted, e.qual, curS.totalOff, curS.work, curS.wasted, curS.qual) > 0) {
              sRow[e.effOff] = { totalOff: e.totalOff, work: e.work, wasted: e.wasted, qual: e.qual, periods: [e.period] };
            }
          }
          for (let t = 1; t <= maxDay; t++) {
            const prev = pRow[t - 1];
            const cur = pRow[t];
            if (prev && (!cur || compareState(prev.totalOff, prev.work, prev.wasted, prev.qual, cur.totalOff, cur.work, cur.wasted, cur.qual) > 0)) {
              pRow[t] = prev;
            }
          }
          for (let t = maxDay - 1; t >= 0; t--) {
            const nxt = sRow[t + 1];
            const cur = sRow[t];
            if (nxt && (!cur || compareState(nxt.totalOff, nxt.work, nxt.wasted, nxt.qual, cur.totalOff, cur.work, cur.wasted, cur.qual) > 0)) {
              sRow[t] = nxt;
            }
          }
        }

        if (remStages === 2) {
          for (let L = minStepLen; L <= maxStepLen; L++) {
            const remV = remDays - L;
            if (remV < 1 || remV > maxStepLen) continue;
            const arr = sourceByLen[L] || [];
            const pRow = pref1[remV];
            const sRow = suff1[remV];
            for (let i = 0; i < arr.length; i++) {
              const c = arr[i];
              const beforeIdx = c.effOff - effectiveMinGap;
              const afterIdx = c.retOff + effectiveMinGap;
              const before = beforeIdx >= 0 ? pRow[Math.min(beforeIdx, maxDay)] : null;
              const after = afterIdx <= maxDay ? sRow[Math.max(0, afterIdx)] : null;

              let bestRem = before;
              if (after && (!bestRem || compareState(after.totalOff, after.work, after.wasted, after.qual, bestRem.totalOff, bestRem.work, bestRem.wasted, bestRem.qual) > 0)) {
                bestRem = after;
              }
              if (!bestRem) continue;

              feasible.push({
                period: c.period,
                effOff: c.effOff,
                retOff: c.retOff,
                maxAchievableTotalOff: lockedOff + c.totalOff + bestRem.totalOff,
                maxAchievableWork: lockedWork + c.work + bestRem.work,
                minAchievableWasted: lockedWasted + c.wasted + bestRem.wasted,
                maxAchievableQual: lockedQual + c.qual + bestRem.qual,
                compIncludedInCeiling: false,
                bestCompletion: bestRem.periods
              });
            }
          }
          return feasible;
        }

        // remStages === 3: pré-computa pref2[v][t] e suff2[v][t] (2 etapas restantes antes ou depois de c)
        const maxPairV = remDays - 1;
        const pref2 = Array.from({ length: maxPairV + 1 }, () => new Array(maxDay + 1).fill(null));
        const suff2 = Array.from({ length: maxPairV + 1 }, () => new Array(maxDay + 1).fill(null));

        for (let v = 2; v <= maxPairV; v++) {
          const p2Row = pref2[v];
          const s2Row = suff2[v];
          const maxSingle = Math.min(maxStepLen, v - 1);

          for (let L2 = 1; L2 <= maxSingle; L2++) {
            const L1 = v - L2;
            if (L1 < 1 || L1 > maxStepLen) continue;
            const prevRow = pref1[L1];
            const arr2 = sourceByLen[L2] || [];
            for (let i = 0; i < arr2.length; i++) {
              const pB = arr2[i];
              const lim = pB.effOff - effectiveMinGap;
              if (lim < 0) continue;
              const prev = prevRow[Math.min(lim, maxDay)];
              if (!prev) continue;
              const off = prev.totalOff + pB.totalOff;
              const wrk = prev.work + pB.work;
              const wst = prev.wasted + pB.wasted;
              const ql = prev.qual + pB.qual;
              const cur = p2Row[pB.retOff];
              if (!cur || compareState(off, wrk, wst, ql, cur.totalOff, cur.work, cur.wasted, cur.qual) > 0) {
                p2Row[pB.retOff] = { totalOff: off, work: wrk, wasted: wst, qual: ql, periods: [...prev.periods, pB.period] };
              }
            }
          }
          for (let t = 1; t <= maxDay; t++) {
            const prev = p2Row[t - 1];
            const cur = p2Row[t];
            if (prev && (!cur || compareState(prev.totalOff, prev.work, prev.wasted, prev.qual, cur.totalOff, cur.work, cur.wasted, cur.qual) > 0)) {
              p2Row[t] = prev;
            }
          }

          for (let L1 = 1; L1 <= maxSingle; L1++) {
            const L2 = v - L1;
            if (L2 < 1 || L2 > maxStepLen) continue;
            const nextRow = suff1[L2];
            const arr1 = sourceByLen[L1] || [];
            for (let i = 0; i < arr1.length; i++) {
              const pA = arr1[i];
              const lim = pA.retOff + effectiveMinGap;
              if (lim > maxDay) continue;
              const nxt = nextRow[Math.max(0, lim)];
              if (!nxt) continue;
              const off = pA.totalOff + nxt.totalOff;
              const wrk = pA.work + nxt.work;
              const wst = pA.wasted + nxt.wasted;
              const ql = pA.qual + nxt.qual;
              const cur = s2Row[pA.effOff];
              if (!cur || compareState(off, wrk, wst, ql, cur.totalOff, cur.work, cur.wasted, cur.qual) > 0) {
                s2Row[pA.effOff] = { totalOff: off, work: wrk, wasted: wst, qual: ql, periods: [pA.period, ...nxt.periods] };
              }
            }
          }
          for (let t = maxDay - 1; t >= 0; t--) {
            const nxt = s2Row[t + 1];
            const cur = s2Row[t];
            if (nxt && (!cur || compareState(nxt.totalOff, nxt.work, nxt.wasted, nxt.qual, cur.totalOff, cur.work, cur.wasted, cur.qual) > 0)) {
              s2Row[t] = nxt;
            }
          }
        }

        // Para cada candidato c de comprimento L, avalia os 3 casos exaustivos: (2,0), (0,2), (1,1)
        for (let L = minStepLen; L <= maxStepLen; L++) {
          const remV = remDays - L;
          if (remV < 2 || remV > maxPairV) continue;
          const arr = sourceByLen[L] || [];
          const p2Row = pref2[remV];
          const s2Row = suff2[remV];

          for (let i = 0; i < arr.length; i++) {
            const c = arr[i];
            const beforeIdx = c.effOff - effectiveMinGap;
            const afterIdx = c.retOff + effectiveMinGap;
            const safeBefore = beforeIdx >= 0 ? Math.min(beforeIdx, maxDay) : -1;
            const safeAfter = afterIdx <= maxDay ? Math.max(0, afterIdx) : -1;

            let bestRem = null;
            const consider = (candRem) => {
              if (!candRem) return;
              if (!bestRem || compareState(candRem.totalOff, candRem.work, candRem.wasted, candRem.qual, bestRem.totalOff, bestRem.work, bestRem.wasted, bestRem.qual) > 0) {
                bestRem = candRem;
              }
            };

            // Caso A: ambas as etapas restantes antes de c
            if (safeBefore >= 0) consider(p2Row[safeBefore]);
            // Caso B: ambas as etapas restantes depois de c
            if (safeAfter >= 0) consider(s2Row[safeAfter]);
            // Caso C: 1 etapa antes e 1 etapa depois de c
            if (safeBefore >= 0 && safeAfter >= 0) {
              const maxV1 = Math.min(maxStepLen, remV - 1);
              for (let v1 = 1; v1 <= maxV1; v1++) {
                const v2 = remV - v1;
                if (v2 < 1 || v2 > maxStepLen) continue;
                const left = pref1[v1][safeBefore];
                if (!left) continue;
                const right = suff1[v2][safeAfter];
                if (!right) continue;
                consider({
                  totalOff: left.totalOff + right.totalOff,
                  work: left.work + right.work,
                  wasted: left.wasted + right.wasted,
                  qual: left.qual + right.qual,
                  periods: [...left.periods, ...right.periods]
                });
              }
            }

            if (!bestRem) continue;

            feasible.push({
              period: c.period,
              effOff: c.effOff,
              retOff: c.retOff,
              maxAchievableTotalOff: lockedOff + c.totalOff + bestRem.totalOff,
              maxAchievableWork: lockedWork + c.work + bestRem.work,
              minAchievableWasted: lockedWasted + c.wasted + bestRem.wasted,
              maxAchievableQual: lockedQual + c.qual + bestRem.qual,
              compIncludedInCeiling: false,
              bestCompletion: bestRem.periods
            });
          }
        }
        return feasible;
      };

      let feasibleAll = buildFeasible(cleanByLen);
      if (feasibleAll.length === 0) {
        feasibleAll = buildFeasible(allByLen);
      }

      if (feasibleAll.length === 0) {
        return {
          stepIndex: lockedList.length,
          totalSteps: splitCount,
          usedDays,
          remainingDays: remDays,
          remainingStages: remStages,
          globalBestTotalOff: 0,
          totalFeasibleCount: 0,
          options: []
        };
      }

      // Ordenação lexicográfica exata: teto global garantido -> dias úteis -> desperdício zero -> ganho da própria etapa
      feasibleAll.sort((a, b) => {
        const cmp = compareState(
          b.maxAchievableTotalOff, b.maxAchievableWork, b.minAchievableWasted, b.maxAchievableQual,
          a.maxAchievableTotalOff, a.maxAchievableWork, a.minAchievableWasted, a.maxAchievableQual
        );
        if (cmp !== 0) return cmp;
        const gainA = a.period.totalOff - a.period.length;
        const gainB = b.period.totalOff - b.period.length;
        if (gainB !== gainA) return gainB - gainA;
        if (a.period.wastedEndDays !== b.period.wastedEndDays) return a.period.wastedEndDays - b.period.wastedEndDays;
        return a.period.startDate.getTime() - b.period.startDate.getTime();
      });

      const globalBestTotalOff = feasibleAll[0].maxAchievableTotalOff;

      // Aplica filtros opcionais de trimestre/mês e faixa de duração do painel guiado
      const matchesMonthFilter = (p) => {
        if (!monthFilter || monthFilter === 'all') return true;
        const m = p.startDate.getMonth();
        const mEnd = p.endDate.getMonth();
        if (monthFilter === 'jan_mar') return (m >= 0 && m <= 2) || (mEnd >= 0 && mEnd <= 2);
        if (monthFilter === 'abr_jun') return (m >= 3 && m <= 5) || (mEnd >= 3 && mEnd <= 5);
        if (monthFilter === 'jul_set') return (m >= 6 && m <= 8) || (mEnd >= 6 && mEnd <= 8);
        if (monthFilter === 'out_dez') return (m >= 9 && m <= 11) || (mEnd >= 9 && mEnd <= 11);
        const num = parseInt(monthFilter, 10);
        if (!isNaN(num)) return m === num || mEnd === num;
        return true;
      };

      const matchesDurationFilter = (p) => {
        if (!durationFilter || durationFilter === 'all' || remStages === 1) return true;
        if (durationFilter === 'short') return p.length <= 5;
        if (durationFilter === 'medium') return p.length >= 6 && p.length <= 12;
        if (durationFilter === 'long') return p.length >= 13;
        return true;
      };

      const filtered = feasibleAll.filter(item => matchesMonthFilter(item.period) && matchesDurationFilter(item.period));
      if (filtered.length === 0) {
        return {
          stepIndex: lockedList.length,
          totalSteps: splitCount,
          usedDays,
          remainingDays: remDays,
          remainingStages: remStages,
          globalBestTotalOff,
          totalFeasibleCount: feasibleAll.length,
          options: []
        };
      }

      // Deduplicação de micro-variações na mesma etapa (evita mostrar 5 datas deslocadas de ±1d na mesma janela)
      const stageOverlap = (a, b) => {
        const interStart = Math.max(a.effOff, b.effOff);
        const interEnd = Math.min(a.retOff, b.retOff);
        if (interEnd <= interStart) return 0;
        const inter = interEnd - interStart;
        const union = (a.retOff - a.effOff) + (b.retOff - b.effOff) - inter;
        return union > 0 ? inter / union : 0;
      };

      const deduped = [];
      for (let i = 0; i < filtered.length; i++) {
        const cand = filtered[i];
        const isNearClone = deduped.some(kept => {
          const jacc = stageOverlap(cand, kept);
          const diffLen = Math.abs(cand.period.length - kept.period.length);
          const diffStart = Math.abs(cand.effOff - kept.effOff);
          return (jacc >= 0.78 && diffLen <= 2) || (jacc >= 0.92 && diffLen <= 3 && diffStart <= 2);
        });
        if (!isNearClone) deduped.push(cand);
      }

      // Seleção MMR adaptativa para oferecer tanto o ótimo global quanto escolhas em diferentes meses e durações
      const topCeil = deduped[0].maxAchievableTotalOff;
      const scale = Math.max(3, Math.round(topCeil * 0.12));
      const picked = [deduped[0]];
      const pickedSet = new Set([deduped[0]]);
      const monthUsage = new Map();
      const registerMonth = (item) => {
        const key = `${item.period.startDate.getFullYear()}-${item.period.startDate.getMonth()}`;
        monthUsage.set(key, (monthUsage.get(key) || 0) + 1);
      };
      registerMonth(deduped[0]);

      while (picked.length < limit && picked.length < deduped.length) {
        let bestCand = null;
        let bestScore = -Infinity;
        for (let i = 0; i < deduped.length; i++) {
          const cand = deduped[i];
          if (pickedSet.has(cand)) continue;
          let maxOv = 0;
          for (let j = 0; j < picked.length; j++) {
            const ov = stageOverlap(cand, picked[j]);
            if (ov > maxOv) maxOv = ov;
          }
          // Permite no máximo uma 2ª duração bem distinta (ex: 10d vs 16d) na mesma janela de feriado
          const sameBlockCount = picked.filter(u => stageOverlap(cand, u) >= 0.45).length;
          if (sameBlockCount >= 2) continue;
          if (maxOv >= 0.80) continue;

          const gap = Math.max(0, topCeil - cand.maxAchievableTotalOff);
          const optScore = Math.exp(-gap / scale) + (cand.period.wastedEndDays === 0 ? 0.025 : 0);
          const calDiv = 1 - maxOv;
          const mKey = `${cand.period.startDate.getFullYear()}-${cand.period.startDate.getMonth()}`;
          const mBonus = 0.22 / (1 + (monthUsage.get(mKey) || 0) * 2.0);
          const classicLenBonus = (cand.period.length === 10 || cand.period.length === 15 || cand.period.length === 5) ? 0.04 : 0;
          const julyOrDecBonus = (isJulyStage(cand.period) || isYearEndStage(cand.period)) ? 0.06 : 0;
          const score = (0.52 * optScore) + (0.28 * calDiv) + mBonus + classicLenBonus + julyOrDecBonus;
          if (score > bestScore) {
            bestScore = score;
            bestCand = cand;
          }
        }
        if (!bestCand) break;
        picked.push(bestCand);
        pickedSet.add(bestCand);
        registerMonth(bestCand);
      }

      // Mantém ordenação limpa do maior potencial global para o menor
      picked.sort((a, b) => compareState(
        b.maxAchievableTotalOff, b.maxAchievableWork, b.minAchievableWasted, b.maxAchievableQual,
        a.maxAchievableTotalOff, a.maxAchievableWork, a.minAchievableWasted, a.maxAchievableQual
      ));

      const formattedOptions = picked.map((item, idx) => {
        const meta = this._describeStageOption(item.period);
        const isOptimalCeiling = item.maxAchievableTotalOff === globalBestTotalOff;
        let badge = '';
        if (idx === 0 && isOptimalCeiling) badge = 'Máximo do Ano';
        else if (isOptimalCeiling) badge = 'Teto Máximo';
        else if (isJulyStage(item.period)) badge = 'Férias de Julho';
        else if (isYearEndStage(item.period)) badge = 'Fim de Ano';
        else if (item.period.wastedEndDays === 0 && (item.period.totalOff - item.period.length) >= 6) badge = 'Alta Emenda';
        else if (item.period.wastedEndDays === 0) badge = 'Desperdício Zero';
        else badge = 'Alternativa Sazonal';

        return {
          period: item.period,
          maxAchievableTotalOff: item.maxAchievableTotalOff,
          maxAchievableWork: item.maxAchievableWork,
          minAchievableWasted: item.minAchievableWasted,
          compIncludedInCeiling: item.compIncludedInCeiling,
          isOptimalCeiling,
          bestCompletion: item.bestCompletion,
          monthLabel: meta.monthLabel,
          holidayNames: meta.holidayNames,
          holidayLabel: meta.holidayLabel,
          badge
        };
      });

      return {
        stepIndex: lockedList.length,
        totalSteps: splitCount,
        usedDays,
        remainingDays: remDays,
        remainingStages: remStages,
        globalBestTotalOff,
        totalFeasibleCount: feasibleAll.length,
        options: formattedOptions
      };
    }

    /**
     * Monta um objeto de cenário 100% padrão e validado a partir das etapas escolhidas pelo servidor
     * no modo guiado ("Montar por Etapas"), ordenando cronologicamente e alocando Banco de Horas.
     */
    buildCustomScenarioFromPeriods(selectedPeriods, totalDays) {
      if (!Array.isArray(selectedPeriods) || selectedPeriods.length === 0) return null;
      const { startWindowDate, endWindowDate } = this._getWindowBounds();
      const splitCount = selectedPeriods.length;
      const minGap = this.distributeThroughoutYear ? (splitCount === 2 ? 75 : 60) : 0;
      const effectiveMinGap = Math.max(1, minGap);

      // Reavalia base (sem banco de horas) e ordena cronologicamente
      const baseChrono = selectedPeriods.map(p =>
        this.evaluatePeriod(normalizeDate(p.startDate), p.length, 0, 0)
      ).sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

      const sumLen = baseChrono.reduce((acc, p) => acc + p.length, 0);
      const resolvedTotalDays = totalDays === undefined || totalDays === null ? sumLen : totalDays;
      if (sumLen !== resolvedTotalDays) return null;
      totalDays = resolvedTotalDays;

      for (let i = 0; i < baseChrono.length; i++) {
        if (this.isPeriodExcluded(baseChrono[i])) return null;
        if (i > 0) {
          const gap = Math.round((baseChrono[i].effectiveStart.getTime() - baseChrono[i - 1].returnDate.getTime()) / 86400000);
          if (gap < effectiveMinGap) return null;
        }
      }

      const evalCache = new Map();
      let finalPeriods = baseChrono;
      let actualComp = 0;
      if (this.compensationDays > 0) {
        const allocated = this._allocateCompensationToPeriods(baseChrono, this.compensationDays, minGap, effectiveMinGap, startWindowDate, evalCache);
        if (allocated) {
          finalPeriods = allocated.periods;
          actualComp = this.compensationDays;
        }
      }

      const finalTotalOff = finalPeriods.reduce((acc, p) => acc + p.totalOff, 0);
      const finalWork = finalPeriods.reduce((acc, p) => acc + (p.workingDaysSaved || 0), 0);
      const finalWasted = finalPeriods.reduce((acc, p) => acc + p.wastedEndDays, 0);
      const finalQual = finalPeriods.reduce((acc, p) => acc + (p.qualityScore || 0), 0);
      const splitArr = finalPeriods.map(p => p.length);
      const effectiveTotalDays = totalDays + actualComp;

      return {
        split: splitArr,
        partition: splitArr.slice().sort((a, b) => b - a),
        periods: finalPeriods,
        totalOff: finalTotalOff,
        workingDaysSaved: finalWork,
        totalQualityScore: finalQual,
        vacationDays: totalDays,
        compensationDays: actualComp,
        extraGain: finalTotalOff - effectiveTotalDays,
        totalWasted: finalWasted,
        leverage: (finalTotalOff / effectiveTotalDays).toFixed(2),
        windowStartDate: startWindowDate,
        windowEndDate: endWindowDate,
        category: 'Personalizado por Etapas',
        isGuidedCustom: true,
        variants: []
      };
    }

    /**
     * Aloca `budget` dias de banco de horas sobre um array de períodos já escolhidos,
     * testando posicionamento ANTES e DEPOIS de cada etapa bem como FRACIONAMENTO entre etapas,
     * respeitando rigorosamente o espaçamento mínimo (`effectiveMinGap`) e períodos excluídos.
     */
    _allocateCompensationToPeriods(basePeriods, budget, minGap, effectiveMinGap, startWindowDate = null, evalCache = null, compStageCache = null) {
      if (!basePeriods || basePeriods.length === 0 || budget <= 0) return null;
      const n = basePeriods.length;
      const winStart = startWindowDate || this.windowStartDate || new Date(this.year, 0, 1);
      const dayIndex = (d) => Math.round((d - winStart) / 86400000);

      // Gera as opções pré-avaliadas por etapa i e quantidade b em [0..budget] (com memoização entre combinações)
      const stageOpts = new Array(n);
      for (let i = 0; i < n; i++) {
        const bp = basePeriods[i];
        const prevCompB = bp.compDaysBefore || 0;
        const prevCompA = bp.compDaysAfter !== undefined ? bp.compDaysAfter : (bp.compDaysApplied || 0);
        const dIdx = dayIndex(bp.startDate);
        const cacheKey = compStageCache ? `${dIdx}_${bp.length}_${prevCompA}_${prevCompB}_${budget}` : null;

        if (compStageCache && compStageCache.has(cacheKey)) {
          stageOpts[i] = compStageCache.get(cacheKey);
          continue;
        }

        const optsForStage = new Array(budget + 1).fill(null);
        optsForStage[0] = bp;

        for (let b = 1; b <= budget; b++) {
          let bestEv = null;
          for (let cb = 0; cb <= b; cb++) {
            const ca = b - cb;
            const ev = evalCache
              ? this._getCachedEval(evalCache, dIdx, bp.startDate, bp.length, prevCompA + ca, prevCompB + cb)
              : this.evaluatePeriod(bp.startDate, bp.length, prevCompA + ca, prevCompB + cb);
            if (this.isCompPeriodExcluded(ev)) continue;
            if (!bestEv || compareState(ev.totalOff, ev.workingDaysSaved, ev.wastedEndDays, ev.qualityScore, bestEv.totalOff, bestEv.workingDaysSaved, bestEv.wastedEndDays, bestEv.qualityScore) > 0) {
              bestEv = ev;
            }
          }
          optsForStage[b] = bestEv;
        }

        if (compStageCache) compStageCache.set(cacheKey, optsForStage);
        stageOpts[i] = optsForStage;
      }

      const gapValid = (pPrev, pNext) => {
        const gap = Math.round((pNext.effectiveStart.getTime() - pPrev.returnDate.getTime()) / 86400000);
        return gap >= effectiveMinGap;
      };

      let bestAssign = null;
      let bestTotalOff = -1;
      let bestWork = -1;
      let bestWasted = 9999;
      let bestQual = -999999;

      const tryCombo = (arr) => {
        for (let i = 0; i < arr.length; i++) {
          if (!arr[i]) return;
          if (i > 0 && !gapValid(arr[i - 1], arr[i])) return;
        }
        let off = 0, wrk = 0, wst = 0, ql = 0;
        for (let i = 0; i < arr.length; i++) {
          off += arr[i].totalOff;
          wrk += arr[i].workingDaysSaved || 0;
          wst += arr[i].wastedEndDays;
          ql += arr[i].qualityScore || 0;
        }
        if (compareState(off, wrk, wst, ql, bestTotalOff, bestWork, bestWasted, bestQual) > 0) {
          bestTotalOff = off;
          bestWork = wrk;
          bestWasted = wst;
          bestQual = ql;
          bestAssign = arr;
        }
      };

      if (n === 1) {
        if (stageOpts[0][budget]) tryCombo([stageOpts[0][budget]]);
      } else if (n === 2) {
        for (let b0 = 0; b0 <= budget; b0++) {
          const b1 = budget - b0;
          tryCombo([stageOpts[0][b0], stageOpts[1][b1]]);
        }
      } else if (n === 3) {
        for (let b0 = 0; b0 <= budget; b0++) {
          for (let b1 = 0; b1 <= budget - b0; b1++) {
            const b2 = budget - b0 - b1;
            tryCombo([stageOpts[0][b0], stageOpts[1][b1], stageOpts[2][b2]]);
          }
        }
      }

      if (!bestAssign) return null;
      return {
        periods: bestAssign,
        totalOff: bestTotalOff,
        workingDaysSaved: bestWork,
        totalWasted: bestWasted,
        totalQualityScore: bestQual
      };
    }

    /**
     * Aplica o banco de horas de forma cirúrgica e proporcional:
     * Avalia alocação antes/depois e fracionada entre etapas, respeitando minGap e exclusões.
     */
    _applyCompensationAndPushScenario(targetList, combo, totalDays, minGap = 0, effectiveMinGap = 1, startWindowDate = null, endWindowDate = null, evalCache = null, compStageCache = null) {
      let finalPeriods = combo.periods;
      let finalTotalOff = combo.totalOff;
      let finalWasted = combo.totalWasted;
      let finalWork = combo.work !== undefined ? combo.work : combo.periods.reduce((acc, p) => acc + (p.workingDaysSaved || 0), 0);
      let finalQual = combo.qual !== undefined ? combo.qual : combo.periods.reduce((acc, p) => acc + (p.qualityScore || 0), 0);
      let actualComp = 0;

      if (this.compensationDays > 0) {
        const allocated = this._allocateCompensationToPeriods(combo.periods, this.compensationDays, minGap, effectiveMinGap, startWindowDate, evalCache, compStageCache);
        if (allocated) {
          finalPeriods = allocated.periods;
          finalTotalOff = allocated.totalOff;
          finalWasted = allocated.totalWasted;
          finalWork = allocated.workingDaysSaved;
          finalQual = allocated.totalQualityScore;
          actualComp = this.compensationDays;
        }
      }

      const effectiveTotalDays = totalDays + actualComp;
      targetList.push({
        split: combo.split,
        partition: combo.partition || (combo.split ? combo.split.slice().sort((a, b) => b - a) : combo.periods.map(p => p.length).sort((a, b) => b - a)),
        periods: finalPeriods,
        totalOff: finalTotalOff,
        workingDaysSaved: finalWork,
        totalQualityScore: finalQual,
        vacationDays: totalDays,
        compensationDays: actualComp,
        extraGain: finalTotalOff - effectiveTotalDays,
        totalWasted: finalWasted,
        leverage: (finalTotalOff / effectiveTotalDays).toFixed(2),
        windowStartDate: startWindowDate || this.windowStartDate || new Date(this.year, 0, 1),
        windowEndDate: endWindowDate || this.windowEndDate || new Date(this.year, 11, 31)
      });
    }
  }

  return { VacationOptimizer, isJulyStage, isYearEndStage, isProportionallyBalanced };
});

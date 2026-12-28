import { useMemo, useState } from 'react';
import { computeRange, type PeriodType } from '../lib/periods';
import { hoyISO } from '../lib/format';

// Estado del filtro de período (día/semana/mes/personalizado) compartido
// por Inventario (Módulo 4) y el Dashboard (pantalla principal).
export function usePeriodFilter(initialType: PeriodType = 'MES') {
  const [periodType, setPeriodType] = useState<PeriodType>(initialType);
  const [refDate, setRefDate] = useState(hoyISO());
  const [customStart, setCustomStart] = useState(hoyISO());
  const [customEnd, setCustomEnd] = useState(hoyISO());

  const { start, end } = useMemo(
    () => computeRange(periodType, refDate, customStart, customEnd),
    [periodType, refDate, customStart, customEnd],
  );

  return {
    periodType,
    setPeriodType,
    refDate,
    setRefDate,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
    start,
    end,
  };
}

export type PeriodFilter = ReturnType<typeof usePeriodFilter>;

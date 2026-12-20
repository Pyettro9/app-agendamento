// Feriados nacionais do Brasil (fixos + móveis calculados pela Páscoa).

export type Holiday = { date: Date; name: string; optional?: boolean };

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Feriados nacionais do ano, em ordem. "optional" = ponto facultativo. */
export function nationalHolidays(year: number): Holiday[] {
  const easter = easterSunday(year);
  const list: Holiday[] = [
    { date: new Date(year, 0, 1), name: 'Confraternização Universal' },
    { date: plus(easter, -48), name: 'Carnaval (segunda)', optional: true },
    { date: plus(easter, -47), name: 'Carnaval (terça)', optional: true },
    { date: plus(easter, -2), name: 'Sexta-feira Santa' },
    { date: new Date(year, 3, 21), name: 'Tiradentes' },
    { date: new Date(year, 4, 1), name: 'Dia do Trabalho' },
    { date: plus(easter, 60), name: 'Corpus Christi', optional: true },
    { date: new Date(year, 8, 7), name: 'Independência do Brasil' },
    { date: new Date(year, 9, 12), name: 'Nossa Senhora Aparecida' },
    { date: new Date(year, 10, 2), name: 'Finados' },
    { date: new Date(year, 10, 15), name: 'Proclamação da República' },
    { date: new Date(year, 10, 20), name: 'Dia da Consciência Negra' },
    { date: new Date(year, 11, 25), name: 'Natal' },
  ];
  return list.sort((x, y) => x.date.getTime() - y.date.getTime());
}

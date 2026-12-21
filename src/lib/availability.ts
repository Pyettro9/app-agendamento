import type { BusinessHours, BusySlot } from './types';

/** "HH:MM" -> minutos desde a meia-noite */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
}

export function fromMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Cria um Date no horário local do aparelho para o dia + minutos informados. */
export function atMinutes(day: Date, minutes: number): Date {
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0);
  d.setMinutes(minutes);
  return d;
}

export type Slot = { start: Date; end: Date; label: string };

/**
 * Lista os horários livres de um dia.
 * - respeita expediente e intervalo (almoço);
 * - um serviço de N minutos precisa caber inteiro antes de fechar / do intervalo;
 * - remove horários que batem com agendamentos existentes;
 * - remove horários que batem com bloqueios da empresa (`blocks`, opcional);
 * - remove horários que já passaram (com `now`).
 */
export function computeSlots(opts: {
  day: Date;
  hours: BusinessHours | undefined;
  durationMin: number;
  stepMin: number;
  busy: BusySlot[];
  now?: Date;
  /** Essencial: bloqueios (horário, folga, feriado). */
  blocks?: BusySlot[];
  /** Plano Profissional: considera só a agenda deste profissional. */
  professionalId?: string | null;
  /** Plano Profissional ("qualquer um"): horário livre se ao menos um destes estiver livre. */
  professionalIds?: string[];
}): Slot[] {
  const { day, hours, durationMin, stepMin, busy } = opts;
  const now = opts.now ?? new Date();
  if (!hours || hours.closed || !hours.opens || !hours.closes) return [];

  const open = toMinutes(hours.opens);
  const close = toMinutes(hours.closes);
  const bStart = hours.break_start ? toMinutes(hours.break_start) : null;
  const bEnd = hours.break_end ? toMinutes(hours.break_end) : null;
  const step = Math.max(5, stepMin);

  const busyRanges = busy.map((b) => [new Date(b.starts_at).getTime(), new Date(b.ends_at).getTime()]);
  // Bloqueios valem para todos os profissionais.
  const blockRanges = (opts.blocks ?? []).map((b) => [new Date(b.starts_at).getTime(), new Date(b.ends_at).getTime()]);
  const slots: Slot[] = [];

  for (let t = open; t + durationMin <= close; t += step) {
    const end = t + durationMin;
    if (bStart !== null && bEnd !== null && t < bEnd && end > bStart) continue;

    const start = atMinutes(day, t);
    const finish = atMinutes(day, end);
    if (start.getTime() <= now.getTime()) continue;

    const s = start.getTime();
    const e = finish.getTime();
    if (blockRanges.some(([bs, be]) => s < be && e > bs)) continue;
    if (!isFreeForProfessionals(busy, busyRanges, s, e, opts.professionalId, opts.professionalIds)) continue;

    slots.push({ start, end: finish, label: fromMinutes(t) });
  }
  return slots;
}

/** Essencial: o dia inteiro está bloqueado (folga ou feriado)? */
export function isDayBlocked(day: Date, blocks: BusySlot[] | undefined): boolean {
  if (!blocks?.length) return false;
  const start = atMinutes(day, 0).getTime();
  const end = atMinutes(day, 24 * 60).getTime();
  return blocks.some((b) => new Date(b.starts_at).getTime() <= start && new Date(b.ends_at).getTime() >= end);
}

/**
 * Agenda por profissional. Sem profissional informado, qualquer ocupado bloqueia
 * (comportamento original). Ocupados sem profissional bloqueiam todos.
 */
function isFreeForProfessionals(
  busy: BusySlot[],
  ranges: number[][],
  s: number,
  e: number,
  professionalId?: string | null,
  professionalIds?: string[],
): boolean {
  const freeFor = (pid?: string) =>
    !ranges.some(([bs, be], i) => s < be && e > bs && (pid === undefined || !busy[i].professional_id || busy[i].professional_id === pid));
  if (professionalId) return freeFor(professionalId);
  if (professionalIds?.length) return professionalIds.some((pid) => freeFor(pid));
  return freeFor();
}

/** "Qualquer um": o primeiro profissional livre no horário (ordem da lista). */
export function firstFreeProfessional(busy: BusySlot[], start: Date, end: Date, professionalIds: string[]): string | null {
  const ranges = busy.map((b) => [new Date(b.starts_at).getTime(), new Date(b.ends_at).getTime()]);
  return professionalIds.find((pid) => isFreeForProfessionals(busy, ranges, start.getTime(), end.getTime(), pid)) ?? null;
}

/** Horário padrão para empresa nova: seg-sex 09-18 com almoço, sáb 09-13, dom fechado. */
export function defaultHours(): BusinessHours[] {
  return [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
    if (weekday === 0) return { weekday, closed: true, opens: null, closes: null, break_start: null, break_end: null };
    if (weekday === 6) return { weekday, closed: false, opens: '09:00', closes: '13:00', break_start: null, break_end: null };
    return { weekday, closed: false, opens: '09:00', closes: '18:00', break_start: '12:00', break_end: '13:00' };
  });
}

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function isValidTime(v: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

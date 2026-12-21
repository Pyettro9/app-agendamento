// Recursos do plano Premium: relatórios mensais, clientes sumidos, lembretes e
// exportação em planilha. Só funções puras (sem React, sem rede) para poderem
// ser testadas com `node scripts/test-reports.ts`.
// Por isso este arquivo não importa nada além de tipos.
import type { Appointment, AppointmentStatus } from './types';

/** Agendamento com o preço do serviço (centavos) — usado no faturamento. */
export type ReportAppointment = Appointment & { price_cents: number | null };

export type CountItem = { label: string; count: number };

export type MonthlyReport = {
  year: number;
  /** 0 = janeiro ... 11 = dezembro */
  month: number;
  /** Todos os agendamentos do mês, de qualquer situação. */
  total: number;
  completed: number;
  noShows: number;
  cancelled: number;
  /** Pendentes + confirmados (ainda não aconteceram ou não foram marcados). */
  open: number;
  /** Faltas / (concluídos + faltas). 0 quando não há base. */
  noShowRate: number;
  /** Soma dos preços dos concluídos, em centavos. */
  revenueCents: number;
  /** Serviços mais procurados (sem cancelados), do maior para o menor. */
  topServices: CountItem[];
  /** 7 posições, 0 = domingo. Conta agendamentos não cancelados. */
  byWeekday: number[];
  /** 24 posições (hora do início). Conta agendamentos não cancelados. */
  byHour: number[];
  /** Clientes diferentes atendidos (concluídos). */
  uniqueClients: number;
};

export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const WEEKDAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** Início (inclusive) e fim (exclusive) do mês, no fuso do aparelho. */
export function monthRange(year: number, month: number): { from: Date; to: Date } {
  return { from: new Date(year, month, 1), to: new Date(year, month + 1, 1) };
}

export function monthLabel(year: number, month: number): string {
  return `${MONTHS[month]} de ${year}`;
}

/** Mês anterior/seguinte. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

const onlyDigits = (s: string) => s.replace(/\D/g, '');

/** Chave do cliente: telefone (só dígitos, sem 55) ou, sem telefone, id/nome. */
export function clientKey(a: Pick<Appointment, 'client_phone' | 'client_id' | 'client_name'>): string {
  let d = onlyDigits(a.client_phone ?? '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  if (d.length >= 8) return `tel:${d}`;
  if (a.client_id) return `id:${a.client_id}`;
  return `nome:${a.client_name.trim().toLowerCase()}`;
}

export function buildMonthlyReport(appointments: ReportAppointment[], year: number, month: number): MonthlyReport {
  const { from, to } = monthRange(year, month);
  const list = appointments.filter((a) => {
    const t = new Date(a.starts_at);
    return t >= from && t < to;
  });
  const count = (s: AppointmentStatus) => list.filter((a) => a.status === s).length;
  const completed = count('completed');
  const noShows = count('no_show');
  const cancelled = count('cancelled');
  const active = list.filter((a) => a.status !== 'cancelled');

  const services = new Map<string, number>();
  const byWeekday = Array(7).fill(0) as number[];
  const byHour = Array(24).fill(0) as number[];
  for (const a of active) {
    const name = a.service_name.trim() || 'Sem serviço';
    services.set(name, (services.get(name) ?? 0) + 1);
    const t = new Date(a.starts_at);
    byWeekday[t.getDay()]++;
    byHour[t.getHours()]++;
  }
  const done = list.filter((a) => a.status === 'completed');

  return {
    year,
    month,
    total: list.length,
    completed,
    noShows,
    cancelled,
    open: count('pending') + count('confirmed'),
    noShowRate: completed + noShows ? noShows / (completed + noShows) : 0,
    revenueCents: done.reduce((sum, a) => sum + (a.price_cents ?? 0), 0),
    topServices: [...services.entries()]
      .map(([label, n]) => ({ label, count: n }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR')),
    byWeekday,
    byHour,
    uniqueClients: new Set(done.map(clientKey)).size,
  };
}

/** Índices dos maiores valores (empates incluídos), ignorando zeros. */
export function peaks(values: number[]): number[] {
  const max = Math.max(0, ...values);
  if (!max) return [];
  return values.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0);
}

// ---------------------------------------------------------------------------
// Clientes

export type ClientSummary = {
  key: string;
  name: string;
  phone: string | null;
  /** Atendimentos concluídos. */
  visits: number;
  noShows: number;
  /** ISO do último atendimento concluído (null se nunca concluiu). */
  lastVisit: string | null;
  /** ISO do próximo agendamento pendente/confirmado no futuro. */
  nextAppointment: string | null;
  lastService: string | null;
  spentCents: number;
};

/** Agrupa agendamentos por cliente (telefone, senão id/nome). Ordena por nome. */
export function summarizeClients(appointments: ReportAppointment[], now: Date = new Date()): ClientSummary[] {
  const map = new Map<string, ClientSummary>();
  const sorted = [...appointments].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  for (const a of sorted) {
    const key = clientKey(a);
    let c = map.get(key);
    if (!c) {
      c = { key, name: a.client_name, phone: a.client_phone, visits: 0, noShows: 0, lastVisit: null, nextAppointment: null, lastService: null, spentCents: 0 };
      map.set(key, c);
    }
    // O nome e o telefone mais recentes valem.
    if (a.client_name.trim()) c.name = a.client_name;
    if (a.client_phone) c.phone = a.client_phone;
    if (a.status === 'completed') {
      c.visits++;
      c.lastVisit = a.starts_at;
      c.lastService = a.service_name;
      c.spentCents += a.price_cents ?? 0;
    } else if (a.status === 'no_show') {
      c.noShows++;
    } else if ((a.status === 'pending' || a.status === 'confirmed') && new Date(a.starts_at) > now && !c.nextAppointment) {
      c.nextAppointment = a.starts_at;
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** Data que fica `months` meses antes de `now`. */
export function monthsAgo(now: Date, months: number): Date {
  const d = new Date(now);
  d.setMonth(d.getMonth() - months);
  return d;
}

/**
 * Clientes sumidos: último atendimento concluído há mais de `months` meses e
 * nenhum agendamento futuro marcado. Do que sumiu há mais tempo para o mais recente.
 */
export function findLostClients(appointments: ReportAppointment[], now: Date = new Date(), months = 6): ClientSummary[] {
  const cutoff = monthsAgo(now, months);
  return summarizeClients(appointments, now)
    .filter((c) => c.lastVisit && new Date(c.lastVisit) < cutoff && !c.nextAppointment)
    .sort((a, b) => a.lastVisit!.localeCompare(b.lastVisit!));
}

/** Meses inteiros desde a data (para "há 7 meses"). */
export function monthsBetween(fromIso: string, now: Date = new Date()): number {
  const d = new Date(fromIso);
  let m = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
  if (now.getDate() < d.getDate()) m--;
  return Math.max(0, m);
}

// ---------------------------------------------------------------------------
// Mensagens prontas de WhatsApp (abrem o wa.me; nada é enviado automaticamente)

const pad = (n: number) => String(n).padStart(2, '0');
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** "hoje", "amanhã" ou "no dia 23/12". */
export function relativeDay(when: Date, now: Date = new Date()): string {
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const b = new Date(when.getFullYear(), when.getMonth(), when.getDate()).getTime();
  const diff = Math.round((b - a) / 86400000);
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'amanhã';
  return `no dia ${pad(when.getDate())}/${pad(when.getMonth() + 1)}`;
}

/** "14h" ou "14h30". */
export function hourLabel(d: Date): string {
  return d.getMinutes() ? `${d.getHours()}h${pad(d.getMinutes())}` : `${d.getHours()}h`;
}

export function reminderMessage(
  a: Pick<Appointment, 'client_name' | 'service_name' | 'starts_at'>,
  businessName: string,
  now: Date = new Date(),
): string {
  const when = new Date(a.starts_at);
  const service = a.service_name.trim() ? ` (${a.service_name.trim()})` : '';
  return (
    `Olá, ${firstName(a.client_name)}! Lembrando do seu horário${service} ${relativeDay(when, now)} às ${hourLabel(when)} aqui na ${businessName}. ` +
    'Podemos confirmar sua presença? Se precisar remarcar, é só responder esta mensagem.'
  );
}

export function comebackMessage(c: Pick<ClientSummary, 'name' | 'lastService'>, businessName: string, bookingUrl?: string): string {
  const service = c.lastService ? ` para o seu ${c.lastService.toLowerCase()}` : '';
  const link = bookingUrl ? ` Agende pelo link: ${bookingUrl}` : ' Quer que eu veja um horário para você?';
  return `Olá, ${firstName(c.name)}! Aqui é da ${businessName}. Sentimos sua falta! Que tal marcar um horário${service}?${link}`;
}

// ---------------------------------------------------------------------------
// Planilha CSV (abre direto no Excel em português)

/** BOM + separador ";" + CRLF: o Excel brasileiro reconhece acentos e colunas. */
export const CSV_BOM = '\uFEFF';

/**
 * Texto que começa com = + - @ (ou tab/enter) o Excel trata como fórmula: um
 * cliente que se cadastre com o nome "=HYPERLINK(...)" viraria um link perigoso
 * na planilha do dono. Por isso esses textos ganham um apóstrofo na frente.
 * Números (typeof number) não passam por isso.
 */
export function csvCell(v: string | number | null | undefined): string {
  if (v == null) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return CSV_BOM + [header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

/** 1234 centavos -> "12,34" (número que o Excel pt-BR entende). */
export function csvMoney(cents: number | null | undefined): string {
  if (cents == null) return '';
  return (cents / 100).toFixed(2).replace('.', ',');
}

const csvDate = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
const csvTime = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const STATUS_CSV: Record<AppointmentStatus, string> = {
  pending: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  cancelled: 'Cancelado',
  completed: 'Concluído',
  no_show: 'Faltou',
};

export function appointmentsCsv(list: ReportAppointment[]): string {
  const rows = [...list]
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map((a) => [csvDate(a.starts_at), csvTime(a.starts_at), csvTime(a.ends_at), a.client_name, a.client_phone, a.service_name, STATUS_CSV[a.status], csvMoney(a.price_cents), a.notes]);
  return toCsv(['Data', 'Início', 'Fim', 'Cliente', 'Telefone', 'Serviço', 'Situação', 'Valor (R$)', 'Observações'], rows);
}

export function clientsCsv(clients: ClientSummary[]): string {
  const rows = clients.map((c) => [c.name, c.phone, c.visits, c.noShows, csvDate(c.lastVisit), c.lastService, csvDate(c.nextAppointment), csvMoney(c.spentCents)]);
  return toCsv(['Nome', 'Telefone', 'Atendimentos', 'Faltas', 'Último atendimento', 'Último serviço', 'Próximo agendamento', 'Total gasto (R$)'], rows);
}

/** "agenda-2026-12-01-a-2026-12-31.csv" */
export function csvFileName(prefix: string, from?: Date, to?: Date): string {
  const f = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return from && to ? `${prefix}-${f(from)}-a-${f(to)}.csv` : `${prefix}-${f(new Date())}.csv`;
}

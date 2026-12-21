// Parte comum dos métodos Premium do Api: o demo e o Supabase só diferem em
// como buscam o histórico (listPremiumAppointments); os cálculos são os mesmos.
import { buildMonthlyReport, findLostClients, monthRange, summarizeClients } from '../lib/reports';
import { PREMIUM_HISTORY_YEARS, type Api } from './types';

type PremiumApi = Pick<Api, 'getMonthlyReport' | 'listLostClients' | 'listClientSummaries'>;

function historyRange(): { from: Date; to: Date } {
  const now = new Date();
  const from = new Date(now.getFullYear() - PREMIUM_HISTORY_YEARS, now.getMonth(), 1);
  // Inclui o futuro próximo para saber quem já tem horário marcado.
  const to = new Date(now.getFullYear() + 1, now.getMonth(), 1);
  return { from, to };
}

export function premiumMethods(list: Api['listPremiumAppointments']): PremiumApi {
  return {
    async getMonthlyReport(businessId, year, month) {
      const { from, to } = monthRange(year, month);
      return buildMonthlyReport(await list(businessId, from, to, 'relatorios'), year, month);
    },
    async listLostClients(businessId, months = 6) {
      const { from, to } = historyRange();
      return findLostClients(await list(businessId, from, to, 'clientes_sumidos'), new Date(), months);
    },
    async listClientSummaries(businessId) {
      const { from, to } = historyRange();
      return summarizeClients(await list(businessId, from, to, 'exportar'));
    },
  };
}

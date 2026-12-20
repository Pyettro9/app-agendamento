import type {
  Appointment,
  AppointmentStatus,
  Business,
  BusinessHours,
  BusinessInput,
  BusySlot,
  Category,
  Profile,
  Role,
  SearchParams,
  Service,
  ServiceInput,
  Subscription,
} from '../lib/types';
import type { ClientSummary, MonthlyReport, ReportAppointment } from '../lib/reports';

/** Recursos Premium que leem o histórico de agendamentos. */
export type PremiumHistoryFeature = 'lembrete_whatsapp' | 'relatorios' | 'clientes_sumidos' | 'exportar';

export type SignUpInput = {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  role: Role;
};

export interface Api {
  mode: 'supabase' | 'demo';

  // Conta
  getSessionUserId(): Promise<string | null>;
  onAuthChange(cb: (userId: string | null) => void): () => void;
  signUp(input: SignUpInput): Promise<{ needsEmailConfirmation: boolean }>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  getMyProfile(): Promise<Profile | null>;
  updateMyProfile(input: { full_name: string; phone: string | null }): Promise<void>;
  /** Exclui a conta e todos os dados (exigência do Google Play). */
  deleteAccount(): Promise<void>;

  // Catálogo
  listCategories(): Promise<Category[]>;
  listCities(): Promise<string[]>;
  searchBusinesses(params: SearchParams, categories: Category[]): Promise<Business[]>;
  getBusiness(id: string): Promise<Business | null>;

  // Empresa (dono)
  getMyBusiness(): Promise<Business | null>;
  saveMyBusiness(input: BusinessInput): Promise<Business>;
  listServices(businessId: string, includeInactive?: boolean): Promise<Service[]>;
  saveService(businessId: string, input: ServiceInput): Promise<Service>;
  deleteService(id: string): Promise<void>;
  getHours(businessId: string): Promise<BusinessHours[]>;
  saveHours(businessId: string, hours: BusinessHours[]): Promise<void>;

  // Agendamentos
  getBusySlots(businessId: string, from: Date, to: Date): Promise<BusySlot[]>;
  createAppointment(input: {
    businessId: string;
    serviceId: string;
    startsAt: Date;
    notes?: string;
  }): Promise<Appointment>;
  listMyAppointments(): Promise<Appointment[]>;
  listBusinessAppointments(businessId: string, from: Date, to: Date): Promise<Appointment[]>;
  setAppointmentStatus(id: string, status: AppointmentStatus): Promise<void>;

  // Assinatura
  getSubscription(businessId: string): Promise<Subscription | null>;
  /** Envia a compra do Google Play para o servidor validar e ativar a assinatura. */
  verifyPlayPurchase(input: { productId: string; purchaseToken: string }): Promise<Subscription>;

  // Premium
  /** Agendamentos do período com o preço do serviço. Falha se o plano não libera `feature`. */
  listPremiumAppointments(businessId: string, from: Date, to: Date, feature: PremiumHistoryFeature): Promise<ReportAppointment[]>;
  /** Relatório do mês (month: 0 = janeiro). */
  getMonthlyReport(businessId: string, year: number, month: number): Promise<MonthlyReport>;
  /** Clientes cujo último atendimento concluído foi há mais de `months` meses (padrão 6). */
  listLostClients(businessId: string, months?: number): Promise<ClientSummary[]>;
  /** Todos os clientes que já agendaram, agrupados por telefone (para a planilha). */
  listClientSummaries(businessId: string): Promise<ClientSummary[]>;
}

/** Quanto do histórico os recursos Premium olham (clientes sumidos e planilha de clientes). */
export const PREMIUM_HISTORY_YEARS = 3;

/** Ids de uma categoria e de todas as subcategorias abaixo dela. */
export function descendantIds(rootId: number, categories: Category[]): number[] {
  const out = [rootId];
  for (let i = 0; i < out.length; i++) {
    for (const c of categories) if (c.parent_id === out[i]) out.push(c.id);
  }
  return out;
}

/** Ids das categorias cujo nome bate com o texto (e as subcategorias delas). */
export function categoryIdsMatchingText(text: string, categories: Category[], norm: (s: string) => string): number[] {
  const q = norm(text);
  if (!q) return [];
  const direct = categories.filter((c) => norm(c.name).includes(q) || c.slug.includes(q));
  const all = new Set<number>();
  for (const c of direct) for (const id of descendantIds(c.id, categories)) all.add(id);
  return [...all];
}

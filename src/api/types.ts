import type {
  Appointment,
  AppointmentStatus,
  Business,
  BusinessHours,
  BusinessInput,
  BusySlot,
  Category,
  Client,
  ClientInput,
  Professional,
  ProfessionalInput,
  Profile,
  Role,
  SearchParams,
  Service,
  ServiceInput,
  Subscription,
  TimeBlock,
  TimeBlockInput,
} from '../lib/types';
import type { PlanId } from '../lib/plans';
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
    /** Plano Profissional: profissional escolhido (null/omitido = qualquer um). */
    professionalId?: string | null;
  }): Promise<Appointment>;
  listMyAppointments(): Promise<Appointment[]>;
  listBusinessAppointments(businessId: string, from: Date, to: Date): Promise<Appointment[]>;
  setAppointmentStatus(id: string, status: AppointmentStatus): Promise<void>;

  // Profissional
  /** Profissionais da empresa (painel do dono). */
  listProfessionals(businessId: string, includeInactive?: boolean): Promise<Professional[]>;
  /** Cria ou edita; o servidor valida o limite do plano. */
  saveProfessional(businessId: string, input: ProfessionalInput): Promise<Professional>;
  /** Profissionais que aceitam agendamento (público; limitado pelo plano). */
  listBookingProfessionals(businessId: string): Promise<Professional[]>;
  /** Horários ocupados com o profissional de cada um. */
  getProfessionalBusySlots(businessId: string, from: Date, to: Date): Promise<BusySlot[]>;
  /** Cadastro de clientes da empresa, com busca por nome ou telefone. */
  listClients(businessId: string, search?: string): Promise<Client[]>;
  getClient(id: string): Promise<Client | null>;
  saveClient(businessId: string, input: ClientInput): Promise<Client>;
  /** Histórico de atendimentos do cliente (mais recentes primeiro). */
  listClientAppointments(clientId: string): Promise<Appointment[]>;

  // Assinatura
  getSubscription(businessId: string): Promise<Subscription | null>;
  /** Envia a compra do Google Play para o servidor validar e ativar a assinatura. */
  verifyPlayPurchase(input: { productId: string; purchaseToken: string }): Promise<Subscription>;
  /**
   * Só no modo demonstração: simula a escolha de um plano (sem Google Play),
   * para testar Essencial/Profissional/Premium no navegador.
   */
  demoSetPlan?(plan: PlanId, period: 'monthly' | 'yearly'): Promise<Subscription>;

  // Essencial
  /** Empresa pela página pública /e/<slug> (sem login). */
  getBusinessBySlug(slug: string): Promise<Business | null>;
  /** O link está livre? (o da própria empresa conta como livre) */
  isSlugAvailable(slug: string): Promise<boolean>;
  saveMyBranding(input: { slug: string; brand_color: string | null }): Promise<Business>;
  /** Bloqueios da empresa (só o dono), com o motivo. */
  listTimeBlocks(businessId: string, from: Date, to: Date): Promise<TimeBlock[]>;
  addTimeBlocks(businessId: string, blocks: TimeBlockInput[]): Promise<TimeBlock[]>;
  deleteTimeBlock(id: string): Promise<void>;
  /** Períodos bloqueados para o público (sem o motivo). */
  getBlockedSlots(businessId: string, from: Date, to: Date): Promise<BusySlot[]>;
  /** Agendamentos do mês (não cancelados) para o "X de 100 este mês". */
  countMonthAppointments(businessId: string, month?: Date): Promise<number>;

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

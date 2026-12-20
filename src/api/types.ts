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
} from '../lib/types';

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
}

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

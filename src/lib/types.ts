export type Role = 'client' | 'business';

export type Profile = {
  id: string;
  full_name: string;
  phone: string | null;
  role: Role;
};

export type Category = {
  id: number;
  parent_id: number | null;
  name: string;
  slug: string;
  icon: string | null;
  sort: number;
};

export type Business = {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  category_id: number | null;
  phone: string | null;
  whatsapp: string | null;
  address: string;
  city: string;
  state: string;
  lat: number | null;
  lng: number | null;
  logo_url: string | null;
  requires_confirmation: boolean;
  slot_interval_min: number;
  is_published: boolean;
  /** Essencial: link próprio (agendacerta.app/e/<slug>). */
  slug?: string | null;
  /** Essencial: cor da marca "#RRGGBB" usada na página de agendamento. */
  brand_color?: string | null;
};

export type BusinessInput = Omit<Business, 'id' | 'owner_id'>;

export type Service = {
  id: string;
  business_id: string;
  name: string;
  description: string;
  duration_min: number;
  price_cents: number | null;
  active: boolean;
};

export type ServiceInput = Omit<Service, 'id' | 'business_id'> & { id?: string };

/** Horário como "HH:MM". weekday: 0 = domingo ... 6 = sábado */
export type BusinessHours = {
  weekday: number;
  closed: boolean;
  opens: string | null;
  closes: string | null;
  break_start: string | null;
  break_end: string | null;
};

export type AppointmentStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'no_show';

export type Appointment = {
  id: string;
  business_id: string;
  service_id: string | null;
  client_id: string;
  service_name: string;
  client_name: string;
  client_phone: string | null;
  starts_at: string; // ISO
  ends_at: string; // ISO
  status: AppointmentStatus;
  notes: string;
  business_name?: string; // preenchido na lista do cliente
  /** Profissional que atende (plano Profissional). */
  professional_id?: string | null;
  /** Cadastro do cliente na empresa (tabela clients). */
  client_record_id?: string | null;
};

export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'canceled' | 'expired';

export type Subscription = {
  business_id: string;
  status: SubscriptionStatus;
  provider: 'google_play' | 'manual' | null;
  product_id: string | null;
  current_period_end: string | null;
  /** Plano contratado (no teste grátis vale como premium). */
  plan?: import('./plans').PlanId;
  billing_period?: 'monthly' | 'yearly';
};

export type BusySlot = {
  starts_at: string;
  ends_at: string;
  /** Preenchido por getProfessionalBusySlots (agenda por profissional). */
  professional_id?: string | null;
};

export type SearchParams = {
  city?: string;
  /** id de qualquer nível: inclui todas as subcategorias abaixo dele */
  categoryId?: number;
  text?: string;
};

// Essencial: bloqueios de agenda
export type TimeBlockKind = 'slot' | 'day' | 'holiday';

export type TimeBlock = {
  id: string;
  business_id: string;
  /** slot = um horário; day = folga (dia inteiro); holiday = feriado */
  kind: TimeBlockKind;
  starts_at: string; // ISO
  ends_at: string; // ISO
  reason: string;
};

export type TimeBlockInput = { kind: TimeBlockKind; starts_at: Date; ends_at: Date; reason?: string };
// ---------------------------------------------------------------------
// Plano Profissional
// ---------------------------------------------------------------------

export type Professional = {
  id: string;
  business_id: string;
  name: string;
  active: boolean;
  /** Serviços que atende. null ou vazio = todos. */
  service_ids: string[] | null;
  sort: number;
};

export type ProfessionalInput = Pick<Professional, 'name' | 'active' | 'service_ids'> & { id?: string };

/** O profissional atende este serviço? */
export function professionalServes(p: Pick<Professional, 'service_ids'>, serviceId: string | null | undefined): boolean {
  return !p.service_ids || p.service_ids.length === 0 || (!!serviceId && p.service_ids.includes(serviceId));
}

/** Cadastro de cliente da empresa. */
export type Client = {
  id: string;
  business_id: string;
  /** Conta do cliente no app, quando ele agendou pelo app. */
  profile_id: string | null;
  name: string;
  phone: string | null;
  notes: string;
  created_at: string;
};

export type ClientInput = Pick<Client, 'name' | 'phone' | 'notes'> & { id?: string };

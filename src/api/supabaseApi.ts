import { getSupabase } from '../lib/supabase';
import { normalize } from '../lib/format';
import type {
  Appointment,
  Business,
  BusinessHours,
  Category,
  Client,
  Professional,
  Profile,
  Service,
  Subscription,
  TimeBlock,
} from '../lib/types';
import type { ReportAppointment } from '../lib/reports';
import { premiumMethods } from './premium';
import { categoryIdsMatchingText, descendantIds, type Api } from './types';

const BUSINESS_COLS =
  // slug e brand_color: plano Essencial (migração 0005)
  'id, owner_id, name, description, category_id, phone, whatsapp, address, city, state, lat, lng, logo_url, requires_confirmation, slot_interval_min, is_published, slug, brand_color';

const PROFESSIONAL_COLS = 'id, business_id, name, active, service_ids, sort';
const CLIENT_COLS = 'id, business_id, profile_id, name, phone, notes, created_at';

function fail(error: { message: string } | null): void {
  if (error) throw new Error(translateError(error.message));
}

function translateError(msg: string): string {
  if (msg.includes('Invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (msg.includes('User already registered')) return 'Este e-mail já está cadastrado.';
  if (msg.includes('Email not confirmed')) return 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).';
  if (msg.includes('Password should be')) return 'A senha precisa ter pelo menos 8 caracteres, com letras e números.';
  if (/weak|pwned|leaked/i.test(msg)) return 'Esta senha é fraca ou já apareceu em vazamentos de dados. Escolha outra.';
  if (msg.includes('appointments_no_overlap')) return 'Esse horário acabou de ser ocupado. Escolha outro.';
  if (msg.includes('businesses_slug_key')) return 'Este link já está em uso por outra empresa. Escolha outro.';
  if (msg.includes('businesses_slug_format')) return 'Link inválido: use de 3 a 40 letras minúsculas, números ou hífen.';
  if (msg.includes('businesses_brand_color_format')) return 'Cor inválida. Use o formato #RRGGBB.';
  if (msg.includes('row-level security') && msg.includes('time_blocks')) return 'Bloqueios não estão disponíveis no seu plano.';
  return msg;
}

/** Postgres "HH:MM:SS" -> "HH:MM" */
const hm = (t: string | null) => (t ? t.slice(0, 5) : null);

async function uid(): Promise<string> {
  const { data } = await getSupabase().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Faça login para continuar.');
  return id;
}

// Premium: o servidor confere o dono e o plano (supabase/migrations/0007_premium.sql).
const listPremiumAppointments: Api['listPremiumAppointments'] = async (businessId, from, to, feature) => {
  const { data, error } = await getSupabase().rpc('premium_appointments', {
    p_business: businessId,
    p_from: from.toISOString(),
    p_to: to.toISOString(),
    p_feature: feature,
  });
  fail(error);
  return (data ?? []) as ReportAppointment[];
};

export const supabaseApi: Api = {
  mode: 'supabase',

  async getSessionUserId() {
    const { data } = await getSupabase().auth.getSession();
    return data.session?.user.id ?? null;
  },

  onAuthChange(cb) {
    const { data } = getSupabase().auth.onAuthStateChange((_e, session) => cb(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  },

  async signUp({ email, password, fullName, phone, role }) {
    const { data, error } = await getSupabase().auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim(), phone: phone.trim() || null, role } },
    });
    fail(error);
    return { needsEmailConfirmation: !data.session };
  },

  async signIn(email, password) {
    const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
    fail(error);
  },

  async signOut() {
    await getSupabase().auth.signOut();
  },

  async resetPassword(email) {
    const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim());
    fail(error);
  },

  async getMyProfile() {
    const { data: s } = await getSupabase().auth.getSession();
    const id = s.session?.user.id;
    if (!id) return null;
    const { data, error } = await getSupabase().from('profiles').select('id, full_name, phone, role').eq('id', id).maybeSingle();
    fail(error);
    return (data as Profile) ?? null;
  },

  async updateMyProfile(input) {
    const { error } = await getSupabase().from('profiles').update(input).eq('id', await uid());
    fail(error);
  },

  async deleteAccount() {
    const { error } = await getSupabase().functions.invoke('delete-account', { body: {} });
    if (error) throw new Error('Não foi possível excluir a conta. Tente novamente.');
    await getSupabase().auth.signOut();
  },

  async listCategories() {
    const { data, error } = await getSupabase().from('categories').select('*').order('sort');
    fail(error);
    return (data ?? []) as Category[];
  },

  async listCities() {
    const { data, error } = await getSupabase().from('businesses').select('city').limit(1000);
    fail(error);
    const set = new Map<string, string>();
    for (const r of data ?? []) {
      const c = String(r.city ?? '').trim();
      if (c) set.set(normalize(c), c);
    }
    return [...set.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  },

  async searchBusinesses({ city, categoryId, text }, categories) {
    let q = getSupabase().from('businesses').select(BUSINESS_COLS).eq('is_published', true).limit(100);
    if (city?.trim()) q = q.ilike('city', city.trim());
    if (categoryId != null) q = q.in('category_id', descendantIds(categoryId, categories));
    if (text?.trim()) {
      const safe = text.trim().replace(/[%,()*]/g, ' ');
      const catIds = categoryIdsMatchingText(text, categories, normalize);
      const parts = [`name.ilike.%${safe}%`, `description.ilike.%${safe}%`];
      if (catIds.length) parts.push(`category_id.in.(${catIds.join(',')})`);
      q = q.or(parts.join(','));
    }
    const { data, error } = await q.order('name');
    fail(error);
    return (data ?? []) as Business[];
  },

  async getBusiness(id) {
    const { data, error } = await getSupabase().from('businesses').select(BUSINESS_COLS).eq('id', id).maybeSingle();
    fail(error);
    return (data as Business) ?? null;
  },

  async getMyBusiness() {
    const id = await uid();
    const { data, error } = await getSupabase().from('businesses').select(BUSINESS_COLS).eq('owner_id', id).maybeSingle();
    fail(error);
    return (data as Business) ?? null;
  },

  async saveMyBusiness(input) {
    const owner_id = await uid();
    const existing = await this.getMyBusiness();
    if (existing) {
      const { data, error } = await getSupabase().from('businesses').update(input).eq('id', existing.id).select(BUSINESS_COLS).single();
      fail(error);
      return data as Business;
    }
    const { data, error } = await getSupabase().from('businesses').insert({ ...input, owner_id }).select(BUSINESS_COLS).single();
    fail(error);
    return data as Business;
  },

  async listServices(businessId, includeInactive = false) {
    let q = getSupabase().from('services').select('*').eq('business_id', businessId);
    if (!includeInactive) q = q.eq('active', true);
    const { data, error } = await q.order('name');
    fail(error);
    return (data ?? []) as Service[];
  },

  async saveService(businessId, { id, ...rest }) {
    const sb = getSupabase().from('services');
    const { data, error } = id
      ? await sb.update(rest).eq('id', id).select('*').single()
      : await sb.insert({ ...rest, business_id: businessId }).select('*').single();
    fail(error);
    return data as Service;
  },

  async deleteService(id) {
    // Serviços com histórico de agendamentos só são desativados.
    const { error } = await getSupabase().from('services').update({ active: false }).eq('id', id);
    fail(error);
  },

  async getHours(businessId) {
    const { data, error } = await getSupabase().from('business_hours').select('*').eq('business_id', businessId).order('weekday');
    fail(error);
    return (data ?? []).map((h) => ({
      weekday: h.weekday,
      closed: h.closed,
      opens: hm(h.opens),
      closes: hm(h.closes),
      break_start: hm(h.break_start),
      break_end: hm(h.break_end),
    })) as BusinessHours[];
  },

  async saveHours(businessId, hours) {
    const rows = hours.map((h) => ({
      business_id: businessId,
      weekday: h.weekday,
      closed: h.closed,
      opens: h.closed ? null : h.opens,
      closes: h.closed ? null : h.closes,
      break_start: h.closed ? null : h.break_start,
      break_end: h.closed ? null : h.break_end,
    }));
    const { error } = await getSupabase().from('business_hours').upsert(rows, { onConflict: 'business_id,weekday' });
    fail(error);
  },

  async getBusySlots(businessId, from, to) {
    const { data, error } = await getSupabase().rpc('get_busy_slots', {
      p_business: businessId,
      p_from: from.toISOString(),
      p_to: to.toISOString(),
    });
    fail(error);
    return data ?? [];
  },

  async createAppointment({ businessId, serviceId, startsAt, notes, professionalId }) {
    const client_id = await uid();
    const { data, error } = await getSupabase()
      .from('appointments')
      .insert({
        business_id: businessId,
        service_id: serviceId,
        client_id,
        starts_at: startsAt.toISOString(),
        // ends_at e status são definidos pelo servidor; enviamos um valor provisório válido
        ends_at: new Date(startsAt.getTime() + 60_000).toISOString(),
        notes: notes ?? '',
        // null = "qualquer um": o servidor escolhe o primeiro profissional livre
        ...(professionalId ? { professional_id: professionalId } : {}),
      })
      .select('*')
      .single();
    fail(error);
    return data as Appointment;
  },

  async listMyAppointments() {
    const id = await uid();
    const { data, error } = await getSupabase()
      .from('appointments')
      .select('*, businesses(name)')
      .eq('client_id', id)
      .order('starts_at', { ascending: false })
      .limit(200);
    fail(error);
    return (data ?? []).map((a: any) => ({ ...a, business_name: a.businesses?.name })) as Appointment[];
  },

  async listBusinessAppointments(businessId, from, to) {
    const { data, error } = await getSupabase()
      .from('appointments')
      .select('*')
      .eq('business_id', businessId)
      .gte('starts_at', from.toISOString())
      .lt('starts_at', to.toISOString())
      .order('starts_at');
    fail(error);
    return (data ?? []) as Appointment[];
  },

  async setAppointmentStatus(id, status) {
    const { error } = await getSupabase().from('appointments').update({ status }).eq('id', id);
    fail(error);
  },

  // Profissional
  async listProfessionals(businessId, includeInactive = false) {
    let q = getSupabase().from('professionals').select(PROFESSIONAL_COLS).eq('business_id', businessId);
    if (!includeInactive) q = q.eq('active', true);
    const { data, error } = await q.order('sort').order('created_at');
    fail(error);
    return (data ?? []) as Professional[];
  },

  async saveProfessional(businessId, { id, ...rest }) {
    const row = { ...rest, name: rest.name.trim().slice(0, 80) };
    const sb = getSupabase().from('professionals');
    if (id) {
      const { data, error } = await sb.update(row).eq('id', id).select(PROFESSIONAL_COLS).single();
      fail(error);
      return data as Professional;
    }
    const all = await this.listProfessionals(businessId, true);
    const sort = Math.max(-1, ...all.map((p) => p.sort)) + 1;
    const { data, error } = await sb.insert({ ...row, business_id: businessId, sort }).select(PROFESSIONAL_COLS).single();
    fail(error);
    return data as Professional;
  },

  async listBookingProfessionals(businessId) {
    const { data, error } = await getSupabase().rpc('list_booking_professionals', { p_business: businessId });
    fail(error);
    return (data ?? []) as Professional[];
  },

  async getProfessionalBusySlots(businessId, from, to) {
    const { data, error } = await getSupabase().rpc('get_busy_slots_by_professional', {
      p_business: businessId,
      p_from: from.toISOString(),
      p_to: to.toISOString(),
    });
    fail(error);
    return data ?? [];
  },

  async listClients(businessId, search) {
    let q = getSupabase().from('clients').select(CLIENT_COLS).eq('business_id', businessId).limit(500);
    const text = (search ?? '').trim().replace(/[%,()*]/g, ' ');
    if (text) {
      const digits = text.replace(/\D/g, '');
      const parts = [`name.ilike.%${text}%`];
      if (digits) parts.push(`phone.ilike.%${digits}%`);
      q = q.or(parts.join(','));
    }
    const { data, error } = await q.order('name');
    fail(error);
    return (data ?? []) as Client[];
  },

  async getClient(id) {
    const { data, error } = await getSupabase().from('clients').select(CLIENT_COLS).eq('id', id).maybeSingle();
    fail(error);
    return (data as Client) ?? null;
  },

  async saveClient(businessId, { id, ...rest }) {
    const row = { name: rest.name.trim(), phone: rest.phone?.trim() || null, notes: rest.notes.trim() };
    const sb = getSupabase().from('clients');
    const { data, error } = id
      ? await sb.update(row).eq('id', id).select(CLIENT_COLS).single()
      : await sb.insert({ ...row, business_id: businessId }).select(CLIENT_COLS).single();
    fail(error);
    return data as Client;
  },

  async listClientAppointments(clientId) {
    const { data, error } = await getSupabase().rpc('client_history', { p_client: clientId });
    fail(error);
    return (data ?? []) as Appointment[];
  },

  async getSubscription(businessId) {
    const { data, error } = await getSupabase().from('subscriptions').select('*').eq('business_id', businessId).maybeSingle();
    fail(error);
    return (data as Subscription) ?? null;
  },

  async verifyPlayPurchase({ productId, purchaseToken }) {
    const { data, error } = await getSupabase().functions.invoke('verify-play-purchase', {
      body: { productId, purchaseToken },
    });
    if (error) throw new Error('Não foi possível validar a assinatura. Tente novamente.');
    return data as Subscription;
  },

  // Essencial
  async getBusinessBySlug(slug) {
    const { data, error } = await getSupabase()
      .from('businesses')
      .select(BUSINESS_COLS)
      .eq('slug', slug.trim().toLowerCase())
      .eq('is_published', true)
      .maybeSingle();
    fail(error);
    return (data as Business) ?? null;
  },

  async isSlugAvailable(slug) {
    const { data, error } = await getSupabase().rpc('slug_is_available', { p_slug: slug });
    fail(error);
    return !!data;
  },

  async saveMyBranding({ slug, brand_color }) {
    const owner_id = await uid();
    const { data, error } = await getSupabase()
      .from('businesses')
      .update({ slug: slug.trim().toLowerCase(), brand_color: brand_color || null })
      .eq('owner_id', owner_id)
      .select(BUSINESS_COLS)
      .single();
    fail(error);
    return data as Business;
  },

  async listTimeBlocks(businessId, from, to) {
    const { data, error } = await getSupabase()
      .from('time_blocks')
      .select('id, business_id, kind, starts_at, ends_at, reason')
      .eq('business_id', businessId)
      .lt('starts_at', to.toISOString())
      .gt('ends_at', from.toISOString())
      .order('starts_at');
    fail(error);
    return (data ?? []) as TimeBlock[];
  },

  async addTimeBlocks(businessId, blocks) {
    if (!blocks.length) return [];
    const rows = blocks.map((b) => ({
      business_id: businessId,
      kind: b.kind,
      starts_at: b.starts_at.toISOString(),
      ends_at: b.ends_at.toISOString(),
      reason: b.reason ?? '',
    }));
    const { data, error } = await getSupabase().from('time_blocks').insert(rows).select('id, business_id, kind, starts_at, ends_at, reason');
    fail(error);
    return (data ?? []) as TimeBlock[];
  },

  async deleteTimeBlock(id) {
    const { error } = await getSupabase().from('time_blocks').delete().eq('id', id);
    fail(error);
  },

  async getBlockedSlots(businessId, from, to) {
    const { data, error } = await getSupabase().rpc('get_blocked_slots', {
      p_business: businessId,
      p_from: from.toISOString(),
      p_to: to.toISOString(),
    });
    fail(error);
    return data ?? [];
  },

  async countMonthAppointments(businessId, month = new Date()) {
    const { data, error } = await getSupabase().rpc('business_month_usage', {
      p_business: businessId,
      p_month: month.toISOString(),
    });
    fail(error);
    return Number(data ?? 0);
  },
  // Premium
  listPremiumAppointments,
  ...premiumMethods(listPremiumAppointments),
};

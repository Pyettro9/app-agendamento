// Modo demonstração: guarda tudo no próprio aparelho/navegador (AsyncStorage).
// Serve para testar o app sem servidor. NÃO é usado quando o Supabase está configurado.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CATEGORY_TREE, type CategorySeed } from '../data/categories';
import { defaultHours, toMinutes } from '../lib/availability';
import { normalize } from '../lib/format';
import { planHas, TRIAL_PLAN, type PlanId } from '../lib/plans';
import type { ReportAppointment } from '../lib/reports';
import type {
  Appointment,
  Business,
  BusinessHours,
  Category,
  Profile,
  Service,
  Subscription,
} from '../lib/types';
import { premiumMethods } from './premium';
import { categoryIdsMatchingText, descendantIds, type Api } from './types';

const KEY = 'demo-db-v1';

type User = Profile & { email: string; password: string };
type DB = {
  users: User[];
  sessionUserId: string | null;
  businesses: Business[];
  services: Service[];
  hours: Record<string, BusinessHours[]>;
  appointments: Appointment[];
  subscriptions: Subscription[];
  /** Histórico de exemplo dos relatórios Premium já foi criado. */
  premiumHistory?: boolean;
};

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function buildCategories(): Category[] {
  const out: Category[] = [];
  let id = 1;
  const walk = (nodes: CategorySeed[], parent: number | null) =>
    nodes.forEach((n, i) => {
      const myId = id++;
      out.push({ id: myId, parent_id: parent, name: n.name, slug: n.slug, icon: n.icon ?? null, sort: i });
      if (n.children) walk(n.children, myId);
    });
  walk(CATEGORY_TREE, null);
  return out;
}
const CATEGORIES = buildCategories();
const catId = (slug: string) => CATEGORIES.find((c) => c.slug === slug)!.id;

function inDays(n: number) {
  return new Date(Date.now() + n * 86400000).toISOString();
}

function seed(): DB {
  const db: DB = { users: [], sessionUserId: null, businesses: [], services: [], hours: {}, appointments: [], subscriptions: [] };
  db.users.push({ id: 'u-cliente', email: 'cliente@demo.com', password: '123456', full_name: 'Cliente Demonstração', phone: '11999990000', role: 'client' });

  const samples: Array<{ name: string; slug: string; desc: string; address: string; lat: number; lng: number; confirm: boolean; services: Array<[string, number, number | null]> }> = [
    { name: 'Barbearia Navalha de Ouro', slug: 'barbearias', desc: 'Cortes clássicos e modernos, barba na toalha quente.', address: 'Rua Augusta, 1200 - Consolação', lat: -23.5559, lng: -46.6606, confirm: false, services: [['Corte masculino', 30, 4500], ['Barba', 30, 3500], ['Corte + barba', 60, 7000]] },
    { name: 'Barbearia Dom Bigode', slug: 'barbearias', desc: 'Ambiente descontraído, cerveja gelada e atendimento por agendamento.', address: 'Rua dos Pinheiros, 500 - Pinheiros', lat: -23.5665, lng: -46.6830, confirm: true, services: [['Corte', 40, 5000], ['Pigmentação', 30, 4000]] },
    { name: 'Clínica Uro Saúde — Dr. Paulo Lima', slug: 'urologista', desc: 'Urologia clínica e cirúrgica. Atendemos convênios e particular.', address: 'Av. Paulista, 1500 - Bela Vista', lat: -23.5614, lng: -46.6559, confirm: true, services: [['Consulta urológica', 30, 35000], ['Retorno', 20, 0]] },
    { name: 'Dra. Ana Souza — Dermatologia', slug: 'dermatologista', desc: 'Dermatologia clínica e estética.', address: 'Rua Oscar Freire, 900 - Jardins', lat: -23.5627, lng: -46.6694, confirm: true, services: [['Consulta dermatológica', 40, 40000]] },
    { name: 'Silva & Associados Advocacia', slug: 'advogado-trabalhista', desc: 'Direito do trabalho para empregados e empresas. Primeira consulta online ou presencial.', address: 'Rua Líbero Badaró, 300 - Centro', lat: -23.5475, lng: -46.6361, confirm: true, services: [['Consulta inicial', 60, 25000], ['Análise de rescisão', 60, 30000]] },
    { name: 'Moraes Advocacia de Família', slug: 'advogado-familia', desc: 'Divórcio, guarda, pensão e inventário.', address: 'Rua Vergueiro, 2000 - Vila Mariana', lat: -23.5866, lng: -46.6390, confirm: false, services: [['Consulta', 60, 30000]] },
    { name: 'Sorriso Perfeito Odontologia', slug: 'dentistas', desc: 'Clínico geral, clareamento e ortodontia.', address: 'Rua Teodoro Sampaio, 800 - Pinheiros', lat: -23.5600, lng: -46.6790, confirm: false, services: [['Avaliação', 30, 0], ['Limpeza', 45, 18000], ['Clareamento', 60, 80000]] },
    { name: 'Studio Bella Salão', slug: 'saloes', desc: 'Corte, coloração, escova e tratamentos.', address: 'Rua Haddock Lobo, 400 - Cerqueira César', lat: -23.5580, lng: -46.6620, confirm: false, services: [['Corte feminino', 60, 9000], ['Escova', 45, 6000], ['Coloração', 120, 22000]] },
    { name: 'Contábil Prime', slug: 'contabilidade', desc: 'Abertura de empresa, MEI e imposto de renda.', address: 'Av. Brigadeiro Faria Lima, 1800 - Jardim Paulistano', lat: -23.5760, lng: -46.6890, confirm: true, services: [['Reunião de atendimento', 60, null]] },
  ];

  samples.forEach((s, i) => {
    const ownerId = `u-emp-${i}`;
    db.users.push({ id: ownerId, email: i === 0 ? 'empresa@demo.com' : `empresa${i}@demo.com`, password: '123456', full_name: s.name, phone: '1130000000', role: 'business' });
    const bizId = `b-${i}`;
    db.businesses.push({
      id: bizId, owner_id: ownerId, name: s.name, description: s.desc, category_id: catId(s.slug),
      phone: '(11) 3000-0000', whatsapp: '11999990000', address: s.address, city: 'São Paulo', state: 'SP',
      lat: s.lat, lng: s.lng, logo_url: null, requires_confirmation: s.confirm, slot_interval_min: 30, is_published: true,
    });
    db.hours[bizId] = defaultHours();
    s.services.forEach(([name, dur, price], j) =>
      db.services.push({ id: `s-${i}-${j}`, business_id: bizId, name, description: '', duration_min: dur, price_cents: price, active: true }),
    );
    db.subscriptions.push({ business_id: bizId, status: 'trial', provider: null, product_id: null, current_period_end: inDays(30), plan: 'premium', billing_period: 'monthly' });
  });
  addPremiumHistory(db);
  return db;
}

// --- Premium: histórico de exemplo ------------------------------------------
// Cria ~1 ano de atendimentos para a "Barbearia Navalha de Ouro" (empresa@demo.com):
// clientes frequentes nos últimos 8 meses, clientes que sumiram há 7–12 meses e
// alguns horários marcados para hoje e amanhã (para testar os lembretes).
const HISTORY_CLIENTS = [
  'Lucas Almeida', 'Rafael Costa', 'Gabriel Souza', 'Mateus Oliveira', 'Pedro Henrique', 'Thiago Martins', 'Bruno Ferreira',
  'Felipe Rocha', 'Gustavo Lima', 'André Santos', 'Diego Ribeiro', 'Rodrigo Carvalho', 'Vinícius Araújo', 'Leonardo Gomes',
  'Eduardo Barbosa', 'Caio Mendes',
];
const LOST_CLIENTS = ['Marcelo Pinto', 'Fábio Teixeira', 'Ricardo Nunes', 'Sérgio Moreira', 'Paulo Vieira', 'Otávio Freitas'];

function addPremiumHistory(db: DB) {
  db.premiumHistory = true;
  const biz = db.businesses.find((b) => b.id === 'b-0');
  if (!biz) return;
  const services = db.services.filter((s) => s.business_id === biz.id);
  if (!services.length) return;
  let x = 20261220;
  const rand = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const phone = (i: number) => `1198${String(7000000 + i * 1371).slice(0, 7)}`;
  const taken = new Set(
    db.appointments.filter((a) => a.business_id === biz.id).map((a) => new Date(a.starts_at).toISOString().slice(0, 13)),
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const add = (day: Date, hour: number, name: string, idx: number, past: boolean, forced?: Appointment['status']) => {
    const start = new Date(day);
    start.setHours(hour, 0, 0, 0);
    const k = start.toISOString().slice(0, 13);
    if (taken.has(k)) return;
    taken.add(k);
    const svc = pick(services);
    const r = rand();
    const status: Appointment['status'] = forced ?? (past
      ? r < 0.09 ? 'no_show' : r < 0.18 ? 'cancelled' : 'completed'
      : r < 0.25 ? 'pending' : 'confirmed');
    db.appointments.push({
      id: `h-${k}-${idx}`, business_id: biz.id, service_id: svc.id, client_id: `c-hist-${idx}`, service_name: svc.name,
      client_name: name, client_phone: phone(idx), starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + Math.min(svc.duration_min, 60) * 60000).toISOString(), status, notes: '',
    });
  };
  // Mais movimento no fim da tarde e no fim de semana, como numa barbearia de verdade.
  const hoursFor = (wd: number) => (wd === 6 ? [9, 10, 11, 12] : [9, 10, 11, 13, 14, 15, 16, 17, 17, 16, 15]);

  for (let d = -245; d <= 1; d++) {
    const day = new Date(today);
    day.setDate(day.getDate() + d);
    const wd = day.getDay();
    if (wd === 0) continue;
    const past = d < 0;
    const n = d >= 0 ? 4 : (wd === 5 || wd === 6 ? 4 : 2) + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(rand() * HISTORY_CLIENTS.length);
      add(day, pick(hoursFor(wd)), HISTORY_CLIENTS[idx], idx, past);
    }
  }
  // Clientes que pararam de vir: 2 a 4 visitas entre 12 e 7 meses atrás.
  LOST_CLIENTS.forEach((name, j) => {
    const idx = 100 + j;
    const visits = 2 + (j % 3);
    for (let v = 0; v < visits; v++) {
      const day = new Date(today);
      day.setDate(day.getDate() - (215 + j * 20 + v * 28));
      if (day.getDay() === 0) day.setDate(day.getDate() + 1);
      for (const h of [10, 14, 15, 16, 11]) {
        if (taken.has(new Date(new Date(day).setHours(h, 0, 0, 0)).toISOString().slice(0, 13))) continue;
        add(day, h, name, idx, true, 'completed');
        break;
      }
    }
  });
}

function demoPlan(db: DB, bizId: string): PlanId | null {
  const s = db.subscriptions.find((x) => x.business_id === bizId);
  if (!s || !isActive(db, bizId)) return null;
  return s.status === 'trial' ? TRIAL_PLAN : (s.plan ?? 'profissional');
}

const listPremiumAppointments: Api['listPremiumAppointments'] = async (businessId, from, to, feature) => {
  const u = await me();
  const db = await load();
  if (!db.businesses.some((b) => b.id === businessId && b.owner_id === u.id)) throw new Error('Sem permissão');
  if (!planHas(demoPlan(db, businessId), feature)) throw new Error('Recurso disponível no plano Premium');
  return db.appointments
    .filter((a) => a.business_id === businessId && new Date(a.starts_at) >= from && new Date(a.starts_at) < to)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map((a): ReportAppointment => ({ ...a, price_cents: db.services.find((s) => s.id === a.service_id)?.price_cents ?? null }));
};

let cache: DB | null = null;
const listeners = new Set<(id: string | null) => void>();

async function load(): Promise<DB> {
  if (cache) return cache;
  const raw = await AsyncStorage.getItem(KEY);
  cache = raw ? (JSON.parse(raw) as DB) : seed();
  // Dados demo antigos: acrescenta o histórico de exemplo dos relatórios Premium.
  if (!cache.premiumHistory) {
    addPremiumHistory(cache);
    await AsyncStorage.setItem(KEY, JSON.stringify(cache));
  }
  return cache;
}
async function save(): Promise<void> {
  if (cache) await AsyncStorage.setItem(KEY, JSON.stringify(cache));
}
async function me(): Promise<User> {
  const db = await load();
  const u = db.users.find((x) => x.id === db.sessionUserId);
  if (!u) throw new Error('Faça login para continuar.');
  return u;
}
const pause = () => new Promise((r) => setTimeout(r, 120));

function isActive(db: DB, bizId: string) {
  const s = db.subscriptions.find((x) => x.business_id === bizId);
  return !!s && ['trial', 'active', 'past_due', 'canceled'].includes(s.status) && !!s.current_period_end && new Date(s.current_period_end) > new Date();
}

export const demoApi: Api = {
  mode: 'demo',

  async getSessionUserId() {
    return (await load()).sessionUserId;
  },
  onAuthChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  async signUp({ email, password, fullName, phone, role }) {
    const db = await load();
    const e = email.trim().toLowerCase();
    if (!e.includes('@')) throw new Error('E-mail inválido.');
    if (password.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
    if (db.users.some((u) => u.email === e)) throw new Error('Este e-mail já está cadastrado.');
    const u: User = { id: rid(), email: e, password, full_name: fullName.trim(), phone: phone.trim() || null, role };
    db.users.push(u);
    db.sessionUserId = u.id;
    await save();
    listeners.forEach((l) => l(u.id));
    return { needsEmailConfirmation: false };
  },
  async signIn(email, password) {
    await pause();
    const db = await load();
    const u = db.users.find((x) => x.email === email.trim().toLowerCase() && x.password === password);
    if (!u) throw new Error('E-mail ou senha incorretos.');
    db.sessionUserId = u.id;
    await save();
    listeners.forEach((l) => l(u.id));
  },
  async signOut() {
    const db = await load();
    db.sessionUserId = null;
    await save();
    listeners.forEach((l) => l(null));
  },
  async resetPassword() {
    // No modo demonstração não há e-mail; a senha de todas as contas de exemplo é 123456.
  },
  async getMyProfile() {
    const db = await load();
    const u = db.users.find((x) => x.id === db.sessionUserId);
    if (!u) return null;
    const { email: _e, password: _p, ...profile } = u;
    return profile;
  },
  async updateMyProfile(input) {
    const u = await me();
    Object.assign(u, input);
    await save();
  },

  async deleteAccount() {
    const u = await me();
    const db = await load();
    const bizIds = new Set(db.businesses.filter((b) => b.owner_id === u.id).map((b) => b.id));
    db.businesses = db.businesses.filter((b) => !bizIds.has(b.id));
    db.services = db.services.filter((s) => !bizIds.has(s.business_id));
    db.subscriptions = db.subscriptions.filter((s) => !bizIds.has(s.business_id));
    db.appointments = db.appointments.filter((a) => a.client_id !== u.id && !bizIds.has(a.business_id));
    db.users = db.users.filter((x) => x.id !== u.id);
    db.sessionUserId = null;
    await save();
    listeners.forEach((l) => l(null));
  },

  async listCategories() {
    return CATEGORIES;
  },
  async listCities() {
    const db = await load();
    return [...new Set(db.businesses.filter((b) => b.is_published).map((b) => b.city).filter(Boolean))].sort();
  },
  async searchBusinesses({ city, categoryId, text }, categories) {
    await pause();
    const db = await load();
    let list = db.businesses.filter((b) => b.is_published && isActive(db, b.id));
    if (city?.trim()) list = list.filter((b) => normalize(b.city) === normalize(city));
    if (categoryId != null) {
      const ids = new Set(descendantIds(categoryId, categories));
      list = list.filter((b) => b.category_id != null && ids.has(b.category_id));
    }
    if (text?.trim()) {
      const q = normalize(text);
      const catIds = new Set(categoryIdsMatchingText(text, categories, normalize));
      list = list.filter(
        (b) => normalize(b.name).includes(q) || normalize(b.description).includes(q) || (b.category_id != null && catIds.has(b.category_id)),
      );
    }
    return list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  },
  async getBusiness(id) {
    return (await load()).businesses.find((b) => b.id === id) ?? null;
  },

  async getMyBusiness() {
    const u = await me();
    return (await load()).businesses.find((b) => b.owner_id === u.id) ?? null;
  },
  async saveMyBusiness(input) {
    const u = await me();
    if (u.role !== 'business') throw new Error('Apenas contas de empresa podem cadastrar uma empresa');
    const db = await load();
    let b = db.businesses.find((x) => x.owner_id === u.id);
    if (b) Object.assign(b, input);
    else {
      b = { ...input, id: rid(), owner_id: u.id };
      db.businesses.push(b);
      db.subscriptions.push({ business_id: b.id, status: 'trial', provider: null, product_id: null, current_period_end: inDays(30), plan: 'premium', billing_period: 'monthly' });
    }
    await save();
    return b;
  },
  async listServices(businessId, includeInactive = false) {
    const db = await load();
    return db.services.filter((s) => s.business_id === businessId && (includeInactive || s.active)).sort((a, b) => a.name.localeCompare(b.name));
  },
  async saveService(businessId, { id, ...rest }) {
    const db = await load();
    let s = id ? db.services.find((x) => x.id === id) : undefined;
    if (s) Object.assign(s, rest);
    else {
      s = { ...rest, id: rid(), business_id: businessId };
      db.services.push(s);
    }
    await save();
    return s;
  },
  async deleteService(id) {
    const db = await load();
    const s = db.services.find((x) => x.id === id);
    if (s) s.active = false;
    await save();
  },
  async getHours(businessId) {
    return (await load()).hours[businessId] ?? [];
  },
  async saveHours(businessId, hours) {
    const db = await load();
    db.hours[businessId] = hours;
    await save();
  },

  async getBusySlots(businessId, from, to) {
    const db = await load();
    return db.appointments
      .filter((a) => a.business_id === businessId && ['pending', 'confirmed'].includes(a.status) && new Date(a.starts_at) < to && new Date(a.ends_at) > from)
      .map(({ starts_at, ends_at }) => ({ starts_at, ends_at }));
  },
  async createAppointment({ businessId, serviceId, startsAt, notes }) {
    await pause();
    const u = await me();
    if (u.role !== 'client') throw new Error('Entre com uma conta de cliente para agendar.');
    const db = await load();
    const biz = db.businesses.find((b) => b.id === businessId);
    const svc = db.services.find((s) => s.id === serviceId && s.business_id === businessId && s.active);
    if (!biz || !svc) throw new Error('Serviço inválido');
    if (startsAt.getTime() < Date.now()) throw new Error('Não é possível agendar no passado');
    const endsAt = new Date(startsAt.getTime() + svc.duration_min * 60000);
    const h = db.hours[businessId]?.find((x) => x.weekday === startsAt.getDay());
    const sMin = startsAt.getHours() * 60 + startsAt.getMinutes();
    const eMin = sMin + svc.duration_min;
    if (!h || h.closed || !h.opens || !h.closes || sMin < toMinutes(h.opens) || eMin > toMinutes(h.closes)) {
      throw new Error('Horário fora do expediente da empresa');
    }
    const clash = db.appointments.some(
      (a) => a.business_id === businessId && ['pending', 'confirmed'].includes(a.status) && new Date(a.starts_at) < endsAt && new Date(a.ends_at) > startsAt,
    );
    if (clash) throw new Error('Esse horário acabou de ser ocupado. Escolha outro.');
    const appt: Appointment = {
      id: rid(), business_id: businessId, service_id: serviceId, client_id: u.id, service_name: svc.name,
      client_name: u.full_name || 'Cliente', client_phone: u.phone, starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString(),
      status: biz.requires_confirmation ? 'pending' : 'confirmed', notes: notes ?? '',
    };
    db.appointments.push(appt);
    await save();
    return appt;
  },
  async listMyAppointments() {
    const u = await me();
    const db = await load();
    return db.appointments
      .filter((a) => a.client_id === u.id)
      .map((a) => ({ ...a, business_name: db.businesses.find((b) => b.id === a.business_id)?.name }))
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  },
  async listBusinessAppointments(businessId, from, to) {
    const db = await load();
    return db.appointments
      .filter((a) => a.business_id === businessId && new Date(a.starts_at) >= from && new Date(a.starts_at) < to)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  },
  async setAppointmentStatus(id, status) {
    const u = await me();
    const db = await load();
    const a = db.appointments.find((x) => x.id === id);
    if (!a) throw new Error('Agendamento não encontrado');
    const isOwner = db.businesses.some((b) => b.id === a.business_id && b.owner_id === u.id);
    if (!['pending', 'confirmed'].includes(a.status)) throw new Error('Este agendamento já foi finalizado');
    if (!isOwner && (a.client_id !== u.id || status !== 'cancelled')) throw new Error('Sem permissão');
    a.status = status;
    await save();
  },

  async getSubscription(businessId) {
    return (await load()).subscriptions.find((s) => s.business_id === businessId) ?? null;
  },
  async verifyPlayPurchase({ productId, purchaseToken }) {
    const biz = await this.getMyBusiness();
    if (!biz) throw new Error('Cadastre sua empresa primeiro.');
    const db = await load();
    let s = db.subscriptions.find((x) => x.business_id === biz.id);
    if (!s) {
      s = { business_id: biz.id, status: 'active', provider: 'google_play', product_id: productId, current_period_end: inDays(30) };
      db.subscriptions.push(s);
    }
    Object.assign(s, { status: 'active', provider: 'google_play', product_id: productId, current_period_end: inDays(30) });
    void purchaseToken;
    await save();
    return s;
  },

  // Premium
  listPremiumAppointments,
  ...premiumMethods(listPremiumAppointments),
};

/** Apaga os dados de demonstração e volta aos exemplos iniciais. */
export async function resetDemoData() {
  cache = seed();
  await save();
  listeners.forEach((l) => l(null));
}

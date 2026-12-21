// Modo demonstração: guarda tudo no próprio aparelho/navegador (AsyncStorage).
// Serve para testar o app sem servidor. NÃO é usado quando o Supabase está configurado.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CATEGORY_TREE, type CategorySeed } from '../data/categories';
import { defaultHours, firstFreeProfessional, toMinutes } from '../lib/availability';
import { normalize } from '../lib/format';
import { PLANS, PLAY_PRODUCT_IDS, TRIAL_PLAN, planFromProductId, planHas, type Feature, type PlanId } from '../lib/plans';
import type { ReportAppointment } from '../lib/reports';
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
import { isValidColor, isValidSlug, slugify } from '../lib/publicPage';
import { professionalServes } from '../lib/types';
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
  /** Essencial (opcional: dados salvos antes desta versão não têm). */
  timeBlocks?: TimeBlock[];
  // Plano Profissional (bancos antigos do aparelho não têm: ver ensureProfissional)
  professionals: Professional[];
  clients: Client[];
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
  const db: DB = { users: [], sessionUserId: null, businesses: [], services: [], hours: {}, appointments: [], subscriptions: [], professionals: [], clients: [] };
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
      slug: slugify(s.name), brand_color: i === 0 ? '#9A6B12' : null,
    });
    db.hours[bizId] = defaultHours();
    s.services.forEach(([name, dur, price], j) =>
      db.services.push({ id: `s-${i}-${j}`, business_id: bizId, name, description: '', duration_min: dur, price_cents: price, active: true }),
    );
    db.subscriptions.push({ business_id: bizId, status: 'trial', provider: null, product_id: null, current_period_end: inDays(30), plan: 'premium', billing_period: 'monthly' });
  });
  initProfissional(db);
  addPremiumHistory(db);
  linkProfissional(db);
  return db;
}

// ---------------------------------------------------------------------
// Plano Profissional: profissionais, clientes e dados de exemplo
// ---------------------------------------------------------------------

/** Bancos antigos do aparelho: cria o profissional padrão e os exemplos. */
function ensureProfissional(db: DB) {
  if (!db.professionals || !db.clients) initProfissional(db);
}

function initProfissional(db: DB) {
  db.professionals = [];
  db.clients = [];
  for (const b of db.businesses) {
    db.professionals.push({ id: `p-${b.id}`, business_id: b.id, name: b.name.slice(0, 80), active: true, service_ids: null, sort: 0 });
  }
  linkProfissional(db);
  seedProfissionalExamples(db);
}

/** Liga agendamentos sem profissional/cadastro ao profissional padrão e ao cliente. */
function linkProfissional(db: DB) {
  for (const a of db.appointments) {
    a.professional_id ??= `p-${a.business_id}`;
    a.client_record_id ??= upsertClient(db, a.business_id, a.client_id, a.client_name, a.client_phone).id;
  }
}

/** Barbearia Navalha de Ouro (empresa@demo.com): 2 profissionais e clientes com histórico. */
function seedProfissionalExamples(db: DB) {
  const biz = db.businesses.find((b) => b.id === 'b-0');
  const rafael = db.professionals.find((p) => p.id === 'p-b-0');
  if (!biz || !rafael) return;
  rafael.name = 'Rafael';
  db.professionals.push({ id: 'p-b-0-2', business_id: biz.id, name: 'Marcos', active: true, service_ids: ['s-0-0', 's-0-1'], sort: 1 });

  const svc = (j: number) => db.services.find((s) => s.id === `s-0-${j}`)!;
  const at = (days: number, h: number, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(h, m, 0, 0);
    return d;
  };
  const people: { id: string; name: string; phone: string | null; notes: string }[] = [
    { id: 'u-cliente', name: 'Cliente Demonstração', phone: '11999990000', notes: 'Prefere máquina 2 nas laterais.' },
    { id: 'u-fic-joao', name: 'João Pereira', phone: '11988887777', notes: 'Alérgico a pós-barba com álcool.' },
    { id: 'u-fic-lucas', name: 'Lucas Andrade', phone: '11977776666', notes: '' },
  ];
  const book = (who: number, j: number, pro: string, start: Date, status: Appointment['status']) => {
    const p = people[who];
    const s = svc(j);
    const c = upsertClient(db, biz.id, p.id, p.name, p.phone);
    if (p.notes) c.notes = p.notes;
    db.appointments.push({
      id: rid(), business_id: biz.id, service_id: s.id, client_id: p.id, service_name: s.name, client_name: p.name,
      client_phone: p.phone, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + s.duration_min * 60000).toISOString(),
      status, notes: '', professional_id: pro, client_record_id: c.id,
    });
  };
  // Histórico
  book(0, 2, 'p-b-0', at(-30, 10), 'completed');
  book(0, 0, 'p-b-0', at(-14, 15), 'completed');
  book(0, 1, 'p-b-0-2', at(-7, 11), 'no_show');
  book(1, 0, 'p-b-0-2', at(-21, 9), 'completed');
  book(1, 1, 'p-b-0-2', at(-3, 16), 'completed');
  book(2, 2, 'p-b-0', at(-10, 14), 'cancelled');
  // Hoje (painel do dia)
  book(1, 0, 'p-b-0', at(0, 9), 'confirmed');
  book(2, 1, 'p-b-0-2', at(0, 9, 30), 'confirmed');
  book(0, 2, 'p-b-0', at(0, 14), 'confirmed');
  // Clientes de exemplo sem conta no app (cadastrados pelo dono)
  for (const c of db.clients) if (c.profile_id?.startsWith('u-fic')) c.profile_id = null;
}

/** Cria o cadastro do cliente na primeira vez; depois só completa o que estiver vazio. */
function upsertClient(db: DB, businessId: string, profileId: string, name: string, phone: string | null): Client {
  let c = db.clients.find((x) => x.business_id === businessId && x.profile_id === profileId);
  if (c) {
    if (!c.name) c.name = name;
    c.phone ??= phone;
    return c;
  }
  c = { id: rid(), business_id: businessId, profile_id: profileId, name, phone, notes: '', created_at: new Date().toISOString() };
  db.clients.push(c);
  return c;
}

function demoPlan(db: DB, bizId: string): PlanId | null {
  const s = db.subscriptions.find((x) => x.business_id === bizId);
  if (!s || !isActive(db, bizId)) return null;
  return s.status === 'trial' ? TRIAL_PLAN : (s.plan ?? 'profissional');
}
const demoCan = (db: DB, bizId: string, f: Feature) => planHas(demoPlan(db, bizId), f);
const sortPros = (a: Professional, b: Professional) => a.sort - b.sort || a.name.localeCompare(b.name, 'pt-BR');

/** Mesma regra do servidor (bookable_professionals). */
function bookablePros(db: DB, bizId: string): Professional[] {
  const list = db.professionals.filter((p) => p.business_id === bizId && p.active).sort(sortPros);
  return demoCan(db, bizId, 'varios_profissionais') ? list : list.slice(0, 1);
}

async function ownedBusiness(businessId: string): Promise<DB> {
  const u = await me();
  const db = await load();
  if (!db.businesses.some((b) => b.id === businessId && b.owner_id === u.id)) throw new Error('Sem permissão');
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
  ensureEssencial(cache);
  ensureProfissional(cache);
  // Dados demo antigos: acrescenta o histórico de exemplo dos relatórios Premium.
  if (!cache.premiumHistory) {
    addPremiumHistory(cache);
    linkProfissional(cache);
    await AsyncStorage.setItem(KEY, JSON.stringify(cache));
  }
  return cache;
}

// --- Essencial -------------------------------------------------------------

/** Dados salvos por versões antigas: cria a lista de bloqueios e os slugs. */
function ensureEssencial(db: DB) {
  db.timeBlocks ??= [];
  for (const b of db.businesses) if (!b.slug) b.slug = uniqueSlug(db, b.name, b.id);
}

/** Igual ao trigger do banco: slug do nome, com -2, -3... se já existir. */
function uniqueSlug(db: DB, name: string, selfId: string): string {
  let base = slugify(name).slice(0, 34).replace(/-+$/, '');
  if (base.length < 3) base = 'empresa';
  let cand = base;
  for (let n = 2; db.businesses.some((b) => b.slug === cand && b.id !== selfId); n++) cand = `${base}-${n}`;
  return cand;
}

function monthRange(d: Date): [Date, Date] {
  return [new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 1)];
}

function countMonth(db: DB, bizId: string, month: Date): number {
  const [from, to] = monthRange(month);
  return db.appointments.filter(
    (a) => a.business_id === bizId && a.status !== 'cancelled' && new Date(a.starts_at) >= from && new Date(a.starts_at) < to,
  ).length;
}

async function myBusinessOrFail(): Promise<Business> {
  const u = await me();
  const b = (await load()).businesses.find((x) => x.owner_id === u.id);
  if (!b) throw new Error('Cadastre sua empresa primeiro.');
  return b;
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

/** Simula uma assinatura paga do plano escolhido (sem Google Play). */
async function setDemoPlan(biz: Business | null, plan: PlanId, period: 'monthly' | 'yearly'): Promise<Subscription> {
  if (!biz) throw new Error('Cadastre sua empresa primeiro.');
  const db = await load();
  let s = db.subscriptions.find((x) => x.business_id === biz.id);
  if (!s) {
    s = { business_id: biz.id, status: 'active', provider: 'google_play', product_id: null, current_period_end: null };
    db.subscriptions.push(s);
  }
  Object.assign(s, {
    status: 'active',
    provider: 'google_play',
    product_id: PLAY_PRODUCT_IDS[plan],
    plan,
    billing_period: period,
    current_period_end: inDays(period === 'yearly' ? 365 : 30),
  });
  await save();
  return { ...s };
}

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
    if (password.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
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
    db.timeBlocks = (db.timeBlocks ?? []).filter((t) => !bizIds.has(t.business_id));
    db.appointments = db.appointments.filter((a) => a.client_id !== u.id && !bizIds.has(a.business_id));
    db.professionals = db.professionals.filter((p) => !bizIds.has(p.business_id));
    db.clients = db.clients.filter((c) => !bizIds.has(c.business_id)).map((c) => (c.profile_id === u.id ? { ...c, profile_id: null } : c));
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
      b.slug = uniqueSlug(db, b.name, b.id);
      db.businesses.push(b);
      db.subscriptions.push({ business_id: b.id, status: 'trial', provider: null, product_id: null, current_period_end: inDays(30), plan: 'premium', billing_period: 'monthly' });
      db.professionals.push({ id: rid(), business_id: b.id, name: b.name.slice(0, 80), active: true, service_ids: null, sort: 0 });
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
  async createAppointment({ businessId, serviceId, startsAt, notes, professionalId }) {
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
    // Essencial: bloqueios e limite de agendamentos do mês (igual ao trigger do banco)
    if ((db.timeBlocks ??= []).some((t) => t.business_id === businessId && new Date(t.starts_at) < endsAt && new Date(t.ends_at) > startsAt)) {
      throw new Error('Este horário não está disponível (bloqueado pela empresa). Escolha outro.');
    }
    const plan = demoPlan(db, businessId);
    const limit = plan ? PLANS[plan].maxAppointmentsPerMonth : null;
    if (limit != null && countMonth(db, businessId, startsAt) >= limit) {
      throw new Error(`Esta empresa atingiu o limite de ${limit} agendamentos pelo app neste mês. Fale com ela pelo WhatsApp para marcar.`);
    }
    // Agenda por profissional (plano Profissional)
    const pros = bookablePros(db, businessId).filter((p) => professionalServes(p, serviceId));
    if (professionalId && !pros.some((p) => p.id === professionalId)) throw new Error('Profissional inválido para este serviço');
    const busy = await this.getProfessionalBusySlots(businessId, startsAt, endsAt);
    const proId = firstFreeProfessional(busy, startsAt, endsAt, professionalId ? [professionalId] : pros.map((p) => p.id));
    if (!proId) throw new Error('Esse horário acabou de ser ocupado. Escolha outro.');
    const appt: Appointment = {
      id: rid(), business_id: businessId, service_id: serviceId, client_id: u.id, service_name: svc.name,
      client_name: u.full_name || 'Cliente', client_phone: u.phone, starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString(),
      status: biz.requires_confirmation ? 'pending' : 'confirmed', notes: notes ?? '',
      professional_id: proId,
      client_record_id: upsertClient(db, businessId, u.id, u.full_name || 'Cliente', u.phone).id,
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
    if (status === 'no_show' && !demoCan(db, a.business_id, 'presenca')) throw new Error('Marcar falta está disponível a partir do plano Profissional');
    a.status = status;
    await save();
  },

  // Profissional
  async listProfessionals(businessId, includeInactive = false) {
    const db = await ownedBusiness(businessId);
    return db.professionals.filter((p) => p.business_id === businessId && (includeInactive || p.active)).sort(sortPros);
  },
  async saveProfessional(businessId, { id, ...rest }) {
    const db = await ownedBusiness(businessId);
    const name = rest.name.trim().slice(0, 80);
    if (!name) throw new Error('Informe o nome do profissional.');
    let p = id ? db.professionals.find((x) => x.id === id && x.business_id === businessId) : undefined;
    const wasActive = !!p?.active;
    if (rest.active && !wasActive) {
      const plan = demoPlan(db, businessId);
      const lim = plan ? PLANS[plan].maxProfessionals : 1;
      const n = db.professionals.filter((x) => x.business_id === businessId && x.active).length;
      if (lim != null && n >= lim) throw new Error(`Seu plano permite até ${lim} profissional(is) ativo(s). Faça upgrade para adicionar mais.`);
    }
    if (p) Object.assign(p, rest, { name });
    else {
      const sort = Math.max(-1, ...db.professionals.filter((x) => x.business_id === businessId).map((x) => x.sort)) + 1;
      p = { ...rest, name, id: rid(), business_id: businessId, sort };
      db.professionals.push(p);
    }
    await save();
    return p;
  },
  async listBookingProfessionals(businessId) {
    return bookablePros(await load(), businessId);
  },
  async getProfessionalBusySlots(businessId, from, to) {
    const db = await load();
    return db.appointments
      .filter((a) => a.business_id === businessId && ['pending', 'confirmed'].includes(a.status) && new Date(a.starts_at) < to && new Date(a.ends_at) > from)
      .map(({ starts_at, ends_at, professional_id }) => ({ starts_at, ends_at, professional_id: professional_id ?? null }));
  },
  async listClients(businessId, search) {
    const db = await ownedBusiness(businessId);
    if (!demoCan(db, businessId, 'clientes')) return [];
    const q = normalize(search ?? '');
    const digits = (search ?? '').replace(/\D/g, '');
    return db.clients
      .filter((c) => c.business_id === businessId)
      .filter((c) => !q || normalize(c.name).includes(q) || (!!digits && (c.phone ?? '').replace(/\D/g, '').includes(digits)))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  },
  async getClient(id) {
    const u = await me();
    const db = await load();
    const c = db.clients.find((x) => x.id === id);
    if (!c || !db.businesses.some((b) => b.id === c.business_id && b.owner_id === u.id) || !demoCan(db, c.business_id, 'clientes')) return null;
    return c;
  },
  async saveClient(businessId, { id, ...rest }) {
    const db = await ownedBusiness(businessId);
    if (!demoCan(db, businessId, 'clientes')) throw new Error('Cadastro de clientes está disponível a partir do plano Profissional');
    const data = { name: rest.name.trim(), phone: rest.phone?.trim() || null, notes: rest.notes.trim() };
    if (!data.name) throw new Error('Informe o nome do cliente.');
    let c = id ? db.clients.find((x) => x.id === id && x.business_id === businessId) : undefined;
    if (c) Object.assign(c, data);
    else {
      c = { ...data, id: rid(), business_id: businessId, profile_id: null, created_at: new Date().toISOString() };
      db.clients.push(c);
    }
    await save();
    return c;
  },
  async listClientAppointments(clientId) {
    const c = await this.getClient(clientId);
    const db = await load();
    if (!c || !demoCan(db, c.business_id, 'historico')) return [];
    return db.appointments.filter((a) => a.client_record_id === clientId).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  },

  async getSubscription(businessId) {
    const s = (await load()).subscriptions.find((x) => x.business_id === businessId);
    // Cópia: o objeto guardado é alterado no lugar e o React precisa ver um novo.
    return s ? { ...s } : null;
  },
  async verifyPlayPurchase({ productId, purchaseToken }) {
    void purchaseToken;
    const plan = planFromProductId(productId);
    if (!plan) throw new Error('Produto desconhecido.');
    return setDemoPlan(await this.getMyBusiness(), plan, 'monthly');
  },
  async demoSetPlan(plan, period) {
    return setDemoPlan(await this.getMyBusiness(), plan, period);
  },

  // Essencial
  async getBusinessBySlug(slug) {
    const db = await load();
    const s = slug.trim().toLowerCase();
    return db.businesses.find((b) => b.slug === s && b.is_published && isActive(db, b.id)) ?? null;
  },
  async isSlugAvailable(slug) {
    const db = await load();
    const s = slug.trim().toLowerCase();
    return !db.businesses.some((b) => b.slug === s && b.owner_id !== db.sessionUserId);
  },
  async saveMyBranding({ slug, brand_color }) {
    const b = await myBusinessOrFail();
    const db = await load();
    const s = slug.trim().toLowerCase();
    if (!isValidSlug(s)) throw new Error('Link inválido: use de 3 a 40 letras minúsculas, números ou hífen.');
    if (brand_color && !isValidColor(brand_color)) throw new Error('Cor inválida. Use o formato #RRGGBB.');
    if (db.businesses.some((x) => x.slug === s && x.id !== b.id)) throw new Error('Este link já está em uso por outra empresa. Escolha outro.');
    b.slug = s;
    b.brand_color = brand_color || null;
    await save();
    return b;
  },
  async listTimeBlocks(businessId, from, to) {
    const db = await load();
    return (db.timeBlocks ??= [])
      .filter((t) => t.business_id === businessId && new Date(t.starts_at) < to && new Date(t.ends_at) > from)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  },
  async addTimeBlocks(businessId, blocks) {
    const b = await myBusinessOrFail();
    if (b.id !== businessId) throw new Error('Sem permissão');
    const db = await load();
    const plan = demoPlan(db, businessId);
    if (!plan || !PLANS[plan].features.includes('bloqueios')) throw new Error('Bloqueios não estão disponíveis no seu plano.');
    const created: TimeBlock[] = blocks.map((x) => {
      if (x.ends_at <= x.starts_at) throw new Error('O fim do bloqueio precisa ser depois do início.');
      return { id: rid(), business_id: businessId, kind: x.kind, starts_at: x.starts_at.toISOString(), ends_at: x.ends_at.toISOString(), reason: x.reason ?? '' };
    });
    (db.timeBlocks ??= []).push(...created);
    await save();
    return created;
  },
  async deleteTimeBlock(id) {
    const b = await myBusinessOrFail();
    const db = await load();
    db.timeBlocks = (db.timeBlocks ?? []).filter((t) => !(t.id === id && t.business_id === b.id));
    await save();
  },
  async getBlockedSlots(businessId, from, to) {
    const db = await load();
    return (db.timeBlocks ??= [])
      .filter((t) => t.business_id === businessId && new Date(t.starts_at) < to && new Date(t.ends_at) > from)
      .map(({ starts_at, ends_at }) => ({ starts_at, ends_at }));
  },
  async countMonthAppointments(businessId, month = new Date()) {
    return countMonth(await load(), businessId, month);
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

// Planos da assinatura da empresa: Essencial, Profissional e Premium.
// Fonte única no app para preços, limites e recursos de cada plano.
// O servidor repete as mesmas regras em supabase/migrations/0003_plans.sql
// (função business_plan / business_has_feature) — mantenha os dois iguais.

export type PlanId = 'essencial' | 'profissional' | 'premium';

/** Recursos liberados por plano. Use com `planHas(plan, feature)`. */
export type Feature =
  // Essencial
  | 'pagina_agendamento' // página própria com logo e cores + link para Instagram/WhatsApp
  | 'whatsapp_mensagem' // cliente escolhe horário e cai no WhatsApp com mensagem pronta
  | 'bloqueios' // bloquear horários, folgas e feriados
  // Profissional
  | 'varios_profissionais'
  | 'clientes' // cadastro de clientes (nome, telefone, observações)
  | 'historico' // histórico de atendimentos por cliente
  | 'painel_do_dia'
  | 'presenca' // marcar compareceu / faltou
  // Premium
  | 'lembrete_whatsapp'
  | 'relatorios'
  | 'clientes_sumidos'
  | 'exportar'
  | 'qr_code'
  | 'suporte_prioritario';

export type Plan = {
  id: PlanId;
  name: string;
  tagline: string;
  /** Preço mensal em centavos (BRL). */
  monthlyCents: number;
  /** Preço anual em centavos (2 meses grátis). */
  yearlyCents: number;
  /** null = ilimitado */
  maxProfessionals: number | null;
  /** null = ilimitado */
  maxAppointmentsPerMonth: number | null;
  features: Feature[];
  /** Texto curto para a tela de planos. */
  highlights: string[];
  popular?: boolean;
};

const ESSENCIAL: Feature[] = ['pagina_agendamento', 'whatsapp_mensagem', 'bloqueios'];
const PROFISSIONAL: Feature[] = [...ESSENCIAL, 'varios_profissionais', 'clientes', 'historico', 'painel_do_dia', 'presenca'];
const PREMIUM: Feature[] = [...PROFISSIONAL, 'lembrete_whatsapp', 'relatorios', 'clientes_sumidos', 'exportar', 'qr_code', 'suporte_prioritario'];

export const PLANS: Record<PlanId, Plan> = {
  essencial: {
    id: 'essencial',
    name: 'Essencial',
    tagline: 'Para o profissional autônomo começando',
    monthlyCents: 3000,
    yearlyCents: 30000,
    maxProfessionals: 1,
    maxAppointmentsPerMonth: 100,
    features: ESSENCIAL,
    highlights: [
      '1 profissional / 1 agenda',
      'Página de agendamento com sua logo e cores',
      'Cliente escolhe o horário e cai no seu WhatsApp',
      'Bloqueio de horários, folgas e feriados',
      'Link próprio para Instagram e WhatsApp',
      'Até 100 agendamentos por mês',
    ],
  },
  profissional: {
    id: 'profissional',
    name: 'Profissional',
    tagline: 'Para a clínica pequena que quer organização',
    monthlyCents: 6500,
    yearlyCents: 65000,
    maxProfessionals: 3,
    maxAppointmentsPerMonth: null,
    features: PROFISSIONAL,
    popular: true,
    highlights: [
      'Tudo do Essencial',
      'Até 3 profissionais, cada um com sua agenda',
      'Agendamentos ilimitados',
      'Cadastro e histórico de clientes',
      'Painel do dia',
      'Marcar se o cliente compareceu ou faltou',
    ],
  },
  premium: {
    id: 'premium',
    name: 'Premium',
    tagline: 'Para reduzir faltas e acompanhar resultados',
    monthlyCents: 9000,
    yearlyCents: 90000,
    maxProfessionals: null,
    maxAppointmentsPerMonth: null,
    features: PREMIUM,
    highlights: [
      'Tudo do Profissional',
      'Profissionais ilimitados',
      'Lembrete de consulta pelo WhatsApp em 1 toque',
      'Relatórios mensais',
      'Lista de clientes sumidos',
      'Exportar clientes e agenda em planilha',
      'QR code para a recepção',
      'Suporte prioritário',
    ],
  },
};

export const PLAN_ORDER: PlanId[] = ['essencial', 'profissional', 'premium'];

/** Plano usado durante o teste grátis: libera tudo para a empresa conhecer. */
export const TRIAL_PLAN: PlanId = 'premium';

export function planHas(plan: PlanId | null | undefined, feature: Feature): boolean {
  return !!plan && PLANS[plan].features.includes(feature);
}

/** Menor plano que libera o recurso (para o aviso "disponível no plano X"). */
export function minPlanFor(feature: Feature): PlanId {
  return PLAN_ORDER.find((p) => PLANS[p].features.includes(feature)) ?? 'premium';
}

/**
 * IDs dos produtos no Google Play. Um produto de assinatura por plano, cada um
 * com dois planos base: "mensal" e "anual".
 */
export const PLAY_PRODUCT_IDS: Record<PlanId, string> = {
  essencial: 'plano_essencial',
  profissional: 'plano_profissional',
  premium: 'plano_premium',
};

export function planFromProductId(productId: string | null | undefined): PlanId | null {
  if (!productId) return null;
  const hit = PLAN_ORDER.find((p) => PLAY_PRODUCT_IDS[p] === productId);
  if (hit) return hit;
  // Produto antigo único ("assinatura_mensal") vira Profissional.
  if (productId === 'assinatura_mensal') return 'profissional';
  return null;
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

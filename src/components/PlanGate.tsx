// Mostra o conteúdo só se o plano da empresa libera o recurso.
// Uso: <PlanGate feature="relatorios"><Relatorios /></PlanGate>
// Precisa estar dentro do BusinessProvider (telas de /painel).
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { useMyBusiness } from '../context/BusinessContext';
import { minPlanFor, PLANS, type Feature } from '../lib/plans';
import { colors, space } from '../theme';
import { Badge, Button, Card, Loading, Muted } from './ui';

export const PLANS_ROUTE = '/painel/assinatura';

export function PlanGate({
  feature,
  children,
  title,
  description,
}: {
  feature: Feature;
  children: ReactNode;
  /** Nome do recurso no cartão de bloqueio (opcional). */
  title?: string;
  /** Texto explicando o que o recurso faz (opcional). */
  description?: string;
}) {
  const { loading, plan, can } = useMyBusiness();
  if (loading) return <Loading />;
  if (can(feature)) return <>{children}</>;
  return <UpgradeCard feature={feature} title={title} description={description} hasPlan={!!plan} />;
}

/** Cartão "Disponível no plano X" com botão para a tela de planos. */
export function UpgradeCard({
  feature,
  title,
  description,
  hasPlan = true,
}: {
  feature: Feature;
  title?: string;
  description?: string;
  hasPlan?: boolean;
}) {
  const needed = PLANS[minPlanFor(feature)];
  return (
    <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
      <Badge label={`Plano ${needed.name}`} />
      <Text style={{ fontSize: 17, fontWeight: '800', color: colors.primaryDark, marginTop: space(2) }}>
        {title ? `${title}: disponível no plano ${needed.name}` : `Disponível no plano ${needed.name}`}
      </Text>
      <Muted style={{ marginTop: space(1) }}>
        {description ??
          (hasPlan
            ? `Faça upgrade para o plano ${needed.name} para liberar este recurso.`
            : `Sua assinatura não está ativa. Assine o plano ${needed.name} ou superior para usar este recurso.`)}
      </Muted>
      <Button title="Ver planos" small style={{ marginTop: space(3) }} onPress={() => router.push(PLANS_ROUTE)} />
    </Card>
  );
}

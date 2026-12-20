// Mostra o conteúdo só se o plano da empresa libera o recurso; senão, convida a mudar de plano.
// Versão mínima criada pelo plano Essencial — pode ser substituída pela versão completa.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useMyBusiness } from '../context/BusinessContext';
import { minPlanFor, PLANS, type Feature } from '../lib/plans';
import { Button, Empty, Loading } from './ui';

export function PlanGate({ feature, children }: { feature: Feature; children: ReactNode }) {
  const { loading, can } = useMyBusiness();
  if (loading) return <Loading />;
  if (can(feature)) return <>{children}</>;
  const plan = PLANS[minPlanFor(feature)];
  return (
    <Empty
      title={`Disponível no plano ${plan.name}`}
      text="Assine ou mude de plano para usar este recurso."
      action={<Button title="Ver planos" onPress={() => router.push('/painel/assinatura')} />}
    />
  );
}

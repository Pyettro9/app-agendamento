import { router } from 'expo-router';
import { Text } from 'react-native';
import { AccountPanel, DemoFooter } from '../../components/AccountPanel';
import { Button, Card, Muted, Screen, Subtitle, Title } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { colors, space } from '../../theme';

export default function Conta() {
  const { profile } = useApp();

  if (!profile) {
    return (
      <Screen>
        <Title>Sua conta</Title>
        <Subtitle>Entre ou crie uma conta para agendar horários.</Subtitle>
        <Button title="Entrar" onPress={() => router.push('/entrar')} />
        <Button title="Criar conta de cliente" variant="outline" style={{ marginTop: space(3) }} onPress={() => router.push({ pathname: '/cadastro', params: { tipo: 'cliente' } })} />
        <Card style={{ marginTop: space(8) }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>🏢 Tem uma empresa?</Text>
          <Muted style={{ marginVertical: space(2) }}>
            Barbearia, consultório, escritório de advocacia... Cadastre-se e receba agendamentos pelo app. 30 dias grátis.
          </Muted>
          <Button title="Cadastrar minha empresa" variant="outline" onPress={() => router.push({ pathname: '/cadastro', params: { tipo: 'empresa' } })} />
        </Card>
        <DemoFooter />
      </Screen>
    );
  }

  if (profile.role === 'business') {
    return (
      <Screen>
        <Title>Conta de empresa</Title>
        <Button title="Ir para o painel da empresa" onPress={() => router.replace('/painel')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>Olá, {profile.full_name.split(' ')[0] || 'cliente'}</Title>
      <AccountPanel />
    </Screen>
  );
}

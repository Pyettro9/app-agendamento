import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '../api';
import { Button, ErrorText, Field, Muted, Screen, Subtitle, Title } from '../components/ui';
import { useApp } from '../context/AppContext';
import { notify } from '../lib/dialog';
import { safeNext } from '../lib/safeRedirect';
import { space } from '../theme';

export default function Entrar() {
  const next = safeNext(useLocalSearchParams<{ next?: string }>().next);
  const { refreshProfile } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    setLoading(true);
    try {
      await api.signIn(email, password);
      await refreshProfile();
      const p = await api.getMyProfile();
      // Volta para a tela de agendamento que já estava aberta (mantém o horário escolhido).
      if (next && p?.role === 'client') router.dismissTo(next as never);
      else router.replace(p?.role === 'business' ? '/painel' : '/inicio');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const forgot = async () => {
    if (!email.includes('@')) {
      setError('Digite seu e-mail acima para recuperar a senha.');
      return;
    }
    try {
      await api.resetPassword(email);
      notify('Verifique seu e-mail', 'Enviamos um link para criar uma nova senha.');
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <Screen>
      <Title>Bem-vindo de volta</Title>
      <Subtitle>Entre com sua conta de cliente ou de empresa.</Subtitle>
      <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="voce@email.com" />
      <Field label="Senha" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" placeholder="Sua senha" onSubmitEditing={submit} />
      <ErrorText>{error}</ErrorText>
      <Button title="Entrar" onPress={submit} loading={loading} />
      <Button title="Esqueci minha senha" variant="ghost" onPress={forgot} style={{ marginTop: space(2) }} />
      <Muted style={{ textAlign: 'center', marginTop: space(6) }}>Ainda não tem conta?</Muted>
      <Button title="Criar conta de cliente" variant="outline" style={{ marginTop: space(3) }} onPress={() => router.push({ pathname: '/cadastro', params: { tipo: 'cliente', next: next ?? '' } })} />
      <Button title="Cadastrar minha empresa" variant="ghost" style={{ marginTop: space(2) }} onPress={() => router.push({ pathname: '/cadastro', params: { tipo: 'empresa' } })} />
      {api.mode === 'demo' ? (
        <Muted style={{ textAlign: 'center', marginTop: space(6) }}>
          Modo demonstração — contas de teste:{'\n'}cliente@demo.com / empresa@demo.com (senha 123456)
        </Muted>
      ) : null}
    </Screen>
  );
}

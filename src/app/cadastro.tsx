import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '../api';
import { Button, ErrorText, Field, Muted, Screen, Subtitle } from '../components/ui';
import { useApp } from '../context/AppContext';
import { notify } from '../lib/dialog';
import { safeNext } from '../lib/safeRedirect';
import type { Role } from '../lib/types';
import { colors, radius, space } from '../theme';

export default function Cadastro() {
  const params = useLocalSearchParams<{ tipo?: string; next?: string }>();
  const { refreshProfile } = useApp();
  const [role, setRole] = useState<Role>(params.tipo === 'empresa' ? 'business' : 'client');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (fullName.trim().length < 2) return setError(role === 'business' ? 'Informe seu nome (responsável).' : 'Informe seu nome.');
    if (!email.includes('@')) return setError('Informe um e-mail válido.');
    if (password.length < 8) return setError('A senha precisa ter pelo menos 8 caracteres.');
    setLoading(true);
    try {
      const { needsEmailConfirmation } = await api.signUp({ email, password, fullName, phone, role });
      if (needsEmailConfirmation) {
        notify('Confirme seu e-mail', 'Enviamos um link de confirmação. Depois de confirmar, volte e entre.');
        router.replace('/entrar');
        return;
      }
      await refreshProfile();
      if (role === 'business') router.replace('/painel/perfil');
      else if (safeNext(params.next)) router.dismissTo(safeNext(params.next) as never);
      else router.replace('/inicio');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: role === 'business' ? 'Cadastrar empresa' : 'Criar conta' }} />
      <Text style={styles.q}>Como você vai usar o app?</Text>
      <View style={styles.roles}>
        <RoleOption active={role === 'client'} icon="🙋" title="Sou cliente" text="Quero encontrar e agendar horários" onPress={() => setRole('client')} />
        <RoleOption active={role === 'business'} icon="🏢" title="Sou empresa" text="Quero receber agendamentos" onPress={() => setRole('business')} />
      </View>
      {role === 'business' ? (
        <Subtitle>Teste grátis por 30 dias. Depois, assinatura mensal pelo Google Play. Você configura nome, endereço, serviços e horários logo em seguida.</Subtitle>
      ) : (
        <Subtitle>É grátis para clientes. O pagamento dos serviços é feito no local.</Subtitle>
      )}

      <Field label={role === 'business' ? 'Nome do responsável' : 'Seu nome'} value={fullName} onChangeText={setFullName} autoComplete="name" placeholder="Nome completo" />
      <Field label="Telefone / WhatsApp" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="(00) 00000-0000" />
      <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="voce@email.com" />
      <Field label="Senha" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder="Mínimo 8 caracteres" />
      {api.mode === 'demo' ? (
        <Muted style={{ color: colors.warning, marginTop: -space(1), marginBottom: space(2) }}>
          Modo demonstração: a conta fica salva só neste aparelho. Não use uma senha que você usa em outros lugares.
        </Muted>
      ) : null}
      <ErrorText>{error}</ErrorText>
      <Button title={role === 'business' ? 'Criar conta da empresa' : 'Criar minha conta'} onPress={submit} loading={loading} />
      <Muted style={{ textAlign: 'center', marginTop: space(4) }}>Ao criar a conta você concorda com a nossa Política de Privacidade.</Muted>
      <Button title="Ler a Política de Privacidade" variant="ghost" small onPress={() => router.push('/privacidade')} />
      <Button title="Já tenho conta" variant="ghost" onPress={() => router.replace('/entrar')} style={{ marginTop: space(2) }} />
    </Screen>
  );
}

function RoleOption({ active, icon, title, text, onPress }: { active: boolean; icon: string; title: string; text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: active }} onPress={onPress} style={[styles.role, active && styles.roleActive]}>
      <Text style={{ fontSize: 28 }}>{icon}</Text>
      <Text style={styles.roleTitle}>{title}</Text>
      <Text style={styles.roleText}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  q: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: space(3) },
  roles: { flexDirection: 'row', gap: space(3), marginBottom: space(4) },
  role: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: space(4) },
  roleActive: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primarySoft },
  roleTitle: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: space(2) },
  roleText: { fontSize: 13, color: colors.muted, marginTop: space(1) },
});

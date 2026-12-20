import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { resetDemoData } from '../api/demoApi';
import { useApp } from '../context/AppContext';
import { confirmAsync } from '../lib/dialog';
import { APP_NAME, space } from '../theme';
import { Button, Card, ErrorText, Field, Muted, SectionTitle } from './ui';

/** Dados pessoais + sair. Usado na aba Conta do cliente e no painel da empresa. */
export function AccountPanel() {
  const { profile, refreshProfile, signOut } = useApp();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setName(profile?.full_name ?? '');
    setPhone(profile?.phone ?? '');
  }, [profile]);

  if (!profile) return null;

  const save = async () => {
    setSaving(true);
    setMsg('');
    setError('');
    try {
      await api.updateMyProfile({ full_name: name.trim(), phone: phone.trim() || null });
      await refreshProfile();
      setMsg('Dados salvos.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const logout = async () => {
    if (!(await confirmAsync('Sair da conta?', '', 'Sair'))) return;
    await signOut();
    router.replace('/inicio');
  };

  return (
    <>
      <SectionTitle>Meus dados</SectionTitle>
      <Card>
        <Muted style={{ marginBottom: space(3) }}>Tipo de conta: {profile.role === 'business' ? 'Empresa' : 'Cliente'}</Muted>
        <Field label="Nome" value={name} onChangeText={setName} />
        <Field label="Telefone / WhatsApp" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <ErrorText>{error}</ErrorText>
        {msg ? <Muted style={{ marginBottom: space(2) }}>{msg}</Muted> : null}
        <Button title="Salvar" onPress={save} loading={saving} />
      </Card>
      <Button title="Sair da conta" variant="danger" onPress={logout} />
      <Button
        title="Excluir minha conta"
        variant="ghost"
        small
        style={{ marginTop: space(4) }}
        onPress={async () => {
          const extra = profile.role === 'business' ? ' Sua empresa, serviços e agenda também serão apagados. Cancele a assinatura no Google Play antes.' : '';
          if (!(await confirmAsync('Excluir conta?', `Todos os seus dados serão apagados e isso não pode ser desfeito.${extra}`, 'Excluir'))) return;
          try {
            await api.deleteAccount();
            await signOut();
            router.replace('/inicio');
          } catch (e: any) {
            setError(e.message);
          }
        }}
      />
      <DemoFooter />
    </>
  );
}

export function DemoFooter() {
  if (api.mode !== 'demo') return null;
  return (
    <Card style={{ marginTop: space(6) }}>
      <Muted>
        {APP_NAME} está em modo demonstração: os dados ficam só neste aparelho. Configure o Supabase no arquivo .env para usar de verdade (veja o LEIA-ME).
      </Muted>
      <Button
        title="Restaurar dados de exemplo"
        variant="ghost"
        small
        onPress={async () => {
          if (await confirmAsync('Restaurar dados de exemplo?', 'Apaga tudo que foi criado no modo demonstração.', 'Restaurar')) {
            await resetDemoData();
            router.replace('/inicio');
          }
        }}
      />
    </Card>
  );
}

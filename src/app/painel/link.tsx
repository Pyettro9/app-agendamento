// Plano Essencial: link próprio da página de agendamento e cor da marca.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { api } from '../../api';
import { PlanGate } from '../../components/PlanGate';
import { Button, Card, ErrorText, Loading, Muted, Row, Screen, SectionTitle } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { BRAND_COLORS, brandColor, isValidColor, isValidSlug, publicBookingUrl, slugify, textOn } from '../../lib/publicPage';
import { copyText, shareText } from '../../lib/share';
import { colors, radius, space } from '../../theme';

export default function MeuLink() {
  return (
    <PlanGate feature="pagina_agendamento">
      <MeuLinkConteudo />
    </PlanGate>
  );
}

function MeuLinkConteudo() {
  const { business, loading, reload } = useMyBusiness();
  const [slug, setSlug] = useState('');
  const [color, setColor] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [copyMsg, setCopyMsg] = useState('');

  useEffect(() => {
    if (business) {
      setSlug(business.slug ?? slugify(business.name));
      setColor(business.brand_color ?? '');
    }
  }, [business]);

  if (loading) return <Loading />;
  if (!business) {
    return (
      <Screen>
        <Muted>Cadastre sua empresa primeiro.</Muted>
        <Button title="Configurar empresa" onPress={() => router.push('/painel/perfil')} style={{ marginTop: space(3) }} />
      </Screen>
    );
  }

  const savedSlug = business.slug ?? '';
  const url = savedSlug ? publicBookingUrl(savedSlug) : '';
  const dirty = slug !== savedSlug || (color || null) !== (business.brand_color ?? null);
  const preview = brandColor(isValidColor(color) ? color : null);

  const save = async () => {
    setError('');
    setMsg('');
    const s = slug.trim().toLowerCase();
    if (!isValidSlug(s)) return setError('O link precisa ter de 3 a 40 caracteres: letras minúsculas, números e hífen (sem acento ou espaço).');
    if (color && !isValidColor(color)) return setError('Cor inválida. Use o formato #RRGGBB, por exemplo #0E7C66.');
    setSaving(true);
    try {
      if (s !== savedSlug && !(await api.isSlugAvailable(s))) {
        setError('Este link já está em uso por outra empresa. Tente outro.');
        return;
      }
      await api.saveMyBranding({ slug: s, brand_color: color || null });
      await reload();
      setMsg('Salvo! Seu link já está funcionando.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const showResult = (r: 'copied' | 'shared' | 'failed') => {
    if (r === 'copied') setCopyMsg('Link copiado! Agora é só colar na bio ou na conversa.');
    else if (r === 'failed') setCopyMsg('Não deu para copiar automaticamente. Selecione o link acima e copie.');
    else setCopyMsg('');
  };

  const copy = () => copyText(url).then(showResult);

  const share = () =>
    shareText(`Agende seu horário com ${business.name} pelo link:`, url)
      .then(showResult)
      .catch(() => setError('Não foi possível compartilhar.'));

  return (
    <Screen>
      <SectionTitle>Seu link de agendamento</SectionTitle>
      <Muted>
        Seus clientes escolhem o serviço, o dia e o horário nesta página e mandam a mensagem pronta para o seu WhatsApp — sem precisar
        instalar nada.
      </Muted>

      {url ? (
        <Card style={{ marginTop: space(4) }}>
          <Text selectable style={{ fontSize: 16, fontWeight: '700', color: colors.primaryDark }}>
            {url}
          </Text>
          <Row style={{ marginTop: space(3), flexWrap: 'wrap' }}>
            <Button title="Copiar link" small onPress={copy} />
            <Button title="Compartilhar" small variant="outline" onPress={share} />
            <Button title="Ver minha página" small variant="ghost" onPress={() => router.push(`/e/${savedSlug}`)} />
          </Row>
          {copyMsg ? <Muted style={{ marginTop: space(2) }}>{copyMsg}</Muted> : null}
        </Card>
      ) : null}

      <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
        <Text style={{ fontWeight: '700', color: colors.text, marginBottom: space(1) }}>💡 Dica</Text>
        <Muted>
          Coloque o link na bio do Instagram (Editar perfil › Links) e na mensagem de saudação ou no perfil comercial do WhatsApp. Assim quem
          chega já agenda sozinho.
        </Muted>
      </Card>

      <SectionTitle>Personalizar</SectionTitle>
      <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: space(1.5) }}>Endereço do link</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: '#fff', paddingLeft: space(3.5) }}>
        <Text style={{ color: colors.muted, fontSize: 16 }}>…/e/</Text>
        <TextInput
          value={slug}
          onChangeText={(v) => setSlug(v.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''))}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={40}
          placeholder="barbearia-do-ze"
          placeholderTextColor="#9AA5B1"
          accessibilityLabel="Endereço do link"
          style={{ flex: 1, paddingVertical: space(3), paddingRight: space(3), fontSize: 16, color: colors.text }}
        />
      </View>
      <Muted style={{ marginTop: space(1), marginBottom: space(4) }}>Curto e fácil de lembrar: letras, números e hífen.</Muted>

      <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: space(2) }}>Cor da marca</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2), marginBottom: space(2) }}>
        {BRAND_COLORS.map((c) => (
          <Pressable
            key={c}
            accessibilityRole="button"
            accessibilityLabel={`Cor ${c}`}
            accessibilityState={{ selected: color.toLowerCase() === c.toLowerCase() }}
            onPress={() => setColor(c)}
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: c,
              borderWidth: 3,
              borderColor: color.toLowerCase() === c.toLowerCase() ? colors.text : '#fff',
            }}
          />
        ))}
      </View>
      <TextInput
        value={color}
        onChangeText={(v) => setColor(v.trim())}
        placeholder="#0E7C66 (opcional)"
        placeholderTextColor="#9AA5B1"
        autoCapitalize="characters"
        maxLength={7}
        accessibilityLabel="Cor da marca em hexadecimal"
        style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: '#fff', paddingHorizontal: space(3.5), paddingVertical: space(3), fontSize: 16, color: colors.text }}
      />

      <View style={{ marginTop: space(3), marginBottom: space(4), borderRadius: radius.md, backgroundColor: preview, padding: space(4) }}>
        <Text style={{ color: textOn(preview), fontWeight: '800', fontSize: 16 }}>{business.name}</Text>
        <Text style={{ color: textOn(preview), opacity: 0.85 }}>Prévia do topo da sua página</Text>
      </View>
      <Muted style={{ marginBottom: space(4) }}>A página usa a logo e a cor da sua empresa. A logo vem do cadastro da empresa.</Muted>

      <ErrorText>{error}</ErrorText>
      {msg ? <Text style={{ color: colors.success, marginBottom: space(3), fontWeight: '600' }}>{msg}</Text> : null}
      <Button title="Salvar" onPress={save} loading={saving} disabled={!dirty} />
    </Screen>
  );
}

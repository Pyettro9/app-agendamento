import { useEffect, useState } from 'react';
import { Image, Platform, Share, Text, View } from 'react-native';
import { PlanGate } from '../../components/PlanGate';
import { QrCode } from '../../components/premium/QrCode';
import { Avatar, Button, Chip, Muted, Row, Screen, Subtitle, Title } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { notify } from '../../lib/dialog';
import { bookingPageUrl } from '../../lib/premium';
import { colors, radius, space } from '../../theme';

export default function QrCodeScreen() {
  return (
    <PlanGate feature="qr_code" title="QR code para a recepção">
      <QrPoster />
    </PlanGate>
  );
}

type Paper = 'A4' | 'A5';
const PRINT_STYLE_ID = 'qr-print-style';
const POSTER_ID = 'qr-poster';

/** CSS de impressão: só o cartaz aparece, no tamanho do papel escolhido. */
function printCss(paper: Paper): string {
  const qr = paper === 'A4' ? '130mm' : '95mm';
  const scale = paper === 'A4' ? 1.5 : 1.1;
  return `@media print {
  @page { size: ${paper} portrait; margin: 10mm; }
  html, body { background: #fff !important; }
  body * { visibility: hidden !important; }
  #${POSTER_ID}, #${POSTER_ID} * { visibility: visible !important; }
  #${POSTER_ID} { position: fixed !important; left: 0; top: 0; right: 0; width: auto !important; max-width: none !important;
    border: none !important; box-shadow: none !important; zoom: ${scale};
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  #${POSTER_ID} img.qr { width: calc(${qr} / ${scale}) !important; height: calc(${qr} / ${scale}) !important; }
}`;
}

async function shareLink(message: string, url: string) {
  if (Platform.OS === 'web') {
    try {
      if (navigator.share) await navigator.share({ text: message, url });
      else {
        await navigator.clipboard.writeText(url);
        notify('Link copiado', url);
      }
    } catch {
      // Usuário fechou a janela de compartilhar.
    }
    return;
  }
  await Share.share({ message });
}

function QrPoster() {
  const { business } = useMyBusiness();
  const [paper, setPaper] = useState<Paper>('A4');

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let el = document.getElementById(PRINT_STYLE_ID) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.id = PRINT_STYLE_ID;
      document.head.appendChild(el);
    }
    el.textContent = printCss(paper);
  }, [paper]);

  useEffect(
    () => () => {
      if (Platform.OS === 'web' && typeof document !== 'undefined') document.getElementById(PRINT_STYLE_ID)?.remove();
    },
    [],
  );

  if (!business) return null;
  const url = bookingPageUrl(business);
  const shortUrl = url.replace(/^https?:\/\//, '');

  return (
    <Screen>
      <Title>QR code</Title>
      <Subtitle>Imprima e deixe na recepção, no espelho ou no balcão: o cliente aponta a câmera do celular e cai na sua página de agendamento.</Subtitle>

      <View
        nativeID={POSTER_ID}
        style={{
          backgroundColor: '#fff',
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          padding: space(6),
          alignItems: 'center',
          alignSelf: 'center',
          width: '100%',
          maxWidth: 420,
        }}
      >
        {business.logo_url ? (
          <Image source={{ uri: business.logo_url }} style={{ width: 72, height: 72, borderRadius: 36 }} accessibilityLabel={`Logo da ${business.name}`} />
        ) : (
          <Avatar name={business.name} size={72} />
        )}
        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center', marginTop: space(3) }}>{business.name}</Text>
        <Text style={{ fontSize: 28, fontWeight: '800', color: colors.primary, textAlign: 'center', marginTop: space(2) }}>Agende pelo celular</Text>
        <Text style={{ fontSize: 15, color: colors.muted, textAlign: 'center', marginTop: space(1), marginBottom: space(4) }}>
          Aponte a câmera para o código
        </Text>
        <QrCode value={url} size={240} />
        <Text selectable style={{ fontSize: 14, fontWeight: '600', color: colors.text, textAlign: 'center', marginTop: space(4) }}>
          {shortUrl}
        </Text>
      </View>

      <View style={{ marginTop: space(5), gap: space(3) }}>
        {Platform.OS === 'web' ? (
          <>
            <Row>
              <Muted>Papel:</Muted>
              <Chip label="A4" active={paper === 'A4'} onPress={() => setPaper('A4')} />
              <Chip label="A5 (meia folha)" active={paper === 'A5'} onPress={() => setPaper('A5')} />
            </Row>
            <Button title="Imprimir" onPress={() => window.print()} />
            <Muted style={{ fontSize: 12 }}>Na janela de impressão você também pode escolher “Salvar como PDF”.</Muted>
          </>
        ) : (
          <Muted>Para imprimir em A4/A5, abra o painel pelo computador (agendacerta.app) e use o botão Imprimir.</Muted>
        )}
        <Button title="Compartilhar link" variant="outline" onPress={() => shareLink(`Agende pelo celular na ${business.name}: ${url}`, url)} />
      </View>
    </Screen>
  );
}

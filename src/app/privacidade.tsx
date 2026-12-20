import { Text } from 'react-native';
import { Muted, Screen, SectionTitle, Title } from '../components/ui';
import { APP_NAME, colors } from '../theme';

// MODELO de política de privacidade. Revise com um advogado e preencha o
// e-mail de contato antes de publicar. Endereço público: https://SEU-SITE/privacidade
const CONTACT_EMAIL = 'contato@seudominio.com.br';

const P = ({ children }: { children: React.ReactNode }) => <Text style={{ color: colors.text, fontSize: 15, lineHeight: 23, marginBottom: 10 }}>{children}</Text>;

export default function Privacidade() {
  return (
    <Screen>
      <Title>Política de Privacidade</Title>
      <Muted>Última atualização: dezembro de 2026</Muted>

      <SectionTitle>1. Quem somos</SectionTitle>
      <P>
        O {APP_NAME} conecta clientes a empresas e profissionais (como barbearias, clínicas e escritórios) para agendamento de horários. Esta política explica
        quais dados coletamos e como os usamos, conforme a Lei Geral de Proteção de Dados (LGPD — Lei 13.709/2018).
      </P>

      <SectionTitle>2. Dados que coletamos</SectionTitle>
      <P>• Conta: nome, e-mail, telefone e senha (guardada de forma criptografada).</P>
      <P>• Agendamentos: empresa, serviço, data, horário e observações que você escrever.</P>
      <P>• Empresas: nome, endereço, telefone, serviços, preços e horários, exibidos publicamente no app.</P>
      <P>• Localização: só quando você toca em "usar minha localização", para descobrir sua cidade. Não guardamos sua localização.</P>
      <P>• Pagamentos: a assinatura das empresas é processada pelo Google Play. Não recebemos dados de cartão.</P>

      <SectionTitle>3. Como usamos</SectionTitle>
      <P>Para criar e manter sua conta, mostrar empresas da sua cidade, registrar agendamentos e permitir que a empresa veja seu nome e telefone para atender você.</P>

      <SectionTitle>4. Compartilhamento</SectionTitle>
      <P>
        Seu nome, telefone e os dados do agendamento são compartilhados apenas com a empresa em que você agendou. Usamos provedores de infraestrutura (hospedagem e
        banco de dados) que tratam os dados em nosso nome. Não vendemos seus dados.
      </P>

      <SectionTitle>5. Seus direitos e exclusão da conta</SectionTitle>
      <P>
        Você pode acessar e corrigir seus dados na aba Conta e excluir sua conta a qualquer momento em Conta › Excluir minha conta. A exclusão apaga seus dados
        pessoais e agendamentos. Também pode pedir pelo e-mail {CONTACT_EMAIL}.
      </P>

      <SectionTitle>6. Contato</SectionTitle>
      <P>Dúvidas sobre privacidade: {CONTACT_EMAIL}</P>
    </Screen>
  );
}

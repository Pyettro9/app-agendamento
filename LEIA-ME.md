# Agenda Certa — app de agendamento para qualquer empresa

Um app só, com dois tipos de conta:

- **Cliente** (grátis): escolhe a cidade e procura por categoria. Exemplos: Saúde › Médicos › Urologista, Beleza › Barbearias, Jurídico › Advogados › Trabalhista. Também pode buscar por texto. Vê a lista ou o mapa, abre a página da empresa (mapa, serviços, preços, horários, WhatsApp, "Como chegar") e agenda um horário livre. O pagamento é feito no local.
- **Empresa** (assinatura mensal pelo Google Play, com 30 dias grátis):
  - edita nome, descrição, categoria, endereço (aparece no mapa), telefone e WhatsApp;
  - cadastra serviços (duração e preço) e horários de funcionamento com intervalo de almoço;
  - escolhe **se quer confirmar cada agendamento** ou se ele já entra confirmado;
  - gerencia a agenda: confirmar, recusar, concluir, marcar falta ou cancelar.

Funciona em:

- **Android**: app na Play Store.
- **iPhone**: pelo navegador (Safari), sem App Store.
- **Windows e qualquer computador**: pelo navegador, ótimo para a empresa usar o painel no balcão.

O nome e as cores do app ficam em `src/theme.ts` (`APP_NAME`). O nome também aparece em `app.json`.

**Segurança:** leia `docs/auditoria-seguranca.md`. Resumo: no `.env` e na Vercel só entram a URL e a chave **anon** do Supabase. A chave **service_role** e o JSON do Google ficam **só** no Supabase (`supabase secrets set`), nunca no app nem no GitHub.

---

## 1. Ver o app funcionando agora (modo demonstração)

Sem configurar nada, o app roda com **dados de exemplo** salvos só no seu computador. São empresas em São Paulo: barbearias, clínica de urologia, dermatologista, advogados, dentista, salão e contabilidade.

```powershell
cd $HOME\Documents\app-agendamento
npm install
npm run web
```

O navegador abre em http://localhost:8081. Contas de teste (senha `123456`):

| Conta | E-mail |
|---|---|
| Cliente | `cliente@demo.com` |
| Barbearia (confirma na hora) | `empresa@demo.com` |
| Clínica de urologia (confirma manualmente) | `empresa2@demo.com` |

Para apagar tudo e voltar aos exemplos, use Conta › "Restaurar dados de exemplo".

No modo demonstração aparece uma faixa amarela **MODO DEMONSTRAÇÃO** no topo. As contas criadas nele (com a senha) ficam salvas em texto só naquele aparelho/navegador, então nunca use uma senha de verdade ali. Ele liga sozinho no `npm run web`/`npx expo start`; num site ou app **publicado** só liga com a variável `EXPO_PUBLIC_DEMO=1` (o `vercel.json` já traz essa variável, veja o passo 3).

Para ver no celular Android durante o desenvolvimento, use `npx expo start` e o app **Expo Go**. A parte de assinatura só funciona num build de verdade (passo 4).

---

## 2. Colocar no ar de verdade: banco de dados (Supabase, grátis para começar)

1. Crie uma conta em https://supabase.com e depois um projeto. Escolha a região **South America (São Paulo)**.
2. Abra **SQL Editor** e rode, nesta ordem, o conteúdo de:
   - `supabase/migrations/0001_schema.sql` (tabelas e regras de segurança)
   - `supabase/migrations/0002_categories.sql` (categorias)
   - `supabase/migrations/0003_plans.sql`, `0005_essencial.sql`, `0006_profissional.sql` e `0007_premium.sql` (planos)
   - `supabase/migrations/0008_seguranca.sql` (reforço de segurança: **obrigatório**, rode sempre por último)
3. Abra **Project Settings › API** e copie a *Project URL* e a chave *anon public*. **Não** copie a *service_role* / *secret*: ela dá acesso total ao banco e nunca vai no app.
4. Copie o arquivo `.env.example` para `.env` e cole os dois valores.
5. No painel do Supabase, em **Authentication**: deixe ligada a confirmação de e-mail (*Confirm email*), ative a proteção contra senhas vazadas (*Leaked password protection*) e coloque o tamanho mínimo de senha em 8 (o app já pede 8).
6. Em **Authentication › URL Configuration**, coloque o endereço do seu site (passo 3) em *Site URL*.
7. Rode `npm run web` de novo. Agora o app usa o banco real; o modo demonstração desliga sozinho.

### Funções do servidor (assinatura e exclusão de conta)

Instale a CLI do Supabase (https://supabase.com/docs/guides/cli) e rode:

```powershell
npx supabase login
```

```powershell
npx supabase link --project-ref SEU_PROJECT_REF
```

```powershell
npx supabase functions deploy verify-play-purchase
```

```powershell
npx supabase functions deploy delete-account
```

```powershell
npx supabase functions deploy play-notifications --no-verify-jwt
```

Os segredos dessas funções estão no passo 4.

---

## 3. Site para iPhone e computador (Vercel, grátis)

1. Crie uma conta em https://vercel.com e importe a pasta do projeto (o jeito mais fácil é subir antes para o GitHub).
2. Em *Environment Variables*, coloque as mesmas variáveis do `.env` (só as `EXPO_PUBLIC_...`; nunca a service_role).
3. O arquivo `vercel.json` já configura o build e os cabeçalhos de segurança do site. Ao publicar, você ganha um endereço como `agenda-certa.vercel.app`, e pode usar um domínio próprio depois.

**Modo demonstração no site:** o `vercel.json` traz `EXPO_PUBLIC_DEMO=1` no comando de build (`"buildCommand": "EXPO_PUBLIC_DEMO=1 npx expo export --platform web"`), então o site sobe em demonstração mesmo sem Supabase, com a faixa amarela no topo. Quando as chaves do Supabase estiverem nas *Environment Variables*, o site passa a usar o banco real sozinho. Depois que o banco real estiver no ar, **apague `EXPO_PUBLIC_DEMO=1 `** do `buildCommand`: assim, se um dia as chaves sumirem, o site mostra "Site em configuração" em vez de cair no modo demonstração.
4. No iPhone, o cliente abre o site no Safari e toca em **Compartilhar › Adicionar à Tela de Início**. O ícone fica igual ao de um app.

Para gerar o site manualmente: `npm run build:web`. O resultado fica na pasta `dist/`.

---

## 4. Play Store e assinatura das empresas

**Custo: US$ 25, pagos uma única vez**, na Google Play Console.

1. Crie a conta em https://play.google.com/console. A verificação de identidade leva alguns dias.
2. Crie o app com o pacote **`com.agendacerta.app`**. Se quiser outro nome, troque antes em `app.json` (`android.package`) e em `src/app/painel/assinatura.tsx` (`PLAY_PACKAGE`).
3. Gere o build com o EAS (conta grátis em https://expo.dev):

   ```powershell
   npx eas-cli@latest login
   ```

   ```powershell
   npx eas-cli@latest build -p android --profile production
   ```

   Envie o arquivo `.aab` gerado para a faixa **Teste interno** da Play Console.
4. Crie as **3 assinaturas** em **Monetizar › Produtos › Assinaturas**, uma por plano. Os IDs precisam ser exatamente estes (estão em `src/lib/plans.ts` e `supabase/functions/_shared/play.ts`):

   | ID do produto        | Plano        | Plano base `mensal`        | Plano base `anual`          |
   | -------------------- | ------------ | -------------------------- | --------------------------- |
   | `plano_essencial`    | Essencial    | R$ 30,00, renova todo mês  | R$ 300,00, renova todo ano  |
   | `plano_profissional` | Profissional | R$ 65,00, renova todo mês  | R$ 650,00, renova todo ano  |
   | `plano_premium`      | Premium      | R$ 90,00, renova todo mês  | R$ 900,00, renova todo ano  |

   Em cada produto, crie os **dois planos base** com os IDs `mensal` e `anual` (tipo "renovação automática") e ative os dois. O anual sai com 2 meses grátis. Não crie teste grátis no Play: os 30 dias grátis já são dados pelo próprio app.

   **Troca de plano:** o app usa a substituição de assinatura do Google Play. A empresa pode subir, descer ou passar de mensal para anual a qualquer momento; a troca vale na hora e o valor que sobrou do plano antigo vira dias no novo ("with-time-proration"). Não é preciso configurar nada para isso no Play Console.

   **Implantação (R$ 150):** não é cobrada pelo Google Play. Combine pelo WhatsApp de suporte (`EXPO_PUBLIC_SUPPORT_WHATSAPP`); no plano anual ela é grátis.

   Quem já assinava o produto antigo `assinatura_mensal` continua valendo e conta como plano Profissional.
5. Crie uma conta de serviço:
   1. No Google Cloud, em **IAM › Contas de serviço**, crie a conta e gere uma chave JSON.
   2. Na Play Console, em **Usuários e permissões**, convide o e-mail dessa conta com acesso a "Ver dados financeiros" e "Gerenciar pedidos e assinaturas".
6. Configure os segredos no Supabase:

   ```powershell
   npx supabase secrets set PLAY_PACKAGE_NAME=com.agendacerta.app PLAY_WEBHOOK_SECRET=invente-uma-senha-longa
   ```

   ```powershell
   npx supabase secrets set GOOGLE_SERVICE_ACCOUNT_JSON="$(Get-Content .\google-service-account.json -Raw)"
   ```

7. Configure as renovações automáticas (RTDN):
   1. No Google Cloud, crie um tópico Pub/Sub e dê permissão de publicação a `google-play-developer-notifications@system.gserviceaccount.com`.
   2. Crie uma assinatura do tipo **push** para `https://SEU-PROJETO.supabase.co/functions/v1/play-notifications?secret=SUA_SENHA` (a mesma senha do `PLAY_WEBHOOK_SECRET`; use uma senha longa e aleatória).
   3. Recomendado: na mesma assinatura push, ative **Autenticação**, escolha uma conta de serviço e use como público (*audience*) `https://SEU-PROJETO.supabase.co/functions/v1/play-notifications`. Depois rode:

      ```powershell
      npx supabase secrets set PUBSUB_SERVICE_ACCOUNT=email-da-conta@SEU-PROJETO-GCP.iam.gserviceaccount.com PUBSUB_AUDIENCE=https://SEU-PROJETO.supabase.co/functions/v1/play-notifications
      ```

      Assim a função só aceita mensagens assinadas pelo Google. (Mesmo sem isso, ninguém ganha assinatura grátis forjando uma mensagem: a função sempre reconsulta o Google Play.)
   4. Na Play Console, em **Monetizar › Configuração**, informe o tópico.
8. Preencha a ficha da loja:
   - ícone, capturas de tela e descrição;
   - link da **Política de Privacidade**: `https://SEU-SITE/privacidade`. Revise o texto e troque o e-mail em `src/app/privacidade.tsx`;
   - **Exclusão de conta**: o app já tem o botão Conta › Excluir minha conta;
   - questionário de classificação e o formulário de segurança de dados.

**Atenção:** contas pessoais novas na Play Console precisam fazer um **teste fechado com pelo menos 12 testadores por 14 dias** antes de publicar para todos. Comece cedo.

### Como a empresa paga

- No **Android**: aba Plano › escolha Mensal ou Anual › Assinar (ou trocar de) Essencial, Profissional ou Premium. O Google cobra, o servidor confere a compra no Google e grava o plano e o período da empresa.
- No **computador ou iPhone**: o painel funciona normalmente e mostra os planos, mas o botão de assinar só existe no app Android. No modo demonstração os botões simulam a escolha do plano, para testar os recursos de cada um. Isso segue a regra do Google Play: assinaturas vendidas no app passam pelo Google, que fica com 15% no primeiro ano.
- Sem assinatura ativa, a empresa some das buscas, mas os dados ficam guardados.

---

## 5. Ícone e tela de abertura

Troque as imagens em `assets/` (`icon.png` 1024×1024, `android-icon-foreground.png`, `splash-icon.png`, `favicon.png`) mantendo os mesmos nomes.

## 6. Mapa

O mapa usa OpenStreetMap, que é grátis e não exige chave. Quando tiver muitos acessos, a política do OpenStreetMap pede que você use um provedor de mapas, como MapTiler ou Stadia, que têm plano grátis. Basta colocar a URL em `EXPO_PUBLIC_MAP_TILES` no `.env`.

---

## Comandos úteis

| Comando | O que faz |
|---|---|
| `npm run web` | abre o app no navegador |
| `npx expo start` | abre para testar no celular |
| `npm run typecheck` | confere erros de código |
| `npm run test:slots` | testa o cálculo de horários livres |
| `npm run test:db` | testa as regras do banco (39 testes, roda num Postgres embutido) |
| `npm run gen:categories` | gera o SQL depois de editar as categorias em `src/data/categories.ts` |
| `npm run build:web` | gera o site para publicar |

## Estrutura

```
src/app/            telas (cada arquivo é uma rota)
  (cliente)/        abas do cliente: início, meus horários, conta
  painel/           abas da empresa: agenda, serviços, horários, empresa, plano
  categoria/[id]    categorias e especialidades
  empresa/[id]      página pública da empresa
  agendar/[id]      fluxo de agendamento
src/api/            acesso a dados (Supabase real ou modo demonstração)
src/data/           lista de categorias
src/lib/            horários livres, formatação, mapa, assinatura
supabase/           banco (migrations) e funções do servidor
```

## Ainda não incluído (ideias para próximas versões)

- Várias pessoas atendendo na mesma empresa (agenda por profissional)
- Notificação no celular e lembrete por WhatsApp antes do horário
- Envio de logo e fotos da empresa (o banco já tem o espaço `logos` pronto)
- Avaliações e notas dos clientes
- Pagamento da assinatura pelo site (Mercado Pago ou Stripe) para empresas sem Android
- App na App Store da Apple (o mesmo código já gera a versão de iPhone; falta só a conta de US$ 99 por ano)

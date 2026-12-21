# Auditoria de segurança — Agenda Certa

Data: dezembro de 2026. Escopo: todo o repositório (considerado **público** no GitHub), o histórico do git, o banco (migrações `0001`–`0007`), as Edge Functions, o app e o site.

O que foi corrigido está em `supabase/migrations/0008_seguranca.sql`, nas Edge Functions e no app. O teste `npm run test:db:seguranca` (`scripts/test-db-seguranca.mjs`) prova as regras: 64 verificações, todas passando.

---

## Resposta curta

- **Nenhuma chave secreta, senha ou JSON do Google foi encontrada no repositório nem no histórico do git.** O `.env` e o `google-service-account.json` nunca foram enviados.
- As únicas "senhas" no código são as do **modo demonstração** (`123456`), que são de mentira e de propósito.
- O banco já estava bem protegido: nenhum usuário conseguia ler telefone, observações ou agendamentos de outro. Encontramos pontos menores, que foram corrigidos.
- O maior risco real era **o site publicado cair no modo demonstração sem ninguém perceber**. Nesse modo as contas e senhas ficam salvas em texto no navegador da pessoa. Agora isso só acontece de propósito, e com uma faixa amarela bem visível.

---

## Chave `anon` × chave `service_role`

O Supabase dá duas chaves. A diferença é muito importante:

| | **anon** (ou "publishable") | **service_role** (ou "secret") |
|---|---|---|
| Onde fica | No app e no site (`EXPO_PUBLIC_SUPABASE_ANON_KEY`) | **Só** no servidor (Edge Functions, que o Supabase já fornece sozinho) |
| Alguém pode ver? | Sim, qualquer pessoa que abra o site consegue ler. **Tudo bem**, é pública por natureza | Nunca deveria |
| O que permite | Só o que as regras do banco (RLS) deixam: cada um vê só o que é seu | **Tudo**: ignora todas as regras, lê e apaga qualquer dado |
| Se vazar | Nada grave | Grave: troque a chave na hora |

Regra de ouro: **tudo que começa com `EXPO_PUBLIC_` vai junto no app e no site e pode ser lido por qualquer pessoa.** Lá só entram a URL e a chave anon. O app agora **se recusa a funcionar** se alguém colar a service_role no lugar da anon, e mostra um aviso para trocar a chave.

---

## O que foi verificado

1. **Segredos**: todos os arquivos rastreados e todo o histórico (`git log -p --all`) foram procurados atrás de service_role, chaves `sb_secret_`, JWTs, `private_key`, tokens e senhas, incluindo `.env*`, `eas.json` e `app.json`. Nada encontrado. O `eas.json` só aponta para `./google-service-account.json`, que está no `.gitignore` e nunca foi enviado.
2. **Variáveis `EXPO_PUBLIC_*`**: URL e anon do Supabase, WhatsApp de suporte, endereço do site e servidor de mapas. Nenhuma é secreta. Se usar MapTiler, a chave dele aparece no site (isso é normal; restrinja-a ao seu domínio no painel do MapTiler).
3. **Banco (RLS)**: todas as 11 tabelas, todas as políticas e todas as funções `security definer`, testando como visitante sem login, cliente e outra empresa.
4. **Senhas**: só passam pelo Supabase Auth (`signUp`/`signInWithPassword`). O app não grava senha no aparelho nem em log, exceto no modo demonstração.
5. **Edge Functions**: `verify-play-purchase`, `play-notifications`, `delete-account` e o CORS.
6. **Página pública `/e/[slug]`**, exportação CSV, QR code, mapa, redirecionamento depois do login.
7. **Logos (Storage)**, cabeçalhos de segurança do site e dependências (`npm audit --omit=dev`).

---

## O que estava exposto, por gravidade

### Alta
Nenhum problema de gravidade alta foi encontrado: nenhum segredo vazado e nenhum jeito de ler dados de clientes de outra empresa.

### Média

| # | Problema | Correção |
|---|---|---|
| M1 | **Modo demonstração podia ligar em produção por acidente.** Bastava o site da Vercel ser publicado sem as variáveis do Supabase: ele abria normalmente, em modo demo, e as contas que as pessoas criassem (com e-mail e senha) ficavam salvas **em texto** no navegador delas, sem aviso. | Em site ou app publicado, o modo demo agora só liga com `EXPO_PUBLIC_DEMO=1`. Sem isso e sem as chaves, aparece a tela "Site em configuração". No modo demo há uma **faixa amarela fixa** ("MODO DEMONSTRAÇÃO… não use sua senha de verdade") e um aviso no cadastro. (`src/lib/supabase.ts`, `src/components/AppModeNotice.tsx`, `src/app/_layout.tsx`) |
| M2 | **Planilha CSV com "injeção de fórmula".** Um cliente podia se cadastrar com um nome como `=HYPERLINK("site-falso";"Clique")`. Ao abrir a planilha exportada, o Excel do dono transformaria isso em link ou fórmula. | Textos que começam com `=`, `+`, `-`, `@`, tab ou enter ganham um apóstrofo na frente. Testado em `scripts/test-reports.ts`. (`src/lib/reports.ts`) |
| M3 | **Funções do banco executáveis por qualquer visitante.** No Supabase, toda função nasce liberada para `anon` (sem login). O `grant ... to authenticated` das migrações não tirava o acesso do visitante. Sem login dava para chamar `business_plan` (plano de qualquer empresa), `bookable_professionals` (profissionais de empresas **não publicadas**), `slug_is_available` e as funções internas de trigger. Nenhuma devolvia telefone ou observação de cliente, porque as que têm dado pessoal (`client_history`, `premium_appointments`, `business_month_usage`) já conferiam o dono. | A 0008 tira o acesso de todas as funções e devolve só o necessário: visitante executa apenas as da página pública (horários ocupados, bloqueios sem motivo, profissionais) e as usadas pelas regras de RLS (respondem só sim/não). Funções com login conferem o dono. |

### Baixa

| # | Problema | Correção |
|---|---|---|
| B1 | Horários ocupados e bloqueados (`get_busy_slots`, `get_busy_slots_by_professional`, `get_blocked_slots`) respondiam para **qualquer** empresa, até a não publicada. Mostravam só início e fim, sem nome de cliente nem motivo. | Agora só para empresa publicada e ativa, ou para o próprio dono. |
| B2 | O dono podia ligar um cadastro de cliente à conta de outra pessoa (`clients.profile_id`), já que o id do dono de outras empresas é público. Não vazava dados, mas bagunçava o vínculo. | Só o agendamento (servidor) faz o vínculo. O dono pode apenas desvincular. |
| B3 | Permissões de tabela largas: `TRUNCATE` (ignora a RLS), `TRIGGER` e `REFERENCES` liberados, e escrita liberada em `subscriptions`/`trial_claims` (a RLS já barrava, mas sem segunda proteção). | Retirados. Visitante não grava nada. Assinatura e "teste grátis já usado" só o servidor grava. |
| B4 | Funções sem `search_path` fixo (`guard_profile_role`, `touch_client`, funções de plano). | Todas as funções agora têm `search_path = public, pg_temp`. |
| B5 | Bucket de logos sem limite de tipo e tamanho. Dava para hospedar qualquer arquivo (HTML, SVG) no endereço do seu Supabase. `logo_url` aceitava qualquer texto. | Só PNG, JPEG ou WebP de até 2 MB, e `logo_url` só com `https://`. |
| B6 | Textos livres sem limite no banco (observação do agendamento, notas do cliente, motivo do bloqueio, descrição). | Limites generosos no banco (o app já limitava na tela). |
| B7 | **Redirecionamento aberto** no login: `/entrar?next=https://site-falso` mandava a pessoa para outro site depois de entrar (isca de phishing). | Só aceita caminhos do próprio app. (`src/lib/safeRedirect.ts`) |
| B8 | `play-notifications`: a senha ficava na URL e era comparada de um jeito que, em tese, vaza pelo tempo de resposta. Não conferia o nome do pacote. **Não** dava para ganhar assinatura grátis: a função sempre reconsulta o Google Play e só atualiza assinaturas que já existem. | Comparação em tempo constante, confere `packageName`, limita tamanhos e aceita o **token OIDC assinado pelo Google** (Pub/Sub autenticado), que é o método recomendado. Sem nenhuma proteção configurada, recusa tudo. |
| B9 | Senha mínima de 6 caracteres. | O app pede 8 e traduz o erro de "senha vazada". Configure 8 também no painel (veja abaixo). |
| B10 | Site sem cabeçalhos de segurança. | `vercel.json` agora envia HSTS, `X-Content-Type-Options`, `X-Frame-Options: DENY` (impede o site dentro de outro site), `Referrer-Policy`, `Permissions-Policy` e uma `Content-Security-Policy`. Testado: o app e o mapa continuam funcionando. |
| B11 | `.gitignore` não cobria `.env.production`, `.env.development`, `credentials.json` (EAS), `*.keystore` e `supabase/.env`. | Incluídos. `.env.example` continua no git. |
| B12 | Dependências: `npm audit --omit=dev` aponta 3 alertas **moderados** no `minimatch`, usado pelo `@expo/fingerprint` (ferramenta de build do Expo). Não vai para o celular nem para o site. A "correção" automática rebaixaria o Expo e quebraria o app. | Nenhuma ação agora. Some quando o Expo atualizar. Rode `npx expo install --fix` nas próximas versões do SDK. |

### Conferido e já estava certo

- Cliente só vê os próprios agendamentos e o próprio perfil. Não vê o cadastro de clientes, as observações, os bloqueios com motivo nem a assinatura.
- Empresa só vê os agendamentos, clientes, profissionais, bloqueios e assinatura **dela**.
- Ninguém muda o próprio plano ou assinatura pela API, vira empresa (troca de `role`), troca o dono da empresa (`owner_id`) ou altera profissional/cliente vinculado de um agendamento.
- `verify-play-purchase` confere o login (JWT) e acha a empresa pelo dono logado. O plano e a validade vêm do Google, nunca do app. A mesma compra não ativa duas empresas.
- `delete-account` só apaga a conta dona do token enviado.
- CORS `*` nas funções não é risco: elas exigem o token no cabeçalho `Authorization` (não usam cookie), então outro site não age em nome de ninguém.
- Página pública mostra só dados públicos da empresa: nome, serviços, horários, telefone/WhatsApp e endereço. Os horários ocupados vêm sem nome de cliente.
- O CSV e os relatórios só saem para o dono com plano Premium (`premium_appointments` confere no servidor).
- O mapa escapa os textos e roda num iframe isolado (`sandbox`).

---

## O que você (dono) precisa fazer

1. **Rode a migração `0008_seguranca.sql`** no SQL Editor do Supabase, depois das outras. Ela pode rodar mais de uma vez sem problema. Toda migração futura que criar uma função nova deve terminar com `revoke execute on function ... from public, anon, authenticated;` e liberar (`grant`) só para quem precisa, como a 0008 faz. O Supabase libera toda função nova para qualquer visitante.
2. **Nunca coloque a chave service_role/secret** no `.env`, na Vercel, no EAS ou no GitHub. No app só entram `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
3. **Segredos só no Supabase**, com `npx supabase secrets set ...`: `GOOGLE_SERVICE_ACCOUNT_JSON`, `PLAY_PACKAGE_NAME`, `PLAY_WEBHOOK_SECRET` e, de preferência, `PUBSUB_SERVICE_ACCOUNT` + `PUBSUB_AUDIENCE` (passo 4.7 do LEIA-ME). Guarde o `google-service-account.json` fora do projeto, ou pelo menos nunca o tire do `.gitignore`.
4. **No painel do Supabase › Authentication**:
   - deixe **Confirm email** ligado (evita contas com e-mail de outra pessoa);
   - ative **Leaked password protection** (bloqueia senhas que já vazaram na internet);
   - coloque **Minimum password length = 8**;
   - em *URL Configuration*, coloque só o endereço do seu site em *Site URL* / *Redirect URLs*.
5. **Se alguma chave vazou** (foi parar no GitHub, num print, numa conversa):
   - service_role/secret do Supabase: *Project Settings › API* → gere uma nova (*roll*) e atualize onde ela é usada. Apagar o arquivo do GitHub **não basta**, porque ela continua no histórico;
   - JSON do Google: no Google Cloud, *IAM › Contas de serviço › Chaves*, apague a chave e gere outra, depois rode de novo o `supabase secrets set GOOGLE_SERVICE_ACCOUNT_JSON=...`;
   - `PLAY_WEBHOOK_SECRET`: invente outra, atualize o segredo e a URL do push no Pub/Sub.
6. **Modo demonstração no site**: hoje o `vercel.json` liga o demo de propósito (`EXPO_PUBLIC_DEMO=1` no `buildCommand`). Quando o banco real estiver no ar, apague esse trecho (veja o passo 3 do LEIA-ME).
7. Em **Supabase › Advisors (Security Advisor)**, abra de vez em quando e resolva os avisos.
8. Ative a **verificação em duas etapas** nas contas do GitHub, Supabase, Vercel, Expo, Google Play Console e Google Cloud.

---

## Como rodar os testes

```powershell
npm test
```

`npm run test:db:seguranca` roda só os testes de segurança do banco (migrações 0001–0008 num Postgres embutido que imita o Supabase).

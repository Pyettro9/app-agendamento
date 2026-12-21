# Planilha financeira da Agenda Certa — resumo em linguagem simples

Arquivo: [`planilha-financeira.xlsx`](planilha-financeira.xlsx). Preços e regras foram conferidos em 20/12/2026.

Na planilha, as **células amarelas com número azul** são premissas: preços, mix de planos, taxas, cancelamentos, dólar etc. Se você mudar qualquer uma delas, todas as abas recalculam sozinhas. Os números abaixo usam os valores padrão: Essencial R$ 30, Profissional R$ 65 e Premium R$ 90. O mix é 30% / 50% / 20%, 20% dos clientes pagam anual, o cancelamento é de 4% ao mês, conquistar cada cliente custa R$ 50 e o dólar está a R$ 5,10.

## As respostas principais

| Pergunta | Resposta |
|---|---|
| Quanto gasto para montar? | **≈ R$ 990** (≈ R$ 690 se você mesmo fizer a logo no Canva) |
| Quanto custa manter por mês? | **≈ R$ 820/mês** no começo (10 a 49 clientes). Sobe para ≈ R$ 1.400 com 200 clientes e ≈ R$ 4.100 com 1.000 |
| Quanto cada cliente paga em média? | **R$ 57,52/mês** (ARPU, já considerando o mix e o desconto do anual) |
| Quanto sobra de cada cliente? | **≈ R$ 41,67/mês**. O resto vai para o Google (15%), o Simples (6%), o INSS do pró-labore (≈3%) e a reposição de quem cancela |
| Quantos clientes para empatar? | **24 clientes pagantes** (≈ R$ 1.380/mês de faturamento) |
| Lucro de R$ 3.000/mês | **95 clientes** |
| Lucro de R$ 5.000/mês | **143 clientes** |
| Lucro de R$ 10.000/mês | **275 clientes** |
| Em quanto tempo o investimento volta? | **No 6º mês**, se entrarem 5 clientes no 1º mês e esse número crescer 8% ao mês. O maior "buraco" no caixa é de ≈ R$ 1.640, então tenha pelo menos isso guardado |
| E em 2 anos? | ≈ 250 clientes ativos, faturamento recorrente de ≈ R$ 14.300/mês e lucro de ≈ R$ 10.500/mês no mês 24 |

"Lucro" aqui é o que sobra para você **além** do pró-labore mínimo, depois de pagar o Google, os impostos, todos os custos e a reposição dos clientes que cancelam.

### O que tem no custo para montar (≈ R$ 990)
- Conta de desenvolvedor no Google Play: US$ 25, pagos uma vez (≈ R$ 128)
- Domínio .com.br: R$ 40/ano
- Abertura da empresa (ME): ≈ R$ 300. O valor varia por estado, e alguns contadores abrem de graça
- Certificado digital e-CNPJ: ≈ R$ 200
- Logo: ≈ R$ 300 (opcional)
- Chip para o WhatsApp de suporte: R$ 20
- Notebook: R$ 0, porque você já tem

### O que tem no custo mensal (começo, 10 a 49 clientes)
- Supabase Pro: US$ 25
- Vercel Pro: US$ 20. O plano grátis (Hobby) não permite uso comercial
- Mapa MapTiler Flex: US$ 30. O plano grátis é só para testes ou uso não comercial
- Contador: R$ 200
- Marketing básico: R$ 200
- Chip: R$ 20
- Domínio e certificado divididos por mês: ≈ R$ 20
- E-mail transacional (Resend) e Expo/EAS ficam grátis até ~200 clientes

## Duas coisas importantes sobre impostos e Google

1. **MEI não serve para este negócio.** O limite do MEI é R$ 81 mil por ano, mas o problema maior é outro: software e SaaS não estão na lista de atividades permitidas ao MEI. O caminho é abrir uma **ME no Simples Nacional**.
   - O SaaS cai no Anexo V, que começa em 15,5%.
   - Se você tirar um pró-labore (seu salário) de pelo menos 28% do faturamento, a empresa vai para o **Anexo III, que começa em 6%**. Essa regra se chama Fator R. Mesmo pagando 11% de INSS sobre esse pró-labore, sai mais barato. A planilha usa o Anexo III por padrão, e dá para trocar para Anexo V na aba Premissas.
   - **Confirme com um contador.**
2. **O Google Play fica com 15% de cada assinatura no Brasil.** Hoje não existe exceção para apps B2B/SaaS. O app também não pode mandar o cliente pagar por fora: links, botões ou cadastro que levem a outro pagamento são proibidos. A cobrança alternativa ainda não foi liberada no Brasil (previsão do Google: 30/09/2027).
   - Pelo texto da política, um app que **não vende nada nem fala de preço** (só faz login), com o cliente assinando pelo site, não parece ser proibido. Mas isso é interpretação, não regra escrita.
   - Por isso a planilha considera 100% das vendas pelo Play. Se um dia parte das vendas passar pelo site, mude a premissa "% da receita que passa pelo Google Play" para ver o efeito.

## Recomendações de preço

Comparação com concorrentes (dezembro de 2026):

| Concorrente | Preço |
|---|---|
| Booksy | R$ 99,99/mês + R$ 20 por profissional extra |
| Trinks | R$ 110/mês para 1 a 2 profissionais (R$ 76 no anual) |
| Gendo | R$ 49,98/mês para 1 profissional (R$ 39,90 no anual) |
| Simples Agenda | R$ 59,90/mês (R$ 39,90 no anual) |

**O seu Essencial a R$ 30 é o mais barato do mercado.** Há espaço para subir.

| Opção | Receita média por cliente | Empatar | Lucro R$ 5 mil | Lucro R$ 10 mil |
|---|---|---|---|---|
| Atual (30/65/90) | R$ 57,52 | 24 | 143 | 275 |
| A) Essencial R$ 39 | R$ 60,13 (+5%) | 22 | 136 | 263 |
| B) Atual + R$ 15 por profissional extra | R$ 65,02 (+13%) | 21 | 126 | 242 |
| C) R$ 39 / 69 / 99 + profissional extra | R$ 71,30 (+24%) | **19** | **114** | **220** |

A opção B supõe, em média, meio profissional extra por cliente (metade dos clientes com 1 a mais). Ajuste isso na aba "Sugestões de preço".

**Sugestão:** vá de **C**: R$ 39 / R$ 69 / R$ 99, mais R$ 15 por profissional além do incluído no plano.
- Continua bem abaixo de Booksy e Trinks.
- O autônomo segue pagando pouco, e o salão maior paga mais.
- São 55 clientes a menos para lucrar R$ 10 mil/mês.

Mantenha também o plano anual com 2 meses grátis e sem taxa de implantação. O dinheiro entra adiantado, o cliente cancela menos e isso compensa a taxa do Google.

## Cuidados
- Os preços dos fornecedores e concorrentes mudam. As fontes e as datas estão anotadas ao lado de cada número na planilha.
- O dólar está em R$ 5,10. Atualize na aba Premissas e some IOF se o seu cartão cobrar.
- Não está incluído o imposto de renda pessoal sobre o seu pró-labore, que depende da sua situação.
- A projeção de 24 meses é tão boa quanto a premissa de crescimento. Teste valores mais pessimistas: por exemplo, 3 clientes novos por mês, 3% de crescimento e 6% de cancelamento.

## Fontes principais (consultadas em 20/12/2026)
- Google Play — taxas de serviço: support.google.com/googleplay/android-developer/answer/112622 e answer/16954621
- Google Play — política de pagamentos: support.google.com/googleplay/android-developer/answer/9858738
- MEI (limite, DAS 2026 de R$ 86,05): gov.br/empresas-e-negocios → Perguntas frequentes do MEI
- Simples Nacional, Anexos III e V: LC 123/2006
- Supabase: supabase.com/pricing
- Vercel: vercel.com/pricing
- MapTiler: maptiler.com/cloud/pricing
- Resend: resend.com/pricing
- Expo: expo.dev/pricing
- Concorrentes: biz.booksy.com/pt-br/precos, negocios.trinks.com/planos, gendo.app/br/planos

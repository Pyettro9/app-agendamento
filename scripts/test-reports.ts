// Teste dos cálculos do plano Premium: node scripts/test-reports.ts
import assert from 'node:assert/strict';
import {
  appointmentsCsv,
  buildMonthlyReport,
  clientKey,
  clientsCsv,
  comebackMessage,
  csvCell,
  findLostClients,
  monthsBetween,
  peaks,
  reminderMessage,
  relativeDay,
  shiftMonth,
  summarizeClients,
  type ReportAppointment,
} from '../src/lib/reports.ts';

let n = 0;
function ap(p: Partial<ReportAppointment> & { starts_at: string }): ReportAppointment {
  const start = new Date(p.starts_at);
  return {
    id: `a${n++}`,
    business_id: 'b',
    service_id: 's',
    client_id: 'c',
    service_name: 'Corte',
    client_name: 'Maria Silva',
    client_phone: '11988887777',
    ends_at: new Date(start.getTime() + 30 * 60000).toISOString(),
    status: 'completed',
    notes: '',
    price_cents: 5000,
    ...p,
  };
}
const at = (y: number, m: number, d: number, h = 10, min = 0) => new Date(y, m, d, h, min).toISOString();

// ---- Relatório mensal (dezembro/2030; 2/12/2030 é segunda-feira)
const dec = [
  ap({ starts_at: at(2030, 11, 2, 9), status: 'completed', price_cents: 5000 }),
  ap({ starts_at: at(2030, 11, 2, 10), status: 'completed', price_cents: 7000, service_name: 'Barba', client_phone: '(11) 97777-6666', client_name: 'João' }),
  ap({ starts_at: at(2030, 11, 3, 10), status: 'no_show' }),
  ap({ starts_at: at(2030, 11, 9, 10), status: 'cancelled' }),
  ap({ starts_at: at(2030, 11, 10, 15, 30), status: 'confirmed', price_cents: null }),
  ap({ starts_at: at(2030, 10, 30, 10), status: 'completed' }), // novembro: fora
  ap({ starts_at: at(2031, 0, 1, 0), status: 'completed' }), // janeiro: fora
];
const r = buildMonthlyReport(dec, 2030, 11);
assert.equal(r.total, 5);
assert.equal(r.completed, 2);
assert.equal(r.noShows, 1);
assert.equal(r.cancelled, 1);
assert.equal(r.open, 1);
assert.equal(r.noShowRate, 1 / 3);
assert.equal(r.revenueCents, 12000);
assert.deepEqual(r.topServices, [
  { label: 'Corte', count: 3 },
  { label: 'Barba', count: 1 },
]);
assert.equal(r.byWeekday[1], 2); // segundas: dia 2 (2x); dia 9 foi cancelado e não conta
assert.equal(r.byWeekday[2], 2); // terças: dia 3 e dia 10
assert.equal(r.byHour[10], 2);
assert.equal(r.byHour[9], 1);
assert.equal(r.byHour[15], 1);
assert.equal(r.uniqueClients, 2);
assert.deepEqual(peaks(r.byWeekday), [1, 2]);
assert.deepEqual(peaks([0, 0]), []);

// Mês vazio
const empty = buildMonthlyReport([], 2030, 0);
assert.equal(empty.total, 0);
assert.equal(empty.noShowRate, 0);

assert.deepEqual(shiftMonth(2030, 0, -1), { year: 2029, month: 11 });
assert.deepEqual(shiftMonth(2030, 11, 1), { year: 2031, month: 0 });

// ---- Chave do cliente: mesmo telefone em formatos diferentes = mesmo cliente
assert.equal(clientKey({ client_phone: '+55 (11) 98888-7777', client_id: 'x', client_name: 'A' }), 'tel:11988887777');
assert.equal(clientKey({ client_phone: '11988887777', client_id: 'y', client_name: 'B' }), 'tel:11988887777');
assert.equal(clientKey({ client_phone: null, client_id: 'z', client_name: 'C' }), 'id:z');

// ---- Clientes sumidos (hoje = 15/12/2030)
const now = new Date(2030, 11, 15, 12);
const hist = [
  // Ana: última vez em março -> sumida
  ap({ starts_at: at(2030, 1, 10), client_name: 'Ana', client_phone: '11911111111', service_name: 'Escova' }),
  ap({ starts_at: at(2030, 2, 10), client_name: 'Ana Paula', client_phone: '11911111111', service_name: 'Corte' }),
  ap({ starts_at: at(2030, 5, 1), client_name: 'Ana', client_phone: '11911111111', status: 'no_show' }), // falta não conta como atendimento
  // Bruno: sumido em abril, mas tem horário marcado no futuro -> não entra
  ap({ starts_at: at(2030, 3, 1), client_name: 'Bruno', client_phone: '11922222222' }),
  ap({ starts_at: at(2030, 11, 20), client_name: 'Bruno', client_phone: '11922222222', status: 'confirmed' }),
  // Carla: veio em outubro -> ativa
  ap({ starts_at: at(2030, 1, 1), client_name: 'Carla', client_phone: '11933333333' }),
  ap({ starts_at: at(2030, 9, 1), client_name: 'Carla', client_phone: '11933333333' }),
  // Davi: sumido desde janeiro (mais antigo -> primeiro da lista)
  ap({ starts_at: at(2030, 0, 5), client_name: 'Davi', client_phone: '11944444444' }),
  // Eva: nunca concluiu -> não entra
  ap({ starts_at: at(2030, 0, 5), client_name: 'Eva', client_phone: '11955555555', status: 'cancelled' }),
];
const lost = findLostClients(hist, now, 6);
assert.deepEqual(lost.map((c) => c.name), ['Davi', 'Ana']);
assert.equal(lost[1].visits, 2);
assert.equal(lost[1].noShows, 1);
assert.equal(lost[1].lastService, 'Corte');
assert.equal(monthsBetween(lost[1].lastVisit!, now), 9);

const clients = summarizeClients(hist, now);
assert.equal(clients.length, 5);
assert.equal(clients.find((c) => c.name === 'Bruno')!.nextAppointment, at(2030, 11, 20));
assert.equal(clients.find((c) => c.name === 'Carla')!.spentCents, 10000);

// ---- Mensagens
assert.equal(relativeDay(new Date(2030, 11, 15, 18), now), 'hoje');
assert.equal(relativeDay(new Date(2030, 11, 16, 8), now), 'amanhã');
assert.equal(relativeDay(new Date(2030, 11, 23, 8), now), 'no dia 23/12');
const msg = reminderMessage({ client_name: 'Maria Silva', service_name: 'Corte', starts_at: at(2030, 11, 16, 14) }, 'Barbearia X', now);
assert.ok(msg.startsWith('Olá, Maria! Lembrando do seu horário (Corte) amanhã às 14h aqui na Barbearia X.'), msg);
assert.ok(reminderMessage({ client_name: 'Jo', service_name: '', starts_at: at(2030, 11, 15, 9, 30) }, 'B', now).includes('hoje às 9h30'));
assert.ok(comebackMessage({ name: 'Ana Paula', lastService: 'Corte' }, 'Salão', 'https://x.y/e/salao').includes('Olá, Ana! Aqui é da Salão. Sentimos sua falta! Que tal marcar um horário para o seu corte? Agende pelo link: https://x.y/e/salao'));

// ---- CSV
assert.equal(csvCell('a;b'), '"a;b"');
assert.equal(csvCell('diz "oi"'), '"diz ""oi"""');
assert.equal(csvCell(null), '');
// Injeção de fórmula no Excel
assert.equal(csvCell('=HYPERLINK("http://x","clique")'), `"'=HYPERLINK(""http://x"",""clique"")"`);
assert.equal(csvCell('+5511999'), "'+5511999");
assert.equal(csvCell('-2+3'), "'-2+3");
assert.equal(csvCell('@SUM(A1)'), "'@SUM(A1)");
assert.equal(csvCell('\t=1'), "'\t=1");
assert.equal(csvCell(-5), '-5');
assert.equal(csvCell('Maria'), 'Maria');
const csv = appointmentsCsv([ap({ starts_at: at(2030, 11, 2, 9, 5), client_name: 'José; o "Zé"', notes: 'linha1\nlinha2', price_cents: 4590 })]);
assert.ok(csv.startsWith('\uFEFFData;Início;Fim;Cliente;Telefone;Serviço;Situação;Valor (R$);Observações\r\n'));
assert.ok(csv.includes('02/12/2030;09:05;09:35;"José; o ""Zé""";11988887777;Corte;Concluído;45,90;"linha1\nlinha2"\r\n'), csv);
const ccsv = clientsCsv(lost);
assert.equal(ccsv.split('\r\n').length, 4); // cabeçalho + 2 + linha vazia final
assert.ok(ccsv.includes('Ana;11911111111;2;1;10/03/2030;Corte;;100,00'), ccsv);

console.log('OK: todos os testes de relatórios passaram');

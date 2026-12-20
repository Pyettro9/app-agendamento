// Teste rápido da lógica de horários: node scripts/test-availability.ts
import assert from 'node:assert/strict';
import { computeSlots, isDayBlocked } from '../src/lib/availability.ts';

const day = new Date(2030, 0, 7); // segunda-feira
const hours = { weekday: 1, closed: false, opens: '09:00', closes: '12:00', break_start: '10:00', break_end: '10:30' };
const past = new Date(2020, 0, 1);

// 30 min de serviço, grade de 30: 09:00, 09:30, (10:00 almoço), 10:30, 11:00, 11:30
let s = computeSlots({ day, hours, durationMin: 30, stepMin: 30, busy: [], now: past });
assert.deepEqual(s.map((x) => x.label), ['09:00', '09:30', '10:30', '11:00', '11:30']);

// 60 min: 09:30 cruzaria o almoço, 11:30 passaria do fechamento
s = computeSlots({ day, hours, durationMin: 60, stepMin: 30, busy: [], now: past });
assert.deepEqual(s.map((x) => x.label), ['09:00', '10:30', '11:00']);

// Horário ocupado 11:00-11:30 remove 11:00 (e 10:30 para serviço de 60)
const busy = [{ starts_at: new Date(2030, 0, 7, 11, 0).toISOString(), ends_at: new Date(2030, 0, 7, 11, 30).toISOString() }];
s = computeSlots({ day, hours, durationMin: 30, stepMin: 30, busy, now: past });
assert.deepEqual(s.map((x) => x.label), ['09:00', '09:30', '10:30', '11:30']);
s = computeSlots({ day, hours, durationMin: 60, stepMin: 30, busy, now: past });
assert.deepEqual(s.map((x) => x.label), ['09:00']);

// Horários que já passaram somem
s = computeSlots({ day, hours, durationMin: 30, stepMin: 30, busy: [], now: new Date(2030, 0, 7, 10, 45) });
assert.deepEqual(s.map((x) => x.label), ['11:00', '11:30']);

// Dia fechado
assert.equal(computeSlots({ day, hours: { ...hours, closed: true }, durationMin: 30, stepMin: 30, busy: [], now: past }).length, 0);

// Essencial: bloqueio de horário 09:30-10:00 remove 09:30; folga remove o dia inteiro
const blockSlot = [{ starts_at: new Date(2030, 0, 7, 9, 30).toISOString(), ends_at: new Date(2030, 0, 7, 10, 0).toISOString() }];
s = computeSlots({ day, hours, durationMin: 30, stepMin: 30, busy: [], now: past, blocks: blockSlot });
assert.deepEqual(s.map((x) => x.label), ['09:00', '10:30', '11:00', '11:30']);
const dayOff = [{ starts_at: new Date(2030, 0, 7).toISOString(), ends_at: new Date(2030, 0, 8).toISOString() }];
assert.equal(computeSlots({ day, hours, durationMin: 30, stepMin: 30, busy: [], now: past, blocks: dayOff }).length, 0);
assert.equal(isDayBlocked(day, dayOff), true);
assert.equal(isDayBlocked(day, blockSlot), false);
assert.equal(isDayBlocked(new Date(2030, 0, 8), dayOff), false);

console.log('OK: todos os testes de horários passaram');

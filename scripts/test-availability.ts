// Teste rápido da lógica de horários: node scripts/test-availability.ts
import assert from 'node:assert/strict';
import { computeSlots } from '../src/lib/availability.ts';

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

console.log('OK: todos os testes de horários passaram');

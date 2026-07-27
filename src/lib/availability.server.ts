// Lógica pura de disponibilidade de horários.
// Server-only (nome .server.ts impede import no bundle do cliente).

export const SLOT_STEP_MIN = 30; // granularidade de horários

export type BarberSchedule = { weekday: number; start_time: string; end_time: string };
export type BusinessHours = { weekday: number; start_time: string; end_time: string; is_closed: boolean };
export type Appointment = { start_time: string; end_time: string };
export type Block = {
  block_date: string | null;
  recurrence_weekdays: number[] | null;
  starts_on: string | null;
  ends_on: string | null;
  start_time: string;
  end_time: string;
  barber_id: string | null;
};

export function timeToMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}
export function minToTime(m: number): string {
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/** Retorna weekday 0-6 (0=domingo) para uma data "YYYY-MM-DD" no fuso local (sem UTC drift). */
export function weekdayFromISO(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** Overlap de dois intervalos [aStart,aEnd) e [bStart,bEnd) em minutos. */
function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && bStart < aEnd;
}

/** Um bloqueio se aplica ao dia/barbeiro? */
function blockAppliesToDay(block: Block, dateISO: string, weekday: number, barberId: string): boolean {
  if (block.barber_id && block.barber_id !== barberId) return false;
  if (block.block_date) return block.block_date === dateISO;
  if (block.recurrence_weekdays && block.recurrence_weekdays.length > 0) {
    if (!block.recurrence_weekdays.includes(weekday)) return false;
    if (block.starts_on && dateISO < block.starts_on) return false;
    if (block.ends_on && dateISO > block.ends_on) return false;
    return true;
  }
  return false;
}

export type SlotCalcInput = {
  dateISO: string; // YYYY-MM-DD
  barberId: string;
  durationMin: number;
  schedule: BarberSchedule | null; // do barbeiro para o weekday
  business: BusinessHours | null;
  appointments: Appointment[]; // confirmados do barbeiro naquele dia
  blocks: Block[]; // todos que podem se aplicar
  nowMin?: number; // se dateISO === hoje, minuto atual no fuso local
};

export function computeAvailableSlots(input: SlotCalcInput): string[] {
  const { dateISO, barberId, durationMin, schedule, business, appointments, blocks, nowMin } = input;
  if (!schedule || !business || business.is_closed) return [];

  const weekday = weekdayFromISO(dateISO);

  // Janela = interseção do horário do barbeiro e do horário da barbearia
  const startMin = Math.max(timeToMin(schedule.start_time), timeToMin(business.start_time));
  const endMin = Math.min(timeToMin(schedule.end_time), timeToMin(business.end_time));
  if (startMin >= endMin) return [];

  // Intervalos ocupados (agendamentos + bloqueios aplicáveis) em minutos
  const busy: Array<[number, number]> = [];
  for (const a of appointments) {
    busy.push([timeToMin(a.start_time), timeToMin(a.end_time)]);
  }
  for (const b of blocks) {
    if (blockAppliesToDay(b, dateISO, weekday, barberId)) {
      busy.push([timeToMin(b.start_time), timeToMin(b.end_time)]);
    }
  }

  const out: string[] = [];
  for (let t = startMin; t + durationMin <= endMin; t += SLOT_STEP_MIN) {
    const slotEnd = t + durationMin;
    if (nowMin !== undefined && t <= nowMin) continue;
    let conflict = false;
    for (const [bs, be] of busy) {
      if (overlaps(t, slotEnd, bs, be)) {
        conflict = true;
        break;
      }
    }
    if (!conflict) out.push(minToTime(t));
  }
  return out;
}

/** Valida se um slot específico ainda é reservável (usado na criação). */
export function isSlotStillValid(input: SlotCalcInput, chosenTime: string): boolean {
  const slots = computeAvailableSlots(input);
  return slots.includes(chosenTime);
}

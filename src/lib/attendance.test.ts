import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { summarizeDay, type TimeRecord, type WorkSchedule } from "./attendance";

describe("horas extras dos feriados de novembro de 2026", () => {
  for (const { date, start, end, minutes } of [
    { date: "2026-11-02", start: "07:37", end: "14:51", minutes: 434 },
    { date: "2026-11-20", start: "06:40", end: "12:10", minutes: 330 },
  ]) {
    test(`${date}: todo o trabalho conta como extra a 100%`, () => {
      const record: TimeRecord = {
        id: date,
        user_id: "employee",
        work_date: date,
        clock_in: `${date}T${start}:00-03:00`,
        lunch_start: null,
        lunch_end: null,
        clock_out: `${date}T${end}:00-03:00`,
        notes: null,
      };
      const holiday = { id: date, holiday_date: date, description: "Feriado", holiday_type: "national", overtime_percent: 100 };
      const result = summarizeDay(date, record, new Map(), new Map([[date, holiday]]));
      strictEqual(result.workedMinutes, minutes);
      strictEqual(result.overtime100, minutes);
      strictEqual(result.overtime50, 0);
      strictEqual(result.regularMinutes, 0);
    });
  }
});

describe("folgas informadas", () => {
  const date = "2026-12-24";
  const schedule: WorkSchedule = { id: "schedule", user_id: "employee", weekday: 4, is_working: true, work_start: "08:00", lunch_start: "12:00", lunch_end: "13:00", work_end: "17:48" };
  test("folga não gera falta, horas devidas ou saldo negativo", () => {
    const record: TimeRecord = { id: date, user_id: "employee", work_date: date, clock_in: null, lunch_start: null, lunch_end: null, clock_out: null, notes: "Folga\nLançamento manual solicitado pelo proprietário" };
    const result = summarizeDay(date, record, new Map([[4, schedule]]), new Map());
    strictEqual(result.isDayOff, true);
    strictEqual(result.scheduledMinutes, 0);
    strictEqual(result.workedMinutes, 0);
    strictEqual(result.owedMinutes, 0);
    strictEqual(result.balanceMinutes, 0);
  });
  test("ausência sem marcação de folga mantém as horas devidas", () => {
    const result = summarizeDay(date, null, new Map([[4, schedule]]), new Map());
    strictEqual(result.isDayOff, false);
    strictEqual(result.owedMinutes, 528);
  });
});
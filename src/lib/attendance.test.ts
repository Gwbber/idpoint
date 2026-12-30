import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { scheduledMinutesFor, summarizeDay, withCompanyWorkload, type TimeRecord, type WorkSchedule } from "./attendance";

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

describe("jornada da FleetCO com vigência", () => {
  const features = { daily_workload: { effective_from: "2026-12-16", minutes: 504 } };
  const schedule: WorkSchedule = { id: "schedule", user_id: "employee", weekday: 3, is_working: true, work_start: "07:30", lunch_start: "12:00", lunch_end: "13:00", work_end: "17:15" };
  for (const userId of ["expedicao", "atendimento", "novo-funcionario"]) {
    test(`${userId}: mantém 8h45 antes e aplica 8h24 desde 16/12`, () => {
      const [enriched] = withCompanyWorkload([{ ...schedule, user_id: userId }], features);
      strictEqual(scheduledMinutesFor(enriched, "2026-12-15"), 525);
      strictEqual(scheduledMinutesFor(enriched, "2026-12-16"), 504);
      strictEqual(scheduledMinutesFor(enriched, "2027-01-04"), 504);
    });
  }
  test("outras empresas mantêm a jornada cadastrada", () => {
    const [enriched] = withCompanyWorkload([schedule], {});
    strictEqual(scheduledMinutesFor(enriched, "2026-12-16"), 525);
  });
  test("a nova jornada não gera débito em folgas, feriados ou dias não úteis", () => {
    const [enriched] = withCompanyWorkload([schedule], features);
    if (!enriched) throw new Error("Jornada ausente");
    const off: TimeRecord = { id: "off", user_id: "employee", work_date: "2026-12-24", clock_in: null, clock_out: null, lunch_start: null, lunch_end: null, notes: "Folga" };
    strictEqual(summarizeDay(off.work_date, off, new Map([[4, enriched]]), new Map()).owedMinutes, 0);
    const holiday = { id: "christmas", holiday_date: "2026-12-25", description: "Natal", holiday_type: "nacional", overtime_percent: 100 };
    strictEqual(summarizeDay(holiday.holiday_date, null, new Map([[5, enriched]]), new Map([[holiday.holiday_date, holiday]])).owedMinutes, 0);
    strictEqual(scheduledMinutesFor({ ...enriched, is_working: false }, "2026-12-19"), 0);
  });
  test("o saldo usa 504 minutos sem modificar os horários registrados", () => {
    const [enriched] = withCompanyWorkload([schedule], features);
    if (!enriched) throw new Error("Jornada ausente");
    const date = "2026-12-16";
    const record: TimeRecord = { id: date, user_id: "employee", work_date: date, clock_in: `${date}T07:30:00-03:00`, lunch_start: `${date}T12:00:00-03:00`, lunch_end: `${date}T13:00:00-03:00`, clock_out: `${date}T19:39:00-03:00`, notes: null };
    const result = summarizeDay(date, record, new Map([[3, enriched]]), new Map());
    strictEqual(result.workedMinutes, 669);
    strictEqual(result.scheduledMinutes, 504);
    strictEqual(result.overtime50, 165);
    strictEqual(record.clock_out, `${date}T19:39:00-03:00`);
  });
});
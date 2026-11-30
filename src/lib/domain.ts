import { z } from "zod";
import { matchesLocation, type Location } from "./location-rules";
import { ministerDisplayName } from "./minister-name";
const text = z.string().trim().max(2000);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) =>
      !Number.isNaN(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    "Data inválida",
  );
const optionalDate = z.union([date, z.literal("")]);
const address = {
  address: text,
  neighborhood: text,
  city: text,
  state: z.string().max(2),
  postalCode: z.string().max(10),
};
const base = { id: z.string().uuid() };
export const ministerSchema = z
  .object({
    ...base,
    name: text.min(3),
    preferredName: z.string().trim().max(80).optional(),
    email: z.union([z.email(), z.literal("")]),
    birthDate: optionalDate,
    phone: text,
    ministryStart: optionalDate,
    ...address,
    active: z.boolean(),
    monthlyLimit: z.number().int().min(1).max(100).nullable(),
    former: z.boolean().optional(),
    registrationStatus: z.enum(["DRAFT", "COMPLETE"]).optional(),
    servicePreference: z.enum(["BOTH", "CELEBRATIONS", "VISITS"]).optional(),
    spouseId: z.union([z.string().uuid(), z.literal("")]),
    couplePreference: z.enum(["TOGETHER", "SEPARATE", "NONE"]),
    location: text,
    locationIds: z.array(z.string().uuid()).max(100).optional(),
    locationPreference: z.enum(["ACCEPT", "PREFER", "EXCLUSIVE"]),
    notes: text,
  })
  .refine((v) => v.id !== v.spouseId, "O cônjuge deve ser outra pessoa");
export const assistedSchema = z.object({
  ...base,
  name: text.min(3),
  ...address,
  landline: text,
  mobile: text,
  familyName: text,
  familyPhone: text,
  ministersRequired: z.number().int().min(1).max(100).optional(),
  groupVisit: z.boolean().optional(),
  groupName: z.string().trim().max(120).optional(),
  notes: text,
  active: z.boolean(),
});
export const eventSchema = z
  .object({
    ...base,
    title: text.min(3),
    date,
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    duration: z.number().int().min(15).max(1440),
    kind: z.enum(["MASS", "ADORATION", "WEDDING", "SPECIAL", "VISIT"]),
    location: text.min(1),
    locationId: z.string().uuid().optional(),
    required: z.number().int().min(1).max(100),
    eventClass: z.enum(["FIXED", "EXTRAORDINARY"]).optional(),
    seriesId: z.string().uuid().optional(),
    seriesException: z.boolean().optional(),
    changeNotice: z
      .object({
        id: z.string().uuid(),
        at: z.string(),
        kind: z.enum(["CANCEL", "RESCHEDULE"]),
        previousDate: date,
        previousTime: z.string(),
        ministerIds: z.array(z.string().uuid()),
      })
      .optional(),
    visitSite: z.enum(["HOME", "ALTEVITA"]).optional(),
    assistedId: z.union([z.string().uuid(), z.literal("")]),
    assistedIds: z.array(z.string().uuid()).max(100).optional(),
    groupMinistersRequired: z.number().int().min(1).max(100).optional(),
    notes: text,
    cancelled: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "VISIT" && v.eventClass === "FIXED")
      ctx.addIssue({
        code: "custom",
        message: "Visitas são eventos extraordinários.",
      });
    if (v.kind === "VISIT" && new Date(`${v.date}T12:00:00Z`).getUTCDay() !== 0)
      ctx.addIssue({
        code: "custom",
        message: "Visitas devem ocorrer aos domingos.",
      });
    if (v.kind === "VISIT" && !v.assistedId && v.visitSite !== "ALTEVITA")
      ctx.addIssue({
        code: "custom",
        message: "Visita exige um assistido ou atendimento no Altevita",
      });
  });
export const absenceSchema = z
  .object({
    ...base,
    ministerId: z.string().uuid(),
    scope: z.enum(["DAY", "PERIOD", "CELEBRATION"]),
    start: optionalDate,
    end: optionalDate,
    eventId: z.union([z.string().uuid(), z.literal("")]),
    reason: text,
    revokedAt: z.string().optional(),
    revokedBy: z.string().optional(),
    withdrawalReason: text.optional(),
  })
  .superRefine((v, ctx) => {
    if (
      v.scope === "CELEBRATION"
        ? !v.eventId
        : !v.start ||
          !v.end ||
          v.start > v.end ||
          (v.scope === "DAY" && v.start !== v.end)
    )
      ctx.addIssue({
        code: "custom",
        message: "Informe a celebração ou um intervalo válido",
      });
  });
export type Minister = z.infer<typeof ministerSchema>;
export type Assisted = z.infer<typeof assistedSchema>;
export type Event = z.infer<typeof eventSchema>;
export type Absence = z.infer<typeof absenceSchema>;
export type Assignment = {
  eventId: string;
  ministerId: string;
  origin?: "AUTO" | "MANUAL";
};
export type Schedule = {
  id: string;
  month: string;
  status: "DRAFT" | "IN_REVIEW" | "APPROVED" | "PUBLISHED" | "CANCELLED";
  revision: number;
  editVersion?: number;
  assignments: Assignment[];
  events: Event[];
  agendaEvents?: Event[];
  algorithmVersion?: string;
  ministers: Pick<Minister, "id" | "name">[];
  warnings: string[];
  assistedSnapshot?: Assisted[];
  approvedBy?: string;
  approvedAt?: string;
};
export type Data = {
  ministers: Minister[];
  assisted: Assisted[];
  events: Event[];
  absences: Absence[];
  schedules: Schedule[];
  responses?: MonthlyResponse[];
  settings?: Settings;
};
export type Settings = {
  locations?: Location[];
  unansweredPolicy: "REVIEW" | "ELIGIBLE";
  monthlyLimit: number | null;
  historyMonths: number;
};
export const defaultSettings: Settings = {
  unansweredPolicy: "REVIEW",
  monthlyLimit: null,
  historyMonths: 12,
};
export type MonthlyResponse = {
  id: string;
  ministerId: string;
  month: string;
  submittedAt: string;
};
export type Kind =
  "minister" | "assisted" | "event" | "absence" | "schedule" | "response";
export const kinds = [
  "minister",
  "assisted",
  "event",
  "absence",
  "schedule",
  "response",
] as const;
export const emptyData = (): Data => ({
  ministers: [],
  assisted: [],
  events: [],
  absences: [],
  schedules: [],
});
export function overlaps(a: Event, b: Event) {
  const start = (e: Event) => Date.parse(e.date + "T" + e.time + ":00Z");
  return (
    start(a) < start(b) + b.duration * 60000 &&
    start(b) < start(a) + a.duration * 60000
  );
}
export function eventTimeLabel(event: Pick<Event, "kind" | "time">) {
  return event.kind === "VISIT" ? "Horário a combinar" : event.time;
}
export function currentMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")!.value;
  const month = parts.find((part) => part.type === "month")!.value;
  return `${year}-${month}`;
}
export function nextMonth(now = new Date()) {
  const [year, month] = currentMonth(now).split("-").map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
}
export function impeded(ministerId: string, event: Event, absences: Absence[]) {
  return absences.some(
    (a) =>
      !a.revokedAt &&
      a.ministerId === ministerId &&
      (a.scope === "CELEBRATION"
        ? a.eventId === event.id
        : a.start <= event.date && event.date <= a.end),
  );
}

export function absenceCountForMonth(
  data: Pick<Data, "absences" | "events">,
  ministerId: string,
  month: string,
) {
  return data.absences.filter(
    (absence) =>
      !absence.revokedAt &&
      absence.ministerId === ministerId &&
      (absence.scope === "CELEBRATION"
        ? data.events.some(
            (event) =>
              event.id === absence.eventId &&
              !event.cancelled &&
              event.date.startsWith(month),
          )
        : absence.start <= month + "-31" && absence.end >= month + "-01"),
  ).length;
}

export function assignmentConflict(
  ministerId: string,
  event: Event,
  assignments: Assignment[],
  events: Event[],
) {
  const assignedEvents = assignments
    .filter((assignment) => assignment.ministerId === ministerId)
    .map((assignment) => events.find((item) => item.id === assignment.eventId))
    .filter((item): item is Event => !!item && !item.cancelled);
  const conflict = assignedEvents.find((assigned) => overlaps(assigned, event));
  if (conflict)
    return conflict.kind === "MASS" && event.kind === "VISIT"
      ? "Conflito de horário com missa das 10h de domingo."
      : "Conflito de horário: o ministro já está designado para outro evento.";
  return "";
}

export function blocked(
  m: Minister,
  e: Event,
  data: Data,
  assignments: Assignment[],
  events: Event[],
) {
  if (e.cancelled) return "Evento cancelado";
  if (m.former || !m.active) return "Ex-ministro";
  if (m.registrationStatus === "DRAFT") return "Cadastro pendente";
  if (
    (m.servicePreference === "VISITS" && e.kind !== "VISIT") ||
    (m.servicePreference === "CELEBRATIONS" && e.kind === "VISIT")
  )
    return "Atividade fora da preferência de serviço";
  if (
    e.kind !== "VISIT" &&
    m.locationPreference === "EXCLUSIVE" &&
    !matchesLocation(m, e)
  )
    return "Local fora da preferência exclusiva";
  if (impeded(m.id, e, data.absences)) return "Impedimento informado";
  const own = assignments.filter((a) => a.ministerId === m.id);
  if (own.some((a) => a.eventId === e.id)) return "Ministro já alocado";
  const ownEvents = own
    .map((a) => events.find((x) => x.id === a.eventId))
    .filter((v): v is Event => !!v);
  const outside = latestPublished(data)
    .filter((s) => s.month !== e.date.slice(0, 7))
    .flatMap((s) =>
      s.assignments
        .filter((a) => a.ministerId === m.id)
        .map((a) => s.events.find((x) => x.id === a.eventId)),
    )
    .filter((x): x is Event => !!x && !x.cancelled);
  const conflict = assignmentConflict(
    m.id,
    e,
    [
      ...own,
      ...outside.map((event) => ({ ministerId: m.id, eventId: event.id })),
    ],
    [...events, ...outside],
  );
  if (conflict) return conflict;
  if (
    data.settings?.unansweredPolicy === "REVIEW" &&
    !data.responses?.some(
      (r) => r.ministerId === m.id && r.month === e.date.slice(0, 7),
    )
  )
    return "Resposta mensal pendente de consolidação";
  if (
    m.monthlyLimit != null &&
    ownEvents.filter((x) => x.date.slice(0, 7) === e.date.slice(0, 7)).length >=
      m.monthlyLimit
  )
    return "Limite mensal atingido";
  return "";
}
export function eventInstant(e: Pick<Event, "date" | "time">) {
  return Date.parse(e.date + "T" + e.time + ":00-03:00");
}
export function requireFuture(
  e: Pick<Event, "date" | "time">,
  now = Date.now(),
) {
  if (!Number.isFinite(eventInstant(e)) || eventInstant(e) <= now)
    throw new Error("Agende uma data e horário futuros (horário de Brasília).");
}
export function latestPublished(data: Data) {
  return data.schedules.filter(
    (s) =>
      s.status === "PUBLISHED" &&
      !data.schedules.some(
        (other) =>
          ["PUBLISHED", "CANCELLED"].includes(other.status) &&
          other.month === s.month &&
          other.revision > s.revision,
      ),
  );
}
const agenda = (data: Data, month: string) =>
  data.events
    .filter((e) => e.date.startsWith(month) && !e.cancelled)
    .sort((a, b) =>
      (a.date + a.time + a.id).localeCompare(b.date + b.time + b.id),
    );
const fingerprint = (events: Event[]) =>
  JSON.stringify(
    events
      .map((e) =>
        Object.fromEntries(
          Object.entries(e).sort(([a], [b]) => a.localeCompare(b)),
        ),
      )
      .sort((a, b) => String(a.id).localeCompare(String(b.id))),
  );
export function agendaChanged(s: Schedule, data: Data) {
  return (
    fingerprint(s.agendaEvents ?? s.events) !==
    fingerprint(agenda(data, s.month))
  );
}
export function syncSchedule(s: Schedule, data: Data): Schedule {
  const current = agenda(data, s.month);
  const events = current.map((e) => {
    const before = (s.agendaEvents ?? s.events).find((x) => x.id === e.id),
      effective = s.events.find((x) => x.id === e.id);
    return {
      ...e,
      required:
        before && effective && before.required === e.required
          ? effective.required
          : e.required,
    };
  });
  return {
    ...s,
    events,
    agendaEvents: current.map((e) => ({ ...e })),
    assignments: s.assignments.filter((a) =>
      events.some((e) => e.id === a.eventId),
    ),
    ministers: data.ministers.map((m) => ({
      id: m.id,
      name: ministerDisplayName(m),
    })),
    warnings: [],
  };
}
export function generate(data: Data, month: string): Schedule {
  const events = agenda(data, month);
  let assignments: Assignment[] = [];
  const warnings: string[] = [];
  const cutoff = new Date(month + "-01T12:00:00Z");
  cutoff.setUTCMonth(
    cutoff.getUTCMonth() - (data.settings?.historyMonths ?? 12),
  );
  const past = latestPublished(data).filter(
    (s) => s.month < month && s.month >= cutoff.toISOString().slice(0, 7),
  );
  const historical = (id: string, visit: boolean) =>
    past.reduce(
      (total, s) =>
        total +
        s.assignments.filter(
          (a) =>
            a.ministerId === id &&
            (s.events.find((e) => e.id === a.eventId)?.kind === "VISIT") ===
              visit,
        ).length,
      0,
    );
  function groups(e: Event, used: Assignment[]) {
    const count = (m: Minister) =>
      used.filter(
        (a) =>
          a.ministerId === m.id &&
          (events.find((x) => x.id === a.eventId)?.kind === "VISIT") ===
            (e.kind === "VISIT"),
      ).length;
    const consecutive = (m: Minister) =>
      used
        .filter((a) => a.ministerId === m.id)
        .some((a) => {
          const x = events.find((x) => x.id === a.eventId);
          return (
            x &&
            (Math.abs(Date.parse(x.date) - Date.parse(e.date)) === 86400000 ||
              (x.date === e.date && x.kind === "MASS" && e.kind === "MASS"))
          );
        });
    const nearby = (m: Minister) =>
      e.kind === "VISIT" &&
      !!m.neighborhood &&
      data.assisted.some(
        (a) =>
          a.id === e.assistedId &&
          a.neighborhood.toLowerCase() === m.neighborhood.toLowerCase(),
      );
    const spouseServingOnVisitDay = (m: Minister) => {
      if (e.kind !== "VISIT" || !m.spouseId) return false;
      return used.some((assignment) => {
        if (assignment.ministerId !== m.spouseId) return false;
        const assignedEvent = events.find(
          (event) => event.id === assignment.eventId,
        );
        return assignedEvent?.kind === "VISIT" && assignedEvent.date === e.date;
      });
    };
    const candidates = data.ministers
      .filter((m) => !blocked(m, e, data, used, events))
      .sort(
        (a, b) =>
          Number(spouseServingOnVisitDay(b)) -
            Number(spouseServingOnVisitDay(a)) ||
          count(a) +
            historical(a.id, e.kind === "VISIT") -
            (count(b) + historical(b.id, e.kind === "VISIT")) ||
          Number(consecutive(a)) - Number(consecutive(b)) ||
          Number(
            e.kind !== "VISIT" &&
              b.locationPreference === "PREFER" &&
              matchesLocation(b, e),
          ) -
            Number(
              e.kind !== "VISIT" &&
                a.locationPreference === "PREFER" &&
                matchesLocation(a, e),
            ) ||
          Number(nearby(b)) - Number(nearby(a)) ||
          a.id.localeCompare(b.id),
      );
    const result: Minister[][] = [];
    const seen = new Set<string>();
    for (const m of candidates) {
      const spouse = data.ministers.find((x) => x.id === m.spouseId);
      const pair =
        e.kind === "MASS" &&
        spouse &&
        (m.couplePreference === "TOGETHER" ||
          spouse.couplePreference === "TOGETHER")
          ? [m, spouse]
          : [m];
      if (pair.some((p) => blocked(p, e, data, used, events))) continue;
      if (
        e.kind === "MASS" &&
        spouse &&
        (m.couplePreference === "SEPARATE" ||
          spouse.couplePreference === "SEPARATE") &&
        used.some((a) => a.eventId === e.id && a.ministerId === spouse.id)
      )
        continue;
      const key = pair
        .map((p) => p.id)
        .sort()
        .join();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(pair);
      }
    }
    return result;
  }
  // Allocate scarce occurrences first; then use bounded branch-and-bound only if vacancies remain.
  const ordered = [...events].sort(
    (a, b) =>
      groups(a, []).flat().length / a.required -
        groups(b, []).flat().length / b.required ||
      (a.date + a.time + a.id).localeCompare(b.date + b.time + b.id),
  );
  for (const e of ordered) {
    while (assignments.filter((a) => a.eventId === e.id).length < e.required) {
      const remaining =
        e.required - assignments.filter((a) => a.eventId === e.id).length;
      const group = groups(e, assignments).find((g) => g.length <= remaining);
      if (!group) break;
      assignments.push(
        ...group.map((m) => ({
          eventId: e.id,
          ministerId: m.id,
          origin: "AUTO" as const,
        })),
      );
    }
  }
  const target = events.reduce((total, e) => total + e.required, 0);
  let best = [...assignments],
    nodes = 0;
  const visit = (index: number, used: Assignment[]) => {
    if (++nodes > 50000 || best.length === target) return;
    if (used.length > best.length) best = [...used];
    if (index >= ordered.length) return;
    const e = ordered[index],
      already = used.filter((a) => a.eventId === e.id).length;
    const remaining = e.required - already;
    if (remaining <= 0) {
      visit(index + 1, used);
      return;
    }
    const bound =
      remaining + ordered.slice(index + 1).reduce((n, x) => n + x.required, 0);
    if (used.length + bound <= best.length) return;
    for (const group of groups(e, used).filter((g) => g.length <= remaining)) {
      visit(index, [
        ...used,
        ...group.map((m) => ({
          eventId: e.id,
          ministerId: m.id,
          origin: "AUTO" as const,
        })),
      ]);
      if (best.length === target || nodes > 50000) return;
    }
    visit(index + 1, used);
  };
  if (best.length < target) visit(0, []);
  assignments = best;
  for (const e of events)
    if (assignments.filter((a) => a.eventId === e.id).length < e.required)
      warnings.push(
        `${e.date} ${eventTimeLabel(e)} • ${e.title}: vagas pendentes de revisão.`,
      );
  if (nodes > 50000)
    warnings.push(
      "Busca limitada para preservar o tempo de resposta. A coordenação deve revisar as vagas restantes.",
    );
  return {
    id: crypto.randomUUID(),
    month,
    status: "DRAFT",
    revision: 1,
    assignments,
    events: events.map((e) => ({ ...e })),
    agendaEvents: events.map((e) => ({ ...e })),
    algorithmVersion: "mvp-scarcity-search-v2",
    ministers: data.ministers.map((m) => ({
      id: m.id,
      name: ministerDisplayName(m),
    })),
    warnings,
  };
}
export function validateSchedule(s: Schedule, data: Data): string[] {
  const errors: string[] = [];
  const checked: Assignment[] = [];
  if (agendaChanged(s, data))
    errors.push(
      "A agenda mudou. Sincronize a revisão antes de aprovar ou publicar.",
    );
  for (const e of s.events) {
    const assignedCount = s.assignments.filter(
      (a) => a.eventId === e.id,
    ).length;
    if (assignedCount !== e.required)
      errors.push(
        `${e.title}: precisa de ${e.required} ministro(s), mas há ${assignedCount} designado(s).`,
      );
    try {
      eventSchema.parse(e);
    } catch {
      errors.push(`${e.title}: evento inválido.`);
    }
  }
  for (const a of s.assignments) {
    const m = data.ministers.find((m) => m.id === a.ministerId);
    const e = s.events.find((e) => e.id === a.eventId);
    if (!m || !e) {
      errors.push("Designação sem ministro ou evento.");
      continue;
    }
    if (
      checked.some(
        (previous) =>
          previous.ministerId === m.id &&
          s.events.some(
            (other) =>
              other.id === previous.eventId &&
              other.id !== e.id &&
              other.kind !== "VISIT" &&
              e.kind !== "VISIT" &&
              overlaps(other, e),
          ),
      )
    )
      errors.push(`${ministerDisplayName(m)}: Conflito de horário.`);
    const reason = blocked(m, e, data, checked, s.events);
    if (reason) errors.push(`${ministerDisplayName(m)}: ${reason}.`);
    const spouse = data.ministers.find((x) => x.id === m.spouseId);
    if (spouse && e.kind === "MASS") {
      const together = s.assignments.some(
        (x) => x.eventId === e.id && x.ministerId === spouse.id,
      );
      if (
        (m.couplePreference === "TOGETHER" ||
          spouse.couplePreference === "TOGETHER") &&
        !together
      )
        errors.push(`${ministerDisplayName(m)}: casal deve servir junto.`);
      if (
        (m.couplePreference === "SEPARATE" ||
          spouse.couplePreference === "SEPARATE") &&
        together
      )
        errors.push(
          `${ministerDisplayName(m)}: casal prefere servir separado.`,
        );
    }
    checked.push(a);
  }
  for (const minister of data.ministers) {
    const spouse = data.ministers.find(
      (person) => person.id === minister.spouseId,
    );
    if (!spouse || minister.id.localeCompare(spouse.id) > 0) continue;
    const visitDates = (ministerId: string) =>
      new Set(
        s.assignments
          .filter((assignment) => assignment.ministerId === ministerId)
          .map((assignment) =>
            s.events.find((event) => event.id === assignment.eventId),
          )
          .filter((event) => event?.kind === "VISIT")
          .map((event) => event!.date),
      );
    const dates = visitDates(minister.id);
    const spouseDates = visitDates(spouse.id);
    if (
      dates.size > 0 &&
      spouseDates.size > 0 &&
      ![...dates].some((date) => spouseDates.has(date))
    )
      errors.push(
        `${ministerDisplayName(minister)} e ${ministerDisplayName(spouse)}: as visitas do casal devem ocorrer no mesmo dia; podem ser em assistidos diferentes.`,
      );
  }
  return [...new Set(errors)];
}

export function advisories(s: Schedule) {
  const result: string[] = [];
  for (const m of s.ministers) {
    const own = s.assignments
      .filter((a) => a.ministerId === m.id)
      .map((a) => s.events.find((e) => e.id === a.eventId))
      .filter((e): e is Event => !!e && !e.cancelled)
      .sort((a, b) => a.date.localeCompare(b.date));
    for (let i = 0; i < own.length; i++) {
      for (const next of own.slice(i + 1)) {
        const distance = Date.parse(next.date) - Date.parse(own[i].date);
        if (distance === 0 && own[i].kind === "MASS" && next.kind === "MASS")
          result.push(
            `${ministerDisplayName(m)}: duas missas no mesmo dia (${own[i].date}).`,
          );
        if (distance === 86400000)
          result.push(
            `${ministerDisplayName(m)}: compromissos em dias consecutivos.`,
          );
      }
    }
  }
  return [...new Set(result)];
}

export function overlappingAgenda(s: Schedule) {
  return s.events.flatMap((event, index) =>
    s.events
      .slice(index + 1)
      .filter(
        (other) =>
          !event.cancelled && !other.cancelled && overlaps(event, other),
      )
      .map(
        (other) =>
          `${event.date} ${event.time} • ${event.title} e ${other.title}: horários sobrepostos; revisar a disponibilidade das equipes.`,
      ),
  );
}

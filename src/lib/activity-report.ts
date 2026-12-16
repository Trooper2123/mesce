import type { Data } from "./domain";
import { operationalReport } from "./reports";
import { isAltevitaGroupVisit } from "./visit-group";

export function activityReport(data: Data, month: string, ministerId?: string) {
  const report = operationalReport(data, month, 1);
  const entries = report.entries.filter(
    (entry) => ministerId === undefined || entry.ministerId === ministerId,
  );
  const selected = new Set(
    entries.map((entry) => entry.scheduleId + ":" + entry.eventId),
  );
  const events = report.events.filter(
    (row) =>
      ministerId === undefined ||
      selected.has(row.scheduleId + ":" + row.event.id),
  );
  const masses = events.filter((row) => row.event.kind === "MASS").length;
  const visits = events.filter((row) => row.event.kind === "VISIT").length;
  const other = events.length - masses - visits;
  const people = new Map<string, { name: string; count: number }>();
  let collectiveVisits = 0;
  let unidentifiedVisits = 0;
  for (const row of events) {
    if (row.event.kind !== "VISIT") continue;
    if (isAltevitaGroupVisit(row.event, row.assistedPeople)) {
      collectiveVisits++;
      continue;
    }
    if (!row.assistedPeople.length) unidentifiedVisits++;
    for (const person of row.assistedPeople) {
      const previous = people.get(person.id);
      people.set(person.id, {
        name: person.name,
        count: (previous?.count ?? 0) + 1,
      });
    }
  }
  return {
    month,
    published: report.schedules.length > 0,
    masses,
    visits,
    other,
    total: events.length,
    assignments: entries.length,
    collectiveVisits,
    unidentifiedVisits,
    people: [...people.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "pt-BR"),
    ),
  };
}

export function activityHistory(
  data: Data,
  month: string,
  months: number,
  ministerId?: string,
) {
  if (![3, 6, 12].includes(months)) throw new Error("Período inválido.");
  if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month))
    throw new Error("Mês inválido.");
  const [year, m] = month.split("-").map(Number);
  return Array.from({ length: months }, (_, index) => {
    const competence = new Date(Date.UTC(year, m - months + index, 1))
      .toISOString()
      .slice(0, 7);
    const { people: _people, ...summary } = activityReport(
      data,
      competence,
      ministerId,
    );
    return summary;
  });
}

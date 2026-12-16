import { readMeetings } from "@/lib/meeting-store";
import { meetingAttendance } from "@/lib/meetings";
import Link from "next/link";
import { notFound } from "next/navigation";
import { actor, assertCurrentActor } from "@/lib/auth";
import { transaction, audit } from "@/lib/store";
import { activityHistory, activityReport } from "@/lib/activity-report";
import { operationalReport } from "@/lib/reports";
import { Field } from "@/components/fields";
import { ActivitySummary } from "./activity-summary";

export async function IndividualActivity({
  ministerId,
  query,
}: {
  ministerId?: string;
  query: { month?: string; months?: string };
}) {
  const user = await actor();
  const month = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(query.month ?? "")
    ? query.month!
    : new Intl.DateTimeFormat("sv-SE", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
      }).format(new Date());
  const months = query.months === "3" ? 3 : query.months === "12" ? 12 : 6;
  const result = await transaction(async (client, data) => {
    const current = await assertCurrentActor(client, user, !!ministerId);
    const id = ministerId ?? current.ministerId;
    if (!id) notFound();
    const member = operationalReport(data, month, 12).participation.find(
      (row) => row.id === id,
    );
    if (!member) notFound();
    await audit(client, user.id, "reports:read", undefined, {
      ministerId: id,
      month,
      months,
    });
    return {
      name: member.name,
      meetings: meetingAttendance(await readMeetings(client), month, id),
      report: activityReport(data, month, id),
      history: activityHistory(data, month, months, id),
    };
  });
  return (
    <>
      <h1>{ministerId ? "Relatório individual" : "Minhas atividades"}</h1>
      <p>{result.name}</p>
      {ministerId && (
        <Link href={`/relatorios?month=${month}`}>Voltar ao consolidado</Link>
      )}
      <form className="toolbar">
        <Field
          name="month"
          label="Competência"
          type="month"
          value={month}
          required
        />
        <Field
          name="months"
          label="Comparação"
          value={String(months)}
          options={[
            ["3", "3 meses"],
            ["6", "6 meses"],
            ["12", "12 meses"],
          ]}
        />
        <button>Consultar</button>
      </form>
      <a
        href={`/api/reports/activity/pdf?scope=${ministerId ? "individual" : "self"}&month=${month}&months=${months}${ministerId ? "&minister=" + encodeURIComponent(ministerId) : ""}`}
      >
        Baixar relatório em PDF
      </a>
      <ActivitySummary report={result.report} history={result.history} />
      <section className="card">
        <h2>Participação em reuniões</h2>
        <strong className="stat">{result.meetings}</strong>
        <p>Presença efetiva registrada pela coordenação no mês.</p>
      </section>
    </>
  );
}

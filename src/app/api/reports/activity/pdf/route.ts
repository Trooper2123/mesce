import { readMeetings } from "@/lib/meeting-store";
import { meetingAttendance } from "@/lib/meetings";
import { actor, assertCurrentActor } from "@/lib/auth";
import { transaction, audit } from "@/lib/store";
import { activityReport, activityHistory } from "@/lib/activity-report";
import { operationalReport } from "@/lib/reports";
import { activityPdf } from "@/lib/pdf";

export const dynamic = "force-dynamic";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
function failure(message: string, status: number, retry = false) {
  return new Response(message, {
    status,
    headers: { ...privateHeaders, ...(retry ? { "Retry-After": "60" } : {}) },
  });
}

export async function GET(request: Request) {
  const user = await actor();
  const query = new URL(request.url).searchParams;
  const month = query.get("month") ?? "";
  const months = Number(query.get("months") ?? "6");
  const scope = query.get("scope");
  const requestedId = query.get("minister");
  if (
    !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month) ||
    ![3, 6, 12].includes(months) ||
    !["self", "individual", "consolidated"].includes(scope ?? "") ||
    (scope === "individual" && (!requestedId || requestedId.length > 128))
  ) {
    return failure("Parâmetros inválidos.", 400);
  }
  if (scope !== "self" && !user.coordinator)
    return failure("Acesso não autorizado.", 403);
  const result = await transaction(async (client, data) => {
    const current = await assertCurrentActor(
      client,
      user,
      scope !== "self",
    ).catch((error: unknown) => {
      if (
        error instanceof Error &&
        error.message === "Acesso revogado ou não autorizado."
      )
        return null;
      throw error;
    });
    if (!current) return { denied: true } as const;
    const recent = await client.query<{ count: string }>(
      "SELECT count(*) FROM mesce_audit WHERE actor=$1 AND action='reports:export' AND created_at >= now() - interval '1 minute'",
      [current.id],
    );
    if (Number(recent.rows[0].count) >= 10) return { limited: true } as const;
    const id =
      scope === "self"
        ? current.ministerId
        : scope === "individual"
          ? requestedId!
          : undefined;
    if (scope !== "consolidated" && !id) return null;
    const member = id
      ? operationalReport(data, month, 12).participation.find(
          (row) => row.id === id,
        )
      : undefined;
    if (id && !member) return null;
    await audit(client, user.id, "reports:export", undefined, {
      month,
      months,
      scope,
      ministerId: id,
    });
    return {
      report: activityReport(data, month, id),
      history: activityHistory(data, month, months, id),
      name: member?.name,
      meetings: meetingAttendance(await readMeetings(client), month, id),
    };
  });
  if (!result) return failure("Relatório indisponível.", 404);
  if ("denied" in result) return failure("Acesso não autorizado.", 403);
  if ("limited" in result)
    return failure(
      "Limite de exportações atingido. Tente novamente em um minuto.",
      429,
      true,
    );
  const pdf = await activityPdf(
    result.report,
    result.history,
    result.name,
    result.meetings,
  );
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition":
        'attachment; filename="relatorio-atividades-' + month + '.pdf"',
      ...privateHeaders,
    },
  });
}

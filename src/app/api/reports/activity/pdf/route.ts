import { actor, assertCurrentActor } from "@/lib/auth";
import { transaction, audit } from "@/lib/store";
import { activityReport, activityHistory } from "@/lib/activity-report";
import { operationalReport } from "@/lib/reports";
import { activityPdf } from "@/lib/pdf";

export const dynamic = "force-dynamic";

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
    return new Response("Parâmetros inválidos.", { status: 400 });
  }
  if (scope !== "self" && !user.coordinator)
    return new Response("Acesso não autorizado.", { status: 403 });
  const result = await transaction(async (client, data) => {
    const current = await assertCurrentActor(client, user, scope !== "self");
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
    };
  });
  if (!result) return new Response("Relatório indisponível.", { status: 404 });
  const pdf = await activityPdf(result.report, result.history, result.name);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition":
        'attachment; filename="relatorio-atividades-' + month + '.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

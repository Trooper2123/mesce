import Link from "next/link";
import { notFound } from "next/navigation";
import { actor, assertCurrentActor } from "@/lib/auth";
import { transaction } from "@/lib/store";
import { readMeetings } from "@/lib/meeting-store";
import { canReadMeeting, visibleMinutes } from "@/lib/meetings";
import type { Notification } from "@/lib/notifications";
import { readData } from "@/lib/store";
import { notificationsFor } from "@/lib/notifications";
export const dynamic = "force-dynamic";
export default async function Notifications({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const user = await actor();
  const [data, query] = await Promise.all([readData(), searchParams]);
  const meetingNotices = await transaction(async (client) => {
    const current = await assertCurrentActor(client, user);
    const notices: Notification[] = [];
    for (const m of await readMeetings(client)) {
      if (!canReadMeeting(m, current)) continue;
      const base = {
        month: m.date.slice(0, 7),
        revision: 0,
        scheduleId: "",
        href: "/reunioes#meeting-" + m.id,
      };
      const until =
        Date.parse(m.date + "T" + m.time + ":00-03:00") - Date.now();
      if (m.cancelled)
        notices.push({
          ...base,
          id: "meeting-cancel:" + m.id,
          type: "CANCELLATION",
          title: "Reunião cancelada",
          description: m.title + " · " + m.date,
        });
      else if (until >= 0)
        notices.push({
          ...base,
          id: "meeting:" + m.id + ":" + m.date + ":" + m.time,
          type: until <= 7 * 86400000 ? "REMINDER" : "EVENT_CHANGE",
          title:
            until <= 7 * 86400000 ? "Lembrete de reunião" : "Reunião agendada",
          description: m.title + " · " + m.date + " às " + m.time,
        });
      const version = visibleMinutes(m, current);
      if (version)
        notices.push({
          ...base,
          id: "minutes:" + m.id + ":" + version.version,
          type: "PUBLICATION",
          title: "Ata publicada",
          description: m.title + " · versão " + version.version,
        });
    }
    return notices;
  });
  const notices = [...meetingNotices, ...notificationsFor(data, user)];
  const selected = query.id
    ? notices.find((n) => n.id === query.id)
    : undefined;
  if (query.id && !selected) notFound();
  return (
    <>
      <h1>Central de lembretes e avisos</h1>
      <p className="subtitle">
        Publicações, revisões e lembretes dos próximos sete dias. Consultar um
        aviso não confirma disponibilidade nem aprova a escala.
      </p>
      <section className="panel" aria-labelledby="delivery-settings-title">
        <h2 id="delivery-settings-title">Como receber lembretes e avisos</h2>
        <p>
          Configure notificações push neste dispositivo e o recebimento de
          atualizações por e-mail. Você também pode sincronizar a agenda MESCE
          com seu calendário pessoal.
        </p>
        <div className="hero-actions">
          <Link className="button" href="/minhas-escalas/avisos">
            Configurar push e e-mail
          </Link>
          <Link className="button secondary" href="/minhas-escalas/calendario">
            Sincronizar agenda pessoal
          </Link>
        </div>
      </section>
      {selected ? (
        <article className="panel">
          <h2>{selected.title}</h2>
          <p>{selected.description}</p>
          <p>
            {selected.month}
            {selected.revision > 0 ? ` · Revisão ${selected.revision}` : ""}
          </p>
          <div className="hero-actions">
            <Link className="button" href={selected.href}>
              {selected.href.startsWith("/reunioes")
                ? "Consultar reunião"
                : selected.type === "EVENT_CHANGE"
                  ? "Consultar compromisso"
                  : "Abrir escala relacionada"}
            </Link>
            <Link href="/notificacoes">Voltar aos lembretes e avisos</Link>
          </div>
        </article>
      ) : (
        <section className="panel" aria-label="Notificações atuais">
          {!notices.length ? (
            <p className="empty">
              Nenhuma notificação disponível. Novas publicações e compromissos
              aparecerão aqui.
            </p>
          ) : (
            notices.map((n) => (
              <Link
                className="row notification-link"
                key={n.id}
                href={n.href}
                aria-label={`Abrir registro: ${n.title}`}
              >
                <div>
                  <h2>{n.title}</h2>
                  <p>{n.description}</p>
                  <small>
                    {n.month} · Revisão {n.revision}
                  </small>
                </div>
                <span className="tag">Abrir registro</span>
              </Link>
            ))
          )}
        </section>
      )}
    </>
  );
}

import { actor, assertCurrentActor } from "@/lib/auth";
import { transaction } from "@/lib/store";
import { readMeetings } from "@/lib/meeting-store";
import { canReadMeeting, visibleMinutes } from "@/lib/meetings";
import { createMeeting, changeMeeting } from "./actions";

export const dynamic = "force-dynamic";
export default async function MeetingsPage() {
  const user = await actor();
  const { current, meetings, ministers } = await transaction(
    async (client, data) => {
      const current = await assertCurrentActor(client, user);
      return {
        current,
        meetings: (await readMeetings(client)).filter((m) =>
          canReadMeeting(m, current),
        ),
        ministers: data.ministers.map((m) => ({
          id: m.id,
          name: m.name,
          active: m.active && !m.former && m.registrationStatus !== "DRAFT",
        })),
      };
    },
  );
  return (
    <main>
      <h1>Reuniões e Atas</h1>
      {current.coordinator && (
        <section>
          <h2>Agendar reunião</h2>
          <form action={createMeeting}>
            <label>
              Título
              <input name="title" required maxLength={200} />
            </label>
            <label>
              Data
              <input name="date" type="date" required />
            </label>
            <label>
              Início
              <input name="time" type="time" required />
            </label>
            <label>
              Término
              <input name="endTime" type="time" required />
            </label>
            <label>
              Local
              <input name="location" required maxLength={200} />
            </label>
            <label>
              Descrição
              <textarea name="description" maxLength={2000} />
            </label>
            <label>
              Pauta
              <textarea name="agenda" maxLength={4000} />
            </label>
            <fieldset>
              <legend>Convidados</legend>
              {ministers
                .filter((m) => m.active)
                .map((m) => (
                  <label key={m.id}>
                    <input type="checkbox" name="invited" value={m.id} />
                    {m.name}
                  </label>
                ))}
            </fieldset>
            <button>Agendar reunião</button>
          </form>
        </section>
      )}
      <section>
        <h2>Agenda e histórico</h2>
        {!meetings.length && <p>Nenhuma reunião disponível.</p>}
        {meetings
          .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
          .map((m) => {
            const published = visibleMinutes(m, current);
            const own =
              current.ministerId && m.invited.includes(current.ministerId);
            return (
              <article id={"meeting-" + m.id} key={m.id} className="card">
                <h3>{m.title}</h3>
                <p>
                  {m.date.split("-").reverse().join("/")} · {m.time} às{" "}
                  {m.endTime} · {m.location}
                </p>
                <p>{m.cancelled ? "Cancelada" : "Agendada"}</p>
                <p>{m.description}</p>
                <p>{m.agenda}</p>
                {own &&
                  !m.cancelled &&
                  Date.parse(m.date + "T" + m.time + ":00-03:00") >
                    Date.now() && (
                    <form action={changeMeeting}>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="operation" value="rsvp" />
                      <p>
                        Resposta:{" "}
                        {m.responses[current.ministerId!] === "YES"
                          ? "Presença confirmada"
                          : m.responses[current.ministerId!] === "NO"
                            ? "Ausência informada"
                            : "Pendente"}
                      </p>
                      <button name="response" value="YES">
                        Confirmar presença
                      </button>
                      <button name="response" value="NO">
                        Informar ausência
                      </button>
                    </form>
                  )}
                {current.coordinator && !m.cancelled && (
                  <>
                    {!m.versions.length &&
                      Date.parse(m.date + "T" + m.time + ":00-03:00") >
                        Date.now() && (
                        <details>
                          <summary>Editar reunião</summary>
                          <form action={changeMeeting}>
                            <input type="hidden" name="id" value={m.id} />
                            <label>
                              Título
                              <input
                                name="title"
                                defaultValue={m.title}
                                required
                                maxLength={200}
                              />
                            </label>
                            <label>
                              Data
                              <input
                                name="date"
                                type="date"
                                defaultValue={m.date}
                                required
                              />
                            </label>
                            <label>
                              Início
                              <input
                                name="time"
                                type="time"
                                defaultValue={m.time}
                                required
                              />
                            </label>
                            <label>
                              Término
                              <input
                                name="endTime"
                                type="time"
                                defaultValue={m.endTime}
                                required
                              />
                            </label>
                            <label>
                              Local
                              <input
                                name="location"
                                defaultValue={m.location}
                                required
                                maxLength={200}
                              />
                            </label>
                            <label>
                              Descrição
                              <textarea
                                name="description"
                                defaultValue={m.description}
                              />
                            </label>
                            <label>
                              Pauta
                              <textarea name="agenda" defaultValue={m.agenda} />
                            </label>
                            <fieldset>
                              <legend>Convidados</legend>
                              {ministers
                                .filter((person) => person.active)
                                .map((person) => (
                                  <label key={person.id}>
                                    <input
                                      type="checkbox"
                                      name="invited"
                                      value={person.id}
                                      defaultChecked={m.invited.includes(
                                        person.id,
                                      )}
                                    />
                                    {person.name}
                                  </label>
                                ))}
                            </fieldset>
                            <p>
                              Alterações de data, horário ou local exigem nova
                              confirmação de presença.
                            </p>
                            <button name="operation" value="edit">
                              Salvar alterações
                            </button>
                          </form>
                        </details>
                      )}
                    {!m.versions.length && (
                      <form action={changeMeeting}>
                        <input type="hidden" name="id" value={m.id} />
                        <button name="operation" value="cancel">
                          Cancelar reunião
                        </button>
                      </form>
                    )}
                    <form action={changeMeeting}>
                      <input type="hidden" name="id" value={m.id} />
                      <fieldset>
                        <legend>Presença efetiva</legend>
                        {ministers
                          .filter((person) => m.invited.includes(person.id))
                          .map((person) => (
                            <label key={person.id}>
                              <input
                                type="checkbox"
                                name="present"
                                value={person.id}
                                defaultChecked={m.present.includes(person.id)}
                              />
                              {person.name}
                            </label>
                          ))}
                      </fieldset>
                      <button name="operation" value="presence">
                        Salvar presença
                      </button>
                    </form>
                    <form action={changeMeeting}>
                      <input type="hidden" name="id" value={m.id} />
                      <h4>Elaborar ata</h4>
                      <label>
                        Assuntos discutidos
                        <textarea
                          name="discussions"
                          defaultValue={
                            m.draft?.discussions ?? published?.discussions
                          }
                          maxLength={12000}
                        />
                      </label>
                      <label>
                        Decisões
                        <textarea
                          name="decisions"
                          defaultValue={
                            m.draft?.decisions ?? published?.decisions
                          }
                          maxLength={12000}
                        />
                      </label>
                      <label>
                        Encaminhamentos, responsáveis e prazos
                        <textarea
                          name="actions"
                          defaultValue={m.draft?.actions ?? published?.actions}
                          maxLength={12000}
                        />
                      </label>
                      <label>
                        Encerramento
                        <textarea
                          name="closing"
                          defaultValue={m.draft?.closing ?? published?.closing}
                          maxLength={4000}
                        />
                      </label>
                      <label>
                        Visibilidade
                        <select
                          name="visibility"
                          defaultValue={
                            m.draft?.visibility ??
                            published?.visibility ??
                            "COORDINATORS"
                          }
                        >
                          <option value="COORDINATORS">
                            Somente coordenação
                          </option>
                          <option value="INVITED">Ministros convidados</option>
                        </select>
                      </label>
                      <button name="operation" value="draft">
                        Salvar rascunho
                      </button>
                    </form>
                    {m.draft && (
                      <form action={changeMeeting}>
                        <input type="hidden" name="id" value={m.id} />
                        <button name="operation" value="publish">
                          Publicar ata salva
                        </button>
                      </form>
                    )}
                  </>
                )}
                {current.coordinator && m.versions.length > 1 && (
                  <details>
                    <summary>Versões anteriores da ata</summary>
                    {m.versions.slice(0, -1).map((version) => (
                      <section key={version.version}>
                        <h4>Versão {version.version}</h4>
                        <p>{version.discussions}</p>
                        <p>{version.decisions}</p>
                        <p>{version.actions}</p>
                        <p>{version.closing}</p>
                      </section>
                    ))}
                  </details>
                )}
                {published && (
                  <section>
                    <h4>Ata publicada — versão {published.version}</h4>
                    <a
                      href={`/api/reunioes/${m.id}/ata/pdf?version=${published.version}`}
                    >
                      Baixar ata em PDF
                    </a>
                    <p>{published.discussions}</p>
                    <p>{published.decisions}</p>
                    <p>{published.actions}</p>
                    <p>{published.closing}</p>
                  </section>
                )}
              </article>
            );
          })}
      </section>
    </main>
  );
}

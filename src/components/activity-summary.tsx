import type { activityHistory, activityReport } from "@/lib/activity-report";

export function ActivitySummary({
  report,
  history,
}: {
  report: ReturnType<typeof activityReport>;
  history: ReturnType<typeof activityHistory>;
}) {
  const previous = history.at(-2);
  const comparison = report.published && previous?.published;
  return (
    <section className="panel">
      <h2>Atividades do mês</h2>
      <p>Designações publicadas, sem confirmação de presença.</p>
      {!report.published && <p className="notice">Sem escala publicada.</p>}
      <div className="cards">
        {[
          ["Missas", report.masses],
          ["Visitas", report.visits],
          ["Outros eventos", report.other],
          ["Total de atividades", report.total],
          ["Designações", report.assignments],
        ].map(([label, value]) => (
          <section className="card" key={label}>
            <h3>{label}</h3>
            <strong className="stat">{value}</strong>
          </section>
        ))}
      </div>
      <h3>Variação em relação ao mês anterior</h3>
      {comparison && previous ? (
        <ul>
          {(["masses", "visits", "other", "total"] as const).map(
            (key, index) => {
              const difference = report[key] - previous[key];
              const percentage =
                previous[key] === 0
                  ? "não aplicável (base zero)"
                  : ((difference / previous[key]) * 100).toLocaleString(
                      "pt-BR",
                      { maximumFractionDigits: 1, signDisplay: "exceptZero" },
                    ) + "%";
              return (
                <li key={key}>
                  {["Missas", "Visitas", "Outros eventos", "Total"][index]}:{" "}
                  {difference > 0 ? "+" : ""}
                  {difference} ({percentage})
                </li>
              );
            },
          )}
        </ul>
      ) : (
        <p>Comparação indisponível: falta escala publicada em um dos meses.</p>
      )}
      <h3>Comparação mensal</h3>
      <div
        className="table-scroll"
        role="region"
        aria-label="Comparação mensal"
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th>Competência</th>
              <th>Missas</th>
              <th>Visitas</th>
              <th>Eventos</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {history.map((row) => (
              <tr key={row.month}>
                <td>{row.month}</td>
                {row.published ? (
                  <>
                    <td>{row.masses}</td>
                    <td>{row.visits}</td>
                    <td>{row.other}</td>
                    <td>{row.total}</td>
                  </>
                ) : (
                  <td colSpan={4}>Sem escala publicada</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Visitas por assistido</h3>
      <ul>
        {report.people.map((person, index) => (
          <li key={index}>
            {person.name}: {person.count}
          </li>
        ))}
      </ul>
      <p>Visitas coletivas ao Altevita: {report.collectiveVisits}</p>
      <p>Visitas sem identificação histórica: {report.unidentifiedVisits}</p>
    </section>
  );
}

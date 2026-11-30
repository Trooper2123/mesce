self.addEventListener("push", (event) => {
  let payload;
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  const title =
    typeof payload.title === "string" ? payload.title : "Atualização do MESCE";
  const body =
    typeof payload.body === "string"
      ? payload.body
      : "Há uma atualização nas suas atividades. Abra o MESCE para consultar.";
  const url = ["/minhas-escalas", "/impedimentos"].includes(payload.url)
    ? payload.url
    : "/minhas-escalas";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icon.svg",
      badge: "/icon.svg",
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const url = ["/minhas-escalas", "/impedimentos"].includes(
          event.notification.data?.url,
        )
          ? event.notification.data.url
          : "/minhas-escalas";
        const existing = clients.find((client) => "focus" in client);
        if (existing)
          return existing.navigate(url).then(() => existing.focus());
        return self.clients.openWindow(url);
      }),
  );
});

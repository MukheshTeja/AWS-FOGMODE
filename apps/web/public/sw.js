self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rail Relay offline</title><body style="margin:12vw;background:#e5ebe0;color:#1a3732;font:1rem system-ui"><h1>Reconnect to check a journey</h1><p>Train timings and forecasts need an internet connection.</p><a href="/">Try again</a></body></html>',
          {
            headers: { "Content-Type": "text/html; charset=utf-8" },
            status: 503,
          },
        ),
    ),
  );
});

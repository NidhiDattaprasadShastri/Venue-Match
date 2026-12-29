import { loadSampleBriefs, loadVenues } from "./data";
import { createApp } from "./server";

const port = Number(process.env.PORT ?? 3000);
const venues = loadVenues(); 
const server = createApp(venues, loadSampleBriefs());

server.listen(port, () => {
  console.log(JSON.stringify({ level: "info", msg: `listening on :${port}`, venues: venues.length }));
});
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    console.log(JSON.stringify({ level: "info", msg: `${signal} received, shutting down` }));
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}

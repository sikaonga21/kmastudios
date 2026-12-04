// Runs the website's API on this computer or on a server with a disk.
// On Vercel, api/index.ts serves the same app instead.
import "./env.js";
import { app } from "./app.js";
import { DEFAULT_ADMIN_PASSWORD, openDatabase, store } from "./db.js";

const PORT = Number(process.env.PORT ?? 3001);
const data = await openDatabase();

app.listen(PORT, () => {
  console.log(`KMA Studios API running on http://localhost:${PORT} (data: ${store.kind})`);
  if (data.auth.usingDefaultPassword) {
    console.log(`Admin password is the default "${DEFAULT_ADMIN_PASSWORD}". Change it in Admin > Settings.`);
  }
});

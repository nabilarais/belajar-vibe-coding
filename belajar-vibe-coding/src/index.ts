import { app } from "./app";
import { closeDatabase } from "./db";
import { appConfig } from "./config";

app.listen(appConfig.port);
console.info(`Elysia is running at http://localhost:${appConfig.port}`);

const shutdown = async () => {
  await app.stop();
  await closeDatabase();
};

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void shutdown().catch((error: unknown) => {
      console.error("Graceful shutdown failed:", error);
      process.exitCode = 1;
    });
  });
}

import { Elysia } from "elysia";
import { pingDatabase } from "./db";
import { usersRoute } from "./routes/users-route";

export function createApp(ping: typeof pingDatabase = pingDatabase) {
  return new Elysia()
    .use(usersRoute)
    .get("/health", () => ({ status: "ok" }))
    .get("/health/database", async ({ set }) => {
      try {
        await ping();
        return { status: "ok", database: "available" };
      } catch (error) {
        console.error("MySQL health check failed:", error);
        set.status = 503;
        return { status: "error", database: "unavailable" };
      }
    });
}

export const app = createApp();

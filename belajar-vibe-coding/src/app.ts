import { Elysia } from "elysia";
import { pingDatabase } from "./db";

export const app = new Elysia()
  .get("/health", () => ({ status: "ok" }))
  .get("/health/database", async ({ set }) => {
    try {
      await pingDatabase();
      return { status: "ok", database: "available" };
    } catch (error) {
      console.error("MySQL health check failed:", error);
      set.status = 503;
      return { status: "error", database: "unavailable" };
    }
  });

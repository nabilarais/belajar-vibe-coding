import { expect, test } from "bun:test";
import { app } from "../src/app";

test("GET /health returns a successful server status", async () => {
  const response = await app.handle(new Request("http://localhost/health"));

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

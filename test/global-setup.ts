import { execFileSync } from "node:child_process";

export default function setup() {
  const url = process.env.TEST_MIGRATION_DATABASE_URL;
  if (!url || !process.env.TEST_DATABASE_URL) {
    throw new Error("Defina TEST_DATABASE_URL e TEST_MIGRATION_DATABASE_URL (veja .env.example)");
  }
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, MIGRATION_DATABASE_URL: url },
    stdio: "pipe",
  });
}

/*
 * Chamada aberta sem conexão. Só funciona com o service worker de produção:
 * rode `npm run build && npm start` antes e use E2E_OFFLINE=1.
 */
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const password = randomUUID();
const run = randomUUID().slice(0, 8);

test.skip(!process.env.E2E_OFFLINE, "precisa do servidor de produção (E2E_OFFLINE=1)");

test("abre, salva e envia a chamada sem conexão", async ({ page, context }) => {
  const classId = execFileSync("npx", ["tsx", "e2e/setup.ts"], {
    env: { ...process.env, E2E_RUN: run, E2E_PASSWORD: password, E2E_ENROLL: "1" },
    encoding: "utf8",
  }).trim();

  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("E-mail").fill(`docente-${run}@e2e.test`);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/\/professor$/);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await page.waitForLoadState("networkidle");

  /* A chamada ainda não foi aberta: é guardada como a tela inicial guarda as de hoje. */
  const href = await page.getByRole("link", { name: "Chamada" }).getAttribute("href");
  const roll = new URL(href!, "http://localhost:3000");
  roll.searchParams.set("data", "2027-02-02");
  const path = roll.pathname + roll.search;
  await page.evaluate(async (url) => (await caches.open("pages")).add(url), path);

  await context.setOffline(true);
  await page.goto(path);
  expect(page.url()).toContain(classId);
  await page.getByRole("button", { name: /Aluno E2E/ }).click();
  await page.getByRole("button", { name: /Salvar chamada/ }).click();
  await expect(page.getByText(/Sem conexão: salva no aparelho/)).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByText(/aguardando conexão/)).toBeHidden();
  await page.reload();
  await expect(page.getByRole("button", { name: /Aluno E2E/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

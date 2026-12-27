/* Um bimestre inteiro pela tela: matricular, chamada, nota, fechar e boletim. */
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const password = randomUUID();
const run = randomUUID().slice(0, 8);
const email = (name: string) => `${name}-${run}@e2e.test`;
let classId: string;

test.beforeAll(() => {
  classId = execFileSync("npx", ["tsx", "e2e/setup.ts"], {
    env: { ...process.env, E2E_RUN: run, E2E_PASSWORD: password },
    encoding: "utf8",
  }).trim();
});

async function signIn(page: Page, name: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("E-mail").fill(email(name));
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/\/(gestao|professor)$/);
}

test("um bimestre completo", async ({ page }) => {
  await test.step("matricular", async () => {
    await signIn(page, "admin");
    await page.goto(`/turmas/${classId}`);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Data da matrícula").fill("2027-02-01");
    await page.getByLabel("Aluno E2E").check();
    await page.getByRole("button", { name: "Matricular selecionados" }).click();
    await expect(page.getByText("Matrícula realizada.")).toBeVisible();
  });

  await test.step("chamada", async () => {
    await signIn(page, "docente");
    await page.getByRole("link", { name: "Chamada" }).click();
    await page.waitForURL(/chamada/);
    const url = new URL(page.url());
    url.searchParams.set("data", "2027-02-02");
    await page.goto(url.toString());
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Salvar chamada/ }).click();
    await expect(page.getByText("Chamada salva.")).toBeVisible();
  });

  await test.step("nota", async () => {
    await page.goto("/professor");
    await page.getByRole("link", { name: "Notas" }).click();
    await page.waitForURL(/notas/);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Nome", { exact: true }).fill("Prova");
    await page.getByLabel("Data", { exact: true }).fill("2027-03-10");
    await page.getByLabel("Peso").fill("1");
    await page.getByRole("button", { name: "Criar avaliação" }).click();
    const cell = page.getByLabel("Prova (peso 1) de Aluno E2E");
    await cell.fill("8,5");
    await cell.blur();
    await expect(page.getByText("Salvo", { exact: true })).toBeVisible();
  });

  await test.step("fechar o período", async () => {
    await signIn(page, "admin");
    await page.goto(`/turmas/${classId}/periodos`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Fechar período" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Fechar período" }).click();
    await expect(page.getByText("1º período · Fechado")).toBeVisible();
  });

  await test.step("boletim", async () => {
    await page.goto(`/turmas/${classId}`);
    await page.getByRole("link", { name: "Aluno E2E" }).click();
    const link = page.getByRole("link", { name: "Boletim (PDF)" });
    const response = await page.request.get((await link.getAttribute("href"))!);
    expect(response.headers()["content-type"]).toBe("application/pdf");
  });
});

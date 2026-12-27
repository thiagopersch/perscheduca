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
  await page.waitForURL(/\/(gestao|professor|familia)$/);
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

  /* Cada tela abre com o seu título, sem cair na página de erro. */
  async function opens(path: string, title: RegExp) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  }

  await test.step("lote pela fila e comunicado", async () => {
    await page.goto(`/turmas/${classId}`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Gerar boletins da turma" }).click();
    await expect(async () => {
      await page.reload();
      await expect(page.getByRole("link", { name: "Baixar boletins" })).toBeVisible({
        timeout: 2_000,
      });
    }).toPass({ timeout: 60_000 });
    const href = await page.getByRole("link", { name: "Baixar boletins" }).getAttribute("href");
    expect((await page.request.get(href!)).headers()["content-type"]).toBe("application/pdf");

    await page.goto("/gestao/comunicados");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Para quem").selectOption({ index: 1 });
    await page.getByLabel("Título").fill("Reunião de pais");
    await page.getByLabel("Mensagem").fill("Sexta-feira às 18h.");
    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Publicar" }).click();
    await expect(page.getByText("Comunicado publicado.")).toBeVisible();
  });

  await test.step("telas da gestão", async () => {
    await opens("/gestao", /Hoje/);
    await opens(`/turmas/${classId}/horarios`, /Horários/);
    await opens("/turmas/rematriculas", /rematrícula/);
    await opens("/turmas/vagas?ano=2027", /Vagas/);
    await opens("/turmas/bolsa-familia?mes=2027-02", /Bolsa Família/);
    await opens("/gestao/financeiro", /Financeiro/);
    await opens("/gestao/curriculo", /Currículo/);
    await opens("/gestao/escolas", /Escolas/);
    await opens("/turmas/salas", /Salas/);
    await opens("/gestao/professores/importar", /Importar professores/);
    await opens("/gestao/pessoas", /Pessoas/);
  });

  await test.step("LGPD", async () => {
    await page.goto(`/turmas/${classId}`);
    await page.getByRole("link", { name: "Aluno E2E" }).click();
    await page.waitForURL(/alunos/);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Responsável", { exact: true }).selectOption({ index: 1 });
    await page.getByLabel("Finalidade").selectOption("IMAGE");
    await page.getByLabel("Resposta", { exact: true }).selectOption("yes");
    await page.getByRole("button", { name: "Registrar", exact: true }).last().click();
    await expect(page.getByText("Uso de imagem: autorizado")).toBeVisible();
    const link = page.getByRole("link", { name: "Exportar os dados do aluno (JSON)" });
    const response = await page.request.get((await link.getAttribute("href"))!);
    expect((await response.json()).consents).toHaveLength(1);
  });

  await test.step("telas do professor", async () => {
    await signIn(page, "docente");
    await page.getByRole("link", { name: "Planejamento" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /Planejamento/ })).toBeVisible();
    await page.goto("/professor");
    await page.getByRole("link", { name: "Ocorrências" }).click();
    await page.getByRole("link", { name: "Aluno E2E" }).click();
    await expect(page.getByRole("button", { name: "Registrar" })).toBeVisible();
  });

  await test.step("família", async () => {
    await signIn(page, "familia");
    await page.getByRole("button", { name: "Confirmar leitura" }).click();
    await expect(page.getByText("Leitura confirmada.").first()).toBeVisible();
    await page.getByRole("link", { name: "Boletim e recados" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Aluno E2E" })).toBeVisible();
  });
});

/* A aplicação sempre testa com o usuário sem privilégios. */
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";

/* Segredo só dos testes: o ambiente é lido uma vez por processo. */
process.env.PAYMENT_WEBHOOK_SECRET = "segredo-de-teste-com-32-caracteres!!";

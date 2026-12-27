/* A aplicação sempre testa com o usuário sem privilégios. */
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";

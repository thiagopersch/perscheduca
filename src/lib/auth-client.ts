import { createAuthClient } from "better-auth/react";

/* Login e senha passam pela rota HTTP, que aplica o limite de tentativas. */
export const authClient = createAuthClient();

import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { describeError, logger } from "@/lib/logger";

async function handle(request: Request) {
  try {
    return await getAuth().handler(request);
  } catch (error) {
    logger.error("auth.request_failed", describeError(error));
    return new Response(null, { status: 500 });
  }
}

export const { GET, POST } = toNextJsHandler(handle);

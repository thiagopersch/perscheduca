import { createSerwistRoute } from "@serwist/turbopack";

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    swSrc: "src/app/sw.ts",
    useNativeEsbuild: true,
    esbuildOptions: { define: { "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV) } },
  },
);

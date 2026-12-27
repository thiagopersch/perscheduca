"use client";

import PageError from "@/components/page-error";

export default function Error({ retry }: { error: Error; retry: () => void }) {
  return (
    <main className="mx-auto w-full max-w-4xl p-4">
      <PageError retry={retry} />
    </main>
  );
}

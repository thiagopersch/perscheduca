export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto grid w-full max-w-sm flex-1 content-center gap-4 p-4">
      <p className="text-center text-2xl font-semibold">PerschEduca</p>
      {children}
    </main>
  );
}

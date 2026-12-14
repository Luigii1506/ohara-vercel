/** Marco de la página /envio (formulario abierto y link personal). */
export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-xl flex-col gap-5 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">{children}</div>
    </main>
  );
}

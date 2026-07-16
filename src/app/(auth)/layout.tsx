export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-foreground/10 p-8 shadow-sm">
        {children}
      </div>
    </div>
  );
}

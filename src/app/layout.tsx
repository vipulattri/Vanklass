// This root layout is required by Next.js but intentionally minimal.
// The real layout lives in src/app/[locale]/layout.tsx.
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

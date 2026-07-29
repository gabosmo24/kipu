import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Sidebar from "@/components/sidebar";
import { ConfirmProvider } from "@/components/ui/confirm";
import { getCurrentUser } from "@/lib/auth";

const sans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Kipu",
  description: "Control de finanzas, agenda, pendientes y calendario",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();
  return (
    <html lang="es" className={`${sans.variable} ${mono.variable}`}>
      <body className="font-sans">
        {user ? (
          <ConfirmProvider>
            <div className="flex min-h-screen">
              <Sidebar user={user} />
              <main className="flex-1 min-w-0 px-6 py-8 md:px-10 md:py-10">
                {children}
              </main>
            </div>
          </ConfirmProvider>
        ) : (
          children
        )}
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import "./globals.css";

const font = DM_Sans({ subsets: ["latin"] });
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="8" fill="#08685e"/>
  <path d="M9 24v-6m7 6V8m7 16V14" stroke="white" stroke-width="3" stroke-linecap="round"/>
</svg>`;

export const metadata: Metadata = {
  title: "Dashboard de Investimentos",
  icons: { icon: "data:image/svg+xml," + encodeURIComponent(icon) },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className={font.className}>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}

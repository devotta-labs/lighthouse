import { Analytics } from "@vercel/analytics/next";
import { Toaster } from "@workspace/ui/components/sonner";
import { cn } from "@workspace/ui/lib/utils";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import "@workspace/ui/globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { TRPCReactProvider } from "@/lib/trpc/client";

const description = "A tool for triaging and investigating DHIS2 issues.";

export const metadata: Metadata = {
  description,
  openGraph: {
    description,
    siteName: "Lighthouse",
    title: "Lighthouse",
    type: "website",
  },
  title: "Lighthouse",
};

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

const RootLayout = ({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) => (
  <html
    className={cn(
      "antialiased",
      fontMono.variable,
      "font-sans",
      geist.variable
    )}
    lang="en"
    suppressHydrationWarning
  >
    <body>
      <ThemeProvider>
        <Toaster />
        <TRPCReactProvider>{children}</TRPCReactProvider>
      </ThemeProvider>
      <Analytics />
    </body>
  </html>
);

export default RootLayout;

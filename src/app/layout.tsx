import type { Metadata } from "next";
import { JetBrains_Mono, Source_Sans_3 } from "next/font/google";
import { cookies } from "next/headers";
import { PRODUCT } from "@/config/product";
import { parseTheme } from "@/lib/theme";
import "./globals.css";

const sans = Source_Sans_3({
  subsets: ["latin", "latin-ext"],
  variable: "--font-source-sans",
});

const mono = JetBrains_Mono({
  subsets: ["latin", "latin-ext"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL(PRODUCT.url),
  title: { default: PRODUCT.name, template: `%s — ${PRODUCT.name}` },
  description: PRODUCT.description,
  applicationName: PRODUCT.name,
  alternates: { canonical: "/" },
  openGraph: {
    title: PRODUCT.name,
    description: PRODUCT.description,
    url: PRODUCT.url,
    siteName: PRODUCT.name,
    locale: "en_US",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = parseTheme((await cookies()).get("theme")?.value);
  return (
    <html
      lang="en"
      data-theme={theme === "system" ? undefined : theme}
      className={`${sans.variable} ${mono.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}

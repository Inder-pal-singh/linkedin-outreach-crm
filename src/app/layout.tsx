import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { BRAND } from "@/lib/brand";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: BRAND.name,
  description: `Lead pipeline and LinkedIn outreach tracking for ${BRAND.company}`,
  icons: { icon: BRAND.logo },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} font-sans antialiased`}>{children}</body>
    </html>
  );
}

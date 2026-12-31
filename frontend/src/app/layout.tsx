import type { Metadata } from "next";
import { Anek_Devanagari, Anek_Latin } from "next/font/google";
import { MotionConfig } from "framer-motion";
import AmbientLight from "@/components/AmbientLight";
import { LanguageProvider } from "@/components/LanguageContext";
import "./globals.css";

// One Indian type family drawn for both scripts, so English and Hindi match.
const latin = Anek_Latin({ subsets: ["latin"], axes: ["wdth"], variable: "--font-anek-latin" });
const devanagari = Anek_Devanagari({ subsets: ["devanagari"], axes: ["wdth"], variable: "--font-anek-devanagari" });

export const metadata: Metadata = {
  title: "Satya KYC | Document Verification",
  description: "Satya KYC checks Indian identity documents for tampering with OCR, image forensics and QR cross-validation.",
};

// Runs before first paint, so a saved light theme does not flash dark.
const RESTORE_THEME = `try{if(localStorage.getItem("satya_theme")==="light")document.documentElement.dataset.theme="light"}catch{}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${latin.variable} ${devanagari.variable}`} data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: RESTORE_THEME }} />
      </head>
      <body className={`min-h-screen font-sans antialiased selection:bg-orange-200`}>
        <MotionConfig reducedMotion="user">
          <AmbientLight />
          <LanguageProvider>{children}</LanguageProvider>
        </MotionConfig>
      </body>
    </html>
  );
}

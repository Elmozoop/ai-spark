import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { MotionConfig } from "framer-motion";
import { LanguageProvider } from "@/components/LanguageContext";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Satya KYC | Document Verification",
  description: "Satya KYC checks Indian identity documents for tampering with OCR, image forensics and QR cross-validation.",
};

// Runs before first paint, so a saved light theme does not flash dark.
const RESTORE_THEME = `try{if(localStorage.getItem("satya_theme")==="light")document.documentElement.dataset.theme="light"}catch{}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: RESTORE_THEME }} />
      </head>
      <body className={`${inter.className} min-h-screen antialiased selection:bg-orange-200`}>
        <MotionConfig reducedMotion="user">
          <LanguageProvider>{children}</LanguageProvider>
        </MotionConfig>
      </body>
    </html>
  );
}

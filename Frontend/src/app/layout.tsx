import type { Metadata } from "next";
import { Poppins, Inter, Familjen_Grotesk, Gantari } from "next/font/google";
import RouteProgressBar from "@/components/ui/RouteProgressBar";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-poppins",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const familjenGrotesk = Familjen_Grotesk({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-familjen-grotesk",
  display: "swap",
});

const gantari = Gantari({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-gantari",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Adviser Portal | Sign In",
  description: "Enter your login details to access the Adviser portal.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${poppins.variable} ${inter.variable} ${familjenGrotesk.variable} ${gantari.variable}`}>
      <body className={`${poppins.className} min-h-screen bg-slate-900 font-sans`}>
        <RouteProgressBar />
        {children}
      </body>
    </html>
  );
}

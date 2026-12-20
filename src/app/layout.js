import { Geist, Geist_Mono, Lilita_One } from "next/font/google";
import "./globals.css";
import Link from "next/link";
import { getCurrentUser } from '@/app/lib/auth';
import HeaderNavigation from "./components/header-navigation";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "TutoringSite",
  description: "Find qualified tutors by subject, connect with online educators, and choose the right support to learn with confidence.",
};
const lilita = Lilita_One({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-lilita-one",
});

export default async function RootLayout({ children }) {
  const user = await getCurrentUser();
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} relative antialiased`}
      >
        <header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 pb-4 pt-8 lg:py-4 lg:pr-36">
            <Link
              href="/"
              className="text-2xl font-semibold tracking-tight text-slate-900"
            >
              TutoringSite
            </Link>

            <HeaderNavigation userType={user?.type ?? null} />
          </div>
          <p className="absolute right-6 top-2 max-w-[45vw] truncate text-right text-xl font-bold text-slate-700 lg:top-1/2 lg:-translate-y-1/2">
            Hello {user?.first_name || 'there'}
          </p>
        </header>
        <main className="flex flex-col items-center">
          {children}
        </main>
      </body>
    </html>
  );
}

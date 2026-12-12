import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Blink · 나의 눈 케어 루틴",
  description: "눈 스트레칭, 시력 체크, 시선 게임과 활동 기록.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}


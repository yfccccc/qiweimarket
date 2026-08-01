import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MarketClaw Core",
  description: "清爽重构版客户作战闭环"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import { SessionActions } from "@/components/session-actions";
import "./globals.css";

export const metadata: Metadata = { title: "MarketClaw 客户作战台", description: "客户上下文、参谋分析、回复草稿、资料推荐和作战记录闭环" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body><SessionActions />{children}</body></html>;
}

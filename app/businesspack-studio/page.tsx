import Link from "next/link";
import { requireApplicationIdentity } from "@/lib/auth-mode";
import { getStudioState, StudioCommandError } from "@/lib/arena/businesspack-studio-service";
import { BusinessPackStudio } from "@/components/businesspack-studio";
import styles from "./studio.module.css";

export const dynamic = "force-dynamic";

export default async function BusinessPackStudioPage({ searchParams }: { searchParams?: Promise<{ projectId?: string }> }) {
  const query = await searchParams;
  const identity = await requireApplicationIdentity();
  if (identity.role !== "admin") {
    return <main className={styles.shell}>
      <section className={styles.accessCard}>
        <p className={styles.eyebrow}>BusinessPack Studio</p>
        <h1>当前账号无访问权限</h1>
        <p>此页面仅允许企业管理员访问，请切换到管理员账号。</p>
        <Link href="/login">切换测试身份</Link>
      </section>
    </main>;
  }
  try {
    return <BusinessPackStudio initialState={await getStudioState(identity, query?.projectId)} />;
  } catch (error) {
    const message = error instanceof StudioCommandError ? error.message : "Studio 状态读取失败。";
    return <main className={styles.shell}>
      <section className={styles.accessCard} data-studio-context="blocked">
        <p className={styles.eyebrow}>BusinessPack Studio</p>
        <h1>Project Context 已阻断</h1>
        <p>{message}</p>
        <Link href="/businesspack-studio">返回 Project 选择</Link>
      </section>
    </main>;
  }
}

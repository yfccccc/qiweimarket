"use client";

import type { CustomerWeaponOption } from "./types";
import styles from "./customer-operations.module.css";

const TYPE_LABELS: Record<string, string> = {
  product_weapon: "产品资料",
  case_weapon: "案例资料",
  knowledge_weapon: "企业知识",
  script_weapon: "销售话术",
  solution_weapon: "解决方案资料",
  objection_handling: "销售话术",
  progress_action: "解决方案资料",
  enterprise_knowledge: "企业知识"
};

function typeLabel(category: string) {
  return TYPE_LABELS[category] || category || "销售资料";
}

function orderedWeapons(weapons: CustomerWeaponOption[], currentStageId: string) {
  return [...weapons].sort((left, right) => {
    const leftMatch = left.relatedStageId === currentStageId ? 1 : 0;
    const rightMatch = right.relatedStageId === currentStageId ? 1 : 0;
    return rightMatch - leftMatch || left.title.localeCompare(right.title, "zh-CN");
  });
}

export function CustomerWeaponLibrary({ weapons, currentStageId }: {
  weapons: CustomerWeaponOption[];
  currentStageId: string;
}) {
  const ordered = orderedWeapons(weapons, currentStageId);
  const matched = ordered.filter(weapon => weapon.relatedStageId === currentStageId).length;
  return <section className={styles.weaponSection} aria-labelledby="customer-weapons-heading">
    <div className={styles.heading}>
      <div><p className={styles.muted}>推进武器 · 人工选择</p><h3 id="customer-weapons-heading">这个阶段可以怎么推进</h3></div>
      <span className={styles.weaponCount}>{matched ? `${matched} 项匹配当前阶段` : `${ordered.length} 项可查看`}</span>
    </div>
    <p className={styles.muted}>按当前客户阶段优先排列；销售确认后使用，不会自动推荐或发送。</p>
    {ordered.length ? <div className={styles.weaponGrid}>{ordered.map(weapon => <details className={styles.weaponCard} key={weapon.id}>
      <summary><span><small>{typeLabel(weapon.category)}{weapon.relatedStageId === currentStageId ? " · 当前阶段" : weapon.applicableStage ? ` · ${weapon.applicableStage}` : ""}</small><strong>{weapon.title}</strong><span>{weapon.useScenario || weapon.description || "结合客户情况人工判断使用"}</span></span></summary>
      <div className={styles.weaponDetails}>
        <p><b>解决问题：</b>{weapon.description || "尚未配置资料内容"}</p>
        <p><b>适用客户：</b>{weapon.audience || "由销售结合客户判断"}</p>
        <p><b>配套话术：</b>{weapon.script || (weapon.sourceAssetId ? "来源资料需在武器库显式复制后使用" : "尚未配置话术")}</p>
        <p><b>下一步动作：</b>{weapon.nextAction || "尚未配置"}</p>
        <p><b>关联企业知识：</b>{weapon.knowledgeReference || "尚未关联"}</p>
        {weapon.url ? <a className="secondary-action" href={weapon.url} target="_blank" rel="noreferrer">打开内容入口</a> : null}
      </div>
    </details>)}</div> : <p className={styles.emptyState}>当前企业尚无可用武器；请由企业管理员在经营配置中维护。</p>}
  </section>;
}

export function CustomerWeaponSelector({ weapons, currentStageId }: {
  weapons: CustomerWeaponOption[];
  currentStageId: string;
}) {
  const selectable = orderedWeapons(weapons.filter(weapon => weapon.selectable), currentStageId);
  return <fieldset className={styles.weaponSelector}>
    <legend>本次跟进使用的武器</legend>
    <p className={styles.muted}>仅记录销售人工确认使用的资料；不会自动推荐、复制或发送。</p>
    {selectable.length ? <div className={styles.weaponChoices}>{selectable.map(weapon => <label className={styles.weaponChoice} key={weapon.id}>
      <input type="checkbox" name="arsenalIds" value={weapon.id} />
      <span><strong>{weapon.title}</strong><small>{typeLabel(weapon.category)}{weapon.relatedStageId === currentStageId ? " · 当前阶段" : weapon.applicableStage ? ` · ${weapon.applicableStage}` : ""}</small><span>{weapon.useScenario || weapon.description || "销售确认后引用"}</span></span>
    </label>)}</div> : <p className={styles.emptyState}>当前没有可记录使用的企业武器。</p>}
  </fieldset>;
}

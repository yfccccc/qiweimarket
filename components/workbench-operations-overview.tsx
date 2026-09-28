import type { BattleRecord, Customer } from "@/lib/types";

function readableDate(value: string) {
  if (!value) return "待安排";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "待安排";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

function visibleAction(value: string) {
  return value.replace(/\\?analysis-session:[a-z0-9-]+/gi, "").replace(/[；;]\s*$/, "").trim();
}

function followUpTone(value: string) {
  if (!value) return "unscheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "unscheduled";
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  return date.getTime() <= endOfToday.getTime() ? "due" : "planned";
}

function priorityCustomers(customers: Customer[]) {
  return [...customers].sort((left, right) => {
    const leftTime = left.nextFollowUpAt ? new Date(left.nextFollowUpAt).getTime() : Number.POSITIVE_INFINITY;
    const rightTime = right.nextFollowUpAt ? new Date(right.nextFollowUpAt).getTime() : Number.POSITIVE_INFINITY;
    return leftTime - rightTime || left.name.localeCompare(right.name, "zh-CN");
  });
}

function recentRecords(records: BattleRecord[]) {
  return [...records]
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, 4);
}

export function WorkbenchOperationsOverview({
  enterpriseName,
  businessPackId,
  customers,
  records,
  onSelectCustomer
}: {
  enterpriseName: string;
  businessPackId: string;
  customers: Customer[];
  records: BattleRecord[];
  onSelectCustomer: (customerId: string) => void;
}) {
  const priorities = priorityCustomers(customers);
  const activity = recentRecords(records);
  const dueCount = priorities.filter(customer => followUpTone(customer.nextFollowUpAt) === "due").length;
  const customerById = new Map(customers.map(customer => [customer.id, customer]));
  const primary = priorities[0];
  const customerHref = (path: string, customer: Customer) => `${path}?businessPackId=${encodeURIComponent(customer.businessPackId || businessPackId)}&customerId=${encodeURIComponent(customer.id)}`;

  return <section className="operations-overview" aria-labelledby="operations-overview-title">
    <header className="operations-overview-header">
      <div>
        <p className="eyebrow">企业经营工作台</p>
        <h1 id="operations-overview-title">今天先推进最重要的客户</h1>
        <p>{enterpriseName} · 按已设置的跟进时间、客户阶段和下一步动作组织当前工作。</p>
      </div>
      <a className="primary-action" href="/customers/new">新增客户</a>
    </header>

    <section className="operations-focus" aria-labelledby="operations-focus-title">
      <div className="operations-focus-heading">
        <div><small>今日经营重点</small><h2 id="operations-focus-title">{dueCount ? `${dueCount} 位客户需要优先处理` : "按计划持续推进客户"}</h2></div>
        <span>{customers.length} 位客户</span>
      </div>
      {priorities.length ? <div className="operations-customer-list">
        {priorities.slice(0, 6).map(customer => {
          const tone = followUpTone(customer.nextFollowUpAt);
          return <article className="operations-customer-row" key={customer.id}>
            <div className="operations-customer-name">
              <strong>{customer.name}</strong>
              <span>{customer.stageLabel || "阶段待确认"}</span>
            </div>
            <div className="operations-customer-next">
              <small>下一步</small>
              <p>{customer.nextAction || "待明确下一步动作"}</p>
            </div>
            <div className={`operations-followup-time ${tone}`}>
              <small>{tone === "due" ? "待办提醒" : tone === "planned" ? "计划跟进" : "跟进时间"}</small>
              <time>{readableDate(customer.nextFollowUpAt)}</time>
            </div>
            <button className="secondary-action" type="button" onClick={() => onSelectCustomer(customer.id)}>进入客户</button>
          </article>;
        })}
      </div> : <div className="operations-empty">
        <h2>从第一位客户开始经营</h2>
        <p>建立客户档案后，这里会按下一步动作和跟进时间组织日常工作。</p>
        <a className="primary-action" href="/customers/new">添加第一个客户</a>
      </div>}
    </section>

    <div className="operations-secondary-grid">
      <section className="operations-activity" aria-labelledby="operations-activity-title">
        <div className="operations-section-heading"><div><small>最近经营进展</small><h2 id="operations-activity-title">正式跟进记录</h2></div></div>
        {activity.length ? <ol>
          {activity.map(record => {
            const customer = customerById.get(record.customerId);
            return <li key={record.id}>
              <time>{readableDate(record.createdAt)}</time>
              <div><strong>{customer?.name || "客户"}</strong><p>{visibleAction(record.actionTaken) || record.originalCommunication || "已完成一次正式跟进"}</p><small>下一步：{record.nextAction || "待确认"}</small></div>
            </li>;
          })}
        </ol> : <p className="empty-hint">还没有正式跟进记录。进入客户后记录第一项经营进展。</p>}
      </section>

      <aside className="operations-shortcuts" aria-labelledby="operations-shortcuts-title">
        <div className="operations-section-heading"><div><small>快捷入口</small><h2 id="operations-shortcuts-title">继续当前工作</h2></div></div>
        <div>
          {primary ? <>
            <a href={customerHref("/wecom-sidebar/action-log", primary)}><strong>记录跟进</strong><span>{primary.name}</span></a>
            <a href={customerHref("/wecom-sidebar/arsenal", primary)}><strong>查找武器</strong><span>结合当前阶段使用</span></a>
          </> : null}
          <a href="/customers/new"><strong>新增客户</strong><span>建立新的客户档案</span></a>
        </div>
      </aside>
    </div>
  </section>;
}

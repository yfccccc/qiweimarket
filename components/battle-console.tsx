"use client";

import { useMemo, useState } from "react";
import type { AdvisorAnalysis, BattleState } from "@/lib/types";

export function BattleConsole({ initialState }: { initialState: BattleState }) {
  const [state, setState] = useState(initialState);
  const [customerId, setCustomerId] = useState(initialState.customers[0]?.id ?? "");
  const customer = state.customers.find(item => item.id === customerId) ?? state.customers[0];
  const [communication, setCommunication] = useState(customer?.lastCommunication ?? "");
  const [analysis, setAnalysis] = useState<AdvisorAnalysis | null>(null);
  const [finalReply, setFinalReply] = useState("");
  const [message, setMessage] = useState("");

  const recommendedArsenal = useMemo(() => {
    const ids = analysis?.recommendedArsenalIds ?? [];
    return state.arsenal.filter(item => ids.includes(item.id));
  }, [analysis, state.arsenal]);

  async function runAnalysis() {
    const response = await fetch("/api/battle/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customerId: customer.id, communication })
    });
    const payload = await response.json();
    setAnalysis(payload.analysis);
    setFinalReply(payload.analysis.recommendedReply);
    setMessage("参谋部已生成建议，发送前请人工确认。");
  }

  async function copyReply() {
    await navigator.clipboard.writeText(finalReply);
    setMessage("建议回复已复制。");
  }

  async function saveRecord() {
    const response = await fetch("/api/battle/record", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerId: customer.id,
        originalCommunication: communication,
        finalReply,
        arsenalIds: recommendedArsenal.map(item => item.id),
        nextAction: analysis?.recommendedAction || customer.nextAction,
        followUpAt: customer.nextFollowUpAt
      })
    });
    const payload = await response.json();
    setState(previous => ({
      ...previous,
      records: [payload.record, ...previous.records],
      customers: previous.customers.map(item =>
        item.id === customer.id
          ? { ...item, lastCommunication: communication, nextAction: payload.record.nextAction }
          : item
      )
    }));
    setMessage("作战记录已保存，客户沙盘已同步。");
  }

  return (
    <main className="shell">
      <section className="hero">
        <p>MarketClaw Core / 清爽重构</p>
        <h1>客户作战台</h1>
        <p>识别客户、生成判断、复制回复、推荐资料、保存记录、同步沙盘。</p>
      </section>

      <div className="grid">
        <aside className="side">
          <label>当前客户</label>
          <select value={customer.id} onChange={(event: { target: { value: string } }) => {
            const next = state.customers.find(item => item.id === event.target.value);
            if (!next) return;
            setCustomerId(next.id);
            setCommunication(next.lastCommunication);
            setAnalysis(null);
            setFinalReply("");
          }}>
            {state.customers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <div className="nav" style={{ marginTop: 16 }}>
            <a className="active" href="/wecom-sidebar/customer-sandbox">客户沙盘</a>
            <a href="/wecom-sidebar/advisor">参谋部</a>
            <a href="/wecom-sidebar/arsenal">武器库</a>
            <a href="/wecom-sidebar/action-log">作战记录</a>
            <a href="/wecom-sidebar/cnas-sales">CNAS业务包</a>
            <a className="secondary" href="/admin">简单后台</a>
          </div>
        </aside>

        <section className="panel stack">
          {message ? <div className="card">{message}</div> : null}
          <div className="cards">
            <div className="card"><strong>客户</strong><p>{customer.name} / {customer.contact}</p></div>
            <div className="card"><strong>核心需求</strong><p>{customer.coreNeed}</p></div>
            <div className="card"><strong>主要障碍</strong><p>{customer.obstacle}</p></div>
            <div className="card"><strong>下一步</strong><p>{customer.nextAction}</p></div>
          </div>

          <label>
            沟通内容
            <textarea value={communication} onChange={(event: { target: { value: string } }) => setCommunication(event.target.value)} />
          </label>
          <button className="primary" onClick={runAnalysis}>生成参谋建议</button>

          {analysis ? (
            <div className="stack">
              <div className="card">
                <strong>参谋部判断</strong>
                <p>{analysis.realNeed}</p>
                <p>{analysis.strategy}</p>
                {analysis.risks.map(item => <span className="badge" key={item}>{item}</span>)}
              </div>
              <label>
                建议回复
                <textarea value={finalReply} onChange={(event: { target: { value: string } }) => setFinalReply(event.target.value)} />
              </label>
              <button className="secondary" onClick={copyReply}>一键复制回复</button>
              <div className="cards">
                {recommendedArsenal.map(item => (
                  <div className="card" key={item.id}>
                    <strong>{item.title}</strong>
                    <p>{item.description}</p>
                    <small>{item.script}</small>
                  </div>
                ))}
              </div>
              <button className="primary" onClick={saveRecord}>确认并保存作战记录</button>
            </div>
          ) : null}

          <div className="card">
            <strong>已保存作战记录</strong>
            {state.records.length ? state.records.map(item => <p key={item.id}>{item.createdAt} / {item.finalReply}</p>) : <p>暂无记录</p>}
          </div>
        </section>
      </div>
    </main>
  );
}

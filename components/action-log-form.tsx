"use client";
import { useState } from "react";

export function ActionLogForm() {
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  async function save() {
    const response = await fetch("/api/battle/record", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId: "lead-001", originalCommunication: text, finalReply: text, nextAction: "CNAS-LOCAL-RESTART-ACCEPTANCE", followUpAt: "" }) });
    setMessage(response.ok ? "已保存" : "保存失败");
  }
  return <section className="panel stack"><label>新增作战记录<textarea value={text} onChange={event => setText(event.target.value)} /></label><button className="primary" disabled={!text} onClick={save}>保存</button>{message ? <p>{message}</p> : null}</section>;
}

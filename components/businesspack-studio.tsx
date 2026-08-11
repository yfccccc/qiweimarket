"use client";

import { useMemo, useState } from "react";
import type { StudioState } from "@/lib/arena/studio-contract";
import styles from "@/app/businesspack-studio/studio.module.css";

const shortHash = (value?: string | null) => value ? `${value.slice(0, 10)}…${value.slice(-6)}` : "—";
const releaseLabel = (number: number) => number === 0 ? "R0 / V1 Baseline" : `R${number}`;

export function BusinessPackStudio({ initialState }: { initialState: StudioState }) {
  const [state, setState] = useState(initialState);
  const [selectedKnowledge, setSelectedKnowledge] = useState<string[]>([]);
  const [candidateName, setCandidateName] = useState("原配精材销售助手 Candidate");
  const [reviewNote, setReviewNote] = useState("");
  const [authoringNewRevision, setAuthoringNewRevision] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const project = state.project;

  async function command(name: string, payload: Record<string, unknown>, success: string) {
    setBusy(name); setMessage(null); setError(null);
    try {
      const response = await fetch("/api/businesspack-studio", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: name, ...payload })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "操作失败");
      setState(result); setMessage(success);
      if (name === "create_candidate") setAuthoringNewRevision(false);
      if (name === "initialize_local_project") window.history.replaceState(null, "", `/businesspack-studio?projectId=${encodeURIComponent(result.project.id)}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "操作失败");
    } finally { setBusy(null); }
  }

  const unpublishedRelease = useMemo(
    () => project?.releases.find(item => !item.active && item.releaseKind === "arena"), [project]
  );

  return <main className={styles.shell} data-testid="businesspack-studio">
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>MarketClaw</p><h1>BusinessPack Studio</h1><p>构建、测试、审核与发布 BusinessPack。Production 的每次变化都需要单独确认。</p></div>
      <div className={styles.identity}><span>当前身份</span><strong>{state.identity.name}</strong><small>{state.identity.email} · {state.identity.role}</small></div>
    </header>

    <section className={styles.projectBar}>
      <label>当前 Project<select aria-label="当前 Project" value={project?.id ?? ""} onChange={event => { window.location.href = event.target.value ? `/businesspack-studio?projectId=${encodeURIComponent(event.target.value)}` : "/businesspack-studio"; }}><option value="">请选择 Project</option>{state.projects.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      {project ? <div className={styles.projectFacts} data-project-id={project.id}><span>BusinessPack <strong>bp-sales-sample</strong></span><span>Production <strong>{project.production ? releaseLabel(project.production.releaseNumber) : "未设置"}</strong></span><span>Candidate <strong>{project.candidate ? `R${project.candidate.revision}` : "未创建"}</strong></span><span>Pointer Revision <strong>{project.pointerRevision}</strong></span></div> : null}
    </section>
    {message ? <p className={styles.success} role="status">{message}</p> : null}
    {error ? <p className={styles.error} role="alert">{error}</p> : null}

    {!project ? <section className={styles.empty}>
      <h2>选择一个 Project 开始</h2><p>URL 中的 projectId 只是请求上下文；服务器会验证企业归属，不会自动回退。</p>
      {!state.projects.length ? <><p>当前没有 Project。本地 test 环境可由管理员显式创建一个受控验收 Project。</p><button disabled={Boolean(busy)} onClick={() => void command("initialize_local_project", {}, "本地验收 Project 已初始化。")}>初始化本地测试 Project</button></> : null}
    </section> : <>
      <aside className={styles.nextStep}><strong>{project.nextStep}</strong><span>当前 Project：{project.name}</span></aside>

      <Stage number="1" title="Candidate 与 Knowledge" description="选择受控只读文件后创建一个锁定 Snapshot。已有 Candidate 不会被就地改写。" badge={project.candidate ? `R${project.candidate.revision}` : "NOT_CREATED"}>
        {project.candidate ? <><div className={styles.summaryGrid}><div><small>Candidate</small><strong data-testid="candidate-id">{project.candidate.id}</strong></div><div><small>状态</small><strong>{project.candidate.lifecycle} · enabled={String(project.candidate.enabled)}</strong></div><div><small>Production 变化</small><strong>无</strong></div></div><button className={styles.secondary} disabled={Boolean(busy)} onClick={() => setAuthoringNewRevision(value => !value)}>{authoringNewRevision ? "取消新修订" : "创建新 Candidate 修订"}</button></> : null}
        {!project.candidate || authoringNewRevision ? <>
          {state.knowledgeWarning ? <p className={styles.warning}>{state.knowledgeWarning}</p> : null}
          <div className={styles.knowledgeList} data-testid="knowledge-picker">
            {state.knowledgePicker.map(item => <label className={styles.knowledgeRow} key={item.storageRef}><input type="checkbox" checked={selectedKnowledge.includes(item.storageRef)} onChange={event => setSelectedKnowledge(current => event.target.checked ? [...current, item.storageRef] : current.filter(ref => ref !== item.storageRef))} /><span><strong>{item.fileName}</strong><small>{item.storageRef} · {item.type.toUpperCase()} · {item.fileSizeBytes} bytes · {shortHash(item.contentHash)}</small><em>{item.preview.slice(0, 130)}</em></span></label>)}
            {!state.knowledgePicker.length ? <p>受控目录中没有可用的 MD/TXT 文件。</p> : null}
          </div>
          <label>Candidate 名称<input value={candidateName} onChange={event => setCandidateName(event.target.value)} /></label>
          <button disabled={Boolean(busy) || !selectedKnowledge.length} onClick={() => void command("create_candidate", { projectId: project.id, name: candidateName, knowledgeRefs: selectedKnowledge }, "Candidate 已创建；当前 Production 未发生变化。")}>创建 Candidate 与 Snapshot</button>
        </> : null}
        {project.candidate?.knowledge.length && !authoringNewRevision ? <div className={styles.included}><h3>已纳入的知识（只读）</h3>{project.candidate.knowledge.map(item => <details key={item.storageRef}><summary>{item.fileName} · {shortHash(item.contentHash)}</summary><pre>{item.preview}</pre></details>)}</div> : null}
      </Stage>

      <Stage number="2" title="Snapshot" description="行为、知识清单与 Production binding 的 canonical 快照。" badge={project.candidate?.snapshotState ?? "NOT_CREATED"} passed={project.candidate?.snapshotState === "CURRENT"}>
        <div className={styles.hashLine}><span>Snapshot Hash</span><code data-testid="snapshot-hash">{shortHash(project.candidate?.snapshotHash)}</code></div><p className={styles.muted}>时间戳不会进入行为 hash；当前页面不允许编辑不可变 Candidate。</p>
      </Stage>

      <Stage number="3" title="Arena" description="固定运行 10 个 synthetic cases，不读取或创建真实 Customer。" badge={project.arena ? `${project.arena.passCount} / 10 PASS` : "NOT_RUN"} passed={project.arena?.hardGateStatus === "PASS"}>
        <button disabled={Boolean(busy) || !project.candidate || project.candidate.snapshotState !== "CURRENT"} onClick={() => project.candidate && void command("run_arena", { projectId: project.id, candidateId: project.candidate.id }, "Arena 已完成，结果来自可信确定性执行器。")}>运行 10-case Arena</button>
        {project.arena ? <div className={styles.caseList} data-testid="arena-cases">{project.arena.cases.map(item => <details key={item.id} data-case-status={item.status}><summary><strong>{item.stableKey}</strong><span>{item.status}</span><small>{item.observedIntents.join("、") || "未识别意图"}</small></summary><div className={styles.caseDetails}><p><b>输入：</b>{item.input}</p><p><b>预期：</b>{item.expectedIntents.join("、")}</p><p><b>实际：</b>{item.generatedReply}</p><p><b>Result Identity：</b><code>{shortHash(item.resultIdentity)}</code></p>{item.failureReasons.length ? <p><b>失败原因：</b>{item.failureReasons.join("、")}</p> : null}</div></details>)}</div> : null}
      </Stage>

      <Stage number="4" title="发布门槛" description="页面只展示服务器重新计算并校验的 Trusted GateReport。" badge={project.arena?.gateReport?.allPassed ? "ALL PASS" : project.arena ? "BLOCKED" : "WAITING"} passed={project.arena?.gateReport?.allPassed}>
        {project.arena?.gateError ? <p className={styles.error}>{project.arena.gateError}</p> : null}
        {project.arena?.gateReport ? <><div className={styles.gates} data-testid="trusted-gates">{project.arena.gateReport.gates.map(gate => <div key={gate.key}><span>{gate.key}</span><strong>{gate.status}</strong></div>)}</div><div className={styles.hashLine}><span>GateReport Hash</span><code>{shortHash(project.arena.gateReport.reportHash)}</code></div></> : <p className={styles.muted}>运行 Arena 后显示可信门槛结果。</p>}
      </Stage>

      <Stage number="5" title="人工审核" description="Reviewer 由服务器端当前认证身份写入，浏览器不能指定或伪造。" badge={project.review.state} passed={project.review.state === "APPROVED"}>
        {project.review.state === "NOT_REVIEWED" && project.arena?.gateReport?.allPassed ? <><label>审核说明<textarea rows={3} value={reviewNote} onChange={event => setReviewNote(event.target.value)} placeholder="记录为什么批准或拒绝" /></label><div className={styles.actions}><button className={styles.secondary} disabled={Boolean(busy) || !reviewNote.trim()} onClick={() => project.candidate && project.arena && void command("submit_review", { projectId: project.id, candidateId: project.candidate.id, candidateSnapshotHash: project.candidate.snapshotHash, arenaRunId: project.arena.runId, decision: "REJECT", note: reviewNote }, "审核已记录为 REJECT。")}>REJECT</button><button disabled={Boolean(busy) || !reviewNote.trim()} onClick={() => project.candidate && project.arena && void command("submit_review", { projectId: project.id, candidateId: project.candidate.id, candidateSnapshotHash: project.candidate.snapshotHash, arenaRunId: project.arena.runId, decision: "APPROVE", note: reviewNote }, "审核已记录为 APPROVE。")}>APPROVE</button></div></> : <div className={styles.reviewEvidence}><span>Reviewer</span><strong>{project.review.reviewer ?? "—"}</strong><span>Note</span><strong>{project.review.note ?? "—"}</strong><span>Time</span><strong>{project.review.reviewedAt ?? "—"}</strong></div>}
      </Stage>

      <Stage number="6" title="Release" description="Publish 创建不可变 Release，但不会自动切换 Production。" badge={unpublishedRelease ? "PUBLISHED / NOT ACTIVE" : "READY CHECK"}>
        <button disabled={Boolean(busy) || !project.publishEligible} onClick={() => {
          if (!project.candidate || !project.arena) return;
          if (window.confirm(`确认发布不可变 Release？\nProject：${project.name}\nCandidate：${project.candidate.id}\nSnapshot：${project.candidate.snapshotHash}\nArena：10/10 PASS\nReview：APPROVED\n当前 Production：${project.production ? releaseLabel(project.production.releaseNumber) : "未设置"}\n\n发布不会自动上线。`)) void command("publish_release", { projectId: project.id, candidateId: project.candidate.id, arenaRunId: project.arena.runId }, "Release 已发布，但尚未上线；Production 未发生变化。");
        }}>发布 Release</button>
        {!project.publishEligible ? <p className={styles.muted}>只有当前 Snapshot、Arena Gate 与 APPROVE 审核全部匹配时才能发布。</p> : null}
      </Stage>

      <Stage number="7" title="Production 与版本历史" description="上线和回退只移动 Project pointer；历史 Release 与证据保持不变。" badge={project.production ? releaseLabel(project.production.releaseNumber) : "NONE"}>
        <div className={styles.releaseList} data-testid="release-history">{project.releases.map(release => <article key={release.id} data-release-active={String(release.active)}><div><strong>{releaseLabel(release.releaseNumber)} · {release.displayName}</strong><small>{release.active ? "正在运行" : "不可变历史版本"} · {shortHash(release.snapshotHash)} · {release.publishedAt}</small></div>
          {!release.active && release.releaseKind === "arena" && (!project.production || release.releaseNumber > project.production.releaseNumber) ? <button disabled={Boolean(busy)} onClick={() => { if (window.confirm(`当前 Production：${project.production ? releaseLabel(project.production.releaseNumber) : "未设置"}\n准备上线：${releaseLabel(release.releaseNumber)}\n\n确认切换 Production？`)) void command("activate_release", { projectId: project.id, releaseId: release.id, expectedPointerRevision: project.pointerRevision, reason: `Studio 显式上线 ${releaseLabel(release.releaseNumber)}` }, `${releaseLabel(release.releaseNumber)} 已上线。`); }}>上线此 Release</button> : null}
          {!release.active && project.production && release.releaseNumber < project.production.releaseNumber ? <button className={styles.secondary} disabled={Boolean(busy)} onClick={() => { if (window.confirm(`确认回退到 ${releaseLabel(release.releaseNumber)}？\n回退只切换 Production pointer，不会删除较新 Release 或历史证据。`)) void command("rollback_release", { projectId: project.id, releaseId: release.id, expectedPointerRevision: project.pointerRevision, reason: `Studio 显式回退到 ${releaseLabel(release.releaseNumber)}` }, `Production 已回退到 ${releaseLabel(release.releaseNumber)}；较新 Release 仍完整保留。`); }}>回退到此版本</button> : null}
        </article>)}</div>
      </Stage>
    </>}
  </main>;
}

function Stage({ number, title, description, badge, passed, children }: { number: string; title: string; description: string; badge: string; passed?: boolean; children: React.ReactNode }) {
  return <section className={styles.stage} data-stage={title}><div className={styles.stageNumber}>{number}</div><div className={styles.stageBody}><div className={styles.stageHeading}><div><h2>{title}</h2><p>{description}</p></div><span className={`${styles.badge} ${passed ? styles.pass : ""}`}>{badge}</span></div>{children}</div></section>;
}

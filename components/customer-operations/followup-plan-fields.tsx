"use client";

import type { FollowupPlanMode } from "@/lib/followup-confirmation";

type PlanFields = {
  mode: FollowupPlanMode;
  nextAction: string;
  followUpAt: string;
  currentAction?: string;
  currentTime?: string | null;
  maxLength?: number;
  onModeChange: (mode: FollowupPlanMode) => void;
  onActionChange: (value: string) => void;
  onTimeChange: (value: string) => void;
};

function localDateTime(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(+date)) return "";
  return new Date(+date - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function FollowupPlanFields({ mode, nextAction, followUpAt, currentAction, currentTime, maxLength = 2000, onModeChange, onActionChange, onTimeChange }: PlanFields) {
  return <>
    <label>下次跟进计划<select value={mode} onChange={event => onModeChange(event.target.value as FollowupPlanMode)}>
      <option value="keep">保留现有计划</option>
      <option value="update">更新计划</option>
      <option value="cancel">取消现有计划</option>
    </select></label>
    {mode === "keep" && <p>{currentAction || currentTime ? `当前计划：${[currentAction, currentTime && localDateTime(currentTime).replace("T", " ")].filter(Boolean).join(" · ")}` : "当前没有已安排的计划。"}</p>}
    {mode === "update" && <>
      <label>下一步动作<textarea required rows={2} maxLength={maxLength} value={nextAction} onChange={event => onActionChange(event.target.value)} /></label>
      <label>下次跟进时间<input type="datetime-local" value={localDateTime(followUpAt)} onChange={event => onTimeChange(event.target.value ? new Date(event.target.value).toISOString() : "")} /></label>
      {!followUpAt && <p>时间留空时，此动作将显示为待安排。</p>}
    </>}
    {mode === "cancel" && <p>保存时将清除现有下一步动作和时间。</p>}
  </>;
}

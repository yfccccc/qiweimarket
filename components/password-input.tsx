"use client";

import { useId, useState, type InputHTMLAttributes } from "react";
import styles from "./password-input.module.css";

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string };

export function PasswordInput({ label, id, disabled, ...props }: PasswordInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);
  const toggleLabel = `${visible ? "隐藏" : "显示"}${label}`;

  return <div className={styles.field}>
    <label htmlFor={inputId}>{label}</label>
    <div className={styles.control}>
      <input {...props} id={inputId} disabled={disabled} type={visible ? "text" : "password"} />
      <button className={styles.toggle} type="button" disabled={disabled}
        aria-label={toggleLabel} title={toggleLabel} aria-controls={inputId} aria-pressed={visible}
        onClick={() => setVisible(value => !value)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visible ? <path d="m3 3 18 18" /> : null}
        </svg>
      </button>
    </div>
  </div>;
}

import React, { useRef, useEffect } from "react";
export function Sheet({ title, onClose, children, open, busy }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    if (open) {
      el.showModal();
      el.scrollTop = 0;
      el.querySelector("button")?.focus();
    } else el.close();
  }, [open, title]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button disabled={busy} aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Field({ label, note, multiline, onChange, ...props }) {
  const Control = multiline ? "textarea" : "input";
  return (
    <label>
      {label}
      <Control onChange={(e) => onChange(e.target.value)} {...props} />
      {note && <small>{note}</small>}
    </label>
  );
}
export function Select({ label, options, value, onChange }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value ?? o} value={o.value ?? o}>
            {o.label ?? o}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Button({ onPress, kind, children, ...props }) {
  return (
    <button className={"action " + (kind || "")} onClick={onPress} {...props}>
      {children}
    </button>
  );
}

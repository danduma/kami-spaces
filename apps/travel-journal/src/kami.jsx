// What this app and Kami do together. The same file is in every app with a React page.
import React, { useEffect, useId, useRef, useState } from "react";
import { app } from "@kami/apps";
export { app };

/** The language of Kami, until the owner chooses another one in the app. */
export const language = () =>
  app?.environment.language.startsWith("zh") ? "zh-CN" : "en";

/** The title in Kami's bar, and the language of the page. */
export function useTitle(title, lang) {
  useEffect(() => {
    document.title = title;
    document.documentElement.lang = lang;
    app.ui.setTitle(title);
  }, [title, lang]);
}

/** Kami's back button, while there is something to go back from. Null on the first screen. */
export function useBack(handler) {
  const latest = useRef(handler),
    on = !!handler;
  latest.current = handler;
  useEffect(() => {
    if (on)
      return app.ui.onBack(() => {
        latest.current?.();
        return true;
      });
  }, [on]);
}

/** The line under the icon of the app. */
export function useTile(text) {
  useEffect(() => {
    if (text != null) app.tile.set(text.slice(0, 40)).catch(() => {});
  }, [text]);
}

/** One of several, with a list of its own. `options` are `{value, label}`. */
export function Choice({ label, options, value, onChange, disabled, placeholder }) {
  const id = useId(),
    box = useRef(null),
    list = useRef(null),
    typed = useRef({ text: "", at: 0 }),
    [open, setOpen] = useState(false),
    [at, setAt] = useState(0);
  const chosen = options.findIndex((o) => o.value === value);
  useEffect(() => {
    if (!open) return;
    list.current.children[at]?.scrollIntoView({ block: "nearest" });
  }, [open, at]);
  useEffect(() => {
    if (!open) return;
    const outside = (e) => {
      if (!box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const show = () => {
    setAt(Math.max(0, chosen));
    setOpen(true);
  };
  const choose = (n) => {
    setOpen(false);
    if (options[n] && options[n].value !== value) onChange(options[n].value);
  };
  const press = (e) => {
    const last = options.length - 1,
      to = {
        ArrowDown: Math.min(last, at + 1),
        ArrowUp: Math.max(0, at - 1),
        Home: 0,
        End: last,
      }[e.key];
    if (e.key === "Escape" && open) {
      // Only the list closes, and not the panel around it.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (to !== undefined) {
      e.preventDefault();
      if (open) setAt(to);
      else show();
    } else if (open && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      choose(at);
    } else if (open && e.key === "Tab") setOpen(false);
    else if (e.key.length === 1 && e.key !== " " && !e.metaKey && !e.ctrlKey) {
      const now = Date.now(),
        text = (now - typed.current.at < 700 ? typed.current.text : "") + e.key;
      typed.current = { text, at: now };
      const found = options.findIndex((o) =>
        o.label.toLocaleLowerCase().startsWith(text.toLocaleLowerCase()),
      );
      if (found < 0) return;
      if (!open) setOpen(true);
      setAt(found);
    }
  };
  return (
    <div className="choice" ref={box}>
      <button
        type="button"
        role="combobox"
        className="choice-button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open ? `${id}-${at}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={press}
      >
        <span>{options[chosen]?.label ?? placeholder}</span>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
      {open && (
        <ul className="choice-list" role="listbox" id={id} aria-label={label} ref={list}>
          {options.map((o, n) => (
            <li
              key={o.value}
              id={`${id}-${n}`}
              role="option"
              aria-selected={n === chosen}
              data-active={n === at || undefined}
              onPointerMove={() => setAt(n)}
              onClick={(e) => {
                // Inside a label a click would press the button again.
                e.preventDefault();
                choose(n);
              }}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

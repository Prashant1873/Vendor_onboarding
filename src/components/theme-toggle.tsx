"use client";

import { useSyncExternalStore } from "react";
import { themeStorageKey } from "@/lib/theme";

function isLight() {
  return document.documentElement.dataset.theme === "light";
}

function setTheme(light: boolean) {
  if (light) document.documentElement.dataset.theme = "light";
  else delete document.documentElement.dataset.theme;
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  function sync(event: StorageEvent) {
    if (event.storageArea === window.localStorage && (event.key === themeStorageKey || event.key === null)) {
      setTheme(event.newValue === "light");
    }
  }
  window.addEventListener("storage", sync);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", sync);
  };
}

export function ThemeToggle() {
  const light = useSyncExternalStore(subscribe, isLight, () => false);

  function toggle() {
    const nextLight = !isLight();
    setTheme(nextLight);
    try {
      window.localStorage.setItem(themeStorageKey, nextLight ? "light" : "dark");
    } catch {
      // The current page still supports theme changes when storage is blocked.
    }
  }

  return (
    <button className="theme-toggle" type="button" aria-label="Light theme" title="Light theme"
      aria-pressed={light} onClick={toggle}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none"
        stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
      </svg>
    </button>
  );
}

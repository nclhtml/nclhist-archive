import { useState, useSyncExternalStore } from "react";
import usePhoneLayout from "../../../usePhoneLayout.js";

const STORAGE_KEY = "document-generator-view";
// An A4 page does not fit below this width.
const WIDE_ENOUGH = "(min-width: 860px)";

function savedView() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "basic" ? "basic" : "page";
  } catch {
    return "page";
  }
}

function subscribe(onChange) {
  const query = window.matchMedia(WIDE_ENOUGH);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Page view unless this person last chose Basic view, or the screen is too narrow. */
export function useEditorView() {
  const [chosen, setChosen] = useState(savedView);
  const phone = usePhoneLayout();
  const wide = useSyncExternalStore(subscribe, () => window.matchMedia(WIDE_ENOUGH).matches);
  const wideEnough = wide && !phone;

  function setView(next) {
    setChosen(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The choice still applies until the page is closed.
    }
  }

  return { view: wideEnough ? chosen : "basic", setView, wideEnough };
}

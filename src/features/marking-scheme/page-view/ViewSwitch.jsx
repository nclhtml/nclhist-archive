const VIEWS = [["page", "Page view"], ["basic", "Basic view"]];

export default function ViewSwitch({ view, wideEnough, onChange }) {
  return <span className="pv-view-switch" role="group" aria-label="Editing view">
    {VIEWS.map(([id, label]) => <button key={id} type="button" aria-pressed={view === id}
      disabled={id === "page" && !wideEnough}
      title={id === "page" && !wideEnough ? "Make the window wider to use Page view" : undefined}
      onClick={() => { if (id !== view) onChange(id); }}>{label}</button>)}
  </span>;
}

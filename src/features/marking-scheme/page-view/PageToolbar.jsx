import { CheckCheck, Plus, Redo2, Undo2 } from "lucide-react";
import Popover from "./Popover.jsx";

export default function PageToolbar({
  history, groups, onInsert, tools, jumps, jump, onJump, checksOpen, onToggleChecks, viewSwitch
}) {
  const keepFocus = event => event.preventDefault();
  return <div className="pv-toolbar" role="toolbar" aria-label="Paper tools">
    <button type="button" disabled={!history.canUndo} title="Undo (Ctrl+Z)" onMouseDown={keepFocus}
      onClick={history.undo}><Undo2 size={17} aria-hidden="true" /> Undo</button>
    <button type="button" disabled={!history.canRedo} title="Redo (Ctrl+Y)" onMouseDown={keepFocus}
      onClick={history.redo}><Redo2 size={17} aria-hidden="true" /> Redo</button>

    <Popover keepFocus closeOnPick className="msg-primary" title="Insert"
      label={<><Plus size={17} aria-hidden="true" /> Insert</>}>
        {groups.map(({ title, options }) => options.length > 0 && <div key={title} className="pv-insert-group">
          <strong>{title}</strong>
          {options.map(({ kind, label, disabled, hint }) => <button type="button" key={kind} disabled={disabled}
            onClick={() => onInsert(kind)}>
            {label}{disabled && hint && <small>{hint}</small>}
          </button>)}
        </div>)}
    </Popover>
    {tools}

    <label className="pv-jump">
      <span>Go to</span>
      <select value={jump} onChange={event => onJump(event.target.value)}>
        {jumps.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>

    <button type="button" aria-expanded={checksOpen} onClick={onToggleChecks}>
      <CheckCheck size={17} aria-hidden="true" /> Check paper
    </button>
    <span className="pv-toolbar-end">{viewSwitch}</span>
  </div>;
}

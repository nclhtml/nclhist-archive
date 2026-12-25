export default function EditorGroupNavigation({ navigation, labels, unit }) {
  const { single, index, select, changeView, groups } = navigation;
  return <div className="msg-actions" role="group" aria-label={`${unit} navigation`}>
    <label className="msg-checkbox">
      <span>Editor view</span>
      <select value={single ? "single" : "all"} onChange={event => changeView(event.target.value === "single")}>
        <option value="all">All at once</option>
        <option value="single">One at a time</option>
      </select>
    </label>
    {single && groups.length > 0 && <>
      <button type="button" aria-label={`Previous ${unit}`} disabled={index === 0}
        onClick={() => select(groups[index - 1][0])}>← Previous</button>
      <span role="status">{labels[index]} ({index + 1} of {groups.length})</span>
      <button type="button" aria-label={`Next ${unit}`} disabled={index === groups.length - 1}
        onClick={() => select(groups[index + 1][0])}>Next →</button>
    </>}
  </div>;
}

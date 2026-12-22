/** Picks the next status. `options` are [value, label] pairs. */
export default function StatusPicker({
  id,
  options,
  busy,
  onSelect,
}: {
  id: string;
  options: string[][];
  busy: boolean;
  onSelect: (status: string) => void;
}) {
  return (
    <div className="mt-3">
      <label htmlFor={id} className="label">
        Update status
      </label>
      <select
        id={id}
        className="input"
        value=""
        disabled={busy}
        onChange={(event) => {
          if (event.target.value) onSelect(event.target.value);
        }}
      >
        <option value="">{busy ? "Updating…" : "Select next status…"}</option>
        {options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

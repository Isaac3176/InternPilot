import { memo, useEffect, useState } from "react";

/** Search box with its own local state — types every keystroke without touching
 * the parent, and only reports the value (debounced) up so the feed doesn't
 * re-filter and re-render the whole job list on every keypress. */
export const SearchBox = memo(function SearchBox({ onChange }: { onChange: (v: string) => void }) {
  const [value, setValue] = useState("");
  useEffect(() => {
    const t = setTimeout(() => onChange(value), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className="filter-search">
      <span className="search-ico">🔎</span>
      <input placeholder="Search company or role…" value={value} onChange={(e) => setValue(e.target.value)} />
    </div>
  );
});

import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";
import { FilterIcon, SearchIcon } from "@/components/icons/index.ts";
import "./searchbar.css";

export interface SearchBarFilter {
  /** Form field and URL parameter name. */
  name: string;
  /** For screen readers, e.g. "Status". */
  label: string;
  /** The "no filter" option, e.g. "Alle statusser". */
  allLabel: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  /** Show the funnel icon. */
  icon?: boolean;
}

export interface SearchBarProps {
  query: string;
  onQuery: (query: string) => void;
  placeholder: string;
  filters?: SearchBarFilter[];
  /** Extra controls after the filters, e.g. a view toggle. */
  children?: ComponentChildren;
}

/**
 * Search field and filter dropdowns for the top of a list page. A GET form,
 * so it also works before the island loads. Keeps the values in the URL
 * (`q` plus each filter's name) so reloads and links keep them.
 */
export function SearchBar(
  { query, onQuery, placeholder, filters = [], children }: SearchBarProps,
) {
  const filterKey = filters.map((f) => `${f.name}=${f.value}`).join("&");
  useEffect(() => {
    const url = new URL(location.href);
    const set = (key: string, value: string) =>
      value ? url.searchParams.set(key, value) : url.searchParams.delete(key);
    set("q", query.trim());
    for (const f of filters) set(f.name, f.value);
    history.replaceState(null, "", url);
  }, [query, filterKey]);

  return (
    <form
      role="search"
      class="searchbar"
      onSubmit={(e) => e.preventDefault()}
    >
      <label class="searchbar-search">
        <SearchIcon />
        <span class="sr-only">Søg</span>
        <input
          type="search"
          name="q"
          placeholder={placeholder}
          value={query}
          onInput={(e) => onQuery(e.currentTarget.value)}
        />
      </label>

      {filters.map((f) => (
        <label key={f.name} class="searchbar-filter">
          {f.icon && <FilterIcon />}
          <span class="sr-only">{f.label}</span>
          <select
            name={f.name}
            value={f.value}
            onChange={(e) => f.onChange(e.currentTarget.value)}
          >
            <option value="">{f.allLabel}</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
      ))}
      {children}
    </form>
  );
}

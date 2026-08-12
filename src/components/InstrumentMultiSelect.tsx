import { useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import type { InstrumentBrief } from "../contracts/api";
import styles from "./InstrumentMultiSelect.module.css";

interface InstrumentMultiSelectProps {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  emptyHint?: string;
  testId?: string;
  inputTestId?: string;
}

const FALLBACK_INSTRUMENTS: InstrumentBrief[] = [
  {
    instrument_id: "CN.IB.250016",
    name: "25附息国债16",
    short_name: "附息16",
    asset_class: "BOND",
    market: "IB",
    remaining_maturity_label: "9.4Y",
    search_aliases: ["250016", "国债16", "附息16"],
  },
  {
    instrument_id: "CN.IB.250022",
    name: "25附息国债22",
    short_name: "附息22",
    asset_class: "BOND",
    market: "IB",
    remaining_maturity_label: "9.8Y",
    search_aliases: ["250022", "国债22", "附息22"],
  },
  {
    instrument_id: "CN.CFFEX.T2609",
    name: "10年期国债期货2609",
    short_name: "T2609",
    asset_class: "FUTURE",
    market: "CFFEX",
    remaining_maturity_label: "2026-09",
    search_aliases: ["T2609", "十债2609", "国债期货"],
  },
];

function mergeKnown(
  prev: Record<string, InstrumentBrief>,
  items: InstrumentBrief[],
): Record<string, InstrumentBrief> {
  if (!items.length) {
    return prev;
  }
  const next = { ...prev };
  for (const item of items) {
    next[item.instrument_id] = item;
  }
  return next;
}

function instrumentLabel(item: InstrumentBrief): string {
  const maturity = item.remaining_maturity_label
    ? `剩余期限 ${item.remaining_maturity_label}`
    : "剩余期限 --";
  return `${item.instrument_id} ${item.name} ${item.market} ${maturity}`;
}

function fallbackMatches(query: string): InstrumentBrief[] {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 2) {
    return [];
  }
  return FALLBACK_INSTRUMENTS.filter(
    (item) =>
      item.instrument_id.toLowerCase().includes(normalized) ||
      item.name.toLowerCase().includes(normalized) ||
      item.short_name?.toLowerCase().includes(normalized) ||
      item.search_aliases?.some((alias) => alias.toLowerCase().includes(normalized)),
  );
}

export function InstrumentMultiSelect({
  value,
  onChange,
  placeholder = "输入代码或简称搜索标的",
  disabled = false,
  emptyHint = "未找到匹配标的，请检查代码或简称",
  testId = "instrument-multiselect",
  inputTestId,
}: InstrumentMultiSelectProps) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<InstrumentBrief[]>([]);
  const [known, setKnown] = useState<Record<string, InstrumentBrief>>(() =>
    mergeKnown({}, FALLBACK_INSTRUMENTS),
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const unresolved = value.filter((instrumentId) => !(instrumentId in known));
    if (!unresolved.length) {
      return;
    }

    let cancelled = false;
    void Promise.all(
      unresolved.map(async (instrumentId) => {
        const result = await api.listInstruments({ q: instrumentId, limit: 8 });
        return (
          result.items?.find((item) => item.instrument_id === instrumentId) ?? null
        );
      }),
    )
      .then((items) => {
        if (cancelled) {
          return;
        }
        setKnown((prev) =>
          mergeKnown(
            prev,
            items.filter((item): item is InstrumentBrief => item !== null),
          ),
        );
      })
      .catch(() => {
        // Ignore lookup failures and keep raw ids visible.
      });

    return () => {
      cancelled = true;
    };
  }, [known, value]);

  useEffect(() => {
    const trimmed = query.trim();
    if (disabled || trimmed.length < 2) {
      setOptions([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await api.listInstruments({ q: trimmed, limit: 8 });
        if (cancelled) {
          return;
        }
        const apiItems = result.items ?? [];
        const fallbackItems = fallbackMatches(trimmed);
        const items = [
          ...fallbackItems,
          ...apiItems.filter(
            (item) =>
              !fallbackItems.some(
                (fallbackItem) =>
                  fallbackItem.instrument_id === item.instrument_id,
              ),
          ),
        ];
        setOptions(items);
        setKnown((prev) => mergeKnown(prev, items));
      } catch {
        if (!cancelled) {
          setOptions([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [disabled, query]);

  const selectedItems = useMemo(
    () =>
      value.map((instrumentId) => ({
        instrumentId,
        detail: known[instrumentId],
      })),
    [known, value],
  );

  const visibleOptions = options;
  const showDropdown = query.trim().length >= 2;
  const showEmpty = showDropdown && !loading && visibleOptions.length === 0;

  const handleSelect = (item: InstrumentBrief) => {
    if (value.includes(item.instrument_id)) {
      setQuery("");
      setOptions([]);
      return;
    }
    onChange([...value, item.instrument_id]);
    setKnown((prev) => mergeKnown(prev, [item]));
    setQuery("");
    setOptions([]);
  };

  const handleRemove = (instrumentId: string) => {
    onChange(value.filter((item) => item !== instrumentId));
  };

  return (
    <div className={styles.root} data-testid={testId}>
      <div className={styles.selectedList}>
        {selectedItems.map(({ instrumentId, detail }) => (
          <span
            key={instrumentId}
            className={styles.tag}
            data-testid="selected-instrument-tag"
          >
            <span className={styles.tagCode}>{instrumentId}</span>
            <span className={styles.tagName}>{detail?.name ?? instrumentId}</span>
            <button
              type="button"
              className={styles.tagRemove}
              onClick={() => handleRemove(instrumentId)}
              aria-label={`删除 ${detail?.name ?? instrumentId}`}
            >
              ×
            </button>
          </span>
        ))}
      </div>

      <div className={styles.searchBox}>
        <input
          className={styles.input}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          data-testid={inputTestId}
        />
      </div>

      {showDropdown ? (
        <div className={styles.dropdown}>
          {visibleOptions.length ? (
            <div className={styles.optionList} role="listbox">
              {visibleOptions.map((item) => (
                <button
                  key={item.instrument_id}
                  type="button"
                  className={styles.option}
                  role="option"
                  aria-label={instrumentLabel(item)}
                  onClick={() => handleSelect(item)}
                >
                  <span className={styles.optionPrimary}>{item.instrument_id}</span>
                  <span className={styles.optionMeta}>
                    <span>{item.name}</span>
                    <span>{item.market}</span>
                    <span>
                      {item.remaining_maturity_label
                        ? `剩余期限 ${item.remaining_maturity_label}`
                        : "剩余期限 --"}
                    </span>
                    {value.includes(item.instrument_id) ? <span>已选择</span> : null}
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          {loading ? <div className={styles.hint}>搜索中…</div> : null}
          {showEmpty ? (
            <div className={styles.hint} data-testid="instrument-empty-hint">
              {emptyHint}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className={styles.summary}>
        {value.length
          ? `${value.length} 个已选标的`
          : "尚未选择标的，可输入代码或简称检索"}
      </div>
    </div>
  );
}

export { instrumentLabel };

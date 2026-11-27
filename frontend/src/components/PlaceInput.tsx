import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { usePlaceSearch } from '../hooks/usePlaceSearch';
import type { Place } from '../types/api';

interface Props {
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  error?: string;
  placeholder?: string;
}

export function PlaceInput({ label, value, onChange, error, placeholder }: Props) {
  const uid = useId();
  const listId = `${uid}-list`;
  const [text, setText] = useState(value?.label ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (value) setText(value.label);
  }, [value]);

  const search = usePlaceSearch(text, open && !value);
  const options = search.data ?? [];
  const showList = open && !value && text.trim().length >= 2;

  const choose = (place: Place) => {
    onChange(place);
    setText(place.label);
    setOpen(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && showList && options[active]) {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="field place">
      <label htmlFor={uid} className="field__label">
        {label}
      </label>
      <input
        id={uid}
        className="input"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${uid}-err` : undefined}
        aria-activedescendant={showList && options[active] ? `${uid}-opt-${active}` : undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setOpen(true);
          if (value) onChange(null);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {showList && (
        <ul id={listId} role="listbox" className="place__list">
          {search.isFetching && options.length === 0 && <li className="place__note">Searching…</li>}
          {search.isError && <li className="place__note">Search is unavailable. Try again in a moment.</li>}
          {search.isSuccess && options.length === 0 && <li className="place__note">No matching places.</li>}
          {options.map((p, i) => (
            <li
              key={`${p.lat},${p.lon},${i}`}
              id={`${uid}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className="place__option"
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
              onMouseEnter={() => setActive(i)}
            >
              {p.label}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={`${uid}-err`} className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

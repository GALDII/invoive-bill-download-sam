import React, { useId, useState } from 'react';

const MAX_RESULTS = 8;

/**
 * A text input that suggests options: [{ key, label, detail, value }].
 * Any text may be typed; picking a suggestion calls onSelect(value).
 */
const Autocomplete = ({ value, onChange, onSelect, options, ...inputProps }) => {
  const listId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const query = value.trim().toLowerCase();
  const matches = isOpen
    ? options.filter(o => o.label.toLowerCase().includes(query)).slice(0, MAX_RESULTS)
    : [];
  const showList = matches.length > 0;

  const close = () => {
    setIsOpen(false);
    setActive(-1);
  };
  const pick = (option) => {
    onSelect(option.value);
    close();
  };
  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!showList) {
        setIsOpen(true);
        return;
      }
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((active + step + matches.length) % matches.length);
    } else if (e.key === 'Enter' && matches[active]) {
      e.preventDefault();
      pick(matches[active]);
    } else if (e.key === 'Escape' && showList) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  return (
    <div className="relative">
      <input
        {...inputProps}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={matches[active] ? `${listId}-${active}` : undefined}
        value={value}
        onChange={(e) => { onChange(e.target.value); setIsOpen(true); setActive(-1); }}
        onFocus={() => setIsOpen(true)}
        onBlur={close}
        onKeyDown={handleKeyDown}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Suggestions"
        hidden={!showList}
        className="absolute z-20 left-0 mt-1 w-full min-w-[16rem] max-h-72 overflow-y-auto rounded-lg border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-800 shadow-lg py-1"
      >
        {matches.map((option, i) => (
          <li
            key={option.key}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            // Keeps focus in the input, so blur doesn't close the list before the click
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(option)}
            className={`px-3 py-2 cursor-pointer text-sm ${i === active ? 'bg-orange-100 dark:bg-slate-700' : 'hover:bg-gray-100 dark:hover:bg-slate-700'}`}
          >
            <div className="font-medium text-gray-900 dark:text-white">{option.label}</div>
            {option.detail && <div className="text-xs text-gray-500 dark:text-gray-400">{option.detail}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default Autocomplete;

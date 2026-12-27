import React, { useState } from 'react';
import { asArray, useArchiveTiers } from './archiveTags.js';

// Select existing tags from a list; a new tag can still be typed and added.
export function TagPicker({ options = [], value, onChange, disabled = false }) {
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState(false);

    const selected = asArray(value);
    const query = search.trim();
    const lower = query.toLowerCase();

    const matches = options.filter(option =>
        !selected.includes(option) &&
        option.toLowerCase().includes(lower)
    );

    const isNew = Boolean(query) &&
        ![...options, ...selected].some(option => option.toLowerCase() === lower);

    const add = tag => {
        const next = String(tag || '').trim();

        if (next && !selected.includes(next)) {
            onChange([...selected, next]);
        }

        setSearch('');
    };

    return (
        <div className="relative mt-1">
            <div className="flex min-h-[38px] flex-wrap items-center gap-1 rounded border bg-white p-1.5">
                {selected.map(tag => (
                    <span
                        key={tag}
                        className="flex items-center gap-1 rounded bg-blue-100 px-1.5 py-0.5 text-xs font-medium text-blue-800"
                    >
                        {tag}
                        {!disabled && (
                            <button
                                type="button"
                                aria-label={`Remove ${tag}`}
                                onClick={() => onChange(selected.filter(value => value !== tag))}
                                className="font-bold hover:text-blue-950"
                            >
                                ×
                            </button>
                        )}
                    </span>
                ))}

                <input
                    value={search}
                    disabled={disabled}
                    placeholder={selected.length ? 'Add…' : 'Select or type a tag…'}
                    onChange={event => {
                        setSearch(event.target.value);
                        setOpen(true);
                    }}
                    onFocus={() => setOpen(true)}
                    onBlur={() => setOpen(false)}
                    onKeyDown={event => {
                        if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
                            event.preventDefault();
                            if (query) add(matches.find(option => option.toLowerCase() === lower) || query);
                        } else if (event.key === 'Backspace' && !search && selected.length) {
                            onChange(selected.slice(0, -1));
                        } else if (event.key === 'Escape') {
                            setOpen(false);
                        }
                    }}
                    className="min-w-[80px] flex-1 bg-transparent p-0.5 text-sm outline-none"
                />
            </div>

            {open && !disabled && (matches.length > 0 || isNew) && (
                <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded border bg-white shadow-lg">
                    {matches.map(option => (
                        <button
                            key={option}
                            type="button"
                            onMouseDown={event => {
                                event.preventDefault();
                                add(option);
                            }}
                            className="block w-full px-3 py-1.5 text-left text-sm hover:bg-slate-100"
                        >
                            {option}
                        </button>
                    ))}

                    {isNew && (
                        <button
                            type="button"
                            onMouseDown={event => {
                                event.preventDefault();
                                add(query);
                            }}
                            className="block w-full border-t px-3 py-1.5 text-left text-sm font-bold text-blue-800 hover:bg-blue-50"
                        >
                            + Add new tag “{query}”
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

// Tier choice with an empty default, so every new document needs a
// deliberate selection. Unknown saved tiers stay selectable.
export function ArchiveTierSelect({ value, onChange, disabled = false, className = '' }) {
    const tiers = useArchiveTiers();

    return (
        <select
            required
            disabled={disabled}
            value={value || ''}
            onChange={event => onChange(event.target.value)}
            className={`${className} ${value ? '' : 'border-red-400 bg-red-50'}`}
        >
            <option value="" disabled>Select tier (required)</option>
            {value && !tiers.some(tier => tier.id === value) && (
                <option value={value}>Tier {value}</option>
            )}
            {tiers.map(tier => (
                <option key={tier.id} value={tier.id}>{tier.name}</option>
            ))}
        </select>
    );
}

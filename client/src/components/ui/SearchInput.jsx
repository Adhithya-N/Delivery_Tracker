import { Search } from 'lucide-react';

/**
 * Reusable search input with icon.
 */
export default function SearchInput({ value, onChange, placeholder = 'Search...', id }) {
  return (
    <div className="relative">
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" />
      <input
        id={id}
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-3 py-2 text-sm border border-navy-200 rounded-lg bg-white text-navy-900 placeholder:text-navy-400 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition"
      />
    </div>
  );
}

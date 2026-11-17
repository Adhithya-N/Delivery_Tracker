import { Inbox } from 'lucide-react';

/**
 * Shared empty state component for placeholder pages
 * and when search/filters return nothing.
 */
export default function EmptyState({ icon: Icon = Inbox, title, message }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-14 h-14 rounded-full bg-navy-100 flex items-center justify-center mb-4">
        <Icon size={24} className="text-navy-400" />
      </div>
      <h3 className="text-lg font-semibold text-navy-700 mb-1">{title}</h3>
      <p className="text-sm text-navy-500 max-w-sm">{message}</p>
    </div>
  );
}

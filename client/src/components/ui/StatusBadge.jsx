import { getStatusVariant } from '../../utils/helpers';

/**
 * Status badge with text and color.
 * Uses text labels, never color alone.
 */
export default function StatusBadge({ status, size = 'sm' }) {
  const variant = getStatusVariant(status);
  const sizeClass = size === 'lg' ? 'text-sm px-3 py-1' : '';

  return (
    <span className={`badge badge-${variant} ${sizeClass}`}>
      {status}
    </span>
  );
}

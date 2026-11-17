/**
 * Priority badge component (High, Medium, Low).
 * Uses semantic status colors and text labels.
 */
export default function PriorityBadge({ priority = 'Low' }) {
  const badgeVariants = {
    High:   'badge-danger',
    Medium: 'badge-warning',
    Low:    'badge-neutral',
  };

  const variant = badgeVariants[priority] || 'badge-neutral';

  return (
    <span className={`badge ${variant}`}>
      {priority}
    </span>
  );
}

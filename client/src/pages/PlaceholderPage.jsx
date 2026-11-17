import { Construction } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';

/**
 * Placeholder page for features coming in the next step.
 */
export default function PlaceholderPage({ title, subtitle }) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <EmptyState
        icon={Construction}
        title="Coming in the next step"
        message="This feature is under development and will be available in a future update. Stay tuned!"
      />
    </>
  );
}

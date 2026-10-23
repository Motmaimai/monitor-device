import { DataState, Panel, RankedList } from '@/components/Monitor';

/** Ranked "name → device count" panel; bars are relative to `max` (normally fleet size). */
export default function DistributionList({ title, hint, extra, items, max, loading, error, onRetry, onSelect }) {
  return (
    <Panel title={title} hint={hint} extra={extra}>
      <DataState loading={loading} error={error} onRetry={onRetry} empty={!items?.length}>
        <RankedList items={items || []} max={max} onSelect={onSelect} />
      </DataState>
    </Panel>
  );
}

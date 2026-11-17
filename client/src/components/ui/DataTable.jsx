import { usePreferences } from '../../hooks/usePreferences';

/**
 * Generic DataTable for tabular data display.
 * Supports horizontal scroll on mobile via .table-responsive wrapper.
 * Automatically respects user tableDensity display preference.
 */
export default function DataTable({ columns, data, onRowClick, emptyMessage = 'No results found.', density: propDensity }) {
  const { tableDensity: prefDensity } = usePreferences();
  const density = propDensity || prefDensity || 'comfortable';

  if (!data || data.length === 0) {
    return (
      <div className="py-12 text-center text-navy-500 text-sm">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="table-responsive">
      <table className={`data-table ${density === 'compact' ? 'compact' : ''}`}>
        <thead>
          <tr>
            {columns.map(col => (
              <th key={col.key}>{col.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map(row => (
            <tr
              key={row.id}
              className={onRowClick ? 'clickable' : ''}
              onClick={() => onRowClick && onRowClick(row)}
            >
              {columns.map(col => (
                <td key={col.key}>
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

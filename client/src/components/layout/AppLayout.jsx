import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import TopBar from './TopBar';

const pageTitles = {
  '/':          'Overview',
  '/fleet':     'Vehicles',
  '/shipments': 'Shipments',
  '/dispatch':  'Dispatch',
  '/drivers':   'Drivers',
  '/vehicles':  'Vehicles',
  '/activity':  'Activity Log',
  '/settings':  'Settings',
};

/**
 * App shell: sidebar + top bar + page content via <Outlet />.
 */
export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const title = pageTitles[location.pathname] || 'TrackFlow';

  return (
    <div className="flex min-h-screen">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar title={title} onMenuClick={() => setSidebarOpen(true)} />

        <main className="flex-1 p-4 sm:p-6 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

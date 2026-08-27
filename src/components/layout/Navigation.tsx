import { NavLink } from 'react-router-dom';
import { useApp } from '../../context/AppContext';

const tabs = [
  { path: '/', label: 'Upload & Mapping', countKey: null },
  { path: '/dashboard', label: 'Dashboard', countKey: 'dashboardCount' as const },
  { path: '/duplicates', label: 'Duplicates', countKey: 'duplicateGroups' as const },
  { path: '/missing', label: 'Missing Entries', countKey: 'missingCount' as const },
  { path: '/master-mapping', label: 'Master Mapping', countKey: null },
  { path: '/audit', label: 'Audit Log', countKey: 'auditCount' as const },
  { path: '/export', label: 'Export', countKey: null },
];

export function Navigation() {
  const { stats } = useApp();

  return (
    <nav className="main-nav">
      {tabs.map((tab, index) => {
        const count = tab.countKey ? stats[tab.countKey] : 0;
        return (
          <NavLink
            key={tab.path}
            to={tab.path}
            className={({ isActive }) => `nav-tab ${isActive ? 'active' : ''}`}
            end={tab.path === '/'}
          >
            <span className="nav-num">{index + 1}</span>
            {tab.label}
            {tab.countKey !== null && count > 0 && (
              <span className="nav-count">{count}</span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );
}

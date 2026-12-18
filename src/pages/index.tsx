import { useState } from 'react';
import Head from 'next/head';
import DirectionsCarOutlined from '@mui/icons-material/DirectionsCarOutlined';
import SpaceDashboardOutlined from '@mui/icons-material/SpaceDashboardOutlined';
import PersonSearchOutlined from '@mui/icons-material/PersonSearchOutlined';
import BarChartOutlined from '@mui/icons-material/BarChartOutlined';
import { OrdersWorkspace } from '@/features/orders/OrdersWorkspace';
import { VehiclesWorkspace } from '@/features/products/VehiclesWorkspace';
import { CustomerSearch } from '@/features/search/CustomerSearch';
import { OrderReport } from '@/features/reports/OrderReport';
import { ViewErrorBoundary } from '@/features/workspace/ViewErrorBoundary';

const views = [
  { id: 'orders', label: 'Orders', Icon: SpaceDashboardOutlined, Component: OrdersWorkspace },
  { id: 'vehicles', label: 'Vehicles', Icon: DirectionsCarOutlined, Component: VehiclesWorkspace },
  { id: 'search', label: 'Customer search', Icon: PersonSearchOutlined, Component: CustomerSearch },
  { id: 'reports', label: 'Reports', Icon: BarChartOutlined, Component: OrderReport },
] as const;

const HomePage = () => {
  const [selectedView, setSelectedView] = useState<(typeof views)[number]['id']>('orders');
  const currentView = views.find((view) => view.id === selectedView) ?? views[0];
  const View = currentView.Component;
  return <div className="app-shell">
    <Head><title>{currentView.label} | Vehicle Operations</title></Head>
    <a className="skip-link" href="#workspace">Skip to content</a>
    <aside className="sidebar">
      <div className="brand"><span className="brand-icon"><DirectionsCarOutlined /></span><span>Vehicle Operations</span></div>
      <nav className="view-links" aria-label="Workspace">
        {views.map(({ id, label, Icon }) => <button key={id} type="button" aria-current={id === selectedView ? 'page' : undefined}
          onClick={() => setSelectedView(id)}><Icon fontSize="small" />{label}</button>)}
      </nav>
    </aside>
    <main id="workspace" className="workspace" tabIndex={-1}>
      <ViewErrorBoundary key={currentView.id} viewName={currentView.label}>
        <View />
      </ViewErrorBoundary>
    </main>
  </div>;
};

export default HomePage;

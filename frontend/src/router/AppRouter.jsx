import { lazy } from 'react';

import { useRoutes } from 'react-router-dom';
import PublicRoute from './PublicRoute';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';

const Logout = lazy(() => import('@/pages/Logout.jsx'));
const NotFound = lazy(() => import('@/pages/NotFound.jsx'));

const Dashboard = lazy(() => import('@/pages/Dashboard'));

const Employee = lazy(() => import('@/pages/Employee'));
const Admin = lazy(() => import('@/pages/Admin'));
const Settings = lazy(() => import('@/pages/Settings/Settings'));
const Email = lazy(() => import('@/pages/Email/index'));
const EmailRead = lazy(() => import('@/pages/Email/EmailRead'));
const EmailUpdate = lazy(() => import('@/pages/Email/EmailUpdate'));
const AdvancedSettings = lazy(() => import('@/pages/AdvancedSettings'));
const Profile = lazy(() => import('@/pages/Profile'));

const Offer = lazy(() => import('@/pages/Offer/index'));
const OfferCreate = lazy(() => import('@/pages/Offer/OfferCreate'));
const OfferRead = lazy(() => import('@/pages/Offer/OfferRead'));
const OfferUpdate = lazy(() => import('@/pages/Offer/OfferUpdate'));

const Device = lazy(() => import('@/pages/Device/index'));
const DeviceCreate = lazy(() => import('@/pages/Device/DeviceCreate'));
const DeviceRead = lazy(() => import('@/pages/Device/DeviceRead'));
const DeviceUpdate = lazy(() => import('@/pages/Device/DeviceUpdate'));
const DeviceMonitor = lazy(() => import('@/pages/Device/DeviceMonitor'));
const DeviceHistory = lazy(() => import('@/pages/Device/DeviceHistory'));

const SoftwareDevice = lazy(() => import('@/pages/SoftwareDevice'));
const SoftwareCheck = lazy(() => import('@/pages/SoftwareCheck'));
const ToolVersion = lazy(() => import('@/pages/ToolVersion'));
const Factory = lazy(() => import('@/pages/Factory'));
const Part = lazy(() => import('@/pages/Part'));
const Tracking = lazy(() => import('@/pages/Tracking'));

const trackerRouter = [
  {
    path: '/login',
    element: <PublicRoute />,
  },
  {
    path: '/logout',
    element: <Logout />,
  },
  {
    path: '/tracking',
    element: <Tracking />,
  },
  {
    path: '*',
    element: <NotFound />,
  },
];

const adminRouter = [
  {
    path: '/login',
    element: <PublicRoute />,
  },
  {
    path: '/logout',
    element: <Logout />,
  },
  {
    path: '/tracking',
    element: <Tracking />,
  },
  {
    path: '/',
    element: <Dashboard />,
  },
  {
    path: '/admin',
    element: <Admin />,
  },
  {
    path: '/employee',
    element: <Employee />,
  },
  {
    path: '/settings',
    element: <Settings />,
  },
  {
    path: '/email',
    element: <Email />,
  },
  {
    path: '/email/read/:id',
    element: <EmailRead />,
  },
  {
    path: '/email/update/:id',
    element: <EmailUpdate />,
  },
  {
    path: '/settings/advanced',
    element: <AdvancedSettings />,
  },
  {
    path: '/profile',
    element: <Profile />,
  },
  // Offer
  {
    path: '/offer',
    element: <Offer />,
  },
  {
    path: '/offer/create',
    element: <OfferCreate />,
  },
  {
    path: '/offer/read/:id',
    element: <OfferRead />,
  },
  {
    path: '/offer/update/:id',
    element: <OfferUpdate />,
  },
  // DEVICE
  {
    path: '/device',
    element: <Device />,
  },
  {
    path: '/device/create',
    element: <DeviceCreate />,
  },
  {
    path: '/device/update/:id',
    element: <DeviceUpdate />,
  },
  {
    path: '/device/read/:id',
    element: <DeviceRead />,
  },
  {
    path: '/device/monitor/:id',
    element: <DeviceMonitor />,
  },
  {
    path: '/device/history/:id',
    element: <DeviceHistory />,
  },
  // SOFTWARE DEVICE
  {
    path: '/software-device',
    element: <SoftwareDevice />,
  },
  // SOFTWARE CHECK
  {
    path: '/software-check',
    element: <SoftwareCheck />,
  },
  // TOOL VERSION
  {
    path: '/tool-version',
    element: <ToolVersion />,
  },
  {
    path: '/factory',
    element: <Factory />,
  },
  {
    path: '/part',
    element: <Part />,
  },
  {
    path: '*',
    element: <NotFound />,
  },
];

export default function AppRouter() {
  const { current } = useSelector(selectAuth);
  let element = useRoutes(current.role === 'tracker' ? trackerRouter : adminRouter);

  return element;
}

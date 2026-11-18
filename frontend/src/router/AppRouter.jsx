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

const Device = lazy(() => import('@/pages/Device/index'));
const DeviceCreate = lazy(() => import('@/pages/Device/DeviceCreate'));
const DeviceUpdate = lazy(() => import('@/pages/Device/DeviceUpdate'));
const DeviceMonitor = lazy(() => import('@/pages/Device/DeviceMonitor'));
const DeviceHistory = lazy(() => import('@/pages/Device/DeviceHistory'));

const SoftwareDevice = lazy(() => import('@/pages/SoftwareDevice'));
const OfficeDevice = lazy(() => import('@/pages/OfficeDevice'));
const WindowsDevice = lazy(() => import('@/pages/WindowsDevice'));
const SoftwareCheck = lazy(() => import('@/pages/SoftwareCheck'));
const UsbWhileList = lazy(() => import('@/pages/UsbWhileList'));
const ServiceDevice = lazy(() => import('@/pages/ServiceDevice'));
const ToolVersion = lazy(() => import('@/pages/ToolVersion'));
const Factory = lazy(() => import('@/pages/Factory'));
const FactoryMap = lazy(() => import('@/pages/FactoryMap'));
const Part = lazy(() => import('@/pages/Part'));
const Tracking = lazy(() => import('@/pages/Tracking'));

const AuditLog = lazy(() => import('@/pages/AuditLog'));
const BackupPage = lazy(() => import('@/pages/Backup'));

const trackerRouter = [
  { path: '/factory-map', element: <FactoryMap /> },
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
    path: '/device',
    element: <Device />,
  },
  // SOFTWARE DEVICE
  {
    path: '/software-device',
    element: <SoftwareDevice />,
  },
  // SERVICE DEVICE
  {
    path: '/service-device',
    element: <ServiceDevice />,
  },
  // OFFICE DEVICE
  {
    path: '/office-device',
    element: <OfficeDevice />,
  },
  // WINDOWS DEVICE
  {
    path: '/windows-device',
    element: <WindowsDevice />,
  },
  {
    path: '*',
    element: <NotFound />,
  },
];

const adminRouter = [
  { path: '/factory-map', element: <FactoryMap /> },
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
  // OFFICE DEVICE
  {
    path: '/office-device',
    element: <OfficeDevice />,
  },
  // WINDOWS DEVICE
  {
    path: '/windows-device',
    element: <WindowsDevice />,
  },
  // SERVICE DEVICE
  {
    path: '/service-device',
    element: <ServiceDevice />,
  },
  // SOFTWARE CHECK
  {
    path: '/software-check',
    element: <SoftwareCheck />,
  },
  // USB WHILE LIST
  {
    path: '/usb-while-list',
    element: <UsbWhileList />,
  },
  // TOOL VERSION
  {
    path: '/tool-version',
    element: <ToolVersion />,
  },
  // AUDIT LOG
  { path: '/backups', element: <BackupPage /> },
  {
    path: '/audit-log',
    element: <AuditLog />,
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

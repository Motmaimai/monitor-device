import { useProfileContext } from '@/context/profileContext';
import AdminInfo from './AdminInfo';
import UpdateAdmin from './UpdateAdmin';
import PasswordModal from './PasswordModal';
export default function Profile({ passwordOnly = false }) {
  const { state } = useProfileContext();
  return (
    <>
      {!passwordOnly && (state.update.isOpen ? <UpdateAdmin /> : <AdminInfo />)}
      <PasswordModal />
    </>
  );
}

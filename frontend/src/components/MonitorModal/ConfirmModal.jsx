import { useEffect } from 'react';
import { Modal } from 'antd';

import { useDispatch, useSelector } from 'react-redux';
import { monitor } from '@/redux/monitor/actions';
import { useMonitorContext } from '@/context/monitor';
import { selectDeletedItem } from '@/redux/monitor/selectors';

import useLanguage from '@/locale/useLanguage';

export default function ConfirmModal({ config, children }) {
  const translate = useLanguage();
  let { entity, modalTitle = translate('confirm_modal') } = config;
  const dispatch = useDispatch();
  const { current, isLoading, isSuccess } = useSelector(selectDeletedItem);
  const { state, monitorContextAction } = useMonitorContext();
  const { confirmModal } = state;
  const { modalConfirm } = monitorContextAction;

  useEffect(() => {
    if (isSuccess) {
      modalConfirm.close();
      dispatch(monitor.list({ entity }));
    }
  }, [isSuccess]);

  const handleOk = () => {
    modalConfirm.close(confirmModal.action);
  };
  const handleCancel = () => {
    if (!isLoading) modalConfirm.close();
  };
  return (
    <Modal
      title={modalTitle}
      open={confirmModal.isOpen}
      onOk={handleOk}
      onCancel={handleCancel}
      confirmLoading={isLoading}
    >
      {children}
    </Modal>
  );
}

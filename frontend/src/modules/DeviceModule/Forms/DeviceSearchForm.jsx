import { useState, useEffect } from 'react';
import { Form, Input, Row, Col, Select } from 'antd';

import useLanguage from '@/locale/useLanguage';
import AutoCompleteAsync from '@/components/AutoCompleteAsync';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';

export default function DeviceSearchForm() {
  const { current: authCurrent } = useSelector(selectAuth);
  const [disableFactory, setDisableFactory] = useState(false);
  const [disablePart, setDisablePart] = useState(false);
  const translate = useLanguage();

  useEffect(() => {
    if (authCurrent.option) {
      authCurrent.option.forEach((element) => {
        if (element.key === 'part') setDisablePart(true);
        if (element.key === 'factory') setDisableFactory(true);
      });
    }
  }, [authCurrent]);

  return (
    <>
      <Row gutter={[12, 0]}>
        <Col className="gutter-row" xs={24} sm={12} lg={8} xl={6}>
          <Form.Item label={translate('ip4')} name="ip4">
            <Input placeholder={translate('id_address')} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" xs={24} sm={12} lg={8} xl={6}>
          <Form.Item label={translate('mac')} name="mac">
            <Input placeholder={translate('mac')} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" xs={24} sm={12} lg={8} xl={6}>
          <Form.Item label={translate('hostname')} name="hostname">
            <Input placeholder={translate('hostname')} />
          </Form.Item>
        </Col>
        <Col className="gutter-row" xs={24} sm={12} lg={8} xl={6}>
          <Form.Item label={translate('tool-version')} name="version">
            <AutoCompleteAsync
              entity={'tool-version'}
              displayLabels={['version']}
              searchFields={'version'}
              outputValue="version"
            />
          </Form.Item>
        </Col>
        <Col className="gutter-row" xs={24} sm={12} lg={8} xl={6}>
          <Form.Item label={translate('factory')} name="factory">
            <AutoCompleteAsync
              disabled={disableFactory}
              entity={'factory'}
              displayLabels={['name']}
              searchFields={'name'}
            />
          </Form.Item>
        </Col>
        <Col className="gutter-row" xs={24} sm={12} lg={8} xl={6}>
          <Form.Item label={translate('part')} name="part">
            <AutoCompleteAsync
              disabled={disablePart}
              entity={'part'}
              displayLabels={['name']}
              searchFields={'name'}
            />
          </Form.Item>
        </Col>

        <Col className="gutter-row" xs={24} sm={12} lg={8} xl={6}>
          <Form.Item label={translate('is_online')} name="isOnline">
            <Select
              options={[
                { key: '', value: '', label: translate('no_selected') },
                { key: true, value: true, label: translate('online') },
                { key: false, value: false, label: translate('offline') },
              ]}
            />
          </Form.Item>
        </Col>

        <Col className="gutter-row" xs={24} sm={12} lg={8} xl={6}>
          <Form.Item label={translate('software_infringement')} name="softwareInfringement">
            <Select
              options={[
                { value: '', label: translate('no_selected') },
                { value: true, label: translate('violation') },
                { value: false, label: translate('no_violation') },
              ]}
            />
          </Form.Item>
        </Col>
      </Row>
    </>
  );
}

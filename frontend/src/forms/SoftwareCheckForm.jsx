import React from 'react';
import { Alert, Button, Divider, Form, Input, Space, Switch, message } from 'antd';

import useLanguage from '@/locale/useLanguage';
import { request } from '@/request';
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';

export default function SoftwareCheckForm() {
  const translate = useLanguage();
  const form = Form.useFormInstance();
  const [sample, setSample] = React.useState('');
  const [preview, setPreview] = React.useState(null);
  const [previewing, setPreviewing] = React.useState(false);
  const runPreview = async () => {
    setPreviewing(true);
    setPreview(null);
    try {
      const program = JSON.parse(sample);
      const rule = await form.validateFields();
      const result = await request.post({ entity: '/software-check/preview', jsonData: { program, rule } });
      if (!result?.success) return message.error(result?.message || 'Không thể kiểm tra mẫu.');
      setPreview(result.result);
    } catch {
      message.error('Kiểm tra JSON mẫu và các điều kiện nhận diện.');
    } finally {
      setPreviewing(false);
    }
  };
  const importSample = () => {
    try {
      const app = JSON.parse(sample);
      if (!app || typeof app !== 'object' || Array.isArray(app)) throw new Error();
      const name = app.DisplayName || app.appName;
      if (typeof name !== 'string' || !name.trim()) throw new Error();
      const publisher = app.Publisher || app.appPublisher;
      const urls = [...new Set([app.URLInfoAbout, app.HelpLink, app.URLUpdateInfo].filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u)))];
      form.setFieldsValue({ identify: name.replace(/\s+v?\d+(?:\.\d+)+$/i, '').trim(),
        publishers: typeof publisher === 'string' && publisher.trim() ? [{ tag: publisher.trim() }] : [],
        identifiers: typeof app.appIdentifier === 'string' && app.appIdentifier.trim() ? [{ tag: app.appIdentifier.trim() }] : [],
        productUrls: urls.map((tag) => ({ tag })), keywords: [], excludes: [], versionMin: '', versionMax: '' });
      setPreview(null);
      message.success('Đã điền nhận diện từ inventory. Hãy kiểm tra trước khi lưu.');
    } catch {
      message.error('Nhập một object JSON hợp lệ có DisplayName hoặc appName (không dùng mã JavaScript).');
    }
  };

  return (
    <>
      <Alert type="info" showIcon message="Nhận diện theo bằng chứng inventory"
        description="Các giá trị trong cùng nhóm là lựa chọn thay thế. Những nhóm đã cấu hình phải cùng khớp. Publisher trong Registry không phải chữ ký số hay bằng chứng bản quyền." />
      <Form.Item label="Tạo nhận diện từ object inventory JSON">
        <Input.TextArea value={sample} onChange={(e) => { setSample(e.target.value); setPreview(null); }} rows={3}
          placeholder={'{"DisplayName":"NVM for Windows 1.2.2","Publisher":"Author Software Inc.","appIdentifier":"..."}'} />
        <Button onClick={importSample} disabled={!sample.trim()} style={{ marginTop: 8 }}>Điền từ mẫu</Button>
        <Button onClick={runPreview} loading={previewing} disabled={!sample.trim()} style={{ marginLeft: 8 }}>Kiểm tra mẫu</Button>
        {preview && <Alert style={{ marginTop: 8 }} showIcon type={preview.matched ? 'success' : 'warning'}
          message={preview.matched ? `Khớp: ${preview.match.matchedBy.join(' + ')}` : 'Không khớp các điều kiện hiện tại'}
          description="Kết quả của lần kiểm tra gần nhất; kiểm tra lại sau khi sửa điều kiện. Không lưu hay thay đổi trạng thái thiết bị." />}
      </Form.Item>
      <Form.Item
        name="identify"
        label={translate('identify')}
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input />
      </Form.Item>
      
      <Form.Item
        name="note"
        label={translate('note')}
        rules={[
          {
            required: false,
          },
        ]}
      >
        <Input />
      </Form.Item>

      {/* --- Keywords Section --- */}
      <Divider orientation="left">{translate('keywords')}</Divider>
      <Form.List name="keywords">
        {(fields, { add, remove }) => (
          <>
            {fields.map(({ key, name, ...restField }) => (
              <Space key={key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                <Form.Item
                  {...restField}
                  name={[name, 'tag']}
                  rules={[{ required: true, message: 'Tag' }]}
                >
                  <Input placeholder="Tag" />
                </Form.Item>
                <MinusCircleOutlined onClick={() => remove(name)} />
              </Space>
            ))}
            <Form.Item>
              <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                {translate('add_keyword')}
              </Button>
            </Form.Item>
          </>
        )}
      </Form.List>

      {/* --- Excludes Section (MỚI) --- */}
      <Divider orientation="left">{translate('excludes') || 'Excludes'}</Divider>
      <Form.List name="excludes">
        {(fields, { add, remove }) => (
          <>
            {fields.map(({ key, name, ...restField }) => (
              <Space key={key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                <Form.Item
                  {...restField}
                  name={[name, 'tag']}
                  rules={[{ required: true, message: 'Exclude tag' }]}
                >
                  <Input placeholder="Exclude Tag" />
                </Form.Item>
                <MinusCircleOutlined onClick={() => remove(name)} />
              </Space>
            ))}
            <Form.Item>
              <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                {translate('add_exclude')}
              </Button>
            </Form.Item>
          </>
        )}
      </Form.List>

      <Divider>Điều kiện nhận diện bổ sung</Divider>
      {[
        ['publishers', 'Publisher chính xác', 'Author Software Inc.'],
        ['identifiers', 'App identifier chính xác', '40078385-F676-4C61-9A9C-F9028599D6D3_is1'],
        ['productUrls', 'URL sản phẩm chính xác', 'https://github.com/coreybutler/nvm-windows'],
      ].map(([field, label, placeholder]) => (
        <div key={field}>
          <Form.List name={field}>
            {(fields, { add, remove }) => <>
              {fields.map(({ key, name, ...rest }) => (
                <Space key={key} align="baseline" style={{ display: 'flex', marginBottom: 8 }}>
                  <Form.Item {...rest} name={[name, 'tag']} label={label}
                    rules={[{ required: true, whitespace: true }, ...(field === 'productUrls' ? [{ type: 'url' }] : [])]}>
                    <Input placeholder={placeholder} />
                  </Form.Item>
                  <Button type="text" aria-label={`Xóa ${label}`} icon={<MinusCircleOutlined />} onClick={() => remove(name)} />
                </Space>
              ))}
              <Form.Item><Button type="dashed" onClick={() => add()} icon={<PlusOutlined />}>Thêm {label}</Button></Form.Item>
            </>}
          </Form.List>
        </div>
      ))}
      <Space align="baseline">
        <Form.Item name="versionMin" label="Phiên bản tối thiểu (bao gồm)"
          rules={[{ pattern: /^v?\d+(?:\.\d+){0,7}$/i, message: 'Ví dụ: 1.2.2' }]}><Input placeholder="Không giới hạn" /></Form.Item>
        <Form.Item name="versionMax" label="Phiên bản tối đa (bao gồm)"
          rules={[{ pattern: /^v?\d+(?:\.\d+){0,7}$/i, message: 'Ví dụ: 2.0.0' }]}><Input placeholder="Không giới hạn" /></Form.Item>
      </Space>
      <Divider />
      <Form.Item name="isCheck" label={translate('is_check')} valuePropName="checked">
        <Switch defaultChecked />
      </Form.Item>
    </>
  );
}

import React, { useState, useEffect } from 'react'
import { Card, Form, Input, Button, message as antMessage } from 'antd';
import { SettingOutlined } from '@ant-design/icons';

const Config = ({ onSuccess }) => {
    const [loading, setLoading] = useState(false);
    const [config, setConfig] = useState();
    const [form] = Form.useForm();

    const api_url = config?.server ? config?.server : 'http://100.100.155.248:8000';

    const onFinish = async (values) => {
        try {
            await window.clientAPI.updateConfig(values);
            antMessage.success('Cập nhật cấu hình thành công!');
            if (onSuccess) {
                onSuccess();
            }
        } catch (error) {
            antMessage.error('Lưu cấu hình thất bại, vui lòng thử lại.');
        }
    };

    const onFinishFailed = (errorInfo) => {
        console.log('Failed:', errorInfo);
    };  

    useEffect(() => {
        window.clientAPI.requestConfig().then(config => {
            setConfig(config);
        });
    }, [])

    useEffect(() => {
        setLoading(true)
        if(config){
            form.setFieldsValue(config);
            setTimeout(() => {
                setLoading(false)
            }, 500)
        }
    }, [config])
    
    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'row',
                justifyContent: 'center',
                alignItems: 'center',
                marginTop: '10px',
                marginBottom: '10px'
            }}
        >
            <Card
                loading={loading}
                bordered={true}
                style={{
                    width: '100%',
                    maxWidth: 400,
                    color: 'white',
                    boxShadow: '0 0 10px rgba(0, 0, 0, 0.1)',
                }}
            >
                <Form
                    name="basic"
                    layout='vertical'
                    onFinish={onFinish}
                    onFinishFailed={onFinishFailed}
                    autoComplete="off"
                    form={form} 
                    className='form-setting'
                >
                    <Form.Item
                        className='form-setting-item'
                        label="SERVER"
                        name="server"
                        rules={[
                            {
                            required: true,
                            message: 'Please input your server URL!',
                            },
                        ]}
                    >
                        <Input placeholder={api_url} />
                    </Form.Item>

                    <Form.Item 
                        className='form-setting-item'
                        style={{ marginBottom: 0, textAlign: 'right' }}
                    >
                        <Button type="primary" htmlType="submit">
                            <SettingOutlined /> Save Configuration
                        </Button>
                    </Form.Item>
                </Form>
            </Card>
        </div>
    )
}

export default Config;
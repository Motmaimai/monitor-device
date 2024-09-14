import React, { useState, useEffect } from 'react'
import { Alert, Button, Card, Form, Input } from 'antd';
import { readConfig, writeConfig } from '../../utils/helpers';

const Config = () => {
    const [loading, setLoading] = useState(false);
    const [visible, setVisible] = useState(false);
    const [message, setMessage] = useState('');
    const [config, setConfig] = useState();
    const [form] = Form.useForm();

    const api_url = config?.server ? config?.server : 'http://192.168.160.3:8003';

    const onFinish = (values) => {
        writeConfig(values);
    };

    const onFinishFailed = (errorInfo) => {
        console.log('Failed:', errorInfo);
    };  

    useEffect(() => {
        setConfig(readConfig());
    },[])

    useEffect(() => {
        setLoading(true)
        if(config){
            form.setFieldsValue(config);
            setTimeout(() => {
                setLoading(false)
            }, 3000)
        }
    },[config])
    
    return (
        <><div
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
                        width: 400,
                        backgroundColor: '#1a4c7b',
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
                    >
                        <Form.Item
                        label="SERVER"
                        name="server"
                        rules={[
                            {
                            required: true,
                            message: 'Please input your user!',
                            },
                        ]}
                        >
                        <Input defaultValue={api_url} />
                        </Form.Item>

                        <Form.Item
                        wrapperCol={{
                            offset: 8,
                            span: 16,
                        }}
                        >
                        <Button type="primary" htmlType="submit">
                            Config
                        </Button>
                        </Form.Item>
                    </Form>
                    {visible && (
                        <Alert message={message} type="success" />
                    )}
                </Card>
            </div></>
    )
}

export default Config

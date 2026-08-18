import React, { useEffect, useState } from 'react'
import { Button, Card, Col, Divider, FloatButton, Form, Input, Modal, Result, Row, Select, message } from 'antd';
import SystemInfo from '../SystemInfo/SystemInfo';
import Battery from '../Battery/Battery';
import Bluetooth from '../Bluetooth/Bluetooth';
import NetworkInterfaces from '../NetworkInterfaces/NetworkInterfaces';
import CPU from '../CPU/CPU';
import Display from '../Display/Display';
import Graphics from '../Graphics/Graphics';
import StorageDevices from '../StorageDevices/StorageDevices';
import Printers from '../Printers/Printers';
import MemoryInfo from '../MemoryInfo/MemoryInfo';
import USB from '../USB/USB';
import WifiNetworks from '../WifiNetworks/WifiNetworks';
import OS from '../OS/OS';
import Config from '../Config/Config';
import { CloudUploadOutlined, CopyOutlined, EyeInvisibleOutlined, ReloadOutlined, SettingOutlined, SyncOutlined } from '@ant-design/icons';
import request from '../../utils/request';
const pjson = require('../../../package.json');

const Home = () => {
    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
    const [pendingPassword, setPendingPassword] = useState('');

    const [syncingConfig, setSyncingConfig] = useState(false);

    const [checkingUpdate, setCheckingUpdate] = useState(false);

    const [loading, setLoading] = useState(false);
    const [connecting, setConnecting] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [html, setHtml] = useState();
    const [factory, setFactory] = useState();
    const [part, setPart] = useState();
    const [config, setConfig] = useState();
    const [information, setInformation] = useState({});
    const [form] = Form.useForm();

    const handleCheckUpdate = async () => {
        setCheckingUpdate(true);
        message.loading({ content: 'Đang kiểm tra phiên bản mới...', key: 'updateCheck' });
        
        try {
            const res = await window.clientAPI.checkUpdate();
            if (res?.status === 'dev') {
                message.info({ content: 'Đang ở môi trường chạy thử (Dev Mode)!', key: 'updateCheck', duration: 3 });
            }
        } catch (error) {
            message.error({ content: 'Không thể kiểm tra cập nhật lúc này.', key: 'updateCheck', duration: 3 });
        } finally {
            setCheckingUpdate(false);
        }
    };

    const onFinish = (values) => {
        setLoading(true);
        request.post({entity: 'information', jsonData: values}).then((result)=>{
            setLoading(false);
        })
    };

    const onFinishFailed = (errorInfo) => {
        console.log('Failed:', errorInfo);
    };  

    const handleManualSyncConfig = async () => {
        setSyncingConfig(true);
        message.loading({ content: 'Đang kết nối lấy lại thông tin cấu hình...', key: 'syncConfig' });
        try {
            // Gọi IPC xuống Main/Background process để fetch lại thông tin và ghi config.json
            const res = await window.clientAPI?.manualSyncConfig ? await window.clientAPI.manualSyncConfig() : { success: false, message: 'API not available' };
            
            if (res.success) {
                message.success({ content: res.message || 'Khôi phục cấu hình thành công!', key: 'syncConfig', duration: 3 });
                
                // Lấy lại config mới ghi để cập nhật giao diện Form
                const updatedConfig = await window.clientAPI.requestConfig();
                if (updatedConfig) {
                    setConfig(updatedConfig);
                    form.setFieldsValue(updatedConfig);
                }
            } else {
                message.error({ content: res.message || 'Không thể khôi phục cấu hình lúc này.', key: 'syncConfig', duration: 3 });
            }
        } catch (error) {
            message.error({ content: 'Đã xảy ra lỗi khi đồng bộ cấu hình.', key: 'syncConfig', duration: 3 });
        } finally {
            setSyncingConfig(false);
        }
    };

    const openModal = (key) =>{
        setIsModalOpen(true);
        switch (key) {
            case 'audio':
                setHtml(<SystemInfo />);
                break;
            case 'battery':
                setHtml(<Battery />);
                break;
            case 'bluetooth':
                setHtml(<Bluetooth />);
                break;
            case 'computer-networks':
                setHtml(<NetworkInterfaces />);
                break;
            case 'cpu':
                setHtml(<CPU />);
                break;
            case 'display':
                setHtml(<Display />);
                break;
            case 'gpu':
                setHtml(<Graphics />);
                break;
            case 'hdd':
                setHtml(<StorageDevices />);
                break;
            case 'printer':
                setHtml(<Printers />);
                break;
            case 'ram':
                setHtml(<MemoryInfo />);
                break;
            case 'system-info':
                setHtml(<SystemInfo />);
                break;
            case 'usb':
                setHtml(<USB />);
                break;
            case 'wifi':
                setHtml(<WifiNetworks />);
                break;
            case 'windows':
                setHtml(<OS />);
                break;
            case 'config':
                setHtml(<Config onSuccess={() => setIsModalOpen(false)} />);
                break;
            default:
                break;
        }
        
    }

    const cloneModal = () =>{
        setIsModalOpen(false);
    }

    const getData = async () => {
        try {
            setConnecting(true);

            const [factoryRes, partRes] = await Promise.all([
                request.get({ entity: 'factory', isUrl: true }),
                request.get({ entity: 'part', isUrl: true }),
            ]);

            setFactory(
                factoryRes.result.map(({ _id, name }) => ({
                    value: _id,
                    label: name,
                }))
            );

            setPart(
                partRes.result.map(({ _id, name }) => ({
                    value: _id,
                    label: name,
                }))
            );
        } catch (error) {
            setConnecting(false);
        } 
    };

    const getInformation = async () => {
        window.clientAPI.informationComputer().then(result => {
            setInformation(result)
        });
    }

    const getPasswordDevice = async () => {
        window.clientAPI.onPasswordTrigger((password) => {
            setPendingPassword(password);
            setIsPasswordModalOpen(true);
        });
    }

    const handleConfirmPassword = async () => {
        const success = await window.clientAPI.confirmPassword({ 
            confirmed: true, 
            password: pendingPassword 
        });
        if (success) {
            setIsPasswordModalOpen(false);
        }
    };

    const handleRestartApp = () => {
        Modal.confirm({
            title: 'Khởi động lại ứng dụng',
            content: 'Bạn có chắc chắn muốn khởi động lại ứng dụng không?',
            okText: 'Đồng ý',
            cancelText: 'Hủy',
            onOk: async () => {
                await window.clientAPI?.restartApp();
            }
        });
    };

    const handleCopyIp = () => {
        if (information?.localIp) {
            navigator.clipboard.writeText(information.localIp);
            message.success({ content: 'Đã copy địa chỉ IP!', duration: 2 });
        }
    };

    const handleHideApp = () => {
        window.clientAPI?.hideWindow();
    };

    useEffect(() => {
        getPasswordDevice();
        getInformation();
        getData();
        window.clientAPI.requestConfig().then(config => {
            setConfig(config);
        });
    },[])

    useEffect(() => {
        setLoading(true)

        if(config){
            form.setFieldsValue(config);
            setTimeout(() => {
                setLoading(false)
            }, 3000)
        }

        if (window.clientAPI?.onUpdateStatus) {
            window.clientAPI.onUpdateStatus((data) => {
                if (data.status === 'latest') {
                    message.success({ content: 'Bạn đang dùng phiên bản mới nhất rồi!', key: 'updateCheck', duration: 3 });
                } else if (data.status === 'available') {
                    message.loading({ content: 'Phát hiện bản cập nhật mới, đang tải về ngầm...', key: 'updateCheck' });
                } else if (data.status === 'downloaded') {
                    message.success({ content: 'Đã tải xong bản mới! Đang chuẩn bị cập nhật...', key: 'updateCheck', duration: 4 });
                }
            });
        }
    },[config])

    return (
        <div
            style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                alignItems: 'center',
                marginTop: '10px',
                marginBottom: '10px'
            }}
        >
            <Card
                bordered={true}
                style={{
                    width: '100%',
                    color: 'white',
                    boxShadow: '0 0 10px rgba(0, 0, 0, 0.1)',
                    display: 'flex',
                    justifyContent: 'center',
                    margin: '0px 10px 0px 10px'
                }}
            >
                <div className='info-card'>
                    <h1>IT TEAM TRACKING TOOL</h1>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '4px 0' }}>
                        <span>IP : {information?.localIp || 'N/A'}</span>
                        {information?.localIp && (
                            <Button 
                                type="text" 
                                size="small" 
                                icon={<CopyOutlined style={{ color: '#fff' }} />} 
                                onClick={handleCopyIp}
                                title="Copy IP"
                                style={{ padding: '0 4px', height: 'auto' }}
                            />
                        )}
                    </div>
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                        <Button 
                            type="dashed" 
                            size="small" 
                            loading={checkingUpdate}
                            onClick={handleCheckUpdate}
                            style={{ 
                                color: '#fff', 
                                borderColor: 'rgba(255, 255, 255, 0.3)', 
                                background: 'rgba(255, 255, 255, 0.05)',
                                borderRadius: '12px',
                                fontSize: '11px'
                            }}
                            title="Click để kiểm tra cập nhật mới"
                        >
                            Version : {pjson.version}
                        </Button>

                        <Button 
                            type="dashed" 
                            size="small"
                            icon={<ReloadOutlined />} 
                            onClick={handleRestartApp}
                            style={{ 
                                borderColor: '#faad14', 
                                color: '#faad14', 
                                background: 'rgba(250, 173, 20, 0.05)',
                                borderRadius: '12px', 
                                fontSize: '11px' 
                            }}
                            title="Khởi động lại ứng dụng"
                        >
                            Khởi động lại
                        </Button>

                        <Button 
                            type="dashed" 
                            size="small"
                            icon={<EyeInvisibleOutlined />} 
                            onClick={handleHideApp}
                            style={{ 
                                borderColor: '#52c41a', 
                                color: '#52c41a', 
                                background: 'rgba(82, 196, 26, 0.05)',
                                borderRadius: '12px', 
                                fontSize: '11px' 
                            }}
                            title="Ẩn ứng dụng xuống khay hệ thống (Tray)"
                        >
                            Ẩn app
                        </Button>
                    </div>
                </div>

                <div className='action-card'>
                    <span onClick={() => {
                        openModal('audio')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/audio.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('battery')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/battery.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('bluetooth')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/bluetooth.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('computer-networks')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/computer-networks.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('cpu')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/cpu.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('display')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/display.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('gpu')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/gpu.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('hdd')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/hdd.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('printer')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/printer.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('ram')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/ram.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('system-info')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/system-info.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('usb')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/usb.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('wifi')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/wifi.png' height={50} width={50} />
                    </span>

                    <span onClick={() => {
                        openModal('windows')
                    }} className='btn-info'>
                        <img style={{ marginBottom: '-7px' }} src='menuIcons/windows.png' height={50} width={50} />
                    </span>
                </div>
                
            </Card>
                <Card
                    loading={loading}
                    bordered={true}
                    style={{
                        width: '100%',
                        color: 'white',
                        boxShadow: '0 0 10px rgba(0, 0, 0, 0.1)',
                        margin: '10px',
                    }}
                >
                    <Form
                        layout='vertical'
                        onFinish={onFinish}
                        onFinishFailed={onFinishFailed}
                        autoComplete="off"
                        form={form} 
                        className='form-information'
                    >
                        <Row gutter={5}>
                            <Col span={24} className='header-form-information'>
                                <div className='title-information'>
                                    <h1>THÔNG TIN THIẾT BỊ</h1>
                                    <Button 
                                        type="primary" 
                                        ghost
                                        icon={<SyncOutlined spin={syncingConfig} />} 
                                        onClick={handleManualSyncConfig}
                                        loading={syncingConfig}
                                        style={{ borderColor: '#fff', color: '#fff', fontSize: '12px' }}
                                        title="Lấy lại thông tin cấu hình từ Server và ghi vào config.json"
                                    >
                                        Đồng bộ cấu hình
                                    </Button>
                                </div>
                                <Form.Item className='form-action'>
                                    <Button type="primary" htmlType="submit">
                                        <CloudUploadOutlined />
                                    </Button>
                                </Form.Item>
                            </Col>
                        </Row>
                        <Divider style={{ borderColor: '#ccc' }} size='large'/>
                        { connecting && (
                        <Row gutter={10}>
                            <Col span={12}>
                                <Form.Item
                                    label="Factory"
                                    name="factory"
                                    rules={[
                                        {
                                        required: true,
                                        message: 'Please input your factory!',
                                        },
                                    ]}
                                    >
                                        <Select
                                            showSearch
                                            placeholder="Search to Select"
                                            optionFilterProp="label"
                                            defaultValue={config?.factory}
                                            filterSort={(optionA, optionB) =>
                                                (optionA?.label ?? '').toLowerCase().localeCompare((optionB?.label ?? '').toLowerCase())
                                            }
                                            options={factory}
                                        />
                                </Form.Item>
                            </Col>
                            <Col span={12}>
                                <Form.Item
                                label="Part"
                                name="part"
                                rules={[
                                    {
                                    required: true,
                                    message: 'Please input your part!',
                                    },
                                ]}
                                >
                                    <Select
                                        showSearch
                                        placeholder="Search to Select"
                                        optionFilterProp="label"
                                        defaultValue={config?.part}
                                        filterSort={(optionA, optionB) =>
                                        (optionA?.label ?? '').toLowerCase().localeCompare((optionB?.label ?? '').toLowerCase())
                                        }
                                        options={part}
                                    />
                                </Form.Item>
                            </Col>
                            <Col span={24}>
                                <Form.Item
                                    label="USER"
                                    name="username"
                                    rules={[
                                        {
                                        required: true,
                                        message: 'Please input your user!',
                                        },
                                    ]}
                                    >
                                    <Input defaultValue={config?.username} />
                                </Form.Item>
                            </Col>
                        </Row>
                        )}
                        {!connecting && (
                            <Result
                                className='server-error'
                                status="error"
                                title="Not connect to server !"
                                subTitle="Contact system administrator."
                            ></Result>  
                        )}
                    </Form>
                </Card>
            
            <FloatButton icon={<SettingOutlined />} onClick={() => {
                openModal('config')
            }} />  

            <Modal width={800} title="Information" open={isModalOpen} onCancel={cloneModal} okButtonProps={{ style: { display: 'none' } }}>
                {html}
            </Modal>

            <Modal 
                title={<span style={{color: '#faad14'}}>⚠️ Cảnh báo bảo mật</span>}
                open={isPasswordModalOpen}
                onCancel={() => setIsPasswordModalOpen(false)}
                footer={[
                    <Button key="back" onClick={() => setIsPasswordModalOpen(false)}>
                        Để sau
                    </Button>,
                    // <Button key="submit" type="primary" onClick={handleConfirmPassword}>
                    //     Đồng ý đặt mật khẩu
                    // </Button>,
                ]}
            >
                <p>Máy tính của bạn hiện chưa có mật khẩu bảo vệ.</p>
                <p>Hệ thống đề xuất đặt mật khẩu là: <strong>{pendingPassword}</strong></p>
                <p>Bạn có muốn áp dụng ngay bây giờ?</p>
            </Modal>

        </div>
    )
}

export default Home

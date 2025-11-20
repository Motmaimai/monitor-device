import React, { useEffect, useState } from 'react'
import { Alert, Button, Card, Col, Divider, FloatButton, Form, Input, Modal, Result, Row, Select } from 'antd';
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
import { CloudUploadOutlined, SettingOutlined } from '@ant-design/icons';
import request from '../../utils/request';
const pjson = require('../../../package.json');

const Home = () => {
    const [loading, setLoading] = useState(false);
    const [connecting, setConnecting] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isAdmin, setIsAdmin] = useState(false);
    const [html, setHtml] = useState();
    const [factory, setFactory] = useState();
    const [part, setPart] = useState();
    const [config, setConfig] = useState();
    const [information, setInformation] = useState({});
    const [form] = Form.useForm();
    const [formAdmin] = Form.useForm();

    const obj = {
        cpu: '*',
        cpuCache: '*',
        mem: '*',
        memLayout: '*',
        graphics: 'controllers, displays',
        battery: '*',
        osInfo: '*',
        uuid: '*',
        versions: '*',
        diskLayout: '*',
        networkInterfaces: '*',
        networkGatewayDefault: '*',
        networkInterfaceDefault: '*',
        wifiNetworks: '*',
        system: '*',
        bios: '*',
        baseboard: '*',
        chassis: '*',
        audio: '*',
        bluetoothDevices: '*',
        printer: '*',
        usb: '*'
    }
   
    const onFinish = (values) => {
        setLoading(true);
        request.post({entity: 'information', jsonData: values}).then((result)=>{
            setLoading(false);
        })
    };

    const onCheckAdmin = (values) => {
        request.get({entity: 'client-password', isUrl: true}).then((result)=>{
            const data = result.result;
            if(values.password !== data.settingValue){
                formAdmin.setFields([
                    {
                        name: 'password',
                        errors: ['Password is incorrect, please re-enter.']
                    }
                ]);
            }else{
                setIsAdmin(true);
            }
        });
    }

    const onFinishFailed = (errorInfo) => {
        console.log('Failed:', errorInfo);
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
                setHtml(<Config />);
                break;
            default:
                break;
        }
        
    }

    const cloneModal = () =>{
        setIsModalOpen(false);
    }

    const getData = async () => {
        setConnecting(true);
        await request.get({entity: 'factory', isUrl : true}).then((result)=>{
            const data = result.result;
            setFactory(data.map((x) => {
                return {
                    value: x._id,
                    label: x.name
                }
            }))
        });
        request.get({entity: 'part',  isUrl : true}).then((result)=>{
            const data = result.result;
            setPart(data.map((x) => {
                return {
                    value: x._id,
                    label: x.name
                }
            }))
        });
    }

    const getInformation = async () => {
        window.clientAPI.informationComputer().then(result => {
            setInformation(result)
        });
        
    }

    useEffect(() => {
        getInformation();
        getData();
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

    useEffect(() => {
        const time = 1000 * 60 * 30;
        const timerId = setInterval(() => {
            setIsAdmin(false);
            // setConfig(readConfig());
        }, time);

        return () => {
            clearInterval(timerId);
        };
    }, []);

    useEffect(() => {
        window.clientAPI.requestConfig().then(config => {
            setConfig(config);
        });
    }, []);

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
                    <p>IP : {information?.localIp}</p>
                    <p>Version : {pjson.version}</p>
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
            
            {!connecting && (
                <Result
                    className='server-error'
                    status="error"
                    title="Not connect to server !"
                    subTitle="Contact system administrator."
                ></Result>  
            )}
            {connecting && (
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
                                </div>
                                <Form.Item className='form-action'>
                                    <Button type="primary" htmlType="submit">
                                        <CloudUploadOutlined />
                                    </Button>
                                </Form.Item>
                            </Col>
                            <Divider style={{ borderColor: '#ccc' }} size='large'/>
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
                    </Form>
                </Card>
            )}
            <FloatButton icon={<SettingOutlined />} onClick={() => {
                openModal('config')
            }} />  

            <Modal width={800} title="Information" open={isModalOpen} onCancel={cloneModal} okButtonProps={{ style: { display: 'none' } }}>
                {html}
            </Modal>

             <Modal
                title="ADMIN PASSWORD"
                open={!isAdmin}
                footer={null}
                centered
            >
                <Form
                    name="basic"
                    onFinish={onCheckAdmin}
                    initialValues={{ remember: true }}
                    form={formAdmin} 
                    >
                    <Form.Item
                        label="PASSWORD"
                        name="password"
                        rules={[{ required: true, message: 'Please input your password!' }]}
                    >
                        <Input.Password placeholder='PASSWORD'/>
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    )
}

export default Home

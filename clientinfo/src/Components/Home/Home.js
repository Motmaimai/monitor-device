import React, { useEffect, useState } from 'react'
import { Alert, Button, Card, Col, Divider, FloatButton, Form, Input, Modal, Result, Row, Select } from 'antd';
import axios from 'axios';
// import SystemInfo from '../SystemInfo/SystemInfo';
// import Battery from '../Battery/Battery';
// import Bluetooth from '../Bluetooth/Bluetooth';
// import NetworkInterfaces from '../NetworkInterfaces/NetworkInterfaces';
// import CPU from '../CPU/CPU';
// import Display from '../Display/Display';
// import Graphics from '../Graphics/Graphics';
// import StorageDevices from '../StorageDevices/StorageDevices';
// import Printers from '../Printers/Printers';
// import MemoryInfo from '../MemoryInfo/MemoryInfo';
// import USB from '../USB/USB';
// import WifiNetworks from '../WifiNetworks/WifiNetworks';
// import OS from '../OS/OS';
// import Config from '../Config/Config';
// import { readConfig, writeConfig } from '../../utils/helpers';
import { CloudUploadOutlined, SettingOutlined } from '@ant-design/icons';
const pjson = require('../../../package.json');
// const si = window.require('systeminformation');

// const { getInstalledApps } = window.require('get-installed-apps');
// const { ipcRenderer } = window.require('electron');

const Home = () => {
    const [loading, setLoading] = useState(false);
    const [visible, setVisible] = useState(false);
    const [connecting, setConnecting] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isAdmin, setIsAdmin] = useState(false);
    const [html, setHtml] = useState();
    const [type, setType] = useState('success');
    const [message, setMessage] = useState('');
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

    const handleGetApi = (url) => {
        return axios.get(`${config?.server}/${url}`);
    }
    const handlePostApi = (url, data = null) => {
        return axios.post(`${config?.server}/${url}`, data);
    }
   
    const onFinish = (values) => {
        // writeConfig(values);
        setLoading(true);
        // si.get(obj)
        // .then(system => {
        //     getInstalledApps().then(apps => {
        //         let info = {
        //             ...system,
        //             program     :   apps,
        //             info        :   {
        //                 ...config,
        //                 ...values
        //             }
        //         }
        //         handlePostApi('api-public/device/create', info).then((response) => {
        //             if(response.data.success){
        //                 let history = {
        //                     ...info,
        //                     device: response.data.result._id
        //                 }
        //                 // writeConfig({
        //                 //     device: response.data.result._id
        //                 // });
        //                 handlePostApi('api-public/device-history/create', history).then((response) => {
        //                     setLoading(false);
        //                     setVisible(true);
        //                     setType('success');
        //                     setMessage('Data download successful')
        //                 }).catch((error) => {
        //                     setLoading(false);
        //                     setVisible(true);
        //                     setType('error');
        //                     setMessage('Data download failed')
        //                 });
        //             }
        //         }).catch((error) => {
        //             setLoading(false);
        //             setVisible(true);
        //             setType('error');
        //             setMessage('Data download failed')
        //         });
        //     })
            
        // }).catch((error) => {
        //     setLoading(false);
        //     setVisible(true);
        //     setType('error');
        //     setMessage('Unable to access device information')
        // });
    };

    const onCheckAdmin = (values) => {
        handleGetApi('api-public/setting/readBySettingKey/client_password').then((response) => {
            const result = response.data.result;
            setIsAdmin(values.password === result.settingValue);
            if(values.password !== result.settingValue){
                formAdmin.setFields([
                {
                    name: 'password',
                    errors: ['Password is incorrect, please re-enter.'],
                }
            ]);
            }
        })
    }

    const onFinishFailed = (errorInfo) => {
        console.log('Failed:', errorInfo);
    };  

    const openModal = (key) =>{
        // setIsModalOpen(true);
        // switch (key) {
        //     case 'audio':
        //         setHtml(<SystemInfo />);
        //         break;
        //     case 'battery':
        //         setHtml(<Battery />);
        //         break;
        //     case 'bluetooth':
        //         setHtml(<Bluetooth />);
        //         break;
        //     case 'computer-networks':
        //         setHtml(<NetworkInterfaces />);
        //         break;
        //     case 'cpu':
        //         setHtml(<CPU />);
        //         break;
        //     case 'display':
        //         setHtml(<Display />);
        //         break;
        //     case 'gpu':
        //         setHtml(<Graphics />);
        //         break;
        //     case 'hdd':
        //         setHtml(<StorageDevices />);
        //         break;
        //     case 'printer':
        //         setHtml(<Printers />);
        //         break;
        //     case 'ram':
        //         setHtml(<MemoryInfo />);
        //         break;
        //     case 'system-info':
        //         setHtml(<SystemInfo />);
        //         break;
        //     case 'usb':
        //         setHtml(<USB />);
        //         break;
        //     case 'wifi':
        //         setHtml(<WifiNetworks />);
        //         break;
        //     case 'windows':
        //         setHtml(<OS />);
        //         break;
        //     case 'config':
        //         setHtml(<Config />);
        //         break;
        //     default:
        //         break;
        // }
        
    }

    const cloneModal = () =>{
        setIsModalOpen(false);
    }

    const getData = () => {
        setConnecting(true);
        let url_factory = 'api-public/factory/listAll';
        let url_part = 'api-public/part/listAll';
        axios.get(`${config?.server}/${url_factory}`).then((res) => {
            let result = res.data.result;
            setFactory(result.map((x) => {
                return {
                    value: x._id,
                    label: x.name
                }
            }))
        }).catch((error) => {
            setLoading(false);
            setConnecting(false);
        });
        axios.get(`${config?.server}/${url_part}`).then((res) => {
            let result = res.data.result;
            setPart(result.map((x) => {
                return {
                    value: x._id,
                    label: x.name,
                }
            }))
        }).catch((error) => {
            setLoading(false);
            setConnecting(false);
        });
    }

    const getInformation = async () => {
        try {
            // const result = await ipcRenderer.invoke('information-computer');
            // setInformation(result)
        } catch (err) {
            console.error('Error:', err);
        }
    }

    useEffect(() => {
        getInformation();
        // setConfig(readConfig());
        getData();
        // writeConfig({
        //     version : pjson.version
        // });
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
        window.clientAPI.versions().then(version => {
            console.log("Version:", version);
        });
         window.clientAPI.requestConfig().then(config => {
            console.log("CONFIG:", config);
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
                {visible && (
                    <Alert message={message} type={type} />
                )}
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

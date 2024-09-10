import React, { useState } from 'react'
import { Alert, Button, Card, Form, Input, Modal } from 'antd';
import axios from 'axios';
import { useCookies } from 'react-cookie';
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
const si = window.require('systeminformation');
const { getInstalledApps } = window.require('get-installed-apps');


const Home = () => {
    const [loading, setLoading] = useState(false);
    const [visible, setVisible] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [html, setHtml] = useState();
    const [type, setType] = useState('success');
    const [message, setMessage] = useState('');
    const [cookies, setCookie, removeCookie] = useCookies(['username'], {
        doNotParse: true,
    });

    const api_url = cookies.server ? cookies.server : 'http://192.168.160.3:8003';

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

    const handleSendInfoSystem = (url, data = null) => {
        return axios.post(`${api_url}/${url}`, data);
    }
    const handleSendDeviceHistory = (url, data = null) => {
        return axios.post(`${api_url}/${url}`, data);
    }

    const onFinish = (values) => {
        setCookie('username', values.username)
        setLoading(true);
        si.get(obj)
        .then(system => {
            getInstalledApps().then(apps => {
                let info = {
                    ...system,
                    program     :   apps,
                    username    :   values.username
                }
                handleSendInfoSystem('api-public/device/create', info).then((response) => {
                    if(response.data.success){
                        let history = {
                            ...info,
                            device: response.data.result._id
                        }
                        handleSendDeviceHistory('api-public/device-history/create', history).then((response) => {
                            setLoading(false);
                            setVisible(true);
                            setType('success');
                            setMessage('Tải dữ liệu thành công')
                        }).catch((error) => {
                            setLoading(false);
                            setVisible(true);
                            setType('error');
                            setMessage('Tải dữ liệu thất bại')
                        });
                    }
                }).catch((error) => {
                    setLoading(false);
                    setVisible(true);
                    setType('error');
                    setMessage('Tải dữ liệu thất bại')
                });
            })
            
        }).catch((error) => {
            setLoading(false);
            setVisible(true);
            setType('error');
            setMessage('Không thể truy cập lấy thông tin thiết bị')
        });
    };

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
            default:
                break;
        }
        
    }

    const cloneModal = () =>{
        setIsModalOpen(false);
    }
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
                    backgroundColor: '#1a4c7b',
                    color: 'white',
                    boxShadow: '0 0 10px rgba(0, 0, 0, 0.1)',
                    display: 'flex',
                    justifyContent: 'center',
                    margin: '0px 10px 0px 10px'
                }}
            >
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
                
            </Card>
            <Card
                loading={loading}
                bordered={true}
                style={{
                    width: 400,
                    backgroundColor: '#1a4c7b',
                    color: 'white',
                    boxShadow: '0 0 10px rgba(0, 0, 0, 0.1)',
                    marginTop: '10px'
                }}
            >
                <Form
                    name="basic"
                    onFinish={onFinish}
                    onFinishFailed={onFinishFailed}
                    autoComplete="off"
                >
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
                    <Input defaultValue={cookies.username} />
                    </Form.Item>

                    <Form.Item
                    wrapperCol={{
                        offset: 8,
                        span: 16,
                    }}
                    >
                    <Button type="primary" htmlType="submit">
                        Submit
                    </Button>
                    </Form.Item>
                </Form>
                {visible && (
                    <Alert message={message} type={type} />
                )}
            </Card>

            <Modal width={800} title="Information" open={isModalOpen} onCancel={cloneModal}>
                {html}
            </Modal>
        </div>
    )
}

export default Home

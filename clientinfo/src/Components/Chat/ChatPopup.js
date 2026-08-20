import React, { useEffect, useRef, useState } from 'react';
import { Input, Button, Typography, Space } from 'antd';
import { SendOutlined, MessageOutlined, CustomerServiceOutlined, UserOutlined } from '@ant-design/icons';

const { Text } = Typography;

export default function ChatPopup() {
  const [messages, setMessages] = useState([
    { sender: 'admin', message: 'Xin chào! Tôi có thể hỗ trợ gì cho bạn?' }
  ]);
  const [inputVal, setInputVal] = useState('');
  const chatEndRef = useRef(null);

  useEffect(() => {
    if (window.clientAPI && window.clientAPI.onReceiveChat) {
      window.clientAPI.onReceiveChat((incomingMessage) => {
        setMessages((prev) => [...prev, { sender: 'admin', message: incomingMessage }]);
      });
    }
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    if (!inputVal.trim()) return;
    
    const text = inputVal.trim();
    setMessages((prev) => [...prev, { sender: 'user', message: text }]);
    
    if (window.clientAPI && window.clientAPI.sendChatToAdmin) {
      window.clientAPI.sendChatToAdmin(text);
    }
    
    setInputVal('');
  };

  return (
    <div style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      height: '100vh', 
      background: '#141414', 
      color: '#fff', 
      overflow: 'hidden' 
    }}>
      {/* Header Antd */}
      <div style={{ 
        padding: '12px 16px', 
        background: '#1f1f1f', 
        borderBottom: '1px solid #303030',
        display: 'flex',
        alignItems: 'center',
        gap: 8
      }}>
        <MessageOutlined style={{ color: '#5f5cf0', fontSize: 18 }} />
        <Text style={{ color: '#fff', fontWeight: 600, fontSize: 14 }}>Hỗ trợ trực tuyến từ Admin</Text>
      </div>
      
      {/* Khung chứa danh sách tin nhắn */}
      <div style={{ 
        flex: 1, 
        overflowY: 'auto', 
        padding: '16px', 
        display: 'flex', 
        flexDirection: 'column', 
        gap: 12 
      }}>
        {messages.map((item, idx) => {
          const isAdmin = item.sender === 'admin';
          return (
            <div 
              key={idx} 
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: isAdmin ? 'flex-start' : 'flex-end',
                width: '100%'
              }}
            >
              <Space size={6} style={{ marginBottom: 2 }}>
                {isAdmin ? <CustomerServiceOutlined style={{ color: '#5f5cf0', fontSize: 11 }} /> : <UserOutlined style={{ color: '#faad14', fontSize: 11 }} />}
                <Text type="secondary" style={{ fontSize: 10, color: '#8c8c8c' }}>
                  {isAdmin ? 'Admin' : 'Tôi (Agent)'}
                </Text>
              </Space>
              
              <div style={{
                background: isAdmin ? '#262626' : '#5f5cf0',
                color: '#fff',
                padding: '10px 14px',
                borderRadius: isAdmin ? '2px 12px 12px 12px' : '12px 2px 12px 12px',
                maxWidth: '85%',
                fontSize: 13,
                lineHeight: '1.5',
                wordBreak: 'break-word',
                boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
              }}>
                {item.message}
              </div>
            </div>
          );
        })}
        <div ref={chatEndRef} />
      </div>

      {/* Footer nhập tin nhắn Antd */}
      <div style={{ 
        padding: '12px 16px', 
        background: '#1f1f1f', 
        borderTop: '1px solid #303030', 
        display: 'flex', 
        gap: 8,
        alignItems: 'center'
      }}>
        <Input
          placeholder="Nhập nội dung trao đổi..."
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onPressEnter={handleSend}
          style={{ 
            background: '#141414', 
            borderColor: '#434343', 
            color: '#fff',
            borderRadius: 6,
            padding: '6px 12px'
          }}
          autoFocus
        />
        <Button 
          type="primary" 
          icon={<SendOutlined />} 
          onClick={handleSend} 
          style={{ 
            background: '#5f5cf0', 
            borderColor: '#5f5cf0',
            borderRadius: 6,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }} 
        />
      </div>
    </div>
  );
}
import React, { useEffect, useRef, useState } from 'react';
import { Button, Card, Typography, Space, message, Input } from 'antd';
import { DesktopOutlined, StopOutlined, FullscreenOutlined, FullscreenExitOutlined, SendOutlined, MessageOutlined, CloseOutlined } from '@ant-design/icons';
import { request } from '@/request';

const { Text } = Typography;

export default function RemoteViewer({ device }) {
  const [isRemoteActive, setIsRemoteActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  
  const [chatMessages, setChatMessages] = useState([
    { sender: 'admin', message: 'Xin chào, tôi có thể hỗ trợ gì cho bạn?' }
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [showChatDrawer, setShowChatDrawer] = useState(true); 
  
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const wsRef = useRef(null);
  const chatScrollRef = useRef(null);

  useEffect(() => {
    if (!isRemoteActive || !device?._id) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname;
    const wsUrl = `${protocol}//${host}:8003?deviceId=${device._id}&type=admin`;

    const ws = new WebSocket(wsUrl);
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('[Remote] Connected to relay server for device:', device._id);
    };

    ws.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer && canvasRef.current) {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const blob = new Blob([event.data], { type: 'image/jpeg' });
        const url = URL.createObjectURL(blob);
        const img = new Image();

        img.onload = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
        };
        img.src = url;
        return;
      }

      const handleTextData = async () => {
        try {
          let textData = event.data;
          if (textData instanceof Blob) {
            textData = await textData.text();
          }
          const parsed = JSON.parse(textData);
          if (parsed.type === 'chat') {
            setChatMessages((prev) => [...prev, { sender: parsed.sender || 'user', message: parsed.message }]);
          }
        } catch (e) {
          // Bỏ qua nếu không phải JSON hợp lệ
        }
      };
      handleTextData();
    };

    ws.onerror = (err) => {
      console.error('[Remote WS Error]:', err);
    };

    ws.onclose = () => {
      console.log('[Remote] Disconnected from relay server');
    };

    return () => {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    };
  }, [isRemoteActive, device?._id]);

  // Auto scroll xuống tin nhắn mới nhất
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages]);

  // Lắng nghe sự kiện thoát Fullscreen bằng phím ESC
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const handleToggleRemote = async () => {
    if (!device?._id) return;
    setLoading(true);

    try {
      if (!isRemoteActive) {
        const res = await request.post({
          entity: `device/start-remote/${device._id}`,
        });

        if (res && res.success) {
          setIsRemoteActive(true);
          message.success('Đã gửi lệnh bật remote thành công!');
        } 
      } else {
        await request.post({
          entity: `device/stop-remote/${device._id}`,
        });

        setIsRemoteActive(false);
        if (wsRef.current) {
          wsRef.current.close();
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        message.info('Đã dừng phiên remote.');
      }
    } catch (err) {
      console.error('Remote API Error:', err);
      message.error('Lỗi kết nối khi thay đổi trạng thái remote.');
    } finally {
      setLoading(false);
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch((err) => {
        message.error(`Không thể bật chế độ toàn màn hình: ${err.message}`);
      });
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleSendChat = () => {
    if (!inputMessage.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    
    const msgPayload = {
      type: 'chat',
      sender: 'admin',
      message: inputMessage.trim()
    };

    wsRef.current.send(JSON.stringify(msgPayload));
    setChatMessages((prev) => [...prev, { sender: 'admin', message: inputMessage.trim() }]);
    setInputMessage('');
  };

  const sendControlEvent = (action, e, extraData = {}) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    
    // 1. Tọa độ chuột so với thẻ canvas trên UI
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    // 2. Kích thước gốc của buffer ảnh do Agent gửi lên (ví dụ: nativeWidth x nativeHeight)
    const sourceWidth = canvas.width;   
    const sourceHeight = canvas.height; 

    // 3. Tính toán vùng hiển thị thực tế của ảnh bên trong canvas (do dùng object-fit: contain)
    const canvasDisplayWidth = rect.width;
    const canvasDisplayHeight = rect.height;

    const sourceAspect = sourceWidth / sourceHeight;
    const displayAspect = canvasDisplayWidth / canvasDisplayHeight;

    let renderWidth, renderHeight, offsetX = 0, offsetY = 0;

    if (displayAspect > sourceAspect) {
      // Bị dư khoảng đen ở 2 bên trái/phải (pillarbox)
      renderHeight = canvasDisplayHeight;
      renderWidth = renderHeight * sourceAspect;
      offsetX = (canvasDisplayWidth - renderWidth) / 2;
    } else {
      // Bị dư khoảng đen ở trên/dưới (letterbox)
      renderWidth = canvasDisplayWidth;
      renderHeight = renderWidth / sourceAspect;
      offsetY = (canvasDisplayHeight - renderHeight) / 2;
    }

    // Kiểm tra xem click có nằm vào vùng hiển thị của ảnh không hay bấm nhầm vào khoảng đen
    if (
      clickX < offsetX || clickX > offsetX + renderWidth ||
      clickY < offsetY || clickY > offsetY + renderHeight
    ) {
      return; // Bấm ngoài vùng hiển thị ảnh thì bỏ qua
    }

    // 4. Quy đổi tọa độ từ vùng ảnh hiển thị sang tọa độ thực tế trên màn hình Agent
    const scaleX = sourceWidth / renderWidth;
    const scaleY = sourceHeight / renderHeight;

    const x = Math.round((clickX - offsetX) * scaleX);
    const y = Math.round((clickY - offsetY) * scaleY);

    wsRef.current.send(JSON.stringify({
        action,
        x,
        y,
        ...extraData
    }));
  };

  return (
    <Card
      bordered={false}
      style={{
        borderRadius: 12,
        background: '#141414',
        boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.03)',
      }}
      title={
        <Space>
          <DesktopOutlined style={{ color: '#5f5cf0' }} />
          <Text style={{ color: '#fff', fontWeight: 500 }}>Màn hình điều khiển từ xa (Remote Desktop)</Text>
        </Space>
      }
      extra={
        <Space>
          {isRemoteActive && (
            <>
              <Button
                type={showChatDrawer ? 'primary' : 'default'}
                icon={<MessageOutlined />}
                onClick={() => setShowChatDrawer(!showChatDrawer)}
                style={!showChatDrawer ? { background: '#1f1f1f', color: '#fff', borderColor: '#434343' } : {}}
              >
                Chat hỗ trợ
              </Button>
              <Button
                type="default"
                icon={isFullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
                onClick={toggleFullscreen}
                style={{ background: '#1f1f1f', color: '#fff', borderColor: '#434343' }}
              >
                {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
              </Button>
            </>
          )}
          <Button
            type={isRemoteActive ? 'primary' : 'default'}
            danger={isRemoteActive}
            loading={loading}
            icon={isRemoteActive ? <StopOutlined /> : <DesktopOutlined />}
            onClick={handleToggleRemote}
          >
            {isRemoteActive ? 'Tắt Remote' : 'Bật Remote'}
          </Button>
        </Space>
      }
    >
      {isRemoteActive ? (
        <div 
          ref={containerRef} 
          style={{ 
            position: 'relative', // Quan trọng để định vị khung chat nổi bên trong
            display: 'flex',
            background: isFullscreen ? '#000' : 'transparent',
            padding: isFullscreen ? '20px' : '0',
            height: isFullscreen ? '100vh' : 'auto',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          {/* Khu vực Canvas hiển thị màn hình */}
          <div style={{ width: '100%', textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <canvas
              ref={canvasRef}
              width={1280}
              height={720}
              onClick={(e) => sendControlEvent('click', e)}
              onContextMenu={(e) => { e.preventDefault(); sendControlEvent('rightclick', e); }}
              onMouseDown={(e) => sendControlEvent('mousedown', e)}
              onMouseUp={(e) => sendControlEvent('mouseup', e)}
              onWheel={(e) => { e.preventDefault(); sendControlEvent('scroll', e, { direction: e.deltaY > 0 ? 'down' : 'up', amount: Math.abs(e.deltaY) }); }}
              style={{
                width: '100%',
                maxHeight: isFullscreen ? 'calc(100vh - 40px)' : '600px',
                objectFit: 'contain',
                border: '1px solid #333',
                borderRadius: '8px',
                cursor: 'crosshair',
                background: '#000'
              }}
            />
            {!isFullscreen && (
              <Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
                💡 Click trực tiếp lên màn hình để tương tác. Có thể bật/tắt khung chat nổi ở góc phải bất cứ lúc nào.
              </Text>
            )}
          </div>

          {/* Khung Chat Trực Tiếp dạng Floating Overlay (Góc phải màn hình) */}
          {showChatDrawer && (
            <div style={{ 
              position: 'absolute',
              bottom: isFullscreen ? 40 : 20,
              right: isFullscreen ? 40 : 20,
              width: 300, 
              background: '#1f1f1f', 
              borderRadius: 8, 
              border: '1px solid #444', 
              boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
              display: 'flex', 
              flexDirection: 'column',
              overflow: 'hidden',
              zIndex: 9999 // Đảm bảo luôn nằm trên cùng khi fullscreen
            }}>
              <div style={{ background: '#262626', padding: '10px 15px', borderBottom: '1px solid #333', fontWeight: 500, color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>💬 Trao đổi với máy trạm</span>
                <Button 
                  type="text" 
                  size="small" 
                  icon={<CloseOutlined style={{ color: '#fff' }} />} 
                  onClick={() => setShowChatDrawer(false)} 
                />
              </div>
              
              <div ref={chatScrollRef} style={{ flex: 1, padding: 12, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 400, minHeight: 200 }}>
                {chatMessages.map((item, index) => (
                  <div key={index} style={{ 
                    alignSelf: item.sender === 'admin' ? 'flex-end' : 'flex-start',
                    background: item.sender === 'admin' ? '#5f5cf0' : '#333',
                    color: '#fff',
                    padding: '8px 12px',
                    borderRadius: 8,
                    maxWidth: '85%',
                    fontSize: 13,
                    wordBreak: 'break-word'
                  }}>
                    <div style={{ fontSize: 10, opacity: 0.7, marginBottom: 2 }}>{item.sender === 'admin' ? 'Bạn (Admin)' : 'Máy trạm'}</div>
                    {item.message}
                  </div>
                ))}
              </div>

              <div style={{ padding: 10, borderTop: '1px solid #333', display: 'flex', gap: 6, background: '#191919' }}>
                <Input
                  placeholder="Nhập tin nhắn..."
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  onPressEnter={handleSendChat}
                  style={{ background: '#111', borderColor: '#444', color: '#fff' }}
                />
                <Button type="primary" icon={<SendOutlined />} onClick={handleSendChat} style={{ background: '#5f5cf0' }} />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div style={{ textAlign: 'center', padding: '40px 0', color: '#8c8c8c' }}>
          <DesktopOutlined style={{ fontSize: 48, marginBottom: 16, opacity: 0.5 }} />
          <p>Nhấn nút <b>*Bật Remote*</b> phía trên để kết nối và xem màn hình thiết bị này theo thời gian thực.</p>
        </div>
      )}
    </Card>
  );
}
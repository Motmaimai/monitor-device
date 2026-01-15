import React, { useEffect, useRef, useState } from 'react';
import { Card, Input, Typography } from 'antd';
import { request } from '@/request';

const { Text } = Typography;

export default function CmdConsole({ device }) {
  const [history, setHistory] = useState([]);
  const [command, setCommand] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  const PROMPT = 'CMD Agent:';

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history]);

  const executeCommand = async () => {
    if (!command.trim()) return;

    const cmd = command;
    setHistory((prev) => [...prev, { type: 'command', value: `${PROMPT} ${cmd}` }]);
    setLoading(true);

    try {
      // MOCK API – thay bằng websocket / api thật
      const data = await request.post({
        entity: `device/exec-cmd/${device._id}`,
        jsonData: { cmd: cmd },
      });
      if (data.success)
        setHistory((prev) => [...prev, { type: 'output', value: data.result.stdout }]);
      setCommand('');
    } catch (err) {
      setHistory((prev) => [...prev, { type: 'error', value: err.message }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      style={{
        padding: 12,
        background: '#000',
        color: '#fff',
        height: 200,
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'Consolas, monospace',
        overflowY: 'scroll',
      }}
    >
      {/* OUTPUT */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {history.map((item, index) => (
          <div key={index} style={{ whiteSpace: 'pre-wrap' }}>
            <Text
              style={{
                color:
                  item.type === 'error'
                    ? '#ff4d4f'
                    : item.type === 'command'
                    ? '#69c0ff'
                    : '#d9d9d9',
                fontFamily: 'inherit',
              }}
            >
              {item.value}
            </Text>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* INPUT */}
      <div style={{ display: 'flex', marginTop: 8 }}>
        <Text style={{ color: '#52c41a', width: 90 }}>{PROMPT}</Text>
        <Input
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          onPressEnter={executeCommand}
          bordered={false}
          disabled={loading}
          autoFocus
          style={{
            background: 'transparent',
            color: '#fff',
            fontFamily: 'inherit',
          }}
        />
      </div>
    </Card>
  );
}

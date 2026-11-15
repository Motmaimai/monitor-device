import { useEffect, useRef, useState } from 'react';
import { Button, Input, Space, Tag } from 'antd';
import { ClearOutlined, CloseCircleOutlined, SendOutlined } from '@ant-design/icons';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';

import { request } from '@/request';
import { API_BASE_URL } from '@/config/serverApiConfig';
import useLanguage from '@/locale/useLanguage';

const STATE_TONE = {
  running: 'processing',
  completed: 'success',
  failed: 'error',
  timed_out: 'warning',
  cancelled: 'default',
  queued: 'default',
};

// Terminal control: carriage returns so lines render correctly in xterm; stderr in red.
const toTerm = (text, stream) => {
  const normalized = (text || '').replace(/\r?\n/g, '\r\n');
  return stream === 'stderr' ? `\x1b[31m${normalized}\x1b[0m` : normalized;
};

export default function CmdConsole({ device }) {
  const translate = useLanguage();
  const containerRef = useRef(null);
  const termRef = useRef(null);
  const fitRef = useRef(null);
  const writeBufRef = useRef([]);
  const rafRef = useRef(null);
  const abortRef = useRef(null);
  const commandIdRef = useRef(null);

  const [command, setCommand] = useState('');
  const [status, setStatus] = useState('idle'); // idle | running
  const [lastState, setLastState] = useState(null);

  // --- xterm lifecycle (output pane only; we never auto-run a command on mount) ---
  useEffect(() => {
    const term = new Terminal({
      convertEol: false,
      cursorBlink: false,
      disableStdin: true,
      fontFamily: "Consolas, 'Courier New', monospace",
      fontSize: 13,
      scrollback: 5000,
      theme: { background: '#0b1220', foreground: '#d9e1ec', cursor: '#0b1220' },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(containerRef.current);
    try {
      fit.fit();
    } catch {
      /* container not measured yet */
    }
    term.writeln('\x1b[90m# ' + translate('cmd_console_hint') + '\x1b[0m');
    termRef.current = term;
    fitRef.current = fit;

    const onResize = () => {
      try {
        fit.fit();
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      abortRef.current?.abort();
      cancelAnimationFrame(rafRef.current);
      term.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Batched writes via requestAnimationFrame: avoids a render/write per chunk and keeps the
  // viewport where the user left it unless they are already at the bottom.
  const flush = () => {
    rafRef.current = null;
    const term = termRef.current;
    if (!term || writeBufRef.current.length === 0) return;
    const payload = writeBufRef.current.join('');
    writeBufRef.current = [];
    const buf = term.buffer.active;
    const wasAtBottom = buf.viewportY >= buf.baseY - 1;
    const prevY = buf.viewportY;
    term.write(payload, () => {
      if (wasAtBottom) term.scrollToBottom();
      else term.scrollToLine(prevY);
    });
  };

  const enqueue = (text) => {
    if (!text) return;
    writeBufRef.current.push(text);
    if (rafRef.current == null) rafRef.current = requestAnimationFrame(flush);
  };

  const writeNow = (text) => {
    termRef.current?.writeln(text);
  };

  const handleEvent = (evt) => {
    if (!evt || !evt.type) return;
    if (evt.type === 'chunk') {
      enqueue(toTerm(evt.data, evt.stream));
    } else if (evt.type === 'end') {
      flush();
      const state = evt.state || 'completed';
      setLastState(state);
      const code = evt.exitCode;
      const parts = [`[${translate(state) || state}]`];
      if (code !== null && code !== undefined) parts.push(`exit=${code}`);
      if (evt.truncated) parts.push(translate('output_truncated') || 'output truncated');
      if (evt.error) parts.push(evt.error);
      writeNow('\x1b[90m' + parts.join(' · ') + '\x1b[0m');
      setStatus('idle');
      commandIdRef.current = null;
    }
    // 'closed' and keep-alive pings need no action.
  };

  const consumeStream = async (commandId) => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const url = `${API_BASE_URL}device/exec-cmd/${device._id}/stream?commandId=${encodeURIComponent(commandId)}`;
    const res = await fetch(url, {
      headers: { token: window.localStorage.getItem('token') },
      signal: ctrl.signal,
    });
    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status}`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buffer.indexOf('\n\n')) >= 0) {
        const raw = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        raw.split('\n').forEach((line) => {
          if (line.startsWith('data:')) {
            const json = line.slice(5).trim();
            if (json) {
              try {
                handleEvent(JSON.parse(json));
              } catch {
                /* skip invalid frame */
              }
            }
          }
        });
      }
    }
  };

  const run = async () => {
    const cmd = command.trim();
    if (!cmd || status === 'running') return;
    writeNow('\x1b[36mCMD> ' + cmd + '\x1b[0m');
    setCommand('');
    setStatus('running');
    setLastState('running');
    try {
      const data = await request.post({
        entity: `device/exec-cmd/${device._id}/start`,
        jsonData: { cmd },
      });
      const commandId = data?.result?.commandId;
      if (!data?.success || !commandId) {
        throw new Error(data?.message || translate('command_start_failed') || 'Failed to start command');
      }
      commandIdRef.current = commandId;
      await consumeStream(commandId);
      // If the stream closed without an explicit end event, settle the UI.
      if (commandIdRef.current) {
        setStatus('idle');
        commandIdRef.current = null;
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        writeNow('\x1b[31m' + (err.message || String(err)) + '\x1b[0m');
      }
      setStatus('idle');
      setLastState('failed');
      commandIdRef.current = null;
    }
  };

  const cancel = async () => {
    const commandId = commandIdRef.current;
    abortRef.current?.abort();
    setStatus('idle');
    if (commandId) {
      try {
        await request.post({
          entity: `device/exec-cmd/${device._id}/cancel`,
          jsonData: { commandId },
        });
      } catch {
        /* best effort */
      }
      writeNow('\x1b[33m[' + (translate('cancelled') || 'cancelled') + ']\x1b[0m');
    }
    commandIdRef.current = null;
  };

  const clear = () => termRef.current?.clear();

  return (
    <div className="md-cmd">
      <div className="md-cmd__bar">
        <Space size={8} align="center">
          <span className="md-cmd__title">CMD Agent</span>
          {lastState && <Tag color={STATE_TONE[lastState] || 'default'}>{translate(lastState) || lastState}</Tag>}
        </Space>
        <Button size="small" icon={<ClearOutlined />} onClick={clear}>
          {translate('clear')}
        </Button>
      </div>

      <div ref={containerRef} className="md-cmd__term" />

      <div className="md-cmd__input">
        <Input
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          onPressEnter={run}
          disabled={status === 'running'}
          placeholder={translate('type_a_command')}
          prefix={<span style={{ color: '#52c41a', fontFamily: 'monospace' }}>CMD&gt;</span>}
        />
        {status === 'running' ? (
          <Button danger icon={<CloseCircleOutlined />} onClick={cancel}>
            {translate('cancel')}
          </Button>
        ) : (
          <Button type="primary" icon={<SendOutlined />} onClick={run} disabled={!command.trim()}>
            {translate('run')}
          </Button>
        )}
      </div>
    </div>
  );
}

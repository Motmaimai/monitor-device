import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Segmented, Space, Tag } from 'antd';
import { DesktopOutlined, PoweroffOutlined } from '@ant-design/icons';

import { request } from '@/request';
import { API_BASE_URL } from '@/config/serverApiConfig';
import useLanguage from '@/locale/useLanguage';

const STATE_TONE = {
  pending_consent: 'warning',
  connecting: 'processing',
  active: 'success',
  ended: 'default',
  declined: 'error',
  failed: 'error',
  timed_out: 'warning',
};

/**
 * Remote desktop viewer (WebRTC controller side). It performs the full signaling handshake and
 * renders the remote video track when a device "host" peer connects. The host (screen capture +
 * input injection) runs in the Windows desktop app and is a PENDING integration — see
 * docs/remote-desktop-design.md. Until a host connects, this view honestly shows "waiting for host"
 * and never fabricates a stream. Nothing starts until the operator clicks Connect.
 */
export default function RemoteDesktop({ device }) {
  const translate = useLanguage();
  const [mode, setMode] = useState('view'); // 'view' | 'control'
  const [state, setState] = useState('idle');
  const [notice, setNotice] = useState(null);
  const [connected, setConnected] = useState(false);
  const [hostStage, setHostStage] = useState(null);

  const videoRef = useRef(null);
  const pcRef = useRef(null);
  const abortRef = useRef(null);
  const sessionRef = useRef(null);
  const dataRef = useRef(null);

  const postSignal = (payload) =>
    request
      .post({ entity: `device/remote/${device._id}/signal`, jsonData: { ...payload, sessionId: sessionRef.current } })
      .catch(() => undefined);

  const teardown = async (sendBye = true) => {
    abortRef.current?.abort();
    abortRef.current = null;
    try {
      pcRef.current?.close();
    } catch {
      /* ignore */
    }
    pcRef.current = null;
    dataRef.current = null;
    if (sessionRef.current) {
      if (sendBye) await postSignal({ from: 'controller', type: 'bye' });
      try {
        await request.post({
          entity: `device/remote/${device._id}/end`,
          jsonData: { sessionId: sessionRef.current },
        });
      } catch {
        /* best effort */
      }
    }
    sessionRef.current = null;
    setConnected(false);
    setState('idle');
    setHostStage(null);
  };

  useEffect(() => () => teardown(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSignalEvent = async (evt) => {
    const pc = pcRef.current;
    if (!pc) return;
    try {
      if (evt.type === 'answer' && evt.data) {
        await pc.setRemoteDescription(new RTCSessionDescription(evt.data));
      } else if (evt.type === 'ice' && evt.data) {
        await pc.addIceCandidate(new RTCIceCandidate(evt.data));
      } else if (evt.type === 'state') {
        setState(evt.state);
        if (['ended', 'declined', 'failed', 'timed_out'].includes(evt.state)) teardown(false);
      } else if (evt.type === 'hoststatus') {
        setHostStage(evt.data?.stage || null);
        if (evt.data?.stage === 'capture_failed') {
          setNotice(`${translate('remote_capture_failed') || 'Device screen capture failed'}${evt.data?.detail ? ': ' + evt.data.detail : ''}`);
        }
      }
    } catch {
      /* ignore malformed signaling */
    }
  };

  const openSignaling = async () => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const url = `${API_BASE_URL}device/remote/${device._id}/stream?sessionId=${encodeURIComponent(
      sessionRef.current
    )}&role=controller`;
    const res = await fetch(url, { headers: { token: window.localStorage.getItem('token') }, signal: ctrl.signal });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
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
                handleSignalEvent(JSON.parse(json));
              } catch {
                /* skip */
              }
            }
          }
        });
      }
    }
  };

  const connect = async () => {
    setNotice(null);
    setState('connecting');
    try {
      const created = await request.post({
        entity: `device/remote/${device._id}/create`,
        jsonData: { mode },
      });
      if (!created?.success || !created.result?.sessionId) {
        throw new Error(created?.message || translate('remote_create_failed'));
      }
      sessionRef.current = created.result.sessionId;
      const iceServers = created.result.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }];

      if (created.result.hostAvailable === false) {
        // Honest degrade: the device cannot host a remote peer yet.
        setNotice(created.message || translate('remote_host_unavailable'));
      }

      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;
      // Receive the device screen.
      pc.addTransceiver('video', { direction: 'recvonly' });
      pc.ontrack = (e) => {
        if (videoRef.current) videoRef.current.srcObject = e.streams[0];
        setConnected(true);
        setState('active');
        postSignal({ from: 'controller', type: 'active' });
      };
      pc.onicecandidate = (e) => {
        if (e.candidate) postSignal({ from: 'controller', type: 'ice', data: e.candidate.toJSON() });
      };
      pc.onconnectionstatechange = () => {
        if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) {
          setConnected(false);
        }
      };

      // Full-control input is sent over a data channel (host validates + injects).
      if (mode === 'control') {
        const dc = pc.createDataChannel('input');
        dataRef.current = dc;
      }

      const offer = await pc.createOffer({ offerToReceiveVideo: true });
      await pc.setLocalDescription(offer);
      await postSignal({ from: 'controller', type: 'offer', data: { type: offer.type, sdp: offer.sdp } });

      openSignaling().catch(() => undefined);
    } catch (err) {
      setNotice(err.message || String(err));
      setState('failed');
      teardown(false);
    }
  };

  const sendInput = (payload) => {
    const dc = dataRef.current;
    if (dc && dc.readyState === 'open') {
      try {
        dc.send(JSON.stringify(payload));
      } catch {
        /* ignore */
      }
    }
  };

  // Normalised pointer coordinates (0..1) so the host can scale to its own resolution.
  const onPointer = (e) => {
    if (mode !== 'control' || !connected) return;
    const rect = e.currentTarget.getBoundingClientRect();
    sendInput({
      kind: 'mouse',
      action: e.type,
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
      button: e.button,
    });
  };

  const running = state !== 'idle';

  return (
    <div className="md-remote">
      <div className="md-remote__bar">
        <Space size={8} align="center">
          <DesktopOutlined />
          <span className="md-remote__title">Remote Desktop</span>
          <Tag color="blue">Beta</Tag>
          {running && <Tag color={STATE_TONE[state] || 'default'}>{translate(state) || state}</Tag>}
        </Space>
        <Space size={8}>
          <Segmented
            value={mode}
            onChange={setMode}
            disabled={running}
            options={[
              { label: translate('view_only') || 'View only', value: 'view' },
              { label: translate('full_control') || 'Full control', value: 'control' },
            ]}
          />
          {running ? (
            <Button danger icon={<PoweroffOutlined />} onClick={() => teardown(true)}>
              {translate('disconnect') || 'Disconnect'}
            </Button>
          ) : (
            <Button type="primary" icon={<DesktopOutlined />} onClick={connect}>
              {translate('connect') || 'Connect'}
            </Button>
          )}
        </Space>
      </div>

      {notice && (
        <Alert type="warning" showIcon style={{ margin: '8px 10px' }} message={notice} />
      )}

      <div className="md-remote__stage">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="md-remote__video"
          onMouseMove={onPointer}
          onMouseDown={onPointer}
          onMouseUp={onPointer}
        />
        {!connected && (
          <div className="md-remote__placeholder">
            {running
              ? `${translate('remote_waiting_host') || 'Waiting for the device to connect…'}${
                  hostStage ? ` (${translate('remote_stage_' + hostStage) || hostStage})` : ''
                }`
              : translate('remote_idle_hint') || 'Click Connect to request a remote session (requires consent on the device).'}
          </div>
        )}
      </div>
    </div>
  );
}

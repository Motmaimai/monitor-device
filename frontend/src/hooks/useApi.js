import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from '@/request';

/*
  GET an endpoint and expose { data, error, loading, updatedAt, reload }.

  - request.get never throws; it resolves { success:false, message } on failure, which becomes
    `error` instead of being silently ignored.
  - Only the latest call may write state, so a slow earlier response cannot overwrite a newer one.
*/
export default function useApi(entity, options, { enabled = true } = {}) {
  const [state, setState] = useState({ data: undefined, error: null, loading: enabled, updatedAt: null });
  const callId = useRef(0);
  const key = JSON.stringify(options || {});

  const load = useCallback(async () => {
    const id = ++callId.current;
    setState((s) => ({ ...s, loading: true }));
    const res = await request.get({ entity, options: JSON.parse(key) });
    if (id !== callId.current) return;
    if (res && res.success) {
      setState({ data: res.result, error: null, loading: false, updatedAt: new Date() });
    } else {
      setState((s) => ({
        ...s,
        error: (res && res.message) || 'Request failed',
        loading: false,
      }));
    }
  }, [entity, key]);

  useEffect(() => {
    if (enabled) load();
    return () => {
      // Invalidate in-flight calls on unmount / param change.
      callId.current += 1;
    };
  }, [load, enabled]);

  return { ...state, reload: load };
}

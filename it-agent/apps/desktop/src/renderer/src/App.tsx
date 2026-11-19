import { useEffect, useMemo, useRef, useState } from 'react'
import { ConfigProvider, App as AntApp, theme } from 'antd'
import type { AppSettings } from '@shared/ipc'
import { sysapi } from './lib/api'
import AgentPanel from './Components/AgentPanel/AgentPanel'
import UpdateBanner from './Components/Updates/UpdateBanner'
import UsbPrompt from './Components/USB/UsbPrompt'

/**
 * Compact portrait shell. No live telemetry, no polling: AgentPanel loads its data
 * once on mount and on explicit Refresh, and reacts to agent connection events.
 */
export default function App(): React.JSX.Element {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const initialSettings = useRef<Promise<AppSettings> | null>(null)

  // One-shot settings read for the theme, plus react to changes made elsewhere.
  useEffect(() => {
    let mounted = true
    initialSettings.current ??= sysapi.getSettings()
    initialSettings.current
      .then((s) => {
        if (mounted) setSettings(s)
      })
      .catch(() => {})
    const off = sysapi.onSettingsChange((s) => {
      if (mounted) setSettings(s)
    })
    return () => {
      mounted = false
      off()
    }
  }, [])

  const isDark = settings?.theme !== 'light'
  useEffect(() => {
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
  }, [isDark])

  const themeConfig = useMemo(
    () => ({
      algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
      token: {
        colorPrimary: settings?.accentColor || '#3b82f6',
        borderRadius: 6,
        // Compact monitoring window: smaller base text and controls.
        fontSize: 12,
        controlHeight: 30,
        colorBgBase: isDark ? '#0b1220' : '#f1f5f9',
        colorBgContainer: isDark ? '#111827' : '#ffffff',
        colorBorder: isDark ? '#273449' : '#cbd5e1',
        colorText: isDark ? '#f8fafc' : '#0f172a',
        colorTextSecondary: isDark ? '#94a3b8' : '#475569',
        colorSuccess: '#22c55e',
        colorWarning: '#f59e0b',
        colorError: '#ef4444',
        controlHeightSM: 24,
        fontFamily: "'Segoe UI', sans-serif"
      }
    }),
    [isDark, settings?.accentColor]
  )

  return (
    <ConfigProvider theme={themeConfig}>
      <AntApp>
        <UpdateBanner />
        <UsbPrompt />
        <AgentPanel />
      </AntApp>
    </ConfigProvider>
  )
}

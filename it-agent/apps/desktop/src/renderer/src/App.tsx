import { useEffect, useMemo, useState } from 'react'
import { ConfigProvider, App as AntApp, theme } from 'antd'
import type { AppSettings } from '@shared/ipc'
import { sysapi } from './lib/api'
import AgentPanel from './Components/AgentPanel/AgentPanel'
import UpdateBanner from './Components/Updates/UpdateBanner'
import UsbPrompt from './Components/Usb/UsbPrompt'

/**
 * Compact portrait shell. No live telemetry, no polling: AgentPanel loads its data
 * once on mount and on explicit Refresh, and reacts to agent connection events.
 */
export default function App(): React.JSX.Element {
  const [settings, setSettings] = useState<AppSettings | null>(null)

  // One-shot settings read for the theme, plus react to changes made elsewhere.
  useEffect(() => {
    let mounted = true
    sysapi
      .getSettings()
      .then((s) => {
        if (mounted) setSettings(s)
      })
      .catch(() => {})
    const off = sysapi.onSettingsChange((s) => setSettings(s))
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
        controlHeight: 28,
        controlHeightSM: 24,
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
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

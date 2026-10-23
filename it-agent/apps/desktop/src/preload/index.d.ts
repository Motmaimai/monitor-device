import type { SysApi, UpdaterApi, AgentApi } from '@shared/ipc'

declare global {
  interface Window {
    sysapi: SysApi
    updater: UpdaterApi
    agent: AgentApi
  }
}

export {}

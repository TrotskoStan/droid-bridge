interface StatusBarProps {
  statusText: string
  deviceModel?: string
}

export function StatusBar({ statusText, deviceModel }: StatusBarProps) {
  return (
    <footer className="statusbar">
      <span>{statusText}</span>
      <span>{deviceModel ? `USB · MTP (${deviceModel})` : 'Ожидание USB'}</span>
    </footer>
  )
}

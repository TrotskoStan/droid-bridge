interface EmptyStateProps {
  loading: boolean
  error: string | null
  onConnect: () => void
}

export function EmptyState({ loading, error, onConnect }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <h3>Android не подключён</h3>
      <p>
        Подключите телефон по кабелю, разблокируйте экран и выберите режим
        «Передача файлов».
      </p>
      {error && <div className="error-box">{error}</div>}
      <button className="btn btn--primary" onClick={onConnect} disabled={loading}>
        {loading ? 'Поиск устройства...' : 'Подключить телефон'}
      </button>
    </div>
  )
}

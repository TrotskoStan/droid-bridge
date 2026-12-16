import type { Crumb, ViewMode } from '../../types/mtp'

interface ToolbarProps {
  connected: boolean
  crumbs: Crumb[]
  viewMode: ViewMode
  disabled: boolean
  onBack: () => void
  onNavigateCrumb: (folderId: number, nextCrumbs: Crumb[]) => void
  onChangeViewMode: (mode: ViewMode) => void
  onOpenNewFolder: () => void
  onUploadClick: () => void
  onConnect: () => void
}

export function Toolbar({
  connected,
  crumbs,
  viewMode,
  disabled,
  onBack,
  onNavigateCrumb,
  onChangeViewMode,
  onOpenNewFolder,
  onUploadClick,
  onConnect
}: ToolbarProps) {
  return (
    <header className="toolbar">
      <div className="toolbar__left">
        {connected && crumbs.length > 1 && (
          <button
            className="btn"
            title="Назад"
            disabled={disabled}
            onClick={onBack}
          >
            ←
          </button>
        )}
        <div className="breadcrumbs">
          {connected &&
            crumbs.map((c, idx) => (
              <span
                key={c.id}
                onClick={() => onNavigateCrumb(c.id, crumbs.slice(0, idx + 1))}
              >
                {idx > 0 ? `/ ${c.name}` : c.name}
              </span>
            ))}
        </div>
      </div>

      <div className="toolbar__right">
        {connected && (
          <>
            <div className="view-toggle">
              <button
                title="Список"
                className={viewMode === 'list' ? 'active' : ''}
                onClick={() => onChangeViewMode('list')}
              >
                ☰
              </button>
              <button
                title="Сетка"
                className={viewMode === 'grid' ? 'active' : ''}
                onClick={() => onChangeViewMode('grid')}
              >
                ⊞
              </button>
            </div>

            <button
              className="btn"
              title="Новая папка"
              disabled={disabled}
              onClick={onOpenNewFolder}
            >
              + 📁
            </button>

            <button
              className="btn btn--primary"
              disabled={disabled}
              onClick={onUploadClick}
            >
              ↑ Загрузить
            </button>
          </>
        )}

        <button
          className="btn"
          title={connected ? 'Переподключить' : 'Подключить USB'}
          onClick={onConnect}
          disabled={disabled}
        >
          {connected ? '↻' : 'Подключить USB'}
        </button>
      </div>
    </header>
  )
}

import type { TransferState } from '../../types/mtp'
import { formatBytes } from '../../utils/format'

interface TransferPanelProps {
  transfer: TransferState
  onCancel: () => void
}

export function TransferPanel({ transfer, onCancel }: TransferPanelProps) {
  return (
    <div className="transfer-panel">
      <div className="transfer-panel__top">
        <span>
          {transfer.direction === 'download' ? '↓ Скачивание:' : '↑ Загрузка:'}{' '}
          <strong>{transfer.label}</strong>
        </span>
        <button className="btn btn--danger" onClick={onCancel}>
          Отменить
        </button>
      </div>
      <div className="transfer-panel__bar">
        <div className="fill" style={{ width: `${transfer.percent}%` }} />
      </div>
      <div className="transfer-panel__meta">
        <span>
          {transfer.percent}% ({formatBytes(transfer.sent)} /{' '}
          {formatBytes(transfer.total)})
        </span>
        <span>
          {transfer.speed} · {transfer.eta}
        </span>
      </div>
    </div>
  )
}

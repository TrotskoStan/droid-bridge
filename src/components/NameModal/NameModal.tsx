import type { ModalMode } from '../../types/mtp'

interface NameModalProps {
  mode: ModalMode
  value: string
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  onClose: () => void
}

export function NameModal({
  mode,
  value,
  onChange,
  onSubmit,
  onClose
}: NameModalProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = value.trim()
    if (!trimmed) return
    onSubmit(trimmed)
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h4>{mode === 'mkdir' ? 'Новая папка на телефоне' : 'Переименовать'}</h4>
        <input
          autoFocus
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Введите имя..."
        />
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn btn--primary">
            Сохранить
          </button>
        </div>
      </form>
    </div>
  )
}

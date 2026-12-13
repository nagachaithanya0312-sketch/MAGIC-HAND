import type { MagicTheme } from '../types'

interface ThemePortalSelectorProps {
  visible: boolean
  activeTheme: MagicTheme
  selectedTheme: MagicTheme | null
  onSelectTheme: (theme: MagicTheme) => void
}

export function ThemePortalSelector({
  visible,
  activeTheme,
  selectedTheme,
  onSelectTheme,
}: ThemePortalSelectorProps) {
  return (
    <div
      className={`theme-portal-stage ${visible ? 'is-visible' : ''}`}
      data-theme={activeTheme}
      aria-hidden={!visible}
    >
      <p className="portal-eyebrow">Choose your atmosphere</p>

      <div className="portal-pair" role="group" aria-label="Theme selection">
        <button
          type="button"
          className={`portal-choice portal-black ${selectedTheme === 'black' ? 'is-selected' : ''}`}
          onClick={() => onSelectTheme('black')}
          aria-pressed={selectedTheme === 'black'}
          tabIndex={visible ? 0 : -1}
        >
          <span className="portal-orb portal-orb-black" aria-hidden="true">
            <span className="portal-orb-ring" />
            <span className="portal-orb-core" />
            <span className="portal-orb-spark s1" />
            <span className="portal-orb-spark s2" />
            <span className="portal-orb-spark s3" />
          </span>
          <span className="portal-name">BLACK MAGIC</span>
          <span className="portal-caption">Neon luminescence</span>
        </button>

        <button
          type="button"
          className={`portal-choice portal-white ${selectedTheme === 'white' ? 'is-selected' : ''}`}
          onClick={() => onSelectTheme('white')}
          aria-pressed={selectedTheme === 'white'}
          tabIndex={visible ? 0 : -1}
        >
          <span className="portal-orb portal-orb-white" aria-hidden="true">
            <span className="portal-orb-ring" />
            <span className="portal-orb-core" />
            <span className="portal-orb-spark s1" />
            <span className="portal-orb-spark s2" />
            <span className="portal-orb-spark s3" />
          </span>
          <span className="portal-name">WHITE MAGIC</span>
          <span className="portal-caption">Pastel calligraphy</span>
        </button>
      </div>
    </div>
  )
}

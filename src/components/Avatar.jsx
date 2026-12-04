import { hueOf, initials } from '../ui.js'

export default function Avatar({ name, size = 'md' }) {
  return (
    <span className={`avatar avatar-${size}`} style={{ '--hue': hueOf(name) }} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

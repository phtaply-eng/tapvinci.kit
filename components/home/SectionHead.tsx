export function SectionHead({ label, title, id }: { label: string; title: string; id?: string }) {
  return (
    <div className="tv-head tv-rise">
      <p className="tv-label">
        <span className="tv-label-line" aria-hidden="true" />
        {label}
      </p>
      <h2 id={id} className="tv-h2">
        {title}
      </h2>
    </div>
  )
}

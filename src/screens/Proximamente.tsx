export function Proximamente({ title, text }: { title: string; text: string }) {
  return (
    <section className="card">
      <p className="eyebrow">Próximamente</p>
      <h1>{title}</h1>
      <p className="muted">{text}</p>
    </section>
  )
}

export function TitleSlide() {
  return (
    <div className="title-slide">
      <div className="snow" aria-hidden="true">
        {Array.from({ length: 60 }, (_, i) => (
          <span
            key={i}
            style={{
              left: `${(i * 37) % 100}%`,
              animationDuration: `${8 + ((i * 7) % 10)}s`,
              animationDelay: `${-((i * 13) % 14)}s`,
              fontSize: `${14 + ((i * 5) % 22)}px`,
            }}
          >
            ❄
          </span>
        ))}
      </div>
      <p className="eyebrow">Groningen Microsoft data meetup ★ Christmas lighting talks.</p>
      <h1>Beyond the Dashboard</h1>
      <h2>Unleashing the power of Fabric Apps</h2>
      <p className="speaker">Anco van den Berg</p>
    </div>
  );
}

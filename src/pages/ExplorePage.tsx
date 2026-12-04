import { useEffect } from "react";
import { Link } from "react-router";
import { useSite } from "../context/SiteData";

export function ExplorePage() {
  const { categories, photos, settings } = useSite();

  useEffect(() => {
    document.title = `Explore · ${settings.name}`;
  }, [settings.name]);

  return (
    <>
      <header className="page-head center">
        <h1>Explore our work</h1>
        <p>{categories.length} kinds of shoots. Tap one to see the full gallery.</p>
      </header>
      <div className="explore-grid">
        {categories.map((c) => {
          const list = photos.filter((p) => p.categoryId === c.id);
          const cover = list.find((p) => p.id === c.coverPhotoId) ?? list.find((p) => !p.sample) ?? list[0];
          return (
            <Link
              key={c.id}
              to={`/c/${c.slug}`}
              className="explore-card"
              style={{ background: `linear-gradient(135deg, ${c.tones[0]}, ${c.tones[1]})` }}
            >
              {cover && <img src={cover.src} alt="" loading="lazy" />}
              <div className="explore-card-text">
                <h2>{c.name}</h2>
                <span>
                  {list.length} {list.length === 1 ? "photo" : "photos"}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}

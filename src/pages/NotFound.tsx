import { Link } from "react-router";

export function NotFound() {
  return (
    <div className="empty">
      <h2>We couldn't find that page</h2>
      <p>It may have been moved or renamed.</p>
      <Link to="/" className="btn btn-primary">
        Back to the gallery
      </Link>
    </div>
  );
}

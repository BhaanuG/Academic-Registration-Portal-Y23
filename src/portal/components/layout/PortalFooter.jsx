import { Link } from "react-router";
import { HOME } from "../../utils/routes";
export default function PortalFooter({ returnTo }) {
  return (
    <footer>
      <span>Koneru Lakshmaiah Education Foundation</span>
      <Link to="/4-2/Developer/G-Bhaanu-Sai.php" state={{ from: returnTo || HOME }}>
        Designed &amp; Developed by GBS
      </Link>
      <span>Academic Registration Portal · CSE-2</span>
    </footer>
  );
}

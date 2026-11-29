import type { MetadataRoute } from "next";

/**
 * robots.txt : strict minimum (audit F5). Aucun chemin sensible n'y est liste : robots.txt est public
 * et ne protege rien ; il ne ferait que cartographier les espaces de roles. Les espaces prives sont
 * proteges par le middleware (authentification et roles du jeton) et l'API, pas par Disallow.
 */
export default function robots(): MetadataRoute.Robots {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    sitemap: `${base}/sitemap.xml`,
  };
}

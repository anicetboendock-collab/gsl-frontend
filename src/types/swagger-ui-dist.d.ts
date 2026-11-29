/**
 * `swagger-ui-dist` ne publie aucune declaration de type (paquet purement
 * JS, distribue comme bundle UMD destine a l'origine a une balise
 * <script>). Declaration minimale (uniquement ce qu'utilise
 * src/app/api-docs/page.tsx) pour permettre l'import dynamique cote client
 * sans desactiver le typage strict du projet.
 */
interface SwaggerUIBundleOptions {
  url: string;
  domNode: Element;
  deepLinking?: boolean;
  presets?: unknown[];
  plugins?: unknown[];
  layout?: string;
}

interface SwaggerUIBundleFn {
  (options: SwaggerUIBundleOptions): unknown;
  presets: { apis: unknown };
  plugins: { DownloadUrl: unknown };
}

declare module "swagger-ui-dist/swagger-ui-bundle.js" {
  const SwaggerUIBundle: SwaggerUIBundleFn;
  export default SwaggerUIBundle;
}

declare module "swagger-ui-dist/swagger-ui-standalone-preset.js" {
  const SwaggerUIStandalonePreset: unknown;
  export default SwaggerUIStandalonePreset;
}

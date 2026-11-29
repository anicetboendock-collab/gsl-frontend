/**
 * Schemas d'architecture de deploiement du guide technique (chapitre 25), dans le style des diagrammes
 * Eraser : fond quadrille de points, cartes arrondies avec pastille d'icone, groupes en pointilles etiquetes,
 * liens annotes. Couleurs du logo (bleu #0050B8, jaune #F0C000, rouge #E80000) et gris neutres.
 *
 *   npx tsx scripts/diagrams-deploiement.ts
 *
 * Ecrit docs/technical-guide/images/deploiement-*.svg (vectoriel : net a l'impression du PDF).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = join(process.cwd(), "docs", "technical-guide", "images");

const SANS = "Inter, 'Helvetica Neue', Arial, sans-serif";
const MONO = "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace";

type Tone = { stroke: string; fill: string; tint: string; text: string };
type ToneName = "blue" | "yellow" | "red" | "slate" | "green";
const TONES: Record<ToneName, Tone> = {
  blue: { stroke: "#0050B8", fill: "#0050B8", tint: "#EAF1FB", text: "#0B3A80" },
  yellow: { stroke: "#C99A00", fill: "#F0C000", tint: "#FFF7D6", text: "#6B5200" },
  red: { stroke: "#C40000", fill: "#E80000", tint: "#FDECEC", text: "#8A0000" },
  slate: { stroke: "#475569", fill: "#475569", tint: "#EEF2F6", text: "#1E293B" },
  green: { stroke: "#15803D", fill: "#16A34A", tint: "#E8F6EC", text: "#14532D" },
};

/** Icones au trait (24 x 24), d'apres le jeu Lucide. */
const ICONS: Record<string, string> = {
  users:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  network:
    '<rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/>',
  badge:
    '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>',
  laptop:
    '<path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
  refresh:
    '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  database:
    '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  box:
    '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="M3.3 7 12 12l8.7-5"/><path d="M12 22V12"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  terminal: '<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
  server:
    '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 6h.01"/><path d="M6 18h.01"/>',
  archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  folder:
    '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  git: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>',
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

class Diagram {
  private layers: { groups: string[]; edges: string[]; nodes: string[]; chips: string[] } = {
    groups: [],
    edges: [],
    nodes: [],
    chips: [],
  };
  constructor(
    private width: number,
    private height: number,
    private title: string,
    private subtitle: string,
  ) {}

  group(x: number, y: number, w: number, h: number, label: string, tone: ToneName, caption?: string) {
    const t = TONES[tone];
    const pillW = label.length * 8.4 + 30;
    this.layers.groups.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="20" fill="${t.tint}" fill-opacity="0.55" stroke="${t.stroke}" stroke-opacity="0.55" stroke-width="1.6" stroke-dasharray="7 6"/>` +
        `<rect x="${x + 18}" y="${y - 15}" width="${pillW}" height="30" rx="15" fill="${t.fill}"/>` +
        `<text x="${x + 18 + pillW / 2}" y="${y + 5}" text-anchor="middle" font-family="${SANS}" font-size="14.5" font-weight="700" fill="${tone === "yellow" ? "#1C1C1C" : "#FFFFFF"}">${esc(label)}</text>` +
        (caption
          ? `<rect x="${x + w - 30 - caption.length * 7.6}" y="${y - 12}" width="${caption.length * 7.6 + 20}" height="24" rx="12" fill="#FFFFFF" stroke="${t.stroke}" stroke-opacity="0.45"/>` +
            `<text x="${x + w - 20}" y="${y + 4.5}" text-anchor="end" font-family="${MONO}" font-size="12.5" fill="${t.text}">${esc(caption)}</text>`
          : ""),
    );
  }

  /** Carte : pastille d'icone a gauche, titre, lignes en police a chasse fixe. Renvoie ses ancrages. */
  node(x: number, y: number, w: number, icon: string, tone: ToneName, title: string, lines: string[] = []) {
    const t = TONES[tone];
    const h = 64 + Math.max(0, lines.length) * 19;
    const body = lines
      .map(
        (l, i) =>
          `<text x="${x + 76}" y="${y + 58 + i * 19}" font-family="${MONO}" font-size="12.5" fill="#475569">${esc(l)}</text>`,
      )
      .join("");
    this.layers.nodes.push(
      `<g filter="url(#shadow)"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#FFFFFF" stroke="#DDE3EA" stroke-width="1.4"/></g>` +
        `<rect x="${x}" y="${y + 14}" width="4" height="${h - 28}" rx="2" fill="${t.fill}"/>` +
        `<rect x="${x + 18}" y="${y + 16}" width="44" height="44" rx="11" fill="${t.tint}" stroke="${t.stroke}" stroke-opacity="0.35"/>` +
        `<g transform="translate(${x + 28} ${y + 26})" fill="none" stroke="${t.stroke}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon] ?? ""}</g>` +
        `<text x="${x + 76}" y="${y + 35}" font-family="${SANS}" font-size="17" font-weight="650" fill="#0F172A">${esc(title)}</text>` +
        body,
    );
    return {
      left: { x, y: y + h / 2 },
      right: { x: x + w, y: y + h / 2 },
      top: { x: x + w / 2, y },
      bottom: { x: x + w / 2, y: y + h },
      x,
      y,
      w,
      h,
    };
  }

  /** Lien orthogonal a coins arrondis, avec fleche et etiquette facultative. */
  edge(points: { x: number; y: number }[], label?: string, opts: { dashed?: boolean; color?: string; at?: number } = {}) {
    const color = opts.color ?? "#5B6B80";
    const r = 12;
    const pts = points as { x: number; y: number }[];
    const at = (i: number) => pts[i] as { x: number; y: number };
    let d = `M ${at(0).x} ${at(0).y}`;
    for (let i = 1; i < points.length; i++) {
      const p = at(i);
      const prev = at(i - 1);
      const next = pts[i + 1];
      if (!next) {
        d += ` L ${p.x} ${p.y}`;
        break;
      }
      const inLen = Math.hypot(p.x - prev.x, p.y - prev.y);
      const outLen = Math.hypot(next.x - p.x, next.y - p.y);
      const rr = Math.min(r, inLen / 2, outLen / 2);
      const ax = p.x - ((p.x - prev.x) / inLen) * rr;
      const ay = p.y - ((p.y - prev.y) / inLen) * rr;
      const bx = p.x + ((next.x - p.x) / outLen) * rr;
      const by = p.y + ((next.y - p.y) / outLen) * rr;
      d += ` L ${ax} ${ay} Q ${p.x} ${p.y} ${bx} ${by}`;
    }
    this.layers.edges.push(
      `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.9" ${opts.dashed ? 'stroke-dasharray="6 5"' : ""} marker-end="url(#arrow)"/>`,
    );
    if (label) {
      // Etiquette au milieu du segment le plus long (ou du segment demande).
      let best = opts.at ?? 0;
      if (opts.at === undefined) {
        let len = -1;
        for (let i = 1; i < points.length; i++) {
          const l = Math.hypot(at(i).x - at(i - 1).x, at(i).y - at(i - 1).y);
          if (l > len) {
            len = l;
            best = i - 1;
          }
        }
      }
      const a = at(best);
      const b = at(best + 1);
      this.chip((a.x + b.x) / 2, (a.y + b.y) / 2, label);
    }
  }

  chip(cx: number, cy: number, label: string, tone?: ToneName) {
    const w = label.length * 7.3 + 18;
    const t = tone ? TONES[tone] : undefined;
    this.layers.chips.push(
      `<rect x="${cx - w / 2}" y="${cy - 12}" width="${w}" height="24" rx="12" fill="${t ? t.tint : "#FFFFFF"}" stroke="${t ? t.stroke : "#C9D2DE"}" stroke-width="1.2"/>` +
        `<text x="${cx}" y="${cy + 4.5}" text-anchor="middle" font-family="${MONO}" font-size="12" fill="${t ? t.text : "#334155"}">${esc(label)}</text>`,
    );
  }

  note(x: number, y: number, w: number, lines: string[], tone: ToneName = "yellow") {
    const t = TONES[tone];
    const h = 22 + lines.length * 20;
    this.layers.chips.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${t.tint}" stroke="${t.stroke}" stroke-opacity="0.6"/>` +
        lines
          .map(
            (l, i) =>
              `<text x="${x + 16}" y="${y + 27 + i * 20}" font-family="${SANS}" font-size="13.5" ${i === 0 ? 'font-weight="700"' : ""} fill="${t.text}">${esc(l)}</text>`,
          )
          .join(""),
    );
  }

  raw(svg: string) {
    this.layers.nodes.push(svg);
  }

  render(): string {
    const { width: W, height: H } = this;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
      `<defs>` +
      `<pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.25" fill="#D5DBE4"/></pattern>` +
      `<marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#5B6B80"/></marker>` +
      `<filter id="shadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0F172A" flood-opacity="0.08"/></filter>` +
      `</defs>` +
      `<rect width="${W}" height="${H}" fill="#FAFBFC"/><rect width="${W}" height="${H}" fill="url(#dots)"/>` +
      `<text x="48" y="58" font-family="${SANS}" font-size="27" font-weight="750" fill="#0F172A">${esc(this.title)}</text>` +
      `<text x="48" y="86" font-family="${SANS}" font-size="15" fill="#64748B">${esc(this.subtitle)}</text>` +
      `<rect x="48" y="${H - 34}" width="40" height="5" rx="2.5" fill="#0050B8"/><rect x="92" y="${H - 34}" width="20" height="5" rx="2.5" fill="#F0C000"/><rect x="116" y="${H - 34}" width="12" height="5" rx="2.5" fill="#E80000"/>` +
      `<text x="${W - 48}" y="${H - 26}" text-anchor="end" font-family="${MONO}" font-size="12" fill="#94A3B8">Génération Contenu Local · guide technique · 18 novembre 2026</text>` +
      this.layers.groups.join("") +
      this.layers.edges.join("") +
      this.layers.nodes.join("") +
      this.layers.chips.join("") +
      `</svg>`
    );
  }
}

// --- 1. Vue d'ensemble -------------------------------------------------------------------------------------------
function overview(): string {
  const d = new Diagram(
    1720,
    1130,
    "Architecture de déploiement",
    "Un serveur unique porte toute la pile ; seuls les ports 22, 80 et 443 sont utiles depuis Internet.",
  );
  d.group(40, 130, 330, 930, "Internet", "slate");
  d.group(410, 130, 1270, 930, "VPS 192.162.71.153", "blue", "conteneur LXC · Ubuntu 24.04 · 8 vCPU · 16 Go · 246 Go");
  d.group(440, 190, 290, 840, "Entrée", "red");
  d.group(760, 190, 430, 840, "Application", "blue", "/opt/gcl/current");
  d.group(1220, 190, 430, 840, "Données", "yellow", "hors des versions");

  const visitors = d.node(70, 200, 270, "users", "slate", "Visiteurs", ["navigateur, téléphone", "HTTPS uniquement"]);
  const dns = d.node(70, 400, 270, "network", "slate", "DNS", ["generationcontenulocal.cd", "via Cloudflare (mandataire)", "→ 192.162.71.153"]);
  const le = d.node(70, 620, 270, "badge", "green", "Let's Encrypt", ["certificat TLS (certbot)", "défi HTTP-01 sur :80", "renouvellement auto"]);
  const poste = d.node(70, 840, 270, "laptop", "slate", "Poste de travail", ["git archive + scp", "SSH, clé ed25519"]);

  const ufw = d.node(460, 230, 250, "shield", "red", "Pare-feu ufw", ["22 limité, clé seule", "80 · 443 · 28731", "le reste : refusé"]);
  const nginx = d.node(460, 470, 250, "lock", "red", "Nginx :443", ["terminaison TLS", "/api/ → :8000", "/ → :3000", "limites par IP"]);

  const web = d.node(785, 230, 380, "monitor", "blue", "gcl-web · Next.js :3000", ["mode standalone (node)", "tas 1 Go · plafond 1,5 Go"]);
  const api = d.node(785, 440, 380, "code", "blue", "gcl-api · Django :8000", ["Gunicorn 6 workers × 2 threads", "plafond 3 Go · JWT RS256"]);
  const worker = d.node(785, 650, 380, "refresh", "blue", "gcl-worker · Celery", ["4 threads · plafond 1 Go", "courriels, SMS, alertes, PDF"]);
  const beat = d.node(785, 860, 380, "clock", "blue", "gcl-beat · Celery beat", ["une seule instance", "délais KYU, purges, verrous"]);

  const pg = d.node(1245, 230, 380, "database", "yellow", "PostgreSQL 16 :5432", ["base gcl_platform (rôle gcl)", "local uniquement"]);
  const redis = d.node(1245, 440, 380, "zap", "yellow", "Redis :6379", ["file des tâches Celery", "cache, limites de débit"]);
  const s3 = d.node(1245, 650, 380, "box", "yellow", "gcl-storage · SeaweedFS :9000", ["API S3 locale", "pièces chiffrées AES-256-GCM"]);
  d.node(1245, 860, 380, "key", "yellow", "Secrets /etc/gcl", ["secrets.env (générés une fois)", "keys/ JWT · s3.json"]);

  d.edge([dns.top, visitors.bottom], "résolution");
  d.edge([visitors.right, { x: 400, y: visitors.right.y }, { x: 400, y: ufw.left.y }, ufw.left], "HTTPS :443", { at: 0 });
  d.edge([ufw.bottom, nginx.top]);
  d.edge([le.right, { x: 420, y: le.right.y }, { x: 420, y: nginx.left.y + 20 }, { x: nginx.left.x, y: nginx.left.y + 20 }], "HTTP-01 :80", { dashed: true, at: 0 });
  d.edge([poste.right, { x: 440, y: poste.right.y }, { x: 440, y: ufw.left.y + 30 }, { x: ufw.left.x, y: ufw.left.y + 30 }], "SSH :22", { dashed: true, at: 0 });
  d.edge([{ x: nginx.right.x, y: nginx.right.y - 20 }, { x: 748, y: nginx.right.y - 20 }, { x: 748, y: web.left.y }, web.left], "/", { at: 2 });
  d.edge([{ x: nginx.right.x, y: nginx.right.y + 10 }, { x: 760, y: nginx.right.y + 10 }, { x: 760, y: api.left.y }, api.left], "/api/", { at: 2 });
  d.edge([web.bottom, api.top], "rendu serveur");
  // Couloirs separes entre l'application et les donnees (aucun croisement d'etiquettes).
  d.edge([{ x: api.right.x, y: api.right.y - 22 }, { x: 1200, y: api.right.y - 22 }, { x: 1200, y: pg.left.y }, pg.left]);
  d.chip(1200, 380, "SQL");
  d.edge([api.right, { x: redis.left.x, y: api.right.y }]);
  d.chip(1205, api.right.y, "cache");
  d.edge([{ x: api.right.x, y: api.right.y + 22 }, { x: 1188, y: api.right.y + 22 }, { x: 1188, y: s3.left.y - 18 }, { x: s3.left.x, y: s3.left.y - 18 }]);
  d.chip(1188, 610, "S3");
  d.edge([worker.right, { x: s3.left.x, y: worker.right.y }]);
  d.chip(1205, worker.right.y, "pièces");
  d.edge([{ x: worker.right.x, y: worker.right.y - 24 }, { x: 1214, y: worker.right.y - 24 }, { x: 1214, y: redis.left.y + 22 }, { x: redis.left.x, y: redis.left.y + 22 }]);
  d.chip(1214, 590, "tâches");
  d.edge([beat.right, { x: 1228, y: beat.right.y }, { x: 1228, y: redis.left.y + 40 }, { x: redis.left.x, y: redis.left.y + 40 }]);
  d.chip(1228, 820, "planification");
  return d.render();
}

// --- 2. Chaine de mise en ligne et reprise des donnees --------------------------------------------------------------
function pipeline(): string {
  const d = new Diagram(
    1720,
    930,
    "Mise en ligne d'une version et reprise des données",
    "Le code est remplacé à chaque version ; la base, les fichiers et les clés ne sont jamais touchés par un envoi.",
  );
  d.group(40, 140, 1640, 350, "Mise en ligne d'une version", "blue", "infra/vps-mono : provision.sh puis release.sh");
  d.group(40, 540, 1640, 330, "Reprise des données du serveur de test (18 novembre 2026)", "yellow", "une seule fois");

  const w = 280;
  const xs = [70, 396, 722, 1048, 1374] as const;
  const s1 = d.node(xs[0], 200, w, "git", "slate", "Poste de travail", ["git commit", "git archive HEAD", "aucun rsync"]);
  const s2 = d.node(xs[1], 200, w, "upload", "slate", "Transfert", ["scp vers /tmp", "archive + provision.sh", "+ release.sh"]);
  const s3 = d.node(xs[2], 200, w, "shield", "red", "provision.sh", ["paquets, PostgreSQL, Redis", "Nginx, certbot, ufw", "idempotent"]);
  const s4 = d.node(xs[3], 200, w, "terminal", "blue", "release.sh", ["releases/<date>", "pip, migrate, chargeurs", "next build, systemd"]);
  const s5 = d.node(xs[4], 200, w, "refresh", "green", "Bascule", ["lien /opt/gcl/current", "redémarrage des services", "3 versions gardées"]);
  for (const [a, b] of [
    [s1, s2],
    [s2, s3],
    [s3, s4],
    [s4, s5],
  ] as const)
    d.edge([a.right, b.left]);
  d.note(70, 370, 760, [
    "Correctifs du 18 novembre pour un conteneur LXC",
    "Mémoire d'échange ignorée (interdite dans un conteneur) ; Redis : PrivateUsers=false.",
    "kombu épinglé en 5.6.2 et packaging déclaré : sans cela, Celery ne démarre pas.",
  ]);
  d.note(860, 370, 790, [
    "Dimensionnement par variables d'environnement (release.sh)",
    "GCL_API_WORKERS=6 GCL_API_MEM=3G GCL_WORKER_CONCURRENCY=4 GCL_WORKER_MEM=1G",
    "GCL_WEB_HEAP=1024 GCL_WEB_MEM=1536M ; sans elles : valeurs du serveur de 1 Go.",
  ], "blue");

  const r1 = d.node(xs[0], 590, w, "server", "slate", "Ancien serveur", ["143.244.171.146", "arrêt API ≈ 1 minute", "pg_dump · tar · clés"]);
  const r2 = d.node(xs[1], 590, w, "lock", "slate", "Transfert vérifié", ["dossiers privés (700)", "empreintes SHA-256", "identiques des 2 côtés"]);
  const r3 = d.node(xs[2], 590, w, "archive", "red", "Sauvegarde préalable", ["/var/backups/gcl", "base, fichiers, clés", "état de démonstration"]);
  const r4 = d.node(xs[3], 590, w, "database", "yellow", "Restauration", ["pg_restore sans erreur", "367 tables · 109 comptes", "clés reprises"]);
  const r5 = d.node(xs[4], 590, w, "gauge", "green", "Contrôles", ["release.sh sans --seed", "89 comptes démo actifs", "264 pages · 0 problème"]);
  for (const [a, b] of [
    [r1, r2],
    [r2, r3],
    [r3, r4],
    [r4, r5],
  ] as const)
    d.edge([a.right, b.left]);
  d.note(70, 760, 1580, [
    "Règle : sauvegarder la cible et vérifier la sauvegarde avant tout écrasement",
    "Les clés de chiffrement (FILE_ENCRYPTION_KEY, AUDIT_LOG_SIGNING_KEY, JWT) suivent la base : sans elles, les pièces et le journal d'audit deviennent illisibles.",
  ], "red");
  return d.render();
}

// --- 3. Disposition sur le disque et memoire --------------------------------------------------------------------------
function layout(): string {
  const d = new Diagram(
    1720,
    700,
    "Disposition sur le serveur et mémoire allouée",
    "Quatre répertoires aux règles différentes ; les plafonds systemd (MemoryMax) protègent les services les uns des autres.",
  );
  d.group(40, 140, 1000, 500, "Répertoires", "slate");
  const cards: [number, number, string, ToneName, string, string[]][] = [
    [70, 180, "folder", "blue", "/opt/gcl", ["releases/<date>/ : une version", "current → version en ligne", "venv/ : Python 3.12", "remplacé à chaque version"]],
    [555, 180, "key", "red", "/etc/gcl", ["secrets.env : générés une fois", "backend.env : réécrit", "keys/ : JWT RS256 · s3.json", "root:gcl, 640"]],
    [70, 400, "database", "yellow", "/var/lib/gcl", ["seaweedfs/ : pièces chiffrées", "celerybeat-schedule", "PostgreSQL : /var/lib/postgresql", "jamais touché par un envoi"]],
    [555, 400, "archive", "green", "/var/backups/gcl", ["sauvegardes datées", "base (pg_dump -Fc)", "fichiers et clés (tar)", "à copier hors du serveur"]],
  ];
  for (const [x, y, icon, tone, title, lines] of cards) d.node(x, y, 455, icon, tone, title, lines);

  d.group(1080, 140, 600, 500, "Mémoire (16 Go)", "blue", "plafonds MemoryMax");
  const bars: [string, number, string][] = [
    ["gcl-api (Django)", 3, "#0050B8"],
    ["gcl-web (Next.js)", 1.5, "#2F78D6"],
    ["gcl-worker (Celery)", 1, "#6A9FE6"],
    ["gcl-beat", 0.15, "#9DBFEF"],
    ["PostgreSQL, Redis, stockage", 0, "#F0C000"],
  ];
  const x0 = 1120;
  const full = 520;
  let y = 210;
  for (const [label, go, color] of bars) {
    const w = go > 0 ? (go / 16) * full : full * 0.35;
    d.raw(
      `<text x="${x0}" y="${y}" font-family="${SANS}" font-size="15" font-weight="600" fill="#0F172A">${esc(label)}</text>` +
        `<rect x="${x0}" y="${y + 12}" width="${full}" height="22" rx="11" fill="#E8EDF3"/>` +
        `<rect x="${x0}" y="${y + 12}" width="${w}" height="22" rx="11" fill="${color}"/>` +
        `<text x="${x0 + full}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="13" fill="#475569">${go > 0 ? `${String(go).replace(".", ",")} Go` : "sans plafond"}</text>`,
    );
    y += 68;
  }
  d.note(1110, 540, 540, [
    "Marge confortable",
    "Moins de 6 Go plafonnés sur 16 : place pour le cache",
    "PostgreSQL et la croissance de la base.",
  ], "blue");
  return d.render();
}

mkdirSync(OUT, { recursive: true });
const files: [string, string][] = [
  ["deploiement-vue-ensemble.svg", overview()],
  ["deploiement-mise-en-ligne.svg", pipeline()],
  ["deploiement-disposition.svg", layout()],
];
for (const [name, svg] of files) {
  writeFileSync(join(OUT, name), svg);
  console.log(`ecrit : docs/technical-guide/images/${name}`);
}

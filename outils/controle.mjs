// One command for every rule: `npm run controle` (locally and on GitHub).
// Usage: node outils/controle.mjs [rule|tout] [--depot PATH] [--base PATH] [--corps FILE] [--interne]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import YAML from "yaml";

const ICI = dirname(fileURLToPath(import.meta.url));
// Rules always come from the judge's own copy, never from the judged folder.
const R = JSON.parse(readFileSync(join(ICI, "../regles/fiches.json"), "utf8"));
const MOTS = JSON.parse(readFileSync(join(ICI, "../regles/mots-interdits.json"), "utf8"));
const L = R.limites;

const PERMIS = [
  /^marques\/[a-z0-9-]+\/marque\.yml$/,
  /^marques\/[a-z0-9-]+\/reperes\/[A-Z]{3}-\d{4}\.yml$/,
  /^marques\/[a-z0-9-]+\/photos\/[A-Z]{3}-P\d{4}\.(yml|webp)$/,
  /^sources\/SRC-\d{4}\.yml$/,
  /^regles\/[a-z-]+\.json$/,
  /^outils\/[a-z.-]+\.mjs$/,
  /^\.github\/(CODEOWNERS|pull_request_template\.md|dependabot\.yml)$/,
  /^\.github\/(workflows|ISSUE_TEMPLATE)\/[a-z-]+\.yml$/,
  /^(README|CONTRIBUTING|CODE_OF_CONDUCT|SECURITY)\.md$/,
  /^(LICENSE|LICENSE-OUTILS|package\.json|package-lock\.json|\.gitignore|\.gitattributes)$/,
];
const CONTENU = /^(marques|sources)\//;
const REPERE = /^marques\/([a-z0-9-]+)\/reperes\/([^/]+)\.yml$/;
const PHOTO = /^marques\/([a-z0-9-]+)\/photos\/([^/]+)\.yml$/;
const IMAGE = /^marques\/([a-z0-9-]+)\/photos\/([^/]+)\.webp$/;
const MARQUE = /^marques\/([a-z0-9-]+)\/marque\.yml$/;

export function lire(depot, local = false) {
  const fichiers = [];
  (function va(d) {
    for (const n of readdirSync(d).sort()) {
      // .git is never content. The other two are skipped only on a local machine,
      // never in a request under control, where they must be refused.
      if (d === depot && (n === ".git" || (local && (n === "node_modules" || n === "apercu")))) continue;
      const p = join(d, n), s = lstatSync(p), f = relative(depot, p).split(sep).join("/");
      if (s.isDirectory()) va(p);
      else fichiers.push({ f, p, lien: !s.isFile(), taille: s.size });
    }
  })(depot);
  const fiches = new Map(), illisibles = [];
  for (const x of fichiers) {
    if (x.lien || !CONTENU.test(x.f) || !x.f.endsWith(".yml") || x.taille > L.fichierOctets) continue;
    try {
      // Aliases are refused: they allow "YAML bombs".
      fiches.set(x.f, YAML.parse(readFileSync(x.p, "utf8"), { maxAliasCount: 0, uniqueKeys: true, strict: true }));
    } catch (e) { illisibles.push(`${x.f} : fiche illisible (${String(e.message).split("\n")[0]})`); }
  }
  return { depot, fichiers, fiches, illisibles };
}

const texteOk = (v, max) => typeof v === "string" && v.trim() === v && v.length > 0 && v.length <= max;
const une = (liste) => (v) => (liste.includes(v) ? null : `doit être dans la liste : ${liste.join(", ")}`);
const txt = (max) => (v) => (texteOk(v, max) ? null : `texte de 1 à ${max} caractères attendu`);
const motif = (re, quoi) => (v) => (typeof v === "string" && re.test(v) ? null : `${quoi} attendu`);
const liste = (re, min = 0) => (v) =>
  Array.isArray(v) && v.length >= min && v.every((x) => typeof x === "string" && re.test(x)) && new Set(v).size === v.length
    ? null : `liste de numéros sans doublon (${min} au moins) attendue`;
const https = (v) => {
  try {
    const u = new URL(v);
    if (u.protocol !== "https:") return "adresse https attendue";
    if (u.username || u.password) return "adresse avec identifiant";
    if (u.port || !/^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(u.hostname) || /\.(local|internal|localhost|lan|home|arpa)$/.test(u.hostname)) return "site public attendu";
    return null;
  } catch { return "adresse web attendue"; }
};
const annee = (v) => Number.isInteger(v) && v >= 1933 && v <= new Date().getFullYear();
const epoque = (v) =>
  v === "inconnue" || (v && typeof v === "object" && Object.keys(v).sort().join() === "a,de" && annee(v.de) && annee(v.a) && v.de <= v.a)
    ? null : "« inconnue » ou { de: année, a: année }";
const etat = (v) =>
  v === "actif" || (v && typeof v === "object" && Object.keys(v).join() === "retire" && texteOk(v.retire, 200))
    ? null : "« actif » ou { retire: raison }";

const CASES = {
  repere: {
    id: motif(/^[A-Z]{3}-\d{4}$/, "numéro"), type: une(R.types),
    vetements: (v) => Array.isArray(v) && v.length && v.every((x) => R.vetements.includes(x)) ? null : `liste parmi : ${R.vetements.join(", ")}`,
    titre: txt(L.titre), texte: txt(L.texte), confiance: une(R.confiances), exceptions: txt(L.exceptions),
    epoque, sources: liste(/^SRC-\d{4}$/), photos: liste(/^[A-Z]{3}-P\d{4}$/),
    relu: (v) => v === "non" || typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? null : "« non » ou date AAAA-MM-JJ", etat,
  },
  photo: {
    id: motif(/^[A-Z]{3}-P\d{4}$/, "numéro"), legende: txt(L.legende), alt: txt(L.alt),
    auteur: txt(60), droits: une(["CC-BY-SA-4.0"]),
    etat,
  },
  source: {
    id: motif(/^SRC-\d{4}$/, "numéro"), titre: txt(120), adresse: https, genre: une(R.genres), langue: une(R.langues),
    consultee: motif(/^\d{4}-\d{2}-\d{2}$/, "date AAAA-MM-JJ"), etat,
  },
  marque: {
    id: motif(/^[A-Z]{3}$/, "code de 3 lettres"), nom: txt(40), resume: txt(300),
    parties: (v) => Array.isArray(v) && v.length && v.every((p) => p && Object.keys(p).sort().join() === "cle,reperes,titre" && /^[a-z-]+$/.test(p.cle) && texteOk(p.titre, 60) && !liste(/^[A-Z]{3}-\d{4}$/, 1)(p.reperes)) ? null : "liste de { cle, titre, reperes }",
  },
};
// Optional: the reasoning behind what someone knows first-hand.
const LIBRES = { repere: { argument: txt(L.argument) } };
const sorte = (f) => REPERE.test(f) ? "repere" : PHOTO.test(f) ? "photo" : f.startsWith("sources/") ? "source" : MARQUE.test(f) ? "marque" : null;
const textes = (f, d) => {
  const c = { repere: ["titre", "texte", "exceptions", "argument"], photo: ["legende", "alt", "auteur"], source: ["titre"], marque: ["nom", "resume"] }[sorte(f)] ?? [];
  const t = c.filter((k) => typeof d?.[k] === "string").map((k) => d[k]);
  if (sorte(f) === "marque") for (const p of d?.parties ?? []) if (typeof p?.titre === "string") t.push(p.titre);
  if (typeof d?.etat?.retire === "string") t.push(d.etat.retire);
  return t;
};
const domaine = (a) => { try { return new URL(a).hostname.replace(/^www\./, ""); } catch { return ""; } };
const empreinte = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const vus = (d) => [...d.fiches].filter(([, x]) => x && typeof x === "object");

// The git tree too: a submodule is an empty folder on disk, so the files alone do not show it.
function arbre(depot) {
  if (!existsSync(join(depot, ".git"))) return [];
  return execFileSync("git", ["ls-tree", "-r", "-z", "HEAD"], { cwd: depot, encoding: "utf8", maxBuffer: 2e7 })
    .split("\0").filter(Boolean).flatMap((l) => {
      const [tete, f] = l.split("\t");
      if (!tete.startsWith("100644 ")) return [`${f} : type de fichier interdit`];
      return PERMIS.some((re) => re.test(f)) ? [] : [`${f} : emplacement ou nom interdit`];
    });
}
// Every string of a note, as read by YAML, plus the decoded form of web addresses.
function chaines(v) {
  if (typeof v === "string") {
    try { const h = new URL(v).href; return [v, h, decodeURIComponent(h)]; } catch { return [v]; }
  }
  return v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => [k, ...chaines(x)]) : [];
}

export const REGLES = {
  rangement({ d }) {
    const e = [...arbre(d.depot)];
    for (const x of d.fichiers) {
      if (x.lien) e.push(`${x.f} : lien symbolique interdit`);
      else if (!PERMIS.some((re) => re.test(x.f))) e.push(`${x.f} : emplacement ou nom interdit`);
      if (CONTENU.test(x.f) && x.f.endsWith(".yml") && x.taille > L.fichierOctets) e.push(`${x.f} : fiche trop lourde`);
    }
    return e;
  },
  fiches({ d }) {
    const e = [...d.illisibles];
    for (const [f, x] of d.fiches) {
      const s = sorte(f);
      if (!s) continue;
      if (!x || typeof x !== "object" || Array.isArray(x)) { e.push(`${f} : fiche vide`); continue; }
      const c = CASES[s], libre = LIBRES[s] ?? {};
      for (const k of Object.keys(x)) if (Object.hasOwn(libre, k)) { const r = libre[k](x[k]); if (r) e.push(`${f} : ${k}, ${r}`); } else if (!Object.hasOwn(c, k)) e.push(`${f} : case inconnue « ${k} »`);
      for (const k of Object.keys(c)) {
        if (!Object.hasOwn(x, k)) { e.push(`${f} : case manquante « ${k} »`); continue; }
        const r = c[k](x[k]); if (r) e.push(`${f} : ${k}, ${r}`);
      }
    }
    return e;
  },
  "liens-internes"({ d, base }) {
    const e = [], ids = new Map(), photosCitees = new Set(), sourcesCitees = new Set(), reperesRanges = new Set();
    const src = new Map(vus(d).filter(([f]) => sorte(f) === "source").map(([, x]) => [x.id, x]));
    const prefixe = new Map(vus(d).filter(([f]) => sorte(f) === "marque").map(([f, x]) => [f.match(MARQUE)[1], x.id]));
    const ensemble = new Set(d.fichiers.map((x) => x.f));
    const dossiers = new Set(d.fichiers.map((x) => x.f.match(/^marques\/([^/]+)\//)?.[1]).filter(Boolean));
    for (const m of dossiers) if (!prefixe.has(m)) e.push(`marques/${m} : marque.yml manquant`);
    if (new Set(prefixe.values()).size !== prefixe.size) e.push("deux marques ont le même code");
    for (const [f, x] of vus(d)) {
      const s = sorte(f);
      if (!s) continue;
      if (ids.has(x.id)) e.push(`${f} : numéro ${x.id} déjà pris par ${ids.get(x.id)}`);
      ids.set(x.id, f);
      if (s !== "marque" && f.split("/").pop() !== `${x.id}.yml`) e.push(`${f} : le numéro ne correspond pas au nom du fichier`);
      const m = f.match(/^marques\/([^/]+)\//)?.[1];
      if (m && s !== "marque" && !String(x.id).startsWith(`${prefixe.get(m)}-`)) e.push(`${f} : le code de la marque est faux`);
      if (s === "photo" && !ensemble.has(f.replace(/yml$/, "webp"))) e.push(`${f} : photo absente`);
      if (s === "repere") {
        for (const p of Array.isArray(x.photos) ? x.photos : []) {
          photosCitees.add(p);
          const fiche = d.fiches.get(`marques/${m}/photos/${p}.yml`);
          if (!fiche) e.push(`${f} : photo ${p} inexistante`);
          else if (x.etat === "actif" && fiche.etat !== "actif") e.push(`${f} : photo ${p} retirée`);
        }
        const sites = new Set();
        for (const n of Array.isArray(x.sources) ? x.sources : []) {
          sourcesCitees.add(n);
          if (!src.has(n)) e.push(`${f} : source ${n} inexistante`);
          else if (src.get(n).etat !== "actif") e.push(`${f} : source ${n} retirée`);
          else sites.add(domaine(src.get(n).adresse));
        }
        if (x.confiance === "accord" && sites.size < 2) e.push(`${f} : « accord » demande deux sources de sites différents`);
      }
      if (s === "marque") for (const p of Array.isArray(x.parties) ? x.parties : []) for (const r of Array.isArray(p?.reperes) ? p.reperes : []) {
        if (reperesRanges.has(r)) e.push(`${f} : ${r} rangé deux fois`);
        reperesRanges.add(r);
        const fiche = d.fiches.get(`marques/${m}/reperes/${r}.yml`);
        if (!fiche) e.push(`${f} : repère ${r} inexistant`);
        else if (fiche.etat !== "actif") e.push(`${f} : repère ${r} retiré, à enlever du sommaire`);
      }
    }
    for (const x of d.fichiers) if (IMAGE.test(x.f) && !d.fiches.has(x.f.replace(/webp$/, "yml"))) e.push(`${x.f} : fiche photo manquante`);
    for (const [f, x] of vus(d)) {
      const s = sorte(f);
      if (x.etat !== "actif") continue;
      if (s === "photo" && !photosCitees.has(x.id)) e.push(`${f} : photo jamais utilisée`);
      if (s === "source" && !sourcesCitees.has(x.id)) e.push(`${f} : source jamais utilisée`);
      if (s === "repere" && !reperesRanges.has(x.id)) e.push(`${f} : repère absent du sommaire`);
    }
    if (base) for (const f of base.fiches.keys()) if (!d.fiches.has(f)) e.push(`${f} : une fiche se retire, elle ne s'efface pas`);
    return e;
  },
  texte({ d }) {
    const e = [];
    for (const [f, x] of vus(d)) for (const t of textes(f, x)) {
      if (/[—–]/.test(t)) e.push(`${f} : tiret long`);
      if (/<[a-z/!]|&[a-z#0-9]+;|\]\(|`|javascript:/i.test(t)) e.push(`${f} : HTML, lien ou code dans le texte`);
      if (/https?:\/\/|www\./i.test(t)) e.push(`${f} : adresse web dans le texte, utiliser une fiche source`);
      if (/[​-‏‪-‮⁠-⁩﻿­]|[\u0000-\u0009\u000b-\u001f]/.test(t)) e.push(`${f} : caractère invisible`);
      if (sorte(f) !== "source" && /[Ѐ-ӿͰ-Ͽ]/.test(t)) e.push(`${f} : alphabet mélangé`);
      const bas = t.toLowerCase().replaceAll("’", "'");
      for (const m of MOTS) if (bas.includes(m)) e.push(`${f} : formule interdite « ${m} »`);
      if (sorte(f) === "repere") for (const ph of t.split(/(?<=[.!?])\s+/)) if (ph.length > L.phrase) e.push(`${f} : phrase trop longue (${ph.length} caractères)`);
    }
    return e;
  },
  async photos({ d }) {
    const { default: sharp } = await import("sharp");
    const e = [], deja = new Map();
    for (const x of d.fichiers.filter((x) => IMAGE.test(x.f) && !x.lien)) {
      if (x.taille > L.photoOctets) e.push(`${x.f} : plus de ${L.photoOctets} octets`);
      try {
        const m = await sharp(x.p, { limitInputPixels: 4e6 }).metadata();
        if (m.format !== "webp") e.push(`${x.f} : ce n'est pas du WebP`);
        if ((m.pages ?? 1) > 1) e.push(`${x.f} : image animée`);
        if (m.exif || m.xmp || m.iptc || m.icc) e.push(`${x.f} : données cachées dans la photo`);
        if (Math.min(m.width, m.height) < L.photoCoteMin || Math.max(m.width, m.height) > L.photoCoteMax) e.push(`${x.f} : taille ${m.width} x ${m.height} hors limites`);
        const b = readFileSync(x.p);
        if (b.readUInt32LE(4) + 8 !== b.length) e.push(`${x.f} : données ajoutées après l'image`);
        // One picture block, ending exactly at the end of the file: nowhere to hide anything.
        const c = b.toString("latin1", 12, 16), n = b.readUInt32LE(16);
        if (c !== "VP8 " && c !== "VP8L") e.push(`${x.f} : bloc caché « ${c} »`);
        else if (20 + n + (n % 2) !== b.length) e.push(`${x.f} : données ajoutées après l'image`);
        await sharp(x.p, { limitInputPixels: 4e6 }).stats();
      } catch { e.push(`${x.f} : image illisible`); }
      const h = empreinte(x.p);
      if (deja.has(h)) e.push(`${x.f} : même photo que ${deja.get(h)}`);
      deja.set(h, x.f);
    }
    return e;
  },
  "vie-privee"({ d }) {
    const e = [];
    const M = [
      [/[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "adresse e-mail"],
      [/(?:\+33|\b0)\s?[1-9](?:[\s.-]?\d{2}){4}\b/, "téléphone"],
      [/\b\d{1,4}\s?(?:bis|ter)?,?\s+(?:rue|avenue|boulevard|chemin|impasse|allée|route|place)\s/i, "adresse postale"],
      [/\b(?:vinted|leboncoin|ebay|vestiairecollective|depop|etsy)\.[a-z]{2,}/i, "lien vers une vente"],
      [/\/(?:products?|produits?|items|listing)\//i, "lien vers un article en vente"],
      [/(?:gh[pousr]_|github_pat_|sk-|AKIA)[A-Za-z0-9_]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY/, "mot de passe ou clé"],
    ];
    for (const x of d.fichiers) {
      if (x.lien || x.taille > 2e6 || x.f.endsWith(".webp") || /^(outils\/|package-lock\.json$|LICENSE)/.test(x.f)) continue;
      const t = readFileSync(x.p, "utf8");
      const lu = [t, ...chaines(d.fiches.get(x.f))];
      for (const [re, quoi] of M) if (lu.some((y) => re.test(y))) e.push(`${x.f} : ${quoi}`);
    }
    return e;
  },
  copie({ d }) {
    const e = [], deja = new Map();
    for (const [f, x] of vus(d).filter(([f]) => sorte(f) === "repere")) {
      const m = String(x.texte ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
      for (let i = 0; i + L.motsCopies <= m.length; i++) {
        const s = m.slice(i, i + L.motsCopies).join(" "), a = deja.get(s);
        if (a && a !== f) { e.push(`${f} : même passage que ${a}`); break; }
        deja.set(s, f);
      }
    }
    return e;
  },
  "taille-demande"({ d, base, interne }) {
    if (!base || interne) return [];
    const c = changes(d, base).filter((f) => CONTENU.test(f));
    const marques = new Set(c.map((f) => f.match(/^marques\/([^/]+)\//)?.[1]).filter(Boolean));
    const n = c.filter((f) => f.endsWith(".yml")).length;
    return [...(marques.size > 1 ? ["une seule marque par demande"] : []), ...(n > L.fichesParDemande ? [`${n} fiches, ${L.fichesParDemande} au plus par demande`] : [])];
  },
  // Nothing may rest on somebody's word alone: sources, or an argument with several photos.
  preuves({ d, base }) {
    const c = base ? new Set(changes(d, base)) : null, e = [];
    for (const [f, x] of vus(d)) {
      if (sorte(f) !== "repere") continue;
      const n = (v) => (Array.isArray(v) ? v.length : 0), avant = base?.fiches.get(f), change = c?.has(f);
      // Checked on withdrawn notes too: proof must not vanish by withdrawing, then restoring.
      if (change && n(avant?.photos) && !n(x.photos)) e.push(`${f} : il faut garder au moins une photo`);
      if (change && n(avant?.sources) && !n(x.sources)) e.push(`${f} : on ne retire pas toutes les sources`);
      if (x.etat !== "actif") continue;
      if (!n(x.sources)) {
        if (String(x.argument ?? "").length < L.argumentMin) e.push(`${f} : sans source, remplir « argument » (${L.argumentMin} caractères au moins)`);
        if (n(x.photos) < 2) e.push(`${f} : sans source, il faut au moins deux photos`);
        if (x.confiance !== "a-croiser") e.push(`${f} : sans source, la confiance est « a-croiser »`);
      }
      // Active notes older than this rule may still wait for their photo; new or restored ones may not.
      if (change && !n(x.photos) && avant?.etat !== "actif") e.push(`${f} : il faut au moins une photo`);
    }
    return e;
  },
  "sans-surprise"({ d, base, interne }) {
    if (!base || interne) return [];
    const la = new Set(d.fichiers.map((x) => x.f));
    const perdus = base.fichiers.filter((x) => CONTENU.test(x.f) && !la.has(x.f)).map((x) => `${x.f} : on ne supprime pas, on met etat: { retire: raison }`);
    if (perdus.length) return perdus;
    return changes(d, base).filter((f) => !CONTENU.test(f)).map((f) => `${f} : réservé aux propriétaires du dépôt`);
  },
  demande({ corps }) {
    if (corps === null) return [];
    const e = [];
    for (const c of ["licence", "droits-photos", "vie-privee", "sources"])
      if (!new RegExp(`^- \\[x\\] .*<!-- ${c} -->\\s*$`, "im").test(corps)) e.push(`case non cochée : ${c}`);
    const pourquoi = corps.split(/^## Pourquoi\s*$/m)[1]?.split(/^## /m)[0].replace(/<!--[\s\S]*?-->/g, "").trim();
    if (!pourquoi || pourquoi.length < 20) e.push("la partie « Pourquoi » est vide");
    return e;
  },
  // A note may be published before its proofreading: it then says "relu: non".
  // Outsiders can never mark a note as read; only owners set the date.
  relecture({ d, base, interne }) {
    if (!base || interne) return [];
    const c = new Set(changes(d, base));
    // A note that cites a changed photo or source is no longer the one that was read.
    const touche = (f, x) => c.has(f)
      || (x.photos ?? []).some?.((n) => ["yml", "webp"].some((t) => c.has(`marques/${f.split("/")[1]}/photos/${n}.${t}`)))
      || (x.sources ?? []).some?.((n) => c.has(`sources/${n}.yml`));
    return vus(d).filter(([f, x]) => sorte(f) === "repere" && x.relu !== "non" && touche(f, x))
      .map(([f]) => `${f} : mettre relu: non, un propriétaire mettra la date`);
  },
  apercu({ d, sortie }) {
    const e = [];
    for (const [f, x] of vus(d).filter(([f]) => sorte(f) === "marque")) {
      try {
        const m = f.match(MARQUE)[1], h = page(d, m, x);
        if (sortie) { mkdirSync(sortie, { recursive: true }); writeFileSync(join(sortie, `${m}.html`), h); }
      } catch (err) { e.push(`${f} : la page ne peut pas être fabriquée (${err.message})`); }
    }
    return e;
  },
};

export function changes(d, base) {
  const a = new Map(base.fichiers.filter((x) => !x.lien).map((x) => [x.f, empreinte(x.p)]));
  const b = new Map(d.fichiers.map((x) => [x.f, x.lien ? "lien" : empreinte(x.p)]));
  return [...new Set([...a.keys(), ...b.keys()])].filter((f) => a.get(f) !== b.get(f)).sort();
}
const h = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function page(d, m, x) {
  const corps = x.parties.map((p) => `<h2>${h(p.titre)}</h2>` + p.reperes.map((id) => {
    const r = d.fiches.get(`marques/${m}/reperes/${id}.yml`);
    if (!r) throw new Error(`${id} manquant`);
    return `<h3>${h(r.titre)} <small>${h(r.confiance)}</small></h3><p>${h(r.texte)}</p><p><i>Exceptions : ${h(r.exceptions)}</i></p>` +
      r.photos.map((n) => { const q = d.fiches.get(`marques/${m}/photos/${n}.yml`); if (!q) throw new Error(`${n} manquante`); return `<figure><img width="240" alt="${h(q.alt)}" src="../marques/${m}/photos/${h(n)}.webp"><figcaption>${h(q.legende)}</figcaption></figure>`; }).join("");
  }).join("")).join("");
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:"><title>${h(x.nom)}</title><h1>${h(x.nom)}</h1><p>${h(x.resume)}</p>${corps}</html>`;
}

export async function controler(noms, opt) {
  const d = lire(opt.depot, !opt.base), base = opt.base ? lire(opt.base, true) : null;
  const res = {};
  for (const n of noms) {
    // A rule that crashes is a failure, never a pass.
    try { res[n] = await REGLES[n]({ d, base, corps: opt.corps ?? null, interne: !!opt.interne, sortie: opt.sortie, public: !!opt.public }); }
    catch (e) { res[n] = [`le contrôle s'est arrêté : ${e.message}`]; }
  }
  return res;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), val = (k) => { const i = a.indexOf(k); return i < 0 ? undefined : a[i + 1]; };
  const nom = a[0] && !a[0].startsWith("--") ? a[0] : "tout";
  if (nom !== "tout" && !Object.hasOwn(REGLES, nom)) { console.error(`Contrôle inconnu : ${nom}`); process.exit(2); }
  const depot = val("--depot") ?? join(ICI, "..");
  if (!existsSync(join(depot, "marques"))) { console.error("Dossier « marques » introuvable"); process.exit(2); }
  const res = await controler(nom === "tout" ? Object.keys(REGLES) : [nom], { depot, base: val("--base"), interne: a.includes("--interne"), sortie: val("--sortie"), public: a.includes("--public"), corps: val("--corps") ? readFileSync(val("--corps"), "utf8") : null });
  let n = 0;
  for (const [k, e] of Object.entries(res)) { console.log(`${e.length ? "ÉCHEC" : "OK   "} ${k}`); for (const x of e) { n++; console.log(`      ${x.replace(/[\r\n]/g, " ")}`); } }
  process.exit(n ? 1 : 0);
}

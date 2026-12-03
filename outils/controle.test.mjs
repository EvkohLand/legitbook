// Each rule is tried on a good and on a bad example.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import YAML from "yaml";
import { controler, REGLES } from "./controle.mjs";

const repere = (x = {}) => ({ id: "TST-0001", type: "bouton", vetements: ["polo"], titre: "Deux trous", texte: "Un bouton à deux trous est courant sur le polo classique.", confiance: "accord", exceptions: "Aucune connue.", epoque: "inconnue", sources: ["SRC-0001", "SRC-0002"], photos: ["TST-P0001"], relu: "2026-12-02", etat: "actif", ...x });
const source = (n, x = {}) => ({ id: `SRC-000${n}`, titre: "Un guide", adresse: `https://site${n}.example/guide`, genre: "guide", langue: "fr", consultee: "2026-12-02", etat: "actif", ...x });
const photo = (x = {}) => ({ id: "TST-P0001", legende: "Un bouton.", alt: "Bouton clair", auteur: "Legitbook", droits: "CC-BY-SA-4.0", etat: "actif", ...x });
const marque = (x = {}) => ({ id: "TST", nom: "Test", resume: "Une marque pour les essais.", parties: [{ cle: "boutons", titre: "Boutons", reperes: ["TST-0001"] }], ...x });
const image = (couleur = "#336699") => sharp({ create: { width: 300, height: 300, channels: 3, background: couleur } }).webp();

async function depot(modifs = {}) {
  const d = mkdtempSync(join(tmpdir(), "legitbook-"));
  const f = {
    "README.md": "Bonjour",
    "marques/test/marque.yml": marque(), "marques/test/reperes/TST-0001.yml": repere(),
    "marques/test/photos/TST-P0001.yml": photo(), "marques/test/photos/TST-P0001.webp": await image().toBuffer(),
    "sources/SRC-0001.yml": source(1), "sources/SRC-0002.yml": source(2), ...modifs,
  };
  for (const [n, v] of Object.entries(f)) {
    if (v === null) continue;
    mkdirSync(dirname(join(d, n)), { recursive: true });
    writeFileSync(join(d, n), typeof v === "string" || Buffer.isBuffer(v) ? v : YAML.stringify(v));
  }
  return d;
}
const corpsOk = "## Pourquoi\n\nJ'ajoute un repère vérifié sur ma pièce.\n\n## Accords\n- [x] a <!-- licence -->\n- [x] b <!-- droits-photos -->\n- [x] c <!-- vie-privee -->\n- [x] d <!-- sources -->\n";
const rp = "marques/test/reperes/TST-0001.yml";
const lance = async (regle, modifs, opt = {}) => {
  const d = await depot(modifs), base = opt.avecBase ? await depot() : undefined;
  try { return (await controler([regle], { depot: d, base, ...opt }))[regle]; }
  finally { rmSync(d, { recursive: true }); if (base) rmSync(base, { recursive: true }); }
};
const refuse = (nom, regle, modifs, motif, opt) => test(`${regle} refuse : ${nom}`, async () => assert.match((await lance(regle, modifs, opt)).join("\n"), motif));

test("un bon dépôt passe partout", async () => {
  const d = await depot(), b = await depot();
  for (const [k, e] of Object.entries(await controler(Object.keys(REGLES), { depot: d, base: b, corps: corpsOk }))) assert.deepEqual(e, [], k);
});
test("une bonne modification extérieure passe partout", async () => {
  const d = await depot({ [rp]: repere({ exceptions: "Les chemises.", relu: "non" }) }), b = await depot();
  for (const [k, e] of Object.entries(await controler(Object.keys(REGLES), { depot: d, base: b, corps: corpsOk }))) assert.deepEqual(e, [], k);
});
refuse("fichier étranger", "rangement", { "notes.txt": "x" }, /interdit/);
refuse("script dans une marque", "rangement", { "marques/test/reperes/a.js": "x" }, /interdit/);
refuse("nom piégé", "rangement", { "sources/SRC-0003.yml;id": "x" }, /interdit/);
test("rangement refuse : lien symbolique, même vers une fiche", async () => {
  const d = await depot(); unlinkSync(join(d, "README.md")); symlinkSync("/etc/passwd", join(d, "README.md"));
  assert.match((await controler(["rangement"], { depot: d })).rangement.join(), /lien symbolique/);
});
refuse("case inconnue", "fiches", { [rp]: repere({ avis: "x" }) }, /case inconnue/);
refuse("case manquante", "fiches", { [rp]: (({ texte, ...r }) => r)(repere()) }, /case manquante « texte »/);
refuse("case héritée", "fiches", { [rp]: YAML.stringify(repere()) + "constructor: x\n" }, /case inconnue/);
refuse("valeur hors liste", "fiches", { [rp]: repere({ type: "autre" }) }, /liste/);
refuse("époque à l'envers", "fiches", { [rp]: repere({ epoque: { de: 1990, a: 1980 } }) }, /epoque/);
refuse("bombe YAML", "fiches", { [rp]: "a: &a [1]\nb: [*a,*a]\n" }, /illisible/);
refuse("adresse javascript", "fiches", { "sources/SRC-0001.yml": source(1, { adresse: "javascript:alert(1)" }) }, /adresse/);
refuse("fiche vide", "fiches", { [rp]: "" }, /vide/);
refuse("source absente", "liens-internes", { [rp]: repere({ sources: ["SRC-0001", "SRC-0009"] }) }, /inexistante/);
refuse("photo inutilisée", "liens-internes", { [rp]: repere({ photos: [] }) }, /jamais utilisée/);
refuse("accord avec un seul site", "liens-internes", { "sources/SRC-0002.yml": source(2, { adresse: "https://www.site1.example/b" }) }, /deux sources/);
refuse("numéro différent du fichier", "liens-internes", { [rp]: repere({ id: "TST-0002" }) }, /ne correspond pas/);
refuse("fiche effacée", "liens-internes", { "sources/SRC-0002.yml": null }, /ne s'efface pas/, { avecBase: true });
refuse("photo sans fiche", "liens-internes", { "marques/test/photos/TST-P0001.yml": null }, /fiche photo manquante/);
refuse("repère absent du sommaire", "liens-internes", { "marques/test/reperes/TST-0002.yml": repere({ id: "TST-0002" }) }, /absent du sommaire/);
refuse("HTML", "texte", { [rp]: repere({ texte: "<b>Gras</b>" }) }, /HTML/);
refuse("tiret long", "texte", { [rp]: repere({ texte: "Un — deux" }) }, /tiret long/);
refuse("verdict", "texte", { [rp]: repere({ texte: "Alors c’est un faux." }) }, /formule interdite/);
refuse("lien", "texte", { [rp]: repere({ texte: "Voir https://a.example" }) }, /adresse web/);
refuse("phrase trop longue", "texte", { [rp]: repere({ texte: `${"mot ".repeat(60)}fin.` }) }, /trop longue/);
refuse("caractère invisible", "texte", { [rp]: repere({ texte: "a​b" }) }, /invisible/);
test("photos refuse : GPS", async () => {
  const b = await image("#111111").withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "43/1 0/1 0/1" } }).toBuffer();
  assert.match((await lance("photos", { "marques/test/photos/TST-P0001.webp": b })).join(), /données cachées/);
});
test("photos refuse : mauvais format, doublon, taille, ajout caché", async () => {
  const b = await image().toBuffer();
  const p = "marques/test/photos/TST-P0001.webp";
  assert.match((await lance("photos", { [p]: await image().png().toBuffer() })).join(), /WebP|illisible/);
  assert.match((await lance("photos", { "marques/test/photos/TST-P0002.webp": b })).join(), /même photo/);
  assert.match((await lance("photos", { [p]: await image().resize(50).toBuffer() })).join(), /hors limites/);
  assert.match((await lance("photos", { [p]: Buffer.concat([b, Buffer.from("cache")]) })).join(), /ajoutées/);
  assert.match((await lance("photos", { [p]: Buffer.from("faux") })).join(), /illisible/);
});
test("photos refuse : second bloc caché", async () => {
  const b = await image().toBuffer(), bis = Buffer.concat([b, b.subarray(12)]);
  bis.writeUInt32LE(bis.length - 8, 4);
  assert.match((await lance("photos", { "marques/test/photos/TST-P0001.webp": bis })).join(), /ajoutées/);
});
refuse("e-mail", "vie-privee", { [rp]: repere({ texte: "Écrire à moi@exemple.fr" }) }, /e-mail/);
refuse("téléphone", "vie-privee", { [rp]: repere({ texte: "Appelez le 06 12 34 56 78" }) }, /téléphone/);
refuse("adresse", "vie-privee", { [rp]: repere({ texte: "Au 12 rue des Lilas" }) }, /postale/);
refuse("Vinted", "vie-privee", { "sources/SRC-0001.yml": source(1, { adresse: "https://www.vinted.fr/x" }) }, /vente/);
refuse("article en vente", "vie-privee", { "sources/SRC-0001.yml": source(1, { adresse: "https://boutique.example/fr/products/polo" }) }, /article en vente/);
refuse("vente cachée par un codage", "vie-privee", { "sources/SRC-0001.yml": `adresse: "https://www.vin\\x74ed.fr/x"\n` }, /vente/);
refuse("chemin de vente codé", "vie-privee", { "sources/SRC-0001.yml": source(1, { adresse: "https://boutique.example/%70roducts/polo" }) }, /article en vente/);
for (const a of ["http://site1.example/g", "https://127.0.0.1/g", "https://localhost/g", "https://x.internal/g", "https://a:b@site1.example/", "https://[::1]/g", "https://site1.example:8443/"])
  refuse(`adresse ${a}`, "fiches", { "sources/SRC-0001.yml": source(1, { adresse: a }) }, /adresse/);
refuse("photo changée sous une fiche relue", "relecture", { "marques/test/photos/TST-P0001.webp": await image("#993366").toBuffer() }, /relu: non/, { avecBase: true });
refuse("source changée sous une fiche relue", "relecture", { "sources/SRC-0001.yml": source(1, { titre: "Autre" }) }, /relu: non/, { avecBase: true });
test("rangement refuse : sous-module caché", async () => {
  const d = await depot(), g = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.invalid", ...a], { cwd: d });
  g("init", "-q"); g("add", "-A");
  g("update-index", "--add", "--cacheinfo", `160000,${"a".repeat(40)},marques/cache`);
  g("commit", "-qm", "x");
  assert.match((await controler(["rangement"], { depot: d })).rangement.join(), /type de fichier interdit/);
  rmSync(d, { recursive: true });
});
refuse("clé", "vie-privee", { "README.md": `gh${"p_"}abcdefghijklmnop1234` }, /clé/);
refuse("passage recopié", "copie", { "marques/test/reperes/TST-0002.yml": repere({ id: "TST-0002", texte: `Avant. ${repere().texte} Un bouton à deux trous est courant sur le polo classique.` }), [rp]: repere({ texte: `${repere().texte} Un bouton à deux trous est courant sur le polo classique.` }) }, /même passage/);
refuse("deux marques", "taille-demande", { [rp]: repere({ titre: "x" }), "marques/autre/marque.yml": marque({ id: "AUT" }) }, /une seule marque/, { avecBase: true });
refuse("onze fiches", "taille-demande", Object.fromEntries([...Array(11)].map((_, i) => [`sources/SRC-1${String(i).padStart(3, "0")}.yml`, source(3)])), /11 fiches/, { avecBase: true });
refuse("contrôles modifiés", "sans-surprise", { ".github/workflows/controle.yml": "x" }, /réservé/, { avecBase: true });
refuse("README modifié", "sans-surprise", { "README.md": "pub" }, /réservé/, { avecBase: true });
const argument = "Je possède trois polos achetés neufs. Les trois portent ce même détail, visible sur les deux photos.";
const deux = { photos: ["TST-P0001", "TST-P0002"], sources: [], confiance: "a-croiser", relu: "non" };
refuse("sans source ni argument", "preuves", { [rp]: repere(deux) }, /argument/);
refuse("argument avec une seule photo", "preuves", { [rp]: repere({ ...deux, photos: ["TST-P0001"], argument }) }, /deux photos/);
refuse("sans source mais « accord »", "preuves", { [rp]: repere({ ...deux, confiance: "accord", argument }) }, /a-croiser/);
refuse("nouvelle fiche sans photo", "preuves", { "marques/test/reperes/TST-0002.yml": repere({ id: "TST-0002", photos: [] }) }, /une photo/, { avecBase: true });
refuse("photos retirées d'une fiche", "preuves", { [rp]: repere({ photos: [] }) }, /garder au moins une photo/, { avecBase: true });
test("preuves accepte un argument avec deux photos", async () => {
  const m = { "marques/test/reperes/TST-0002.yml": repere({ ...deux, id: "TST-0002", argument }) };
  assert.deepEqual(await lance("preuves", m, { avecBase: true }), []);
  assert.deepEqual(await lance("fiches", m), []);
});
refuse("toutes les sources retirées", "preuves", { [rp]: repere({ ...deux, argument }) }, /toutes les sources/, { avecBase: true });
refuse("preuves ôtées en retirant la fiche", "preuves", { [rp]: repere({ photos: [], sources: [], etat: { retire: "essai" } }) }, /garder au moins une photo/, { avecBase: true });
refuse("fiche supprimée", "sans-surprise", { [rp]: null }, /on ne supprime pas/, { avecBase: true });
refuse("cases non cochées", "demande", {}, /non cochée/, { corps: corpsOk.replace("[x] a", "[ ] a") });
refuse("corps vide", "demande", {}, /vide/, { corps: "" });
test("une fiche pas encore relue peut être publiée", async () => assert.deepEqual(await lance("relecture", { [rp]: repere({ relu: "non" }) }, { public: true }), []));
refuse("date posée par une personne extérieure", "relecture", { [rp]: repere({ titre: "Autre" }) }, /mettre relu: non/, { avecBase: true });
test("relecture laisse un propriétaire dater", async () => assert.deepEqual(await lance("relecture", { [rp]: repere({ titre: "Autre" }) }, { avecBase: true, interne: true, public: true }), []));
refuse("dossier node_modules dans une demande", "rangement", { "node_modules/x.js": "x" }, /interdit/, { avecBase: true });
refuse("repère introuvable", "apercu", { "marques/test/marque.yml": marque({ parties: [{ cle: "a", titre: "A", reperes: ["TST-0099"] }] }) }, /fabriquée/);
test("un contrôle qui plante est un échec", async () => {
  REGLES.essai = () => { throw new Error("boum"); };
  assert.match((await lance("essai", {})).join(), /s'est arrêté/);
  delete REGLES.essai;
});

// Weekly upkeep. Reads main and the GitHub API only.
import { readFileSync } from "node:fs";
import { lire } from "./controle.mjs";
const { GH_TOKEN, REPO } = process.env;
async function api(p, method = "GET", body) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${p}`, { method, headers: { authorization: `Bearer ${GH_TOKEN}`, accept: "application/vnd.github+json" }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${p} : ${r.status}`);
  return r.status === 204 ? null : r.json();
}
const jours = (d) => (Date.now() - new Date(d)) / 864e5;
const RAPPEL = "Bonjour, cette demande attend une réponse depuis 30 jours. Sans nouvelle, elle sera fermée dans 15 jours. Elle pourra être rouverte. Merci !";

const voulues = JSON.parse(readFileSync(new URL("../regles/etiquettes.json", import.meta.url)));
const la = new Set((await api("labels?per_page=100")).map((x) => x.name));
for (const [name, color] of Object.entries(voulues)) if (!la.has(name)) await api("labels", "POST", { name, color });

for (const pr of await api("pulls?state=open&per_page=100")) {
  const f = (await api(`pulls/${pr.number}/files?per_page=100`)).map((x) => x.filename);
  const l = [f.some((x) => x.startsWith("marques/")) && "fiches", f.some((x) => x.startsWith("sources/")) && "sources", f.some((x) => !/^(marques|sources)\//.test(x)) && "outils"].filter(Boolean);
  if (l.length) await api(`issues/${pr.number}/labels`, "POST", { labels: l });
  const rappel = pr.labels.some((x) => x.name === "sans-reponse");
  // Our own reminder refreshes updated_at: 15 quiet days after it closes the request.
  if (rappel && jours(pr.updated_at) >= 15) await api(`pulls/${pr.number}`, "PATCH", { state: "closed" });
  else if (!rappel && jours(pr.updated_at) >= 30) {
    await api(`issues/${pr.number}/comments`, "POST", { body: RAPPEL });
    await api(`issues/${pr.number}/labels`, "POST", { labels: ["sans-reponse"] });
  }
}

const morts = [];
for (const [f, x] of lire(new URL("..", import.meta.url).pathname.replace(/\/$/, ""), true).fiches) {
  if (!f.startsWith("sources/") || x.etat !== "actif") continue;
  try {
    // A redirect is an answer too: never follow it, it could lead to a private machine.
    const r = await fetch(x.adresse, { redirect: "manual", signal: AbortSignal.timeout(15000) });
    await r.body?.cancel();
    if (r.status === 404 || r.status === 410) morts.push(`- ${x.id} : ${r.status}`);
  } catch { morts.push(`- ${x.id} : ne répond pas`); }
}
const [ticket] = await api("issues?state=open&labels=liens-morts&per_page=1");
const body = `Liens à vérifier :\n\n${morts.join("\n")}`;
if (morts.length && ticket) await api(`issues/${ticket.number}`, "PATCH", { body });
else if (morts.length) await api("issues", "POST", { title: "Liens morts", body, labels: ["liens-morts"] });
else if (ticket) await api(`issues/${ticket.number}`, "PATCH", { state: "closed" });

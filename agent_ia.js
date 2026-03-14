let CLE_API_GROQ = "";
const URL_BACKEND = "http://localhost:5000";
let taches = [];
let prochainId = 1;

// 💾 Sauvegarde & chargement
function sauvegarder() {
  localStorage.setItem("todoMind_taches", JSON.stringify(taches));
  localStorage.setItem("todoMind_id", prochainId);
}

function charger() {
  const donnees = localStorage.getItem("todoMind_taches");
  const id = localStorage.getItem("todoMind_id");
  if (donnees) { taches = JSON.parse(donnees); taches.forEach(t => t.chargement = false); }
  if (id) prochainId = parseInt(id);
}

// 🖥️ Affichage des tâches
function afficherTaches() {
  const grille = document.getElementById("grilleTaches");
  if (taches.length === 0) {
    grille.innerHTML = `<div class="etat-vide"><div class="emoji">✨</div><p>Aucune tâche.<br>Clique sur <strong>+ Nouvelle tâche</strong> !</p></div>`;
    return;
  }
  grille.innerHTML = taches.map(t => {
    const faites = t.etapes.filter(e => e.faite).length;
    const total = t.etapes.length;
    const pct = total > 0 ? Math.round((faites / total) * 100) : 0;
    const emoji = t.priorite === "haute" ? "🔴" : t.priorite === "moyenne" ? "🟡" : "🟢";
    const texte = t.priorite === "haute" ? "Haute" : t.priorite === "moyenne" ? "Moyenne" : "Basse";
    const bientot = t.date && (new Date(t.date) - new Date()) < 3600000 && !t.terminee;
    return `
      <div class="carte-tache ${t.priorite} ${t.terminee ? "terminee" : ""}">
        <div class="carte-titre" onclick="voirEtapes(${t.id})">${t.titre}</div>
        <div class="carte-meta">
          <span class="tag">${t.categorie}</span>
          <span class="tag">${emoji} ${texte}</span>
          ${total > 0 ? `<span class="tag">📋 ${faites}/${total} étapes</span>` : ""}
        </div>
        ${t.date ? `<div class="carte-date ${bientot ? "bientot" : ""}">📅 ${formaterDate(t.date)} ${bientot ? "⚡ Bientôt !" : ""}</div>` : ""}
        <div class="carte-email">📧 ${t.email}</div>
        ${total > 0 ? `<div class="barre-wrap"><div class="barre-fill" style="width:${pct}%"></div></div>` : ""}
        ${t.chargement ? `<div style="color:#c77dff;font-size:0.85rem">⏳ L'IA génère les étapes...</div>` : ""}
        <div class="carte-actions">
          <button class="btn-small btn-voir" onclick="voirEtapes(${t.id})">👁 Voir étapes</button>
          <button class="btn-small btn-cocher" onclick="cocherTache(${t.id})">${t.terminee ? "↩ Reprendre" : "✅ Terminer"}</button>
          <button class="btn-small btn-suppr" onclick="supprimerTache(${t.id})">🗑 Supprimer</button>
        </div>
      </div>`;
  }).join("");
}

function formaterDate(dateStr) {
  return new Date(dateStr).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

// 🪟 Modales
function ouvrirModal() {
  document.getElementById("modal").classList.remove("cacher");
  const demain = new Date();
  demain.setDate(demain.getDate() + 1);
  demain.setHours(9, 0);
  document.getElementById("mDate").value = demain.toISOString().slice(0, 16);
}
function fermerModal() {
  document.getElementById("modal").classList.add("cacher");
  document.getElementById("mTitre").value = "";
  document.getElementById("mEmail").value = "";
}
function fermerDetail() { document.getElementById("modalDetail").classList.add("cacher"); }

// ➕ Ajouter une tâche
async function sauvegarderTache() {
  const titre = document.getElementById("mTitre").value.trim();
  const email = document.getElementById("mEmail").value.trim();
  if (!titre) { alert("Écris un titre !"); return; }
  if (!email) { alert("Entre ton email !"); return; }

  const t = {
    id: prochainId++, titre,
    categorie: document.getElementById("mCategorie").value,
    priorite: document.getElementById("mPriorite").value,
    date: document.getElementById("mDate").value,
    email, etapes: [], terminee: false, chargement: true
  };

  taches.unshift(t);
  sauvegarder();
  fermerModal();
  afficherTaches();
  await genererEtapes(t);
  if (t.date) await planifierRappel(t);
}

// 🤖 Génération des étapes par l'IA
async function genererEtapes(tache) {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${CLE_API_GROQ}` },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        max_tokens: 800,
        messages: [{ role: "user", content: `Pour la tâche : "${tache.titre}" (${tache.categorie}), génère 3 à 6 étapes concrètes. Réponds UNIQUEMENT en JSON : ["Étape 1...", "Étape 2..."]` }]
      })
    });
    const data = await res.json();
    const texte = data.choices?.[0]?.message?.content || "[]";
    const match = texte.match(/\[.*\]/s);
    const etapes = match ? JSON.parse(match[0]) : [];
    const t = taches.find(t => t.id === tache.id);
    if (t) { t.etapes = etapes.map((e, i) => ({ num: i + 1, texte: e, faite: false })); t.chargement = false; sauvegarder(); }
  } catch (e) {
    const t = taches.find(t => t.id === tache.id);
    if (t) { t.etapes = [{ num: 1, texte: "Réaliser la tâche", faite: false }]; t.chargement = false; sauvegarder(); }
  }
  afficherTaches();
}

// Rappel email
async function planifierRappel(tache) {
  try {
    await fetch(`${URL_BACKEND}/planifier-rappel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titre: tache.titre, email: tache.email, date: tache.date, etapes: tache.etapes.map(e => e.texte) })
    });
  } catch (e) { console.warn("⚠️ Lance server.py pour les emails."); }
}

// Voir les étapes
function voirEtapes(id) {
  const t = taches.find(t => t.id === id);
  if (!t) return;
  document.getElementById("detailTitre").textContent = "📋 " + t.titre;
  document.getElementById("detailEtapes").innerHTML = t.chargement
    ? "<p style='color:#c77dff'>⏳ Génération en cours...</p>"
    : t.etapes.length === 0 ? "<p style='color:#aaa'>Aucune étape.</p>"
    : t.etapes.map(e => `
        <div class="etape ${e.faite ? "faite" : ""}" onclick="cocherEtape(${id},${e.num})">
          <div class="etape-num">${e.faite ? "✓" : e.num}</div>
          <div class="etape-texte">${e.texte}</div>
        </div>`).join("");
  document.getElementById("modalDetail").classList.remove("cacher");
}

// ✅ Actions
function cocherEtape(tacheId, num) {
  const t = taches.find(t => t.id === tacheId);
  const e = t?.etapes.find(e => e.num === num);
  if (e) { e.faite = !e.faite; sauvegarder(); voirEtapes(tacheId); afficherTaches(); }
}
function cocherTache(id) {
  const t = taches.find(t => t.id === id);
  if (t) { t.terminee = !t.terminee; sauvegarder(); afficherTaches(); }
}
function supprimerTache(id) {
  if (confirm("Supprimer cette tâche ?")) { taches = taches.filter(t => t.id !== id); sauvegarder(); afficherTaches(); }
}

// Initialisation
document.addEventListener("DOMContentLoaded", async () => {
  try {
    const res = await fetch(`${URL_BACKEND}/config`);
    const data = await res.json();
    CLE_API_GROQ = data.cle_groq;
  } catch (e) { console.warn("⚠️ Backend non disponible."); }
  charger();
  afficherTaches();
});
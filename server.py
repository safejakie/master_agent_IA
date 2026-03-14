#crée le serveur web, reçoit les requêtes et envoie des réponses JSON
from flask import Flask, request, jsonify
# autorise le fichier index.html à parler au serveur Python (sans ça, le navigateur bloque)
from flask_cors import CORS
#planifie l'envoi d'emails à une date précise
from apscheduler.schedulers.background import BackgroundScheduler
#convertit la date texte "2025-03-15T09:00" en vraie date Python
from datetime import datetime
#envoie l'email via Gmail
import smtplib, ssl, os
#construit l'email en HTML (avec couleurs, mise en page)
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
# lit le fichier .env pour récupérer la clé et ton mot de passe en secret
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app)

# 🔑 Configuration
CLE_GROQ = os.getenv("GROQ_API_KEY")
EMAIL = os.getenv("EMAIL_EXPEDITEUR", "safejakieadoumangan@gmail.com")
MOT_DE_PASSE = os.getenv("MOT_DE_PASSE_APP", "aqsu yoes bpes onqa")

# ⏰ Planificateur
scheduler = BackgroundScheduler()
scheduler.start()


# 📧 Envoi d'email
def envoyer_email(destinataire, titre, etapes):
    html_etapes = "".join([f"<li>Étape {i+1} : {e}</li>" for i, e in enumerate(etapes)])
    html = f"""
    <div style="font-family:Arial;max-width:500px;margin:auto;padding:24px;background:#f9f9ff;border-radius:16px">
        <h2 style="color:#ff6b9d">⏰ Rappel TodoMind</h2>
        <h3 style="background:white;padding:12px;border-left:4px solid #ff6b9d;border-radius:8px">{titre}</h3>
        <p><strong>📋 Étapes :</strong></p>
        <ol style="background:white;padding:16px 16px 16px 32px;border-radius:8px;line-height:1.8">{html_etapes}</ol>
        <p style="color:#aaa;font-size:0.8rem">Envoyé par TodoMind ✦</p>
    </div>"""
    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"⏰ Rappel : {titre}"
    msg["From"] = EMAIL
    msg["To"] = destinataire
    msg.attach(MIMEText(html, "html"))
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context()) as s:
        s.login(EMAIL, MOT_DE_PASSE)
        s.sendmail(EMAIL, destinataire, msg.as_string())
    print(f"✅ Email envoyé à {destinataire}")


# 🛣️ Routes
@app.route("/")
def accueil():
    return jsonify({"message": "TodoMind Backend opérationnel ✦"})

@app.route("/config")
def config():
    return jsonify({"cle_groq": CLE_GROQ})

@app.route("/planifier-rappel", methods=["POST"])
def planifier_rappel():
    d = request.json
    titre = d.get("titre", "Tâche sans titre")
    email = d.get("email")
    date_str = d.get("date")
    etapes = d.get("etapes", [])

    if not email or not date_str:
        return jsonify({"erreur": "Email et date obligatoires"}), 400
    try:
        date_rappel = datetime.fromisoformat(date_str)
    except ValueError:
        return jsonify({"erreur": "Format de date invalide"}), 400

    scheduler.add_job(
        func=envoyer_email, trigger="date", run_date=date_rappel,
        args=[email, titre, etapes],
        id=f"rappel_{email}_{date_str}", replace_existing=True
    )
    print(f"📅 Rappel planifié : '{titre}' → {email} à {date_rappel}")
    return jsonify({"message": "Rappel planifié !", "date": date_str})


# 🚀 Lancement
if __name__ == "__main__":
    print("🚀 TodoMind Backend → http://localhost:5000")
    print("📧 Email :", EMAIL)
    app.run(debug=True, port=5000)
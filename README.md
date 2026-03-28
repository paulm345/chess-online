# ♟ Chess Online — Cloudflare Pages + GitHub

## Structure du projet

```
chess-pages/
├── functions/
│   └── ws.js          ← Worker WebSocket (Durable Objects)
├── public/
│   └── index.html     ← Frontend complet
└── wrangler.toml      ← Config Durable Objects
```

---

## 🚀 Déploiement étape par étape

### ÉTAPE 1 — Créer le repo GitHub

1. Va sur **github.com** → **New repository**
2. Nom : `chess-online` (public ou privé, peu importe)
3. **Ne pas** cocher "Add README"
4. Cliquer **Create repository**

Ensuite sur ton PC (avec Git installé) :

```bash
# Dans le dossier chess-pages/
git init
git add .
git commit -m "Initial chess app"
git branch -M main
git remote add origin https://github.com/TON-USERNAME/chess-online.git
git push -u origin main
```

---

### ÉTAPE 2 — Créer le projet Cloudflare Pages

1. Dashboard Cloudflare → **Workers & Pages** (menu gauche)
2. Cliquer **Create** → onglet **Pages**
3. Cliquer **Connect to Git**
4. Autoriser GitHub → sélectionner le repo `chess-online`
5. **Build settings** :
   - Framework preset : `None`
   - Build command : *(laisser vide)*
   - Build output directory : `public`
6. Cliquer **Save and Deploy**

Cloudflare va déployer ton site → tu obtiens une URL comme `chess-online.pages.dev`

---

### ÉTAPE 3 — Activer les Durable Objects

⚠️ **C'est l'étape cruciale pour le multijoueur temps réel.**

1. Dashboard Cloudflare → **Workers & Pages** → ton projet `chess-online`
2. Onglet **Settings** → **Functions**
3. Descendre jusqu'à **Durable Object bindings**
4. Cliquer **Add binding** :
   - Variable name : `CHESS_ROOM`
   - Durable Object namespace : cliquer **Create new** → nom : `ChessRoom`
5. Cliquer **Save**

Puis redéployer :
- Onglet **Deployments** → cliquer **Retry deployment** sur le dernier deploy

---

### ÉTAPE 4 — Domaine personnalisé (optionnel)

1. Onglet **Custom domains** → **Set up a custom domain**
2. Entrer ton domaine (ex: `chess.mondomaine.com`)
3. Suivre les instructions DNS → ça prend ~5 minutes

---

## ✅ Test

1. Ouvre `https://chess-online.pages.dev` dans un onglet
2. Entrer ton nom → **Créer une partie**
3. Copier le lien → ouvrir dans un autre onglet/navigateur
4. Rejoindre la partie → la partie démarre !

---

## 🔄 Mises à jour

Pour mettre à jour le site après des modifications :

```bash
git add .
git commit -m "Update"
git push
```

Cloudflare Pages redéploie automatiquement en ~30 secondes.

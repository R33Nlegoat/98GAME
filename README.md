# 98 en ligne

Version autonome du jeu « 98 » : un petit serveur Node.js (sans dépendance) qui garde les salons en mémoire,
et une page unique qui s'y connecte. Tout le monde joue avec le même lien, depuis n'importe quel téléphone.

## Lancer en local

    npm start
    # puis ouvrir http://localhost:3000 (ou le port défini dans la variable PORT)

Node.js 18 ou plus est nécessaire.

## Mettre en ligne (exemple : Render, offre gratuite)

1. Créer un compte sur https://render.com.
2. « New » > « Web Service », puis importer ce dossier (via GitHub, ou en le déposant dans un dépôt).
3. Build Command : laisser vide (ou `npm install`).
4. Start Command : `npm start`.
5. Une fois le déploiement terminé, Render donne une adresse du type `https://nom-du-service.onrender.com`. C'est le lien à envoyer aux joueurs.

## Limites à connaître

- Les salons sont gardés en mémoire : si le serveur redémarre, les salons en cours disparaissent.
- L'offre gratuite de Render se met en veille après un moment sans visite. La première ouverture peut alors prendre une trentaine de secondes.
- Les mises à jour de la partie passent par une petite requête toutes les secondes : à plusieurs joueurs actifs, le jeu reste fluide, mais deux actions simultanées peuvent s'écraser.

## Fichiers

- `server.js` : serveur HTTP, API des salons (`/api/rooms/CODE`) et fichiers statiques.
- `public/index.html` : le jeu.
- `public/shim.js` : adaptateur qui relie la page à l'API du serveur.

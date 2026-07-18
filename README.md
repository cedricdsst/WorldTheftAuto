# Browser MMO MVP

MVP jouable de MMO 3D dans le navigateur. Le serveur Node est autoritaire pour les déplacements, la vie, les attaques et les réapparitions. Le terrain client est généré par chunks déterministes tandis que la simulation est partitionnée en cellules indépendantes.

## Lancer le jeu

Prérequis : Node.js 22+.

```bash
npm install
npm run dev
```

Ouvrir `http://localhost:5173` dans deux onglets, choisir deux pseudonymes et jouer. Commandes : WASD ou ZQSD, `Shift` pour courir, souris pour la caméra, clic gauche ou `Espace` pour attaquer, `F3` pour le debug et `Échap` pour libérer la souris.

Commandes séparées : `npm run dev:server`, `npm run dev:client`. Vérifications : `npm test`, `npm run lint`, `npm run build`. Docker : `docker compose up --build`.

## Mode deux serveurs

```bash
npm run dev:cluster
```

Cette commande lance le client, le gateway public sur le port 3000, `server-a` et `server-b`. Le navigateur reste connecté au gateway. Les cellules dont `cellX` est pair appartiennent à A et les cellules impaires à B. Les joueurs apparaissent près de la frontière entre les cellules 24 et 25 pour faciliter les tests.

Le panneau F3 indique le serveur propriétaire. En traversant une cellule, l'identifiant et l'état du joueur sont conservés pendant le transfert. Un laser visant un joueur de l'autre serveur est revalidé par le serveur propriétaire de la cible avant les dégâts.

Métriques : `http://localhost:3000/metrics`. Charge :

```bash
$env:SERVER_URL="ws://localhost:3000"; npm run bots -- --count 100
```

## Architecture

L'échelle du monde et les dimensions de référence sont définies dans `shared/WORLD_SCALE.md`. Une unité Three.js et une unité de simulation représentent un mètre.

- `shared` contient le protocole JSON, la configuration, les types et les calculs spatiaux sans dépendance à Three.js.
- `server` exécute une simulation fixe à 20 Hz, produit des snapshots à 10 Hz et utilise `WorldPartition` pour l'AOI 3×3. Le navigateur n'envoie que des intentions.
- `client` rend 49 chunks proches, détruit les chunks distants et interpole les états distants avec 100 ms de retard.
- `GET http://localhost:3001/metrics` expose un état minimal du serveur.

Une cellule de simulation mesure 100 m et un chunk de rendu 50 m : quatre chunks forment donc une cellule. Les lignes vertes sont créées localement avec les chunks. Le serveur cherche les cibles et entités visibles uniquement dans les cellules proches, puis applique une limite de distance.

## Tester le multijoueur et le combat

Placez deux fenêtres côte à côte. Les joueurs apparaissent proches. Orientez un joueur vers l'autre et tirez : le laser serveur a une portée de 120 m et un cône étroit de 3°. Chaque tir confirmé enlève 20 HP, avec 500 ms de recharge. À 0 HP, le joueur réapparaît après trois secondes. Le test automatisé place aussi deux joueurs à x=99 et x=101 et vérifie visibilité et dégâts uniques à travers une frontière.

## Bots

Avec le serveur démarré :

```bash
npm run bots -- --count 100
```

Le script affiche connexions, débit de messages et mémoire approximative.

## Configuration

Copier `.env.example` si nécessaire. `PORT`, `SERVER_ID`, `VITE_SERVER_PORT` et `SERVER_URL` sont surchargeables. Les constantes de gameplay sont centralisées dans `shared/src/index.ts`.

## Limites et prochaines étapes

Cette première livraison couvre le serveur unique demandé. Elle ne contient pas encore le gateway multi-processus, les fantômes ni le transfert d'autorité. Les prochaines étapes sont une abstraction de transport interne, une table statique d'affectation, deux nœuds de simulation derrière un gateway puis un protocole idempotent de transfert. Le terrain reste volontairement simple, les collisions entre joueurs ne sont pas traitées, les sessions ne survivent pas à une reconnexion et les snapshots sont complets plutôt que différentiels.

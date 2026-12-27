# Console de modération ByMap

Mini console web pour traiter les signalements de publications, garder une trace de chaque décision et simuler des campagnes de notifications. Réalisée par Ahmed Hsini pour le test de sélection PFE 2027 de ByMap (sujet PRD-01).

**Fait :** tout le socle, plus deux extensions, la campagne de notifications simulée et l'intégration continue GitHub Actions. Le groupe témoin n'est pas traité.

API Node.js / Express, base MongoDB, interface Angular, le tout en TypeScript.

## Installation et lancement

### Avec Docker (le plus simple)

Il faut [Docker](https://www.docker.com) avec Docker Compose. Les ports 4200 et 27018 doivent être libres.

**1. Configurer.** À la racine du projet :

```sh
cp api/.env.example api/.env
```

Ouvrir `api/.env` et remplir les trois valeurs vides :

| Variable                  | Valeur                                                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `JWT_SECRET`              | 32 caractères au moins, par exemple le résultat de `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `SEED_ADMIN_PASSWORD`     | mot de passe du compte administrateur, 8 caractères au moins                                                                  |
| `SEED_MODERATOR_PASSWORD` | mot de passe du compte modérateur, 8 caractères au moins                                                                      |

**2. Tout lancer :**

```sh
docker compose --profile app up --build
```

La console est sur <http://localhost:4200>. La base est remplie au premier lancement, puis conservée. Pour tout arrêter et effacer les données : `docker compose --profile app down -v`.

### Sans Docker pour le code (développement)

Il faut [Node.js](https://nodejs.org) 26 (ou 24.15 et plus), et Docker pour MongoDB. Les ports 3000, 4200 et 27018 doivent être libres : arrêter d'abord la version Docker complète.

**1. Démarrer MongoDB**, à la racine du projet :

```sh
docker compose up -d
```

**2. Configurer l'API :**

```sh
cd api
npm ci
cp .env.example .env   # si le fichier n'existe pas déjà
```

Remplir `api/.env` comme indiqué plus haut.

**3. Créer les données de démonstration et lancer l'API**, toujours dans `api` :

```sh
npm run seed
npm run dev
```

`npm run seed` **efface la base** `bymap` avant de la remplir. On peut le relancer à tout moment pour repartir de zéro.

**4. Lancer l'interface**, dans un second terminal, depuis la racine :

```sh
cd web
npm ci
npm start
```

La console est sur <http://localhost:4200>.

### Comptes de démonstration

| E-mail                 | Rôle           | Mot de passe                                |
| ---------------------- | -------------- | ------------------------------------------- |
| `admin@demo.test`      | Administrateur | celui de `SEED_ADMIN_PASSWORD` (`.env`)     |
| `moderateur@demo.test` | Modérateur     | celui de `SEED_MODERATOR_PASSWORD` (`.env`) |

|                                       | Modérateur | Administrateur |
| ------------------------------------- | :--------: | :------------: |
| Consulter la file et les statistiques |    oui     |      oui       |
| Classer, retirer, avertir             |    oui     |      oui       |
| Suspendre un auteur                   |    non     |      oui       |
| Consulter le journal d'audit          |    non     |      oui       |
| Créer et consulter les campagnes      |    non     |      oui       |

## Tests

MongoDB doit être démarré. Les tests de l'API utilisent une base séparée, `bymap_test`.

```sh
cd api
npm test
npm run lint
```

```sh
cd web
npm test -- --watch=false
npm run lint
```

- **API (37 tests, Vitest et Supertest) :** permissions, file et filtres, décisions, décisions simultanées, journal, statistiques, heures calmes, plafond de notifications.
- **Interface (3 tests) :** le panneau de décision (droits, motif obligatoire, conflit avec un collègue).

À chaque push sur `main` et à chaque pull request, [GitHub Actions](.github/workflows/ci.yml) lance le lint, les tests et le build des deux parties.

## Organisation du code

```text
api/src/
  auth/        connexion, jeton JWT, contrôle des rôles
  reports/     file, détail, décision (decide.ts)
  audit/       lecture du journal
  stats/       statistiques
  campaigns/   règles d'envoi (schedule.ts), création du plan (plan.ts)
  models/      schémas Mongoose
  seed.ts      données de démonstration
web/src/app/
  core/        session, types, libellés
  pages/       une page par fichier
```

## API

Toutes les routes demandent l'en-tête `Authorization: Bearer <jeton>`, sauf la connexion et `/api/health`.

| Méthode | Route                       | Rôle                                                                         |
| ------- | --------------------------- | ---------------------------------------------------------------------------- |
| POST    | `/api/auth/login`           | Connexion : `{ email, password }`                                            |
| GET     | `/api/auth/me`              | Compte connecté                                                              |
| GET     | `/api/reports`              | File : `status`, `reason`, `cityId`, `page`, `limit`                         |
| GET     | `/api/reports/:id`          | Signalement avec sa publication et l'auteur                                  |
| POST    | `/api/reports/:id/decision` | Décision : `{ action, reason }`                                              |
| GET     | `/api/stats`                | Statistiques : `days` (1 à 90), `cityId`                                     |
| GET     | `/api/audit-logs`           | Journal (administrateur)                                                     |
| GET     | `/api/campaigns`            | Campagnes (administrateur)                                                   |
| POST    | `/api/campaigns`            | Créer : `{ title, message, cityId, zoneId?, requestedAt? }` (administrateur) |
| GET     | `/api/campaigns/audience`   | Taille de l'audience : `cityId`, `zoneId` (administrateur)                   |
| GET     | `/api/campaigns/:id/plan`   | Plan d'envoi (administrateur)                                                |
| GET     | `/api/cities`, `/api/zones` | Villes et zones                                                              |
| GET     | `/api/health`               | État du serveur                                                              |

Actions possibles : `dismiss` (classer sans suite), `remove_post`, `warn_author`, `suspend_author`.

## Schéma des collections

| Collection      | Champs principaux                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cities`        | `name`, `campaignCount`                                                                                                                                                                    |
| `zones`         | `name`, `cityId`                                                                                                                                                                           |
| `users`         | Utilisateurs de l'application : `name`, `cityId`, `zoneId`, `status` (`active`, `warned`, `suspended`), `createdAt`                                                                        |
| `staff`         | Comptes de la console : `email`, `name`, `passwordHash`, `role` (`admin`, `moderator`)                                                                                                     |
| `posts`         | `authorId`, `cityId`, `zoneId`, `placeName`, `content`, `status` (`published`, `removed`), `createdAt`                                                                                     |
| `reports`       | `postId`, `cityId`, `reporterId`, `reason` (`spam`, `scam`, `hate`, `other`), `comment`, `status` (`open`, `closed`), `createdAt`, `decision` (`action`, `reason`, `staffId`, `decidedAt`) |
| `auditLogs`     | `actor` (`staffId`, `name`, `role`), `action`, `reason`, `postId`, `authorId`, `reportIds`, `before`, `after`, `at`                                                                        |
| `campaigns`     | `title`, `message`, `cityId`, `zoneId`, `requestedAt`, `audience`, `delayed` (`quietHours`, `cap`), `createdBy`, `createdAt`                                                               |
| `notifications` | Une ligne du plan d'envoi : `campaignId`, `userId`, `sendAt`, `delay` (`none`, `quiet_hours`, `cap`)                                                                                       |

`reports.cityId` est copié depuis la publication, qui ne change jamais de ville : les filtres et les statistiques par ville se font sans jointure.

Le script de génération crée 3 villes, 10 zones, 50 utilisateurs, 200 publications et 60 signalements sur 30 jours. Toutes les données sont fictives, et chaque lancement donne le même jeu, avec des dates relatives au jour même.

## Choix techniques

- **Une décision est une transaction.** Publication ou auteur, signalements clos et entrée du journal : tout est enregistré, ou rien. MongoDB n'accepte les transactions que sur un replica set, d'où le replica set à un seul nœud dans Docker Compose.
- **Deux décisions simultanées :** la première est enregistrée, la seconde reçoit une erreur 409. L'interface prévient alors le modérateur et montre la décision déjà prise.
- **Les droits sont vérifiés dans l'API** à chaque requête. L'interface masque ce qui n'est pas permis, mais seulement par confort.
- **Journal en ajout seul.** Aucune route ne le modifie, et le modèle Mongoose refuse les modifications et les suppressions. Le nom et le rôle de l'auteur de la décision sont copiés : l'entrée reste exacte si le compte change.
- **Connexion :** mots de passe hachés avec bcrypt, jeton valable 1 heure, blocage après 10 échecs en 15 minutes par adresse. Un e-mail inconnu et un mauvais mot de passe donnent la même réponse.
- **Décision en deux clics.** Le signalement le plus ancien s'ouvre seul : il reste à choisir l'action, écrire le motif et confirmer. Le suivant s'affiche ensuite.
- **Règles d'envoi en fonctions pures.** [`schedule.ts`](api/src/campaigns/schedule.ts) ne lit ni la base ni l'horloge, donc se teste avec de simples dates. Un test compare aussi son résultat à une recherche exhaustive sur 300 cas.
- **Campagnes simultanées :** chaque création modifie la ville visée. Deux créations en même temps entrent donc en conflit, et la seconde est recalculée en tenant compte de la première.
- **Pas de bibliothèque de graphiques ni de composants :** les barres des statistiques sont en HTML et CSS, avec un tableau des chiffres à côté.

## Hypothèses

- Toute décision clôt les signalements ouverts de la publication, y compris un avertissement ou une suspension. Avertir ou suspendre l'auteur ne retire pas la publication.
- On ne peut ni avertir ni suspendre à nouveau un auteur déjà suspendu : un avertissement ne doit pas lever une suspension.
- Le journal enregistre les décisions de modération. L'auteur d'une campagne est enregistré dans la campagne elle-même.
- Statistiques : un signalement est « reçu » le jour de sa création et « traité » le jour de la décision, en jours calendaires de Tunis.
- Heures calmes : 22 h 00 est calme, 8 h 00 est autorisé.
- Plafond : « 24 h » est une période glissante, pas un jour calendaire. Les notifications déjà prévues pour plus tard comptent aussi.
- Une notification qui ne peut pas partir à l'heure est reportée au premier moment possible, pas supprimée.
- Les comptes suspendus ne reçoivent pas les campagnes. Le sujet ne dit pas qui crée les campagnes : c'est réservé à l'administrateur.

## Limites connues

- Une personne qui a un accès direct à la base peut modifier le journal. Il faudrait des droits MongoDB séparés, ou un chaînage des entrées par empreinte.
- Un jeton reste valable jusqu'à une heure, même si le compte change de rôle. Il est gardé dans `sessionStorage`, donc lisible par un script malveillant injecté dans la page.
- Les comptes de la console viennent du script de génération : il n'y a pas d'écran pour les créer ni pour changer un mot de passe.
- Aucune décision ne peut être annulée, et une suspension ne peut pas être levée depuis la console.
- Une campagne ne peut être ni modifiée ni annulée, et une notification reportée peut arriver trop tard pour rester utile.
- Le compteur d'échecs de connexion est en mémoire : il repart de zéro au redémarrage de l'API.
- Le décalage horaire de Tunis est fixé à UTC+1, sans heure d'été.
- L'interface a peu de tests automatisés, et aucun test de bout en bout.
- Derrière un proxy, dont celui de Docker Compose, toutes les connexions viennent de la même adresse et partagent ce compteur.
- Le projet n'est pas préparé pour une mise en production (HTTPS, sauvegardes, supervision).

## Usage de l'IA

J'ai utilisé Claude Code (Anthropic). L'assistant a proposé le plan, puis écrit la quasi-totalité du code, des tests et de ce README à partir du sujet. J'ai validé le plan et décidé de l'enchaînement des étapes. L'assistant a aussi lancé les tests et essayé l'interface dans un navigateur avec les deux comptes.

## Sources

- Documentation de référence des outils : [MongoDB](https://www.mongodb.com/docs/manual/core/transactions/), [Mongoose](https://mongoosejs.com/docs/transactions.html), [Express](https://expressjs.com), [Angular](https://angular.dev), [Vitest](https://vitest.dev) et [GitHub Actions](https://docs.github.com/actions).
- Le script de génération utilise l'algorithme pseudo-aléatoire [mulberry32](https://gist.github.com/tommyettinger/46a874533244883189143505d203312c) de Tommy Ettinger (domaine public).
- Les bibliothèques sont listées dans [`api/package.json`](api/package.json) et [`web/package.json`](web/package.json). Aucun jeu de données ni image externe n'est utilisé, à part l'icône fournie par défaut par Angular.

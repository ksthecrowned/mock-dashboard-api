# API Mock Dashboard Marchand

API REST mock pour un **dashboard marchand** : les partenaires sont des **propriétaires de restaurants** (marchands) qui gèrent un ou plusieurs **restaurants** (enterprises). Ils utilisent le dashboard pour **suivre et traiter les commandes**, et pour **gérer leurs produits et stocks** (catalogue, quantités, alertes stock bas, mouvements de stock).

Construite avec [json-server](https://github.com/typicode/json-server) et des routes Express personnalisées. Propriétés et routes en anglais pour le code, documentation en français.

## Installation

```bash
npm install
```

## Lancement

```bash
npm run dev
```

URL de base de l’API : **http://localhost:3001**

- `npm run dev` — Serveur personnalisé (routes partenaires, entreprises, commandes, auth, etc. + json-server).
- `npm run dev:json-only` — json-server seul (sans routes personnalisées).

---

## Contexte

- **Partners** = marchands (propriétaires de restaurants).
- **Enterprises** = leurs restaurants (un ou plusieurs par partenaire).
- **Orders** = commandes clients pour un restaurant ; les marchands les voient et les mettent à jour (pending → accepted → preparing → ready → completed / cancelled).
- **Products** = articles du menu par restaurant (plats, boissons) ; **stock** optionnel via `quantityInStock` et `lowStockThreshold`.
- **Product variants** (déclinaisons) = taille/option par produit (ex. Pizza part individuelle / moyenne / familiale, Coca 33 cl / 50 cl) ; chaque déclinaison a son `price` et un stock optionnel.
- **Stock movements** = historique des entrées/sorties/réglages pour les produits (réappro, ventes, corrections).
- **Transactions** = paiements et remboursements liés aux commandes (ex. virement hebdo au marchand).

Pour **l’intégration frontend** (auth, exemples avec `fetch`, TypeScript, gestion d’erreurs), voir **[docs/FRONTEND_INTEGRATION.md](docs/FRONTEND_INTEGRATION.md)**.

---

## Routes personnalisées

Les réponses ont la forme : `{ "success": true, "message": "...", "data": ... }`.

### Auth (mock)

| Méthode | Route | Description |
|--------|--------|-------------|
| **POST** | `/auth/login` | Connexion avec `{ "email", "password" }`. Retourne `token` et `partner`. Le mot de passe est ignoré en mock. |
| **GET** | `/auth/me` | Profil du partenaire connecté. Header : `Authorization: Bearer <token>`. |
| **POST** | `/auth/logout` | Déconnexion (le client doit supprimer le token). |

Emails de test : `jean.dupont@example.com`, `marie.mbala@example.com`, `paul.nzouzi@example.com`, `sylvie.okemba@example.com`. Format du token : `mock-partner-{id}`.

### Partenaires (marchands)

| Méthode | Route | Description |
|--------|--------|-------------|
| **GET** | `/partners` | Liste tous les partenaires (plus récents en premier), avec `enterprise` et `city`. |
| **GET** | `/partners/:id` | Un partenaire avec `enterprise`, `country`, `city`, `district`, `quarter`. |
| **GET** | `/partners/by-email/:email` | Partenaire par email. |
| **POST** | `/partners` | Créer un partenaire. Optionnel : `enterprise` imbriqué pour créer un restaurant lié. |
| **POST** | `/partners/public` | Idem que `POST /partners`. |
| **PUT** | `/partners/:id` | Mettre à jour le partenaire. |
| **DELETE** | `/partners/:id` | Supprimer le partenaire et les entreprises liées. |

### Restaurants (enterprises)

| Méthode | Route | Description |
|--------|--------|-------------|
| **GET** | `/enterprises/by-partner/:partnerId` | Liste des restaurants d’un partenaire (marchand). |

### Commandes (dashboard marchand)

| Méthode | Route | Description |
|--------|--------|-------------|
| **GET** | `/orders/by-partner/:partnerId` | Liste des commandes des restaurants du partenaire. Optionnel : `?status=pending` (ou `accepted`, `preparing`, `ready`, `completed`, `cancelled`). |

La liste est triée par `createdAt` décroissant. Utiliser **PATCH** sur `/orders/:id` (json-server) pour mettre à jour le statut d’une commande.

### Produits et stock (dashboard marchand)

| Méthode | Route | Description |
|--------|--------|-------------|
| **GET** | `/products/by-partner/:partnerId` | Liste des produits des restaurants du partenaire. Optionnel : `?enterpriseId=1`, `?category=Plats`, `?lowStock=true` (produits à ou en dessous de `lowStockThreshold`). |
| **GET** | `/product-variants/by-partner/:partnerId` | Liste des **déclinaisons** (variants) des produits du partenaire. |
| **GET** | `/stock-movements/by-partner/:partnerId` | Mouvements de stock (entrée/sortie/réglage) des produits du partenaire. Optionnel : `?type=inbound` (ou `outbound`, `adjustment`). |

Utiliser **PATCH** sur `/products/:id` et **PATCH** sur `/productVariants/:id` (json-server) pour modifier un produit ou une déclinaison (prix, `isAvailable`, `quantityInStock`, etc.). **POST** sur `/stockMovements` pour enregistrer un nouveau mouvement.

---

## Schémas

### Partner (marchand)

| Propriété | Type | Description |
|-----------|------|-------------|
| `id` | number | Clé primaire |
| `firstName`, `lastName` | string | Nom et prénom |
| `email` | string | Email |
| `primaryPhone`, `secondaryPhone` | string | Téléphones |
| `address` | string | Adresse |
| `birthDate` | string | Date ISO (AAAA-MM-JJ) |
| `status` | string | `active` \| `inactive` \| `incomplete` |
| `gender` | string | `male` \| `female` |
| `active` | boolean | Compte actif |
| `avatarUrl`, `idFrontImageUrl`, `idBackImageUrl` | string | Images profil et pièce d’identité |
| `isOnline`, `isConnected` | boolean | État de connexion |
| `createdAt`, `updatedAt` | string | Horodatages ISO |
| `countryId`, `cityId`, `districtId`, `quarterId` | number | Clés étrangères localisation |

### Enterprise (restaurant)

| Propriété | Type | Description |
|-----------|------|-------------|
| `id` | number | Clé primaire |
| `partnerId` | number | Partenaire propriétaire (marchand) |
| `businessName` | string | Nom du restaurant |
| `activityType` | string | ex. `Restaurant`, `Fast food` |
| `email`, `primaryPhone`, `secondaryPhone` | string | Contact |
| `address`, `description` | string | Adresse et description |
| `logoUrl`, `bannerImageUrl` | string | URLs médias |
| `latitude`, `longitude` | number | Coordonnées |
| `commission` | number | Taux de commission plateforme |
| `active`, `isOnline`, `quarantine` | boolean | Indicateurs d’état |

### Order (commande)

| Propriété | Type | Description |
|-----------|------|-------------|
| `id` | number | Clé primaire |
| `enterpriseId` | number | Restaurant ayant reçu la commande |
| `status` | string | `pending` \| `accepted` \| `preparing` \| `ready` \| `completed` \| `cancelled` |
| `customerName`, `customerPhone` | string | Contact client |
| `deliveryAddress` | string | Adresse de livraison |
| `totalAmount` | number | Montant total (ex. FCFA) |
| `items` | array | `[{ "name", "quantity", "unitPrice" }, ...]` |
| `createdAt`, `updatedAt` | string | Horodatages ISO |

### Product (produit)

| Propriété | Type | Description |
|-----------|------|-------------|
| `id` | number | Clé primaire |
| `enterpriseId` | number | Restaurant qui vend ce produit |
| `name`, `description` | string | Nom et description |
| `unitPrice` | number | Prix unitaire (ex. FCFA) |
| `category` | string | ex. `Plats`, `Boissons`, `Desserts`, `Accompagnements` |
| `imageUrl` | string \| null | Image du produit |
| `isAvailable` | boolean | Visible et en vente |
| `quantityInStock` | number \| null | Stock actuel ; `null` = pas de suivi stock (illimité) |
| `lowStockThreshold` | number \| null | Alerte si stock ≤ cette valeur |
| `unit` | string | ex. `portion`, `unit` |
| `createdAt`, `updatedAt` | string | Horodatages ISO |

Un produit peut n’avoir **aucune déclinaison** (prix unique via `unitPrice`) ou **plusieurs déclinaisons** dans `productVariants` ; dans ce cas, le front peut les afficher et utiliser le `price` de la déclinaison pour la ligne de commande.

### Product variant (déclinaison)

| Propriété | Type | Description |
|-----------|------|-------------|
| `id` | number | Clé primaire |
| `productId` | number | Produit parent |
| `name` | string | Libellé (ex. « Part moyenne », « 50 cl », « Double ») |
| `price` | number | Prix de cette déclinaison (ex. FCFA) |
| `quantityInStock` | number \| null | Stock pour cette déclinaison ; `null` = pas de suivi |
| `lowStockThreshold` | number \| null | Seuil d’alerte stock bas |
| `sku` | string | Code SKU optionnel |
| `isAvailable` | boolean | En vente |
| `sortOrder` | number | Ordre d’affichage |
| `createdAt`, `updatedAt` | string | Horodatages ISO |

Dans les **lignes de commande**, vous pouvez stocker `variantId` (et optionnellement `productId`) en plus de `name`, `quantity`, `unitPrice` pour enregistrer quelle déclinaison a été commandée.

### Stock movement (mouvement de stock)

| Propriété | Type | Description |
|-----------|------|-------------|
| `id` | number | Clé primaire |
| `productId` | number | Produit concerné |
| `type` | string | `inbound` \| `outbound` \| `adjustment` |
| `quantity` | number | Positif pour entrée, négatif pour sortie/réglage |
| `note` | string | Commentaire ou motif optionnel |
| `createdAt` | string | Horodatage ISO |

---

## Exemples

```bash
# Liste des partenaires (marchands)
curl http://localhost:3001/partners

# Restaurants du partenaire 1
curl http://localhost:3001/enterprises/by-partner/1

# Toutes les commandes du partenaire 1
curl http://localhost:3001/orders/by-partner/1

# Uniquement les commandes en attente (partenaire 1)
curl "http://localhost:3001/orders/by-partner/1?status=pending"

# Mettre à jour le statut d’une commande (accepter la commande 1)
curl -X PATCH http://localhost:3001/orders/1 -H "Content-Type: application/json" -d '{"status":"accepted"}'

# Tous les produits du partenaire 1
curl http://localhost:3001/products/by-partner/1

# Toutes les déclinaisons (partenaire 2)
curl http://localhost:3001/product-variants/by-partner/2

# Produits en stock bas uniquement (partenaire 1)
curl "http://localhost:3001/products/by-partner/1?lowStock=true"

# Mouvements de stock du partenaire 2
curl http://localhost:3001/stock-movements/by-partner/2

# Mettre à jour le stock d’un produit (ex. après réappro)
curl -X PATCH http://localhost:3001/products/9 -H "Content-Type: application/json" -d '{"quantityInStock":96}'
```

---

## Ressources json-server (CRUD complet)

Toutes les ressources supportent GET, POST, PUT, PATCH, DELETE. Filtrage par paramètres de requête (ex. `?partnerId=1`, `?enterpriseId=1`, `?status=pending`).

| Ressource | Description | Relations principales |
|-----------|-------------|------------------------|
| `partners` | Marchands (propriétaires de restaurants) | `countryId`, `cityId`, `districtId`, `quarterId` |
| `enterprises` | Restaurants | `partnerId` |
| `orders` | Commandes clients | `enterpriseId` |
| `products` | Produits / articles par restaurant | `enterpriseId` |
| `productVariants` | Déclinaisons (taille, option) par produit | `productId` |
| `stockMovements` | Historique entrées/sorties/réglages stock | `productId` |
| `transactions` | Paiements / remboursements | `partnerId`, `enterpriseId` |
| `countries`, `cities`, `districts`, `quarters` | Localisation | — |
| `users`, `roles`, `permissions` | Utilisateurs plateforme (ex. admin) | `roleId` |
| `alerts` | Notifications pour les marchands (nouvelle commande, annulée, etc.) | `partnerId`, `orderId` |
| `devices` | Appareils | `userId` |

Exemples : `GET /orders?enterpriseId=1`, `GET /products?enterpriseId=1`, `GET /productVariants?productId=7`, `GET /products?category=Boissons`, `GET /stockMovements?productId=9`, `GET /transactions?partnerId=1`, `GET /alerts?partnerId=1`.

Utiliser l’URL de base `http://localhost:3001` dans votre dashboard marchand Next.js/TypeScript (requêtes avec `fetch`).
# mock-dashboard-api

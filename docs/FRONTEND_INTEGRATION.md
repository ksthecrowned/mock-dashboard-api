# Documentation d’intégration frontend

Ce document décrit comment consommer l’API mock du dashboard marchand depuis une application front (Next.js, React, etc.).

---

## 1. Base URL et CORS

- **URL de base** : `http://localhost:3001` (en dev).
- **CORS** : autorisé pour toutes origines (`noCors: false`). Vous pouvez appeler l’API depuis un front sur un autre port (ex. `http://localhost:3000`).
- Préfixer toutes les requêtes par cette base (ex. `fetch(`${API_BASE}/partners`)`).

```ts
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
```

---

## 2. Authentification (mock)

L’API expose des routes d’auth **simulées** : pas de vrai mot de passe, token fixe par partenaire.

### 2.1 Connexion

**POST** `/auth/login`

**Body (JSON)** :
```json
{
  "email": "jean.dupont@example.com",
  "password": "any"
}
```

En mock, seul `email` est utilisé ; le mot de passe est ignoré.

**Réponse 200** :
```json
{
  "success": true,
  "message": "Connexion réussie.",
  "data": {
    "token": "mock-partner-1",
    "partner": { "id": 1, "firstName": "Jean", "lastName": "Dupont", "email": "...", "enterprise": { ... }, "city": { ... } },
    "expiresAt": "2024-03-19T12:00:00.000Z"
  }
}
```

**Réponse 401** (email inconnu) :
```json
{
  "success": false,
  "message": "Email ou mot de passe incorrect."
}
```

### 2.2 Profil courant (utilisateur connecté)

**GET** `/auth/me`  
**Header** : `Authorization: Bearer <token>`

**Réponse 200** :
```json
{
  "success": true,
  "message": "Profil récupéré avec succès.",
  "data": {
    "partner": { "id": 1, "firstName": "Jean", "lastName": "Dupont", "enterprise": { ... }, "country": { ... }, "city": { ... }, ... }
  }
}
```

**Réponse 401** (token absent ou invalide) :
```json
{
  "success": false,
  "message": "Token manquant ou invalide."
}
```

### 2.3 Déconnexion

**POST** `/auth/logout`  
Pas de body requis. Côté mock, le serveur renvoie toujours succès ; le client doit supprimer le token (localStorage, cookie, state).

### 2.4 Utilisation côté front

1. Après login réussi, stocker `data.token` et éventuellement `data.partner` (pour éviter un appel immédiat à `/auth/me`).
2. Envoyer le token dans toutes les requêtes protégées :  
   `headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }`
3. Si une requête renvoie 401, rediriger vers la page de connexion et supprimer le token.
4. Pour les routes “by-partner” (orders, products, etc.), utiliser `partner.id` issu du login ou de `/auth/me`.

**Exemple (fetch)** :
```ts
const token = localStorage.getItem('token');
const res = await fetch(`${API_BASE}/auth/me`, {
  headers: { Authorization: `Bearer ${token}` },
});
if (res.status === 401) {
  localStorage.removeItem('token');
  redirectToLogin();
  return;
}
const json = await res.json();
const partner = json.data?.partner;
```

**Emails de test** (présents dans `db.json`) :  
`jean.dupont@example.com`, `marie.mbala@example.com`, `paul.nzouzi@example.com`, `sylvie.okemba@example.com`.

---

## 3. Format des réponses

### Réponses “custom” (auth, partners, orders, products, etc.)

- Succès : `{ "success": true, "message": "...", "data": ... }`
- Erreur : `{ "success": false, "message": "...", "error": "..." }` (optionnel)

### Réponses json-server (CRUD sur ressources)

- **GET** liste : tableau directement, ex. `[ { "id": 1, ... }, ... ]`
- **GET** un élément : objet directement, ex. `{ "id": 1, ... }`
- **POST/PATCH** : objet créé/modifié

Pour les routes custom, toujours utiliser `response.data` après avoir vérifié `response.success`.

---

## 4. Endpoints principaux (par usage)

### 4.1 Auth

| Méthode | URL | Description |
|--------|-----|-------------|
| POST | `/auth/login` | Connexion (body : `email`, `password`) |
| GET | `/auth/me` | Profil partenaire (header `Authorization`) |
| POST | `/auth/logout` | Déconnexion (côté client : supprimer le token) |

### 4.2 Partenaire connecté

| Méthode | URL | Description |
|--------|-----|-------------|
| GET | `/partners/:id` | Détail partenaire (avec enterprise, city, etc.) |
| PUT | `/partners/:id` | Mise à jour partenaire |

### 4.3 Restaurants du partenaire

| Méthode | URL | Description |
|--------|-----|-------------|
| GET | `/enterprises/by-partner/:partnerId` | Liste des restaurants du marchand |

### 4.4 Commandes

| Méthode | URL | Description |
|--------|-----|-------------|
| GET | `/orders/by-partner/:partnerId` | Liste des commandes. Query : `?status=pending` |
| GET | `/orders/:id` | Détail d’une commande |
| PATCH | `/orders/:id` | Mise à jour (ex. `{ "status": "accepted" }`) |

### 4.5 Produits et déclinaisons

| Méthode | URL | Description |
|--------|-----|-------------|
| GET | `/products/by-partner/:partnerId` | Liste des produits. Query : `?enterpriseId=1`, `?category=Plats`, `?lowStock=true` |
| GET | `/product-variants/by-partner/:partnerId` | Liste des déclinaisons |
| GET | `/products/:id` | Détail produit |
| PATCH | `/products/:id` | Mise à jour produit |
| GET | `/productVariants?productId=7` | Déclinaisons d’un produit |
| PATCH | `/productVariants/:id` | Mise à jour déclinaison |

### 4.6 Stock

| Méthode | URL | Description |
|--------|-----|-------------|
| GET | `/stock-movements/by-partner/:partnerId` | Mouvements de stock. Query : `?type=inbound` |
| POST | `/stockMovements` | Créer un mouvement (body : `productId`, `type`, `quantity`, `note`) |

### 4.7 Autres ressources (json-server)

- `GET/POST/PUT/PATCH/DELETE` sur `/partners`, `/enterprises`, `/orders`, `/products`, `/productVariants`, `/transactions`, `/alerts`, etc.
- Filtres par query : `?enterpriseId=1`, `?status=pending`, `?partnerId=1`, etc.

---

## 5. Exemples avec fetch (TypeScript)

### Client API minimal

```ts
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
};

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (token) (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const json = await res.json().catch(() => ({}));

  if (!res.ok) {
    return { success: false, message: json.message ?? res.statusText, error: json.error };
  }
  return { success: true, data: json.data ?? json, message: json.message };
}

// Auth
export async function login(email: string, password: string) {
  return request<{ token: string; partner: unknown; expiresAt: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function getMe() {
  return request<{ partner: unknown }>('/auth/me');
}

export async function logout() {
  return request('/auth/logout', { method: 'POST' });
}

// Données marchand
export async function getOrdersByPartner(partnerId: number, status?: string) {
  const q = status ? `?status=${encodeURIComponent(status)}` : '';
  return request<Order[]>(`/orders/by-partner/${partnerId}${q}`);
}

export async function updateOrderStatus(orderId: number, status: string) {
  return request<Order>(`/orders/${orderId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function getProductsByPartner(partnerId: number, params?: { enterpriseId?: number; category?: string; lowStock?: boolean }) {
  const search = new URLSearchParams();
  if (params?.enterpriseId) search.set('enterpriseId', String(params.enterpriseId));
  if (params?.category) search.set('category', params.category);
  if (params?.lowStock) search.set('lowStock', 'true');
  const q = search.toString() ? `?${search}` : '';
  return request<Product[]>(`/products/by-partner/${partnerId}${q}`);
}

// Types minimaux (à étendre selon vos besoins)
export interface Order {
  id: number;
  enterpriseId: number;
  status: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  totalAmount: number;
  items: { name: string; quantity: number; unitPrice: number }[];
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: number;
  enterpriseId: number;
  name: string;
  description: string;
  unitPrice: number;
  category: string;
  isAvailable: boolean;
  quantityInStock: number | null;
  lowStockThreshold: number | null;
}
```

---

## 6. Gestion des erreurs

- **400** : body invalide ou paramètre manquant (ex. login sans email). Lire `message` (et éventuellement `erreurs` / `error`).
- **401** : non authentifié ou token invalide. Supprimer le token et rediriger vers la page de connexion.
- **404** : ressource introuvable (ex. partenaire ou commande inexistante).
- **500** : erreur serveur. Afficher un message générique et éventuellement logger `error`.

Pour les réponses custom, vérifier `success === false` et afficher `message` à l’utilisateur.

---

## 7. Bonnes pratiques

1. **Centraliser la base URL** dans une variable d’environnement (ex. `NEXT_PUBLIC_API_URL`).
2. **Stocker le token** de façon sécurisée (httpOnly cookie en prod ; en dev mock, localStorage suffit).
3. **Intercepter les 401** pour déconnecter et rediriger vers la page de login.
4. **Utiliser le `partnerId`** issu de `/auth/me` ou du login pour les routes `/orders/by-partner/:partnerId`, `/products/by-partner/:partnerId`, etc.
5. **Typer les réponses** (TypeScript) à partir des schémas décrits dans le README (Partner, Order, Product, ProductVariant, etc.).

---

## 8. Résumé des comptes de test (auth)

| Email | Token après login | Partenaire |
|-------|-------------------|------------|
| jean.dupont@example.com | mock-partner-1 | Jean Dupont (Le Bistro Dupont) |
| marie.mbala@example.com | mock-partner-2 | Marie Mbala (Pizza Mbala) |
| paul.nzouzi@example.com | mock-partner-3 | Paul Nzouzi (Nzouzi Grill) |
| sylvie.okemba@example.com | mock-partner-4 | Sylvie Okemba |

Le mot de passe est ignoré en mock ; vous pouvez envoyer n’importe quelle chaîne (ex. `"password"`).

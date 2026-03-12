const jsonServer = require('json-server');
const path = require('path');

const server = jsonServer.create();
const router = jsonServer.router(path.join(__dirname, 'db.json'));
const middlewares = jsonServer.defaults({ noCors: false });

server.use(middlewares);
server.use(jsonServer.bodyParser);

const db = router.db;

// ----- Auth (mock: token = "mock-partner-{id}", no password check) -----

function parsePartnerIdFromToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7);
  const m = token.match(/^mock-partner-(\d+)$/);
  return m ? parseInt(m[1], 10) : null;
}

// POST /auth/login — login as partner (merchant) by email; password ignored in mock
server.post('/auth/login', (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'L\'email est requis.',
      });
    }
    const partner = db.get('partners').find({ email: email.trim() }).value();
    if (!partner) {
      return res.status(401).json({
        success: false,
        message: 'Email ou mot de passe incorrect.',
      });
    }
    const token = `mock-partner-${partner.id}`;
    const data = partnerWithListIncludes(partner);
    res.status(200).json({
      success: true,
      message: 'Connexion réussie.',
      data: {
        token,
        partner: data,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      },
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Échec de la connexion.',
      error: err.message,
    });
  }
});

// GET /auth/me — current partner from Bearer token
server.get('/auth/me', (req, res) => {
  try {
    const partnerId = parsePartnerIdFromToken(req.get('Authorization'));
    if (!partnerId) {
      return res.status(401).json({
        success: false,
        message: 'Token manquant ou invalide.',
      });
    }
    const partner = db.get('partners').find({ id: partnerId }).value();
    if (!partner) {
      return res.status(401).json({
        success: false,
        message: 'Partenaire non trouvé.',
      });
    }
    const data = partnerWithDetailIncludes(partner);
    res.json({
      success: true,
      message: 'Profile retrieved successfully.',
      data: { partner: data },
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Impossible de récupérer le profil.',
      error: err.message,
    });
  }
});

// POST /auth/logout — no-op for mock (client discards token)
server.post('/auth/logout', (req, res) => {
  res.json({
    success: true,
    message: 'Déconnexion réussie.',
  });
});

function nextId(collection) {
  const items = db.get(collection).value();
  if (!items.length) return 1;
  return Math.max(...items.map((x) => (x.id ?? 0))) + 1;
}

function partnerWithListIncludes(partner) {
  const enterprise = db.get('enterprises').find({ partnerId: partner.id }).value();
  const city = partner.cityId ? db.get('cities').find({ id: partner.cityId }).value() : null;
  return {
    ...partner,
    ...(enterprise && { enterprise }),
    ...(city && { city }),
  };
}

function partnerWithDetailIncludes(partner) {
  const enterprise = db.get('enterprises').find({ partnerId: partner.id }).value();
  const country = partner.countryId ? db.get('countries').find({ id: partner.countryId }).value() : null;
  const city = partner.cityId ? db.get('cities').find({ id: partner.cityId }).value() : null;
  const district = partner.districtId ? db.get('districts').find({ id: partner.districtId }).value() : null;
  const quarter = partner.quarterId ? db.get('quarters').find({ id: partner.quarterId }).value() : null;
  return {
    ...partner,
    ...(enterprise && { enterprise }),
    ...(country && { country }),
    ...(city && { city }),
    ...(district && { district }),
    ...(quarter && { quarter }),
  };
}

// GET /partners — list all partners (newest first)
server.get('/partners', (req, res) => {
  try {
    const partners = db.get('partners').orderBy(['createdAt'], ['desc']).value();
    const data = partners.map(partnerWithListIncludes);
    res.json({
      success: true,
      message: 'Partners retrieved successfully.',
      data,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve partners.',
      error: err.message,
    });
  }
});

// GET /partners/by-email/:email — find partner by email (must be before /:id)
server.get('/partners/by-email/:email', (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email);
    const partner = db.get('partners').find({ email }).value();
    if (!partner) {
      return res.status(404).json({
        success: false,
        message: 'Partenaire non trouvé.',
      });
    }
    const data = partnerWithDetailIncludes(partner);
    res.json({
      success: true,
      message: 'Partner retrieved successfully.',
      data,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve partner.',
      error: err.message,
    });
  }
});

// GET /partners/:id — get one partner by id
server.get('/partners/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const partner = db.get('partners').find({ id }).value();
    if (!partner) {
      return res.status(404).json({
        success: false,
        message: 'Partenaire non trouvé.',
      });
    }
    const data = partnerWithDetailIncludes(partner);
    res.json({
      success: true,
      message: 'Partner retrieved successfully.',
      data,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve partner.',
      error: err.message,
    });
  }
});

function createPartner(req, res) {
  try {
    const body = { ...req.body };
    const enterprise = body.enterprise;
    delete body.enterprise;

    body.id = nextId('partners');
    if (body.createdAt == null) body.createdAt = new Date().toISOString();
    if (body.updatedAt == null) body.updatedAt = body.createdAt;
    if (body.isOnline == null) body.isOnline = false;
    if (body.isConnected == null) body.isConnected = false;
    if (body.active == null) body.active = true;
    if (body.status == null) body.status = 'incomplete';

    db.get('partners').push(body).write();

    if (enterprise && typeof enterprise === 'object') {
      const ent = {
        ...enterprise,
        id: nextId('enterprises'),
        partnerId: body.id,
        isOnline: enterprise.isOnline ?? false,
        isConnected: enterprise.isConnected ?? false,
        active: enterprise.active ?? false,
        quarantine: enterprise.quarantine ?? false,
      };
      db.get('enterprises').push(ent).write();
    }

    res.status(200).json({
      success: true,
      message: 'Partner and enterprise created successfully.',
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to create partner.',
      error: err.message,
    });
  }
}

server.post('/partners', createPartner);
server.post('/partners/public', createPartner);

// PUT /partners/:id — update partner
server.put('/partners/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const partner = db.get('partners').find({ id }).value();
    if (!partner) {
      return res.status(404).json({
        success: false,
        message: 'Partenaire non trouvé.',
      });
    }
    const updates = { ...req.body };
    delete updates.id;
    delete updates.createdAt;
    updates.updatedAt = new Date().toISOString();
    db.get('partners').find({ id }).assign(updates).write();
    res.json({
      success: true,
      message: 'Partner updated successfully.',
      data: [1],
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});

// DELETE /partners/:id
server.delete('/partners/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const partner = db.get('partners').find({ id }).value();
    if (!partner) {
      return res.status(404).json({
        success: false,
        message: 'Partenaire non trouvé.',
      });
    }
    db.get('partners').remove({ id }).write();
    db.get('enterprises').remove({ partnerId: id }).write();
    res.json({
      success: true,
      message: `Partner "${partner.lastName}" deleted successfully.`,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to delete partner.',
      error: err.message,
    });
  }
});

// GET /enterprises/by-partner/:partnerId — list restaurants for a partner (merchant)
server.get('/enterprises/by-partner/:partnerId', (req, res) => {
  try {
    const partnerId = parseInt(req.params.partnerId, 10);
    const data = db.get('enterprises').filter({ partnerId }).value();
    res.json({
      success: true,
      message: 'Enterprises retrieved successfully.',
      data,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve enterprises.',
      error: err.message,
    });
  }
});

// GET /orders/by-partner/:partnerId — list all orders for a partner's restaurants (merchant dashboard)
server.get('/orders/by-partner/:partnerId', (req, res) => {
  try {
    const partnerId = parseInt(req.params.partnerId, 10);
    const enterprises = db.get('enterprises').filter({ partnerId }).value();
    const enterpriseIds = enterprises.map((e) => e.id);
    let orders = db.get('orders').value().filter((o) => enterpriseIds.includes(o.enterpriseId));
    const statusFilter = req.query.status;
    if (statusFilter) orders = orders.filter((o) => o.status === statusFilter);
    const data = orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({
      success: true,
      message: 'Orders retrieved successfully.',
      data,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve orders.',
      error: err.message,
    });
  }
});

// GET /products/by-partner/:partnerId — list all products for a partner's restaurants (merchant dashboard)
server.get('/products/by-partner/:partnerId', (req, res) => {
  try {
    const partnerId = parseInt(req.params.partnerId, 10);
    const enterprises = db.get('enterprises').filter({ partnerId }).value();
    const enterpriseIds = enterprises.map((e) => e.id);
    let products = db.get('products').value().filter((p) => enterpriseIds.includes(p.enterpriseId));
    const enterpriseFilter = req.query.enterpriseId;
    if (enterpriseFilter) {
      const eid = parseInt(enterpriseFilter, 10);
      if (enterpriseIds.includes(eid)) products = products.filter((p) => p.enterpriseId === eid);
    }
    const categoryFilter = req.query.category;
    if (categoryFilter) products = products.filter((p) => p.category === categoryFilter);
    const lowStockOnly = req.query.lowStock === 'true';
    if (lowStockOnly) {
      products = products.filter(
        (p) =>
          p.quantityInStock != null &&
          p.lowStockThreshold != null &&
          p.quantityInStock <= p.lowStockThreshold
      );
    }
    const data = products.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    res.json({
      success: true,
      message: 'Products retrieved successfully.',
      data,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve products.',
      error: err.message,
    });
  }
});

// GET /product-variants/by-partner/:partnerId — list all variants for a partner's products (declinaisons)
server.get('/product-variants/by-partner/:partnerId', (req, res) => {
  try {
    const partnerId = parseInt(req.params.partnerId, 10);
    const enterprises = db.get('enterprises').filter({ partnerId }).value();
    const enterpriseIds = enterprises.map((e) => e.id);
    const products = db.get('products').value().filter((p) => enterpriseIds.includes(p.enterpriseId));
    const productIds = products.map((p) => p.id);
    let variants = db.get('productVariants').value().filter((v) => productIds.includes(v.productId));
    variants = variants.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    res.json({
      success: true,
      message: 'Product variants retrieved successfully.',
      data: variants,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve product variants.',
      error: err.message,
    });
  }
});

// GET /stock-movements/by-partner/:partnerId — list stock movements for a partner's products
server.get('/stock-movements/by-partner/:partnerId', (req, res) => {
  try {
    const partnerId = parseInt(req.params.partnerId, 10);
    const enterprises = db.get('enterprises').filter({ partnerId }).value();
    const enterpriseIds = enterprises.map((e) => e.id);
    const products = db.get('products').value().filter((p) => enterpriseIds.includes(p.enterpriseId));
    const productIds = products.map((p) => p.id);
    let movements = db.get('stockMovements').value().filter((m) => productIds.includes(m.productId));
    const typeFilter = req.query.type;
    if (typeFilter) movements = movements.filter((m) => m.type === typeFilter);
    const data = movements.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({
      success: true,
      message: 'Stock movements retrieved successfully.',
      data,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve stock movements.',
      error: err.message,
    });
  }
});

// Mount json-server router (standard CRUD: /partners, /enterprises, /users, etc.)
server.use(router);

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Mock API running at http://localhost:${PORT}`);
});

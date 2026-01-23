const functions = require('firebase-functions');
const admin = require('firebase-admin');

admin.initializeApp();

/**
 * Cloud Function para gerar página de compartilhamento com meta-tags Open Graph
 * Endpoint: https://seu-projeto.web.app/share?sku=ABC123
 * 
 * O WhatsApp faz scraping desta página e encontra as meta-tags fixas.
 * Após 1 segundo, redireciona o usuário para a página principal do produto.
 */
exports.share = functions.https.onRequest(async (req, res) => {
  try {
    const sku = req.query.sku;
    
    if (!sku) {
      return res.status(400).send('SKU não informado. Use: /share?sku=ABC123');
    }

    // Buscar todos os produtos do Realtime Database
    const snapshot = await admin.database().ref('products').once('value');
    const produtos = snapshot.val();
    
    if (!produtos) {
      return res.status(404).send('Nenhum produto encontrado.');
    }

    // Encontrar produto pelo SKU (últimos 6 caracteres do ID)
    let produto = null;
    const skuLower = sku.toLowerCase();
    
    for (const [id, p] of Object.entries(produtos)) {
      const idFull = String(id).toLowerCase();
      const idShort = String(id).slice(-6).toLowerCase();
      
      if (idFull === skuLower || idShort === skuLower) {
        produto = { id, ...p };
        break;
      }
    }

    if (!produto) {
      return res.status(404).send('Produto não encontrado com SKU: ' + sku);
    }

    // Extrair dados do produto
    const titulo = `${produto.marca || ''} ${produto.modelo || ''}`.trim();
    const preco = produto.preco || 0;
    const precoFormatado = new Intl.NumberFormat('pt-BR', { 
      style: 'currency', 
      currency: 'BRL' 
    }).format(preco);
    
    const imagem = Array.isArray(produto.imgs) 
      ? (produto.imgs[0] || produto.img || '') 
      : (produto.img || '');
    
    // URL base do site (ajuste para seu domínio)
    // No Firebase Hosting, use o domínio automaticamente:
    const baseUrl = `https://${req.hostname}`;
    const redirectUrl = `${baseUrl}/index.html?sku=${encodeURIComponent(sku)}`;
    const shareUrl = `${baseUrl}/share?sku=${encodeURIComponent(sku)}`;

    // Gerar HTML com meta-tags Open Graph
    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${titulo} - Pegada Online</title>
  
  <!-- Open Graph / Facebook -->
  <meta property="og:type" content="product">
  <meta property="og:title" content="${titulo}">
  <meta property="og:description" content="Por ${precoFormatado} 🔥 Veja já na Pegada Online!">
  <meta property="og:image" content="${imagem}">
  <meta property="og:url" content="${shareUrl}">
  <meta property="og:site_name" content="Pegada Online">
  
  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${titulo}">
  <meta name="twitter:description" content="Por ${precoFormatado}">
  <meta name="twitter:image" content="${imagem}">
  
  <!-- WhatsApp otimização -->
  <meta property="og:image:width" content="800">
  <meta property="og:image:height" content="800">
  <meta property="og:image:alt" content="${titulo}">
  
  <!-- Redirecionamento automático após 1 segundo -->
  <meta http-equiv="refresh" content="1;url=${redirectUrl}">
  
  <style>
    body {
      font-family: 'Segoe UI', sans-serif;
      background: linear-gradient(135deg, #F8F9FA 0%, rgba(0, 163, 108, 0.20) 40%, #FFFFFF 100%);
      display: flex;
      justify-content: center;
      align-items: center;
      height: 100vh;
      margin: 0;
      color: #1A1A1A;
    }
    .container {
      text-align: center;
      background: white;
      padding: 40px;
      border-radius: 12px;
      box-shadow: 0 12px 40px rgba(16,24,40,0.1);
    }
    .logo {
      max-width: 120px;
      margin-bottom: 20px;
    }
    h1 {
      font-size: 24px;
      margin: 0 0 10px;
      color: #00A36C;
    }
    p {
      font-size: 16px;
      color: #6B7280;
    }
    .spinner {
      margin: 20px auto;
      width: 40px;
      height: 40px;
      border: 4px solid #E8EAED;
      border-top-color: #00A36C;
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  </style>
</head>
<body>
  <div class="container">
    <img class="logo" src="https://i.ibb.co/yBnCXjXf/Black-and-Cream-Beauty-and-Fashion-Logo-1.png" alt="Pegada Online">
    <h1>${titulo}</h1>
    <p>${precoFormatado}</p>
    <div class="spinner"></div>
    <p style="font-size: 14px;">Redirecionando para o produto...</p>
  </div>
  
  <script>
    // Redirecionamento alternativo via JS (caso meta refresh falhe)
    setTimeout(() => {
      window.location.href = "${redirectUrl}";
    }, 1000);
  </script>
</body>
</html>`;

    // Enviar resposta HTML
    res.set('Cache-Control', 'public, max-age=300'); // Cache por 5 minutos
    res.status(200).send(html);
    
  } catch (error) {
    console.error('Erro na função share:', error);
    res.status(500).send('Erro ao processar compartilhamento: ' + error.message);
  }
});


/* ARQUIVO: js/config.js */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyAPbF8P7PDTtUjKjiME1Wj3kxpDZ9gHspQ",
  authDomain: "pegada--online.firebaseapp.com",
  databaseURL: "https://pegada--online-default-rtdb.firebaseio.com",
  projectId: "pegada--online",
  storageBucket: "pegada--online.firebasestorage.app",
  messagingSenderId: "85358642638",
  appId: "1:85358642638:web:dfdd34e39977722849d79f",
  measurementId: "G-2C48TJYWDH"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const storage = getStorage(app);

window.db = db;
window.storage = storage;

// Capturar erros globais não tratados
window.addEventListener('error', function(event) {
    console.error('=== ERRO NÃO TRATADO ===', event.error, event.message);
    console.error('Stack:', event.error ? event.error.stack : 'N/A');
});

window.addEventListener('unhandledrejection', function(event) {
    console.error('=== PROMISE REJECTION NÃO TRATADA ===', event.reason);
});

// Restaurar sessão do localStorage IMEDIATAMENTE (sem esperar Firebase)
// Nota: entrarNoSistema() será chamada quando auth.js carregar
try {
    const saved = localStorage.getItem('usuarioLogadoData');
    if(saved) {
        const userData = JSON.parse(saved);
        window.usuarioLogado = userData;
    }
} catch(e) { /* ignore parse errors */ }

window.usuarios = [];
window.produtos = [];
window.carrinho = []; // ADICIONADO: Agora o carrinho existe desde o início!

// Toast helper minimal
window.showToast = function(message, type = 'info', timeout = 3500) {
  try {
    const container = document.getElementById('toast-container');
    if(!container) return alert(message);
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerText = message;
    container.appendChild(el);
    // force reflow to allow transition
    void el.offsetWidth;
    el.classList.add('show');
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 300);
    }, timeout);
  } catch (e) {
    try { alert(message); } catch(_) {}
  }
};

// Helper para formatar valores em BRL com 2 casas decimais
window.formatCurrency = function(value) {
  const num = parseFloat(value || 0) || 0;
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(num);
};
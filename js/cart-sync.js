/* ARQUIVO: js/cart-sync.js — Sincronização de Carrinho entre Abas e Dispositivos */

// Usar BroadcastChannel para comunicação entre abas (mesma janela)
let cartBroadcastChannel = null;

window.initCartSync = function() {
    // Suporte a BroadcastChannel (comunicação entre abas)
    if('BroadcastChannel' in window) {
        try {
            cartBroadcastChannel = new BroadcastChannel('pegada-cart');
            cartBroadcastChannel.onmessage = (event) => {
                if(event.data.type === 'CART_UPDATED') {
                    // Outra aba atualizou o carrinho
                    window.carrinho = event.data.carrinho;
                    const badge = document.getElementById('cart-count');
                    if(badge) badge.innerText = window.carrinho.length;
                    if(window.renderCarrinho) window.renderCarrinho();
                    console.log('✅ Carrinho sincronizado de outra aba');
                }
            };
        } catch(e) {
            console.warn('BroadcastChannel não disponível:', e);
        }
    }
}

// Broadcast do carrinho para outras abas
window.broadcastCartUpdate = function() {
    if(cartBroadcastChannel) {
        try {
            cartBroadcastChannel.postMessage({
                type: 'CART_UPDATED',
                carrinho: window.carrinho || []
            });
        } catch(e) {
            console.error('Erro ao fazer broadcast do carrinho:', e);
        }
    }
}

// Sobrescrever saveCartToDB para fazer broadcast também
const originalSaveCartToDB = window.saveCartToDB;
window.saveCartToDB = function() {
    originalSaveCartToDB();
    window.broadcastCartUpdate();
}

// Sobrescrever adicionarAoCarrinho para fazer broadcast
const originalAdicionarAoCarrinho = window.adicionarAoCarrinho;
window.adicionarAoCarrinho = function() {
    originalAdicionarAoCarrinho();
    window.broadcastCartUpdate();
}

// Sobrescrever removerItem para fazer broadcast
const originalRemoverItem = window.removerItem;
window.removerItem = function(idx) {
    originalRemoverItem(idx);
    window.broadcastCartUpdate();
}

// Inicializar ao carregar
window.addEventListener('load', () => {
    window.initCartSync();
});

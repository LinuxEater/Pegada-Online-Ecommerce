/* ARQUIVO: js/chat-enhanced.js — Melhorias de UX no Chat */

// Armazenar último status de digitação
let lastTypingStatus = {};
let typingTimeouts = {};

// Indicador de digitação
window.startTypingIndicator = function(userId) {
    if(!userId || userId === 'ADMIN') return;
    
    // Mostrar indicador na conversa
    const box = document.getElementById('chat-msgs-box');
    if(!box) return;
    
    // Remover indicador anterior
    const old = document.querySelector('.chat-typing-indicator');
    if(old) old.remove();
    
    // Adicionar novo
    const div = document.createElement('div');
    div.className = 'chat-typing-indicator';
    div.innerHTML = `<span></span><span></span><span></span> ${window.usuarios.find(u => u.id === userId)?.apelido || 'Usuário'} está digitando...`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
}

window.stopTypingIndicator = function() {
    const indicator = document.querySelector('.chat-typing-indicator');
    if(indicator) indicator.remove();
}

// Debounce para enviar status de digitação
window.onChatInputChange = function(event) {
    const isMsgInput = event && event.target && event.target.id === 'msgInput';
    if(!isMsgInput) return;
    
    const hasText = (document.getElementById('msgInput').value || '').trim().length > 0;
    
    if(hasText && window.idConversaAberta) {
        // Enviar evento de "digitando"
        lastTypingStatus[window.idConversaAberta] = Date.now();
        
        // Limpar timeout anterior
        if(typingTimeouts[window.idConversaAberta]) {
            clearTimeout(typingTimeouts[window.idConversaAberta]);
        }
        
        // Auto-limpar após 3 segundos
        typingTimeouts[window.idConversaAberta] = setTimeout(() => {
            delete lastTypingStatus[window.idConversaAberta];
        }, 3000);
    }
}

// Busca em histórico de chat
window.searchChatHistory = function() {
    const searchBox = document.getElementById('chat-search-input');
    if(!searchBox) return;
    
    const termo = searchBox.value.trim().toLowerCase();
    const msgs = document.querySelectorAll('.msg');
    
    let encontrados = 0;
    msgs.forEach(msg => {
        const texto = msg.innerText.toLowerCase();
        if(termo && texto.includes(termo)) {
            msg.style.backgroundColor = 'rgba(0, 163, 108, 0.2)';
            msg.style.borderLeft = '3px solid var(--green-primary)';
            encontrados++;
        } else {
            msg.style.backgroundColor = '';
            msg.style.borderLeft = '';
        }
    });
    
    if(encontrados > 0) {
        window.showToast(`${encontrados} mensagens encontradas`, 'success');
    }
}

// Limpar busca
window.clearChatSearch = function() {
    const searchBox = document.getElementById('chat-search-input');
    if(searchBox) searchBox.value = '';
    
    const msgs = document.querySelectorAll('.msg');
    msgs.forEach(msg => {
        msg.style.backgroundColor = '';
        msg.style.borderLeft = '';
    });
}

// Sistema de emojis rápidos
window.showEmojiPicker = function() {
    const container = document.getElementById('chat-emoji-container');
    if(!container) return;
    
    const picker = container.querySelector('.emoji-picker');
    if(picker) {
        picker.style.display = picker.style.display === 'none' ? 'flex' : 'none';
    }
}

window.insertEmoji = function(emoji) {
    const input = document.getElementById('msgInput');
    if(input) {
        input.value += emoji;
        input.focus();
    }
}

// Reação com emoji em mensagem
window.addEmojiReaction = function(msgId, emoji) {
    console.log(`Reação ${emoji} na mensagem ${msgId}`);
    // Será integrado com DB quando implementar reactions
}

// Melhorias no input do chat
window.enhanceChatInput = function() {
    const input = document.getElementById('msgInput');
    if(!input) return;
    
    // Expandir textarea automaticamente
    input.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = Math.min(this.scrollHeight, 120) + 'px';
        window.onChatInputChange({ target: this });
    });
    
    // Enter para enviar (Shift+Enter para quebra de linha)
    input.addEventListener('keydown', function(e) {
        if(e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            window.enviarMensagem();
        }
    });
}

// Inicializar ao carregar
window.addEventListener('load', () => {
    window.enhanceChatInput();
});

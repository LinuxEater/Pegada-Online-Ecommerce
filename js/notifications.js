/* ARQUIVO: js/notifications.js — Sistema de Notificações */

// Solicitar permissão de notificação ao carregar
window.requestNotificationPermission = function() {
    if(!('Notification' in window)) {
        console.warn('Este navegador não suporta notificações');
        return;
    }
    if(Notification.permission === 'granted') return;
    if(Notification.permission !== 'denied') {
        Notification.requestPermission().then(permission => {
            if(permission === 'granted') console.log('✅ Notificações ativadas');
        });
    }
}

// Áudio de notificação (usar arquivo de som ou gerá-lo)
window.playNotificationSound = function() {
    try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        // Beep de notificação
        oscillator.frequency.value = 800; // frequência em Hz
        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.2);
    } catch(e) {
        console.log('Áudio não disponível');
    }
}

// Notificação do navegador
window.showBrowserNotification = function(title, options = {}) {
    if(!('Notification' in window) || Notification.permission !== 'granted') return;
    const notification = new Notification(title, {
        icon: 'https://i.ibb.co/yBnCXjXf/Black-and-Cream-Beauty-and-Fashion-Logo-1.png',
        badge: 'https://i.ibb.co/yBnCXjXf/Black-and-Cream-Beauty-and-Fashion-Logo-1.png',
        tag: options.tag || 'pegada-notification',
        requireInteraction: options.requireInteraction || false,
        ...options
    });
    
    // Som
    window.playNotificationSound();
    
    // Auto-fechar após 5 segundos (se não interagir)
    if(!options.requireInteraction) {
        setTimeout(() => notification.close(), 5000);
    }
    
    // Clicar na notificação
    notification.onclick = () => {
        if(options.action) options.action();
        notification.close();
    };
}

// Notificação no chat (badge visual + áudio)
window.showChatNotification = function(fromName, message) {
    const badge = document.getElementById('chat-badge');
    if(badge) {
        badge.classList.remove('hidden');
        badge.classList.add('pulse');
    }
    
    // Toast na tela
    window.showToast(`📬 ${fromName}: ${message.slice(0, 40)}...`, 'info', 4000);
    
    // Som
    window.playNotificationSound();
}

// Inicializar notificações ao carregar
window.addEventListener('load', () => {
    window.requestNotificationPermission();
});

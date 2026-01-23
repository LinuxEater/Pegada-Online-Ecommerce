/* ARQUIVO: js/chat.js */
import { ref, onValue, push, remove, update, set } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
const db = window.db;

let mensagens = [];
let orders = [];
let coupons = [];
let finalizedChats = {};
let reports = [];
window.orders = orders;
window.coupons = coupons;
window.finalizedChats = finalizedChats;
window.reports = reports;

// Lista de status reutilizável
const ORDER_STATUS_LIST = [
    { key: 'pendente_confirmacao_pagamento', label: 'Pendente (aguardando pagamento)' },
    { key: 'pendente_confirmacao', label: 'Pendente confirmação' },
    { key: 'conferindo_estoque', label: 'Conferindo estoque' },
    { key: 'cancelado', label: 'Cancelado' },
    { key: 'estornado', label: 'Estornado' },
    { key: 'pago', label: 'Pago' },
    { key: 'a_caminho', label: 'A caminho' },
    { key: 'em_rota_entrega', label: 'Em rota de entrega' },
    { key: 'entregue', label: 'Entregue' }
];

onValue(ref(db, 'messages'), (s) => {
    mensagens = []; const d = s.val();
    if(d) {
        Object.keys(d).forEach(k => mensagens.push({ id: k, ...d[k] }));
        mensagens.sort((a,b) => (a.timestamp||0) - (b.timestamp||0));

        // Notificação de nova mensagem (usando lastSeen por contato)
        if(window.usuarioLogado) {
            try {
                const eu = window.usuarioLogado;
                const ultima = mensagens.slice(-1)[0];
                if(ultima) {
                    const isParaVoce = (ultima.toId === eu.id) || (eu.tipo === 'admin' && ultima.toId === 'ADMIN');
                    const naoEhDeVoce = String(ultima.fromId) !== String(eu.id) && !(eu.tipo === 'admin' && ultima.fromId === 'ADMIN');
                    if(isParaVoce && naoEhDeVoce) {
                        const contatoId = (eu.tipo === 'admin' && ultima.toId === 'ADMIN') ? ultima.fromId : ultima.fromId;
                        const lsKey = 'lastChatSeen_' + eu.id + '_' + contatoId;
                        const lastSeen = parseInt(localStorage.getItem(lsKey) || 0);
                        if((ultima.timestamp||0) > lastSeen) {
                            const fromName = ultima.fromId === 'ADMIN' ? 'ADMINISTRADOR' : (window.usuarios.find(u => u.id === ultima.fromId)?.apelido || 'Contato');
                            if(window.showBrowserNotification) {
                                window.showBrowserNotification(`Mensagem de ${fromName}`, { body: (ultima.text||'').slice(0,100), tag: 'chat-notification' });
                            }
                            if(window.idConversaAberta !== ultima.fromId && window.showChatNotification) {
                                window.showChatNotification(fromName, ultima.text || '');
                            }
                        }
                    }
                }
            } catch(e) { console.error('erro ao notificar msg:', e); }
        }
    }

    // Badge geral de chat (usar lastSeen por contato)
    if(window.usuarioLogado) {
        try {
            const eu = window.usuarioLogado;
            const myId = eu.id;
            const anyUnread = mensagens.some(m => {
                if(!m.timestamp) return false;
                const fromSelf = String(m.fromId) === String(myId) || (eu.tipo === 'admin' && m.fromId === 'ADMIN');
                const intended = (m.toId === myId) || (eu.tipo === 'admin' && m.toId === 'ADMIN');
                if(!intended || fromSelf) return false;
                const contatoId = (eu.tipo === 'admin' && m.toId === 'ADMIN') ? m.fromId : m.fromId;
                const key = 'lastChatSeen_' + myId + '_' + contatoId;
                const lastSeen = parseInt(localStorage.getItem(key) || 0);
                return m.timestamp > lastSeen;
            });
            if(anyUnread) showChatBadge(); else clearChatBadge();
        } catch(e) { console.error('badge check failed', e); }
    }

    if(window.usuarioLogado) {
        if(window.renderChatLista) window.renderChatLista();
        if(window.idConversaAberta) window.carregarConversa(window.idConversaAberta);
    }
});

// Unread badge handling: show blinking badge when new messages/status for the logged user
function showChatBadge() {
    const badge = document.getElementById('chat-badge'); if(!badge) return; badge.classList.remove('hidden'); badge.classList.add('pulse');
}
function clearChatBadge() { const badge = document.getElementById('chat-badge'); if(!badge) return; badge.classList.add('hidden'); badge.classList.remove('pulse'); }

// watch messages updates and set badge if there are messages after last seen
// Removido listener duplicado de 'messages' para badge; agora tratado no listener acima

onValue(ref(db, 'orders'), (s) => {
    const d = s.val() || {};
    const newOrders = Object.keys(d).map(k => ({id:k, ...d[k]}));
    
    // Notificar sobre novo pedido (apenas admin)
    if(window.usuarioLogado && window.usuarioLogado.tipo === 'admin' && newOrders.length > orders.length) {
        const ultimoPedido = newOrders[newOrders.length - 1];
        if(ultimoPedido && ultimoPedido.data > Date.now() - 30000) { // nos últimos 30 segundos
            const clienteName = ultimoPedido.clienteNome || 'Novo cliente';
            const total = window.formatCurrency(ultimoPedido.total);
            if(window.showBrowserNotification) {
                window.showBrowserNotification('🛒 Novo Pedido!', {
                    body: `${clienteName} — ${total}`,
                    tag: 'order-notification',
                    requireInteraction: true,
                    action: () => { window.abrirAba('view-admin-pedidos'); }
                });
            }
        }
    }
    
    orders = newOrders;
    window.orders = orders;
    if(document.getElementById('view-pedidos') && !document.getElementById('view-pedidos').classList.contains('hidden')) window.renderMeusPedidos();
    if(document.getElementById('view-admin-pedidos') && !document.getElementById('view-admin-pedidos').classList.contains('hidden')) window.renderAdminPedidos();
});

// Listener para cupons (apenas leitura, salvo via saveCoupon)
onValue(ref(db, 'settings/coupons'), (s) => {
    coupons = [];
    const data = s.val() || {};
    if(data) Object.keys(data).forEach(key => coupons.push({ id: key, ...data[key] }));
    window.coupons = coupons;
    // Atualizar lista de cupons se a função existir
    if(window.renderCuponsAtivos) window.renderCuponsAtivos();
});

// Chats finalizados (visível para admin, oculto para cliente/vendedor)
onValue(ref(db, 'settings/finalizedChats'), (s) => {
    finalizedChats = s.val() || {};
    window.finalizedChats = finalizedChats;
});

// Listener para denúncias/reports
onValue(ref(db, 'reports'), (s) => {
    reports = [];
    const data = s.val() || {};
    if(data) Object.keys(data).forEach(key => reports.push({ id: key, ...data[key] }));
    window.reports = reports;
    // Se admin está vendo denúncias, atualizar view
    if(window.renderDenuncias) window.renderDenuncias();
});

// FUNÇÃO DE ADMIN: Zerar todas as conversas
// Removida função de zerar todas as conversas (perigosa); apenas exclusões unitárias permanecem

// ADMIN - GESTÃO
window.criarVendedor = function() {
    const nome = document.getElementById('vendNome').value; const cpf = document.getElementById('vendCpf').value; const pass = document.getElementById('vendPass').value; const pix = document.getElementById('vendPix').value;
    if(!nome || !cpf) return window.showToast("Preencha tudo", 'danger');
    push(ref(db, 'users'), { nome, cpf, pass, pix, tipo: 'vendedor', apelido: null });
    document.getElementById('vendNome').value='';
}

window.criarClienteTemporario = function() {
    const nome = document.getElementById('cliNomeTemp').value;
    if(!nome) return window.showToast("Preencha o nome", 'danger');
    const loginTemp = nome.split(' ')[0].toLowerCase() + Math.floor(Math.random() * 1000);
    const passTemp = "mudar123";
    push(ref(db, 'users'), { nome: nome, loginTemp: loginTemp, pass: passTemp, tipo: 'cliente', vendedorId: window.usuarioLogado.id, isTemp: true });
    const box = document.getElementById('temp-login-result');
    box.classList.remove('hidden');
    box.innerHTML = `✅ Conta Criada!<br><b>Login:</b> ${loginTemp}<br><b>Senha:</b> ${passTemp}`;
}

window.renderAdmin = function() {
    const tbV = document.querySelector('#tabela-vendedores tbody');
    if(tbV) { 
        tbV.innerHTML = ''; 
        window.usuarios.filter(u=>u.tipo==='vendedor').forEach(v=>{ 
            tbV.innerHTML += `<tr><td>${v.nome}</td><td>${v.cpf}</td><td>${v.pix || '-'}</td><td><button class="btn btn-edit" onclick="abrirPerfil('${v.id}')">✏️</button> <button class="btn btn-del" onclick="delUser('${v.id}')">X</button></td></tr>`; 
        }); 
    }
    const tbC = document.querySelector('#tabela-clientes tbody');
    if(tbC) {
        tbC.innerHTML = '';
        const souAdmin = window.usuarioLogado.tipo === 'admin';
        let lista = souAdmin ? window.usuarios.filter(u=>u.tipo==='cliente') : window.usuarios.filter(u=>u.tipo==='cliente' && u.vendedorId === window.usuarioLogado.id);
        lista.forEach(c => {
            let dono = window.usuarios.find(u=>u.id === c.vendedorId)?.nome || 'Livre';
            let dadosSensiveis = souAdmin ? `${c.cpf || c.loginTemp || '-'}<br><small>${c.pass}</small>` : '🔒 Oculto';
            let btnVendedor = souAdmin ? `<button class="btn btn-edit" onclick="abrirModalTrocarVendedor('${c.id}', '${c.nome}')">🔄</button>` : '';
            let btnDelete = souAdmin ? `<button class="btn btn-del" onclick="delUser('${c.id}')">X</button>` : '';
            tbC.innerHTML += `<tr><td>${c.nome}</td><td>${dadosSensiveis}</td><td>${dono}</td><td><button class="btn btn-edit" onclick="abrirPerfil('${c.id}')">✏️</button> ${btnVendedor} ${btnDelete}</td></tr>`;
        });
    }
}
window.delUser = function(id) { if(confirm("Apagar usuário definitivamente?")) remove(ref(db, 'users/' + id)); }

// Abre modal para trocar vendedor responsável de um cliente
window.abrirModalTrocarVendedor = function(clienteId, clienteNome) {
    const modal = document.getElementById('modal-change-vendor');
    const select = document.getElementById('change-vendor-select');
    const clienteEl = document.getElementById('change-vendor-client-name');
    const idEl = document.getElementById('change-vendor-client-id');
    
    if(!modal || !select) return;
    
    // Popular o select com vendedores + admin
    const vendedores = window.usuarios.filter(u => u.tipo === 'vendedor' || u.tipo === 'admin');
    select.innerHTML = '<option value="">Sem vendedor (POOL)</option>';
    vendedores.forEach(v => select.innerHTML += `<option value="${v.id}">${v.nome} ${v.tipo === 'admin' ? '(Admin)' : ''}</option>`);
    
    // Pré-selecionar vendedor atual do cliente
    const cliente = window.usuarios.find(u => u.id === clienteId);
    if(cliente && cliente.vendedorId) select.value = cliente.vendedorId;
    
    idEl.value = clienteId;
    clienteEl.innerText = `Cliente: ${clienteNome}`;
    modal.classList.remove('hidden');
}

// Salva o novo vendedor responsável
window.saveClientVendor = function() {
    const clienteId = document.getElementById('change-vendor-client-id').value;
    const novoVendedorId = document.getElementById('change-vendor-select').value;
    
    if(!clienteId) return window.showToast('Cliente não encontrado', 'danger');
    
    update(ref(db, 'users/' + clienteId), { vendedorId: novoVendedorId || null }).then(() => {
        window.showToast('Vendedor atualizado com sucesso!', 'success');
        document.getElementById('modal-change-vendor').classList.add('hidden');
    }).catch(err => {
        console.error(err);
        window.showToast('Erro ao atualizar vendedor', 'danger');
    });
}

// PEDIDOS
window.renderMeusPedidos = function() {
    const div = document.getElementById('lista-meus-pedidos'); div.innerHTML = '';
    const tipo = window.usuarioLogado.tipo;
    let lista = [];
    if(tipo === 'admin') {
        // admin vê todos os pedidos
        lista = orders.slice().reverse();
    } else if(tipo === 'vendedor') {
        // vendedor vê pedidos atribuídos a ele OU pedidos onde ele é o cliente (suas compras)
        const myId = window.usuarioLogado.id;
        lista = orders.filter(o => o.vendedorId === myId || o.clienteId === myId).reverse();
    } else {
        // cliente vê somente seus pedidos
        lista = orders.filter(o => o.clienteId === window.usuarioLogado.id).reverse();
    }

    lista.forEach(o => {
        const clienteNome = o.clienteNome || window.usuarios.find(u => u.id === o.clienteId)?.nome || 'Cliente';
        const vendedorNome = window.usuarios.find(u => u.id === o.vendedorId)?.nome || (o.vendedorId || 'POOL');

        // determinar label do status a partir da lista global
        const statusKey = o.status || 'pendente_confirmacao';
        const statusObj = ORDER_STATUS_LIST.find(s => s.key === statusKey) || { label: statusKey };
        const statusTexto = (statusObj && statusObj.label) ? statusObj.label : statusKey;
        const statusClass = (statusKey === 'pago' || statusKey === 'entregue') ? 'status-paid' : 'status-pending';

        // Se for o próprio cliente e pedido ainda não foi pago/entregue, permitir apagar
        let acaoCliente = '';
        if(window.usuarioLogado && window.usuarioLogado.id === o.clienteId && statusKey !== 'pago' && statusKey !== 'entregue') {
            acaoCliente = ` <button class="btn btn-del" onclick="delOrder('${o.id}')">🗑️ Apagar</button>`;
        }

        // Badge se for compra feita pelo próprio vendedor (quando o usuário logado é vendedor)
        const isCompraDoVendedor = (window.usuarioLogado && window.usuarioLogado.tipo === 'vendedor' && window.usuarioLogado.id === o.clienteId);
        const compraBadge = isCompraDoVendedor ? `<span style="background:var(--green-light); color:var(--green-primary); padding:4px 8px; margin-left:8px; border-radius:6px; font-size:12px; font-weight:600;">Compra do Vendedor</span>` : '';

        div.innerHTML += `<div class="card-gestao" style="border-left:5px solid ${statusKey === 'pago' ? 'green' : 'orange'}"><h4>Pedido #${o.id.slice(-4)} - <span class="status-badge ${statusClass}">${statusTexto}</span>${compraBadge}</h4><p>Data: ${new Date(o.data).toLocaleString()}</p><p><b>Cliente:</b> ${clienteNome} ${tipo === 'admin' ? `<small style="opacity:0.7">(Vendedor: ${vendedorNome})</small>` : ''}</p><ul>${o.itens.map(i => `<li>${i.marca} ${i.modelo} (${i.corEscolhida}, ${i.tamEscolhido}) - ${window.formatCurrency(i.preco)}</li>`).join('')}</ul><h3>Total: ${window.formatCurrency(o.total)}</h3><div style="margin-top:8px;">${acaoCliente}</div></div>`;
    });
}
window.renderAdminPedidos = function() {
    const div = document.getElementById('lista-admin-pedidos'); if(!div) return; div.innerHTML = '';
    // usar lista global de status
    const statusList = ORDER_STATUS_LIST;

    // Agrupar pedidos por status — adaptar visibilidade para admin/vendedor
    const isAdmin = window.usuarioLogado && window.usuarioLogado.tipo === 'admin';
    const isVendedor = window.usuarioLogado && window.usuarioLogado.tipo === 'vendedor';

    // Selecionar conjunto de pedidos que serão renderizados
    let sourceOrders = orders.slice();
    if(isVendedor) {
        const myId = window.usuarioLogado.id;
        // clientes atribuídos ao vendedor
        const meusClientes = window.usuarios.filter(u => u.vendedorId === myId).map(u => u.id);
        const clienteSet = new Set(meusClientes);
        // incluir pedidos onde o vendedor é responsável, onde seus clientes compraram, ou onde ele próprio é o cliente
        sourceOrders = orders.filter(o => (o.vendedorId === myId) || clienteSet.has(o.clienteId) || (o.clienteId === myId));
    }
    // Aplicar filtro de busca (campo `admin-orders-search`) quando presente
    try {
        const searchEl = document.getElementById('admin-orders-search');
        // Normalizar o termo de busca: remover espaços e caracteres não alfanuméricos (ex: '#')
        let raw = (searchEl && String(searchEl.value).trim()) || '';
        let search = raw.replace(/[^a-z0-9]/gi, '').toLowerCase();
        if(search) {
            sourceOrders = sourceOrders.filter(o => {
                const clienteNome = (o.clienteNome || '').toLowerCase();
                const vendedorNome = (window.usuarios.find(u => u.id === o.vendedorId)?.nome || '').toLowerCase();
                const idFull = String(o.id || '').toLowerCase();
                const idFullNorm = idFull.replace(/[^a-z0-9]/gi, '');
                const idShort = String(o.id || '').slice(-6).toLowerCase();
                const idShortNorm = idShort.replace(/[^a-z0-9]/gi, '');
                const itemsMatch = (o.itens || []).some(i => {
                    const modelo = (i.modelo || '').toLowerCase();
                    const iid = (i.id || '').toLowerCase();
                    const iidShort = String(i.id || '').slice(-6).toLowerCase();
                    const modeloNorm = modelo.replace(/[^a-z0-9]/gi, '');
                    const iidNorm = iid.replace(/[^a-z0-9]/gi, '');
                    const iidShortNorm = iidShort.replace(/[^a-z0-9]/gi, '');
                    return modelo.includes(search) || modeloNorm.includes(search) || iid.includes(search) || iidNorm.includes(search) || iidShort.includes(search) || iidShortNorm.includes(search);
                });
                return idFull.includes(search) || idFullNorm.includes(search) || idShort.includes(search) || idShortNorm.includes(search) || clienteNome.includes(search) || vendedorNome.includes(search) || itemsMatch;
            });
        }
    } catch(e) { /* ignore DOM timing issues */ }

    const grouped = {};
    statusList.forEach(s => grouped[s.key] = []);
    sourceOrders.forEach(o => {
        const st = o.status || 'pendente_confirmacao';
        if(!grouped[st]) grouped[st] = [];
        grouped[st].push(o);
    });

    // Renderizar cada seção
    statusList.forEach(section => {
        const lista = grouped[section.key] || [];
        div.innerHTML += `<h3 style="margin-top:8px; color:var(--gold-primary)">${section.label} (${lista.length})</h3>`;
        if(lista.length === 0) {
            div.innerHTML += `<div style="color:#aaa; margin-bottom:8px;">Nenhum pedido.</div>`;
            return;
        }

        lista.slice().reverse().forEach(o => {
            const resumoZap = `Pedido: ${o.itens.map(i=> i.modelo).join(', ')}. Total: ${window.formatCurrency(parseFloat(o.total||0))}`;
            const btnEnviarVend = `<button class="btn btn-outline" onclick="copiarResumoParaVendedor('${o.id}')">📋 Copiar p/ Vendedor</button>`;
            const btnApagar = `<button class="btn btn-del" onclick="delOrder('${o.id}')">🗑️ Apagar</button>`;

            // Select para mudar status (apenas admin pode editar)
            const options = statusList.map(s => `<option value="${s.key}" ${s.key===o.status? 'selected' : ''}>${s.label}</option>`).join('');

            // Mostrar badge quando for compra do próprio vendedor
            const isCompraDoVendedor = (isVendedor && window.usuarioLogado && window.usuarioLogado.id === o.clienteId);
            const compraBadge = isCompraDoVendedor ? `<span style="background:var(--green-light); color:var(--green-primary); padding:4px 8px; margin-left:8px; border-radius:6px; font-size:12px; font-weight:600;">Compra do Vendedor</span>` : '';

            if(isAdmin) {
                const totalCusto = (o.itens || []).reduce((s, it) => { const c = parseFloat(it.custo || it.preco || 0) || 0; return s + c; }, 0);
                div.innerHTML += `<div class="card-gestao" style="margin-bottom:8px; display:flex; flex-direction:column; gap:8px;"><div style="display:flex; justify-content:space-between; align-items:center;"><div><b>Compra#${o.id.slice(-6)}</b> <div style="font-size:12px; color:#888">${new Date(o.data).toLocaleString()}</div><div style="font-size:13px; margin-top:6px;">Cliente: ${o.clienteNome}</div></div><div style="display:flex; flex-direction:column; gap:8px; min-width:220px; align-items:flex-end;"><select onchange="updateOrderStatus('${o.id}', this.value)" style="padding:6px;">${options}</select><div style="display:flex; gap:8px;">${btnEnviarVend}${btnApagar}</div></div></div><div style="margin-top:6px; font-size:13px;">Itens: ${o.itens.length} | Total: ${window.formatCurrency(parseFloat(o.total||0))} | Custo: ${window.formatCurrency(totalCusto)}</div></div>`;
            } else {
                // visualização apenas para vendedores (sem controles de edição)
                const totalCusto = (o.itens || []).reduce((s, it) => { const c = parseFloat(it.custo || it.preco || 0) || 0; return s + c; }, 0);
                div.innerHTML += `<div class="card-gestao" style="margin-bottom:8px;"><div style="display:flex; justify-content:space-between; align-items:center;"><div><b>Compra#${o.id.slice(-6)}</b> ${compraBadge} <div style="font-size:12px; color:#888">${new Date(o.data).toLocaleString()}</div><div style="font-size:13px; margin-top:6px;">Cliente: ${o.clienteNome}</div></div><div style="display:flex; flex-direction:column; gap:8px; min-width:220px; align-items:flex-end;">${btnEnviarVend}</div></div><div style="margin-top:6px; font-size:13px;">Itens: ${o.itens.length} | Total: ${window.formatCurrency(parseFloat(o.total||0))} | Custo: ${window.formatCurrency(totalCusto)}</div></div>`;
            }
        });
    });
}

// Atualiza o status de um pedido e aplica ações associadas (mensagem, histórico)
window.updateOrderStatus = function(idPedido, novoStatus) {
    if(!idPedido) return;
    const pedido = orders.find(o => o.id === idPedido);
    if(!pedido) { window.showToast('Pedido não encontrado', 'danger'); return; }

    // Atualiza no banco
    update(ref(db, 'orders/' + idPedido), { status: novoStatus }).then(() => {
        // Notificar cliente (e também vendedor quando aplicável) sobre alteração de status
        const statusLabel = ORDER_STATUS_LIST.find(s => s.key === novoStatus)?.label || novoStatus;
        const mensagem = `ℹ️ Status do pedido #${pedido.id.slice(-6)} atualizado: ${statusLabel}`;
        // notifica cliente
        push(ref(db, 'messages'), { fromId: 'ADMIN', toId: pedido.clienteId, text: mensagem, timestamp: Date.now() });
        // notifica vendedor quando houver vendedor atribuído
        if(pedido.vendedorId && pedido.vendedorId !== 'POOL') {
            push(ref(db, 'messages'), { fromId: 'ADMIN', toId: pedido.vendedorId, text: `ℹ️ Pedido #${pedido.id.slice(-6)}: ${statusLabel}`, timestamp: Date.now() });
        }

        // Se marcou como entregue, grava no histórico do usuário
        if(novoStatus === 'entregue') {
            const dadosHistorico = { ...pedido, status: novoStatus };
            set(ref(db, 'users/' + (pedido.clienteId) + '/history/' + idPedido), dadosHistorico);
        }
        // sem muitos popups no admin — apenas confirmação simples
        // already showed toast; no extra action
        }).catch(err => {
        console.error(err);
        window.showToast('Erro ao atualizar status.', 'danger');
    });
}

window.delOrder = function(id) {
    if(!confirm('Apagar pedido definitivamente?')) return;
    remove(ref(db, 'orders/' + id));
}

window.editarPedidoAdmin = function(id) {
    // abrir modal de edição
    openEditOrderModal(id);
}

// removido: modal de edição desativado

// removido: modal de edição desativado
window.confirmarPagamentoAdmin = function(idPedido) {
    if(!confirm("Confirmar recebimento do Pix?")) return;
    update(ref(db, 'orders/' + idPedido), { status: 'pago' });
    const pedido = orders.find(o => o.id === idPedido);
    if(pedido) push(ref(db, 'messages'), { fromId: 'ADMIN', toId: pedido.clienteId, text: `✅ PAGAMENTO CONFIRMADO! Pedido #${pedido.id.slice(-4)} aprovado.`, timestamp: Date.now() });
}

// CHAT LÓGICA
window.idConversaAberta = null;
window.renderChatLista = function() {
    const listaDiv = document.getElementById('lista-conversas'); if(!listaDiv) return; listaDiv.innerHTML = '';
    let contatosIds = new Set();
    const eu = window.usuarioLogado;
    
    if (eu.tipo === 'admin') { 
        // Admin vê:
        // - Cada cliente (vê conversa cliente↔vendedor)
        // - Cada vendedor (vê conversa vendedor↔admin direto)
        window.usuarios.filter(u => u.tipo === 'cliente').forEach(c => contatosIds.add(c.id));
        window.usuarios.filter(u => u.tipo === 'vendedor').forEach(v => contatosIds.add(v.id));
    } else if (eu.tipo === 'vendedor') { 
        // Vendedor vê:
        // - Seus clientes atribuídos (conversa vendedor↔cliente, admin participa)
        // - "ADMIN" (conversa vendedor↔admin direto)
        window.usuarios.filter(u => u.vendedorId === eu.id).forEach(c => contatosIds.add(c.id));
        contatosIds.add('ADMIN');
    } else { 
        // Cliente vê:
        // - Seu vendedor (conversa cliente↔vendedor, admin participa)
        // - "ADMIN" se não tiver vendedor
        if(eu.vendedorId && eu.vendedorId !== 'POOL') {
            contatosIds.add(eu.vendedorId);
        } else {
            contatosIds.add('ADMIN');
        }
    }
    contatosIds.delete(eu.id);

    // Converter Set para Array e ordenar por última mensagem (mais recente primeiro)
    const contatosOrdenados = Array.from(contatosIds).sort((a, b) => {
        // Encontrar última mensagem para cada contato
        let ultimaMsgA = null;
        let ultimaMsgB = null;
        
        if(a === 'ADMIN') {
            // Conversas vendedor↔admin direto
            ultimaMsgA = mensagens.filter(m => (String(m.fromId) === 'ADMIN' && String(m.toId) === String(eu.id)) || (String(m.fromId) === String(eu.id) && String(m.toId) === 'ADMIN')).sort((x, y) => y.timestamp - x.timestamp)[0];
        } else {
            // Conversas normais (cliente↔vendedor ou visualização admin)
            ultimaMsgA = mensagens.filter(m => (m.fromId === a && m.toId === eu.id) || (m.fromId === eu.id && m.toId === a) || (eu.tipo === 'admin' && (m.fromId === a || m.toId === a))).sort((x, y) => y.timestamp - x.timestamp)[0];
        }
        
        if(b === 'ADMIN') {
            ultimaMsgB = mensagens.filter(m => (String(m.fromId) === 'ADMIN' && String(m.toId) === String(eu.id)) || (String(m.fromId) === String(eu.id) && String(m.toId) === 'ADMIN')).sort((x, y) => y.timestamp - x.timestamp)[0];
        } else {
            ultimaMsgB = mensagens.filter(m => (m.fromId === b && m.toId === eu.id) || (m.fromId === eu.id && m.toId === b) || (eu.tipo === 'admin' && (m.fromId === b || m.toId === b))).sort((x, y) => y.timestamp - x.timestamp)[0];
        }
        
        // Ordenar por timestamp descendente (mais recente primeiro)
        const timestampA = ultimaMsgA ? ultimaMsgA.timestamp : 0;
        const timestampB = ultimaMsgB ? ultimaMsgB.timestamp : 0;
        return timestampB - timestampA;
    });

    contatosOrdenados.forEach(id => {
        // compute unread for this contact - usar chave específica por contato
        const lastSeenKey = 'lastChatSeen_' + (eu && eu.id ? eu.id : 'public') + '_' + id;
        const lastSeenStored = localStorage.getItem(lastSeenKey);
        const lastSeen = lastSeenStored ? parseInt(lastSeenStored) : 0;

        if(id === 'ADMIN') {
            // Chat direto com admin (apenas para vendedores)
            if(eu && eu.tipo === 'vendedor') {
                const userLabel = '💎 ADMINISTRADOR';
                const hasNew = mensagens.some(m => m.timestamp && String(m.fromId) === 'ADMIN' && String(m.toId) === String(eu.id) && m.timestamp > lastSeen);
                listaDiv.innerHTML += `<div class="chat-contato" onclick="carregarConversa('ADMIN')"><div class="chat-nome">${userLabel}</div><span class="chat-item-badge ${hasNew ? '' : 'hidden'}" data-contact-badge="ADMIN"></span></div>`;
            }
        } else {
            const user = window.usuarios.find(u => u.id === id);
            if(user) {
                // unread: mensagens deste contato para o usuário logado
                const hasNew = mensagens.some(m => m.timestamp && String(m.fromId) === String(id) && String(m.toId) === String(eu.id) && m.timestamp > lastSeen);
                listaDiv.innerHTML += `<div class="chat-contato" onclick="carregarConversa('${id}')"><div class="chat-nome">${user.apelido||user.nome}</div><span class="chat-item-badge ${hasNew ? '' : 'hidden'}" data-contact-badge="${id}"></span></div>`;
            }
        }
    });
    // show overall chat badge if any contact has unread
    try {
        const anyUnread = !!listaDiv.querySelector('.chat-item-badge:not(.hidden)');
        const overall = document.getElementById('chat-badge');
        if(overall) {
            if(anyUnread) overall.classList.remove('hidden'); else overall.classList.add('hidden');
        }
    } catch(e) {}
}

window.carregarConversa = function(id) {
    window.idConversaAberta = id; window.renderChatLista();
    const box = document.getElementById('chat-msgs-box'); box.innerHTML = '';
    
    // Marcar este contato específico como lido (sem chave global)
    if(window.usuarioLogado && window.usuarioLogado.id && id) {
        const chaveLastSeen = 'lastChatSeen_' + window.usuarioLogado.id + '_' + id;
        localStorage.setItem(chaveLastSeen, String(Date.now()));
        clearChatBadge();
    }
    
    // Remover badge de não lido para este contato
    try {
        const badge = document.querySelector('.chat-item-badge[data-contact-badge="' + id + '"]');
        if(badge) badge.classList.add('hidden');
    } catch(e) {}
    
    let nomeTitulo = id === 'ADMIN' ? 'ADMINISTRADOR' : (id === 'SUPORTE' ? 'Suporte Geral' : (window.usuarios.find(u=>u.id===id)?.nome || 'Chat'));
    document.getElementById('chat-header-nome').innerText = nomeTitulo;
    document.getElementById('chat-input-area').style.display = 'flex';
    
    // Mostrar botão de denúncia para todos exceto admin
    const eu = window.usuarioLogado;
    const btnDenuncia = document.getElementById('btn-denunciar-chat');
    const mostrarDenuncia = (eu && eu.tipo !== 'admin' && id !== 'ADMIN');
    if(btnDenuncia) {
        btnDenuncia.style.display = mostrarDenuncia ? 'inline-block' : 'none';
    }
    
    // Mostrar botão de finalizar apenas para admin em conversas com clientes
    const btnFinalizar = document.getElementById('btn-finalizar-chat');
    if(eu.tipo === 'admin' && id !== 'ADMIN') {
        btnFinalizar.style.display = 'inline-block';
    } else {
        btnFinalizar.style.display = 'none';
    }
    // Mostrar botão de excluir apenas para admin
    const btnDeleteAdmin = document.getElementById('btn-delete-conversation-admin');
    if(btnDeleteAdmin) {
        btnDeleteAdmin.style.display = (eu && eu.tipo === 'admin' && id !== 'ADMIN') ? 'inline-block' : 'none';
    }
    
    let msgsFiltradas = mensagens.filter(m => {
        // Admin infiltrado: vê TODAS as mensagens envolvendo o contato selecionado
        if(eu.tipo === 'admin') {
            // Se abriu conversa com um usuário específico, mostra conversa desse usuário com seu vendedor
            // Buscar o vendedor deste usuário (cliente)
            const user = window.usuarios.find(u => u.id === id);
            if(!user) return false;
            
            // Se o contato aberto é um cliente, mostra conversa cliente ↔ vendedor + mensagens do ADMIN
            if(user.tipo === 'cliente') {
                const vendedorId = user.vendedorId || null;
                return (
                    // Mensagens entre cliente e seu vendedor
                    (m.fromId === id && m.toId === vendedorId) ||
                    (m.fromId === vendedorId && m.toId === id) ||
                    // Mensagens do ADMIN para qualquer um nesta conversa
                    (m.fromId === 'ADMIN' && (m.toId === id || m.toId === vendedorId)) ||
                    (m.toId === 'ADMIN' && (m.fromId === id || m.fromId === vendedorId))
                );
            }
            
            // Se o contato aberto é um vendedor, mostra conversa vendedor ↔ ADMIN + mensagens com clientes do vendedor
            if(user.tipo === 'vendedor') {
                const clientesDoVendedor = window.usuarios.filter(u => u.vendedorId === id).map(u => u.id);
                return (
                    // Mensagens entre vendedor e ADMIN
                    (m.fromId === id && m.toId === 'ADMIN') ||
                    (m.fromId === 'ADMIN' && m.toId === id) ||
                    // Mensagens entre vendedor e seus clientes
                    clientesDoVendedor.some(clienteId => 
                        (m.fromId === id && m.toId === clienteId) ||
                        (m.fromId === clienteId && m.toId === id)
                    )
                );
            }
            
            return false;
        }
        // Chat normal para clientes/vendedores: entre usuários + admin infiltrado
        return (m.fromId === eu.id && m.toId === id) || (m.fromId === id && m.toId === eu.id) || (m.fromId === 'ADMIN' && (m.toId === id || m.toId === eu.id));
    });

    // Dedup e ordena para evitar mensagens em duplicidade no modo admin infiltrado
    if(Array.isArray(msgsFiltradas)) {
        const seen = new Set();
        msgsFiltradas = msgsFiltradas.filter(m => {
            if(!m) return false;
            const key = m.id ? m.id : `${m.fromId}|${m.toId}|${m.timestamp}`;
            if(seen.has(key)) return false;
            seen.add(key);
            return true;
        }).sort((a,b) => (a.timestamp||0) - (b.timestamp||0));
    }

    // Se o chat estiver finalizado e o usuário NÃO for admin, esconder histórico (exceto mensagens do ADMIN)
    if(eu.tipo !== 'admin' && finalizedChats) {
        const isClienteFinalizado = finalizedChats[eu.id];
        const isContatoFinalizado = finalizedChats[id];
        if(isClienteFinalizado || isContatoFinalizado) {
            msgsFiltradas = msgsFiltradas.filter(m => m.fromId === 'ADMIN');
        }
    }

    // Renderizar mensagens agrupadas por data (tipo WhatsApp)
    let ultimoData = null;
    msgsFiltradas.forEach(m => {
        // Determine role (Vendedor / Cliente / ADMIN / Usuário)
        let roleLabel = 'Usuário';
        let classe = 'msg-cliente';
        
        // Verificar se é mensagem minha
        const ehMinhaMensagem = (String(m.fromId) === String(eu.id));
        
        if(m.fromId === 'ADMIN') { 
            roleLabel = 'ADMIN'; 
            classe = 'msg-admin'; 
        } else if(ehMinhaMensagem) {
            // É minha mensagem
            const nomeOuApelido = eu.apelido || eu.nome;
            if(eu.tipo === 'vendedor') {
                roleLabel = 'Você (Vendedor): ' + nomeOuApelido;
                classe = 'msg-vendedor';
            } else if(eu.tipo === 'cliente') {
                roleLabel = 'Você (Cliente): ' + nomeOuApelido;
                classe = 'msg-cliente';
            } else {
                roleLabel = 'Você: ' + nomeOuApelido;
                classe = 'msg-cliente';
            }
        } else {
            // É mensagem do outro
            const u = window.usuarios.find(x => String(x.id) === String(m.fromId));
            if(u) {
                const nomeOuApelido = u.apelido || u.nome;
                if(u.tipo === 'vendedor') {
                    roleLabel = 'Vendedor: ' + nomeOuApelido;
                    classe = 'msg-vendedor';
                } else if(u.tipo === 'cliente') {
                    roleLabel = 'Cliente: ' + nomeOuApelido;
                    classe = 'msg-cliente';
                } else {
                    roleLabel = nomeOuApelido;
                    classe = 'msg-cliente';
                }
            }
        }

        // Extrair data (sem hora) para agrupar por dia
        const data = m.timestamp ? new Date(m.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '';
        const hora = m.timestamp ? new Date(m.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
        
        // Se data mudou, mostrar separador de data
        if(data && data !== ultimoData) {
            ultimoData = data;
            box.innerHTML += `<div class="msg-date-separator"><span>${data}</span></div>`;
        }

        const timeLineHtml = `<div class="msg-time">[${hora}]</div>`;
        const roleLineHtml = `<div class="msg-role">[${roleLabel}]</div>`;
        const contentHtml = `<div class="msg-content">${m.text ? m.text.replace(/\n/g,'<br>') : ''}</div>`;

        box.innerHTML += `<div class="msg ${classe}">${timeLineHtml}${roleLineHtml}${contentHtml}</div>`;
    });
    box.scrollTop = box.scrollHeight;
}

window.handleChatKey = function(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        window.enviarMensagem();
    }
}

window.enviarMensagem = function() {
    const input = document.getElementById('msgInput'); const txt = input.value.trim();
    if(!txt || !window.idConversaAberta) return;
    // Marca como lido para este contato (quem envia não deve ver badge de não lido)
    try {
        if(window.usuarioLogado && window.usuarioLogado.id && window.idConversaAberta) {
            const chaveLastSeen = 'lastChatSeen_' + window.usuarioLogado.id + '_' + window.idConversaAberta;
            localStorage.setItem(chaveLastSeen, String(Date.now()));
            clearChatBadge();
        }
    } catch(e) {}
    let from = window.usuarioLogado.id;
    if(window.usuarioLogado.tipo === 'admin') from = 'ADMIN';
    push(ref(db, 'messages'), { fromId: from, toId: window.idConversaAberta, text: txt, timestamp: Date.now() });
    input.value = ''; input.focus();
}

// Finalizar conversa (sem finalizar o pedido)
window.finalizarConversa = function() {
    if(!window.idConversaAberta) return;
    if(!(window.usuarioLogado && window.usuarioLogado.tipo === 'admin')) {
        return window.showToast('Apenas admin pode finalizar chat', 'danger');
    }
    const contatoId = window.idConversaAberta;
    
    // Enviar mensagem de suporte: "Chat finalizado"
    push(ref(db, 'messages'), { 
        fromId: 'ADMIN', 
        toId: contatoId, 
        text: '✅ Chat finalizado pelo suporte.', 
        timestamp: Date.now() 
    });
    
    // Marcar conversa como finalizada (clientes/vendedores deixam de ver histórico; admin mantém)
    set(ref(db, 'settings/finalizedChats/' + contatoId), Date.now());
    
    window.idConversaAberta = null;
    document.getElementById('btn-finalizar-chat').style.display = 'none';
    document.getElementById('chat-input-area').style.display = 'none';
    document.getElementById('chat-header-nome').innerText = '← Selecione';
    window.renderChatLista();
    window.showToast('Chat finalizado. Histórico oculto para cliente/vendedor.', 'success');
}

// Admin: excluir toda a conversa com confirmação (apaga todas as mensagens envolvendo o contato)
window.deleteConversationAdmin = function() {
    if(!window.idConversaAberta) return window.showToast('Nenhuma conversa aberta', 'danger');
    if(!(window.usuarioLogado && window.usuarioLogado.tipo === 'admin')) return window.showToast('Apenas admin', 'danger');
    const contatoId = window.idConversaAberta;
    
    if(!confirm('Confirma apagar toda a conversa visível com este contato (irreversível)?')) return;
    
    // Apagar TODAS as mensagens que envolvem este contato (em qualquer direção)
    const msgs = mensagens.filter(m => {
        return (m.fromId == contatoId) || (m.toId == contatoId) || 
               (m.fromId === 'ADMIN' && m.toId == contatoId) || 
               (m.fromId == contatoId && m.toId === 'ADMIN');
    });
    
    console.log('deleteConversationAdmin: will delete', msgs.length, 'messages for contatoId=', contatoId);
    
    const deletes = msgs.map(m => {
        if(!m.id) return Promise.resolve();
        return remove(ref(db, 'messages/' + m.id)).then(() => console.log('removed', m.id)).catch(err => console.error('remove failed', m.id, err));
    });
    
    Promise.all(deletes).then(() => {
        window.showToast('Conversa apagada completamente.', 'success');
    }).catch(() => {
        window.showToast('Erro ao apagar conversa.', 'danger');
    });
    
    // Limpar flag de finalização (libera o contato caso seja recriado)
    set(ref(db, 'settings/finalizedChats/' + contatoId), null);
    
    window.idConversaAberta = null;
    document.getElementById('chat-header-nome').innerText = '← Selecione';
    document.getElementById('chat-input-area').style.display = 'none';
    document.getElementById('btn-delete-conversation-admin').style.display = 'none';
    window.renderChatLista();
}

// Copiar resumo do pedido para a área de transferência (usado pelo botão 'Copiar p/ Vendedor')
window.copiarResumoParaVendedor = function(idPedido) {
    const pedido = orders.find(o => o.id === idPedido);
    if(!pedido) { window.showToast('Pedido não encontrado', 'danger'); return; }
    // Gerar mensagem formatada para o fornecedor contendo código, lista de produtos e valor de custo
    const orderCode = pedido.id || '';
    const orderCodeShort = orderCode ? String(orderCode).slice(-6) : '';
    const linhasItens = (pedido.itens || []).map(i => {
        const nome = `${i.marca || ''} ${i.modelo || ''}`.trim();
        const tam = i.tamEscolhido || i.tamanho || i.tam || i.size || '-';
        const cor = i.corEscolhida || i.cor || i.color || '-';
        return `${nome} - Tam: ${tam}, Cor: ${cor}`;
    }).join('\n');

    // Calcular total de custo para o fornecedor (usar campo custo quando disponível)
    const totalCusto = (pedido.itens || []).reduce((s, it) => {
        const custo = parseFloat(it.custo || it.preco || 0) || 0;
        return s + custo;
    }, 0);

    const mensagem = `Novo pedido!\nCódigo da compra: #${orderCodeShort}\n\nProdutos:\n${linhasItens}\n\nValor total (custo): ${window.formatCurrency(totalCusto)}`;

    if(navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(mensagem).then(() => {
            window.showToast('Mensagem copiada para o fornecedor.', 'success');
        }).catch(() => {
            prompt('Copiar manualmente:', mensagem);
        });
    } else {
        prompt('Copiar manualmente:', mensagem);
    }
}

// Render histórico do perfil — mostra pedidos do usuário no perfil
window.renderPerfilHistorico = function(userId) {
    const cont = document.getElementById('timeline-historico');
    if(!cont) return;
    cont.innerHTML = '';
    const lista = orders.filter(o => o.clienteId === userId).slice().reverse();
    if(lista.length === 0) { cont.innerHTML = '<p style="color:#aaa">Nenhum pedido encontrado.</p>'; return; }
    lista.forEach(o => {
        const status = o.status || 'pendente_confirmacao';
        const statusClass = status === 'pago' || status === 'entregue' ? 'status-paid' : 'status-pending';
        const statusText = status === 'pago' ? 'Pago' : (status === 'entregue' ? 'Entregue' : 'Aguardando Pagamento');
        cont.innerHTML += `<div class="card-gestao" style="margin-bottom:8px;"><div style="display:flex; justify-content:space-between; align-items:center;"><div><b>Pedido #${o.id.slice(-6)}</b><div style="font-size:12px; color:#888">${new Date(o.data).toLocaleString()}</div></div><div class="status-badge ${statusClass}">${statusText}</div></div><div style="margin-top:8px;"><ul>${o.itens.map(i=>`<li>${i.marca} ${i.modelo} — ${window.formatCurrency(i.preco)}</li>`).join('')}</ul></div></div>`;
    });
}

// Abrir modal de denúncia
window.abrirModalDenuncia = function() {
    if(!window.idConversaAberta) return window.showToast('Nenhuma conversa aberta', 'danger');
    document.getElementById('denuncia-contact-id').value = window.idConversaAberta;
    document.getElementById('denuncia-motivo').value = '';
    document.getElementById('modal-denuncia').classList.remove('hidden');
}

// Enviar denúncia
window.enviarDenuncia = function() {
    const contatoId = document.getElementById('denuncia-contact-id').value;
    const motivo = document.getElementById('denuncia-motivo').value.trim();
    
    if(!contatoId) return window.showToast('Contato não identificado', 'danger');
    if(!motivo) return window.showToast('Descreva o motivo da denúncia', 'danger');
    
    if(!window.usuarioLogado) return window.showToast('Você precisa estar logado', 'danger');
    
    // Criar registro de denúncia
    const denuncia = {
        autorId: window.usuarioLogado.id,
        autorNome: window.usuarioLogado.nome,
        denunciadoId: contatoId,
        denunciadoNome: window.usuarios.find(u => u.id === contatoId)?.nome || 'Desconhecido',
        motivo: motivo,
        resolvida: false,
        timestamp: Date.now()
    };
    
    push(ref(db, 'reports'), denuncia).then(() => {
        window.showToast('Denúncia enviada com sucesso! O administrador analisará em breve.', 'success');
        document.getElementById('modal-denuncia').classList.add('hidden');
        document.getElementById('denuncia-motivo').value = '';
    }).catch(err => {
        console.error(err);
        window.showToast('Erro ao enviar denúncia', 'danger');
    });
}

// Renderizar denúncias para admin
window.renderDenuncias = function() {
    const cont = document.getElementById('lista-denuncias');
    if(!cont) return;
    cont.innerHTML = '';
    
    if(!window.reports || window.reports.length === 0) {
        cont.innerHTML = '<p style="color:#aaa; text-align:center;">Nenhuma denúncia registrada.</p>';
        return;
    }
    
    // Agrupar por resolvida/não resolvida
    const naoResolvidas = window.reports.filter(r => !r.resolvida).reverse();
    const resolvidas = window.reports.filter(r => r.resolvida).reverse();
    
    // Renderizar não resolvidas
    if(naoResolvidas.length > 0) {
        cont.innerHTML += '<h4 style="color:var(--danger); margin-top:0;">🚩 Pendentes (' + naoResolvidas.length + ')</h4>';
        naoResolvidas.forEach(r => {
            const dataFormatada = new Date(r.timestamp).toLocaleString('pt-BR');
            const autorNome = window.usuarios.find(u => u.id === r.autorId)?.nome || r.autorNome || 'Anônimo';
            const denunciadoNome = r.denunciadoNome || 'Desconhecido';
            cont.innerHTML += `
                <div class="card-gestao" style="border-left-color:var(--danger); margin-bottom:12px;">
                    <div style="display:flex; justify-content:space-between; align-items:start;">
                        <div>
                            <div style="font-size:12px; color:#888;">${dataFormatada}</div>
                            <div style="margin-top:6px;"><b>Denunciado:</b> ${denunciadoNome}</div>
                            <div style="font-size:13px;"><b>Denunciante:</b> ${autorNome}</div>
                            <div style="margin-top:8px; padding:10px; background:var(--bg-tertiary); border-radius:4px; color:var(--text-dark);">
                                <b>Motivo:</b><br>${r.motivo}
                            </div>
                        </div>
                        <button class="btn btn-add" style="padding:6px 12px; font-size:12px; min-width:120px;" onclick="resolverDenuncia('${r.id}')">✅ Resolvida</button>
                    </div>
                </div>
            `;
        });
    }
    
    // Renderizar resolvidas
    if(resolvidas.length > 0) {
        cont.innerHTML += '<h4 style="color:var(--success); margin-top:20px;">✅ Resolvidas (' + resolvidas.length + ')</h4>';
        resolvidas.forEach(r => {
            const dataFormatada = new Date(r.timestamp).toLocaleString('pt-BR');
            const denunciadoNome = r.denunciadoNome || 'Desconhecido';
            cont.innerHTML += `
                <div class="card-gestao" style="opacity:0.7; border-left-color:var(--success); margin-bottom:8px;">
                    <div style="font-size:12px; color:#888;">${dataFormatada} - ${denunciadoNome}</div>
                </div>
            `;
        });
    }
}

// Marcar denúncia como resolvida
window.resolverDenuncia = function(idDenuncia) {
    if(!confirm('Marcar esta denúncia como resolvida?')) return;
    update(ref(db, 'reports/' + idDenuncia), { resolvida: true }).then(() => {
        window.showToast('Denúncia marcada como resolvida.', 'success');
    }).catch(err => {
        console.error(err);
        window.showToast('Erro ao atualizar denúncia', 'danger');
    });
}

// Renderizar clientes do vendedor no perfil
window.renderClientesVendedor = function(vendedorId) {
    const cont = document.getElementById('clientes-vendedor-container');
    if(!cont) return;
    
    // Buscar clientes atribuídos a este vendedor
    const clientesDoVendedor = window.usuarios.filter(u => u.tipo === 'cliente' && u.vendedorId === vendedorId);
    
    if(clientesDoVendedor.length === 0) {
        cont.innerHTML = '<p style="color:#aaa; text-align:center; font-size:13px;">Nenhum cliente atribuído.</p>';
        return;
    }
    
    cont.innerHTML = '<h4 style="color:var(--green-primary); margin-bottom:12px;">👥 Clientes Atribuídos</h4>';
    cont.innerHTML += '<div style="display:flex; flex-direction:column; gap:8px;">';
    
    clientesDoVendedor.forEach(cliente => {
        // Contar pedidos do cliente
        const pedidosCliente = (window.orders || []).filter(o => o.clienteId === cliente.id);
        const statusPedidos = pedidosCliente.length > 0 ? `${pedidosCliente.length} pedido(s)` : 'Sem pedidos';
        
        const btnAcao = window.usuarioLogado.tipo === 'admin' ? 
            `<button class="btn btn-edit" onclick="abrirModalTrocarVendedor('${cliente.id}', '${cliente.nome}')" style="padding:6px 10px; font-size:11px;">🔄 Trocar</button>` 
            : '';
        
        cont.innerHTML += `
            <div style="background:var(--bg-tertiary); padding:10px; border-radius:6px; display:flex; justify-content:space-between; align-items:center; border-left:3px solid var(--green-primary);">
                <div>
                    <div style="font-weight:bold; color:var(--title-color);">${cliente.nome}</div>
                    <small style="color:var(--muted-text);">
                        ${cliente.apelido ? `(${cliente.apelido}) • ` : ''}${statusPedidos}
                    </small>
                </div>
                <div style="display:flex; gap:6px;">
                    ${btnAcao}
                    <button class="btn btn-outline" onclick="abrirPerfil('${cliente.id}')" style="padding:6px 10px; font-size:11px;">👁️ Ver</button>
                </div>
            </div>
        `;
    });
    
    cont.innerHTML += '</div>';
}
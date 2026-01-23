/* ARQUIVO: js/auth.js */
import { ref, onValue, update, push, remove, set } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
const db = window.db;

// Listener Usuarios
onValue(ref(db, 'users'), (snapshot) => {
    window.usuarios = [];
    const data = snapshot.val();
    if(data) Object.keys(data).forEach(key => window.usuarios.push({ id: key, ...data[key] }));
    verificarAdmin();
    
    // SISTEMA DE PERSISTÊNCIA (Manter Logado)
    const salvo = localStorage.getItem('usuarioLogadoID');
    if(!window.usuarioLogado && salvo) {
        const userSalvo = window.usuarios.find(u => u.id === salvo);
        if(userSalvo) {
            window.usuarioLogado = userSalvo;
            window.entrarNoSistema();
        }
    }
    
    // Atualiza dados em tempo real se já estiver logado
    if(window.usuarioLogado) {
        const eu = window.usuarios.find(u => u.id === window.usuarioLogado.id);
        if(eu) window.usuarioLogado = eu;
        if(window.renderAdmin) window.renderAdmin();
        // manter a cópia local sincronizada (sem senha)
        try {
            const safe = { ...window.usuarioLogado };
            delete safe.pass;
            localStorage.setItem('usuarioLogadoData', JSON.stringify(safe));
        } catch(e) {}
    }
    });

// Se houver sessão salva no localStorage, restaurar (melhora UX no reload)
try {
    const saved = localStorage.getItem('usuarioLogadoData');
    if(!window.usuarioLogado && saved) {
        window.usuarioLogado = JSON.parse(saved);
        // aguardar que as funções estejam definidas e então entrar no sistema
        setTimeout(() => { try { window.entrarNoSistema(); } catch(e) { console.error('erro ao entrar:', e); } }, 100);
    }
} catch(e) { /* ignore parse errors */ }

// Listener para os termos armazenados no DB (settings/terms)
onValue(ref(db, 'settings/terms'), (s) => {
    const texto = s.val() || '';
    window.termsText = texto;
    const view = document.getElementById('terms-view');
    const editor = document.getElementById('terms-editor');
    if(view) view.innerHTML = texto ? texto.replace(/\n/g, '<br>') : '<p style="color:#aaa">Termos não configurados.</p>';
    if(editor) editor.value = texto;
    // atualizar preview no primeiro acesso (trecho curto)
    try {
        const previewEl = document.getElementById('terms-preview');
        if(previewEl) {
            const snippet = texto ? (texto.length > 300 ? texto.slice(0,300) + '...' : texto) : 'Termos não configurados.';
            previewEl.innerHTML = `${snippet} <a href='#' onclick="openTermsModal(); return false;">Ler mais</a>`;
        }
    } catch(e) { /* ignore DOM timing issues */ }
});

function verificarAdmin() {
    if(!window.usuarios.find(u => u.tipo === 'admin')) {
        push(ref(db, 'users'), { nome: 'Admin Mestre', cpf: 'admin', pass: 'admin', tipo: 'admin', apelido: 'Suporte', pix: 'SEU_PIX_AQUI' });
    }
}

// LOGIN
window.fazerLogin = function() {
    try {
        const cpf = (document.getElementById('loginCpf') || {}).value || '';
        const pass = (document.getElementById('loginPass') || {}).value || '';
        const cpfTrim = String(cpf).trim();
        const passTrim = String(pass).trim();
        const conta = (window.usuarios || []).find(u => (u.cpf == cpfTrim || u.loginTemp == cpfTrim) && u.pass == passTrim);

        if(conta) {
            window.usuarioLogado = conta;
            localStorage.setItem('usuarioLogadoID', conta.id); // SALVA NO NAVEGADOR
            try {
                const safe = { ...conta };
                delete safe.pass;
                localStorage.setItem('usuarioLogadoData', JSON.stringify(safe));
            } catch(e) { console.error('persist user data failed', e); }

            document.getElementById('tela-login').classList.add('hidden');

            if(conta.isTemp) {
                document.getElementById('box-primeiro-acesso').classList.remove('hidden');
                document.getElementById('tela-login').classList.remove('hidden');
                document.getElementById('box-login').classList.add('hidden');
            } else {
                window.entrarNoSistema();
            }
        } else {
            const errEl = document.getElementById('erroLogin'); if(errEl) errEl.style.display = 'block';
        }
    } catch(err) {
        console.error('fazerLogin error', err);
        try { window.showToast('Erro no login. Veja o console.', 'danger'); } catch(e) {}
    }
}

// COMPLETAR CADASTRO
window.completarCadastroCliente = function() {
    const apelido = document.getElementById('compApelido').value;
    const cpf = document.getElementById('compCpf').value;
    const end = document.getElementById('compEnd').value;
    const pass = document.getElementById('compPass').value;

    const aceiteEl = document.getElementById('compAceite');
    const aceite = aceiteEl ? aceiteEl.checked : false;
    if(!aceite) return alert('Você precisa aceitar os Termos e Condições para continuar.');

    if(!apelido || !cpf || !pass) return alert("Preencha tudo!");
    if(window.usuarios.find(u => u.cpf == cpf)) return alert("CPF já cadastrado!");

    update(ref(db, 'users/' + window.usuarioLogado.id), {
        apelido: apelido, cpf: cpf, pass: pass, endereco: end, isTemp: false, loginTemp: null
    }).then(() => {
        window.showToast("Cadastro completo!", 'success');
        document.getElementById('box-primeiro-acesso').classList.add('hidden');
        document.getElementById('tela-login').classList.add('hidden');
        window.entrarNoSistema();
    });
}

window.entrarNoSistema = function() {
    if(!window.usuarioLogado) {
        console.warn('Erro: usuarioLogado não está definido');
        return;
    }
    
    try { 
        document.getElementById('tela-login').classList.add('hidden'); 
    } catch(e) { 
        console.error('erro ao hide tela-login', e); 
    }
    
    try { 
        document.getElementById('sistema-principal').classList.remove('hidden'); 
    } catch(e) { 
        console.error('erro ao show sistema-principal', e); 
    }
    
    try { 
        document.getElementById('nome-usuario').innerText = window.usuarioLogado.apelido || window.usuarioLogado.nome; 
    } catch(e) { 
        console.error('erro ao update nome-usuario', e); 
    }
    
    try { 
        document.getElementById('tipo-usuario').innerText = `(${window.usuarioLogado.tipo.toUpperCase()})`; 
    } catch(e) { 
        console.error('erro ao update tipo-usuario', e); 
    }
    
    const menu = document.getElementById('menu-botoes');
    try { 
        menu.innerHTML = ''; 
    } catch(e) { 
        console.error('erro ao clear menu', e); 
    }
    
    const tipo = window.usuarioLogado.tipo;

    if(tipo === 'admin') {
        menu.innerHTML = `<button class="aba" onclick="abrirAba('view-admin-dashboard')"><span class="material-icons" style="vertical-align:middle; font-size:18px; margin-right:6px;">admin_panel_settings</span>Admin</button>`;
        window.abrirAba('view-admin-dashboard');
    } else if (tipo === 'vendedor') {
        menu.innerHTML += btnAba('Clientes', 'view-clientes') + btnAba('Loja', 'view-loja') + btnAba('Meus Pedidos', 'view-pedidos') + btnAba('Divulgação', 'view-divulgacao') + btnAba('Conversas', 'view-chat');
        window.abrirAba('view-chat');
    } else {
        menu.innerHTML += btnAba('Loja', 'view-loja') + btnAba('Meus Pedidos', 'view-pedidos') + btnAba('Suporte', 'view-chat');
        window.abrirAba('view-loja');
    }
    const btnTerms = document.getElementById('btn-edit-terms-admin');
    if(btnTerms) btnTerms.style.display = (tipo === 'admin') ? 'inline-block' : 'none';
    try {
        const novoBtn = document.getElementById('btn-novo-prod');
        if(novoBtn) novoBtn.style.display = (tipo === 'admin') ? 'inline-block' : 'none';
    } catch(e) {}
    if(window.loadCartFromDB) {
        window.loadCartFromDB();
    }
}
function btnAba(t, i) { return `<button class="aba" data-view="${i}" onclick="abrirAba('${i}')">${t}${i==='view-chat'? '<span class="chat-badge hidden" id="chat-badge"></span>':''}</button>`; }

window.abrirAba = function(id) {
    document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
    document.getElementById(id).classList.remove('hidden');
    if(id === 'view-loja') window.renderLoja();
    if(id === 'view-chat') window.renderChatLista();
    if(id === 'view-pedidos') window.renderMeusPedidos();
    if(id === 'view-admin-pedidos') window.renderAdminPedidos();
    if(id === 'view-denuncias') window.renderDenuncias();
    if(id === 'view-categorias' && window.renderCategorias) window.renderCategorias();
    if((id === 'view-vendedores' || id === 'view-clientes') && window.renderAdmin) window.renderAdmin();
    // Marcação de lido agora acontece em carregarConversa() para cada contato específico
}

window.abrirPerfil = function(idUser) {
    const user = window.usuarios.find(u => u.id === idUser);
    if(!user) return;
    document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
    document.getElementById('view-perfil').classList.remove('hidden');
    
    document.getElementById('edit-id').value = user.id;
    document.getElementById('edit-nome').value = user.nome;
    document.getElementById('edit-apelido').value = user.apelido || "";
    document.getElementById('edit-end').value = user.endereco || "";
    document.getElementById('edit-pix').value = user.pix || "";

    const souAdmin = (window.usuarioLogado.tipo === 'admin');
    const souProprioPerfil = window.usuarioLogado && window.usuarioLogado.id === user.id;

    // Apenas admin ou o próprio usuário veem CPF e Senha
    if(souAdmin || souProprioPerfil) {
        document.getElementById('edit-cpf').value = user.cpf || user.loginTemp || "";
        document.getElementById('edit-pass').value = user.pass;
    } else {
        document.getElementById('edit-cpf').value = '🔒 Oculto';
        document.getElementById('edit-pass').value = '🔒 Oculto';
    }
    
    // Admin pode editar; demais apenas visualizam
    document.getElementById('edit-nome').disabled = !souAdmin;
    document.getElementById('edit-cpf').disabled = !souAdmin;
    document.getElementById('edit-pass').disabled = !souAdmin;
    // Renderizar histórico do usuário no perfil
    if(window.renderPerfilHistorico) window.renderPerfilHistorico(user.id);
    
    // Mostrar/ocultar card de clientes do vendedor
    let cardClientes = document.getElementById('card-clientes-vendedor');
    
    // Se não encontrar, criar dinamicamente
    if(!cardClientes) {
        const perfilCard = document.querySelector('#view-perfil .card-gestao');
        if(perfilCard && perfilCard.parentElement) {
            const novoCard = document.createElement('div');
            novoCard.className = 'card-gestao';
            novoCard.id = 'card-clientes-vendedor';
            novoCard.style.display = 'none';
            novoCard.innerHTML = `
                <h3>👥 Clientes Atribuídos</h3>
                <div id="clientes-vendedor-container" style="margin-top:12px;"></div>
            `;
            perfilCard.parentElement.insertBefore(novoCard, perfilCard.nextSibling.nextSibling);
            cardClientes = novoCard;
        }
    }
    
    if(cardClientes) {
        if(user.tipo === 'vendedor') {
            cardClientes.style.display = 'block';
            if(window.renderClientesVendedor) window.renderClientesVendedor(user.id);
        } else {
            cardClientes.style.display = 'none';
        }
    }

    // Mostrar botão de compra específica para vendedores (se for o próprio vendedor)
    // Remover botão antigo se existir
    const perfilCard = document.querySelector('#view-perfil .card-gestao');
    if(perfilCard) {
        const existing = document.getElementById('btn-comprar-vendedor');
        if(existing) existing.remove();
        if(user.tipo === 'vendedor' && window.usuarioLogado && window.usuarioLogado.id === user.id) {
            const btn = document.createElement('button');
            btn.id = 'btn-comprar-vendedor';
            btn.className = 'btn btn-add';
            btn.style.marginLeft = '8px';
            btn.innerText = '🛒 Comprar como Vendedor';
            btn.onclick = function() { window.usarCupomVendedor = 'VEND_COST'; window.abrirAba('view-loja'); };
            perfilCard.insertBefore(btn, perfilCard.firstChild.nextSibling);
        }
    }
}

window.salvarEdicaoPerfil = function() {
    const id = document.getElementById('edit-id').value;
    const dados = {
        nome: document.getElementById('edit-nome').value,
        cpf: document.getElementById('edit-cpf').value,
        apelido: document.getElementById('edit-apelido').value,
        pass: document.getElementById('edit-pass').value,
        endereco: document.getElementById('edit-end').value,
        pix: document.getElementById('edit-pix').value
    };
    update(ref(db, 'users/' + id), dados).then(() => window.showToast("Perfil Atualizado!", 'success'));
}

window.voltarDoPerfil = function() {
    const tipo = window.usuarioLogado.tipo;
    if(tipo === 'admin') window.abrirAba('view-vendedores');
    else if(tipo === 'vendedor') window.abrirAba('view-chat');
    else window.abrirAba('view-loja');
}

window.logout = function() { 
    localStorage.removeItem('usuarioLogadoID'); // LIMPA SESSÃO
    localStorage.removeItem('usuarioLogadoData');
    location.reload(); 
}

// Termos: abrir modal (visível para todos), mas editar apenas para admin
window.openTermsModal = function() {
    const modal = document.getElementById('modal-terms');
    if(!modal) return;
    // ajustar botões conforme tipo
    const isAdmin = window.usuarioLogado && window.usuarioLogado.tipo === 'admin';
    document.getElementById('terms-btn-edit').classList.toggle('hidden', !isAdmin);
    document.getElementById('terms-btn-close').classList.toggle('hidden', false);
    document.getElementById('terms-btn-save').classList.add('hidden');
    document.getElementById('terms-btn-cancel').classList.add('hidden');
    document.getElementById('terms-editor').classList.add('hidden');
    document.getElementById('terms-view').classList.remove('hidden');
    modal.classList.remove('hidden');
}

window.editTerms = function() {
    document.getElementById('terms-editor').classList.remove('hidden');
    document.getElementById('terms-view').classList.add('hidden');
    document.getElementById('terms-btn-save').classList.remove('hidden');
    document.getElementById('terms-btn-cancel').classList.remove('hidden');
    document.getElementById('terms-btn-edit').classList.add('hidden');
}

window.cancelEdit = function() {
    document.getElementById('terms-editor').classList.add('hidden');
    document.getElementById('terms-view').classList.remove('hidden');
    document.getElementById('terms-btn-save').classList.add('hidden');
    document.getElementById('terms-btn-cancel').classList.add('hidden');
    document.getElementById('terms-btn-edit').classList.remove('hidden');
}

window.saveTerms = function() {
    const novo = document.getElementById('terms-editor').value || '';
    // salva em settings/terms
    update(ref(db, 'settings'), { terms: novo }).then(() => {
        window.showToast('Termos atualizados.', 'success');
        // fechar editor
        document.getElementById('terms-editor').classList.add('hidden');
        document.getElementById('terms-view').classList.remove('hidden');
        document.getElementById('terms-btn-save').classList.add('hidden');
        document.getElementById('terms-btn-cancel').classList.add('hidden');
        document.getElementById('terms-btn-edit').classList.remove('hidden');
        document.getElementById('modal-terms').classList.add('hidden');
    }).catch(err => {
        console.error(err);
        window.showToast('Erro ao salvar termos.', 'danger');
    });
}

// Salvar cupom (Admin)
window.saveCoupon = function() {
    const code = (document.getElementById('coupon-code-input') || {}).value;
    const discount = parseFloat((document.getElementById('coupon-discount-input') || {}).value) || 0;
    if(!code) return window.showToast('Código do cupom obrigatório', 'danger');
    const payload = { code: code.trim(), discount: discount, createdBy: window.usuarioLogado ? window.usuarioLogado.id : 'unknown', timestamp: Date.now() };
    update(ref(db, 'settings/coupons/' + payload.code), payload).then(() => {
        window.showToast('Cupom salvo.', 'success');
        document.getElementById('coupon-code-input').value = '';
        document.getElementById('coupon-discount-input').value = '';
        window.renderCuponsAtivos();
    }).catch(err => { console.error(err); window.showToast('Erro ao salvar cupom', 'danger'); });
}

// Remover cupom específico
window.removerCupom = function(codigoC) {
    if(!confirm(`Tem certeza que deseja desativar o cupom ${codigoC}?`)) return;
    remove(ref(db, 'settings/coupons/' + codigoC)).then(() => {
        window.showToast('Cupom desativado.', 'success');
        window.renderCuponsAtivos();
    }).catch(err => { 
        console.error(err); 
        window.showToast('Erro ao desativar cupom', 'danger'); 
    });
}

// Renderizar lista de cupons ativos
window.renderCuponsAtivos = function() {
    const lista = document.getElementById('lista-cupons-ativos');
    if(!lista) return;
    
    if(!window.coupons || window.coupons.length === 0) {
        lista.innerHTML = '<p style="color:#aaa; text-align:center; font-size:12px;">Nenhum cupom criado ainda.</p>';
        return;
    }
    
    lista.innerHTML = window.coupons.map(c => `
        <div style="background:var(--bg-secondary); padding:10px; margin-bottom:8px; border-radius:4px; display:flex; justify-content:space-between; align-items:center; border-left:3px solid var(--green-primary); border:1px solid var(--bg-tertiary);">
            <div>
                <div style="font-weight:bold; color:var(--green-primary);">${c.code}</div>
                <small style="color:var(--muted-text);">Desconto: ${c.discount}%</small>
            </div>
            <button class="btn btn-del" onclick="removerCupom('${c.code}')" style="padding:6px 12px; font-size:12px;">🗑️ Desativar</button>
        </div>
    `).join('');
}

// Solicitar reset de senha via suporte (gera mensagem para ADMIN)
window.requestPasswordReset = function() {
    const cpf = (document.getElementById('forgot-cpf') || {}).value;
    const metodo = (document.getElementById('forgot-contact-method') || {}).value || 'telefone';
    if(!cpf) return window.showToast('Informe o CPF', 'danger');
    const user = window.usuarios.find(u => u.cpf == cpf || u.loginTemp == cpf);
    const texto = user ? `Solicitação de reset de senha. Usuário: ${user.nome} (id:${user.id}). Contato: ${metodo}. Favor auxiliar.` : `Solicitação de reset de senha. CPF: ${cpf}. Contato: ${metodo}. Usuário não encontrado no sistema.`;
    // enviar mensagem para ADMIN
    push(ref(db, 'messages'), { fromId: user ? user.id : 'PUBLIC', toId: 'ADMIN', text: texto, timestamp: Date.now() });
    window.showToast('Solicitação enviada ao suporte.', 'success');
    document.getElementById('modal-forgot-pass').classList.add('hidden');
}

// Gerar divulgação para um produto
window.gerarDivulgacao = function() {
    const code = (document.getElementById('promo-prod-code-view') || {}).value;
    if(!code) return window.showToast('Informe o código do produto', 'danger');
    const prod = findProductByCode(code);
    if(!prod) {
        window.showToast('Produto não encontrado.', 'danger');
        return;
    }
    const preco = window.formatCurrency(parseFloat(prod.preco || 0));
    const skuExibido = prod.sku || String(prod.id || '').slice(-6);
    const link = `${window.location.origin}/share?sku=${encodeURIComponent(skuExibido)}`;
    const foto = Array.isArray(prod.imgs) ? (prod.imgs[0] || prod.img) : prod.img;
    const texto = `🔥 ${prod.marca} ${prod.modelo} por ${preco}!\nVeja: ${link}\nSKU: ${skuExibido}`;
    document.getElementById('promo-text-output').innerText = texto;
    document.getElementById('promo-preview-view').style.display = 'block';
}

// Helper: aceita código completo, últimos 6 caracteres (SKU curto) ou novo SKU
function findProductByCode(rawCode) {
    const code = String(rawCode || '').trim();
    if(!code) return null;
    const codeLower = code.toLowerCase();
    const codeNorm = codeLower.replace(/[^a-z0-9]/gi, '');
    
    return window.produtos.find(p => {
        // Verificar novo SKU
        const sku = String(p.sku || '').toLowerCase();
        const skuNorm = sku.replace(/[^a-z0-9]/gi, '');
        
        // Verificar ID completo
        const idFull = String(p.id || '').toLowerCase();
        const idFullNorm = idFull.replace(/[^a-z0-9]/gi, '');
        
        // Verificar ID curto (últimos 6)
        const idShort = idFull.slice(-6);
        const idShortNorm = idShort.replace(/[^a-z0-9]/gi, '');
        
        return (
            sku === codeLower || skuNorm === codeNorm ||
            idFull === codeLower || idFullNorm === codeNorm ||
            idShort === codeLower || idShortNorm === codeNorm
        );
    }) || null;
}

// Copiar divulgação
window.copiarDivulgacao = function() {
    const texto = document.getElementById('promo-text-output').innerText;
    if(!texto) return window.showToast('Nenhum texto para copiar', 'danger');
    if(navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texto).then(() => window.showToast('Texto copiado para a área de transferência!', 'success')).catch(() => {
            prompt('Copiar manualmente:', texto);
        });
    } else {
        prompt('Copiar manualmente:', texto);
    }
}

// GERENCIAMENTO DE CATEGORIAS
window.adicionarCategoria = function() {
    if(!(window.usuarioLogado && window.usuarioLogado.tipo === 'admin')) {
        return window.showToast('Apenas admin pode gerenciar categorias', 'danger');
    }
    const input = document.getElementById('nova-categoria');
    const novaCategoria = (input.value || '').trim();
    if(!novaCategoria) return window.showToast('Digite o nome da categoria', 'danger');
    
    const cats = window.categorias || [];
    if(cats.map(c => c.toLowerCase()).includes(novaCategoria.toLowerCase())) {
        return window.showToast('Categoria já existe', 'danger');
    }
    
    const novaLista = [...cats, novaCategoria];
    set(ref(db, 'settings/categories'), novaLista).then(() => {
        window.showToast('Categoria adicionada!', 'success');
        input.value = '';
    }).catch(err => {
        console.error(err);
        window.showToast('Erro ao adicionar categoria', 'danger');
    });
}

window.removerCategoria = function(categoria) {
    if(!(window.usuarioLogado && window.usuarioLogado.tipo === 'admin')) {
        return window.showToast('Apenas admin pode gerenciar categorias', 'danger');
    }
    if(!confirm(`Remover categoria "${categoria}"?\n\nAtenção: Produtos com esta categoria não serão afetados.`)) return;
    
    const cats = window.categorias || [];
    const novaLista = cats.filter(c => c !== categoria);
    set(ref(db, 'settings/categories'), novaLista).then(() => {
        window.showToast('Categoria removida!', 'success');
    }).catch(err => {
        console.error(err);
        window.showToast('Erro ao remover categoria', 'danger');
    });
}

window.editarCategoria = function(categoriaAntiga) {
    if(!(window.usuarioLogado && window.usuarioLogado.tipo === 'admin')) {
        return window.showToast('Apenas admin pode gerenciar categorias', 'danger');
    }
    const novoNome = prompt(`Renomear categoria "${categoriaAntiga}" para:`, categoriaAntiga);
    if(!novoNome || novoNome === categoriaAntiga) return;
    
    const cats = window.categorias || [];
    if(cats.map(c => c.toLowerCase()).includes(novoNome.toLowerCase()) && novoNome.toLowerCase() !== categoriaAntiga.toLowerCase()) {
        return window.showToast('Já existe uma categoria com este nome', 'danger');
    }
    
    const novaLista = cats.map(c => c === categoriaAntiga ? novoNome : c);
    set(ref(db, 'settings/categories'), novaLista).then(() => {
        window.showToast('Categoria renomeada!', 'success');
    }).catch(err => {
        console.error(err);
        window.showToast('Erro ao renomear categoria', 'danger');
    });
}

window.renderCategorias = function() {
    const lista = document.getElementById('lista-categorias');
    if(!lista) return;
    
    const cats = window.categorias || [];
    if(cats.length === 0) {
        lista.innerHTML = '<p style="color:#aaa; text-align:center; font-size:13px;">Nenhuma categoria criada.</p>';
        return;
    }
    
    lista.innerHTML = '<div style="display:flex; flex-direction:column; gap:8px;">';
    cats.forEach(cat => {
        lista.innerHTML += `
            <div style="background:var(--bg-secondary); padding:12px; border-radius:8px; display:flex; justify-content:space-between; align-items:center; border-left:3px solid var(--green-primary); border:1px solid var(--bg-tertiary);">
                <div style="font-weight:bold; color:var(--title-color);">${cat}</div>
                <div style="display:flex; gap:6px;">
                    <button class="btn btn-edit" onclick="editarCategoria('${cat}')" style="padding:6px 10px; font-size:11px;">✏️ Editar</button>
                    <button class="btn btn-del" onclick="removerCategoria('${cat}')" style="padding:6px 10px; font-size:11px;">🗑️ Remover</button>
                </div>
            </div>
        `;
    });
    lista.innerHTML += '</div>';
}
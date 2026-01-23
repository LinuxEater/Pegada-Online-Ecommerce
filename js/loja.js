/* ARQUIVO: js/loja.js */
import { ref, onValue, update, push, remove, set } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { getStorage, ref as sRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";
const db = window.db;
const storage = getStorage();

// INICIALIZA O CARRINHO
if (!window.carrinho) window.carrinho = [];

// Listener de Categorias
let categorias = [];
onValue(ref(db, 'settings/categories'), (snapshot) => {
    const data = snapshot.val();
    if(data && Array.isArray(data)) {
        categorias = data;
    } else if(data) {
        categorias = Object.values(data);
    } else {
        // Categorias padrão se não existir no banco
        categorias = ['Casual', 'Esporte', 'Sandalias', 'Chinelos', 'Social'];
    }
    window.categorias = categorias;
    // Atualizar select de filtro
    const selCat = document.getElementById('filtro-categoria');
    if(selCat) {
        const catAtual = selCat.value;
        selCat.innerHTML = '<option value="">Todos Tipos</option>' + categorias.map(c => `<option value="${c}">${c}</option>`).join('');
        selCat.value = catAtual;
    }
    // Atualizar select do formulário de produto
    const selProdCat = document.getElementById('prodCategoria');
    if(selProdCat) {
        const catAtualProd = selProdCat.value;
        selProdCat.innerHTML = '<option value="">Selecione a Categoria</option>' + categorias.map(c => `<option value="${c}">${c}</option>`).join('');
        selProdCat.value = catAtualProd;
    }
    // Renderizar lista de categorias se estiver na view
    if(window.renderCategorias) window.renderCategorias();
});

async function uploadProductImages(files, productIdHint) {
    const result = [];
    if(!files || files.length === 0) return result;
    for(const file of Array.from(files)) {
        const path = `products/${productIdHint || 'tmp'}/${Date.now()}-${file.name}`;
        const fileRef = sRef(storage, path);
        await uploadBytes(fileRef, file);
        const url = await getDownloadURL(fileRef);
        result.push(url);
    }
    return result;
}

// Listener de Produtos
onValue(ref(db, 'products'), (snapshot) => {
    window.produtos = [];
    const data = snapshot.val();
    if(data) Object.keys(data).forEach(key => window.produtos.push({ id: key, ...data[key] }));
    
    // Atualiza Select de Marcas
    const selMarca = document.getElementById('filtro-marca');
    if(selMarca) {
        const marcaAtual = selMarca.value;
        const marcas = [...new Set(window.produtos.map(p => p.marca))];
        selMarca.innerHTML = '<option value="">Todas Marcas</option>';
        marcas.forEach(m => selMarca.innerHTML += `<option value="${m}">${m}</option>`);
        selMarca.value = marcaAtual;
    }
    // Atualiza Select de Categoria (já atualizado pelo listener de categorias)
    const selCat = document.getElementById('filtro-categoria');
    if(selCat && !selCat.innerHTML.includes('Todos Tipos')) {
        const catAtual = selCat.value;
        const cats = window.categorias || ['Casual', 'Esporte', 'Sandalias', 'Chinelos', 'Social'];
        selCat.innerHTML = '<option value="">Todos Tipos</option>' + cats.map(c => `<option value="${c}">${c}</option>`).join('');
        selCat.value = catAtual;
    }
    
    if(!document.getElementById('view-loja').classList.contains('hidden')) window.renderLoja();
    // aplicar deep link por sku (querystring ?sku=...)
    applySkuDeepLink();
});

// Deep-link: abre produto a partir de ?sku=... (aceita id completo ou últimos 6 caracteres)
function applySkuDeepLink() {
    try {
        if(window._skuDeepLinkHandled) return;
        const params = new URLSearchParams(window.location.search || '');
        const skuParam = params.get('sku');
        if(!skuParam) return;
        const codeLower = skuParam.toLowerCase();
        const prod = window.produtos.find(p => {
            const idFull = String(p.id || '').toLowerCase();
            const idShort = idFull.slice(-6);
            return idFull === codeLower || idShort === codeLower;
        });
        if(!prod) return;
        // preenche busca com sku para o usuário ver
        const buscaEl = document.getElementById('busca-loja');
        if(buscaEl) buscaEl.value = skuParam;
        // renderiza e abre modal do produto
        window.renderLoja();
        setTimeout(() => { try { window.prepararCompra(prod.id); } catch(e) {} }, 100);
        window._skuDeepLinkHandled = true;
    } catch(e) { console.error('deep link sku failed', e); }
}

    // Removido listener global de carts: carrinho agora sincroniza apenas por usuário

    // Save cart to DB for logged user
    window.saveCartToDB = function() {
        if(!window.usuarioLogado) return;
        const path = 'carts/' + window.usuarioLogado.id;
        set(ref(db, path), window.carrinho || []);
    }

    // Load cart once for current user (used at login)
    window.loadCartFromDB = function() {
        if(!window.usuarioLogado) return;
        const userRef = ref(db, 'carts/' + window.usuarioLogado.id);
        onValue(userRef, (s) => {
            const data = s.val();
            window.carrinho = Array.isArray(data) ? data : (data || []);
            const badge = document.getElementById('cart-count'); if(badge) badge.innerText = window.carrinho.length;
            if(window.renderCarrinho) window.renderCarrinho();
        }, { onlyOnce: false });
    }

window.filtrarLoja = function() { window.renderLoja(); }

window.renderLoja = function() {
    const grid = document.getElementById('grid-produtos'); if(!grid) return; grid.innerHTML = '';
    // mostrar botão Novo Produto apenas para admin
    try {
        const novoBtn = document.getElementById('btn-novo-prod');
        if(novoBtn) novoBtn.style.display = (window.usuarioLogado && window.usuarioLogado.tipo === 'admin') ? 'inline-block' : 'none';
    } catch(e) {}
    const rawTermo = (document.getElementById('busca-loja').value || '').trim();
    // normalizar termo: remover caracteres especiais para permitir busca por '#h7X3u9' ou 'h7x3u9'
    const termo = rawTermo.replace(/[^a-z0-9]/gi, '').toLowerCase();
    const fMarca = (document.getElementById('filtro-marca') || {}).value || '';
    const fCategoria = (document.getElementById('filtro-categoria') || {}).value || '';
    const fPublico = (document.getElementById('filtro-publico') || {}).value || '';
    const isAdminOrVendedor = window.usuarioLogado && (window.usuarioLogado.tipo === 'admin' || window.usuarioLogado.tipo === 'vendedor');

    window.produtos.forEach(p => {
        // Filtros (TAMANHO REMOVIDO)
        if(termo) {
            const marca = (p.marca || '').toLowerCase();
            const modelo = (p.modelo || '').toLowerCase();
            const categoria = (p.categoria || '').toLowerCase();
            const sku = (p.sku || '').toLowerCase(); // ✅ Adicionar SKU na busca
            const skuNorm = sku.replace(/[^a-z0-9]/gi, '');
            const idFull = String(p.id || '').toLowerCase();
            const idFullNorm = idFull.replace(/[^a-z0-9]/gi, '');
            const idShort = String(p.id || '').slice(-6).toLowerCase();
            const idShortNorm = idShort.replace(/[^a-z0-9]/gi, '');
            const modeloNorm = modelo.replace(/[^a-z0-9]/gi, '');
            const marcaNorm = marca.replace(/[^a-z0-9]/gi, '');
            // se nenhum campo relevante contém o termo, pular
            const matches = (
                marca.includes(termo) || marcaNorm.includes(termo) ||
                modelo.includes(termo) || modeloNorm.includes(termo) ||
                categoria.includes(termo) ||
                sku.includes(termo) || skuNorm.includes(termo) || // ✅ Busca por SKU
                idFull.includes(termo) || idFullNorm.includes(termo) ||
                idShort.includes(termo) || idShortNorm.includes(termo)
            );
            if(!matches) return;
        }
        if(fMarca && p.marca !== fMarca) return;
        if(fCategoria && p.categoria !== fCategoria) return;
        // Filtro de público-alvo: se selecionado, verificar se produto contém esse público
        if(fPublico) {
            const publicosArray = Array.isArray(p.publicos) ? p.publicos : [];
            if(!publicosArray.includes(fPublico)) return;
        }

        let adminBtns = '';
        if(window.usuarioLogado && window.usuarioLogado.tipo === 'admin') 
            adminBtns = `<div class="acoes-admin-prod"><button class="btn btn-edit" onclick="editarProd('${p.id}')">✏️</button><button class="btn btn-del" onclick="delProd('${p.id}')">🗑️</button></div>`;
        
        // ✅ Mostrar SKU legível (marca-modelo) ou fallback para ID curto
        const skuTexto = p.sku || p.id.slice(-6);
        const skuDisplay = isAdminOrVendedor ? `<div class="sku-badge">SKU: ${skuTexto}</div>` : '';
        
        const imgMain = Array.isArray(p.imgs) ? p.imgs[0] : p.img;
        const imgsArray = Array.isArray(p.imgs) ? p.imgs : (p.img ? [p.img] : []);
        const imgsJson = JSON.stringify(imgsArray).replace(/"/g, '&quot;');
        const hasMultipleImages = imgsArray.length > 1;
        
        grid.innerHTML += `
            <div class="item-loja" ${hasMultipleImages ? `onmouseenter="startProductCarousel(this, '${imgsJson}')" onmouseleave="stopProductCarousel(this)"` : ''}>
                ${adminBtns}
                ${skuDisplay}
                <div class="img-container"><img src="${imgMain}" data-first-img="${imgMain}" loading="lazy" onerror="this.src='https://via.placeholder.com/400'" alt="${p.marca} ${p.modelo}"></div>
                <div class="info-prod">
                            <div class="marca-badge">${p.marca}</div>
                            <div class="titulo-prod">${p.modelo}</div>
                            <div class="preco-prod">${window.formatCurrency(p.preco)}</div>
                        </div>
                <button class="btn btn-add" style="margin:10px;" onclick="prepararCompra('${p.id}')">Ver Detalhes</button>
            </div>`;
    });
}

window.salvarProduto = async function() {
    if(!(window.usuarioLogado && window.usuarioLogado.tipo === 'admin')) return window.showToast('Apenas admin pode criar/editar produtos', 'danger');
    const idEdit = document.getElementById('prodIdEdit').value; 
    const marca = document.getElementById('prodMarca').value.trim();
    const categoria = document.getElementById('prodCategoria').value.trim();
    const modelo = document.getElementById('prodModelo').value.trim();
    const custo = parseFloat(document.getElementById('prodCusto').value);
    const imgsRaw = document.getElementById('prodImgs').value.trim();
    const fileInput = document.getElementById('prodImgFile');
    const files = fileInput && fileInput.files ? fileInput.files : null;
    
    // Coletar cores dos checkboxes
    const coresArray = Array.from(document.querySelectorAll('.prodCores-cb:checked')).map(cb => cb.value);
    
    // Coletar tamanhos dos checkboxes
    const tamanhosArray = Array.from(document.querySelectorAll('.prodTamanhos-cb:checked')).map(cb => cb.value);
    
    // Coletar valores de público-alvo (generos) das checkboxes
    const publicosArray = [];
    ['prodPublico_masculino', 'prodPublico_feminino', 'prodPublico_infantilH', 'prodPublico_infantilM'].forEach(id => {
        const checkbox = document.getElementById(id);
        if(checkbox && checkbox.checked) publicosArray.push(checkbox.value);
    });

    if(!marca) return window.showToast('Marca é obrigatória', 'danger');
    if(!categoria) return window.showToast('Categoria é obrigatória', 'danger');
    if(!modelo) return window.showToast('Modelo é obrigatório', 'danger');
    if(!custo || custo <= 0) return window.showToast('Preço de custo deve ser maior que 0', 'danger');
    if(coresArray.length === 0) return window.showToast('Selecione pelo menos uma cor', 'danger');
    if(tamanhosArray.length === 0) return window.showToast('Selecione pelo menos um tamanho', 'danger');
    if(publicosArray.length === 0) return window.showToast('Selecione pelo menos um público-alvo', 'danger');

    // ✅ GERAR SKU COMPACTO: MARCA(2) + MODELO(4) + COR(4)
    const gerarSKU = (marca, modelo, cores) => {
        // Remove acentos e caracteres especiais
        const limpar = (str) => str.toUpperCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^A-Z0-9]/g, '');
        
        // MARCA: Extrai iniciais significativas (2 letras)
        const getMarcaCodigo = (m) => {
            const limpo = limpar(m);
            // Pegar consoantes principais para formar código
            const consoantes = limpo.replace(/[AEIOU]/g, '');
            if(consoantes.length >= 2) return consoantes.slice(0, 2);
            return limpo.slice(0, 2).padEnd(2, 'X');
        };
        
        // MODELO: 2 primeiras + 2 últimas letras (AI90)
        const getModeloCodigo = (m) => {
            const limpo = limpar(m);
            if(limpo.length <= 4) return limpo.padEnd(4, 'X');
            return limpo.slice(0, 2) + limpo.slice(-2);
        };
        
        // COR: Se tiver 1 cor = 4 letras, se tiver 2+ cores = combina 2 letras de cada
        const getCorCodigo = (coresArray) => {
            if(!coresArray || coresArray.length === 0) return 'SEMX';
            
            if(coresArray.length === 1) {
                // Uma cor: usar 4 letras (PRET, AZUL, etc.)
                const limpo = limpar(coresArray[0]);
                return limpo.slice(0, 4).padEnd(4, 'X');
            } else {
                // Duas ou mais cores: combinar 2 letras de cada (PRRS = Preto+Rosa)
                const cor1 = limpar(coresArray[0]).slice(0, 2).padEnd(2, 'X');
                const cor2 = limpar(coresArray[1]).slice(0, 2).padEnd(2, 'X');
                return cor1 + cor2;
            }
        };
        
        const marcaCod = getMarcaCodigo(marca);
        const modeloCod = getModeloCodigo(modelo);
        const corCod = getCorCodigo(cores);
        
        return `${marcaCod}-${modeloCod}-${corCod}`;
    };
    
    const skuGerado = gerarSKU(marca, modelo, coresArray);
    
    // ✅ VERIFICAR SE JÁ EXISTE PRODUTO COM MESMO SKU (evitar duplicatas)
    const produtoExistente = window.produtos.find(p => 
        p.sku === skuGerado && p.id !== idEdit
    );
    
    if(produtoExistente) {
        return window.showToast(`❌ Produto já existe! SKU: ${skuGerado}`, 'danger');
    }

    const urlsDigitadas = imgsRaw ? imgsRaw.split('\n').filter(l => l.trim() !== "") : [];
    const uploadUrls = await uploadProductImages(files, idEdit || 'novo');
    const imgsArray = [...uploadUrls, ...urlsDigitadas];
    if(imgsArray.length === 0) return window.showToast('Adicione pelo menos uma imagem (upload ou URL)', 'danger');

    const dados = {
        marca, modelo, custo,
        preco: Math.round((custo + 60) * 100) / 100,
        categoria: categoria,
        publicos: publicosArray,
        imgs: imgsArray,
        img: imgsArray[0] || "", 
        cores: coresArray,
        tamanhos: tamanhosArray,
        sku: skuGerado // ✅ Salvar SKU no banco
    };

    try {
        if(idEdit) {
            await update(ref(db, 'products/' + idEdit), dados);
            window.showToast('Produto atualizado com sucesso!', 'success');
        } else {
            await push(ref(db, 'products'), dados);
            window.showToast('Produto criado com sucesso!', 'success');
        }
        window.limparFormProd();
    } catch(err) {
        console.error(err);
        window.showToast('Erro ao salvar produto', 'danger');
    }
}

window.limparFormProd = function() {
    document.getElementById('prodIdEdit').value = ''; 
    document.getElementById('prodMarca').value = '';
    document.getElementById('prodCategoria').value = '';
    document.getElementById('prodModelo').value = '';
    document.getElementById('prodCusto').value = '';
    document.getElementById('prodImgs').value = '';
    const fileInput = document.getElementById('prodImgFile');
    if(fileInput) fileInput.value = '';
    // Limpar checkboxes de cores
    document.querySelectorAll('.prodCores-cb').forEach(cb => cb.checked = false);
    // Limpar checkboxes de tamanhos
    document.querySelectorAll('.prodTamanhos-cb').forEach(cb => cb.checked = false);
    // Limpar checkboxes de público-alvo
    ['prodPublico_masculino', 'prodPublico_feminino', 'prodPublico_infantilH', 'prodPublico_infantilM'].forEach(id => {
        const checkbox = document.getElementById(id);
        if(checkbox) checkbox.checked = false;
    });
    // Limpar preview de imagens
    const preview = document.getElementById('imagens-preview');
    if(preview) preview.innerHTML = '';
    const form = document.getElementById('admin-prod-form');
    if(form) form.style.display = 'none';
}

// Função para visualizar imagens em tempo real
window.previewImages = function() {
    const preview = document.getElementById('imagens-preview');
    if(!preview) return;
    preview.innerHTML = '';
    
    // Coletar URLs do textarea
    const imgsRaw = (document.getElementById('prodImgs').value || '').trim();
    const urlsDigitadas = imgsRaw ? imgsRaw.split('\n').filter(l => l.trim() !== "") : [];
    
    // Coletar imagens do input de arquivo (simulando preview de arquivo local)
    const fileInput = document.getElementById('prodImgFile');
    const files = fileInput && fileInput.files ? Array.from(fileInput.files) : [];
    
    // Criar previews para arquivos locais
    files.forEach((file, idx) => {
        const reader = new FileReader();
        reader.onload = function(e) {
            const thumbDiv = document.createElement('div');
            thumbDiv.style.position = 'relative';
            thumbDiv.style.display = 'inline-block';
            thumbDiv.innerHTML = `
                <img src="${e.target.result}" style="width:80px; height:80px; object-fit:cover; border-radius:4px; border:1px solid var(--bg-tertiary);">
                <button type="button" onclick="this.parentElement.remove(); window.removeFileAtIndex(${idx});" style="position:absolute; top:-8px; right:-8px; background:var(--danger); color:white; border:none; border-radius:50%; width:24px; height:24px; cursor:pointer; font-weight:bold;">×</button>
            `;
            preview.appendChild(thumbDiv);
        };
        reader.readAsDataURL(file);
    });
    
    // Criar previews para URLs
    urlsDigitadas.forEach((url, idx) => {
        const thumbDiv = document.createElement('div');
        thumbDiv.style.position = 'relative';
        thumbDiv.style.display = 'inline-block';
        thumbDiv.innerHTML = `
            <img src="${url}" style="width:80px; height:80px; object-fit:cover; border-radius:4px; border:1px solid var(--bg-tertiary);" onerror="this.style.border='2px solid var(--danger)';" loading="lazy">
            <button type="button" onclick="removeUrlAtIndex(${idx});" style="position:absolute; top:-8px; right:-8px; background:var(--danger); color:white; border:none; border-radius:50%; width:24px; height:24px; cursor:pointer; font-weight:bold;">×</button>
        `;
        preview.appendChild(thumbDiv);
    });
}

// Helper para remover URL do preview
window.removeUrlAtIndex = function(idx) {
    const textarea = document.getElementById('prodImgs');
    if(!textarea) return;
    const lines = textarea.value.split('\n').filter(l => l.trim() !== "");
    lines.splice(idx, 1);
    textarea.value = lines.join('\n');
    window.previewImages();
}

window.openNovoProduto = function() {
    // permission check
    if(!(window.usuarioLogado && window.usuarioLogado.tipo === 'admin')) return window.showToast('Apenas admin pode criar produtos', 'danger');
    window.limparFormProd();
    const form = document.getElementById('admin-prod-form');
    if(form) { 
        form.style.display = 'block'; 
        form.scrollIntoView({behavior:'smooth'}); 
    }
}
window.editarProd = function(id) {
    if(!(window.usuarioLogado && window.usuarioLogado.tipo === 'admin')) return window.showToast('Apenas admin pode editar produtos', 'danger');
    const p = window.produtos.find(x => x.id === id);
    if(p) {
        document.getElementById('prodIdEdit').value = p.id;
        document.getElementById('prodMarca').value = p.marca || '';
        document.getElementById('prodCategoria').value = p.categoria || '';
        document.getElementById('prodModelo').value = p.modelo || '';
        document.getElementById('prodCusto').value = p.custo || (p.preco - 60) || '';
        const imgsTxt = Array.isArray(p.imgs) ? p.imgs.join('\n') : (p.img || '');
        document.getElementById('prodImgs').value = imgsTxt;
        
        // Pre-carregar checkboxes de cores
        const coresArray = Array.isArray(p.cores) ? p.cores : (p.cores ? String(p.cores).split(',').map(c => c.trim()) : []);
        document.querySelectorAll('.prodCores-cb').forEach(cb => {
            cb.checked = coresArray.includes(cb.value);
        });
        
        // Pre-carregar checkboxes de tamanhos
        const tamanhosArray = Array.isArray(p.tamanhos) ? p.tamanhos : (p.tamanhos ? String(p.tamanhos).split(',').map(t => t.trim()) : []);
        document.querySelectorAll('.prodTamanhos-cb').forEach(cb => {
            cb.checked = tamanhosArray.includes(cb.value);
        });
        
        // Pre-carregar checkboxes de público-alvo
        const publicosArray = Array.isArray(p.publicos) ? p.publicos : [];
        const cbMasc = document.getElementById('prodPublico_masculino');
        const cbFem = document.getElementById('prodPublico_feminino');
        const cbInfH = document.getElementById('prodPublico_infantilH');
        const cbInfM = document.getElementById('prodPublico_infantilM');
        if(cbMasc) cbMasc.checked = publicosArray.includes('Masculino');
        if(cbFem) cbFem.checked = publicosArray.includes('Feminino');
        if(cbInfH) cbInfH.checked = publicosArray.includes('Infantil(H)');
        if(cbInfM) cbInfM.checked = publicosArray.includes('Infantil(M)');
        
        // Mostrar preview de imagens
        window.previewImages();
        
        const form = document.getElementById('admin-prod-form');
        if(form) {
            form.style.display = 'block';
            form.scrollIntoView({behavior:'smooth'});
        }
    }
}
window.delProd = function(id) { 
    if(!(window.usuarioLogado && window.usuarioLogado.tipo === 'admin')) return window.showToast('Apenas admin pode apagar produtos', 'danger');
    if(confirm("Tem certeza que quer apagar este produto?")) {
        remove(ref(db, 'products/' + id)).then(() => {
            window.showToast('Produto apagado com sucesso!', 'success');
        }).catch(err => {
            console.error(err);
            window.showToast('Erro ao apagar produto', 'danger');
        });
    }
}

// MODAL E CARRINHO
window.prepararCompra = function(id) {
    if(!window.usuarioLogado) return alert("Faça login para comprar.");
    const p = window.produtos.find(x => x.id === id);
    
    // Limpa carrossel anterior
    if(window._prodCarouselTimer) { clearInterval(window._prodCarouselTimer); window._prodCarouselTimer = null; }
    let carouselIndex = 0;
    const imgs = Array.isArray(p.imgs) ? p.imgs : (p.img ? [p.img] : []);

    document.getElementById('modal-p-id').value = p.id;
    document.getElementById('modal-p-titulo').innerText = `${p.marca} - ${p.modelo}`;
    document.getElementById('modal-p-preco').innerText = window.formatCurrency(p.preco);
    document.getElementById('modal-p-img-main').src = imgs[0] || '';

    // Renderizar thumbs
    const thumbs = document.getElementById('modal-p-thumbs');
    if(thumbs) {
        thumbs.innerHTML = '';
        imgs.forEach((src, idx) => {
            thumbs.innerHTML += `<img src="${src}" class="thumb" onclick="window.trocarImgModal(${idx})">`;
        });
    }

    const selCor = document.getElementById('modal-p-cor'); selCor.innerHTML = ''; p.cores.forEach(c => selCor.innerHTML += `<option value="${c}">${c}</option>`);
    const selTam = document.getElementById('modal-p-tam'); selTam.innerHTML = ''; p.tamanhos.forEach(t => selTam.innerHTML += `<option value="${t}">${t}</option>`);
    
    // Inicia carrossel automático se houver mais de uma imagem
    if(imgs.length > 1) {
        window._prodCarouselTimer = setInterval(() => {
            carouselIndex = (carouselIndex + 1) % imgs.length;
            const mainImg = document.getElementById('modal-p-img-main');
            if(mainImg) mainImg.src = imgs[carouselIndex];
        }, 2000);
    }

    document.getElementById('modal-produto').classList.remove('hidden');
}

// Troca imagem ao clicar na thumb e reinicia carrossel
window.trocarImgModal = function(idx) {
    try {
        const currentId = document.getElementById('modal-p-id').value;
        const p = window.produtos.find(x => x.id === currentId);
        const imgs = Array.isArray(p.imgs) ? p.imgs : (p.img ? [p.img] : []);
        if(!imgs[idx]) return;
        if(window._prodCarouselTimer) { clearInterval(window._prodCarouselTimer); window._prodCarouselTimer = null; }
        document.getElementById('modal-p-img-main').src = imgs[idx];
        // reinicia carrossel a partir da imagem clicada
        if(imgs.length > 1) {
            let carouselIndex = idx;
            window._prodCarouselTimer = setInterval(() => {
                carouselIndex = (carouselIndex + 1) % imgs.length;
                const mainImg = document.getElementById('modal-p-img-main');
                if(mainImg) mainImg.src = imgs[carouselIndex];
            }, 2000);
        }
    } catch(e) { console.error(e); }
}

window.adicionarAoCarrinho = function() {
    const id = document.getElementById('modal-p-id').value;
    const p = window.produtos.find(x => x.id === id);
    const cor = document.getElementById('modal-p-cor').value;
    const tam = document.getElementById('modal-p-tam').value;
    
    if(!window.carrinho) window.carrinho = [];
    
    window.carrinho.push({ ...p, corEscolhida: cor, tamEscolhido: tam });
    const badge = document.getElementById('cart-count');
    if(badge) badge.innerText = window.carrinho.length;
    
    window.showToast("Adicionado ao carrinho!", 'success');
    document.getElementById('modal-produto').classList.add('hidden');
    // Atualiza visual do carrinho (não navegar automaticamente para permitir continuar comprando)
    if(window.renderCarrinho) window.renderCarrinho();
    // Persiste no servidor se usuário estiver logado
    if(window.usuarioLogado) window.saveCartToDB();
}

window.renderCarrinho = function() {
    const lista = document.getElementById('lista-carrinho');
    lista.innerHTML = '';
    let total = 0;
    
    window.carrinho.forEach((item, idx) => {
        total += parseFloat(item.preco || 0);
        lista.innerHTML += `
            <div class="cart-item">
                <div><b>${item.marca} ${item.modelo}</b><br><small>${item.corEscolhida}, ${item.tamEscolhido}</small></div>
                <div style="text-align:right"><div>${window.formatCurrency(item.preco)}</div><button class="btn btn-del" style="padding:2px 5px; font-size:10px;" onclick="removerItem(${idx})">X</button></div>
            </div>`;
    });
    document.getElementById('total-carrinho').innerText = `Total: ${window.formatCurrency(total)}`;
}

window.removerItem = function(idx) {
    window.carrinho.splice(idx, 1);
    document.getElementById('cart-count').innerText = window.carrinho.length;
    window.renderCarrinho();
    if(window.usuarioLogado) window.saveCartToDB();
}

window.finalizarPedido = function() {
    if(window.carrinho.length === 0) return alert("Carrinho vazio!");
    const admin = window.usuarios.find(u => u.tipo === 'admin');
    const pixAdmin = admin ? admin.pix : "Chave não configurada";
    // Calcula total do carrinho e exibe no modal
    let total = 0;
    window.carrinho.forEach(i => total += parseFloat(i.preco || 0));
    const valorFormatado = window.formatCurrency(total);
    const chaveEl = document.getElementById('chave-pix-admin');
    if(chaveEl) chaveEl.innerText = pixAdmin;
    const elValor = document.getElementById('valor-pix');
    if(elValor) elValor.innerText = valorFormatado;
    // Guarda o total atual para uso nos cálculos de taxa
    window._ultimoTotalPix = total;
    // Inicializa o selector (valor a enviar será calculado por atualizarValorPagamento)
    if(document.getElementById('metodo-pagamento')) document.getElementById('metodo-pagamento').value = 'pix:0';
    if(window.onMetodoPagamentoChange) window.onMetodoPagamentoChange('pix:0');
    // reset coupon UI
    const couponEl = document.getElementById('coupon-code'); if(couponEl) couponEl.value = '';
    const cupomStatusEl = document.getElementById('cupom-status'); if(cupomStatusEl) cupomStatusEl.style.display = 'none';
    const vendorNote = document.getElementById('vendor-coupon-note'); if(vendorNote) vendorNote.style.display = 'none';
    // mostrar/ocultar botão de cupom vendedor
    try {
        const btnVend = document.getElementById('btn-vend-cost-30');
        if(btnVend) {
            if(window.usuarioLogado && window.usuarioLogado.tipo === 'vendedor') btnVend.style.display = '';
            else btnVend.style.display = 'none';
        }
    } catch(e) {}
    // reset cupom desconto
    window._cupomDescontoAtivo = false;
    window._cupomDescontoPercent = 0;
    // show modal
    document.getElementById('modal-pix').classList.remove('hidden');
}

// Helper: calcula valor a enviar cobrindo taxa composta por períodos
window.atualizarValorPagamento = function(total, ratePerPeriod, periods) {
    // ratePerPeriod: decimal (ex 0.0629). periods: number of periods (1 = one application)
    periods = periods || 1;
    const totalBase = parseFloat(total || 0);
    let feeTotal = 0;
    if(!ratePerPeriod || parseFloat(ratePerPeriod) === 0) {
        feeTotal = 0;
    } else {
        // taxa composta por períodos: (1 + r)^(periods) - 1
        feeTotal = Math.pow(1 + parseFloat(ratePerPeriod), periods) - 1;
    }
    // aplicar multiplicação pelo fator composto (evita divisão por números negativos)
    const valorEnviar = totalBase * (1 + feeTotal);
    const valorFormatado = window.formatCurrency(valorEnviar);
    const el = document.getElementById('valor-a-enviar');
    if(el) el.innerText = valorFormatado;
    const feeEl = document.getElementById('fee-valor');
    if(feeEl) feeEl.innerText = `Taxa aplicada: ${(feeTotal*100).toFixed(2)}%`;
}

// Chamadores usados pelo HTML
window.onMetodoPagamentoChange = function(value) {
    // value format: prefix:rate (e.g. "cred_2_6:0.0629")
    const parts = String(value).split(':');
    const prefix = parts[0];
    const rate = parseFloat(parts[1]) || 0;
    const parcelasContainer = document.getElementById('parcelas-container');
    const parcelasSelect = document.getElementById('parcelas-count');
    // preparar opções de parcelas dependendo do prefix
    if(prefix === 'cred_2_3') {
        // mostrar 2..3
        if(parcelasContainer) parcelasContainer.style.display = 'block';
        if(parcelasSelect) {
            parcelasSelect.innerHTML = '';
            for(let i=2;i<=3;i++) parcelasSelect.innerHTML += `<option value="${i}">${i}x</option>`;
            parcelasSelect.value = '2';
        }
        const periods = parseInt(parcelasSelect ? parcelasSelect.value : '2') - 1;
        window.atualizarValorPagamento(window._ultimoTotalPix, rate, periods);
    } else if(prefix === 'cred_2_6') {
        // mostrar 2..6
        if(parcelasContainer) parcelasContainer.style.display = 'block';
        if(parcelasSelect) {
            parcelasSelect.innerHTML = '';
            for(let i=2;i<=6;i++) parcelasSelect.innerHTML += `<option value="${i}">${i}x</option>`;
            parcelasSelect.value = '2';
        }
        // aplicar com periods = parcelas-1 (per your rule: 2x -> 1 period)
        const periods = parseInt(parcelasSelect ? parcelasSelect.value : '2') - 1;
        window.atualizarValorPagamento(window._ultimoTotalPix, rate, periods);
    } else if(prefix === 'cred_7_12') {
        if(parcelasContainer) parcelasContainer.style.display = 'block';
        if(parcelasSelect) {
            parcelasSelect.innerHTML = '';
            for(let i=7;i<=12;i++) parcelasSelect.innerHTML += `<option value="${i}">${i}x</option>`;
            parcelasSelect.value = '7';
        }
        const periods = parseInt(parcelasSelect ? parcelasSelect.value : '7') - 1;
        window.atualizarValorPagamento(window._ultimoTotalPix, rate, periods);
    } else {
        // não parcelado
        if(parcelasContainer) parcelasContainer.style.display = 'none';
        window.atualizarValorPagamento(window._ultimoTotalPix, rate, 1);
    }
}

window.onParcelasChange = function(val) {
    const metodo = document.getElementById('metodo-pagamento').value;
    const rate = parseFloat(metodo.split(':')[1]) || 0;
    const periods = parseInt(val) - 1;
    window.atualizarValorPagamento(window._ultimoTotalPix, rate, periods);
}

// Validar e aplicar cupom de desconto
window.validarCupom = function() {
    const codigoDigitado = (document.getElementById('coupon-code') || {}).value.trim();
    if(!codigoDigitado) return window.showToast('Digite um código de cupom', 'danger');
    
    // Cupom especial de vendedor: custo puro
    if(codigoDigitado === 'VEND_COST') {
        // calcular total baseado no custo
        const totalCusto = window.carrinho.reduce((s, i) => s + parseFloat(i.custo || 0), 0);
        document.getElementById('cupom-status').style.display = 'block';
        document.getElementById('cupom-status').innerHTML = '✅ <span style="color:green; font-weight:bold;">Cupom de vendedor ativado (preço de custo)!</span>';
        const noteEl = document.getElementById('vendor-coupon-note');
        if(noteEl) { noteEl.style.display = 'block'; noteEl.innerText = 'Cupom de vendedor ativo: preços ajustados para custo.'; }
        window._cupomDescontoAtivo = false; // Vendedor não usa desconto percentual
        window._vendFrete = 0;
        window.usarCupomVendedor = 'VEND_COST';
        window._ultimoTotalPix = totalCusto;
        // atualizar valor sem taxa (VALOR sem taxa)
        try { const elValorPix = document.getElementById('valor-pix'); if(elValorPix) elValorPix.innerText = window.formatCurrency(window._ultimoTotalPix); } catch(e) {}
        // atualizar valor a enviar com a forma de pagamento atual (usar setTimeout para garantir DOM atualizado)
        setTimeout(() => {
            try {
                const metodo = (document.getElementById('metodo-pagamento') && document.getElementById('metodo-pagamento').value) || 'pix:0';
                const prefix = metodo.split(':')[0];
                const rate = parseFloat(metodo.split(':')[1]) || 0;
                const parcelasEl = document.getElementById('parcelas-count');
                if((prefix === 'cred_2_3' || prefix === 'cred_2_6') && parcelasEl) {
                    const periods = parseInt(parcelasEl.value) - 1;
                    window.atualizarValorPagamento(window._ultimoTotalPix, rate, periods);
                } else {
                    window.atualizarValorPagamento(window._ultimoTotalPix, rate, 1);
                }
            } catch(e) {}
        }, 0);
        return;
    }

    // Cupom especial de vendedor: custo + R$30 frete
    if(codigoDigitado === 'VEND_COST_30') {
        const totalCusto = window.carrinho.reduce((s, i) => s + parseFloat(i.custo || 0), 0);
        const totalComFrete = totalCusto + 30;
        document.getElementById('cupom-status').style.display = 'block';
        document.getElementById('cupom-status').innerHTML = '✅ <span style="color:green; font-weight:bold;">Cupom de vendedor ativado (custo + R$30)!</span>';
        const noteEl2 = document.getElementById('vendor-coupon-note');
        if(noteEl2) { noteEl2.style.display = 'block'; noteEl2.innerText = 'Cupom de vendedor ativo: preços ajustados para custo + R$30 (frete).'; }
        window._cupomDescontoAtivo = false;
        window._vendFrete = 30;
        window.usarCupomVendedor = 'VEND_COST_30';
        window._ultimoTotalPix = totalComFrete;
        // atualizar valor sem taxa (VALOR sem taxa)
        try { const elValorPix = document.getElementById('valor-pix'); if(elValorPix) elValorPix.innerText = window.formatCurrency(window._ultimoTotalPix); } catch(e) {}
        // atualizar valor a enviar com a forma de pagamento atual (usar setTimeout para garantir DOM atualizado)
        setTimeout(() => {
            try {
                const metodo = (document.getElementById('metodo-pagamento') && document.getElementById('metodo-pagamento').value) || 'pix:0';
                const prefix = metodo.split(':')[0];
                const rate = parseFloat(metodo.split(':')[1]) || 0;
                const parcelasEl = document.getElementById('parcelas-count');
                if((prefix === 'cred_2_3' || prefix === 'cred_2_6') && parcelasEl) {
                    const periods = parseInt(parcelasEl.value) - 1;
                    window.atualizarValorPagamento(window._ultimoTotalPix, rate, periods);
                } else {
                    window.atualizarValorPagamento(window._ultimoTotalPix, rate, 1);
                }
            } catch(e) {}
        }, 0);
        return;
    }
    
    // Verificar cupom na lista de coupons (settings/coupons)
    const cupom = window.coupons ? window.coupons.find(c => c.id === codigoDigitado || c.code === codigoDigitado) : null;
    
    if(!cupom) {
        document.getElementById('cupom-status').style.display = 'block';
        document.getElementById('cupom-status').innerHTML = '❌ <span style="color:#cf6679; font-weight:bold;">Cupom inválido ou expirado</span>';
        document.getElementById('vendor-coupon-note').style.display = 'none';
        window._cupomDescontoAtivo = false;
        window.usarCupomVendedor = false;
        window._vendFrete = 0;
        return;
    }
    
    // Cupom válido - calcular desconto
    const desconto = parseFloat(cupom.discount || 0);
    if(desconto <= 0 || desconto > 100) {
        document.getElementById('cupom-status').style.display = 'block';
        document.getElementById('cupom-status').innerHTML = '⚠️ <span style="color:orange;">Cupom inválido</span>';
        window._cupomDescontoAtivo = false;
        return;
    }
    
    // Aplicar desconto
    const totalOriginal = window.carrinho.reduce((s, i) => s + parseFloat(i.preco || 0), 0);
    const valorDesconto = totalOriginal * (desconto / 100);
    const novoTotal = totalOriginal - valorDesconto;
    
    window._cupomDescontoAtivo = true;
    window._cupomDescontoPercent = desconto;
    window._ultimoTotalPix = novoTotal;
    // garantir que flags de cupom vendedor anteriores sejam limpas
    window.usarCupomVendedor = false;
    window._vendFrete = 0;
    
    // Mostrar confirmação
    document.getElementById('cupom-status').style.display = 'block';
    document.getElementById('cupom-status').innerHTML = `✅ <span style="color:green; font-weight:bold;">Desconto de ${desconto}% aplicado!</span><br><small style="color:#666;">Valor original: ${window.formatCurrency(totalOriginal)} | Desconto: ${window.formatCurrency(valorDesconto)} | Novo total: ${window.formatCurrency(novoTotal)}</small>`;
    
    // Revalidar o pagamento com o novo total
    const metodo = document.getElementById('metodo-pagamento').value;
    const prefix = metodo.split(':')[0];
    const rate = parseFloat(metodo.split(':')[1]) || 0;
    const parcelasEl = document.getElementById('parcelas-count');
    
    // Se for crédito parcelado, usar o número de parcelas
    if((prefix === 'cred_2_3' || prefix === 'cred_2_6') && parcelasEl) {
        const periods = parseInt(parcelasEl.value) - 1;
        window.atualizarValorPagamento(novoTotal, rate, periods);
    } else {
        window.atualizarValorPagamento(novoTotal, rate, 1);
    }
    
    window.showToast(`Cupom validado! Desconto de ${desconto}% aplicado.`, 'success');
}

window.copiarValorPix = function() {
    /* removido: função não utilizada */
}

window.copiarChavePix = function() {
    /* removido: função não utilizada */
}

// removido: fluxo antigo de confirmação de pagamento não utilizado

// Solicitar link de pagamento: envia mensagem para o ADMIN e para o vendedor responsável
window.solicitarLinkPagamento = function() {
    if(!window.usuarioLogado) return window.showToast('Faça login para solicitar link', 'danger');
    if(!window.carrinho || window.carrinho.length === 0) return window.showToast('Carrinho vazio', 'danger');
    
    // Usar valor já calculado com taxa e desconto (se houver)
    const metodo = document.getElementById('metodo-pagamento').value || 'pix:0';
    const cupom = (document.getElementById('coupon-code') && document.getElementById('coupon-code').value.trim()) || '';
    const usarCupomVendedor = (cupom === 'VEND_COST' || cupom === 'VEND_COST_30') || (window.usarCupomVendedor === 'VEND_COST' || window.usarCupomVendedor === 'VEND_COST_30');

    // Calcular total dos itens
    let totalItens = 0;
    const itensParaPedido = window.carrinho.map(i => {
        const precoUnit = (usarCupomVendedor && i.custo) ? parseFloat(i.custo) : parseFloat(i.preco || 0);
        totalItens += precoUnit;
        return { ...i, preco: precoUnit };
    });

    // Aplicar desconto de cupom percentual se estiver ativo
    let totalComDesconto = totalItens;
    if(window._cupomDescontoAtivo && window._cupomDescontoPercent > 0) {
        const valorDesconto = totalItens * (window._cupomDescontoPercent / 100);
        totalComDesconto = totalItens - valorDesconto;
    }
    // Se cupom vendedor com frete fixo, adicionar o frete após desconto
    if(window.usarCupomVendedor === 'VEND_COST_30' || cupom === 'VEND_COST_30') {
        totalComDesconto = parseFloat(totalComDesconto) + 30;
    }

    // Calcular taxa de pagamento
    const rate = parseFloat(metodo.split(':')[1]) || 0;
    const prefix = metodo.split(':')[0];
    const parcelasEl = document.getElementById('parcelas-count');
    let periods = 1;
    
    if((prefix === 'cred_2_3' || prefix === 'cred_2_6') && parcelasEl) {
        periods = parseInt(parcelasEl.value) - 1;
    }
    
    let feeTotal = 0;
    if(rate && rate > 0) {
        feeTotal = Math.pow(1 + parseFloat(rate), periods) - 1;
    }
    const totalComTaxa = totalComDesconto * (1 + feeTotal);
    
    // Construir lista de itens com SKUs para mensagem no chat
    const itensComSKU = window.carrinho.map(i => {
        const skuExibido = i.sku || i.id.slice(-6); // Usar SKU novo, se disponível
        return `${i.marca} ${i.modelo} (SKU: ${skuExibido}, ${i.corEscolhida}, ${i.tamEscolhido})`;
    }).join('\n');
    const resumo = `📌 Solicitação de Link de Pagamento\nCliente: ${window.usuarioLogado.nome}\nValor Total: ${window.formatCurrency(totalComTaxa)}\n\nItens:\n${itensComSKU}`;
    
    // Criar o pedido imediatamente
    const vendedorAssigned2 = (window.usuarioLogado && window.usuarioLogado.tipo === 'vendedor') ? window.usuarioLogado.id : (window.usuarioLogado.vendedorId || 'POOL');
    const pedido = {
        clienteId: window.usuarioLogado.id,
        clienteNome: window.usuarioLogado.nome,
        vendedorId: vendedorAssigned2,
        itens: itensParaPedido,
        total: totalComDesconto,
        frete: (window.usarCupomVendedor === 'VEND_COST_30' || cupom === 'VEND_COST_30') ? 30 : 0,
        totalComTaxa: totalComTaxa,
        metodo: prefix,
        status: 'pendente_confirmacao_pagamento',
        data: Date.now()
    };
    
    push(ref(db, 'orders'), pedido).then((newPedidoRef) => {
        // Enviar mensagem para vendedor responsável (se houver)
        const vendedorId = window.usuarioLogado.vendedorId || null;
        if(vendedorId && vendedorId !== 'POOL') {
            push(ref(db, 'messages'), { fromId: window.usuarioLogado.id, toId: vendedorId, text: resumo, timestamp: Date.now() });
        }
        
        // Enviar mensagem para ADMIN apenas se tiver vendedor (cliente ou vendedor comprando)
        // Cliente com vendedor: ADMIN vê no chat de cliente-vendedor (infiltrado)
        // Vendedor: ADMIN já vê no chat direto vendedor-admin
        // Cliente sem vendedor: Enviar para ADMIN diretamente
        if(!vendedorId || vendedorId === 'POOL') {
            push(ref(db, 'messages'), { fromId: window.usuarioLogado.id, toId: 'ADMIN', text: resumo, timestamp: Date.now() });
        }
        
        // Limpar o carrinho
        window.carrinho = [];
        document.getElementById('cart-count').innerText = 0;
        if(window.usuarioLogado) set(ref(db, 'carts/' + window.usuarioLogado.id), []);
        
        // Fechar modal
        document.getElementById('modal-pix').classList.add('hidden');
        
        // Reset cupom
        window._cupomDescontoAtivo = false;
        window._cupomDescontoPercent = 0;
        window.usarCupomVendedor = false;
        
        // Mostrar mensagem e ir para pedidos
        window.showToast('Pedido criado! Aguarde a confirmação de pagamento.', 'success');
        window.abrirAba('view-pedidos');
    }).catch(err => {
        console.error('Erro ao criar pedido:', err);
        window.showToast('Erro ao criar pedido. Tente novamente.', 'danger');
    });
}

// Carrossel automático de imagens nos produtos da loja (grid)
window.startProductCarousel = function(element, imgsJsonEncoded) {
    try {
        // Decodificar JSON das imagens
        const imgsJson = imgsJsonEncoded.replace(/&quot;/g, '"');
        const imgs = JSON.parse(imgsJson);
        if(!imgs || imgs.length <= 1) return;
        
        // Encontrar a tag <img> dentro do item
        const imgEl = element.querySelector('.img-container img');
        if(!imgEl) return;
        
        // Iniciar carrossel a cada 2 segundos
        let currentIndex = 0;
        element._carouselTimer = setInterval(() => {
            currentIndex = (currentIndex + 1) % imgs.length;
            imgEl.src = imgs[currentIndex];
        }, 2000);
    } catch(e) {
        console.error('Erro no carrossel de produto:', e);
    }
}

window.stopProductCarousel = function(element) {
    if(element._carouselTimer) {
        clearInterval(element._carouselTimer);
        element._carouselTimer = null;
        
        // Voltar para a primeira imagem
        const imgEl = element.querySelector('.img-container img');
        if(imgEl && imgEl.src) {
            // Resetar para a primeira imagem do dataset (se disponível)
            const firstImg = imgEl.getAttribute('data-first-img');
            if(firstImg) imgEl.src = firstImg;
        }
    }
}
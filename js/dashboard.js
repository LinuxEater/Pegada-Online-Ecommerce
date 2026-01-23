/* ARQUIVO: js/dashboard.js — Dashboard de Vendas com Gráficos */

// Listener para dados do dashboard
let dashboardData = {
    vendidos: [],
    lucro: 0,
    topProdutos: [],
    topVendedores: []
};
window.dashboardData = dashboardData;

// Renderizar dashboard
window.renderDashboard = function() {
    if(!(window.usuarioLogado && window.usuarioLogado.tipo === 'admin')) {
        return window.showToast('Apenas admin pode acessar', 'danger');
    }
    
    // Calcular período (últimos 30 dias)
    const agora = Date.now();
    const umMes = 30 * 24 * 60 * 60 * 1000;
    const dataInicio = agora - umMes;
    
    // Filtrar pedidos pagos nos últimos 30 dias
    const pedidosPago = (window.orders || [])
        .filter(o => o.status === 'pago' && o.data >= dataInicio)
        .sort((a, b) => a.data - b.data);
    
    // 1️⃣ Gráfico de Vendas por Dia
    const vendidosPorDia = {};
    pedidosPago.forEach(p => {
        const dia = new Date(p.data).toLocaleDateString('pt-BR');
        vendidosPorDia[dia] = (vendidosPorDia[dia] || 0) + 1;
    });
    
    // 2️⃣ Total de Lucro
    const totalLucro = pedidosPago.reduce((sum, p) => {
        const custo = (p.itens || []).reduce((s, i) => s + (parseFloat(i.custo) || 0), 0);
        const receita = parseFloat(p.total) || 0;
        return sum + (receita - custo);
    }, 0);
    
    // 3️⃣ Produtos Mais Vendidos
    const produtoCount = {};
    pedidosPago.forEach(p => {
        (p.itens || []).forEach(i => {
            const key = `${i.marca} ${i.modelo}`;
            produtoCount[key] = (produtoCount[key] || 0) + 1;
        });
    });
    const topProdutos = Object.entries(produtoCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([nome, qty]) => ({ nome, qty }));
    
    // 4️⃣ Vendedores com melhor performance
    const vendedorSales = {};
    pedidosPago.forEach(p => {
        const vendedorId = p.vendedorId || 'POOL';
        const vendedorNome = window.usuarios.find(u => u.id === vendedorId)?.nome || 'POOL';
        if(!vendedorSales[vendedorId]) {
            vendedorSales[vendedorId] = { nome: vendedorNome, vendas: 0, lucro: 0 };
        }
        const lucro = parseFloat(p.total) - (p.itens || []).reduce((s, i) => s + (parseFloat(i.custo) || 0), 0);
        vendedorSales[vendedorId].vendas++;
        vendedorSales[vendedorId].lucro += lucro;
    });
    const topVendedores = Object.values(vendedorSales)
        .sort((a, b) => b.vendas - a.vendas)
        .slice(0, 5);
    
    // Renderizar cards de métricas
    const dashDiv = document.getElementById('dashboard-container');
    if(!dashDiv) return;
    
    dashDiv.innerHTML = `
        <div class="dashboard-metrics">
            <div class="metric-card">
                <div class="metric-title">📊 Pedidos (30 dias)</div>
                <div class="metric-value">${pedidosPago.length}</div>
                <div class="metric-desc">pedidos pagos</div>
            </div>
            
            <div class="metric-card">
                <div class="metric-title">💰 Lucro Bruto</div>
                <div class="metric-value">${window.formatCurrency(totalLucro)}</div>
                <div class="metric-desc">últimos 30 dias</div>
            </div>
            
            <div class="metric-card">
                <div class="metric-title">📦 Ticket Médio</div>
                <div class="metric-value">${window.formatCurrency(pedidosPago.length > 0 ? (pedidosPago.reduce((s, p) => s + parseFloat(p.total || 0), 0) / pedidosPago.length) : 0)}</div>
                <div class="metric-desc">valor médio por pedido</div>
            </div>
            
            <div class="metric-card">
                <div class="metric-title">🔝 Melhor Dia</div>
                <div class="metric-value">${Object.keys(vendidosPorDia).length > 0 ? Math.max(...Object.values(vendidosPorDia)) : 0}</div>
                <div class="metric-desc">pedidos em um dia</div>
            </div>
        </div>
        
        <div class="dashboard-row">
            <div class="dashboard-chart-container">
                <h4>📈 Vendas por Dia (últimos 30 dias)</h4>
                <canvas id="chart-vendas-dia" width="400" height="150"></canvas>
            </div>
            
            <div class="dashboard-chart-container">
                <h4>💳 Distribuição de Vendas</h4>
                <canvas id="chart-vendas-pizza" width="200" height="200"></canvas>
            </div>
        </div>
        
        <div class="dashboard-row">
            <div class="dashboard-table-container">
                <h4>🏆 Top 5 Produtos</h4>
                <table style="width: 100%;">
                    <thead><tr><th>Produto</th><th>Qtd</th></tr></thead>
                    <tbody>
                        ${topProdutos.map(p => `<tr><td>${p.nome}</td><td style="text-align:center; font-weight:bold;">${p.qty}</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
            
            <div class="dashboard-table-container">
                <h4>👥 Top Vendedores</h4>
                <table style="width: 100%;">
                    <thead><tr><th>Vendedor</th><th>Vendas</th><th>Lucro</th></tr></thead>
                    <tbody>
                        ${topVendedores.map(v => `<tr><td>${v.nome}</td><td style="text-align:center;">${v.vendas}</td><td style="text-align:right; color:var(--green-primary); font-weight:bold;">${window.formatCurrency(v.lucro)}</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
    
    // Inicializar gráficos (Chart.js)
    renderChartsIfAvailable(vendidosPorDia, topProdutos);
}

function renderChartsIfAvailable(vendidosPorDia, topProdutos) {
    // Verificar se Chart.js está carregado
    if(typeof Chart === 'undefined') {
        console.warn('Chart.js não carregado. Gráficos não serão renderizados.');
        return;
    }
    
    // Gráfico 1: Linha (vendas por dia)
    try {
        const ctxDia = document.getElementById('chart-vendas-dia');
        if(ctxDia) {
            new Chart(ctxDia, {
                type: 'line',
                data: {
                    labels: Object.keys(vendidosPorDia),
                    datasets: [{
                        label: 'Pedidos',
                        data: Object.values(vendidosPorDia),
                        borderColor: '#00A36C',
                        backgroundColor: 'rgba(0, 163, 108, 0.1)',
                        tension: 0.3,
                        fill: true,
                        borderWidth: 2,
                        pointRadius: 4,
                        pointBackgroundColor: '#00A36C'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: true } },
                    scales: { y: { beginAtZero: true } }
                }
            });
        }
    } catch(e) { console.error('Erro ao renderizar gráfico de dias:', e); }
    
    // Gráfico 2: Pizza (top produtos)
    try {
        const ctxPizza = document.getElementById('chart-vendas-pizza');
        if(ctxPizza) {
            new Chart(ctxPizza, {
                type: 'doughnut',
                data: {
                    labels: topProdutos.map(p => p.nome.slice(0, 15)),
                    datasets: [{
                        data: topProdutos.map(p => p.qty),
                        backgroundColor: [
                            '#00A36C', '#2ecc71', '#27ae60',
                            '#229954', '#1e8449', '#0B5345'
                        ]
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { position: 'bottom' } }
                }
            });
        }
    } catch(e) { console.error('Erro ao renderizar gráfico pizza:', e); }
}

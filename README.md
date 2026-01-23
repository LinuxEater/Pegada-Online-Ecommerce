# Pegada Online

Projeto SPA (frontend puro) para gestão de uma loja de tênis com painel administrativo, hierarquia Vendedor/Cliente/Admin e chat integrado. Usa Firebase Realtime Database como backend em tempo real.

Principais arquivos
- `index.html` — todas as views (SPA) e inclusão dos scripts ESM.
- `js/config.js` — inicializa Firebase e popula `window.db` e globals (`window.usuarioLogado`, `window.usuarios`, `window.produtos`, `window.carrinho`).
- `script.js`, `js/auth.js`, `js/loja.js`, `js/chat.js` — lógica da UI, listeners `onValue(...)` e ações de CRUD.
- `css/style.css` — tema Black & Gold e responsividade.

Como rodar localmente
1. Abra um terminal na pasta do projeto (`c:\Users\Crawford\Downloads\PegadaOnline`).
2. Use um servidor estático (recomendado `npx http-server` ou `python -m http.server`). Exemplos:

```powershell
npx http-server . -p 8080
# ou
python -m http.server 8000
```

3. Abra `http://localhost:8080` (ou porta usada) no navegador.

Notas úteis
- O projeto usa ESM sem bundler; portanto é necessário servir via HTTP(s) (file:// não funciona para modules).
- Um usuário `admin` é criado automaticamente se não existir (credenciais `admin` / `admin`). Use apenas em ambiente de desenvolvimento.
- Firebase config está embutido em `js/config.js` — se for trocar de projeto, atualize as chaves e o Realtime DB rules do Firebase.

Testes manuais recomendados
- Login: testar persistência (`localStorage`), login temporário e completar cadastro.
- Produtos: criar/editar/excluir e validar grid/filtros.
- Carrinho e pedidos: adicionar itens, finalizar, confirmar pagamento como admin.
- Chat: verificar roteamento cliente→vendedor, pool e mensagens de `ADMIN`.

Se quiser, eu crio scripts adicionais, consolidamos duplicatas ou adiciono um guia de PR/QA mais detalhado.

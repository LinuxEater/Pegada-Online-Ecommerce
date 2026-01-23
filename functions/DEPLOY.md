# Deploy das Cloud Functions

## Pré-requisitos
1. Instalar Firebase CLI globalmente:
   ```bash
   npm install -g firebase-tools
   ```

2. Fazer login no Firebase:
   ```bash
   firebase login
   ```

3. Verificar se está no projeto correto:
   ```bash
   firebase projects:list
   firebase use pegada--online
   ```

## Instalar dependências
```bash
cd functions
npm install
```

## Testar localmente (opcional)
```bash
firebase emulators:start --only functions
```

Acesse: http://localhost:5001/pegada--online/us-central1/share?sku=ABC123

## Deploy para produção

### Deploy apenas das Functions:
```bash
firebase deploy --only functions
```

### Deploy completo (Hosting + Functions):
```bash
firebase deploy
```

## Após o deploy

A função estará disponível em:
- **Hosting rewrite**: `https://pegada--online.web.app/share?sku=ABC123`
- **URL direto da function**: `https://us-central1-pegada--online.cloudfunctions.net/share?sku=ABC123`

O `firebase.json` já está configurado para rotear `/share` para a Cloud Function.

## Teste no WhatsApp

1. Pegue um SKU de produto existente (ex: últimos 6 caracteres do ID)
2. Compartilhe: `https://pegada--online.web.app/share?sku=ABC123`
3. O WhatsApp fará scraping e mostrará a miniatura da foto

## Custos

Plano gratuito Spark:
- 125.000 invocações/mês
- 40.000 GB-segundos/mês
- 40.000 CPU-segundos/mês

Para um projeto pequeno/médio, isso é mais que suficiente.

## Troubleshooting

Se a função não funcionar:
1. Verifique os logs: `firebase functions:log`
2. Confirme que o projeto tem acesso ao Realtime Database
3. Verifique se a URL do Hosting está correta no `firebase.json`
4. Teste diretamente a URL da function antes de usar no WhatsApp

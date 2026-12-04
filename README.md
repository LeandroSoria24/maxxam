# Dumps Catamarca — Catálogo Tech (Vite + Vanilla JS)

Catálogo online mobile-first basado en el diseño de Figma **maxxam**, conectado en vivo a Google Sheets con Vite y JavaScript modular (Vanilla ES Modules).

## Estructura

```text
├── index.html             # Punto de entrada Vite y marcado semántico
├── package.json           # Scripts de Vite (dev, build, preview)
├── vite.config.js         # Configuración de build estático (dist/)
├── netlify.toml           # Build automático y cabeceras de seguridad
├── public/
│   └── assets/
│       ├── favicon.svg
│       └── icons/         # Íconos SVG exportados desde Figma
└── src/
    ├── css/
    │   ├── tokens.css     # Tokens del sistema de diseño Figma
    │   ├── layout.css     # Layout mobile-first (cabecera, portada, catálogo, visitanos, footer)
    │   └── components.css # Buscador, tarjetas, modales, drawer y lightbox
    └── js/
        ├── config.js      # ID de Google Sheets, WhatsApp y configuración
        ├── state.js       # Estado global reactivo
        ├── utils.js       # Sanitización, URLs, cálculo de cuotas y modales
        ├── sheets.js      # Lectura en vivo desde Google Sheets (fetch)
        ├── schedule.js    # Horarios dinámicos y estado abierto/cerrado
        ├── cart.js        # Carrito persistente y confirmación por WhatsApp
        ├── product-detail.js # Modal de detalle, galería/video, zoom y similares
        ├── catalog.js     # Búsqueda, filtros, ordenamiento y grilla
        └── app.js         # Inicialización y sincronización cada 30 s
```

## Comandos

```bash
npm install
npm run dev      # Servidor de desarrollo local
npm run build    # Genera el bundle de producción en dist/
npm run preview  # Previsualiza el build de producción
```

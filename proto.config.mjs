import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ base:'./', define:{__APP_VERSION__:'"x"'}, plugins:[react()], css:{transformer:'lightningcss',lightningcss:{drafts:{customMedia:true}}}, build:{outDir:'/tmp/lpout',emptyOutDir:true,assetsInlineLimit:0,cssCodeSplit:false,modulePreload:false,rolldownOptions:{input:'proto.html',output:{inlineDynamicImports:true,format:'iife',entryFileNames:'app.js',assetFileNames:'[name][extname]'}}} });

import {readFileSync,writeFileSync} from 'node:fs';
const f='.qa-dist/index.html';
const css='<style>html,body{margin:0;background:#e0ebe5}body{display:grid;place-items:center;min-height:100dvh}#root{width:min(100vw,410px);height:min(100dvh,855px);min-height:0;max-height:855px;border-radius:20px;overflow:hidden;outline:1px solid #9ab4a5;box-shadow:0 14px 45px #142d2633}@media(max-width:430px){#root{width:100vw;height:100dvh;max-height:none;border-radius:0;outline:none}}</style>';
writeFileSync(f,readFileSync(f,'utf8').replace('</head>',css+'</head>'));

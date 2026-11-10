// Собирает concept/index.html (полный документ для локального просмотра) из concept/page.html.
// page.html — исходник без <html>/<head>/<body>: в таком виде его публикует Artifact.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'concept');
const src = fs.readFileSync(path.join(dir, 'page.html'), 'utf8');
const cut = src.indexOf('<link rel="stylesheet" href="site.css">') + '<link rel="stylesheet" href="site.css">'.length;
const out = '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
  + src.slice(0, cut) + '\n</head>\n<body>' + src.slice(cut) + '</body>\n</html>\n';
fs.writeFileSync(path.join(dir, 'index.html'), out);
console.log('concept/index.html updated');

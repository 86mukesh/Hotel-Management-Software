const fs = require('fs');
const path = require('path');

const webDir = path.join(__dirname, 'www');
const webFiles = ['index.html', 'guest.html', 'style.css', 'script.js', 'guest.js'];

fs.mkdirSync(webDir, { recursive: true });
for (const file of webFiles) {
  fs.copyFileSync(path.join(__dirname, file), path.join(webDir, file));
}
fs.writeFileSync(
  path.join(webDir, 'app-config.js'),
  'window.HOTEL_APP_NATIVE = true;\n',
  'utf8'
);

const fs = require('fs');
const path = require('path');

function loadConfig() {
  const cfgPath = path.join(__dirname, 'config.json');
  const data = fs.readFileSync(cfgPath, 'utf8');
  const json = JSON.parse(data);
  return json;
}

const CONFIG = loadConfig();
global.CONFIG = CONFIG;

module.exports = { CONFIG, loadConfig };




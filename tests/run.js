// Corre todas las pruebas tests/*.test.js, cada una en su proceso. Sale con error si alguna falla.
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).sort();
const mal = files.filter((f) => { console.log('\n# ' + f); return spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: 'inherit' }).status !== 0; });
console.log(mal.length ? '\nFALLARON: ' + mal.join(', ') : '\nTodo bien: ' + files.length + ' archivos de prueba.');
process.exit(mal.length ? 1 : 0);

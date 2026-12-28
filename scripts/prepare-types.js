// Expo normally writes this git-ignored file when the dev server starts.
// Clean checkouts and CI need it before type checking.
const fs = require('fs');
const path = require('path');

const target = path.join(__dirname, '..', 'expo-env.d.ts');
if (!fs.existsSync(target)) {
  fs.writeFileSync(target, '/// <reference types="expo/types" />\n');
}

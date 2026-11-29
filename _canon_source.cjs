const fs = require('fs');
const p = 'src/utils/extension-context.ts';
let c = fs.readFileSync(p, 'utf8');
// rename the DECLARATIONS to the canonical spellings consumers import
c = c.replace(/export function isExtensionContextValid/, 'export function isExtensionContextValid');
c = c.replace(/function isExtensionContextValid\(\): boolean \{/g, 'function isExtensionContextValid(): boolean {');
c = c.replace(/isExtensionContextValid\(\)/g, 'isExtensionContextValid()');
c = c.replace(/export async function safeStorageGet/, 'export async function safeStorageGet');
c = c.replace(/safeStorageGet</g, 'safeStorageGet<').replace(/safeStorageGet\(/g, 'safeStorageGet(');
c = c.replace(/export async function safeStorageSet/, 'export async function safeStorageSet');
c = c.replace(/safeStorageSet\(/g, 'safeStorageSet(');
c = c.replace(/export async function safeStorageRemove/, 'export async function safeStorageRemove');
c = c.replace(/safeStorageRemove\(/g, 'safeStorageRemove(');
c = c.replace(/export function safeRuntimeSendMessage/, 'export function safeRuntimeSendMessage');
c = c.replace(/safeRuntimeSendMessage\(/g, 'safeRuntimeSendMessage(');
fs.writeFileSync(p, c);
console.log('extension-context.ts declarations renamed -> canonical (isExtensionContextValid, safeStorageGet/Set/Remove, safeRuntimeSendMessage)');

// normalize the body's self-calls in this file too
let b = fs.readFileSync(p, 'utf8');
b = b.replace(/isExtensionContextValid\(\)/g, 'isExtensionContextValid()');
b = b.replace(/safeStorageGet\(/g, 'safeStorageGet(');
b = b.replace(/safeStorageSet\(/g, 'safeStorageSet(');
b = b.replace(/safeStorageRemove\(/g, 'safeStorageRemove(');
b = b.replace(/safeRuntimeSendMessage\(/g, 'safeRuntimeSendMessage(');
fs.writeFileSync(p, b);
console.log('body self-calls aligned');